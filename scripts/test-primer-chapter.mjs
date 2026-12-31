// Node 22. Exercise the chapter host, vehicle physics, Vocho, GPS, camera and
// storage together, without a renderer, server, network, asset packs or timers.
// The companion test-turno-route.mjs checks the baked streets and live traffic.
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";
import { PerspectiveCamera, Scene, Vector3 } from "three";

const src = new URL("../src/", import.meta.url);
const load = name => import(new URL(name, src));
// Keep the public callbacks from the HUD and pause sheet. Their rendered
// elements, the stalls and the driver's street geometry aren't needed here.
const standIns = {
  "turno/pause.ts": `export function createShiftPause(g, menu) {
    g.menu = menu; return { pending(value) { g.preparing = value }, dispose() { delete g.menu } }
  }`,
  "turno/hud.ts": `export function createShiftHud(g, act) {
    g.tap = act; return { render(v) { g.view = { ...v } }, dispose() { delete g.view; delete g.tap } }
  }`,
  "turno/customer.ts": `export const createCustomer = g => ({
    update(dt, car, stage) { g.customer = stage }, dispose() { delete g.customer }
  })`,
  "turno/guidance.ts": "export const createGuidance = () => ({ update() {}, hide() {}, dispose() {} })",
  "drive/fleet.ts": "export class Car {} export const fleetFor = g => g.fleet",
  "drive/traffic.ts": "export const trafficReservations = new WeakMap()",
  "core/config.ts": "export const PLACES = [{ x: -5000, z: -5000 }]",
  "core/env.ts": "export const env = {}, HAZE_PARS = ''",
  "core/navigation-router.ts": "export class RoadRouter {}",
  // A straight route suffices to exercise Navigator's arrival and replacement
  // rules. Avoid a worker or a private copy of the city graph in every case.
  "core/navigation.worker?worker": `export default class Worker {
    postMessage({type, version, from, to}) {
      if (type === "init") return this.onmessage({ data: { type: "ready" } });
      const distanceM = Math.hypot(from.x - to.x, from.z - to.z);
      const route = {distanceM, points: [{...from, distanceM: 0}, {...to, distanceM}]};
      this.onmessage({data: {type, version, route, spans: []}});
    }
    terminate() {}
  }`,
};
const hooks = registerHooks({
  resolve(id, context, next) {
    if (!id.startsWith(".") || !context.parentURL?.startsWith(src.href)) return next(id, context);
    const url = new URL(id, context.parentURL);
    if (!url.search && !url.pathname.endsWith(".ts")) url.pathname += ".ts";
    // A reload must lose in-memory fallbacks and use only persisted data.
    if (url.pathname.endsWith("/turno/save.ts")) url.search = new URL(context.parentURL).search;
    return { url: url.href, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.startsWith(src.href)) return next(url, context);
    const source = standIns[url.slice(src.href.length)] ??
      transformSync(new URL(url).pathname, readFileSync(new URL(url), "utf8")).code;
    return { format: "module", source, shortCircuit: true };
  },
});
const { createDriving } = await load("drive/driving.ts");
const { Car } = await load("drive/fleet.ts");
const { trafficReservations } = await load("drive/traffic.ts");
const { specOf } = await load("drive/catalog.ts");
const { registerExtraDrivableVehicles } = await load("v2/vehicles/extra_drivable_vehicles.ts");
const { createNavigator } = await load("core/navigation.ts");
const { MOTO_START, DROP_OFF, CASA_LAMM, FOTO_ROMA } = await load("turno/route.ts");
const { totalMetres } = await load("turno/course.ts");
const { stopTitle } = await load("turno/copy.ts");
const { sprint } = await load("v2/missions/rides.ts");
const { createRide } = await load("v2/missions/drive.ts");
const { records } = await load("atajo/records.ts");
const { createActions, prefs } = await load("ui/state.ts");
registerExtraDrivableVehicles();

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const dt = .05, key = "cdmx-turno-v1", jpeg = "data:image/jpeg;base64,/9j/2Q==";
const oldPin = { id: "library", name: "Biblioteca", x: 2800, z: -400 };
const album = JSON.stringify({ id: "centro", step: 2, done: ["reforma"], records: { bestTime: 197 } });
let page = 0, seed = 17;
globalThis.HTMLButtonElement = class {};
// Vehicle exhaust, sparks and skids use the game's ordinary random source.
const originalRandom = Math.random;
Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;

function fleet() {
  const cars = new Set(), kinds = {};
  for (const id of ["moto", "vocho", "vocho_clasico"]) {
    const spec = specOf(id), { width, length, height, axles: { front, rear } } = spec;
    kinds[id] = {
      id, spec, width, length, height, front, rear, nose: length / 2, tail: -length / 2,
      radius: spec.wheelRadius, head: [[0, 1, .7]], exhaust: [0, .3, -.7],
      discs: [front, 0, rear].map(z => ({ z, r: width / 2 })),
    };
  }
  return {
    kinds, cars, night: () => 0, quads: { add() {}, begin() {}, end() {} }, commit() {},
    add(id, state) {
      if (!kinds[id]) return null;
      const c = Object.assign(new Car(), {
        state, kind: kinds[id], near: 0, speed: 0, steer: 0, spin: 0, brake: 0, flash: 0,
        x: 0, y: 0, z: 0, vx: 0, vz: 0, spinRate: 0, pitch: 0, roll: 0,
        reach(x, z) { return gap(this, { x, z }) - this.kind.width / 2; },
      });
      cars.add(c);
      return c;
    },
    remove(c) { cars.delete(c); },
  };
}

async function openPage(disk = new Map()) {
  const storage = {
    getItem(k) { if (this.blocked) throw Error("Private mode"); return disk.get(k) ?? null; },
    setItem(k, value) { if (this.blocked || this.full) throw Error("Quota exceeded"); disk.set(k, value); },
  };
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  const query = "?page=" + ++page;
  const { createShift } = await load("turno/chapter.ts" + query);
  const save = await load("turno/save.ts" + query);
  const events = new Map(), notices = [], hits = [], arrivals = [];
  const canvas = Object.assign(new EventTarget(), {
    width: 640, height: 360, setPointerCapture() {}, hasPointerCapture: () => false,
  });
  globalThis.document = { createElement: () => ({
    getContext: () => ({ drawImage() {} }), toDataURL: () => canvas.failed ? "data:," : jpeg,
  }) };
  const previousLock = event => event === "siren";
  const g = {
    mode: "walk", firstPerson: false, lang: "es", time: "dia", paused: false, photo: false, lock: previousLock,
    scene: new Scene(), camera: new PerspectiveCamera(62, 16/9), renderer: { domElement: canvas },
    focus: new Vector3(), heading: 0, speed: 0, input: {}, quality: { tier: "low" },
    chunks: { list: new Map() }, fleet: fleet(), graph: { edges: [], nodes: new Float32Array(), around: () => [] },
    collider: { dynamic: [], resolve: () => false, sweep: () => g.blockDoors ? 0 : 1, floor: () => 0 },
    on(name, f) { if (!events.has(name)) events.set(name, []); events.get(name).push(f); },
    emit(name, d) { if (!g.lock(name, d)) for (const f of events.get(name) ?? []) f(d); },
  };
  const clear = () => Object.assign(g.input, { gas: 0, brake: 0, x: 0, y: 0, lookX: 0, lookY: 0, zoom: 0 });
  const pause = on => { if (g.paused !== on) { g.paused = on; clear(); g.emit("pause", on); } };
  g.on("mode", p => {
    clear();
    if (g.mode === "walk") { g.focus.set(p.x, 0, p.z); g.heading = p.heading; }
  });
  g.on("crash", force => hits.push(force));
  const driving = await createDriving(g, g.fleet, { glide: false });
  const nav = createNavigator(g.graph, {
    isDriving: () => g.mode === "drive", onArrival: d => arrivals.push(d.id),
    entrance: d => d.id === "story-turno" ? { ...d, radius: 6 } : undefined,
  });
  const host = {
    busy: () => false, closeModal: () => pause(false), clear, cancelGlide() {},
    prepare(p, ready) { ready(); }, notify: s => notices.push(s),
  };
  const shift = createShift(g, nav, host);
  const luz = () => trafficReservations.get(g.fleet)?.vehicle;
  const press = (code = "KeyE", repeat = false) => {
    let consumed = false;
    shift.key({ code, repeat, preventDefault() {}, stopImmediatePropagation() { consumed = true; } });
    return consumed;
  };
  function tick() {
    if (!g.paused) {
      shift.beforeInput(dt);
      driving.update(dt);
      nav.update(g.focus.x, g.focus.z, g.heading, dt);
    }
    shift.update(dt);
    if (!g.paused) shift.afterRender();
  }
  function wait(seconds) { for (let i = 0; i < Math.round(seconds / dt); i++) tick(); }
  // No placement calls or ideal path samples. Confirm only the displayed
  // turns and drive using the same bike, brake and steering as the game.
  function rideUntil(done, seconds = 90) {
    let braking = false;
    for (let i = 0; i < seconds / dt; ++i) {
      const v = g.view;
      if (done(v)) return;
      braking ||= v.stage === "stop" && v.distance < 10;
      g.input.gas = +!braking;
      g.input.brake = +braking;
      g.input.x = v.hint === "left" ? -1 : v.hint === "right" ? 1 : 0;
      tick();
    }
    assert.fail("Ride timed out " + JSON.stringify({ at: g.focus, view: g.view }));
  }
  const close = () => {
    shift.dispose();
    nav.dispose();
    assert.equal(g.lock, previousLock);
    assert(!g.bikeGuide && !g.handoff && !g.fleet.pilot && !trafficReservations.has(g.fleet));
  };
  return { g, host, shift, nav, luz, press, pause, tick, wait, rideUntil, close, disk,
    storage, save, notices, hits, arrivals, canvas, arrival: p => save.arrival(new URLSearchParams(p)) };
}

await test("legacy entries and direct links keep control, even with interrupted work", async () => {
  const p = await openPage();
  assert.equal(p.arrival(), "new");
  for (const id of ["cdmx-walk-v1", "cdmx-stories-v1", "cdmx-roam-activities-v2",
    "cdmx-discoveries-v2", "cdmx_roam_passport_v2", "cdmx-pan-v1", "cdmx-bici-v1",
    "cdmx-mosaic-v1", "cdmx-fierro-v1", "cdmx-calle-v1"]) {
    p.disk.set(id, id === "cdmx-stories-v1" ? album : "{}");
    assert.equal(p.arrival(), "return", id);
    p.disk.clear();
  }
  p.disk.set(key, "{bad JSON");
  assert.equal(p.save.readShift().runs, 0);
  p.disk.set(key, JSON.stringify({ interrupted: { leg: 9 } }));
  assert(!p.save.readShift().interrupted);
  p.save.checkpoint({ leg: 1, elapsed: 17, bumps: 0 });
  assert.equal(p.arrival(), "resume");
  assert.equal(p.arrival("turno=1&q=low"), "resume", "changing quality should keep the active checkpoint");
  for (const param of ["at=1,2,3", "cam=1,2,3", "only=player", "qa=1"])
    assert.equal(p.arrival(param), "direct");
  p.close();
});

await test("an Atajo finish alone offers Continue, including either backup", async () => {
  const p = await openPage();
  for (const branch of ["avenue", "cut"]) {
    p.disk.clear();
    records(branch).save({ finish: 53.02, split: 24.64 });
    const copies = [...p.disk];
    assert.equal(copies.length, 2);
    for (const [id, value] of copies) {
      p.disk.clear();
      p.disk.set(id, value);
      assert.equal(p.arrival(), "return", id);
      assert.equal(p.arrival("turno=1"), "new");
      assert.deepEqual([...p.disk], [[id, value]]);
      p.disk.set(id, "bad");
      assert.equal(p.arrival(), "new");
      p.disk.set(id, value);
    }
  }
  p.save.checkpoint({ leg: 2, elapsed: 32, bumps: 0 });
  assert.equal(p.arrival(), "resume");
  assert.equal(p.arrival("qa=1"), "direct");
  p.close();
});

await test("Garage freezes a job with its clock and stays live in free roam", async () => {
  const p = await openPage(), { g } = p;
  let busy = false;
  const actions = createActions(g, () => {}, () => busy);
  const pauses = [];
  g.on("pause", on => pauses.push(on));
  actions.open("garage");
  assert.equal(g.paused, false);
  actions.open("");
  busy = true;
  actions.open("garage");
  assert(g.paused);
  actions.open("pause");
  actions.open("garage");
  assert(g.paused);
  actions.open("garage");
  assert(!g.paused && !prefs.modal);
  assert.deepEqual(pauses, [true, false]);
  p.close();
});

await test("scooter transfers stay within the parking budget and have no car door", async () => {
  const p = await openPage(), { g, shift } = p;
  let doors = 0;
  g.on("door", () => doors++);
  const parked = () => [...g.fleet.cars].filter(c => c.state === "parked" && c.own);
  const kerb = g.fleet.add("vocho", "parked");
  kerb.tag = "kerb";
  g.emit("action");
  assert(!kerb.tag && kerb.own);
  assert.equal(doors, 1);
  for (let i = 0; i < 12; i++) {
    if (i) g.emit("vehicle", "vocho");
    assert.equal(g.vehicle, "vocho");
    g.emit("teleport", {x:MOTO_START.x+100+25*i,z:MOTO_START.z,heading:0});
    shift.start();
    assert.equal(g.vehicle, "moto");
    assert(parked().length <= 6);
    assert.equal(getEventListeners(p.canvas, "pointerdown").length,1);
    g.tap("skip");
    for (const name of ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"]) {
      assert.equal(getEventListeners(p.canvas, name).length,0, "Released camera gesture "+name);
    }
  }
  assert.equal(parked().length, 6);
  const before = doors;
  g.emit("action");
  assert.equal(g.mode, "walk");
  assert.equal(parked().length, 6);
  g.emit("action");
  assert.equal(g.vehicle, "moto");
  assert.equal(doors, before);
  p.close();
});

await test("busy, failed and cancelled loads never take over a walk or its route", async () => {
  const p = await openPage(), { g, host, shift, nav } = p;
  nav.setDestination(oldPin);
  host.busy = () => true;
  shift.start();
  assert(!shift.active());
  host.busy = () => false;
  let ready;
  host.prepare = (_, ok) => { ready = ok; };
  shift.start();
  assert(shift.active());
  p.pause(true);
  g.menu.leave();
  ready();
  assert(!shift.active());
  host.prepare = (_, ok, fail) => fail();
  shift.start();
  host.prepare = (_, ok) => ok();
  delete g.fleet.kinds.moto;
  shift.start();
  assert.equal(p.notices.length, 2);
  assert.equal(g.mode, "walk");
  assert(!shift.active() && !p.disk.has(key));
  assert.deepEqual(nav.snapshot.destination, oldPin);
  p.close();
});

await test("idle, walking and a remote parked bike cannot earn a delivery", async () => {
  const p = await openPage(), { g, shift } = p;
  shift.start();
  p.wait(8);
  assert.equal(g.view.elapsed, 0);
  assert.equal(g.view.hint, "gas");
  // Input against a stationary wheel and movement without input are separate.
  g.input.gas = 1;
  shift.update(dt);
  g.input.gas = 0;
  g.speed = 1;
  shift.update(dt);
  assert.equal(g.view.elapsed, 0);
  p.press();
  assert.equal(g.mode, "walk");
  g.focus.set(DROP_OFF.x, 0, DROP_OFF.z + 7);
  g.input.y = 1;
  p.wait(55);
  assert.equal(g.view.stage, "stop");
  assert.equal(g.view.elapsed, 0);
  assert.equal(g.view.hint, "mount");
  g.tap("deliver");
  assert.equal(p.save.readShift().runs, 0);
  p.press();
  assert.equal(g.mode, "drive");
  assert(gap(g.focus, MOTO_START) < 1);
  g.input.gas = 1;
  p.wait(.3);
  assert(g.view.elapsed > 0);
  p.press();
  assert.equal(g.mode, "walk");
  g.focus.set(DROP_OFF.x, 0, DROP_OFF.z + 7);
  p.tick();
  assert.equal(g.view.hint, "mount", "the order is still on the bike");
  g.menu.leave();
  assert(!p.save.readShift().interrupted && !p.save.readShift().runs);
  p.close();
});

await test("Luz answers two beeps on the open straight without calling for an early stop", async () => {
  const p = await openPage(), {g, shift} = p, horns = [];
  g.playNpcHorn = (...args) => horns.push(args);
  const beep = () => { g.emit("horn",true); g.emit("horn",false); };
  shift.start();
  beep();
  p.rideUntil(v => v.greeting === "call");
  const left = totalMetres - g.bikeGuide.metres;
  assert(left < 232 && left > 166);
  assert(!g.view.oneBeep && g.view.inSight && g.view.hint === "none");
  beep();
  p.wait(.26);
  assert(g.view.oneBeep);
  p.pause(true); beep(); p.wait(4); p.pause(false);
  p.wait(.6);
  assert.equal(horns.length,0);
  beep(); p.wait(.6);
  assert.equal(g.view.greeting,"answer");
  assert.equal(horns.length,1);
  assert.equal(horns[0][4],true);
  assert(p.luz().left && p.luz().right && !g.view.signaling);
  beep(); beep(); p.wait(.7);
  p.rideUntil(v => v.signaling);
  assert(!g.view.greeting && !p.luz().left && p.luz().right);
  p.rideUntil(v => v.hint === "deliver");
  assert.equal(horns.length,1);
  assert(!p.hits.length);
  p.close();
});

await test("ignoring Luz's call leaves the delivery and tip alone", async () => {
  const p = await openPage(), {g, shift} = p;
  g.playNpcHorn = () => assert.fail("the player never answered");
  shift.start();
  p.rideUntil(v => v.greeting === "call");
  const opening = g.view.elapsed;
  p.rideUntil(v => !v.greeting);
  assert(g.view.elapsed - opening > 4);
  p.rideUntil(v => v.hint === "deliver");
  p.press();
  p.tick();
  assert.equal(g.view.tip,35);
  p.close();
});

await test("a buffered tap arms a turn, countersteering and switching off assist release it", async () => {
  const p = await openPage(), {g, shift} = p;
  shift.start();
  p.rideUntil(v => v.hint === "right", 8);
  assert(g.view.turnIn > 32 && g.view.turnIn <= 36);
  assert(g.speed > 19, "a first straight above the old 60 km/h limiter");
  g.bikeGuide.turnPress = 1;
  g.input.x = 0;
  p.tick();
  assert(g.view.armed && g.bikeGuide.corner && g.bikeGuide.intent === 1);
  g.input.x = -1;
  p.tick();
  assert(!g.view.armed && !g.bikeGuide.corner);
  g.input.x = 0;
  p.tick();
  assert(!g.view.armed && !g.bikeGuide.corner && g.bikeGuide.intent === 0);
  g.input.x = 1;
  p.tick();
  assert(g.view.armed);
  p.pause(true);
  g.menu.setAssist(false);
  p.pause(false);
  shift.beforeInput(dt);
  assert.equal(g.bikeGuide.speed, Infinity);
  assert.equal(g.bikeGuide.steer, 0);
  assert.equal(g.bikeGuide.corner, false);
  assert.equal(p.disk.get("cdmx-turno-steering"), "0");
  g.menu.leave();
  p.close();
});

await test("held countersteering keeps the throttle free and a fresh tap recaptures the first bend", async () => {
  const p = await openPage(), { g } = p;
  p.shift.start();
  p.rideUntil(v => v.hint === "right", 8);
  g.input.x = 1;
  p.tick();
  g.input.x = 0;
  p.wait(.35);
  assert(g.view.armed && g.speed > g.bikeGuide.speed);
  const speed = g.speed, heading = g.heading;
  g.input.x = -1;
  for (let n = 0; n < 7; n++) {
    p.tick();
    assert(!g.view.armed && !g.bikeGuide.corner);
    assert(g.speed >= speed, "the turn limiter interrupted the left hold at tick " + n);
  }
  assert(g.heading > heading + .08 && g.speed > speed + 1);
  g.input.x = 1;
  p.tick();
  assert(g.view.armed && g.bikeGuide.corner && g.bikeGuide.intent === 1);
  p.rideUntil(v => v.street === "Mérida", 6);
  assert(!g.view.recover && g.bikeGuide.metres > 110);
  p.close();
});

await test("holding the opposite direction takes the other street without accepting the turn first", async () => {
  const p = await openPage(), { g } = p;
  p.shift.start();
  p.rideUntil(v => v.hint === "right", 8);
  g.input.x = -1;
  p.wait(.1);
  assert(!g.bikeGuide.intent,"a quick line correction keeps the approach assist");
  p.wait(.2);
  const v = g.speed;
  assert(!g.view.armed && !g.bikeGuide.corner);
  p.wait(.4);
  assert(g.speed > v + .5,"a deliberate opposite hold should release the turn limiter");
  g.input.x = 0;
  p.tick();
  assert(!g.bikeGuide.intent);
  p.close();
});

await test("a single manual brake squeeze gives one steady cue, then the turn", async () => {
  for (const reaction of [.1, .25, .4]) {
    const p = await openPage(new Map([["cdmx-turno-steering", "0"]])), { g } = p;
    p.shift.start();
    p.rideUntil(v => v.hint === "brake", 8);
    p.wait(reaction);
    g.input.gas = 0;
    g.input.brake = 1;
    for (let n = 0; n < 3/dt && g.view.hint === "brake"; n++) p.tick();
    assert(g.speed <= 11.5 && g.speed > 9, "release at corner entry speed, " + g.speed);
    p.wait(reaction);
    g.input.brake = 0;
    for (let n = 0; n < 5/dt && g.view.hint !== "right"; n++) {
      p.tick();
      assert.notEqual(g.view.hint, "brake", "repeated cue while coasting");
      assert.equal(g.bikeGuide.speed, Infinity);
    }
    assert.equal(g.view.hint, "right");
    assert(g.speed > 4 && !g.view.armed);
    p.close();
  }
});

await test("an early manual line correction leaves the turn cue available at the junction", async () => {
  const p = await openPage(new Map([["cdmx-turno-steering", "0"]])), { g } = p;
  p.shift.start();
  p.rideUntil(v => v.hint === "brake", 8);
  p.wait(.25);
  g.input.gas = 0;
  g.input.brake = 1;
  for (let i = 0; i < 2/dt && g.view.turnIn > 30; i++) p.tick();
  assert(g.view.turnIn > 25 && g.view.turnIn <= 30);
  g.input.x = 1;
  p.tick();
  g.input.x = 0;
  for (let i = 0; i < 4/dt && g.view.turnIn > 10; i++) {
    g.input.brake = +(g.view.hint === "brake");
    p.tick();
  }
  assert.equal(g.view.hint, "right");
  g.input.x = 1;
  p.tick();
  assert.equal(g.view.hint, "none");
  assert(!g.bikeGuide.corner && !g.bikeGuide.steer && g.bikeGuide.speed === Infinity);
  p.close();
});

await test("an early lift and fresh acceleration can call for a second manual squeeze", async () => {
  const p = await openPage(new Map([["cdmx-turno-steering", "0"]])), { g } = p;
  p.shift.start();
  p.rideUntil(v => v.hint === "brake", 8);
  g.input.gas = 0;
  g.input.brake = 1;
  for (let n = 0; n < 3/dt && g.view.hint === "brake"; n++) p.tick();
  assert.equal(g.view.hint, "none");
  g.input.brake = 0;
  p.rideUntil(v => v.hint === "brake", 2);
  assert(g.speed > 14 && g.view.turnIn > 10);
  p.close();
});

await test("manual honours the throttle past the brake cue and never steers into an unrequested turn", async () => {
  const p = await openPage(new Map([["cdmx-turno-steering", "0"]]));
  p.shift.start();
  const {g} = p;
  assert(!g.menu.assist());
  g.input.gas = 1;
  let signal = 0, peak = 0;
  for (let i = 0; i < 200; i++) {
    p.tick();
    assert(!g.bikeGuide.corner && !g.bikeGuide.steer);
    assert.equal(g.bikeGuide.speed, Infinity);
    peak = Math.max(peak, g.speed);
    if (g.view.hint === "brake") signal ||= g.view.turnIn;
    if (g.view.turnIn < 12) break;
  }
  assert(signal > 39 && signal < 80, "speed-aware warning, " + signal);
  assert(peak > 29, "manual acceleration must continue through the warning");
  g.menu.leave();
  p.close();
});

await test("ride, pause, refuse a blocked exit, hand over once, frame a photo, follow Luz and replay", async () => {
  const p = await openPage(new Map([["cdmx-stories-v1", album]]));
  const { g, shift, nav, press, pause, wait, rideUntil, save, canvas } = p;
  nav.setDestination(oldPin);
  shift.start();
  assert.equal(g.vehicle, "moto");
  assert(gap(g.focus, MOTO_START) < .05 && gap(nav.snapshot.destination, CASA_LAMM) < .05);
  assert(g.lock("siren") && g.lock("teleport", oldPin) && g.lock("vehicle", "taxi_rosa"));
  assert(!g.lock("teleport", { id: "city-limit" }));
  for (const code of ["KeyP", "KeyL", "KeyT", "KeyC"]) assert(press(code));
  press("KeyE", true);
  assert.equal(g.mode, "drive", "held interaction must not dismount the rider");
  let headsUp,signal,steady=0;
  rideUntil(v => {
    if (v.stage==="ride" && v.moved) {
      if (headsUp===undefined) {
        headsUp=v.elapsed;
        assert(v.turnIn>125 && v.turn==="left","Luz must text while there is time to read");
      }
      assert(v.hint!=="left" && v.turnIn>60,"No text in the approach to the turn");
    }
    return v.stage === "follow";
  });
  assert(g.view.elapsed-headsUp>4 && !g.view.moved,"Give the crossing its own clear view");
  assert(gap(nav.snapshot.destination, DROP_OFF) < .01);
  pause(true);
  const held = g.view.elapsed, car = { ...p.luz() };
  press();
  wait(4);
  assert.equal(g.mode, "drive");
  assert.equal(g.view.elapsed, held);
  assert.equal(save.readShift().interrupted.elapsed, held);
  assert.equal(gap(car, p.luz()), 0);
  pause(false);
  rideUntil(v => {
    if (v.inSight && v.turn==="straight") steady++;
    if (v.signaling) signal??=v.elapsed;
    return v.hint === "deliver" && g.speed < .1;
  });
  assert(steady>5 && g.view.elapsed-signal>1.5,"Signal the stop before braking");
  // 903 m with three committed bends and a visible 290 m pursuit.
  // The previous 60 km/h cruise took ~68 s. Catch both skipped legs and
  // a regression to the old crawl on the unimpeded 92 km/h assist.
  assert(g.view.elapsed > 46 && g.view.elapsed < 55, "assisted ride " + g.view.elapsed);
  assert(steady * dt > 8, "leave time to follow the orange car before the handoff");
  g.firstPerson = true;
  g.blockDoors = true;
  press();
  p.tick();
  assert(g.view.blocked && !g.handoff && g.firstPerson);
  assert.equal(g.mode, "drive");
  assert.equal(save.readShift().runs, 0);
  g.blockDoors = false;
  press();
  p.tick();
  assert.equal(g.mode, "walk");
  assert(g.handoff && !g.firstPerson && g.lock("action"));
  assert.equal(g.view.stage, "handoff");
  const beetle = p.luz();
  const beside = (side, f) => ({
    x: beetle.x - Math.cos(beetle.heading) * side + Math.sin(beetle.heading) * f,
    z: beetle.z + Math.sin(beetle.heading) * side + Math.cos(beetle.heading) * f,
  });
  assert(!g.fleet.omitFromShot(beetle), "keep Luz's car visible");
  assert(g.fleet.omitFromShot(beside(-4, 2)), "hide the bus in the sightline");
  assert(!g.fleet.omitFromShot(beside(-16, 0)), "keep distant traffic");
  press();
  wait(1.7);
  assert.equal(g.view.stage, "paid");
  assert.equal(save.readShift().paid, 120);
  assert(!save.readShift().interrupted && !g.handoff);
  press();
  p.tick();
  const angle = () => g.camera.quaternion.clone();
  const before = angle();
  press("ArrowRight");
  p.tick();
  assert(before.angleTo(angle()) > .001, "keyboard changes the frame");
  const pointer = (type, pointerId, clientX) => canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY: 30 }));
  pointer("pointerdown", 1, 10);
  pause(true);
  pointer("pointerup", 1, 30);
  pause(false);
  const resumed = angle();
  pointer("pointerdown", 2, 10);
  pointer("pointermove", 2, 90);
  pointer("pointerup", 2, 90);
  p.tick();
  assert(resumed.angleTo(angle()) > .01, "fresh touch after a paused drag");
  canvas.failed = true;
  press();
  wait(.4);
  assert(g.view.photoFailed && !save.readPhoto());
  canvas.failed = false;
  press();
  wait(.4);
  assert.equal(g.view.stage, "lead");
  assert.equal(save.readPhoto(), jpeg);
  press();
  p.tick();
  assert.equal(g.mode, "drive");
  assert(g.firstPerson && !shift.active() && !g.bikeGuide && !g.fleet.pilot);
  assert(!g.fleet.omitFromShot, "resume ordinary rendering on the first free frame");
  assert.equal(g.customer, "roam");
  assert(gap(nav.snapshot.destination, sprint.start) < .01);
  const lead = nav.snapshot.destination;
  pause(true);
  g.menu.start();
  assert.equal(g.view.stage, "start");
  assert.equal(g.fleet.cars.size, 2);
  g.tap("skip");
  assert(!shift.active() && !press("KeyP") && !g.lock("vehicle", "taxi_rosa"));
  assert.deepEqual(nav.snapshot.destination, lead);
  assert.equal(save.readShift().runs, 1);
  assert.equal(save.readPhoto(), jpeg);
  assert.equal(p.disk.get("cdmx-stories-v1"), album);
  assert.equal(p.arrival(), "return");
  pause(true);
  g.menu.studio();
  assert.deepEqual(nav.snapshot.destination, FOTO_ROMA);
  assert(!g.paused && !shift.active());

  // Reproduce the race's explicit grid handoff and check the original driver
  // takes over the pilot, moves, and returns the previous time of day.
  g.emit("teleport", { ...lead, heading: -1.71 });
  p.tick();
  const race = createRide(g, sprint, {}, shift.active);
  race.seat();
  assert.equal(g.vehicle, "vocho_clasico");
  assert.equal(g.time, "noche");
  assert(race.rival && g.fleet.pilot);
  const grid = { ...race.rival };
  race.start(0);
  for (let i = 0; i < 1 / dt; i++) {
    g.fleet.pilot(dt);
    assert.equal(race.update(dt, 0), undefined);
  }
  assert.equal(gap(grid, race.rival), 0, "wait on the grid for the driver's actual start");
  g.input.gas = 1;
  for (let i = 0; i < 1/dt; i++) {
    p.tick();
    g.fleet.pilot(dt);
    assert.equal(race.update(dt, 0), undefined);
  }
  g.input.gas = 0;
  assert(gap(grid, race.rival) > 1);
  race.restore();
  assert.equal(g.time, "dia");
  assert(!g.fleet.pilot);
  p.close();

  const reload = await openPage(p.disk);
  assert.equal(reload.save.readPhoto(), jpeg);
  assert.equal(reload.save.readShift().paid, 120);
  reload.pause(true);
  reload.g.menu.route();
  assert(!reload.g.paused && gap(reload.nav.snapshot.destination, sprint.start) < .01);
  reload.close();
});

await test("an older tab cannot revive a completed ride or clear a newer checkpoint", async () => {
  const p = await openPage(), paid = { runs: 1, paid: 120, bestTip: 35 };
  p.shift.start();
  p.save.savePhoto(jpeg);
  p.disk.set(key, JSON.stringify(paid));
  p.disk.set("cdmx-turno-foto-v1", jpeg.replace("/9j/", "/8j/"));
  p.pause(true);
  assert.deepEqual(JSON.parse(p.disk.get(key)), paid);
  assert.equal(p.save.readPhoto(), p.disk.get("cdmx-turno-foto-v1"));
  const replay = { ...paid, interrupted: {leg: 2, elapsed: 53, bumps: 2} };
  p.disk.set(key, JSON.stringify(replay));
  p.g.menu.leave();
  assert.deepEqual(JSON.parse(p.disk.get(key)), replay);
  p.close();
});

await test("missed first turn offers recovery, keeps the tip clock and returns the old GPS on quit", async () => {
  const p = await openPage(), { g, nav } = p;
  nav.setDestination(oldPin);
  p.shift.start();
  g.input.gas = 1;
  for (let i = 0; i < 20 / dt && !g.view.recover; ++i) p.tick();
  assert(g.view.recover && g.view.elapsed > 5);
  const elapsed = g.view.elapsed;
  p.pause(true);
  g.menu.reset();
  p.tick();
  assert(!g.paused && !g.view.recover && g.speed === 0);
  assert(g.view.turn === "right" && g.view.turnIn > 25);
  assert(g.view.elapsed >= elapsed && gap(nav.snapshot.destination, CASA_LAMM) < .01);
  p.pause(true);
  g.menu.leave();
  assert(!p.shift.active() && !p.save.readShift().interrupted && !g.bikeGuide);
  assert.deepEqual(nav.snapshot.destination, oldPin);
  p.close();
});

await test("last leg and parked stops survive reload, including an overshoot and return", async () => {
  const first = await openPage();
  first.shift.start();
  first.rideUntil(v => v.stage === "follow" && first.g.focus.x < 1010);
  first.g.emit("crash", .5);
  first.pause(true);
  const interrupted = first.save.readShift().interrupted;
  assert(interrupted.leg === 3 && interrupted.bumps === 1 && !interrupted.parked);
  first.close();

  // Choose free roam on the title, then continue from the pause entry.
  const second = await openPage(first.disk);
  assert.equal(second.arrival(), "resume");
  second.pause(true);
  second.g.menu.start();
  second.tick();
  const rider = second.g.focus, car = second.luz();
  assert.equal(second.g.view.stage, "follow");
  assert(!second.g.view.smooth && gap(first.g.focus, rider) < 20);
  assert(car.x < rider.x && gap(rider, car) < 30, "Luz is ahead of the restored bike");
  second.wait(55);
  assert.equal(second.g.view.stage, "stop", "Luz parks even when the rider stops");
  assert.equal(second.g.view.elapsed, interrupted.elapsed);
  second.close();

  const p = await openPage(first.disk), { g, shift, nav, save } = p;
  assert(save.readShift().interrupted.parked);
  shift.start(true);
  p.tick();
  assert.equal(g.view.stage, "stop");
  assert(p.luz().left && p.luz().right && gap(p.luz(), DROP_OFF) < .01);
  g.input.gas = 1;
  for (let i = 0; i < 45 / dt && g.focus.x > DROP_OFF.x - 20; ++i) p.tick();
  assert(p.arrivals.includes("story-turno"), "passing close to Luz auto-clears the navigator");
  assert(g.view.recover && g.focus.x <= DROP_OFF.x - 20);
  assert(nav.snapshot.destination && gap(nav.snapshot.destination, DROP_OFF) < .01,
    "GPS re-arms beyond the arrival radius");
  g.tap("reset");
  p.tick();
  assert(g.focus.x > DROP_OFF.x && gap(g.focus, DROP_OFF) < 40);
  p.rideUntil(v => v.hint === "deliver");
  g.tap("deliver");
  p.wait(2);
  assert.equal(save.readShift().paid, 105, "an earlier bump still reduces the tip");
  g.tap("roam");
  assert.equal(g.mode, "walk");
  assert(!shift.active() && !nav.snapshot.destination);
  p.close();
});

function parkedSave(elapsed) {
  return new Map([[key, JSON.stringify({ runs: 1, paid: 120, bestTip: 35, bestTime: 67,
    interrupted: { leg: 3, elapsed, bumps: 0, metres: 870, parked: true } })]]);
}

await test("two copies of one delivery cannot overwrite a newer ride or collect twice", async () => {
  const p = await openPage(parkedSave(91)), { g, shift, disk, save } = p;
  shift.start(true);
  p.rideUntil(v => v.hint === "deliver" && g.speed < .1);
  const next = { runs:2, paid:225, bestTip:35, bestTime:62,
    interrupted:{leg:1, elapsed:13, bumps:1, metres:83} };
  disk.set(key,JSON.stringify(next));
  g.tap("deliver");
  p.wait(2);
  assert.equal(g.view.stage,"paid");
  assert.equal(g.view.alreadyPaid,true);
  assert.equal(save.readShift().paid,225);
  assert.deepEqual(JSON.parse(disk.get(key)),next);
  p.close();
});

await test("backing away from the start on purpose starts the clock", async () => {
  const p = await openPage(), { g, shift } = p;
  shift.start();
  p.wait(2);
  assert.equal(g.view.elapsed,0);
  g.input.brake = 1;
  for (let n=0;n<15;n++) p.tick();
  assert(g.speed > .12);
  assert(g.view.elapsed > 0);
  assert.equal(g.view.stage,"ride");
  const time = g.view.elapsed;
  g.input.brake = 0;
  p.wait(.4);
  assert(g.view.elapsed >= time + .35);
  p.close();
});

await test("waiting to hand over at a safe stop keeps the tip, even after the nominal deadline",async()=>{
  const p=await openPage(parkedSave(91)),{g,save,shift}=p;
  shift.start(true);
  p.rideUntil(v=>v.hint==="deliver" && g.speed<.1);
  const atCurb=g.view.elapsed;
  assert(atCurb<105 && atCurb>91);
  p.wait(24);
  assert.equal(g.view.elapsed,atCurb);
  assert.equal(save.readShift().interrupted.elapsed,atCurb);
  g.tap("deliver");
  p.wait(2);
  assert.equal(g.view.tip,35);
  assert.equal(save.readShift().paid,240);
  p.close();
});

await test("stopping short of the parked Vocho gives one consistent approach instruction", async () => {
  const p = await openPage(parkedSave(61)), { g } = p;
  p.shift.start(true);
  p.rideUntil(v => v.stage === "stop" && v.distance < 20);
  g.input.gas = 0;
  g.input.brake = 1;
  p.wait(1);
  assert(g.speed < .1 && g.view.distance > 11 && g.view.distance < 20);
  assert.equal(g.view.hint, "gas");
  assert.equal(stopTitle(g.view.hint), "arrive");
  g.input.brake = 0;
  g.input.gas = 1;
  for (let i = 0; i < 5/dt && g.view.hint !== "brake"; i++) p.tick();
  assert.equal(stopTitle(g.view.hint), "stop");
  g.input.gas = 0;
  g.input.brake = 1;
  p.wait(1);
  assert.equal(stopTitle(g.view.hint), "waiting");
  assert.equal(g.view.hint, "deliver");
  p.close();
});

await test("braking at the prompt after a parked resume gives a deliverable stop", async () => {
  for (const delay of [0, .35, 1, 1.65]) {
    const p = await openPage(parkedSave(132)), { g } = p;
    p.shift.start(true);
    g.input.gas = 1;
    for (let i=0; i < 12/dt && g.view.hint !== "brake"; i++) p.tick();
    assert.equal(g.view.hint, "brake");
    p.wait(delay);
    g.input.gas = 0;
    g.input.brake = 1;
    p.wait(1.6);
    assert.equal(g.view.hint, "deliver", "braking delay " + delay + ", distance " + g.view.distance);
    assert(g.speed < .1);
    p.close();
  }
});

await test("a rear impact cannot push the parked Vocho away from Luz", async () => {
  const p = await openPage(parkedSave(61)), { g } = p;
  p.shift.start(true);
  p.tick();
  const car = p.luz(), s = Math.sin(car.heading), c = Math.cos(car.heading);
  // Set up a deliberate collision well off the ordinary stopping line.
  // Publish the same kind of dynamic contacts that traffic would supply.
  g.menu.setAssist(false);
  g.mountMoto({ x: car.x - s * 9, z: car.z - c * 9, heading: car.heading });
  g.collider.dynamic = car.kind.discs.map(d => ({
    owner: car, x: car.x + s * d.z, z: car.z + c * d.z, r: d.r,
  }));
  g.input.gas = 1;
  p.wait(5);
  assert(p.hits.length > 0, "the scooter actually struck the car");
  assert(gap(car, DROP_OFF) < .01 && car.state === "parked" && car.left && car.right);
  assert.equal(p.save.readShift().runs, 1, "a collision cannot complete the job");
  p.close();
});

await test("a late run still pays the fare in private mode and under quota pressure", async () => {
  const p = await openPage(parkedSave(121)), { g, storage, save, nav } = p;
  const previous = p.disk.get(key);
  nav.setDestination(oldPin);
  storage.full = true;
  p.shift.start(true);
  p.rideUntil(v => v.hint === "deliver" && g.speed < .1);
  p.pause(true);
  assert(save.readShift().interrupted.elapsed > 121, "the stale disk checkpoint cannot replace the session");
  p.pause(false);
  storage.blocked = true;
  g.tap("deliver");
  p.wait(2);
  const result = save.readShift();
  assert.equal(g.view.tip, 0);
  assert.equal(result.paid, 205);
  assert.equal(result.runs, 2);
  assert.equal(result.bestTime, 67);
  assert.equal(result.bestTip, 35);
  assert(!result.interrupted);
  g.tap("frame");
  p.tick();
  g.tap("snap");
  p.wait(.4);
  assert.equal(save.readPhoto(), jpeg);
  assert(save.photoIsTemporary());
  g.tap("roam");
  assert.deepEqual(nav.snapshot.destination, oldPin);
  assert.equal(p.disk.get(key), previous);
  p.close();
});

Math.random = originalRandom;
const { contactLeads } = await load("turno/contacts.ts");
test("The journal always leads to an unfinished postcard, even without Luz’s photo", () => {
  const ids = ["reforma","centro","roma","taxi","night"];
  for (const photo of [false,true]) for(let mask=0;mask<32;mask++) {
    const done=new Set(ids.filter((_,i)=>mask & 1<<i));
    const leads=contactLeads(done,photo);
    assert(leads.length>0 && leads.length<=3);
    assert.equal(new Set(leads.map(l=>l.story.id)).size,leads.length);
    for(const lead of leads) {
      if (done.size<5) assert(!done.has(lead.story.id));
      if(!photo && lead.story.id==="centro") assert.doesNotMatch(lead.message.es+lead.message.en,/Vocho|Beetle/i);
    }
    if (done.size===5) assert.equal(leads[0].story.id,"night");
  }
});
hooks.deregister();
