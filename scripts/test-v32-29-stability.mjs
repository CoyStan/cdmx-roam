// node scripts/test-v32-29-stability.mjs
// Add --phone to exercise the real host in a local production build (dist/).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { setImmediate as flush } from "node:timers/promises";
import { test } from "node:test";
import { Vector3 } from "three";
import { createServer, preview } from "vite";
import { bench } from "./bench.mjs";

const manifest = Object.fromEntries(readdirSync("public/facades").map(name => ["facades/" + name, "test"]));
const server = await createServer({
  configFile: false, envFile: false, cacheDir: ".cache/vite-29-stability", logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
  define: { __ASSET_HASHES__: JSON.stringify(manifest) },
});
try {
  const { Chunks } = await server.ssrLoadModule("/src/world/chunks.ts");
  const { loadFacades } = await server.ssrLoadModule("/src/world/facade-material.ts");
  await test("a failed, superseded trip does not force a full tile scan every idle frame", async t => {
    const index = JSON.parse(readFileSync("public/world/world.json"));
    const home = { x: -54, z: 27, heading: 2.03 }, away = { x: -2200, z: 10405, heading: 3.22 };
    const g = {
      quality: { mobile: true, chunkRadius: 1050 }, mode: "walk", heading: home.heading,
      focus: new Vector3(home.x, 0, home.z), chunks: { list: new Map(), onAdd: [], onRemove: [] },
    };
    const chunks = new Chunks(g, index), delayed = Promise.withResolvers();
    let offline = true, clock = 0;
    t.mock.method(performance, "now", () => clock);
    chunks.tiles.request = async (cx, cz) => {
      if (offline && cx === -5 && cz === 20) return delayed.promise;
      return { cx, cz, data: {} };
    };
    await chunks.surround(g.quality.chunkRadius);
    const deliveries = [];
    chunks.travel(away, p => deliveries.push(p));
    chunks.travel(home, p => deliveries.push(p));
    delayed.reject(new Error("offline"));
    await flush();
    assert.deepEqual(deliveries, [home]);
    assert.equal(chunks.retryAt.size, 1);
    chunks.update();
    const candidates = chunks.candidates, iterate = candidates[Symbol.iterator].bind(candidates);
    let scans = 0;
    candidates[Symbol.iterator] = () => { scans++; return iterate(); };
    offline = false;
    clock += 5000;
    for (let i = 0; i < 30; ++i) chunks.update();
    delete candidates[Symbol.iterator];
    // Expiry must still permit a later approach without an online event.
    g.focus.set(away.x, 0, away.z);
    chunks.update();
    await flush();
    chunks.update();
    assert.ok(g.chunks.list.has("-5,20"));
    t.diagnostic(scans + " scans of " + index.chunks.length + " candidates in 30 stationary frames");
    assert.ok(scans <= 1, "an expired retry outside the radius defeats the clearance cache");
  });

  async function facadeProbe(t) {
    const info = JSON.parse(readFileSync("public/facades/facades.json"));
    const domElement = new EventTarget(), layers = new Set(), opened = new Set();
    let slot, target, failure, hold, peak = 0;
    const renderer = {
      domElement, autoClear: true, capabilities: { getMaxAnisotropy: () => 4 },
      getRenderTarget: () => target,
      setRenderTarget(t, i) { target = t; slot = i; },
      render() { layers.add(target.texture.id + "/" + slot); },
    };
    t.mock.method(globalThis, "fetch", async url => {
      const name = url.split("?")[0].split("/").pop();
      if (name === failure) throw Error("offline " + name);
      if (hold?.name === name) await hold.promise;
      return { ok: true, json: async () => info, blob: async () => name };
    });
    const original = globalThis.createImageBitmap;
    t.after(() => {
      if (original) globalThis.createImageBitmap = original;
      else delete globalThis.createImageBitmap;
    });
    globalThis.createImageBitmap = async name => {
      const bitmap = { width: 512, height: 384, close: () => opened.delete(bitmap) };
      if (!name.startsWith("signs")) opened.add(bitmap);
      peak = Math.max(peak, opened.size);
      return bitmap;
    };
    await loadFacades(renderer, { tier: "medium", mobile: true, facadeSize: 512 });
    const expected = info.layers.length * 2;
    assert.equal(layers.size, expected);
    assert.equal(opened.size, 0);
    t.diagnostic("peak open source bitmaps at boot = " + peak);
    return {
      layers, expected, opened,
      async restore(block, fail) {
        layers.clear(); hold = block; failure = fail;
        domElement.dispatchEvent(new Event("webglcontextrestored"));
        await flush();
      },
    };
  }

  await test("a second restore during a delayed facade bake repaints all layers", async t => {
    const p = await facadeProbe(t);
    const block = { name: "c1_512.webp", ...Promise.withResolvers() };
    await p.restore(block);
    assert.ok(p.layers.size > 0 && p.layers.size < p.expected);
    await p.restore();
    block.resolve();
    await flush();
    assert.equal(p.layers.size, p.expected, "layers painted before the second loss are gone");
  });

  await test("a failed restore closes sibling image bitmaps and allows a clean retry", async t => {
    const p = await facadeProbe(t);
    await p.restore(undefined, "c0_512.webp");
    const leaked = p.opened.size;
    await p.restore();
    assert.equal(p.layers.size, p.expected);
    assert.equal(leaked, 0, "abandoned source bitmaps are waiting for GC");
  });
} finally {
  await server.close();
}

if (process.argv.includes("--phone")) await test("leaving Ecobici after a seam failure cancels the jump", async t => {
  const { chromium } = await import("playwright");
  const url = "http://127.0.0.1:4639/cdmx-roam/";
  const host = await preview({
    configFile: false, envFile: false, base: "/cdmx-roam/", logLevel: "error",
    preview: { host: "127.0.0.1", port: 4639, strictPort: true },
  });
  t.after(() => host.close());
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  t.after(() => browser.close());
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es-MX",
  });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.context().route("**/*", route => route.request().url().startsWith(url) &&
    route.request().method() === "GET" ? route.continue() : route.abort());
  await page.addInitScript({ content: `(${bench})(); window.__bench.draw = false;` });
  await page.goto(url + "?qa=1&q=medium&at=-2061,10405,3.22", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { polling: 100, timeout: 180000 });
  const result = await page.evaluate(async () => {
    const { g, chunks, bici } = window.__town;
    window.__bench.hold(true);
    if (!g.quality.mobile || !await bici.start()) throw Error("phone ride unavailable");
    const request = chunks.tiles.request.bind(chunks.tiles), gate = Promise.withResolvers();
    const arrivals = [];
    let attempts = 0;
    g.on("teleport", p => arrivals.push(p.id));
    // The destination is in -1,2. A driver's 180 m preflight also needs 0,3.
    chunks.tiles.request = async (cx, cz, size) => {
      if (cx === 0 && cz === 3) {
        if (++attempts === 1) throw Error("offline seam");
        await gate.promise;
      }
      return request(cx, cz, size);
    };
    document.querySelector(".bc-go").click();
    await Promise.all([...chunks.loading.values()]);
    await new Promise(resolve => setTimeout(resolve, 0));
    const state = document.querySelector(".bici")?.dataset.state;
    const origin = g.focus.clone();
    document.querySelector(".bc-quit").click();
    gate.resolve();
    await Promise.all([...chunks.loading.values()]);
    await new Promise(resolve => setTimeout(resolve, 0));
    return { attempts, state, arrivals, active: bici.active(), moved: origin.distanceTo(g.focus) };
  });
  t.diagnostic(JSON.stringify(result));
  assert.deepEqual(errors, []);
  assert.ok(result.attempts > 0, "failure was not injected");
  assert.equal(result.active, false);
  assert.deepEqual(result.arrivals, [], "cancelled mission still dispatched a teleport");
  assert.equal(result.moved, 0);
  assert.equal(result.state, "unavailable", "offer retry instead of beginning an unowned trip");
});
