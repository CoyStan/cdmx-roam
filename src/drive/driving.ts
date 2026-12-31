// The player at the wheel: getting in and out, physics, collisions, chase
// camera, headlights, tyre marks, smoke and sparks.
import { Quaternion, SpotLight, Vector3 } from "three";
import { createChase } from "./chase";
import { cityLimits } from "../world/city-limits";
import { PLACES } from "../core/config";
import type { Game, Place, System } from "../core/types";
import { advance, clamp, createBody, STEP, wrap, type Body, type Controls } from "./body";
import { filterControls, readEngine } from "./response";
import { driveTaps } from "./taps";
import { CATALOG, vehicleOf } from "./catalog";
import type { Car, Fleet } from "./fleet";
import type { createCockpit } from "./cockpit";
import { garagePose, kerbPose, lanePose, type Pose } from "./place";
import { QUAD } from "./quads";
import { createWake } from "./wake";
import { wetness } from "../sky/wet";

declare module "../core/types" {
  interface Game {
    /** Place the rider on an already loaded street, including a retry. */
    mountMoto?(pose: Pose): boolean;
    /** Nico's family cab may be restarted at the closest valid lane. */
    mountTaxi?(pose: Pose): boolean;
    /** Align an already seated driver on Luz’s starting grid. */
    gridVocho?(pose: Pose): void;
    /** Use the same borrowed coupé on the kerb, on the grid and on a retry. */
    mountDeportivo?(pose: Pose, parked?: Car): boolean;
    taxiGuide?: Game["bikeGuide"];
    deliveryBike?(): Readonly<Car> | undefined;
    /** Foto Roma equipment is put away while working an Ahorita shift. */
    personalMoto?(): boolean;
    /** Optional assistance while learning the controls. Speed is in m/s. */
    bikeGuide?: { speed: number; steer: number; corner: boolean; intent?: number; metres?: number; turnPress?: number };
  }
}
/** Read by the sound and the HUD. rpm runs 0..1 between idle and the red line, gear -1 is reverse. */
export const drive = {
  throttle: 0, rpm: 0, gear: 1, skid: 0, siren: false, horn: false, speedKmh: 0,
  /** A short tap can finish before the next drawn frame. */
  peakThrottle: 0, reversing: false, slipAngle: 0,
  /** Stop at the finish. With a new route set, release on the next input. */
  stopAtFlag: false,
  framePair: 0, // Frame the two cars at a side-by-side start on narrow screens.
  /** Called after every fixed physics step of the player's vehicle. A timed run counts and records on it. */
  step: null as ((body: Body) => void) | null,
};

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const BRAKE_LIGHT_RESPONSE = ease(18, STEP);
const smooth = (t: number) => t * t * (3 - 2 * t);
const GLIDE_SECONDS = 0.35;
type Puff = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; spin: number; kind: number; tone: number };
type Mark = { x: number; z: number; y: number; l: number; h: number; w: number; a: number };

export interface DrivingCameraHooks {
  cockpit?: ReturnType<typeof createCockpit>;
  blossomAt?: (x: number, z: number) => number;
  /** Set false if the host runs createVehicleCameraTransition after both systems. */
  glide?: boolean;
  /** For hosts that keep ticking driving during a guided tour. */
  isTouring?: () => boolean;
  blockedExit?: () => void;
}

export async function createDriving(g: Game, fleet: Fleet, hooks: DrivingCameraHooks = {}): Promise<System> {
  const limits = cityLimits(g);
  const clearance = (c: Car) => Math.max(10, Math.hypot(Math.max(-c.kind.tail, c.kind.nose), c.kind.width / 2) + 1);
  const body = createBody(), input: Controls = { throttle: 0, brake: 0, steer: 0, handbrake: false }, hit = { x: 0, z: 0 };
  const raw = { ...input };
  const taps = driveTaps(g.input);
  let car: Car | null = null, bike: Car | null = null, rest = 0, y = 0, lift = 0, slope = 0, bank = 0, clock = 0, limiter = 0, stuck = 0, leaving = 0;
  const chase = createChase(g, body, hooks.cockpit);
  const wake = createWake(g, fleet, hooks.blossomAt);
  let fov = 60;
  const fromPosition = new Vector3(), fromRotation = new Quaternion();
  let fromFov = 60, walkFov = 60, blendedFov = 60, elapsed = GLIDE_SECONDS;
  const cameraBusy = () => g.photo || hooks.isTouring?.();
  function cancelGlide() { elapsed = GLIDE_SECONDS; }
  function beginGlide() {
    // Interruptions start from the last displayed frame, even mid-glide.
    if (hooks.glide === false || g.firstPerson || cameraBusy()) return cancelGlide();
    fromPosition.copy(g.camera.position);
    fromRotation.copy(g.camera.quaternion);
    fromFov = g.camera.fov;
    elapsed = 0;
  }
  function finishCamera(dt: number) {
    if (g.firstPerson || g.mode === "title") cancelGlide();
    // Player runs first, so the live walk pose is already available on exit.
    const cam = g.camera;
    if (elapsed < GLIDE_SECONDS) {
      // The walker skips changes below 0.02 degrees. Keep its last
      // target when the lens still contains our previous blend.
      if (g.mode === "walk" && (elapsed === 0 || cam.fov !== blendedFov)) walkFov = cam.fov;
      const targetFov = g.mode === "walk" ? walkFov : fov;
      elapsed = Math.min(GLIDE_SECONDS, elapsed + dt);
      const remaining = 1 - smooth(elapsed / GLIDE_SECONDS);
      cam.position.lerp(fromPosition, remaining);
      cam.quaternion.slerp(fromRotation, remaining);
      blendedFov = targetFov + (fromFov - targetFov) * remaining;
      cam.fov = blendedFov;
    } else {
      if (g.mode !== "drive" || !car || Math.abs(cam.fov - fov) <= 0.02) return;
      cam.fov = fov;
    }
    cam.updateProjectionMatrix();
  }
  const spot = new SpotLight(0xffe7c2, 0, 78, 0.56, 0.62, 1.35), aim = spot.target;
  g.scene.add(spot, aim);
  const puffs: Puff[] = [], marks: Mark[] = [], MARKS = g.quality.tier === "low" ? 120 : 360, PUFFS = g.quality.tier === "low" ? 40 : 110; let markAt = 0; const last: ({ x: number; z: number } | null)[] = [null, null, null, null];

  function nameOf(c: Car) {
    if (c.kind.spec.motorcycle) {
      if (c === bike && g.personalMoto?.()) return g.lang === "es" ? "Moto Foto Roma" : "Foto Roma scooter";
      return g.lang === "es" ? "Moto de reparto" : "Delivery scooter";
    }
    const v = vehicleOf(c.kind.id)!;
    return g.lang === "en" && !CATALOG.includes(v) ? v.kindEn : v.name;
  }
  let lastBumper: Car | undefined, firstForce = 0, bumperUntil = 0, gasHeld = false;
  function releaseControls() {
    lastBumper = undefined;
    gasHeld = false;
    limiter = 0;
    wake.clear();
    taps.clear();
    drive.stopAtFlag = false;
    drive.gear = 1; drive.rpm = .02;
    drive.throttle = drive.peakThrottle = drive.slipAngle = drive.skid = 0;
    drive.reversing = false;
    leaving = rest = input.throttle = input.brake = input.steer = 0;
    input.handbrake = false;
  }
  function seat(c: Car, keep = false) {
    if (c.kind.spec.motorcycle) bike = c;
    if (car && car !== c) car.beams = true;
    if (limits && !limits.contains(c.x, c.z, clearance(c), true)) {
      const safe = limits.street(c, g.graph, true);
      c.x = safe.x; c.z = safe.z; c.heading = safe.heading; c.speed = 0;
    }
    c.y = g.collider.floor(c.x, c.z, c.y);
    releaseControls();
    car = c; c.state = "player"; c.ai = null; c.own = true; c.stored = false;
    if (c.tag === "post" || c.tag === "kerb") c.tag = "";
    c.beams = false; c.ghost = false; c.left = c.right = 0;
    c.turnHeld = c.turnTimer = c.indicator = 0;
    const v = keep ? [body.vx, body.vz] : [Math.sin(c.heading) * c.speed, Math.cos(c.heading) * c.speed];
    Object.assign(body, createBody(c.x, c.z, c.heading), { vx: v[0], vz: v[1], spin: c.spin }); y = c.y; lift = slope = bank = 0; drive.siren = false; stuck = 0;
    if (c.trailer) { fleet.remove(c.trailer); c.trailer = null; }
    g.vehicle = c.kind.id; g.speed = Math.hypot(body.vx, body.vz); g.focus.set(c.x, c.y, c.z); g.heading = c.heading;
  }
  function enter(c: Car, silent = false) {
    beginGlide();
    seat(c); chase.reset(0);
    if (!silent && !c.kind.spec.motorcycle) g.emit("door", 1);
    g.mode = "drive"; g.emit("mode", { x: c.x, z: c.z, heading: c.heading });
  }
  // Changing straight from a car to a delivery uses the same parking
  // allowance as getting out on foot. Story vehicles keep their own tags.
  function trimParked(at: Car) {
    const kept = [...fleet.cars].filter(v => v.own && v.state === "parked" && !v.tag);
    if (kept.length <= 6) return;
    kept.sort((a, b) => a.reach(at.x, at.z) - b.reach(at.x, at.z));
    for (let i = 6; i < kept.length; i++) fleet.remove(kept[i]);
  }
  function leave() {
    if (!car) return; const c = car, s = Math.sin(c.heading), k = Math.cos(c.heading), w = c.kind.width / 2 + 0.6, spots: Pose[] = [];
    const speed = Math.hypot(body.vx, body.vz);
    if (speed > 4) { leaving = Math.max(2.6, speed / c.kind.spec.brake + .5); return; }
    leaving = 0;
    // A side exit should leave the camera beside the car. Looking out
    // through the door puts the whole car between the lens and the player.
    for (const f of [c.kind.id === "metrobus" || c.kind.id === "pesero" ? c.kind.front - 0.6 : 0.3, -1, 1.4]) for (const side of [1, -1]) spots.push({ x: c.x + k * side * w + s * f, z: c.z - s * side * w + k * f, heading: c.heading });
    spots.push({ x: c.x + s * (c.kind.tail - 0.9), z: c.z + k * (c.kind.tail - 0.9), heading: c.heading }, { x: c.x + s * (c.kind.nose + 0.9), z: c.z + k * (c.kind.nose + 0.9), heading: c.heading + Math.PI });
    const free = spots.find(p => {
      if (limits && !limits.contains(p.x, p.z, 10, true)) return false;
      if (g.arrivals?.occupied(p.x, p.z)) return false;
      const floor = g.collider.floor(p.x, p.z, c.y);
      return Math.abs(floor - c.y) <= .62 && !g.collider.resolve({ ...p }, .36, floor) &&
        g.collider.sweep(c.x, c.z, p.x, p.z, c.y + 1) >= 1 &&
        !g.collider.dynamic.some(d => d.owner !== c && Math.hypot(d.x - p.x, d.z - p.z) < d.r + .4);
    });
    if (!free) {
      hooks.blockedExit?.();
      return;
    }
    beginGlide();
    parkAndWalk(c,free,false);
  }
  function parkAndWalk(c: Car, free: Pose, travel: boolean) {
    releaseControls();
    if (c.kind.spec.motorcycle) { c.roll = bank; c.pitch = slope; c.heave = 0; }
    c.state = "parked"; c.own = true; c.speed = 0; c.beams = true; c.brake = 0; c.steer = body.steer * 0.6; c.flash = 0; c.dirty = true; car = null; drive.siren = drive.horn = false; drive.throttle = drive.rpm = drive.skid = drive.speedKmh = 0; g.vehicle = null; g.speed = 0; spot.intensity = 0;
    g.action = null;
    g.focus.set(free.x, g.collider.floor(free.x, free.z, travel ? .15 : c.y), free.z); g.heading = wrap(free.heading);
    if (!travel && !c.kind.spec.motorcycle) g.emit("door", 1);
    g.mode = "walk"; g.emit("mode", { x: free.x, y: g.focus.y, z: free.z, heading: g.heading });
    trimParked(c);
  }
  function closest(): Car | null {
    let best: Car | null = null, d = 3; const f = g.focus;
    for (const c of fleet.cars) {
      if (c.stored || c.near > 60 || c.tag === "turno-luz" || c.state === "player" || c.kind.id === "remolque" || c.speed > 4.5 ||
          Math.abs(c.x - f.x) + Math.abs(c.z - f.z) > 22 || (g.bikeGuide && c !== bike)) continue;
      const v = c.reach(f.x, f.z) + (c.state === "ai" ? 0.5 : 0);
      if (v < d) { d = v; best = c; }
    }
    return best;
  }
  function put(p: Pose) {
    if (!car) return;
    if (limits && !limits.contains(p.x, p.z, clearance(car), true)) {
      limits.warn();
      p = limits.street(p, g.graph, true);
    }
    releaseControls();
    stuck = slope = bank = 0;
    last.fill(null);
    Object.assign(body, createBody(p.x, p.z, p.heading));
    car.heading = p.heading; car.speed = g.speed = 0;
    y = g.collider.floor(p.x, p.z, .15);
    settle(car);
    lift = y; chase.reset();
    fleet.traffic?.clear(car.x, car.z, 14, car);
  }
  /** Makes room so that a longer body does not start inside a wall. */
  function settle(c: Car) {
    for (let k = 0; k < 8; k++) { let moved = false; const s = Math.sin(body.heading), q = Math.cos(body.heading); for (const d of c.kind.discs) { hit.x = body.x + s * d.z; hit.z = body.z + q * d.z; const ax = hit.x, az = hit.z; if (g.collider.resolve(hit, d.r, y, 0.45)) { body.x += hit.x - ax; body.z += hit.z - az; moved = true; } } if (!moved) break; }
    limits?.constrain(body, clearance(c), body);
    c.x = body.x; c.z = body.z; c.y = y = g.collider.floor(c.x, c.z, y);
    g.focus.set(c.x, c.y, c.z); g.heading = body.heading;
  }

  g.deliveryBike = () => bike && fleet.cars.has(bike) ? bike : undefined;
  let cab: Car | undefined, coupe: Car | undefined;
  function mount(id:"moto"|"taxi_rosa"|"deportivo",p:Pose,parked?:Car) {
    if (g.mode === "title" || cameraBusy() || !fleet.kinds[id]) return false;
    const current = id==="moto" ? bike : car?.kind.id===id ? car : id==="taxi_rosa" ? cab : parked ?? coupe;
    const next = current && fleet.cars.has(current) && (current === car || current.state === "parked") ? current : fleet.add(id, "player");
    if (!next) return false;
    if (id==="taxi_rosa") cab=next;
    if (id==="deportivo") coupe=next;
    if (car && next !== car) {
      car.state = "parked"; car.speed = car.brake = car.roll = car.pitch = car.heave = 0;
      car.beams = true; car.dirty = true;
    }
    next.x = p.x; next.z = p.z; next.heading = p.heading;
    next.speed = next.vx = next.vz = next.spinRate = next.roll = next.pitch = next.heave = next.steer = next.brake = 0;
    next.y = g.collider.floor(p.x, p.z, .15);
    enter(next, id==="moto" || next===car);
    trimParked(next);
    chase.reset(0, 0, true);
    put(p);
    cancelGlide();
    return true;
  }
  g.mountMoto = p => mount("moto",p);
  g.mountTaxi = p => mount("taxi_rosa",p);
  g.gridVocho = p => {
    if (g.mode !== "drive" || car?.kind.id !== "vocho_clasico") return;
    car.vx = car.vz = car.spinRate = car.steer = car.pitch = car.roll = car.heave = car.brake = 0;
    cancelGlide();
    put(p);
    chase.reset(0, 0, true);
  };
  g.mountDeportivo = (p,parked) => mount("deportivo",p,parked);
  g.on("action", () => { if (g.paused || cameraBusy()) return; if (g.mode === "walk") { const c = closest(); if (c) enter(c); } else if (g.mode === "drive") leave(); });
  g.on("siren", () => { if (g.mode === "drive" && car?.kind.bar) drive.siren = !drive.siren; });
  g.on("horn", (d: unknown) => { drive.horn = g.mode === "drive" && (typeof d === "boolean" ? d : !drive.horn); });
  g.on("vehicle", (id: string) => {
    if (!fleet.kinds[id] || g.mode === "title" || cameraBusy()) return;
    if (car && g.mode === "drive") {
      leaving = 0; if (car.kind.id === id) return;
      const old = car, next = fleet.add(id, "player"); if (!next) return;
      next.x = old.x; next.z = old.z; next.y = old.y; next.heading = old.heading; next.spin = old.spin; const vx = body.vx, vz = body.vz; car = null; fleet.remove(old); next.speed = 0; seat(next); body.vx = vx; body.vz = vz; settle(next); fleet.traffic?.clear(next.x, next.z, next.kind.length, next); g.emit("mode", { x: next.x, z: next.z, heading: next.heading }); return;
    }
    const f = g.focus, kind = fleet.kinds[id];
    // The event lock is installed even during free roam. Ask about the
    // current activity before choosing a different road from the nearest.
    const lane = g.canRecover?.() === false ? lanePose(g, f.x, f.z, 26, undefined, kind.discs) : garagePose(g, fleet, kind);
    const next = fleet.add(id, "player"); if (!next) return;
    const p = lane ?? { x: f.x + Math.sin(g.heading) * 0.1, z: f.z + Math.cos(g.heading) * 0.1, heading: g.heading };
    fleet.traffic?.clear(p.x, p.z, next.kind.length / 2 + 5, next); next.x = p.x; next.z = p.z; next.heading = p.heading; next.y = g.collider.floor(p.x, p.z, f.y + 0.3); enter(next); settle(next);
  });
  g.on("teleport", (p: Place) => {
    // Includes guided tour drop-in. Driving is suspended during the tour.
    cancelGlide();
    if (g.mode !== "drive" || !car) return;
    if (p.onFoot) {
      // A lane can be on the opposite side of a plaza from the meeting
      // point. Use the already streamed walk mark and leave the player's
      // vehicle at a nearby kerb, or where they boarded if no space is free.
      const c = car;
      const taken = [...fleet.cars].filter(item=>item!==c && Math.hypot(item.x-p.x,item.z-p.z)<100);
      const span = c.kind.length;
      const park = kerbPose(g,p.x,p.z,7,78,c.kind.width/2,span,taken);
      if (park && !g.arrivals?.occupied(park.x,park.z,span*.55)) {
        Object.assign(c,park);
        c.y = g.collider.floor(c.x,c.z,.15);
      }
      c.vx = c.vz = c.spinRate = bank = slope = 0;
      return parkAndWalk(c,p,true);
    }
    p = limits?.arrival(p, clearance(car)) ?? p;
    put(lanePose(g, p.x, p.z, 60, p.heading, car.kind.discs) ?? lanePose(g, p.x, p.z, 160, p.heading, car.kind.discs) ?? p);
    // Keep the wheels in the lane while the camera looks at the monument.
    chase.reset(p.target ? wrap(Math.atan2(p.target.x - car.x, p.target.z - car.z) - car.heading) : 0, p.target ? -.24 : 0);
  });
  g.on("photo", cancelGlide);
  g.on("view", () => { cancelGlide(); chase.reset(); });
  g.on("mode", () => { chase.reset(); last.fill(null); if (g.mode !== "drive") spot.intensity = 0; });

  // Vehicles that always wait near the places of the atlas.
  const posts: { id: string; x: number; z: number; lo: number; hi: number; done: Car | null | false }[] = [{ id: "taxi_rosa", x: PLACES[0].x, z: PLACES[0].z, lo: 9, hi: 26, done: null }, { id: "patrulla_ssc", x: PLACES[0].x, z: PLACES[0].z, lo: 10, hi: 46, done: null }];
  const sets: Record<string, string[]> = { angel: ["deportivo", "vocho_clasico"], torres: ["deportivo", "taxi_rosa"], chapultepec: ["vocho_clasico", "patrulla_ssc"], mexico: ["vocho_clasico", "taxi_rosa"], roma: ["vocho_clasico", "pesero"], revolucion: ["metrobus", "patrulla_ssc"], bellasartes: ["taxi_rosa", "patrulla_ssc"], zocalo: ["pesero", "taxi_rosa", "patrulla_ssc"] };
  for (const p of PLACES) for (const id of sets[p.id] ?? ["taxi_rosa"]) posts.push({ id, x: p.x, z: p.z, lo: 10, hi: 90, done: null });
  function stock() {
    for (const p of posts) {
      const d = Math.hypot(p.x - g.focus.x, p.z - g.focus.z);
      if (p.done && p.done.own) p.done = null;
      if (p.done && p.done.state === "parked" && d > 420) { fleet.remove(p.done); p.done = null; continue; }
      if (p.done !== null || d > 330 || !g.chunks.list.has(Math.floor(p.x / 512) + "," + Math.floor(p.z / 512))) continue;
      const k = fleet.kinds[p.id], taken = [...fleet.cars].filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < 130).map((c) => ({ x: c.x, z: c.z, heading: 0, room: c.tag === "post" ? 38 : 0 })), at = kerbPose(g, p.x, p.z, p.lo, p.hi, k.width / 2, k.length, taken, p.lo + 5) ?? kerbPose(g, p.x, p.z, p.lo, p.hi + 60, k.width / 2, k.length, taken, p.lo + 5);
      if (!at) { p.done = false; continue; }
      if (d < 260 && clock > 3) { const s = (at.x - g.camera.position.x) * Math.sin(g.heading) + (at.z - g.camera.position.z) * Math.cos(g.heading); if (s > 0 && s < 160 && d < 60) continue; }
      const c = fleet.add(p.id, "parked"); if (!c) continue; c.tag = "post"; c.x = at.x; c.z = at.z; c.heading = at.heading; c.y = g.collider.floor(at.x, at.z, 0.2); p.done = c; return;
    }
  }

  const puff = (kind: number, x: number, py: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, tone = 0.5) => { if (puffs.length >= PUFFS) puffs.shift(); puffs.push({ kind, x, y: py, z, vx, vy, vz, age: 0, life, size, spin: Math.random() * 6.3, tone }); };
  function crash(force: number, x: number, z: number, nx: number, nz: number, parked?: Car) {
    // An impact can touch several body discs on successive 120 Hz ticks.
    // Spend one puff and camera budget per hit, not per overlapping disc.
    if (force < 1.6 || limiter > 0) return;
    // A parked car can keep tapping the same bumper as it rolls away,
    // especially with Gas still held. Resolve every contact, but count
    // that diminishing series as one crash until there's a quiet gap.
    bumperUntil = clock + 1.12;
    if (parked && parked === lastBumper && force < firstForce * .6) return;
    lastBumper = parked;
    firstForce = force;
    const k = clamp(force / 15, 0.08, 1);
    chase.impact(k); g.emit("crash", k); limiter = .25;
    for (let i = 0; i < 3 + k * 16; i++) { const a = Math.random() * 6.3; puff(QUAD.SPARK, x, y + 0.45 + Math.random() * 0.3, z, nx * 3 + Math.cos(a) * 4 * k + body.vx * 0.4, 1 + Math.random() * 3.4, nz * 3 + Math.sin(a) * 4 * k + body.vz * 0.4, 0.25 + Math.random() * 0.4, 0.05 + Math.random() * 0.05); }
    for (let i = 0; i < 1 + k * 4; i++) puff(QUAD.SMOKE, x, y + 0.4, z, nx * 1.5 + (Math.random() - 0.5) * 2, 0.6, nz * 1.5 + (Math.random() - 0.5) * 2, 0.9, 1.1, 0.42);
  }
  /** Bounces the body away from a contact. Returns the speed that went into it. */
  function contact(nx: number, nz: number, depth: number, arm: number) {
    body.x += nx * depth; body.z += nz * depth;
    // Turn the nose along the wall. A turn by a moves a point `arm` ahead by arm * a towards (cos h, -sin h).
    if (Math.abs(arm) > 0.2) body.heading = wrap(body.heading + clamp(((nx * Math.cos(body.heading) - nz * Math.sin(body.heading)) * depth * 0.55) / arm, -0.05, 0.05));
    const into = -(body.vx * nx + body.vz * nz); if (into <= 0) return 0;
    // Keep the tangent on a grazing hit. Only a square hit should rebound.
    const incidence = into / (Math.hypot(body.vx, body.vz) || 1);
    const scrape = 1 - .19 * incidence * incidence, rebound = .1 * incidence;
    body.vx = (body.vx + into * nx) * scrape + into * nx * rebound;
    body.vz = (body.vz + into * nz) * scrape + into * nz * rebound;
    body.yaw *= 1 - .42 * incidence;
    return into;
  }
  function collide(c: Car) {
    const s0 = Math.sin(body.heading), k0 = Math.cos(body.heading), list = c.kind.discs;
    for (const d of list) {
      hit.x = body.x + s0 * d.z; hit.z = body.z + k0 * d.z; const ax = hit.x, az = hit.z;
      if (!g.collider.resolve(hit, d.r, y, 0.45)) continue;
      const dx = hit.x - ax, dz = hit.z - az, l = Math.hypot(dx, dz); if (l < 1e-5) continue;
      const v = contact(dx / l, dz / l, Math.min(l, 0.6), d.z); stuck = 0.2; crash(v, hit.x - (dx / l) * d.r, hit.z - (dz / l) * d.r, dx / l, dz / l);
    }
    for (const o of g.collider.dynamic) {
      if (o.owner === c || Math.abs(o.x - body.x) > 14 || Math.abs(o.z - body.z) > 14) continue;
      for (const d of list) {
        const px = body.x + s0 * d.z, pz = body.z + k0 * d.z, dx = px - o.x, dz = pz - o.z, l = Math.hypot(dx, dz), over = d.r + o.r - l; if (over <= 0 || l < 1e-4) continue;
        const nx = dx / l, nz = dz / l, other = o.owner as Car | null;
        // Traffic rebuilds the discs after driving. A garage swap or retry
        // can already have removed their owner before this first step.
        if (other && "slot" in other && (other.stored || !fleet.cars.has(other))) continue;
        // Luz has set the handbrake and stepped out. Keep the rendezvous
        // anchored to the kerb even if the rider misses the brake prompt.
        const movable = !!other && "vx" in other && !(other.state === "parked" &&
          (other.tag === "turno-luz" || other.tag === "atajo-market"));
        let v = 0;
        if (!movable) v = contact(nx, nz, over, d.z);
        else if (other.tag === "atajo-luz") {
          // She drives a timed line, so don't let the autopilot push or
          // spin the player as it corrects her position on the next frame.
          // A door rub leaves the steering alone. A nose hit costs speed.
          const side = Math.abs(nx * k0 - nz * s0);
          const closing = -(nx * (body.vx - other.speed * Math.sin(other.heading)) +
                            nz * (body.vz - other.speed * Math.cos(other.heading)));
          const into = -(nx * body.vx + nz * body.vz);
          if (into > 0 && closing > 0) {
            v = Math.min(into, closing);
            const j = v * (1 - .42 * side);
            body.vx += nx * j; body.vz += nz * j;
            body.x += nx * over * .45; body.z += nz * over * .45;
          }
        }
        else { // Two bodies that share their momentum along the line of contact.
          const s = Math.sin(other.heading), k = Math.cos(other.heading), m1 = c.kind.length > 6 ? 3.2 : 1.1, m2 = other.kind.length > 6 ? 3.2 : 1, part = m2 / (m1 + m2);
          body.x += nx * over * part; body.z += nz * over * part; other.x -= nx * over * (1 - part); other.z -= nz * over * (1 - part); other.dirty = true;
          const u2 = (other.vx + s * other.speed) * nx + (other.vz + k * other.speed) * nz, rel = u2 - (body.vx * nx + body.vz * nz);
          if (rel > 0) { v = rel; const j = 1.25 * rel; body.vx += nx * j * part; body.vz += nz * j * part; other.vx -= nx * j * (1 - part); other.vz -= nz * j * (1 - part); const lever = (o.x - other.x) * s + (o.z - other.z) * k; other.spinRate += clamp(((-nx * k + nz * s) * j * (1 - part) * lever) / 4, -1.8, 1.8); body.yaw *= 0.8; body.heading = wrap(body.heading + clamp(((nx * k0 - nz * s0) * over * 0.4) / (Math.abs(d.z) > 0.3 ? d.z : 1), -0.03, 0.03)); }
        }
        stuck = 0.2;
        crash(v, px - nx * d.r, pz - nz * d.r, nx, nz, movable && other.state === "parked" ? other : undefined);
        break;
      }
    }
  }
  function ground(c: Car, dt: number) {
    const s = Math.sin(c.heading), k = Math.cos(c.heading), a = c.kind.front, b = c.kind.rear, w = c.kind.width / 2 - 0.15, f = (z: number, x: number) => g.collider.floor(c.x + s * z + k * x, c.z + k * z - s * x, y);
    const fl = f(a, w), fr = f(a, -w), rl = f(b, w), rr = f(b, -w), front = (fl + fr) / 2, rear = (rl + rr) / 2, t = Math.min(1, dt * 16);
    // Keep the reference point on the rendered surface. Only suspension
    // attitude is filtered, so a kerb or streaming swap cannot sink the car.
    const before = y; y = g.collider.floor(c.x, c.z, y); const jolt = Math.abs(front - lift); lift += (front - lift) * Math.min(1, dt * 20);
    if (jolt > 0.05 && Math.abs(body.forward) > 1.5) { const p = Math.min(1, Math.abs(body.forward) / 14); body.pitchRate -= jolt * 7 * p * dt * 60 * 0.4; body.rollRate += (Math.random() - 0.5) * jolt * 5 * p; chase.bump(jolt * p * 1.6); }
    slope += (Math.atan2(rear - front, a - b) - slope) * t; bank += (Math.atan2((fl + rl - fr - rr) / 2, w * 2) - bank) * t; return y - before;
  }
  function effects(c: Car, dt: number, slipAngle: number) {
    const moto = c.kind.spec.motorcycle;
    const s = Math.sin(c.heading), k = Math.cos(c.heading), w = moto ? 0 : c.kind.width / 2 - 0.18, r = body.drift, rear = c.kind.rear, front = c.kind.front;
    // Match the 0.18..0.43 rad carve range in advance(). Drift also
    // includes straight-line brake lock and wheelspin on a hard launch.
    const angle = Math.abs(slipAngle), speed = Math.abs(body.forward);
    const sliding = speed > 3.5 && angle > 0.18;
    const locked = body.braking && input.brake > 0.8 && speed > 14;
    const launch = !stuck && !moto && !input.handbrake && !body.braking && input.throttle > 0.9 && body.forward > 0.2 && body.forward < 5 && c.kind.spec.accel > 9;
    const smoke = r * (1-wetness.value) * (launch ? .42 : sliding ? clamp((angle - 0.18) / 0.25, 0, 1) : 0);
    for (let q = 0; q < 4; q += moto ? 2 : 1) {
      const z = q < 2 ? rear : front, x = q % 2 ? w : -w, px = c.x + k * x + s * z, pz = c.z - s * x + k * z, p = last[q];
      const on = r > 0.18 && (locked || (q < 2 ? sliding || launch : sliding && angle > 0.32));
      if (!on) { last[q] = null; continue; }
      if (!p) { last[q] = { x: px, z: pz }; continue; }
      const dx = px - p.x, dz = pz - p.z, l = Math.hypot(dx, dz);
      if (l > 3) last[q] = null; else if (l > 0.55) { marks[markAt] = { x: (px + p.x) / 2, z: (pz + p.z) / 2, y: c.y + 0.03, l: l + 0.12, h: Math.atan2(dx, dz), w: moto ? .084 : c.kind.width > 2 ? 0.3 : 0.21, a: clamp(r * 0.85, 0.2, 0.7) }; markAt = (markAt + 1) % MARKS; p.x = px; p.z = pz; }
      if (q < 2 && smoke > 0 && Math.random() < smoke * dt * 36) puff(QUAD.SMOKE, px + (Math.random() - 0.5) * 0.4, c.y + 0.2, pz + (Math.random() - 0.5) * 0.4, body.vx * 0.22 + (Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.7, body.vz * 0.22 + (Math.random() - 0.5) * 1.2, 1 + Math.random() * 0.9, 0.9 + r * 0.8, 0.75);
    }
    if (Math.abs(body.forward) < 9 && Math.random() < dt * (input.throttle > 0.4 ? 9 : 2)) { const e = c.kind.exhaust; puff(QUAD.SMOKE, c.x + k * e[0] + s * (e[2] - 0.1), c.y + e[1], c.z - s * e[0] + k * (e[2] - 0.1), -s * 0.9, 0.25, -k * 0.9, 0.8, 0.28, c.kind.spec.accel < 5 ? 0.25 : 0.5); }
  }
  function draw(dt: number) {
    const q = fleet.quads, dark = fleet.night(), f = g.focus;
    for (const m of marks) if (m && Math.abs(m.x - f.x) < 130 && Math.abs(m.z - f.z) < 130) q.add(QUAD.MARK, m.x, m.y, m.z, m.w, m.l, m.h, 0, 0, 0, m.a);
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.age += dt; if (p.age > p.life) { puffs.splice(i, 1); continue; }
      const t = p.age / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === QUAD.SPARK) { p.vy -= 11 * dt; if (p.y < 0.05 && p.vy < 0) p.vy *= -0.4; const e = 6 * (1 - t); q.add(QUAD.SPARK, p.x, p.y, p.z, p.size, p.size * 5, Math.atan2(-p.vx, p.vy + 0.01), e, e * 0.62, e * 0.22, 0); }
      else { p.vx *= 1 - 1.6 * dt; p.vz *= 1 - 1.6 * dt; const a = 0.5 * (1 - t) * Math.min(1, t * 9), l = p.tone * a * (1 - 0.82 * dark); q.add(QUAD.SMOKE, p.x, p.y, p.z, p.size * (1 + t * 2.4), p.size * (1 + t * 2.4), p.spin + t, l, l * 0.98, l * 0.95, a); }
    }
  }

  stock(); stock(); stock(); stock();
  let slow = 0.5;
  return {
    name: "driving",
    update(dt) {
      drive.peakThrottle = 0;
      drive.reversing = false;
      if (cameraBusy()) return cancelGlide();
      clock += dt; limiter -= dt;
      if ((slow -= dt) < 0) { slow = 0.45; stock(); }
      fleet.quads.begin();
      if (g.mode === "drive" && car && leaving > 0 && Math.hypot(body.vx, body.vz) < 2.5) leave();
      if (g.mode === "drive" && car) {
        const c = car, i = g.input, s = c.kind.spec, top = (vehicleOf(c.kind.id)!.topKmh ?? 150) / 3.6;
        const gas = Math.max(i.gas, i.y > 0.05 ? i.y : 0), brake = Math.max(i.brake, i.y < -0.05 ? -i.y : 0);
        // A fresh pedal press ends the grace. A guide lifting off for the
        // player while the pedal stays down should not re-arm an impact.
        const onGas = gas >= .05 || !!taps.gas;
        if (lastBumper && (clock > bumperUntil || onGas && (!gasHeld || taps.freshGas))) lastBumper = undefined;
        gasHeld = onGas;
        const guide = s.motorcycle ? g.bikeGuide : c.kind.id==="taxi_rosa" && g.taxiGuide;
        const radius = clearance(c);
        rest = Math.min(rest + dt, 0.1);
        while (rest >= STEP) {
          rest -= STEP;
          const steer = taps.steering(i.x);
          // A deliberate countersteer should win on this very tick, even if
          // the assisted chapter hasn't had its next display frame yet.
          const override = guide && guide.intent && steer*guide.intent < -.15;
          raw.steer = guide && !override && (guide.corner || Math.abs(steer) < .04) ? guide.steer : steer;
          raw.handbrake = i.handbrake || !!taps.drift;
          raw.throttle = guide && guide.speed <= .01 && Math.abs(steer) < .04 ? 0 : gas || +!!taps.gas;
          raw.brake = brake || +!!taps.brake;
          // A release and second press can land between frames. Restore
          // the neutral tick's reverse state without delaying brake bite.
          if (taps.freshBrake && raw.brake) {
            body.brakeHeld = false;
            body.reverseWait = 0;
          }
          taps.step();
          if (guide && !override && body.forward > 0 && Number.isFinite(guide.speed)) {
            const excess = body.forward - guide.speed;
            raw.throttle *= clamp(.1 - excess * .55, 0, 1);
            if (excess > .3) raw.brake = Math.max(raw.brake, clamp(excess * .28, 0, .86));
          }
          if (drive.stopAtFlag && !drive.step &&
              (raw.throttle || raw.handbrake || raw.brake || Math.abs(steer) > .04 || Math.abs(body.forward) < .4)) {
            drive.stopAtFlag = false;
          }
          if (drive.stopAtFlag) {
            raw.steer = raw.throttle = 0;
            raw.handbrake = Math.abs(body.forward) < .8;
            raw.brake = raw.handbrake ? 0 : 1;
          } else if (leaving > 0) {
            leaving -= STEP;
            raw.throttle = body.forward < 0 ? 1 : 0;
            raw.brake = 1 - raw.throttle;
          }
          filterControls(input, raw, s, Math.abs(body.forward), STEP);
          drive.peakThrottle = Math.max(drive.peakThrottle, input.throttle);
          const turn = limits?.steer(body, body.vx, body.vz, STEP, true);
          if (turn) {
            const cs = Math.cos(turn.yaw) * turn.scale, sn = Math.sin(turn.yaw) * turn.scale;
            const { vx, vz } = body;
            body.vx = vx * cs + vz * sn; body.vz = vz * cs - vx * sn;
            body.heading = wrap(body.heading + turn.yaw);
          }
          advance(body, s, top, input);
          // A brake or handbrake tap can finish before the next draw.
          c.brake += ((body.braking || input.handbrake ? 1 : 0) - c.brake) * BRAKE_LIGHT_RESPONSE;
          drive.reversing ||= body.reversing && body.forward < 0;
          collide(c);
          if (limits?.constrain(body, radius, c)) body.vx = body.vz = body.forward = 0;
          drive.step?.(body);
        }
        stuck = Math.max(0, stuck - dt);
        // Drawn between steps, so the motion stays even at any frame rate.
        c.x = body.x + body.vx * rest; c.z = body.z + body.vz * rest; c.heading = wrap(body.heading - body.yaw * rest);
        limits?.constrain(c, radius, body);
        ground(c, dt); c.y = y; c.speed = body.forward;
        c.pitch = body.pitch + slope; c.roll = body.roll + bank; c.heave = body.heave; c.spin = body.spin % (Math.PI * 2000); c.steer = -body.steer; c.flash += ((drive.siren ? 1 : 0) - c.flash) * ease(12, dt); c.vx = c.vz = 0;
        readEngine(drive, body.forward, body.drift, input, top, s.gears, c.kind.id === "deportivo", dt);
        drive.throttle = input.throttle;
        drive.skid = body.drift > .18 ? body.drift : 0;
        drive.speedKmh = Math.hypot(body.vx, body.vz) * 3.6;
        g.focus.set(c.x, c.y, c.z); g.heading = c.heading; g.speed = Math.hypot(body.vx, body.vz); g.vehicle = c.kind.id; g.action = { kind: "exit", name: nameOf(c) };
        const slipAngle = Math.atan2(body.slip * Math.sign(body.forward), Math.max(1, Math.abs(body.forward)));
        drive.slipAngle = slipAngle;
        effects(c, dt, slipAngle); fov = chase.update(c, dt, slipAngle, clock, drive.framePair);
        const sn = Math.sin(c.heading), cs = Math.cos(c.heading), nose = c.kind.nose - 0.1, h = c.kind.head[0][1] + 0.15, on = fleet.night() * (c.lights > 0.4 ? 1 : 0);
        spot.position.set(c.x + sn * nose, c.y + h + 0.25, c.z + cs * nose); aim.position.set(c.x + sn * (nose + 20) - cs * body.steer * 9, c.y - 0.6 - Math.sin(c.pitch) * 20, c.z + cs * (nose + 20) + sn * body.steer * 9); aim.updateMatrixWorld(); spot.intensity = on * 420;
      } else {
        spot.intensity = 0;
        if (g.mode === "walk") { const c = closest(); g.action = c ? { kind: "enter", name: nameOf(c), vehicleId: c.kind.id } : null; } else g.action = null;
      }
      finishCamera(dt);
      // Parked cars that were hit roll until they stop.
      for (const c of fleet.cars) if (c.state === "parked" && (c.vx || c.vz || c.spinRate)) {
        c.x += c.vx * dt; c.z += c.vz * dt; c.heading += c.spinRate * dt; const k = Math.exp(-3.4 * dt); c.vx *= k; c.vz *= k; c.spinRate *= Math.exp(-4 * dt); c.dirty = true;
        hit.x = c.x; hit.z = c.z; if (g.collider.resolve(hit, c.kind.width / 2, c.y)) { c.x = hit.x; c.z = hit.z; c.vx *= 0.5; c.vz *= 0.5; } c.y = g.collider.floor(c.x, c.z, c.y);
        if (Math.hypot(c.vx, c.vz) < 0.05) c.vx = c.vz = c.spinRate = 0;
      }
      draw(dt);
      wake.update(dt, car, car ? drive.slipAngle : 0);
      if (!fleet.traffic) { fleet.commit(dt); fleet.quads.end(); }
    },
  };
}
