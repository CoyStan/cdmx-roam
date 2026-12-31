// A riding line on the existing one-way streets. The street graph includes
// Orizaba's slip lane. Use its tangent, so the first bend starts before the
// Zacatecas corner rather than at the street sign.
import { clamp, wrap } from "../drive/body";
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
export const CRUISE = 25.6;
export const TURN_TAP = 39;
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

/** Guidance supplies only control inputs. The rider can leave the course,
 * countersteer or brake at any point. Every turn requires a player's input. */
export function createCourse() {
  const point = { x: 0, z: 0, heading: 0 }, aim = { ...point };
  const control = { speed: CRUISE, steer: 0, corner: false, intent: 0 };
  const result = { control, s: 0, lateral: 0, leg: 0, next: 0, turnIn: bends[0], facing: true, wrong: false };
  let armed = -1, last = -1, release = 0, elapsed = 0, releaseSign = 0, opposite = 0;
  function update(dt: number, pos: Point, heading: number, speed: number, steer: number, turnWindow = TURN_TAP) {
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
    const sign = leg === 0 ? 1 : -1;
    const close = lateral < 6 && facing > .42;
    if (leg !== last) {
      releaseSign = last === 0 ? 1 : -1;
      release = armed === last && last >= 0 ? .5 : 0;
      armed = -1;
      opposite = 0;
      last = leg;
    }
    release = Math.max(0, release-dt);
    if (leg < 3 && close && turnIn <= turnWindow && sign*steer > .13) armed = leg;
    if (steer*sign < -.15 || !close || turnIn > turnWindow+2) armed = -1;
    // Absorb a held key for the last half-second as the bike straightens.
    // A fresh press always gets immediate manual steering back.
    if (steer*releaseSign < .06) release = 0;
    control.corner = armed >= 0 || release > 0;
    // A countersteer cancels the arc immediately. Keep its original sign
    // while the opposite control is held, so the driver can also override
    // the speed cap on every physics tick until release or a fresh tap.
    const countering = close && steer*control.intent < -.15;
    // A short correction keeps the gentle approach. A deliberate hold
    // can also take a different street without first accepting the turn.
    opposite = leg < 3 && close && turnIn <= turnWindow && steer*sign < -.5 ? opposite + dt : 0;
    control.intent = armed >= 0 || opposite >= .24 ? sign :
      release > 0 ? releaseSign : countering ? control.intent : 0;
    const bend = leg < 3 && turnIn < 62 && close;
    // An early tap commits to a flowing arc. If no turn is requested,
    // slow down further to leave time to decide. No steering at the apex
    // until the rider actually asks for this direction.
    const apex = armed >= 0 ? 64 : 43;
    control.speed = bend ? Math.min(CRUISE, Math.sqrt(apex + 16.8 * Math.max(0, turnIn-13))) : CRUISE;
    control.steer = 0;
    if (close && (control.corner || facing > .82) && speed > .6 && s < length-1) {
      const ahead = clamp(3.2 + speed*.29, 4.6, 9.8);
      // With no turn command the line ends at the approach. Don't carry
      // someone through a corner automatically, even at very low speeds.
      if (bend && armed < 0 && turnIn < ahead+9) {
        sample(bends[leg]-11, aim);
        aim.x += Math.sin(aim.heading)*(ahead+11-turnIn);
        aim.z += Math.cos(aim.heading)*(ahead+11-turnIn);
      } else sample(s + ahead, aim);
      const error = wrap(heading - Math.atan2(aim.x-pos.x, aim.z-pos.z));
      const yaw = 2*speed*Math.sin(error) / ahead;
      const limit = 13.73 / Math.max(speed, 3.2);
      const max = control.corner ? 1 : .64;
      control.steer = clamp(yaw * 1.18 / limit, -max, max);
    }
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
  return { update, reset() { last = armed = -1; elapsed = release = opposite = control.intent = 0; } };
}
