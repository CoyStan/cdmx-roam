// Run the real player, driving, Garage and HUD with input between controlled steps.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";

const port = Number(process.argv[2] || 4640);
const server = await createServer({
  server: { host: "127.0.0.1", port, strictPort: true, hmr: false, watch: null },
  cacheDir: `.cache/vite-controls-${port}`, logLevel: "error",
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  const page = await browser.newPage({ isMobile: true, hasTouch: true, locale: "es-MX", viewport: { width: 390, height: 844 } });
  const failures = [];
  function check(label, ok, details) {
    console.log(ok ? "PASS" : "FAIL", label, details ?? "");
    if (!ok) failures.push(label);
  }
  page.on("pageerror", e => failures.push(e.message));
  page.on("console", m => { if (m.type() === "error") failures.push(m.text()); });
  await page.addInitScript(bench);
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { window.__bench.draw = false; }));
  await page.goto(server.resolvedUrls.local[0] + "?qa=1&q=low&only=player,driving", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 180000 });
  console.log("Chromium", browser.version(), page.url());
  await page.evaluate(() => {
    const { g } = window.__town;
    window.jumps = 0;
    g.on("jump", () => window.jumps++);
    g.on("horn", on => { window.horn = on; });
    window.presses = [];
    for (const type of ["pointerdown", "pointerup", "keydown", "keyup"]) {
      window.addEventListener(type, e => {
        if (e.code === "Space" || e.target.closest?.(".pad.jump"))
          window.presses.push([type, e.isTrusted, window.__bench.frames, g.input.jump]);
      });
    }
    window.__bench.hold(true);
  });
  await page.waitForFunction(() => window.__bench.pending?.length, null, { polling: 25 });
  const tick = (count = 0, step = 50) => page.evaluate(([count, step]) => {
    const { g } = window.__town, b = window.__bench;
    const start = window.jumps, y = g.focus.y;
    let peak = 0;
    b.step = step;
    for (let n = 0; n < count; n++) {
      if (!b.advance()) throw Error("Game clock stopped");
      peak = Math.max(peak, g.focus.y - y);
    }
    return { ...g.input, jumps: window.jumps - start, peak, mode: g.mode, vehicle: g.vehicle, paused: g.paused,
      speed: g.speed, horn: window.horn, photo: g.photo, garage: !!document.querySelector(".sheet:not([hidden]) .garage"),
      pressed: !!document.querySelector(".pad.down,.stick.on") };
  }, [count, step]);
  const key = k => page.keyboard.press(k), down = k => page.keyboard.down(k), up = k => page.keyboard.up(k);
  const settleFocus = () => page.waitForFunction(() => !document.activeElement.closest(".sheet[hidden]"), null,
    { polling: 25, timeout: 3000 });
  const cdp = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type: "touch" + type, touchPoints });
  const at = async (selector, id = 1) => {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box, selector);
    return { id, x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  };
  await tick(3);
  const jump = await at(".pad.jump");
  assert.equal(await page.locator(".pad.jump").innerText(), "Saltar");
  for (const pad of [true, false]) {
    const label = pad ? "Saltar" : "Space";
    const press = () => pad ? send("Start", jump) : down("Space");
    const lift = () => pad ? send("End", jump) : up("Space");
    await page.evaluate(() => { window.presses.length = 0; });
    await press();
    await lift();
    const events = await page.evaluate(() => window.presses);
    assert.deepEqual(events, [[pad ? "pointerdown" : "keydown", true, events[0][2], true],
      [pad ? "pointerup" : "keyup", true, events[0][2], false]]);
    const tap = await tick(15);
    check(label + " down/up within one step", tap.jumps === 1 && tap.peak > .48 && tap.peak < .52 && !tap.jump,
      { events, jumps: tap.jumps, peak: tap.peak });

    await press();
    const hold = await tick(15);
    if (!pad) await down("Space"); // Trusted auto-repeat after landing.
    const more = await tick(12);
    check(label + " held through landing", hold.jump && hold.jumps === 1 && hold.peak > .57 && hold.peak < .60 && !more.jumps,
      { jumps: hold.jumps + more.jumps, peak: hold.peak });
    await lift();
    await tick();
  }

  await send("Start", jump);
  await send("Cancel");
  const cancel = await tick(12);
  check("pointer cancellation", !cancel.jump && !cancel.pressed && !cancel.jumps);
  await send("Start", jump);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await send("End", jump);
  const blur = await tick(12);
  check("blur during Saltar", !blur.jump && !blur.pressed && !blur.jumps);

  for (const frames of [3, 9]) {
    await down("Space");
    assert.equal((await tick(frames)).jumps, 1);
    await up("Space");
    await send("Start", jump);
    await send("End", jump);
    const landing = await tick(15);
    check("tap in flight at " + frames * 50 + " ms", landing.jumps === (frames === 9 ? 1 : 0), landing.jumps);
  }

  for (const menu of ["p", "Escape", "c"]) {
    await key("Space");
    await key(menu);
    const open = await tick(2);
    assert.ok(menu === "Escape" ? open.paused : menu === "p" ? open.photo : open.garage, "open " + menu);
    await key("Escape");
    const focus = await page.evaluate(() => document.activeElement.closest(".sheet[hidden]") && document.activeElement.className);
    check("focus released after " + menu, !focus, focus);
    // Let the browser finish hiding the panel before the next independent case.
    await settleFocus();
    const resume = await tick(12);
    check("no pending tap across " + menu, !open.jumps && !resume.jumps && !resume.jump && !resume.paused && !resume.garage);
  }
  await down("Space");
  const loading = await tick(1, 10); // Interrupt the 25 ms takeoff delay.
  await up("Space");
  await key("Escape");
  await key("Escape");
  const resumed = await tick(12);
  check("pause during takeoff", loading.jump && !loading.jumps && !resumed.jumps);

  await key("c");
  await key("Enter");
  const seat = await tick(4);
  assert.equal(seat.vehicle, "taxi_rosa");
  await settleFocus();
  await down("Space");
  assert.equal((await tick()).handbrake, true);
  await up("Space");
  assert.equal((await tick()).handbrake, false);

  const radio = await at(".tools .radio");
  const station = () => page.locator(".tools .radio").getAttribute("aria-description");
  const before = await station();
  await send("Start", radio);
  await page.mouse.click(radio.x, radio.y);
  const first = await station();
  await send("End", radio);
  const second = await station();
  await key("r");
  const third = await station();
  check("overlapping radio touch and mouse each advance once", new Set([before, first, second, third]).size === 4,
    [before, first, second, third]);

  const horn = await at(".tools .horn");
  for (const keyboardFirst of [true, false]) {
    await down("h");
    await send("Start", horn);
    if (keyboardFirst) await up("h"); else await send("End", horn);
    const held = await tick();
    if (keyboardFirst) await send("End", horn); else await up("h");
    check("horn remains held after releasing " + (keyboardFirst ? "H" : "touch"), held.horn && !(await tick()).horn);
  }

  const exit = await at(".tools .exit");
  await send("Start", exit);
  await key("Escape");
  await key("Escape");
  await send("End", exit);
  const after = await tick(3);
  check("old Exit touch discarded on resume", after.mode === "drive", after.mode);
  if (after.mode !== "drive") { await key("c"); await key("Enter"); await tick(3); }

  await down("w");
  const moving = await tick(10);
  assert.equal(moving.gas, 1);
  assert.ok(moving.speed > 0);
  await key("c");
  const garage = await tick(8);
  assert.ok(garage.garage && !garage.paused);
  await key("Escape");
  const closed = await tick();
  await down("w"); // Repeat while still physically held, no intervening keyup.
  const repeated = await tick();
  await up("w");
  await down("w");
  const fresh = await tick();
  await key("c");
  await key("Tab");
  await key("Enter");
  await down("w");
  const swapped = await tick(2);
  await up("w");
  check("switch car with W still held", swapped.vehicle === "patrulla_ssc" && !swapped.gas && !swapped.y,
    [swapped.vehicle, swapped.gas]);
  const gas = [moving, garage, closed, repeated, fresh].map(s => s.gas);
  check("W before, in and after Garage, repeat, fresh press", gas.join() === "1,0,0,0,1" && !garage.y && !closed.y, gas);

  const origin = { x: 70, y: 750, id: 1 }, right = { ...origin, x: 130 }, pedal = await at(".pad.gas", 2);
  await send("Start", origin);
  await send("Move", right);
  await send("Start", right, pedal);
  await page.waitForFunction(() => window.__town.g.input.x > .9, null, { polling: 25, timeout: 5000 });
  assert.equal((await tick()).gas, 1);
  await key("c");
  const chooser = await tick();
  await key("Escape");
  await send("Move", { ...right, x: 124 }, pedal);
  const back = await tick();
  check("stick and gas across Garage", !chooser.gas && !chooser.x && !back.gas && !back.x,
    [chooser.x, chooser.gas, back.x, back.gas]);
  await send("Cancel");
  const released = await tick();
  check("all contacts cancelled", !released.pressed && !released.gas && !released.x);
  assert.deepEqual(failures, []);
} finally {
  await browser?.close();
  await server.close();
}
