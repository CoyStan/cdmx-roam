// Node 22. Pass --out DIR to draw a small gallery in the real low-tier city.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const out = process.argv.includes("--out") && process.argv[process.argv.indexOf("--out") + 1];
const port = 4669;
process.env.VITE_FIERRO_API = "";
const server = await createServer({
  cacheDir: ".cache/vite-mosaic-" + port, logLevel: "error",
  server: { host: "127.0.0.1", strictPort: true, port, hmr: false, watch: null },
  plugins: [{
    name: "mosaic-host", enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/src/main.ts")) return;
      return code.replace("renderer.setAnimationLoop(tick);", `
        Object.assign(window.__town, { walker: systems.find(s => s.name === "player"),
          landmarks: systems.find(s => s.name === "landmarks") });
        renderer.setAnimationLoop(tick);`);
    },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ locale: "es-MX", viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  const errors = [], requests = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e); });
  page.on("console", m => {
    if (m.type() === "error") errors.push(m.text());
    if (["error", "warning"].includes(m.type())) console.warn(m.type(), m.text().slice(0, 200));
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    requests.push(url.pathname);
    if (url.hostname === "127.0.0.1" && url.port === String(port) && !url.pathname.includes("/v1/")) return route.continue();
    errors.push(url.href);
    return route.abort();
  });
  await page.addInitScript({ content: `(${bench})(); window.__bench.draw = false; localStorage.setItem("cdmx-sound", "0");` });
  const systems = "player,landmarks" + (out ? ",ground,buildings,atmosphere,flora,furniture" : "");
  const url = server.resolvedUrls.local[0] + "?qa=1&q=low&time=noche&at=400,8638,1.302&only=" + systems;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  assert(!requests.some(p => p.includes("/mosaic/") && !p.endsWith("index.ts")), "loaded before opt-in");
  const loc = s => page.locator(s), key = k => page.keyboard.press(k), tap = s => loc(s).tap();
  const card = loc(".mosaic-card[open]"), pieces = loc(".mo-board button");
  const record = () => page.evaluate(() => localStorage.getItem("cdmx-mosaic-v1"));
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const size = async (width, height) => { await page.setViewportSize({ width, height }); await settle(); };
  async function layout() {
    const faults = await page.evaluate(() => {
      const issues = [];
      const selectors = [".mosaic-card[open] button", ".mosaic-hud:not([hidden]) button:not([hidden])"];
      for (const el of document.querySelectorAll(selectors.join(","))) {
        const b = el.getBoundingClientRect();
        if (b.width < 44 || b.height < 44 || b.x < 0 || b.y < 0 || b.right > innerWidth || b.bottom > innerHeight ||
          !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))) issues.push([el.innerText, b.toJSON()]);
      }
      return issues;
    });
    assert.deepEqual(faults, [], JSON.stringify(page.viewportSize()));
  }
  async function shot(label) {
    await layout();
    if (!out) return;
    mkdirSync(out, { recursive: true });
    await page.evaluate(async () => {
      window.__bench.draw = true;
      window.__town.freeze(false);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      window.__town.freeze();
      window.__bench.draw = false;
    });
    await page.screenshot({ path: out + "/" + label + ".jpg", quality: 86, timeout: 90000 });
  }
  const clean = async () => assert(await page.evaluate(() => {
    const { g, mosaic } = window.__town;
    return !mosaic.active() && !g.paused && !g.firstPerson && g.lock === window.baseLock &&
      !document.querySelector(".mosaic-active,.mosaic-card,.mosaic-hud");
  }));
  assert.equal(await page.evaluate(() => {
    const t = window.__town;
    t.freeze();
    window.baseLock = t.g.lock;
    localStorage.setItem("cdmx-mosaic-v1", "450oops");
    const pending = t.mosaic.start();
    t.mosaic.cancel();
    return pending;
  }), false);
  await clean();
  await key("Escape");
  await openPauseActivities(page, true);
  await tap(".mosaic-menu");
  await card.waitFor();
  assert.match(await card.innerText(), /Mosaico de Coyoacán/);
  assert.doesNotMatch(await card.innerText(), /450/);
  await shot("intro");
  await key("Enter");
  await card.waitFor({ state: "hidden" });
  const audit = await page.evaluate(async () => {
    const { g, chunks, mosaic, walker, landmarks } = window.__town;
    await chunks.surround(350);
    const { stops, best } = await import("./src/v2/mosaic/route.ts");
    if (best() !== 0) throw Error("invalid score");
    window.stops = stops;
    window.step = (n = 1) => {
      for (let f = 0; f < n; f++) {
        if (g.paused) throw Error("walker stepped while paused");
        walker.update(.05); landmarks.update(.05); mosaic.update(.05);
      }
    };
    window.step(8);
    // Check the actual baked triangles. A floor height by itself can be the
    // collision fallback for an absent tile, especially inside these gardens.
    function ground(p) {
      const tile = g.chunks.list.get(Math.floor(p.x / 512) + "," + Math.floor(p.z / 512));
      const { gp, gi, gm } = tile.data;
      const x = (p.x - tile.x) * 50, z = (p.z - tile.z) * 50;
      const area = (a, b) => (gp[a * 2] - x) * (gp[b * 2 + 1] - z) - (gp[a * 2 + 1] - z) * (gp[b * 2] - x);
      for (let i = 0; i < gi.length; i += 3) {
        const [a, b, c] = [gi[i], gi[i + 1], gi[i + 2]];
        if (gm[a] !== 1 && gm[a] !== 6) continue;
        const u = area(a, b), v = area(b, c), w = area(c, a);
        if (u + v + w && (Math.min(u,v,w) >= 0 || Math.max(u,v,w) <= 0)) return gm[a];
      }
    }
    return [mosaic.startInfo, ...stops.flatMap(s => s.via)].map(p => [p.x, p.z, ground(p)]);
  });
  console.log("Sidewalk (1) and plaza (6) approaches", audit);
  assert(audit.every(([, , m]) => m === 1 || m === 6));
  for (const k of ["t", "p", "l", "e", "c", "Tab", "Shift+g"]) await key(k);
  assert(await page.evaluate(async () => {
    const { g, pan, mosaic, tour, passport } = window.__town;
    g.emit("teleport", { ...mosaic.startInfo, ...window.stops[0].at });
    return mosaic.active() && !await pan.start() && !tour.isActive() && !passport.isOpen() &&
      !g.photo && !g.paused && g.lock("action") && g.lock("vehicle", "car") && g.lock("teleport", mosaic.startInfo)
      && Math.abs(g.focus.x - mosaic.startInfo.x) < .1;
  }));
  await key("Escape");
  await page.evaluate(() => window.__town.mosaic.update(999));
  assert(await page.evaluate(() => window.__town.g.paused));
  assert(await loc(".pause .menu > .mosaic-menu").isVisible());
  await tap(".mosaic-menu");
  await clean();
  assert.equal(await record(), "450oops");
  // Give Pan the lock, then switch back. A previously requested GPS route
  // belongs to the host and is cleared by the actual trip to Centenario.
  assert(await page.evaluate(async () => {
    const { pan, mosaic, nav } = window.__town;
    if (!await pan.start() || await mosaic.start()) return false;
    pan.cancel();
    nav.setDestination({ ...pan.startInfo, name: pan.startInfo.es });
    return nav.snapshot.destination?.id === pan.startInfo.id;
  }));
  await clean();
  console.log("PASS lazy load, stale import, shortcut guards, pause, activity switch and exit");
  await page.evaluate(async () => {
    const { g, mosaic, nav } = window.__town;
    await mosaic.start();
    document.querySelector(".mo-primary").click();
    if (nav.snapshot.destination) throw Error("previous GPS route survived the trip");
    // This teleport is intentionally allowed by the host for safety.
    g.emit("teleport", { ...mosaic.startInfo, ...window.stops[0].at, id: "city-limit" });
  });
  await clean();
  await page.evaluate(async () => {
    const { g, mosaic } = window.__town;
    await mosaic.start();
    document.querySelector(".mo-primary").click();
    Object.assign(g.focus, window.stops[0].at);
    mosaic.update(.05);
  });
  await clean();
  assert.equal(await record(), "450oops");
  console.log("PASS GPS cleared, recovery trip and direct displacement cannot award a tile or a score");

  await page.evaluate(async () => {
    const { mosaic } = window.__town;
    await mosaic.start();
  });
  await tap(".mo-primary");
  await card.waitFor({ state: "hidden" });
  await page.evaluate(() => window.step(8));
  await shot("guide");
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const readTurns = () => pieces.evaluateAll(nodes => nodes.map(n =>
    Number(n.querySelector("svg").style.transform.match(/(\d+)deg/)[1]) / 90));
  let total = 0;
  for (let index = 0; index < 3; index++) {
    const path = await page.evaluate(i => [...window.stops[i].via, window.stops[i].at], index);
    for (const point of path) {
      // Use the walk's own compass and real input, no repositioning or
      // look-angle injection. Walk to each turn before aligning again.
      if (index === 1) await tap(".mo-aim");
      else await key("f");
      if (index === 1) {
        await touch("touchStart", { x: 78, y: 279 });
        await touch("touchMove", { x: 78, y: 212 });
      } else await page.keyboard.down("w");
      total += await page.evaluate(p => {
        const { g, mosaic } = window.__town;
        if (g.input.y !== 1) throw Error("no forward input");
        let frames = 0;
        while (Math.hypot(g.focus.x - p.x, g.focus.z - p.z) > .62) {
          window.step();
          if (!mosaic.active() || ++frames > 790) throw Error("missed " + JSON.stringify({ p, focus: g.focus, heading: g.heading }));
        }
        return frames / 20;
      }, point);
      if (index === 1) await touch("touchEnd");
      else await page.keyboard.up("w");
      await page.evaluate(() => window.step(12));
    }
    await loc(".mo-open").waitFor();
    if (index === 1) await key("Enter");
    else await tap(".mo-open");
    const audit = await page.evaluate(i => {
      window.step(12);
      const { g, packs } = window.__town, p = window.stops[i].look;
      const id = i === 1 ? "fuente_coyotes" : "parroquia_coyoacan";
      const aim = g.focus.clone().set(p.x, p.y, p.z).sub(g.camera.position).normalize();
      if (!g.firstPerson || !packs.active.has(id) || !packs.entries.get(id)?.group.visible ||
        aim.dot(g.camera.getWorldDirection(g.focus.clone())) < .99 || g.focus.y < .25 ||
        g.collider.resolve(g.focus.clone(), .32, g.focus.y)) throw Error("missing detail " + id + JSON.stringify([g.focus, [...packs.active]]));
      return [id, ...g.focus.toArray().map(v => +v.toFixed(2))];
    }, index);
    console.log("Walked onto landmark paving and framed", audit);
    await shot(["window", "rim", "kiosk"][index]);
    await key("Enter");
    await card.waitFor();
    const initial = await readTurns();
    assert.equal(initial.filter(n => n !== 0).length, index + 2);
    if (index === 0) {
      await size(320, 568);
      await shot("pieces");
      await key("1");
      await card.getByText("Reiniciar").tap();
      assert.deepEqual(await readTurns(), initial);
      await tap(".mo-tip");
      await loc(".mo-hint:visible").waitFor();
      await shot("hint");
      await key("Escape");
      assert(await card.isHidden());
      await tap(".mo-open");
      assert.deepEqual(await readTurns(), initial);
      assert(await loc(".mo-hint").isVisible());
      await key("Escape");
      await key("Escape");
      await page.evaluate(() => {
        const { g } = window.__town;
        if (!g.paused) throw Error("not paused");
        g.lang = "en"; g.emit("lang", "en");
      });
      await key("Escape");
      await key("Enter");
      assert.match(await card.innerText(), /The rose window/);
      assert.match(await loc(".mo-state").innerText(), /Piece [1-4] · [1-3] turn/);
    }
    if (index === 1) {
      await size(568, 320);
      await shot("landscape");
    }
    if (index === 2) {
      await size(1120, 700);
      await shot("desktop");
    }
    for (const [i, n] of initial.entries()) {
      for (let j = n; j % 4; j++) {
        if ((i + j) % 2) await pieces.nth(i).tap();
        else await key(String(i + 1));
      }
    }
    if (index < 2) {
      assert.match(await card.innerText(), index ? /\+150 pts/ : /\+100 pts/);
      assert.equal(await record(), "450oops");
      if (!index) await shot("first-tile");
      await key("Enter");
      await card.waitFor({ state: "hidden" });
      await page.evaluate(() => window.step(8));
      await size(index ? 390 : 844, index ? 844 : 390);
    }
  }
  console.log("Walking time at normal pace", total);
  assert(total > 90 && total < 150);
  assert.equal(await record(), "400");
  await loc(".mo-primary").dispatchEvent("click", { detail: 1 });
  assert.match(await card.innerText(), /New local best/);
  await size(390, 844);
  await shot("mural");
  await tap(".mo-primary");
  await card.waitFor({ state: "hidden" });
  assert.match(await loc(".mo-guide").innerText(), /1 \/ 3/);
  assert(await page.evaluate(() => !window.__town.g.firstPerson));
  await key("Escape");
  await tap(".mosaic-menu");
  await clean();
  console.log("PASS full walk, framing, rotation, reset, hints, language, touch + keyboard, win, local save and replay");

  await page.evaluate(async () => {
    const { g, mosaic } = window.__town;
    const { createMosaic } = await import("./src/v2/mosaic/index.ts");
    const { best, save } = await import("./src/v2/mosaic/route.ts");
    const key = "cdmx-mosaic-v1";
    localStorage.setItem(key, "449");
    if (best() !== 400) throw Error("accepted invalid record");
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    if (save(400).persisted) throw Error("quota");
    Storage.prototype.setItem = write;
    localStorage.setItem(key, "450");
    if (save(350).record || best() !== 450 || localStorage.getItem(key) !== "450") throw Error("record regressed");
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("blocked", "SecurityError"); } });
    if (save(400).persisted || best() !== 450) throw Error("blocked storage");
    await mosaic.start();
    if (!document.querySelector(".mosaic-card").textContent.includes("450")) throw Error("no session record");
    mosaic.dispose(); mosaic.dispose();
    if (await mosaic.start() || document.querySelector(".mosaic-menu")) throw Error("dispose");

    let busy = true;
    const deliveries = [];
    const pending = createMosaic(g, { menu: false, busy: () => busy, prepare: (_, cb) => deliveries.push(cb) });
    if (await pending.start()) throw Error("accepted busy host");
    busy = false;
    g.mode = "drive";
    if (await pending.start()) throw Error("accepted driving");
    g.mode = "walk";
    const before = g.focus.clone();
    await pending.start();
    document.querySelector(".mo-primary").click();
    deliveries[0]({ ...pending.startInfo, x: NaN });
    if (!document.querySelector(".mosaic-card").textContent.includes("Retry")) throw Error("invalid destination");
    document.querySelector(".mo-primary").click();
    deliveries[0](pending.startInfo);
    if (!g.paused) throw Error("stale preparation");
    pending.dispose();
    deliveries[1](pending.startInfo);
    if (before.distanceTo(g.focus) || pending.active() || g.paused) throw Error("late arrival on disposal");
  });
  await clean();
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS malformed and unavailable storage, concurrent record, deferred trip, retry, disposal, no external requests or page errors");
} finally {
  await browser?.close();
  await server.close();
}
