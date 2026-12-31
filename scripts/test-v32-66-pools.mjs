// Compare real wall and detail batches before and after reusing hidden slots.
// Run with node scripts/test-v32-66-pools.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Matrix4, Scene } from "three";
import { createServer } from "vite";

const root = new URL("../", import.meta.url);
const layers = JSON.parse(readFileSync(new URL("public/facades/facades.json", root))).layers;
const tile = "world/c_0_0.bin";
globalThis.fetch = async url => {
  assert.equal(url, "/" + tile + "?v=test");
  return new Response(readFileSync(new URL("public/" + tile, root)));
};
const vite = await createServer({
  root: root.pathname, configFile: false, cacheDir: ".cache/test-v32-66-pools",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: "error",
  define: { __ASSET_HASHES__: JSON.stringify({ [tile]: "test" }) },
  // Skip texture baking. Keep the actual chunk callbacks, meshers and BatchedMesh.
  plugins: [{
    name: "no-facade-textures",
    load(id) {
      if (id.endsWith("/world/facade-material.ts")) return `
        import { MeshBasicMaterial } from "three";
        export const wallMaterial = () => new MeshBasicMaterial(), detailMaterial = wallMaterial;
        export const loadFacades = async () => ({ layers: ${JSON.stringify(layers)} });
      `;
    },
  }],
});

function compare(phone, desktop) {
  assert.equal(phone.instanceCount, desktop.instanceCount);
  assert(phone.instanceCount > 0);
  assert.equal(phone.castShadow, true);
  assert.equal(phone.receiveShadow, true);
  for (const key of ["sortObjects", "frustumCulled", "perObjectFrustumCulled"])
    assert.equal(phone[key], desktop[key]);
  assert.deepEqual(phone._instanceInfo, desktop._instanceInfo);
  assert.deepEqual(phone._geometryInfo, desktop._geometryInfo);
  for (let id = 0; id < phone.instanceCount; id++)
    assert.deepEqual(phone.getMatrixAt(id, new Matrix4()), desktop.getMatrixAt(id, new Matrix4()));
  const vertices = phone._maxVertexCount - phone.unusedVertexCount;
  const indices = phone._maxIndexCount - phone.unusedIndexCount;
  const a = phone.geometry, b = desktop.geometry;
  assert.deepEqual(a.index.array.subarray(0, indices), b.index.array.subarray(0, indices));
  assert.deepEqual(Object.keys(a.attributes), Object.keys(b.attributes));
  let saved = 0;
  for (const [name, ref] of Object.entries(b.attributes)) {
    const attr = a.attributes[name];
    const vector = name === "position" || name === "normal";
    assert.equal(attr.array.constructor, ref.array.constructor);
    assert.equal(attr.normalized, ref.normalized);
    assert.equal(attr.itemSize, vector ? 3 : ref.itemSize);
    if (vector) assert.equal(ref.itemSize, 4);
    // Compare the encoded integers, including negative normals, without a float conversion.
    for (let v = 0; v < vertices; v++) for (let c = 0; c < attr.itemSize; c++)
      assert.equal(attr.array[v * attr.itemSize + c], ref.array[v * ref.itemSize + c]);
    saved += ref.itemSize * ref.array.BYTES_PER_ELEMENT * attr.count - attr.array.byteLength;
    assert.deepEqual(attr.updateRanges.map(r => [r.start / attr.itemSize, r.count / attr.itemSize]),
      ref.updateRanges.map(r => [r.start / ref.itemSize, r.count / ref.itemSize]));
  }
  return saved;
}

try {
  const { readTile } = await vite.ssrLoadModule("/src/world/terrain.ts");
  const { createBuildings } = await vite.ssrLoadModule("/src/world/buildings.ts");
  const chunk = await readTile({ cx: 0, cz: 0, size: 512 });
  for (const tier of ["low", "medium", "high"]) {
    const variants = [];
    for (const mobile of [true, false]) {
      const scene = new Scene(), chunks = { onAdd: [], onRemove: [] };
      const camera = { position: { x: chunk.x, y: 3, z: chunk.z } };
      const system = await createBuildings({ quality: { tier, mobile }, scene, chunks, camera });
      const meshes = ["buildings", "building details"].map(name => scene.getObjectByName(name));
      variants.push(meshes);
      const first = [];
      for (let lap = 0; lap < 2; lap++) {
        for (const fn of chunks.onAdd) fn(chunk);
        for (let i = 0; i < 12; i++) system.update();
        for (const m of meshes) assert(m._instanceInfo.some(i => i.visible));
        if (lap === 0) {
          for (const m of meshes) first.push(m._instanceInfo.slice());
          for (const fn of chunks.onRemove) fn(chunk);
          for (const m of meshes) assert(m._instanceInfo.every(i => !i.visible));
        } else {
          for (const slots of first) assert(slots.some(i => i.visible), "no hidden instance reused");
        }
      }
    }
    const saved = variants[0].reduce((n, m, i) => n + compare(m, variants[1][i]), 0);
    assert(saved >= 1.5 * 1024 ** 2, `${tier}: saved only ${saved} bytes`);
    for (const mesh of variants.flat()) mesh.dispose();
    console.log(tier, saved, "bytes saved at the same vertex capacity");
  }
  console.log("PASS test-v32-66-pools");
} finally {
  await vite.close();
}
