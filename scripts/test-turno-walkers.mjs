// Walkers on the real delivery streets, with the car bays occupied. Keep
// the CPU test small by replacing only the GPU-facing crowd methods.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
const tiles = [[1,1], [1,2], [2,1], [2,2]];
const files = ["world/graph.bin", "landmarks/fields.bin", "people/clips.bin", "people/crowd.bin",
  ...tiles.map(([x,z]) => `world/c_${x}_${z}.bin`)];
const vite = await createServer({
  configFile: false, cacheDir: ".cache/test-turno-walkers", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
  define: { __ASSET_HASHES__: JSON.stringify(Object.fromEntries(files.map(k => [k,"test"]))) },
});
const load = name => vite.ssrLoadModule("/src/" + name + ".ts");
const random = Math.random;
try {
  globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
  const { createPedestrians } = await load("life/pedestrians");
  const { errands } = await load("v2/scenes/errands");
  const { Crowd } = await load("life/crowd"), { loadBodies } = await load("life/people");
  const { loadGraph } = await load("core/graph"), { readTile } = await load("world/terrain");
  const { World } = await load("world/collide"), { sample, totalMetres } = await load("turno/course");
  const { OPENING } = await load("core/config");
  const { romaCanopy, romaTrunks } = await load("world/roma-canopy");
  const { crossingPaint } = await load("world/roma-crossings");
  const { LUCERO, luceroGeometry } = await load("turno/market-detail");
  const { groundMesh, laneIndex } = await load("world/ground-mesh");
  const planted = [];
  const marks = JSON.parse(readFileSync("public/landmarks/landmarks.json"));
  const graph = await loadGraph(), collider = new World(), list = new Map();
  await collider.load(marks.heroes);
  for (const [cx,cz] of tiles) {
    const tile = await readTile({cx,cz,size:512});
    const { data } = tile, previous = data.pk.length;
    romaCanopy(tile);
    assert.equal(data.pk.length*2, data.pp.length);
    assert.equal(data.pk.length, data.pr.length);
    assert.equal(data.pk.length, data.ps.length);
    for (let i=previous; i<data.pk.length; i++)
      planted.push({ x:tile.x+data.pp[2*i]/50, z:tile.z+data.pp[2*i+1]/50 });
    list.set(cx+","+cz,tile);
    collider.add(tile);
  }
  assert(planted.length > 30);
  for (const p of planted) {
    assert.equal(collider.floor(p.x,p.z,.25), .15, "Pavement at "+JSON.stringify(p));
    assert(!collider.onRoad(p.x,p.z) && !collider.resolve({...p},.65,.15), "Trunk clearance "+JSON.stringify(p));
    let matches = 0;
    for(const tile of list.values()) romaTrunks(tile,p.x,p.z,(x,z,r)=>{
      if(Math.hypot(p.x-x,p.z-z) < .02 && r > .1 && r < .4) matches++;
    });
    assert.equal(matches,1,"one contact per tree");
  }
  // The sign and four rope anchors share the same façade coordinates as
  // the collision map. Check the actual mesh, including its lowest tassel.
  const display = luceroGeometry(), { position, uv } = display.attributes;
  const cosine = Math.cos(LUCERO.heading), sine = Math.sin(LUCERO.heading);
  const attachments = new Set();
  assert(display.index.count / 3 < 3000);
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i), v = position.getZ(i), y = position.getY(i);
    const x = LUCERO.x + u*cosine + v*sine, z = LUCERO.z - u*sine + v*cosine;
    assert(y > (collider.onRoad(x,z) ? 4.85 : 3.8), "clear the bus and pavement");
    assert(uv.getY(i)*1024 > 810 && (uv.getX(i)*1024 < 380 || uv.getX(i)*1024 > 600),
      "use only spare corners of the photo texture");
    if (Math.abs(u) < 9.7) continue;
    const hit = collider.sweep(LUCERO.x,LUCERO.z,x,z,y);
    assert(hit > .97 && hit < 1, "solid wall at the end of each stay and cord");
    attachments.add(y < 6 ? "sign" : Math.sign(u)+","+Math.sign(v));
  }
  assert.equal(attachments.size,5);
  display.dispose();
  // Verify both the packed ground vertices and the street they belong to.
  // Crossing strips are opaque even in the gaps between the paint bars.
  const lanes = laneIndex(graph), paint = [];
  for (const [key,tile] of list) {
    const bands = crossingPaint(tile, graph);
    const {pos,aux,index} = groundMesh(tile,graph,lanes.get(key) ?? []);
    let at = index.length - bands.length * 6;
    for (const b of bands) {
      const a = index[at]*4, u = index[at+1]*4, v = index[at+2]*4;
      assert.equal(aux[a],b.surface);
      assert(pos[a+1] > 4 && pos[a+1] < 9, "between the lane paint and the GPS");
      assert((pos[u+2]-pos[a+2])*(pos[v]-pos[a]) > (pos[u]-pos[a])*(pos[v+2]-pos[a+2]), "face up");
      for(let i=-5;i<=5;i++) for(let j=-2;j<=2;j++) {
        const r=b.half*i/5, f=b.depth*j/4;
        const x=b.x-b.dz*r+b.dx*f, z=b.z+b.dx*r+b.dz*f;
        assert(collider.onRoad(x,z) && collider.floor(x,z,.15) <= .01, "paint on road at "+x+","+z);
        for(const q of paint) {
          const dx=x-q.x, dz=z-q.z;
          assert(Math.abs(dx*q.dx+dz*q.dz) >= q.depth*.5-.03 ||
            Math.abs(dz*q.dx-dx*q.dz) >= q.half-.03, "no overlap at "+x+","+z);
        }
      }
      at += 6;
      paint.push(b);
    }
  }
  assert(paint.filter(b=>b.surface===12).length >= 30);
  console.log("Roma crossing and stop strips",paint.length);
  const { meta: {people:bodies} } = await loadBodies("crowd");
  Crowd.make = async (scene, size, clips) => Object.assign(Object.create(Crowd.prototype), {
    bodies, clips, dress() {}, flags() {}, place() {}, pose() {}, flush() {},
  });

  for (const mobile of [true, false]) {
    const quality = { mobile, tier: mobile ? "low" : "high", pedestrians: mobile ? 48 : 152 };
    const camera = new PerspectiveCamera(mobile ? 74 : 63, mobile ? 390/844 : 16/9);
    const g = { quality, mode: "title", time: "dia", camera, graph, collider, scene: new Scene(),
      chunks: {list, onRemove: []}, focus: new Vector3(OPENING.x,0,OPENING.z), speed: 0,
      heading: OPENING.heading, on() {} };
    const crowd = await createPedestrians(g, undefined, marks);
    let seed = 84, cityDraws = 0;
    Math.random = () => {
      cityDraws++;
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return seed / 2**32;
    };
    crowd.update(.1);
    cityDraws = 0;
    seed = 84;
    g.mode = "drive";
    g.speed = 15;
    g.missionDrive = {kind:"turno"};
    const poses = new Set();
    const p = {}, prev = [], samples = [];
    const cone = Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
    const dt = .1;
    for (let s = 0; s < totalMetres; s += dt*g.speed) {
      sample(s,p);
      g.focus.set(p.x,0,p.z);
      g.heading = p.heading;
      // The chapter records route progress after the first actor update.
      if (s) g.missionDrive.metres = s;
      const hx = Math.sin(g.heading), hz = Math.cos(g.heading);
      const eye = camera.position.set(p.x-5*hx,2.4,p.z-5*hz);
      camera.lookAt(p.x+8*hx,1,p.z+8*hz);
      crowd.update(dt);
      let active = 0, inView = 0;
      for (const [i,w] of g.walkers.entries()) {
        if (!w.on) { prev[i] = null; continue; }
        active++;
        const dx = w.x-eye.x, dz = w.z-eye.z, d = Math.hypot(dx,dz);
        const depth = dx*hx + dz*hz;
        const appeared = !prev[i] || Math.hypot(w.x-prev[i].x,w.z-prev[i].z) > 1;
        if (s > 0 && appeared && depth > 0) {
          assert(d >= 105, "walker appeared on screen at " + d);
          poses.add(w.role);
        }
        if (appeared) assert(w.y > .1, "new pedestrian on asphalt");
        if (s % 6 === 0 && depth > 0 && d < 68 && Math.abs(dx*hz-dz*hx) < cone*depth &&
            collider.sweep(eye.x,eye.z,w.x,w.z,1.65) > .99) inView++;
        prev[i] = { x:w.x, z:w.z };
      }
      assert(active <= Math.round(quality.pedestrians * .92));
      if (s % 6 === 0) samples.push(inView);
    }
    const frames = samples.filter(n => n > 0).length;
    console.log(quality.tier, "samples with visible pavement life", frames, "/", samples.length, [...poses]);
    assert(frames > samples.length * .75);
    assert(poses.size >= 4);
    assert.equal(cityDraws, 1, "replenishment shifted the city's random stream");

    // The person and their leash live in different batches. Hiding one
    // for Foto Roma must clear both, without removing them after the shot.
    for (const p of g.walkers) p.on=false;
    const x = g.focus.x, z = g.focus.z;
    const pet = {x:x+1,z,angle:0,stride:0};
    Object.assign(g.walkers[0],{on:true,x,y:.15,z,who:0,heading:0,size:1,width:1,
      role:"idle",frame:0,mix:0,chore:"dog",pet});
    const props = [];
    const draw = () => {
      props.length=0;
      errands(g,{count:0,mesh:{maxInstanceCount:99},put:id=>props.push(id)});
      return props;
    };
    assert(draw().includes("leash"));
    g.portraitSpace={x,z,radiusSq:.25};
    assert.deepEqual(draw(),[]);
    g.portraitSpace={x:pet.x,z,radiusSq:.25};
    assert.deepEqual(draw(),[]);
    g.portraitSpace=undefined;
    assert(draw().includes("leash"));
  }
} finally {
  Math.random = random;
  await vite.close();
}
