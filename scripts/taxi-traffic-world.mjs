// Offline road simulation. Keep live traffic lights, car dimensions, collisions,
// the ride's own departure reservation and the driver's final approach.
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
import { PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from "three";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/",import.meta.url);
const read = path => readFileSync(new URL("../public/"+path,import.meta.url));
const load = id => import(new URL(id+".ts",src));
const moduleText = source => ({ shortCircuit:true, format:"module", source });

function offline() {
  return registerHooks({
    resolve(id,context,next) {
      if (!id.startsWith(".") || !context.parentURL?.startsWith(src.href)) return next(id,context);
      const url = new URL(id,context.parentURL);
      if (!url.pathname.endsWith(".json")) url.pathname += existsSync(url.pathname+".ts") ? ".ts" : "/index.ts";
      return { shortCircuit:true, url:url.href };
    },
    load(url,context,next) {
      if (!url.startsWith(src.href) && !url.endsWith("/scripts/route-driver.ts") && !url.endsWith("/scripts/region.json")) return next(url,context);
      if (url.endsWith("/core/asset.ts")) return moduleText("export const asset = path => path");
      // Observe the same near, slow and stuck indications that the HUD receives.
      if (url.endsWith("/visita/cab-hud.ts")) return moduleText(`
        export function cabHud(ctx, trip, nav, act, hasPhoto) {
          Object.assign(ctx,{trip,act,hasPhoto});
          return {render(state) { ctx.ride=state; }, preview() { ctx.preview=true; }, dispose() {}};
        }`);
      const file = new URL(url), text = readFileSync(file,"utf8");
      if (url.endsWith(".json")) return moduleText("export default "+text);
      const js = transformSync(file.pathname,text).code;
      if (!url.endsWith(".worker.ts?worker")) return moduleText(js);
      return moduleText("const self={};\n"+js+`
        export default class {
          postMessage(data) {
            self.postMessage = reply => this.onmessage({data:reply});
            self.onmessage({data});
          }
          terminate() {}
        }`);
    },
  });
}

async function streets(collider,list,route,readTile) {
  const { heroes } = JSON.parse(read("landmarks/landmarks.json"));
  await collider.load(heroes);
  for (const [id,polygons] of JSON.parse(gunzipSync(read("landmarks/v2-walls.bin")))) {
    for (const poly of polygons) for (const ring of poly) {
      let x=0, z=0;
      for (let i=0; i<ring.length; i+=2) {
        ring[i] = (x+=ring[i])/1000;
        ring[i+1] = (z+=ring[i+1])/1000;
      }
    }
    collider.addLandmarkWalls(polygons,heroes.find(h => h.id===id));
  }
  // A halo of tiles supplies the side streets, parking bays and signal posts
  // that can feed the visible queue, including at the edges of a chunk.
  for (const point of route.points) for (const dx of [-240,240]) for (const dz of [-240,240]) {
    const cx = Math.floor((point.x+dx)/512), cz = Math.floor((point.z+dz)/512);
    const key = cx+","+cz;
    if (list.has(key)) continue;
    const tile = await readTile({cx,cz,size:512});
    collider.add(tile);
    list.set(key,tile);
  }
}

export async function taxiWorld(id,seed) {
  const hooks = offline(), oldFetch = globalThis.fetch, oldRandom = Math.random;
  const image = TextureLoader.prototype.loadAsync, oldDocument = globalThis.document;
  const restore = () => {
    Math.random = oldRandom;
    globalThis.fetch = oldFetch;
    TextureLoader.prototype.loadAsync = image;
    if (oldDocument) globalThis.document = oldDocument;
    else delete globalThis.document;
    hooks.deregister();
  };
  try {
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
    globalThis.fetch = async path => new Response(read(path));
    TextureLoader.prototype.loadAsync = async () => new Texture();
    globalThis.document = { createElement:() => ({getContext:() => ({fillRect(){},fillText(){}})}) };
    const {loadGraph} = await load("core/graph"), {createNavigator} = await load("core/navigation");
    const {World} = await load("world/collide"), {readTile} = await load("world/terrain");
    const {env} = await load("core/env");
    const {CYCLE} = await load("world/furniture-material");
    const {createFleet} = await load("drive/fleet"), {createDriving} = await load("drive/driving");
    const {createTraffic,trafficReservations} = await load("drive/traffic");
    const createCab = id!=="mono" && (await load("turno/visita/cab")).createCab;
    const visit = createCab && await load("turno/visita/info");
    const mono = id==="mono" ? await load("turno/mono/info") : undefined;
    const slot=process.env.MONO_REAR==="1"?0:1;
    const pickup = mono?.monoCabs[slot] ?? visit.pickup, goal = mono?.monoDrop ?? visit.stops[id];
    const install = (await load("v2/vehicles/extra_drivable_vehicles")).registerExtraDrivableVehicles();
    const nostalgia = (await load("v2/vehicles/cdmx_nostalgia_vehicles")).registerNostalgiaDrivableVehicles();
    const graph = await loadGraph(), collider = new World(), list = new Map();
    const nav = createNavigator(graph,{ isDriving:()=>true, entrance:p=>({...p,radius:6}) });
    nav.update(pickup.x,pickup.z,pickup.heading,0);
    nav.setDestination({...goal,name:goal.en??"Bellas Artes"});
    await streets(collider,list,nav.snapshot.route,readTile);
    nav.clearRoute();
    const crashes = [];
    const g = {
      graph, collider, chunks:{list,onAdd:[],onRemove:[]}, scene:new Scene(),
      focus:new Vector3(pickup.x,0,pickup.z), heading:pickup.heading, mode:"walk", speed:0, time:"dia", lang:"en",
      input:{gas:0,brake:0,x:0,y:0,zoom:0,lookX:0,lookY:0}, camera:new PerspectiveCamera(60,16/9),
      quality:{tier:"medium",mobile:false,traffic:84,pedestrians:108},
      on() {}, emit(key) { if (key==="crash") crashes.push(Math.round(nav.snapshot.remainingM)); },
    };
    const fleet = await createFleet(g);
    install(fleet,g.scene);
    nostalgia(fleet,g.scene);
    const driving = await createDriving(g,fleet,{glide:false}), traffic = await createTraffic(g,fleet);
    const ctx = {g,host:{fleet,clear(){}},text:(es,en)=>g.lang==="es"?es:en,begin(scene) { ctx.next = scene; }};
    const open = () => { ctx.opened=true; };
    const ribbon = mono && (await load("turno/mono/ride")).createRibbonCab;
    const cab = ribbon
      ? ribbon(ctx,nav,open,()=>ctx.begin("knot"),slot)
      : createCab(ctx,id,nav,open);
    const reservation = () => trafficReservations.get(fleet);
    const {createTestDriver}=await import("./route-driver.ts");
    const driver=createTestDriver(graph,"taxi");
    let held = 0;
    // A stopped cross-traffic queue may be yielding to us already. Look
    // down the actual lane and creep through if our whole car fits. Still
    // drive exclusively through the ordinary input axes.
    function canAdvance() {
      const hx=Math.sin(g.heading), hz=Math.cos(g.heading);
      for (const c of fleet.cars) {
        if (c.state==="player" || c.stored) continue;
        const dx=c.x-g.focus.x, dz=c.z-g.focus.z, s=dx*hx+dz*hz;
        if (s < -1 || s > 13 || Math.abs(dx*hz-dz*hx)>9) continue;
        if (s>0 && c.speed>.6 && Math.abs(Math.cos(c.heading-g.heading))<.8) return false;
        for (let d=1.5;d<4.6;d+=.5) if (c.reach(g.focus.x+d*hx,g.focus.z+d*hz)<1.25) return false;
      }
      return true;
    }
    function tick(dt) {
      env.uTime.value += dt;
      const i=g.input, gas=i.gas, brake=i.brake;
      const command=!ctx.ride?.near && driver.update(nav.snapshot,g.focus.x,g.focus.z,g.heading,g.speed,0,fleet.cars);
      if (command) {
        held = gas && g.speed<1.2 ? held+dt : 0;
        const target = held > 2.5 && command.speed<1.5 && canAdvance() ? 2.4 : command.speed;
        const excess=g.speed-target;
        i.x=command.steer;
        i.gas=target<=.01 ? 0 : gas*Math.max(0,Math.min(1,.1-excess*.55));
        if (excess>.3) i.brake=Math.max(brake,Math.min(.86,excess*.28));
      }
      driving.update(dt);
      i.x=0;
      g.camera.updateMatrixWorld();
      traffic.update(dt);
      nav.update(g.focus.x,g.focus.z,g.heading,dt);
      cab.update(dt);
      i.gas=gas; i.brake=brake;
    }
    return {g,nav,goal,ctx,mono,ribbon,cycle:CYCLE,crashes,fleet,cab,reservation,tick,dispose() {
      try { cab.dispose(); nav.dispose(); } finally { restore(); }
    }};
  } catch (e) {
    restore();
    throw e;
  }
}
