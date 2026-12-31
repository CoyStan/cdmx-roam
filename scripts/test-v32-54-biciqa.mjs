// Full-game exercise. Run from the repo root with [--touch] [--guard] [--out DIR].
// No QA spawn, simulation overrides, system filters, car placement or score service.
// The game owns its normal trip to the start. Only keys or fingers move the bike
// during the scored ride. The map guard is checked separately after finishing.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const mobile = process.argv.includes("--touch"), mode = mobile ? "touch" : "keyboard";
const out = process.argv.includes("--out") && process.argv[process.argv.indexOf("--out") + 1];
if (out) mkdirSync(out, { recursive: true });
const port = 4664, host = "127.0.0.1";
process.env.VITE_FIERRO_API = "/cdmx-roam-api";
const server = await createServer({
  cacheDir: ".cache/vite-bici-" + port, logLevel: "error",
  server: { host, port, strictPort: true, hmr: false, watch: null },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, locale: "es-MX" });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  const url = server.resolvedUrls.local[0] + "?q=low&time=dia";
  const errors = [], blocked = [], warnings = new Set();
  let requests = 0;
  page.on("pageerror", e => { errors.push(e.message); console.error(e); });
  page.on("console", m => {
    if (m.type() === "error") { errors.push(m.text()); console.error(m.text().slice(0, 240)); }
    if (m.type() === "warning") warnings.add(m.text().slice(0, 180));
  });
  await context.route("**/*", route => {
    const req = route.request(), u = new URL(req.url());
    requests++;
    if (u.origin === "http://" + host + ":" + port && req.method() === "GET" &&
      !/\/(cdmx-roam-api|v1|scores?)(\/|$)/i.test(u.pathname)) return route.continue();
    blocked.push([req.method(), u.pathname]);
    return route.abort();
  });
  await page.addInitScript(bench);
  const initial = ["{", mobile ? "999999" : "525"];
  await page.addInitScript(([primary, backup]) => {
    __bench.draw = false;
    localStorage.setItem("cdmx-bici-v1", primary);
    localStorage.setItem("cdmx-bici-v1-backup", backup);
    window.events = [];
    for (const type of ["keydown", "keyup", "pointerdown", "pointerup", "pointercancel", "pointermove", "blur"])
      window.addEventListener(type, e => {
        if (e.isTrusted && (type !== "pointermove" || e.pointerType === "touch"))
          events.push([__bench.frames, type, e.code ?? e.pointerType, e.target?.className || e.target?.tagName,
            e.pointerId, e.clientX, e.clientY]);
      }, true);
  }, initial);
  const loc = sel => page.locator(sel), press = key => page.keyboard.press(key);
  const hit = target => {
    const el = typeof target === "string" ? loc(target) : target;
    return mobile ? el.tap() : el.click();
  };
  const start = () => mobile ? hit(".bc-go") : press("Enter");
  const pause = () => mobile ? hit(".pauseb") : press("Escape");
  const atlas = () => mobile ? hit(".cdmx-radar") : press("Shift+g");
  const saves = () => page.evaluate(() => ["cdmx-bici-v1", "cdmx-bici-v1-backup"].map(k => localStorage.getItem(k)));
  const frame = (n = 1) => page.evaluate(n => { for (let i = 0; i < n; ++i) __bench.advance(); }, n);
  const wait = fn => page.waitForFunction(fn, null, { polling: 100, timeout: 180000 });
  const phase = () => page.evaluate(() => document.querySelector(".bici")?.dataset.state);
  async function shot(name) {
    if (!out) return;
    await page.evaluate(() => { __bench.draw = true; __bench.advance(); __bench.draw = false; });
    await page.screenshot({ path: out + "/" + mode + "-" + name + ".jpg", quality: 85, timeout: 120000 });
  }
  async function ready() {
    await loc(".bici[data-state=ready]").waitFor();
    assert.match(await loc(".bici strong").innerText(), /Rodada en flor|Flowers on wheels/);
    assert.equal(await loc(".bc-stats").textContent(), mobile ? "" : "Récord local 525");
  }
  async function ride() {
    const count = await page.evaluate(() => trips.length);
    await start();
    await page.waitForFunction(n => trips.length > n, count, { polling: 100, timeout: 30000 });
    await frame(3);
    assert.equal(await phase(), "ride");
    assert.equal(await page.evaluate(() => trips.at(-1)[1]), "story-start-bici");
    const s = await state();
    assert(s.s < 2 && s.rack && s.vehicle === "ecobici" && s.mode === "drive");
    assert(!await loc(".ms:visible").count());
    console.log("START", s);
  }

  // Read the live HUD and chassis after the real animation callback. The course
  // supplies a steering target only. Do not call Lap, update systems or write input.
  const state = () => page.evaluate(() => observe());
  async function checkRadar() {
    const original = await state(), saved = await saves();
    const radar = loc(".cdmx-radar");
    const { x, y, width, height } = await radar.boundingBox();
    // Use real coordinates. Playwright locators wait for a disabled control.
    if (mobile) await page.touchscreen.tap(x + width / 2, y + height / 2);
    else await page.mouse.click(x + width / 2, y + height / 2);
    await frame(3);
    assert(await radar.isDisabled() && !await loc(".atlas").isVisible());
    assert.equal(await phase(), "ride");
    assert.equal((await state()).trips, original.trips);
    await hit(".bc-quit");
    await frame(3);
    assert(await radar.isEnabled());
    await hit(radar);
    assert(await loc(".atlas").isVisible());
    assert.deepEqual(await saves(), saved);
    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, []);
    console.log("PASS radar tap guarded during ride and restored on exit");
  }
  async function exercise() {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await wait(() => window.__town?.ready && document.querySelector(".title.live"));
    assert.equal(page.url(), url);
    assert.equal(await page.title(), "CDMX Roam");
    await loc(".title .start").waitFor({ state: "visible" });
    assert.match(await loc(".title .start").textContent(), /Jugar/i);
    if (mobile) await hit(".title .start"); else await press("Enter");
    await wait(() => __town.g.mode === "walk" && !document.querySelector(".cdmx-radar").hidden &&
      !document.body.className.includes("iris"));
    console.log("PLAY", mode, viewport, url);
    await page.evaluate(() => {
      const { g } = __town;
      window.trips = [];
      window.crashes = [];
      g.on("teleport", p => trips.push([__bench.frames, p.id, g.focus.x, g.focus.z]));
      g.on("crash", force => crashes.push([__bench.frames, force, g.focus.x, g.focus.z]));
    });
    await atlas();
    await hit(".atlas .missions");
    await hit(loc(".story-choice").filter({ hasText: "Rodada en flor" }));
    const invite = await loc(".story-detail > div:first-child > div").innerText();
    assert.match(invite, /sin pedalear/);
    await hit(".story-actions .gps-route");
    await wait(() => !__town.g.paused);
    let route;
    for (let i = 0; i < 12; i++) {
      await atlas();
      route = await loc(".atlas .gps-status").innerText();
      if (!route.includes("Calculando")) break;
      await hit(".atlas .head .x");
      await page.waitForTimeout(250);
    }
    console.log("GPS", route);
    assert.match(route, /Ruta activa.*Rodada en flor/);
    if (mobile) {
      await hit(".atlas .missions");
      await hit(loc(".story-choice").filter({ hasText: "Rodada en flor" }));
      await hit(".story-actions .atlas-go");
    } else {
      await press("Escape");
      await pause();
      await openPauseActivities(page, mobile);
      await hit(".bici-menu");
    }
    await ready();
    await page.evaluate(async () => {
      const { at, project, gates } = await import(new URL("src/v2/bici/course.ts", location.href));
      const { g } = __town, group = "Ecobici · Rodada en flor";
      window.observe = () => {
        const { x, z } = g.focus, { s, offset } = project(g.focus), p = at(s + 6.5);
        const angle = g.heading - Math.atan2(p.x - x, p.z - z);
        const el = document.querySelector(".bici");
        const index = [...document.querySelectorAll(".bc-meter i")].findIndex(i => i.classList.contains("next"));
        const traffic = new Set(g.collider.dynamic.map(d => d.owner).filter(c => c?.state === "ai" && c.speed > .1));
        return {
          frame: __bench.frames, mode: g.mode, vehicle: g.vehicle, x, z, s, offset, speed: g.speed,
          err: Math.atan2(Math.sin(angle), Math.cos(angle)), heading: g.heading, index, d: gates[index]?.s - s,
          gas: g.input.gas, brake: g.input.brake, steer: g.input.x, state: el?.dataset.state,
          score: el?.querySelector("small").textContent, hint: el?.querySelector(".bc-line").textContent,
          rack: g.scene.getObjectByName(group)?.children[0].geometry.drawRange.count,
          traffic: traffic.size, walkers: g.walkers.filter(w => w.on).length,
          crashes: crashes.length, trips: trips.length,
        };
      };
      __bench.hold(true);
    });
    await page.waitForFunction(() => __bench.pending?.length, null, { polling: 50 });
    await shot("ready");
    await ride();
    if (process.argv.includes("--guard")) return checkRadar();
    const held = new Set(), home = { x: 78, y: viewport.height - 150, id: 1 };
    let thumb, foot;
    const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    async function hands(gas, steering = 0) {
      if (!mobile) {
        const want = new Set();
        if (gas) want.add("KeyW");
        if (Math.abs(steering) > .075) want.add(steering > 0 ? "KeyD" : "KeyA");
        for (const key of held) if (!want.has(key)) { held.delete(key); await page.keyboard.up(key); }
        for (const key of want) if (!held.has(key)) { held.add(key); await page.keyboard.down(key); }
        return;
      }
      if (!thumb) { thumb = home; await touch("touchStart", home); }
      if (gas && !foot) {
        const b = await loc(".thumbs .pad.gas").boundingBox();
        foot = { id: 2, x: b.x + b.width / 2, y: b.y + b.height / 2 };
        await touch("touchStart", thumb, foot);
      } else if (!gas && foot) { await touch("touchEnd", foot); foot = null; }
      const x = home.x + Math.round(46 * Math.min(1, Math.max(-1, steering)));
      if (x !== thumb.x) {
        thumb = { ...home, x };
        await touch("touchMove", thumb, ...(foot ? [foot] : []));
      }
    }
    async function release() {
      if (!mobile) return hands(false);
      if (thumb || foot) await touch("touchEnd");
      foot = thumb = null;
    }
    await hands(true);
    await frame(12);
    assert.equal((await state()).gas, 1);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.equal((await state()).gas, 0);
    await release();
    await frame(30);
    assert.equal(await phase(), "ride");
    for (const key of ["e", "c", "l", "p", "t", "Shift+g", "z"]) await press(key);
    await frame(2);
    assert.equal((await state()).vehicle, "ecobici");
    assert.equal((await state()).trips, 1);
    assert.equal(await loc(".sheet:visible,.exit:visible,.garageb:visible").count(), 0);
    assert.equal(await phase(), "ride");
    console.log("PASS blur, exit and shortcut guards");
    await hit(".bc-quit");
    await frame(3);
    assert.equal(await phase(), undefined);
    assert(!(await state()).rack);
    if (mobile) await hit(".dash .exit"); else await press("e");
    await frame(6);
    assert.equal((await state()).mode, "walk");
    assert.equal(await loc(".ms[data-state=offer] .ms-help").innerText(), invite);
    assert.deepEqual(await saves(), initial);
    await shot("offer");
    if (mobile) await hit(".ms-act"); else await press("Enter");
    await ready();
    await ride();
    console.log("PASS close, dismount, automatic street offer and relaunch");
    await hands(true);
    await frame(40);
    await release();
    const before = await state();
    await pause();
    await frame(20);
    assert.equal((await state()).s, before.s);
    assert.equal((await state()).score, before.score);
    if (mobile) await hit(".pause .settings summary");
    await hit(loc(".pause .settings button").filter({ hasText: "English" }));
    await hit(".pause .first");
    await frame(2);
    assert.match((await state()).hint, /Follow the arrows/);
    assert.equal(await loc(".bc-quit").getAttribute("aria-label"), "Leave");
    console.log("PASS pause holds ride, English resume");

    const samples = [before];
    let current = await state(), previous = current, metres = current.s, maxStep = 0;
    let lastGate = -1, lastCrash = 0, seenArch = false;
    for (let n = 0; n < 3610 && current.state === "ride"; n++) {
      const s = current;
      if (s.index !== lastGate || s.crashes !== lastCrash) {
        console.log("GATE/CONTACT", JSON.stringify(s));
        if (s.crashes > lastCrash && !lastCrash) await shot("contact");
        lastGate = s.index;
        lastCrash = s.crashes;
      }
      if (!seenArch && s.d < 12 && s.d > 10) { seenArch = true; await shot("arch"); }
      const turn = s.err + 1.45 * Math.sin(s.heading - previous.heading);
      await hands(s.d > 13 || s.speed < 3, turn * (mobile ? 4 : 3));
      previous = s;
      current = await page.evaluate(() => { __bench.advance(); return observe(); });
      const step = Math.hypot(current.x - s.x, current.z - s.z);
      maxStep = Math.max(step, maxStep);
      metres += step;
      assert.equal(current.trips, before.trips);
      if (n % 20 === 0 || s.state !== current.state || s.index !== current.index ||
          current.crashes !== s.crashes || s.gas !== current.gas)
        samples.push(current);
    }
    await release();
    await shot(current.state);
    const result = await loc(".bici").innerText(), storage = await saves();
    console.log("RESULT", JSON.stringify({ result, storage, current, metres, maxStep }));
    if (out) writeFileSync(out + "/" + mode + "-ride.json", JSON.stringify({ result, storage, metres, maxStep, samples }));
    assert.equal(current.state, "won");
    assert(current.s > 1068 && metres > 1050 && !current.rack);
    assert(samples.some(s => s.traffic && s.walkers));
    const [, count, points, bonus] = result.match(/(\d) of 6 bouquets · (\d+) points\s+Smooth riding bonus \+(\d+)/).map(Number);
    assert(count >= 4 && count <= 6 && bonus <= count * 25 && points === count * 100 + bonus);
    assert.deepEqual(storage, Array(2).fill(String(Math.max(points, mobile ? 0 : 525))));
    await ride();
    assert.match((await state()).score, /^0\/6.*0 pts/);
    assert.equal((await state()).index, 0);
    // Ride straight past the first bend on the replay. Observe the real street
    // contact if there is one, without manufacturing a crash or moving the bike.
    const prior = (await state()).crashes;
    await hands(true);
    let impact;
    for (let i = 0; i < 300; i++) {
      const s = await page.evaluate(() => { __bench.advance(); return observe(); });
      if (s.state !== "ride" || s.crashes > prior) { impact = s; break; }
    }
    await release();
    await frame(2);
    console.log("STRAIGHT AHEAD", impact, (await state()).hint);
    if (impact?.crashes > prior) await shot("damage");
    if (mobile) await hit(".bc-quit"); else await press("q");
    await frame(3);
    assert.equal(await phase(), undefined);
    assert.deepEqual(await saves(), storage);
    // Separate, unscored attempt. A tap on the radar takes a different path
    // from Shift+G. A map trip must never take the current lap with it.
    await pause();
    await openPauseActivities(page, mobile);
    await hit(".bici-menu");
    await loc(".bici[data-state=ready]").waitFor();
    assert.equal(await loc(".bc-stats").textContent(), "Local best " + storage[0]);
    await ride();
    await checkRadar();
    assert.equal(await loc("vite-error-overlay").count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, []);
    console.log("PASS completion, local record, retry, leave, no score requests or page errors");
  }
  try { await exercise(); } finally {
    console.log("NETWORK", { requests, blocked, errors, warnings: [...warnings].slice(0, 4) });
    if (out && !page.isClosed()) {
      const data = await page.evaluate(() => ({
        events: window.events, trips: window.trips, crashes: window.crashes,
        page: document.body.innerText.slice(-650), focus: document.activeElement?.outerHTML.slice(0, 120),
      }));
      writeFileSync(out + "/" + mode + "-input.json", JSON.stringify({ ...data, requests, blocked, errors }));
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
