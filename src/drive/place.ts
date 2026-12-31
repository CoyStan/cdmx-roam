// Finds sensible places on the streets.
import type { Edge, Game } from "../core/types";
import type { Fleet, Kind } from "./fleet";
export type Pose = { x: number; z: number; heading: number };
const p = { x: 0, z: 0, dx: 0, dz: 0 };
/** Offset to the right of a -> b of the centre of a lane. Lane 0 is the closest to the centre. */
export const laneOffset = (e: Edge, dir: number, lane: number) => { const mid = ((e.back - e.fwd) * e.lane) / 2; return dir > 0 ? mid + (lane + 0.5) * e.lane : mid - (lane + 0.5) * e.lane; };
/** Centre of a lane close to the point. Wide streets and lanes that already look towards `heading` win. */
export function lanePose(g: Game, x: number, z: number, reach: number, heading?: number, discs?: { z: number; r: number }[],
                         penalty?: (x: number, z: number, h: number, offset: number) => number): Pose | null {
  let best: Pose | null = null, score = 1e9;
  for (const minor of [false, true]) {
    for (const e of g.graph.around(x, z, reach)) {
      if (minor ? e.cls > 6 : e.cls > 5 || e.length < 12) continue; const q = g.graph.nearest(x, z, reach * 1.5, (o) => o === e); if (!q) continue;
      g.graph.at(e, Math.max(3, Math.min(e.length - 3, q.along)), p);
      for (const dir of [1, -1]) for (let i = 0; i < (dir > 0 ? e.fwd : e.back); i++) {
        const o = laneOffset(e, dir, i), px = p.x - p.dz * o, pz = p.z + p.dx * o, h = Math.atan2(p.dx * dir, p.dz * dir), d = Math.hypot(px - x, pz - z); if (d > reach) continue;
        let v = d + (heading === undefined ? 0 : 12 * (1 - Math.cos(h - heading)) + e.cls * 5);
        if (v >= score) continue;
        if (g.arrivals && discs?.some(t => g.arrivals!.occupied(px + p.dx * dir * t.z, pz + p.dz * dir * t.z, t.r))) continue;
        if (penalty) {
          v += penalty(px, pz, h, o);
          if (v >= score) continue;
        }
        score = v; best = { x: px, z: pz, heading: h };
      }
    }
    if (best) break;
  }
  return best;
}

/** Pick a gap for the first few seconds of a garage launch. The nearest
 * lane is often the kerb lane, with a taxi turning into it from the side.
 * Only run this on foot, never when following a mission spawn or a GPS pin. */
export function garagePose(g: Game, fleet: Fleet, kind: Kind) {
  const { x, z } = g.focus;
  const cars = [...fleet.cars].filter(c => Math.abs(c.x - x) < 85 && Math.abs(c.z - z) < 85);
  const probe = { x, z };
  return lanePose(g, x, z, 26, undefined, kind.discs, (px, pz, h, offset) => {
    const dx = Math.sin(h), dz = Math.cos(h);
    let obstruction = 0;
    for (const c of cars) {
      const along = (c.x - px) * dx + (c.z - pz) * dz;
      const cross = (c.z - pz) * dx - (c.x - px) * dz;
      const side = Math.sin(h - c.heading), front = Math.cos(h - c.heading);
      const depth = .5 * (kind.length + Math.abs(front) * c.kind.length + Math.abs(side) * c.kind.width);
      const width = .5 * (kind.width + Math.abs(side) * c.kind.length + Math.abs(front) * c.kind.width);
      if (Math.abs(along) < depth + 1 && Math.abs(cross) < width + .15) return 100;
      // Conservative short prediction. Do not assume a traffic light or
      // a turning driver will keep moving beyond the next intersection.
      if (along < -depth || along > 58) continue;
      const time = Math.min(1.8, Math.sqrt(2 * Math.max(0, along) / kind.spec.accel));
      const closing = along + c.speed * front * time;
      if (Math.abs(cross + c.speed * side * time) < width + .5 && closing > -depth)
        obstruction = Math.max(obstruction, 28 - closing * .65);
    }
    for (const d of [6, 14, 26, 40]) {
      probe.x = px + dx*d; probe.z = pz + dz*d;
      if (g.collider.resolve(probe, kind.width * .5, g.focus.y, .45) || !g.collider.onRoad(probe.x, probe.z)) {
        obstruction = Math.max(obstruction, 35 - d*.65);
        break;
      }
    }
    return obstruction + Math.abs(offset) * 1.35;
  });
}
/** On the asphalt along the kerb, between `lo` and `hi` metres from a point. */
export function kerbPose(g: Game, x: number, z: number, lo: number, hi: number, half: number, length: number, taken: (Pose & { room?: number })[], prefer = lo): Pose | null {
  let best: Pose | null = null, score = 1e9;
  for (const e of g.graph.around(x, z, hi + 12)) {
    if (e.cls > 5 || e.length < 14) continue;
    for (let s = 6; s < e.length - 6; s += 1.5) for (const side of [1, -1]) {
      g.graph.at(e, s, p); const o = side * (e.half - half - 0.35), px = p.x - p.dz * o, pz = p.z + p.dx * o, d = Math.hypot(px - x, pz - z);
      if (d < lo || d > hi || taken.some((t) => Math.hypot(t.x - px, t.z - pz) < length + 1.2 || (t.room && Math.abs((t.x - px) * -p.dz + (t.z - pz) * p.dx) < 3 && Math.abs((t.x - px) * p.dx + (t.z - pz) * p.dz) < t.room))) continue;
      // Prefer a real parking strip to a running lane. A car stationed
      // on the exit of a short crossing can back up a whole boulevard.
      const lanes = e.fwd + e.back;
      const space = Math.abs(o) - (lanes - 1)*e.lane*.5;
      const narrow = space < half+1.17;
      const nearEnd = Math.min(s,e.length-s) < length*.5 + 14;
      const v = Math.abs(d - prefer) + (e.back === 0 && side < 0 ? 6 : 0) +
        (narrow && lanes > 1 ? 100 : 0) + (nearEnd && narrow ? 50 : 0);
      if (v >= score) continue;
      const dir = side > 0 || !e.back ? 1 : -1, on = (f: number, r: number) => g.collider.floor(px + p.dx * f - p.dz * r, pz + p.dz * f + p.dx * r, 0.2) < 0.05, q = length / 2;
      if (!on(q, half) || !on(q, -half) || !on(-q, half) || !on(-q, -half)) continue;
      // The kerb must be right there, and no other street may cross.
      const out = Math.sign(o) * (half + 1.3); if (on(0, out) || on(q, out) || on(-q, out)) continue;
      score = v; best = { x: px, z: pz, heading: Math.atan2(p.dx * dir, p.dz * dir) };
    }
  }
  return best;
}
