// Walking against traffic, through the same graph transfer and worker as the Atlas.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

const vite = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  cacheDir: ".cache/vite-test-25-route", optimizeDeps: { noDiscovery: true }, logLevel: "error",
});
try {
  const { loadGraph } = await vite.ssrLoadModule("/src/core/graph.ts");
  const { createNavigator, RoadRouter } = await vite.ssrLoadModule("/src/core/navigation.ts");
  const { stories } = await vite.ssrLoadModule("/src/v2/missions/stories.ts");
  globalThis.fetch = async url => new Response(readFileSync("public/" + url.split("?")[0].replace(/^\/cdmx-roam\//, "")));
  const graph = await loadGraph();

  // A small one-way circuit. Reverse traversal must respect each partial
  // edge and the intervening bend, without cutting across the block.
  const nodes = new Float32Array([0, 0, 100, 0, 100, 100, 0, 100]);
  const edges = [0, 1, 2, 3].map(a => {
    const b = (a + 1) % 4;
    return { id: a, a, b, cls: 4, fwd: 1, back: 0, walk: 1, length: 100,
      pts: new Float32Array([nodes[2 * a], nodes[2 * a + 1], nodes[2 * b], nodes[2 * b + 1]]) };
  });
  const from = { x: 60, z: 100 }, to = { x: 80, z: 0 };
  const router = new RoadRouter({ nodes, edges });
  assert.deepEqual(router.route(from, to, true).points.map(p => [p.x, p.z]),
    [[60, 100], [100, 100], [100, 0], [80, 0]]);
  assert.equal(router.route(from, to, false).distanceM, 240);
  for (const patch of [{ walk: 4 }, { cls: 0 }]) {
    const restricted = new RoadRouter({ nodes, edges: edges.map(e => ({ ...e, ...patch })) });
    assert.equal(restricted.route(from, to, true).distanceM, 240);
  }

  // Exercise the real message handler. Queue replies explicitly to switch
  // modes and cancel requests while work is in flight.
  const replies = [];
  globalThis.self = { postMessage: data => replies.push(structuredClone(data)) };
  await vite.ssrLoadModule("/src/core/navigation.worker.ts");
  let worker;
  globalThis.Worker = class {
    constructor() { worker = this; }
    postMessage(data, transfer) { self.onmessage({ data: structuredClone(data, { transfer }) }); }
    terminate() {}
  };
  const reply = () => worker.onmessage({ data: replies.shift() });
  let driving = false;
  const arrivals = [];
  const nav = createNavigator(graph, { isDriving: () => driving, onArrival: d => arrivals.push(d.id) });
  const roma = stories.find(s => s.id === "roma");
  const pin = { id: "story-start-roma", name: roma.title.es, ...roma.start };
  const update = (x = 1120, z = 897.5, heading = 1.78) => nav.update(x, z, heading, .05);
  update();
  nav.setDestination(pin);
  reply(); // ready
  reply(); // plan
  const walk = nav.snapshot;
  assert.equal(walk.status, "active");
  assert.equal(walk.destination.id, pin.id);
  assert.ok(walk.remainingM < 135);
  assert.equal(walk.etaS, Math.ceil(walk.remainingM / 1.5));
  assert.equal(update(1140, 893.5, -1.36).nextTurn.direction, "u-turn");
  assert.ok(update(1140, 893.5).remainingM < walk.remainingM);
  driving = true;
  update(1140, 893.5);
  assert.equal(nav.snapshot.status, "pending");
  reply();
  assert.ok(nav.snapshot.route.distanceM > 200);
  driving = false;
  update(1140, 893.5);
  reply();
  assert.ok(nav.snapshot.remainingM < 115);
  for (let i = 0; i < 26; i++) update(1216, 781);
  assert.equal(nav.snapshot.status, "pending");
  nav.clearRoute();
  reply();
  assert.equal(nav.snapshot.status, "idle");
  assert.deepEqual(arrivals, []);
  // From the Roma Norte Atlas arrival across the median, the car loop
  // is nearly 600 m. On foot the crossing at Frontera is under 50 m.
  update(1262, 893);
  nav.setDestination(pin);
  reply();
  assert.ok(nav.snapshot.remainingM < 50);
  update();
  nav.setDestination(pin);
  for (let n = 0; n < 500; n++) nav.setDestination({ ...pin, name: String(n) });
  assert.equal(replies.length, 1);
  reply();
  reply();
  assert.equal(nav.snapshot.destination.name, "499");
  update(1220, 876);
  assert.deepEqual(arrivals, [pin.id]);
  assert.equal(nav.snapshot.status, "idle");
  assert.equal(replies.length, 0);

  // Starting on the castle ramp used to put a distant road back on the
  // radar and trigger repeated searches while walking toward the gate.
  const gate = JSON.parse(readFileSync("src/core/viewpoints.json")).castillo_chapultepec;
  update(-1325.3, 722.9);
  nav.setDestination({ ...gate, name: "Castillo de Chapultepec", id: "chapultepec" });
  reply();
  const ramp = nav.snapshot;
  assert.equal(ramp.route.points.length, 1);
  assert.ok(ramp.remainingM < 170);
  for (let i = 0; i < 30; i++) update(-1378.519, 766.935);
  assert.equal(nav.version, ramp.version);
  assert.ok(nav.snapshot.remainingM < ramp.remainingM);
  update(gate.x, gate.z);
  assert.deepEqual(arrivals, [pin.id, "chapultepec"]);
  nav.dispose();
  console.log("PASS walking routes, driving transition, reroute, cancellation and replacement stress");
} finally {
  await vite.close();
}
