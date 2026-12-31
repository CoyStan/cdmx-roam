// Run the real road graph through both sides of the Ángel, then isolate a
// crossing and a travel reset on a straight, unobstructed two-way avenue.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PerspectiveCamera, Vector3 } from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.localStorage = { getItem: () => null };
globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
let seed = 13;
Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
const vite = await createServer({
  configFile: false, cacheDir: ".cache/test-09-traffic", server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true }, define: { __ASSET_HASHES__: JSON.stringify({ "world/graph.bin": "test" }) },
});
try {
  const { loadGraph, buildGraph } = await vite.ssrLoadModule("/src/core/graph.ts");
  const { busLane, index, lanePiece, follow } = await vite.ssrLoadModule("/src/drive/route.ts");
  const { createTraffic } = await vite.ssrLoadModule("/src/drive/traffic.ts");
  const { Car } = await vite.ssrLoadModule("/src/drive/fleet.ts");
  const { specOf } = await vite.ssrLoadModule("/src/drive/catalog.ts");
  const graph = await loadGraph();
  index({ graph });
  for (const [entry, exit] of [[25824, 8010], [14749, 8011]]) {
    const edge = graph.edges[entry];
    let piece = lanePiece(edge, 1, busLane(edge, 1));
    const visited = new Set();
    while (piece.edge.id !== exit) {
      assert(!visited.has(piece.edge.id), "Metrobús must leave the glorieta");
      visited.add(piece.edge.id);
      const [, next] = follow({ graph }, piece, Math.random(), true);
      assert.equal(next.edge.name, edge.name);
      assert.equal(next.dir > 0 ? next.edge.a : next.edge.b, piece.dir > 0 ? piece.edge.b : piece.edge.a);
      assert(next.lane >= 0 && next.lane < (next.dir > 0 ? next.edge.fwd : next.edge.back));
      piece = next;
    }
  }

  // Four westbound lanes bend onto a three-lane arc on the north side.
  // Treating that bend as a turn jammed every driver into the kerb lane.
  const approach = graph.edges[14749];
  const destinations = Array.from({ length: approach.fwd }, (_, lane) => {
    const [, next] = follow({ graph }, lanePiece(approach, 1, lane), .5);
    return next.lane;
  });
  assert.deepEqual(destinations, [0, 1, 1, 2]);

  const coords = new Float32Array([-1200, 0, 1200, 0]);
  const road = buildGraph({ names: ["Avenida Insurgentes Sur"], metrobus: [] }, {
    node: coords, a: [0], b: [1], cls: [2], fwd: [1], back: [1], hw: [71], lw: [160],
    name: [0], flag: [0], off: [0, 2], pts: coords,
  });
  let teleport;
  const g = {
    graph: road, focus: new Vector3(0, 0, 7), camera: new PerspectiveCamera(62, 16 / 9),
    speed: 0, heading: Math.PI / 2, mode: "walk", quality: { tier: "low", traffic: 2 }, walkers: [],
    collider: { dynamic: [], floor: () => 0, sweep: () => 1 }, chunks: { list: new Map(), onAdd: [], onRemove: [] },
    on(event, cb) { if (event === "teleport") teleport = cb; },
  };
  const cars = new Set();
  const kind = (id, nose, front) => ({
    id, width: 2.55, nose, tail: -5.9, length: nose + 5.9, front, rear: -2.865,
    spec: specOf(id), radius: 0.48, discs: [],
  });
  const fleet = {
    kinds: { metrobus: kind("metrobus", 5.9, 3.33), remolque: kind("remolque", 2, -2.865) },
    cars, commit() {}, quads: { end() {} },
    add(id, state) {
      const car = new Car(this.kinds[id], cars.size, state, null, 0);
      cars.add(car);
      return car;
    },
    remove(car) { cars.delete(car); cars.delete(car.trailer); },
  };
  const traffic = await createTraffic(g, fleet);
  const step = () => traffic.update(.05);
  step();
  const buses = [...cars].filter(c => c.ai);
  assert.equal(cars.size, 4);
  assert.equal(buses.length, 2);
  assert(buses.every(c => c.trailer?.ghost && c.x * Math.sin(c.heading) < 0));
  assert(buses[0].z * buses[1].z < 0);
  const bus = buses[0], direction = Math.sign(Math.sin(bus.heading));
  assert(bus.x > 0, "first Metrobús approaches from ahead of the player");
  for (let i = 0; i < 400 && Math.abs(bus.x) > 65; i++) step();
  assert(Math.abs(bus.x) <= 65);
  const walker = { x: bus.x + direction * 23, z: bus.z, on: true };
  g.walkers.push(walker);
  for (let i = 0; i < 130; i++) {
    step();
    assert(bus.reach(walker.x, walker.z) > .35, "bus must leave pedestrian clearance");
  }
  assert.equal(bus.speed, 0);
  walker.on = false;
  for (let i = 0; i < 75; i++) step();
  assert(bus.speed > 1, "bus should resume once the crossing is clear");
  const before = [...cars];
  g.focus.x = 800;
  teleport();
  step();
  assert(before.every(c => !cars.has(c)), "old vehicles and trailers released");
  assert.equal(cars.size, 4);
  assert([...cars].every(c => Math.abs(c.x - g.focus.x) < 200));
  const returning = [...cars].find(c => c.ai);
  const trailer = returning.trailer;
  fleet.traffic.clear(trailer.x, trailer.z, 1);
  assert(!cars.has(returning) && !cars.has(trailer), "clear the whole bus when the player lands near the trailer");
  console.log("PASS test-v32-09-traffic");
} finally {
  await vite.close();
}
