// node scripts/test-v32-60-pins.mjs [directory for JPEGs and marker plots]
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";

// Wrap the lazy module only in this browser. Keep the real host's activities
// and pin projection, including the Atlas's reservation of the player and UI.
function traceStarts(create, stories, g, side, activities, actions) {
  const map = create(g, side, activities, actions);
  window.starts = [
    ...stories.map(({ area, title, id, start }) => ({ area, ...title, id: "story-start-" + id, ...start })),
    ...activities.map(({ area, startInfo }) => ({ area, ...startInfo })),
  ];
  window.storyMap = map;
  return { ...map, draw(c, sx, sy, reserve) {
    const project = p => ({ x: sx(p.x), y: sy(p.z) });
    const plot = window.plot = { home: starts.map(project), player: project(g.focus), pins: [], labels: [] };
    const { arc, fillText } = c;
    c.arc = function (x, y, r, ...args) {
      if (r === 13) plot.pins.push({ x, y });
      if (r === 16.5) plot.selected = { x, y };
      return arc.call(this, x, y, r, ...args);
    };
    c.fillText = function (area, x, y, ...args) {
      plot.labels.push({ area, x, y });
      return fillText.call(this, area, x, y, ...args);
    };
    try { map.draw(c, sx, sy, reserve); }
    finally { c.arc = arc; c.fillText = fillText; }
  } };
}

function inspect() {
  const chart = document.querySelector(".atlas .chart");
  const { width, height } = chart.getBoundingClientRect();
  const home = plot.home.filter(p => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height);
  const pins = plot.pins.map(({ x, y }) => {
    const hit = (dx, dy) => document.elementFromPoint(x + dx, y + dy) === chart &&
      storyMap.hit(x + dx, y + dy)?.start.id;
    const id = hit(0, 0);
    const clear = [[-21, 0], [21, 0], [0, -21], [0, 21]].every(([u, v]) => hit(u, v) === id);
    return { id, x, y, clear };
  });
  const labels = plot.labels.map(p => ({ ...p, hit: document.elementFromPoint(p.x, p.y) === chart && storyMap.hit(p.x, p.y)?.area }));
  const selected = document.querySelector(".story-choice[aria-pressed=true]");
  const chip = selected.getBoundingClientRect(), list = selected.parentElement.getBoundingClientRect();
  return { width, height, ...plot, pins, labels, visible: home.length,
    inList: chip.left >= list.left - 1 && chip.right <= list.right + 1,
    active: starts[[...document.querySelectorAll(".story-choice")].indexOf(selected)].id };
}

const out = process.argv[2], port = 4670;
const sizes = [[390, 844], [320, 568], [568, 320], [844, 390], [1280, 720]];
const plots = [], errors = [];
process.env.VITE_FIERRO_API = "";
const server = await createServer({ server: { host: "127.0.0.1", port, strictPort: true, hmr: false },
  cacheDir: `.cache/vite-${port}`, logLevel: "error" });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  const page = await browser.newPage({ locale: "es-MX", isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (["error", "warning"].includes(m.type())) errors.push(m.text().slice(0, 160)); });
  await page.addInitScript(bench);
  await page.addInitScript(() => { window.__bench.draw = false; });
  await page.route("**/src/ui/story-map.ts", route => route.fulfill({ contentType: "text/javascript", body: `
    import { createStoryMap as create } from "./story-map.ts?real";
    import { stories } from "../v2/missions/stories.ts";
    export const createStoryMap = (...args) => (${traceStarts})(create, stories, ...args);
  ` }));
  const tick = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const tap = s => page.locator(s).tap();
  const shot = async label => {
    if (!out) return;
    await page.evaluate(() => { window.__bench.draw = true; window.__town.freeze(false); });
    await tick();
    await page.evaluate(() => window.__town.freeze());
    await page.screenshot({ path: `${out}/${label}.jpg`, type: "jpeg", quality: 84, timeout: 90000 });
    await page.evaluate(() => { window.__bench.draw = false; });
  };
  const url = server.resolvedUrls.local[0] + "?qa=1&q=low";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready && document.querySelector(".ms[data-state=offer]"), null, { timeout: 90000 });
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  await tap(".cdmx-radar");
  await tap(".atlas .missions");
  await tick();
  const starts = await page.evaluate(() => window.starts);
  assert.equal(starts.length, 8);
  const mosaic = starts.find(p => p.id === "story-start-mosaico");
  assert.deepEqual([mosaic.x, mosaic.z], [400, 8638]);
  const bike = starts.find(p => p.id === "story-start-bici");
  assert.deepEqual([bike.x, bike.z], [-84, 1368]);
  const ids = starts.map(p => p.id);
  const verify = async (overview = true) => {
    await tick();
    const state = await page.evaluate(inspect);
    const { pins, labels, home, player, visible, selected, active } = state;
    if (overview) assert.equal(visible, starts.length);
    assert.equal(pins.length, visible, JSON.stringify(state));
    const onScreen = ids.filter((_, i) => home[i].x >= 0 && home[i].y >= 0 && home[i].x < state.width && home[i].y < state.height);
    assert.deepEqual(pins.map(p => p.id), onScreen);
    for (const p of pins) {
      assert(p.clear, JSON.stringify(p));
      assert(Math.hypot(p.x - player.x, p.y - player.y) >= 39);
      assert(pins.every(q => q === p || Math.hypot(p.x - q.x, p.y - q.y) >= 44));
      if (p.id === active) assert.deepEqual(selected, { x: p.x, y: p.y });
    }
    assert.equal(new Set(labels.map(l => l.area)).size, labels.length);
    assert(labels.every(l => l.hit === l.area));
    if (overview) assert(labels.some(l => l.area === starts[ids.indexOf(active)].area), JSON.stringify(state));
    plots.push(state);
    return state;
  };
  const choose = async (p, title) => {
    await page.touchscreen.tap(p.x, p.y);
    assert.equal(await page.locator(".story-detail strong").innerText(), title);
  };
  const first = await verify();
  const { id, es, x, z } = bike;
  await choose(first.pins[ids.indexOf(id)], es);
  await tap(".story-actions .gps-route");
  await page.waitForFunction(() => window.__town.nav.snapshot.status === "active");
  assert.deepEqual(await page.evaluate(() => __town.nav.snapshot.destination), { id, name: es, x, z });
  await tap(".cdmx-radar");
  await tap(".missions");
  const original = await page.evaluate(() => {
    // The Atlas has its own redraw loop. Keep the street still below it.
    __town.freeze();
    const { focus: { x, z }, heading } = __town.g;
    return { x, z, heading };
  });
  const move = (p, heading) => page.evaluate(({ x, z, heading }) => {
    const { g } = window.__town;
    g.focus.x = x; g.focus.z = z; g.heading = heading;
    document.querySelector(".atlas .missions").click();
  }, { x: p.x, z: p.z, heading });
  for (const lang of ["es", "en"]) {
    if (lang === "en") await page.evaluate(() => {
      const { g } = __town;
      g.lang = "en"; g.emit("lang", "en");
    });
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await tick();
      const overview = await verify();
      if ((lang === "es") === (width < 800)) await shot(`${lang}-${width}`);
      for (const [i, p] of overview.pins.entries()) {
        await choose(p, starts[i][lang]);
        const state = await verify();
        assert.deepEqual(state.pins, overview.pins, "selection moved pins");
        assert(state.inList, "active choice is clipped");
        assert.equal(state.active, p.id);
      }
      for (const [i, start] of starts.entries()) {
        await move(start, i * Math.PI / 4);
        const state = await verify();
        await choose(state.pins[i], start[lang]);
        await move(start, i * Math.PI / 4 + Math.PI);
        const turned = await verify();
        assert.deepEqual(turned.pins, state.pins, "heading moved pins");
      }
      await move(original, original.heading);
      console.log("PASS", lang, width, height, "8 reachable pins, GPS, every start and reverse heading");
    }
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await tick();
  const compact = await verify();
  const tag = compact.labels.find(l => l.area !== starts.at(-1).area);
  await choose(tag, starts.find(s => s.area === tag.area).en);
  await tap(".zoomers button:first-child");
  await tap(".zoomers button:first-child");
  const zoomed = await verify(false);
  assert(zoomed.visible < starts.length);
  await page.mouse.move(100, 90);
  await page.mouse.down();
  await page.mouse.move(130, 145, { steps: 3 });
  await page.mouse.up();
  const panned = await verify(false);
  assert.notDeepEqual(panned.home, zoomed.home);
  assert(panned.pins.length > 0);
  for (const p of panned.pins) await choose(p, starts[ids.indexOf(p.id)].en);
  await tap(".zoomers button:nth-child(2)");
  await verify(false);

  await tap(".atlas .gps-cancel");
  assert.equal(await page.evaluate(() => __town.nav.snapshot.destination), null);
  await page.setViewportSize({ width: 280, height: 360 });
  await tick();
  const selected = await page.locator(".story-detail strong").innerText();
  const seen = new Set();
  for (let i = 0; i < starts.length; i++) {
    await tap(".story-strip > button:last-child");
    seen.add(await page.locator(".story-detail strong").innerText());
  }
  assert.equal(seen.size, starts.length);
  assert.equal(await page.locator(".story-detail strong").innerText(), selected);
  await tap(".story-strip > button:first-child");
  assert.notEqual(await page.locator(".story-detail strong").innerText(), selected);
  await page.setViewportSize({ width: 1280, height: 720 });
  await tick();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+g");
  await tap(".missions");
  await verify();
  await page.locator(".story-choice").last().focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".story-detail strong").innerText(), starts.at(-1).en);
  await verify(false);
  await page.evaluate(() => {
    for (const [w, h] of [[0, 0], [-1, 300], [NaN, 100], [310, Infinity]]) {
      const view = { x: 0, z: 0, scale: 1, w, h };
      storyMap.overview(view, true);
      if (![view.x, view.z, view.scale].every(Number.isFinite)) throw Error("invalid view");
    }
    const chart = document.querySelector(".chart"), c = chart.getContext("2d");
    storyMap.draw(c, () => NaN, () => Infinity, () => { throw Error("reserved invalid pin"); });
    if (plot.pins.some(p => storyMap.hit(p.x, p.y))) throw Error("stale hit");
  });
  await tap(".destinations");
  assert.equal(await page.locator(".atlas .card:visible").count(), 12);
  assert.equal(await page.locator("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  if (out) await writeFile(`${out}/markers.json`, JSON.stringify(plots));
  console.log("PASS", plots.length, "plots, pan, zoom, list fallback, keyboard, invalid geometry, normal layer");
} finally {
  await browser?.close();
  await server.close();
}
