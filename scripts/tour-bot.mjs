// Walks up the Chapultepec ramp and travels to landmarks in a real browser, the way a
// player does: W and a mouse drag for the walk, the passport (L) and its cards for travel.
//
//   node scripts/tour-bot.mjs [--url http://...] [--chrome] [--mobile] [--time dia|noche] [--q medium] [--out dir]
//        [--hill]                         from the foot of the ramp to the castle gate
//        [--arrivals id,id,...]           fast travel to each landmark, a picture of every arrival
//        [--film 2,9] [--film-arrival id] [--fps 24]   frames of a stretch of the walk, or of one arrival, as JPEG
//
// Like fierro-bot.mjs it steps the game itself (scripts/bench.mjs), because software WebGL
// draws less than a frame a second: 50 ms of game time per frame, drawn only when photographed.
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import { bench } from "./bench.mjs";

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf("--" + k); if (i < 0) return d; const v = a[i + 1]; a.splice(i, 2); return v; }, flag = (k) => { const i = a.indexOf("--" + k); if (i < 0) return false; a.splice(i, 1); return true; };
const mobile = flag("mobile"), hill = flag("hill"), time = opt("time", "dia"), q = opt("q", "medium"), out = opt("out", ""), port = +opt("port", 5196), fps = +opt("fps", 24), debug = flag("debug");
const arrivals = opt("arrivals", "").split(",").filter(Boolean), film = opt("film", "").split(",").map(Number), filmArrival = opt("film-arrival", "");
let url = opt("url", ""), server;
if (!url) {
  const { createServer } = await import("vite");
  server = await createServer({ server: { port, strictPort: false, hmr: false }, cacheDir: `.cache/vite-${port}`, logLevel: "error" });
  await server.listen();
  url = server.resolvedUrls.local[0];
}
if (out) mkdirSync(out, { recursive: true });
const size = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
const browser = await chromium.launch(flag("chrome") ? { channel: "chrome" } :
  { args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
const context = await browser.newContext({ locale: "es-MX", viewport: size, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
await context.addInitScript(bench);
const page = await context.newPage(), log = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) log.push(m.type() + " " + m.text().slice(0, 300)); });
page.on("pageerror", (e) => log.push("page " + (e.stack ?? e.message).slice(0, 400)));

// The ramp, foot first: the line that test-chapultepec.mjs walks without a browser.
const RAMP = [[-1331.71, 727.71], [-1337.893, 732.405], [-1343.585, 737.616], [-1348.573, 743.564], [-1353.33, 749.736], [-1358.431, 755.507], [-1364.386, 760.314], [-1371.175, 764.073], [-1378.519, 766.935], [-1386.138, 769.056], [-1393.816, 770.621], [-1401.484, 771.895], [-1409.098, 773.15], [-1416.611, 774.662], [-1423.98, 776.695], [-1431.24, 779.203], [-1438.519, 781.787], [-1445.947, 784.027], [-1453.657, 785.504], [-1461.707, 785.787], [-1469.497, 784.348], [-1476.085, 780.609], [-1480.949, 774.577], [-1484.438, 767.45], [-1487.11, 760.21]];
const wrap = (r) => r - Math.PI * 2 * Math.round(r / (Math.PI * 2));
const jpeg = (file) => page.screenshot({ path: file, type: "jpeg", quality: 88, timeout: 120000 });
const state = () => page.evaluate(() => { const g = window.__town.g; return { x: g.focus.x, y: g.focus.y, z: g.focus.z, heading: g.heading, speed: g.speed, mode: g.mode, info: { ...window.__town.info } }; });
const step = () => page.evaluate(() => { window.__bench.advance(); const g = window.__town.g; return { x: g.focus.x, y: g.focus.y, z: g.focus.z, heading: g.heading, speed: g.speed, mode: g.mode }; });
const drawn = async (file) => { // A picture needs a frame that was really drawn.
  if (!out) return;
  const held = await page.evaluate(() => { window.__bench.draw = true; return window.__bench.virtual; });
  if (held) await page.evaluate(() => { window.__bench.advance(); window.__bench.advance(); });
  else { const at = await page.evaluate(() => window.__bench.frames); await page.waitForFunction((at) => window.__bench.frames >= at + 3, at, { timeout: 180000, polling: 100 }).catch(() => {}); }
  await page.screenshot({ path: `${out}/${file}`, timeout: 120000 }).catch((e) => log.push("shot " + e.message));
  await page.evaluate(() => { window.__bench.draw = false; });
};
const result = { mobile, time, q };
const start = hill ? `&at=${(RAMP[0][0] + 6.4).toFixed(1)},${(RAMP[0][1] - 4.8).toFixed(1)},${(Math.atan2(RAMP[1][0] - RAMP[0][0], RAMP[1][1] - RAMP[0][1]) + Math.PI * 2).toFixed(3)}` : "";
await page.goto(`${url}?qa=1&q=${q}&time=${time}${start}`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
await page.waitForTimeout(2500);
await page.evaluate(() => { window.__bench.draw = false; });

if (hill) {
  await drawn("cerro-01-pie.jpg".replace(".jpg", ".png"));
  const first = await state(), cx = size.width / 2, cy = size.height * .45;
  await page.evaluate(() => { window.__bench.hold(true, 50); });
  await page.mouse.move(cx, cy); await page.keyboard.down("KeyW");
  let n = 0, t = 0, at = 0, mx = cx, last = first, maxStep = 0, slow = 0, filmed = 0, filming = false, dragging = false, shots = [[.33, "cerro-02-subida.png"], [.66, "cerro-03-curva.png"]];
  const lengths = [0]; for (let i = 1; i < RAMP.length; i++) lengths.push(lengths[i - 1] + Math.hypot(RAMP[i][0] - RAMP[i - 1][0], RAMP[i][1] - RAMP[i - 1][1]));
  const total = lengths[lengths.length - 1];
  if (film[1] > 0 && out) mkdirSync(out + "/frames-cerro", { recursive: true });
  for (; n < 6000; n++) {
    const s = await step(); t += (filming ? 1000 / fps : 50) / 1000;
    // Where we are along the ramp, and a point a few metres further up to walk towards.
    while (at < RAMP.length - 2) { const ax = RAMP[at + 1][0] - RAMP[at][0], az = RAMP[at + 1][1] - RAMP[at][1], u = ((s.x - RAMP[at][0]) * ax + (s.z - RAMP[at][1]) * az) / (ax * ax + az * az); if (u > 1) at++; else break; }
    const ax = RAMP[at + 1][0] - RAMP[at][0], az = RAMP[at + 1][1] - RAMP[at][1], u = Math.max(0, Math.min(1, ((s.x - RAMP[at][0]) * ax + (s.z - RAMP[at][1]) * az) / (ax * ax + az * az)));
    const along = lengths[at] + u * (lengths[at + 1] - lengths[at]); let aim = along + 4.5, k = at; while (k < RAMP.length - 2 && lengths[k + 1] < aim) k++;
    const v = Math.min(1, Math.max(0, (aim - lengths[k]) / (lengths[k + 1] - lengths[k]))), tx = RAMP[k][0] + (RAMP[k + 1][0] - RAMP[k][0]) * v, tz = RAMP[k][1] + (RAMP[k + 1][1] - RAMP[k][1]) * v;
    const err = wrap(Math.atan2(tx - s.x, tz - s.z) - s.heading), off = Math.abs((s.x - RAMP[at][0]) * az - (s.z - RAMP[at][1]) * ax) / Math.hypot(ax, az);
    // Turn the camera with a drag, as a player does; walking follows the camera. A growing heading is a left turn: drag left.
    if (Math.abs(err) > .03) {
      if (!dragging) { await page.mouse.down(); dragging = true; }
      const dx = Math.max(-28, Math.min(28, -err * 120)); mx += dx; if (mx < 60 || mx > size.width - 60) { await page.mouse.up(); mx = cx; await page.mouse.move(mx, cy); await page.mouse.down(); } else await page.mouse.move(mx, cy);
    } else if (dragging) { await page.mouse.up(); dragging = false; }
    if (n > 20) { maxStep = Math.max(maxStep, Math.abs(s.y - last.y)); if (s.speed < .3) slow++; }
    last = s;
    if (debug && n % 20 === 0) console.log(t.toFixed(1), JSON.stringify({ along: +along.toFixed(1), y: +s.y.toFixed(2), err: +err.toFixed(2), off: +off.toFixed(1), speed: +s.speed.toFixed(1), heading: +s.heading.toFixed(2) }));
    const want = !!out && film[1] > 0 && t >= film[0] && t < film[1];
    if (want !== filming) { filming = want; await page.evaluate(([on, ms]) => { window.__bench.step = ms; window.__bench.draw = on; }, [want, want ? 1000 / fps : 50]); }
    if (filming) await jpeg(`${out}/frames-cerro/${String(filmed++).padStart(5, "0")}.jpg`);
    else if (shots.length && along > total * shots[0][0]) await drawn(shots.shift()[1]);
    if (Math.hypot(s.x - RAMP[RAMP.length - 1][0], s.z - RAMP[RAMP.length - 1][1]) < 2.5) break;
  }
  if (dragging) await page.mouse.up(); await page.keyboard.up("KeyW");
  for (let i = 0; i < 12; i++) await step();
  const end = await state(); await drawn("cerro-04-cima.png");
  await page.evaluate(() => { window.__bench.hold(false); });
  result.hill = { reached: Math.hypot(end.x - RAMP[RAMP.length - 1][0], end.z - RAMP[RAMP.length - 1][1]) < 4, seconds: +t.toFixed(1), rampMetres: +total.toFixed(0), from: { y: +first.y.toFixed(2) }, to: { x: +end.x.toFixed(1), z: +end.z.toFixed(1), y: +end.y.toFixed(2) }, biggestStepPerFrame: +maxStep.toFixed(3), framesStandingStill: slow, filmed };
  console.log("hill", JSON.stringify(result.hill));
}

if (arrivals.length) {
  const views = JSON.parse(readFileSync(new URL("../src/core/viewpoints.json", import.meta.url), "utf8"));
  // A trip back to the current spot must still dispatch a travel event.
  const sites = await page.evaluate(() => {
    window.__town.g.on("teleport", place => { window.__tourArrival = place.id; });
    return window.__town.packs.sites;
  });
  result.arrivals = [];
  for (const id of arrivals) {
    const hero = sites.find(h => h.id === id), view = views[id];
    if (!hero) { result.arrivals.push({ id, error: "not in the passport" }); continue; }
    const { name } = hero;
    // The marker is the sightline. The walkable arrival may be a block away.
    const want = view ?? hero.approach_point;
    if (!want) { result.arrivals.push({ id, error: "no approach point" }); continue; }
    await page.evaluate(() => { window.__tourArrival = null; });
    await page.keyboard.press("KeyL");
    const card = page.locator(".pp-site", { has: page.locator("b", { hasText: new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$") }) }).first();
    try { await card.waitFor({ state: "attached", timeout: 20000 }); await card.scrollIntoViewIfNeeded(); if (mobile) await card.tap(); else await card.click(); }
    catch (e) { result.arrivals.push({ id, error: "no card: " + e.message.slice(0, 80) }); await page.keyboard.press("Escape"); continue; }
    const filmIt = out && id === filmArrival; let filmed = 0;
    if (filmIt) { // The whole arrival, frame by frame, from the moment the card is pressed.
      mkdirSync(out + "/frames-llegada", { recursive: true });
      await page.evaluate((ms) => { window.__bench.draw = true; window.__bench.hold(true, ms); }, 1000 / fps);
      for (; filmed < fps * 7; filmed++) { await page.evaluate(() => { window.__bench.advance(); }); await jpeg(`${out}/frames-llegada/${String(filmed).padStart(5, "0")}.jpg`); }
      await page.evaluate(() => { window.__bench.hold(false); window.__bench.draw = false; });
    }
    const there = await page.waitForFunction(({ id, x, z }) => {
      const g = window.__town.g;
      return window.__tourArrival === id && Math.hypot(g.focus.x - x, g.focus.z - z) < 6 &&
        !document.querySelector("#ui .veil.on, #ui .travel.on");
    }, { id, x: want.x, z: want.z }, { timeout: 120000, polling: 250 }).then(() => true, () => false);
    await page.waitForTimeout(4000);
    const s = await state(), toward = Math.atan2(hero.x - s.x, hero.z - s.z);
    await drawn(`llegada-${String(result.arrivals.length + 1).padStart(2, "0")}-${id}.png`);
    result.arrivals.push({ id, name, arrived: there, at: [+s.x.toFixed(1), +s.z.toFixed(1)], floor: +s.y.toFixed(2), fromReviewedPoint: view ? +Math.hypot(s.x - view.x, s.z - view.z).toFixed(1) : null, metresToLandmark: +Math.hypot(hero.x - s.x, hero.z - s.z).toFixed(0), facingOff: +Math.abs(wrap(toward - s.heading)).toFixed(2), mode: s.mode, calls: s.info.calls, filmed });
    console.log("arrival", JSON.stringify(result.arrivals[result.arrivals.length - 1]));
  }
}
console.log(JSON.stringify({ ...result, log: [...new Set(log)].slice(0, 10) }, null, 1));
await context.close(); await browser.close(); await server?.close();
process.exit(0);
