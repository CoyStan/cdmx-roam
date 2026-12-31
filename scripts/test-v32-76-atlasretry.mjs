// After VITE_FIERRO_API= vite build, run with an optional JPEG / JSON directory.
// Use a board-free build so even the Fierro practice card stays entirely local.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = "127.0.0.1", port = 4686, base = "/cdmx-roam/";
  const { chromium } = await import("playwright"), { preview } = await import("vite");
  const server = await preview({ configFile:false, envFile:false, logLevel:"error", base, appType:"mpa",
    preview:{ host, port, strictPort:true }, build:{ outDir:"dist" } });
  let browser;
  try {
    browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
    await check(browser, "http://" + host + ":" + port + base, process.argv[2]);
  } finally {
    await browser?.close();
    await server.close();
  }
}

export async function check(browser, url, out) {
  const result = { chromium: browser.version(), runs: [], passed: false };
  if (out) mkdirSync(out, { recursive: true });
  const save = () => { if (out) writeFileSync(out + "/status.json", JSON.stringify(result, null, 2) + "\n"); };
  try {
    for (const mobile of [true, false]) {
      const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
      for (const fault of ["transient", "persistent", "healthy"]) {
        const name = (mobile ? "phone-" : "desktop-") + fault;
        const log = { name, map: [], stories: [], checks: [], screenshots: [], errors: [], blocked: [], console: [] };
        result.runs.push(log);
        const page = await browser.newPage({ viewport, locale: mobile ? "es-MX" : "en-US",
          isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
        try {
          await exercise({ page, url, out, mobile, fault, log, result, save });
        } catch (error) {
          log.failure = error.stack || String(error);
          console.error(name, error);
          save();
        } finally { await page.close(); }
      }
    }
    assert(result.runs.every(run => !run.failure), "Some Atlas checks failed");
    result.passed = true;
    console.log("PASS Atlas import, automatic and manual recovery, controls and busy guards");
  } catch (error) {
    result.failure = error.stack;
    throw error;
  } finally { save(); }
}

async function exercise({ page, url: root, out, mobile, fault, log, result, save }) {
  const name = log.name, { origin, pathname: base } = new URL(root);
  const mark = check => { log.checks.push(check); console.log(name, check); save(); };
  page.setDefaultTimeout(15000);
  let fail = fault !== "healthy", hold = fault === "healthy" ? Promise.withResolvers() : null, loads = 0;
  const mapFailed = Promise.withResolvers();
  const story = /\/assets\/story-map-[\w-]+\.js$/, map = /\/world\/map\.bin$/;
  page.on("pageerror", e => log.errors.push(e.message));
  page.on("console", m => {
    if (!["error", "warning"].includes(m.type())) return;
    const text = m.text().slice(0, 250), url = m.location().url;
    log.console.push({ text, url });
    if (/^atlas .*503 .*map\.bin/.test(text)) mapFailed.resolve();
    if (m.type() === "error" && !(/503/.test(text) && (story.test(url) || map.test(url.split("?")[0])))) log.errors.push(text);
  });
  page.on("response", response => {
    const { pathname } = new URL(response.url());
    if (story.test(pathname)) log.stories.push(response.status());
    else if (map.test(pathname)) log.map.push(response.status());
    else if (response.status() >= 400) log.errors.push(response.url());
  });
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.origin !== origin || request.method() !== "GET" || !path.startsWith(base) || /\/v1\/|score|leaderboard/.test(path)) {
      log.blocked.push(request.url());
      return route.abort();
    }
    if (request.isNavigationRequest()) loads++;
    if (story.test(path)) {
      (log.imports ??= []).push(url.href);
      await hold?.promise;
      if (fail) {
        if (fault === "transient") fail = false;
        return route.fulfill({ status: 503, body: "Missions unavailable" });
      }
    }
    if (map.test(path) && fault === "transient" && !log.map.length) return route.fulfill({ status: 503, body: "Map unavailable" });
    return route.continue();
  });

  await page.addInitScript({ content: `(${bench})(); window.__bench.draw = false; localStorage.setItem("cdmx-sound","0")` });
  await page.addInitScript(() => {
    // Record the actual city transform and badges, without importing source modules.
    const p = CanvasRenderingContext2D.prototype, clip = p.clip, arc = p.arc;
    p.clip = function (...args) {
      if (this.canvas.className === "chart") {
        const { a, e, f } = this.getTransform();
        window.chart = { scale: a, x: e, y: f, pins: [], scrap: [] };
      }
      return clip.apply(this, args);
    };
    p.arc = function (x, y, r, ...args) {
      if (this.canvas.className === "chart" && (r === 13 || r === 11)) window.chart[r === 13 ? "pins" : "scrap"].push([x, y]);
      return arc.call(this, x, y, r, ...args);
    };
  });
  const loc = s => page.locator(s), key = k => page.keyboard.press(k);
  const click = s => mobile ? loc(s).tap() : loc(s).click();
  const point = (x, y) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  const tick = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const wait = fn => page.waitForFunction(fn, null, { timeout: 90000 });
  const open = async () => {
    if (mobile) await click(".cdmx-radar"); else await key("Shift+g");
    await loc(".atlas").waitFor();
    await tick();
  };
  const close = async () => {
    if (mobile) await click(".atlas .head .x"); else await key("Escape");
    await loc(".atlas").waitFor({ state: "hidden" });
  };
  const shot = async label => {
    if (!out) return;
    const file = name + "-" + label + ".jpg";
    await page.evaluate(() => { __town.freeze(false); __bench.draw = true; });
    await tick();
    await page.evaluate(() => { __town.freeze(); __bench.draw = false; });
    await page.screenshot({ path: out + "/" + file, quality: 82, animations: "disabled", timeout: 90000 });
    log.screenshots.push(file);
  };
  const view = async () => { await tick(); return page.evaluate(() => window.chart); };
  const resize = async (width, height) => { await page.setViewportSize({ width, height }); await tick(); };
  const nav = () => page.evaluate(() => __town.nav.snapshot.destination);
  async function overview(control) {
    const { scale, x, y, pins } = await view(), [west, north, east, south] = bounds;
    const chart = await loc(".chart").boundingBox();
    assert(x + scale * west >= 0 && y + scale * north >= 0 && x + scale * east <= chart.width && y + scale * south <= chart.height, "City cropped");
    assert.equal(pins.length, 0);
    assert.equal(await loc(".atlas-place").count(), 12);
    const es = await page.evaluate(() => __town.g.lang === "es");
    assert.match(await loc(".atlas-legend:visible").innerText(), es ? /Ver en el mapa[\s\S]*GPS/i : /Show on map[\s\S]*GPS/i);
    const last = loc(".atlas-place:last-child");
    assert.equal(await last.locator(".card").getAttribute("aria-label"), es ? "Ver en el mapa · CU · UNAM" : "Show on map · CU · UNAM");
    assert.equal(await last.locator(".gps-route").getAttribute("aria-label"), es ? "Marcar ruta · CU · UNAM" : "Set route · CU · UNAM");
    for (const selector of [control, ".journal-toggle", ".atlas .head .x", ".zoomers button:last-child"]) {
      const ok = await loc(selector).evaluate(el => {
        const b = el.getBoundingClientRect();
        return b.width >= 44 && b.height >= 44 && el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      });
      assert(ok, selector + " obstructed");
    }
    return loc(".atlas .cards").boundingBox();
  }
  const retry = ".missions-retry", ready = retry + '[aria-disabled="false"]', loading = retry + '[aria-disabled="true"]';
  // Start beside Lola. Her legacy invitation is no longer pushed across
  // the city over the first delivery.
  const url = origin + base + "?qa=1&q=low&time=dia&at=-54,27,2.03";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await wait(() => window.__town?.ready && document.querySelector(".ms[data-state=offer]"));
  // Inspect the actual hosted build, which may live outside this checkout.
  const { entry, bounds } = await page.evaluate(() => ({
    entry: document.querySelector('script[type="module"][src]')?.getAttribute("src"),
    bounds: __town.g.worldIndex.bounds,
  }));
  assert(entry?.startsWith(base + "assets/index-"), "Expected a production build");
  if (result.entry) assert.equal(entry, result.entry);
  result.entry = entry;
  // The paused street behind the opaque sheet only needs drawing for JPEGs.
  await page.evaluate(() => __town.g.on("pause", paused => __town.freeze(paused)));
  if (fault === "transient") await Promise.race([mapFailed.promise, page.waitForTimeout(1500)]);
  assert.equal(await page.title(), "CDMX Roam");
  assert.equal(page.url(), url);
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.equal(log.imports, undefined, "Missions loaded before the Atlas opened");
  await open();
  let directory;
  if (fault === "persistent") {
    await loc(ready).waitFor();
    assert.deepEqual(log.stories, [503, 503]);
    assert.match(await loc(ready).innerText(), mobile ? /Misiones.*Reintentar/ : /Missions.*Retry/);
    await overview(ready);
    assert.equal(await loc(".story-panel, .map-layers").count(), 0);
    await shot("retry");
    await key("Shift+Tab");
    assert(await loc(".zoomers button:last-child:focus").count());
    await key("Tab");
    await key("Tab");
    assert(await loc(".atlas-fold:focus").count());
    await key("Tab");
    assert(await loc(ready + ":focus").count());
    hold = Promise.withResolvers();
    await key("Enter");
    await loc(loading).waitFor();
    const b = await loc(loading).boundingBox();
    for (let i = 0; i < 3; i++) await point(b.x + b.width / 2, b.y + b.height / 2);
    await click(".atlas-place:last-child .gps-route");
    hold.resolve();
    await wait(() => __town.nav.snapshot.status === "active");
    await page.waitForTimeout(600); // The closed sheet must skip its scheduled retry.
    assert.deepEqual(log.stories, [503, 503, 503]);
    assert.equal(await loc(retry).count(), 0);
    const gps = await nav();
    assert.equal(gps.id, "unam");
    mark("Keyboard, repeated input, GPS while pending and close during failure");
    await open();
    await loc(ready).waitFor();
    await page.evaluate(() => {
      const { g } = __town;
      g.lang = g.lang === "es" ? "en" : "es";
      g.emit("lang", g.lang);
    });
    assert.match(await loc(ready).innerText(), mobile ? /Missions.*Retry/ : /Misiones.*Reintentar/);
    if (mobile) {
      await resize(568, 320);
      await overview(ready);
      await shot("rotated");
      await resize(320, 568);
    }
    assert(await loc(".atlas .gps-cancel").isVisible());
    directory = await overview(ready);
    await click(ready);
    await loc(ready).waitFor();
    assert.deepEqual(log.stories, Array(7).fill(503));
    fail = false;
    hold = Promise.withResolvers();
    if (mobile) await click(ready); else await key("Space");
    await loc(loading).waitFor();
    await key("Enter");
    hold.resolve();
    await loc(".missions").waitFor();
    assert(await loc(".missions:focus").count());
    assert.deepEqual(await nav(), gps);
    assert.deepEqual(log.stories, [...Array(7).fill(503), 200]);
    mark("Persistent outage, live language change and in-place recovery with GPS intact");
  } else if (fault === "healthy") {
    await loc(loading).waitFor();
    directory = await overview(loading);
    await close();
    await open();
    await loc(loading).waitFor();
    hold.resolve();
    await loc(".missions").waitFor();
    assert.deepEqual(log.stories, [200]);
    mark("One successful request across close and reopen while waiting");
  } else {
    await loc(".missions").waitFor();
    assert.deepEqual(log.map, [503, 200]);
    assert.deepEqual(log.stories, [503, 200]);
    mark("Independent map.bin and module retries");
  }
  assert.equal(await loc(".map-layers").count(), 1);
  assert.equal(await loc(retry).count(), 0);
  const loaded = await overview(".missions");
  if (directory) assert.deepEqual(loaded, directory, "Loading or retry displaced the destination directory");
  if (fault === "persistent") {
    await shot("recovered");
    await click(".atlas .gps-cancel");
    assert.equal(await nav(), null);
    await overview(".missions");
    if (mobile) await resize(390, 844);
  }
  if (mobile) {
    // Persistent recovery can leave the last GPS button in view. Scroll
    // from whichever end the player is at and keep the header stationary.
    const list = loc(".atlas .cards"), box = await list.boundingBox();
    const { top, max } = await list.evaluate(e => ({top:e.scrollTop,max:e.scrollHeight-e.clientHeight}));
    const legend = await loc(".atlas-legend").boundingBox(), reverse = top > max / 2;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, t) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: t == null ? [] :
      [{ id:1, x:box.x + box.width * .44, y:box.y + box.height * (reverse ? 1-t : t) }] });
    try {
      await touch("touchStart", .88);
      for (const t of [.75,.6,.45,.3,.15]) { await touch("touchMove",t); await tick(); }
      await touch("touchEnd");
      await page.waitForFunction(top => Math.abs(document.querySelector(".atlas .cards").scrollTop-top)>40, top);
    } finally { await cdp.detach(); }
    assert.equal(await list.evaluate(e => e.scrollLeft), 0);
    assert.deepEqual(await loc(".atlas-legend").boundingBox(), legend);
    assert.equal(await nav(), null, "Scrolling triggered GPS");
    assert(await loc(".atlas").isVisible(), "Scrolling triggered travel");
  }
  await click(".missions");
  assert(await loc(".atlas-legend").isHidden());
  const { pins } = await view();
  assert.equal(pins.length, 8);
  assert.equal(await loc(".story-choice").count(), pins.length);
  for (const [index, [x, y]] of pins.entries()) {
    await point(x, y);
    assert.equal(await loc(".story-choice").nth(index).getAttribute("aria-pressed"), "true");
  }
  if (fault === "transient") await shot("missions");
  mark("All eight painted badges selectable, destination directory and overview intact");

  if (fault === "persistent") {
    await click(".destinations");
    await click(".zoomers button:first-child");
    await click(".zoomers button:first-child");
    const zoom = await view();
    await click(".missions");
    if (mobile) await resize(667, 375);
    await click(".destinations");
    assert.equal((await view()).scale, zoom.scale);
    await close();
    await open();
    assert.equal((await view()).scale, zoom.scale);
    for (let i = 0; i < 3; i++) await click(".zoomers button:nth-child(2)");
    await overview(".missions");
    const { x, y, scale } = await view();
    await point(x - 2061 * scale, y + 10405 * scale);
    assert.equal(await loc(".atlas-target b").innerText(), "CU · UNAM");
    await click(".atlas-target .rb");
    await click(".zoomers button:last-child");
    assert((await view()).scale > scale);
    await click(".journal-toggle");
    await loc(".cdmx-passport[open]").waitFor();
    await key("Escape");
    assert(await loc(".atlas").isHidden());
    mark("Zoom persistence, CU tap, locate, Passport and Escape");
  } else if (fault === "transient") {
    await point(...pins[1]);
    await click(".story-actions .gps-route");
    await wait(() => __town.nav.snapshot.status === "active");
    assert.equal((await nav()).id, "story-start-centro");
    await open();
    await click(".atlas .gps-cancel");
    await close();
    assert.equal(await nav(), null);
    await loc(".ms[data-state=offer]").waitFor();
    await key("Enter");
    await loc(".ms[data-state=opening]").waitFor();
    await key("Enter");
    await loc(".ms[data-state=play]").waitFor();
    const goal = await nav();
    assert(goal?.id.startsWith("story-"));
    await open();
    assert(await loc(".missions").isHidden());
    assert.equal((await view()).pins.length, 0);
    assert.deepEqual(await nav(), goal);
    await close();
    mark("Mission GPS and cancellation, active story retains its objective");
  } else if (mobile) {
    await point(...pins[6]);
    await click(".story-actions .atlas-go");
    await loc(".bici[data-state=ready]").waitFor();
    await key("Shift+g");
    assert(await loc(".atlas").isHidden());
    await click(".bc-quit");
    await loc(".bici").waitFor({ state: "detached" });
    await open();
    await click(".missions");
    await point(...(await view()).pins[5]);
    await click(".story-actions .atlas-go");
    await loc(".pan-card[open]").waitFor();
    assert(await loc(".atlas").isHidden());
    await key("Escape");
    mark("Rodada en flor and Pan dulce keep control of their activity screens");
  } else {
    await close();
    await key("Escape");
    await openPauseActivities(page, mobile);
    await click(".pause .menu button:has-text('Fierro viejo'):visible");
    await click(".fv-card button:has-text('Free practice')");
    await wait(() => __town.fierro.peek()?.phase === "run");
    await open();
    assert(await loc(".missions").isHidden());
    const { scrap, pins } = await view();
    assert(scrap.length > 0 && !pins.length);
    await close();
    mark("Fierro practice keeps its own pins");
  }
  assert.equal(loads, 1);
  assert.equal(log.imports.length, log.stories.length);
  assert.equal(new Set(log.imports).size, 1);
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.blocked, []);
  mark("No reload, unexpected errors, external or score requests");
}
