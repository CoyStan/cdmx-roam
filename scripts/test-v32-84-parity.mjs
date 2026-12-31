// Replay packed blocks through Three's partial uploads without a GPU.
// Run with node scripts/test-v32-84-parity.mjs from the repository root.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MeshBasicMaterial, Scene } from "three";
import { WebGLAttributes } from "three/src/renderers/webgl/WebGLAttributes.js";
import { createServer } from "vite";

const tile = "world/c_0_0.bin";
const layers = JSON.parse(readFileSync("public/facades/facades.json")).layers;
const vite = await createServer({
  configFile: false, cacheDir: ".cache/test-v32-84-parity", logLevel: "error",
  server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
  define: { __ASSET_HASHES__: JSON.stringify({ [tile]: "local" }) },
  plugins: [{
    name: "skip-textures",
    load(id) {
      if (id.endsWith("/world/facade-material.ts")) return `
        import { MeshBasicMaterial } from "three";
        export const wallMaterial = () => new MeshBasicMaterial(), detailMaterial = wallMaterial;
        export const loadFacades = async () => ({ layers: ${JSON.stringify(layers)} });
      `;
    },
  }],
});
const [{ readTile }, { createBuildings, Pool }] = await Promise.all([
  vite.ssrLoadModule("/src/world/terrain.ts"),
  vite.ssrLoadModule("/src/world/buildings.ts"),
]).finally(() => vite.close());
globalThis.fetch = async url => {
  assert.equal(url, "/" + tile + "?v=local");
  return new Response(readFileSync("public/" + tile));
};
const c = await readTile({ cx: 0, cz: 0, size: 512 });
const walls = [], details = [], scene = new Scene(), chunks = { onAdd: [], onRemove: [] };
// The meshers reuse their scratch arrays on the very next call.
const add = Pool.prototype.add;
Pool.prototype.add = function (g, x, z) {
  (g.hasAttribute("aWall") ? walls : details).push(g.clone());
  return add.call(this, g, x, z);
};
try {
  const camera = { position: { x: c.x, y: 3, z: c.z } };
  const system = await createBuildings({ scene, chunks, camera, quality: { tier: "low", mobile: true } });
  for (const fn of chunks.onAdd) fn(c);
  for (let i = 0; i < 10; i++) system.update();
} finally {
  Pool.prototype.add = add;
  for (const m of scene.children) m.dispose();
}

for (const blocks of [walls, details]) {
  const vertices = g => g.attributes.position.count;
  blocks.sort((a, b) => vertices(a) - vertices(b));
  const big = blocks.at(-1), mid = blocks.find(g => vertices(g) < vertices(big) && g.index.count < big.index.count &&
    vertices(g) > vertices(blocks[0]) && g.index.count > blocks[0].index.count);
  assert(mid, "need three different block sizes");
  const pool = new Pool(3 * vertices(big), 3 * big.index.count, 3, new MeshBasicMaterial(), 1);
  const mesh = pool.mesh;
  const partial = new Set();
  let bound;
  const uploads = WebGLAttributes({
    createBuffer: () => ({}), bindBuffer: (_, buffer) => { bound = buffer; },
    bufferData: (_, data) => { bound.copy = data.slice(); },
    bufferSubData(_, offset, data, start, count) {
      assert.equal(offset, start * data.BYTES_PER_ELEMENT);
      if (offset) partial.add(data);
      bound.copy.set(data.subarray(start, start + count), offset / data.BYTES_PER_ELEMENT);
    },
  });
  function check(slot, block) {
    const { vertexStart, indexStart, indexCount } = mesh.getGeometryRangeAt(slot.geo);
    for (const name of ["position", "normal"]) {
      const a = mesh.geometry.attributes[name];
      assert.equal(a.itemSize, 3);
      uploads.update(a, 34962);
      const data = uploads.get(a).buffer.copy;
      const start = vertexStart * 3;
      assert.deepEqual(data.subarray(start, start + vertices(block) * 3), block.attributes[name].array);
      assert(data.subarray(start + vertices(block) * 3, start + slot.verts * 3).every(v => v === 0));
    }
    const index = mesh.geometry.index;
    uploads.update(index, 34963);
    const indices = uploads.get(index).buffer.copy;
    assert.equal(indexCount, block.index.count);
    for (let i = 0; i < indexCount; i++) assert.equal(indices[indexStart + i], vertexStart + block.index.array[i]);
    return vertexStart;
  }
  const first = pool.add(big, 0, 0);
  check(first, big);
  const hole = pool.add(mid, 1, 0), tail = pool.add(big, 2, 0);
  const before = check(tail, big);
  check(hole, mid);
  pool.remove(hole);
  const small = pool.add(blocks[0], 3, 0);
  assert.equal(small.geo, hole.geo);
  check(small, blocks[0]);
  assert.equal(partial.size, 3, "position, normal and index must all upload at a nonzero offset");
  pool.remove(small);
  const last = pool.add(big, 4, 0); // Force reclamation and move the live tail.
  assert.equal(check(tail, big), before - vertices(mid));
  check(first, big);
  check(last, big);
  mesh.dispose();
}
console.log("PASS mobile wall and detail uploads after slot replacement and compaction");
