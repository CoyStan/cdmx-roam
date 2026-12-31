// node scripts/test-v32-01-radio.mjs [--port 4611] [--out screenshot-directory]
import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";

const { values: { port, out } } = parseArgs({ options: {
  port: { type: "string", default: "4611" }, out: { type: "string" },
} });
const server = await createServer({
  server: { host: "127.0.0.1", port: Number(port), strictPort: true, hmr: false },
  cacheDir: `.cache/vite-radio-${port}`, logLevel: "error",
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  const page = await browser.newPage({ locale: "es-MX", isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  const errors = [];
  const report = text => { errors.push(text); console.error(text); };
  page.on("pageerror", e => report(e.message));
  page.on("console", m => { if (m.type() === "error") report(m.text()); });
  await page.addInitScript(bench);
  await page.goto(server.resolvedUrls.local[0] + "?qa=1&q=low&time=dia", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
  await page.evaluate(() => { window.__bench.draw = false; });
  console.log("Ready", await page.title(), browser.version());
  const radio = page.locator(".tools .radio"), notice = page.locator(".notice");
  const key = code => page.keyboard.press(code);
  const tap = () => radio.tap();
  const [cumbia, synth, lofi] = ["98.5 Cumbia Sonidera FM", "101.7 Reforma Synthwave", "90.9 Roma Lo-Fi"];
  async function check(label, dial = "Radio") {
    assert.equal(await radio.getAttribute("aria-description"), label);
    assert.equal(await radio.locator("span").innerText(), dial);
    assert.equal(await notice.getAttribute("data-kind"), "radio");
    assert.equal(await notice.innerText(), label);
  }
  async function layout() {
    const problems = await page.evaluate(() => {
      const button = document.querySelector(".tools .radio"), notice = document.querySelector(".notice");
      const faults = [];
      for (const element of [button, notice]) {
        const box = element.getBoundingClientRect();
        if (!box.width || box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight ||
            element.scrollWidth > element.clientWidth || parseFloat(getComputedStyle(element).fontSize) < 16)
          faults.push([element.className, box.toJSON()]);
        for (const other of document.querySelectorAll(".hud button, .cdmx-radar, .speedo")) {
          if (other === element || !other.checkVisibility()) continue;
          const b = other.getBoundingClientRect();
          if (box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top)
            faults.push([element.className, other.className, box.toJSON(), b.toJSON()]);
        }
      }
      const r = button.getBoundingClientRect();
      if (Math.min(r.width, r.height) < 44 || !button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
        faults.push("Radio touch target is too small or obstructed");
      return faults;
    });
    assert.deepEqual(problems, []);
  }
  async function screenshot(name) {
    if (!out) return;
    await page.evaluate(() => window.__bench.hold(true));
    await page.waitForFunction(() => !!window.__bench.pending, null, { polling: 30 });
    await page.evaluate(() => {
      const b = window.__bench;
      b.draw = true;
      b.advance();
      b.advance();
    });
    await page.screenshot({ path: `${out}/${name}.png`, timeout: 120000 });
    await page.evaluate(() => { window.__bench.draw = false; window.__bench.hold(false); });
  }

  assert.equal(await radio.isVisible(), false);
  await key("r");
  await page.evaluate(() => window.__town.g.emit("vehicle", "patrulla_ssc"));
  await radio.waitFor({ state: "visible" });
  // Let any discovery at the starting location finish using the shared status lane.
  await page.waitForFunction(() => document.querySelector(".notice").dataset.kind === "hint");
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type: "touch" + type, touchPoints });
  for (const [width, height, lang] of [[390, 844, "es"], [568, 320, "es"], [844, 390, "en"], [320, 568, "en"]]) {
    await page.setViewportSize({ width, height });
    const es = lang === "es", off = es ? "Radio apagada" : "Radio off";
    if (await page.locator("html").getAttribute("lang") !== lang) {
      await key("Escape");
      await key("r"); // Must not tune behind a modal.
      const settings = page.locator(".pause .settings");
      if (!await settings.evaluate(e => e.open)) await settings.locator("summary").tap();
      await settings.getByText("English", { exact: true }).tap();
      await key("Escape");
    }
    assert.equal(await radio.getAttribute("aria-label"), es ? "Cambiar estación de radio" : "Next radio station");
    assert.equal(await radio.getAttribute("aria-description"), off);
    await tap();
    await check(cumbia, "98.5");
    await layout();
    // At the Ángel, the mission invitation temporarily replaces More.
    const dismiss = page.locator(".ms[data-state=offer] .ms-stop");
    if (await dismiss.isVisible()) await dismiss.tap();
    const target = await radio.boundingBox();
    await page.locator(".hud .more").tap();
    assert.equal(await page.locator(".tools .siren").isVisible(), true);
    await layout();
    await key("n"); // Hiding the radar adds a map button to the expanded controls.
    assert.equal(await page.locator(".hud .atlasb").isVisible(), true);
    await layout();
    await key("n");
    await key("r");
    await check(synth, "101.7");
    if (width === 390) await screenshot("es-portrait-expanded");
    await page.locator(".hud .more").tap();

    // Keep the first contact on the steering stick while the second taps the radio.
    const origin = { x: 72, y: height - 80, id: 1 }, steering = { ...origin, x: 124 };
    await touch("Start", origin);
    await touch("Move", steering);
    await page.waitForFunction(() => window.__town.g.input.x > .9 && document.querySelector(".hud.moving"));
    assert.deepEqual(await radio.boundingBox(), target, "tuning must not move when the horn hides");
    const point = { x: target.x + target.width / 2, y: target.y + target.height / 2, id: 2 };
    await touch("Start", steering, point);
    await touch("End", point);
    await check(lofi, "90.9");
    assert.ok(await page.evaluate(() => window.__town.g.input.x > .9));
    await layout();
    if (width === 844) await screenshot("en-landscape-steering");
    await touch("End", steering);
    await page.waitForFunction(() => window.__town.g.input.x === 0);
    await tap();
    await check(off);
    if (width === 320 || width === 568) await screenshot(`${lang}-${width}-off`);
    await key("m");
    await tap();
    await check(es ? "Activa el sonido para escuchar la radio" : "Turn on sound to hear the radio");
    await layout();
    await key("m");
    await key("r");
    await check(cumbia, "98.5");
    await tap();
    await check(synth, "101.7");
    await key("r");
    await check(lofi, "90.9");
    await key("r");
    await check(off);
    console.log("PASS", width, height, lang, "touch, R, simultaneous steering, off, mute, expanded layout, radar on/off");
  }
  await tap();
  await check(cumbia, "98.5");
  await page.locator(".tools .exit").tap();
  await page.waitForFunction(() => window.__town.g.mode === "walk");
  assert.equal(await radio.isVisible(), false);
  await key("r");
  assert.notEqual(await notice.getAttribute("data-kind"), "radio");
  assert.equal(await radio.getAttribute("aria-description"), cumbia);
  assert.deepEqual(errors, []);
  console.log("PASS exit, on-foot R ignored, no browser errors");
} finally {
  await browser?.close();
  await server.close();
}
