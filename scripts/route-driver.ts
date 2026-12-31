// Offline fixture for repeatable collision and trip tests, never imported
// from src. Returns the intentions of the test rider, applied by the test
// harness through the same three input axes as an ordinary gamepad.
import type { NavigationSnapshot, Point, RoadRoute } from "../src/core/navigation.ts";
import type { Graph } from "../src/core/types.ts";
import { clamp } from "../src/drive/body.ts";
import { vehicleOf } from "../src/drive/catalog.ts";
import type { Car } from "../src/drive/fleet.ts";
import type { Driver } from "../src/drive/traffic.ts";
import { laneOffset } from "../src/drive/place.ts";

const CRUISE = 16.5;
const GRIP = 1.4 * 9.81; // Lateral limit of the delivery bike in drive/body.
const cab = vehicleOf("taxi_rosa")!;
type Roads = Pick<Graph, "nearest">;
type Mark = { x: number; z: number; speed2: number; alternate: number };
const single = { offset: 0, alternate: 0 };

// The navigator supplies directed road centrelines. Two-way streets need a
// lane on our side of the divider. On one-way streets keep clear of the kerb.
function offset(graph: Roads | undefined, a: Point, b: Point) {
  const hit = graph?.nearest((a.x+b.x)/2, (a.z+b.z)/2, .5, e => e.cls <= 5);
  if (!hit) return single;
  const edge = hit.edge;
  const dir = (b.x-a.x)*hit.dx + (b.z-a.z)*hit.dz > 0 ? 1 : -1;
  const lanes = dir > 0 ? edge.fwd : edge.back;
  if (!lanes) return single;
  const lane = edge.fwd && edge.back ? 0 : Math.floor(lanes/2);
  const alternate = lane > 0 ? -edge.lane : lanes > 1 ? edge.lane : 0;
  return { offset: laneOffset(edge, dir, lane) * dir, alternate };
}

// Build once per immutable GPS route. Uniform two-metre samples let the bike
// look across a series of short links instead of chasing each graph vertex.
function plan(route: RoadRoute, graph: Roads | undefined, taxi: boolean) {
  const { points, distanceM } = route;
  const n = Math.ceil(distanceM/2), step = distanceM/n;
  const raw: { x: number; z: number; offset: number; alternate: number }[] = [];
  const path: Mark[] = [];
  let leg = -1, lane = single;
  for (let i = 0; i <= n; i++) {
    const d = i*step;
    if (leg < 0 || d > points[leg+1].distanceM) {
      do { leg++; } while (leg+2 < points.length && d > points[leg+1].distanceM);
      lane = offset(graph, points[leg], points[leg+1]);
    }
    const a = points[leg], b = points[leg+1];
    const t = clamp((d-a.distanceM) / (b.distanceM-a.distanceM || 1), 0, 1);
    raw.push({ x: a.x+(b.x-a.x)*t, z: a.z+(b.z-a.z)*t, offset: lane.offset, alternate: lane.alternate });
  }
  // Round corners before applying the lane offset. Otherwise the inside
  // lane can double back for a metre or two at a right-angle turn.
  for (let i = 0; i <= n; i++) {
    const a = raw[Math.max(0,i-2)], b = raw[Math.max(0,i-1)], c = raw[i];
    const d = raw[Math.min(n,i+1)], e = raw[Math.min(n,i+2)];
    const dx = e.x-a.x, dz = e.z-a.z;
    const side = (a.offset+2*b.offset+3*c.offset+2*d.offset+e.offset) / (9*(Math.hypot(dx,dz) || 1));
    path.push({
      x: (a.x+2*b.x+3*c.x+2*d.x+e.x)/9 - dz*side,
      z: (a.z+2*b.z+3*c.z+2*d.z+e.z)/9 + dx*side,
      speed2: CRUISE*CRUISE, alternate: c.alternate,
    });
  }
  // Curvature limits through the apex, then an acceleration and a braking
  // pass. Interpolating squared speed gives a smooth ramp in metres.
  for (let i = 1; i < n; i++) {
    const a = path[Math.max(0,i-2)], b = path[i], c = path[Math.min(n,i+2)];
    const dx = b.x-a.x, dz = b.z-a.z, ex = c.x-b.x, ez = c.z-b.z;
    const bend = Math.abs(Math.atan2(dx*ez-dz*ex, dx*ex+dz*ez));
    if (bend < .14) continue;
    // The taxi's longer wheelbase needs room around parked cars. With a
    // 4 m curvature sample, cap lateral acceleration and yaw rate (.75 rad/s).
    const limit = taxi ? Math.max(3.4**2, Math.min(22/bend, (3/bend)**2)) : Math.max(6.1**2, 38/bend);
    for (let j = Math.max(i-5,0); j <= Math.min(i+3,n); j++) path[j].speed2 = Math.min(path[j].speed2, limit);
  }
  // Approach the last street at a manageable speed. Leave the final stop
  // to the player, including a reaction window before the taxi's pickup.
  path[n].speed2 = taxi ? 3**2 : 6**2;
  if (taxi) for (let i = n-1; i >= Math.max(0,n-7); i--) path[i].speed2 = Math.min(path[i].speed2, 5**2);
  for (let i = n-1; i >= 0; i--) path[i].speed2 = Math.min(path[i].speed2, path[i+1].speed2 + 10*step);
  for (let i = 1; i <= n; i++) path[i].speed2 = Math.min(path[i].speed2, path[i-1].speed2 + 8*step);
  return { path, step, n };
}

type Neighbour = {
  along: number; side: number; front: number; width: number;
  speed: number; across: number; facing: number;
};

// Follow the lane, not the car's heading. A leader can turn out of our path,
// and a car coming from the side can occupy it before the bike gets there.
function watchTraffic(taxi: boolean) {
  const nose = taxi ? cab.spec.length/2 : 1.1;
  const margin = taxi ? cab.spec.width/2+.29 : .66;
  const near: Neighbour[] = [];
  const ahead = { x:0,z:0,dx:0,dz:0 };
  let count = 0, from = 0, to = 0, start = 0, length = 1;
  function shift(s: number) {
    const u = clamp((s-start)/length, 0, 1);
    return from + (to-from)*u*u*(3-2*u);
  }
  function reset() { from = to = 0; }
  function clear(lane: number, reach: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const c = near[i];
      if (c.along-c.front > reach || c.along+c.front < -7 - Math.max(0,c.speed-speed)*1.6) continue;
      if (Math.abs(c.side-lane) < c.width+1 || Math.abs(c.side+c.across*1.5-lane) < c.width+1) return false;
    }
    return true;
  }
  function limit(cars: Iterable<Car>, path: Mark[], step: number, at: number,
    x: number, z: number, speed: number, target: number) {
    const index = Math.floor(at), s = at*step;
    count = 0;
    for (const car of cars) {
      if (car.state === "player" || car.stored || car.ghost || (x-car.x)**2+(z-car.z)**2 > 49*49) continue;
      const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      const centre = (car.kind.nose+car.kind.tail)*.5;
      const cx = car.x+centre*fx, cz = car.z+centre*fz;
      // Use the closest point on the local arc rather than projecting down
      // an infinite straight line through the buildings at a corner.
      let best = 22*22, j = -1;
      for (let i = Math.max(0,index-12); i <= Math.min(path.length-2,index+22); i++) {
        const d = (path[i].x-cx)**2+(path[i].z-cz)**2;
        if (d < best) { best = d; j = i; }
      }
      if (j < 0) continue;
      const a = path[j], b = path[j+1], dx = b.x-a.x, dz = b.z-a.z;
      const inv = 1/(Math.sqrt(dx*dx+dz*dz) || 1);
      const facing = (dx*fx+dz*fz)*inv, across = (dx*fz-dz*fx)*inv;
      const c = near[count] ??= { along:0, side:0, front:0, width:0, speed:0, across:0, facing:0 };
      count++;
      c.along = (j-at)*step + ((cx-a.x)*dx+(cz-a.z)*dz)*inv;
      c.side = ((cz-a.z)*dx-(cx-a.x)*dz)*inv;
      c.front = (Math.abs(facing)*car.kind.length + Math.abs(across)*car.kind.width)/2;
      c.width = (Math.abs(across)*car.kind.length + Math.abs(facing)*car.kind.width)/2;
      // A neighbouring cab can merge across our lane on a compound
      // junction before its body starts turning. Read the committed
      // axle path, never the next speculative turn or a parked car.
      const d = car.ai as Driver | undefined;
      if (taxi && facing > .86 && c.along > 0 && c.along < 32 && Math.abs(c.side) < 5.5 &&
          car.speed > .8 && d?.path?.[0]?.shape && d.holds.some(h => h.entry === null)) {
        let left = car.speed * 1.65;
        for (let k = 0; k < d.path.length && left > 0; k++) {
          const piece = d.path[k], start = k === 0 ? d.s : 0;
          if (k && piece.edge && piece.len > 8) break;
          if (!piece.edge && !d.holds.some(h => h.shapes.includes(piece.shape!))) break;
          const travel = Math.min(left,piece.len-start);
          piece.at(start+travel,ahead);
          const aheadSide = ((ahead.z-a.z)*dx-(ahead.x-a.x)*dz)*inv;
          const encroachment = Math.max(0, Math.abs(c.side) - Math.sign(c.side)*aheadSide);
          c.width = Math.max(c.width, car.kind.width*.5 + encroachment);
          left -= travel;
        }
      }
      c.speed = car.speed*facing;
      c.across = car.speed*across;
      c.facing = facing;
    }

    // A delivery can start in the lane beside the GPS line. Wait at the
    // kerb for a moving car on our shoulder instead of cutting into its door.
    if (speed < 1.6 && !from && !to && count) {
      const a = path[index], b = path[Math.min(path.length-1,index+1)];
      const dx = b.x-a.x, dz = b.z-a.z;
      const lateral = ((z-a.z)*dx-(x-a.x)*dz)/(Math.hypot(dx,dz) || 1);
      if (Math.abs(lateral) > 1.65) {
        for (let i = 0; i < count; i++) {
          const c = near[i];
          if (c.speed > .5 && c.facing > .8 && Math.abs(c.side) < c.width+(taxi ? margin : .65) &&
            c.along+c.front > -c.speed*1.1 && c.along-c.front < 4) return 0;
        }
      }
    }

    // Only cross a lane marking when there's a second forward lane, a gap
    // behind us, and enough straight road to finish both lane changes.
    const lane = path[index].alternate;
    if (from !== to && s >= start+length) from = to;
    if (from === to && (to || (lane && count))) {
      let runway = 0;
      for (let i = index; i < path.length && runway < 64; i++) {
        if (Math.abs(path[i].alternate-(to || lane)) > .4 || path[i].speed2 < 11**2) break;
        runway += step;
      }
      if (to) {
        if (clear(0, runway < 32 ? 15 : 32, speed)) {
          to = 0; start = s; length = 22;
        } else if (runway < 25) {
          // Don't merge across a car. Let it go by and take the gap behind.
          target = Math.min(target, Math.sqrt(10*Math.max(0,runway-5)));
        }
      } else if (runway >= 58 && clear(lane, 43, speed)) {
        for (let i = 0; i < count; i++) {
          const c = near[i], gap = c.along-c.front-nose;
          if (gap < 13+speed*.65 || gap > 39 || Math.abs(c.side) > c.width+(taxi ? margin : .5) ||
              c.facing < .9 || c.speed > target-4 || Math.abs(c.across) > 1) continue;
          to = lane; start = s; length = 22;
          break;
        }
      }
    }
    if (from !== to) target = Math.min(target, 12.5);
    for (let i = 0; i < count; i++) {
      const c = near[i], gap = c.along-c.front-nose;
      if (c.along <= 0 || gap > 41) continue;
      const side = c.side-shift(s+Math.max(0,gap));
      const clearAt = c.width+margin;
      // A diagonal crossing can look almost parallel until both cars
      // arrive at the same point. Predict their relative closing time.
      const oncoming = Math.max(0,-c.speed);
      const arrival = clamp(c.along/Math.max(4,speed+oncoming), .1, 2);
      if (Math.abs(side) > clearAt) {
        if (Math.abs(c.across) < .38 || side*c.across >= 0 ||
            Math.abs(side+c.across*arrival) > clearAt+.85) continue;
      }
      // Respect both braking distance and a following time gap. The zero
      // target holds a red light. As soon as the queue rolls the cap rises.
      const lead = c.facing > .62 ? Math.max(0,c.speed) : 0;
      const room = gap-3.5-.48*speed - oncoming*arrival;
      const cap = Math.min(lead+.96*room, Math.sqrt(lead*lead+10*Math.max(0,room)));
      target = Math.min(target, cap < .35 ? 0 : cap);
    }
    return target;
  }
  return { limit, shift, reset };
}

export function createTestDriver(graph?: Roads, vehicle: "bike" | "taxi" = "bike") {
  const taxi = vehicle === "taxi";
  const control = { speed: CRUISE, steer: 0, corner: false };
  const watch = watchTraffic(taxi);
  let source: RoadRoute | undefined, line: ReturnType<typeof plan> | undefined;

  function update(nav: NavigationSnapshot, x: number, z: number, heading: number, speed: number, stick: number, traffic?: Iterable<Car>) {
    const route = nav.route;
    if (nav.status !== "active" || nav.walkingM || !route || route.points.length < 2 || route.distanceM < 2) return;
    if (route !== source || !line) {
      watch.reset();
      source = route;
      line = plan(route, graph, taxi);
    }
    const { path, step, n } = line;
    // Search only near GPS progress, so a crossing or the opposite side of a
    // divided boulevard cannot silently switch us to another leg of the trip.
    const at = Math.floor(nav.progressM / step);
    let nearest = 8*8, index = -1, t = 0;
    for (let i = Math.max(0, at-6); i <= Math.min(n-1, at+6); i++) {
      const a = path[i], b = path[i+1], dx = b.x-a.x, dz = b.z-a.z;
      const f = clamp(((x-a.x)*dx+(z-a.z)*dz) / (dx*dx+dz*dz || 1), 0, 1);
      const d2 = (x-a.x-dx*f)**2 + (z-a.z-dz*f)**2;
      if (d2 < nearest) { index = i; t = f; nearest = d2; }
    }
    if (index < 0) return;
    const a = path[index], b = path[index+1];
    const hx = Math.sin(heading), hz = Math.cos(heading);
    if ((b.x-a.x)*hx + (b.z-a.z)*hz <= 0) return;
    control.speed = Math.sqrt(a.speed2+(b.speed2-a.speed2)*t);
    control.steer = 0;
    control.corner = false;
    // Never oppose an intentional steering input, including through a turn.
    if (Math.abs(stick) >= .04) {
      watch.reset();
      control.steer = stick;
      return control;
    }
    if (traffic) control.speed = watch.limit(traffic, path, step, index+t, x,z,speed,control.speed);
    if (speed < .5) return control;
    const ahead = taxi ? clamp(3.05 + speed*.55, 4.75, 12.5) : clamp(3.3 + speed*.34, 4.6, 9.6);
    const aim = Math.min(n, index+t+ahead/step), j = Math.min(n-1, Math.floor(aim));
    const p = path[j], q = path[j+1];
    const offset = traffic ? watch.shift(aim*step)/(Math.hypot(q.x-p.x,q.z-p.z) || 1) : 0;
    const dx = p.x+(q.x-p.x)*(aim-j)-x - (q.z-p.z)*offset;
    const dz = p.z+(q.z-p.z)*(aim-j)-z + (q.x-p.x)*offset;
    const d2 = dx*dx+dz*dz;
    if (d2 < 2 || dx*hx+dz*hz <= 0) return control;
    // Pure pursuit. Positive steering turns right (-Z tangent when heading
    // west). Compensate for the softer response near centre in drive/body.
    const side = hx*dz-hz*dx;
    if (taxi) {
      // Invert the bicycle model's steering lock. A four-wheel vehicle has
      // a longer wheelbase, and its road wheels respond linearly to input.
      const { steerLow, steerHigh, wheelbase, cornering } = cab.spec;
      const part = clamp(speed * 3.6 / cab.topKmh, 0, 1);
      const lock = steerHigh + (steerLow-steerHigh)/(1+(part/.17)**1.7);
      const roadLock = Math.atan(1.6*cornering*9.81*wheelbase/Math.max(3.2,speed)**2);
      const desired = Math.atan(2*wheelbase*side/d2);
      control.steer = clamp(desired/Math.min(lock,roadLock), -1, 1);
      control.corner = control.speed < 12;
      return control;
    }
    const steer = 2*Math.max(5.4,speed)**2*side / (GRIP * Math.max(12,d2));
    control.steer = clamp(steer*1.18, -.96, .96);
    control.corner = control.speed < 12;
    return control;
  }
  return { update };
}
