// node scripts/test-v32-73-skyline.mjs
// Replay real light models through the production loader, floor registration and
// Three's BatchedMesh. Compare the final buffers (including any growth copies)
// against the full-precision loader, independently of async completion order.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, Scene, Vector3 } from "three";
import { createServer } from "vite";

const dir = "public/landmarks/", { heroes } = JSON.parse(readFileSync(dir + "landmarks.json"));
assert.equal(heroes.length, 228);
globalThis.__ASSET_HASHES__ = Object.fromEntries(readdirSync(dir).map(name => ["landmarks/" + name, "test"]));
const vite = await createServer({
  configFile: false, cacheDir: ".cache/vite-73-skyline", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
const { createLandmarks, modelGeometry, loader } = await vite.ssrLoadModule("/src/world/landmarks.ts");
const { World, LIFT } = await vite.ssrLoadModule("/src/world/collide.ts").finally(() => vite.close());
loader.loadAsync = url => {
  assert.match(url, /^\/landmarks\/[\w.]+\.glb\?v=test$/);
  const data = readFileSync("public" + url.split("?")[0]);
  return loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
};

const scene = new Scene(), focus = new Vector3(-54, 0, 27);
const floors = [], toggles = new Map();
let disposed = 0, travel;
class Floors extends World {
  addLandmarkSurfaces(mesh, pack, contours, h) {
    const geo = mesh.geometry;
    assert(geo.attributes.position.array instanceof Float32Array);
    assert(geo.attributes.panel.array instanceof Float32Array);
    geo.addEventListener("dispose", () => disposed++);
    const toggle = h.hill ? super.addLandmarkSurfaces(mesh, pack, contours, h) : () => {};
    const layer = { h, visible: true, codes: geo.attributes.panel.array.slice() };
    floors.push(layer);
    toggles.set(h.id, layer);
    return visible => { layer.visible = visible; toggle(visible); };
  }
}
const collider = new Floors();
const game = {
  focus, scene, collider, quality: { tier: "medium", mobile: true, chunkRadius: 1050 },
  renderer: { info: { render: { calls: 50 } } }, on(event, f) { if (event === "teleport") travel = f; },
};
const packs = { entries: new Map(), selectedDetails: new Set(), active: new Set(), select: n => n };
const system = await createLandmarks(game, heroes, packs);
const [batch] = scene.children;
assert(batch.isBatchedMesh && batch.castShadow && batch.receiveShadow && !batch.sortObjects);
const bytes = () => [batch.geometry.index, ...Object.values(batch.geometry.attributes)]
  .reduce((sum, a) => sum + a.array.byteLength, 0);
const initial = bytes(), growth = [];
assert(31 * 700_000 + 4 * 1_500_000 - initial >= 4 * 1024 ** 2);
let previous = batch.geometry;
async function step() {
  system.update(.13);
  await new Promise(resolve => setImmediate(resolve));
  if (batch.geometry !== previous) {
    growth.push(bytes());
    previous = batch.geometry;
  }
}
for (const h of heroes) {
  if (toggles.has(h.id)) continue;
  focus.set(h.x, 0, h.z);
  travel();
  for (let i = 0; i < 40 && !toggles.has(h.id); i++) await step();
  assert(toggles.has(h.id), h.id);
}
await step();
assert.equal(batch.instanceCount, heroes.length);
assert.equal(disposed, heroes.length);
assert.equal(floors.length, heroes.length);
assert(growth.length <= 2);
const { attributes: a, index } = batch.geometry;
assert(index.array instanceof Uint32Array);
assert(a.normal.array instanceof Int16Array && a.normal.normalized);
assert(a.panel.array instanceof Int8Array && !a.panel.normalized);
assert(a.position.array instanceof Float32Array && !a.position.normalized);
assert(a.tone.array instanceof Uint8Array && a.tone.normalized);
const matrix = new Matrix4();
let vertices = 0, indices = 0, zero = 0, maxDegrees = 0, totalDegrees = 0, solid = 0, maxLengthError = 0;
const thresholds = [.5, .6, .7], crossings = [0, 0, 0];
for (const [slot, { h, codes }] of floors.entries()) {
  const id = batch.getGeometryIdAt(slot);
  const r = batch.getGeometryRangeAt(id);
  const expected = new Matrix4().makeRotationY(-h.heading * Math.PI / 180).setPosition(h.x, LIFT, h.z);
  batch.getMatrixAt(slot, matrix);
  assert.deepEqual(matrix.elements, expected.elements.map(Math.fround), h.id);
  const geo = await modelGeometry(`landmarks/${h.id}${h.lod1 ? ".lod1" : ""}.glb`);
  assert.equal(r.vertexStart, vertices);
  assert.equal(r.indexStart, indices);
  assert.equal(r.vertexCount, geo.attributes.position.count);
  assert.equal(r.indexCount, geo.index.count);
  for (const k of ["position", "tone"]) {
    assert.deepEqual(a[k].array.subarray(vertices * 3, (vertices + r.vertexCount) * 3), geo.attributes[k].array, h.id);
  }
  for (let i = 0; i < r.indexCount; i++) {
    const local = geo.index.getX(i);
    assert(local < r.vertexCount && index.getX(indices + i) === vertices + local, h.id);
  }
  const source = geo.attributes.normal;
  assert(source.array instanceof Float32Array && !source.normalized);
  for (let i = 0; i < r.vertexCount; i++) {
    const x = source.getX(i), y = source.getY(i), z = source.getZ(i);
    const j = vertices + i;
    const code = a.panel.getX(j);
    if (code === -128) solid++;
    assert.equal(code === -128 ? Math.fround(-1.3) : code, codes[i], h.id);
    const u = Math.fround(a.normal.getX(j)), v = Math.fround(a.normal.getY(j)), w = Math.fround(a.normal.getZ(j));
    const length = Math.hypot(x, y, z);
    if (length === 0) {
      assert(u === 0 && v === 0 && w === 0);
      zero++;
      continue;
    }
    // A few primitives already use normalized signed shorts in the source.
    maxLengthError = Math.max(maxLengthError, Math.abs(length - 1));
    assert(Math.abs(length - 1) < 3e-5, h.id);
    const up = Math.abs(y) / length, packedUp = Math.abs(v) / Math.hypot(u, v, w);
    for (const [k, t] of thresholds.entries()) if ((up < t) !== (packedUp < t)) crossings[k]++;
    const degrees = Math.atan2(Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u), x * u + y * v + z * w) * 180 / Math.PI;
    assert(degrees < .0016, h.id);
    maxDegrees = Math.max(maxDegrees, degrees);
    totalDegrees += degrees;
  }
  vertices += r.vertexCount;
  indices += r.indexCount;
  geo.dispose();
}
assert.equal(vertices + batch.unusedVertexCount, a.position.count);
assert.equal(indices + batch.unusedIndexCount, index.count);
assert.deepEqual([vertices, indices], [1291643, 2216031]);
assert(solid > 0);

// The summit must stay walkable while far away, near, and after a detail eviction.
const hill = heroes.find(h => h.hill);
const arrival = JSON.parse(readFileSync("src/core/viewpoints.json"))[hill.id];
const summit = () => assert(Math.abs(collider.floor(arrival.x, arrival.z, .15) - 42.6) < .6);
const light = toggles.get(hill.id);
summit();
focus.set(arrival.x, 0, arrival.z);
packs.selectedDetails.add(hill.id);
await step();
const sharp = scene.children.find(o => o !== batch);
assert(sharp.geometry.attributes.normal.array instanceof Float32Array);
assert(sharp.geometry.attributes.panel.array instanceof Float32Array);
assert(!light.visible && !batch.getVisibleAt(floors.indexOf(light)));
summit();
packs.selectedDetails.clear();
await step();
assert(!sharp.parent && light.visible && batch.getVisibleAt(floors.indexOf(light)));
assert.equal(disposed, heroes.length + 1);
summit();
batch.dispose();
batch.material.dispose();

// Absent and zero normals stay zero. Three normalizes custom directions before packing.
loader.loadAsync = async url => {
  const geo = new BufferGeometry().setIndex([0, 1, 2, 1, 3, 2]);
  geo.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  // The last direction comes from the curved rim below the Ángel's railing.
  if (url.includes(heroes[1].id)) geo.setAttribute("normal", new Float32BufferAttribute([
    0, 0, 0, -2, 0, 0, 0, 3, 0, 4815 / 8192, 0, -6627 / 8192,
  ], 3));
  return { scene: new Scene().add(new Mesh(geo)) };
};
const custom = new Scene();
await createLandmarks({ ...game, scene: custom, collider: null }, heroes.slice(0, 2), packs);
const [tiny] = custom.children;
assert.equal(tiny.instanceCount, 2);
const components = [...tiny.geometry.attributes.normal.array.subarray(0, 24)].filter(Boolean);
assert.deepEqual(components.slice(0, 2), [-32767, 32767]);
assert.equal(components.length, 4);
assert.equal(components[2] * 6627, -components[3] * 4815);
assert(tiny.geometry.attributes.panel.array.subarray(0, 8).every(x => x === 0));
tiny.dispose();
tiny.material.dispose();
console.log("PASS skyline", { initial, growth, vertices, indices, zero, solid, maxLengthError, crossings, maxDegrees, meanDegrees: totalDegrees / (vertices - zero) });
