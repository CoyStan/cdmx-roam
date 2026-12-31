// Controls are sampled once per displayed frame, then filtered at the same
// 120 Hz as the tyres. The driver can lift either pedal on the next tick.
import type { Controls } from "./body";
import type { Spec } from "./catalog";

export function filterControls(input: Controls, raw: Controls, spec: Spec, speed: number, dt: number) {
  const agility = Math.min(1, spec.yawResponse / 14);
  const gas = Math.max(0, Math.min(1, raw.throttle));
  const brake = Math.max(0, Math.min(1, raw.brake));
  input.throttle = Math.min(gas, input.throttle + (6 + 8 * agility) * dt);
  input.brake = Math.min(brake, input.brake + (12 + 9 * agility) * dt);
  input.handbrake = raw.handbrake;

  // A short key press builds lock progressively. Partial stick travel and
  // guidance can track small adjustments without waiting on a second ramp.
  const target = Math.max(-1, Math.min(1, raw.steer));
  const unwind = Math.abs(target) < Math.abs(input.steer) || target * input.steer < 0;
  const fast = Math.max(0, Math.min(1, (speed - 15) / 22));
  const rate = unwind ? 23 + 10 * agility
    : raw.handbrake && !spec.motorcycle ? 24
    : 9 + 12 * agility - (6 + 4 * fast) * Math.abs(target);
  input.steer += (target - input.steer) * (1 - Math.exp(-rate * dt));
  if (Math.abs(input.steer - target) < .001) input.steer = target;
}

type Transmission = { gear: number; rpm: number };

// The gearbox follows tyre speed. Keep it out of longitudinal forces so
// holding a gear or revving on the line never changes acceleration or time.
export function readEngine(out: Transmission, forward: number, drift: number, pedals: Controls,
                           top: number, gears: number, coupe: boolean, dt: number) {
  const v = Math.abs(forward) / top;
  let gear = 1;
  while (gear < gears && v > Math.pow(gear / gears, 1.25) * .94) gear++;
  // Around a steady cruising speed, lift-off shouldn't immediately undo
  // an upshift. Use a lower road speed for the same change on the way down.
  if (gear < gears && out.gear === gear + 1 && v > Math.pow(gear / gears, 1.25) * .84) gear++;
  const lo = gear === 1 ? 0 : Math.pow((gear-1) / gears, 1.25) * .94 * .62;
  const hi = Math.pow(gear / gears, 1.25);
  const wheel = Math.max(0, Math.min(1, (v-lo)/(hi-lo)));
  const loaded = coupe && pedals.handbrake && Math.abs(forward) < .4;
  const rpm = loaded ? .66 * pedals.throttle : wheel * .86 + pedals.throttle * .12 + drift * .1;
  out.gear = forward < -.3 ? -1 : gear;
  out.rpm += (Math.max(.02, Math.min(1, rpm))-out.rpm) * (1-Math.exp((loaded ? -6 : -9)*dt));
}
