import { courses } from "./course.ts";

// This Vocho has a different engine from the one Luz lends you at the
// Zócalo. She leaves a length ahead, indicates before Córdoba,
// brakes early on Chiapas and stays on the inside at the reunion.
const road = courses.cut;
const START = 5.2;
const TOP = 32.8;
const STOP = road.end + 79;
const count = Math.floor(STOP - START);
const speeds = new Float32Array(count + 1);
const times = new Float32Array(count + 1);
speeds.fill(TOP);
// Take the first 150 m flat out so the flasher and turn are visible
// from the outside lane. She settles into her normal pace on Córdoba.
speeds.fill(41, 0, 149);
speeds[0] = speeds[count] = 0;
for (const turn of road.turns) {
  const corner = Math.round(turn.s - START);
  // Turn before the nominal intersection and unwind on the exit.
  for (let i=corner-9; i<=corner+9; i++) speeds[i] = turn.street === "Córdoba" ? 12.2 : 11.3;
}
// v² = u² + 2as, sampled at metre intervals. This also makes an early
// finish by the player comparable before Luz reaches the stripe.
for (let i=count-1; i>0; i--) {
  const brake = i > road.end - START ? 7.2 : i < 156 ? 15.6 : 12;
  speeds[i] = Math.min(speeds[i], Math.sqrt(speeds[i+1]**2 + 2*brake));
}
for (let i=1; i<=count; i++) {
  const accel = i < 195 ? 16.2 : 9.5;
  speeds[i] = Math.min(speeds[i], Math.sqrt(speeds[i-1]**2 + 2*accel));
  times[i] = times[i-1] + 2 / (speeds[i] + speeds[i-1]);
}
function atMetre(s: number) {
  const j = s-START, i = Math.floor(j);
  return times[i] + (times[i+1]-times[i])*(j-i);
}

export const luzTimes = { split: atMetre(road.reunionS), finish: atMetre(road.end) };
export type Pace = { s: number; speed: number; acceleration: number };

export function pace(t: number, out: Pace) {
  let i = 0, hi = count;
  while (hi-i > 1) {
    const mid = i + hi >> 1;
    if (t < times[mid]) hi = mid;
    else i = mid;
  }
  const dt = times[hi]-times[i];
  const progress = Math.max(0, Math.min(1, (t-times[i]) / dt));
  const dv = speeds[hi]-speeds[i];
  out.speed = speeds[i] + dv*progress;
  out.acceleration = t >= times[count] ? 0 : dv/dt;
  out.s = START + i + (speeds[i] + .5*dv*progress)*dt*progress;
  return out;
}
