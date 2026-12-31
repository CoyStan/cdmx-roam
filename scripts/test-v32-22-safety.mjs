// node scripts/test-v32-22-safety.mjs [--port 4632]
// Keep a real touch active across mouse, keyboard and modal transitions.
import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";

const { values: { port } } = parseArgs({ options: { port: { type: "string", default: "4632" } } });
const server = await createServer({
  server: { host: "127.0.0.1", port: Number(port), strictPort: true, hmr: false },
  cacheDir: `.cache/vite-safety-${port}`, logLevel: "error",
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, locale: "es-MX", viewport: { width: 390, height: 844 },
  });
  const failures = [];
  page.on("pageerror", e => failures.push(e.message));
  page.on("console", m => { if (m.type() === "error") failures.push(m.text()); });
  await page.addInitScript(bench);
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { window.__bench.draw = false; });
  });
  await page.goto(server.resolvedUrls.local[0] + "?qa=1&q=low&time=dia", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
  const session = await page.context().newCDPSession(page);
  const key = k => page.keyboard.press(k);
  const radio = page.locator(".tools .radio");
  const dial = () => radio.locator("span").innerText();
  const mode = () => page.evaluate(() => window.__town.g.mode);
  async function hold(selector, action) {
    const point = await page.locator(selector).evaluate(button => {
      const rect = button.getBoundingClientRect();
      const x = Math.round(rect.x + rect.width / 2), y = Math.round(rect.y + rect.height / 2);
      if (!button.contains(document.elementFromPoint(x, y))) throw Error("Obstructed " + button.className);
      return { x, y, id: 1 };
    });
    const touch = type => session.send("Input.dispatchTouchEvent", { type, touchPoints: [point] });
    await touch("touchStart");
    await action(point);
    await touch("touchEnd");
  }
  await key("c");
  await key("Enter");
  await radio.waitFor({ state: "visible" });
  assert.equal(await mode(), "drive");
  assert.equal(await dial(), "Radio");

  // A real mouse click is valid. It must not re-enable the compatibility
  // click for the finger still on that same button.
  await hold(".tools .radio", async ({ x, y }) => {
    await page.mouse.click(x, y);
    assert.equal(await dial(), "98.5");
  });
  const station = await dial();
  if (station !== "101.7") failures.push(`Mouse + touch should tune twice to 101.7, got ${station}`);

  // Hold physics during the throttle probe so the exit below always starts
  // at rest. The garage leaves the world live but captures driving input.
  await page.evaluate(() => window.__town.freeze(true));
  await page.keyboard.down("w");
  assert.equal(await page.evaluate(() => window.__town.g.input.gas), 1);
  await key("c");
  await page.locator(".panel.garage").waitFor({ state: "visible" });
  const gas = await page.evaluate(() => window.__town.g.input.gas);
  if (gas !== 0) failures.push(`Expected neutral throttle in the garage, got ${gas}`);
  await page.keyboard.up("w");
  await key("Escape");
  await radio.waitFor({ state: "visible" });
  await page.evaluate(() => window.__town.freeze(false));

  // Reusing the same HUD node after resume must not revive the old press.
  await hold(".tools .exit", async () => {
    await key("Escape");
    assert.equal(await page.evaluate(() => window.__town.g.paused), true);
    await key("Escape");
    assert.equal(await page.evaluate(() => window.__town.g.paused), false);
    assert.equal(await mode(), "drive");
  });
  const after = await mode();
  if (after !== "drive") failures.push(`Exit held across pause/resume should be cancelled, got ${after}`);
  assert.deepEqual(failures, []);
  console.log("PASS overlapping radio input, garage throttle, interrupted exit");
} finally {
  await browser?.close();
  await server.close();
}
