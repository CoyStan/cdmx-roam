// Run from the repository root with Node 22. No source files are changed.
// --out DIR also draws and saves a few JPEGs with the full street around the player.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : "";
const port = 4625;
const server = await createServer({
  cacheDir: ".cache/vite-pan-" + port, logLevel: "error", server: { host: "127.0.0.1", strictPort: true, port, hmr: false, watch: null },
  plugins: [{
    name: "pan-test", enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/src/main.ts")) return;
      // Expose only the real walker for the controlled route. A missing main
      // hook must fail the test instead of being supplied by the harness.
      return code.replace("renderer.setAnimationLoop(tick);",
        'Object.assign(window.__town, { walker: systems.find(s => s.name === "player") }); renderer.setAnimationLoop(tick);');
    },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ locale: "es-MX", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [], requests = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e); });
  page.on("request", r => requests.push(r.url()));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1" && url.port === String(port) && !url.pathname.includes("/v1/")) return route.continue();
    errors.push(url.href);
    return route.abort();
  });
  await page.addInitScript({ content: `(${bench})(); window.__bench.draw = false; localStorage.setItem("cdmx-sound", "0");` });
  const systems = out ? "player,ground,buildings,atmosphere,flora,furniture,landmarks" : "player";
  await page.goto(server.resolvedUrls.local[0] + "?qa=1&q=low&time=dia&at=1107,707.5,-1.342&only=" + systems, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
  assert(!requests.some(r => r.includes("/pan/run.ts")), "mission loaded before opt-in");
  await page.evaluate(() => {
    window.__town.freeze();
    window.baseLock = window.__town.g.lock;
    localStorage.setItem("cdmx-pan-v1", "corrupt");
  });
  async function snap(name) {
    if (!out) return;
    mkdirSync(out, { recursive: true });
    await page.evaluate(async () => {
      const t = window.__town;
      window.__bench.draw = true;
      t.freeze(false);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      t.freeze();
      window.__bench.draw = false;
    });
    await page.screenshot({ path: out + "/" + name + ".jpg", quality: 84, timeout: 90000 });
  }
  const press = key => page.keyboard.press(key);
  const card = page.locator(".pan-card[open]");
  const orders = page.locator(".pan-order button");
  const badge = () => page.locator(".pan-totals").innerText();
  const checkClean = async () => assert.equal(await page.evaluate(() => {
    const { g, pan } = window.__town;
    return !g.paused && !pan.active() && g.lock === window.baseLock &&
      !g.scene.children.some(c => c.name.startsWith("Pan dulce")) &&
      !document.querySelector(".pan-hud,.pan-card,.pan-active");
  }), true);
  // Cancel the import before its promise settles. The old start must not win a race.
  assert.equal(await page.evaluate(async () => {
    const { pan } = window.__town;
    const pending = pan.start(); pan.cancel();
    return pending;
  }), false);
  await checkClean();
  await press("Escape");
  await openPauseActivities(page, true);
  await page.locator(".pan-menu").tap();
  await card.waitFor();
  assert.match(await card.innerText(), /Reparto de pan dulce/);
  await snap("intro");
  await press("Enter");
  await card.waitFor({ state: "hidden" });
  const audit = await page.evaluate(async () => {
    const { g, chunks, pan } = window.__town;
    const { stops, best } = await import("./src/v2/pan/route.ts");
    const { breads } = await import("./src/v2/pan/bread.ts");
    window.stops = stops;
    window.breads = breads;
    if (best() !== 0) throw Error("corrupt record");
    await chunks.surround(310);
    // A floor height alone isn't sufficient: the collider also has a fallback
    // height for missing ground. Locate a real SIDEWALK triangle in the tile.
    function sidewalk(tile, p) {
      const { gp, gi, gm } = tile.data;
      const x = (p.x - tile.x) * 50, z = (p.z - tile.z) * 50;
      const side = (a, b) => (gp[2 * a] - x) * (gp[2 * b + 1] - z) - (gp[2 * a + 1] - z) * (gp[2 * b] - x);
      for (let i = 0; i < gi.length; i += 3) {
        const a = gi[i], b = gi[i + 1], c = gi[i + 2];
        if (gm[a] !== 1) continue;
        const u = side(a, b), v = side(b, c), w = side(c, a);
        if (u + v + w && (Math.min(u, v, w) >= 0 || Math.max(u, v, w) <= 0)) return true;
      }
      return false;
    }
    let a = pan.startInfo;
    const report = [];
    for (const b of [a, ...stops]) {
      const label = b.street ?? "Bakery";
      const tile = g.chunks.list.get(Math.floor(b.x / 512) + "," + Math.floor(b.z / 512));
      const height = g.collider.floor(b.x, b.z, .15);
      const colony = chunks.colonia(b.x, b.z);
      if (!tile || !sidewalk(tile, b) || height < .12 || height > .2 || !/Roma/i.test(colony) || g.collider.resolve({ x: b.x, z: b.z }, 1, height)) throw Error(label + " blocked or off sidewalk " + height + " " + colony);
      if (g.collider.sweep(a.x, a.z, b.x, b.z, .6) < 1) throw Error(label + " wall");
      const length = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(length * 4);
      for (let j = 0; j < steps; j++) {
        const point = { x: a.x + (b.x - a.x) * j / steps, z: a.z + (b.z - a.z) * j / steps };
        if (g.collider.resolve(point, .4, .15)) throw Error(label + " obstructed leg");
      }
      report.push([label, colony, height, +length.toFixed(1)]);
      a = b;
    }
    return report;
  });
  console.log("Walkable sidewalks [stop, neighbourhood, height, metres]", audit);
  for (const k of ["t", "p", "l", "c", "e", "Tab", "Shift+g"]) await press(k);
  assert(await page.evaluate(() => {
    const { g, tour, passport, pan } = window.__town;
    return pan.active() && !g.paused && !g.photo && !tour.isActive() && !passport.isOpen()
      && g.lock("vehicle", "car") && g.lock("action") && g.lock("photo", true) && g.lock("teleport", pan.startInfo);
  }));
  const before = await badge();
  await press("Escape");
  await page.evaluate(() => window.__town.pan.update(300));
  assert(await page.evaluate(() => window.__town.g.paused));
  const scrap = page.locator(".pause .menu button:has-text('Fierro viejo')").first();
  assert(await scrap.isHidden() && await scrap.isDisabled());
  await page.evaluate(() => window.__town.fierro.start());
  assert(await page.evaluate(() => __town.pan.active() && !__town.fierro.active()));
  assert(!requests.some(r => r.includes("/fierro/run.ts")));
  await press("Escape");
  assert.equal(await badge(), before);
  await page.evaluate(() => window.__town.pan.update(241));
  assert.match(await card.innerText(), /Se acabó el tiempo/);
  assert.equal(await page.evaluate(() => localStorage.getItem("cdmx-pan-v1")), "corrupt");
  await card.locator("button").nth(1).tap();
  await page.evaluate(() => window.__town.pan.update(300));
  assert.match(await badge(), /∞/);
  await press("Escape");
  assert(await page.locator(".pause .menu > .pan-menu").isVisible());
  await page.locator(".pan-menu").tap();
  await checkClean();
  console.log("PASS lazy loading, stale import, shortcut guards, pause, timeout, untimed continuation and cancel");

  await page.evaluate(async () => {
    const { g, pan } = window.__town;
    g.lang = "en"; g.emit("lang", "en");
    await pan.start();
  });
  await press("Enter");
  await page.evaluate(() => window.__town.pan.update(241));
  assert.match(await card.innerText(), /Time’s up/);
  await card.locator("button").first().tap();
  await card.waitFor({ state: "hidden" });
  // Step only the real walker and Pan at 20 Hz while everything else is frozen.
  // No repositioning, teleport between stops, nav cheats or forced pickups.
  const clues = new Set();
  let elapsed = 0;
  for (let index = 0; index < 5; index++) {
    await page.keyboard.down("w");
    if (index % 2 === 0) await page.keyboard.down("Shift");
    const result = await page.evaluate(index => {
      const { g, walker, pan } = window.__town, stop = window.stops[index];
      if (g.input.y !== 1 || g.input.run !== (index % 2 === 0)) throw Error("keyboard movement");
      // Follow the current bearing after each step. Lateral motion can persist
      // on a turn, and the street has furniture and planted trees.
      window.advance = () => {
        const bearing = Math.atan2(stop.x - g.focus.x, stop.z - g.focus.z);
        g.input.lookX = (window.yaw ?? pan.startInfo.heading) - bearing;
        window.yaw = bearing;
        walker.update(.05); pan.update(.05);
      };
      let frames = 0;
      while (Math.hypot(stop.x - g.focus.x, stop.z - g.focus.z) > 5) {
        window.advance();
        if (++frames > 1500 || g.paused) throw Error("stalled at " + index + " " + g.focus.x + "," + g.focus.z);
      }
      const clue = document.querySelector(".pan-order strong").textContent;
      const answer = window.breads.findIndex(b => b.en.includes(clue));
      const cart = g.scene.children.find(o => o.name === "Pan dulce · " + stop.goods);
      if (!cart?.visible || !cart.geometry.attributes.color || answer < 0) throw Error("missing cart or clue " + index);
      return { clue, answer, seconds: frames / 20 };
    }, index);
    await page.keyboard.up("w");
    await page.keyboard.up("Shift");
    elapsed += result.seconds;
    clues.add(result.clue);
    await orders.first().waitFor();
    if (index === 0) {
      await snap("handoff");
      await press(String((result.answer + 1) % 3 + 1));
      assert.match(await page.locator(".pan-order strong").innerText(), /^Try /);
    }
    if (index === 1 || index === 3) {
      await page.setViewportSize(index === 1 ? { width: 844, height: 390 } : { width: 1120, height: 700 });
      // Let the host clear held inputs on orientationchange before pressing W again.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    }
    if (index === 2) await snap("landscape");
    if (index % 2) await press(String(result.answer + 1));
    else await orders.nth(result.answer).tap();
    // Finish the last metres of sidewalk to the corner before turning.
    if (index < 4) {
      await page.keyboard.down("w");
      elapsed += await page.evaluate(i => {
        const { g } = window.__town, b = window.stops[i];
        let frames = 0;
        while (Math.hypot(g.focus.x - b.x, g.focus.z - b.z) > .5) {
          window.advance();
          if (++frames > 60) throw Error("corner " + i + " " + JSON.stringify([g.focus, b, g.input, g.paused]));
        }
        return frames / 20;
      }, index);
      await page.keyboard.up("w");
      await page.evaluate(() => {
        const { walker, pan } = window.__town;
        for (let n = 0; n < 10; n++) { walker.update(.05); pan.update(.05); }
      });
      elapsed += .5;
    }
    const state = await page.evaluate(() => ({
      order: document.querySelector(".pan-address small")?.textContent,
      card: document.querySelector(".pan-card[open] h2")?.textContent,
      points: localStorage.getItem("cdmx-pan-v1"),
    }));
    if (index < 4) assert.equal(state.order, "Order " + (index + 2) + " / 5");
    else assert.equal(state.card, "Basket empty!", JSON.stringify(state));
    console.log("Delivered", index + 1, result);
  }
  assert.equal(clues.size, 5);
  assert.match(await card.innerText(), /Basket empty!/);
  assert.match(await card.innerText(), /4\/5 first try/);
  // A compatibility click from that final touch must not trigger a rematch.
  await card.locator("button").first().dispatchEvent("click", { detail: 1 });
  assert.match(await card.innerText(), /Basket empty!/);
  await snap("result");
  const score = Number(await page.evaluate(() => localStorage.getItem("cdmx-pan-v1")));
  assert(score >= 750 && score < 1230 && elapsed > 120 && elapsed < 240);
  console.log("PASS full win, changing clues, wrong answer recovery, touch and keyboard", { elapsed, score });
  await press("Escape");
  await checkClean();

  await page.evaluate(async () => {
    const { save, best } = await import("./src/v2/pan/route.ts");
    localStorage.setItem("cdmx-pan-v1", "1200");
    if (save(950).record || best() !== 1200 || localStorage.getItem("cdmx-pan-v1") !== "1200") throw Error("lost concurrent best");
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    if (save(1210).persisted || best() !== 1210) throw Error("quota fallback");
    Storage.prototype.setItem = set;
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("blocked", "SecurityError"); } });
    if (save(1220).persisted || best() !== 1220) throw Error("privacy fallback");
    const { pan } = window.__town;
    await pan.start();
    if (!document.querySelector(".pan-card").textContent.includes("1220")) throw Error("in-memory best");
    pan.dispose(); pan.dispose();
    if (await pan.start() || document.querySelector(".pan-menu")) throw Error("disposed");
    // A host can supply a separate menu and defer the initial trip. A cancelled
    // preparation must never move the player, even if the tile finally arrives.
    const { createPan } = await import("./src/v2/pan/index.ts");
    const { g } = window.__town;
    let busy = true, ready;
    const delayed = createPan(g, { menu: false, busy: () => busy, prepare: (_, fn) => { ready = fn; } });
    if (await delayed.start()) throw Error("accepted conflicting mission");
    busy = false;
    g.mode = "drive";
    if (await delayed.start()) throw Error("accepted driving");
    g.mode = "walk";
    const last = g.focus.clone();
    await delayed.start();
    document.querySelector(".pan-card button").click();
    delayed.dispose();
    ready(delayed.startInfo);
    if (last.distanceTo(g.focus) || delayed.active()) throw Error("late trip after disposal");
  });
  await checkClean();
  assert.deepEqual(errors, []);
  console.log("PASS best score merge, quota, security, disposal, no page errors or external requests");
} finally {
  await browser?.close();
  await server.close();
}
