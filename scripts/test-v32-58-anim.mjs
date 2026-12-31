// CPU replay with the real walkers, clips, atlas and batches. Mirror the uncached
// writes, including inactive slots, and let Three choose the actual upload ranges.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Matrix4, PerspectiveCamera, Quaternion, Scene, Texture, TextureLoader, Vector3 } from "three";
import { WebGLAttributes } from "three/src/renderers/webgl/WebGLAttributes.js";
import { createServer } from "vite";

globalThis.location = { search: "?q=medium", href: "http://127.0.0.1:4668/cdmx-roam/" };
globalThis.matchMedia = () => ({ matches: true });
globalThis.screen = { width: 390, height: 844 };
globalThis.devicePixelRatio = 2;
globalThis.fetch = async url => new Response(readFileSync("public/" + url.split("?")[0].replace(/^\/cdmx-roam\//, "")));
TextureLoader.prototype.loadAsync = async () => new Texture();
const vite = await createServer({
  cacheDir: ".cache/vite-4668-anim", logLevel: "error", optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const load = name => vite.ssrLoadModule("/src/" + name + ".ts");
const random = Math.random;
try {
  const { createPedestrians } = await load("life/pedestrians");
  const { cityCrowd } = await load("life/city-crowd");
  const { Contacts } = await load("life/crowd");
  const { displayWidth } = await load("life/stand");
  const { pickQuality } = await load("core/config");
  const { env } = await load("core/env");
  const { loadGraph } = await load("core/graph");
  const { readTile } = await load("world/terrain");
  const { World } = await load("world/collide");
  const collider = new World(), chunks = { list: new Map(), onRemove: [] };
  await collider.load(JSON.parse(readFileSync("public/landmarks/landmarks.json")).heroes);
  const camera = new PerspectiveCamera(62, 390/844), focus = new Vector3(), scene = new Scene();
  let teleport;
  const g = { quality: pickQuality(), graph: await loadGraph(), chunks, scene, camera, focus, collider,
    on(event, fn) { if (event === "teleport") teleport = fn; } };
  const system = await createPedestrians(g), crowd = await cityCrowd(g), contact = Contacts.of(scene);
  assert.equal(crowd.size, 50, "40 walkers, the cook, Luz, a shared portrait slot, Mom and the six in Nico’s panorama");
  for (let i = 40; i < 50; ++i) assert.equal(crowd.mesh.getVisibleAt(i), false);
  const { mesh, rows, bodies, clips } = crowd, attr = contact.mesh.instanceMatrix;
  const self = crowd.self.slice(), transforms = mesh._matricesTexture.image.data.slice(), shadows = attr.array.slice();
  const who = new Int8Array(40), geometry = new Int32Array(40), visible = Array(40).fill(false);
  const m = new Matrix4(), p = new Vector3(), scale = new Vector3(), q = new Quaternion(), up = new Vector3(0,1,0);
  const previous = [];
  let used = 1, pending = 0, stats;
  function observe(target, name, reference) {
    const fn = target[name];
    target[name] = (...args) => { reference(...args); return fn.apply(target, args); };
  }
  observe(crowd, "dress", (i, body, top, bottom, bag, flags, hair = 1, skin = 1) => {
    who[i] = body;
    geometry[i] = crowd.geo[body][0];
    self.set([body * displayWidth, ...top, flags, ...bottom, hair, ...bag, skin], 16*i + 3);
  });
  observe(crowd, "flags", (i, flags) => { self[16*i + 7] = flags; });
  crowd.rows = new Proxy(rows, { get(o, key) { stats.rows++; return o[key]; } });
  observe(crowd, "pose", (i, a, fa, b, fb, blend) => {
    const key = role => role === "cook" || !bodies[who[i]].woman ? role : "f-" + role;
    self[16*i] = rows[key(a)] + (fa % clips.list[key(a)].n) + .5;
    self[16*i + 1] = rows[key(b)] + (fb % clips.list[key(b)].n) + .5;
    self[16*i + 2] = blend;
    stats.poses++;
  });
  observe(crowd, "place", (i, x, y, z, h, size, lod, on, width = 1) => {
    visible[i] = on;
    if (!on) return;
    geometry[i] = crowd.geo[who[i]][lod];
    m.compose(p.set(x,y,z), q.setFromAxisAngle(up,h), scale.set(size*width,size,size)).toArray(transforms,16*i);
    stats.placed++;
    const args = [x,y,z,h,size,width];
    if (previous[i]?.every((v,j) => Object.is(v,args[j]))) stats.static++;
    previous[i] = args;
  });
  observe(mesh, "setMatrixAt", () => stats.writes++);
  function shadow(i, x, y, z, size) {
    stats.contacts++;
    pending = Math.max(pending, i + 1);
    m.makeScale(size,1,size).setPosition(x,y+.025,z).toArray(shadows,16*i);
  }
  observe(contact, "set", (i,...args) => { if (!i) shadow(i,...args); });
  observe(contact, "begin", () => { used = 1; });
  observe(contact, "put", (...args) => { if (used < 129) shadow(used++,...args); });

  let gpu;
  const buffers = WebGLAttributes({
    createBuffer() { return {}; }, bindBuffer() {},
    bufferData(target, array) { gpu = array.slice(); },
    bufferSubData(target, offset, array, start = 0, count = array.length) {
      gpu.set(array.subarray(start,start+count), offset/4);
      stats.bytes += count*4;
      stats.uploads++;
    },
  });
  buffers.update(attr, 0);
  function check(render = true) {
    assert.deepEqual(crowd.self, self);
    assert.deepEqual(mesh._matricesTexture.image.data, transforms);
    assert.deepEqual(attr.array, shadows);
    assert.equal(contact.mesh.count, used);
    for (let i = 0; i < 40; i++) {
      assert.equal(mesh.getVisibleAt(i), visible[i]);
      assert.equal(mesh.getGeometryIdAt(i), geometry[i]);
    }
    if (render) {
      const before = stats.bytes;
      buffers.update(attr, 0);
      assert.deepEqual(gpu, shadows);
      assert.equal(stats.bytes - before, pending * 64);
      pending = 0;
      stats.frames++;
    }
  }
  const sites = [
    ["hill", -1331.71,727.71,-.94, [-1327,2.9,724.1,-1348,7.6,741,55]],
    ["tower-insurgentes", 16,83,2.03, [16,26,83,-30,34,109,46]],
    ["tower-reforma", -89,44,2.03, [-89,23,44,-121,29,-10,44]],
    ["angel", -54,27,2.03],
  ];
  let seed = 20261227;
  Math.random = () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 2**32);
  for (const [name,x,z,h,cam] of [...sites, sites[0], sites[3]]) {
    const initialVersion = attr.version;
    stats = { name, contacts: 0, frames: 0, poses: 0, rows: 0, placed: 0, static: 0, writes: 0, bytes: 0, uploads: 0 };
    for (let cx = Math.floor((x-175)/512); cx <= Math.floor((x+175)/512); cx++)
      for (let cz = Math.floor((z-175)/512); cz <= Math.floor((z+175)/512); cz++) {
        const key = cx + "," + cz;
        if (chunks.list.has(key)) continue;
        const tile = await readTile({cx,cz,size:512});
        chunks.list.set(key,tile); collider.add(tile);
      }
    g.time = cam ? "noche" : "dia";
    g.heading = h;
    focus.set(x,0,z);
    teleport();
    for (let frame = 0; frame < 360; frame++) {
      const dt = [.05,1/60,1/24,1/120,.027][frame%5];
      env.uTime.value += dt;
      g.photo = frame >= 180 && frame < 240;
      g.mode = frame >= 240 && frame < 320 ? "drive" : "walk";
      g.speed = g.mode === "drive" ? 12 : frame >= 320 ? 3 : 0;
      focus.x += dt*g.speed*Math.sin(h); focus.z += dt*g.speed*Math.cos(h);
      if (cam && frame < 180) {
        camera.position.fromArray(cam); camera.lookAt(cam[3],cam[4],cam[5]); camera.fov = cam[6];
      } else {
        camera.position.set(focus.x-4*Math.sin(h),2,focus.z-4*Math.cos(h)); camera.lookAt(focus);
        camera.fov = g.photo ? 20 + frame%60 : 62;
      }
      if (g.mode === "drive") contact.set(0,0,-50,0,0);
      else if (!g.photo) contact.set(0,focus.x,.15,focus.z,.95);
      system.update(dt);
      check();
    }
    assert.equal(g.walkers.length, 40);
    const baseRows = 2*stats.poses, baseBytes = stats.frames*attr.array.byteLength;
    const marks = attr.version-initialVersion, baseMarks = stats.contacts+stats.frames;
    console.log(JSON.stringify({ ...stats, baseRows, baseBytes, marks, baseMarks }));
    assert.ok(marks < baseMarks);
    assert.equal(stats.writes, stats.placed - stats.static);
    assert.ok(stats.rows >= stats.poses && stats.rows < 2*stats.poses);
    assert.ok(stats.bytes < baseBytes);
    assert.ok(stats.uploads <= stats.frames);
  }

  // Exercise all 40 at once, the zero-weight end of a blend, and two different
  // doubles with the same Float32 rounding on opposite sides of a clip seam.
  const tint = [.1,.2,.3], ids = [false,true].map(f => bodies.findIndex(b => b.woman === f));
  const cycle = clips.list.walk.n;
  for (let t = 0; t < 9; t++) {
    contact.begin();
    for (let i = 0; i < 40; i++) {
      if (t === 0 || t === 5) crowd.dress(i, ids[(i+t)%2], tint, tint, tint, i%4);
      const h = i === 0 ? -0 : -Math.PI + i/6;
      const b = t === 3 ? "cook" : "walk";
      crowd.pose(i, "talk", t*.333, b, cycle + (t < 2 ? -1e-9 : 1e-9), Math.max(0,1-t*.5));
      const on = t !== 6 && (t !== 7 || i%2 === 0);
      const x = i < 20 ? i : i + t/11;
      crowd.place(i,x,.15,-i,h,1,t%3,on,.94);
      if (on) contact.put(x,.15,-i,.93);
    }
    contact.end(); crowd.flush();
    check(t !== 5);
  }
  // Change each placement input in isolation, including signed zero.
  const args = [0,0,0,0,1,1];
  crowd.place(0,0,0,0,0,1,2,true,1);
  check();
  for (const index of [0,1,2,3,4,5,0]) {
    args[index] = index === 0 && Object.is(args[0], 0) ? -0 : index + .25;
    crowd.place(0,...args.slice(0,5),2,true,args[5]);
    check();
  }
  // Even without a pedestrian update the player must upload independently.
  const before = stats.bytes;
  contact.set(0,-0,3.25,2,.75);
  check();
  assert.equal(stats.bytes-before, 64);
  // Full capacity, skipped render, then shrink. Inactive storage must agree too.
  contact.begin();
  for (let i = 0; i < 130; i++) contact.put(i,1,-i,.91);
  contact.end();
  check(false);
  contact.begin(); contact.put(5,2,3,1); contact.end();
  check();
  console.log("PASS full arrays, visibility, geometry, player-only updates and deferred uploads");
} finally {
  Math.random = random;
  await vite.close();
}
