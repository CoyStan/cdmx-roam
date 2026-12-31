// Exercise the game's steering, integration and final guard at each exposed
// side, without intervening buildings or traffic masking boundary problems.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

globalThis.location ??= {search:""};
const root = process.argv[2] ?? process.cwd();
const server = await createServer({root,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true},logLevel:"error",cacheDir:root+"/.cache/vite-edge"});
try {
  const load = path=>server.ssrLoadModule("/src/"+path+".ts");
  const {CityLimits} = await load("world/city-limits");
  const {CATALOG} = await load("drive/catalog");
  (await load("v2/vehicles/extra_drivable_vehicles")).registerExtraDrivableVehicles();
  (await load("v2/vehicles/cdmx_nostalgia_vehicles")).registerNostalgiaDrivableVehicles();
  const {advance,createBody,STEP} = await load("drive/body");
  const index = JSON.parse(readFileSync(root+"/public/world/world.json"));
  const list = new Set(index.chunks.map(([i,j])=>i+","+j));
  const limits = new CityLimits(index,{chunks:{list}});
  let runs=0, contacts=0;
  for(const {id,topKmh,spec} of CATALOG) for(const reverse of [false,true]) {
    const top = topKmh/3.6, speed = reverse ? spec.reverseKmh/3.6 : top;
    const input = {steer:0,throttle:+!reverse,brake:+reverse,handbrake:false};
    for(const {x,z,nx,nz} of limits.sides){
      const start = 18 + speed*.65;
      const b = createBody(x+nx*start,z+nz*start,Math.atan2(-nx,-nz)+(reverse?Math.PI:0));
      if(!limits.contains(b.x,b.z,10,true))throw Error(id+" bad start");
      b.vx=-nx*speed; b.vz=-nz*speed;
      let turns=0;
      for(let i=0;i<2/STEP;i++){
        const prev = {x:b.x,z:b.z};
        const t = limits.steer(b,b.vx,b.vz,STEP,true);
        if(t){
          turns++;
          const c=Math.cos(t.yaw)*t.scale,s=Math.sin(t.yaw)*t.scale;
          [b.vx,b.vz]=[b.vx*c+b.vz*s,b.vz*c-b.vx*s];
          b.heading+=t.yaw;
        }
        advance(b,spec,top,input);
        if(limits.constrain(b,10,prev)){contacts++; b.vx=b.vz=b.forward=0}
        assert(limits.contains(b.x,b.z,10,true),id);
        assert(Math.hypot(b.x-prev.x,b.z-prev.z)<1,id);
      }
      assert(turns>0,id);
      runs++;
    }
  }
  console.log(JSON.stringify({vehicles:CATALOG.length,sides:limits.sides.length,runs,contacts}));
} finally { await server.close() }
