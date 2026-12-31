// A riding line on the existing one-way streets. The street graph includes
// Orizaba's slip lane. Use its tangent, so the first bend starts before the
// Zacatecas corner rather than at the street sign.
import { clamp } from "../drive/body";
import type { Pose } from "../drive/place";
import { MOTO_START, TURN_POINTS } from "./route";

type Point = { x: number; z: number };
type Mark = Point & { s: number };
function makeLine() {
  const path: Mark[] = [], bends: number[] = [];
  let s = 0;
  function line(x: number, z: number) {
    const p = path[path.length-1];
    if (p) s += Math.hypot(x-p.x, z-p.z);
    path.push({ x, z, s });
  }
  function turn(x: number, z: number, endX: number, endZ: number) {
    const a = path[path.length-1];
    for (let i = 1; i <= 12; ++i) {
      const u = i / 12, v = 1 - u;
      line(v*v*a.x + 2*v*u*x + u*u*endX, v*v*a.z + 2*v*u*z + u*u*endZ);
      if (i === 6) bends.push(s);
    }
  }
  line(MOTO_START.x, MOTO_START.z);
  line(914.26,1292.23);
  line(899.73,1233.86);
  turn(897.5,1223.65,911.26,1220.83);
  // Leave room for vans in the neighbouring lanes on the two one-way streets.
  line(924.2,1217.83);
  line(1018.24,1198.96);
  line(1135.84,1174.71);
  turn(1145.24,1172.78,1142.88,1163.47);
  line(1119.59,1070.5);
  line(1113.64,1040.84);
  // Follow the centre of Luz's lane down Álvaro Obregón. A line close
  // to the divider puts the bars in reach of vans in the other lane.
  line(1082.36,910.60);
  turn(1079.67,899.53,1069.37,901.80);
  line(956.24,926.08);
  line(842.11,949.35);
  // Leave room to pass the stopped car if the rider misses the brake.
  line(802.38,959.47);
  return { path, bends, length: s };
}
const { path, bends, length } = makeLine();
export const totalMetres = length;
// Estimate a comfortable stop short of the apex. Include a short reaction
// interval so somebody reading the street sign can still make a clean corner.
export function brakeIn(speed: number) {
  return 11 + speed*.38 + Math.max(0, speed*speed-74) / 22;
}

export function sample(s: number, out: Pose) {
  let i = 1;
  while (i < path.length-1 && path[i].s < s) ++i;
  const a = path[i-1], b = path[i], t = clamp((s-a.s) / (b.s-a.s), 0, 1);
  out.x = a.x + (b.x-a.x)*t;
  out.z = a.z + (b.z-a.z)*t;
  out.heading = Math.atan2(b.x-a.x, b.z-a.z);
}

/** Project the bike onto the route for signs, detours and the encounter. */
export function createCourse() {
  const point = { x: 0, z: 0, heading: 0 };
  const result = { s: 0, lateral: 0, leg: 0, next: 0, turnIn: bends[0], facing: true, wrong: false };
  let elapsed = 0;
  function update(dt: number, pos: Point, heading: number) {
    let best = Infinity, s = 0;
    for (let i = 1; i < path.length; ++i) {
      const a = path[i-1], b = path[i], l = b.s-a.s;
      const dx = (b.x-a.x)/l, dz = (b.z-a.z)/l;
      const d = clamp((pos.x-a.x)*dx + (pos.z-a.z)*dz, 0, l);
      const squared = (a.x+dx*d-pos.x)**2 + (a.z+dz*d-pos.z)**2;
      if (squared < best) { best = squared; s = a.s+d; }
    }
    const lateral = Math.sqrt(best);
    const leg = s > bends[2]+8 ? 3 : s > bends[1]+8 ? 2 : s > bends[0]+8 ? 1 : 0;
    const turnIn = (bends[leg] ?? length) - s;
    sample(s, point);
    const facing = Math.cos(point.heading - heading);
    elapsed = lateral > 7 || facing < -.3 ? elapsed + dt : 0;
    result.s = s;
    result.leg = leg;
    result.next = Math.min(leg, TURN_POINTS.length);
    result.turnIn = Math.max(0, turnIn);
    result.lateral = lateral;
    result.facing = facing > .3;
    result.wrong = elapsed > 1.2;
    return result;
  }
  return { update, reset() { elapsed = 0; } };
}
