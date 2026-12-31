// node scripts/test-v32-49-batchcpu.mjs [--webgl]
// Seeded draw-list replay. Use the unoptimised sphere test as an independent
// oracle, including the two Float32 roundings used for scenery bounds.
import assert from "node:assert/strict";
import {
  BoxGeometry, Euler, Frustum, Matrix4, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera,
  Quaternion, Scene, Sphere, Vector3, WebGLCoordinateSystem, WebGPUCoordinateSystem,
} from "three";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, cacheDir: ".cache/vite-49-batchcpu", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
const { SceneryBatch } = await vite.ssrLoadModule("/src/world/scenery-batch.ts").finally(() => vite.close());

let seed = 0x49beef;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const pick = n => Math.floor(random() * n);
const scene = new Scene(), camera = new PerspectiveCamera(62, 390 / 844, .25, 90000);
const light = new OrthographicCamera(-76, 76, 76, -76, 1, 1900);
const capacity = 227; // Includes sign bits, word boundaries and a partial last word.
const batch = new SceneryBatch(capacity, 70000, 10000, new MeshBasicMaterial());
const models = [], slots = [];
for (let i = 0; i < 73; i++) {
  const box = new BoxGeometry(.5 + random(), 1 + random() * 5, 2, 1 + i % 3);
  box.translate(random(), random() * 3, -random());
  const id = batch.addGeometry(box);
  models.push({ bounds: batch.getBoundingSphereAt(id, new Sphere()), ...batch.getGeometryRangeAt(id) });
  box.dispose();
}

const frustum = new Frustum(), clip = new Matrix4(), sphere = new Sphere();
function round(s) {
  s.center.set(Math.fround(s.center.x), Math.fround(s.center.y), Math.fround(s.center.z));
  s.radius = Math.fround(s.radius);
  return s;
}
const renderer = {};
let passes = 0, submitted = 0;
function draw(view) {
  view.updateMatrixWorld();
  batch.updateMatrixWorld();
  clip.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse).multiply(batch.matrixWorld);
  frustum.setFromProjectionMatrix(clip, view.coordinateSystem, view.reversedDepth);
  const ids = [], counts = [], starts = [];
  for (const [id, slot] of slots.entries()) {
    if (!slot?.enabled) continue;
    const model = models[slot.model];
    round(sphere.copy(model.bounds));
    if (!frustum.intersectsSphere(round(sphere.applyMatrix4(slot.matrix)))) continue;
    ids.push(id);
    counts.push(model.count);
    starts.push(model.start * batch.geometry.index.array.BYTES_PER_ELEMENT);
  }
  if (view === light) batch.onBeforeShadow(renderer, batch, camera, light, batch.geometry, batch.material);
  else batch.onBeforeRender(renderer, scene, camera, batch.geometry, batch.material);
  const n = batch._multiDrawCount;
  assert.equal(n, ids.length, `pass ${passes}`);
  assert.deepEqual([...batch._indirectTexture.image.data.subarray(0, n)], ids);
  assert.deepEqual([...batch._multiDrawCounts.subarray(0, n)], counts);
  assert.deepEqual([...batch._multiDrawStarts.subarray(0, n)], starts);
  for (const [id, slot] of slots.entries()) assert.equal(batch.getVisibleAt(id), !!slot?.enabled);
  submitted += n;
  passes++;
}
function add(model = pick(models.length)) {
  const id = batch.addInstance(model);
  assert(!slots[id]);
  slots[id] = { model, enabled: true, matrix: new Matrix4() };
  return id;
}
function remove(id) { batch.deleteInstance(id); slots[id] = null; }
function enable(id, value) { batch.setVisibleAt(id, value); slots[id].enabled = value; }
function change(id, model) { batch.setGeometryIdAt(id, model); slots[id].model = model; }
function place(id, matrix) {
  batch.setMatrixAt(id, matrix);
  slots[id].matrix.fromArray(Float32Array.from(matrix.elements));
}
function scatter(id, x = 0, z = 0) {
  place(id, new Matrix4().compose(
    new Vector3(x + random() * 180 - 90, random() * 20, z + random() * 180 - 90),
    new Quaternion().setFromEuler(new Euler(random(), random() * 6.28, random())),
    new Vector3(.001 + random(), random() * 2, random() * 3),
  ));
}
function visit(x, z) {
  camera.position.set(x, 2, z);
  light.position.set(x + 610, 1200, z + 485);
  light.lookAt(x, 0, z - 53);
}

visit(0, 0);
draw(camera);
for (let i = 0; i < capacity; i++) scatter(add());
draw(light); draw(camera); draw(camera); draw(light);
for (let id = 0; id < capacity; id++) enable(id, false);
draw(camera); draw(light);
const edges = [0, 31, 32, 63, 64, 127, 191, 226];
for (const id of edges) {
  change(id, 72);
  place(id, new Matrix4().makeTranslation(0, 0, -30));
}
draw(light); draw(camera); // Invisible edits must survive both passes.
for (const id of edges) enable(id, true);
draw(camera); draw(light); draw(camera);
assert.equal(batch._multiDrawCount, 8);

for (let frame = 0; frame < 180; frame++) {
  for (let i = 0; i < 12; i++) {
    const id = pick(capacity);
    if (!slots[id]) { add(); continue; }
    switch (pick(6)) {
      case 0: remove(id); break;
      case 1: enable(id, !slots[id].enabled); break;
      case 2: change(id, pick(models.length)); break;
      case 3: enable(id, true); break;
      default: scatter(id);
    }
  }
  if (frame % 3 === 0) camera.rotation.y = random() * 6.28;
  if (frame % 5 === 0) { camera.fov = 35 + random() * 70; camera.updateProjectionMatrix(); }
  if (frame % 7 === 0) { light.zoom = .6 + random(); light.updateProjectionMatrix(); }
  if (frame % 11 === 0) batch.rotation.y += .25;
  if (frame % 2 === 0) draw(light);
  draw(camera);
  if (frame % 4 === 0) draw(camera);
}

// Empty the pool, travel, then reuse every ID under different frusta.
for (const [id, slot] of slots.entries()) if (slot) remove(id);
draw(camera); draw(light);
batch.rotation.y = camera.rotation.y = 0;
visit(548, 8604);
for (let i = 0; i < capacity; i++) scatter(add(), 548, 8604);
draw(light); draw(camera);
draw(camera); draw(light); draw(camera);
visit(0, 0);
draw(light); draw(camera);
assert.equal(batch._multiDrawCount, 0);

// A sub-millimetre camera shift across the near plane must invalidate the view.
place(31, new Matrix4().makeScale(0, 0, 0).setPosition(0, 2, -.25));
camera.position.z = -1e-8;
draw(camera);
assert.equal(batch._multiDrawCount, 0);
camera.position.z = 1e-8;
draw(camera);
assert.equal(batch._multiDrawCount, 1);

// Identical clip matrix, different depth convention. A point just behind
// the WebGPU near plane is inside WebGL's [-1, 1] clip volume.
place(31, new Matrix4().makeScale(0, 0, 0).setPosition(0, 2, -.3));
draw(camera);
assert.equal(batch._multiDrawCount, 1);
camera.coordinateSystem = WebGPUCoordinateSystem;
draw(camera);
assert.equal(batch._multiDrawCount, 0);
camera.coordinateSystem = WebGLCoordinateSystem;
draw(camera);
camera._reversedDepth = true;
draw(camera);
assert.equal(batch._multiDrawCount, 0);
batch.material.dispose();
batch.dispose();
console.log(`PASS scenery, ${passes} exact draw lists, ${submitted} instances`);

// Optional real WebGL2 restore. Serve only the local modules via interception,
// without starting the game or a server. Draw and read back every frame.
if (process.argv.includes("--webgl")) {
  const { chromium } = await import("playwright");
  const { readFileSync } = await import("node:fs");
  const { transformWithOxc } = await import("vite");
  const { bench } = await import("./bench.mjs");
  const browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
  try {
    const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
    await page.addInitScript(bench);
    const origin = "http://127.0.0.1:4659";
    const source = readFileSync(new URL("../src/world/scenery-batch.ts", import.meta.url), "utf8");
    const files = new Map([
      ["/three.module.js", readFileSync(new URL(import.meta.resolve("three")))],
      ["/three.core.js", readFileSync(new URL("./three.core.js", import.meta.resolve("three")))],
      ["/batch.js", (await transformWithOxc(source, "scenery-batch.ts")).code],
    ]);
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/") return route.fulfill({
        contentType: "text/html", body: '<script type="importmap">{"imports":{"three":"/three.module.js"}}</script>',
      });
      const body = files.get(url.pathname);
      return body ? route.fulfill({ contentType: "text/javascript", body }) : route.abort();
    });
    await page.goto(origin);
    const result = await page.evaluate(async () => {
      const T = await import("three"), { SceneryBatch } = await import("/batch.js");
      const renderer = new T.WebGLRenderer(), scene = new T.Scene();
      const camera = new T.PerspectiveCamera(60, 1, .25, 100);
      renderer.setSize(64, 64);
      const batch = new SceneryBatch(64, 24, 36, new T.MeshBasicMaterial());
      batch.frustumCulled = false;
      const model = batch.addGeometry(new T.BoxGeometry());
      for (let i = 0; i < 64; i++) batch.setMatrixAt(batch.addInstance(model), new T.Matrix4().makeTranslation(i - 31, 0, -4));
      batch.setVisibleAt(32, false);
      scene.add(batch);
      const gl = renderer.getContext(), canvas = renderer.domElement;
      function render() {
        renderer.render(scene, camera);
        const rgba = new Uint8Array(64 * 64 * 4);
        gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        if (gl.getError() !== gl.NO_ERROR) throw Error("WebGL readback failed");
        return { ids: [...batch._indirectTexture.image.data.slice(0, batch._multiDrawCount)], rgba };
      }
      const before = render();
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error("Context restore timeout")), 10000);
        canvas.addEventListener("webglcontextlost", () => setTimeout(() => renderer.forceContextRestore(), 50), { once: true });
        canvas.addEventListener("webglcontextrestored", () => { clearTimeout(timeout); resolve(); }, { once: true });
        renderer.forceContextLoss();
      });
      const after = render();
      return {
        before: before.ids, after: after.ids, lit: before.rgba[(32 * 64 + 32) * 4],
        identical: before.rgba.every((v, i) => v === after.rgba[i]),
      };
    });
    assert(result.lit > 0 && result.identical);
    assert(result.before.includes(31) && !result.before.includes(32));
    assert.deepEqual(result.before, result.after);
    console.log("PASS WebGL2 context restore, identical pixels and instance IDs", result.after);
  } finally {
    await browser.close();
  }
}
