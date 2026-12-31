// Offline only. Feed synthetic body steps to the real session, HUD and log recorder.
// The service runs in process with disposable storage and its own fixture clock.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { createService } from "../server/fierro-viejo/server.mjs";
import { mexicoDate, RUN_SECONDS, TICK_HZ, SAMPLE_TICKS } from "../server/fierro-viejo/shared.mjs";
import { bench } from "./bench.mjs";

const host = "127.0.0.1", port = 4679, origin = "http://" + host + ":" + port;
const key = "cdmx-fierro-v1", noon = Date.parse("2026-12-27T18:00Z"), day = mexicoDate(noon), yesterday = mexicoDate(noon - 86400e3);
const errors = [], failures = [];
let clock = noon, scenario, calls, browser, server, service;
mkdirSync(".cache", { recursive: true });
const dir = mkdtempSync(".cache/fierro-test-");
try {
  service = await createService({ dir, now: () => clock });
  process.env.VITE_FIERRO_API = "/fixture";
  server = await createServer({ cacheDir: ".cache/vite-daily-" + port, logLevel: "error",
    server: { host, port, strictPort: true, hmr: false, watch: null } });
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-background-networking",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] });
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route("**/*", r => {
    const u = new URL(r.request().url());
    if (u.origin === origin && !u.pathname.startsWith("/fixture/") && !u.pathname.includes("/v1/")) return r.continue();
    errors.push(u.href); return r.abort();
  });
  const page = await ctx.newPage(), tab = await ctx.newPage();
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  page.on("console", m => { if (m.type() === "error") { errors.push(m.text()); console.error(m.text()); } });
  await tab.route(origin + "/other", r => r.fulfill({ contentType: "text/html", body: "<title>Other tab</title>" }));
  await tab.goto(origin + "/other");
  await page.addInitScript({ content: `(${bench})(); __bench.draw = false; localStorage.setItem("cdmx-sound", "0");` });
  await page.goto(origin + "/cdmx-roam/?qa=1&q=low", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
  await page.exposeFunction("reply", async (path, method, body, options) => {
    const action = method === "GET" ? "top" : path.split("/").at(-1);
    calls.push(action);
    assert.deepEqual(options, ["omit", "no-store", "no-referrer"]);
    if (action === "top") {
      assert.equal(path, "/v1/top?day=" + mexicoDate(scenario.local ?? noon));
      return { rollover: scenario.rollover, date: scenario.topDate, body: { ok: true, day: scenario.top ?? day, top: [{ nick: "Nube", points: 809, items: 6 }] } };
    }
    if (action === "runs") {
      assert.deepEqual(body, { v: 1 });
      if (scenario.offline) return null;
      clock = scenario.start ?? noon;
    } else if (action === "go") {
      assert.deepEqual(Object.keys(body), ["token"]);
      clock += scenario.wait ?? 3000;
    } else {
      assert.equal(action, "finish");
      assert.deepEqual(Object.keys(body), ["token", "nick", "log"]);
      assert.deepEqual(Object.keys(body.log), ["v", "s", "p", "r"]);
      assert.equal(body.log.s.length / 4, 1 + RUN_SECONDS * TICK_HZ / SAMPLE_TICKS);
      clock += RUN_SECONDS * 1000;
    }
    const { status, body: data } = await service.call(method, path, body, scenario.name);
    if (action === "runs") {
      if (scenario.corrupt === "seed") data.route = { ...data.route, seed: yesterday };
      if (scenario.corrupt === "time") data.startedAt -= 86400e3;
      if (scenario.corrupt === "ok") data.ok = false;
      return { status, body: data, date: scenario.date === false ? null : new Date(scenario.date ?? clock).toUTCString() };
    }
    if (action === "go" && scenario.go) return scenario.go;
    if (action === "finish") {
      scenario.service = { status, points: data.points, items: data.items, reason: data.reason };
      if (scenario.finish === "items") return { body: { ...data, items: data.items + 1 } };
      if (scenario.finish === "http") return { status: 503, body: data };
      if (scenario.finish) return scenario.finish;
    }
    return { status, body: data };
  });
  await page.evaluate(async () => {
    __town.freeze();
    window.drive = (await import("/cdmx-roam/src/drive/driving.ts")).drive;
    const original = window.fetch;
    window.pending = 0;
    window.fetch = async (url, init) => {
      if (!String(url).startsWith("/fixture/")) return original(url, init);
      window.pending++;
      try {
        const a = await window.reply(url.slice(8), init.method, init.body && JSON.parse(init.body), [init.credentials, init.cache, init.referrerPolicy]);
        if (a?.rollover) Date.now = () => a.rollover;
        if (url.endsWith(window.hold)) await new Promise(resolve => { window.release = resolve; });
        if (!a || a.lost) throw new TypeError("offline");
        return new Response(JSON.stringify(a.body), { status: a.status, headers: a.date ? { date: a.date } : {} });
      } catch (e) {
        if (e.message !== "offline") console.error(e.message);
        throw e;
      } finally { setTimeout(() => window.pending--, 0); }
    };
  });
  const flush = () => page.waitForFunction(() => !window.pending, null, { polling: 10 });
  const storage = () => tab.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const replace = s => tab.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, s]);
  const play = async (practice = false, again = false) => {
    if (!again) { await page.evaluate(() => __town.fierro.start()); await flush(); }
    const rows = await page.locator(".fv-best:not([hidden]) li").count();
    await page.evaluate(p => document.querySelector(p ? ".fv-buttons button:nth-child(2)" : ".fv-buttons .main").click(), practice);
    await page.waitForFunction(() => __town.fierro.peek()?.phase === "count");
    await page.evaluate(() => { window.body = {}; drive.step(body); __town.fierro.update(3); });
    if (!again && scenario.hold !== "/go") await flush();
    const run = await page.evaluate(({ ticks, hz, sample, idle }) => {
      const f = __town.fierro, start = f.peek(), item = start.active[0], x = body.x, z = body.z;
      // Approach the first pickup at walking speed, then stay parked.
      const dx = item.x - x, dz = item.z - z, distance = Math.hypot(dx, dz);
      for (let i = 1; i <= ticks; i++) {
        const d = idle ? 0 : Math.min(i * 2 / hz, distance - 7);
        body.x = x + dx * d / distance; body.z = z + dz * d / distance;
        body.vx = !idle && d < distance - 7 ? 2 : 0;
        drive.step(body);
        if (i % sample === 0) f.update(sample / hz);
      }
      f.update(2);
      return { board: start.board, day: start.day, points: f.peek().points };
    }, { ticks: RUN_SECONDS * TICK_HZ, hz: TICK_HZ, sample: SAMPLE_TICKS, idle: scenario.idle });
    await page.waitForFunction(() => __town.fierro.peek().phase === "end");
    return { ...run, rows };
  };
  for (const test of [
    { name: "normal" }, { name: "stale table", top: yesterday },
    { name: "top at midnight", local: noon - 86400e3, top: yesterday, rollover: noon },
    { name: "clock behind on top", local: noon - 86400e3, top: yesterday, topDate: new Date(noon).toUTCString() },
    { name: "old ticket", start: noon - 86400e3, date: noon, localOnly: true },
    { name: "wrong seed", corrupt: "seed", localOnly: true }, { name: "wrong date", corrupt: "time", localOnly: true },
    { name: "failed start", corrupt: "ok", localOnly: true }, { name: "offline", offline: true, localOnly: true },
    { name: "expired", wait: 301e3, denied: true }, { name: "empty 410", go: { status: 410 }, denied: true, en: true },
    { name: "no Date, expired", start: noon - 86400e3, date: false, wait: 86400e3, denied: true },
    { name: "unknown ticket", go: { status: 404, body: { ok: false } }, denied: true },
    { name: "delayed expiry", wait: 301e3, denied: true, hold: "/go" },
    { name: "lost go", go: { lost: true } }, { name: "server unavailable", go: { status: 503, body: { ok: false } } },
    { name: "clock behind", local: noon - 86400e3 }, { name: "clock ahead", local: noon + 86400e3, date: false },
    { name: "midnight", start: noon + 12 * 3600e3 - 1000, local: noon + 12 * 3600e3 - 1000 },
    { name: "zero", idle: true }, { name: "practice", practice: true }, { name: "rejected", finish: { status: 422, body: { ok: false, reason: "reloj" } } },
    { name: "corrupt finish", finish: { body: { ok: true, points: 99999, items: 1 } } },
    { name: "wrong items", finish: "items" }, { name: "HTTP error", finish: "http" },
    { name: "missing score", finish: { body: { ok: true } } },
    ...["tie", "different round", "better", "cleared", "retry"].map(name => ({ name, hold: "/finish" })),
  ]) {
    scenario = test; calls = [];
    await page.evaluate(({ key, local, hold, en }) => {
      localStorage.removeItem(key); Date.now = () => local; window.hold = hold; window.release = null;
      __town.g.lang = en ? "en" : "es";
      __town.g.emit("lang", __town.g.lang);
    }, { key, local: test.local ?? noon, hold: test.hold, en: test.en });
    const run = await play(test.practice);
    const saved = await storage(), expectedDay = test.localOnly ? day : mexicoDate(test.start ?? noon);
    if (test.hold) {
      await page.waitForFunction(() => !!window.release);
      if (test.name === "tie") await replace({ ...saved, best: { ...saved.best, day: yesterday } });
      if (test.name === "different round" || test.name === "better") {
        const row = { ...saved.days[day], kg: 123, points: run.points + (test.name === "better" ? 1000 : 0) };
        await replace({ ...saved, days: { [day]: row }, best: { ...row, day } });
      }
      if (test.name === "cleared") await replace(null);
      if (test.name === "retry") {
        scenario = { name: "retry run", offline: true };
        await page.evaluate(() => { window.hold = null; });
        await play(false, true);
      }
      await page.evaluate(() => window.release());
    }
    await flush();
    const store = await storage(), status = await page.locator(".fv-board").textContent();
    const eligible = await page.evaluate(() => __town.fierro.peek().board);
    console.log(test.name, JSON.stringify({ run, calls, status, service: test.service, confirmed: store?.best?.board }));
    try {
      assert.equal(run.day, expectedDay);
      if (test.idle) assert.equal(run.points, 0); else assert.ok(run.points > 0);
      if (test.denied && !test.hold || test.localOnly) assert.equal(run.board, false);
      if (test.practice) { assert.deepEqual(calls, ["top"]); assert.equal(store.best, null); assert.deepEqual(store.days, {}); }
      else {
        assert.equal(eligible, !test.localOnly && !test.denied && test.name !== "retry");
        const expected = ["top", "runs"];
        if (!test.localOnly) expected.push("go");
        if (!test.localOnly && !test.denied) expected.push("finish");
        if (test.name === "retry") expected.push("runs");
        assert.deepEqual(calls, expected);
        if (test.name === "normal") assert.equal(run.rows, 1);
        if (test.top === yesterday) assert.equal(run.rows, 0);
        if (test.denied) assert.match(status, test.en ? /expired/i : test.go ? /no aceptó/i : /venci/i);
        if (test.idle) { assert.equal(test.service.status, 200); assert.equal(store.best, null); assert.deepEqual(store.days, {}); }
        else if (test.name === "cleared") assert.equal(store, null);
        else {
          const other = test.name === "different round" || test.name === "better";
          const confirmed = !test.localOnly && !test.denied && !test.finish && !other;
          assert.equal(store.days[expectedDay].board, confirmed);
          assert.equal(store.best.board, confirmed && test.name !== "tie");
          assert.equal(store.best.day, test.name === "tie" ? yesterday : expectedDay);
          assert.equal(store.best.points, run.points + (test.name === "better" ? 1000 : 0));
          if (confirmed) { assert.equal(test.service.status, 200); assert.equal(test.service.points, run.points); }
          if (test.name === "retry") assert.equal(await page.locator(".fv-table li").count(), 0);
        }
      }
    } catch (e) { failures.push([test.name, e.message]); }
    await page.evaluate(() => document.querySelector(".fv-buttons .quiet").click());
  }
  console.log("app errors and unexpected requests", errors);
  assert.deepEqual(errors, []);
  assert.deepEqual(failures, []);
} finally { await browser?.close(); await server?.close(); service?.close(); rmSync(dir, { recursive: true, force: true }); }
