// Offline. Run serially with node --max-old-space-size=320 scripts/test-pie-walk.mjs
// Use the street router and rendered landmark collision surfaces, including
// the clock and stepped apron. Never load a browser, textures or a renderer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
import { transformSync } from "rolldown/utils";
import * as THREE from "three";

const src=new URL("../src/",import.meta.url);
const read=file=>readFileSync(new URL("../public/"+file,import.meta.url));
const packed=file=>JSON.parse(gunzipSync(read(file)));
const load=file=>import(new URL(file+".ts",src));
const hooks=registerHooks({
  resolve(id,context,next) {
    if(id.startsWith(".") && context.parentURL?.startsWith(src.href) && !/\.(ts|json)$/.test(id))id+=".ts";
    return next(id,context);
  },
  load(url,context,next) {
    const file=new URL(url);
    if(url.endsWith("/scripts/region.json"))return {shortCircuit:true,format:"module",source:"export default "+readFileSync(file,"utf8")};
    if(!url.startsWith(src.href))return next(url,context);
    const source=url.endsWith("/core/asset.ts")?"export const asset=x=>x":
      url.endsWith("/core/env.ts")?"export const dress=m=>m":transformSync(file.pathname,readFileSync(file,"utf8")).code;
    return {shortCircuit:true,format:"module",source};
  },
});
const {finalWalk,curb}=await load("turno/pie/walk");
const {pieSite}=await load("turno/pie/info");
const {project}=await load("core/region");
const {loadGraph}=await load("core/graph");
const {RoadRouter}=await load("core/navigation-router");
const {readTile}=await load("world/terrain");
const {World}=await load("world/collide");
const {laneOffset}=await load("drive/place");
const {specOf}=await load("drive/catalog");
const taxi=specOf("taxi_rosa"),scooter={length:2.1,width:.85};
const world=new World(),data=[],walls=new Map(),originalFetch=globalThis.fetch;
let graph;
try {
  globalThis.fetch=async file=>new Response(read(file));
  graph=await loadGraph();
  const {heroes}=JSON.parse(read("landmarks/landmarks.json"));
  await world.load(heroes);
  const hero=id=>heroes.find(h=>h.id===id);
  for(const [id,polygons] of packed("landmarks/v2-walls.bin")) {
    for(const poly of polygons)for(const ring of poly) {
      let x=0,z=0;
      for(let j=0;j<ring.length;j+=2) {
        ring[j]=(x+=ring[j])/1000;ring[j+1]=(z+=ring[j+1])/1000;
      }
    }
    world.addLandmarkWalls(polygons,hero(id));
    walls.set(id,polygons);
  }
  for(const [cx,cz] of [[6,-4],[-1,3],[-5,19],[-5,20],[-4,20],[1,2]]) {
    const tile=await readTile({cx,cz,size:512});data.push(tile);world.add(tile);
  }
  const mounts=packed("world/landmark_manifest.json.gz").landmarks;
  for(const [id,pack] of [
    ["mercado_lagunilla","pemex_ehecatl_buenavista"],["foro_lindbergh","roma_condesa"],
    ["parque_mexico_reloj","centro_sur_extra"],["biblioteca_central_unam","unam"],
  ]) {
    const {landmarks}=await load("v2/landmarks/"+pack);
    const spec=landmarks.find(row=>(row.replaces??row.id)===id);
    const build=spec.build(THREE,{project,elevation:(x,z)=>world.floor(x,z,.15)});
    const mesh=build.group??build;
    const {rotation_rad,world_pivot:p}=mounts.find(row=>row.id===id);
    mesh.rotation.y=rotation_rad;mesh.position.set(p.x,p.y,p.z);mesh.updateMatrixWorld(true);
    world.addLandmarkSurfaces(mesh,pack,walls.get(id),hero(id));
  }
} finally {
  globalThis.fetch=originalFetch;
  hooks.deregister();
}
const router=new RoadRouter(graph),distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const along=(p,s,r=0)=>({
  x:p.x+Math.sin(p.heading)*s-Math.cos(p.heading)*r,
  z:p.z+Math.cos(p.heading)*s+Math.sin(p.heading)*r,
});

// Sample the nominal body using the fleet's disc spacing. Fill every baked
// parking bay in the drop-off block, even if traffic density would skip it.
function discs(p) {
  const r=p.kind.width*.5+.03,span=p.kind.length-2*r,n=Math.max(1,Math.ceil(span/(r*1.25)));
  return Array.from({length:n+1},(_,i)=>({...along(p,span*(.5-i/n)),r}));
}
function furniture(origin) {
  const out=[];
  for(const {data:d,x,z} of data) {
    for(let i=0;i<d.pk.length;i++) {
      const point={x:x+d.pp[2*i]/50,z:z+d.pp[2*i+1]/50,r:d.pk[i]===22?.92:.33};
      if(distance(point,origin)<46)out.push(point);
    }
    for(let i=0;i<d.cr.length;i++) {
      const point={x:x+d.cp[2*i]/50,z:z+d.cp[2*i+1]/50,heading:d.cr[i]*Math.PI*2/65536,kind:taxi};
      if(distance(point,origin)<24)out.push(...discs(point));
    }
  }
  return out;
}

function walk(id,start,car,obstacles=[]) {
  const p={...start},goal=pieSite[id];
  let y=world.floor(p.x,p.z,.15,true);
  for(let i=0;i<1600;i++) {
    if(distance(p,goal)<4.5)return;
    const target=finalWalk(id,p,car);
    if(!target)assert.fail("Lost "+id+" guidance at "+JSON.stringify(p));
    const d=distance(target,p);
    if(!(d>.001))assert.fail("Stuck on a waypoint at "+JSON.stringify(p));
    const dt=Math.min(.22/d,1);
    p.x+=dt*(target.x-p.x);p.z+=dt*(target.z-p.z);
    world.resolve(p,.32,y);
    for(const o of obstacles) {
      const dx=p.x-o.x,dz=p.z-o.z,r=o.r+.32,dd=dx*dx+dz*dz;
      if(dd>=r*r||dd<1e-6)continue;
      const ratio=r/Math.sqrt(dd);
      p.x=o.x+dx*ratio;p.z=o.z+dz*ratio;
    }
    const floor=world.floor(p.x,p.z,y,true);
    if(!(floor-y<=.62))assert.fail("Step too high at "+JSON.stringify(p));
    y=floor;
  }
  assert.fail(JSON.stringify({id,start,car,stalled:p}));
}

for(const [id,previous,street] of [["market","window",10798],["baile","market",12596],["issue","baile",11459]]) {
  const drop=curb(id),prior=pieSite[previous];
  assert.equal(finalWalk(id,prior),undefined);
  const trip=router.route(prior,drop,false);
  assert(trip && distance(trip.points.at(-1),drop)<1,id+" GPS ended off the approach street");
  const snap=graph.nearest(drop.x,drop.z,12,e=>e.id===street);
  const parked=furniture(drop);
  walk(id,drop);
  let count=0;
  for(let step=-30;step<=15;step++) {
    let edge=snap.edge,s=snap.along+step;
    if(s>edge.length) { // Continuing straight across Comonfort after passing the market.
      assert.equal(id,"market");s-=edge.length;edge=graph.edges[15556];
    }
    const q={};graph.at(edge,s,q);
    for(let lane=0;lane<edge.fwd;lane++) {
      const offset=laneOffset(edge,1,lane);
      const origin={x:q.x-q.dz*offset,z:q.z+q.dx*offset,heading:Math.atan2(q.dx,q.dz)};
      const y=world.floor(origin.x,origin.z,.15);
      // A graph edge can pass through a solid landmark, as on Comonfort.
      if(step<=0) {
        for(const d of discs({...origin,kind:taxi})) {
          assert(!world.resolve(d,d.r,y,.45),id+" blocked approach in lane "+lane+" at "+step);
        }
      }
      if(step< -15)continue;
      for(const kind of [taxi,scooter]) {
        const car={...origin,kind},obstacles=[...discs(car),...parked];
        // Include the two fallback locations on each side in Driving.leave.
        for(const f of [.3,-1,1.4])for(const side of [-1,1]) {
          const start=along(car,f,side*(kind.width*.5+.6));
          if(parked.some(o=>distance(start,o)<o.r+.4))continue;
          const floor=world.floor(start.x,start.z,y);
          if(Math.abs(floor-y)>.62||world.resolve({...start},.36,floor)||world.sweep(car.x,car.z,start.x,start.z,y+1)<1)continue;
          walk(id,start,car,obstacles);count++;
        }
      }
    }
  }
  assert(count>250,"Too few valid exits on "+id);
  console.log("PASS",id,Math.round(trip.distanceM)+" m road",count,"walks");
}
walk("issue",{x:-2061,z:10405}); // Already on campus from the Atlas.
assert.equal(curb("window"),undefined);
assert.equal(finalWalk("window",pieSite.market),undefined);
walk("window",{x:902,z:1223});
