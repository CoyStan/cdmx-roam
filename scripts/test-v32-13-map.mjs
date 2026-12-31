// The real Atlas, mission invitations, GPS worker and a local Fierro practice run.
// node scripts/test-v32-13-map.mjs [directory for JPEGs]
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";

const out = process.argv[2], port = 4623;
process.env.VITE_FIERRO_API = "";
const server = await createServer({ server: { host: "127.0.0.1", port, strictPort: true, hmr: false },
  cacheDir: `.cache/vite-${port}`, logLevel: "error" });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  const page = await browser.newPage({ locale: "es-MX", isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  const errors = [], requests = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); if (m.type() === "warning") console.warn(m.text().slice(0, 150)); });
  page.on("request", r => requests.push(new URL(r.url()).pathname));
  await page.addInitScript(bench);
  await page.addInitScript(() => {
    window.__bench.draw = false;
    // Observe the positions actually painted on the chart. All input below
    // goes through the browser, including taps after moving the viewport.
    const proto = CanvasRenderingContext2D.prototype, arc = proto.arc, transform = proto.setTransform;
    proto.setTransform = function (...args) {
      if (this.canvas.className === "chart") window.chartPins = [];
      return transform.apply(this, args);
    };
    proto.arc = function (x, y, r, ...args) {
      if (this.canvas.className === "chart") window.chartPins.push({ x, y, r });
      return arc.call(this, x, y, r, ...args);
    };
  });
  const wait = fn => page.waitForFunction(fn, null, { timeout: 90000 });
  const tick = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const loc = s => page.locator(s), tap = s => loc(s).tap(), key = k => page.keyboard.press(k);
  const pins = async (r = 13) => { await tick(); return page.evaluate(r => window.chartPins.filter(p => p.r === r), r); };
  const shot = async label => {
    if (!out) return;
    await page.evaluate(() => { window.__bench.draw = true; });
    await tick();
    await page.screenshot({ path: `${out}/${label}.jpg`, type: "jpeg", quality: 84, timeout: 90000 });
    await page.evaluate(() => { window.__bench.draw = false; });
  };
  async function layout(width, height) {
    await page.setViewportSize({ width, height }); await tick();
    const issues = await page.evaluate(() => {
      const rect = s => document.querySelector(".atlas " + s).getBoundingClientRect();
      const chart = rect(".chart"), side = rect(".side"), zoom = rect(".zoomers"), faults = [];
      if (chart.right > side.x + 1 && chart.bottom > side.y + 1) faults.push("panel covers chart");
      if (zoom.bottom > chart.bottom + 1 || zoom.right > chart.right + 1) faults.push("zoom outside chart");
      for (const s of [".missions", ".destinations", ".story-actions .atlas-go", ".story-actions .gps-route", ".head .x"]) {
        const b = rect(s);
        if (b.width < 44 || b.height < 44 || b.bottom > innerHeight + 1 || b.right > innerWidth + 1 ||
            !document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest(s)) faults.push(s);
      }
      return faults;
    });
    assert.deepEqual(issues, [], `layout ${width}x${height}: ${issues}`);
  }
  const url = server.resolvedUrls.local[0] + "?qa=1&q=low";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await wait(() => window.__town?.ready && document.querySelector(".ms[data-state=offer]"));
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  assert(!requests.some(p => p.endsWith("story-map.ts") || p.endsWith("fierro/run.ts")));
  await loc(".ms-pins i:visible").first().waitFor();
  await shot("radar");
  await tap(".cdmx-radar");
  await loc(".atlas .missions").waitFor();
  assert.equal(await loc(".atlas .card").count(), 12);
  await shot("destinations");
  await tap(".atlas .missions");
  const stories = await page.evaluate(async () => {
    const { stories } = await import("./src/v2/missions/stories.ts");
    const { pan, bici, mosaic } = window.__town;
    return [...stories, ...[pan, bici, mosaic].map(({ startInfo: start }) => ({ id: start.id, title: start, start }))];
  });
  assert.equal(await loc(".story-choice").count(), stories.length);
  // A scroll already claimed by the browser cannot be cancelled. Ordinary
  // taps still suppress the compatibility click after selecting a marker.
  const preventions = await loc(".atlas .chart").evaluate(canvas => [false, true].map(cancelable => {
    const event = new Event("touchend", { bubbles: true, cancelable });
    let calls = 0;
    event.preventDefault = () => { calls++; Event.prototype.preventDefault.call(event); };
    canvas.dispatchEvent(event);
    return [calls, event.defaultPrevented];
  }));
  assert.deepEqual(preventions, [[0, false], [1, true]]);
  const marks = await pins();
  assert.equal(marks.length, stories.length, JSON.stringify(marks));
  assert(await loc(".atlas-target").isHidden());
  const centro = stories.find(s => s.id === "centro"), roma = stories.find(s => s.id === "roma");
  // Markers are drawn in catalogue order. Offsets from neighboring pins
  // may change their west-to-east order when two stops share a street.
  for (const [i, pin] of marks.entries()) {
    assert(marks.every(p => p === pin || Math.hypot(p.x - pin.x, p.y - pin.y) >= 38));
    await page.touchscreen.tap(pin.x, pin.y);
    assert.equal(await loc(".story-detail strong").innerText(), stories[i].title.es);
  }
  const flowers = marks[stories.findIndex(s => s.id === "story-start-bici")];
  await page.touchscreen.tap(flowers.x, flowers.y);
  assert(!requests.some(p => p.endsWith("/bici/ride.ts")));
  await tap(".story-actions .atlas-go");
  await loc(".bici[data-state=ready]").waitFor();
  assert(await page.evaluate(() => window.__town.bici.active() && !window.__town.pan.canStart()));
  await key("p"); await key("l"); await key("t"); await key("Shift+g");
  assert(await page.evaluate(() => !__town.g.paused && !__town.g.photo && !__town.tour.isActive() && !__town.passport.isOpen()));
  await tap(".bc-quit");
  await loc(".bici").waitFor({ state: "detached" });
  await tap(".cdmx-radar");
  await tap(".missions");
  const tile = (await pins())[stories.findIndex(s => s.id === "story-start-mosaico")];
  await page.touchscreen.tap(tile.x, tile.y);
  assert(!requests.some(p => p.endsWith("/mosaic/run.ts")));
  await tap(".story-actions .atlas-go");
  await loc(".mosaic-card[open]").waitFor();
  assert(await page.evaluate(() => __town.mosaic.active() && !__town.pan.canStart() && !__town.bici.canStart()));
  await key("Escape");
  await loc(".mosaic-card").waitFor({ state: "detached" });
  await tap(".cdmx-radar");
  await tap(".missions");
  const pastry = (await pins())[stories.findIndex(s => s.id === "pan-dulce")];
  await page.touchscreen.tap(pastry.x, pastry.y);
  assert.equal(await loc(".story-actions .atlas-go").innerText(), "Ver misión");
  assert(!requests.some(p => p.endsWith("/pan/run.ts")));
  await tap(".story-actions .atlas-go");
  await loc(".pan-card[open]").waitFor();
  assert(await loc(".atlas").isHidden());
  assert(await page.evaluate(() => window.__town.pan.active() && !window.__town.fierro.active()));
  await key("Escape");
  await loc(".pan-card").waitFor({ state: "detached" });
  await tap(".cdmx-radar");
  await tap(".missions");
  const point = (await pins())[stories.indexOf(centro)];
  await page.touchscreen.tap(point.x, point.y);
  assert.equal(await loc(".story-detail strong").innerText(), centro.title.es);
  await layout(390, 844);
  await shot("phone");
  const cdp = await page.context().newCDPSession(page);
  const touches = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await touches("touchStart", { x: 100, y: 170 });
  await touches("touchMove", { x: 110, y: 200 });
  await touches("touchMove", { x: 110, y: 230 });
  await touches("touchEnd");
  const panned = await pins();
  assert(panned.some(p => Math.abs(p.y - point.y - 60) < 3 && Math.abs(p.x - point.x - 10) < 3));
  const cup = panned[stories.indexOf(roma)];
  await page.touchscreen.tap(cup.x, cup.y);
  assert.equal(await loc(".story-detail strong").innerText(), roma.title.es);
  await tap(".zoomers button:first-child");
  const zoomed = await pins();
  assert.notDeepEqual(zoomed, panned);
  assert.equal(await loc(".story-detail strong").innerText(), roma.title.es);
  await tap(".zoomers button:nth-child(2)");
  await tick();
  await page.touchscreen.tap(point.x + 10, point.y + 60);
  assert.equal(await loc(".story-detail strong").innerText(), centro.title.es);
  await tap(".story-actions .gps-route");
  await wait(() => window.__town.nav.snapshot.status === "active");
  const destination = () => page.evaluate(() => window.__town.nav.snapshot.destination);
  assert.deepEqual(await destination(), { ...centro.start, name: centro.title.es, id: "story-start-centro" });
  await tap(".cdmx-radar");
  await tap(".missions");
  assert.equal(await loc(".story-detail strong").innerText(), centro.title.es);
  await layout(320, 568);
  await shot("small-gps");
  await layout(568, 320);
  await shot("landscape");
  await tap(".atlas .gps-cancel");
  assert.equal(await destination(), null);
  await layout(844, 390);
  await tap(".atlas .destinations");
  assert.equal((await pins()).length, 0);
  await tap(".atlas .head .x");
  console.log("PASS touch radar, mission pins, pan, zoom, GPS, compact layouts and cancel");

  await page.setViewportSize({ width: 1280, height: 720 });
  await key("Escape");
  if (!await loc(".settings").evaluate(d => d.open)) await tap(".settings summary");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await key("Escape");
  await key("Shift+g");
  const activate = async selector => {
    for (let i = 0; i < 18 && !(await loc(selector + ":focus").count()); i++) await key("Tab");
    assert(await loc(selector + ":focus").count(), selector);
    await key("Enter");
  };
  await activate(".missions");
  await layout(1280, 720);
  await shot("desktop");
  await activate(`.story-choice:nth-child(${stories.indexOf(centro) + 1})`);
  assert.equal(await loc(".story-detail strong").innerText(), centro.title.en);
  assert((await loc(".story-detail").innerText()).includes(centro.invitation.en));
  await activate(".story-actions .atlas-go");
  await wait(() => document.querySelector(".ms[data-state=offer] .ms-face")?.dataset.id === "centro" && !document.querySelector(".fade.on"));
  const distance = await page.evaluate(({ x, z }) => Math.hypot(__town.g.focus.x - x, __town.g.focus.z - z), centro.start);
  assert(distance < 6);
  await key("Enter");
  await wait(() => document.querySelector(".ms[data-state=opening]"));
  await key("Enter");
  await wait(() => document.querySelector(".ms[data-state=play]"));
  const objective = await destination();
  assert.equal(objective?.id, "story-centro-0");
  await key("Shift+g");
  assert(await loc(".atlas").isVisible());
  assert(await loc(".missions").isHidden());
  assert.equal((await pins()).length, 0);
  await key("Escape");
  assert.deepEqual(await destination(), objective);
  console.log("PASS keyboard, English, travel to invitation, active story isolation");

  assert(!requests.some(p => p.endsWith("fierro/run.ts")));
  await key("Escape");
  await openPauseActivities(page, true);
  assert(await loc(".pause .menu button:has-text('Fierro viejo'):visible").isDisabled());
  await page.evaluate(() => window.__town.fierro.start());
  assert(!requests.some(p => p.endsWith("fierro/run.ts")));
  assert.deepEqual(await destination(), objective);
  await tap(".ms-menu summary");
  await tap(".ms-menu button:visible");
  await key("Shift+g");
  await tap(".atlas-place:first-child .card");
  await tap(".atlas-target .atlas-go");
  await wait(() => Math.abs(window.__town.g.focus.x + 54) < 6 && !document.querySelector(".fade.on"));
  await key("Escape");
  await openPauseActivities(page, true);
  await tap(".pause .menu button:has-text('Fierro viejo')");
  await tap(".fv-card button:has-text('Free practice')");
  await wait(() => window.__town.fierro.peek()?.phase === "run");
  assert(await loc(".ms-pins").isHidden());
  assert(await loc(".fv-pins i").count() > 0);
  await key("Shift+g");
  assert(await loc(".missions").isHidden());
  assert((await pins(11)).length > 0, "Fierro pins remain on the Atlas");
  await key("Escape");
  const trip = page.getByRole("button", { name: /Travel · Reforma/ });
  await key("Escape");
  if (!await loc(".ms-menu").evaluate(d => d.open)) await tap(".ms-menu summary");
  const position = () => page.evaluate(() => window.__town.g.focus.toArray());
  const truck = await position();
  await trip.tap();
  await tick();
  const parked = await position();
  assert(Math.hypot(truck[0] - parked[0], truck[2] - parked[2]) < 2);
  assert.equal(await page.evaluate(() => window.__town.fierro.peek()?.phase), "run");
  await key("Escape");
  await page.getByRole("button", { name: "Leave the scrap run" }).tap();
  await key("Escape");
  if (!await loc(".ms-menu").evaluate(d => d.open)) await tap(".ms-menu summary");
  await trip.tap();
  await wait(() => Math.hypot(__town.g.focus.x + 42, __town.g.focus.z - 26) < 6);
  assert(!await page.evaluate(() => __town.fierro.active()));
  console.log("PASS blocked story travel during practice and immediate travel after exit");
  assert(!requests.some(p => p.startsWith("/v1/")));
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS normal atlas travel, lazy Fierro practice overlay, no score requests or app errors");
} finally {
  await browser?.close();
  await server.close();
}
