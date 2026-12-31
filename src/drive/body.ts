// Arcade bicycle model with a separate lateral velocity, advanced at a fixed
// step. Forward is (sin h, cos h) and right is (-cos h, sin h) in x, z.
import type { Spec } from "./catalog";
export const STEP = 1 / 120;
const CATCH_DURATION = 0.45; // Seconds after releasing the handbrake.
export type Controls = { throttle: number; brake: number; steer: number; handbrake: boolean }; // steer > 0 turns right.
export type Body = { x: number; z: number; heading: number; vx: number; vz: number; yaw: number; steer: number; pitch: number; pitchRate: number; roll: number; rollRate: number; heave: number; travel: number; forward: number; slip: number; drift: number; catchTime: number; braking: boolean; reversing: boolean; spin: number; brakeHeld: boolean; reverseWait: number };
export const createBody = (x = 0, z = 0, heading = 0): Body => ({ x, z, heading, vx: 0, vz: 0, yaw: 0, steer: 0, pitch: 0, pitchRate: 0, roll: 0, rollRate: 0, heave: 0, travel: 0, forward: 0, slip: 0, drift: 0, catchTime: 0, braking: false, reversing: false, spin: 0, brakeHeld: false, reverseWait: 0 });
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function advance(b: Body, s: Spec, top: number, c: Controls, dt = STEP) {
  const back = s.reverseKmh / 3.6;
  let fx = Math.sin(b.heading), fz = Math.cos(b.heading);
  let forward = b.vx * fx + b.vz * fz, side = -b.vx * fz + b.vz * fx;
  // Rotating a residual lateral velocity can project a few ulps forward.
  // Treat that as rest so it cannot restart the brake-to-reverse delay.
  if (Math.abs(forward) < 1e-6) forward = 0;
  if (Math.abs(side) < 1e-6) side = 0;
  const before = forward, speed = Math.abs(forward);
  const brake = c.brake >= .02;
  b.braking = b.reversing = false;

  // Count the reverse delay only once the brake is held alone at rest.
  // Releasing gas or handbrake first can leave the brake down a few ticks.
  // A fresh press goes straight into reverse.
  // On the scooter a single long squeeze always keeps the rider stopped.
  const delayReverse = forward > 0 || c.throttle > 0 || c.handbrake;
  if (!brake) {
    b.brakeHeld = false;
    b.reverseWait = 0;
  } else if (delayReverse || b.brakeHeld || b.reverseWait > 0) {
    b.braking = true;
    b.brakeHeld = !!s.motorcycle;
    b.reverseWait = delayReverse ? .16 : Math.max(0, b.reverseWait - dt);
    forward = approach(forward, 0, s.brake * c.brake * dt);
  } else {
    b.reversing = true;
    forward -= s.accel * .7 * c.brake * Math.max(0, 1 + forward / back) * dt;
  }
  if (c.throttle > 0 && !brake && !c.handbrake) {
    if (forward < 0) {
      b.braking = true;
      forward = approach(forward, 0, s.brake * c.throttle * dt);
    } else {
      forward += s.accel * c.throttle * Math.max(0, 1 - Math.pow(forward / top, 1.8)) * dt;
    }
  }

  const sliding = c.handbrake && before > 4 && !s.motorcycle;
  const slipAngle = Math.atan2(side * Math.sign(before), Math.max(speed, 1));
  const carve = sliding ? clamp((Math.abs(slipAngle) - .18) / .25, 0, 1) : 0;
  // As locked tyres slide sideways, less braking acts along the car.
  const handDrag = c.handbrake ? s.brake * (sliding ? .28 - .15 * carve : .88) : 0;
  const coasting = !c.throttle && !brake && !c.handbrake;
  const drag = .12 + (coasting ? .84 + speed * .025 : 0) + handDrag;
  forward = approach(forward, 0, drag * dt);
  if (coasting && Math.abs(forward) < .06) forward = 0;

  // Twice the kinetic energy per unit mass, after pedals and before steering.
  const speedSq = forward * forward + side * side;
  const steer = clamp(c.steer, -1, 1), turnSpeed = Math.max(speed, 3.2);
  const lateral = s.cornering * 9.81, limit = lateral / turnSpeed;
  const part = clamp(speed / top, 0, 1);
  const lock = s.steerHigh + (s.steerLow - s.steerHigh) / (1 + Math.pow(part / .17, 1.7));
  // Keep the centre linear for the taxi's bicycle-model guide. At the
  // extremes give back parking lock and spread out the fast lane corrections.
  const parking = clamp((8 - speed) / 4, 0, 1) * steer * steer;
  const gain = 1.6 - .48 * clamp((speed - 17) / 20, 0, 1);
  const roadLock = Math.atan((s.motorcycle ? 1.04 : gain) * limit * s.wheelbase / turnSpeed);
  b.steer = s.motorcycle
    ? steer * (.78 + .22 * steer * steer) * Math.min(lock, roadLock)
    : steer * Math.min(lock + (s.steerLow - lock) * parking, roadLock);

  let yaw = clamp(forward * Math.tan(b.steer) / s.wheelbase, -limit, limit);
  let response = s.yawResponse;
  if (c.handbrake) b.catchTime = sliding ? CATCH_DURATION * Math.min(1, Math.abs(slipAngle) / .18) : 0;
  const catchWeight = c.handbrake ? 0 : b.catchTime / CATCH_DURATION;
  const counter = clamp(steer * Math.sign(slipAngle), 0, 1);
  if (sliding) {
    yaw += steer * s.driftYaw * (1 + .35 * Math.min(1, limit)) * Math.min(1, 34 / turnSpeed);
    // Soften only rotation deeper into a slide. Countersteer always works.
    if (yaw * slipAngle < 0) yaw *= clamp((.78 - Math.abs(slipAngle)) / .45, 0, 1);
  } else if (catchWeight > 0) {
    // A released wheel follows the travelling direction. Deliberate steering
    // takes priority, and opposite lock plants the rear tyres sooner.
    const correction = Math.min(.6, .7 * limit);
    yaw += clamp(1.2 * slipAngle, -correction, correction) * catchWeight * (1 - Math.abs(steer));
    response += 6 * catchWeight;
    b.catchTime = Math.max(0, b.catchTime - dt);
  }
  if (yaw * b.yaw < 0 || Math.abs(yaw) < Math.abs(b.yaw)) response *= 1.45;
  b.yaw += (yaw - b.yaw) * Math.min(1, response * dt);
  if (Math.abs(forward) < .05) b.yaw = 0;
  b.heading = wrap(b.heading - b.yaw * dt);

  // Rotate into the new body frame. The driven wheels can redirect a share
  // of the energy removed from lateral slip, never more than was scrubbed.
  const wx = fx * forward - fz * side, wz = fz * forward + fx * side;
  fx = Math.sin(b.heading); fz = Math.cos(b.heading);
  forward = wx * fx + wz * fz; side = -wx * fz + wz * fx;
  const loose = catchWeight * (1 - counter);
  const grip = sliding ? s.driftGrip : 2.2 * s.grip * (1 - .62 * loose);
  const lateralBefore = side;
  side = approach(side, side * Math.exp(-grip * dt), (2 - .8 * loose) * lateral * dt);
  if ((carve > 0 || catchWeight > 0) && forward > 0 && !brake) {
    const retained = sliding ? .25 * carve : .24 + .53 * counter;
    const lostSq = lateralBefore * lateralBefore - side * side;
    forward = Math.sqrt(forward * forward + retained * lostSq);
  }
  const forwardLimit = Math.sqrt(Math.max(0, speedSq - side * side));
  forward = clamp(forward, -Math.min(back, forwardLimit), Math.min(top * 1.02, forwardLimit));
  b.vx = fx * forward - fz * side; b.vz = fz * forward + fx * side; b.x += b.vx * dt; b.z += b.vz * dt;
  b.travel += forward * dt; b.forward = forward; b.slip = side; b.spin = c.handbrake && speed > 1 ? b.spin : b.spin + (forward * dt) / s.wheelRadius;
  const heat = speed > 3.5 ? clamp((Math.abs(side) - 1.3) / 4.2, 0, 1) : 0;
  const locked = b.braking && c.brake > 0.8 && speed > 14 ? 0.35 : 0;
  const launch = !brake && !c.handbrake && !s.motorcycle && c.throttle > 0.9 && forward > 0.2 && forward < 5 && s.accel > 9 ? 0.5 : 0;
  b.drift += (Math.max(heat, locked, launch) - b.drift) * Math.min(1, 12 * dt);
  // Chassis: two damped springs moved by the real accelerations. Pitch > 0 dips the nose, roll > 0 leans to the left side.
  const { frequency, damping, pitch, roll, bounce } = s.suspension, ax = clamp((forward - before) / dt, -22, 16), ay = clamp(b.yaw * forward, -16, 16), w2 = frequency * frequency, k = 2 * damping * frequency;
  const road = Math.sin(b.travel * 0.61) * 0.6 + Math.sin(b.travel * 1.87 + 1.3) * 0.4, rough = bounce * Math.min(1, speed / 9);
  b.pitchRate += (w2 * (-ax * pitch + road * rough * 0.5 - b.pitch) - k * b.pitchRate) * dt; b.pitch = clamp(b.pitch + b.pitchRate * dt, -0.16, 0.16);
  const lean = s.motorcycle ? clamp(Math.atan2(ay, 19), -.52, .52) * clamp(speed / 3, 0, 1) : -ay * roll;
  const rollLimit = s.motorcycle ? .56 : .2;
  b.rollRate += (w2 * (lean + Math.sin(b.travel * 0.43) * rough * 0.5 - b.roll) - k * b.rollRate) * dt;
  b.roll = clamp(b.roll + b.rollRate * dt, -rollLimit, rollLimit);
  b.heave = road * rough;
}
