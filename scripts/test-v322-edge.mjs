// Exercise the driver's road warning, manual inputs and final guard at each exposed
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
  let runs=0, contacts=0, warnings=0;
  limits.warn = () => { warnings++; };
  for(const {id,topKmh,spec} of CATALOG) for(const reverse of [false,true]) {
    const top = topKmh/3.6, speed = reverse ? spec.reverseKmh/3.6 : top;
    const input = {steer:0,throttle:+!reverse,brake:+reverse,handbrake:false};
    for(const {x,z,nx,nz} of limits.sides){
      const start = 18 + speed*.65;
      const b = createBody(x+nx*start,z+nz*start,Math.atan2(-nx,-nz)+(reverse?Math.PI:0));
      if(!limits.contains(b.x,b.z,10,true))throw Error(id+" bad start");
      b.vx=-nx*speed; b.vz=-nz*speed;
      const started = warnings;
      const bearing = b.heading;
      for(let i=0;i<2/STEP;i++){
        const prev = {x:b.x,z:b.z};
        const {vx,vz,heading} = b;
        limits.warnDriver(b,vx,vz);
        assert(b.x===prev.x && b.z===prev.z && b.vx===vx && b.vz===vz && b.heading===heading,id+" warning changed controls");
        advance(b,spec,top,input);
        if(limits.constrain(b,10,prev)){contacts++; b.vx=b.vz=b.forward=0}
        assert(limits.contains(b.x,b.z,10,true),id);
        assert(Math.hypot(b.x-prev.x,b.z-prev.z)<1,id);
      }
      assert(warnings>started,id+" received no closure warning");
      assert(Math.cos(b.heading-bearing)>.999,id+" auto-turned at a boundary");
      runs++;
    }
  }
  assert(contacts>0,"never reached the physical barrier");
  console.log(JSON.stringify({vehicles:CATALOG.length,sides:limits.sides.length,runs,contacts,warnings}));
} finally { await server.close() }
