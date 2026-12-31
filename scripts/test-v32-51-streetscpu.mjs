// Probe both directions out of order, then stop traffic for a hazard in an
// adjacent spatial cell. Run with node scripts/test-v32-51-streetscpu.mjs.
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { createServer } from "vite";

globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.localStorage = { getItem: () => null };
const vite = await createServer({
  configFile: false, cacheDir: ".cache/test-51-streetscpu", server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true }, define: { __ASSET_HASHES__: "{}" },
});
try {
  const { buildGraph } = await vite.ssrLoadModule("/src/core/graph.ts");
  const { index, lanePiece } = await vite.ssrLoadModule("/src/drive/route.ts");
  const { createTraffic } = await vite.ssrLoadModule("/src/drive/traffic.ts");
  const { Car } = await vite.ssrLoadModule("/src/drive/fleet.ts");
  const { specOf } = await vite.ssrLoadModule("/src/drive/catalog.ts");
  // The bend follows an unrelated edge in the flat segment array.
  const graph = buildGraph({ names: ["Avenida Insurgentes Sur"], metrobus: [] }, {
    node: new Float32Array([-1200,-12.4, 1200,-12.4, -28,0, 28,28]),
    a: [0,2], b: [1,3], cls: [2,6], fwd: [1,1], back: [1,1], hw: [71,80], lw: [160,200],
    name: [0,0], flag: [0,0], off: [0,2,6],
    pts: new Float32Array([-1200,-12.4, 1200,-12.4, -28,0, 0,0, 0,28, 28,28]),
  });
  index({ graph });
  for (const dir of [1,-1]) {
    const lane = lanePiece(graph.edges[1], dir, 0), p = {};
    const points = dir > 0 ? [[-15,2,1,0], [-2,16,0,1], [13,30,1,0]] :
      [[15,26,-1,0], [2,12,0,-1], [-13,-2,-1,0]];
    for (const i of [0,2,1,1,2,0]) {
      lane.at(12.8 + i * 28, p);
      const [x,z,dx,dz] = points[i];
      assert(Math.abs(p.x - x) < 1e-12 && Math.abs(p.z - z) < 1e-12 && p.dx === dx && p.dz === dz);
    }
  }

  // A westbound bus runs just south of the -14 m cell boundary. A pedestrian
  // across that boundary must still stop it. A walker outside its swept width
  // must let it pass. Repeat with the player on foot and another vehicle.
  for (const hazard of ["walker", "player", "car", "clear"]) {
    let seed = 13;
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
    const g = {
      graph, focus: new Vector3(0, 0, -6), camera: new PerspectiveCamera(62, 16 / 9),
      speed: 0, heading: Math.PI / 2, mode: "walk", quality: { tier: "low", traffic: 1 }, walkers: [],
      collider: { dynamic: [], floor: () => 0, sweep: () => 1 },
      chunks: { list: new Map(), onAdd: [], onRemove: [] }, on() {},
    };
    const kind = (id, nose, front) => ({
      id, width: 2.55, nose, tail: -5.9, length: nose + 5.9, front, rear: -2.865,
      spec: specOf(id), radius: .48, discs: [],
    });
    const cars = new Set(), fleet = {
      kinds: { metrobus: kind("metrobus", 5.9, 3.33), remolque: kind("remolque", 2, -2.865) },
      cars, commit() {}, quads: { end() {} },
      add(id, state) {
        const c = new Car(this.kinds[id], cars.size, state, null, 0);
        cars.add(c);
        return c;
      },
      remove(c) { cars.delete(c); cars.delete(c.trailer); },
    };
    const traffic = await createTraffic(g, fleet), step = () => traffic.update(.05);
    step();
    const bus = [...cars].find(c => c.ai);
    assert(bus?.trailer && bus.x > 21 && Math.sin(bus.heading) < 0);
    for (let i = 0; i < 400 && bus.x > 60; i++) step();
    const x = bus.x - 21, z = bus.z - (hazard === "clear" ? 1.83 : 1.5);
    assert.equal(Math.floor(bus.z / 14), -1);
    assert.equal(Math.floor(z / 14), -2);
    let parked;
    if (hazard === "player") g.focus.set(x, 0, z);
    else if (hazard === "car") {
      parked = fleet.add("metrobus", "parked");
      Object.assign(parked, { x, z, heading: bus.heading });
    } else g.walkers.push({ on: true, x, z });
    for (let i = 0; i < 135; i++) {
      step();
      if (hazard !== "clear") assert(bus.reach(x, z) > .35, hazard + " clearance");
    }
    if (hazard === "clear") assert(bus.x < x && bus.speed > 1);
    else {
      assert.equal(bus.speed, 0, hazard + " stop");
      if (parked) { assert.equal(bus.ai.blocker, parked); fleet.remove(parked); }
      g.walkers.length = 0;
      g.focus.set(0, 0, -6);
      for (let i = 0; i < 75; i++) step();
      assert(bus.speed > 1, hazard + " restart");
    }
  }
  console.log("PASS lane sampling and adjacent-cell yielding");
} finally {
  await vite.close();
}
