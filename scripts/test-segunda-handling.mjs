// Flat, dry road. Exercise the production vehicle specs, input filter and
// 120 Hz physics. The final test also runs the real driving update loop.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { transformSync } from "rolldown/utils";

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
const { advance, createBody, STEP } = await load("drive/body");
const { filterControls, readEngine } = await load("drive/response");
const { driveTaps } = await load("drive/taps");
const { createControls } = await load("ui/controls");
const { createDriving, drive } = await load("drive/driving");
const { CATALOG, STREET, vehicleOf, specOf } = await load("drive/catalog");
const { frameSeconds } = await load("core/frame");
const { createCup } = await load("turno/portfolio/atole");
(await load("v2/vehicles/extra_drivable_vehicles")).registerExtraDrivableVehicles();
(await load("v2/vehicles/cdmx_nostalgia_vehicles")).registerNostalgiaDrivableVehicles();
hooks.deregister();

const controls = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: false });
const degrees = 180 / Math.PI;
function rig(id = "deportivo", speed = 0) {
  const { spec, topKmh } = vehicleOf(id);
  const b = createBody(), input = controls(), raw = controls();
  b.vz = b.forward = speed;
  function tick(throttle = 0, brake = 0, steer = 0, handbrake = false) {
    raw.throttle = throttle; raw.brake = brake; raw.steer = steer; raw.handbrake = handbrake;
    filterControls(input, raw, spec, Math.abs(b.forward), STEP);
    advance(b, spec, topKmh / 3.6, input);
  }
  function hold(seconds, ...args) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) tick(...args);
  }
  return { b, spec, input, tick, hold, get speed() { return Math.hypot(b.vx, b.vz); } };
}

// At 92ab3f3, the 60 Hz pedal ramp gave 1.542 / 2.567 s and 155.47
// km/h at 100 m in the Deportivo. Stop distances include the pedal swap.
test("street acceleration, standing 100 m, sustained pull and stop from 60 km/h", () => {
  const rows = [];
  for (const [id, max60, minBlock, maxStop] of [
    ["deportivo", 1.31, 162, 8], ["taxi_rosa", 2.28, 117, 11],
    ["vocho_clasico", 2.95, 99, 13], ["moto", 1.65, 115, 9.4],
  ]) {
    const r = rig(id);
    let t60, t100, block, straight;
    for (let i = 1; i <= 15 / STEP; i++) {
      r.tick(1);
      const kmh = r.speed * 3.6;
      if (i === 6 && id === "deportivo") assert(kmh > .75, "50 ms gas tap");
      if (kmh >= 60) t60 ??= i * STEP;
      if (kmh >= 100) t100 ??= i * STEP;
      if (r.b.z >= 100) block ??= kmh;
      if (r.b.z >= 350) straight ??= kmh;
      assert(kmh <= vehicleOf(id).topKmh);
    }
    const stop = rig(id, 60 / 3.6);
    stop.input.throttle = 1;
    for (let i = 0; i < 240 && stop.speed; i++) stop.tick(0, 1);
    assert.equal(stop.speed, 0, id);
    assert(t60 <= max60 && block >= minBlock && stop.b.z < maxStop, id);
    if (id === "deportivo") assert(t60 > 1.1 && t100 < 2.3 && straight > 228);
    rows.push({ id, t60, t100, block, straight, stop: stop.b.z });
  }
  console.table(rows.map(row => Object.fromEntries(Object.entries(row)
    .map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(3) : v]))));
  const bus = rig("metrobus");
  bus.hold(5, 1);
  assert(bus.speed > 9 && bus.speed < 60 / 3.6);
});

test("brake priority, release at rest and deliberate reverse", () => {
  for (const { id, spec } of [...CATALOG, ...STREET]) {
    const r = rig(id, 6);
    r.hold(1.2, 1, 1);
    assert.equal(r.speed, 0, id + " both pedals");
    r.tick();
    assert.deepEqual(r.input, controls(), id + " cleared pedals");
    r.hold(.3, 0, 1);
    assert(r.b.forward < -.3 && r.b.reversing, id + " fresh press");
    r.hold(1, 1);
    assert(r.b.forward > 0 && !r.b.reversing, id + " forward again");
    for (let i = 0; i < 240 && r.speed; i++) r.tick(0, 1);
    r.hold(.1, 0, 1);
    assert.equal(r.speed, 0, id + " stopped");
    r.hold(1, 0, 1);
    if (spec.motorcycle) assert.equal(r.speed, 0, "one squeeze holds the scooter");
    else assert(r.b.forward < 0, id + " continued brake backs up");
    r.hold(4, 1, 0, 1, true);
    assert.equal(r.speed, 0, id + " handbrake holds");
    assert.equal(r.b.yaw, 0, id + " no spin at rest");
  }
});

test("lifting gas or handbrake first leaves time to release the brake at rest", () => {
  for (const { id, spec } of [...CATALOG, ...STREET]) for (const handbrake of [false, true]) {
    const r = rig(id, 6);
    r.hold(2, handbrake ? 0 : 1, 1, 0, handbrake);
    const stop = r.b.z;
    r.hold(.15, 0, 1);
    assert.equal(r.b.z, stop, id + " rolled while releasing controls");
    assert.equal(r.speed, 0);
    r.hold(.05, 0, 1);
    assert.equal(r.b.reversing, !spec.motorcycle, id + " continued brake");

    const parked = rig(id);
    parked.hold(.5, handbrake ? 0 : 1, 1, 0, handbrake);
    parked.tick();
    parked.tick(0, 1);
    assert(parked.b.reversing && parked.b.forward < 0, id + " fresh press on first tick");
  }
});

test("steering onset, unwind, reversal, analog throw and high-speed corrections", () => {
  const tap = (v, steer) => {
    const r = rig("deportivo", v);
    r.hold(.05, 0, 0, steer);
    r.hold(.6);
    return -r.b.heading * degrees;
  };
  const street = tap(60 / 3.6, 1), fast = tap(45, 1);
  assert(street > .9 && street < 3.3 && fast > .1 && fast < .8);
  assert(tap(16, .12) > 0 && tap(16, .12) < tap(16, .35));
  for (const id of ["deportivo", "moto", "taxi_rosa", "vocho_clasico"]) {
    const r = rig(id, 60 / 3.6);
    r.hold(.05, 0, 0, 1);
    assert(r.b.yaw > .08, id + " turns in");
    r.hold(.35, 0, 0, 1);
    const heading = r.b.heading;
    r.hold(.6);
    assert((heading - r.b.heading) * degrees < 5.5, id + " release");
    r.hold(.4, 0, 0, 1);
    r.hold(.1, 0, 0, -1);
    assert(r.b.yaw < 0, id + " changed direction");
  }
});

test("low-speed U-turns leave room for the body and the Vocho is nimbler than the cab", () => {
  function width(id) {
    const r = rig(id, 4), { length, width } = r.spec;
    let yaw = 0, span = 0;
    for (let i = 0; i < 5 / STEP && yaw < Math.PI; i++) {
      r.tick(Math.min(1, Math.max(.01, (4 - r.speed) * .75 + .025)), 0, 1);
      yaw += r.b.yaw * STEP;
      const outer = Math.abs(Math.sin(yaw)) * length / 2 + Math.abs(Math.cos(yaw)) * width / 2;
      span = Math.max(span, width / 2 - r.b.x + outer);
    }
    assert(yaw >= Math.PI, id);
    return span;
  }
  const taxi = width("taxi_rosa");
  assert(taxi < 9.4 && width("vocho_clasico") < taxi - 1 && width("deportivo") < 9.6);
});

test("the last trace of side-slip after a turning stop cannot delay reverse", () => {
  for (const direction of [-1, 1]) {
    const r = rig("deportivo", 12);
    r.hold(.3, 0, 0, direction);
    r.hold(1, 0, 1, direction);
    assert(r.b.reversing && r.b.forward < -.5);
    r.hold(1, 1, 0, direction);
    assert(r.b.forward > 1);
  }
});

test("a short handbrake tap rotates, countersteer catches, grip keeps more speed", () => {
  function turn(handbrake, counter) {
    const r = rig("deportivo", 17);
    r.hold(.2, 0, 0, 1, handbrake);
    const slip = Math.atan2(Math.abs(r.b.slip), r.b.forward) * degrees;
    r.hold(.1, 1, 0, counter ? -1 : 0);
    r.hold(.4, 1);
    assert(Math.abs(r.b.slip) < .1 && Math.abs(r.b.yaw) < .05);
    return { slip, heading: -r.b.heading * degrees, speed: r.speed };
  }
  const grip = turn(false, false), free = turn(true, false), caught = turn(true, true);
  assert(grip.slip < 4 && free.slip > 14 && free.slip < 28);
  assert(free.heading > caught.heading + 1 && caught.heading > grip.heading + 5);
  assert(grip.speed > caught.speed && caught.speed > free.speed && free.speed > 20);
});

test("unpowered steering, sliding and regripping never add kinetic energy", () => {
  for (const { id, topKmh } of [...CATALOG, ...STREET]) {
    const r = rig(id, topKmh / 3.6);
    for (let i = 0; i < 360; i++) {
      const before = r.speed;
      r.tick(0, 0, Math.sin(i / 23), i % 90 < 36);
      assert(r.speed <= before + 1e-9, id + " tick " + i);
      assert(Math.abs(r.b.roll) <= .56 && Math.abs(r.b.pitch) <= .16);
    }
  }
});

test("late braking after a half-second burst never trips the drink alarm on a straight", () => {
  for (const hz of [15, 30, 60, 120]) {
    const r = rig("moto"), cup = createCup();
    const dt = frameSeconds(1000 / hz);
    cup.step(dt, 0, 0, 0);
    for (let i = 0; i < hz * 1.6; ++i) {
      r.hold(dt, +(i < hz * .5), +(i >= hz * .5));
      cup.step(dt, r.speed, r.b.heading, r.b.roll);
      assert(!cup.warning && cup.intact(), hz + " Hz, frame " + i);
    }
    assert.equal(r.speed, 0);
  }
});

test("the real scooter can brake straight with the drink intact", () => {
  for (const hz of [15, 30, 60, 120]) for (const steer of [-1, 0, 1]) {
    const r = rig("moto"), cup = createCup();
    cup.step(1 / hz, 0, 0, 0);
    let warning = false;
    for (let i = 0; i < 4.4 * hz; i++) {
      if (i < 2.4 * hz) r.hold(1 / hz, 1);
      else r.hold(1 / hz, 0, 1, steer);
      cup.step(1 / hz, r.speed, r.b.heading, r.b.roll);
      warning ||= cup.warning;
    }
    assert.equal(warning, !!steer, hz + " Hz");
    assert.equal(cup.intact(), !steer, hz + " Hz");
    r.hold(.25, 0, 1); // Let the last lateral motion damp out while still squeezing.
    assert.equal(r.speed, 0);
  }
});

// No streaming or traffic on this flat test surface. Use the real frame
// accumulator and compare every fixed-step sample, including the slide.
const bytes = gunzipSync(readFileSync(new URL("../public/vehicles/fleet.bin",import.meta.url)));
const { meta } = JSON.parse(bytes.toString("utf8", 4, 4+bytes.readUInt32LE()));
function model(id) {
  const spec = specOf(id);
  // The scooter is assembled at runtime, outside the baked car fleet.
  const {hi, lo} = id === "moto" ? {
    hi: [spec.width/2, spec.height, spec.length/2], lo: [-spec.width/2, 0, -spec.length/2],
  } : meta[id];
  const width = Math.min(spec.width,hi[0]-lo[0]), length = hi[2]-lo[2];
  const r = width/2+.03, n = Math.max(2, Math.ceil((length-2*r)/(r*1.25))+1);
  return {
    id, spec, length, width, height: hi[1], nose: hi[2], tail: lo[2],
    front: spec.axles.front, rear: spec.axles.rear,
    discs: Array.from({length:n},(_,i)=>({r,z:hi[2]-r-(length-2*r)*i/(n-1)})),
    head: [[0, .6, 2]], exhaust: [0, .3, -2],
  };
}
async function driver(id = "deportivo") {
  const listeners = new Map(), cars = new Set();
  const kind = model(id);
  const fleet = {
    kinds: { [id]: kind }, cars, night: () => 0, commit() {}, quads: { begin() {}, add() {}, end() {} },
    add(id, state) {
      const c = { kind: this.kinds[id], state, speed: 0, spin: 0, brake: 0, flash: 0 };
      cars.add(c);
      return c;
    },
  };
  const g = {
    mode: "walk", lang: "en", scene: new Scene(), camera: new PerspectiveCamera(60, 16/9, .25, 500),
    focus: new Vector3(), heading: 0, speed: 0, quality: { tier: "low" },
    graph: { around: () => [] }, chunks: { list: new Map() },
    collider: { dynamic: [], floor: () => 0, resolve: () => false, sweep: () => 1 },
    input: { x: 0, y: 0, gas: 0, brake: 0, handbrake: false, lookX: 0, lookY: 0, zoom: 0 },
    on(name, fn) { listeners.set(name, fn); },
    emit(name, value) { listeners.get(name)?.(value); },
  };
  const system = await createDriving(g, fleet, { glide: false });
  g.emit("vehicle", id);
  assert.equal(g.mode, "drive");
  return {g, system, cars};
}

test("scooter reverse sees a full pedal release and re-press between frames", async t => {
  const { g, system } = await driver("moto");
  for (const name of ["window", "document", "screen"]) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]);
    globalThis[name] = new EventTarget();
  }
  g.renderer = { domElement: new EventTarget() };
  const controls = createControls(g, { horn() {} }, { classList: {remove(){}}, firstElementChild: {style:{}} });
  const pedal = Object.assign(new EventTarget(), {
    classList: {toggle(){}}, getBoundingClientRect: () => ({width:60}), setPointerCapture(){},
  });
  controls.bindHold("brake", pedal);
  const key = (code, down) => window.dispatchEvent(Object.assign(new Event(down ? "keydown" : "keyup"), {code}));
  const touch = phase => (phase === "down" ? pedal : window).dispatchEvent(Object.assign(
    new Event("pointer" + phase), {button:0, pointerType:"touch", pointerId:5}));
  function frames(count) { for (let i = 0; i < count; i++) system.update(.05); }
  for (const method of ["touch", "key", "tap", "key+cancel", "cancel", "blur"]) {
    key("KeyW", true);
    frames(20);
    assert(g.speed > 5);
    key("KeyW", false);
    key("KeyS", true);
    frames(30);
    assert.equal(g.speed, 0);
    // Three physical controls overlap. The brake never went up.
    key("ArrowDown", true);
    key("KeyS", false);
    frames(1);
    touch("down");
    key("ArrowDown", false);
    frames(1);
    assert.equal(g.speed, 0, "changing source cannot select reverse");
    touch("up");
    const keyboard = method === "key" || method === "key+cancel";
    if (keyboard) key("KeyS", true);
    if (method !== "key") touch("down");
    if (method === "tap") touch("up");
    if (method === "cancel" || method === "key+cancel") touch("cancel");
    if (method === "blur") window.dispatchEvent(new Event("blur"));
    frames(1);
    if (method === "cancel" || method === "blur") {
      assert(!drive.reversing && !g.speed && !g.input.brake, method);
    } else {
      assert(drive.reversing && g.speed > 0, method + " fresh brake press");
      if (keyboard) key("KeyS", false);
      if (method === "touch") touch("up");
    }
  }
});

test("cancelling a contact leaves another finger’s between-frame press intact", () => {
  const taps = driveTaps({});
  taps.press("left");
  taps.press("gas");
  taps.cancel("gas");
  assert.equal(taps.steer,-3);
  assert.equal(taps.gas,0);
  taps.press("right");
  taps.press("brake");
  taps.cancel("left");
  assert.equal(taps.steer,3);
  taps.cancel("right");
  assert.equal(taps.steer,0);
  assert.equal(taps.brake,4);
});

async function trace(hz) {
  const {g,system} = await driver(), samples = [];
  drive.step = b => samples.push([b.x, b.z, b.heading, b.yaw, b.forward, b.slip]);
  try {
    // Aligned to 1/15 s so all frame schedules receive the same input edges.
    driveTaps(g.input).press("KeyW"); // Keyup already happened before the first frame.
    const moves = [
      [2, 0, 0, 0], [16, 1, 0, 0], [5, 0, 0, .32], [3, 0, 0, 1, true], [2, 1, 0, -1],
      [14, 1, 0, 0], [10, 0, 1, 0], [5, 0, 0, -.6], [3, 0, 0, 0],
    ];
    for (const [frames, gas, brake, x, handbrake = false] of moves) {
      Object.assign(g.input, { gas, brake, x, handbrake });
      for (let i = 0; i < frames * hz / 15; i++) {
        system.update(frameSeconds(1000 / hz));
        assert.equal(drive.speedKmh, g.speed * 3.6);
      }
      if (!gas) assert.equal(drive.throttle, 0);
    }
    assert.equal(samples.length, 4 / STEP);
    assert(samples[4][4] > .1, "between-frame gas tap moved the car");
    assert(samples.some(row => Math.abs(row[5]) > 3));
    return samples;
  } finally {
    drive.step = null;
  }
}

test("the main loop retains low-fps time, never replays a hidden tab", () => {
  assert.match(readFileSync(new URL("../src/main.ts", import.meta.url), "utf8"), /const dt = frameSeconds\(now - last/);
  assert.equal(frameSeconds(-1), 0);
  assert.equal(frameSeconds(60_000), .075);
  assert.equal(frameSeconds(120, false), .05);
  assert.equal(frameSeconds(72), .072);
});

test("the driving loop produces the same control trace at 15, 30, 60 and 120 Hz", async () => {
  const reference = await trace(120);
  for (const hz of [15, 30, 60]) {
    const run = await trace(hz);
    for (let i = 0; i < reference.length; i++) assert.deepEqual(run[i], reference[i], hz + " Hz, tick " + i);
  }
});

test("load up at the line, launch without extra thrust, hold a gear when cruising", () => {
  const { spec, topKmh } = vehicleOf("deportivo"), top = topKmh/3.6;
  const sound = { gear:1, rpm:.02 }, input = controls();
  const b = createBody();
  const update = () => readEngine(sound,b.forward,b.drift,input,top,spec.gears,true,STEP);
  input.throttle = 1;
  input.handbrake = true;
  for (let i=0; i<120; i++) { advance(b,spec,top,input,STEP); update(); }
  assert.equal(b.forward,0);
  assert.equal(b.z,0);
  assert(sound.rpm>.63 && sound.rpm<.67);
  input.handbrake = false;
  const rest = createBody();
  for (let i=0; i<120; i++) {
    advance(b,spec,top,input,STEP);
    advance(rest,spec,top,input,STEP);
    update();
    assert.equal(b.forward,rest.forward);
  }
  assert(sound.gear > 1);
  const split = Math.pow(2/spec.gears,1.25)*top;
  b.forward = .95*split; update();
  assert.equal(sound.gear,3);
  for (let i=0;i<40;i++) {
    b.forward = split*(i%2 ? .925 : .945);
    update();
    assert.equal(sound.gear,3);
  }
  b.forward = .81*split; update();
  assert.equal(sound.gear,2);
  b.forward = -1; update();
  assert.equal(sound.gear,-1);
});

test("brake lamps show a between-frame brake or drift tap, and stay off for reverse", async () => {
  for (const key of ["brake","drift"]) {
    let level;
    for (const hz of [15,30,60,120]) {
      const {g,system,cars} = await driver(), [car] = cars;
      const frames = n => { for (let i=0; i<n; i++) system.update(1/hz); };
      g.input.gas = 1;
      frames(1.2*hz);
      g.input.gas = 0;
      assert(g.speed > 16 && car.brake === 0);
      driveTaps(g.input).press(key); // Finger already up before the next draw.
      frames(hz/15);
      assert(car.brake > .2, key+" at "+hz+" Hz should light the tail lamps");
      level ??= car.brake;
      assert.equal(car.brake,level,"same brightness after eight ticks at "+hz+" Hz");
      frames(hz/3);
      assert(car.brake < .01, "lamps fade after the tap");
    }
  }
  const {g,system,cars} = await driver(), [car] = cars;
  g.input.brake = 1;
  system.update(1/15);
  assert(drive.reversing && car.brake === 0);
});

test("a square hit and ensuing bumper contact should read as one impact", async () => {
  for (const hz of [15,30,60,120]) for (const offset of [0,.16,1.5]) for (const held of [false,true]) {
    const {g,system,cars} = await driver(), hits = [];
    const c = {kind:model("sedan"), state:"parked", slot:1,x:offset,z:40,y:0,heading:0,vx:0,vz:0,speed:0,spinRate:0};
    cars.add(c);
    let frame = 0;
    g.on("crash", strength => { hits.push([frame, +strength.toFixed(2)]); });
    g.input.gas = 1;
    for (; frame < hz*4; frame++) {
      g.collider.dynamic = c.kind.discs.map(({r,z})=>({
        x:c.x+Math.sin(c.heading)*z,z:c.z+Math.cos(c.heading)*z,r,owner:c
      }));
      system.update(frameSeconds(1000/hz));
      if (hits.length && !held) g.input.gas = 0;
    }
    assert.equal(hits.length, 1, hz+" Hz offset "+offset+" held "+held+" impacts "+JSON.stringify(hits));
    assert(hits[0][1] > .95);
    if (offset > 1) {
      assert(g.focus.z > 75 && g.speed > 22, "a scrape should carry through");
    } else if (!held) {
      assert(g.focus.z < 54 && g.speed < 7, "a head-on hit still costs speed");
    }
  }
});

test("a new throttle press, harder hit, different bumper or elapsed grace counts again", async () => {
  const {g,system,cars} = await driver(), [car] = cars, hits = [];
  const sedan = model("sedan");
  const parked = slot => ({kind:sedan, state:"parked", slot, y:0, heading:0, speed:0, vx:0, spinRate:0});
  const a = parked(1), b = parked(2);
  cars.add(a); cars.add(b);
  g.on("crash", strength => hits.push(strength));
  const wait = ticks => { for (let i=0; i<ticks; i++) system.update(STEP); };
  // Re-stage the car rolling away at a known closing speed. Only the
  // rear disc touches the player, and only for one physics tick.
  function hit(other, closing) {
    const front = car.kind.discs[0], rear = sedan.discs.at(-1);
    const z = car.z + front.z + front.r + rear.r;
    other.x = car.x; other.z = z - rear.z; other.vz = car.speed - closing;
    g.collider.dynamic = [{x:car.x,z,r:rear.r,owner:other}];
    system.update(STEP);
    g.collider.dynamic = [];
  }
  g.input.gas = 1;
  wait(120);
  hit(a,10);
  wait(40);
  hit(a,3);
  assert.equal(hits.length,1,"gentle follow-up on held gas");
  g.input.gas = 0;
  wait(8);
  g.input.gas = 1;
  wait(32);
  hit(a,3);
  assert.equal(hits.length,2,"lift and reapply");
  wait(40);
  hit(a,10);
  assert.equal(hits.length,3,"harder blow");
  wait(40);
  hit(b,4);
  assert.equal(hits.length,4,"different car");
  wait(144);
  hit(b,2);
  assert.equal(hits.length,5,"late contact");
});


test("short stick flicks keep their throw between renders, discard centered and cancelled input", async t => {
  for (const [name,value] of Object.entries({window:new EventTarget(),document:new EventTarget(),
    screen:new EventTarget(),innerWidth:390,innerHeight:844})) {
    const before=Object.getOwnPropertyDescriptor(globalThis,name);
    t.after(()=>before ? Object.defineProperty(globalThis,name,before) : delete globalThis[name]);
    globalThis[name]=value;
  }
  const { g, system } = await driver();
  const canvas = new EventTarget();
  g.renderer = {domElement:canvas};
  createControls(g,{horn(){}},{
    classList:{add(){},remove(){}},style:{setProperty(){}},firstElementChild:{style:{}},
  });
  const taps=driveTaps(g.input);
  const move=(type,dx=0)=>(type==="down"||type==="move"?canvas:window).dispatchEvent(
    Object.assign(new Event("pointer"+type),{pointerId:5,pointerType:"touch",clientX:70+dx,clientY:767}));
  for (const dx of [-45,19,45]) {
    move("down"); move("move",dx);
    const x=g.input.x;
    assert.equal(Math.sign(x),Math.sign(dx));
    if (dx===19) assert(Math.abs(x)<.35);
    move("up");
    assert.equal(g.input.x,0);
    for (let i=0;i<3;i++) {
      assert.equal(taps.steering(0),x);
      taps.step();
    }
    assert.equal(taps.steering(0),0);
  }
  for (const end of ["cancel","center","pause","sample","blur","mode"]) {
    move("down"); move("move",-39);
    if (end==="cancel") move("cancel");
    if (end==="center") move("move");
    if (end==="pause"||end==="mode") g.emit(end);
    if (end==="blur") window.dispatchEvent(new Event("blur"));
    if (end==="sample") system.update(1/120);
    move("up");
    assert.equal(taps.steering(0),0,end);
  }
  // A real steering correction at 15 Hz has a visible lateral effect.
  g.input.gas=1;
  for (let i=0;i<18;i++) system.update(1/15);
  g.input.gas=0;
  const start=g.heading;
  move("down"); move("move",-45); move("up");
  for (let i=0;i<33;i++) system.update(1/15);
  assert(Math.abs(g.heading-start)>.01);
});

test("accepting the night pin lets the car finish braking or drive off at once", async () => {
  for (const key of ["","gas","x"]) {
    const {g,system}=await driver();
    g.input.gas=1;
    for(let i=0;i<30;i++) system.update(1/15);
    g.input.gas=0;
    drive.stopAtFlag=true;
    for(let i=0;i<4;i++) system.update(1/15);
    if (key) g.input[key]=1;
    for(let i=0;i<(key?1:50);i++) system.update(1/15);
    assert(!drive.stopAtFlag);
    assert(key ? g.speed>10 : g.speed<.4);
  }
});
