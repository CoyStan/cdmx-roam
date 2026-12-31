// node --test scripts/test-segunda-patrol.mjs
// One-way avenue along +Z. The player axes and the camera stay read-only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !id.endsWith(".ts")) id += ".ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href)) return next(url, ctx);
    const file = new URL(url);
    const source = transformSync(file.pathname, readFileSync(file,"utf8")).code;
    return {format:"module", shortCircuit:true, source};
  },
});
const { createPatrol } = await import("../src/drive/patrol.ts");
const { curbStop, HAIL_INTERVAL } = await import("../src/drive/stops.ts");
hooks.deregister();

function street() {
  const edge = { length: 2000, cls: 2, lane: 3, fwd: 1, back: 0 };
  const listeners = new Map();
  const g = {
    mode: "drive", heading: 0, speed: 0, focus: { x:0, z:0 }, walkers: [],
    input: Object.freeze({ gas:0, y:0, x:.27, brake:0 }),
    graph: {
      around: () => [edge],
      nearest: (x,z) => ({along: z+1000}),
      at: (e,s,out) => Object.assign(out, {x:0, z:s-1000, dx:0, dz:1}),
    },
    camera: { position: {x:0, z:-7}, matrixWorld:{elements:{8:0,10:-1}} },
    collider: { floor:()=>0, onRoad:()=>true, sweep:()=>1, resolve:()=>false },
    on: (name,fn) => listeners.set(name,fn),
  };
  const cars = new Set();
  const kind = {id:"patrulla_ssc", spec:{wheelRadius:.34, accel:9, brake:15},
    width:1.85, length:4.5, nose:2.25, discs:[{z:-1.2,r:1},{z:1.2,r:1}]};
  function add(id,state="ai",x=0,z=0) {
    const c = {kind:{...kind,id}, state, x, z, speed:0, heading:0, spin:0,
      reach(x,z) { return Math.hypot(x-this.x,z-this.z)-2; }};
    cars.add(c);
    return c;
  }
  const fleet = {cars,add,kinds:{patrulla_ssc:kind},remove:c=>cars.delete(c)};
  const patrol = createPatrol(g, fleet, () => g.busy);
  const take = () => patrol.report(add("sedan","player"),true);
  const tick = (frames, rejoin) => { for (let i=0;i<frames;i++) patrol.update(.05,rejoin); };
  return { g, fleet, patrol, add, tick, take, travel:() => listeners.get("teleport")() };
}

test("Normal driving, bicycles, a scrape and the same contact twice leave free roam quiet", () => {
  const {g,patrol,tick,add} = street();
  const a=add("sedan"), b=add("vocho");
  patrol.report(add("ecobici"),true);
  patrol.report(a);
  patrol.report(a);
  tick(204);
  patrol.report(b);
  assert.equal(g.pursuit,undefined);
  patrol.report(a);
  assert.equal(g.pursuit.phase,"chase");
});

test("Patrol dispatch respects missions, cutscenes, racing, props and traffic capacity", () => {
  const {g,patrol,add,take,tick,fleet} = street();
  for (const kind of ["turno","taxi","barrido","cinema","parcel"]) {
    g.missionDrive = {kind};
    take();
    assert.equal(g.pursuit,undefined);
  }
  g.missionDrive=undefined;
  fleet.pilot=()=>{};
  take();
  fleet.pilot=undefined;
  g.busy=true;
  take();
  g.busy=false;
  patrol.report({...add("sedan"),ghost:true},true);
  patrol.report({...add("sedan"),stored:true},true);
  assert.equal(g.pursuit,undefined);
  fleet.add=()=>undefined;
  take(); tick(60);
  assert(!g.pursuit.unit);
  g.busy=true; tick(1);
  assert.equal(g.pursuit,undefined);
});

test("A stationary driver receives a warning, keeps the car and gets a quiet interval", () => {
  const {g,take,tick,fleet} = street();
  take();
  tick(10);
  const unit=g.pursuit.unit;
  assert(unit && unit.z < -20 && unit.flash);
  const progress=g.pursuit.progress;
  g.paused=true; tick(240);
  g.paused=false; g.photo=true; tick(240);
  assert.equal(g.pursuit.progress, progress);
  g.photo=false; tick(51);
  assert.equal(g.pursuit.phase,"stopped");
  assert.equal(unit.flash,0);
  assert.equal(g.mode,"drive");
  assert.equal(g.input.x,.27);
  let released;
  tick(55,c=>{released=c;return true;});
  assert.equal(released,unit);
  assert(fleet.cars.has(unit));
  assert.equal(g.pursuit,undefined);
  take(); assert.equal(g.pursuit,undefined);
  tick(240);
  take(); assert.equal(g.pursuit.phase,"chase");
});

test("A cruiser already on the avenue takes the call, follows turns, searches and reacquires", () => {
  const {g,patrol,add,tick,travel,fleet} = street();
  const car=add("patrulla_ssc","ai",0,-22);
  car.ai={}; car.speed=9;
  g.speed=13;
  patrol.report(car);
  tick(8);
  assert.equal(g.pursuit.unit,car);
  assert.equal(car.ai,null);
  assert.equal(fleet.cars.size,1);
  for(let i=0;i<75;i++) {
    g.focus.x+=.18; g.focus.z+=.625;
    tick(1);
  }
  assert(car.x>1 && car.z>8 && car.spin>0);
  g.collider.sweep=()=>0;
  tick(20);
  assert.equal(g.pursuit.phase,"search");
  g.collider.sweep=()=>1;
  tick(1);
  assert.equal(g.pursuit.phase,"chase");
  travel();
  assert.equal(g.pursuit,undefined);
  assert.equal(fleet.cars.size,0);
});

test("No new car pops into the rear view, a queue or a group of pedestrians", () => {
  for (const reason of ["rear","blocked","crowd","wall","outside"]) {
    const {g,add,take,tick} = street();
    if (reason==="rear") g.camera.matrixWorld.elements[10]=1;
    if (reason==="blocked") add("pesero","ai",0,-29);
    if (reason==="crowd") g.walkers=[{x:0,z:-30,on:true}];
    if (reason==="wall") g.collider.resolve=()=>true;
    if (reason==="outside") g.collider.onRoad=()=>false;
    take(); tick(20);
    if (reason==="crowd" || reason==="blocked")
      assert(g.pursuit.unit.z < -36, "use another clear lane farther back");
    else assert.equal(g.pursuit.unit,undefined,reason);
  }
});

test("Losing sight for long enough ends the chase. A cut-in never moves the player", () => {
  const {g,take,add,tick} = street();
  g.speed=18; take(); tick(7);
  const unit=g.pursuit.unit, z=unit.z;
  add("pesero","ai",0,z+5);
  tick(20);
  assert(unit.z-z<.5 && unit.speed===0);
  assert.deepEqual(g.focus,{x:0,z:0});
  g.collider.sweep=()=>0;
  tick(30);
  assert.equal(g.pursuit.phase,"search");
  tick(83);
  assert.equal(g.pursuit.phase,"escaped");
  assert.equal(unit.flash,0);
  tick(48);
  assert.equal(g.pursuit,undefined);
});

function bus(platform=false) {
  const car={x:0,z:8,heading:0};
  return {car, path:[{edge:{},len:80}], s:10, v:6, hx:0, hz:10, bus:platform,
    holds:[], red:false, hurt:0, yieldFor:0};
}
function rider(x=-3,z=30,platform=false) {
  return {on:true, x,z,hail:{age:HAIL_INTERVAL,platform}};
}

test("The closest right-curb hail gets one pesero, a brief stop and a cooldown", () => {
  const d=bus(), near=rider();
  assert.equal(curbStop(d,[rider(3,24),rider(-3,37),near],0,.1),20);
  assert.equal(d.pickup.passenger,near);
  assert.equal(near.hail.age,0);
  assert(Number.isFinite(near.hail.bearing));
  assert.equal(curbStop(bus(),[near],.1,.1),Infinity);
  d.s=30; d.v=0;
  for(let i=0;i<22;i++) assert.equal(curbStop(d,[near],4+i*.1,.1),0);
  assert.equal(curbStop(d,[near],6.2,.1),Infinity);
  d.v=6; assert.equal(curbStop(d,[rider(-3,50)],10,.1),Infinity);
});

test("Only platforms stop a Metrobús. Do not block junctions, slam brakes or serve a recycled slot", () => {
  assert.equal(curbStop(bus(true),[rider()],0,.1),Infinity);
  const d=bus(true), w=rider(3,32,true);
  assert.equal(curbStop(d,[w],0,.1),22);
  w.hail=rider().hail;
  assert.equal(curbStop(d,[w],1,.1),Infinity);
  for (const b of [Object.assign(bus(),{holds:[{entry:null}]}),Object.assign(bus(),{yieldFor:1}),
      Object.assign(bus(),{v:19}),Object.assign(bus(),{hurt:2}),Object.assign(bus(),{s:58})])
    assert.equal(curbStop(b,[rider()],0,.1),Infinity);
});
