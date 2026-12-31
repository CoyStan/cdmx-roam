import type { Game } from "../../core/types";
import type { Car } from "../../drive/fleet";
import type { Bank } from "./bank";
import { createCues } from "./cues";
import { bus, filter, pan, play, reflections } from "./nodes";
import { contactSound, createStreets, groundProbe, type WeatherAudio } from "./streets";
import { createPassers, createVehicle } from "./vehicles";

declare module "../../core/types" {
  interface Game {
    playFlutter?(x: number, z: number): void;
    playNpcHorn?(distanceM: number, pitchScale?: number, x?: number, z?: number, reply?: boolean): void;
    /** Live graph for sounds that arrive with a mission: `local` passes through the cabin and excites the street. */
    soundBus?(): { context: BaseAudioContext; fx: AudioNode; local: AudioNode } | null;
  }
}

const strength = (value: unknown) => typeof value === "number" && Number.isFinite(value)
  ? Math.max(0, Math.min(1, value)) : .6;

// The phone and ignition can play as soon as a gesture unlocks the graph.
// Keep the same output and ducking stage when the larger banks arrive.
export function createOutput(c: BaseAudioContext, g: Game, audible: () => boolean) {
  const press = c.createDynamicsCompressor();
  press.threshold.value = -13;
  press.knee.value = 9;
  press.ratio.value = 7;
  press.attack.value = .004;
  press.release.value = .23;
  press.connect(c.destination);
  const out = bus(press, 0), mix = bus(out), radio = bus(mix, .68);
  const fx = bus(mix), exterior = bus(mix), cabin = filter(exterior, 9000), local = bus(cabin);
  const street = { context: c, fx, local };
  g.soundBus = () => audible() ? street : null;
  return {
    mix, radio, fx, exterior, cabin, local,
    gate(open: boolean) {
      out.gain.setTargetAtTime(open ? .86 : 0, c.currentTime, open ? .087 : .023);
    },
    dialogue(active: boolean) {
      mix.gain.setTargetAtTime(active ? .34 : 1, c.currentTime, active ? .041 : .36);
    },
  };
}

function createHorns(g: Game, out: AudioNode, audible: () => boolean, side: ReturnType<typeof createStreets>["side"]) {
  const c = out.context, far = filter(out, 2600);
  let lastHorn = -10, nextReply = 0, pressed = -1, due = 0, pending: Car | undefined;
  function sound(distanceM: number, pitchScale = 1, x?: number, z?: number, reply = false) {
    if (!audible() || g.mode !== "drive" || !Number.isFinite(distanceM) || !Number.isFinite(pitchScale)
      || distanceM >= 55 || c.currentTime-lastHorn < .21) return;
    const t = lastHorn = c.currentTime, pitch = Math.max(.75, Math.min(1.25, pitchScale));
    const peak = (reply ? .058 : .073) / (1 + (Math.max(0, distanceM) / 11) ** 2);
    const p = pan(far, x === undefined || z === undefined ? 0 : side(x-g.focus.x, z-g.focus.z, distanceM));
    const gain = bus(p, 0), end = reply ? .175 : .24;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + .012);
    if (reply) {
      gain.gain.setValueAtTime(peak, t + .042);
      gain.gain.linearRampToValueAtTime(0, t + .062);
      gain.gain.setValueAtTime(0, t + .095);
      gain.gain.linearRampToValueAtTime(peak*.88, t + .107);
    }
    gain.gain.setValueAtTime(reply ? peak*.88 : peak, t + (reply ? .14 : .18));
    gain.gain.linearRampToValueAtTime(0, t + end);
    let voices = 2;
    for (const hz of [355, 448]) {
      const tone = c.createOscillator();
      tone.type = "sawtooth";
      tone.frequency.setValueAtTime(hz * pitch, t);
      tone.frequency.linearRampToValueAtTime(hz * pitch * .98, t + end);
      tone.onended = () => {
        tone.disconnect();
        if (!--voices) { gain.disconnect(); p.disconnect(); }
      };
      tone.connect(gain); tone.start(t); tone.stop(t + end + .01);
    }
  }
  g.playNpcHorn = sound;

  // Only a Vocho or an occasional pink cab answers a quick greeting.
  // Track its actual owner until the response, without a timer or traffic AI.
  function reset() { pressed = -1; pending = undefined; }
  const quiet = () => !audible() || g.mode !== "drive" || g.photo || g.bikeGuide || g.taxiGuide
    || /ecobici|metrobus|pesero|trolebus|bomberos/.test(g.vehicle ?? "");
  for (const event of ["mode", "teleport", "photo", "sheet", "siren"] as const) g.on(event, reset);
  g.on("horn", held => {
    const now = c.currentTime, duration = now-pressed;
    reset();
    if (now < nextReply || quiet()) return;
    if (held === true) { pressed = now; return; }
    if (held !== false || duration < .02 || duration > .25 || now-lastHorn < 1) return;
    let nearest = 16;
    for (const disc of g.collider.dynamic) {
      const car = disc.owner as Car | undefined;
      if (!car || car.state !== "ai" || car.ghost || car.tag || Math.abs(car.y-g.focus.y) > 2) continue;
      if (!/^vocho/.test(car.kind.id) && !(car.kind.id === "taxi_rosa" && car.slot%3 === 0)) continue;
      const d = Math.hypot(car.x-g.focus.x, car.z-g.focus.z);
      if (d > 2 && d < nearest) { nearest = d; pending = car; }
    }
    due = now + .3;
  });
  function update(alarm: boolean) {
    if (alarm) { reset(); return; }
    if (!pending || c.currentTime < due) return;
    const car = pending, { x, y, z } = g.focus;
    pending = undefined;
    const d = Math.hypot(car.x-x, car.z-z);
    if (quiet() || c.currentTime-due > .2 || c.currentTime-lastHorn < 1 || d > 18 || Math.abs(car.y-y) > 2 ||
      car.state !== "ai" || car.ghost || car.tag || !g.collider.dynamic.some(disc => disc.owner === car) ||
      g.collider.sweep(x, z, car.x, car.z, y+1) < .97) return;
    sound(d, car.kind.id === "taxi_rosa" ? 1.02 : 1.18, car.x, car.z, true);
    nextReply = c.currentTime + 25;
  }
  return { update, reset };
}

// Offline verification also builds the full graph directly.
export function createMixer(c: BaseAudioContext, g: Game, bank: Bank, audible: () => boolean, output = createOutput(c, g, audible)) {
  const { mix, radio, fx, exterior, cabin, local } = output;
  const send = c.createGain(), room = reflections(send, mix);
  local.connect(send);
  fx.connect(send);
  // Both local events and distant beds pass through the cabin. Only the
  // nearby events excite the walls, to avoid low-end buildup from the beds.
  const cues = createCues(mix, radio, bank);
  const streets = createStreets(g, cabin, local, bank, room);
  const passers = createPassers(g, local, bank, streets.side), vehicle = createVehicle(g, fx, bank);
  const probe = groundProbe(g), contact = contactSound(g, fx, bank, probe);
  const horns = createHorns(g, local, audible, streets.side);
  let inside = false, moving = false;

  g.playCue = key => { if (audible()) cues.play(key); };
  // A staggered burst of wing beats. Shape a short slice of the city's
  // wind sample, through the same occlusion and cabin mix as passing cars.
  let lastFlock = -Infinity;
  g.playFlutter = (x, z) => {
    const t = c.currentTime;
    if (!audible() || !bank.viento || t-lastFlock < 2) return;
    const dx = x-g.focus.x, dz = z-g.focus.z, d = Math.hypot(dx,dz);
    if (!(d < 40)) return;
    lastFlock = t;
    const p = pan(local, streets.side(dx,dz,Math.max(1,d)));
    const color = filter(p, 1620), level = bus(color, 0), s = c.createBufferSource();
    color.type = "bandpass";
    color.Q.value = .78;
    s.buffer = bank.viento;
    s.playbackRate.value = 1.73;
    s.connect(level);
    const gain = .52 * Math.min(1, (40-d)/24);
    let at = t;
    for (const beat of [1, .73, .96, .66, .49, .28, .39, .19]) {
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(gain*beat, at+.014);
      level.gain.linearRampToValueAtTime(0, at+.076);
      at += .08 + .036*(1-beat);
    }
    s.onended = () => { s.disconnect(); level.disconnect(); color.disconnect(); p.disconnect(); };
    s.start(t);
    s.stop(at);
  };
  g.on("teleport", streets.reset);
  for (const event of ["step", "jump", "land"] as const) {
    g.on(event, value => { if (audible()) contact(strength(value), streets.wet(), event); });
  }
  g.on("crash", value => {
    if (audible()) play(fx, bank.golpe, .22 + .53*strength(value), .8 + Math.random()*.3);
  });
  g.on("door", () => { if (audible()) play(fx, bank.puerta, .48, .95 + Math.random()*.1); });

  return {
    radio, fx, material: probe.material, dialogue: output.dialogue,
    gate(open: boolean) {
      if (!open) { cues.stop(); horns.reset(); }
      output.gate(open);
    },
    update(dt: number, drive: Parameters<typeof vehicle>[0], alarm: boolean, weather?: WeatherAudio) {
      const driving = g.mode === "drive", closed = driving && g.firstPerson && !/ecobici|moto/.test(g.vehicle ?? "");
      if (closed !== inside || driving !== moving) {
        inside = closed; moving = driving;
        cabin.frequency.setTargetAtTime(closed ? 1280 : 9000, c.currentTime, .18);
        exterior.gain.setTargetAtTime(closed ? .46 : driving ? .82 : 1, c.currentTime, .24);
      }
      probe.update();
      streets.update(dt, weather, drive.throttle);
      passers(dt, streets.wet());
      vehicle(drive, alarm, streets.wet(), dt);
      horns.update(alarm);
    },
  };
}
