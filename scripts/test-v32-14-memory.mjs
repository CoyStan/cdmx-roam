// node scripts/test-v32-14-memory.mjs --dist dist [--loops 3] [--control] > memory.json
// One Chromium tab, a cold start, one cache-filling circuit, then identical round trips.
// Only real draw checkpoints are read back. The remaining ticks still run the renderer,
// including uploads and disposal. Keep diagnostics on stderr and one JSON result on stdout.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { preview } from "vite";
import { bench } from "./bench.mjs";

const { values } = parseArgs({ options: {
  dist: { type: "string", default: "dist" }, loops: { type: "string", default: "3" },
  control: { type: "boolean" },
} });
const dist = resolve(values.dist), loops = Number(values.loops);
assert(Number.isInteger(loops) && loops >= 3 && loops <= 8, "Use 3–8 measured loops");
const host = "127.0.0.1", port = 4624, origin = `http://${host}:${port}`;
const entry = readFileSync(resolve(dist, "index.html"), "utf8").match(/<script[^>]+src=["']([^"']+)["']/)?.[1];
assert(entry, "Missing built entry script");
const module = new URL(entry, origin);
assert.equal(module.origin, origin);
const base = new URL("../", module).pathname;
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "es-MX" };
const MiB = 1024 ** 2;

// These are same-place drift guards, independent of the size of a particular build.
// Allow small variations in vehicles, detail bands and V8 bookkeeping. Require repeated
// increases to distinguish persistent growth from one more pool allocation.
const limits = {
  jsBytes: 3 * MiB, backingBytes: 6 * MiB, geometries: 6, textures: 2, programs: 2,
  undisposedBuffers: 12, listeners: 0, chunkListeners: 0, gameListenersAdded: 0, nodes: 40, workers: 0, raf: 0,
};
const difference = (a, b) => Object.fromEntries(Object.keys(b).map(k => [k, b[k] - a[k]]));
function analyze(samples) {
  const steps = samples.slice(1).map((s, i) => difference(samples[i], s));
  const net = difference(samples[0], samples.at(-1));
  const flags = Object.keys(limits).filter(k =>
    net[k] > limits[k] && steps.filter(d => d[k] > 0).length >= Math.ceil(steps.length * 2 / 3));
  return { net, steps, flags };
}

const result = {
  schema: 1, entry, phone, loops, limits,
  scope: "Page isolate JS and backing storage (ArrayBuffers plus external strings), DOM counters, Three.js resource counts and explicit WebGL buffer balance. Peaks are sampled. Settled samples follow two forced collections.",
  runs: [], errors: [],
};
let server, browser, watchdog;
try {
  server = await preview({
    configFile: false, envFile: false, logLevel: "silent", base, appType: "mpa",
    build: { outDir: dist }, preview: { host, port, strictPort: true, headers: {
      "Content-Security-Policy": `default-src 'self' blob: data: 'unsafe-inline' 'wasm-unsafe-eval'; connect-src ${origin}${base} blob: data:`,
    } },
  });
  browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  watchdog = setTimeout(() => { result.errors.push("Run limit exceeded"); void browser.close(); }, 300_000);
  const context = await browser.newContext(phone);
  await context.addInitScript({ content: `(${bench})(); window.__bench.draw = false;` });
  await context.addInitScript(() => {
    // No strong references from the probe to the resources being measured.
    const proto = WebGL2RenderingContext.prototype, buffers = new WeakSet();
    const create = proto.createBuffer, remove = proto.deleteBuffer;
    window.__buffers = 0;
    proto.createBuffer = function () {
      const b = create.call(this);
      if (b) { buffers.add(b); window.__buffers++; }
      return b;
    };
    proto.deleteBuffer = function (b) {
      if (buffers.delete(b)) window.__buffers--;
      return remove.call(this, b);
    };
  });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  page.setDefaultTimeout(15_000);
  const pending = new Set();
  let requests = 0, run, bootPending = 0;
  const error = message => { if (result.errors.length < 10) result.errors.push(message.slice(0, 400)); };
  page.on("pageerror", e => error(e.message));
  page.on("console", m => { if (m.type() === "error") error(m.text()); });
  context.on("request", req => {
    if (!req.url().startsWith("http")) return;
    pending.add(req);
    requests++;
    if (run) run.peak.pendingHTTP = Math.max(run.peak.pendingHTTP ?? 0, pending.size);
    else bootPending = Math.max(bootPending, pending.size);
  });
  context.on("requestfinished", req => pending.delete(req));
  context.on("requestfailed", req => { if (pending.delete(req)) error(`${req.failure()?.errorText} ${req.url()}`); });
  context.on("response", r => { if (r.status() >= 400) error(`${r.status()} ${r.url()}`); });

  await page.goto(`${origin}${base}?qa=1&q=medium&time=dia`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready, null, { polling: 100, timeout: 120_000 });
  result.quality = await page.evaluate(() => {
    window.__bench.hold(true, 50);
    // The game event bus is separate from DOM events and has no unsubscribe.
    const { g } = window.__town, on = g.on;
    window.__subscriptions = 0;
    g.on = function (...args) { window.__subscriptions++; return on.apply(this, args); };
    return g.quality;
  });
  assert.equal(result.quality.mobile, true);
  assert.equal(result.quality.tier, "medium");
  await page.waitForFunction(() => window.__bench.pending?.length, null, { polling: 50 });

  async function sample() {
    const [heap, dom, counts] = await Promise.all([
      cdp.send("Runtime.getHeapUsage"), cdp.send("Memory.getDOMCounters"),
      page.evaluate(() => {
        const { g, chunks, packs } = window.__town, info = g.renderer.info;
        if (g.renderer.getContext().isContextLost()) throw Error("WebGL context lost");
        return {
          geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs.length,
          undisposedBuffers: window.__buffers, sceneObjects: g.scene.children.length, activeSites: packs.active.size,
          chunkListeners: g.chunks.onAdd.length + g.chunks.onRemove.length, gameListenersAdded: window.__subscriptions,
          raf: window.__bench.pending.length, passportCards: document.querySelectorAll(".pp-results .pp-card").length,
          chunks: g.chunks.list.size, pendingChunks: chunks.loading.size - g.chunks.list.size,
          pendingTiles: chunks.tiles.pending.size, readyTiles: chunks.ready.length, retries: chunks.retryAt.size,
        };
      }),
    ]);
    const metrics = { jsBytes: heap.usedSize, backingBytes: heap.backingStorageSize,
      listeners: dom.jsEventListeners, nodes: dom.nodes, workers: page.workers().length, pendingHTTP: pending.size, ...counts };
    for (const [k, n] of Object.entries(metrics)) {
      assert(Number.isFinite(n), `Missing counter ${k}`);
      if (run) run.peak[k] = Math.max(run.peak[k] ?? 0, n);
    }
    return metrics;
  }
  async function retained() {
    await cdp.send("HeapProfiler.collectGarbage");
    await cdp.send("HeapProfiler.collectGarbage");
    return sample();
  }
  async function advance(count, draw = false) {
    const state = await page.evaluate(({ count, draw }) => {
      const b = window.__bench, { g } = window.__town;
      b.draw = draw;
      for (let i = 0; i < count; i++) if (!b.advance()) throw Error("No active frame");
      b.draw = false;
      b.js.length = 0; // Do not retain the bench's per-frame history.
      return { x: g.focus.x, z: g.focus.z, mode: g.mode, photo: g.photo, paused: g.paused,
        fade: !!document.querySelector(".fade.on"), vehicle: g.vehicle };
    }, { count, draw });
    run.frames += count;
    return state;
  }
  async function render(label) {
    const state = await advance(1, true);
    const pixels = await page.evaluate(() => {
      const { renderer } = window.__town.g, gl = renderer.getContext();
      const row = new Uint8Array(gl.drawingBufferWidth * 4);
      gl.readPixels(0, gl.drawingBufferHeight >> 1, row.length / 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
      return { colors: new Set(new Uint32Array(row.buffer)).size, calls: renderer.info.render.calls };
    });
    assert(pixels.colors > 4 && pixels.calls > 0, `Blank ${label} render`);
    run.draws.push({ label, ...state, ...pixels });
    await sample();
  }
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  async function settle(target, radius) {
    // loading also includes every resident chunk. Check the difference, the worker
    // queue and completed tile queue, plus a quiet window for staggered landmark loads.
    let quiet = 0, previous = requests;
    for (let i = 0; i < 100; i++) {
      const state = await advance(5), m = await sample();
      const idle = !state.fade && !state.photo && !state.paused && distance(state, target) <= radius &&
        !m.pendingHTTP && !m.pendingTiles && !m.pendingChunks && !m.readyTiles && !m.retries && m.chunks > 0;
      quiet = idle && requests === previous ? quiet + 1 : 0;
      if (quiet >= 3) return state;
      previous = requests;
    }
    throw Error(`Did not settle at ${JSON.stringify(target)}: ${JSON.stringify(await sample())} ${[...pending].slice(0, 4).map(r => r.url())}`);
  }

  const home = await page.evaluate(() => ({ x: window.__town.g.focus.x, z: window.__town.g.focus.z }));
  const site = await page.evaluate(() => {
    const s = window.__town.packs.sites.find(s => s.id === "palacio_bellas_artes");
    return { name: s.name, x: s.approach_point?.x ?? s.x, z: s.approach_point?.z ?? s.z };
  });
  const tap = selector => page.locator(selector).tap();
  async function menu(name) {
    await tap(".hud .pauseb");
    assert((await advance(1)).paused);
    await page.locator(".pause .menu").getByRole("button", { name, exact: true }).tap();
  }
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  async function move(mode, start, points, frames) {
    await touch("touchStart", points[0]);
    if (points[1]) await touch("touchMove", points[1]);
    const state = await advance(frames);
    await touch("touchEnd");
    assert.equal(state.mode, mode);
    const metres = distance(start, state);
    assert(metres > 0.6, `${mode} did not move (${metres} m)`);
    run[mode + "Metres"] = +metres.toFixed(2);
    await sample();
  }
  async function circuit() {
    await move("walk", home, [{ x: 74, y: 545 }, { x: 74, y: 480 }], 20);
    await menu("Garaje");
    await sample();
    await page.locator(".garage .ridecard", { hasText: "Taxi Rosa" }).tap();
    const driver = await advance(2);
    assert.equal(driver.vehicle, "taxi_rosa");
    const gas = await page.locator(".thumbs .gas").boundingBox();
    await move("drive", driver, [{ x: gas.x + gas.width / 2, y: gas.y + gas.height / 2 }], 32);

    await tap(".hud .pauseb");
    await tap(".passport-entry");
    assert((await advance(1)).paused);
    await sample();
    await page.locator(".pp-site", { has: page.getByText(site.name, { exact: true }) }).tap();
    const away = await settle(site, 170); // On arrival the driver snaps to a nearby lane.
    assert.equal(away.mode, "drive");
    await tap(".hud .exit");
    assert.equal((await advance(3)).mode, "walk");
    await menu("Modo foto");
    assert((await advance(2)).photo);
    await tap(".postal nav button:nth-child(2)");
    await tap(".postal .save");
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), render("postcard")]);
    assert.equal(await file.failure(), null);
    assert.match(file.suggestedFilename(), /\.png$/);
    await file.delete();
    await tap(".postal header button:last-child");
    assert(!(await advance(2)).photo);
    await menu("Atlas de la ciudad");
    assert((await advance(2)).paused);
    await sample();
    await page.locator(".atlas .card", { hasText: "Ángel de la Independencia" }).tap();
    await page.locator(".atlas-target .atlas-go").tap();
    assert.equal((await settle(home, 2)).mode, "walk");
  }

  let loaded;
  for (let i = -1; i <= loops; i++) {
    const phase = i < 0 ? "cold" : i === 0 ? "warmup" : "measured";
    run = { phase, loop: i, peak: {}, frames: 0, draws: [] };
    result.runs.push(run);
    const before = i < 0 ? 0 : requests;
    if (i < 0) run.peak.pendingHTTP = bootPending;
    if (i < 0) await settle(home, 2);
    else await circuit();
    await render("home");
    const keys = await page.evaluate(() => [...window.__town.g.chunks.list.keys()].sort());
    if (i === 0) loaded = keys;
    if (i > 0) assert.deepEqual(keys, loaded, "Return loaded a different set of chunks");
    run.requests = requests - before;
    // Attribute capacity changes to the large resident mesh pools separately.
    run.batchBytes = await page.evaluate(() => {
      const sizes = {};
      window.__town.g.scene.traverse(mesh => {
        if (!mesh.isBatchedMesh) return;
        const geo = mesh.geometry, key = mesh.name || "(unnamed)";
        const bytes = [geo.index, ...Object.values(geo.attributes)].reduce((n, a) => n + (a?.array.byteLength ?? 0), 0);
        sizes[key] = (sizes[key] ?? 0) + bytes;
      });
      return sizes;
    });
    run.settled = await retained();
    for (const k of ["pendingHTTP", "pendingChunks", "pendingTiles", "readyTiles", "retries"])
      assert.equal(run.settled[k], 0, k);
    console.error(phase, i, JSON.stringify(run.settled));
  }
  const [cold, ...returns] = result.runs.map(r => r.settled);
  result.warmupGrowth = difference(cold, returns[0]);
  result.drift = analyze(returns);
  run = null;

  if (values.control) {
    // Leave the game clock held. Exercise the identical sampler and detector against
    // actual retained allocations, completely outside the clean run's peaks and deltas.
    const samples = [returns.at(-1)];
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => {
        const buffer = new Uint8Array(4 * 1024 ** 2).fill(1);
        const array = new Array(600_000).fill(1);
        addEventListener("memory-control", () => { array[0] = buffer[0]; });
      });
      samples.push(await retained());
    }
    result.control = analyze(samples);
    for (const k of ["jsBytes", "backingBytes", "listeners"])
      assert(result.control.flags.includes(k), `Missed controlled leak of ${k}`);
  }
} catch (e) {
  result.errors.push(e.stack ?? String(e));
} finally {
  clearTimeout(watchdog);
  await browser?.close();
  await server?.close();
}
result.ok = result.errors.length === 0 && result.drift?.flags.length === 0;
console.log(JSON.stringify(result, null, 2));
if (!result.ok) process.exitCode = 1;
