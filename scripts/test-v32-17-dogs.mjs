// Replay the street renderer's actual transforms over both baked park tiles.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Scene, Matrix4, Vector3 } from "three";
import { createServer } from "vite";

const views = JSON.parse(readFileSync("src/core/viewpoints.json"));
const mexico = { x: -150, z: 1640 }, espana = views.parque_espana_monumento;
const files = ["world/c_-1_3.bin", "world/c_-1_2.bin"];
const server = await createServer({
  configFile: false, cacheDir: ".cache/vite-test-17-dogs",
  define: { __ASSET_HASHES__: JSON.stringify(Object.fromEntries(files.map(path => [path, "test"]))) },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, logLevel: "error",
});
const { dogModels, parkDogs } = await server.ssrLoadModule("/src/v2/scenes/dogs.ts");
const { World } = await server.ssrLoadModule("/src/world/collide.ts");
const { ArrivalSpace } = await server.ssrLoadModule("/src/world/arrival-space.ts");
const { readTile } = await server.ssrLoadModule("/src/world/terrain.ts");
await server.close();

const collider = new World(), list = new Map(), models = new Map();
globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
for (const cz of [3, 2]) {
  const tile = await readTile({ cx: -1, cz, size: 512 });
  collider.add(tile);
  list.set("-1," + cz, tile);
}
globalThis.fetch = () => assert.fail("unexpected asset request");
dogModels(models);
const triangles = id => models.get(id).idx.length / 3;
const matrix = new Matrix4(), turn = new Matrix4(), vertex = new Vector3();
function pose(p) {
  return matrix.makeRotationY(p.yaw).multiply(turn.makeRotationX(p.pitch))
    .multiply(turn.makeRotationZ(p.roll)).multiply(turn.makeScale(p.w, p.h, p.d)).setPosition(p.x, p.y, p.z);
}
function lowest(piece) {
  const pos = models.get(piece.id).pos, m = pose(piece);
  let y = Infinity;
  for (let i = 0; i < pos.length; i += 3) y = Math.min(y, vertex.fromArray(pos, i).applyMatrix4(m).y);
  return y;
}
const placements = [], contacts = [], batch = {
  count: 0, mesh: { maxInstanceCount: 300 },
  put(id, x, y, z, yaw, w, h, d, pitch = 0, roll = 0) {
    assert.ok(models.has(id) && [x, y, z, yaw, w, h, d, pitch, roll].every(Number.isFinite));
    placements.push({ id, x, y, z, yaw, w, h, d, pitch, roll });
  },
};
let teleport, queries = 0;
const g = {
  scene: new Scene(), focus: { x: 0, z: 0 }, time: "dia", walkers: [], chunks: { list },
  arrivals: new ArrivalSpace([mexico, ...Object.values(views)], [], new Map(), []),
  collider: { floor(...args) { queries++; return collider.floor(...args); } },
  on(event, fn) { if (event === "teleport") teleport = fn; },
};
const dogs = parkDogs(g, batch);
function frame(dt = .05) {
  placements.length = contacts.length = queries = 0;
  dogs.draw(dt);
  dogs.contacts((...args) => contacts.push(args));
  if (placements.length) {
    assert.equal(placements.length, 17);
    assert.equal(contacts.length, 2);
    assert.equal(queries, 5);
    assert.equal(g.scene.children[0].visible, true);
  } else {
    assert.equal(contacts.length, 0);
    assert.ok(!g.scene.children[0]?.visible);
  }
  return placements[0];
}
assert.equal(frame(), undefined);
assert.equal(queries, 0);
assert.equal(g.scene.children.length, 0);

for (const [id, arrival, key] of [["canela", mexico, "-1,3"], ["pinto", espana, "-1,2"]]) {
  const tile = list.get(key), { pk, pp } = tile.data;
  g.focus = arrival;
  g.arrivals.land(arrival);
  const first = frame();
  assert.equal(first.id, id);
  assert.equal(dogs.moved(), true);
  assert.equal(dogs.moved(), false);
  const count = placements.reduce((n, p) => n + triangles(p.id), 0);
  const firstPose = placements.slice();
  teleport();
  assert.equal(g.scene.children[0].visible, false);
  assert.equal(dogs.moved(), true);
  frame();
  assert.deepEqual(placements, firstPose);
  for (const time of ["dia", "atardecer", "noche"]) {
    teleport();
    g.time = time;
    let last, previous, moved = 0, sniffed = 0, idle = 0, swings = 0;
    for (let i = 0; i < 660; i++) {
      const body = frame();
      assert.equal(body?.id, id);
      const { x, z } = body;
      assert.equal(collider.onRoad(x, z), false);
      assert.equal(collider.resolve({ x, z }, .73, .15), false);
      assert.equal(g.arrivals.reserved(x, z, .72), false);
      for (let j = 0; j < pk.length; j++) {
        const dx = tile.x + pp[j * 2] / 50 - x, dz = tile.z + pp[j * 2 + 1] / 50 - z;
        assert.ok(dx * dx + dz * dz > (pk[j] < 20 ? 1.15 : 2) ** 2, "tree or furniture");
      }
      // Both asphalt (0) and water (.08) are below the park paving.
      for (let j = 0; j < 8; j++) {
        const angle = j * Math.PI / 4;
        assert.equal(collider.floor(x + .73 * Math.sin(angle), z + .73 * Math.cos(angle), .15), .15);
      }
      const head = placements[1], feet = placements.filter(p => p.id === "paw");
      assert.ok(lowest(head) >= .15, "muzzle above ground during sniff");
      assert.equal(feet.length, 4);
      let grounded = 0;
      for (const [j, foot] of feet.entries()) {
        const floor = collider.floor(foot.x, foot.z, .15);
        assert.equal(floor, .15);
        assert.equal(lowest(foot), foot.y);
        const end = vertex.set(0, -1, 0).applyMatrix4(pose(placements[6 + 3 * j]));
        assert.ok(Math.hypot(end.x - foot.x, end.z - foot.z, end.y - foot.y - .046 * foot.h) < 1e-6, "ankle joined");
        assert.ok(foot.y >= floor && foot.y <= floor + .09);
        if (foot.y === floor) {
          grounded++;
          if (previous?.[j].y === floor) assert.ok(Math.hypot(previous[j].x - foot.x, previous[j].z - foot.z) < 1e-6);
        } else swings++;
      }
      assert.ok(grounded >= 2);
      previous = feet;
      if (last) {
        const delta = Math.hypot(last.x - x, last.z - z);
        assert.ok(delta < .09, "continuous route");
        moved += delta;
        if (!delta && head.pitch > 1) sniffed++;
        if (!delta && head.pitch < .1) idle++;
      }
      last = body;
    }
    assert.ok(moved > 10 && sniffed > 12 && idle > 12 && swings > 100);
    console.log("PASS", id, time, { frames: 660, triangles: count, slots: 17, floorQueries: 5 });
  }
  g.time = "dia";
  teleport();
  const { x, z, yaw } = frame();
  g.walkers = [{ on: true, x: x + 1.3 * Math.sin(yaw) + .54 * Math.cos(yaw), z: z + 1.3 * Math.cos(yaw) - .54 * Math.sin(yaw) }];
  for (let i = 0; i < 20; i++) frame();
  const stopped = placements[0];
  assert.ok(placements[1].pitch < -.1 && placements[1].yaw > stopped.yaw + .12);
  assert.deepEqual(frame().x, stopped.x);
  g.walkers = [];
  for (let i = 0; i < 10; i++) frame();
  assert.notEqual(placements[0].x, stopped.x);
  list.delete(key);
  assert.equal(frame(), undefined);
  list.set(key, tile);
  batch.count = 284;
  assert.equal(frame(), undefined);
  batch.count = 283;
  assert.deepEqual(frame(), first);
  batch.count = 0;
  g.arrivals.land(first);
  teleport();
  assert.equal(frame(), undefined);
  g.arrivals.land(arrival);
  g.focus = { x: 0, z: 0 };
  assert.equal(frame(), undefined);
  assert.equal(queries, 0);
}
assert.equal(g.scene.children.length, 1);
console.log("PASS walker reaction, batch capacity, arrival, teleport and range cleanup");
