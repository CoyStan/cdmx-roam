// Replay the pedestrian system over real graph, collider, props and motion clips.
// Headless renderer with parked cars. Set TRACE=1 to log 4 Hz samples to
// stderr: site, seed, slot, tick, kind, clip, x,z,y, yaw, speed, pace,
// target x,z, detour, progress timer, edge distance, remaining route, crossing.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
globalThis.location = { search: "?q=medium", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.matchMedia = () => ({ matches: true });
globalThis.screen = { width: 390, height: 844 };
globalThis.devicePixelRatio = 2;
globalThis.fetch = async url => new Response(readFileSync("public/" + url.split("?")[0].replace(/^\/cdmx-roam\//, "")));

const vite = await createServer({
  cacheDir: ".cache/vite-4620-trace", logLevel: "error",
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true },
});
const load = name => vite.ssrLoadModule("/src/" + name + ".ts");
const random = Math.random;
try {
  const { createPedestrians } = await load("life/pedestrians");
  const { Footpaths } = await load("life/footpaths");
  const { Crowd } = await load("life/crowd");
  const { loadBodies } = await load("life/people");
  const { loadGraph } = await load("core/graph");
  const { readTile } = await load("world/terrain");
  const { World } = await load("world/collide");
  const { env } = await load("core/env");
  const { pickQuality } = await load("core/config");
  const { meta: { people: bodies } } = await loadBodies("crowd");
  const visible = [];
  Crowd.make = async (scene, size, clips) => Object.assign(Object.create(Crowd.prototype), {
    bodies, clips, dress() {}, flags() {}, pose() {}, flush() {},
    place(i,x,y,z,h,s,l,on) { visible[i] = on; },
  });
  const marks = JSON.parse(readFileSync("public/landmarks/landmarks.json"));
  const graph = await loadGraph(), collider = new World(), chunks = { list: new Map(), onRemove: [] };
  await collider.load(marks.heroes);
  const camera = new PerspectiveCamera(62, 390/844), focus = new Vector3();
  let travel;
  const g = { quality: pickQuality(), mode: "walk", time: "dia", focus, camera, graph, collider, chunks,
    scene: new Scene(), speed: 0, on(event, fn) { if (event === "teleport") travel = fn; } };
  const system = await createPedestrians(g), paths = new Footpaths(g, marks.props);
  const sites = [
    ["Reforma", -366,188, 2.04], ["Centro", 2714,-872, 2.44],
    ["Angel", -54,27, 2.03], ["Zocalo", 3626,-560, 3.01],
  ];
  const dt = .05, round = v => +v.toFixed(2), poses = new Set();
  let checks = 0, stalled = 0, overlap = 0, movingTicks = 0, pops = 0;
  for (const [name,x,z,h] of sites) {
    focus.set(x,0,z); g.heading = h;
    camera.position.set(x-4*Math.sin(h),2,z-4*Math.cos(h)); camera.lookAt(focus);
    for (let cx = Math.floor((x-155)/512); cx <= Math.floor((x+155)/512); cx++)
      for (let cz = Math.floor((z-155)/512); cz <= Math.floor((z+155)/512); cz++) {
        const key = cx+","+cz;
        if (chunks.list.has(key)) continue;
        const c = await readTile({cx,cz,size:512}); chunks.list.set(key,c); collider.add(c);
      }
    paths.sync();
    for (let seed = 1; seed <= 3; seed++) {
      let state = seed;
      Math.random = () => ((state = Math.imul(1664525,state)+1013904223 >>> 0) / 4294967296);
      travel();
      const prev = [], stats = {name,seed, on:0, moving:0, checks:0, stuck:0, snaps:0, maxYaw:0, overlap:0, off:0, pop:0, hits:0, pause:0};
      for (let frame=0; frame<1200; frame++) {
        env.uTime.value = frame*dt;
        system.update(dt);
        const list = g.walkers;
        for (let i=0; i<list.length; i++) {
          const p = list[i], o = prev[i], near = Math.hypot(p.x-x,p.z-z) < 45;
          if (o?.visible && (!p.on || !visible[i]) && o.near) stats.pop++;
          if (!p.on) { prev[i] = null; continue; }
          stats.on++;
          const moving = p.kind !== "stand" && !p.pause && !p.look;
          if (p.pause) {
            stats.pause++;
            if (p.speed < .1) poses.add(p.role);
          }
          // The independent obstacle index owns separate fixture objects.
          const seat = p.role === "sit" ? paths.fixtures.find(s =>
            s.x === p.prop.x && s.z === p.prop.z && s.kind === p.prop.kind) : undefined;
          if (paths.blocked(p.x,p.z,.32,seat) || collider.resolve({x:p.x,z:p.z},.32,.15)) stats.hits++;
          if (near) {
            if (moving) {
              stats.moving++;
              if (p.y < .1 && !p.hop) stats.off++;
            }
            for (let j=0; j<i; j++) {
              const q = list[j];
              if (q.on && (p.x-q.x)**2+(p.z-q.z)**2 < .55**2) stats.overlap++;
            }
            if (o) {
              const yaw = Math.abs(Math.atan2(Math.sin(p.heading-o.h),Math.cos(p.heading-o.h))) * 180/Math.PI;
              stats.maxYaw = Math.max(stats.maxYaw,round(yaw));
              if (yaw > 12) stats.snaps++;
              if (Math.hypot(p.x-o.x,p.z-o.z)>.3) stats.pop++;
            }
          }
          // Count disjoint 4 s intervals without a planned pause, within 45 m.
          let start = moving && near ? o?.start ?? {x:p.x,z:p.z,t:frame} : null;
          if (start && frame-start.t >= 80) {
            stats.checks++;
            if (Math.hypot(p.x-start.x,p.z-start.z) < 1) stats.stuck++;
            start = null;
          }
          prev[i] = {x:p.x,z:p.z,h:p.heading,visible:visible[i],near,start};
          if (process.env.TRACE && near && moving && frame%5===0)
            console.error(name,seed,i,frame,p.kind,p.role,...[p.x,p.z,p.y,p.heading,p.speed,p.pace,p.cx,p.cz,p.detour,p.stuck,p.s,p.route.length,p.hop].map(round));
        }
      }
      console.log(JSON.stringify(stats));
      assert.equal(g.walkers.length,g.quality.pedestrians);
      assert.equal(stats.hits,0,"entered a building, parked car or fixture");
      assert.equal(stats.snaps,0,"turned more than 12 degrees in one tick");
      assert.equal(stats.off,0,"walked on asphalt without a crossing");
      assert.ok(stats.on >= g.quality.pedestrians * (name === "Reforma" || name === "Angel" ? .95 : 1)*1200*.98,"population");
      checks += stats.checks; stalled += stats.stuck; overlap += stats.overlap;
      movingTicks += stats.moving; pops += stats.pop;
    }
  }
  assert.ok(checks > 650 && stalled/checks < .02, "too many near walkers trapped within 1 m");
  assert.ok(overlap < movingTicks*.001, "too many shoulder overlaps");
  assert.ok(pops <= 2, "repeated near-camera hiding or recycling");
  assert.ok(poses.has("look") && poses.has("arms") && poses.has("idle"),"varied stops");
  console.log("PASS", {checks, stalled, overlap, movingTicks, pops, poses:[...poses]});

  // Travel can unload and reload a tile between two updates. Its new
  // fixtures must replace the old solids, including occupied benches.
  const before = paths.fixtures.length;
  for (const [key,c] of chunks.list) chunks.list.set(key, {...c});
  assert.ok(paths.sync());
  assert.equal(paths.fixtures.length,before,"duplicate obstacles after travel");
  assert.equal(paths.sync(),false,"unchanged tiles should reuse the index");

  // A curb and a clear landing. Release the walker only when the opposing
  // signal goes red AND the vehicle has gone. Use a fixed-time light phase.
  const { signalPhase } = await load("world/furniture");
  const { refreshLayout } = await load("v2/scenes/contacts");
  let take;
  const street = {
    ...g, on(name,fn) { if (name==="take") take=fn; },
    quality: {...g.quality, pedestrians:2}, chunks:{list:new Map(),onRemove:[]},
    graph:{edges:[],around:()=>[],nearest:()=>null},
    collider:{dynamic:[], sweep:()=>1, floor:(x,z)=>z>0 && z<4 ? 0 : .15, resolve:()=>false},
    focus:new Vector3(12,0,-12), heading:0,
  };
  const sim = await createPedestrians(street);
  sim.update(dt);
  const [a,b] = street.walkers;
  function walk(p,x,z,dest,kind="roam") {
    const h = z < dest ? 0 : Math.PI;
    Object.assign(p,{x,y:.15,z,cx:x,cz:z,lastX:x,lastZ:z,heading:h,seen:h,kind,on:true,
      route:[x,dest],gait:"walk",role:"walk",pace:1.35,speed:1.35,prop:undefined,edge:null,
      vx:0,vz:0,stuck:0,pause:0,look:0,detour:0,hop:0,side:1});
  }
  function advance(n) { for(let k=0;k<n;k++) sim.update(dt); }
  walk(a,0,-.65,7,"walk"); walk(b,20,-50,-20);
  const signal = Footpaths.prototype.signal;
  Footpaths.prototype.signal = () => ({x:0,z:0});
  env.uTime.value = 3;
  assert.equal(signalPhase(0,0,Math.PI/2,3),"green");
  advance(120);
  assert.ok(a.hop && a.pause && a.z<0,"wait for the light");
  env.uTime.value = 30;
  assert.equal(signalPhase(0,0,Math.PI/2,30),"red");
  street.collider.dynamic.push({x:0,z:2,r:1});
  advance(30);
  assert.ok(a.pause && a.z<0,"wait for traffic");
  street.collider.dynamic.length=0;
  advance(105);
  assert.ok(a.z>4 && !a.hop,"finish crossing");
  Footpaths.prototype.signal = signal;
  // Opposing walkers start on precisely the same line, then a walker passes
  // a tree. Test visible separation, continued travel and the whole path.
  walk(a,0,-19,-5); walk(b,0,-11,-25);
  let separation=Infinity;
  for(let k=0;k<120;k++) {
    sim.update(dt);
    separation=Math.min(separation,Math.hypot(a.x-b.x,a.z-b.z));
  }
  assert.ok(separation>.6 && a.z>b.z,"pass without overlapping, closest "+separation);
  walk(a,0,-19,-5); walk(b,20,-50,-20);
  refreshLayout(street,[0,-15,.6],()=>{});
  for(let k=0;k<160;k++) {
    sim.update(dt);
    assert.ok(Math.hypot(a.x,a.z+15)>=.94,"tree clearance");
  }
  assert.ok(a.on && a.z>-13,"resume the same route past the trunk");
  console.log("PASS curb, head-on (closest "+round(separation)+" m), tree");

  // The previous driver must never materialize in a full crowd, on the
  // roadway or inside a shop. Reuse a spare slot on the boarding side.
  street.mode="drive";
  street.focus.set(0,0,2);
  street.heading=Math.PI/2;
  walk(a,2,-1,-10); walk(b,-2,-1,-10);
  take({x:0,z:-1});
  assert.ok(a.look && b.look && a.kind==="roam" && b.kind==="roam","witnesses should pause");
  b.on=false;
  const sweep=street.collider.sweep;
  street.collider.sweep=()=>.6;
  take({x:0,z:1});
  assert(!b.on,"no exit through a wall");
  street.collider.sweep=sweep;
  take({x:0,z:1});
  assert(b.on && b.kind==="stand" && b.still==="wave" && b.z<=0 && b.y>.1);
  assert.equal(street.walkers.length,2);
  advance(4);
  assert.equal(b.role,"wave");
  console.log("PASS driver on pavement, capped crowd, witnesses and walls");
} finally {
  Math.random = random;
  await vite.close();
}
