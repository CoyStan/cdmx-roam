// Node 22. --tier low|high chooses the first case, --single limits it to that case.
// --phone also tests high on a phone. --out DIR saves rendered JPEGs.
// Real city loop, no source transforms, isolated storage, loopback reads only.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const { values: { tier: first, out, single, phone } } = parseArgs({ options: {
  single: { type: "boolean" }, phone: { type: "boolean" },
  tier: { type: "string", default: "low" }, out: { type: "string" },
} });
assert(["high", "low"].includes(first));
if (out) mkdirSync(out, { recursive: true });
const host = "127.0.0.1", port = 4655;
const key = "cdmx-pan-v1";
process.env.VITE_FIERRO_API = "";
const server = await createServer({
  cacheDir: ".cache/vite-panqa-" + port, logLevel: "error",
  server: { host, port, strictPort: true, hmr: false, watch: null },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const tier of single ? [first] : [first, first === "low" ? "high" : "low"]) {
    try { await test(tier); }
    catch (error) { console.error(tier, error); process.exitCode = 1; }
  }
} finally {
  await browser?.close();
  await server.close();
}

async function test(tier) {
  const low = tier === "low";
  const mobile = low || !!phone;
  const viewport = low ? { width: 844, height: 390 } : mobile ? { width: 896, height: 414 } : { width: 1120, height: 640 };
  const locale = low ? "es-MX" : "en-US";
  const title = low ? "Reparto de pan dulce" : "Pan dulce delivery";
  let page, delayed;
  const requests = [], errors = [];
  function finding(message) {
    console.error("FAIL", message);
    process.exitCode = 1; // Finish the route and collect the remaining evidence.
  }
  const loc = s => page.locator(s);
  const press = k => page.keyboard.press(k);
  const use = el => mobile ? el.tap() : el.click();
  const click = s => use(loc(s));
  const wait = fn => page.waitForFunction(fn, null, { polling: 60, timeout: 60000 });
  const advance = (frames = 1) => page.evaluate(n => {
    for (let i = 0; i < n; i++) if (!__bench.advance()) throw Error("No frame");
  }, frames);
  const readBest = () => page.evaluate(k => localStorage.getItem(k), key);
  const position = () => page.evaluate(() => __town.g.focus.toArray());
  async function arrivalBearing() {
    const read = () => loc(".pan-compass svg").evaluate(e => e.style.transform);
    const beforeFrame = await read();
    await advance();
    const firstFrame = await read();
    await advance();
    const secondFrame = await read();
    console.log("Bakery compass", { beforeFrame, firstFrame, secondFrame });
    for (const transform of [beforeFrame, firstFrame, secondFrame]) {
      const angle = /^rotate\(([-.0-9]+)rad\)$/.exec(transform);
      assert(angle && Math.cos(Number(angle[1])) > .999, "compass must point down Colima from arrival");
    }
  }
  const checkClean = async () => {
    assert(await page.evaluate(() => {
      const { pan, g, fierro } = __town;
      return !g.paused && !pan.active() && !fierro.active() && g.lock === window.originalLock &&
        !g.scene.children.some(c => c.name.startsWith("Pan dulce")) &&
        !document.querySelector(".pan-card,.pan-hud,.pan-active");
    }), "mission or lock left behind");
  };
  async function shot(name) {
    if (!out) return;
    await page.evaluate(() => {
      __bench.draw = true;
      try { if (!__bench.advance()) throw Error("No frame to draw"); }
      finally { __bench.draw = false; }
    });
    await page.screenshot({ path: out + "/" + tier + "-" + name + ".jpg", quality: 83, timeout: 90000 });
  }
  async function atlas() {
    if (low) await click(".cdmx-radar");
    else await press("Shift+g");
    await click(".atlas .missions");
    await use(loc(".story-choice").filter({ hasText: "Pan dulce" }));
    assert.equal(await loc(".story-detail strong").innerText(), title);
  }
  async function boot() {
    page = await browser.newPage({ viewport, locale, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
    console.log("Chromium", browser.version(), tier, viewport, locale);
    page.on("pageerror", e => { errors.push(e.message); console.error(e); });
    page.on("console", msg => {
      if (msg.type() === "error") errors.push(msg.text());
      if (["warning", "error"].includes(msg.type())) console.warn(msg.text().slice(0, 200));
    });
    await page.context().route("**/*", async route => {
      const r = route.request(), url = new URL(r.url());
      requests.push(url.pathname);
      if (url.origin !== "http://" + host + ":" + port || r.method() !== "GET" || /\/v1\/|cdmx-roam-api/.test(url.pathname)) {
        errors.push(r.url());
        return route.abort();
      }
      if (low && !delayed && url.pathname.endsWith("/world/c_2_1.bin")) {
        delayed = route;
        return;
      }
      return route.continue();
    });
    await page.addInitScript({ content: `(${bench})(); __bench.draw = false;
      localStorage.setItem("cdmx-sound", "0"); localStorage.setItem("cdmx-pan-v1", "{bad");
      window.enterLog = [];
      addEventListener("keydown", e => {
        if (e.code === "Enter") enterLog.push({ repeat: e.repeat, trusted: e.isTrusted,
          button: document.activeElement.closest("button")?.textContent, title: document.querySelector("#pan-title")?.textContent });
      }, true);` });
    // The cold trip starts at the Ángel. Orizaba streams the bakery tile
    // before the atlas opens, which would leave no pending trip to cancel.
    const url = server.resolvedUrls.local[0] + "?qa=1&time=dia&q=" + tier + (low ? "&at=-54,27,2.03" : "&at=1040,723.13,1.8");
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__town?.ready && __town.g.mode === "walk" &&
      document.querySelector(".cdmx-radar:not([hidden])"), null, { timeout: 180000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.originalLock = __town.g.lock;
      window.trips = [];
      __town.g.on("teleport", p => window.trips.push(p.id));
      __bench.hold(true);
    });
    await wait(() => !!__bench.pending?.length);
    await advance(3);
    assert.equal(page.url(), url);
    assert.equal(await page.title(), "CDMX Roam");
    assert.equal(await page.evaluate(() => __town.g.quality.tier), tier);
    assert(!requests.some(p => p.endsWith("/pan/run.ts")));
    console.log("PASS boot", url, await position());
  }
  async function repeatEnter() {
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    const entries = await page.evaluate(() => window.enterLog.slice(-2));
    console.log("Enter down and repeat", entries);
    assert(entries.every(e => e.trusted) && !entries[0].repeat && entries[1].repeat);
  }
  async function coldTrip() {
    await press("c");
    await use(loc(".ridecard").filter({ hasText: "Taxi Rosa" }));
    await advance(6);
    assert.equal(await page.evaluate(() => __town.g.vehicle), "taxi_rosa");
    await atlas();
    assert(await loc(".story-actions .atlas-go").isDisabled());
    assert(await loc(".story-actions .gps-route").isEnabled());
    await press("Escape");
    await press("Escape");
    await openPauseActivities(page, mobile);
    assert(await loc(".pan-menu").isDisabled());
    await press("Escape");
    await press("e");
    await advance(14);
    assert.equal(await page.evaluate(() => __town.g.mode), "walk");
    console.log("PASS Taxi Rosa disables delivery, GPS available, exited on foot");
    await atlas();
    await shot("atlas");
    assert(!delayed, "bakery already requested");
    await click(".story-actions .atlas-go");
    await loc(".pan-card[open]").waitFor();
    const before = await position();
    await page.keyboard.down("Enter");
    await loc(".pan-card[open]").filter({ hasText: "Sale el pan" }).waitFor();
    for (let i = 0; i < 100 && !delayed; i++) await new Promise(resolve => setTimeout(resolve, 30));
    assert(delayed, "missing bakery tile request");
    await shot("waiting");
    assert.deepEqual(await position(), before);
    await repeatEnter();
    if (await loc(".pan-card[open]").isHidden()) {
      finding("Holding Enter on 'Go to the bakery' cancels slow travel");
      await checkClean();
      await press("Escape");
      await openPauseActivities(page, mobile);
      await click(".pan-menu");
      await loc(".pan-card[open]").waitFor();
      await press("Enter");
      await loc(".pan-card[open]").filter({ hasText: "Sale el pan" }).waitFor();
    }
    await press("Escape");
    await checkClean();
    await delayed.continue();
    await wait(() => __town.g.chunks.list.has("2,1"));
    await advance(6);
    await checkClean();
    assert.deepEqual(await position(), before);
    assert.deepEqual(await page.evaluate(() => window.trips), []);
    console.log("PASS abort before bakery chunk response, no late teleport", before);
    await atlas();
    await click(".story-actions .atlas-go");
  }
  async function gps() {
    await atlas();
    await click(".story-actions .gps-route");
    await wait(() => __town.nav.snapshot.status === "active");
    const route = await page.evaluate(() => {
      const { destination, remainingM, route } = __town.nav.snapshot;
      return { destination, remainingM, path: route.points.map(p => [p.x, p.z]) };
    });
    console.log("GPS", route);
    assert.equal(route.destination.id, "pan-dulce");
    assert(route.remainingM > 45);
    await advance(3);
    await shot("gps");
    await walk(route.destination, 36);
    assert.equal(await loc(".ms-copy strong:visible").innerText(), title);
    await shot("offer");
    await walk(route.destination, 4);
    assert.equal(await page.evaluate(() => __town.nav.snapshot.destination), null);
    await press("q");
    await advance(2);
    assert(await loc(".ms").isHidden());
    await walk({ x: 1040, z: 723.13 }, 5);
    await walk(route.destination, 34);
    assert.equal(await loc(".ms-copy strong:visible").innerText(), title);
    assert(!requests.some(p => p.endsWith("/pan/run.ts")));
    await page.keyboard.down("Enter");
    await loc(".pan-card[open]").waitFor();
    await repeatEnter();
    if (await loc(".pan-card[open]").isHidden()) {
      finding("Holding Enter on the nearby invitation skips the instructions");
      console.log("Arrival compass", await loc(".pan-compass svg").evaluate(e => e.style.transform));
      await shot("repeat-enter");
      await advance();
      console.log("Second frame compass", await loc(".pan-compass svg").evaluate(e => e.style.transform));
      await press("Escape");
      await click(".pan-menu");
      await press("Escape");
      await openPauseActivities(page, mobile);
      await click(".pan-menu");
    }
    console.log("PASS walking GPS, arrival, dismissal and re-entry");
  }
  // A wall can fold the camera arm and change its angle relative to the walker.
  // Track turns from the actual drag inputs, independent of that camera correction.
  let yaw;
  async function face(target) {
    yaw ??= await page.evaluate(() => __town.g.heading);
    for (let turn = 0; turn < 6; turn++) {
      const { angle, x, y } = await page.evaluate(({ p, yaw }) => {
        const { focus } = __town.g;
        const a = yaw - Math.atan2(p.x - focus.x, p.z - focus.z);
        const angle = Math.atan2(Math.sin(a), Math.cos(a));
        for (const h of [.42, .55, .35, .7]) for (const w of [.33, .5, .66, .25, .75]) {
          const x = Math.round(innerWidth * w), y = Math.round(innerHeight * h);
          if (document.elementFromPoint(x, y)?.id === "view") return { angle, x, y };
        }
        throw Error("Camera drag blocked");
      }, { p: target, yaw });
      if (Math.abs(angle) < .002) return;
      const dx = Math.max(2 - x, Math.min(viewport.width - x - 2, Math.round(angle / .00336)));
      await page.mouse.move(x, y);
      await page.mouse.down({ button: "right" });
      await page.mouse.move(x + dx, y);
      await page.mouse.up({ button: "right" });
      yaw -= await page.evaluate(() => __town.g.input.lookX);
      await advance();
    }
    throw Error("Could not face " + JSON.stringify(target));
  }
  async function walk(target, radius, sprint = true) {
    let previous = Infinity, stalls = 0, clearance = Infinity, closestCamera = Infinity;
    for (let batch = 0; batch < 30; batch++) {
      await face(target);
      if (sprint) await page.keyboard.down("Shift");
      await page.keyboard.down("w");
      const state = await page.evaluate(({ target: p, radius }) => {
        const { focus, camera, input, collider, chunks } = __town.g;
        if (!input.y) throw Error("No walk input");
        const distance = () => Math.hypot(p.x - focus.x, p.z - focus.z);
        let nearest = Infinity, cameraMin = Infinity;
        for (let i = 0; i < 60 && distance() > radius; i++) {
          __bench.advance();
          if (__town.g.paused || __town.g.mode !== "walk") throw Error("Interrupted walk");
          if (!chunks.list.has(Math.floor(focus.x / 512) + "," + Math.floor(focus.z / 512))) throw Error("Missing ground");
          const arm = camera.position.distanceTo(focus);
          cameraMin = Math.min(cameraMin, arm);
          if (!Number.isFinite(arm) || arm > 6 ||
              camera.position.y < collider.floor(camera.position.x, camera.position.z, .15)) throw Error("Camera out of range");
          if (collider.resolve({ x: focus.x, z: focus.z }, .3, focus.y)) throw Error("Wall overlap at " + JSON.stringify(focus));
          for (const c of collider.dynamic) nearest = Math.min(nearest, Math.hypot(focus.x - c.x, focus.z - c.z) - c.r);
        }
        return { remaining: distance(), at: focus.toArray(), nearest, cameraMin };
      }, { target, radius });
      await page.keyboard.up("w");
      if (sprint) await page.keyboard.up("Shift");
      clearance = Math.min(clearance, state.nearest);
      closestCamera = Math.min(closestCamera, state.cameraMin);
      if (state.remaining <= radius) {
        await advance(9);
        if (sprint) console.log(target.street ?? "GPS", "min centre-to-vehicle edge / camera distance (m)",
          clearance.toFixed(2), closestCamera.toFixed(2));
        return;
      }
      if (previous - state.remaining < .5) {
        console.log("Obstruction", target.street, state);
        if (++stalls > 2) throw Error("Blocked on " + JSON.stringify(target));
        await page.keyboard.down("a");
        await advance(9);
        await page.keyboard.up("a");
      }
      previous = state.remaining;
    }
    throw Error("Walk exceeded budget " + target.street);
  }
  async function guards() {
    const paused = () => page.evaluate(() => __town.g.paused);
    for (const k of ["t", "p", "l", "c", "e", "Tab", "Shift+g"]) await press(k);
    assert(await page.evaluate(() => {
      const { g, pan, tour, passport, fierro, bici } = __town;
      return pan.active() && !g.paused && !g.photo && !tour.isActive() && !passport.isOpen() &&
        !bici.canStart() && !fierro.active() && g.mode === "walk" && !document.querySelector(".sheet:not([hidden])");
    }));
    await press("v");
    await advance(2);
    assert(await page.evaluate(() => __town.g.firstPerson));
    await press("v");
    await advance(2);
    assert(!await page.evaluate(() => __town.g.firstPerson));
    await page.keyboard.down("w");
    await page.keyboard.down("Shift");
    await press("Escape");
    assert(await paused());
    const badge = await loc(".pan-totals").textContent();
    const fierro = loc(".pause .menu button").filter({ hasText: /^Fierro viejo/ });
    assert(await fierro.isDisabled());
    await advance(24);
    assert.equal(await loc(".pan-totals").textContent(), badge);
    await press("Escape");
    await page.keyboard.down("w");
    await page.keyboard.down("Shift");
    assert(await page.evaluate(() => !__town.g.input.run && !__town.g.input.y && !__town.g.paused));
    await page.keyboard.up("w");
    await page.keyboard.up("Shift");
    console.log("PASS blocked shortcuts, camera toggle, held keys, pause, Fierro isolated");
  }
  async function handoff(index, stop, replay = false) {
    await walk(stop, 5.8);
    const q = await page.evaluate(async stop => {
      const { g } = __town;
      const { breads } = await import("./src/v2/pan/bread.ts");
      const clue = document.querySelector(".pan-order:not([hidden]) strong")?.textContent;
      const answer = breads.findIndex(b => b[g.lang].includes(clue));
      const cart = g.scene.getObjectByName("Pan dulce · " + stop.goods);
      const vehicles = new Set(g.collider.dynamic.map(c => c.owner));
      const plates = g.scene.getObjectByName("Placas de calle");
      const shops = g.scene.getObjectByName("Calle · comercios y puestos");
      return { at: g.focus.toArray(), clue, answer, bread: breads[answer]?.name, cart: cart?.visible,
        cars: [...vehicles].filter(c => c.state === "ai").length, people: g.walkers.filter(p => p.on).length,
        lang: g.lang, plates: plates?.visible, shops: shops?.visible,
        timer: document.querySelector(".pan-totals b").textContent };
    }, stop);
    console.log(stop.street, q);
    assert(q.cart && q.answer >= 0 && q.people > 0);
    const orders = loc(".pan-order button");
    if (index === 0) {
      await shot(replay ? "replay-order" : "handoff");
      if (low && !replay) {
        const wrongIndex = (q.answer + 1) % 3;
        await press(String(wrongIndex + 1));
        assert(await orders.nth(wrongIndex).isDisabled());
        assert((await loc(".pan-order strong").innerText()).endsWith(q.bread));
        await shot("reveal");
        await page.keyboard.down("s");
        await advance(26);
        await page.keyboard.up("s");
        assert(await loc(".pan-order").isHidden());
        await walk(stop, 5.8);
        assert(await orders.nth(wrongIndex).isDisabled());
        assert((await loc(".pan-order strong").innerText()).endsWith(q.bread));
      }
    }
    if (index === 3 && !replay) await shot("merida");
    if (index % 2) await press(String(q.answer + 1));
    else await use(orders.nth(q.answer));
    if (index < 4) {
      assert.equal(await loc(".pan-address small").textContent(), (q.lang === "es" ? "Pedido " : "Order ") + (index + 2) + " / 5");
      // Finish the last few metres of sidewalk before turning at the corner.
      await walk(stop, .65, false);
    }
    return q.clue;
  }
  async function play() {
    const card = loc(".pan-card[open]");
    await card.waitFor();
    assert.match(await card.innerText(), new RegExp(title));
    assert.match(await card.innerText(), low ? /Solo en este dispositivo/ : /On this device only/);
    await shot("intro");
    await press("Enter");
    await loc(".pan-ticket").waitFor();
    await arrivalBearing();
    await advance(3);
    const { stops, start } = await page.evaluate(async () => ({
      stops: (await import("./src/v2/pan/route.ts")).stops, start: __town.pan.startInfo,
    }));
    const [x,,z] = await position();
    yaw = start.heading;
    assert(Math.hypot(start.x - x, start.z - z) < 2);
    assert.equal(await readBest(), "{bad");
    await guards();
    await shot("bakery");
    const clues = new Set();
    for (const [i, stop] of stops.entries()) clues.add(await handoff(i, stop));
    assert.equal(clues.size, 5);
    const result = await card.innerText();
    console.log(result);
    assert.match(result, low ? /¡Canasta vacía!/ : /Basket empty!/);
    assert.match(result, low ? /4\/5 a la primera/ : /5\/5 first try/);
    let score = Number(await readBest());
    const bonus = Number(result.match(/\+(\d+)/)?.[1]);
    assert.equal(score, (low ? 750 : 875) + bonus);
    assert(result.includes(score + " pts"));
    await shot("result");
    await use(card.locator("button").first());
    await loc(".pan-ticket").waitFor();
    yaw = start.heading;
    await advance(4);
    assert.match(await loc(".pan-totals").textContent(), /4:000 pts/);
    assert.equal(await readBest(), String(score));
    const trips = await page.evaluate(() => window.trips);
    assert(trips.length >= 2 && trips.every(id => id === "pan-dulce"));
    console.log("Trips", trips);
    await press("Escape");
    await use(loc(".pause .settings button").filter({ hasText: low ? "English" : "Español" }));
    await press("Escape");
    await advance(3);
    assert.equal(await loc(".pan-address small").textContent(), low ? "Order 1 / 5" : "Pedido 1 / 5");
    if (low) {
      for (const [i, stop] of stops.entries()) await handoff(i, stop, true);
      const replay = await card.innerText();
      console.log(replay);
      assert.match(replay, /5\/5 first try/);
      const improved = Number(await readBest());
      assert(improved > score && improved === 875 + Number(replay.match(/\+(\d+)/)?.[1]));
      score = improved;
      await shot("replay-result");
      await press("Escape");
    } else {
      await shot("replay");
      await press("Escape");
      await click(".pan-menu");
    }
    await checkClean();
    await press("Escape");
    await openPauseActivities(page, mobile);
    await click(".pan-menu");
    assert((await card.innerText()).includes(score + " pts"));
    await press("Escape");
    await checkClean();
    console.log("PASS local best, replay resets, cancel, re-entry");
  }
  try {
    await boot();
    if (low) await coldTrip();
    else await gps();
    await play();
    assert.equal(await loc("vite-error-overlay").count(), 0);
    assert(!requests.some(p => p.endsWith("/fierro/run.ts")));
    assert.deepEqual(errors, []);
    console.log("PASS no errors, no Fierro module load, no external or score requests");
  } catch (e) {
    if (page && !page.isClosed()) {
      console.error((await loc("body").innerText().catch(() => "")).slice(0, 650));
      if (await page.evaluate(() => window.__bench?.virtual).catch(() => false)) await shot("failure").catch(console.error);
    }
    throw e;
  } finally {
    await page?.context().close();
  }
}
