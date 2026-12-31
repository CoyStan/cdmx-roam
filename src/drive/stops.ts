// A short curb stop shared by traffic and the pedestrian animation.
// Travel distances are measured from the front axle of the bus.
import type { Walker } from "../core/types";
import type { Driver } from "./traffic";

export const HAIL_INTERVAL = 18;
export const HAIL_WAIT = 9;
export type Pickup = {
  passenger: Walker;
  call: NonNullable<Walker["hail"]>;
  at: number;
  dwell: number;
  expires: number;
};

export function curbStop(d: Driver, people: readonly Walker[], time: number, dt: number) {
  const p = d.path[0], c = d.car;
  // Give a crossing, a crash or an approaching emergency vehicle priority.
  // A hold with an entry is for a junction the bus has yet to reach.
  if (!p.edge || d.hurt > 0 || d.yieldFor || d.holds.some(h => !h.entry)) {
    d.pickup = undefined;
    return Infinity;
  }
  if (d.pickup) {
    const job = d.pickup, room = job.at - d.s;
    if (d.v < .5 && room < 1.6) job.dwell -= dt;
    // The same walker slot can serve a different street after streaming.
    if (job.expires > time && job.dwell > 0 && job.passenger.on &&
        job.passenger.hail === job.call) return Math.max(0, room);
    d.pickup = undefined;
    d.nextPickup = time + 10;
  }
  if ((d.nextPickup ?? 0) > time || d.v < 2 || d.s < 5 || p.len - d.s < 20) return Infinity;
  d.nextPickup = time + .2;
  const hx = Math.sin(c.heading), hz = Math.cos(c.heading);
  const braking = 3 + d.v*d.v / 6;
  const limit = Math.min(40, p.len - d.s - 9);
  let best = Infinity, passenger: Walker | undefined;
  for (const w of people) {
    if (!w.on || !w.hail || w.hail.age < HAIL_INTERVAL || (d.bus && !w.hail.platform)) continue;
    const dx = w.x - d.hx, dz = w.z - d.hz, along = dx*hx + dz*hz, side = dz*hx - dx*hz;
    // Insurgentes has median platforms. Peseros use only the right curb.
    if (along < braking || along > limit || along >= best ||
        Math.abs(side) < 1.6 || Math.abs(side) > 5.6 || (side < 0 && !d.bus)) continue;
    best = along;
    passenger = w;
  }
  if (passenger?.hail) {
    const call = passenger.hail;
    call.age = 0;
    call.bearing = Math.atan2(c.x-passenger.x, c.z-passenger.z);
    d.pickup = { passenger, call, at: d.s + best, dwell: 2.25, expires: time + HAIL_WAIT };
  }
  return best;
}
