// node scripts/test-segunda-traffic.mjs
// Recreate the two cars that left the same Coahuila crossing side by side.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { transformSync } from "rolldown/utils";
import { PerspectiveCamera, Vector3 } from "three";

const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) {
      id += existsSync(new URL(id + ".ts", ctx.parentURL)) ? ".ts" : "/index.ts";
    }
    return next(id,ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url,ctx);
    const file = new URL(url), text = readFileSync(file,"utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname,text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { loadGraph } = await import("../src/core/graph.ts");
const { readPack } = await import("../src/core/pack.ts");
const { env } = await import("../src/core/env.ts");
const { PROP } = await import("../src/core/types.ts");
const { prefs } = await import("../src/ui/state.ts");
const { Car } = await import("../src/drive/fleet.ts");
const { specOf } = await import("../src/drive/catalog.ts");
const { lanePiece, curvePiece, index, follow } = await import("../src/drive/route.ts");
const { createCourtesy } = await import("../src/drive/courtesy.ts");
const { CYCLE } = await import("../src/world/furniture-material.ts");
const { createTraffic, trafficReservations } = await import("../src/drive/traffic.ts");
hooks.deregister();

const originalFetch = globalThis.fetch;
globalThis.fetch = async path => new Response(readFileSync(new URL("../public/" + path,import.meta.url)));
const graph = await loadGraph();
const { meta } = await readPack("vehicles/fleet.bin");
globalThis.fetch = originalFetch;
const kinds = {};
for (const [id,m] of Object.entries(meta)) {
  const spec = specOf(id), zs = m.hubs.map(h => h[2]);
  kinds[id] = { id, spec, front: Math.max(...zs), rear: Math.min(...zs), width: spec.width,
    nose: m.hi[2], tail: m.lo[2], length: m.hi[2]-m.lo[2], radius: spec.wheelRadius,
    bar: id === "patrulla_ssc", discs: [] };
}
const edges = [[785,1684],[645,1712],[465,1750]].map(([x,z]) =>
  graph.nearest(x,z,10,e => e.name === "Calle Coahuila").edge);
const measured = [7.45,7.60];

function place(c, path, s, speed, pace) {
  const p = {};
  path[0].at(s,p);
  c.x = p.x-p.dx*c.kind.front;
  c.z = p.z-p.dz*c.kind.front;
  c.heading = Math.atan2(p.dx,p.dz);
  c.speed = speed;
  Object.assign(c.ai,{ path, s, v:speed, hx:p.x, hz:p.z, pace });
}

function alongStreet(edges, lane) {
  const path = [];
  for (const e of edges) {
    const piece = lanePiece(e,1,lane);
    if (path.length) path.push(curvePiece(path.at(-1),piece,e.a));
    path.push(piece);
  }
  return path;
}

async function crossing(signal = false, count = 2) {
  const list = new Map(), node = edges[0].b, x = graph.nodes[2*node], z = graph.nodes[2*node+1];
  // No signal on the recorded block. Add a controlled red phase for the
  // stopping test only, using the same phase clock and pole lookup as play.
  if (signal) list.set("1,3",{ cx:1, cz:3, x, z, data:{ pk:[PROP.SIGNAL], pp:[0,0], cs:[] } });
  const handlers = new Map();
  const g = { graph, vehicle:"deportivo", mode:"drive", input:{ x:0 }, walkers:[],
    collider:{ dynamic:[], floor:()=>0, sweep:()=>1 }, camera:new PerspectiveCamera(64,16/9),
    focus:new Vector3(758,0,1689), speed:0, heading:-1.38, quality:{ tier:"high", traffic:count },
    chunks:{ list, onAdd:[], onRemove:[] }, on(name,fn){handlers.set(name,fn);},
    emit(name,value){handlers.get(name)?.(value);} };
  const cars = new Set();
  const fleet = { kinds, cars, commit(){}, quads:{ end(){} },
    add(id,state) {
      const c = new Car(kinds[id],cars.size,state,null,0);
      cars.add(c);
      return c;
    },
    remove(c) { cars.delete(c); },
  };
  const system = await createTraffic(g,fleet,() => !!g.busy);
  const random = Math.random;
  let seed = 44;
  try {
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
    system.update(.01);
  } finally { Math.random = random; }
  assert.equal(cars.size,count);
  const pair = [...cars];
  function reset(distance = 1, speed = 1.08) {
    for (const [lane,c] of pair.entries()) {
      const path = alongStreet(edges,lane);
      c.kind = kinds[lane ? "sedan" : "suv"];
      place(c,path,path[0].len-distance,speed,measured[lane]/path[0].limit);
    }
  }
  if (count === 2) reset();
  // Start with exactly 17 s of red ahead, independent of cycle length.
  env.uTime.value = CYCLE-17-x*.045-z*.03;
  function step(seconds, hz = 20, expected = count) {
    for (let i=0; i<seconds*hz; i++) {
      env.uTime.value += 1/hz;
      system.update(1/hz);
    }
    assert.equal(cars.size,expected);
  }
  return { pair, g, fleet, reset, step };
}

test("a gap opens for Orizaba without cutting in front of Coahuila's moving queue", async () => {
  // Four westbound cars used to reserve the whole staggered junction
  // in succession. Record when a waiting taxi actually enters the turn.
  for (const hz of [20,60]) for (const busy of [false,true]) {
    const { g, pair, step } = await crossing(false,5);
    g.focus.set(979,0,1606);
    g.heading=.23;
    g.camera.position.set(976,4,1593);
    g.camera.lookAt(986,0,1640);
    g.camera.updateMatrixWorld();
    g.busy = busy;
    const taxi = pair.at(-1);
    for (const [i,c] of pair.entries()) {
      const through = c === taxi;
      const street = (through ? [26118,20162] : [26115,26116,590,591]).map(id=>graph.edges[id]);
      assert(street.every(e => e.name === (through ? "Calle Orizaba" : "Calle Coahuila")));
      const path = alongStreet(street,through ? 0 : 1);
      c.kind = kinds[through ? "taxi_rosa" : "sedan"];
      place(c,path,path[0].len - (through ? 1.7 : 4+i*21),through ? 0 : 7.2,1);
    }
    let claim, entered;
    for (let i=0;i<20*hz;i++) {
      step(1/hz,hz);
      if (taxi.ai.claim) claim ??= i/hz;
      if (!taxi.ai.path[0].edge) entered ??= i/hz;
      for (const c of pair) if (c !== taxi) assert(Math.hypot(taxi.x-c.x,taxi.z-c.z)>5);
      if (taxi.z > 1652) break;
    }
    assert(taxi.z > 1652, "driver still waiting");
    if (busy) assert(claim >= 4.9 && entered > 9, "leave scripted traffic alone");
    else assert(claim > 1 && claim < 1.2 && entered >= 4.8 && entered < 6,
      "wait for committed traffic but take the next gap");
  }
});

test("An opening appears before the next Coahuila crossing at 20 and 60 Hz", async () => {
  for (const rate of [20,60]) {
    const { pair:[inside,kerb], step } = await crossing();
    step(16,rate);
    const gap = (inside.x-kerb.x)*Math.sin(kerb.heading) + (inside.z-kerb.z)*Math.cos(kerb.heading);
    assert.ok(gap > 16 && gap < 19);
    assert.ok(inside.speed < 7.2*1.15 && kerb.speed > 7.2*.85);
    for (const c of [inside,kerb]) assert.equal(c.ai.path[0].edge,edges[1]);
  }
});

test("Missions, timed drivers, reserved streets and sirens retain the original pace", async () => {
  const { pair, step, reset, g, fleet } = await crossing();
  for (const mode of ["turno","taxi","race","reserved","siren"]) {
    reset();
    if (mode === "race") fleet.pilot = () => {};
    else if (mode === "reserved") trafficReservations.set(fleet,{ lanes:[], giveWay:()=>false });
    else if (mode === "siren") { g.vehicle = "patrulla_ssc"; prefs.siren = true; }
    else g.missionDrive = {kind:mode};
    try {
      step(16);
      for (const [i,c] of pair.entries()) assert.ok(Math.abs(c.speed-measured[i]) < .01, mode);
    } finally {
      prefs.siren = false;
      fleet.pilot = g.missionDrive = undefined;
      trafficReservations.delete(fleet);
    }
  }
});

test("A night race limits new arrivals and releases that limit without removing live traffic", async () => {
  const { pair, g, fleet, step } = await crossing(false, 5);
  const random = Math.random;
  let seed = 374;
  try {
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
    g.quality.traffic = 15;
    fleet.pilot = () => {};
    g.emit("teleport");
    step(.05,20,9);
    // Already visible cars remain even if the quality limit drops.
    g.quality.traffic = 10;
    step(.1,20,9);
    for (const c of pair) assert(fleet.cars.has(c));
    fleet.pilot = undefined;
    g.emit("teleport");
    step(.05,20,10);
    // A cut with reserved lanes (the Roma race) keeps its full street cast.
    g.quality.traffic = 15;
    fleet.pilot = () => {};
    trafficReservations.set(fleet,{ lanes:[], occupied:()=>false, giveWay:()=>false });
    g.emit("teleport");
    step(.05,20,15);
  } finally {
    Math.random = random;
    trafficReservations.delete(fleet);
  }
});

test("Both lanes stop before a red light and continue on green", async () => {
  const { pair, reset, step } = await crossing(true);
  reset(26,7.2);
  step(10);
  const stopped = new Set();
  for (let i=0; i<100; i++) {
    step(.05);
    for (const c of pair) {
      if (!c.speed) stopped.add(c);
      assert.ok(c.ai.red && c.speed < .05);
      assert.equal(c.ai.path[0].edge,edges[0]);
      assert.ok(c.ai.s + c.kind.nose - c.kind.front < c.ai.path[0].len);
    }
  }
  assert.equal(stopped.size,2);
  step(7);
  for (const c of pair) assert.ok(c.speed > 4);
});

test("two queues of seven cars still get through on one green", async () => {
  const { pair, step, g, fleet } = await crossing(true,14);
  const x = graph.nodes[2*edges[0].b], z = graph.nodes[2*edges[0].b+1];
  g.focus.set(x+23,0,z-4);
  g.camera.position.set(x+138,2,z-28);
  g.camera.lookAt(x,0,z);
  g.camera.updateMatrixWorld();
  for (const [i,c] of pair.entries()) {
    c.kind = kinds[i%3 ? "sedan" : "suv"];
    const path = alongStreet(edges,i%2);
    place(c,path,path[0].len-30-Math.floor(i/2)*9,6.7,(i%3 ? 7.2 : 7)/path[0].limit);
  }
  let meanWait = 0;
  for (let i=0;i<33*20;i++) {
    step(.05);
    for (const [j,c] of pair.entries()) {
      assert(fleet.cars.has(c),"traffic must cross, never despawn");
      if (i<17*20) assert.equal(c.ai.path[0].edge,edges[0],"respect the red phase");
      if (c.speed < .3) meanWait += .05/pair.length;
      if (j>=2) assert(c.reach(pair[j-2].x,pair[j-2].z) > 2.2,"leave space in the queue");
    }
  }
  assert(pair.every(c=>c.ai.path[0].edge !== edges[0]));
  assert(meanWait < 10,"keep the average delay under ten seconds");
});

test("A single lane, a minibus and police keep their assigned speeds", async () => {
  const { pair:[a,b], reset, step } = await crossing();
  const { edge } = graph.nearest(620,1645,10,e => e.name === "Calle Tapachula");
  assert.equal(edge.fwd,1);
  const piece = lanePiece(edge,1,0);
  place(a,[piece],12,5,.87);
  step(12);
  assert.ok(Math.abs(a.speed-piece.limit*.87) < .01);
  reset();
  a.kind = kinds.patrulla_ssc;
  b.kind = kinds.pesero;
  step(16);
  assert.ok(Math.abs(a.speed-measured[0]*1.08) < .01);
  assert.ok(Math.abs(b.speed-measured[1]) < .01);
});

test("An inside driver waits for a pedestrian without blocking the kerb lane", async () => {
  const { pair:[inside,kerb], reset, step, g } = await crossing();
  reset(64,7.2);
  const walker = { on:true };
  inside.ai.path[0].at(inside.ai.s+22,walker);
  g.walkers.push(walker);
  step(7);
  assert.equal(inside.speed,0);
  assert.ok(inside.reach(walker.x,walker.z) > .35 && kerb.speed > 5);
  walker.on = false;
  step(4);
  assert.ok(inside.speed > 4);
});

function followAt(g, car, distance) {
  g.focus.set(car.x-distance*Math.sin(car.heading),0,car.z-distance*Math.cos(car.heading));
  g.speed = car.speed + 1.4;
  g.heading = car.heading;
}

test("A horn tap opens a Coahuila passing gap without steering or braking the leader", async () => {
  for (const rate of [20,60]) {
    const { pair:[inside,kerb], reset, g, step } = await crossing();
    reset(94,7.2);
    g.emit("horn",true);
    g.emit("horn",false);
    for (let i=0; i<4*rate; ++i) {
      followAt(g,inside,12.2-1.4*i/rate);
      const before = kerb.speed;
      step(1/rate,rate);
      assert.ok(inside.speed >= 7.2 && !inside.right && !inside.left);
      assert.ok((before-kerb.speed)*rate <= 1.450001 && kerb.speed > 3.2);
      assert.equal(kerb.ai.pull,0);
      if (i===0) assert.ok(kerb.left && kerb.right && kerb.brake > 0);
      if (i>=rate) assert.ok(!kerb.left && !kerb.right);
    }
    const gap = (inside.x-kerb.x)*Math.sin(kerb.heading) + (inside.z-kerb.z)*Math.cos(kerb.heading);
    assert.ok(gap+inside.kind.tail-kerb.kind.nose > kinds.deportivo.length+2.4);
    step(4,rate);
    assert.ok(kerb.speed > 6 && kerb.speed < 7.2);
  }
});

test("A short beep just before the pair clears the crossing waits for both rear axles", async () => {
  const { pair:[a,b],g } = await crossing();
  // Ángel drive, driver 54 just reached the straight and 109 follows
  // in the outside lane. The other vehicle is almost 3 m back by release.
  a.kind = kinds.taxi_rosa;
  const road = edges.slice(1);
  const inner = alongStreet(road,0), outer = alongStreet(road,1);
  for (const condition of ["free","expired","reset","busy","swerved","person"]) {
    const c = createCourtesy(g,[a.ai,b.ai]);
    place(a,inner,2.1,7.6,1);
    place(b,outer,.3,6.6,1);
    a.ai.holds.push({});
    b.ai.holds.push({});
    followAt(g,a,9.6);
    c.update(.05,true,true);
    assert(!c.yielding);
    a.ai.holds.pop();
    c.update(.4,false,true);
    assert(!c.yielding);
    if (condition === "reset") c.reset();
    if (condition === "expired") c.update(.8,false,true);
    if (condition === "busy") c.update(.1,false,false);
    if (condition === "swerved") { followAt(g,b,11); c.update(.1,false,true); }
    b.ai.holds.pop();
    place(a,inner,8.9,7.9,1);
    place(b,outer,6,6.4,1);
    followAt(g,a,9.75);
    if (condition === "person") g.crossing = [{ x:a.x, z:a.z }];
    c.update(.35,false,true);
    assert.equal(c.yielding === b.ai,condition === "free",condition);
    g.crossing = [];
  }
});

test("A courtesy lift is declined in the wrong lane, near a follower, a crossing or a bend", async () => {
  const { pair:[inside,kerb], g, reset } = await crossing();
  reset(94,7.2);
  const a = inside.ai, b = kerb.ai, drivers = [a,b];
  const ask = () => {
    const c = createCourtesy(g,drivers);
    c.update(.05,true,true);
    return c;
  };
  followAt(g,kerb,12);
  assert.ok(!ask().yielding);
  followAt(g,inside,12);
  const follower = { ...b, s:b.s-12, car:{ ...kerb, x:kerb.x-12*Math.sin(kerb.heading), z:kerb.z-12*Math.cos(kerb.heading) } };
  drivers.push(follower);
  assert.ok(!ask().yielding);
  drivers.pop();
  const walker = { on:true };
  a.path[0].at(a.s+12,walker);
  g.walkers.push(walker);
  assert.ok(!ask().yielding);
  walker.on = false;
  for (const danger of [[8,999,false,0],[999,20,false,0],[999,999,true,0],[999,999,false,.9]]) {
    const c = ask();
    assert.ok(c.yielding === b);
    assert.equal(c.limit(b,...danger),Infinity);
    assert.ok(!c.yielding && !c.blink(b));
  }
  const active = ask();
  active.update(.05,false,false);
  assert.ok(!active.yielding && !active.blink(b));
  reset(26,7.2);
  followAt(g,inside,12);
  assert.ok(!ask().yielding);
  const { edge } = graph.nearest(465,-166,6,e => e.name === "Avenida Paseo de la Reforma" && e.fwd === 2);
  for (const [lane,c] of [inside,kerb].entries()) place(c,[lanePiece(edge,1,lane)],20,8,1);
  followAt(g,inside,12);
  assert.ok(!ask().yielding);
});

test("Orizaba leaves space to turn through the bends but keeps cars on the straight", async () => {
  // One continuous street edge contains three sharp changes of direction.
  // A junction-only filter used to leave parked vehicles inside these bends.
  const bays = [
    [912.6,1182.8,3.4], [896.8,1137.6,3.4],
    [905.2,1160.1,2.5], [903.8,1154.7,4.2], [906.2,1150.1,4.2],
  ];
  const x=768, z=1280, data={
    cp:bays.flatMap(([a,b])=>[50*(a-x),50*(b-z)]),
    cr:bays.map(([, ,h])=>h*32768/Math.PI), cs:bays.map(()=>0), pk:[], pp:[],
  };
  const list=new Map([["1,2",{x,z,cx:1,cz:2,data}]]);
  const cars=new Set();
  const fleet={kinds,cars,commit(){},quads:{end(){}},
    add(id,state) {
      const c=new Car(kinds[id],cars.size,state,null,0);
      cars.add(c);
      return c;
    },
    remove(c){cars.delete(c);},
  };
  const g={
    graph, walkers:[], mode:"walk", input:{}, heading:0, speed:0,
    quality:{tier:"high",traffic:0}, focus:new Vector3(919,0,1174),
    chunks:{list,onAdd:[],onRemove:[]}, camera:new PerspectiveCamera(64,16/9),
    collider:{dynamic:[],floor:()=>0,sweep:()=>1}, on(){}, emit(){},
  };
  const traffic=await createTraffic(g,fleet);
  traffic.update(.04);
  for (const [i,[a,b]] of bays.entries()) {
    const present=[...cars].some(c=>c.tag==="kerb" && Math.hypot(c.x-a,c.z-b)<.1);
    assert.equal(present,i<2,"bay at "+a+", "+b);
  }
});

test("each Florencia approach can turn onto three separate Reforma lanes at the Ángel", () => {
  const g={graph};
  index(g);
  const approaches=new Set();
  for (const [x,z] of [[25.5,67.5],[39.6,66.5]]) {
    const {edge}=graph.nearest(x,z,10,e=>e.name==="Calle Florencia" && e.fwd===3);
    approaches.add(edge);
    const lanes=[];
    for (let i=0;i<3;++i) {
      const [bend,next]=follow(g,lanePiece(edge,1,i),.001);
      assert(bend.turn>.6);
      assert.equal(next.edge.name,"Avenida Paseo de la Reforma");
      lanes.push(next.lane);
    }
    assert.deepEqual(lanes,[0,1,2]);
  }
  assert.equal(approaches.size,2);
});
