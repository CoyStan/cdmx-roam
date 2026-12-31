// Score board of Fierro viejo. One file of Node 22, no framework, no database:
// an append-only JSON-lines file and a few maps in memory.
//
// The browser is never trusted. It gets a run id, a signed token and the route
// of the day; it sends back what the truck did, five samples a second, and the
// service works out the score by itself. See README.md for what this stops and
// what it cannot stop.
//
//   POST /v1/runs                -> { id, token, day, route, startedAt }
//   POST /v1/runs/:id/go         { token }             -> { at }     the clock starts here
//   POST /v1/runs/:id/finish     { token, nick, log }  -> { points, rank, top }
//   GET  /v1/top?day=YYYY-MM-DD  -> { day, top }
//   GET  /health
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { appendFile, mkdir, readFile, readdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { ANON, cleanNick } from "./names.mjs";
import { RUN_SECONDS, VERSION, buildRoute, checkClock, mexicoDate, validDay, validateRun } from "./shared.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIMITS = {
  body: 96 * 1024, // A whole run is about 35 kB of JSON.
  pending: 4000, // Runs started and not yet finished, all clients together.
  startWindow: 10 * 60e3, starts: 12, // Per client.
  dayStarts: 90,
  minuteCalls: 90, // Every other call, per client and minute.
  goWithin: 5 * 60e3, // From start to go: loading on a slow phone.
  life: (RUN_SECONDS + 5 * 60 + 60) * 1000, // A started run is forgotten after this.
  board: 100, // Rows kept per day in memory.
};

/** Reads a pack written by scripts/bake-fierro.mjs: gzip, header length, JSON header, arrays. */
export function readPack(file) {
  const raw = gunzipSync(readFileSync(file)), n = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + n).toString("utf8"));
  const types = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array }, arrays = {};
  for (const [key, [type, at, count]] of Object.entries(head.arrays)) { const T = types[type], bytes = raw.subarray(4 + n + at, 4 + n + at + count * T.BYTES_PER_ELEMENT); arrays[key] = new T(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); }
  return { meta: head.meta, arrays };
}

/**
 * options: { dir, secret, now, origins, trustProxy, spots, grid }
 * `now` is the only clock the service reads. Tests pass their own.
 */
export async function createService(options = {}) {
  const dir = options.dir ?? join(HERE, "var"), now = options.now ?? Date.now;
  const secret = options.secret ?? randomBytes(32), salt = randomBytes(16); // The salt dies with the process: client keys cannot be turned back into addresses.
  const origins = options.origins ?? ["*"], trustProxy = !!options.trustProxy;
  const spots = options.spots ?? (() => { const p = readPack([join(HERE, "data/puntos-v1.bin"), join(HERE, "../../public/fierro-viejo/puntos-v1.bin")].find((f) => existsSync(f))); return { p: p.arrays.p, h: p.arrays.h }; })();
  const grid = options.grid ?? (() => { const p = readPack(join(HERE, "data/edificios-v1.bin")); return { ...p.meta, bits: p.arrays.bits }; })();
  await mkdir(dir, { recursive: true });

  const routes = new Map(); // day -> route
  const runs = new Map(); // id -> { day, startedAt, goAt, done }
  const used = new Map(); // id -> time it was spent. Kept for the life of a token.
  const boards = new Map(); // day -> rows sorted by points
  const clients = new Map(); // salted hash -> { starts: [times], day, dayStarts, minute, calls }
  const routeOf = (day) => { let r = routes.get(day); if (!r) { r = buildRoute(spots, day); routes.set(day, r); if (routes.size > 4) routes.delete(routes.keys().next().value); } return r; };
  const sign = (id, day, startedAt) => createHmac("sha256", secret).update(id + "|" + day + "|" + startedAt + "|" + VERSION).digest("base64url");
  const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

  function place(day, row) {
    let rows = boards.get(day); if (!rows) { rows = []; boards.set(day, rows); for (const d of [...boards.keys()].sort().slice(0, -4)) boards.delete(d); }
    // One row per name; every nameless run keeps its own.
    const old = row.nick === ANON ? -1 : rows.findIndex((r) => r.nick === row.nick);
    if (old >= 0) { if (rows[old].points >= row.points) return rows.indexOf(rows[old]) + 1; rows.splice(old, 1); }
    let i = rows.findIndex((r) => r.points < row.points); if (i < 0) i = rows.length;
    rows.splice(i, 0, row); if (rows.length > LIMITS.board) rows.length = LIMITS.board;
    return i < LIMITS.board ? i + 1 : 0;
  }
  const top = (day) => (boards.get(day) ?? []).slice(0, 10).map((r) => ({ nick: r.nick, points: r.points, items: r.items }));
  const file = (day) => join(dir, "scores-" + day.slice(0, 7) + ".jsonl");

  // Rebuild the boards and the spent ids from the files of this month and the last.
  for (const name of (await readdir(dir)).filter((f) => /^scores-\d{4}-\d{2}\.jsonl$/.test(f)).sort().slice(-2)) {
    for (const line of (await readFile(join(dir, name), "utf8")).split("\n")) {
      if (!line) continue;
      try { const r = JSON.parse(line); if (validDay(r.day) && Number.isInteger(r.points)) { place(r.day, { nick: cleanNick(r.nick), points: r.points, items: r.items | 0 }); if (typeof r.id === "string" && now() - r.at < LIMITS.life) used.set(r.id, r.at); } } catch { /* A torn last line after a crash: skip it. */ }
    }
  }

  function sweep(t) {
    for (const [id, r] of runs) if (t - r.startedAt > LIMITS.life) runs.delete(id);
    for (const [id, at] of used) if (t - at > LIMITS.life) used.delete(id);
    for (const [key, c] of clients) if (t - (c.last ?? 0) > 26 * 3600e3) clients.delete(key);
  }
  const timer = setInterval(() => sweep(now()), 60e3); timer.unref?.();

  /** Counts a call. Returns false when this client must wait. */
  function allow(key, t, start) {
    let c = clients.get(key); if (!c) { if (clients.size > 50000) sweep(t); c = { starts: [], day: "", dayStarts: 0, minute: 0, calls: 0, last: t }; clients.set(key, c); }
    c.last = t;
    const minute = Math.floor(t / 60e3); if (minute !== c.minute) { c.minute = minute; c.calls = 0; }
    if (++c.calls > LIMITS.minuteCalls) return false;
    if (!start) return true;
    const day = mexicoDate(t); if (day !== c.day) { c.day = day; c.dayStarts = 0; }
    c.starts = c.starts.filter((s) => t - s < LIMITS.startWindow);
    if (c.starts.length >= LIMITS.starts || c.dayStarts >= LIMITS.dayStarts) return false;
    c.starts.push(t); c.dayStarts++;
    return true;
  }

  const fail = (status, reason) => ({ status, body: { ok: false, reason } });
  const fields = (o, names) => !!o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).every((k) => names.includes(k)) && names.every((k) => k in o);

  /** The whole API as a function: method, path, parsed body and an opaque client key. */
  async function call(method, path, body, client = "local") {
    const t = now(), url = new URL(path, "http://x");
    if (method === "GET" && url.pathname === "/health") return { status: 200, body: { ok: true, v: VERSION, day: mexicoDate(t) } };
    if (method === "GET" && url.pathname === "/v1/top") {
      if (!allow(client, t, false)) return fail(429, "demasiadas llamadas");
      const day = url.searchParams.get("day") ?? mexicoDate(t);
      if (!validDay(day)) return fail(400, "día");
      return { status: 200, body: { ok: true, day, top: top(day) } };
    }
    if (method !== "POST") return fail(404, "no existe");
    if (url.pathname === "/v1/runs") {
      if (!fields(body, ["v"]) || body.v !== VERSION) return fail(400, "versión");
      if (!allow(client, t, true)) return fail(429, "demasiadas vueltas, espera un poco");
      if (runs.size >= LIMITS.pending) { sweep(t); if (runs.size >= LIMITS.pending) return fail(503, "tablero lleno, intenta en un momento"); }
      const id = randomBytes(16).toString("hex"), day = mexicoDate(t);
      runs.set(id, { day, startedAt: t, goAt: 0, done: false });
      return { status: 200, body: { ok: true, id, token: sign(id, day, t), day, startedAt: t, route: routeOf(day) } };
    }
    const m = /^\/v1\/runs\/([0-9a-f]{32})\/(go|finish)$/.exec(url.pathname);
    if (!m) return fail(404, "no existe");
    if (!allow(client, t, false)) return fail(429, "demasiadas llamadas");
    const [, id, action] = m, run = runs.get(id);
    if (!fields(body, action === "go" ? ["token"] : ["token", "nick", "log"]) || typeof body.token !== "string" || body.token.length > 64) return fail(400, "campo desconocido o faltante");
    if (used.has(id)) return fail(409, "esa vuelta ya se entregó");
    if (!run) return fail(404, "vuelta desconocida o vencida");
    if (!same(body.token, sign(id, run.day, run.startedAt))) return fail(403, "ficha inválida");
    if (action === "go") {
      if (run.goAt) return { status: 200, body: { ok: true, at: run.goAt } }; // Asking twice does not move the start.
      if (t - run.startedAt > LIMITS.goWithin) { runs.delete(id); return fail(410, "vuelta vencida"); }
      run.goAt = t;
      return { status: 200, body: { ok: true, at: t } };
    }
    // A token is spent on the first delivery, whatever the verdict.
    runs.delete(id); used.set(id, t);
    if (!run.goAt) return fail(400, "la vuelta no arrancó");
    if (typeof body.nick !== "string" || body.nick.length > 64) return fail(400, "apodo");
    const verdict = validateRun(routeOf(run.day), body.log, grid);
    if (!verdict.ok) return fail(422, verdict.reason);
    const clock = checkClock(run.goAt, t, verdict.ticks, verdict.resets);
    if (clock) return fail(422, clock);
    const nick = cleanNick(body.nick);
    const row = { at: t, day: run.day, id, nick, points: verdict.points, items: verdict.items, chain: verdict.chain, kg: verdict.kg, ticks: verdict.ticks, resets: verdict.resets };
    await appendFile(file(run.day), JSON.stringify(row) + "\n");
    const rank = place(run.day, { nick, points: verdict.points, items: verdict.items });
    return { status: 200, body: { ok: true, points: verdict.points, items: verdict.items, nick, rank, top: top(run.day) } };
  }

  /** Never written anywhere: a salted hash that only lives in memory, to count calls. */
  function clientKey(req) {
    const forwarded = trustProxy ? String(req.headers["cf-connecting-ip"] ?? req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() : "";
    return createHmac("sha256", salt).update(forwarded || req.socket.remoteAddress || "?").digest("base64url").slice(0, 16);
  }
  async function handle(req, res) {
    const origin = req.headers.origin, allowed = origins.includes("*") ? "*" : origin && origins.includes(origin) ? origin : "";
    const head = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", vary: "Origin" };
    if (allowed) Object.assign(head, { "access-control-allow-origin": allowed, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "600" });
    const send = (status, body) => { const text = body === undefined ? "" : JSON.stringify(body); res.writeHead(status, { ...head, "content-length": Buffer.byteLength(text) }); res.end(text); };
    try {
      if (req.method === "OPTIONS") return send(allowed ? 204 : 403);
      if (origin && !allowed) return send(403, { ok: false, reason: "origen" });
      if (req.method !== "GET" && req.method !== "POST") return send(405, { ok: false, reason: "método" });
      let body;
      if (req.method === "POST") {
        if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) return send(415, { ok: false, reason: "tipo" });
        if (+req.headers["content-length"] > LIMITS.body) return send(413, { ok: false, reason: "demasiado grande" });
        const chunks = []; let size = 0;
        for await (const chunk of req) { size += chunk.length; if (size > LIMITS.body) { res.setHeader("connection", "close"); return send(413, { ok: false, reason: "demasiado grande" }); } chunks.push(chunk); }
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return send(400, { ok: false, reason: "json" }); }
      }
      const answer = await call(req.method, req.url ?? "/", body, clientKey(req));
      send(answer.status, answer.body);
    } catch (e) {
      console.error("fierro-viejo", e?.message ?? e); // The message only: no request data in the log.
      if (!res.headersSent) send(500, { ok: false, reason: "error" });
    }
  }
  return { call, handle, close() { clearInterval(timer); }, state: () => ({ runs: runs.size, used: used.size, clients: clients.size, days: boards.size }) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const env = process.env, port = +(env.PORT ?? 8787), host = env.HOST ?? "127.0.0.1";
  const secret = env.FIERRO_SECRET ? Buffer.from(env.FIERRO_SECRET) : undefined;
  if (!secret) console.warn("FIERRO_SECRET is not set: signing with a random key for this process.");
  const service = await createService({ dir: env.FIERRO_DATA ?? join(HERE, "var"), secret, origins: (env.FIERRO_ORIGINS ?? "*").split(",").map((s) => s.trim()).filter(Boolean), trustProxy: env.FIERRO_TRUST_PROXY === "1" });
  const server = createServer({ requestTimeout: 15000, headersTimeout: 8000, keepAliveTimeout: 5000, maxHeaderSize: 8192 }, service.handle);
  server.maxConnections = 400;
  server.listen(port, host, () => console.log(`fierro-viejo listening on http://${host}:${port}`));
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { service.close(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); });
}
