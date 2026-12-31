// node scripts/test-v32-40-camera-switch.mjs [--port 4650] [--out directory]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const phones = [[320, 568], [568, 320], [390, 844], [844, 390]];
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: { port, out } } = parseArgs({ options: {
    port: { type: "string", default: "4650" }, out: { type: "string" },
  } });
  process.env.VITE_FIERRO_API = "";
  const { chromium } = await import("playwright"), { createServer } = await import("vite");
  const server = await createServer({
    server: { host: "127.0.0.1", port: Number(port), strictPort: true, hmr: false, watch: null },
    cacheDir: ".cache/vite-camera-" + port, logLevel: "error",
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    await check(browser, server.resolvedUrls.local[0], out);
  } finally {
    await browser?.close();
    await server.close();
  }
}

export async function check(browser, base, out) {
  if (out) mkdirSync(out, { recursive: true });
  console.log("Chromium", browser.version());
  const errors = [];
  for (const mobile of [false, true]) {
    const sizes = mobile ? phones : [[1280, 720]];
    const page = await browser.newPage({ isMobile: mobile, hasTouch: mobile, locale: "es-MX",
      viewport: { width: sizes[0][0], height: sizes[0][1] } });
    try { await test(page, base, out, errors, mobile, sizes); } finally { await page.close(); }
  }
  assert.deepEqual(errors, []);
}

async function test(page, base, out, errors, mobile, sizes) {
  const origin = new URL(base).origin;
  page.setDefaultTimeout(30000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && !url.pathname.includes("/v1/")) return route.continue();
    errors.push(url.href);
    return route.abort();
  });
  await page.addInitScript({ content: `(${bench})(); window.__bench.draw = false;` });
  const loc = s => page.locator(s), tap = s => mobile ? loc(s).tap() : loc(s).click();
  const key = k => page.keyboard.press(k), view = ".hud .view", offer = ".ms[data-state=offer]:visible";
  const tick = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  // V4 reserves Orizaba for the delivery. Meet Lola on her actual corner.
  await page.goto(new URL("?qa=1&q=low&time=dia&at=-54,27,2.03" + (out ? "" : "&only=player,driving"), base).href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
  await loc(offer).waitFor();
  await page.evaluate(async () => {
    window.views = [];
    window.canvasDown = 0;
    __town.g.on("view", first => views.push(first));
    __town.g.renderer.domElement.addEventListener("pointerdown", () => canvasDown++);
    await document.fonts.ready;
  });
  async function shot(name) {
    if (!out) return;
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".hud")).opacity === "1" &&
      getComputedStyle(document.querySelector(".fade")).opacity === "0");
    await page.evaluate(() => __bench.hold(true));
    await page.waitForFunction(() => !!__bench.pending, null, { polling: 30 });
    await page.evaluate(() => { __bench.draw = true; __bench.advance(); __bench.advance(); });
    await page.screenshot({ path: `${out}/${name}.jpg`, quality: 84, timeout: 90000 });
    await page.evaluate(() => { __bench.draw = false; __bench.hold(false); });
  }
  async function layout(label) {
    const { boxes, faults } = await page.evaluate(() => {
      const boxes = {}, faults = [];
      for (const e of document.querySelectorAll(".hud button,.ms-ticket,.speedo,.badge,.notice")) {
        if (!e.checkVisibility({ visibilityProperty: true })) continue;
        const b = e.getBoundingClientRect(), id = e.getAttribute("aria-label") || e.className;
        boxes[id] = [b.x, b.y, b.width, b.height].map(Math.round);
        if (b.x < 0 || b.y < 0 || b.right > innerWidth || b.bottom > innerHeight) faults.push(id + " offscreen");
        if (e.tagName === "BUTTON" && (Math.min(b.width, b.height) < 44 ||
            !e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))) faults.push(id + " blocked");
        for (const [name, [x, y, w, h]] of Object.entries(boxes)) {
          if (id === name || name === "ms-ticket" && e.closest(".ms-ticket")) continue;
          if (b.left < x+w-.5 && b.right > x+.5 && b.top < y+h-.5 && b.bottom > y+.5) faults.push(name + " / " + id);
        }
      }
      return { boxes, faults };
    });
    console.log(label, JSON.stringify(boxes));
    assert.deepEqual(faults, [], label);
  }
  async function toggle(activate) {
    const before = await page.evaluate(() => [__town.g.firstPerson, views.length, canvasDown]);
    await activate();
    await tick();
    const after = await page.evaluate(() => {
      const { firstPerson, camera, focus } = __town.g;
      return [firstPerson, views.length, canvasDown, Math.hypot(camera.position.x - focus.x, camera.position.z - focus.z) < 1];
    });
    assert.deepEqual(after, [!before[0], before[1] + 1, before[2], !before[0]]);
    assert.equal(await loc(view).getAttribute("aria-pressed"), String(after[0]));
  }
  for (const lang of ["es", "en"]) {
    await page.evaluate(l => { __town.g.lang = l; __town.g.emit("lang", l); }, lang);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await tick();
      assert(await loc(offer).isVisible());
      assert.equal(await loc(view).count(), 1);
      assert.equal(await loc(view).getAttribute("aria-label"), lang === "es" ? "Cambiar cámara" : "Change camera");
      await layout(`${lang}-${width}`);
      await toggle(() => tap(view));
      await loc(offer).waitFor();
      if ((lang === "es" && [320, 844].includes(width)) || (lang === "en" && [390, 568, 1280].includes(width))) await shot(`${lang}-${width}`);
      await toggle(() => key("v"));
      await key("n");
      await tick();
      assert(await loc(".hud .atlasb").isVisible());
      await layout(`${lang}-${width}-no-radar`);
      await key("n");
    }
  }
  // A focused button owns Return, and Pause keeps the camera out of focus.
  await loc(view).focus();
  await toggle(() => key("Enter"));
  await loc(offer).waitFor();
  await tap(".pauseb");
  assert(await loc(".pause .first:focus").count());
  assert(await loc(view).isHidden());
  await key("v");
  await key("Escape");
  assert(await page.evaluate(() => __town.g.firstPerson));
  await toggle(() => key("v"));
  await key("n");
  await tap(".atlasb");
  assert(await loc(".atlas .x:focus").count());
  assert(await loc(view).isHidden());
  await key("Tab");
  assert(await loc(".atlas :focus").count());
  await key("Escape");
  await key("n");
  await tap(".cdmx-radar");
  await loc(".atlas .card").first().waitFor();
  assert.match(await loc(".atlas-legend:visible").innerText(), /Show on map[\s\S]*GPS/i);
  assert(await loc(view).isHidden());
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type: "touch" + type, touchPoints });
  if (mobile) {
    await page.setViewportSize({ width: 390, height: 844 });
    await tick();
    const cards = await loc(".atlas .cards").boundingBox();
    const before = await page.evaluate(() => [views.length, canvasDown, __town.nav.snapshot.destination]);
    const swipe = t => ({ x: cards.x + Math.min(110, cards.width / 2), y: cards.y + t * cards.height, id: 1 });
    await touch("Start", swipe(.88));
    for (const t of [.74, .6, .46, .32, .18]) { await touch("Move", swipe(t)); await tick(); }
    await touch("End");
    await page.waitForFunction(() => document.querySelector(".atlas .cards").scrollTop > 40);
    assert.deepEqual(await page.evaluate(() => [views.length, canvasDown, __town.nav.snapshot.destination]), before);
    assert(await loc(".atlas").isVisible());
    assert.equal(await page.evaluate(() => __town.g.firstPerson), false);
  }
  await tap(".atlas .card:has-text('Roma Norte')");
  await tap(".atlas-target .atlas-go");
  await page.waitForFunction(() => document.querySelector(".ms[data-state=offer] .ms-face")?.dataset.id === "roma" && !document.querySelector(".fade.on"));
  await loc(offer).waitFor();
  await layout("roma");
  if (mobile) await shot("roma");
  console.log("PASS offers, camera, focus, Pause, Atlas and travel");
  await toggle(() => tap(view));
  if (mobile) {
    const point = async (s, id) => {
      const b = await loc(s).boundingBox();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, id };
    };
    const origin = { x: 65, y: 762, id: 1 }, forward = { ...origin, y: 710 };
    const run = await point(".run", 2), eye = await point(view, 3);
    // Dragging off the eye cancels the tap. Check the gap with precise
    // hit testing, then use a real touch where More would normally be.
    const before = await page.evaluate(() => [views.length, canvasDown]);
    await touch("Start", eye);
    await touch("Move", { ...eye, x: eye.x - 45 });
    await touch("End");
    assert(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y - 27) === __town.g.renderer.domElement, eye));
    await page.touchscreen.tap(eye.x, eye.y + 53);
    assert.deepEqual(await page.evaluate(() => [views.length, canvasDown]), [before[0], before[1] + 1]);
    await touch("Start", origin);
    await touch("Move", forward);
    await touch("Start", forward, run);
    await toggle(async () => { await touch("Start", forward, run, eye); await touch("End", eye); });
    assert(await page.evaluate(() => __town.g.input.run && __town.g.input.y > .9));
    await touch("End");
    assert(await page.evaluate(() => !__town.g.input.run && !__town.g.input.y));
    console.log("PASS drag cancellation, canvas hit and held Run");
    await key("c");
    await tap(".ridecard:has-text('Taxi Rosa')");
    await loc(".tools .radio").waitFor();
    await loc(offer).waitFor();
    await page.setViewportSize({ width: 568, height: 320 });
    await tick();
    const steer = { x: 120, y: 242, id: 1 }, camera = await point(view, 3), gas = await point(".gas", 2);
    await touch("Start", { ...steer, x: 65 });
    await touch("Move", steer);
    await touch("Start", steer, gas);
    await toggle(async () => { await touch("Start", steer, gas, camera); await touch("End", camera); });
    assert(await page.evaluate(() => __town.g.input.gas === 1 && __town.g.speed > 0));
    await touch("End", gas);
    const radio = await point(".tools .radio", 2);
    await touch("Start", steer, radio);
    await touch("End", radio);
    assert.equal(await loc(".tools .radio span").innerText(), "98.5");
    assert(await page.evaluate(() => __town.g.input.x > .9 && __town.g.firstPerson));
    await layout("drive");
    await shot("drive");
    await touch("End");
    await tap(".tools .exit");
    await page.waitForFunction(() => __town.g.mode === "walk");
    assert(await page.evaluate(() => __town.g.firstPerson));
    await toggle(() => tap(view));
    assert(await loc(".tools .radio").isHidden());
    console.log("PASS steering, gas, radio and exit");
  }
  await loc(offer).waitFor();
  await key("Enter");
  await loc(".ms[data-state=opening]").waitFor();
  assert(await loc(view).isHidden());
  await key("Enter");
  await loc(".ms[data-state=play]").waitFor();
  assert(await loc(view).isHidden());
  await key("Escape");
  await tap(".pause .ms-menu summary");
  await tap(".pause .ms-menu button:visible");
  await loc(".hud .more").focus();
  await key("Enter");
  assert(await loc(".quick button:first-child:focus").count());
  await layout("expanded");
  await toggle(() => tap(view));
  await toggle(() => key("v"));
  await tap(".hud .more");
  if (mobile) {
    await tap(".cdmx-radar");
    await tap(".atlas .missions");
    await tap(".story-choice:has-text('Pan dulce')");
    await tap(".story-actions .atlas-go");
    await loc(".pan-card[open]").waitFor();
    assert(await loc(view).isHidden());
    await key("Enter");
    await loc(".pan-ticket").waitFor();
    assert(await loc(view).isHidden());
    await tap(".pauseb");
    await tap(".pan-menu");
    await loc(view).waitFor();
    console.log("PASS Pan dulce intro, route and exit");
    await tap(".pauseb");
    await openPauseActivities(page, mobile);
    await tap(".pause .menu button:has-text('Fierro viejo')");
    await loc(".fv-card").waitFor();
    assert(await loc(view).isHidden());
    // The viewport sweep ends in English, including the practice dialog.
    await tap(".fv-card button:has-text('Free practice')");
    await page.waitForFunction(() => __town.fierro.peek()?.phase === "run", null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => __town.g.canRecover()), false);
    assert(await loc(".rescue").isHidden());
    assert(await loc(view).isHidden());
  }
  assert.equal(await loc("vite-error-overlay").count(), 0);
  console.log("PASS", mobile ? "touch" : "desktop");
}
