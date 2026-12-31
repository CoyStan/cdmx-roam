import type { Game } from "../../core/types";
import { fleetFor, Car, type Fleet } from "../../drive/fleet";
import { course, type Pose } from "./course";
import { sprint } from "./rides";

const clamp = (x: number, m: number) => Math.max(-m, Math.min(m, x));
const pose = (): Pose => ({ x: 0, z: 0, heading: 0 });

export function createLuz(g: Game, blocked: () => boolean) {
  const fleet = fleetFor(g);
  if (!fleet || fleet.pilot) return;
  const car = fleet.add("vocho", "ai", ["#ff7519", .32]);
  if (!car) return;
  // A grid reset or garage swap can retire a car after traffic has
  // published its discs. Drop these before the first driving tick.
  pruneContacts(g, fleet);
  return drive(g, fleet, car, blocked);
}

function pruneContacts(g: Game, fleet: Fleet) {
  const discs = g.collider.dynamic;
  for (let i = discs.length - 1; i >= 0; i--) {
    const owner = discs[i].owner;
    if (owner instanceof Car && !fleet.cars.has(owner)) discs.splice(i, 1);
  }
}

function drive(g: Game, fleet: Fleet, car: Car, blocked: () => boolean) {
  car.tag = "luz";
  car.lights = car.brake = 1;
  car.dusk = -1;
  let road = course(false), s = 3.6, lane = -1.65, target = -1.5;
  let running = false, finished = false, won = false, locked = false, detour = false;
  let think = 0, following = 30, hold = 0, lead = -s;
  const next = pose(), look = pose(), probe = pose(), hit = { x: 0, z: 0 };
  const bodyGap = .08, parkedGap = car.kind.discs[0].r + bodyGap + .12;
  const end = sprint.stops[sprint.stops.length - 1];
  const toLine = (p: { x: number; z: number }) => Math.hypot(p.x-end.x, p.z-end.z) - 26;
  road.at(s, lane, car);
  let lastPlayer = toLine(g.focus), lastLuz = toLine(car);
  car.y = g.collider.floor(car.x, car.z, .2);

  // Reject a move before committing it. Test the same body discs as the
  // player against buildings and the oriented boxes of the whole fleet.
  function free(p: Pose, straight = false) {
    const dx = Math.sin(p.heading), dz = Math.cos(p.heading);
    // On an unchanged straight, the rear discs retrace the path
    // cleared by the nose. Recheck the whole body on bends or a merge.
    for (const d of car.kind.discs) {
      hit.x = p.x + dx*d.z;
      hit.z = p.z + dz*d.z;
      if (g.collider.resolve(hit, d.r, car.y, .45)) return false;
      if (straight) break;
    }
    for (const other of fleet.cars) {
      if (other === car || Math.abs(other.x-p.x) > 15 || Math.abs(other.z-p.z) > 15) continue;
      for (const d of car.kind.discs) {
        if (other.reach(p.x+dx*d.z, p.z+dz*d.z) < d.r + bodyGap) return false;
      }
    }
    for (const w of g.walkers ?? []) {
      if (!w.on || Math.abs(w.x-p.x) > 4 || Math.abs(w.z-p.z) > 4) continue;
      for (const d of car.kind.discs) {
        if (Math.hypot(w.x-p.x-dx*d.z, w.z-p.z-dz*d.z) < d.r+.55) return false;
      }
    }
    return true;
  }

  // Anticipate a slower car and leave room to merge, including behind
  // the back bumper. A closing player has priority in the passing lane.
  function room(offset: number) {
    const dx = Math.sin(look.heading), dz = Math.cos(look.heading);
    let speed = 30;
    // Stopping distance plus one planning tick and a bonnet of clearance.
    // Only expand the search on Reforma when our braking point moves out.
    const sight = Math.max(48,car.speed*car.speed/(2*8.8) + 11);
    for (const other of fleet.cars) {
      const x = other.x-look.x, z = other.z-look.z;
      if (other === car || Math.abs(x)>sight+7 || Math.abs(z)>sight+7) continue;
      const along = x*dx + z*dz, side = z*dx - x*dz - offset;
      const angle = other.heading - look.heading;
      const length = other.kind.length/2;
      const v = other.speed*Math.cos(angle);
      const skew = Math.sin(angle), lateral = -other.speed*skew;
      const margin = length + 2.7;
      if (along < -margin - Math.max(0, v-car.speed) || along > sight) continue;
      const t = Math.min(1.2, Math.max(0, along / Math.max(1, car.speed-v)));
      if (Math.abs(side+lateral*t) > 1.12 + other.kind.width/2 + Math.abs(skew)*length &&
          Math.abs(side) > 1.15 + other.kind.width/2) continue;
      // A stationary car parallel to the kerb won't drift into our lane.
      // Keep 12 cm beyond the body check at its widest corner. An angled
      // nose or a parked car still rolling from a bump needs the full gap.
      if (other.state === "parked" && !other.speed && !other.vx && !other.vz && !other.spinRate &&
          Math.abs(skew) < .05 && Math.abs(side) > parkedGap + other.kind.width/2 +
          Math.abs(skew)*Math.max(other.kind.nose,-other.kind.tail)) continue;
      if (along < 0 && offset === target) continue;
      const space = along - margin;
      if (space <= 0) return 0;
      speed = Math.min(speed, Math.sqrt(Math.max(0,v)**2 + 13*Math.max(0, space - car.speed*.45)));
    }
    // Check the proposed lane against the streamed city, too. Slow
    // early enough to go around a kerb, pole or parked car on a bend.
    for (let ahead = 5; ahead < 26 && ahead < car.speed*1.4+10; ahead += 5) {
      road.at(s+ahead, offset, probe);
      if (g.collider.resolve(probe, car.kind.width/2+.1, car.y, .45)) {
        return Math.min(speed, Math.sqrt(13*(ahead-5)));
      }
    }
    return speed;
  }
  fleet.pilot = dt => {
    if (!running || blocked() || dt <= 0 || car.state !== "ai") return;
    const player = road.project(g.focus);
    const limit = road.at(s, 0, look);
    // A clear straight takes the same time whichever car is in front.
    // Traffic, including a jam out of sight, still costs Luz real time.
    // Both routes have cleared the narrow streets at the first long
    // straight along the Alameda. Allow the Vocho to use its legs here.
    // Course braking distances still govern the roundabouts and finish.
    const cruise = look.x < 2840 ? 30 : 25.5;
    hold -= dt;
    const plan = (think -= dt) <= 0;
    if (plan) {
      think = .12;
      // Reforma has four lanes on the straights. Leave the outer
      // passing lane before the next roundabout.
      const x = look.x;
      const wide = x < 1870 && x > 1450 || x < 1280 && x > 1010 ||
        x < 840 && x > 515 || x < 340 && x > 165;
      if (!wide && Math.abs(target) > 2) target = Math.sign(target)*1.5;
      // Belisario pinches to a car width. Take the outside
      // of the left turns, then pass the Congreso steps on the right and
      // set up the turn back onto Tacuba. Never jump the intervening lane.
      // The Congreso steps occupy the left lane across metres 1167–1170.
      // Merge early, even during a pass. At racing speed the normal 5 m
      // samples can straddle the whole obstruction and miss it.
      const singleFile = detour && s >= 1110 && s < 1175;
      if (singleFile) hold = 0;
      if (detour && hold <= 0) {
        if (s > 520 && s < 583 || s > 755 && s < 787 || s > 951 && s < 1175) target = 1.5;
        if (s > 650 && s <= 755) target = -.4;
        if (s >= 1175 && s < 1285) target = -1.5;
      }
      following = room(target);
      if (s > 40 && !singleFile && hold <= 0 && following < Math.min(cruise, limit) - 1.5) {
        let other = Math.abs(target) > 2 ? target/3 : -target, available = room(other);
        if (wide && Math.abs(target) < 2) {
          const outside = target*3, open = room(outside);
          if (open > available) { other = outside; available = open; }
        }
        if (available > following + 3) {
          target = other;
          hold = 1.75;
          following = available;
        }
      }
    }
    const v = car.speed, aim = Math.min(limit, cruise, following);
    let speed = Math.max(0, v + Math.max(-8.8*dt, Math.min(5.3*dt, aim-v)));
    const side = clamp(target-lane, Math.min(2.7, speed*.22)*dt);
    const travel = Math.min(road.end-s, (v+speed)*.5*dt);
    road.at(s+travel, lane+side, next);
    const yaw = Math.atan2(Math.sin(next.heading-car.heading),Math.cos(next.heading-car.heading));
    next.heading = car.heading + clamp(yaw - Math.atan2(side, Math.max(.01,travel)), dt*1.35);
    if (travel > 0 && free(next, !side && Math.abs(yaw) < .0001 && !car.vx && !car.vz)) {
      s += travel;
      lane += side;
      Object.assign(car,next);
      car.y = g.collider.floor(car.x, car.z, car.y+.15);
      car.spin += travel/car.kind.radius;
    } else speed = 0;
    car.steer += (clamp(yaw,.52)-car.steer)*Math.min(1,dt*7);
    car.speed = speed;
    car.vx = car.vz = car.spinRate = 0;
    car.brake += ((speed < v-.6*dt || speed < .2 ? 1 : 0)-car.brake)*Math.min(1,dt*12);
    car.left = lane-target > .4 ? 1 : 0;
    car.right = target-lane > .4 ? 1 : 0;
    if (Math.max(s,player) >= 195) locked = true;
    lead = player-s;
    const a = toLine(g.focus), b = toLine(car);
    if (!finished && b <= 0) {
      finished = true;
      won = a > 0 || lastLuz/(lastLuz-b) < lastPlayer/(lastPlayer-a);
    }
    lastPlayer = a;
    lastLuz = b;
  };
  return {
    car,
    launch() { running = true; },
    get locked() { return locked; },
    get lead() { return lead; },
    get finished() { return finished; },
    get won() { return won; },
    choose(alternate: boolean) {
      if (!locked) {
        detour = alternate;
        road = course(alternate);
      }
    },
    dispose() {
      fleet.pilot = undefined;
      if (car.state === "player") return;
      fleet.remove(car);
      pruneContacts(g, fleet);
    },
  };
}
