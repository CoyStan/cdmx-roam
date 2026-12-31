// node scripts/test-v32-33-visits.mjs [directory for JPEGs]
// Pause the real game, freeze its QA loop, then drive the public host hook
// directly. Only the two factories are fixtures. Never request a site or score.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const port = 4643, out = process.argv[2];
process.env.VITE_FIERRO_API = "";
const server = await createServer({ cacheDir: ".cache/vite-visits-4643", logLevel: "error",
  server: { host: "127.0.0.1", port, strictPort: true, hmr: false, watch: null } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  const phone = { width: 390, height: 844 };
  const page = await browser.newPage({ locale: "es-MX", viewport: phone, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(15000);
  const errors = [], requests = [];
  page.on("request", r => requests.push(new URL(r.url()).pathname));
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (m.type() === "error") errors.push(m.text());
    if (m.type() === "warning") console.warn(m.text().slice(0, 160));
  });
  await page.addInitScript({ content: `(${bench})(); window.__bench.draw = false;` });
  const url = server.resolvedUrls.local[0] + "?qa=1&q=low&time=noche";
  const loc = s => page.locator(s), key = k => page.keyboard.press(k);
  const shot = async id => {
    if (out) await page.screenshot({ path: `${out}/${id}.jpg`, type: "jpeg", quality: 84, timeout: 90000 });
  };
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready && document.querySelector(".ms[data-state]"), null, { timeout: 120000 });
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  await key("Escape");
  await loc(".pause .first").waitFor();
  await page.evaluate(async () => {
    __town.freeze();
    __town.visits.dispose(); // Replace the real host with two deliberately delayed test sites.
    const { createVisits } = await import("./src/v2/visits/host.ts");
    const { g, nav, packs } = __town, { THREE: T, env } = packs.context;
    const stats = { loads: [], made: 0, disposed: 0, aborts: 0, releases: 0, draws: 0, updates: 0,
      clicks: 0, taps: 0, keys: [], issues: [], mode: "ok", busy: false };
    function createVisit({ lang, mobile, time, signal, controls }) {
      stats.args = [lang, mobile, time];
      signal.addEventListener("abort", () => stats.aborts++);
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = lang === "es" ? "Girar" : "Rotate";
      b.style.cssText = "position:absolute;bottom:32px;left:40%;width:20%;background:#151b2a;border-radius:12px;height:46px";
      controls.append(b);
      controls.addEventListener("pointerdown", () => stats.taps++, { signal });
      if (stats.mode === "setup") throw Error("fixture setup");
      stats.made++;
      const scene = new T.Scene(), camera = new T.PerspectiveCamera(45, 1, .1, 50);
      scene.background = new T.Color(0x28465d);
      camera.position.z = 6;
      const light = new T.DirectionalLight(0xffefbd, 3);
      light.position.set(1, 1, 2);
      const map = new T.DataTexture(new Uint8Array([255, 94, 36, 255]), 1, 1);
      map.needsUpdate = true;
      const mesh = new T.Mesh(new T.TorusKnotGeometry(.54, .15, 90, 12), new T.MeshStandardMaterial({ map }));
      scene.add(mesh, light, new T.HemisphereLight(0xffeeee, 0x6977ff, 1.5));
      scene.onBeforeRender = r => {
        stats.draws++;
        if (r !== g.renderer || r.getRenderTarget() || scene.environment !== g.scene.environment ||
            stats.clock !== env.uTime.value || stats.clock <= stats.start) stats.issues.push("render context");
      };
      b.addEventListener("click", () => { stats.clicks++; mesh.rotation.y += .5; }, { signal });
      return {
        scene, camera,
        resize(w, h) {
          stats.size = [w, h];
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          if (stats.mode === "resize") throw Error("fixture resize");
        },
        key(e) { stats.keys.push(e.type + e.code); },
        update(dt) {
          stats.updates++;
          stats.clock = env.uTime.value;
          if (stats.mode === "update") throw Error("fixture update");
          mesh.rotation.y += dt;
        },
        release() { stats.releases++; },
        dispose() {
          if (!signal.aborted || scene.environment) stats.issues.push("dispose order or borrowed sky retained");
          stats.disposed++;
          mesh.geometry.dispose(); map.dispose(); mesh.material.dispose();
          if (stats.mode === "dispose") throw Error("fixture dispose");
        },
      };
    }
    function load(id) {
      stats.loads.push(id);
      if (stats.mode === "delay") return new Promise((resolve, reject) => {
        stats.finish = () => resolve({ createVisit });
        stats.reject = () => reject(Error("fixture stale failure"));
      });
      if (stats.mode === "reject") return Promise.reject(Error("fixture download"));
      return Promise.resolve({ createVisit });
    }
    const host = createVisits(g, { busy: () => stats.busy, sites: [
      { id: "first", es: "Pabellón de prueba", en: "Test pavilion", load: () => load("first") },
      { id: "second", es: "Galería de prueba al aire libre", en: "Outdoor test gallery", load: () => load("second") },
    ] });
    const city = () => ({
      paused: g.paused, mode: g.mode, photo: g.photo, time: g.time, lang: g.lang, firstPerson: g.firstPerson,
      focus: g.focus.toArray(), heading: g.heading, vehicle: g.vehicle, speed: g.speed, input: g.input,
      camera: [...g.camera.position.toArray(), ...g.camera.quaternion.toArray(), g.camera.fov],
      storage: { ...localStorage }, navigation: nav.snapshot, chunks: [...g.chunks.list.keys()],
      night: env.uNight.value, clock: env.uTime.value, exposure: g.renderer.toneMappingExposure,
      hidden: [...document.querySelectorAll("#ui > *:not(.visits-host)")].map(e => [e.className, e.hidden, e.inert]),
      canvases: document.querySelectorAll("canvas").length, sheet: document.querySelector(".pause").scrollTop,
    });
    // The browser can scroll the opener after a preceding notice reflows.
    // Observe the offset at click, before the actual host runs.
    document.addEventListener("click", e => {
      if (e.target.closest("[data-visit]")) stats.openScroll = city().sheet;
    }, true);
    stats.start = env.uTime.value;
    window.test = { stats, host, city, gpu: () => ({ ...g.renderer.info.memory, programs: g.renderer.info.programs.length }) };
  });

  const dialog = loc(".visits-host[open]"), back = loc(".visits-back"), action = loc(".visits-controls button");
  const first = loc('[data-visit="first"]'), second = loc('[data-visit="second"]');
  const city = () => page.evaluate(() => test.city());
  const verifyReturn = async before => {
    const sheet = (await stats()).openScroll;
    assert.equal(typeof sheet, "number");
    assert.deepEqual(await city(), { ...before, sheet });
  };
  const mode = name => page.evaluate(n => { test.stats.mode = n; }, name);
  const stats = () => page.evaluate(() => test.stats);
  const frame = () => page.evaluate(() => test.host.render(.025));
  const paused = async () => {
    assert(!await page.evaluate(() => test.host.active()));
    assert.equal(await frame(), false);
    await loc(".pause .first").waitFor();
    assert.equal(await dialog.count(), 0);
  };
  const checkKeys = async () => {
    for (const k of ["l", "p", "c", "m", "Shift+t", "Shift+g", "t", "g", "n", "w", "x", "r", "q"]) await key(k);
    assert.equal(await page.evaluate(() => __town.g.paused && !__town.passport.isOpen() &&
      !__town.tour.isActive() && !__town.photo.isActive() && !__town.fierro.active()), true);
    assert.equal(await dialog.count(), 1);
  };
  await openPauseActivities(page, true);
  await loc(".visits-menu summary").tap();
  await first.scrollIntoViewIfNeeded();
  assert.match(await loc(".visits-menu").innerText(), /Fuera del mapa/);
  assert.deepEqual((await stats()).loads, []);
  await page.evaluate(() => { test.stats.busy = true; });
  await first.tap();
  assert.match(await loc(".visits-menu p").innerText(), /modo libre/);
  assert.deepEqual((await stats()).loads, []);
  await page.evaluate(() => { test.stats.busy = false; __bench.draw = true; });
  if (out) {
    await page.evaluate(() => new Promise(done => {
      __town.freeze(false);
      requestAnimationFrame(() => { __town.freeze(); done(); });
    }));
    await shot("pause");
  }
  const baseline = await city(), start = requests.length;
  assert.equal(baseline.night, 1);
  await mode("delay");
  await first.tap();
  assert.equal(await frame(), true);
  assert.equal(await dialog.getAttribute("aria-labelledby"), "visits-title");
  assert.match(await dialog.innerText(), /Abriendo/);
  await checkKeys();
  await page.evaluate(() => {
    document.querySelector(".pause .first").click();
    document.querySelector(".pause .x").click();
    document.querySelector(".pause .first").focus();
  });
  await key("Tab");
  assert(await back.evaluate(b => document.activeElement === b));
  await key("Escape");
  await paused();
  assert(await first.evaluate(b => document.activeElement === b));
  await verifyReturn(baseline);
  await mode("ok");
  // Scroll the actual opener into view before measuring the state it should restore.
  await second.scrollIntoViewIfNeeded();
  const secondBaseline = await city();
  await second.tap();
  await page.evaluate(() => test.stats.finish());
  assert.equal((await stats()).made, 1);
  assert.equal(await frame(), true);
  await shot("phone");
  assert.deepEqual((await stats()).args, ["es", true, "noche"]);
  assert.deepEqual((await stats()).size, [390, 844]);
  assert.equal((await stats()).draws, 1);
  assert.equal((await stats()).updates, 1);
  await checkKeys();
  const keys = (await stats()).keys;
  assert(keys.includes("keydownKeyW") && keys.includes("keyupKeyW"));
  await key("Shift+Tab");
  assert(await action.evaluate(b => document.activeElement === b));
  await key("Space");
  await key("Enter");
  await action.tap();
  assert.equal((await stats()).clicks, 3);
  assert.equal((await stats()).taps, 1);
  await key("Tab");
  assert(await back.evaluate(b => document.activeElement === b));
  const releases = (await stats()).releases;
  await page.evaluate(() => dispatchEvent(new Event("blur")));
  assert.equal((await stats()).releases, releases + 1);
  for (const [width, height] of [[844, 390], [320, 568], [1280, 720], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(w => test.stats.size[0] === w, width);
    assert.equal(await frame(), true);
    assert.deepEqual((await stats()).size, [width, height]);
    assert(await back.evaluate(b => {
      const r = b.getBoundingClientRect(), h = b.parentElement.getBoundingClientRect();
      return h.height <= 62 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth &&
        document.elementFromPoint(r.x + 10, r.y + 10).closest("button") === b;
    }));
    if (width === 844) await shot("landscape");
  }
  await back.tap();
  await paused();
  await verifyReturn(secondBaseline);

  await mode("delay");
  await first.click();
  await page.evaluate(() => { test.stats.busy = true; test.stats.finish(); });
  await paused();
  assert.equal((await stats()).made, 1);
  await page.evaluate(() => { test.stats.busy = false; });
  await loc(".settings").evaluate(d => { d.open = true; });
  await loc(".settings [role=group]:is([aria-label='Idioma'],[aria-label='Language']) button:last-child").click();
  await first.scrollIntoViewIfNeeded();
  assert.equal(await first.innerText(), "Test pavilion");
  const english = await city();
  await mode("reject");
  await first.click();
  await loc(".visits-retry").waitFor();
  assert.match(await dialog.innerText(), /Couldn’t open/);
  await checkKeys();
  await shot("retry");
  for (const failure of ["setup", "resize", "update", "ok"]) {
    await mode(failure);
    await loc(".visits-retry").click();
    await frame();
    if (failure !== "ok") assert(await loc(".visits-retry").isVisible());
  }
  assert.deepEqual((await stats()).args, ["en", true, "noche"]);
  assert.equal(await back.getAttribute("aria-label"), "Back to Pause");
  assert.deepEqual((await stats()).issues, []);
  await mode("dispose");
  await back.focus();
  await key("Space");
  await paused();
  await verifyReturn(english);

  const cdp = await page.context().newCDPSession(page);
  async function counts() {
    const listeners = [];
    for (const expression of ["window", "document", "__town.g.renderer.domElement"]) {
      const { result: { objectId } } = await cdp.send("Runtime.evaluate", { expression });
      listeners.push((await cdp.send("DOMDebugger.getEventListeners", { objectId })).listeners.length);
      await cdp.send("Runtime.releaseObject", { objectId });
    }
    return { ...await page.evaluate(() => test.gpu()), listeners };
  }
  await mode("ok");
  const before = await counts();
  const visits = await page.evaluate(async () => {
    const { host, stats, gpu } = test, { g } = __town;
    const b = document.querySelector('[data-visit="first"]');
    const counts = [], oldTarget = g.renderer.getRenderTarget(), clear = g.renderer.autoClear;
    g.renderer.autoClear = false;
    for (let i = 0; i < 20; i++) {
      const { updates, draws } = stats;
      b.click();
      await Promise.resolve();
      if (!host.render(.02) || stats.updates !== updates + 1 || stats.draws !== draws + 1 ||
          g.renderer.autoClear || g.renderer.getRenderTarget() !== oldTarget) throw Error("frame ownership");
      const button = document.querySelector(".visits-controls button");
      const clicked = stats.clicks;
      document.querySelector(".visits-back").click();
      button.click();
      if (clicked !== stats.clicks || host.active() || document.activeElement !== b) throw Error("return");
      counts.push(gpu());
    }
    g.renderer.autoClear = clear;
    return counts;
  });
  const after = await counts();
  assert.deepEqual(after, before);
  for (const sample of visits) assert.deepEqual(sample, await page.evaluate(() => test.gpu()));
  await verifyReturn(english);
  assert.deepEqual(requests.slice(start), []);
  await mode("delay");
  await first.click();
  await page.evaluate(() => { test.host.dispose(); test.host.dispose(); test.stats.reject(); });
  await paused();
  const end = await stats();
  assert.equal(end.made, end.disposed);
  assert.equal(end.aborts, end.disposed + 1); // setup threw before returning a scene
  assert.deepEqual(end.issues, []);
  assert.equal(await loc(".visits-menu, .visits-host, vite-error-overlay").count(), 0);
  await page.evaluate(() => { __bench.draw = false; __town.freeze(false); });
  await key("Escape");
  assert.equal(await page.evaluate(() => __town.g.paused), false);
  assert(!requests.some(p => p.includes("/fierro/run.") || p.includes("/cdmx-roam-api")));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ before, after, cycles: visits.length, made: end.made, disposed: end.disposed, aborts: end.aborts }));
  console.log("PASS test-v32-33-visits · real Pause, ES/EN, loading, isolation, resize, retry, stale results, GPU and teardown");
} finally {
  await browser?.close();
  await server.close();
}
