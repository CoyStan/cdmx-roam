// Replay both walkers on the actual west pavement. Record the transforms
// submitted to the existing street batch, without a browser or WebGL.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";
import * as THREE from "three";

const src = new URL("../src/", import.meta.url);
const load = (path, profile = "") => import(new URL(path + ".ts" + profile, src));
const read = path => readFileSync(new URL("../public/" + path, import.meta.url));
const hooks = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) {
      // Let each player import the real config with its own appearance.
      const profile = id === "../core/config" ? new URL(context.parentURL).search : "";
      id += ".ts" + profile;
    }
    return next(id, context);
  },
  load(url, context, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url, context);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});

const motion = { matches: false };
globalThis.screen = { width: 390, height: 844 };
globalThis.devicePixelRatio = 1;
globalThis.window = { addEventListener() {} };
globalThis.matchMedia = q => q.includes("reduced-motion") ? motion : { matches: false };
globalThis.fetch = async path => new Response(read(path));
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
const { World } = await load("world/collide");

const { loadGraph } = await load("core/graph");
const { readTile } = await load("world/terrain");
const { romaCanopy } = await load("world/roma-canopy");
const { Placer } = await load("world/furniture-place");
const { curbside } = await load("v2/scenes/sidewalk");
const { dogModels, parkDogs } = await load("v2/scenes/dogs");
const models=new Map();
dogModels(models);
const { env } = await load("core/env");
const tile = await readTile({ cx:1, cz:2, size:512 }), collider = new World(), graph = await loadGraph();
romaCanopy(tile);
collider.add(tile);
const chunks = { list:new Map([["1,2",tile]]) };
const heading = -2.9082, s = Math.sin(heading), c = Math.cos(heading);
const spot = (t,u=0) => ({ x:903.18+s*t+c*u, z:1311+c*t-s*u });
const at = p => (p.x-903.18)*s + (p.z-1311)*c;
const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const fixed = [];
for (let i=0; i<tile.data.pk.length; i++) {
  const x = tile.x+tile.data.pp[2*i]/50, z = tile.z+tile.data.pp[2*i+1]/50;
  if (Math.abs(x-spot(at({x,z})).x)<3 && z>1234 && z<1313) fixed.push({x,z,r:.27});
}

async function replay(who) {
  globalThis.location = { search:"?who="+who };
  const { createPlayer } = await load("life/player","?"+who);
  const mobile = who==="estudiante", focus = new THREE.Vector3(907.031,.15,1327.183);
  const input = { x:0, y:0, run:false, jump:false, lookX:0, lookY:0, zoom:0 };
  const events = new Map(), parts = [];
  const g = {
    focus, heading, collider, graph, chunks, input, mode:"walk", speed:0, time:"dia", walkers:[],
    quality:{ mobile, tier:mobile?"low":"high" }, scene:new THREE.Scene(),
    camera:new THREE.PerspectiveCamera(60, mobile ? 390/844 : 16/9, .1, 350),
    on(name,fn) { if (!events.has(name)) events.set(name,[]); events.get(name).push(fn); },
    emit(name,data) { for (const fn of events.get(name)??[]) fn(data); },
  };
  const player = await createPlayer(g, read => read());
  assert.equal(g.scene.getObjectByName("player").geometry.userData.body.id,who);
  const block = new Placer(g,[]).build(tile);
  const furniture = [];
  for (let i=0; i<=75; i+=25) {
    Object.assign(focus, spot(i));
    curbside(g,{put(){}},[block],mobile,(x,z,r)=>furniture.push({x,z,r}));
  }
  const batch = {
    count:0, mesh:{maxInstanceCount:mobile?300:720},
    put(id,x,y,z,yaw,w,h,d,pitch=0,roll=0) {
      assert(models.has(id));
      assert([x,y,z,yaw,w,h,d,pitch,roll].every(Number.isFinite));
      parts.push({id,x,y,z,yaw,pitch,roll});
    },
  };
  const dogs = parkDogs(g,batch);
  let previous;
  function step(dt, visible=true) {
    parts.length=0;
    dogs.draw(dt);
    dogs.contacts(()=>assert.fail("never push the player"));
    assert(!dogs.moved(),"no pedestrian grid rebuild at sprint speed");
    assert.equal(parts.length,visible ? 17 : 0);
    assert.equal(!!g.scene.getObjectByName("Calle · huellas")?.visible,visible);
    const body = parts[0];
    if (body) {
      assert.equal(body.id,"pinto.panuelo");
      assert(!collider.onRoad(body.x,body.z));
      assert(!collider.resolve({...body},.86,.15));
      assert(at(body)>-.01 && at(body)<77.01);
      if (previous) assert(dist(body,previous)<13.1*dt+.001,"continuous motion");
      for (const q of fixed) assert(dist(q,body)>q.r+.32,"tree");
      for (const q of furniture) assert(dist(q,body)>q.r+.32,"street furniture");
      for (const q of parts) if (q.id==="paw") {
        assert.equal(collider.floor(q.x,q.z,.15),.15);
        assert(q.y>=.15);
      }
    }
    previous=body;
    return body;
  }
  function reset() {
    previous=undefined;
    g.emit("teleport",{x:907.031,z:1327.183,heading});
  }
  for (const hz of [15,30,60,120]) {
    reset();
    const dt=1/hz, cam=new THREE.Vector3();
    let lead=0, count=0, separation=Infinity, bow=0, spring=0, top=0, returned=false;
    let bowGap=Infinity, runGap=0, running=0;
    let old;
    for (let i=0; i<=hz*15; i++) {
      const time=i*dt;
      input.y=time<5 ? 1 : time<6.75 ? 0 : time<9 ? 1 : -1;
      input.run=true;
      input.jump=i===Math.round(1.1*hz);
      const body=step(dt);
      env.uTime.value+=dt;
      player.update(dt);
      separation=Math.min(separation,dist(body,focus));
      top=Math.max(top,at(body));
      if (time<2) spring=Math.max(spring,Math.min(...parts.filter(q=>q.id==="paw").map(q=>q.y))-.15);
      if (time>5 && time<6.75) bow=Math.max(bow,body.pitch);
      // The real camera places the walker to the left. Merely getting
      // the dog in frame can leave it completely behind the walker.
      if (time>2 && time<6.5) {
        g.camera.updateMatrixWorld();
        const width=mobile ? 390 : 1010;
        const centre=cam.set(focus.x,focus.y+.8,focus.z).project(g.camera).x;
        const gap=(cam.set(body.x,body.y,body.z).project(g.camera).x-centre)*width/2;
        if (time>5.8) bowGap=Math.min(bowGap,gap);
        if (time<5) { runGap+=gap; running++; }
      }
      if (time>3 && time<5) {
        lead+=at(body)-at(focus);
        count++;
        g.camera.updateMatrixWorld();
        cam.set(body.x,body.y,body.z).project(g.camera);
        assert(Math.abs(cam.x)<.9 && Math.abs(cam.y)<.9,"within chase frame");
        if (old && hz>=60) for (const j of [7,10,13,16]) {
          if (parts[j].y===.15 && old[j].y===.15) assert(dist(parts[j],old[j])<.004,"stance paw holds");
        }
        old=parts.slice();
      }
      if (time>10 && at(body)<at(focus)-.5) returned=true;
    }
    assert(lead/count>2.4 && lead/count<3.6 && top>43);
    assert(separation>.6 && bow>.32 && spring>.3 && returned);
    assert(bowGap>75 && runGap/running>47,"dog visible beside the walker");
    console.log(who,hz,"Hz", { lead:+(lead/count).toFixed(2), bow:+bow.toFixed(2),
      clearance:+separation.toFixed(2), bowGap:Math.round(bowGap), runGap:Math.round(runGap/running) });
  }
  reset();
  g.firstPerson=true;
  input.y=1;
  for (let i=0; i<300; i++) {
    step(1/60);
    env.uTime.value+=1/60;
    player.update(1/60);
    if (i<180) continue;
    g.camera.updateMatrixWorld();
    for (const q of parts) {
      const v=new THREE.Vector3(q.x,q.y,q.z).project(g.camera);
      assert(Math.abs(v.x)<.96 && Math.abs(v.y)<.92,"visible running in first person");
    }
  }
  g.firstPerson=false;
  reset();
  step(.02);
  const still=parts.slice();
  g.photo=true;
  step(.05);
  assert.deepEqual(parts,still);
  g.photo=false;
  for (const key of ["handoff","selfPortrait","portraitSpace","audienceSpace","missionDrive"]) {
    g[key]={}; step(.05,false); delete g[key];
  }
  g.canRecover=()=>false;
  step(.05,false);
  delete g.canRecover;
  batch.count=batch.mesh.maxInstanceCount-16;
  step(.05,false);
  batch.count--;
  step(.05);
  chunks.list.delete("1,2");
  step(.05,false);
  chunks.list.set("1,2",tile);

  // Lead a slower walker, yield to a person coming the other way, then
  // reach the end of the block and return to the same doorstep at a trot.
  for (const speed of [1.5,3.8,8.4]) {
    reset();
    motion.matches=true;
    const dt=1/30;
    let furthest=0, closest=Infinity;
    for (let i=0; i<Math.ceil(94/speed/dt); i++) {
      const t=-16+i*speed*dt;
      Object.assign(focus,spot(t));
      focus.y = t>9 && t<10 ? .44 : .15;
      const person={on:true,...spot(24-1.5*(t-21)/speed,.9)};
      g.walkers=[person];
      const body=step(dt);
      closest=Math.min(closest,dist(body,person));
      furthest=Math.max(furthest,at(body));
      assert(body.y<.7 && body.pitch<.1,"reduced motion");
    }
    assert(furthest>74 && closest>.54);
    g.walkers=[];
    for (let i=0; i<30*28; i++) {
      Object.assign(focus,spot(Math.max(0,78-i*4*dt)));
      step(dt);
    }
    assert(Math.abs(at(previous))<.02,"home again");
    motion.matches=false;
  }
  // A person stopped by the narrow tree gap must still leave the dog a
  // way back. Two people abreast (or a vehicle) should stop it earlier.
  for (const obstacle of ["walker","pair","vehicle"]) {
    reset();
    if (obstacle==="pair") g.walkers=[{on:true,...spot(20,1)}, {on:true,...spot(20)}];
    if (obstacle==="vehicle") collider.dynamic.push({...spot(20,.38),r:1.2,owner:{}});
    let far=0;
    for (let i=0; i<30*18; i++) {
      Object.assign(focus,spot(Math.min(obstacle==="walker" ? 24 : 14,-16+8.4*i/30),.45));
      const body=step(1/30);
      far=Math.max(far,at(body));
      assert(dist(body,focus)>.52);
    }
    assert(obstacle==="walker" ? far>27 : far>15 && far<19);
    assert(Math.abs(at(previous))<.02,"returns without a second run");
    collider.dynamic.length=0;
    g.walkers=[];
  }
  reset();
  Object.assign(focus,spot(0,-1));
  assert(dist(step(.05),focus)>1.6,"leave room at a map pin");
  Object.assign(focus,spot(0,50));
  step(.05,false);
  dogs.clear();
  assert.equal(g.scene.children.filter(m=>m.name==="Calle · huellas").length,1);
}
try {
  for (const who of ["chavo","estudiante"]) await replay(who);
  console.log("PASS Orizaba, both avatars, motion, people, framing, capacity and cleanup");
} finally {
  hooks.deregister();
}
