import { Matrix4 } from "three";
import { reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import { vehicleOf, type Spec } from "../drive/catalog";
import { rattle } from "../v2/audio/rattle";
import type { SceneryBatch } from "./scenery-batch";

// A cone, an empty plastic crate, or a stick set in a bucket of cement.
// Only the light objects fly. These belong to the street furniture batch,
// never to the traffic collision solver or the player's score.
type Kind = "bucket" | "cone" | "crate";
type Marker = {
  kind: Kind; slot: number; x: number; z: number; rot: number;
  age: number; dx: number; dz: number; angle: number; flight: number;
};
const knocks = { bucket: [108,136], cone: [132,95], crate: [240,175,356] };
const end = .84;

export function parkingProps(g: Game, batch: Pick<SceneryBatch, "setMatrixAt">) {
  const m = new Matrix4(), roll = new Matrix4(), nearby: Marker[] = [];
  let vehicle: string | null = null, spec: Spec | undefined;
  let x = 0, z = 0, quiet = 0;
  const reset = () => { vehicle = null; };
  g.on("mode", reset);
  g.on("teleport", reset);

  // A refill reassigns the slots. Keep motion only for the same visible
  // markers. A street left behind carries no objects into the next block.
  function begin() {
    for (const item of nearby) item.slot = -1;
  }
  function show(slot: number, kind: Kind, x: number, z: number, rot: number) {
    for (const item of nearby) {
      if (item.x !== x || item.z !== z || item.kind !== kind) continue;
      item.slot = slot;
      if (item.age >= 0) draw(item);
      return;
    }
    nearby.push({ slot, kind, x, z, rot, age: -1, dx: 0, dz: 0, angle: 0, flight: 0 });
  }
  function finish() {
    for (let i = nearby.length - 1; i >= 0; i--) if (nearby[i].slot < 0) nearby.splice(i, 1);
  }

  function draw(p: Marker) {
    const t = p.age;
    // The second flight is shorter and lower. Keep the lowest corner
    // against the ground through the final quarter turn.
    const f = p.flight, u = t < f ? t : t - f;
    const bounce = Math.max(0, 5.6 * u * ((t < f ? f : .38*f) - u));
    const q = 1 - (1 - t/end) ** 3;
    const tip = p.kind === "bucket" ? Math.sin(t*19) * (1 - t/end) ** 3 : Math.min(1, t/f);
    const a = p.angle * tip;
    const x = p.x + p.dx*q, z = p.z + p.dz*q;
    const radius = p.kind === "bucket" ? .15 : p.kind === "cone" ? .2 : .25;
    const y = g.collider.floor(x, z, .15) + radius * Math.abs(Math.sin(a));
    m.makeRotationY(p.rot).multiply(roll.makeRotationZ(a));
    m.setPosition(x, y + (p.kind === "bucket" ? 0 : bounce), z);
    batch.setMatrixAt(p.slot, m);
  }

  function update(dt: number) {
    if (dt <= 0 || g.paused || g.photo) { reset(); return; }
    quiet = Math.max(0, quiet - dt);
    const dx = g.focus.x - x, dz = g.focus.z - z;
    x = g.focus.x; z = g.focus.z;
    const driving = g.mode === "drive" ? g.vehicle : null;
    // Ignore parked vehicles, transitions and jumps in the stream. Sweep
    // the front bumper from the previous frame even at 15 Hz in reverse.
    const distanceSq = dx*dx + dz*dz;
    const hit = driving !== null && driving === vehicle && g.speed > 1 && distanceSq < 64 && distanceSq > .00001;
    if (vehicle !== driving) {
      vehicle = driving;
      spec = vehicle ? vehicleOf(vehicle)?.spec : undefined;
    }
    if (!nearby.length) return;
    const sn = hit ? Math.sin(g.heading) : 0, cs = hit ? Math.cos(g.heading) : 0;
    const travel = dx*sn + dz*cs, direction = travel >= 0 ? 1 : -1;
    for (const p of nearby) {
      if (p.age < 0 && hit && spec && Math.abs(g.focus.y) < .7) {
        const rx = p.x-x, rz = p.z-z, across = rx*cs - rz*sn;
        const along = (rx*sn + rz*cs)*direction - spec.length*.5;
        if (along > .19 || along < -Math.abs(travel)-.34 || Math.abs(across) > spec.width*.5 + .16) continue;
        const side = across < 0 ? -1 : 1;
        const force = Math.min(1, g.speed/19), reach = p.kind === "bucket" ? 0 : .44 + 1.19*force;
        p.dx = reach * (.55*direction*sn + .8*side*cs);
        p.dz = reach * (.55*direction*cs - .8*side*sn);
        const roll = side * (cs*Math.cos(p.rot) + sn*Math.sin(p.rot)) > 0 ? -1 : 1;
        p.angle = roll * (p.kind === "bucket" ? .58*force : p.kind === "cone" ? 1.78 : Math.PI*.5);
        p.flight = .19 + .26*force;
        p.age = 0;
        if (quiet === 0) {
          rattle(g, g.speed, knocks[p.kind], .18);
          quiet = .11;
        }
      }
      if (p.age >= 0 && p.age < end) {
        p.age = reducedMotion() ? end : Math.min(end, p.age + dt);
        draw(p);
      }
    }
  }
  return { begin, show, finish, update };
}
