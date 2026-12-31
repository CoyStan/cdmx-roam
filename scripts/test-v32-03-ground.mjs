// Run with node scripts/test-v32-03-ground.mjs. No GL context or HTTP server.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";

const vite = await createServer({
  cacheDir: ".cache/v32-03-ground",
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
const { groundMesh, laneIndex } = await vite.ssrLoadModule("/src/world/ground-mesh.ts");
const { GROUND } = await vite.ssrLoadModule("/src/core/types.ts");
const { readTile } = await vite.ssrLoadModule("/src/world/terrain.ts");
const { loadGraph } = await vite.ssrLoadModule("/src/core/graph.ts");
await vite.close();

// Independently owned strips can extend across a chunk boundary. Put a crossing
// and a lane on opposite sides of x = 0, overlapping for 4 m in world space.
function strip(cx, material, halfWidth, reverse = false) {
  const x = (cx + .5) * 512, z = 256;
  const ends = cx < 0 ? [-4, 2] : [-2, 4];
  if (reverse) ends.reverse();
  const w = reverse ? -halfWidth : halfWidth;
  const points = [w, -w].flatMap(v => ends.flatMap(u => [(u - x) * 50, v * 50]));
  const data = {
    gp: Int16Array.from(points), gy: new Uint8Array(4).fill(2), gm: new Uint8Array(4).fill(material),
    gu: Uint16Array.of(0, 300, 0, 300), gv: Uint8Array.of(0, 0, 255, 255), gn: new Int8Array(8),
    gi: Uint16Array.of(0, 1, 2, 1, 3, 2),
  };
  const original = structuredClone(data);
  const mesh = groundMesh({ x, z, cx, cz: 0, data }, {}, []);
  assert.deepEqual(data, original, "collision inputs must stay unchanged");
  assert.deepEqual([...mesh.index], [...data.gi]);
  assert.deepEqual(mesh.parts, [0, 0, 6]);
  assert.equal(mesh.pos.length, 16);
  for (let i = 0; i < 4; i++) {
    assert.equal(mesh.pos[4 * i], data.gp[2 * i]);
    assert.equal(mesh.pos[4 * i + 2], data.gp[2 * i + 1]);
    assert.equal(mesh.pos[4 * i + 1], mesh.pos[1], "both sides must remain level");
    assert.equal(mesh.uvw[4 * i], data.gu[i], "keep stripe spacing");
  }
  return mesh.pos[1];
}
for (const reverse of [false, true]) {
  const zebra = strip(-1, GROUND.ZEBRA, 1.7, reverse);
  for (const m of [GROUND.WHITE, GROUND.DASH, GROUND.YELLOW]) {
    const lane = strip(0, m, .07, reverse);
    assert.equal(lane, 4, "lane height outside a crossing");
    assert.ok(zebra > lane && zebra < 30, "crossing above lane and below kerb");
  }
}

// Check the actual Reforma junction under the player, including where the two
// crossing directions meet. Paint is opaque over the whole strip, even in gaps.
globalThis.fetch = async url => new Response(await readFile("public/" + url.split("?")[0].replace(/^\/cdmx-roam\//, "")));
const chunk = await readTile({ cx: -1, cz: 0, size: 512 });
const graph = await loadGraph();
const { pos, aux, index, parts } = groundMesh(chunk, graph, laneIndex(graph).get("-1,0"));
function layers(x, z) {
  const paint = [];
  x = (x - chunk.x) * 50;
  z = (z - chunk.z) * 50;
  for (let t = parts[1]; t < parts[2]; t += 3) {
    const a = 4 * index[t], b = 4 * index[t + 1], c = 4 * index[t + 2];
    if (aux[a] !== GROUND.ZEBRA && aux[a] !== GROUND.YELLOW) continue;
    const side = (i, j) => (pos[j] - pos[i]) * (z - pos[i + 2]) - (pos[j + 2] - pos[i + 2]) * (x - pos[i]);
    if (side(a, b) < 0 && side(b, c) < 0 && side(c, a) < 0) paint.push([aux[a], pos[a + 1]]);
  }
  return paint.sort((a, b) => b[1] - a[1]);
}
for (const [x, z] of [[-54, 25.7], [-54, 26.22]]) {
  const paint = layers(x, z);
  assert.deepEqual(paint.map(p => p[0]), [GROUND.ZEBRA, GROUND.YELLOW]);
  assert.ok(paint[0][1] > paint[1][1], "crossing wins in either draw order");
}
const junction = layers(-59.2, 28.6).filter(p => p[0] === GROUND.ZEBRA);
assert.equal(junction.length, 2);
assert.ok(junction[0][1] > junction[1][1], "perpendicular crossings must not fight");
assert.deepEqual(layers(-64, 30.73), [[GROUND.YELLOW, 4]], "yellow resumes past crossing");
console.log("PASS crossing depth, chunk boundary, strip direction, Reforma junction and exits");
