// CPU replay of the mobile tower view with the real street, parked cars,
// fixtures and gait speeds. Only the renderer is replaced.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { createServer } from "vite";

globalThis.location = { search: "?q=medium", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.matchMedia = () => ({ matches: true });
globalThis.screen = { width: 390, height: 844 };
globalThis.devicePixelRatio = 2;
let catalogueReads = 0;
globalThis.fetch = async url => {
  const path = url.split("?")[0].replace(/^\/cdmx-roam\//, "");
  if (path === "landmarks/landmarks.json") catalogueReads++;
  return new Response(readFileSync("public/" + path));
};
const vite = await createServer({
  cacheDir: ".cache/vite-4699-taqueria", logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const load = name => vite.ssrLoadModule("/src/" + name + ".ts");
const random = Math.random;
function seed(state) {
  Math.random = () => ((state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296);
}
try {
  const { createPedestrians } = await load("life/pedestrians");
  const { Footpaths } = await load("life/footpaths");
  const { Crowd } = await load("life/crowd");
  const { loadBodies } = await load("life/people");
  const { loadGraph } = await load("core/graph");
  const { readTile } = await load("world/terrain");
  const { World } = await load("world/collide");
  const { env } = await load("core/env");
  const { pickQuality } = await load("core/config");
  const { meta: { people: bodies } } = await loadBodies("crowd");
  const visible = [];
  Crowd.make = async (scene, size, clips) => Object.assign(Object.create(Crowd.prototype), {
    bodies, clips, dress() {}, flags() {}, pose() {}, flush() {},
    place(i, x, y, z, h, s, l, on) { visible[i] = on; },
  });
  const catalog = JSON.parse(readFileSync("public/landmarks/landmarks.json"));
  const graph = await loadGraph(), collider = new World(), chunks = { list: new Map(), onRemove: [] };
  await collider.load(catalog.heroes);
  for (const [cx, cz] of [[-1, 0], [-1, -1], [0, -1], [0, 0]]) {
    const tile = await readTile({ cx, cz, size: 512 });
    chunks.list.set(cx + "," + cz, tile);
    collider.add(tile);
  }
  const camera = new PerspectiveCamera(46, 390/844);
  camera.position.set(16, 26, 83);
  camera.lookAt(-30, 34, 109);
  let travel;
  const g = { quality: pickQuality(), mode: "walk", time: "dia", focus: new Vector3(16, 0, 83),
    heading: 2.03, camera, graph, collider, chunks, scene: new Scene(), speed: 0,
    on(event, fn) { if (event === "teleport") travel = fn; } };
  const sim = await createPedestrians(g, undefined, catalog), paths = new Footpaths(g, catalog.props);
  paths.sync();
  const taco = "puesto_tacos_lona";
  const counter = paths.fixtures.find(f => f.kind === taco && Math.hypot(f.x-45.74, f.z-63.58) < .01);
  assert.ok(counter);

  function checkPaving(x, z) {
    const y = collider.floor(x, z, .5);
    assert.ok(y > .1 && y < .32, "left pavement at " + [x, z]);
    assert.ok(!paths.blocked(x, z, .34) && !paths.vehicle(x, z, .34) &&
      !collider.resolve({ x, z }, .34, .15), "obstruction at " + [x, z]);
  }

  // Reproduce the steering, cell and floor phases of the extended crowd
  // replay after eight sites, three seeds each, at 1,200 ticks per seed.
  const dt = .05;
  seed(1);
  for (let i = 0; i < (8*3*1200) % 84; i++) sim.update(dt);
  const departures = [];
  for (const n of [1, 2, 3]) {
    seed(n);
    travel();
    const guests = [];
    for (let frame = 0; frame < 1200; frame++) {
      env.uTime.value = frame * dt;
      sim.update(dt);
      if (!frame) {
        for (const [slot, p] of g.walkers.entries()) {
          if (!p.on || p.prop?.kind !== taco || p.prop.x !== counter.x || p.prop.z !== counter.z || p.role === "cook") continue;
          guests.push({ slot, x: p.x, z: p.z, stay: p.stay + dt, who: p.who });
        }
      }
      for (const guest of guests) {
        if (guest.clear) continue;
        const { slot, x, z, stay, who } = guest, p = g.walkers[slot];
        assert.ok(p.on && visible[slot] && p.who === who, "lost guest " + [n, slot]);
        const distance = Math.hypot(p.x-x, p.z-z);
        if ((frame + 1)*dt < stay) {
          assert.equal(p.kind, "stand");
          assert.equal(distance, 0);
          continue;
        }
        assert.equal(p.kind, "walk", "lost sidewalk route at " + [n, slot, frame*dt, distance]);
        assert.ok(p.edge && !p.prop && !p.hop, "still waiting, or crossed a lane");
        checkPaving(p.x, p.z);
        for (const q of g.walkers) if (q.on && q !== p)
          assert.ok(Math.hypot(q.x-p.x, q.z-p.z) >= .55, "shoulder overlap");
        const elapsed = (frame + 1)*dt - stay;
        if (distance >= 2 && !guest.first) guest.first = elapsed;
        if (distance >= 4) {
          guest.clear = true;
          departures.push({ seed: n, slot, x, z, stay, first2m: guest.first, first4m: elapsed });
        }
      }
    }
    assert.ok(guests.every(guest => guest.clear && guest.first < 4), "trapped guest in seed " + n);
  }
  assert.deepEqual(departures.map(d => [d.seed, d.slot]), [[2, 28], [2, 27], [3, 25], [3, 24]]);
  console.table(departures);

  // The two ends are open here. These counters face opposite ways relative
  // to their respective street edges. Check both guest positions on each.
  const single = { ...g, quality: { ...g.quality, pedestrians: 1 }, focus: new Vector3() };
  const isolated = await createPedestrians(single, undefined, catalog);
  const directions = new Set();
  for (const [x, z] of [[75.62, 183.32], [129.96, 431.22]]) {
    const f = paths.fixtures.find(s => s.kind === taco && Math.hypot(s.x-x, s.z-z) < .01);
    assert.ok(f);
    single.focus.set(x-15, 0, z);
    const c = Math.cos(f.rot), s = Math.sin(f.rot);
    for (const offset of [-.44, .46]) {
      seed(2);
      travel();
      isolated.update(dt);
      const p = single.walkers[0], heading = f.rot + Math.PI;
      const ax = f.x + (1.64*s + offset*c)*f.scale, az = f.z + (1.64*c - offset*s)*f.scale;
      Object.assign(p, { on: true, x: ax, y: .15, z: az, lastX: ax, lastZ: az, heading, seen: heading,
        kind: "stand", prop: f, stay: 0, still: "wait", role: "wait", speed: 0, vx: 0, vz: 0 });
      isolated.update(dt);
      assert.ok(p.detour > 0 && (p.dx*c - p.dz*s)*offset > 0, "take the open near exit");
      directions.add(p.own * p.sense);
      const distance = p.detour * p.pace;
      for (let k = 0; k <= 200; k++)
        checkPaving(ax + p.dx * distance * k/200, az + p.dz * distance * k/200);
      for (let k = 0; k < 80; k++) {
        isolated.update(dt);
        assert.ok(p.on && !p.hop);
        checkPaving(p.x, p.z);
      }
      assert.ok(Math.hypot(p.x-ax, p.z-az) >= 2, "did not clear counter");
    }
  }
  assert.deepEqual(directions, new Set([-1, 1]));

  // Controlled counter facing a straight road. A previous edge on its own
  // must not start a detour when the nearer pavement is closed.
  const edge = { a: 0, b: 1, cls: 2, walk: 2, length: 100, half: 3, pts: [-50, 0, 50, 0] };
  const flat = { dynamic: [], floor: (x, z) => z > 3 ? .15 : 0, resolve: () => false };
  const street = { ...g, quality: { ...g.quality, pedestrians: 1 }, focus: new Vector3(12, 0, 12),
    collider: flat, chunks: { list: new Map(), onRemove: [] },
    graph: { edges: [edge], around: () => [], at: graph.at,
      nearest: x => ({ edge, along: x+50, x, z: 0, dx: 1, dz: 0 }) } };
  const solo = await createPedestrians(street, undefined, catalog);
  solo.update(dt);
  const guest = street.walkers[0], stand = { x: 0, z: 6, rot: Math.PI, scale: 1, kind: taco };
  function start() {
    seed(2);
    Object.assign(guest, { on: true, x: .44, y: .15, z: 4.36, prop: stand, kind: "stand",
      role: "wait", still: "wait", stay: 0, detour: 0, edge, speed: 0, vx: 0, vz: 0 });
    solo.update(dt);
  }
  start();
  assert.equal(guest.kind, "stand");
  assert.ok(guest.stay > 0 && guest.prop === stand && !guest.detour, "retry the closed side");
  edge.walk = 3;
  start();
  assert.ok(guest.detour > 0 && guest.dx > 0, "prefer the nearer end");
  const landing = guest.x + guest.dx * guest.pace * guest.detour;
  // Put the edge of the vehicle clearance band just inside the endpoint.
  flat.dynamic.push({ x: landing + .45, z: guest.z, r: .1 });
  start();
  assert.ok(guest.detour > 0 && guest.dx < 0, "blocked landing");
  flat.dynamic.length = 0;
  flat.floor = x => x > 1 && x < 1.3 ? 0 : .15;
  start();
  assert.ok(guest.detour > 0 && guest.dx < 0, "gap between paved endpoints");
  flat.floor = x => Math.abs(x) > 1 ? 0 : .15;
  start();
  assert.equal(guest.detour, 0, "neither exit is safe");
  assert.equal(catalogueReads, 0, "reuse the supplied catalogue");
  console.log("PASS seeded departures, closed pavement, vehicle, gaps");
} finally {
  Math.random = random;
  await vite.close();
}
