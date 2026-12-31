// Exercise the streamed flora with real model geometry and controlled chunk contents.
// The scene callback runs after camera movement, before Three consumes update ranges.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Matrix4, OrthographicCamera, PerspectiveCamera, Scene, Texture, TextureLoader } from "three";
import { createServer } from "vite";

const vite = await createServer({
  cacheDir: ".cache/vite-07-hill", server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, logLevel: "error",
});
const { createFlora } = await vite.ssrLoadModule("/src/world/flora.ts").finally(() => vite.close());
globalThis.fetch = async url => new Response(readFileSync("public/" + url.split("?")[0].replace(/^\/cdmx-roam\//, "")));
globalThis.requestAnimationFrame = () => 0;
TextureLoader.prototype.loadAsync = async () => new Texture();

function tile(cz, offsets, lawn = false) {
  return {
    cx: 0, cz, x: 256, z: cz * 512 + 256,
    data: {
      pk: offsets.map(() => 0), pp: offsets.flatMap(z => [0, z * 50]),
      pr: offsets.map(() => 0), ps: offsets.map(() => 100), chm: [2],
      gp: [-2000, -2000, 2000, -2000, 2000, 2000, -2000, 2000],
      gi: lawn ? [0, 1, 2, 0, 2, 3] : [], gm: [3, 3, 3, 3],
    },
  };
}
const home = tile(0, [-12, -36], true), middle = tile(-1, [0]), tail = tile(-2, [0]), behind = tile(1, [-16]);
const scene = new Scene(), camera = new PerspectiveCamera(62, 16 / 9, .25, 90000);
const chunks = { list: new Map([["0,0", home], ["0,-1", middle]]), onAdd: [], onRemove: [] };
const renderer = { domElement: new EventTarget() };
const system = await createFlora({ camera, scene, chunks, renderer, graph: { edges: [] }, quality: { tier: "medium" } });
const trees = scene.getObjectByName("trees"), cover = scene.getObjectByName("cover"), grass = scene.getObjectByName("tufts");
const far = scene.getObjectByName("far trees").geometry, cards = far.attributes.tree;
const gpu = new Float32Array(cards.array.length);
function frame() {
  camera.updateMatrixWorld();
  system.update();
  scene.onBeforeRender({}, scene, camera);
  for (const { start, count } of cards.updateRanges) gpu.set(cards.array.subarray(start, start + count), start);
  const end = far.instanceCount * 4;
  assert.deepEqual(gpu.subarray(0, end), cards.array.subarray(0, end));
  const ranges = cards.updateRanges.slice();
  cards.clearUpdateRanges();
  return ranges;
}
function settle(z, y) {
  camera.position.set(256, y, z);
  frame(); frame(); frame(); // Trees, then cover, then grass.
}
function visibleTrees() {
  const positions = [];
  for (let i = 0; i < trees.instanceCount; i++) if (trees.getVisibleAt(i)) {
    positions.push(trees.getMatrixAt(i, new Matrix4()).elements[14]);
  }
  return positions.sort((a, b) => a - b);
}
settle(256, 2);
assert.deepEqual(visibleTrees(), [220, 244]);
assert.equal(trees.instanceCount, 2);
assert.ok(cover.instanceCount > 0 && cover.instanceCount < cover.maxInstanceCount);
assert.ok(grass.count > 0);
const grassVersion = grass.instanceMatrix.version;
const initial = cards.version;
assert.equal(far.instanceCount, 3);
assert.deepEqual(frame(), []);
for (const add of chunks.onAdd) add(behind);
assert.deepEqual(frame(), []);
assert.equal(cards.version, initial, "off-screen streaming keeps the visible prefix");
for (const add of chunks.onAdd) add(tail);
assert.deepEqual(frame(), [{ start: 12, count: 4 }]);
assert.equal(gpu[13], -768);
for (const remove of chunks.onRemove) remove(middle);
assert.deepEqual(frame(), [{ start: 8, count: 4 }]);
assert.equal(gpu[9], -768);
for (const remove of chunks.onRemove) remove(tail);
assert.deepEqual(frame(), []);
assert.equal(far.instanceCount, 2);

const light = new OrthographicCamera(-50, 50, 50, -50, 1, 500);
light.position.set(256, 150, 256); light.lookAt(256, 0, 240); light.updateMatrixWorld();
trees.onBeforeShadow({}, trees, camera, light, trees.geometry, trees.customDepthMaterial);
assert.equal(trees._multiDrawCount, 2);
camera.rotation.y = Math.PI;
frame();
trees.onBeforeRender({}, scene, camera, trees.geometry, trees.material);
assert.ok(trees._multiDrawCount < 2);
assert.deepEqual(visibleTrees(), [220, 244], "turns retain off-screen casters");
assert.equal(gpu[far.instanceCount * 4 - 3], 752);

settle(256, 92);
assert.deepEqual(visibleTrees(), []);
assert.equal(grass.count, 0);
assert.equal(grass.instanceMatrix.version, grassVersion, "empty grass must not upload a full buffer");
camera.rotation.y = 0;
settle(768, 2);
assert.deepEqual(visibleTrees(), [752]);
assert.equal(grass.count, 0);
assert.equal(grass.instanceMatrix.version, grassVersion);
settle(256, 2);
assert.deepEqual(visibleTrees(), [220, 244]);
assert.equal(trees.instanceCount, 2, "reuse hidden slots after travel");
assert.ok(grass.count > 0 && grass.instanceMatrix.version > grassVersion);
console.log("PASS flora streaming, turns, shadows, empty grass and travel");
