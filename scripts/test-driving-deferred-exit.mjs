// Verifies that deferred braking exit in driving.ts does not return early before
// finishing camera transitions, drawing particles, or closing fleet.quads.end().
import assert from "node:assert/strict";
import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector3 } from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.matchMedia = () => ({ matches: false });
globalThis.devicePixelRatio = 1;
globalThis.screen = { width: 1280, height: 720 };

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

try {
  const { createDriving } = await vite.ssrLoadModule("/src/drive/driving.ts");
  const { specOf } = await vite.ssrLoadModule("/src/drive/catalog.ts");

  const listeners = new Map();
  const roadEdge = {
    id: 0, a: 0, b: 1, cls: 2, fwd: 2, back: 2, half: 7, lane: 3.2, name: "Reforma", walk: 0,
    pts: new Float32Array([-300, 10, 1200, 10]), length: 1500,
  };
  let blockAllDoors = false;
  const g = {
    renderer: { domElement: { addEventListener() {} }, info: { render: { calls: 0, triangles: 0 } } },
    scene: new Scene(),
    camera: new PerspectiveCamera(62, 16 / 9, 0.25, 90000),
    quality: { tier: "medium", mobile: false, pixelRatio: 1, shadowSize: 1536, shadowRadius: 95, chunkRadius: 1050, propRadius: 190, facadeSize: 512, traffic: 50, pedestrians: 64, post: true, ao: false },
    sun: new DirectionalLight(), sky: new HemisphereLight(),
    time: "dia", lang: "es", mode: "walk", paused: false, photo: false,
    graph: {
      nodes: new Float32Array([-300, 10, 1200, 10]),
      edges: [roadEdge],
      out: [[0], [0]],
      metrobus: [],
      around: () => [roadEdge],
      nearest: (x, z) => ({ edge: roadEdge, distance: Math.abs(z - 10), along: Math.max(0, Math.min(1500, x + 300)), x, z: 10, dx: 1, dz: 0 }),
      at: (_e, s, o) => { o.x = -300 + s; o.z = 10; o.dx = 1; o.dz = 0; },
    },
    collider: {
      dynamic: [],
      floor: () => 0,
      onRoad: () => true,
      resolve: () => blockAllDoors,
      sweep: () => 1,
    },
    chunks: { list: new Map(), onAdd: [], onRemove: [] },
    input: { x: 0, y: 0, gas: 0, brake: 0, handbrake: false, run: false, jump: false, lookX: 0, lookY: 0, zoom: 0 },
    focus: new Vector3(0, 0, 10), heading: 0, speed: 0, firstPerson: false, action: null, vehicle: null, place: { colonia: "", street: "" },
    emit(e, d) { for (const f of listeners.get(e) ?? []) f(d); },
    on(e, f) { (listeners.get(e) ?? listeners.set(e, []).get(e)).push(f); },
  };

  const baseKind = (id) => ({
    id, width: 1.8, length: 4.2, height: 1.5, front: 1.3, rear: -1.3, nose: 2.1, tail: -2.1, radius: 0.32,
    discs: [{ z: 1.1, r: 0.9 }, { z: -1.1, r: 0.9 }],
    head: [[-0.6, 0.7, 2.0], [0.6, 0.7, 2.0]],
    stop: [[-0.6, 0.7, -2.0], [0.6, 0.7, -2.0]],
    exhaust: [0.5, 0.3, -2.1], bar: false, spec: specOf(id),
  });
  const cars = new Set();
  let begins = 0, ends = 0;
  const fleet = {
    kinds: Object.fromEntries(["taxi_rosa", "deportivo", "patrulla_ssc", "vocho_clasico", "pesero", "metrobus"].map((id) => [id, baseKind(id)])),
    cars,
    quads: { begin() { begins++; }, add() {}, end() { ends++; } },
    night: () => 0,
    traffic: undefined,
    add(id, state) {
      const k = this.kinds[id];
      if (!k) return null;
      const car = {
        kind: k, slot: cars.size, state, own: false, tag: "", x: 0, y: 0, z: 0, heading: 0, speed: 0,
        vx: 0, vz: 0, spin: 0, spinRate: 0, steer: 0, pitch: 0, roll: 0, heave: 0, brake: 0, flash: 0,
        lights: 0, dirty: true, ghost: false, left: 0, right: 0,
        reach(x, z) { return Math.hypot(this.x - x, this.z - z); },
      };
      cars.add(car);
      return car;
    },
    remove(car) { cars.delete(car); },
    commit() {},
  };

  let denied = 0;
  const drv = await createDriving(g, fleet, { glide: false, blockedExit: () => denied++ });
  g.emit("vehicle", "deportivo");
  blockAllDoors = true;
  g.emit("action");
  assert.equal(g.mode, "drive");
  assert.equal(denied, 1, "notify once if there is nowhere safe to stand");
  blockAllDoors = false;
  g.input.gas = 1; g.input.y = 1;
  for (let i = 0; i < 20; i++) drv.update(0.05, g);
  g.input.gas = 0; g.input.y = 0;

  // Trigger deferred braking exit at speed and let car decelerate below 2.5 m/s
  g.emit("action");
  let exited = false;
  for (let i = 0; i < 60; i++) {
    drv.update(0.05, g);
    if (g.mode === "walk") { exited = true; break; }
  }
  assert.ok(exited, "expected deferred exit to complete");
  assert.equal(denied, 1, "an ordinary braking delay should not show the notice");
  assert.equal(ends, begins, `quads.end() (${ends}) must match quads.begin() (${begins}) on exit frame`);
  console.log("PASS test-driving-deferred-exit");
} finally {
  await vite.close();
}
