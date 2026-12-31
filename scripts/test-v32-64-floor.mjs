// Run with node scripts/test-v32-64-floor.mjs. All packs come from this checkout.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BoxGeometry, Group, Mesh } from "three";
import { createServer } from "vite";

const tiles = [[-1, 0], [0, 0], [-3, 1], [5, -2]];
const files = ["landmarks/fields.bin", ...tiles.map(([i, j]) => `world/c_${i}_${j}.bin`)];
const vite = await createServer({
  configFile: false, cacheDir: ".cache/test-v32-64-floor", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  define: { __ASSET_HASHES__: JSON.stringify(Object.fromEntries(files.map(f => [f, "test"]))) },
});
const { GroundHeight, heightIndex, roadMask } = await vite.ssrLoadModule("/src/world/ground-height.ts");
const { World } = await vite.ssrLoadModule("/src/world/collide.ts");
const { readTile } = await vite.ssrLoadModule("/src/world/terrain.ts");
await vite.close();
globalThis.fetch = async path => new Response(readFileSync("public" + path.split("?")[0]));

// Reference with no height pruning, scanning the original indexed cell.
function sample(c, x, z) {
  const { offsets, triangles } = c.terrain.heights, { gp, gi, gy } = c.data;
  x = (x - c.x) * 50; z = (z - c.z) * 50;
  const cell = v => Math.max(0, Math.min(31, Math.floor((v + 12800) * (1 / 800))));
  const k = cell(z) * 32 + cell(x);
  let best = -Infinity;
  for (let i = offsets[k]; i < offsets[k + 1]; i++) {
    const t = triangles[i], a = gi[t], b = gi[t + 1], d = gi[t + 2];
    const ax = gp[2 * a], az = gp[2 * a + 1];
    const bx = gp[2 * b] - ax, bz = gp[2 * b + 1] - az, dx = gp[2 * d] - ax, dz = gp[2 * d + 1] - az;
    const det = bx * dz - bz * dx;
    if (!det) continue;
    const u = ((x - ax) * dz - (z - az) * dx) * (1 / det);
    const v = (bx * (z - az) - bz * (x - ax)) * (1 / det);
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1.00000001)
      best = Math.max(best, gy[a] + u * (gy[b] - gy[a]) + v * (gy[d] - gy[a]));
  }
  return best === -Infinity ? .15 : best * .01;
}

const world = new World();
let samples = 0;
const at = GroundHeight.prototype.at;
GroundHeight.prototype.at = function (x, z) { samples++; return at.call(this, x, z); };
for (const [cx, cz] of tiles) {
  const c = await readTile({ cx, cz, size: 512 });
  c.terrain = { heights: heightIndex(c), roads: roadMask(c.data) };
  world.add(c);
  // Include vertices, boundaries, wheel-sized offsets and both sides of x=0.
  function check(x, z) {
    const expected = sample(c, x, z), before = samples;
    for (const y of [.2, expected, expected + 1.5, 100]) assert.equal(world.floor(x, z, y), expected);
    assert.ok(samples - before <= 1, "one ground query for repeated contacts");
    const i = Math.floor((z - cz * 512) * 2) * 1024 + Math.floor((x - cx * 512) * 2);
    assert.equal(world.onRoad(x, z), !!(c.terrain.roads[i >> 3] & (1 << (i & 7))));
  }
  for (let i = 0; i < 1024; i++)
    check(cx * 512 + i % 32 * 16 + (i % 2 ? .75 : 0), cz * 512 + (i >> 5) * 16);
  for (let i = 0; i < c.data.gp.length; i += 34) {
    const x = c.x + c.data.gp[i] / 50, z = c.z + c.data.gp[i + 1] / 50;
    if (Math.floor(x / 512) === cx && Math.floor(z / 512) === cz) check(x, z);
  }
  check(cx * 512 + 512 - 1e-9, c.z);
  c.terrain = undefined;
  world.remove(c);
  assert.equal(world.floor(cx * 512 + 512 - 1e-9, c.z, .2), .15);
}
console.log("PASS indexed ground and road contacts across four real tiles", { samples });

// Reverse insertion tests the flat before a slope whose edge extrapolates a
// fraction above it. Also include a degenerate high face and a building wall.
function tile(height) {
  return { cx: 0, cz: 0, x: 256, z: 256, data: {
    gp: Int16Array.of(100, 100, 600, 100, 100, 600, 0, 0, 700, 0, 0, 700, 50, 100),
    gy: Uint8Array.of(height, 0, height, height, height, height, 255),
    gm: new Uint8Array(7), gi: Uint16Array.of(0, 1, 2, 3, 4, 5, 6, 6, 6),
    bv: Int16Array.of(0, 0, 0, 500, 500, 500, 500, 0), bn: [4], be: [1, 1, 1, 1], bb: [0, 0, 0, 0], bh: [30],
  } };
}
for (const h of [25, 50]) {
  const c = tile(h);
  assert.equal(world.floor(258, 259, .2), .15);
  assert.equal(world.sweep(255, 259, 257, 259, 1), 1);
  world.add(c);
  assert.equal(world.sweep(255, 259, 257, 259, 1), .5);
  assert.ok(world.floor(258 - 5e-8, 259, .2) > h * .01);
  assert.equal(world.floor(258, 259, .2), h * .01);
  assert.equal(world.onRoad(258, 259), true);
  // A column east and 4096 rows north would collide in an unchecked key.
  for (const [x, z] of [[NaN, 259], [Infinity, 259], [-Infinity, 259], [258 + 512, 259 - 4096 * 512]]) {
    assert.equal(world.floor(x, z, .2), .15);
    assert.equal(world.onRoad(x, z), false);
  }
  assert.equal(world.floor(258, 259, .2), h * .01);
  world.remove(c);
  assert.equal(world.floor(258, 259, .2), .15);
  assert.equal(world.onRoad(258, 259), false);
}

// A bridge can be walked under and on. Swapping the active layer must
// affect even the next probe at exactly the same feet position.
function platform(y) {
  const mesh = new Mesh(new BoxGeometry(4, .25, 4));
  mesh.position.set(12, y - .125, 12);
  return world.addLandmarkSurfaces(mesh, "", []);
}
const floor = y => world.floor(12, 12, y);
assert.equal(floor(.2), .15);
const tread = platform(.75);
assert.equal(floor(.2), .75);
const bridge = platform(2.25);
for (const y of [2, .2, 2.25, 1.999999999, NaN, 500]) assert.equal(floor(y), y < 2 ? .75 : 2.25);
bridge(false);
assert.equal(floor(2), .75);
tread(false);
assert.equal(floor(.2), .15);
bridge(true);
assert.equal(floor(2), 2.25);
bridge(false);

// Exercise legacy field sampling in a single camera cell. A replaced
// neighbour must not hide the first sample that reaches an active field.
globalThis.fetch = async () => new Response(Uint8Array.of(3, 3));
const hero = x => ({ field: { x, z: 10, w: 1, h: 1, scale: 1, at: 0 } });
const near = hero(10), hill = { ...hero(15), hill: true };
await world.load([near, hill]);
world.addLandmarkWalls([[[30, 30, 31, 30, 31, 31, 30, 31]]], near);
const ray = () => world.sweep(10, 10.5, 20, 10.5, 1);
const relief = y => world.floor(15.5, 10.5, y);
const hit = ray();
assert.ok(hit > .5 && hit < .6);
assert.equal(relief(.2), .15);
assert.equal(relief(500), 3.13);
assert.equal(relief(100), .15);
const light = world.addLandmarkSurfaces(new Group(), "", [], hill);
const detailed = world.addLandmarkSurfaces(new Group(), "", [], hill);
light(false);
assert.equal(ray(), 1);
assert.equal(relief(500), .15);
detailed(false);
assert.equal(ray(), hit);
assert.equal(relief(500), 3.13);
console.log("PASS tile reload, slope tolerance, walls, bridge, planting, camera and layer swaps");
