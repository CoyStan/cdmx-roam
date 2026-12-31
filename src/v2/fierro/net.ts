// The score board and the saved scores. The board is optional: without it,
// or when it does not answer, the run is played and kept on this device only.
import { mexicoDate, validDay, validRoute, type RawRoute } from "./shared/route.mjs";
import type { RunLog } from "./shared/validate.mjs";
import { VERSION } from "./shared/rules.mjs";

const API = String(import.meta.env.VITE_FIERRO_API ?? "").replace(/\/+$/, "");
export const hasBoard = !!API;
const scoreApi = (path: string) => API + path; // Named so the build's asset guard can tell it from a public file.

type Reply<T> = { status: number; date: number; data: T | null };
async function call<T>(path: string, body?: unknown, ms = 6000): Promise<Reply<T> | null> {
  if (!API) return null;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(scoreApi(path), {
      method: body === undefined ? "GET" : "POST", body: body === undefined ? undefined : JSON.stringify(body),
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      signal: stop.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    });
    // An empty 410 still retires the ticket. An HTTP error can never confirm a score.
    const answer = await r.json().catch(() => null);
    const data = answer && typeof answer === "object" && (r.ok || answer.ok === false) ? answer as T : null;
    return { status: r.status, date: Date.parse(r.headers.get("date") ?? ""), data };
  } catch { return null; } finally { clearTimeout(timer); }
}

export type Ticket = { id: string; token: string; day: string; route: RawRoute };
export type Refusal = "expired" | "rejected";
export type Row = { nick: string; points: number; items: number };
export type Board = { ok: boolean; reason?: string; points?: number; items?: number; rank?: number; top?: Row[] };

export const board = {
  async start(): Promise<Ticket | "expired" | null> {
    const reply = await call<Ticket & { ok: boolean; startedAt: number }>("/v1/runs", { v: VERSION });
    if (!reply) return null;
    const t = reply.data;
    if (!t || t.ok !== true || typeof t.id !== "string" || !/^[a-f0-9]{32}$/.test(t.id) ||
      typeof t.token !== "string" || !t.token || !validDay(t.day) || !validRoute(t.route) || t.route.seed !== t.day ||
      !Number.isSafeInteger(t.startedAt) || t.startedAt < 0 || !Number.isFinite(new Date(t.startedAt).getTime()) || mexicoDate(t.startedAt) !== t.day) return null;
    // The service gives us five minutes to start. Compare server times only:
    // a phone may be days off, and cross-origin responses can hide Date.
    if (reply.date - t.startedAt > 5 * 60e3) return "expired";
    return { id: t.id, token: t.token, day: t.day, route: t.route };
  },
  async go(t: Ticket): Promise<Refusal | null> {
    const reply = await call<{ ok: boolean }>("/v1/runs/" + t.id + "/go", { token: t.token });
    // A lost acknowledgement, rate limit or outage doesn't prove the clock didn't start.
    if (!reply) return null;
    if (reply.status === 410) return "expired";
    if ([400, 403, 404, 409].includes(reply.status) || (reply.status === 200 && reply.data?.ok === false)) return "rejected";
    return null;
  },
  /** The log only. The service works out the score on its own. */
  async finish(t: Ticket, nick: string, log: RunLog) {
    return (await call<Board>("/v1/runs/" + t.id + "/finish", { token: t.token, nick, log }, 15000))?.data ?? null;
  },
  async top(day: string) {
    const reply = await call<{ ok: boolean; day: string; top: Row[] }>("/v1/top?day=" + day);
    if (!reply || (reply.date > 0 && mexicoDate(reply.date) !== day)) return null;
    const data = reply.data;
    return data?.ok === true && data.day === day && Array.isArray(data.top) ? data.top : null;
  },
};

// Scores kept on this device.
const KEY = "cdmx-fierro-v1";
export type Saved = { points: number; items: number; chain: number; kg: number; board: boolean };
type Store = { nick: string; best: (Saved & { day: string }) | null; days: Record<string, Saved> };
function read(): Store {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (s && typeof s === "object" && typeof s.days === "object") return { nick: typeof s.nick === "string" ? s.nick.slice(0, 16) : "", best: s.best ?? null, days: s.days ?? {} };
  } catch { /* Private mode or a broken save: start clean. */ }
  return { nick: "", best: null, days: {} };
}
function write(s: Store) {
  const days = Object.keys(s.days).sort().slice(-21);
  s.days = Object.fromEntries(days.map((d) => [d, s.days[d]]));
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* This session only. */ }
}
export const scores = {
  nick: () => read().nick,
  setNick(nick: string) { const s = read(); s.nick = nick.slice(0, 16); write(s); },
  day: (day: string) => read().days[day] ?? null,
  best: () => read().best,
  /** Returns true when it is the best of that day on this device. */
  save(day: string, run: Saved) {
    const s = read(), old = s.days[day], better = !old || run.points > old.points;
    if (better) s.days[day] = run;
    const allTime = !s.best || run.points > s.best.points;
    if (allTime) s.best = { ...run, day };
    if (better || allTime) write(s);
    return better;
  },
  /** A late acknowledgement can only flag that same stored round, never create or replace a record. */
  confirm(day: string, run: Omit<Saved, "board">) {
    const s = read(), row = s.days[day];
    const matches = (r: Saved) => r.points === run.points && r.items === run.items && r.chain === run.chain && r.kg === run.kg;
    if (!row || !matches(row)) return;
    const best = s.best?.day === day && matches(s.best) ? s.best : null;
    if (row.board && (!best || best.board)) return;
    row.board = true;
    if (best) best.board = true;
    write(s);
  },
};
