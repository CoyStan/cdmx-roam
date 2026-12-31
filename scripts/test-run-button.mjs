// npm run dev, then node scripts/test-run-button.mjs [game URL] [chrome|webkit]
// Keep the joystick down across the ENTIRE finger sequence. Two independent
// touchscreen.tap() calls would miss the missing-click regression.
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

const [base = "http://127.0.0.1:5199/cdmx-roam/", engine = "chromium"] = process.argv.slice(2);
const isWebKit = engine === "webkit";
const browser = await (isWebKit ? webkit : chromium).launch({
  channel: engine === "chrome" ? "chrome" : undefined,
  executablePath: isWebKit ? process.env.WEBKIT_EXECUTABLE : undefined,
});
try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true, locale: "es-MX", viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  // Playwright's public Touchscreen API only taps. WebKit's test port takes
  // changed contacts, whereas CDP receives the full list on start/move.
  const session = isWebKit ? page._connection.toImpl(page).delegate._pageProxySession : await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => session.send("Input.dispatchTouchEvent", { type: "touch" + type, touchPoints });
  const press = (point, ...others) => send("Start", ...(isWebKit ? [] : others), point);
  const lift = point => send("End", point);
  const button = async (name, id) => {
    const { x, y, width, height } = await page.locator(".pad." + name).boundingBox();
    return { x: Math.round(x + width / 2), y: Math.round(y + height / 2), id };
  };
  const check = async (label, moving, run, jump = false) => {
    // Chrome can coalesce touch moves until the next animation frame.
    await page.waitForFunction(moving => {
      const { x, y } = window.__town.g.input;
      return moving ? y > .8 : x === 0 && y === 0;
    }, moving, { polling: 25, timeout: 5000 });
    const actual = await page.evaluate(() => {
      const i = window.__town.g.input, b = document.querySelector(".pad.run");
      return [i.y > .8, i.run, i.jump, b.classList.contains("on"), b.getAttribute("aria-pressed")];
    });
    assert.deepEqual(actual, [moving, run, jump, run, String(run)], label);
  };
  const url = new URL(base);
  url.searchParams.set("qa", "1");
  url.searchParams.set("q", "low");
  url.searchParams.set("at", "3626,-560,3.01");
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
  // Limit software WebGL work on the WebKit test port. CSS pixels, the
  // viewport, the HUD hit targets and the actual camera are unchanged.
  if (isWebKit) await page.evaluate(() => window.__town.g.renderer.setPixelRatio(.25));
  assert.equal(await page.title(), "CDMX Roam");
  assert.equal(await page.locator("vite-error-overlay").count(), 0);
  console.log(engine, browser.version(), page.url());
  for (const [width, height, interrupt] of [
    [390, 844, "blur"], [844, 390, "pagehide"], [412, 915, "orientationchange"], [915, 412, "pause"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(600);
    const origin = { x: 72, y: height - 80, id: 1 }, stick = { ...origin, y: origin.y - 50 };
    const walk = async () => { await press(origin); await send("Move", stick); };
    await walk();
    await check("walking", true, false);
    await page.waitForFunction(() => document.querySelector(".hud.moving") && window.__town.g.speed > 1, null, { polling: 50 });
    const run = await button("run", 2), jump = await button("jump", 3);
    const tap = async () => {
      // Avoid turning a tap into a long press on a slow software renderer.
      // Only pause scene rendering during the two protocol round trips.
      await page.evaluate(() => window.__town.freeze(true));
      try {
        await press(run, stick);
        await lift(run);
      } finally {
        await page.evaluate(() => window.__town.freeze(false));
      }
    };
    await tap();
    await check("short tap releases Run", true, false);
    // Check the actual camera bearing after dragging while the jump is held.
    const look = { x: Math.round(width * .68), y: Math.round(height * .56), id: 4 };
    const bearing = await page.evaluate(() => window.__town.g.camera.quaternion.toArray());
    await press(jump, stick);
    await press(look, stick, jump);
    await send("Move", ...(isWebKit ? [] : [stick, jump]), { ...look, x: look.x + 54 });
    await check("three contacts", true, false, true);
    await page.waitForFunction(q => {
      const view = window.__town.g.camera.quaternion;
      return view.angleTo(view.clone().fromArray(q)) > .12;
    }, bearing);
    await lift(look);
    await lift(jump);
    await tap();
    await check("second tap", true, false);
    await press(run, stick);
    await check("hold starts immediately", true, true);
    await page.waitForTimeout(450);
    await lift(run);
    await check("hold release", true, false);
    await tap();
    await send("Move", origin);
    await check("stick centred", false, false);
    await send("Move", stick);
    await check("restart walking", true, false);
    await tap();
    await lift(stick);
    await check("joystick lifted", false, false);
    await walk();
    await press(run, stick);
    await send("Cancel", ...(isWebKit ? [stick, run] : []));
    await check("touch cancelled", false, false);
    await walk();
    await press(run, stick);
    await check("held before interrupt", true, true);
    if (interrupt === "pause") await page.keyboard.press("Escape");
    else if (interrupt === "pagehide") await page.evaluate(() => {
      // A non-persisted pagehide intentionally disposes the whole game.
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    });
    else await page.evaluate(type => window.dispatchEvent(new Event(type)), interrupt);
    await check(interrupt, false, false);
    await lift(run);
    await lift(stick);
    if (interrupt === "pause") await page.keyboard.press("Escape");
    console.log(width, height, interrupt, "passed");
  }
  await page.keyboard.down("w");
  await check("W", true, false);
  await page.keyboard.down("Shift");
  await check("Shift after W", true, true);
  await page.keyboard.up("Shift");
  await check("Shift released", true, false);
  await page.keyboard.up("w");
  await check("keyboard released", false, false);
  assert.deepEqual(errors, []);
  console.log("keyboard passed, no page errors");
} finally {
  await browser.close();
}
