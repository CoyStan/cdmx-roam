// The path of a car: pieces of lane joined by curves across the junctions.
import type { Edge, Game } from "../core/types";
import { getFlatGraph } from "../core/graph";
import { laneOffset } from "./place";
export type Point = { x: number; z: number; dx: number; dz: number };
export type Piece = {
  len: number; limit: number; // m/s
  at(s: number, o: Point): void;
  edge: Edge | null; dir: number; lane: number; // Lane pieces.
  node: number; turn: number; // Curves: the node they cross and the signed angle (> 0 turns right).
  from: Edge | null; to: Edge | null; toDir: number;
  shape: Float32Array | null; // Points of a curve, for the conflict test.
};
const SPEED = [21, 13, 10.5, 8.8, 7.2, 4.6, 5, 11];
const right = new Map<Edge, Float32Array>(), clip = new Map<number, number>(), p = { x: 0, z: 0, dx: 0, dz: 0 };

/** Right hand normal of every vertex, long enough to keep the lane parallel in the bends. */
function miters(e: Edge) {
  let m = right.get(e); if (m) return m; const v = e.pts, n = v.length / 2; m = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    let ax = 0, az = 0, bx = 0, bz = 0; if (i > 0) { const l = Math.hypot(v[i * 2] - v[i * 2 - 2], v[i * 2 + 1] - v[i * 2 - 1]) || 1; ax = -(v[i * 2 + 1] - v[i * 2 - 1]) / l; az = (v[i * 2] - v[i * 2 - 2]) / l; }
    if (i < n - 1) { const l = Math.hypot(v[i * 2 + 2] - v[i * 2], v[i * 2 + 3] - v[i * 2 + 1]) || 1; bx = -(v[i * 2 + 3] - v[i * 2 + 1]) / l; bz = (v[i * 2 + 2] - v[i * 2]) / l; }
    let x = ax + bx, z = az + bz; const l = Math.hypot(x, z) || 1; x /= l; z /= l; const k = Math.max(0.5, x * (i ? ax : bx) + z * (i ? az : bz)); m[i * 2] = x / k; m[i * 2 + 1] = z / k;
  }
  right.set(e, m); return m;
}
const tangent = (e: Edge, atB: boolean) => { const v = e.pts, n = v.length, i = atB ? n - 4 : 0, l = Math.hypot(v[i + 2] - v[i], v[i + 3] - v[i + 1]) || 1; return [(v[i + 2] - v[i]) / l, (v[i + 3] - v[i + 1]) / l]; };
const touching = new Map<number, Edge[]>();
let indexedGraph: Game["graph"] | undefined;
export function index(g: Game) {
  indexedGraph = g.graph;
  touching.clear(); group.clear(); right.clear(); clip.clear();
  for (const e of g.graph.edges) for (const n of [e.a, e.b]) (touching.get(n) ?? touching.set(n, []).get(n)!).push(e);
  // A median or a short stretch between two wide crossings cannot
  // store a whole car. Treat it as one crossing so the first vehicle
  // won't wait at a second light with its rear across the other lanes.
  for (const e of g.graph.edges) {
    if (e.length > 38 || e.a === e.b || degree(e.a) <= 2 || degree(e.b) <= 2) continue;
    if (e.length < 17 || e.cls <= 5 && e.fwd+e.back >= 2 && e.length - trim(e,0) - trim(e,1) < 5)
      group.set(root(e.a), root(e.b));
  }
}
const group = new Map<number, number>(), root = (n: number): number => { let r = n; while (group.has(r)) { const u = group.get(r)!; if (u === r) break; r = u; } return r; };
export const junction = root;
export const degree = (n: number) => touching.get(n)?.length ?? 0;
/** Metres kept free before the node: the width of the street that crosses. */
function trim(e: Edge, end: 0 | 1) {
  const key = e.id * 2 + end; let t = clip.get(key); if (t !== undefined) return t;
  const [tx, tz] = tangent(e, end === 1); t = 1.2;
  for (const o of touching.get(end ? e.b : e.a) ?? []) { if (o === e || o.cls > 6) continue; const [ox, oz] = tangent(o, o.b === (end ? e.b : e.a)), c = Math.abs(tx * oz - tz * ox); if (c > 0.35) t = Math.max(t, (o.half + 2.6) / Math.max(c, 0.6)); else t = Math.max(t, 2.5); }
  t = Math.min(t, 17, e.length * 0.46); clip.set(key, t); return t;
}
export function lanePiece(e: Edge, dir: number, lane: number, start = 0): Piece {
  const off = laneOffset(e, dir, lane), a = dir > 0 ? trim(e, 0) : trim(e, 1), b = dir > 0 ? trim(e, 1) : trim(e, 0), s0 = Math.min(a + start, e.length - b - 0.2), len = Math.max(0.2, e.length - b - s0);
  const v = e.pts, flat = indexedGraph?.edges[e.id] === e ? getFlatGraph(indexedGraph) : undefined;
  const first = flat?.edgeSegOff[e.id] ?? 0;
  // Successive probes usually land on the same straight. Cache just that
  // segment's offset endpoints and unit tangent for the life of this piece.
  let segment = -1, ax = 0, az = 0, dx = 0, dz = 0, ux = 0, uz = 0;
  return { len, limit: SPEED[e.cls] * (e.length < 40 ? 0.85 : 1), edge: e, dir, lane, node: -1, turn: 0, from: null, to: null, toDir: 1, shape: null,
    at(s, o) {
      s = dir > 0 ? s0 + s : e.length - s0 - s;
      // Use the graph's double-precision lengths, subtracting in the original
      // order so rounding at vertices and on reverse lanes stays identical.
      for (let i = 0; i + 3 < v.length; i += 2) {
        const l = (flat ? flat.segLen[first + i / 2] : Math.hypot(v[i + 2] - v[i], v[i + 3] - v[i + 1])) || 1e-6;
        if (s > l && i + 4 < v.length) { s -= l; continue; }
        if (segment !== i) {
          const m = miters(e);
          ax = v[i] + m[i] * off; az = v[i + 1] + m[i + 1] * off;
          dx = v[i + 2] + m[i + 2] * off - ax; dz = v[i + 3] + m[i + 3] * off - az;
          const d = Math.hypot(dx, dz) || 1e-6;
          ux = dir > 0 ? dx / d : -dx / d; uz = dir > 0 ? dz / d : -dz / d;
          segment = i;
        }
        const t = s / l;
        o.x = ax + dx * t; o.z = az + dz * t; o.dx = ux; o.dz = uz;
        return;
      }
    } };
}
/** Smooth curve between the end of a piece and the start of the next one. */
export function curvePiece(a: Piece, b: Piece, node: number): Piece {
  a.at(a.len, p); const x0 = p.x, z0 = p.z, ux = p.dx, uz = p.dz; b.at(0, p); const x3 = p.x, z3 = p.z, vx = p.dx, vz = p.dz, d = Math.hypot(x3 - x0, z3 - z0), k = d * 0.39;
  const x1 = x0 + ux * k, z1 = z0 + uz * k, x2 = x3 - vx * k, z2 = z3 - vz * k, N = 12, xs = new Float32Array(N + 1), shape = new Float32Array((N + 1) * 2); let len = 0, bend = 0, hx = ux, hz = uz;
  const point = (t: number, o: Point) => { const q = 1 - t, c0 = q * q * q, c1 = 3 * q * q * t, c2 = 3 * q * t * t, c3 = t * t * t; o.x = c0 * x0 + c1 * x1 + c2 * x2 + c3 * x3; o.z = c0 * z0 + c1 * z1 + c2 * z2 + c3 * z3; let dx = q * q * (x1 - x0) + 2 * q * t * (x2 - x1) + t * t * (x3 - x2), dz = q * q * (z1 - z0) + 2 * q * t * (z2 - z1) + t * t * (z3 - z2); const l = Math.hypot(dx, dz); if (l < 1e-5) { dx = ux; dz = uz; } else { dx /= l; dz /= l; } o.dx = dx; o.dz = dz; };
  const o = { x: 0, z: 0, dx: 0, dz: 0 }; let px = x0, pz = z0;
  for (let i = 0; i <= N; i++) { point(i / N, o); const l = Math.hypot(o.x - px, o.z - pz); len += l; xs[i] = len; if (i) bend = Math.max(bend, Math.acos(Math.max(-1, Math.min(1, hx * o.dx + hz * o.dz))) / Math.max(l, 0.3)); hx = o.dx; hz = o.dz; px = o.x; pz = o.z; shape[i * 2] = px; shape[i * 2 + 1] = pz; }
  const angle = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
  return { len: Math.max(len, 0.3), limit: Math.max(2.6, Math.min(15, Math.sqrt(2.9 / Math.max(bend, 0.004)))), edge: null, dir: 1, lane: 0, node, turn: angle, from: a.edge, to: b.edge, toDir: b.dir, shape,
    at(s, q) { let i = 1; while (i < N && xs[i] < s) i++; const l = xs[i] - xs[i - 1] || 1; point((i - 1 + Math.max(0, Math.min(1, (s - xs[i - 1]) / l))) / N, q); if (s > len) { q.x += q.dx * (s - len); q.z += q.dz * (s - len); } } };
}
/** The main carriageways have separate, similarly named frontage roads.
 * Keep the Metrobús at the median on Insurgentes and the kerb on Reforma. */
export function busLane(e: Edge, dir: number) {
  const lanes = dir > 0 ? e.fwd : e.back;
  if (!lanes || e.cls > 2 || (e.walk & 4)) return -1;
  if (/\bInsurgentes\b/.test(e.name)) return 0;
  return /\bReforma\b/.test(e.name) ? lanes - 1 : -1;
}

const continues = (e: Edge, n: Edge, lanes: number) =>
  e.cls <= 2 && n.cls <= 2 && lanes > 1 && !!e.name && e.name === n.name;

/** Chooses the street after the end of a lane. Turns are taken from the proper lane when possible. */
export function follow(g: Game, a: Piece, random: number, stay = false, choose = lanePiece): [Piece, Piece] | null {
  const e = a.edge!, node = a.dir > 0 ? e.b : e.a, [ux0, uz0] = tangent(e, a.dir > 0), ux = ux0 * a.dir, uz = uz0 * a.dir, lanes = a.dir > 0 ? e.fwd : e.back; let total = 0; const list: [Edge, number, number, number][] = [];
  for (const id of g.graph.out[node]) {
    const n = g.graph.edges[id], dir = n.a === node ? 1 : -1, count = dir > 0 ? n.fwd : n.back;
    if (n === e || n.cls > 5 || !count) continue;
    const [tx, tz] = tangent(n, dir < 0), vx = tx * dir, vz = tz * dir, cos = ux * vx + uz * vz, angle = Math.atan2(ux * vz - uz * vx, cos); if (cos < -0.8) continue;
    if (stay) {
      // Several arcs and the exit can have the same name at a glorieta.
      // Prefer the straightest through carriageway over another lap.
      if (n.name !== e.name || busLane(n, dir) < 0) continue;
      const score = cos + Math.min(4, count) * 0.15 + Math.min(1, n.length / 60);
      if (!list.length || score > list[0][2]) list[0] = [n, dir, score, angle];
      continue;
    }
    let w = cos > 0.75 ? 6 : 1.6; if (n.name && n.name === e.name) w *= 1.8; w *= [2, 4, 3, 1.6, 1, 0.12][n.cls]; if (n.length < 9 && degree(n.a === node ? n.b : n.a) < 2) continue;
    // A multi-lane boulevard can bend sharply around a monument. It is
    // still a continuation, not a right turn from every lane into one.
    const through = continues(e, n, count);
    if (through && n.length > 80) w *= 4;
    if (!through && Math.abs(angle) > 0.6 && lanes > 1) { if (angle > 0 && a.lane !== lanes - 1) w *= 0.02; if (angle < 0 && a.lane !== 0) w *= 0.02; }
    total += w; list.push([n, dir, w, angle]);
  }
  if (!list.length) return null;
  let pick = list[0];
  if (!stay) {
    let t = random * total;
    for (const candidate of list) if ((t -= candidate[2]) <= 0) { pick = candidate; break; }
  }
  const [n, dir, , angle] = pick, m = dir > 0 ? n.fwd : n.back;
  // At the end of a one-way avenue, several lanes turn together.
  // Keep their order through the bend instead of sending every driver
  // to the same outside lane (e.g. Florencia entering the Ángel).
  const turnsOnly = lanes >= 3 && lanes === m && e.cls <= 2 && n.cls <= 2 &&
    !(e.fwd && e.back) && !(n.fwd && n.back) &&
    list.every(option => Math.abs(option[3]) > .6);
  const turn = turnsOnly || continues(e, n, m) ? 0 : angle;
  const lane = stay ? busLane(n, dir) : turn > 0.6 ? m - 1 : turn < -0.6 ? 0 :
    lanes === m ? a.lane : Math.min(m - 1, Math.round(((a.lane + 0.5) / lanes) * m - 0.5));
  const b = choose(n, dir, Math.max(0, lane));
  return [curvePiece(a, b, node), b];
}
