// The real worker runs synchronously here. All three drives still exercise
// the game's street graph, directed planner, continuous GPS and car model.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const load = id => import(new URL(id + ".ts", src));
const hooks = registerHooks({
  resolve(id, context, next) {
    if (!id.startsWith(".") || !context.parentURL?.startsWith(src.href)) return next(id, context);
    const url = new URL(id, context.parentURL);
    if (!url.pathname.endsWith(".json")) url.pathname += ".ts";
    return { shortCircuit:true, url:url.href };
  },
  load(url, context, next) {
    const file = new URL(url);
    if (url.endsWith("/scripts/region.json"))
      return { shortCircuit:true, format:"module", source:"export default " + readFileSync(file,"utf8") };
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/route-driver.ts")) return next(url, context);
    // No traffic signal rendering, car paint or global shader clocks are
    // needed when checking the baked parking slots.
    if (url.endsWith("/world/furniture.ts")) return { shortCircuit:true, format:"module", source:"" };
    if (url.endsWith("/core/env.ts")) return { shortCircuit:true, format:"module", source:"export const env={}, detailedStreets=false" };
    if (url.endsWith("/drive/fleet.ts")) return { shortCircuit:true, format:"module", source:"export const pickTone=()=>null" };
    let source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : transformSync(file.pathname,readFileSync(file,"utf8")).code;
    if (url.endsWith(".worker.ts?worker")) source = "const self = {};\n" + source + `
      export default class {
        postMessage(data) {
          self.postMessage = reply => this.onmessage({ data:reply });
          self.onmessage({ data });
        }
        terminate() {}
      }`;
    return { shortCircuit:true, format:"module", source };
  },
});
const { createTestDriver } = await import("./route-driver.ts");
const { loadGraph } = await load("core/graph");
const { createNavigator } = await load("core/navigation");
const { advance, createBody, STEP, clamp } = await load("drive/body");
const { vehicleOf } = await load("drive/catalog");
const { createTraffic, reserveTaxiParking } = await load("drive/traffic");
const { World } = await load("world/collide");
const { readTile } = await load("world/terrain");
hooks.deregister();
const read = file => readFileSync(new URL("../public/" + file,import.meta.url));
const realFetch = globalThis.fetch;
globalThis.fetch = async path => new Response(read(path));
const graph = await loadGraph(), world = new World();
const { heroes } = JSON.parse(read("landmarks/landmarks.json"));
await world.load(heroes);
// Reforma passes the Senate. Its old field extends into two lanes, but the
// streamed city replaces that field with the building's exact V2 contours.
for (const [id,polygons] of JSON.parse(gunzipSync(read("landmarks/v2-walls.bin")))) {
  for (const polygon of polygons) for (const ring of polygon) {
    let x = 0, z = 0;
    for (let i=0; i<ring.length; i+=2) {
      ring[i] = (x += ring[i])/1000;
      ring[i+1] = (z += ring[i+1])/1000;
    }
  }
  world.addLandmarkWalls(polygons,heroes.find(h => h.id===id));
}
const nav = createNavigator(graph, { isDriving:() => true, entrance:point => ({...point,radius:6}) });
const { spec, topKmh } = vehicleOf("taxi_rosa");
const start = {x:1492.08,z:-849.32,heading:-.1605};
const targets = [
  { name:"Vera", x:925.84, z:1331.14, heading:-2.9159 },
  { name:"Lola", x:-34.45, z:40.33, heading:.8647 },
  { name:"Tere", x:2771.09, z:-804.46, heading:1.4107 },
];
function plan(target) {
  nav.clearRoute();
  nav.update(start.x,start.z,start.heading,0);
  nav.setDestination(target);
  assert.equal(nav.snapshot.status,"active");
  return nav.snapshot.route;
}
const tiles = new Map();
for (const target of targets) {
  const {points} = plan(target);
  for (let i=1; i<points.length; i++) {
    const a = points[i-1], b = points[i];
    const count = Math.ceil((b.distanceM-a.distanceM)/8);
    for (let j=0; j<=count; j++) for (const dx of [-10,10]) for (const dz of [-10,10]) {
      const cx = Math.floor((a.x+(b.x-a.x)*j/count+dx)/512);
      const cz = Math.floor((a.z+(b.z-a.z)*j/count+dz)/512);
      const key = cx+","+cz;
      if (!tiles.has(key)) {
        const tile = await readTile({cx,cz,size:512});
        tiles.set(key,tile);
        world.add(tile);
      }
    }
  }
}
globalThis.fetch = realFetch;

// Same pedal cap, smoothing and 120 Hz steering response as driving.ts.
function drive(body,input,guide,dt,stop=false) {
  const ease = r => 1 - Math.exp(-dt*r);
  const excess = body.forward - (guide?.speed ?? Infinity);
  const gas = stop || guide?.speed <= .01 ? 0 : body.forward > 0 ? clamp(.1-excess*.55,0,1) : 1;
  const brake = stop ? 1 : excess > .3 ? clamp(excess*.28,0,.86) : 0;
  input.throttle += (gas-input.throttle)*ease(gas>input.throttle?6:14);
  input.brake += (brake-input.brake)*ease(brake>input.brake?11:20);
  if (gas < .02 && input.throttle < .05) input.throttle=0;
  if (brake < .02 && input.brake < .05) input.brake=0;
  const steer = guide?.steer ?? 0;
  const unwind = Math.abs(steer) < Math.abs(input.steer) || steer*input.steer < 0;
  input.steer += (steer-input.steer)*ease(unwind ? 17 : body.catchTime>0 ? 11 : 8);
  for (let i=0; i<Math.round(dt/STEP); i++) advance(body,spec,topKmh/3.6,input);
}
const pedals = () => ({ throttle:0, brake:0, steer:0, handbrake:false });

function run(target,hz) {
  const route = plan(target), help = createTestDriver(graph,"taxi");
  const body = createBody(start.x,start.z,start.heading), input = pedals();
  const dt = 1/hz;
  let peak = 0, minimum = Infinity, brake = false, offRoad = 0, badWheel = 0, hits = 0;
  let done = false, last = 0, speed = 0, contact = 0;
  for (let i=0;i<hz*450;i++) {
    const state = nav.update(body.x,body.z,body.heading,dt);
    speed = Math.hypot(body.vx,body.vz);
    const cmd = help.update(state,body.x,body.z,body.heading,speed,0);
    if (state.remainingM <= 9) brake = true;
    if (!brake) {
      assert.ok(state.route === route,"unexpected route replacement");
      if (!cmd) assert.fail("lost steering at "+state.progressM.toFixed(1)+" m, "+body.x.toFixed(1)+", "+body.z.toFixed(1));
      assert.ok(Math.abs(cmd.steer)<=1 && cmd.speed>=0 && cmd.speed<=17);
      peak = Math.max(peak,speed);
      minimum = Math.min(minimum,cmd.speed);
    }
    if (state.progressM >= last+1) {
      last = state.progressM;
      const s = Math.sin(body.heading), c = Math.cos(body.heading);
      const road = (f,r) => world.floor(body.x+f*s-r*c,body.z+f*c+r*s,.15) < .05;
      if (!road(0,0)) offRoad++;
      for (const f of [spec.axles.front,spec.axles.rear])
        for (const r of [spec.axles.face,-spec.axles.face]) if (!road(f,r)) badWheel++;
      for (const f of [0,1.35,-1.35]) {
        if (world.resolve({x:body.x+s*f,z:body.z+c*f},.88,.15,.45)) {
          if (!hits) contact = last;
          hits++;
        }
      }
    }
    drive(body,input,cmd,dt,brake);
    if (brake && body.forward<.8) {
      const gap = Math.hypot(body.x-target.x,body.z-target.z);
      console.log(target.name,hz,"Hz",Math.round(route.distanceM),"m",Math.round(i/hz),"s",
        "peak",peak.toFixed(1),"m/s, slow",minimum.toFixed(1),"m/s, stop",gap.toFixed(1),
        "m, heading",body.heading.toFixed(2));
      assert.ok(gap<11,"stopped by the passenger");
      assert.ok(Math.cos(body.heading-target.heading)>.75,"right way at arrival");
      assert.ok(peak>14 && minimum<8);
      assert.equal(hits,0,"taxi touched a static wall near "+contact+" m");
      assert.equal(offRoad,0,"body center on pavement");
      assert.equal(badWheel,0,"tyre on pavement");
      done = true;
      break;
    }
  }
  assert.ok(done,"did not reach "+target.name);
}

for (const hz of [20,30,60]) for (const target of targets) {
  test("Lafragua to "+target.name+" at "+hz+" Hz",()=>run(target,hz));
}

const street = { distanceM:280, points:[{ x:0,z:0,distanceM:0 },{ x:0,z:280,distanceM:280 }] };
const twoLanes = { nearest:() => ({dx:0,dz:1,edge:{fwd:2,back:0,lane:3.2}}) };
const other = (x,z,speed=0,heading=0) => ({
  x,z,heading,speed,state:"ai",kind:{ nose:2.2,tail:-2.2,length:4.4,width:1.92 },
});

function traffic(hz,roads,cars,tick) {
  const help = createTestDriver(roads,"taxi"), input = pedals();
  const state = { status:"active", route:street };
  const cab = createBody(roads ? -1.6 : 0,10,0);
  cab.vz = cab.forward = 16.5;
  let left = cab.x;
  for (let i=0; i<hz*13; i++) {
    tick?.(cab,i/hz,cars);
    state.progressM = cab.z;
    const cmd = help.update(state,cab.x,cab.z,cab.heading,cab.forward,0,cars);
    assert.ok(cmd);
    drive(cab,input,cmd,1/hz);
    left = Math.max(left,cab.x);
    for (const car of cars) {
      const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
      car.x += sin*car.speed/hz;
      car.z += cos*car.speed/hz;
      for (const f of [-1.32,0,1.32]) {
        const dx = cab.x+f*Math.sin(cab.heading)-car.x, dz = cab.z+f*Math.cos(cab.heading)-car.z;
        const side = Math.max(0,Math.abs(dx*cos-dz*sin)-car.kind.width/2);
        const along = Math.max(0,Math.abs(dx*sin+dz*cos)-car.kind.length/2);
        assert.ok(side**2+along**2>.88**2,"taxi touched traffic at "+i/hz+" s");
      }
    }
  }
  return { cab,left };
}
for (const hz of [20,60]) {
  test("the taxi brakes in a queue and resumes when it clears at "+hz+" Hz", () => {
    const { cab,left } = traffic(hz,twoLanes,[other(-1.6,48),other(1.6,47)],(b,t,queue) => {
      if (t===8) {
        assert.ok(Math.abs(b.forward)<.05 && b.z>36);
        for (const c of queue) c.speed = 8;
      }
    });
    assert.ok(cab.z>66 && left< -1.5);
  });
  test("the taxi passes with a free lane and returns at "+hz+" Hz",() => {
    const { cab,left } = traffic(hz,twoLanes,[other(-1.6,48,5)]);
    assert.ok(left>1 && cab.x< -1.4 && cab.z>160);
  });
  test("the taxi yields at a crossing and continues at "+hz+" Hz",() => {
    const { cab } = traffic(hz,undefined,[other(13,37,8,-Math.PI/2)]);
    assert.ok(cab.z>140);
  });
}

test("manual steering takes priority even in a queue and on a bend",() => {
  const help = createTestDriver(undefined,"taxi");
  const nav = { status:"active", progressM:55, route:{ distanceM:140,points:[
    {x:0,z:0,distanceM:0},{x:0,z:60,distanceM:60},{x:80,z:60,distanceM:140},
  ] } };
  const guided = help.update(nav,0,55,0,6,0);
  assert.ok(guided.corner && guided.steer < 0);
  const manual = help.update(nav,0,55,0,6,.7,[other(0,59)]);
  assert.ok(!manual.corner && manual.steer===.7 && manual.speed>0);
  assert.equal(help.update(nav,0,55,Math.PI,6,0),undefined);
  assert.equal(help.update(nav,28,55,0,6,0),undefined);
  assert.equal(help.update({...nav,status:"pending"},0,55,0,6,0),undefined);
  assert.equal(help.update({...nav,walkingM:6},0,55,0,6,0),undefined);
});

test("taking the wrong Reforma branch replaces the route and re-engages steering",() => {
  // Drive Tere's left turn while the dashboard is set for Vera's right.
  // The former only supplies input until the active navigator replans.
  const wrong = createNavigator(graph,{isDriving:()=>true});
  wrong.update(start.x,start.z,start.heading,0);
  wrong.setDestination(targets[2]);
  const old = plan(targets[0]), help = createTestDriver(graph,"taxi");
  const detour = createTestDriver(graph,"taxi"), body = createBody(start.x,start.z,start.heading);
  const input = pedals(), dt = 1/30;
  let free = false, changed = false;
  for (let i=0; i<30*45; i++) {
    const { x,z,heading,forward } = body;
    const state = nav.update(x,z,heading,dt);
    const cue = help.update(state,x,z,heading,forward,0);
    if (state.route !== old) {
      assert.equal(state.destination.name,"Vera");
      assert.ok(cue,"new route can be followed in the current lane");
      changed = true;
      if (state.progressM>80) break;
      drive(body,input,cue,dt);
    } else {
      free ||= !cue;
      const left = detour.update(wrong.update(x,z,heading,dt),x,z,heading,forward,0);
      assert.ok(left);
      drive(body,input,left,dt);
    }
  }
  wrong.dispose();
  assert.ok(free && changed && nav.snapshot.progressM>80,"let go before following the replacement route");
});

test("only the two narrow bends lose ambient parked cars, and only for the ride",async () => {
  const zones = [{x:724,z:722,radius:11},{x:852,z:1178,radius:17}];
  for (const area of zones) {
    const game = {
      mode:"drive", vehicle:"taxi_rosa", focus:{x:area.x-31,z:area.z}, graph, collider:world,
      chunks:{list:tiles,onAdd:[],onRemove:[]}, quality:{tier:"high",traffic:0},
      camera:{matrixWorld:{elements:new Float32Array(16)},fov:60,aspect:1.7},on() {},
    };
    const fleet = {
      cars:new Set(), kinds:new Proxy({}, {get:(_,id) => vehicleOf(id)?.spec ?? spec}),
      add(id,state) {
        const car = {kind:{...this.kinds[id],discs:[]},state,reach(x,z){return Math.hypot(x-this.x,z-this.z)}};
        this.cars.add(car);
        return car;
      },
      remove(car){this.cars.delete(car)}, commit(){},quads:{end(){}},
    };
    const traffic = await createTraffic(game,fleet);
    const blocked = () => [...fleet.cars].some(c => Math.hypot(c.x-area.x,c.z-area.z)<area.radius);
    const release = reserveTaxiParking(fleet,zones);
    traffic.update(.01);
    assert.ok(fleet.cars.size>0,"ordinary parking remains available");
    assert.ok(!blocked());
    const next = reserveTaxiParking(fleet,zones);
    release();
    traffic.update(.51);
    assert.ok(!blocked(),"finishing one ride cannot cancel a subsequent reservation");
    next();
    traffic.update(.51);
    assert.ok(blocked(),"normal parking returns when the trip ends");
  }
});
