// Exercise the actual mounted models with the two baked park tiles and dog routes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as THREE from "three";
import { createServer } from "vite";

const manifest = JSON.parse(gunzipSync(readFileSync("public/world/landmark_manifest.json.gz"))).landmarks;
const tilePaths = ["world/c_-1_3.bin", "world/c_-1_2.bin"];
const server = await createServer({
  configFile: false, cacheDir: ".cache/vite-test-28-park",
  define: { __ASSET_HASHES__: JSON.stringify(Object.fromEntries(tilePaths.map(path => [path, "test"]))) },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, logLevel: "error",
});
const { World } = await server.ssrLoadModule("/src/world/collide.ts");
const { readTile } = await server.ssrLoadModule("/src/world/terrain.ts");
const { parkDogs } = await server.ssrLoadModule("/src/v2/scenes/dogs.ts");
const { landmarks: roma } = await server.ssrLoadModule("/src/v2/landmarks/roma_condesa.ts");
const { landmarks: condesa } = await server.ssrLoadModule("/src/v2/landmarks/condesa_revolucion.ts");
await server.close();

const world = new World(), list = new Map();
const game = { scene: new THREE.Scene(), collider: world, chunks: { list }, time: "dia", on() {} };
globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
for (const cz of [3, 2]) {
  const tile = await readTile({ cx: -1, cz, size: 512 });
  world.add(tile);
  list.set("-1," + cz, tile);
}
globalThis.fetch = () => assert.fail("unexpected asset request");

function mount(id, pack, draws) {
  const row = manifest.find(m => m.id === id), { x, y, z } = row.world_pivot;
  const spec = (pack === "roma_condesa" ? roma : condesa).find(item => item.id === row.spec_id);
  assert.equal(spec.replaces ?? spec.id, id);
  const { group } = spec.build(THREE, { game });
  group.rotation.y = row.rotation_rad;
  group.position.set(x, y, z);
  world.addLandmarkSurfaces(group, pack, []);
  assert.equal(group.children.length, draws);
  let triangles = 0, bytes = 0;
  for (const mesh of group.children) {
    const { index, attributes } = mesh.geometry;
    assert.ok(!Array.isArray(mesh.material) && !mesh.material.map);
    assert.ok(attributes.position.array.every(Number.isFinite));
    assert.ok(index.array.every(i => i < attributes.position.count));
    triangles += index.count / 3;
    for (const attr of [index, ...Object.values(attributes)]) bytes += attr.array.byteLength;
  }
  console.log(id, { triangles, bytes, draws });
  return group;
}
const foro = mount("foro_lindbergh", "roma_condesa", 1);
const espana = mount("parque_espana_monumento", "condesa_revolucion", 1);
const plaza = mount("plaza_popocatepetl", "condesa_revolucion", 1);
const house = mount("casa_de_las_brujas", "roma_condesa", 2);

const near = (a, b) => assert.ok(Math.abs(a - b) < .001, `${a} ≠ ${b}`);
near(world.floor(foro.position.x, foro.position.z + 5.68, .15), .29);
near(world.floor(plaza.position.x, plaza.position.z + 7, .15), .32);
const path = espana.localToWorld(new THREE.Vector3(0, 0, 5.8));
near(world.floor(path.x, path.z, .15), .31);
near(house.children[1].getWorldPosition(new THREE.Vector3()).x, 759.39);

// The only part of the park draw outside the stage is a non-solid mosaic.
// Derive the south facade from the shipped building ring, including its yaw.
const tile = list.get("-1,3"), { bn, bh, bs, bv } = tile.data;
const pavilion = bs.indexOf(38603);
assert.ok(pavilion >= 0 && bn[pavilion] === 4);
const first = bn.slice(0, pavilion).reduce((a, b) => a + b, 0);
const corner = i => new THREE.Vector2(tile.x + bv[2*i] / 50, tile.z + bv[2*i+1] / 50);
const left = corner(first), edge = corner(first+3).sub(left), width = edge.length();
edge.normalize();
const { position, tone } = foro.children[0].geometry.attributes;
const stageBounds = new THREE.Box3(), muralBounds = new THREE.Box3();
for (let i = 0; i < position.count; i++) {
  const p = new THREE.Vector3().fromBufferAttribute(position, i);
  const stage = Math.hypot(p.x, p.z) < 16;
  p.applyMatrix4(foro.children[0].matrixWorld);
  if (stage) { stageBounds.expandByPoint(p); continue; }
  const offset = new THREE.Vector2(p.x, p.z).sub(left);
  assert.equal(tone.array[i*4+3], 3);
  assert.ok(edge.dot(offset) > 0 && edge.dot(offset) < width, "inside wall ends");
  assert.ok(edge.cross(offset) > .02 && edge.cross(offset) < .13, "in front of masonry");
  assert.ok(p.y > .15 && p.y < bh[pavilion]/10, "between paving and roof");
  muralBounds.expandByPoint(p);
}
assert.ok(!muralBounds.isEmpty(), "park mural present");
const ray = new THREE.Raycaster(new THREE.Vector3(-150, 1.8, 1640),
  new THREE.Vector3(Math.sin(3.4), 0, Math.cos(3.4)));
const hit = ray.intersectObject(foro)[0];
assert.ok(hit && hit.distance > 24 && hit.distance < 27, "arrival faces artwork");

// Both ranges share a draw. Facing north on arrival should not submit the
// stage behind the player, and the shadow camera must pick its own range.
const mesh = foro.children[0], geometry = mesh.geometry;
const camera = new THREE.PerspectiveCamera(68, 390/844, .25, 90000);
camera.position.set(-148.67, 1.65, 1643.68);
camera.lookAt(muralBounds.getCenter(new THREE.Vector3()));
camera.updateMatrixWorld();
mesh.onBeforeRender(null, null, camera);
const split = geometry.drawRange.start, mural = geometry.drawRange.count;
assert.ok(split > 0 && mural > 0 && mural < 300*3);
assert.equal(split + mural, geometry.index.count);
mesh.onAfterRender();
const light = new THREE.OrthographicCamera(-20, 20, 20, -20, .1, 80);
light.position.copy(foro.position).add(new THREE.Vector3(0, 20, -10));
light.lookAt(foro.position);
light.updateMatrixWorld();
mesh.onBeforeShadow(null, mesh, camera, light);
assert.deepEqual(geometry.drawRange, { start: 0, count: split });
mesh.onAfterShadow();
assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity });
console.log("PASS park sightline", { mural: mural / 3, stage: split / 3 });

const views = JSON.parse(readFileSync("src/core/viewpoints.json"));
const bounds = [stageBounds, muralBounds, new THREE.Box3().setFromObject(espana, true)];
let body;
const dogs = parkDogs(game, { count: 0, mesh: { maxInstanceCount: 300 }, put(id, x, y, z) {
  if (id === "canela" || id === "pinto") body = { id, x, z };
} });
for (const [id, arrival] of [["canela", { x: -150, z: 1640 }], ["pinto", views.parque_espana_monumento]]) {
  game.focus = arrival;
  assert.equal(world.resolve({ ...arrival }, .73, .15), false);
  let moved = 0, prev, clearance = Infinity;
  for (let i = 0; i < 410; i++) {
    body = undefined;
    dogs.draw(.05);
    assert.equal(body?.id, id);
    const { x, z } = body;
    assert.equal(world.resolve({ x, z }, .73, .15), false);
    near(world.floor(x, z, .15), .15);
    // Include purely decorative pieces which the collider cannot see.
    for (const box of bounds) {
      const dx = Math.max(box.min.x - x, 0, x - box.max.x), dz = Math.max(box.min.z - z, 0, z - box.max.z);
      clearance = Math.min(clearance, Math.hypot(dx, dz));
    }
    if (prev) moved += Math.hypot(x - prev.x, z - prev.z);
    prev = body;
  }
  assert.ok(moved > 12, "full circuit, including both stops");
  assert.ok(clearance > .73);
  console.log("PASS", id, "minimum distance to park model bounds (m)", clearance);
}
