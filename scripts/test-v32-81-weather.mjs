// node scripts/test-v32-81-weather.mjs [optional JPEG directory]
// Run the real pause sheet and weather system against the same frozen city.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const port = 4691, out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
process.env.VITE_FIERRO_API = "";
const server = await createServer({ cacheDir: ".cache/vite-weather-" + port, logLevel: "error",
  server: { host: "127.0.0.1", port, strictPort: true, hmr: false, watch: null } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  const page = await browser.newPage({ locale: "es-MX", hasTouch: true, isMobile: true,
    viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(15000);
  const url = server.resolvedUrls.local[0] + "?qa=1&q=low&time=dia";
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (m.type() === "error") errors.push(m.text());
    if (m.type() === "warning") console.warn(m.text().slice(0, 180));
  });
  await page.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.origin === new URL(url).origin && !u.pathname.includes("/v1/")) return route.continue();
    errors.push(u.href);
    return route.abort();
  });
  await page.addInitScript({ content: `(${bench})(); __bench.draw = false; localStorage.setItem("cdmx-sound", "0");` });
  const loc = s => page.locator(s), key = k => page.keyboard.press(k);
  const settings = loc(".pause .settings"), notice = loc(".notice");
  const weather = settings.getByRole("group", { name: /^(Clima|Weather)$/ });
  const choice = name => weather.getByRole("button", { name, exact: true });
  const mode = () => page.evaluate(() => __town.weather.getMode());
  const saved = () => page.evaluate(() => ({ ...localStorage }));
  const paused = () => page.evaluate(() => __town.g.paused);
  async function selected(value, name) {
    assert.equal(await mode(), value);
    assert.equal(await paused(), true);
    assert.deepEqual(await weather.locator('[aria-pressed="true"]').allTextContents(), [name]);
  }
  async function resume() {
    await loc(".pause .first").tap();
    assert.equal(await paused(), false);
    assert.notEqual(await notice.getAttribute("data-kind"), "weather");
  }
  async function layout(labels) {
    assert.deepEqual(await settings.locator(".seg").evaluateAll(groups => groups.map(g => g.ariaLabel)), labels);
    const faults = await loc(".pause").evaluate(box => {
      const problems = [];
      if (box.scrollWidth > box.clientWidth) problems.push("Horizontal scroll");
      for (const b of box.querySelectorAll(".settings button, .settings summary, .help summary, .first, .x")) {
        b.scrollIntoView({ block: "center" });
        const r = b.getBoundingClientRect(), p = box.getBoundingClientRect();
        if (Math.min(r.width, r.height) < 44 || r.left < p.left || r.right > p.right || r.top < p.top ||
            r.bottom > p.bottom || b.scrollWidth > b.clientWidth ||
            !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          problems.push([b.innerText, r.toJSON()]);
      }
      return problems;
    });
    console.log("Settings", page.viewportSize(), labels, faults);
    errors.push(...faults);
    await loc(".help summary").tap();
    const last = loc(".pause .keys.fingers dd:last-child");
    await last.scrollIntoViewIfNeeded();
    assert(await last.evaluate(e => e.getBoundingClientRect().bottom <= e.closest(".pause").getBoundingClientRect().bottom + 1));
    await loc(".help summary").tap();
  }
  // A full 128 s particle period keeps phase identical. The other systems
  // stay frozen, including the camera, sky clock and moving traffic.
  async function render(label) {
    const png = await page.evaluate(() => {
      const { g, weather } = __town;
      weather.update(128);
      __bench.draw = true;
      try {
        g.renderer.render(g.scene, g.camera);
        return g.renderer.domElement.toDataURL();
      } finally { __bench.draw = false; }
    });
    const image = sharp(Buffer.from(png.split(",")[1], "base64"));
    if (out && label) await image.clone().jpeg({ quality: 84 }).toFile(out + "/" + label + ".jpg");
    return image.removeAlpha().raw().toBuffer();
  }
  async function shot(label) {
    if (!out) return;
    await render();
    await weather.evaluate(e => e.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: out + "/" + label + ".jpg", quality: 85, timeout: 60000 });
  }
  function difference(a, b) {
    assert.equal(a.length, b.length);
    let delta = 0;
    for (let i = 0; i < a.length; i++) delta += Math.abs(a[i] - b[i]);
    return delta / a.length;
  }
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready && document.querySelector(".ms[data-state=offer]") &&
    document.querySelector(".notice").dataset.kind === "hint", null, { timeout: 120000 });
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  console.log("Ready", browser.version(), url);
  await page.evaluate(async () => { await document.fonts.ready; __town.freeze(); });
  await page.evaluate(() => {
    window.pauseEvents = [];
    window.recording = new AbortController();
    for (const type of ["pointerdown", "pointerup", "click"]) window.addEventListener(type, e => {
      pauseEvents.push([type, e.target.closest?.("button")?.className ?? e.target.className, e.pointerType, e.detail, e.pointerId]);
    }, { capture: true, signal: recording.signal });
  });
  await loc(".pauseb").tap();
  console.log("Pause events", await page.evaluate(() => { recording.abort(); return pauseEvents; }));
  if (!await paused()) {
    errors.push("Tap did not open pause");
    await key("Escape");
  }
  await settings.locator("summary").tap();
  await selected("clear", "Despejado");
  await layout(["Hora", "Clima", "Idioma", "Sonido", "Calidad"]);
  await loc(".pause > .x").tap();
  assert.equal(await paused(), false);
  await key("Escape");
  await selected("clear", "Despejado");
  const before = await saved();
  const clear = await render("clear");
  await choice("Lluvia").tap();
  await selected("rain", "Lluvia");
  await key("g");
  await selected("rain", "Lluvia");
  await shot("portrait-es");
  await resume();
  const rain = await render("rain");
  await key("Escape");
  await choice("Bruma").tap();
  await selected("haze", "Bruma");
  await resume();
  const haze = await render("haze");
  assert(difference(rain, haze) > 3 && difference(clear, rain) > 3 && difference(clear, haze) > 3);
  assert.deepEqual(await saved(), before);

  // Plain G must not swallow a held direction. The usual pause guard
  // releases it and ignores repeated keydowns until the player presses again.
  await page.keyboard.down("w");
  for (const [value, name, pixels] of [["clear", "Despejado", clear], ["rain", "Lluvia", rain], ["haze", "Bruma", haze]]) {
    await key("g");
    assert.equal(await mode(), value);
    assert.equal(await page.evaluate(() => __town.g.input.y), 1);
    const delta = difference(pixels, await render());
    console.log(value, "mean absolute channel difference vs G", delta);
    if (delta >= 1) errors.push(value + " differs from G by " + delta);
    await key("Escape");
    await selected(value, name);
    assert.equal(await page.evaluate(() => __town.g.input.y), 0);
    await choice(name).tap();
    await resume();
    await page.keyboard.down("w");
    assert.equal(await page.evaluate(() => __town.g.input.y), 0);
    await page.keyboard.up("w");
    await page.keyboard.down("w");
  }
  await page.keyboard.up("w");
  await key("g");
  await loc('.notice[data-kind="weather"]').waitFor({ state: "attached" });
  await key("Escape");
  await selected("clear", "Despejado");
  await choice("Lluvia").tap();
  assert.deepEqual(await saved(), before);
  await settings.getByText("English", { exact: true }).tap();
  await selected("rain", "Rain");
  await layout(["Time", "Weather", "Language", "Sound", "Quality"]);
  await page.setViewportSize({ width: 568, height: 320 });
  await page.evaluate(() => {
    const style = document.documentElement.style;
    style.setProperty("--l", "32px"); style.setProperty("--r", "32px"); style.setProperty("--b", "18px");
  });
  await layout(["Time", "Weather", "Language", "Sound", "Quality"]);
  await choice("Rain").focus();
  await key("Tab");
  await key("Space");
  await selected("haze", "Haze");
  await shot("landscape-en");
  await key("Shift+Tab");
  await key("Enter");
  await selected("rain", "Rain");
  await resume();
  await key("Shift+g");
  await loc(".sheet.atlas").waitFor();
  await key("g");
  assert.equal(await mode(), "rain");
  await key("Escape");
  await key("c");
  await loc(".garage").waitFor();
  await key("g");
  assert.equal(await mode(), "rain");
  await key("Escape");

  await page.setViewportSize({ width: 1024, height: 700 });
  await page.evaluate(() => document.documentElement.removeAttribute("style"));
  await key("Escape");
  await selected("rain", "Rain");
  await shot("wide-en");
  await openPauseActivities(page, true);
  await loc(".visits-menu summary").tap();
  await loc('[data-visit="xochimilco"]').tap();
  await loc(".visits-host[open] .xochi-ui").waitFor();
  await key("g");
  await key("w");
  assert.equal(await mode(), "rain");
  assert.equal(await page.evaluate(() => __town.g.input.y), 0);
  await key("Escape");
  await selected("rain", "Rain");
  await choice("Clear").tap();
  console.log("Returned from Xochimilco to Pause");

  const cdp = await page.context().newCDPSession(page);
  async function counts() {
    const listeners = [];
    for (const expression of ["window", "document", 'document.querySelector(".settings")']) {
      const { result: { objectId } } = await cdp.send("Runtime.evaluate", { expression });
      listeners.push((await cdp.send("DOMDebugger.getEventListeners", { objectId, depth: -1 })).listeners.length);
      await cdp.send("Runtime.releaseObject", { objectId });
    }
    return { listeners, ...await page.evaluate(() => {
      const { renderer, scene } = __town.g;
      return { ...renderer.info.memory, programs: renderer.info.programs.length, children: scene.children.length,
        buttons: document.querySelectorAll(".settings button").length, statuses: document.querySelectorAll('[role="status"]').length };
    }) };
  }
  const baseline = await counts();
  const instances = await page.evaluate(() => {
    const { g, weather } = __town, scene = g.scene;
    const controls = document.querySelectorAll('.settings [aria-label="Weather"] button');
    const begin = scene.onBeforeRender, end = scene.onAfterRender, meshes = new Set();
    for (let i = 0; i < 36; i++) {
      for (const index of [1, 2, 0]) {
        controls[index].click();
        weather.update(.05);
        g.renderer.render(scene, g.camera);
        const active = scene.children.filter(m => m.name === "CDMX weather");
        if (active.length !== Number(index !== 0)) throw Error("Weather mesh count");
        if (index) meshes.add(active[0]);
        else if (scene.onBeforeRender !== begin || scene.onAfterRender !== end) throw Error("Tint leaked");
      }
      document.querySelector(".pause .first").click();
      document.querySelector(".pauseb").click();
    }
    return meshes.size;
  });
  assert.equal(instances, 1);
  assert.deepEqual(await counts(), baseline);
  console.log("36 rain/haze/clear cycles, one reused mesh, stable counts", baseline);
  await resume();
  await page.evaluate(() => __town.freeze(false));
  await loc(".ms[data-state=offer] .ms-act").tap();
  await loc(".ms[data-state=opening] .ms-act").tap();
  await loc(".ms[data-state=play]").waitFor();
  const story = await page.evaluate(() => localStorage.getItem("cdmx-stories-v1"));
  assert.equal(JSON.parse(story).id, "reforma");
  await loc(".pauseb").tap();
  await choice("Haze").tap();
  await selected("haze", "Haze");
  await resume();
  await loc(".ms[data-state=play]").waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("cdmx-stories-v1")), story);
  await page.evaluate(() => { __town.freeze(); __town.weather.dispose(); });
  await key("Escape");
  assert.equal(await weather.count(), 0, "No weather controls without a live controller");
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS weather, settings, touch, keyboard, dialogs, visits and story");
} finally {
  await browser?.close();
  await server.close();
}
