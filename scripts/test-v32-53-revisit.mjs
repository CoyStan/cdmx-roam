// node scripts/test-v32-53-revisit.mjs [directory for rendered JPEGs]
// Exercise both lazy sites from the normal title and Pause. No fixture sites,
// production transforms, QA auto-start, or requests to a score service.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const out = process.argv[2], port = 4663, host = "127.0.0.1";
if (out) mkdirSync(out, { recursive: true });
process.env.VITE_FIERRO_API = "";
const vite = await createServer({
  cacheDir: ".cache/vite-revisit-" + port, logLevel: "error",
  server: { host, port, strictPort: true, hmr: false, watch: null },
});
const boat = "xochimilco", plaza = "tlatelolco";
const entry = site => '[data-visit="' + site + '"]';
const ui = site => site === boat ? ".xochi-pad" : ".ttl-panel";
const phone = { width: 390, height: 844 }, desktop = { width: 1180, height: 720 };
let browser;
try {
  await vite.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"] });
  for (const mobile of [true, false]) await exercise(mobile);
} finally {
  await browser?.close();
  await vite.close();
}

async function exercise(mobile) {
  const viewport = mobile ? phone : desktop, device = mobile ? "phone" : "desktop";
  const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile, locale: mobile ? "en-US" : "es-MX" });
  const cdp = await page.context().newCDPSession(page);
  const loc = s => page.locator(s), key = k => page.keyboard.press(k);
  const hit = s => mobile ? loc(s).tap() : loc(s).click();
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 30000 });
  const frames = n => page.evaluate(async count => {
    for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
  }, n);
  page.setDefaultTimeout(30000);
  const errors = [], modules = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e); });
  page.on("console", m => {
    if (m.type() === "error") errors.push(m.text());
    if (["warning", "error"].includes(m.type())) console.warn(m.text().slice(0, 250));
  });
  // Hold the first real download until a second visit owns the dialog.
  const release = Promise.withResolvers();
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.host !== host + ":" + port || /cdmx-roam-api|\/v1\/|\/fierro\/run/.test(url.pathname)) {
      errors.push(url.href);
      return route.abort();
    }
    const site = url.pathname.match(/\/visits\/(xochimilco|tlatelolco)\.ts$/)?.[1];
    if (site) {
      modules.push(site);
      if (modules.length === 1) await release.promise;
    }
    return route.continue();
  });
  await page.addInitScript({ content: '(' + bench + ')(); __bench.draw = false;' });
  await page.addInitScript(isPhone => {
    localStorage.setItem("cdmx-who", "estudiante");
    localStorage.setItem("cdmx-lang", isPhone ? "es" : "en");
    localStorage.setItem("cdmx-time", "dia");
    localStorage.setItem("cdmx-sound", "1");
    localStorage.setItem("cdmx-stories-v1", JSON.stringify({ seen: true, done: ["reforma"], id: "centro", step: 1 }));
  }, mobile);
  const url = vite.resolvedUrls.local[0] + "?q=low";
  console.log(device, url);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready && document.querySelector(".title.live"), null, { timeout: 180000 });
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  assert.equal(await loc(".title .start span").innerText(), mobile ? "Jugar" : "Play");
  assert.equal(await page.evaluate(() => __town.g.mode), "title");
  await hit(".title .start");
  await wait(() => __town.g.mode === "walk" && !document.querySelector(".title,.iris-close,.iris-open"));
  await loc(".cdmx-radar").waitFor();
  // Inspect the running navigator and audio context without enabling QA mode.
  async function instance(expression, name) {
    const group = "inspect-" + name;
    const { result } = await cdp.send("Runtime.evaluate", { expression, objectGroup: group, awaitPromise: true });
    const { objects } = await cdp.send("Runtime.queryObjects", { prototypeObjectId: result.objectId, objectGroup: group });
    const count = await cdp.send("Runtime.callFunctionOn", { objectId: objects.objectId,
      functionDeclaration: "function() { window." + name + " = this[0]; return this.length }" });
    await cdp.send("Runtime.releaseObjectGroup", { objectGroup: group });
    assert.equal(count.result.value, 1, name);
  }
  await instance('import(new URL("src/core/navigation.ts", location.href)).then(m => m.Navigator.prototype)', "__gps");
  await hit(".cdmx-radar");
  await hit(".atlas-place:nth-child(2) .gps-route");
  await wait(() => __gps.snapshot.status === "active");
  await instance("AudioContext.prototype", "__audio");
  await wait(() => __audio.state === "running");
  await page.evaluate(async () => {
    const { g } = __town, r = g.renderer, gl = r.getContext(), player = g.scene.getObjectByName("player");
    const { env } = await import(new URL("src/core/env.ts", location.href));
    const sheet = document.querySelector(".pause");
    sheet.addEventListener("click", e => {
      if (e.target.closest("[data-visit]")) window.openerScroll = sheet.scrollTop;
    }, true);
    window.city = () => ({
      mode: g.mode, paused: g.paused, photo: g.photo, first: g.firstPerson, time: g.time, lang: g.lang,
      focus: g.focus.toArray(), heading: g.heading, vehicle: g.vehicle, speed: g.speed, input: g.input,
      camera: [g.camera.uuid, ...g.camera.position.toArray(), ...g.camera.quaternion.toArray(), g.camera.fov,
        ...g.camera.projectionMatrix.elements], clock: env.uTime.value, night: env.uNight.value,
      avatar: [player.uuid, player.visible, player.material.map.image.src, ...player.matrixWorld.elements],
      gps: __gps.snapshot, storage: { ...localStorage }, mission: document.querySelector(".ms-menu").textContent,
      gl: [gl.isContextLost(), gl.getError(), r.getRenderTarget()?.uuid, r.autoClear, r.shadowMap.autoUpdate,
        r.shadowMap.needsUpdate, r.toneMappingExposure, r.outputColorSpace, g.scene.environment?.uuid],
    });
    // Record only numeric poses. Don't keep a visit scene or camera alive.
    const render = r.render;
    r.render = function (scene, camera) {
      if (scene !== g.scene && scene.isScene && document.querySelector(".visits-controls")) {
        window.pose = [...camera.position.toArray(), ...camera.quaternion.toArray(), camera.fov, camera.aspect];
        window.lighting = [g.time, env.uNight.value, r.toneMappingExposure, scene.environmentIntensity];
      }
      return render.apply(this, arguments);
    };
  });
  const city = () => page.evaluate(() => city());
  const pose = () => page.evaluate(() => window.pose);
  async function shot(name) {
    if (!out) return;
    await page.evaluate(() => __bench.hold(true));
    await page.waitForFunction(() => __bench.pending?.length, null, { polling: 30 });
    try {
      await page.evaluate(() => {
        __bench.draw = true;
        __bench.advance();
        __bench.draw = false;
        const { renderer } = __town.g;
        if (!renderer.info.render.calls || renderer.getContext().getError()) throw Error("WebGL frame failed");
      });
      await page.screenshot({ path: out + "/" + device + "-" + name + ".jpg", quality: 84, timeout: 90000 });
    } finally { await page.evaluate(() => __bench.hold(false)); }
  }
  async function pause() {
    if (mobile) await hit(".pauseb"); else await key("Escape");
    await loc(".pause .first").waitFor();
    await openPauseActivities(page, mobile);
    if (!(await loc(".visits-menu").evaluate(el => el.open))) await hit(".visits-menu summary");
    await wait(() => __audio.state === "suspended");
  }
  async function open(site) {
    await hit(entry(site));
    await loc(ui(site)).waitFor();
    await frames(2);
    assert.equal(await loc(".visits-host[open]").count(), 1);
    assert.equal(await loc("#visits-title").innerText(), await loc(entry(site)).textContent());
    assert.equal(await loc(".visits-back").getAttribute("aria-label"), (await city()).lang === "es" ? "Volver a Pausa" : "Back to Pause");
  }
  async function back(site, before, escape = false) {
    if (escape) await key("Escape"); else await hit(".visits-back");
    await loc(".pause .first").waitFor();
    assert.equal(await loc(".visits-host, .visits-controls").count(), 0);
    assert(await loc(entry(site)).evaluate(b => b === document.activeElement));
    const scroll = await loc(".pause").evaluate(sheet => [window.openerScroll, sheet.scrollTop]);
    if (scroll[0] !== scroll[1]) console.warn(device, site, "Pause scroll changed", scroll);
    assert.deepEqual(await page.evaluate(() => city().gl.slice(0, 2)), [false, 0]);
    assert.deepEqual(await city(), before);
  }
  await pause();
  const initial = await city();
  assert.deepEqual([initial.mode, initial.time, initial.gps.destination.id], ["walk", "dia", "torres"]);
  assert.match(initial.avatar[2], /estudiante\.webp/);
  assert.match(initial.mission, /1\/5.*(Retomar|Resume) · Centro/);
  assert.equal(await page.evaluate(() => __town.g.quality.mobile), mobile);
  assert.deepEqual(modules, []);
  const first = mobile ? boat : plaza, second = mobile ? plaza : boat;
  const pending = page.waitForRequest(r => new URL(r.url()).pathname.endsWith("/" + first + ".ts"));
  await hit(entry(first));
  await loc(".visits-status").waitFor();
  await pending;
  await back(first, initial, true);
  await open(second);
  const arrived = page.waitForResponse(r => new URL(r.url()).pathname.endsWith("/" + first + ".ts"));
  release.resolve();
  await (await arrived).finished();
  await frames(5);
  assert.equal(await loc(ui(first)).count(), 0);
  assert(await loc(ui(second)).isVisible());
  await back(second, initial);
  console.log(device, "PASS title, saved avatar, GPS, active audio, cancelled import and other site");

  async function rotate(width, height) {
    await page.setViewportSize({ width, height });
    await wait(aspect => window.pose.at(-1) === aspect, width / height);
    assert(await loc(".visits-host button:visible").evaluateAll(buttons => buttons.every(b => {
      const { x, y, width, height } = b.getBoundingClientRect();
      return width >= 44 && height >= 44 && x >= 0 && x + width <= innerWidth && y >= 0 &&
        y + height <= innerHeight && document.elementFromPoint(x + width / 2, y + height / 2)?.closest("button") === b;
    })));
  }
  async function isolate() {
    for (const k of ["m", "Shift+t", "Shift+g", "c", "p", "t", "l", "g", "e", "n", "q"]) await key(k);
    await page.evaluate(() => {
      for (const s of [".pause .first", ".pause .x", ".pause .tour-launch", ".atlas .gps-cancel", ".hud .time"])
        document.querySelector(s).click();
    });
    assert(await loc(".visits-host").isVisible());
    assert(!(await loc(".pause .first").isVisible()));
    assert(await page.evaluate(() => __audio.state === "suspended" && !__town.g.photo && __town.g.paused));
  }
  const blur = () => page.evaluate(() => dispatchEvent(new Event("blur")));
  async function moveBoat(lang) {
    const buttons = ".xochi-actions button";
    assert.equal(await loc(buttons).nth(1).innerText(), lang === "es" ? "Avanzar" : "Push off");
    assert.match(await loc(".xochi-distance").innerText(), /0 \/ 6/);
    const a = await pose();
    if (mobile) {
      const b = await loc(buttons).nth(1).boundingBox();
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
    } else {
      await page.keyboard.down("w");
      await page.keyboard.down("d");
    }
    await wait(() => !!document.querySelector(".xochi-actions [data-held]") &&
      parseFloat(document.querySelector(".xochi-progress").style.width) > 3);
    assert.notDeepEqual(await pose(), a);
    await blur();
    await frames(2);
    assert.equal(await loc(".xochi-actions [data-held]").count(), 0);
    if (mobile) await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    else { await page.keyboard.up("w"); await page.keyboard.up("d"); }
    await hit(buttons + ":last-child");
    await frames(2);
    assert.equal(await loc(buttons).last().innerText(), lang === "es" ? "Por fuera" : "Outside");
    assert((await pose())[7] > a[7]);
  }
  async function findDetails(lang) {
    const labels = lang === "es" ? ["Ruinas", "Santiago", "Torre", "Panorámica"] : ["Ruins", "Santiago", "Tower", "Panorama"];
    assert.deepEqual(await loc(".ttl-view").allInnerTexts(), labels);
    assert(await loc(".ttl-view").last().isDisabled());
    const start = await pose();
    await page.keyboard.down("ArrowRight"); await page.keyboard.down("ArrowUp");
    await frames(4);
    await blur();
    const stopped = await pose();
    assert.notDeepEqual(stopped, start);
    await frames(4);
    assert.deepEqual(await pose(), stopped);
    await page.keyboard.up("ArrowRight"); await page.keyboard.up("ArrowUp");
    // Sightlines to the twin steps, rose window and tower from the default views.
    const points = [[5.25, 5, 6], [10.4, 23.6, 24], [-6.2, 45, 30]];
    for (let i = 0; i < 4; i++) {
      await hit(".ttl-view:nth-child(" + (i + 1) + ")");
      await wait(i => document.querySelectorAll(".ttl-view")[i].getAttribute("aria-pressed") === "true" &&
        !Number(document.querySelector(".ttl-fade").style.opacity), i);
      if (i === 3) break;
      const [yaw, elevation, pitch] = points[i].map(n => n * Math.PI / 180);
      const f = viewport.height / (2 * Math.tan((await pose())[7] * Math.PI / 360));
      const z = Math.cos(yaw) * Math.cos(pitch) + Math.tan(elevation) * Math.sin(pitch);
      const x = viewport.width / 2 + f * Math.sin(yaw) / z;
      const y = viewport.height / 2 - f * (Math.tan(elevation) * Math.cos(pitch) - Math.cos(yaw) * Math.sin(pitch)) / z;
      if (mobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
      assert.match(await loc(".ttl-view").nth(i).getAttribute("aria-label"), /Detalle encontrado|Detail found/);
    }
    assert(await loc(".ttl-view").last().isEnabled());
  }
  for (const round of [0, 1]) {
    if (round) {
      if (!await loc(".settings").evaluate(d => d.open)) await hit(".settings summary");
      await hit(".settings [role=group]:is([aria-label='Idioma'],[aria-label='Language']) button:" + (mobile ? "last" : "first") + "-child");
      await hit(".settings [role=group]:is([aria-label='Hora'],[aria-label='Time']) button:last-child");
      await hit(".settings [role=group]:is([aria-label='Sonido'],[aria-label='Sound']) button:last-child");
    }
    const before = await city(), lang = before.lang;
    assert.equal(lang, (mobile ? ["es", "en"] : ["en", "es"])[round]);
    assert.equal(before.time, round ? "noche" : "dia");
    assert.equal(before.storage["cdmx-sound"], round ? "0" : "1");
    await open(boat);
    await isolate();
    if (mobile && !round) {
      for (const size of [[844, 390], [320, 568], [740, 360], [390, 844]]) await rotate(...size);
    }
    if (!round) await shot("boat-" + lang);
    await moveBoat(lang);
    await back(boat, before);
    await open(plaza);
    await isolate();
    if (mobile && !round) {
      await rotate(844, 390);
      await shot("landscape-" + lang);
      for (const size of [[320, 568], [740, 360], [390, 844]]) await rotate(...size);
    }
    if (round) {
      const preview = await page.evaluate(() => lighting);
      assert.deepEqual(preview, ["noche", 1, 1.09, 1.08]);
      console.log(device, "plaza, changed time inside Pause", preview);
      await shot("night-" + lang);
    }
    await findDetails(lang);
    if (!round) await shot("panorama-" + lang);
    await back(plaza, before, true);
    console.log(device, lang, "PASS boat movement, plaza panorama, blur, shortcut isolation, return", before.time, before.night);
  }

  async function counts() {
    const listeners = [];
    for (const expression of ["window", "document", "__town.g.renderer.domElement"]) {
      const { result: { objectId } } = await cdp.send("Runtime.evaluate", { expression });
      listeners.push((await cdp.send("DOMDebugger.getEventListeners", { objectId })).listeners.length);
      await cdp.send("Runtime.releaseObject", { objectId });
    }
    return { ...await page.evaluate(() => ({ ...__town.g.renderer.info.memory })), listeners };
  }
  if (mobile) {
    // Paused, both sites warm. Verify counters can see a live view plus a
    // disposable 1px texture (neither site currently owns a texture).
    const start = await counts(), state = await city();
    await open(boat);
    await page.evaluate(() => {
      const { g } = __town, Texture = g.scene.getObjectByName("player").material.map.constructor;
      const pixel = document.createElement("canvas");
      pixel.width = pixel.height = 1;
      window.sample = new Texture(pixel);
      sample.needsUpdate = true;
      g.renderer.initTexture(sample);
    });
    const live = await counts();
    console.log("Positive control", { start, live });
    assert(live.geometries > start.geometries && live.textures > start.textures);
    assert(live.listeners.every((n, i) => n > start.listeners[i]));
    await page.evaluate(() => { sample.dispose(); delete window.sample; });
    await back(boat, state);
    assert.deepEqual(await counts(), start);
    for (let i = 0; i < 12; i++) {
      for (const site of [boat, plaza]) {
        await open(site);
        await back(site, state, true);
        assert.deepEqual(await counts(), start, site + " cycle " + (i + 1));
      }
    }
    console.log("PASS 24 real returns", await counts());
  }
  assert.deepEqual(modules, [first, second]);
  await hit(".pause .first");
  await wait(() => city().night === 1);
  assert.equal(await page.evaluate(() => __audio.state), "suspended");
  await key("m");
  await wait(() => __audio.state === "running");
  await pause();
  const night = await city();
  await open(plaza);
  console.log(device, "plaza, after Resume", await page.evaluate(() => lighting));
  await shot("settled-" + night.lang);
  await back(plaza, night);
  await hit(".pause .first");
  await key("Shift+g");
  await loc(".atlas .gps-status").waitFor();
  assert.match(await loc(".atlas .gps-status").innerText(), /Reforma/);
  await key("Escape");
  await key("p");
  await loc(".postal[open]").waitFor();
  await key("Escape");
  await wait(() => !__town.g.photo);
  await key("v");
  await pause();
  await hit(entry(boat));
  assert.match(await loc(".visits-menu p").innerText(), /tercera persona|third person/);
  assert.equal(await loc(".visits-host").count(), 0);
  await key("Escape"); await key("v");
  await page.keyboard.down("x"); await page.keyboard.down("w");
  await pause();
  const walking = await city();
  await open(plaza);
  await page.keyboard.up("x"); await page.keyboard.up("w");
  await back(plaza, walking);
  await hit(".pause .first");
  await page.keyboard.down("w");
  await wait(() => __town.g.speed > 2.5);
  await page.keyboard.up("w");
  console.log(device, "PASS slow walk released during visit");
  await key("c");
  await hit(".ridecard:has-text('Taxi Rosa')");
  await wait(() => __town.g.mode === "drive" && __gps.snapshot.status === "active");
  await page.keyboard.down("w"); await page.keyboard.down("d");
  await wait(() => __town.g.speed > .2 && __town.g.input.x === 1);
  await pause();
  const driving = await city();
  assert.equal(driving.input.gas, 0);
  await open(boat);
  await page.keyboard.up("w"); await page.keyboard.up("d");
  await back(boat, driving);
  await open(plaza);
  await back(plaza, driving);
  await hit(".pause .first");
  await frames(2);
  assert.equal((await city()).mode, "drive");
  assert.equal((await city()).input.x, 0);
  await shot("return");
  console.log(device, "PASS time, sound, Atlas, photo, first-person guard, driving", driving.vehicle, driving.speed);

  await key("t");
  await loc(".cdmx-tour").waitFor();
  await key("ArrowRight");
  await key("Escape");
  await loc(".cdmx-tour").waitFor({ state: "hidden" });
  await wait(() => __gps.snapshot.status === "idle");
  await pause();
  await hit(".ms-menu summary");
  await hit(".ms-menu button:has-text('Centro')");
  await wait(() => __gps.snapshot.destination?.id === "story-centro-1");
  await pause();
  await hit(entry(plaza));
  assert.match(await loc(".visits-menu p").innerText(), /modo libre|free roam/);
  assert.equal(await loc(".visits-host").count(), 0);
  await hit(".ms-menu button:last-child");
  await pause();
  await open(first);
  const hide = persisted => page.evaluate(value => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: value })), persisted);
  await hide(true);
  assert(await loc(ui(first)).isVisible());
  await hide(false);
  assert.equal(await loc(".visits-menu, .visits-host, vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log(device, "PASS tour, mission checkpoint, busy guard, pagehide and console");
  await page.close();
}
