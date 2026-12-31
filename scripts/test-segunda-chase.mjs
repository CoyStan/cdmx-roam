// Real lens, boom, seats, vehicle specs and fixed-step physics on a synthetic road.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import { transformSync } from "rolldown/utils";

const motion = { matches: false };
globalThis.matchMedia = () => motion;
const src = new URL("../src/", import.meta.url);
const load = id => import(new URL(id + ".ts", src));
const hooks = registerHooks({
  resolve(id, context, next) {
    if (!id.startsWith(".") || !context.parentURL?.startsWith(src.href)) return next(id, context);
    const url = new URL(id, context.parentURL);
    if (!url.pathname.endsWith(".json")) url.pathname += ".ts";
    return { url: url.href, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.startsWith(src.href)) return next(url, context);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", source, shortCircuit: true };
  },
});
const { createChase } = await load("drive/chase");
const { advance, createBody, STEP, wrap } = await load("drive/body");
const { filterControls } = await load("drive/response");
const { vehicleOf } = await load("drive/catalog");
const { interiorEye } = await load("drive/interior");
(await load("v2/vehicles/extra_drivable_vehicles")).registerExtraDrivableVehicles();
hooks.deregister();
delete globalThis.matchMedia;

const desktop = 16 / 9, portrait = 390 / 844, deg = Math.PI / 180;
const near = (a, b, limit = 1e-5) => assert(Math.abs(a - b) < limit, `${a} expected near ${b}`);

function rig(id = "deportivo", aspect = desktop, calm = false, height = 844) {
  motion.matches = calm;
  const { spec, topKmh } = vehicleOf(id), b = createBody();
  const c = { kind: { id, spec, height: spec.height }, x: 0, y: 0, z: 0, heading: 0, roll: 0, pitch: 0, heave: 0 };
  const cam = new PerspectiveCamera(60, aspect, .25, 400), dir = new Vector3();
  const g = {
    renderer: { getSize: out => out.set(height * aspect, height) },
    mode: "drive", camera: cam, firstPerson: false, input: { lookX: 0, lookY: 0, zoom: 0 },
    focus: new Vector3(), speed: 0, collider: { sweep: () => 1, floor: () => c.y },
  };
  let clock = 0;
  const chase = createChase(g, b, { eye(car) {
    assert(g.firstPerson && car === c, "only the active driver requests a dashboard");
    return interiorEye(car.kind.id);
  } });
  function frame(dt = 1 / 60, pair = 0) {
    clock += dt;
    g.focus.set(c.x, c.y, c.z);
    g.speed = Math.hypot(b.forward, b.slip);
    const slip = Math.atan2(b.slip * Math.sign(b.forward), Math.max(1, Math.abs(b.forward)));
    cam.fov = chase.update(c, dt, slip, clock, pair);
    cam.updateProjectionMatrix();
    cam.getWorldDirection(dir);
    return Math.atan2(dir.x, dir.z);
  }
  function hold(speed, count = 240) {
    b.forward = speed;
    for (let i = 1; i < count; i++) frame();
    return frame();
  }
  return { b, c, cam, g, dir, chase, spec, top: topKmh / 3.6, frame, hold };
}

test("first block, handbrake and catch at 15, 30, 60 and 120 Hz", () => {
  const lenses = [];
  for (const hz of [15, 30, 60, 120]) {
    const { b, c, cam, frame, spec, top } = rig();
    const input = { throttle: 0, brake: 0, steer: 0, handbrake: false }, raw = { ...input };
    frame();
    let first, lag = 0, peak = 0, previous = 0, heading;
    for (let i = 1; i <= 5 * hz; i++) {
      const t = i / hz;
      raw.throttle = +(t <= 2 || t > 3);
      raw.brake = +(t > 2 && t <= 2.6);
      raw.steer = t > 2.6 && t <= 3.2 ? 1 : t > 3.2 && t <= 3.4 ? -1 : 0;
      raw.handbrake = t > 2.6 && t <= 2.8;
      for (let j = 0; j < 120 / hz; j++) {
        filterControls(input, raw, spec, Math.abs(b.forward), STEP);
        advance(b, spec, top, input);
      }
      Object.assign(c, b);
      heading = frame(1 / hz);
      if (cam.fov >= 59) first ??= t;
      if (t === 1) lenses.push(cam.fov);
      lag = Math.max(lag, Math.abs(wrap(heading - c.heading)));
      peak = Math.max(peak, Math.abs(wrap(heading - previous)) * hz);
      previous = heading;
    }
    assert(first <= .4 && lenses.at(-1) > 62 && lenses.at(-1) < 64, hz);
    assert(c.heading < -.5 && lag < 9 * deg && peak < 145 * deg, hz);
    near(heading, c.heading, .1 * deg);
  }
  assert(Math.max(...lenses) - Math.min(...lenses) < .2);
});

test("bounded widening, steady flat-road view and room for the rear bumper", () => {
  for (const aspect of [desktop, portrait]) for (const id of ["deportivo", "taxi_rosa", "vocho_clasico", "metrobus", "moto"]) {
    const { cam, spec, top, hold } = rig(id, aspect);
    const base = aspect < 1 ? 65 : 58;
    hold(0);
    near(cam.fov, base);
    for (const speed of [0, 16, top]) {
      hold(speed, 480);
      const rear = new Vector3(0, .23, -spec.length / 2).project(cam);
      assert(rear.y > -1 && rear.y < -.4 && rear.z < 1, id);
      assert(cam.fov >= base && cam.fov <= base + 12);
      const pos = cam.position.clone();
      hold(speed, 77);
      assert(pos.distanceTo(cam.position) < 1e-6, id);
    }
  }
});

test("the grid fits the Deportivo and Luz even on a narrow phone, then releases the view", () => {
  // The starting poses are 5.2 m apart along the road and 3.85 m across.
  // Check both outside tail lamps where perspective is least forgiving.
  for (const aspect of [portrait, 360 / 800, 320 / 568, desktop]) for (const calm of [false, true]) {
    const { cam, frame, g } = rig("deportivo", aspect, calm);
    const other = rig("deportivo", aspect, calm);
    frame(1/60, 1);
    const tail = (x, z) => new Vector3(x, .71, z).project(cam).x;
    assert(tail(.94, -2.275) > -.96, "our left corner, " + aspect + " " + tail(.94,-2.275));
    assert(tail(-4.67, 3.24) < .96, "her right corner, " + aspect + " " + tail(-4.67,3.24));
    other.frame();
    if (aspect === desktop) assert(cam.position.equals(other.cam.position));
    let last = cam.quaternion.clone();
    for (let i=1; i<=120; ++i) {
      const t = i/120;
      frame(1/60, 1-t*t*(3-2*t));
      assert(last.angleTo(cam.quaternion) < .005);
      last.copy(cam.quaternion);
    }
    assert(cam.position.distanceTo(other.cam.position)<1e-6);
    assert(cam.quaternion.angleTo(other.cam.quaternion)<1e-6);
    g.firstPerson = other.g.firstPerson = true;
    frame(1/60, 1);
    other.frame();
    assert(cam.position.distanceTo(other.cam.position)<1e-6);
    assert(cam.quaternion.angleTo(other.cam.quaternion)<1e-6);
  }
});

test("on a short display the radar clears the car and quitting the grid eases home", () => {
  for (const calm of [false, true]) {
    const { frame, cam } = rig("deportivo", 320/568, calm, 568);
    const home = rig("deportivo", 320/568, calm, 568);
    home.frame();
    frame(1/60, 1);
    const row = (x, y, z) => (1 - new Vector3(x, y, z).project(cam).y) * 284;
    assert(row(.94, .71, -2.275) < 395, "left lamp below radar rim " + row(.94,.71,-2.275));
    assert(row(0, 0, 80) > 168, "street hidden by directions");
    const atGrid = cam.position.clone();
    frame();
    assert(cam.position.distanceTo(atGrid)<.1, "arm jumped straight back");
    for (let i=0; i<30; i++) frame();
    assert(cam.position.distanceTo(home.cam.position)<1e-6);
    assert(cam.quaternion.angleTo(home.cam.quaternion)<1e-6);
  }
});

test("reduced motion keeps the same parked and side-by-side framing on narrow phones", () => {
  for (const [width, height] of [[320, 568], [390, 844]]) for (const pair of [0, 1]) {
    const normal = rig("deportivo", width / height, false, height);
    normal.frame(1 / 60, pair);
    const calm = rig("deportivo", width / height, true, height);
    calm.frame(1 / 60, pair);
    assert(calm.cam.position.equals(normal.cam.position));
    assert(calm.cam.quaternion.equals(normal.cam.quaternion));
    near(calm.cam.fov, normal.cam.fov);
  }
});

for (const calm of [false, true]) test("portrait Deportivo keeps both rear corners and the exit in view through a slide" +
  (calm ? " with reduced motion" : ""), () => {
  const up = new Vector3(0, 1, 0);
  for (const [width, height] of [[390, 844], [360, 800], [320, 568]]) for (const hz of [15, 30, 60, 120]) for (const side of [-1, 1]) {
    const aspect = width / height;
    const { b, c, cam, frame, g, spec, top } = rig("deportivo", aspect, calm, height);
    const input = { throttle: 0, brake: 0, steer: 0, handbrake: false }, views = [];
    // Orizaba into San Luis Potosí. Steer for 1.05 s before kicking
    // the rear loose for .25 s. Countersteer for .1 s as the gas comes on.
    // Cross the heading seam on one side of the fixed-lens test.
    if (calm && side < 0) b.heading = c.heading = Math.PI - .1;
    b.forward = 64 / 3.6;
    b.vx = Math.sin(b.heading) * b.forward;
    b.vz = Math.cos(b.heading) * b.forward;
    let peak = 0, heading = frame();
    for (let tick = 1; tick <= 300; tick++) {
      const raw = { throttle: +(tick > 156), brake: 0,
        steer: tick <= 156 ? side : tick <= 168 ? -side : 0, handbrake: tick > 126 && tick <= 156 };
      filterControls(input, raw, spec, Math.abs(b.forward), STEP);
      advance(b, spec, top, input);
      peak = Math.max(peak, Math.abs(Math.atan2(b.slip, b.forward)));
      if (views[tick]) {
        const exit = new Vector3(b.x, 0, b.z).project(views[tick]);
        assert(Math.abs(exit.x) < .35 && exit.z < 1, "Lost the line half a second ahead");
      }
      if (tick % (120 / hz) || tick > 240) continue;
      Object.assign(c, b);
      const aim = frame(1 / hz);
      const rate = wrap(aim - heading) * hz * side / deg;
      assert(rate > (calm ? -105 : -125) && rate < 12, "Camera swung too far into or back out of the turn");
      if (calm) near(cam.fov, 65);
      heading = aim;
      // The full width at the rearmost point overestimates the rounded lamps.
      for (const edge of [-1, 1]) {
        const rear = new Vector3(edge * spec.width / 2, .68, -spec.length / 2)
          .applyAxisAngle(up, b.heading).add(g.focus).project(cam);
        assert(Math.abs(rear.x) < .96, "Clipped rear corner at " + [aspect, hz, tick, rear.x]);
      }
      if (tick >= 96) views[tick + 60] = cam.clone();
    }
    assert(peak > 30 * deg, "Drive a committed slide");
  }
});

test("look into both bends, cross the heading seam and settle on release", () => {
  for (const side of [-1, 1]) {
    const { c, b, hold, frame } = rig();
    c.heading = Math.PI - .01;
    hold(10);
    b.yaw = side;
    const ahead = wrap(c.heading - hold(10, 30)) * side;
    assert(ahead > 4 * deg && ahead < 15 * deg);
    b.yaw = 0;
    c.heading = -Math.PI + .01;
    assert(Math.abs(wrap(c.heading - frame())) < 17 * deg);
    near(wrap(hold(10, 45) - c.heading), 0, .5 * deg);
  }
});

test("backing raises the view without flipping left and right", () => {
  const { cam, dir, hold, chase, frame } = rig();
  hold(0);
  const stop = cam.position.clone(), pitch = dir.y;
  near(hold(-5), 0);
  assert(cam.position.y > stop.y + 2 && cam.position.z < 0 && dir.y < pitch - .4);
  hold(0, 1);
  chase.reset(0, 0, true);
  frame();
  assert(cam.position.distanceTo(stop) < 1e-5);
});

test("drag rate, recentering in motion, mount zoom reset and side preview", () => {
  const { g, cam, chase, frame, hold } = rig();
  hold(0);
  const length = -cam.position.z;
  Object.assign(g.input, { lookX: -Math.PI / 2, lookY: .01, zoom: 100 });
  assert(Math.abs(frame()) <= 3.4 / 60 + 1e-6);
  assert.deepEqual(g.input, { lookX: 0, lookY: 0, zoom: 0 });
  near(hold(0), Math.PI / 2);
  assert(-cam.position.x > length * 1.8);
  chase.reset();
  near(frame(), Math.PI / 2);
  near(hold(10), 0, .002);
  hold(0);
  g.input.zoom = -100;
  hold(0);
  near(-cam.position.z, length * .7, .002);
  chase.reset(0, 0, true);
  frame();
  near(-cam.position.z, length);
  chase.reset(-Math.PI / 2, -.24);
  near(frame(), -Math.PI / 2);
});

test("switching views at speed lands on the settled lens and arm immediately", () => {
  for (const id of ["deportivo", "moto"]) for (const calm of [false, true]) {
    const { g, cam, frame, hold, chase } = rig(id, portrait, calm);
    hold(24, 420);
    const pose = cam.position.clone(), fov = cam.fov;
    g.firstPerson = true;
    chase.reset();
    frame();
    const first = cam.fov;
    assert(first > fov && Math.abs(cam.position.z) < 1);
    hold(24, 180);
    near(cam.fov, first);
    g.firstPerson = false;
    chase.reset();
    frame();
    near(cam.fov, fov);
    assert(cam.position.distanceTo(pose) < 1e-5);
  }
});

test("boom obeys a hard wall, folds clear of the roof and eases back out", () => {
  const { g, c, cam, dir, frame, hold, spec } = rig();
  hold(25);
  const back = -cam.position.z;
  let wall = .26, calls = 0;
  g.collider.sweep = () => { calls++; return wall; };
  frame();
  assert(calls <= 6 && -cam.position.z < back * wall);
  wall = 0;
  frame();
  near(cam.position.z, 0);
  assert(cam.position.y > spec.height && dir.y > -1 && dir.y < -.95);
  wall = 1;
  frame();
  assert(-cam.position.z < .3);
  hold(25);
  near(-cam.position.z, back);
  const original = cam.position.y;
  c.y += 2;
  frame();
  near(cam.position.y, original + 2 - .36);
  g.collider.floor = () => 9;
  frame();
  assert(cam.position.y >= 9.34);
});

test("contact and impact deflect the arm, decay and clear on restart", () => {
  const { chase, frame, hold, cam } = rig();
  hold(15);
  const pose = cam.position.clone();
  chase.bump(.6); frame();
  assert(cam.position.distanceTo(pose) > .002);
  chase.impact(1); hold(15, 3);
  assert(cam.position.z > pose.z + .1);
  hold(15, 150);
  assert(cam.position.distanceTo(pose) < 1e-5);
  chase.impact(1); frame();
  chase.reset(0, 0, true);
  hold(0, 1);
  const clean = rig();
  clean.frame();
  assert(cam.position.distanceTo(clean.cam.position) < 1e-5);
});

test("cockpit eyes, scooter lean and motion preference in both orientations", () => {
  for (const aspect of [desktop, portrait]) for (const id of ["taxi_rosa", "vocho_clasico", "deportivo", "moto"]) {
    const { g, b, c, cam, dir, chase, frame, hold, spec } = rig(id, aspect, true);
    hold(0);
    const still = cam.position.clone();
    hold(24);
    chase.impact(1); chase.bump(1); frame();
    assert(cam.position.distanceTo(still) < 1e-6);
    near(cam.fov, aspect < 1 ? 65 : 58);
    g.firstPerson = true; chase.reset();
    c.heading = Math.PI / 2; c.heave = .15; c.pitch = .2; c.roll = .3; b.yaw = 1;
    near(hold(24, 360), c.heading);
    const [x, y, z] = interiorEye(id) ?? spec.eye;
    near(cam.position.x, z); near(cam.position.y, y); near(cam.position.z, -x);
    near(cam.fov, spec.motorcycle ? aspect < 1 ? 88 : 78 : 70);
    if (spec.motorcycle) near(dir.y, Math.sin(aspect < 1 ? -.23 : -.302));
    motion.matches = false;
    near(frame(), c.heading - .08);
    if (spec.motorcycle) assert(cam.position.z > .3);
    assert.deepEqual(cam.up.toArray(), [0, 1, 0]);
  }
});
