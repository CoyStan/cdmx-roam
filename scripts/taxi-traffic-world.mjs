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
      if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url,context);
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
      quality:{tier:"medium",mobile:false,traffic:50,pedestrians:64},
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
    function tick(dt) {
      env.uTime.value += dt;
      driving.update(dt);
      g.camera.updateMatrixWorld();
      traffic.update(dt);
      nav.update(g.focus.x,g.focus.z,g.heading,dt);
      cab.update(dt);
    }
    return {g,nav,goal,ctx,mono,ribbon,cycle:CYCLE,crashes,fleet,cab,reservation,tick,dispose() {
      try { cab.dispose(); nav.dispose(); } finally { restore(); }
    }};
  } catch (e) {
    restore();
    throw e;
  }
}
