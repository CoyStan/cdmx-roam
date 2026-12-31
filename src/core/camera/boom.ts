import { Vector3 } from "three";
import type { Game } from "../types";

const motion = typeof matchMedia === "undefined" ? null : matchMedia("(prefers-reduced-motion: reduce)");
export const reducedMotion = () => !!motion?.matches;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// Sweep from the actual subject, not the lagged shoulder pivot (which can
// cross a corner). Include the left and right edges of the near plane.
// The world exposes horizontal sections, so also sample the lens height
// for overhangs and rising ground.
export function clearance(g: Game, end: Vector3, height: number) {
  const { camera, focus: p, collider } = g;
  const dx = end.x - p.x, dz = end.z - p.z, length = Math.hypot(dx, dz);
  if (length < .001) return 1;
  const half = Math.tan(camera.fov * Math.PI / 360) * camera.near;
  const width = Math.min(.65, half * camera.aspect + .05);
  const sx = dz / length, sz = -dx / length;
  const y = p.y + height, low = Math.max(p.y + .45, Math.min(y, end.y - half));
  let free = collider.sweep(p.x, p.z, end.x, end.z, low);
  for (const sign of [-1, 1]) {
    const x = sign * sx, z = sign * sz;
    free = Math.min(free, collider.sweep(p.x + x * .21, p.z + z * .21,
      end.x + x * width, end.z + z * width, low));
  }
  if (end.y - low > .2) free = Math.min(free, collider.sweep(p.x, p.z, end.x, end.z, end.y));
  return free < 1 ? Math.max(0, free - Math.max(.25, camera.near) / length) : 1;
}

export function createBoom(g: Game) {
  const probe = new Vector3();
  let reach = 1, clear = 0;
  return function place(end: Vector3, height: number, dt: number, reset: boolean) {
    const p = g.focus, eye = g.camera.position;
    const limit = clearance(g, end, height);
    const length = Math.max(.01, Math.hypot(end.x - p.x, end.z - p.z));
    // Anticipate corners on either side. These probes only ease the arm
    // inwards, so a grazing edge can't cause an instantaneous zoom.
    const sideX = (end.z - p.z) / length, sideZ = (p.x - end.x) / length;
    let room = limit < 1 ? Math.max(0, limit - .18 / length) : 1;
    const drive = g.mode === "drive";
    const fan = drive ? Math.min(2.4, length * .29) : .8;
    for (let sign = -1; sign <= 1; sign += 2) {
      const offset = sign * fan;
      probe.copy(end);
      probe.x += offset * sideX;
      probe.z += offset * sideZ;
      const edge = g.collider.sweep(p.x, p.z, probe.x, probe.z, p.y + height);
      if (edge < 1) room = Math.min(room, edge + (drive ? .08 : .12));
      // A fan starting at the neck misses a pier sweeping in beside the
      // shoulder. Start the warning rays wider too. They never force a cut.
      if (!drive) {
        const flank = g.collider.sweep(p.x + offset * sideX, p.z + offset * sideZ,
          probe.x, probe.z, p.y + height);
        if (flank < 1) {
          // A long facade can graze the parallel ray near the shoulder.
          // Compare the hits along and across the boom to recognize a
          // shallow approach (under 1:3). Keep the full warning for a pier
          // at the root or a fan ray that barely reaches the obstacle.
          const along = (edge - flank) * length, across = fan * (1 - edge);
          const inset = Math.min(flank, 1 - edge) * length;
          const graze = clamp01(Math.min((along - 3 * across) / fan, 2 * inset / fan - 1));
          const warning = flank + (edge - flank) * graze;
          room = Math.min(room, Math.max(0, warning - .24 / length));
        }
      }
    }
    if (reset) { reach = room; clear = 0; }
    clear = room <= reach ? 0 : clear + dt;
    const rate = room < reach ? 18 : 4.6 * clamp01((clear - .045) / .18);
    const change = (room - reach) * (1 - Math.exp(-rate * dt));
    // A single wide probe can touch a post for one frame. Bound voluntary
    // zoom in metres, even after a long render, but always obey the hard wall.
    const step = (drive ? 16 : 9) * Math.min(dt, 1 / 36) / length;
    reach = Math.min(limit, reach + Math.max(-step, Math.min(step, change)));
    eye.copy(p).lerp(end, reach);
    // Fold upwards over the subject in a dead end. Avoid collapsing the
    // lens into the head/roof, even when the subject backs into a wall.
    const lift = drive ? height + 3.1 : 2.78;
    const fold = 1 - reach;
    eye.y = end.y + (p.y + lift - end.y) * fold * fold;
    eye.y = Math.max(eye.y, g.collider.floor(eye.x, eye.z, Math.max(p.y, eye.y) + .4) + .34);
    return reach;
  };
}
