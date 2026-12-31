import type { Game } from "../core/types";
import { clamp, wrap } from "../drive/body";
import { Car, fleetFor, type Fleet } from "../drive/fleet";
import type { Pose } from "../drive/place";
import { trafficReservations } from "../drive/traffic";
import { DROP_OFF, MOTO_START, PULL_OUT, TURN_POINTS } from "./route";

type Stage = "waiting" | "moving" | "parked";
export interface Encounter {
  readonly status: Stage;
  readonly signaling:boolean;
  readonly speed:number;
  answer(): void;
  locate(): Readonly<Pose>;
  update(dt: number): void;
  recover(leg: number, parked: boolean): void;
  beginPortrait(): void;
  linger(): void;
  dispose(): void;
}

/** Ease off behind Luz before she has finished pulling in. Leave the
 * final squeeze of the brake to the rider. Speeds are metres/second. */
export function approachSpeed(speed: number, status: Encounter["status"], d: number, leg: number, remaining: number, onRoute: boolean) {
  const close = status === "parked";
  const cap = close ? Math.sqrt(6 + 10 * Math.max(0, d-13)) :
    status === "moving" && leg === 3 ? Math.max(3, 6.25 + (d-8)*1.45) : Infinity;
  const approach = onRoute && leg === 3 && !close ? Math.sqrt(5 + 15 * Math.max(0, remaining-10)) : Infinity;
  return Math.min(speed, cap, approach);
}

// The westbound carriageway is nearly straight. A single tangent stays
// within 45 cm of its centreline across all five edges. Ease away from
// each kerb and use the derivative of that curve to steer the front axle.
const X = DROP_OFF.x - PULL_OUT.x, Z = DROP_OFF.z - PULL_OUT.z;
const length = Math.hypot(X, Z), dx = X / length, dz = Z / length;
const heading = Math.atan2(dx, dz), corner = TURN_POINTS[2];
const along = (x: number, z: number) => (x-PULL_OUT.x)*dx + (z-PULL_OUT.z)*dz;
const side = (x: number, z: number) => (z-PULL_OUT.z)*dx - (x-PULL_OUT.x)*dz;
function position(s: number, p: Pose) {
  const run = s < length / 2 ? 12 : 18;
  const t = Math.min(1, Math.min(s, length-s) / run);
  const shift = .74 * t*t * (3 - 2*t);
  p.x = PULL_OUT.x + dx*s + dz*shift;
  p.z = PULL_OUT.z + dz*s - dx*shift;
  p.heading = heading + Math.atan(.74 * 6*t*(1-t) / run) * (s < length / 2 ? 1 : -1);
}

// Use the existing detour mechanism to leave room for both left turns,
// then give Luz the outside lane. Ordinary drivers keep moving alongside.
type Point = Pick<Pose, "x" | "z">;
const lanes: Point[] = [6, 76, 196, 269.5, 291].map(s => {
  const p = { ...PULL_OUT };
  position(s, p);
  return p;
});
function leaveInsideLane(a: Point, b: Point, samples: number[]) {
  const x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z);
  for (const s of samples) lanes.push({
    x: a.x + (x*s + z*1.5)/l, z: a.z + (z*s - x*1.5)/l,
  });
}
// One interior sample per block, away from intersecting road edges.
leaveInsideLane(TURN_POINTS[0], TURN_POINTS[1], [60, 178]);
leaveInsideLane(TURN_POINTS[1], TURN_POINTS[2], [54, 120, 157, 201, 235, 268]);
const aimX = Math.sin(MOTO_START.heading), aimZ = Math.cos(MOTO_START.heading);
function giveWay(g: Game, x: number, z: number, from: string | undefined, to: string | undefined) {
  const rider = g.focus;
  // Querétaro crosses the launch lane just 10 m ahead. Hold its
  // approach even if a new rider takes a minute to find the throttle.
  // Release the queued cars as soon as the bike clears the crossing.
  if (rider.x > 887 && rider.x < 929 && rider.z > 1211 && rider.z < 1344) {
    if (Math.abs(x - 920) < 4 && Math.abs(z - 1317) < 4) return rider.z > 1304;
    if (Math.abs(x - 911) < 4 && Math.abs(z - 1221) < 4) return true;
  }
  // Make room for Luz to emerge from the side street in clear view.
  if (Math.abs(x - corner.x) < 5 && Math.abs(z - corner.z) < 5) {
    const south = rider.z - corner.z;
    return south > -10 && south < 124 && Math.abs(rider.x - corner.x - .24*south) < 18;
  }
  // At ordinary crossings give the bike a short lead on intersecting
  // traffic. Through cars on the neighbouring lane continue unhindered.
  const reach = clamp(g.speed*4, 28, 116);
  if (x > 990 && x < 1150 && Math.abs(z - 1173 - .205*(1146-x)) < 10) {
    return (from !== "Calle Zacatecas" || to !== from) && x-rider.x > -8 && x-rider.x < reach
      && Math.abs(rider.z - 1173 - .205*(1146-rider.x)) < 11;
  }
  if (z > 910 && z < 1110 && Math.abs(x - corner.x - .24*(z-corner.z)) < 10) {
    return (from !== "Calle Mérida" || to !== from) && rider.z-z > -8 && rider.z-z < reach
      && Math.abs(rider.x - corner.x - .24*(rider.z-corner.z)) < 11;
  }
  if (x > 810 && x < 1000 && Math.abs(side(x, z)) < 7) {
    // Let both the Vocho and the bike through Córdoba and Orizaba.
    return (from !== "Avenida Álvaro Obregón" || to !== from) && rider.x-x > -10 && rider.x-x < reach + 22
      && Math.abs(side(rider.x, rider.z)) < 12;
  }
  return false;
}
function occupied(x: number, z: number, parked: boolean) {
  const a = x - MOTO_START.x, b = z - MOTO_START.z;
  const forward = a*aimX + b*aimZ, right = b*aimX - a*aimZ;
  // Keep the stall and the bike visible across the two kerbside spaces.
  if (parked && forward > -5 && forward < 4 && right > 0 && right < 3.4) return true;
  // Leave enough space to hold W to the first bend. Retain the cars on
  // the opposite side of the median and those well outside the line.
  if (forward > -9 && forward < 98 && Math.abs(right) < (parked ? 2.05 : 3.4)) return true;
  if (parked) return false;
  const south = z - corner.z;
  // The last few metres of Mérida are the rider's first view of Luz.
  if (south > -8 && south < 64 && Math.abs(x - corner.x - .24*south) < 3.8) return true;
  const s = along(x, z);
  return s > -10 && s < length+8 && Math.abs(side(x, z)) < 2.3;
}

function pruneDiscs(g: Game, fleet: Fleet) {
  const discs = g.collider.dynamic;
  for (let i = discs.length - 1; i >= 0; --i) {
    const c = discs[i].owner;
    if (c instanceof Car && !fleet.cars.has(c)) discs.splice(i, 1);
  }
}

export function createEncounter(g: Game, fleet = fleetFor(g)): Encounter | null {
  if (!fleet || fleet.pilot || trafficReservations.has(fleet)) return null;
  const car = fleet.add("vocho", "ai", ["#ff7016", .27]);
  if (!car) return null;
  clearApproach(g, fleet, car);
  return stage(g, fleet, car);
}

// Run only during a launch or a cut to a checkpoint. A previously clear
// crossing may have filled with cars while the rider was off course.
function clearApproach(g: Game, fleet: Fleet, car: Car) {
  // A new reservation lets the first traffic tick reconcile any routes
  // committed during the title or before a checkpoint recovery.
  trafficReservations.set(fleet, {
    vehicle: car, atCut: true, lanes, occupied,
    giveWay: (x, z, from, to) => giveWay(g, x, z, from, to),
  });
  for (const c of fleet.cars) {
    if (c === car || c.own || c.ghost || c.tag === "post") continue;
    if (occupied(c.x, c.z, c.state === "parked")) fleet.traffic?.clear(c.x, c.z, .05);
  }
  pruneDiscs(g, fleet);
}

function stage(g: Game, fleet: Fleet, car: Car): Encounter {
  car.tag = "turno-luz";
  car.lights = car.brake = car.left = car.right = 1;
  car.dusk = -1;
  position(0, car);
  const pose = { ...PULL_OUT }, next = { ...pose }, hit = { x: 0, z: 0 };
  // The portrait lens stands in the passing lane. Cover both cameras and
  // the widest landscape crop. Extend along the lane so a bus never pops
  // into view halfway through the photo. Keep far-side traffic alive.
  function crossesShot(other: Car) {
    if (other === car) return false;
    const x = other.x - car.x, z = other.z - car.z;
    const lateral = z * dx - x * dz;
    return lateral > -10 && lateral < 1.5 && Math.abs(x * dx + z * dz) < 19;
  }
  function endPortrait() {
    if (fleet.omitFromShot === crossesShot) fleet.omitFromShot = undefined;
  }
  let s = 0, status: Stage = "waiting", blocked = 0, disposed = false, greeting = 0;

  function approach() {
    const p = g.focus, south = p.z - corner.z;
    // The 13 m pull-out takes 2.5 s. Account for approach speed so the
    // car crosses the sightline before the rider enters the junction.
    const arriving = south > -8 && south < clamp(12 + 2.2*g.speed, 30, 82)
      && Math.abs(p.x - corner.x - .24*south) < 13;
    // A missed turn may bring the player directly to the gallery from
    // another street. They never need to backtrack to a trigger circle.
    const progress = along(p.x, p.z);
    const shortcut = progress > 10 && progress < length + 55
      && Math.abs(side(p.x, p.z)) < (progress > 80 ? 90 : 17);
    return arriving || shortcut;
  }

  function clear(p: Pose) {
    const x = Math.sin(p.heading), z = Math.cos(p.heading);
    for (const disc of car.kind.discs) {
      hit.x = p.x + x * disc.z;
      hit.z = p.z + z * disc.z;
      if (g.collider.resolve(hit, disc.r, car.y, .45)) return false;
      for (const other of fleet.cars) {
        if (other === car || Math.abs(hit.x-other.x) > 12 || Math.abs(hit.z-other.z) > 12) continue;
        if (other.reach(hit.x, hit.z) < disc.r + .06) return false;
      }
      for (const w of g.walkers ?? []) {
        if (w.on && Math.abs(w.x-hit.x) < 2 && Math.hypot(w.x-hit.x, w.z-hit.z) < disc.r+.54) return false;
      }
      if (g.mode === "walk" && Math.hypot(g.focus.x-hit.x, g.focus.z-hit.z) < disc.r+.45) return false;
    }
    return true;
  }

  function move(dt: number) {
    if (disposed || g.paused || g.photo || dt <= 0 || car.state !== "ai") return;
    if (status === "waiting" && approach()) status = "moving";
    const rider = g.focus;
    const left = length - s, speed = car.speed;
    if (status === "moving") {
      // Give a cautious rider a chance to catch the car, while keeping
      // it moving towards the same fixed meeting point on long detours.
      const lead = s - along(rider.x, rider.z) + clamp(Math.abs(side(rider.x, rider.z))-6, 0, 26);
      const following = Math.max(0, g.speed * Math.cos(g.heading-heading));
      // A short pull out of the junction, then one visible run for the
      // gap across Orizaba. The rider can hang back without losing her.
      const clearStreet = clamp(Math.min((s-58)/45, (length-s-44)/42), 0, 1);
      const pace = 15.5 + 8*clearStreet;
      const cruise = s < 15 ? 9 : clamp(pace + (20-lead)*.74 + (following-pace)*.54, 6, 25.3);
      const goal = Math.min(cruise, Math.sqrt(12.8*left));
      let v = Math.max(0, speed + clamp(goal-speed, -8*dt, (s < 15 ? 4.2 : 7.2)*dt));
      const ds = Math.min(left, (speed + v)*.5*dt);
      position(s+ds, next);
      if (clear(next)) {
        s += ds;
        blocked = 0;
        const yaw = wrap(next.heading-car.heading);
        car.steer += (clamp(yaw*car.kind.spec.wheelbase / Math.max(ds, .01), -.45, .45)-car.steer)*Math.min(1, dt*9);
        Object.assign(car, next);
        car.spin += ds / car.kind.radius;
      } else {
        blocked += dt;
        v = 0;
      }
      // If the player parks across the route or traffic has stopped,
      // the handoff can happen at the car. Never jump through a blocker.
      if (s >= length-.001 || blocked > 5) {
        status = "parked";
        // Parked cabin glass should no longer show a driver. Publish
        // the stop once so both lamps keep blinking in the photo.
        car.state = "parked";
        car.dirty = true;
        car.steer = 0;
        v = 0;
      }
      car.speed = v;
      car.brake += ((v < speed - dt*.3 || v < .3 ? 1 : 0)-car.brake)*Math.min(1, dt*14);
      greeting = Math.max(0,greeting - dt);
      const wave = greeting > 0 && left > 50;
      car.left = status === "parked" || s < 12 || wave ? 1 : 0;
      car.right = status === "parked" || left < 45 || wave ? 1 : 0;
    }
    car.vx = car.vz = car.spinRate = 0;
    if (status === "parked") car.pitch = car.brake = 0;
    else car.pitch += (clamp((speed - car.speed) / dt, -5, 7)*car.kind.spec.suspension.pitch - car.pitch)*Math.min(1, dt*8);
    car.y = g.collider.floor(car.x, car.z, car.y+.15);
  }
  fleet.pilot = move;
  return {
    get status() { return status; },
    get signaling() { return status==="moving" && car.right>0 && !car.left; },
    answer() {
      if (disposed || status !== "moving" || length - s <= 50) return;
      greeting = 1.45;
      g.playNpcHorn?.(Math.hypot(car.x-g.focus.x,car.z-g.focus.z), 1.16, car.x, car.z, true);
    },
    get speed() { return car.speed; },
    locate() {
      pose.x = car.x; pose.z = car.z; pose.heading = car.heading;
      return pose;
    },
    update(dt) {
      // Traffic invokes the pilot *before* publishing contacts and the
      // fleet draw. Support a city with that optional system disabled.
      if (!fleet.traffic) move(dt);
    },
    recover(leg, parked) {
      if (disposed) return;
      greeting = 0;
      clearApproach(g, fleet, car);
      if ((!parked && leg !== 3) || status === "parked") return;
      // Resume in convoy with Luz visible beyond the handlebars. If she
      // had already pulled in, preserve the stop on a page reload.
      s = parked ? length : clamp(along(g.focus.x, g.focus.z) + 18, 18, length);
      position(s, car);
      status = s === length ? "parked" : "moving";
      car.state = status === "parked" ? "parked" : "ai";
      car.speed = car.vx = car.vz = car.spinRate = blocked = 0;
      car.y = g.collider.floor(car.x, car.z, .15);
      car.dirty = true;
    },
    beginPortrait() { if (!disposed) fleet.omitFromShot = crossesShot; },
    linger() {
      endPortrait();
      if (disposed || status !== "parked") return;
      // Free the pilot and all the junctions. Keep a single kerbside
      // reservation until the game is far enough away to retire the car.
      if (fleet.pilot === move) fleet.pilot = undefined;
      car.left = car.right = 0;
      car.dirty = true;
      trafficReservations.set(fleet, { vehicle: car, lanes: [car], occupied: () => false, giveWay: () => false });
    },
    dispose() {
      endPortrait();
      if (disposed) return;
      disposed = true;
      if (fleet.pilot === move) fleet.pilot = undefined;
      trafficReservations.delete(fleet);
      car.tag = "";
      if (car.state !== "player") fleet.remove(car);
      pruneDiscs(g, fleet);
    },
  };
}
