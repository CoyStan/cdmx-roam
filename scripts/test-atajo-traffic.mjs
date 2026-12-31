// node scripts/test-atajo-traffic.mjs
// Test the reservation at the same grouped junctions the traffic AI sees.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) {
      id += existsSync(new URL(id + ".ts", ctx.parentURL)) ? ".ts" : "/index.ts";
    }
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { loadGraph } = await import("../src/core/graph.ts");
const { index, junction } = await import("../src/drive/route.ts");
const { trafficReservations } = await import("../src/drive/traffic.ts");
const { courses, START } = await import("../src/atajo/course.ts");
const { createRaceParking } = await import("../src/drive/parking.ts");
const { createRival } = await import("../src/atajo/rival.ts");
const { World } = await import("../src/world/collide.ts");
const { readTile } = await import("../src/world/terrain.ts");
const { pace } = await import("../src/atajo/pace.ts");
const { specOf } = await import("../src/drive/catalog.ts");
hooks.deregister();
const fetch = globalThis.fetch;
globalThis.fetch = async id => new Response(readFileSync(new URL("../public/" + id, import.meta.url)));
const graph = await loadGraph();
globalThis.fetch = fetch;
index({ graph });

function launch(t, clock = () => 0) {
  const g = { graph, focus: { ...START }, heading: START.heading, speed: 0, collider: { floor: () => 0 } };
  const fleet = {
    cars: new Set(),
    add(id) { const car = { kind: { id, radius: .31 } }; this.cars.add(car); return car; },
    remove(car) { this.cars.delete(car); },
  };
  const rival = createRival(g, fleet, clock);
  t.after(() => {
    rival.dispose();
    assert(!fleet.pilot && !trafficReservations.has(fleet));
  });
  function yields(node, from, to) {
    const key = junction(node);
    return trafficReservations.get(fleet).giveWay(graph.nodes[2*key], graph.nodes[2*key+1], from, to, key);
  }
  return { g, fleet, rival, yields };
}
function nodeAt(x, z, street) {
  const { edge, along } = graph.nearest(x, z, 5, e => e.name === street);
  return along < edge.length / 2 ? edge.a : edge.b;
}

test("Doctor Balmis stays clear through the right turn, braking and acceleration, then reopens", t => {
  const { g, yields } = launch(t);
  const node = nodeAt(1372.17, 1320.45, "Avenida Cuauhtémoc");
  assert.notEqual(node, junction(node));
  const blocked = () => yields(node, "Calle San Luis Potosí", "Calle Doctor Balmis");
  assert(!blocked());
  for (let s = 420; s <= 625; s++) {
    courses.avenue.at(s, 0, g.focus);
    g.heading = g.focus.heading;
    g.speed = Math.min(35, 11 + Math.abs(s - courses.avenue.turns[0].s) * .45);
    assert(blocked(), "released at " + s + " m");
  }
  courses.avenue.at(665, 0, g.focus);
  g.heading = g.focus.heading;
  assert(!blocked());
});

test("the blind Orizaba exit stays clear while Chiapas can still cross off the route", t => {
  const { yields, rival } = launch(t);
  const corner = courses.cut.turns.find(p => p.street === "Orizaba");
  const blind = nodeAt(corner.x, corner.z, "Calle Orizaba");
  const crossing = nodeAt(970.34, 1530.53, "Calle Chiapas");
  assert.notEqual(blind, junction(blind));
  for (let run = 0; run < 2; run++) {
    assert(yields(blind, "Calle Orizaba", "Calle Orizaba"));
    assert(!yields(crossing, "Calle Chiapas", "Calle Chiapas"));
    rival.reset();
  }
});

test("Frontera waits one block before its shallow merge, leaving the preceding crossing live", t => {
  const { g, fleet, yields } = launch(t);
  const { edge } = graph.nearest(1359, 1391, 6, e => e.name === "Calle Frontera");
  assert(yields(edge.a, edge.name, edge.name));
  const p = {};
  graph.at(edge, edge.length / 2, p);
  const { occupied } = trafficReservations.get(fleet);
  assert(occupied(p.x, p.z, false));
  const upstream = nodeAt(1343.30, 1324.83, edge.name);
  courses.avenue.at(595, 0, g.focus);
  g.heading = g.focus.heading;
  g.speed = 35;
  assert(!occupied(graph.nodes[2*upstream], graph.nodes[2*upstream+1], false));
  assert(!yields(upstream, edge.name, "Calle San Luis Potosí"));
});

test("a parked loaner stays off both lines on every retry and comes back when safe", t => {
  const {g, fleet, rival} = launch(t);
  const parking = createRaceParking(g, fleet);
  const point = {};
  courses.avenue.at(45,-1.58,point);
  t.diagnostic("Taxi QA position " + [point.x,point.z,point.heading].map(n=>n.toFixed(4)));
  const add = (position, own=true, state="parked") => {
    const car = { ...position, own, state, y:0, vx:4, vz:2, spinRate:.5,
      kind:{discs:[-1.3,0,1.3].map(z=>({z,r:.9}))},
      reach(x,z){return Math.hypot(x-this.x,z-this.z)-1.7} };
    fleet.cars.add(car);
    return car;
  };
  const taxi = add(point), away = add({x:point.x+80,z:point.z+80,heading:0});
  const visitor = add(point,false), player = add(point,true,"player");
  for (let i=0;i<3;i++) {
    const lane = trafficReservations.get(fleet);
    assert(lane.clearOwnedLane);
    parking.hold(lane.occupied);
    assert(taxi.stored && parking.pending && fleet.cars.has(taxi));
    assert.equal(taxi.vx+taxi.vz+taxi.spinRate,0);
    assert(!visitor.stored && !away.stored && !player.stored);
    rival.reset();
  }
  parking.release();
  assert(taxi.stored,"do not materialize through the driver or a parked car");
  fleet.cars.delete(visitor);
  fleet.cars.delete(player);
  g.speed=28;
  parking.release();
  assert(taxi.stored,"wait for a safe distance when the driver is approaching");
  g.speed=0;
  parking.release(trafficReservations.get(fleet).occupied);
  assert(taxi.stored,"respect another mission's reserved road");
  parking.release();
  assert(!taxi.stored && !parking.pending && taxi.dirty && fleet.cars.has(taxi));
  assert.equal(taxi.x,point.x);
  assert.equal(taxi.z,point.z);
  parking.hold(trafficReservations.get(fleet).occupied);
  fleet.cars.delete(taxi);
  parking.release();
  assert(!parking.pending && !fleet.cars.has(taxi),"a retired car drops out of the queue");
});


test("Luz leaves room to pass into Córdoba and Chiapas without riding the kerbs", async t => {
  const world = new World();
  globalThis.fetch = async id => new Response(readFileSync(new URL("../public/" + id, import.meta.url)));
  try {
    await world.load(JSON.parse(readFileSync(new URL("../public/landmarks/landmarks.json", import.meta.url))).heroes);
    for (const cx of [1, 2]) world.add(await readTile({ cx, cz: 2, size: 512 }));
  } finally { globalThis.fetch = fetch; }
  const spec = specOf("vocho");
  let now = 0;
  const { fleet, rival } = launch(t, () => now);
  const p = {}, sample = {};
  for (const hz of [15, 30, 60, 120]) {
    now = 0;
    rival.reset();
    for (let i = 1; i <= hz * 17; i++) {
      now = i / hz;
      fleet.pilot(1 / hz);
      const { s } = pace(now, sample);
      const { x, z, heading } = rival.car;
      if (s >= 141 && s <= 147 || s >= 355 && s <= 365) {
        courses.cut.at(s, 0, p);
        assert(Math.hypot(x - p.x, z - p.z) > 2.46, "overlap at " + s);
      }
      const a = Math.sin(heading), b = Math.cos(heading);
      for (const u of [spec.axles.front, spec.axles.rear]) {
        for (const v of [-spec.axles.face, spec.axles.face]) {
          assert(world.floor(x + a*u - b*v, z + b*u + a*v, .15) < .05, hz + " Hz kerb at " + s);
        }
      }
    }
  }
});
