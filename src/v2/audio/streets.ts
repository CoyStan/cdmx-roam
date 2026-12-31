import { Vector3 } from "three";
import { COVER } from "../../world/ground-shader";
import { SIZE } from "../../core/region";
import { GROUND, type Chunk, type Game } from "../../core/types";
import type { Bank } from "./bank";
import { bus, filter, loop, pan, play } from "./nodes";

const organs = [[3560, -530], [3120, -690], [2560, -868], [2800, -812]];
const churches = [[3636, -814, 220], [553, 8661, 262]];
const parks = [
  [-1870, 660, 870], [-3100, 1390, 820], [-3373, -328, 190], [-200, 1718, 220],
  [-377, 1284, 140], [2473, -947, 230], [-1157, 5383, 240], [1231, 5941, 235],
  [-566, 8080, 460], [484, 8552, 140], [-1750, 10460, 340],
];
const plazas = [[3630, -640, 135], [1405, -919, 106], [548, 8604, 95], [2714, -872, 60]];
const unit = (x: number) => Math.min(1, Math.max(0, x));
const random = (a: number, b: number) => a + (b - a) * Math.random();

// Narrow down the packed ground to a patch around the walker in bounded
// slices. Never scan a whole tile in the animation contact callback.
export function groundProbe(g: Game) {
  type Patch = { chunk: Chunk; x: number; z: number; at: number; faces: number[] };
  let ready: Patch | undefined, next: Patch | undefined;
  function update() {
    if (g.mode !== "walk") return;
    const { x, z } = g.focus;
    const chunk = g.chunks.list.get(Math.floor(x/SIZE) + "," + Math.floor(z/SIZE));
    if (!chunk) { ready = next = undefined; return; }
    if (ready?.chunk === chunk && Math.abs(x-ready.x) < 10 && Math.abs(z-ready.z) < 10) return;
    if (next?.chunk !== chunk) next = { chunk, x, z, at: 0, faces: [] };
    const px = (next.x-chunk.x)*50, pz = (next.z-chunk.z)*50, radius = 22*50;
    const { gi, gp, gm } = chunk.data;
    const end = Math.min(gi.length, next.at+3*512);
    for (let i = next.at; i < end; i += 3) {
      const a = gi[i], b = gi[i+1], d = gi[i+2];
      if (gm[a] >= GROUND.KERBSIDE && gm[a] <= COVER.STOPLINE) continue;
      const ax = gp[a*2], bx = gp[b*2], dx = gp[d*2];
      if (px+radius < Math.min(ax,bx,dx) || px-radius > Math.max(ax,bx,dx)) continue;
      const az = gp[a*2+1], bz = gp[b*2+1], dz = gp[d*2+1];
      if (pz+radius < Math.min(az,bz,dz) || pz-radius > Math.max(az,bz,dz)) continue;
      next.faces.push(i);
    }
    next.at = end;
    if (end === gi.length) { ready = next; next = undefined; }
  }
  function material() {
    const patch = next && next.chunk !== ready?.chunk ? next : ready;
    if (!patch) return GROUND.SIDEWALK;
    const { chunk, faces } = patch, { gi, gp, gy, gm } = chunk.data;
    const x = (g.focus.x-chunk.x)*50, z = (g.focus.z-chunk.z)*50;
    let top = -Infinity, material: number = GROUND.SIDEWALK;
    for (const i of faces) {
      const a = gi[i], b = gi[i+1], d = gi[i+2];
      const ax = gp[a*2], bx = gp[b*2], dx = gp[d*2];
      const az = gp[a*2+1], bz = gp[b*2+1], dz = gp[d*2+1];
      const det = (bx-ax)*(dz-az) - (bz-az)*(dx-ax);
      if (!det) continue;
      const u = ((x-ax)*(dz-az) - (z-az)*(dx-ax))/det;
      const v = ((bx-ax)*(z-az) - (bz-az)*(x-ax))/det;
      if (u < 0 || v < 0 || u+v > 1) continue;
      const height = gy[a] + u*(gy[b]-gy[a]) + v*(gy[d]-gy[a]);
      if (height > top) { top = height; material = gm[a]; }
    }
    return material;
  }
  return { update, material };
}

export function contactSound(g: Game, to: AudioNode, bank: Bank, probe: ReturnType<typeof groundProbe>) {
  let side = 1, index = 0;
  return (strength: number, rain: boolean, motion: "step" | "jump" | "land") => {
    if (g.mode !== "walk") return;
    side *= -1;
    index = (index + 1 + Math.floor(Math.random()*2)) % 3;
    const m = probe.material();
    const type = m === GROUND.GRASS || m === COVER.LAWN || m === COVER.PLANTING ? "grass" :
      m === GROUND.PATH ? "gravel" : m === GROUND.ASPHALT || m === COVER.PARKING ? "paso" : "stone";
    const landing = motion === "land", jump = motion === "jump";
    const rate = (landing ? .74 : jump ? .88 : 1) * random(.91, 1.09);
    const level = (.118 + .15 * strength) * (landing ? 1.46 : jump ? .71 : 1);
    const clip = bank[type + index] ?? bank["paso" + index];
    play(to, clip, level, rate * (m === GROUND.PLAZA ? 1.14 : 1), side * .106);
    if (rain || m === GROUND.WATER) play(to, bank.splash, level * .54, rate, side * .14);
    if (landing) play(to, bank.golpe, .115 * strength, .76);
  };
}

// Inharmonic bell partials, park calls and night insects share a soft envelope.
function partial(to: AudioNode, start: number, length: number, level: number, hz: number, endHz = hz) {
  const c = to.context, t = c.currentTime + start, o = c.createOscillator(), e = bus(to, 0);
  o.frequency.setValueAtTime(hz, t);
  o.frequency.exponentialRampToValueAtTime(endHz, t + length);
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(level, t + Math.min(.018, length * .21));
  if (length < .2) e.gain.linearRampToValueAtTime(level*.61, t + length*.54);
  e.gain.exponentialRampToValueAtTime(.00001, t + length);
  o.connect(e);
  o.start(t);
  o.stop(t + length);
}

export type WeatherAudio = { getMode(): string; getFlash?: () => number };
export type Room = "tunnel" | "plaza" | "park" | "street";

export function createStreets(g: Game, bed: AudioNode, fx: AudioNode, bank: Bank, room: (r: Room) => void) {
  const c = bed.context, dir = new Vector3();
  const city = loop(pan(bed), bank.ciudad), roadPan = pan(bed), road = loop(roadPan, bank.road, .69);
  const chatter = loop(pan(bed, -.39), bank.murmullo), terrace = loop(pan(bed, .46), bank.murmullo, .944);
  const wind = loop(bed, bank.viento), trees = loop(pan(bed, -.32), bank.leaves);
  const showers = loop(pan(bed, -.5), bank.rain), runoff = loop(pan(bed, .54), bank.rain, .79);
  const organPan = pan(fx), organ = loop(filter(organPan, 3900), bank.organillo);
  const cartPan = pan(fx), cart = filter(cartPan, 2900), cartLevel = bus(cart, 0);
  let callX = 0, callZ = 0, callEnd = 0, call = 12, bird = 1, bell = 4, strikes = 0, cups = 2.5;
  let organBreak = 25, playing = true, thunder = -1, flash = false, raining = false;
  let green = 0, cafe = false, centro = false, street = .3, wait = 0;
  let sheltered = false, sampleX = Infinity, sampleZ = Infinity, intensity = .15, boulevard = false;
  let near: ReturnType<Game["graph"]["nearest"]> = null, balance = 0, arriving = false;
  // Sample the current view once when a sound actually needs panning.
  let facing = false;
  function side(x: number, z: number, d: number) {
    if (!facing) { g.camera.getWorldDirection(dir); facing = true; }
    return .9 * (z*dir.x - x*dir.z) / (d + 2);
  }
  function reset() {
    wait = strikes = callEnd = 0;
    sampleX = Infinity;
    arriving = true;
    cartLevel.gain.setTargetAtTime(0, c.currentTime, .08);
    bell = 4; bird = 1; cups = 2.5; call = random(9, 19);
    playing = true; organBreak = random(18, 31);
  }
  function survey(rain: boolean) {
    const { x, z, y } = g.focus, name = g.place.colonia;
    const night = g.time === "noche", dusk = g.time === "atardecer";
    if (Math.abs(sampleX-x)+Math.abs(sampleZ-z) > 6) {
      sampleX = x; sampleZ = z;
      near = g.graph.nearest(x, z, 65, e => e.cls <= 3);
      boulevard = /Reforma/i.test(near?.edge.name || g.place.street);
      intensity = near ? (1 - near.distance/85) * (boulevard ? 1.25 : near.edge.cls <= 1 ? 1 : .67) : .15;
    }
    centro = /^Centro\b/i.test(name) || Math.hypot(x-3520, z+635) < 470;
    cafe = /Roma|Condesa|Hipódromo|Polanco|Juárez/i.test(name) && !boulevard;
    green = 0;
    for (const [px, pz, r] of parks) green = Math.max(green, unit((r + 75 - Math.hypot(x-px, z-pz))/155));
    const plaza = plazas.some(([a, b, r]) => Math.hypot(x-a, z-b) < r);
    // V3's floor resolver excludes covered spans when queried from below.
    // The difference between the walkable floor and the roof is the clearance.
    const roof = g.collider.floor(x, z, y + 12) - g.collider.floor(x, z, y);
    sheltered = (roof > 1.74 && roof < 12) || /túnel|paso inferior/i.test(g.place.street);
    room(sheltered ? "tunnel" : plaza ? "plaza" : green > .6 ? "park" : "street");
    street = intensity * (night ? .52 : dusk ? 1.07 : 1) * (1 - green*.76);
    const crowd = (centro ? 1 : cafe || plaza ? .64 : .24) * (night ? cafe ? .74 : .34 : dusk ? 1.07 : 1)
      * (rain ? .52 : 1) * (1 - green*.65);
    // A road is a line source. Project onto its normal between graph samples
    // so walking along the kerb doesn't leave the sound behind the listener.
    let target = 0;
    if (near) {
      const across = (near.x-x)*near.dz - (near.z-z)*near.dx;
      const width = Math.abs(across) + near.edge.half;
      target = .54 * side(across*near.dz, -across*near.dx, width) * unit((65-near.distance)/30);
    }
    if (Math.abs(target-balance) > .005) roadPan.pan.setTargetAtTime(balance = target, c.currentTime, .15);
    // Settle into the new location quickly after travel. Keep the longer
    // fades across ordinary street and park boundaries.
    city?.set(.052 + street*.21, arriving ? .24 : .85);
    road?.set((.018 + street*.146) * (rain ? 1.35 : 1), arriving ? .24 : .84);
    chatter?.set(.28*crowd, .82);
    terrace?.set(.195*crowd, 1.17);
    if (g.mode !== "drive") wind?.set(.06 + .09*green + Math.min(.14, Math.abs(g.speed)*.003), arriving ? .24 : .65, 1);
    trees?.set((.012 + green*.185 + (cafe ? .045 : 0)) * (night ? .69 : 1), arriving ? .24 : .94);
    arriving = false;
    const wet = rain ? sheltered ? .18 : 1 : 0;
    showers?.set(.193*wet, .49);
    runoff?.set(.165*wet, .62);
    let best = Infinity, ox = 0, oz = 0;
    for (const [a, b] of organs) {
      const d = Math.hypot(a-x, b-z);
      if (d < best) { best = d; ox = a-x; oz = b-z; }
    }
    organ?.set(!night && playing ? .158 * unit(1-best/210) ** 1.35 * (rain ? .28 : 1) : 0, .66);
    organPan.pan.setTargetAtTime(side(ox, oz, best), c.currentTime, .135);
  }

  function update(dt: number, weather?: WeatherAudio, throttle = 0) {
    facing = false;
    const rain = weather?.getMode() === "rain", night = g.time === "noche", dusk = g.time === "atardecer";
    const { x, z } = g.focus;
    if (rain !== raining) {
      thunder = rain && !weather?.getFlash ? random(7, 13) : -1;
      raining = rain; wait = 0;
    }
    const light = rain && (weather?.getFlash?.() ?? 0) > .03;
    if (light && !flash) thunder = random(.95, 3.8);
    flash = light;
    if (rain && thunder > 0 && (thunder -= dt) <= 0) {
      play(bed, bank.thunder, random(.25, .43), random(.78, 1.1), random(-.65, .65));
      thunder = weather?.getFlash ? -1 : random(21, 48);
    }
    if ((organBreak -= dt) < 0) {
      playing = !playing;
      organBreak = playing ? random(17, 31) : random(20, 54);
    }
    if ((wait -= dt) <= 0) {
      wait = .23;
      survey(rain);
    }
    // Follow the air speed through a lift or a gear change, independent
    // of the slower neighbourhood survey and the crank speed.
    if (g.mode === "drive") {
      const v = Math.abs(g.speed), scooter = g.vehicle === "moto";
      const rush = scooter ? .24*unit((v-1)/22)**1.35 + .054*unit((v-22)/17)
        : .078*unit((v-3)/19) + .104*unit((v-18)/34);
      // Leave room for the little single on throttle. Wind pitch still
      // follows road speed and the full rush returns as the rider coasts.
      const pull = scooter ? .48*unit(throttle) : 0;
      wind?.set((.039 + .09*green + rush*(1-pull))*(sheltered ? .48 : 1), pull ? .085 : .17, .94 + 1.43*rush);
    }
    if ((cups -= dt) < 0) {
      cups = random(4.5, 12);
      if (cafe && green < .64) {
        const clip = Math.random() < .27 ? bank.steam : Math.random() < .5 ? bank.cups : bank.spoon;
        play(fx, clip, random(.065, .127), random(.83, 1.12), random(-.8, .8));
      }
    }
    if ((call -= dt) < 0) {
      call = random(75, 168);
      if (!rain && green < .52 && (cafe || centro || Math.random() < .43)) {
        const clip = g.time === "dia" ? bank.pipes : bank.cart;
        callX = x + random(-27, 27); callZ = z + random(-22, 22);
        callEnd = c.currentTime + (clip?.duration ?? 0) + .45;
        play(cartLevel, clip, .078, random(.93, 1.06));
      }
    }
    if (callEnd > c.currentTime) {
      const dx = callX - x, dz = callZ - z, d = Math.hypot(dx, dz);
      cartLevel.gain.setTargetAtTime(1/(1+(d/23)**2), c.currentTime, .08);
      cartPan.pan.setTargetAtTime(side(dx, dz, d), c.currentTime, .074);
    }
    if ((bird -= dt) <= 0) {
      const habitat = Math.max(green, cafe ? .56 : .16);
      bird = (night ? random(.62, 1.68) : random(1.8, 4.9)) / (habitat + .2);
      if (!rain && !sheltered) {
        const p = pan(bed, random(-.84, .84)), f = night ? random(3480, 4250) : random(1470, 2970);
        const n = 2 + Math.floor(Math.random()*4);
        for (let i = 0; i < n; i++) {
          if (night) partial(p, i*.065, .074, .007+.014*habitat, f, f*1.038);
          else partial(p, i*.164, random(.102, .16), (dusk ? .027 : .04)*habitat,
            f*random(.86, 1.22), f*(i === n-1 ? .79 : 1.37));
        }
      }
    }
    if ((bell -= dt) <= 0) {
      bell = 3;
      for (const [bx, bz, f] of churches) {
        const d = Math.hypot(bx-x, bz-z);
        if (d > 420 || night) continue;
        const p = pan(fx, side(bx-x, bz-z, d));
        for (const [m, a, decay] of [[.5,.47,5], [1,1,4], [1.19,.41,3], [1.5,.29,2], [2.67,.23,1.1]])
          partial(p, 0, decay, .057*a*(1-d/420), f*m);
        if (++strikes < 3) bell = 2.4;
        else { strikes = 0; bell = random(87, 178); }
        break;
      }
    }
  }
  return { update, reset, side, wet: () => raining };
}
