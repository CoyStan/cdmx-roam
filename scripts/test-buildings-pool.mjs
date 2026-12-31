// Verifies that buildings.ts Pool reclaims removed slots instead of leaking GPU
// buffer space or throwing "THREE.BatchedMesh: Maximum item count reached."
import assert from "node:assert/strict";
import { BufferAttribute, BufferGeometry, MeshBasicMaterial } from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.matchMedia = () => ({ matches: false });

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

function blockGeo(vCount, iCount) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(vCount * 3), 3));
  g.setIndex(new Uint32Array(iCount));
  return g;
}

try {
  const { Pool } = await vite.ssrLoadModule("/src/world/buildings.ts");
  const initV = 500_000, initI = 1_100_000, maxInst = 220;
  const pool = new Pool(initV, initI, maxInst, new MeshBasicMaterial(), 1.12);

  // Keep one persistent anchor block live across all 8 waves to verify optimize() preserves active IDs.
  const anchorGeo = blockGeo(300, 450);
  const anchor = pool.add(anchorGeo, 0, 0);
  anchorGeo.dispose();

  // 8 waves of 30 concurrent blocks (never > 31 live at once), growing 1.16x per wave
  // so previously freed slots cannot be reused in-place (1.16 > 1.12 slack).
  for (let wave = 0; wave < 8; wave++) {
    const vCount = Math.round(400 * (1.16 ** wave));
    const iCount = Math.round(600 * (1.16 ** wave));
    const live = [];
    for (let b = 0; b < 30; b++) {
      const geo = blockGeo(vCount, iCount);
      live.push(pool.add(geo, b * 10, wave * 10));
      geo.dispose();
    }
    for (const s of live) pool.remove(s);
  }
  pool.remove(anchor);

  // After compaction/reclamation, buffers should not have bloated past initial allocation
  // because peak live geometry in any wave was at most ~34k verts << 500k.
  assert.ok(pool.mesh.maxInstanceCount <= maxInst, `instance capacity should not grow for 31 live blocks (got ${pool.mesh.maxInstanceCount})`);
  assert.equal(pool.mesh._maxVertexCount, initV, `vertex buffer should stay at ${initV}, got ${pool.mesh._maxVertexCount}`);
  assert.equal(pool.mesh._maxIndexCount, initI, `index buffer should stay at ${initI}, got ${pool.mesh._maxIndexCount}`);
  pool.mesh.dispose();

  // Also verify genuine burst beyond initial maxInstanceCount grows cleanly instead of throwing
  const burst = new Pool(10_000, 20_000, 8, new MeshBasicMaterial(), 1.04);
  for (let k = 0; k < 12; k++) {
    const geo = blockGeo(50, 75);
    burst.add(geo, k, 0);
    geo.dispose();
  }
  assert.equal(burst.mesh.instanceCount, 12);
  burst.mesh.dispose();
  console.log("PASS test-buildings-pool");
} finally {
  await vite.close();
}
