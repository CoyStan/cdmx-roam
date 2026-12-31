// CPU-only Web Audio control probe. Meter gain targets and exponential ramps
// from the game graph without opening an audio device, fetching assets or
// relying on wall time. Use the existing browser tests for rendered samples.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) id += ".ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { createMixer } = await import("../src/v2/audio/mixer.ts");
const { createVehicle, createPassers } = await import("../src/v2/audio/vehicles.ts");
const { filterControls } = await import("../src/drive/response.ts");
const { DriveTaps } = await import("../src/drive/taps.ts");
const { specOf } = await import("../src/drive/catalog.ts");
(await import("../src/v2/vehicles/extra_drivable_vehicles.ts")).registerExtraDrivableVehicles();
hooks.deregister();

const clips = "road viento derrape sirena puerta steam sport motor single boxer chain electric diesel six";
const bank = Object.fromEntries(clips.split(" ").map(name => [name, { name, duration: .5 }]));
const idle = { throttle: 0, rpm: .02, gear: 1, skid: 0 };
function probe() {
  const sources = [], listeners = {};
  function param() {
    return {
      value: 0, time: 0, count: 0, ramps: [],
      at(time) { return this.fade ? this.target + (this.value-this.target)*Math.exp((this.time-time)/this.fade) : this.value; },
      setTargetAtTime(target, time, fade) {
        assert(Number.isFinite(target) && time >= this.time && fade > 0);
        this.value = this.at(time);
        this.time = time; this.fade = fade; this.target = target; this.count++;
      },
      setValueAtTime(v, t) { assert(Number.isFinite(v)); this.ramps.push([v,t]); },
      linearRampToValueAtTime(v, t) { this.setValueAtTime(v,t); },
      cancelScheduledValues() {},
    };
  }
  function node(names = "") {
    const n = { context: c, connect(to) { this.to = to; }, disconnect() { this.to = null; } };
    for (const key of names.split(" ")) n[key] = param();
    return n;
  }
  function source(key) {
    const n = node(key);
    n.start = () => { assert(!sources.includes(n)); sources.push(n); };
    n.stop = time => { n.end = time; };
    return n;
  }
  const c = {
    currentTime: 0, createGain: () => node("gain"), createBiquadFilter: () => node("frequency Q"),
    createStereoPanner: () => node("pan"), createDelay: () => node("delayTime"),
    createBufferSource: () => source("playbackRate"), createOscillator: () => source("frequency"),
    createDynamicsCompressor: () => node("threshold knee ratio attack release"),
    advance(dt) {
      c.currentTime += dt;
      for (const n of sources) if (!n.ended && n.end <= c.currentTime) { n.ended = true; n.onended?.(); }
    },
  };
  c.destination = node();
  const g = {
    mode: "drive", vehicle: "deportivo", speed: 0, focus: { x: 0, y: 0, z: 0 },
    camera: { getWorldDirection: v => v.set(0, 0, -1) }, time: "dia", place: { colonia: "", street: "" },
    graph: { nearest: () => null }, collider: { dynamic: [], floor: () => 0, sweep: () => 1 },
    chunks: { list: new Map() },
    on(k, f) { (listeners[k] ??= []).push(f); },
    emit(k, v) { listeners[k]?.forEach(f => f(v)); },
  };
  const find = name => sources.filter(s => s.buffer?.name === name);
  return { g, c, sources, listeners, find, clip: name => find(name).at(-1) };
}

const gain = source => source.to.gain;
const target = source => gain(source).target ?? 0;

// The loaded coupe changes pitch when the wheels take the load. Its
// intake accent should come once, keep that pitch, then leave first clear.
for (const hz of [20,60,120]) {
  const { g, c, clip, sources } = probe(), dt = 1/hz;
  const update = createVehicle(g,c.destination,bank), spec = specOf("deportivo");
  g.input = { handbrake: true };
  const step = rpm => {
    update({ ...idle, throttle: 1, rpm },false,false,dt);
    c.advance(dt);
  };
  for (let j = 0; j < hz; j++) step(.66);
  const engine = clip("sport"), tone = engine.to.to, held = target(engine);
  g.input.handbrake = false;
  step(.66);
  assert(Math.abs(target(engine)-held) < .001, "wait for the wheels");
  g.speed = .7;
  step(.54);
  assert(target(engine) > held*1.23 && tone.frequency.target > 2700);
  assert(Math.abs(engine.playbackRate.target*1800 - (spec.idle + .54*(spec.red-spec.idle))) < 8);
  for (let j = 0; j < .24*hz; j++) step(.54);
  assert(Math.abs(gain(engine).at(c.currentTime) - (.024+.086+.032*.54)) < .002);
  assert(tone.frequency.target < 2200);
  g.input.handbrake = true; g.speed = 0; step(.66);
  g.input.handbrake = false;
  for (let j = 0; j < .2*hz; j++) step(.54);
  g.speed = .7; step(.54);
  assert(target(engine) < held, "stale handbrake load");
  assert.equal(sources.length,4);
}

// Hold road speed steady while rolling the scooter's throttle on and off.
// Wind pressure yields to the motor, but air pitch follows road speed.
{
  const { g, c, clip, sources } = probe(), mix = createMixer(c,g,bank,()=>true);
  g.vehicle = "moto"; g.speed = 95/3.6;
  const rain = { getMode: () => "rain", getFlash: () => 0 }; // Keep random bird calls out of the voice count.
  function hold(throttle,frames) {
    for (let j=0; j<frames; j++) {
      mix.update(1/60,{...idle, rpm:.75, throttle},false,rain);
      c.advance(1/60);
    }
  }
  hold(0,60);
  const single = clip("single"), tone = single.to.to, wind = clip("viento");
  const coast = target(wind), rate = wind.playbackRate.target, loops = sources.length;
  hold(1,6);
  const pull = target(wind);
  assert(pull < .75*coast && pull > .5*coast);
  assert(gain(wind).at(c.currentTime) > pull && gain(wind).at(c.currentTime) < coast);
  hold(1,54);
  assert.equal(wind.playbackRate.target,rate);
  assert(Math.abs(single.playbackRate.target*1800 - (1350 + .75*(9200-1350))) < 8);
  assert.equal(tone.Q.target,6);
  assert(tone.frequency.target > 500 && tone.frequency.target < 700);
  hold(0,6);
  assert.equal(target(wind),coast);
  assert(gain(wind).at(c.currentTime) > pull && gain(wind).at(c.currentTime) < coast);
  hold(0,54);
  assert(Math.abs(gain(wind).at(c.currentTime)-coast) < .001);
  assert.equal(tone.Q.target,-3);
  assert.equal(sources.length,loops);
  hold(1,12);
  g.vehicle = "deportivo"; hold(1,30);
  assert.equal(clip("sport").to.to,tone);
  assert(Math.abs(tone.Q.at(c.currentTime)+3) < .001 && tone.frequency.target > 1900);
  const air = target(wind);
  hold(0,12);
  assert.equal(target(wind),air,"coupe wind independent of accelerator");
  assert(!single.to);
}

// A keydown and keyup can both occur before a 20 Hz frame. Exercise the real
// five-tick buffer and pedal ramp, including a final tick with no throttle.
const taps = {};
for (const fps of [15,20,30,60,120]) {
  const { g, c, clip } = probe(), dt = 1/fps;
  const update = createVehicle(g, c.destination, bank);
  update(idle, false, false, dt); c.advance(1);
  const tone = clip("sport"), motor = gain(tone), base = motor.at(c.currentTime);
  const input = { throttle: 0, brake: 0, steer: 0, handbrake: false }, key = new DriveTaps();
  key.press("KeyW");
  let peak = 0;
  for (let i = 0; i < fps*.2; i++) {
    let peakThrottle = 0;
    for (let j = 0; j < 120/fps; j++) {
      filterControls(input, { ...input, throttle: +!!key.gas }, specOf(g.vehicle), 0, 1/120);
      key.step();
      peakThrottle = Math.max(peakThrottle, input.throttle);
    }
    update({ ...idle, throttle: input.throttle, peakThrottle }, false, false, dt);
    c.advance(dt);
    peak = Math.max(peak, motor.at(c.currentTime));
  }
  taps[fps] = +(20*Math.log10(peak/base)).toFixed(1);
  assert(base < .03 && peak > 3*base && motor.at(c.currentTime) < 1.2*base);
}

{
  const { g, c, clip, sources } = probe(), update = createVehicle(g, c.destination, bank);
  function tick(d, wet = false) { update({ ...idle, ...d }, false, wet); c.advance(1/60); }
  const push = { throttle: 1, rpm: .7 };
  g.speed = 19;
  for (let i = 0; i < 55; i++) tick(push);
  const motor = clip("sport"), on = target(motor), hz = motor.to.to.frequency;
  const high = hz.target, straight = target(clip("road"));
  tick({ ...push, gear: 2 });
  assert(target(motor) < .7*on && hz.target < high);
  for (let i = 0; i < 12; i++) tick({ ...push, gear: 2 });
  assert(Math.abs(target(motor)-on) < .002);
  tick({ gear: 2, rpm: .7, slipAngle: .05 });
  assert(target(motor) < .5*on && hz.target < .55*high);
  const scrub = target(clip("derrape"));
  assert(scrub > 0 && target(clip("road")) > straight);
  tick({ gear: 2, slipAngle: -.05 });
  assert.equal(target(clip("derrape")), scrub);
  tick({ gear: 2, skid: .8 });
  const dry = target(clip("derrape"));
  tick({ gear: 2, skid: .8 }, true);
  assert(dry > 4*scrub && target(clip("derrape")) < dry && target(clip("road")) > straight);
  g.speed = 0;
  tick({ gear: -1, skid: 1, slipAngle: 1 });
  assert.equal(target(clip("road")) + target(clip("derrape")), 0);
  assert.equal(clip("puerta"), undefined);
  assert.equal(sources.length, 4);
  for (const [id,name] of [["moto","single"],["ecobici","chain"],["trolebus","electric"],["pesero","diesel"]]) {
    g.vehicle = id; tick({});
    assert(clip(name));
    if (["chain","electric"].includes(name)) assert.equal(target(clip(name)), 0);
  }
  for (let i = 0; i < 120; i++) {
    g.vehicle = i%2 ? "deportivo" : "taxi_rosa";
    tick({});
    assert(sources.filter(s => s.to).length <= 9, "only motor fades less than 80 ms old can overlap");
  }
  g.mode = "walk"; tick({}); c.advance(.1);
  assert.equal(sources.filter(n => n.to).length, 3, "engine loops retire on exit");
}

const driver = (x, id = "vocho") => ({ x, y: 0, z: 0, state: "ai", speed: 0, slot: 3, kind: { id, length: 4 } });
const discs = (...cars) => cars.flatMap(owner => [{ owner }, { owner }, { owner }]);
{
  const { g, c, find, sources } = probe(), car = driver(-5);
  const update = createPassers(g, c.destination, bank, (x,z,d) => .9*x/(d+2));
  const tick = () => { c.advance(.04); update(.04, false); };
  g.speed = 22; g.collider.dynamic = discs(car);
  tick();
  const road = find("road")[0], pan = road.to.to.to.pan;
  assert.equal(target(road), 0);
  assert(pan.target < -.5);
  car.x += 1; tick();
  const approach = road.playbackRate.target;
  assert(target(road) > .04);
  car.x -= 1; tick();
  assert(road.playbackRate.target < approach);
  car.x = 5; tick();
  assert(pan.target > .5);
  const a = driver(6), b = driver(7), d = driver(8);
  g.collider.dynamic = discs(car, a, car, b, d);
  for (let i = 0; i < 500; i++) tick();
  assert.equal(sources.length, 6, "only three pairs of passer loops");
  assert(find("motor").every(s => target(s) > 0 && target(s) < .01));
  assert(pan.count < 10, "stationary pan queues no further automation");
  g.collider.dynamic = []; tick();
  assert(sources.every(s => target(s) === 0));
  g.collider.dynamic = discs({ ...a, y: 6, speed: 7 }, { ...b, state: "parked" });
  tick(); tick(); tick();
  assert(sources.every(s => target(s) === 0), "no pass across an overpass or parked row");
}

{
  const { g, c, clip, sources, listeners } = probe(), car = driver(7);
  const rain = { getMode: () => "rain", getFlash: () => 0 };
  let open = true;
  const mix = createMixer(c, g, bank, () => open);
  const gate = on => { open = on; mix.gate(on); };
  const tick = (delay = 1/60, alarm = false) => { c.advance(delay); mix.update(1/60, idle, alarm, rain); };
  function tap(length = .07) { g.emit("horn", true); c.advance(length); g.emit("horn", false); }
  const horns = () => sources.filter(s => s.frequency);
  gate(true); tick();
  const wind = clip("viento"), still = target(wind);
  g.speed = 20; tick();
  const moving = target(wind);
  g.speed = 50; tick();
  assert(still < moving && target(wind) > moving && wind.playbackRate.target > 1);
  g.speed = 0;
  const loops = sources.length;
  g.collider.dynamic = discs(car);
  tap(.4); tick(.32);
  for (const event of ["teleport","mode","photo","sheet","siren"]) { tap(); g.emit(event); tick(.31); }
  tap(); gate(false); gate(true); tick(.32);
  tap(); tick(.31, true);
  tap(); g.collider.dynamic = []; tick(.31);
  g.collider.dynamic = discs(car);
  g.collider.sweep = () => .5; tap(); tick(.31);
  g.collider.sweep = () => 1;
  for (const state of [{ ghost: true }, { state: "parked" }, { tag: "turno-luz" }, { y: 5 }, { x: 25 }]) {
    Object.assign(car, driver(7), { ghost: false, tag: "" }, state);
    tap(); tick(.31);
  }
  Object.assign(car, driver(7));
  assert.equal(sources.length, loops);
  tap(); tick(.2);
  assert.equal(horns().length, 0);
  car.x = -6; tick(.11);
  assert.equal(horns().length, 2);
  const stage = horns()[0].to, p = stage.to;
  assert(p.pan.value < 0 && stage.gain.ramps.filter(([v]) => v === 0).length === 4);
  for (let i = 0; i < 40; i++) { tap(); tick(.32); }
  assert.equal(horns().length, 2, "25 second reply cooldown");
  assert(!p.to && !stage.to && horns().every(h => !h.to));
  tick(10);
  g.playNpcHorn(5, 1, 5, 0); g.playNpcHorn(5, 1, 5, 0);
  tap(); tick(.32);
  assert.equal(horns().length, 4, "existing traffic horn has priority");
  tick(1); car.kind.id = "taxi_rosa"; tap(); tick(.32);
  assert.equal(horns().length, 6);
  gate(false); tap(); g.playNpcHorn(5); tick(.4);
  assert.equal(horns().length, 6);
  assert.equal(listeners.horn.length, 1);
  assert.equal(sources.length, loops+6);
  g.playFlutter(8, 0);
  assert.equal(sources.length, loops+6, "muted flock");
  gate(true);
  g.playFlutter(41, 2);
  assert.equal(sources.length, loops+6, "out of earshot");
  g.playFlutter(8, 0);
  g.playFlutter(-5, -7);
  assert.equal(sources.length, loops+7, "one flutter per flock");
  const wings = clip("viento"), level = wings.to, color = level.to, image = color.to;
  assert(image.pan.value > 0 && level.gain.ramps.length === 24);
  assert.equal(level.gain.ramps.at(-1)[0], 0);
  tick(1);
  assert(!wings.to && !level.to && !color.to && !image.to);
}
console.log("OK, buffered tap peak over idle (gain dB by Hz)", taps,
  "· loaded launch · scooter RPM and wind · shift · lift · grip · swaps · 3 passers · horn replies · mute");
