// Sweep a front and rear bumper through the parking strip on Calle Orizaba.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";
import { Matrix4, Vector3 } from "three";

const src = new URL("../src/", import.meta.url);
const load = path => import(new URL(path + ".ts", src));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) id += ".ts";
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
const motion = { matches: false };
globalThis.matchMedia = q => q.includes("reduced-motion") ? motion : { matches: false };
globalThis.fetch = async path => new Response(readFileSync(new URL("../public/" + path, import.meta.url)));
const { World } = await load("world/collide");
const { readTile } = await load("world/terrain");
const { loadGraph } = await load("core/graph");
const { Placer, KINDS, STRIDE } = await load("world/furniture-place");
(await load("v2/vehicles/extra_drivable_vehicles")).registerExtraDrivableVehicles();
const { parkingProps } = await load("world/parking-props");
hooks.deregister();
const collider = new World(), graph = await loadGraph();
const blocks = [];
for (const cz of [1, 2]) {
  const tile = await readTile({cx:1, cz, size:512});
  collider.add(tile);
  blocks.push(new Placer({ graph, collider }, []).build(tile));
}
const marks=[];
for (const b of blocks) for (let i=0; i<b.n; i++) {
  const kind=KINDS[b.kind[i]].models;
  if (!["bucket","crate","cone"].includes(kind)) continue;
  const j=i*STRIDE;
  marks.push({kind,x:b.data[j],z:b.data[j+2],rot:b.data[j+3]});
}
const hit = (kind, x, z) => marks.find(q=>q.kind===kind && Math.hypot(q.x-x,q.z-z)<.01);
const crate=hit("crate",846.786,1033.985), cone=hit("cone",838.758,1000.745);
const bucket=marks.find(p=>p.kind==="bucket");
assert(crate && cone && bucket, "real placements");

function session(p, {hz=60, speed=20, calm=false, reverse=false, side=.67, vehicle="deportivo", silent=false}={}) {
  const dt=1/hz, frames=[], listeners={}, taps=[];
  const param={setValueAtTime(){},exponentialRampToValueAtTime(){}};
  const context={
    currentTime:0,
    createGain(){return {gain:param,connect(){},disconnect(){}}},
    createOscillator(){
      return {frequency:param,connect(target){return target},start(t){taps.push(t)},stop(){this.onended()},disconnect(){}};
    },
  };
  const g={
    mode:"drive", focus:new Vector3(), heading:.23719 + (reverse ? Math.PI : 0),
    speed, vehicle, collider, on:(k,v)=>listeners[k]=v,
    soundBus:()=>silent?null:{context,local:{}},
  };
  const u=Math.sin(.23719),v=Math.cos(.23719);
  const tick=(d, offset=side)=>{
    g.focus.set(p.x+u*d-v*offset,0,p.z+v*d+u*offset);
    context.currentTime+=dt;
    stage.update(dt);
  };
  const refill = slot=>{
    stage.begin();
    if (slot !== null) stage.show(slot,p.kind,p.x,p.z,p.rot);
    stage.finish();
  };
  motion.matches=calm;
  const stage=parkingProps(g,{setMatrixAt(slot,m){
    assert(m instanceof Matrix4 && m.elements.every(Number.isFinite));
    assert(m.elements[13]>=-.001);
    frames.push({slot,m:m.clone()});
  }});
  refill(2);
  for(let i=0; i<=2*hz; i++) {
    tick(-6+i*speed*dt);
    if (i===Math.ceil(hz*.53)) refill(8);
  }
  return {frames,taps,g,tick,refill,listeners};
}

for (const p of [crate,cone,bucket]) {
  const calm=session(p,{calm:true}), last=calm.frames.at(-1).m;
  assert(calm.frames.length<=2);
  assert.equal(calm.taps.length,p===crate?3:2);
  for (const hz of [15,30,60,120]) {
    const normal=session(p,{hz});
    assert.equal(normal.taps.length,calm.taps.length);
    assert(normal.frames.length>6);
    assert.equal(normal.frames.at(-1).slot,8);
    assert(last.equals(normal.frames.at(-1).m));
    assert(normal.frames.some(({m})=>m.elements[13]>0));
    const count=normal.frames.length;
    normal.tick(40);
    assert.equal(normal.frames.length,count,"no ongoing uploads");
    normal.refill(null);
    normal.refill(16);
    assert.equal(normal.frames.length,count,"no old transforms in a fresh block");
  }
  assert(session(p,{speed:71.5,hz:15}).taps.length);
  assert(session(p,{speed:6,reverse:true,silent:true}).frames.length);
  assert.equal(session(p,{silent:true}).taps.length,0);
  assert.equal(session(p,{side:2.58}).frames.length,0,"lane clear");
  assert.equal(session(p,{side:.81,vehicle:"moto"}).frames.length,0);
  assert(session(p,{side:.3,vehicle:"moto"}).frames.length);
  const free=session(p,{side:5});
  free.tick(-5,0);
  free.listeners.teleport();
  free.tick(-2,0);
  assert.equal(free.frames.length,0,"no collision across travel");
  free.g.mode = "walk";
  free.g.vehicle = null;
  free.listeners.mode();
  free.tick(-6,0); free.tick(-2,0);
  assert.equal(free.frames.length,0,"walking doesn't carry the car's bumper");
}
console.log("PASS Orizaba parking markers · 3 models, forward and reverse, 4 rates, bike, mute, reduced motion and slot recycling");
