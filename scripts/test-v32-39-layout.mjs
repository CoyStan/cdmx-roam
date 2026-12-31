// Real Atlas, GPS and Garage in Chromium. Pass an optional folder for matched JPEGs.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { bench } from "./bench.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = 4649;
  process.env.VITE_FIERRO_API = "";
  const { chromium } = await import("playwright"), { createServer } = await import("vite");
  const server = await createServer({ cacheDir: ".cache/vite-layout-" + port, logLevel: "error",
    server: { host: "127.0.0.1", port, strictPort: true, hmr: false, watch: null } });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
    await check(browser, server.resolvedUrls.local[0], process.argv[2]);
  } finally {
    await browser?.close();
    await server.close();
  }
}

// Can also run against a production build using a borrowed hardware browser.
export async function check(browser, base, out) {
  const page = await browser.newPage({ locale: "es-MX", isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  try { await exercise(page, base, out); } finally { await page.close(); }
}
async function exercise(page, base, out) {
  const errors = [], check = (ok, msg) => { if (!ok) { errors.push(msg); console.error(msg); } };
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (m.type() === "error") errors.push(m.text());
    if (m.type() === "warning") console.warn(m.text().slice(0, 150));
  });
  const url = new URL("?qa=1&q=low&time=dia" + (out ? "" : "&only=player,driving"), base).href;
  await page.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.origin === new URL(url).origin && !u.pathname.includes("/v1/")) return route.continue();
    errors.push(u.href);
    return route.abort();
  });
  console.log("Atlas", url);
  await page.addInitScript({ content: `(${bench})(); window.__bench.draw = false; localStorage.setItem("cdmx-sound", "0");` });
  const loc = s => page.locator(s), tap = s => loc(s).tap(), key = k => page.keyboard.press(k);
  const tick = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  async function size(width, height) { await page.setViewportSize({ width, height }); await tick(); }
  async function shot(label) {
    if (!out) return;
    mkdirSync(out, { recursive: true });
    await page.evaluate(() => { __bench.draw = true; __town.freeze(false); });
    await tick();
    await page.evaluate(() => { __town.freeze(); __bench.draw = false; });
    await page.screenshot({ path: out + "/" + label + ".jpg", quality: 85, animations: "disabled", timeout: 90000 });
    await page.evaluate(() => __town.freeze(false));
  }
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { timeout: 120000 });
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  // The clip transform gives the real camera in both Vite and the minified
  // build. Verify both the sidewalk anchors and their displaced printed marks.
  await page.evaluate(() => {
    const places = [
      ["Ángel de la Independencia", -54, 27], ["Torres de Reforma", -366, 188],
      ["Castillo de Chapultepec", -1484.438, 767.45], ["Parque México", -150, 1640],
      ["Roma Norte", 1262, 893], ["Monumento a la Revolución", 1405, -919],
      ["Palacio de Bellas Artes", 2714, -872], ["Zócalo", 3626, -560],
      ["Polanco · Soumaya", -3886, -1444], ["WTC · Nápoles", -500, 3598],
      ["Coyoacán Centro", 548, 8604], ["CU · UNAM", -2061, 10405],
    ].map(([es,x,z]) => ({ es, x, z }));
    const ctx = CanvasRenderingContext2D.prototype, clip = ctx.clip, arc = ctx.arc, fillText = ctx.fillText;
    ctx.clip = function (...args) {
      if (this.canvas.className === "chart") {
        const { a, e, f } = this.getTransform(), { width:w, height:h } = this.canvas.getBoundingClientRect();
        const dpr = Math.min(2, devicePixelRatio || 1);
        window.chart = { x:(w*dpr/2-e)/a, z:(h*dpr/2-f)/a, w, h, scale:a/dpr,
          bounds:__town.g.worldIndex.bounds, pins:[], labels:[], numbers:[], places };
      }
      return clip.apply(this, args);
    };
    ctx.arc = function (x, y, r, ...args) {
      if (this.canvas.className === "chart" && r === 13) window.chart.pins.push({ x, y });
      return arc.call(this, x, y, r, ...args);
    };
    ctx.fillText = function (text, x, y, ...args) {
      if (this.canvas.className === "chart") {
        if (text === "CU · UNAM") window.chart.labels.push({ text, x, y, width: this.measureText(text).width });
        if (/^\d\d$/.test(text)) {
          const point = this.getTransform().transformPoint({x,y}), dpr = Math.min(2, devicePixelRatio || 1);
          window.chart.numbers.push({ id:Number(text), x:point.x/dpr, y:point.y/dpr });
        }
      }
      return fillText.call(this, text, x, y, ...args);
    };
  });
  async function view() {
    await tick();
    return page.evaluate(() => window.chart);
  }
  async function overview(label) {
    const { x, z, w, h, scale, bounds: [x0, z0, x1, z1] } = await view();
    const margins = [w / 2 - (x - x0) * scale, h / 2 - (z - z0) * scale, w / 2 - (x1 - x) * scale, h / 2 - (z1 - z) * scale];
    console.log(label, w, h, "map margins", margins.map(Math.round));
    check(Math.min(...margins) >= 0, label + " crops the city");
    const blocked = await page.evaluate(() => {
      const { places, numbers, x, z, scale, w, h } = window.chart;
      const chart = document.querySelector(".chart");
      const pins = places.filter(p => document.elementFromPoint(w / 2 + (p.x - x) * scale, h / 2 + (p.z - z) * scale) !== chart);
      const zoom = document.querySelector(".zoomers").getBoundingClientRect();
      const missing = places.filter((_,i) => !numbers.some(n => n.id === i+1 && document.elementFromPoint(n.x,n.y) === chart));
      return [...pins.map(p => p.es), ...missing.map(p => p.es + " badge"), ...(zoom.bottom > h + 1 || zoom.right > w + 1 ? ["zoom"] : [])];
    });
    check(!blocked.length, label + " obstructed: " + blocked);
  }
  await tap(".cdmx-radar");
  await loc(".atlas .missions").waitFor();
  await overview("Initial");
  assert.match(await loc(".atlas-legend:visible").innerText(), /Ver en el mapa[\s\S]*GPS/i);
  const rows = loc(".atlas .cards > .atlas-place");
  assert.equal(await rows.count(), 12);
  const directory = await rows.evaluateAll(items => {
    const list = items[0].parentElement, rect = list.getBoundingClientRect();
    return {
      vertical: list.scrollHeight > list.clientHeight && list.scrollWidth <= list.clientWidth + 1,
      visible: items.filter(item => {
        const r = item.getBoundingClientRect();
        return r.top >= rect.top - 1 && r.bottom <= rect.bottom + 1;
      }).length,
      invalid: items.flatMap((item, i) => {
        const travel = item.querySelector(".card"), gps = item.querySelector(".gps-route");
        const card = travel.getBoundingClientRect(), route = gps.getBoundingClientRect();
        const title = window.chart.places[i].es;
        return card.right > route.left + 1 || Math.min(card.width, card.height, route.width, route.height) < 44 ||
          !travel.textContent.includes(title) || !gps.getAttribute("aria-label")?.includes(title) ? [title] : [];
      }),
    };
  });
  assert(directory.vertical && directory.visible >= 2, JSON.stringify(directory));
  assert.deepEqual(directory.invalid, []);
  await shot("phone");
  // Tap the far end of a real printed name, beyond the normal hit radius.
  // Selecting a map pin there would leave the wrong destination on screen.
  const initial = await view(), cu = initial.labels.find(l => l.text === "CU · UNAM");
  assert(cu, "CU label missing from phone overview");
  const south = initial.places.at(-1), markerX = (south.x - initial.x) * initial.scale + initial.w / 2;
  await page.touchscreen.tap(cu.x + (markerX > cu.x ? -1 : 1) * (cu.width / 2 - 4), cu.y);
  assert.equal(await loc(".atlas-target b").innerText(), south.es);
  await tap(".atlas-target .rb");
  const cdp = await page.context().newCDPSession(page);
  const list = await loc(".atlas .cards").boundingBox();
  const swipe = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at == null ? [] :
    [{ id: 1, x: list.x + list.width * .38, y: list.y + list.height * at }] });
  await swipe("touchStart", .88);
  for (const at of [.75, .6, .45, .3, .15]) { await swipe("touchMove", at); await tick(); }
  await swipe("touchEnd");
  await cdp.detach();
  await page.waitForFunction(() => document.querySelector(".atlas .cards").scrollTop > 45);
  assert.equal(await loc(".atlas .cards").evaluate(list => list.scrollLeft), 0);
  assert.equal(await page.evaluate(() => __town.nav.snapshot.destination), null, "A swipe started GPS");
  assert(await loc(".atlas").isVisible(), "A swipe triggered travel");
  await tap(".atlas-place:nth-child(7) .card");
  assert.equal(await loc(".atlas-target b").innerText(), initial.places[6].es);
  assert.equal(await page.evaluate(() => __town.nav.snapshot.destination), null);
  await tap(".atlas-target .atlas-go");
  await page.waitForFunction(() => __town.g.focus.x > 2600 && !document.querySelector(".fade.on"));
  await size(667, 375);
  await tap(".cdmx-radar");
  await overview("Reopened after Bellas Artes");
  await shot("landscape");
  await tap(".atlas .head .x");
  await tap(".pauseb");
  await page.getByRole("button", { name: "Garaje", exact: true }).tap();
  await shot("garage");
  const garage = () => loc(".garage").evaluate(box => {
    const rect = el => el.getBoundingClientRect(), b = rect(box), head = rect(box.querySelector(".head"));
    const f = document.activeElement, card = rect(f), stats = rect(f.querySelector(".stats"));
    return { scroll: box.scrollTop, heading: head.top - b.top, focus: f.querySelector("b")?.textContent,
      visible: card.top >= head.bottom && card.bottom <= b.bottom + 1 && stats.bottom <= card.bottom,
      selected: f.matches(".ridecard.on") };
  });
  const first = await garage();
  console.log("Garage", first);
  check(first.scroll === 0 && first.heading >= 0 && first.focus === "Taxi Rosa" && first.visible, "Garage opens clipped");
  await key("Escape");
  // Observe the focus target in the very same Escape task, before a rendering
  // opportunity can blur a button that has just been hidden.
  await key("Escape");
  assert(await loc(".pause .first:focus").count());
  const resume = await page.evaluate(() => {
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true }));
    const target = document.activeElement;
    target.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyP", key: "p", bubbles: true }));
    return { target: target.className || target.tagName, photo: __town.g.photo };
  });
  console.log("Immediate photo", resume);
  check(resume.photo, "Resume swallowed P");
  if (resume.photo) await key("Escape");

  await key("c");
  await key("Shift+Tab"); // Close button, then wrap to the last vehicle.
  await key("Shift+Tab");
  const last = await garage();
  assert(last.focus && last.focus !== first.focus);
  await key("Enter");
  await page.waitForFunction(() => __town.g.mode === "drive");
  await size(568, 320);
  await key("c");
  const current = await garage();
  console.log("Current vehicle", current);
  check(current.selected && current.focus === last.focus && current.visible && current.heading >= 0, "Current vehicle focus");
  await shot("current");
  await key("Tab");
  assert(await loc(".garage .x:focus").count());
  await key("Escape");

  await key("Shift+g");
  await tap(".atlas-place:last-child .gps-route");
  await page.waitForFunction(() => __town.nav.snapshot.status === "active");
  await key("Shift+g");
  // The game is paused in Atlas. Leave the chart and native input live
  // without re-rendering the paused 3D scene on each tap.
  await page.evaluate(() => __town.freeze());
  for (const [width, height] of [[320, 568], [568, 320], [375, 667], [320, 900], [412, 915], [480, 510], [844, 390]]) {
    const label = width + "x" + height;
    await size(width, height);
    await overview(label);
    await tap(".missions");
    const count = await loc(".story-choice").count();
    for (let i = 0; i < count; i++) {
      const { pins } = await view();
      if (pins.length !== count) { check(false, label + " missing markers " + pins.length + "/" + count); break; }
      await page.touchscreen.tap(pins[i].x, pins[i].y);
      check(await loc(".story-choice").nth(i).getAttribute("aria-pressed") === "true", label + " blocked marker " + i);
    }
    if (height === 568) await shot("missions");
    await tap(".destinations");
    await overview(label + " after missions");
    const { places, x, z, w, h, scale } = await view();
    const south = places.at(-1);
    await page.touchscreen.tap((south.x - x) * scale + w / 2, (south.z - z) * scale + h / 2);
    check(await loc(".atlas-target").isVisible() && await loc(".atlas-target b").textContent() === south.es, label + " blocked south pin");
    if (await loc(".atlas-target").isVisible()) await tap(".atlas-target .rb");
    assert(await loc(".atlas .gps-cancel").isVisible());
    if (height === 568) await shot("small");
    await page.evaluate(() => __town.freeze());
  }
  await tap(".atlas .gps-cancel");
  await overview("Cancelled route");
  await tap(".zoomers button:first-child");
  await tap(".zoomers button:first-child");
  const zoom = await view();
  await tap(".missions");
  await size(390, 844);
  await tap(".destinations");
  const back = await view();
  assert(Math.hypot(back.x - zoom.x, back.z - zoom.z) < .01 && Math.abs(back.scale - zoom.scale) < 1e-6);
  await page.evaluate(() => __town.freeze(false));
  await key("Escape");
  await size(667, 375);
  await key("Shift+g");
  const reopened = await view();
  assert.equal(reopened.scale, zoom.scale);
  const player = await page.evaluate(() => [__town.g.focus.x, __town.g.focus.z]);
  assert(Math.hypot(player[0] - reopened.x, player[1] - reopened.z) < 1);
  for (let i = 0; i < 3; i++) await tap(".zoomers button:nth-child(2)");
  await overview("Zoom out");
  await tap(".journal-toggle");
  await loc(".cdmx-passport[open]").waitFor();
  await key("Escape");
  await key("Escape");
  if (!await loc(".settings").evaluate(d => d.open)) await tap(".settings summary");
  await page.getByRole("button", { name: "English", exact: true }).tap();
  await key("Escape");
  await size(390, 844);
  await key("Shift+g");
  await overview("English");
  assert.match(await loc(".atlas-legend:visible").innerText(), /Show on map[\s\S]*GPS/i);
  await shot("english");
  await key("Shift+Tab");
  assert(await loc(".zoomers button:last-child:focus").count());
  await key("Tab");
  assert(await loc(".atlas .head .x:focus").count());
  await key("Shift+Tab");
  for (let i = 0; i < 3; i++) await key("Shift+Tab");
  assert(await loc(".atlas .journal-toggle:focus").count());
  await key("Shift+Tab");
  assert(await loc(".atlas-place:last-child .gps-route:focus").count());
  await size(1280, 720);
  await overview("Desktop");
  await tap(".missions");
  await shot("desktop");
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS vertical directory, label hits, route, layer switches, zoom, Garage, Tab and immediate photo");
}
