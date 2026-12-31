// Drive the real camera and the real flock over the baked Roma corner.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";
import { PerspectiveCamera, Vector3 } from "three";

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
const { Placer } = await load("world/furniture-place");
const { curbside } = await load("v2/scenes/sidewalk");
const { createBirds } = await load("world/furniture-birds");
const { createOrizabaBirds } = await load("world/orizaba-birds");
const { advance, createBody, STEP } = await load("drive/body");
const { filterControls } = await load("drive/response");
const { createChase } = await load("drive/chase");
const { CATALOG } = await load("drive/catalog");
const { spec, topKmh } = CATALOG.find(c => c.id === "deportivo");
const collider = new World(), tile = await readTile({cx:1, cz:2, size:512}), graph = await loadGraph();
collider.add(tile);
const heading = .234, s = Math.sin(heading), c = Math.cos(heading);
const position = (t,u) => [910.53+s*t+c*u,0,1330.49+c*t-s*u];
const local = (x,z) => [(x-910.53)*s+(z-1330.49)*c,(x-910.53)*c-(z-1330.49)*s];
// Conservative visibility check. Occupy even the reserved bays with a
// 2.1 m tall parked vehicle and count only the part above its roof.
const parked=[];
for (let i=0; i<tile.data.cs.length; i++) {
  const [f,u]=local(tile.x+tile.data.cp[i*2]/50,tile.z+tile.data.cp[i*2+1]/50);
  if (f>0 && f<134 && u>-2 && u<7) parked.push([f,u]);
}
function blocked(eye, p, f, u) {
  if (Math.min(eye.y,p.y)>2.1) return false;
  const [x,z]=local(eye.x,eye.z);
  for (const [a,b] of parked) {
    const t=(a-x)/(f-x);
    if (t>0 && t<1 && Math.abs(z+(u-z)*t-b)<1.05 && eye.y+(p.y-eye.y)*t<2.1) return true;
  }
  return false;
}

function trial(mobile=false, firstPerson=false) {
  const count = mobile ? 24 : 70, sounds = [];
  const g = {
    focus:new Vector3(...position(0,0)), heading, speed:0, mode:"drive", firstPerson,
    camera:new PerspectiveCamera(60, mobile ? 390/844 : 16/9, .1, 350), quality:{mobile,tier:mobile ? "low" : "high"},
    input:{lookX:0, lookY:0, zoom:0, gas:0, brake:0, y:0}, on(name,fn) { g[name]=fn; },
    graph, collider, chunks:{list:new Map([["1,2",tile]])}, walkers:[],
  };
  const street = createOrizabaBirds(g, () => g.busy, (x,z) => sounds.push(Math.hypot(x-g.focus.x,z-g.focus.z)));
  const pigeons = createBirds(g,count), { mesh } = pigeons;
  const colors = mesh.instanceColor.array.slice(), wings = mesh.geometry.getAttribute("aFly").array;
  const bird = i => new Vector3().fromArray(mesh.instanceMatrix.array, i*16+12);
  function step(dt) { pigeons.update(dt); street.update(dt,g); }
  return {g, step, mesh, colors, count, sounds, wings, bird};
}

function drive(mobile, firstPerson, hz, full) {
  const {g, mesh, sounds, step, bird, wings} = trial(mobile, firstPerson);
  const body = createBody(g.focus.x,g.focus.z,heading), chase = createChase(g, body);
  const pedal = {throttle:0, brake:0, steer:0, handbrake:false};
  const car = {kind:{spec,height:spec.height}, heading, y:0, pitch:0, roll:0, heave:0};
  const dt = 1/hz, v = new Vector3(), height = mobile ? 844 : 568;
  let start, visible = 0, white = 0, minCamera = Infinity, span = 0, peak = 0;
  for (let tick=0; tick<12*hz; tick++) {
    // Easing the coupe into the single traffic lane keeps the full gas
    // trace independent of passing AI and any random parked car.
    const gas = full || body.forward<50/3.6 ? 1 : 0;
    for (let i=0;i<120/hz;i++) {
      filterControls(pedal,{...pedal,throttle:gas},spec,Math.abs(body.forward),STEP);
      advance(body,spec,topKmh/3.6,pedal);
    }
    const [t] = local(body.x,body.z);
    g.focus.set(...position(t,2.64*Math.min(1,t/35)));
    g.input.gas = gas; g.speed = body.forward;
    car.x=g.focus.x; car.z=g.focus.z; car.pitch=body.pitch; car.heave=body.heave;
    g.camera.fov = chase.update(car,dt,0,tick*dt);
    g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld();
    step(dt);
    if (t>143) break;
    if (!mesh.visible) { assert(t<60); continue; }
    assert.equal(mesh.count,8);
    assert(mesh.instanceColor.getX(7)>2*mesh.instanceColor.getX(1));
    let seen = 0;
    for (let i=0;i<mesh.count;i++) {
      const p=bird(i), [f,u]=local(p.x,p.z);
      assert(p.y>=.149);
      if (p.y<5) {
        assert(!collider.onRoad(p.x,p.z));
        assert.equal(collider.floor(p.x,p.z,.3),.15);
        assert(u < -1.36 && f<94.45, "clear of the road and taco awning");
      }
      if (p.y<7.56) assert(!collider.resolve({x:p.x,z:p.z},.57,p.y),"wall clearance");
      minCamera = Math.min(minCamera,p.distanceTo(g.camera.position));
      if (wings[2*i] < .45 || p.y<.8) continue;
      if (!start) start = t;
      v.copy(p).project(g.camera);
      if (Math.abs(v.x)>.94 || Math.abs(v.y)>.94 || v.z>1 || blocked(g.camera.position,p,f,u)) continue;
      const size = i===7 ? 1.78 : 1.43;
      const pixels = .69*size*height/(2*p.distanceTo(g.camera.position)*Math.tan(g.camera.fov*Math.PI/360));
      if (i===7) {
        span=Math.max(span,pixels);
        if (pixels>9) white+=dt;
      }
      if (pixels>7) seen++;
    }
    if (seen>=4) visible+=dt;
    peak=Math.max(peak,seen);
  }
  console.log(hz, mobile?"portrait":"wide", firstPerson?"seat":"chase", full?"W":"50",
    "start",start.toFixed(1),"m, flock",visible.toFixed(2),"s, white",white.toFixed(2),
    "s,",Math.round(span),"px, clearance",minCamera.toFixed(2),"m, flutter",sounds[0]?.toFixed(1),"m");
  assert.equal(sounds.length,1);
  assert(sounds[0]>=18 && sounds[0]<=23.001 && minCamera>3);
  assert(visible>(firstPerson ? .86 : 1.2) && white>.54 && peak>=7 && span>24);
}

for (const mobile of [false,true]) for (const seat of [false,true]) {
  drive(mobile,seat,60,true);
  drive(mobile,seat,30,false);
}
drive(true,true,15,true);
drive(false,false,120,true);
for (const mobile of [true,false]) {
  const {g, step, mesh, colors, count, sounds, wings, bird} = trial(mobile);
  const block = new Placer(g,[]).build(tile), contacts = [];
  const dt = 1/60;
  g.focus.set(...position(72,2.65));
  g.input.brake = 1;
  curbside(g,{put(){}},[block],mobile,(x,z,r)=>contacts.push({x,z,r}));
  const floor = new Vector3(...position(90,-2.4));
  for (const who of ["walk","busy","turn","road","pedestrian","car","tile"]) {
    if (who==="walk") g.mode="walk";
    if (who==="busy") g.busy=true;
    if (who==="turn") g.heading=1.4;
    if (who==="road") g.focus.set(...position(72,11.8));
    if (who==="pedestrian") g.walkers=[{...floor,on:true}];
    if (who==="car") collider.dynamic=[{...floor,r:1.3}];
    if (who==="tile") g.chunks.list.clear();
    step(dt);
    assert(!mesh.visible,who);
    g.mode="drive"; g.busy=false; g.heading=heading; g.focus.set(...position(72,2.65));
    g.walkers=[]; collider.dynamic=[]; g.chunks.list.set("1,2",tile);
  }
  for (let j=0;j<60;j++) step(dt);
  assert(mesh.visible && mesh.count===8 && sounds.length===0,"peck while stopped");
  for (let i=0;i<8;i++) {
    const p=bird(i);
    assert(Math.abs(p.y-.15)<.001);
    for (const q of contacts) assert(Math.hypot(p.x-q.x,p.z-q.z)>q.r+.36,"furniture");
  }
  const still = mesh.instanceMatrix.array.slice();
  g.photo=true; step(.1); g.photo=false;
  g.paused=true; step(.1); g.paused=false;
  assert.deepEqual(mesh.instanceMatrix.array,still);
  motion.matches=mobile;
  g.input.brake=0; g.input.gas=1; g.speed=8;
  let hops=0, hopping=false, late=false, closest=Infinity, height=0;
  for (let tick=0;tick<360;tick++) {
    step(dt);
    const tail=bird(7);
    if (tail.y>.19 && !hopping) hops++;
    hopping=tail.y>.19;
    if (tail.y<.6 && bird(2).y>4.5) late=true;
    for (let i=0;i<8;i++) {
      const p=bird(i), [f,u]=local(p.x,p.z);
      height=Math.max(height,p.y);
      for (let j=0;j<i;j++) closest=Math.min(closest,p.distanceTo(bird(j)));
      if (p.y<5) assert(!collider.onRoad(p.x,p.z));
      if (p.y<7.56) assert(!collider.resolve({x:p.x,z:p.z},.52,p.y),"wall on roof return");
      if (f>94 && f<98 && Math.abs(u+2.7)<1.8) assert(p.y>3.8,"taco stand");
    }
  }
  console.log("perch",mobile?"low/calm":"high",{hops,late,closest,height});
  assert.equal(hops,3,"two false starts and takeoff");
  assert(late && closest>.74);
  assert.equal(sounds.length,1);
  const a = local(931.3,1438.82), b = local(933.86,1450.24);
  for (let i=0;i<8;i++) {
    const p=bird(i), [f,u]=local(p.x,p.z), w=(f-a[0])/(b[0]-a[0]);
    assert(w>0 && w<1 && Math.abs(u-a[1]-w*(b[1]-a[1]))<.03,"parapet");
    assert(Math.abs(p.y-7.58)<.01 && wings[2*i]===0);
  }
  g.teleport(); step(dt);
  assert(!mesh.visible && mesh.count===count);
  assert.deepEqual(mesh.instanceColor.array,colors);
  g.focus.set(-168,.15,1650); step(.51);
  assert(mesh.visible && mesh.count===count,"Parque México flock reclaimed the mesh");
  g.focus.set(...position(74,2.6)); step(.51);
  assert(!mesh.visible,"no immediate repeat");
  for (let i=0;i<91;i++) step(1);
  assert(mesh.visible && mesh.count===8);
  // A sudden console travel may put furniture first on a plaza frame.
  g.focus.set(-168,.15,1650); step(.51);
  assert(mesh.visible && mesh.count===count);
  assert.deepEqual(mesh.instanceColor.array,colors);
}
hooks.deregister();
console.log("PASS San Luis Potosí, two cameras, both orientations, hazards and plaza reuse");
