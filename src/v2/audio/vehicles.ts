import type { Game } from "../../core/types";
import { specOf } from "../../drive/catalog";
import type { Car } from "../../drive/fleet";
import type { Bank } from "./bank";
import { filter, loop, pan, play } from "./nodes";

type Drive = { rpm: number; gear: number; throttle: number; peakThrottle?: number; skid: number; slipAngle?: number };
const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(high, x));

function engine(id: string) {
  if (id === "ecobici") return "chain";
  if (id === "trolebus") return "electric";
  if (id === "moto") return "single";
  if (id === "deportivo") return "sport";
  if (/vocho|combi/.test(id)) return "boxer";
  if (/metrobus|pesero|bomberos|camioneta/.test(id)) return "diesel";
  return /ambulancia|patrulla|berlina|suv/.test(id) ? "six" : "motor";
}

export function createVehicle(g: Game, out: AudioNode, bank: Bank) {
  const c = out.context, tone = filter(out, 650), tyreTone = filter(out, 2200);
  const tyres = loop(tyreTone, bank.road), skid = loop(out, bank.derrape), siren = loop(out, bank.sirena);
  let motor: ReturnType<typeof loop>, spec = specOf("taxi_rosa");
  let cutoff = 0, resonance = -3, rubber = 0, load = 0, upshift = false, brake = -10;
  let staged = -10, launched = -10;
  let last = "", gear = 0, shifted = -10, type = "", speed = 0;

  return (d: Drive, alarm: boolean, wet: boolean, dt = 1/60) => {
    const id = g.mode === "drive" ? g.vehicle ?? "taxi_rosa" : "", now = c.currentTime;
    if (last !== id) {
      motor?.retire();
      last = id;
      speed = load = 0;
      staged = launched = -10;
      if (!id) {
        motor = undefined;
        tyres?.set(0, .04); skid?.set(0, .03); siren?.set(0, .05);
        return;
      }
      gear = d.gear;
      shifted = -10;
      spec = specOf(id);
      type = engine(id);
      const sample = bank[type] ?? (type === "chain" || type === "electric" ? undefined : bank.motor);
      motor = loop(tone, sample, spec.idle/1800, .018);
    }
    if (!id) return;
    const v = Math.abs(g.speed), bike = type === "chain", electric = type === "electric";
    const gas = clamp(Math.max(d.throttle, d.peakThrottle ?? 0));
    const heavy = spec.length > 6, scooter = type === "single";
    if (gear !== d.gear && gear > 0 && d.gear > 0 && v > 4 && now-shifted > .28 && !bike && !electric && !scooter) {
      shifted = now;
      upshift = d.gear > gear;
    }
    gear = d.gear;
    // The crank already follows the wheels. A faster intake response picks
    // out even a press and release that fit inside a single rendered frame.
    const opening = clamp(gas-load), lift = clamp(load-gas);
    load += (gas-load)*(1-Math.exp(-dt/.115));
    const shift = clamp(1-(now-shifted-.034)/(heavy ? .17 : .105));
    const cut = upshift ? shift : 0, blip = upshift ? 0 : shift;
    const rev = clamp(d.rpm*(1-.10*cut) + (1-d.rpm)*(.16*opening + .08*blip));
    const rpm = spec.idle + (spec.red - spec.idle)*rev;
    // Both the single and the sports engine are baked at 1800 crank rpm.
    const rate = bike ? .48 + v*.105 : electric ? .52 + v*.128 : rpm / 1800;
    // Releasing a preloaded handbrake leaves the accelerator wide open.
    // Give the intake one short bark as the wheels bite. Keep the real
    // drop in revs and leave a normal launch alone.
    let intake = opening;
    if (type === "sport") {
      if (gas < .6 || d.gear !== 1) staged = launched = -10;
      else if (g.input?.handbrake) {
        staged = v < .4 && d.rpm > .44 ? now : -10;
        launched = -10;
      } else if (v > .1 && v < 3 && now-staged < .12) {
        launched = now; staged = -10;
      }
      intake = Math.max(opening, gas*clamp((launched+.135-now)/.11));
    }
    const level = bike ? .072*clamp(v*.34)*(1-.64*gas) :
      electric ? (.034 + gas*.043)*clamp(v*.42) :
      (.024 + .086*gas + .032*rev + .046*intake + .012*blip)*(1-.48*cut);
    motor?.set(level, intake > .04 ? .009 : cut ? .013 : .04, rate);
    // The scooter's firing pulse is almost all bass. Follow its upper
    // harmonics with the existing lowpass peak as the rider rolls on.
    const resonanceDb = scooter ? -3 + 9*gas : -3;
    if (Math.abs(resonanceDb-resonance) > .025)
      tone.Q.setTargetAtTime(resonance = resonanceDb, now, .027);
    const hz = scooter ? 165 + 102*rate + 80*opening :
      300 + rate*275 + (1080*gas + 820*intake)*(1-.72*cut) + 250*blip - 170*lift;
    if (Math.abs(hz-cutoff) > 10) tone.frequency.setTargetAtTime(cutoff = hz, now, intake > .04 ? .012 : .035);
    const width = clamp(spec.width/1.8, .47, 1.48);
    // Lateral speed raises the tyre hiss before the tyres break away.
    // A low-speed launch can report wheelspin with very little travel.
    const lateral = Math.abs(Math.sin(d.slipAngle ?? 0))*v;
    const scrub = bike ? 0 : clamp((lateral-.23)/1.2)*clamp((v-3)/5);
    const roll = clamp((v-.1)/(bike ? 8 : 34)) ** .68;
    tyres?.set((roll+.19*scrub)*width*(wet ? .22 : .145), .055, (.66 + roll*.76)*clamp(.33/spec.wheelRadius, .73, 1.45));
    const band = (wet ? 5100 : 1800) + roll*1300 + 1450*scrub;
    if (Math.abs(band-rubber) > 30) tyreTone.frequency.setTargetAtTime(rubber = band, now, .056);
    const slide = Math.max(.17*scrub, clamp(d.skid)*(.38+.62*clamp((v-1)/7)))*clamp(v/1.4);
    skid?.set(slide*width*(wet ? .117 : .19), .023, .79 + .22*roll + .12*scrub);
    siren?.set(alarm ? .115 : 0, .055, id === "bomberos" ? .8 : id === "ambulancia" ? 1.17 : 1);
    if (heavy && speed > 1.3 && v <= 1.3 && now-brake > 2) {
      play(out, bank.steam, .148, .69);
      brake = now;
    }
    speed = v;
  };
}

// Each car contributes several collision discs in sequence. Keep three
// continuous voices, with a small distance advantage for the current owners.
export function createPassers(g: Game, out: AudioNode, bank: Bank, side: (x: number, z: number, d: number) => number) {
  const voices = Array.from({ length: 3 }, () => {
    const p = pan(out), f = filter(p, 1600);
    return {
      p, f, tyres: loop(f, bank.road, 1, .026), motor: loop(f, bank.motor, 1, .026),
      car: null as Car | null, distance: 0, dx: 0, dz: 0, balance: 0, cutoff: 1600,
    };
  });
  let balance: StereoPannerNode | undefined, patrol: ReturnType<typeof loop>;
  const best: Car[] = [], scores: number[] = [];
  let wait = .032, since = 0;
  return (dt: number, wet: boolean) => {
    since += dt;
    if ((wait -= dt) > 0) return;
    const unit = g.pursuit?.unit;
    if (unit) {
      const x=unit.x-g.focus.x, z=unit.z-g.focus.z, d=Math.max(1,Math.hypot(x,z));
      balance ??= pan(out);
      patrol ??= loop(balance,bank.sirena);
      balance.pan.setTargetAtTime(clamp(side(x,z,d),-.86,.86),out.context.currentTime,.065);
      const near = g.pursuit?.phase === "chase" ? .106 : .045;
      patrol?.set(near*clamp(1-d/140),.16);
    } else patrol?.set(0,.22);
    if (!g.collider.dynamic.length && !best.length) { wait = .1; return; }
    const elapsed = since;
    since = 0;
    wait = .065;
    const { x, z } = g.focus, t = out.context.currentTime;
    best.length = scores.length = 0;
    let previous: Car | undefined;
    for (const disc of g.collider.dynamic) {
      const car = disc.owner as Car | undefined;
      if (!car || previous === car || car.state !== "ai" || car.ghost) continue;
      previous = car;
      const d2 = (car.x-x)**2 + (car.z-z)**2;
      if (d2 > 42*42 || Math.abs(car.y-g.focus.y) > 4 || best.includes(car)) continue;
      const score = d2 * (voices.some(v => v.car === car) ? .74 : 1);
      let i = 0;
      while (i < best.length && scores[i] <= score) i++;
      if (i >= voices.length) continue;
      for (let j = Math.min(2, best.length); j > i; j--) { best[j] = best[j-1]; scores[j] = scores[j-1]; }
      best[i] = car; scores[i] = score;
    }
    for (const v of voices) {
      if (v.car && !best.includes(v.car)) {
        v.car = null;
        v.tyres?.set(0, .085); v.motor?.set(0, .085);
      }
    }
    for (const car of best) {
      const v = voices.find(a => a.car === car) ?? voices.find(a => !a.car)!;
      const dx = car.x-x, dz = car.z-z, d = Math.hypot(dx, dz);
      if (d < 22 && Math.abs(g.speed) > 12 && g.quality?.tier !== "low") wait = .032;
      // Radial velocity goes through zero at closest approach. Relative
      // travel still carries the rush of air past a stationary queue.
      const relative = v.car === car ? Math.hypot(v.dx-dx, v.dz-dz)/elapsed : 0;
      const closing = relative > 0 && relative < 125 ? clamp((v.distance-d)/elapsed, -65, 65) : 0;
      const pass = relative < 125 ? clamp((relative-7)/26)*clamp((16-d)/11) : 0;
      const doppler = 343/(343-closing), heavy = car.kind.length > 6;
      const speed = clamp(car.speed/16), distance = (1-d/42)/(1+(d/11)**2);
      const bike = car.kind.id === "ecobici";
      const level = distance * (bike ? .4 : heavy ? 1.28 : 1) * (g.mode === "drive" ? .72 : 1);
      const balance = clamp(side(dx, dz, d)*(1+.26*pass), -.86, .86);
      const cutoff = 740 + 4250*distance + 2100*pass;
      if (Math.abs(balance-v.balance) > .004) v.p.pan.setTargetAtTime(v.balance = balance, t, .038-.02*pass);
      if (Math.abs(cutoff-v.cutoff) > 16) v.f.frequency.setTargetAtTime(v.cutoff = cutoff, t, .05-.028*pass);
      v.motor?.set(bike ? 0 : (.011 + .087*speed)*level, .058-.03*pass, (.56+speed*.94)*doppler*(heavy ? .71 : 1));
      v.tyres?.set((speed+.72*pass)*level*(wet ? .32 : .215), .056-.035*pass, doppler*(.7+.55*speed+.32*pass));
      v.dx = dx; v.dz = dz; v.distance = d; v.car = car;
    }
  };
}
