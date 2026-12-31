// node scripts/test-v32-65-uploads.mjs <dist> <out> [view ...]
// Hardware Chrome, loopback only. No clock control, draw gating or performance sampling.
// One disposable page per view. The probe wraps only that renderer and its GL context.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const views = [
  { id: "foot", at: [-1331.71, 727.71, -.94], cam: [-1327, 2.9, 724.1, -1348, 7.6, 741, 55] },
  { id: "ramp", at: [-1331.71, 727.71, -.94], time: "dia" },
  { id: "thicket", at: [-1540, 630, 1.5], time: "dia" },
  { id: "grove", at: [280, 7520, 1.57], time: "dia" },
  { id: "angel", at: [-54, 27, 2.03], time: "dia" },
  { id: "tower-insurgentes", at: [16, 83], cam: [16, 26, 83, -30, 34, 109, 46] },
  { id: "tower-reforma", at: [-89, 44], cam: [-89, 23, 44, -121, 29, -10, 44] },
];

async function probe() {
  const { g, info } = window.__town, r = g.renderer, gl = r.getContext();
  const result = { entry: document.querySelector("script[type=module]").src, quality: g.quality,
    pixels: [gl.drawingBufferWidth, gl.drawingBufferHeight], batches: {}, phases: {} };
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const arrays = new WeakMap(), handles = new WeakMap(), bindings = new Map(), buffers = new Map();
  let unit = gl.getParameter(gl.ACTIVE_TEXTURE), pass = "update", phase;
  const texture = (tex, name) => {
    if (!tex?.isTexture || tex.isRenderTargetTexture) return;
    const handle = r.properties.get(tex).__webglTexture;
    if (handle) handles.set(handle, name);
    if (tex.image?.data) arrays.set(tex.image.data, name);
  };
  // WebGLAttributes keeps its own private WeakMap. Three passes the original
  // typed array even for ranged writes. Match it and track the actual GL buffer.
  const scan = () => g.scene.traverse(o => {
    if (!o.geometry) return;
    const attrs = o.geometry.attributes;
    const name = o.name || (o.isBatchedMesh ? (o.maxInstanceCount === 2200 ? "furniture" : o.material.customProgramCacheKey())
      : attrs.aFly ? "birds" : attrs.aA ? o.material.customProgramCacheKey() : "mesh-" + o.id);
    if (o.isBatchedMesh) result.batches[name] = {
      capacity: o.maxInstanceCount, sorted: o.sortObjects, culled: o.perObjectFrustumCulled, casts: o.castShadow,
      matrixBytes: o._matricesTexture.image.data.byteLength, indirectBytes: o._indirectTexture.image.data.byteLength,
    };
    for (const key of ["indirect", "matrices", "colors"]) texture(o["_" + key + "Texture"], name + "." + key);
    for (const m of [o.material, o.customDepthMaterial]) if (m) {
      const uniforms = r.properties.get(m).uniforms ?? m.uniforms ?? {};
      for (const [key, u] of Object.entries(uniforms)) {
        if (u?.value?.isTexture) texture(u.value, (/^u(Bones|Self|Car)$/.test(key) ? name + "." : "") + key);
      }
    }
    const attributes = { ...attrs, index: o.geometry.index, instanceMatrix: o.instanceMatrix, instanceColor: o.instanceColor };
    for (const [key, a] of Object.entries(attributes)) if (a) arrays.set(a.array, name + "." + key);
  });
  scan();
  function wrap(object, key, before) {
    const fn = object[key];
    object[key] = function (...args) { before(...args); return fn.apply(this, args); };
  }
  function within(object, key, label) {
    const fn = object[key];
    object[key] = function (...args) {
      const previous = pass;
      pass = label(...args);
      try { return fn.apply(this, args); } finally { pass = previous; }
    };
  }
  within(r, "render", scene => {
    if (phase && scene === g.scene) phase.renders++;
    return scene === g.scene ? "main" : "post";
  });
  within(r.shadowMap, "render", () => "shadow");
  wrap(gl, "activeTexture", n => { unit = n; });
  wrap(gl, "bindTexture", (target, handle) => { if (target === gl.TEXTURE_2D) bindings.set(unit, handle); });
  wrap(gl, "bindBuffer", (target, buffer) => buffers.set(target, buffer));

  // Compare bytes, including float bit patterns, never object identity or version.
  // A missing previous write or uncovered range is unknown, never a match.
  const history = new WeakMap();
  function compare(handle, key, offset, source) {
    if (!source || !handle) return;
    let copies = history.get(handle);
    if (!copies) history.set(handle, copies = new Map());
    let prev = copies.get(key);
    if (!prev || prev.offset !== offset || prev.bytes.length < source.length) {
      copies.set(key, { offset, bytes: source.slice() });
      return;
    }
    let same = true;
    for (let i = 0; i < source.length; i++) if (prev.bytes[i] !== source[i]) { same = false; break; }
    if (!same) prev.bytes.set(source);
    return same;
  }
  function record(kind, name, handle, offset, bytes, data, full) {
    const key = [kind, pass, name].join("/");
    const row = phase.rows[key] ??= { calls: 0, bytes: 0, full: 0, same: 0, sameBytes: 0, unknown: 0, samePass: 0 };
    row.calls++; row.bytes += bytes; row.full += +full;
    const same = compare(handle, "last", offset, data);
    if (same === undefined) row.unknown++;
    if (same) { row.same++; row.sameBytes += bytes; }
    if (compare(handle, pass, offset, data)) row.samePass++;
    phase[kind]++; phase[kind + "Bytes"] += bytes;
  }
  wrap(gl, "bufferSubData", (target, dst, array, start = 0, count) => {
    if (!phase) return;
    if (!arrays.has(array)) scan();
    const stride = array.BYTES_PER_ELEMENT;
    const bytes = (count || array.length - start) * stride;
    const data = new Uint8Array(array.buffer, array.byteOffset + start * stride, bytes);
    if (arrays.get(array) === "far trees.tree") phase.farRanges.push([dst, bytes]);
    record("buffer", arrays.get(array) ?? "unknown", buffers.get(target), dst, bytes, data, bytes === array.byteLength);
  });
  // Independent count on the Three side. Direct city-map patches bypass WebGLState.
  wrap(r.state, "texSubImage2D", () => { if (phase) phase.threeTextures++; });
  const channels = new Map([[gl.RGBA, 4], [gl.RGB, 3], [gl.RG, 2], [gl.RED, 1], [gl.RED_INTEGER, 1]]);
  const sizes = new Map([[gl.FLOAT, 4], [gl.UNSIGNED_INT, 4], [gl.HALF_FLOAT, 2], [gl.UNSIGNED_BYTE, 1]]);
  wrap(gl, "texSubImage2D", (...args) => {
    if (!phase) return;
    const [target, level, x, y] = args;
    const dom = args.length === 7;
    const [format, type, src, start = 0] = args.slice(dom ? 4 : 6);
    const [w, h] = dom ? [src.width, src.height] : args.slice(4, 6);
    const bytes = w * h * channels.get(format) * sizes.get(type);
    check(target === gl.TEXTURE_2D && Number.isFinite(bytes), "Unexpected texture format " + [target, format, type]);
    const handle = bindings.get(unit);
    if (!handles.has(handle)) scan();
    const name = handles.get(handle) ?? arrays.get(src) ?? "unknown-" + w + "x" + h;
    // Only compare whole tightly packed images. Do not mistake a shared backing
    // array with pixelStore skips, a DOM source or a city-map patch for a full image.
    const full = x === 0 && y === 0 && start === 0 && ArrayBuffer.isView(src) && src.byteLength === bytes;
    if (!full && handle) history.delete(handle);
    const data = full ? new Uint8Array(src.buffer, src.byteOffset, bytes) : null;
    record("texture", name, handle, level, bytes, data, full);
  });
  const state = () => {
    const trees = g.scene.getObjectByName("trees");
    let enabled = 0;
    for (let i = 0; i < trees.instanceCount; i++) if (trees.getVisibleAt(i)) enabled++;
    return { pos: g.focus.toArray(), cam: g.camera.position.toArray(), trees: trees.instanceCount, enabled,
      cards: g.scene.getObjectByName("far trees").geometry.instanceCount, calls: info.calls, triangles: info.triangles };
  };
  const home = { x: g.focus.x, z: g.focus.z, heading: g.heading };
  let trips = 0;
  g.on("teleport", () => { trips++; });
  const next = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
  await next();
  async function capture(label, frames, act) {
    const start = state();
    const p = phase = result.phases[label] = { start, frames, buffer: 0, bufferBytes: 0, texture: 0,
      textureBytes: 0, threeTextures: 0, contacts: 0, renders: 0, farRanges: [], totals: {}, rows: {} };
    act?.();
    for (let i = 0; i < frames; i++) {
      const b = p.buffer, t = p.texture, n = p.bufferBytes + p.textureBytes;
      await next();
      const key = [p.buffer - b, p.texture - t, p.bufferBytes + p.textureBytes - n].join("/");
      p.totals[key] = (p.totals[key] ?? 0) + 1;
      p.contacts += g.scene.getObjectByName("contacts").count;
    }
    phase = null;
    p.end = state();
    check(p.renders === frames, "Game frame count mismatch in " + label);
    check(!gl.isContextLost() && gl.getError() === gl.NO_ERROR, "WebGL failure in " + label);
    check(p.end.calls > 10 && p.end.triangles > 20000, "Missing draws in " + label);
    const patches = Object.entries(p.rows).filter(([k]) => k.endsWith("/uCity")).reduce((n, [, row]) => n + row.calls, 0);
    check(p.threeTextures <= p.texture && p.texture - p.threeTextures <= patches, "Texture count mismatch in " + label);
  }
  await capture("warm", 180);
  scan();
  await capture("idle", 90);
  // An otherwise untouched, unused far-tree slot. Write and restore it through
  // Three. Check the extra offset/range at GL and the independent upload callback.
  const far = g.scene.getObjectByName("far trees").geometry, attr = far.attributes.tree;
  const at = attr.array.length - 4, saved = attr.array[at], old = attr.onUploadCallback;
  check(far.instanceCount * 4 <= at, "No spare far-tree slot");
  let callbacks = 0;
  attr.onUploadCallback = function () { callbacks++; return old.call(this); };
  for (const [label, value] of [["control", saved + 1], ["restore", saved]]) {
    await capture(label, 1, () => {
      attr.array[at] = value;
      attr.addUpdateRange(at, 4);
      attr.needsUpdate = true;
    });
    const p = result.phases[label], row = p.rows["buffer/main/far trees.tree"];
    check(row?.calls === 1 && row.bytes === 16 && p.farRanges[0][0] === at * 4 && !row.same && !row.full,
      "Range control failed " + label);
  }
  attr.onUploadCallback = old;
  check(callbacks === 2, "Three upload callback mismatch");
  result.callbacks = callbacks;
  const key = type => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyW", key: "w", bubbles: true }));
  await capture("move", 150, () => key("keydown"));
  key("keyup");
  for (const label of ["return", "repeat"]) {
    await capture(label, 30, () => g.emit("teleport", { ...home }));
    check(Math.hypot(g.focus.x - home.x, g.focus.z - home.z) < 1, "Travel failed");
  }
  check(trips === 2, "Missing repeat teleport");
  return result;
}

export async function audit(browser, dist, out, names) {
  const host = "127.0.0.1", port = 4675, origin = "http://" + host + ":" + port;
  const base = "/cdmx-roam/", root = resolve(dist);
  const targets = names.length ? names.map(id => views.find(v => v.id === id)) : views;
  assert(targets.every(Boolean), "Unknown camera");
  mkdirSync(out, { recursive: true });
  const content = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
    ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".mp3": "audio/mpeg" };
  const server = createServer((req, res) => {
    const url = new URL(req.url, origin);
    const path = resolve(root, decodeURIComponent(url.pathname.slice(base.length)) || "index.html");
    try {
      assert(url.pathname.startsWith(base) && path.startsWith(root + sep));
      const body = readFileSync(path);
      res.writeHead(200, { "Content-Type": content[extname(path)] ?? "application/octet-stream" }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok, fail) => server.once("error", fail).listen(port, host, ok));
  try {
    for (const view of targets) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        locale: "es-MX", deviceScaleFactor: 2, serviceWorkers: "block" });
      const errors = [];
      try {
        await context.route("**/*", route => route.request().url().startsWith(origin + base) ? route.continue() : route.abort());
        await context.addInitScript(() => {
          let seed = 20261227;
          Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
        });
        const page = await context.newPage();
        page.on("pageerror", e => errors.push(e.message));
        page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
        page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
        const url = origin + base + "?q=medium&qa=1&time=" + (view.time ?? "noche") + "&at=" + view.at.join(",")
          + (view.cam ? "&cam=" + view.cam.join(",") : "");
        await page.goto(url, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => window.__town?.ready, null, { timeout: 90000 });
        const data = await page.evaluate(probe);
        assert(data.quality.mobile && data.quality.tier === "medium");
        assert.deepEqual(errors, []);
        writeFileSync(join(out, view.id + ".json"), JSON.stringify({ view, ...data }, null, 2));
        await page.screenshot({ path: join(out, view.id + ".jpg"), type: "jpeg", quality: 75, scale: "css" });
        const { start, end } = data.phases.move;
        const distance = Math.hypot(end.pos[0] - start.pos[0], end.pos[2] - start.pos[2]);
        console.log(view.id, "moved", distance.toFixed(2), "m", "idle", data.phases.idle.totals);
        assert(distance > .5, "Walker blocked in " + view.id);
      } catch (e) { console.error(view.id, errors); throw e; }
      finally { await context.close(); }
    }
  } finally { server.closeAllConnections(); server.close(); }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--mute-audio"] });
  try { await audit(browser, process.argv[2], process.argv[3], process.argv.slice(4)); }
  finally { await browser.close(); }
}
