// CPU replay of the actual walker, skin and collision surfaces. No canvas or
// browser is needed. Include the 15 Hz main-loop cadence.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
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

const motion = { matches: false }, keys = new Map();
globalThis.screen = { width: 390, height: 844 };
globalThis.devicePixelRatio = 1;
globalThis.window = { addEventListener: (name, fn) => keys.set(name, fn) };
globalThis.matchMedia = q => q.includes("reduced-motion") ? motion : { matches: false };
globalThis.fetch = async path => new Response(read(path));
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
const { World } = await load("world/collide");
const { readTile } = await load("world/terrain");
const { env } = await load("core/env");
const { jumpInput } = await load("ui/state");
const { JOINT, Clips, gaitPair, playerLegs } = await load("life/people");
const clips = await Clips.load();
const flat = new World(), shop = new World();
shop.addLandmarkWalls([[[-12, 4, -.53, 4, -.53, 4.08, -12, 4.08]], [[.53, 4, 12, 4, 12, 4.08, .53, 4.08]]]);

// Use the actual Reforma tile and the eight treads at the Senado. Include
// the road-to-pavement transition in the first step.
const senate = new World(), pack = "reforma_artdeco_towers";
const { landmarks } = JSON.parse(gunzipSync(read("world/landmark_manifest.json.gz")));
const { world_pivot: { x, y, z }, rotation_rad: angle } = landmarks.find(l => l.id === "senado_republica");
senate.add(await readTile({ cx: Math.floor(x / 512), cz: Math.floor(z / 512), size: 512 }));
const model = (await load("v2/landmarks/" + pack)).default.find(l => l.replaces === "senado_republica").build(THREE);
const stage = model.group ?? model;
stage.position.set(x, y, z);
stage.rotation.y = angle;
senate.addLandmarkSurfaces(stage, pack, [])(true);
const point = v => stage.localToWorld(new THREE.Vector3(0, 0, v));

async function check(who) {
  globalThis.location = { search: "?who=" + who };
  const { createPlayer, createVehicleCameraTransition } = await load("life/player", "?" + who);
  const input = { x: 0, y: 0, jump: false, run: false, lookX: 0, lookY: 0, zoom: 0 };
  const jump = jumpInput(input), p = new THREE.Vector3(), events = new Map();
  const mobile = who === "estudiante";
  const g = {
    input, mode: "walk", heading: 0, speed: 0, focus: p, collider: flat,
    quality: { mobile, tier: mobile ? "low" : "high" }, scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(60, mobile ? .5 : 16/9, .1, 350),
    on(name, fn) { if (!events.has(name)) events.set(name, []); events.get(name).push(fn); },
    emit(name, value) { for (const fn of events.get(name) ?? []) fn(value); },
  };
  const player = await createPlayer(g, read => read()), mesh = g.scene.getObjectByName("player");
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  mesh.material.onBeforeCompile(shader);
  const row = shader.uniforms.uBones.value.image.data, { body } = mesh.geometry.userData;
  assert.equal(body.id, who);
  const legs = playerLegs(mesh.geometry, null, null, row);
  const joint = j => {
    const [x, y, z] = body.joints.slice(j * 3, j * 3 + 3);
    const at = o => row[o]*x + row[o+1]*y + row[o+2]*z + row[o+3];
    return new THREE.Vector3(at(j*12), at(j*12+4), at(j*12+8)).multiplyScalar(body.scale)
      .applyQuaternion(mesh.quaternion).add(mesh.position);
  };
  const steps = [];
  let jumps = 0, lands = 0;
  g.on("step", () => steps.push(p.z));
  g.on("jump", () => jumps++);
  g.on("land", () => lands++);
  function tick(n = 1, dt = 1/60) {
    for (let i = 0; i < n; i++) {
      env.uTime.value += dt;
      player.update(dt);
      mesh.material.onBeforeRender(null, g.scene, g.camera, mesh.geometry, mesh);
    }
  }
  function start(collider = flat, at = { x: 0, z: 0 }, heading = 0) {
    g.collider = collider;
    g.firstPerson = motion.matches = jump.reset = jump.pressed = false;
    Object.assign(input, { x: 0, y: 0, jump: false, run: false });
    keys.get("keyup")({ code: "KeyX" });
    g.emit("teleport", { ...at, heading });
    tick();
    steps.length = jumps = lands = 0;
    assert.equal(g.speed, 0);
  }

  // Same inputs under different frame schedules. The first cut must keep
  // momentum and the reverse must plant a foot before covering much ground.
  const traces = [];
  for (const hz of [15, 30, 60, 120]) {
    const dt = 1/hz;
    start();
    input.y = 1;
    input.run = true;
    tick(hz/5, dt);
    const launch = p.z;
    tick(9*hz/5, dt);
    const forward = p.z, top = g.speed;
    assert(launch > 1 && top >= 7.19 && top <= 8.41);
    input.y = 0;
    input.x = 1;
    let minimum = top;
    for (let i = 0; i < hz; i++) { tick(1, dt); minimum = Math.min(minimum, g.speed); }
    const overrun = p.z - forward, exit = -p.x;
    assert(minimum > top * .68 && overrun < .6 && Math.abs(g.heading + Math.PI/2) < .01);
    if (top > 8) assert(minimum > top * .85 && forward > 15.8 && exit > 7.8);
    input.x = 0;
    tick(hz, dt);
    const stop = -p.x - exit;
    assert(stop > .18 && stop < .4 && g.speed === 0);
    traces.push([launch, forward, overrun, exit, stop]);
    start();
    input.run = true;
    input.y = 1;
    tick(hz, dt);
    const turn = p.z;
    input.y = -1;
    tick(hz/5, dt);
    assert(p.z < turn - .65 && Math.cos(g.heading) < -.98);
  }
  for (const sample of traces) sample.forEach((d, i) => assert(Math.abs(d - traces[0][i]) < .01));
  console.log(who, "15/30/60/120 Hz, metres at .2 s, 2 s, overrun, exit and braking", traces[2].map(v => +v.toFixed(3)));

  start();
  input.x = input.y = 1;
  tick(3);
  assert(Math.hypot(p.x, p.z) > .08);
  tick(57);
  assert(Math.abs(p.x + p.z) < 1e-6 && Math.abs(g.speed - 3.8) < .001);
  input.x = 0;
  input.y = .2;
  tick(45);
  assert(Math.abs(g.speed - .76) < .001);
  keys.get("keydown")({ code: "KeyX" });
  input.y = 1;
  tick(45);
  assert(Math.abs(g.speed - 1.5) < .001);
  keys.get("blur")();
  tick(45);
  assert(Math.abs(g.speed - 3.8) < .001);

  // The shoe mesh and its authored stride differ between the two bodies.
  const stride = gaitPair(clips, body, "f-run", "sprint").stride(1);
  start();
  input.y = 1;
  input.run = true;
  tick(120);
  steps.length = 0;
  const previous = [];
  let planted = 0, slip = 0, lift = 0;
  for (let i = 0; i < 180; i++) {
    tick();
    assert(row.every(Number.isFinite));
    for (const side of [0, 1]) {
      const toe = joint(side ? JOINT.toeR : JOINT.toeL);
      const gap = mesh.position.y + legs.sole(side) * body.scale - p.y;
      assert(gap > -.003);
      lift = Math.max(lift, gap);
      if (gap < .017 && previous[side]) {
        const delta = previous[side].sub(toe);
        slip = Math.max(slip, Math.hypot(delta.x, delta.z));
        planted++;
      }
      previous[side] = gap < .017 ? toe : undefined;
    }
  }
  const step = (steps.at(-1) - steps[0]) / (steps.length - 1);
  assert(planted > 30 && slip < .004 && lift > .23 && Math.abs(2*step - stride) < .05);
  console.log(who, "cycle and max planted toe drift (m)", (2*step).toFixed(3), slip.toFixed(4));

  // Run through a 1.06 m doorway. Stop within a handspan of a contact
  // 7.6 m away after releasing jog at the two-second mark.
  start(shop);
  input.y = 1;
  tick(120);
  input.y = 0;
  tick(30);
  assert(Math.hypot(p.x, p.z - 7.6) < .08 && g.speed === 0);
  start(shop, { x: 3, z: 0 });
  input.y = 1;
  input.run = true;
  tick(15, .05);
  steps.length = 0;
  tick(12, .05);
  assert(Math.abs(p.z - 3.68) < .003 && steps.length === 0 && g.speed === 0);
  input.x = 1;
  tick(18);
  assert(p.x < 1.7 && p.z <= 3.68 && g.heading < -1.45);
  input.y = -1;
  tick(6);
  assert(p.z < 3.4);

  // The projected disc for a street sign has no height metadata. Preserve
  // its full width and the 19 cm travel limit of an ordinary 50 ms jog.
  const post = { x: 0, z: 4.3, r: .095 };
  flat.dynamic.push(post);
  start(flat, { x: .09, z: 0 });
  input.y = 1;
  let nearest = Infinity;
  for (let i = 0; i < 45; i++) {
    const before = p.clone();
    tick(1, .05);
    assert(before.distanceTo(p) <= .190001);
    nearest = Math.min(nearest, Math.hypot(p.x - post.x, p.z - post.z));
  }
  assert(nearest >= .415 - 1e-7 && nearest < .416 && p.x > .4 && p.z > 5.3);
  flat.dynamic.pop();

  let biggest = 0, lowest = Infinity;
  for (const up of [true, false]) {
    const begin = point(up ? 56 : 48);
    start(senate, begin, up ? angle - Math.PI : angle);
    const treads = new Set();
    let head = joint(JOINT.head);
    input.y = 1;
    for (let i = 0; i < 135; i++) {
      tick();
      treads.add(Math.round(100*p.y));
      const next = joint(JOINT.head);
      biggest = Math.max(biggest, Math.abs(next.y - head.y));
      head = next;
      for (const side of [0, 1]) {
        const toe = joint(side ? JOINT.toeR : JOINT.toeL);
        const gap = mesh.position.y + legs.sole(side) * body.scale - senate.floor(toe.x, toe.z, p.y, true);
        lowest = Math.min(lowest, gap);
      }
    }
    for (let i = 1; i <= 8; i++) assert(treads.has(13 + i*16));
    assert(Math.hypot(p.x - begin.x, p.z - begin.z) > 8 && !jumps && !lands);
  }
  console.log(who, "Senado, peak head step and minimum sole clearance (m)", biggest.toFixed(3), lowest.toFixed(3));
  assert(biggest < .10 && lowest > -.01);

  for (const hz of [15, 30, 60, 120]) {
    const dt = 1 / hz;
    start();
    jump.y = 1;
    tick(hz, dt);
    assert(p.z > .005 && p.z < .4 && g.speed === 0, "a quick direction tap takes a single small step");

    for (const pause of [0, .05, .23]) {
      start();
      input.y = 1;
      input.run = true;
      tick(hz, dt);
      input.run = false;
      jump.runGrace = .115;
      tick(Math.round(hz * pause), dt);
      const startZ = p.z;
      input.jump = jump.pressed = true;
      tick(Math.round(hz / 15), dt);
      input.jump = false;
      for (let i = 0; i < hz && !lands; i++) tick(1, dt);
      assert.equal(lands, 1);
      const range = p.z - startZ;
      if (pause <= .05) {
        assert(range > 3.4 && g.speed > 8, "sprint jump with two thumbs at " + hz + " Hz, " + range);
      } else {
        assert(range < 2.55, "expired run press should jog");
      }
      tick(hz, dt);
      assert(g.speed < 4, "landing clears sprint");
    }
  }
  for (const held of [true, false]) {
    start();
    const floor = p.y;
    input.jump = held;
    jump.pressed = true;
    tick();
    assert(jumps === 1 && p.y > floor);
    let peak = 0;
    for (let i = 0; i < 60; i++) { tick(); peak = Math.max(peak, p.y - floor); }
    assert.equal(jumps, 1);
    assert.equal(lands, 1);
    assert(held ? peak > .57 && peak < .6 : peak > .48 && peak < .52);
  }
  for (const delay of [.15, .36, .45]) {
    start();
    input.jump = true;
    tick(delay * 100, .01);
    input.jump = false;
    jump.pressed = true;
    tick(15, .05);
    assert.equal(jumps, delay === .15 ? 1 : 2, "touchdown buffer at " + delay);
  }
  start();
  jump.pressed = true;
  tick(1, .01);
  jump.reset = true;
  tick(15, .05);
  assert.equal(jumps, 0, "pause during loading");
  const ledge = { floor: (x, z) => z < 1 ? 1.1 : 0, dynamic: [], resolve() {}, sweep: () => 1 };
  for (const frames of [10, 14]) {
    start(ledge);
    input.y = 1;
    for (let i = 0; i < 90 && p.y >= 1.1; i++) tick(1, 1/120);
    tick(frames, 1/120);
    jump.pressed = true;
    tick(1, 1/120);
    assert.equal(jumps, frames === 10 ? 1 : 0, "edge grace");
  }

  start();
  motion.matches = g.firstPerson = input.run = true;
  input.y = 1;
  input.lookX = Math.PI/2;
  tick(90);
  assert(!mesh.material.colorWrite && p.x < -10 && Math.abs(p.z) < .001);
  assert.equal(g.camera.fov, mobile ? 68 : 60);
  assert(Math.abs(g.camera.position.y - p.y - 1.6*body.scale) < .001);
  g.mode = "drive";
  g.vehicle = "moto";
  g.emit("mode");
  tick();
  assert(!mesh.visible);
  g.mode = "walk";
  input.run = false;
  input.y = 0;
  g.emit("mode", { x: 1, y: .15, z: 2, heading: -.7 });
  tick();
  assert(p.x === 1 && p.z === 2 && g.speed === 0 && g.heading === -.7);

  // Enter facing away from the car, then get out. The camera owner supplies
  // its live pose each frame, including the first one after a mode change.
  g.firstPerson = false;
  tick();
  const glide = createVehicleCameraTransition(g), camera = g.camera;
  const walk = camera.clone(), drive = camera.clone();
  drive.position.set(4, 3, -4);
  drive.rotateY(Math.PI);
  drive.fov += 8;
  drive.updateProjectionMatrix();
  const prop = new THREE.Mesh(), surface = { ...THREE.ShaderLib.basic, uniforms: {} };
  prop.material.customProgramCacheKey = () => "cdmx-furniture";
  g.scene.add(prop);
  glide.update(1/60);
  prop.material.onBeforeCompile(surface);
  function frame(target, blend = false) {
    camera.copy(target);
    glide.update(1/60);
    assert.equal(camera.position.equals(target.position), !blend);
    assert.equal(camera.quaternion.equals(target.quaternion), !blend);
    assert.equal(camera.fov === target.fov, !blend);
    assert(surface.uniforms.uFollowEye.value.equals(camera.position));
  }
  for (const interrupt of [false, true]) {
    for (const [mode, target] of [["drive", drive], ["walk", walk]]) {
      motion.matches = !interrupt;
      g.mode = mode;
      g.emit("mode", { x: 1, y: .15, z: 2, heading: -.7 });
      if (interrupt) frame(target, true);
      motion.matches = true;
      frame(target);
      motion.matches = false;
      frame(target); // Restoring motion must not resume the old sweep.
    }
  }
}
try {
  for (const who of ["chavo", "estudiante"]) await check(who);
  console.log("PASS on foot, both bodies");
} finally {
  hooks.deregister();
}
