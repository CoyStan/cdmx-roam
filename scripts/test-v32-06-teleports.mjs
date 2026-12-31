// Run against an existing production build, e.g.
//   node scripts/test-v32-06-teleports.mjs --dist dist --device both --out .cache/teleports
//   node scripts/test-v32-06-teleports.mjs --url http://127.0.0.1:4173/cdmx-roam/ --angle d3d11
//   node scripts/test-v32-06-teleports.mjs --route zocalo --trace --inject   # must exit 1
// Commas wait for arrival. A '+' issues competing requests in the same turn.
// --route "" runs only the spawn control. --only player,landmarks isolates systems.
// --steps 1 draws the first frame after each delivery. --trace checks each GL
// call separately (synchronizes with the driver, so use it for isolation only).
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { bench } from "./bench.mjs";

const str = { type: "string" }, flag = { type: "boolean" };
const { values: opts } = parseArgs({ options: {
  dist: str, out: str, port: str, device: str, route: str, steps: str, q: str, only: str, angle: str,
  trace: flag, inject: flag, url: str,
} });
const dist = resolve(opts.dist ?? "dist"), port = Number(opts.port ?? 4616);
const device = opts.device ?? "both", q = opts.q ?? "medium", steps = Number(opts.steps ?? 3);
const angle = opts.angle ?? "swiftshader";
const places = {
  angel: [-54, 27, 2.03], zocalo: [3626, -560, 3.01], unam: [-2061, 10405, 3.22],
  polanco: [-3886, -1444, 3.04], coyoacan: [548, 8604, .09], bellasartes: [2714, -872, 2.44],
  wtc: [-500, 3598, 4.59], roma: [1262, 893, 1.79],
};
const route = opts.route === "" ? [] : (opts.route ?? "unam+zocalo,unam,polanco,coyoacan,angel").split(",").map(group =>
  group.split("+").map(id => {
    assert.ok(Object.hasOwn(places, id), "unknown destination " + id);
    const [x, z, heading] = places[id];
    return { id, x, z, heading, es: id, en: id, sub: "" };
  }));
assert.ok(["desktop", "phone", "both"].includes(device) && ["low", "medium", "high"].includes(q));
assert.ok(["swiftshader", "gl-egl", "d3d11"].includes(angle));
assert.ok(Number.isInteger(steps) && steps > 0 && steps <= 180);
assert.ok(!opts.inject || route.length, "--inject requires a destination");
if (opts.url) assert.match(opts.url, /^http:\/\/127\.0\.0\.1:\d+\/cdmx-roam\/$/);
else assert.ok(existsSync(join(dist, "index.html")), "missing production build " + dist);
if (opts.out) mkdirSync(opts.out, { recursive: true });

// Install under bench's gates. Only forwarded native calls count as evidence of drawing.
function instrument(trace) {
  const probe = window.__probe = { calls: 0, events: [], arrivals: [], phase: "boot", stopped: false };
  const prototype = WebGL2RenderingContext.prototype;
  const resources = {};
  let object, material;
  const state = () => {
    const town = window.__town;
    if (!town) return { phase: probe.phase };
    const { g, chunks, packs } = town, { memory, programs } = g.renderer.info;
    return {
      phase: probe.phase, position: g.focus.toArray(), mode: g.mode,
      ...memory, programs: programs.length, resources: { ...resources }, resident: g.chunks.list.size,
      onTile: g.chunks.list.has(Math.floor(g.focus.x / 512) + "," + Math.floor(g.focus.z / 512)),
      pending: [...chunks.loading.keys()].filter(key => !g.chunks.list.has(key)),
      ready: chunks.ready.length, active: [...packs.active], details: [...packs.selectedDetails],
      staged: [...packs.entries].filter(([, entry]) => entry.group && entry.staged).map(([id]) => id),
      contextLost: g.renderer.getContext().isContextLost(),
    };
  };
  function check(gl, op, args = []) {
    for (let code; (code = gl.getError()) !== gl.NO_ERROR;) {
      const name = ["INVALID_ENUM", "INVALID_VALUE", "INVALID_OPERATION", "INVALID_FRAMEBUFFER_OPERATION",
        "OUT_OF_MEMORY", "CONTEXT_LOST_WEBGL"].find(key => gl[key] === code);
      probe.events.push({ ...state(), op, code, name, stack: new Error().stack,
        args: args.map(a => typeof a === "number" ? a : [a?.constructor.name, a?.length]),
        mesh: object && { id: object.id, name: object.name, geometry: object.geometry.id, material: material.type,
          vertices: object.geometry.attributes.position?.count, indices: object.geometry.index?.count,
          instances: object.count ?? object.geometry.instanceCount, multiDraw: object._multiDrawCount } });
    }
  }
  function hook(target, name, context) {
    const original = target[name], draw = /^(draw(Arrays|Elements|Range)|multiDraw)/.test(name);
    const resource = /^(create|delete)(Buffer|Texture|Program|VertexArray|Framebuffer|Renderbuffer)$/.test(name);
    if (!draw && !resource && !trace) return;
    target[name] = function (...args) {
      const gl = context ?? this;
      if (draw) probe.calls++;
      const value = original.apply(this, args);
      if (resource) resources[name] = (resources[name] ?? 0) + 1;
      if (trace && window.__town?.ready) check(gl, name, args);
      return value;
    };
  }
  for (const name of Object.getOwnPropertyNames(prototype)) {
    if (["constructor", "getError", "getExtension", "isContextLost"].includes(name)) continue;
    if (typeof Object.getOwnPropertyDescriptor(prototype, name).value === "function") hook(prototype, name);
  }
  const get = prototype.getExtension, wrapped = new WeakSet();
  prototype.getExtension = function (name) {
    const ext = get.call(this, name);
    if (ext && name === "WEBGL_multi_draw" && !wrapped.has(ext)) {
      wrapped.add(ext);
      for (const key of Object.getOwnPropertyNames(Object.getPrototypeOf(ext))) {
        if (key.startsWith("multiDraw")) hook(ext, key, this);
      }
    }
    return ext;
  };
  for (const type of ["webglcontextlost", "webglcontextrestored"]) {
    window.addEventListener(type, e => probe.events.push({ ...state(), type, status: e.statusMessage }), true);
  }
  probe.start = () => {
    const { g } = window.__town, renderer = g.renderer, gl = renderer.getContext();
    check(gl, "boot");
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const render = renderer.renderBufferDirect, loop = renderer.setAnimationLoop;
    renderer.renderBufferDirect = function (...args) {
      material = args[3]; object = args[4];
      try { return render.apply(this, args); } finally { object = material = null; }
    };
    renderer.setAnimationLoop = function (callback) {
      const result = loop.call(this, callback);
      if (callback === null) probe.stopped = true;
      return result;
    };
    g.on("teleport", p => probe.arrivals.push({ id: p.id, ...state() }));
    window.addEventListener("pagehide", e => {
      check(gl, "pagehide");
      // A debugger binding can detach before an unload notification is delivered.
      sessionStorage.setItem("probe-exit", JSON.stringify({
        ...state(), persisted: e.persisted, stopped: probe.stopped, events: probe.events,
      }));
    }, { once: true });
    return { ...state(), renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      version: gl.getParameter(gl.VERSION), size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      parallelCompile: !!gl.getExtension("KHR_parallel_shader_compile"), multiDraw: !!gl.getExtension("WEBGL_multi_draw"),
      quality: g.quality, bundle: document.querySelector('script[type="module"]').src };
  };
  probe.frame = (draw, inject) => {
    const { g, info } = window.__town, gl = g.renderer.getContext(), before = probe.calls;
    window.__bench.draw = draw;
    check(gl, "before step");
    window.__bench.advance();
    check(gl, "after step");
    const snapshot = { ...state(), draws: probe.calls - before, calls: info.calls, triangles: info.triangles };
    if (draw) {
      // QA keeps the drawing buffer. Sample the canvas itself, excluding the DOM and HUD.
      const row = new Uint8Array(gl.drawingBufferWidth * 4);
      gl.readPixels(0, gl.drawingBufferHeight >> 1, row.length / 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
      snapshot.colors = new Set(new Uint32Array(row.buffer)).size;
      check(gl, "readPixels");
    }
    if (inject) {
      gl.bindBuffer(0xdead, null); // Real INVALID_ENUM, no change to the bound buffers.
      check(gl, "injected bindBuffer");
    }
    return { snapshot, events: probe.events };
  };
}

function holdAtBoot() {
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = callback => {
    if (window.__town && !window.__bench.virtual) window.__bench.hold(true, 50);
    return raf(callback);
  };
}

async function run(browser, profile, url) {
  const mobile = profile === "phone";
  const context = await browser.newContext({
    locale: "es-MX", isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
    viewport: mobile ? { width: 390, height: 844 } : { width: 800, height: 450 },
  });
  let phase = "boot", page;
  const pending = new Set();
  const report = { profile, browser: browser.version(), dist, url, route, steps, trace: !!opts.trace, inject: !!opts.inject,
    frames: [], console: [], stacks: [], errors: [], requests: 0 };
  const network = () => [...pending].map(request => new URL(request.url()).pathname);
  const fail = message => report.errors.push({ phase, message });
  try {
    page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await context.route("**/*", route => {
      const request = route.request();
      if (request.url().startsWith(url.split("?")[0]) && request.method() === "GET") return route.continue();
      fail("blocked request " + request.url());
      return route.abort();
    });
    page.on("request", request => { report.requests++; pending.add(request); });
    page.on("requestfinished", request => pending.delete(request));
    page.on("requestfailed", request => {
      pending.delete(request);
      const error = request.failure()?.errorText;
      if (phase !== "teardown" || error !== "net::ERR_ABORTED") fail(error + " " + request.url());
    });
    page.on("response", response => { if (response.status() >= 400) fail(response.status() + " " + response.url()); });
    page.on("pageerror", e => fail(e.stack ?? e.message));
    page.on("crash", () => fail("page crashed"));
    page.on("console", m => {
      if (["warning", "error"].includes(m.type())) {
        report.console.push({ phase, type: m.type(), text: m.text(), location: m.location(), pending: network() });
        console.log(profile, phase, m.type(), m.text());
      }
    });
    // Chromium reports driver output through Log, and JS console messages through Runtime.
    cdp.on("Log.entryAdded", ({ entry }) => {
      if (["warning", "error"].includes(entry.level)) report.stacks.push({ phase, ...entry });
    });
    cdp.on("Runtime.consoleAPICalled", ({ type, stackTrace, args }) => {
      if (["warning", "error"].includes(type)) report.stacks.push({
        phase, type, text: args.map(a => a.value ?? a.description).join(" "), stackTrace,
      });
    });
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");
    await page.addInitScript({ content: `(${instrument})(${!!opts.trace}); (${bench})(); (${holdAtBoot})();` });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__town?.ready, null, { polling: 100, timeout: 180000 });
    report.boot = await page.evaluate(() => window.__probe.start());
    console.log(profile, report.boot.renderer, report.boot.size);
    if (angle === "d3d11") {
      assert.match(report.boot.renderer, /Direct3D11/);
      assert.doesNotMatch(report.boot.renderer, /SwiftShader|WARP/);
    }
    assert.equal(report.boot.quality.mobile, mobile);
    assert.equal(report.boot.quality.tier, q);
    for (const [index, group] of [[], ...route].entries()) {
      const target = group.at(-1);
      phase = index + "-" + (target?.id ?? "spawn");
      const before = await page.evaluate(({ phase, group }) => {
        const p = window.__probe;
        p.phase = phase;
        const count = p.arrivals.length;
        for (const place of group) window.__town.g.emit("teleport", place);
        return count;
      }, { phase, group });
      if (target) {
        await page.waitForFunction(({ before, id }) => {
          const list = window.__probe.arrivals;
          return list.length > before && list.at(-1).id === id;
        }, { before, id: target.id }, { timeout: 30000, polling: 20 });
      }
      for (let step = 1; step <= steps; step++) {
        const draw = step === steps;
        const { snapshot, events } = await page.evaluate(({ draw, inject }) =>
          window.__probe.frame(draw, inject), { draw, inject: !!opts.inject && index === 1 && draw });
        report.frames.push({ step, ...snapshot, network: network() });
        report.events = events;
        if (snapshot.contextLost) throw new Error("WebGL context lost");
        if (!draw) {
          assert.equal(snapshot.draws, 0, "bench leaked draw calls");
          continue;
        }
        const { position: [x, y, z], calls, triangles, draws, colors, resident } = snapshot;
        console.log(profile, phase, { draws, calls, triangles, colors, resident });
        assert.ok(draws > 0 && calls > 0 && triangles > 0 && colors > 8, "empty or undrawn canvas");
        assert.ok([x, y, z].every(Number.isFinite) && snapshot.onTile, "invalid focus or unloaded tile");
        if (target) assert.ok(Math.hypot(target.x - x, target.z - z) < 6, "wrong arrival " + phase);
      }
    }
    report.arrivals = await page.evaluate(() => window.__probe.arrivals);
    if (opts.out) {
      const data = await page.evaluate(() => window.__town.g.renderer.domElement.toDataURL("image/jpeg", .78));
      writeFileSync(join(opts.out, profile + ".jpg"), Buffer.from(data.split(",")[1], "base64"));
    }
  } catch (e) {
    fail(e.stack ?? e.message);
  } finally {
    if (report.boot) {
      phase = "teardown";
      try {
        const exit = new URL("probe-exit", url).href;
        await page.route(exit, r => r.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
        await page.goto(exit);
        report.teardown = await page.evaluate(() => JSON.parse(sessionStorage.getItem("probe-exit")));
        assert.ok(report.teardown?.stopped && !report.teardown.persisted, "missing pagehide shutdown");
        assert.equal(report.teardown.contextLost, false);
        report.events = report.teardown.events;
      } catch (e) { fail(e.message); }
    }
    await context.close();
  }
  for (const message of report.console) {
    const { text, type, phase: at } = message;
    if (type === "warning" && at === "boot" && report.boot?.parallelCompile === false &&
        text === "THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.") {
      message.kind = "optional extension";
    } else if (type === "warning" && /SwiftShader/.test(report.boot?.renderer) &&
        /GPU stall due to ReadPixels/.test(text)) {
      message.kind = "software readback";
    } else {
      message.kind = "unexpected";
      report.errors.push({ phase: at, message: text });
    }
  }
  const failed = !!(report.errors.length || report.events?.length);
  if (opts.out) writeFileSync(join(opts.out, profile + ".json"), JSON.stringify(report, null, 2) + "\n");
  if (failed) console.error(JSON.stringify({ errors: report.errors, events: report.events, stacks: report.stacks }, null, 2));
  console.log(failed ? "FAIL" : "PASS", profile, route.length, "trips,", report.console.length, "console diagnostics");
  return failed;
}

const params = new URLSearchParams({ qa: "1", time: "dia", q });
if (opts.only) params.set("only", opts.only);
const server = opts.url ? null : await (await import("vite")).preview({
  configFile: false, base: "/cdmx-roam/", build: { outDir: dist }, logLevel: "error",
  preview: { host: "127.0.0.1", port, strictPort: true, open: false },
});
let browser;
try {
  const args = angle === "swiftshader" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] :
    ["--use-angle=gl-egl", "--ignore-gpu-blocklist"];
  browser = await chromium.launch(angle === "d3d11" ? { channel: "chrome", args: ["--use-angle=d3d11"] } :
    { args: [...args, "--enable-gpu"] });
  for (const profile of device === "both" ? ["phone", "desktop"] : [device]) {
    if (await run(browser, profile, (opts.url ?? server.resolvedUrls.local[0]) + "?" + params)) process.exitCode = 1;
  }
} finally {
  try { await browser?.close(); } finally { await server?.close(); }
}
