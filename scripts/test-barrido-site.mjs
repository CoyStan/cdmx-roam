// node scripts/test-barrido-site.mjs
// Actual street graph, tiled geometry and fleet. Only image loading and
// the plate atlas canvas are stubbed. No browser, dev server or GL context.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { transformSync } from "rolldown/utils";
import { PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from "three";

const src = new URL("../src/",import.meta.url);
const read = id=>readFileSync(new URL("../public/"+id,import.meta.url));
const load = id=>import(new URL(id+".ts",src));
const code = source=>({format:"module",shortCircuit:true,source});
const hooks = registerHooks({
  resolve(id,ctx,next) {
    if (!id.startsWith(".") || !ctx.parentURL?.startsWith(src.href)) return next(id,ctx);
    const url = new URL(id,ctx.parentURL);
    if (!url.pathname.endsWith(".json")) url.pathname+=existsSync(url.pathname+".ts")?".ts":"/index.ts";
    return {shortCircuit:true,url:url.href};
  },
  load(url,ctx,next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url,ctx);
    if (url.endsWith("/core/asset.ts")) return code("export const asset = path => path");
    const file = new URL(url), text = readFileSync(file,"utf8");
    return code(url.endsWith(".json") ? "export default "+text : transformSync(file.pathname,text).code);
  },
});
const fetch = globalThis.fetch, doc = globalThis.document, image = TextureLoader.prototype.loadAsync, random = Math.random;
after(()=>{
  hooks.deregister(); globalThis.fetch=fetch;
  if (doc) globalThis.document=doc; else delete globalThis.document;
  TextureLoader.prototype.loadAsync=image; Math.random=random;
});
globalThis.fetch=async id=>new Response(read(id));
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
TextureLoader.prototype.loadAsync=async()=>new Texture();
let seed=42;
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);

const {START,PARK,LENS} = await load("turno/barrido/site");
const {DROP_OFF} = await load("turno/route");
const {fromCafe} = await load("turno/cafe/site");
const {passAt,createPass,SWEEP_AT} = await load("turno/barrido/car");
const {World} = await load("world/collide"), {readTile} = await load("world/terrain");
const {romaCanopy} = await load("world/roma-canopy");
const {loadGraph} = await load("core/graph"), {RoadRouter} = await load("core/navigation-router");
const {createFleet} = await load("drive/fleet"), {createTraffic,trafficReservations} = await load("drive/traffic");
const {seat}=await load("v2/vehicles/cdmx_traffic_variants");
const extras=(await load("v2/vehicles/extra_drivable_vehicles")).registerExtraDrivableVehicles();
const nostalgia=(await load("v2/vehicles/cdmx_nostalgia_vehicles")).registerNostalgiaDrivableVehicles();
const graph = await loadGraph(), collider = new World(), list = new Map(), trunks=[], parking=[];
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
await collider.load(JSON.parse(read("landmarks/landmarks.json")).heroes);
for (const [cx,cz] of [[1,1],[0,1],[1,2],[0,2]]) {
  const t=await readTile({cx,cz,size:512}), d=t.data;
  romaCanopy(t); collider.add(t); list.set(cx+","+cz,t);
  const point=(v,i)=>({x:t.x+v[2*i]/50,z:t.z+v[2*i+1]/50});
  for (let i=0;i<d.pk.length;i++) if (gap(point(d.pp,i),LENS)<38) trunks.push(point(d.pp,i));
  for (let i=0;i<d.cs.length;i++) if (gap(point(d.cp,i),LENS)<38) parking.push(point(d.cp,i));
}
const g = {graph,collider,chunks:{list,onAdd:[],onRemove:[]},scene:new Scene(),mode:"walk",
  camera:new PerspectiveCamera(40,16/9),focus:new Vector3(LENS.x,.15,LENS.z),
  heading:LENS.heading,time:"dia",lang:"en",speed:0,on(){},
  quality:{tier:"low",mobile:true,traffic:24,pedestrians:28}};
g.camera.position.set(LENS.x,LENS.y,LENS.z);
g.camera.lookAt(LENS.x+Math.sin(LENS.heading),LENS.y,LENS.z+Math.cos(LENS.heading));
g.camera.updateMatrixWorld();
const fleet=await createFleet(g);
extras(fleet,g.scene); nostalgia(fleet,g.scene);
function offset(p,forward,side=0) {
  const s=Math.sin(p.heading),c=Math.cos(p.heading);
  return {x:p.x+s*forward-c*side,z:p.z+c*forward+s*side};
}
function clearRoad(p,kind) {
  for (const disc of kind.discs) {
    const point=offset(p,disc.z);
    assert(!collider.resolve(point,disc.r,.15),"body clearance "+JSON.stringify(point));
  }
  for (const a of [kind.front,kind.rear]) for (const sign of [-1,1]) {
    const tyre=offset(p,a,kind.spec.axles.face*sign);
    assert(collider.floor(tyre.x,tyre.z,.15)<.05,"tyre on the kerb "+JSON.stringify(tyre));
  }
}

test("Westbound without a U-turn, median dismount clear of the ash tree",()=>{
  const route=new RoadRouter(graph).route(START,PARK,false);
  assert(Math.abs(route.distanceM-761.13)<.2);
  assert(gap(START,DROP_OFF)>7 && gap(START,DROP_OFF)<9);
  for (const p of [START,PARK]) clearRoad(p,fleet.kinds.moto);
  const exit=offset(PARK,.3,-fleet.kinds.moto.width/2-.6);
  for (let i=0;i<=50;i++) {
    const p={x:exit.x+(LENS.x-exit.x)*i/50,z:exit.z+(LENS.z-exit.z)*i/50};
    assert.equal(collider.floor(p.x,p.z,.2,true),.15);
    assert(!collider.resolve(p,.38,.15));
    assert(trunks.every(t=>gap(p,t)>1.1),"dismount intersects a street prop");
  }
});

test("The orange car crosses Vera’s sign in the legal outer lane",()=>{
  const cafe=fromCafe(0,.425), mark=passAt(SWEEP_AT);
  for (const pt of [cafe,mark]) {
    const delta=LENS.heading-Math.atan2(pt.x-LENS.x,pt.z-LENS.z);
    assert(Math.abs(delta)<.0001);
  }
  assert(gap(LENS,mark)>12 && gap(LENS,mark)<13);
  for (let i=0;i<=525;i++) {
    const t=i/100,p=passAt(t);
    const hit=graph.nearest(p.x,p.z,5,e=>e.id===13363);
    assert(hit && hit.edge.fwd===2 && !hit.edge.back);
    const d=(p.z-hit.z)*hit.dx-(p.x-hit.x)*hit.dz;
    assert(d>.5 && d<2.6,"outside lane 1 at "+t+" s, d="+d);
    clearRoad(p,fleet.kinds.vocho);
    assert(parking.every(q=>gap(p,q)>4),"baked parking overlaps the shot");
    assert(gap(p,PARK)>3.9);
    if (Math.abs(t-SWEEP_AT)>.65) continue;
    for (const z of [-2,0,2]) {
      const bot=offset(p,z);
      assert.equal(collider.sweep(LENS.x,LENS.z,bot.x,bot.z,1.1),1);
      for (let j=0;j<=20;j++) {
        const point={x:LENS.x+(bot.x-LENS.x)*j/20,z:LENS.z+(bot.z-LENS.z)*j/20};
        assert(trunks.every(q=>gap(q,point)>1),"obstructed hero frame");
      }
    }
  }
});

test("Replay, pause, busy fleet and cleanup without traffic",()=>{
  const old=g.portraitSpace={x:2,z:3,radiusSq:4}, previous=fleet.omitFromShot=()=>false;
  const busy=fleet.pilot=()=>{};
  assert.equal(createPass(g),null);
  assert.equal(fleet.pilot,busy);
  fleet.pilot=undefined;
  const pass=createPass(g),car=trafficReservations.get(fleet).vehicle;
  assert.equal(createPass(g),null);
  assert.equal(car.state,"ai"); assert.equal(car.tag,"turno-luz");
  assert(seat(car.kind.id)?.[1]>0,"fleet draws a driver through the live cabin glass");
  assert.equal(car.paint.getHexString(),"ff7016");
  assert(fleet.omitFromShot(car));
  pass.update(.5); assert(!fleet.omitFromShot(car));
  g.paused=true; pass.update(3); g.paused=false;
  assert.equal(pass.time,.5);
  for (const hz of [20,30,60,120]) {
    pass.restart(); assert.equal(pass.time,0); assert(!pass.done);
    for (let i=0;i<hz*SWEEP_AT;i++) pass.update(1/hz);
    assert(gap(pass.locate(),passAt(SWEEP_AT))<1e-6);
    assert(car.spin>1 && car.lights===(g.time==="noche"?1:0) && Math.abs(car.speed-7.5)<1e-5);
    pass.update(1); assert(car.brake>0 && car.steer<0 && car.roll>0);
    pass.update(1.1); assert(pass.done && fleet.omitFromShot(car));
  }
  pass.dispose(); pass.dispose();
  assert.equal(g.portraitSpace,old); assert.equal(fleet.omitFromShot,previous);
  assert.equal(fleet.cars.size,0); assert(!fleet.pilot && !trafficReservations.has(fleet));
  g.portraitSpace=fleet.omitFromShot=undefined;
});

test("Live traffic advances one clock and releases only the picture car",async()=>{
  const bike=fleet.add("moto","parked");
  Object.assign(bike,PARK,{own:true});
  const traffic=await createTraffic(g,fleet);
  const tick=dt=>{fleet.quads.begin();traffic.update(dt);};
  tick(.05);
  const pass=createPass(g),car=trafficReservations.get(fleet).vehicle;
  assert(fleet.omitFromShot(bike),"parked scooter hidden in the panning shot");
  for (let i=1;i<=95;i++) {
    tick(.05); pass.update(.05);
    assert(Math.abs(pass.time-i*.05)<1e-6,"double frame advance");
    assert(collider.dynamic.some(d=>d.owner===car));
    for (const other of fleet.cars) if (other!==car) {
      for (const disc of car.kind.discs) {
        const point=offset(car,disc.z);
        assert(other.reach(point.x,point.z)>disc.r,"crossing collision");
      }
    }
    if (i===64) assert(car.lod===0 && car.wheelAngle>0 && !fleet.omitFromShot(car));
  }
  pass.dispose();
  assert(!collider.dynamic.some(d=>d.owner===car));
  assert(collider.dynamic.some(d=>d.owner===bike));
  assert(fleet.cars.has(bike) && !fleet.cars.has(car));
  assert(!trafficReservations.has(fleet) && !fleet.pilot && !fleet.omitFromShot);
});
