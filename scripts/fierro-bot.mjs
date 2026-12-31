// Plays a whole Fierro viejo run in a real browser, with real key presses or
// real touches, and reports the score. It sees what a player sees: the pins of
// the map and its own truck. Used to tune the mission, to record the runs that
// the validator tests replay, and to take pictures and film.
//
//   node scripts/fierro-bot.mjs [--mobile] [--time dia|atardecer|noche] [--mode practice|daily]
//        [--api http://127.0.0.1:8787] [--name apodo]   play against a score service (no pictures: it is timing us)
//        [--shots dir] [--record file.json]              pictures along the run; the log and what the game showed
//        [--video dir --film 14,54 --fps 24]             every frame of a stretch as JPEG, for a film
//        [--film-pick 2]                                 instead of --film: the approach to the second thing and its pickup
//        [--cheat]                                       tries shortcuts, pause and forced jumps during the run
//        [--landscape]                                   a phone held sideways, 844 x 390
//        [--hide 40,20]                                  40 s into the run the tab is hidden for 20 s (see below)
//        [--query "at=-100,200"] [--card]                extra URL parameters; --card reads the start card and leaves
//        [--void 50]                                     50 s in, a forced 400 m jump: straight to the card of a void run
//        [--q medium] [--url http://...] [--seconds n] [--debug] [--draw] [--lazy]
//
// Software WebGL draws less than one frame a second, so the bench steps the game
// itself: 50 ms of game time per frame, never faster than the real clock, and it
// only draws the frames that are photographed. The game's code is not changed.
// Headless Chromium never hides a tab, so --hide does what hiding does: the page is told it
// is hidden, no frame is drawn, and the clock keeps running, one timer beat a second.
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdirSync, writeFileSync } from "node:fs";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf("--" + k); if (i < 0) return d; const v = a[i + 1]; a.splice(i, 2); return v; }, flag = (k) => { const i = a.indexOf("--" + k); if (i < 0) return false; a.splice(i, 1); return true; };
const landscape = flag("landscape"), mobile = flag("mobile") || landscape, time = opt("time", "dia"), mode = opt("mode", "practice"), api = opt("api", ""), shots = opt("shots", ""), video = opt("video", ""), record = opt("record", "");
const film = opt("film", "").split(",").map(Number), filmPick = +opt("film-pick", 0), fps = +opt("fps", 30), drawAll = flag("draw"), debug = flag("debug");
const seconds = +opt("seconds", 3600), q = opt("q", "medium"), port = +opt("port", 5197), name = opt("name", "bot"), lazy = flag("lazy"), cheat = flag("cheat");
const hide = opt("hide", "").split(",").map(Number), query = opt("query", ""), cardOnly = flag("card"); let voidAt = +opt("void", 0);
let url = opt("url", ""), server;
if (api) process.env.VITE_FIERRO_API = api;
if (!url) { server = await createServer({ server: { port, strictPort: false, hmr: false }, cacheDir: `.cache/vite-${port}`, logLevel: "error" }); await server.listen(); url = server.resolvedUrls.local[0]; }
if (shots) mkdirSync(shots, { recursive: true });
const size = landscape ? { width: 844, height: 390 } : mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
const browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu", "--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({ locale: "es-MX", viewport: size, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
await context.addInitScript(bench); // See scripts/bench.mjs: skips undrawn frames and can step the clock.
const page = await context.newPage(), log = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) log.push(m.type() + " " + m.text().slice(0, 400)); });
page.on("pageerror", (e) => log.push("page " + (e.stack ?? e.message).slice(0, 500)));
let sentLog = null, answer = null; const calls = [];
page.on("request", (r) => { if (/\/v1\//.test(r.url())) calls.push(r.method() + " " + new URL(r.url()).pathname.replace(/\/runs\/[^/]+/, "/runs/:id")); });
page.on("response", (r) => { if (/\/v1\//.test(r.url())) calls.push(String(r.status())); });
page.on("requestfailed", (r) => { if (/\/v1\//.test(r.url())) calls.push("failed"); });
page.on("request", (r) => { if (r.method() === "POST" && /\/v1\/runs\/[^/]+\/finish$/.test(r.url())) sentLog = r.postData(); });
page.on("response", async (r) => { if (/\/v1\/runs\/[^/]+\/finish$/.test(r.url()) && r.request().method() === "POST") answer = await r.text().catch(() => null); });

await page.goto(`${url}?qa=1&q=${q}&time=${time}${query ? "&" + query : ""}`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
await page.waitForTimeout(1500);
const shot = async (label) => { if (shots) await page.screenshot({ path: `${shots}/${label}.png`, timeout: 60000 }).catch((e) => log.push("shot " + e.message)); };
const frame0 = await page.evaluate(() => ({ ...window.__town.info }));
const jpeg = async (file) => { await page.screenshot({ path: file, type: "jpeg", quality: 88, timeout: 120000 }); };
// A picture needs frames that were really drawn.
const drawn = async (label) => {
  if (!shots) return;
  const held = await page.evaluate(() => window.__bench.virtual);
  await page.evaluate(() => { window.__bench.draw = true; });
  if (held) { await page.evaluate(() => { window.__bench.advance(); }); }
  else { const at = await page.evaluate(() => window.__bench.frames); await page.waitForFunction((at) => window.__bench.frames >= at + 2, at, { timeout: 120000, polling: 100 }).catch(() => {}); }
  await shot(label);
};

// The pilot. It runs in the page so that it reads the same frame it steers, but it only decides:
// the keys and the touches are pressed from outside, like a player's.
await page.evaluate(() => {
  const t = window.__town, g = t.g, graph = g.graph;
  const drivable = (e) => e.cls <= 5;
  const all = Array.from({ length: graph.nodes.length / 2 }, () => []); graph.edges.forEach((e, id) => { if (drivable(e)) { all[e.a].push(id); all[e.b].push(id); } });
  function route(x, z, heading, tx, tz) {
    const from = graph.nearest(x, z, 60, drivable), to = graph.nearest(tx, tz, 60, drivable);
    if (!from || !to) return null;
    const N = graph.nodes.length / 2, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), via = new Int32Array(N).fill(-1);
    const heap = []; const push = (d, n) => { heap.push([d, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const fe = from.edge, ahead = Math.sin(heading) * from.dx + Math.cos(heading) * from.dz > 0;
    // Like a player in a hurry: any street in either sense, but the wrong way costs more and so does turning round.
    const WRONG = 1.45, TURN = 45, w = (e, forward) => e.length * (e.cls >= 4 ? 1.15 : 1) * ((forward ? e.fwd : e.back) > 0 ? 1 : WRONG);
    const seed = (node, cost) => { if (cost < dist[node]) { dist[node] = cost; push(cost, node); } };
    seed(fe.b, (fe.length - from.along) * (fe.fwd > 0 ? 1 : WRONG) + (ahead ? 0 : TURN));
    seed(fe.a, from.along * (fe.back > 0 ? 1 : WRONG) + (ahead ? TURN : 0));
    const te = to.edge; let best = Infinity, end = -1;
    if (fe === te) { best = Math.abs(to.along - from.along) + ((to.along >= from.along) === ahead ? 0 : TURN); end = -2; }
    while (heap.length) {
      const [d, n] = pop(); if (d > dist[n]) continue; if (d > best) break;
      if (n === te.a && d + to.along < best) { best = d + to.along; end = n; }
      if (n === te.b && d + te.length - to.along < best) { best = d + te.length - to.along; end = n; }
      for (const id of all[n]) { const e = graph.edges[id]; const m = e.a === n ? e.b : e.a, c = d + w(e, e.a === n); if (c < dist[m]) { dist[m] = c; prev[m] = n; via[m] = id; push(c, m); } }
    }
    if (end === -1) return null;
    const pts = [], add = (e, fromS, toS) => { // Points of an edge between two distances along it, with its half width.
      const p = e.pts, n = p.length / 2; let s = 0; const out = []; const o = { x: 0, z: 0, dx: 0, dz: 0 };
      const side = e.fwd > 0 && e.back > 0 ? 1 : (toS >= fromS ? e.fwd : e.back) > 0 ? 0 : 1.3;
      graph.at(e, fromS, o); out.push([o.x, o.z, e.half, side]);
      const lo = Math.min(fromS, toS), hi = Math.max(fromS, toS), mid = [];
      for (let i = 1; i < n; i++) { s += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); if (s > lo + .5 && s < hi - .5) mid.push([p[i * 2], p[i * 2 + 1], e.half, side]); }
      if (toS < fromS) mid.reverse(); out.push(...mid); graph.at(e, toS, o); out.push([o.x, o.z, e.half, side]); return out;
    };
    if (end === -2) pts.push(...add(fe, from.along, to.along));
    else {
      const chain = []; for (let n = end; prev[n] >= 0; n = prev[n]) chain.push([via[n], prev[n]]); chain.reverse();
      let first = end; if (chain.length) first = chain[0][1];
      pts.push(...add(fe, from.along, first === fe.b ? fe.length : 0));
      for (const [id, n0] of chain) { const e = graph.edges[id]; pts.push(...(e.a === n0 ? add(e, 0, e.length) : add(e, e.length, 0))); }
      pts.push(...add(te, end === te.a ? 0 : te.length, to.along));
    }
    // Keep to the right on two-way streets, and finish in the lane beside the thing.
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], n = pts[Math.min(pts.length - 1, i + 1)], b = pts[Math.max(0, i - 1)], dx = n[0] - b[0], dz = n[1] - b[1], l = Math.hypot(dx, dz) || 1;
      const off = Math.min(p[2] * .5 * p[3], 2.8); out.push([p[0] - (dz / l) * off, p[1] + (dx / l) * off]);
    }
    // Stop in the lane on the thing's side. The curb is climbed only when the thing is out of reach from the street.
    const lx = to.x, lz = to.z, sx = tx - lx, sz = tz - lz, sl = Math.hypot(sx, sz) || 1, inLane = Math.max(sl - 7.4, Math.min(to.edge.half * .5, Math.max(0, sl - 3)));
    out[out.length - 1] = [lx + (sx / sl) * inLane, lz + (sz / sl) * inLane];
    return { pts: out, length: best };
  }
  let plan = null, target = -1, stuck = 0, backing = 0, about = 0, fails = 0, wait = 0, last = { x: 0, z: 0 }, replan = 0, lastItems = -1;
  window.__bot = {
    tick() {
      const clock = performance.now() / 1000, dt = Math.min(.2, clock - (this.at ?? clock)); this.at = clock;
      const f = t.fierro.peek(); if (!f || f.phase !== "run") return { steer: 0, gas: 0, brake: 0, phase: f?.phase ?? "none", f };
      const x = g.focus.x, z = g.focus.z, h = g.heading, v = g.speed;
      replan -= dt;
      if (!plan || f.items !== lastItems || !f.active.some((i) => i.index === target) || replan < 0) {
        const keep = f.items === lastItems && f.active.some((i) => i.index === target) ? target : -1; // One thing at a time: no changing of mind on the way.
        lastItems = f.items; replan = 5; let bestScore = -1; plan = null;
        const value = [60, 80, 100, 120, 160, 190, 250];
        for (const it of f.active) {
          if (keep >= 0 && it.index !== keep) continue;
          if (Math.hypot(it.x - x, it.z - z) > 1500) continue;
          const r = route(x, z, h, it.x, it.z); if (!r) continue;
          const s = (value[it.kind] * (f.chain >= 0 ? 1.5 : 1) + 110) / (r.length + 45);
          if (s > bestScore) { bestScore = s; plan = r; target = it.index; plan.item = it; plan.i = 0; }
        }
      }
      if (!plan) return { steer: 0, gas: 0, brake: 1, phase: "lost", f };
      const it = plan.item, gap = Math.hypot(it.x - x, it.z - z);
      // Reverse out of trouble, then ask for the street back.
      if (backing > 0) { backing -= dt; return { steer: backing > .5 ? Math.sign(plan.err || 1) : 0, gas: 0, brake: 1, phase: "back", f, reset: false }; }
      if (wait > 0) wait -= dt;
      const moved = Math.hypot(x - last.x, z - last.z); if (moved > 1.2) { last = { x, z }; stuck = 0; } else stuck += dt;
      if (stuck > 2.2 && gap > 9.5) { stuck = 0; last = { x, z }; if (++fails >= 3) { fails = 0; plan = null; return { steer: 0, gas: 0, brake: 0, phase: "reset", f, reset: true }; } backing = 1.5; plan = null; replan = 0; return { steer: 0, gas: 0, brake: 1, phase: "back", f }; }
      if (moved > 1.2) fails = Math.max(0, fails - .02);
      // Pure pursuit on the polyline.
      const p = plan.pts; let i = plan.i;
      while (i < p.length - 2) { const ax = p[i + 1][0] - p[i][0], az = p[i + 1][1] - p[i][1], u = ((x - p[i][0]) * ax + (z - p[i][1]) * az) / (ax * ax + az * az || 1); if (u > 1) i++; else break; }
      plan.i = i;
      const look = 5.5 + v * .75; let rest = look, j = i, px = p[j + 1 < p.length ? j + 1 : j][0], pz = p[j + 1 < p.length ? j + 1 : j][1];
      { const ax = p[i + 1][0] - p[i][0], az = p[i + 1][1] - p[i][1], l = Math.hypot(ax, az) || 1, u = Math.max(0, Math.min(1, ((x - p[i][0]) * ax + (z - p[i][1]) * az) / (l * l))); let cx = p[i][0] + ax * u, cz = p[i][1] + az * u, left = l * (1 - u); j = i;
        while (rest > left && j < p.length - 2) { rest -= left; j++; cx = p[j][0]; cz = p[j][1]; left = Math.hypot(p[j + 1][0] - cx, p[j + 1][1] - cz); }
        const ex = p[j + 1][0] - cx, ez = p[j + 1][1] - cz, el = Math.hypot(ex, ez) || 1, k = Math.min(1, rest / el); px = cx + ex * k; pz = cz + ez * k; }
      let err = Math.atan2(px - x, pz - z) - h; err -= Math.PI * 2 * Math.round(err / (Math.PI * 2)); plan.err = err;
      // The street is behind: turn round in three moves instead of circling into the walls.
      if (about > 0 || (Math.abs(err) > 1.75 && v < 7)) {
        if (about <= 0) about = 2.9; about -= dt; if (Math.abs(err) < .9) about = 0;
        const back = about > 0 && about < 1.5; last = { x, z }; stuck = 0;
        return { steer: back ? Math.sign(err) : -Math.sign(err), gas: back ? 0 : v < 3.6 ? 1 : 0, brake: back ? 1 : 0, phase: "about", f, gap, v, want: 3.6 };
      }
      // Speed: what every bend ahead allows from here, braking gently, and a crawl beside the thing.
      let want = Math.abs(err) > 1.1 ? 4.5 : Math.abs(err) > .6 ? 8 : 21, run = Math.hypot(p[j + 1][0] - x, p[j + 1][1] - z), toEnd = run;
      for (let k = j; k < p.length - 2 && run < 140; k++) {
        let d = Math.atan2(p[k + 2][0] - p[k + 1][0], p[k + 2][1] - p[k + 1][1]) - Math.atan2(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]); d = Math.abs(d - Math.PI * 2 * Math.round(d / (Math.PI * 2)));
        const corner = d < .12 ? 21 : d < .35 ? 14 : d < .9 ? 8.5 : 6;
        want = Math.min(want, Math.sqrt(corner * corner + 2 * 3.4 * Math.max(0, run - 4)));
        run += Math.hypot(p[k + 2][0] - p[k + 1][0], p[k + 2][1] - p[k + 1][1]);
      }
      for (let k = j + 1; k < p.length - 1; k++) toEnd += Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);
      want = Math.min(want, Math.sqrt(2.9 * 2.9 + 2 * 4.2 * Math.max(0, Math.min(gap - 7.5, toEnd))));
      if (gap < 8.2) want = Math.min(want, 2.6);
      if (f.holding === it.index) want = 0; // It is being loaded: wait for it.
      const steer = Math.max(-1, Math.min(1, -err * 2.1)); // A growing heading is a left turn here.
      return { steer, gas: v < want - .4 ? 1 : 0, brake: v > want + 1.2 ? 1 : 0, phase: "drive", f, gap, v, want };
    },
  };
});

// Open the mission from the pause menu, the way a player does.
const tap = async (selector) => { const b = page.locator(selector).first(); await b.waitFor({ state: "visible", timeout: 20000 }); if (mobile) await b.tap(); else await b.click(); };
if (mobile) await tap("#ui .bar .pauseb"); else await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await openPauseActivities(page, mobile);
await tap("#ui .pause .menu button:has-text('Fierro viejo')");
await page.locator(".fv-card[data-kind=start]").waitFor({ state: "visible", timeout: 30000 });
await page.waitForTimeout(api ? 2500 : 500); await shot("01-inicio");
const startCard = await page.evaluate(() => { const c = document.querySelector(".fv-card[data-kind=start]"); return { buttons: [...c.querySelectorAll("button")].map((b) => b.textContent + (b.disabled ? " (apagado)" : "")), note: c.querySelector(".fv-note")?.textContent, best: [...c.querySelectorAll(".fv-best:not([hidden]) li")].map((d) => d.textContent), nick: c.querySelector("input") ? { value: c.querySelector("input").value, placeholder: c.querySelector("input").placeholder, says: c.querySelector(".fv-who small")?.textContent } : null, fits: c.scrollHeight <= c.clientHeight + 1, box: [Math.round(c.getBoundingClientRect().width), Math.round(c.getBoundingClientRect().height), innerWidth, innerHeight] }; });
console.log("start card", JSON.stringify(startCard));
if (cardOnly) {
  // The daily button must be dead, not only grey: press it anyway.
  const dead = await page.evaluate(() => { const b = document.querySelector(".fv-card button.main"); const was = b.disabled; b.click(); return was; });
  await page.waitForTimeout(1500);
  const still = await page.evaluate(() => ({ phase: window.__town.fierro.peek()?.phase ?? "card", card: document.querySelector(".fv-card")?.dataset.kind, x: Math.round(window.__town.g.focus.x), z: Math.round(window.__town.g.focus.z), vehicle: window.__town.g.vehicle }));
  console.log(JSON.stringify({ query, dailyButtonOff: dead, afterPressingIt: still, calls, log: [...new Set(log)].slice(0, 8) }, null, 1));
  await context.close(); await browser.close(); await server?.close(); process.exit(0);
}
if (api) await page.locator(".fv-card input").fill(name).catch(() => {});
// With test parameters the daily button is dead. A tampered page can wake it up: it must still be only a practice.
if (mode === "daily" && startCard.buttons[0].includes("apagado")) await page.evaluate(() => { const b = document.querySelector(".fv-card button.main"); b.disabled = false; b.click(); });
else await tap(mode === "daily" ? ".fv-card button.main" : ".fv-card button:has-text('Práctica')");
try { await page.waitForFunction(() => ["count", "run"].includes(window.__town.fierro.peek()?.phase), null, { timeout: 60000 }); }
catch (e) { await shot("fallo"); console.log("never started", await page.evaluate(() => ({ peek: window.__town.fierro.peek(), card: document.querySelector(".fv-card")?.textContent, mode: window.__town.g.mode, vehicle: window.__town.g.vehicle })), log); await browser.close(); await server?.close(); process.exit(1); }
await page.waitForTimeout(1200); await shot("02-salida");

// Hands. Keyboard: W S A D. Touch: the left thumb on the stick, the right one on gas or brake.
const cdp = mobile ? await context.newCDPSession(page) : null;
const held = new Set(), keyFor = { gas: "KeyW", brake: "KeyS", left: "KeyA", right: "KeyD" };
let thumb = null, foot = null, pedal = "";
async function hands(c, n) {
  if (!mobile) {
    const duty = Math.round(Math.min(1, Math.abs(c.steer) * 1.25) * 3), on = n % 3 < duty;
    const want = new Set(); if (c.gas) want.add("gas"); if (c.brake) want.add("brake"); if (on && c.steer > .08) want.add("right"); if (on && c.steer < -.08) want.add("left");
    for (const k of [...held]) if (!want.has(k)) { held.delete(k); await page.keyboard.up(keyFor[k]); }
    for (const k of want) if (!held.has(k)) { held.add(k); await page.keyboard.down(keyFor[k]); }
    return;
  }
  const box = async (s) => { const r = await page.locator(s).first().boundingBox(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; };
  // CDP: start and move take every finger that is down; end takes the finger that lifts.
  const home = { x: landscape ? 96 : 78, y: size.height - (landscape ? 110 : 150), id: 1 }, touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const stick = { x: Math.round(home.x + Math.max(-1, Math.min(1, c.steer)) * 46), y: home.y, id: 1 };
  const next = c.brake ? "brake" : c.gas ? "gas" : "";
  if (!thumb) { await touch("touchStart", home, ...(foot ? [foot] : [])); thumb = home; }
  if (next !== pedal) {
    if (foot) { await touch("touchEnd", foot); foot = null; }
    if (next) { const b = await box("#ui .thumbs .pad." + next); if (b) { foot = { x: Math.round(b.x), y: Math.round(b.y), id: next === "gas" ? 2 : 3 }; await touch("touchStart", thumb, foot); } }
    pedal = next;
  }
  await touch("touchMove", stick, ...(foot ? [foot] : [])); thumb = stick;
}
async function release() {
  if (!mobile) { for (const k of [...held]) { held.delete(k); await page.keyboard.up(keyFor[k]); } return; }
  if (thumb || foot) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {}); thumb = null; foot = null; pedal = "";
}

// Pictures cost seconds of real time each: none on a run that the score service is timing.
// --cheat: what a player who wants a shortcut would try, and then what a tampered page would do.
const tried = [], todo = !cheat ? [] : [
  [10, "atajos", async () => {
    const snap = () => page.evaluate(() => { const g = window.__town.g; return { x: g.focus.x, z: g.focus.z, vehicle: g.vehicle, mode: g.mode, paused: g.paused, modal: !!document.querySelector("#ui .modal.open, #ui .atlas.open, #ui .garage.open, #ui .passport.open") }; });
    const a = await snap();
    await page.evaluate(() => { const g = window.__town.g; g.emit("teleport", { id: "zocalo", es: "", en: "", sub: "", x: g.focus.x + 600, z: g.focus.z + 600, heading: 0 }); g.emit("vehicle", "vocho"); g.emit("action"); g.emit("photo"); });
    for (const key of ["KeyL", "KeyT", "KeyC", "Tab", "KeyP", "KeyE", "KeyQ", "Enter"]) { await page.keyboard.press(key); await page.evaluate(() => { window.__bench.advance(); }); }
    const b = await snap();
    return { moved: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(1), vehicle: b.vehicle, mode: b.mode, paused: b.paused, modal: b.modal, ok: Math.hypot(b.x - a.x, b.z - a.z) < 25 && b.vehicle === "fierro" && b.mode === a.mode && !b.modal && !b.paused };
  }],
  [20, "pausa", async () => {
    const left = () => page.evaluate(() => window.__town.fierro.peek().left);
    const a = await left(); await page.keyboard.press("Escape");
    for (let i = 0; i < 100; i++) await page.evaluate(() => { window.__bench.advance(); });
    const paused = await page.evaluate(() => window.__town.g.paused), b = await left();
    await page.keyboard.press("Escape"); await page.evaluate(() => { window.__bench.advance(); });
    return { paused, clockRanSeconds: +(a - b).toFixed(1), ok: paused && a - b > 4.5 };
  }],
  [35, "brinco de 30 m con el candado quitado", async () => {
    const a = await page.evaluate(() => { const g = window.__town.g, f = window.__town.fierro.peek(), lock = g.lock; g.lock = undefined; g.emit("teleport", { id: "x", es: "", en: "", sub: "", x: g.focus.x + Math.sin(g.heading) * 30, z: g.focus.z + Math.cos(g.heading) * 30, heading: g.heading }); g.lock = lock; return { resets: f.resets, left: f.left }; });
    for (let i = 0; i < 40; i++) await page.evaluate(() => { window.__bench.advance(); });
    const b = await page.evaluate(() => { const f = window.__town.fierro.peek(); return { resets: f.resets, left: f.left }; });
    return { resets: [a.resets, b.resets], clockLostSeconds: +(a.left - b.left).toFixed(1), ok: b.resets === a.resets + 1 && a.left - b.left > 11 };
  }],
  [55, "brinco de 400 m con el candado quitado", async () => {
    await page.evaluate(() => { const g = window.__town.g, lock = g.lock; g.lock = undefined; g.emit("teleport", { id: "x", es: "", en: "", sub: "", x: g.focus.x + 400, z: g.focus.z, heading: g.heading }); g.lock = lock; });
    for (let i = 0; i < 40; i++) await page.evaluate(() => { window.__bench.advance(); });
    return { note: "the end card must say the run is void", ok: true };
  }],
];
const t0 = Date.now(), marks = api ? [] : [[4, "03-arranque"], [40, "04-primeras"], [110, "05-media-carga"], [190, "06-pila"], [262, "07-pila-alta"]];
let pickFilm = 0, pickEnd = 0, n = 0, lastPhase = "", stats = [], resetsAsked = 0, lastPrint = 0, filming = false, filmed = 0, sawRun = false, paceAt = Date.now(), paced = 0, late = 0;
const STEP = 50; // 20 frames of game time a second: six physics steps each.
if (video) mkdirSync(video + "/frames", { recursive: true });
// From here the bench calls the game's frames itself, 50 ms of game time each and never faster than the real clock.
await page.evaluate(([on, step]) => { window.__bench.draw = on; window.__bench.js.length = 0; window.__bench.hold(true, step); }, [drawAll, STEP]);
for (;;) {
  const now = Date.now();
  const c = await page.evaluate(() => { window.__bench.advance(); const r = window.__bot.tick(); return { ...r, info: { ...window.__town.info }, input: [window.__town.g.input.gas, window.__town.g.input.brake, +window.__town.g.input.x.toFixed(2), window.__town.g.paused, window.__town.g.mode] }; });
  const run = c.f?.phase === "run" ? 300 - c.f.left : -1; if (run >= 0) sawRun = true;
  if (c.phase !== lastPhase && ["reset", "lost", "none"].includes(c.phase)) console.log(run.toFixed(1) + "s", c.phase);
  if (debug && n % 20 === 0) console.log(run.toFixed(1), c.phase, JSON.stringify({ steer: +(c.steer ?? 0).toFixed(2), gas: c.gas, brake: c.brake, v: +(c.v ?? 0).toFixed(1), want: +(c.want ?? 0).toFixed(1), gap: +(c.gap ?? 0).toFixed(0), held: [...held], input: c.input }));
  lastPhase = c.phase;
  if ((sawRun && c.f?.phase !== "run" && c.f?.phase !== "count") || c.phase === "none" || (now - t0) / 1000 > seconds || pickFilm === 3) break;
  if (c.reset) { await release(); if (mobile) await page.evaluate(() => document.querySelector(".fv-reset")?.click()); else await page.keyboard.press("KeyZ"); resetsAsked++; }
  else if (lazy && c.f?.phase === "run") await release(); else await hands(c, n);
  if (hide[1] > 0 && run >= hide[0]) {
    // The tab goes to the back: inputs are let go by the game itself, nothing is drawn, the clock runs on.
    await release();
    const snap = () => page.evaluate(() => { const f = window.__town.fierro.peek(), g = window.__town.g; return { left: +f.left.toFixed(2), tick: f.tick, x: +g.focus.x.toFixed(1), z: +g.focus.z.toFixed(1), points: f.points, items: f.items, phase: f.phase, input: [g.input.gas, g.input.brake, +g.input.x.toFixed(2)] }; });
    const before = await snap();
    await page.evaluate(() => { for (const [k, v] of [["hidden", true], ["visibilityState", "hidden"]]) Object.defineProperty(document, k, { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); });
    for (let s = 0; s < hide[1]; s++) { await new Promise((r) => setTimeout(r, 1000)); await page.evaluate(() => { window.__bench.now += 1000; }); }
    const hidden = await snap();
    await page.evaluate(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange")); });
    await page.evaluate(() => { window.__bench.advance(); }); const back = await snap();
    const r = { seconds: hide[1], before, whileHidden: hidden, firstFrameBack: back, clockLost: +(before.left - back.left).toFixed(1), ticksGained: back.tick - before.tick, moved: +Math.hypot(back.x - before.x, back.z - before.z).toFixed(1) };
    tried.push({ try: "pestaña oculta", ...r, ok: r.clockLost >= hide[1] - .5 && r.ticksGained <= 40 && r.moved < 8 && back.items === before.items });
    console.log(run.toFixed(1) + "s", "hidden tab", JSON.stringify(tried[tried.length - 1])); hide[1] = 0; paceAt = Date.now(); paced = 0;
  }
  if (voidAt && run >= voidAt) { await release(); await page.evaluate(() => { const g = window.__town.g, lock = g.lock; g.lock = undefined; g.emit("teleport", { id: "x", es: "", en: "", sub: "", x: g.focus.x + 400, z: g.focus.z, heading: g.heading }); g.lock = lock; }); voidAt = 0; }
  if (todo.length && run >= todo[0][0]) { const [, label, act] = todo.shift(); await release(); const r = await act(); tried.push({ try: label, ...r }); console.log(run.toFixed(1) + "s", label, JSON.stringify(r)); paceAt = Date.now(); paced = 0; }
  if (run >= 0) stats.push(c.info.calls, c.info.triangles);
  // Film a stretch: every frame is drawn and saved, at the film's own frame rate.
  // --film-pick n: from 30 m before thing number n until three seconds after it is on the truck.
  if (filmPick && c.f?.phase === "run") { if (!pickFilm && c.f.items === filmPick - 1 && c.gap < 30 && c.phase === "drive") pickFilm = 1; if (pickFilm === 1 && c.f.items >= filmPick) { pickFilm = 2; pickEnd = run + 3; } if (pickFilm === 2 && run > pickEnd) pickFilm = 3; }
  const want = !!video && (filmPick ? pickFilm === 1 || pickFilm === 2 : run >= film[0] && run < film[1]);
  if (want !== filming) { filming = want; await page.evaluate(([on, step, all]) => { window.__bench.step = step; window.__bench.draw = on || all; }, [want, want ? 1000 / fps : STEP, drawAll]); console.log(run.toFixed(1) + "s", want ? "filming" : "filmed " + filmed + " frames"); paceAt = Date.now(); paced = 0; }
  if (filming) await jpeg(`${video}/frames/${String(filmed++).padStart(5, "0")}.jpg`);
  else {
    if (marks.length && run > marks[0][0]) { await drawn(marks.shift()[1]); await page.evaluate((all) => { window.__bench.draw = all; }, drawAll); paceAt = Date.now(); paced = 0; }
    const ahead = paceAt + ++paced * STEP - Date.now();
    if (ahead > 0) await new Promise((r) => setTimeout(r, ahead)); else late = Math.max(late, -ahead);
  }
  if (now - lastPrint > 30000) { lastPrint = now; console.log(((now - t0) / 1000).toFixed(0) + "s real", JSON.stringify({ left: c.f?.left?.toFixed(0), points: c.f?.points, items: c.f?.items, chain: c.f?.chain, resets: c.f?.resets, calls: c.info.calls, phase: c.phase, behindMs: Math.round(late) })); }
  n++;
}
await release();
if (pickFilm === 3) { console.log("filmed", filmed, "frames of pickup number", filmPick); await context.close(); await browser.close(); await server?.close(); process.exit(0); }
if ((Date.now() - t0) / 1000 > seconds) { console.log("stopped after", seconds, "seconds, as asked", JSON.stringify({ calls, run: await page.evaluate(() => { const f = window.__town.fierro.peek(); return f && { phase: f.phase, board: f.board, items: f.items, left: Math.round(f.left) }; }), log: [...new Set(log)].slice(0, 8) })); await context.close(); await browser.close(); await server?.close(); process.exit(0); }
const during = await page.evaluate(() => { const b = window.__bench; b.hold(false); b.draw = true; const js = b.js.slice().sort((x, y) => x - y); b.js.length = 0; return { frames: js.length, jsMsMedian: +(js[js.length >> 1] ?? 0).toFixed(1), jsMsP90: +(js[Math.floor(js.length * .9)] ?? 0).toFixed(1) }; });
await page.locator(".fv-card[data-kind=end]").waitFor({ state: "visible", timeout: 240000 }).catch(() => log.push("no end card"));
await page.waitForTimeout(api ? 4000 : 1500); await drawn("08-final");
const result = await page.evaluate(() => { const c = document.querySelector(".fv-card[data-kind=end]"); return c && { title: c.querySelector("h2")?.textContent, stats: [...c.querySelectorAll(".fv-stats div")].map((d) => d.textContent), things: [...c.querySelectorAll(".fv-legend span")].map((d) => d.textContent), notes: [...c.querySelectorAll(".fv-note")].map((d) => d.textContent).filter(Boolean), top: [...c.querySelectorAll(".fv-table li")].map((d) => d.textContent) }; });
const runLog = await page.evaluate(() => window.__town.fierro.peek()?.log ?? null);
// The share card, saved the way a browser without a share sheet saves it.
if (shots) {
  const got = page.waitForEvent("download", { timeout: 30000 }).catch(() => null);
  await tap(".fv-card button:has-text('Compartir')").catch(() => log.push("no share button"));
  const file = await got; if (file) await file.saveAs(`${shots}/09-tarjeta.png`); else log.push("no share card");
}
// The same street with the mission gone: what the run costs on top of the city.

await tap(".fv-card button.quiet").catch(() => log.push("no exit button"));
await page.evaluate(() => { window.__bench.draw = false; window.__bench.js.length = 0; });
await page.waitForTimeout(6000);
const after = await page.evaluate(() => { const b = window.__bench, js = b.js.slice().sort((x, y) => x - y); return { frames: js.length, jsMsMedian: +(js[js.length >> 1] ?? 0).toFixed(1), jsMsP90: +(js[Math.floor(js.length * .9)] ?? 0).toFixed(1), calls: window.__town.info.calls, triangles: window.__town.info.triangles, lock: !!window.__town.fierro.active() }; });
const tail = stats.slice(-400), mean = (l) => l.length ? Math.round(l.reduce((s, v) => s + v, 0) / l.length) : 0;
console.log(JSON.stringify({ mobile, landscape, time, mode, q, result, ...(tried.length && { tried }), calls, resetsAsked, filmed, during: { ...during, calls: mean(tail.filter((_, i) => i % 2 === 0)), triangles: mean(tail.filter((_, i) => i % 2 === 1)) }, after, board: answer && JSON.parse(answer), log: [...new Set(log)].slice(0, 12) }, null, 1));
// What the game showed goes with the log: the tests check that the service counts the same.
if (record && runLog) { const num = (t) => +String(t ?? "").replace(/\D/g, ""); const body = JSON.stringify({ day: runLog.day, mode: runLog.mode, shown: { points: num(result?.stats?.[0]), items: num(result?.stats?.[1]) }, route: runLog.route, log: runLog.log }); writeFileSync(record, body); console.log("recorded", record, body.length, "bytes"); }
await context.close(); await browser.close(); await server?.close();
process.exit(0);
