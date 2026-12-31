// Walls, roofs and tower tops of one block of the city, in a single geometry.
// position Int16 x4, metres * 50 from the chunk centre
// aFacade  Uint8 x4, upper layer, ground layer, class (0 facade, 1 plain wall, 2 roof), shop | flood << 1
// aTint    Uint8 x4, sqrt(linear) colour, roof kind
// aWall    Uint16 x4, modules along the wall * 1600, height in dm, spare, seed
import earcut from "earcut";
import type { ChunkArrays } from "../core/types";
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from "three";
import { CONCRETE, DARK, facadeRuns, hash, modules, rgb, type RGB, type Style, type Styles } from "./facade-style";

/** Growing buffers shared by every call. The batch copies them, so views are enough. */
export class Buffers {
  pos = new Int16Array(4 * 40000); nor = new Int8Array(4 * 40000); a = new Uint8Array(4 * 40000); b = new Uint8Array(4 * 40000); c = new Uint16Array(4 * 40000); idx = new Uint32Array(60000);
  n = 0; i = 0; x0 = 1e9; x1 = -1e9; z0 = 1e9; z1 = -1e9; y1 = 0;
  reset() { this.n = this.i = this.y1 = 0; this.x0 = this.z0 = 1e9; this.x1 = this.z1 = -1e9; }
  room(v: number, t: number) {
    const grow = <T extends Int16Array | Int8Array | Uint8Array | Uint16Array | Uint32Array>(o: T, need: number): T => { if (o.length >= need) return o; const q = new (o.constructor as new (n: number) => T)(Math.max(need, o.length * 2)); q.set(o as never); return q; };
    const q = (this.n + v) * 4; this.pos = grow(this.pos, q); this.nor = grow(this.nor, q); this.a = grow(this.a, q); this.b = grow(this.b, q); this.c = grow(this.c, q); this.idx = grow(this.idx, this.i + t);
  }
  sphere() { const s = new Sphere(new Vector3((this.x0 + this.x1) / 2, this.y1 / 2, (this.z0 + this.z1) / 2)); s.radius = Math.hypot(this.x1 - this.x0, this.y1, this.z1 - this.z0) / 2 + 100; return s; }
}
const B = new Buffers();
let rx = new Float32Array(256), rz = new Float32Array(256), start = new Float32Array(256), total = new Float32Array(256);

// Optional bake_city.py arrays. bn/bv/be/bb still describe just the exterior.
// bho[b..b+1] selects the building's holes, bhi[h..h+1] selects each hole's
// vertex pairs in bhv. Both prefix arrays include a final exclusive end.
// bhv uses the same chunk-relative 2 cm units as bv. Either winding is OK.
type Footprints = ChunkArrays & { bho?: Uint32Array; bhi?: Uint32Array; bhv?: Int16Array };

/** Keep the integer grid through triangulation. Reverse edges, including their
 * metadata, so (dz, -dx) points out of the solid on both sides of a courtyard. */
function appendRing(points: Int16Array, begin: number, end: number, flat: number[], edges?: number[]) {
  if (!(end - begin >= 3 && end * 2 <= points.length)) return false;
  let area = 0;
  for (let i = begin, j = end - 1; i < end; j = i++) {
    area += points[2 * j] * points[2 * i + 1] - points[2 * i] * points[2 * j + 1];
  }
  if (!area) return false;
  // Only the exterior has per-edge be/bb records.
  const reverse = edges ? area < 0 : area > 0;
  for (let n = 0; n < end - begin; n++) {
    const i = reverse ? end - 1 - n : begin + n, j = i + 1 === end ? begin : i + 1;
    // Ignore collapsed segments, including an explicitly repeated first point.
    if (points[2 * i] === points[2 * j] && points[2 * i + 1] === points[2 * j + 1]) continue;
    const a = reverse ? j : i;
    flat.push(points[2 * a], points[2 * a + 1]);
    edges?.push(i);
  }
  return true;
}

/** Radius wholly on the roof, accounting for reentrant corners and light wells. */
function clearance(x: number, z: number, flat: number[], holes: number[]) {
  let onRoof = false, nearest = Infinity;
  for (let r = 0; r <= holes.length; r++) {
    const first = r ? holes[r - 1] : 0, end = holes[r] ?? flat.length / 2;
    for (let i = first, j = end - 1; i < end; j = i++) {
      const ax = flat[j * 2] / 50, az = flat[j * 2 + 1] / 50;
      const dx = flat[i * 2] / 50 - ax, dz = flat[i * 2 + 1] / 50 - az;
      if ((az > z) !== (az + dz > z) && x < ax + (z - az) * dx / dz) onRoof = !onRoof;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      nearest = Math.min(nearest, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
  }
  return onRoof ? nearest - .05 : 0;
}

function vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, up: number, low: number, cls: number, flag: number, tint: RGB, kind: number, u: number, H: number, seed: number) {
  const o = B.n * 4, X = Math.round(x * 50), Y = Math.round(y * 50), Z = Math.round(z * 50);
  B.pos[o] = X; B.pos[o + 1] = Y; B.pos[o + 2] = Z; B.nor[o] = nx * 127; B.nor[o + 1] = ny * 127; B.nor[o + 2] = nz * 127;
  B.a[o] = up; B.a[o + 1] = low; B.a[o + 2] = cls; B.a[o + 3] = flag; B.b[o] = tint[0]; B.b[o + 1] = tint[1]; B.b[o + 2] = tint[2]; B.b[o + 3] = kind;
  B.c[o] = Math.max(0, Math.min(65535, Math.round(u * 1600))); B.c[o + 1] = Math.round(H * 10); B.c[o + 2] = 0; B.c[o + 3] = seed;
  if (X < B.x0) B.x0 = X; if (X > B.x1) B.x1 = X; if (Z < B.z0) B.z0 = Z; if (Z > B.z1) B.z1 = Z; if (Y > B.y1) B.y1 = Y;
  return B.n++;
}
const tris = (...v: number[]) => { for (const q of v) B.idx[B.i++] = q; };
/** Upright rectangle from a to b, seen from the side of the normal. u grows to the right of the viewer. */
function wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, ua: number, ub: number, up: number, low: number, cls: number, flag: number, tint: RGB, H: number, seed: number) {
  const dx = Math.round(bx * 50) - Math.round(ax * 50), dz = Math.round(bz * 50) - Math.round(az * 50);
  if (!(Math.round(y1 * 50) > Math.round(y0 * 50)) || (!dx && !dz)) return;
  const l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l, v = (x: number, y: number, z: number, u: number) => vertex(x, y, z, nx, 0, nz, up, low, cls, flag, tint, 0, u, H, seed);
  B.room(4, 6); const i = v(ax, y0, az, ua); v(ax, y1, az, ua); v(bx, y0, bz, ub); v(bx, y1, bz, ub); tris(i, i + 1, i + 2, i + 2, i + 1, i + 3);
}
function block(cx: number, cz: number, ux: number, uz: number, w: number, d: number, y0: number, y1: number, s: Style, tint: RGB, roof: RGB, seed: number, layer = s.blank) {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + ux * a * w + -uz * b * d, cz + uz * a * w + ux * b * d]);
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; wall(a[0], a[1], b[0], b[1], y0, y1, 0, Math.hypot(a[0] - b[0], a[1] - b[1]) / 10, layer, layer, 1, 0, tint, y1, seed); }
  B.room(4, 6); const v = c.map((p) => vertex(p[0], y1, p[1], 0, 1, 0, s.blank, s.blank, 2, 0, roof, 2, 0, y1, seed)); tris(v[0], v[2], v[1], v[0], v[3], v[2]);
}
export function inside(x: number, z: number, k: number, X: Float32Array, Z: Float32Array) {
  let c = false; for (let i = 0, j = k - 1; i < k; j = i++) if (Z[i] > z !== Z[j] > z && x < ((X[j] - X[i]) * (z - Z[i])) / (Z[j] - Z[i]) + X[i]) c = !c; return c;
}
const PENT = [rgb("8f9596"), rgb("c9c2b4"), rgb("6f777b"), CONCRETE], PAD = rgb("5f6b62"), PADIN = rgb("d8d3c4");

function ringWalls(d: Footprints, edges: number[], k: number, H: number, seed: number, s: Style, styles: Styles, court: boolean) {
  const kindAt = (i: number) => court ? 3 : d.be[edges[i]];
  facadeRuns(rx, rz, k, kindAt, start, total);
  const flag = (s.shop ? 1 : 0) + (s.flood ? 2 : 0);
  for (let i = 0; i < k; i++) {
    const kind = kindAt(i); if (!kind) continue;
    const j = (i + 1) % k, len = Math.hypot(rx[j] - rx[i], rz[j] - rz[i]), T = total[i];
    const y0 = court ? 0 : Math.max(0, d.bb[edges[i]] / 10 - 1.3);
    const plain = kind === 1 || T < 1.9;
    const up = plain ? (kind === 1 ? s.blank : styles.stucco) : kind === 2 ? s.up : s.court;
    const low = !plain && kind === 2 ? s.low : up;
    const scale = plain ? .1 : modules(styles.layers[up], T) / T;
    wall(rx[i], rz[i], rx[j], rz[j], y0, court ? H - s.parapet : H,
      (T - start[i]) * scale, (T - start[i] - len) * scale, up, low, plain ? 1 : 0,
      kind === 3 ? flag & 2 : flag, kind === 1 ? s.party : s.tint, H, seed);
  }
}

/** Geometry of the buildings listed in `own`. `at` holds the first outer vertex of each building. */
export function meshBlock(d: Footprints, own: number[], at: Uint32Array, styles: Styles): BufferGeometry | null {
  B.reset();
  const flat: number[] = [], edges: number[] = [], holeIndices: number[] = [];
  for (const b of own) {
    const o = at[b], H = d.bh[b] / 10, seed = d.bs[b];
    flat.length = edges.length = holeIndices.length = 0;
    if (!(H >= .5) || !appendRing(d.bv, o, o + d.bn[b], flat, edges)) continue;
    const k = edges.length, s = styles.of(d, b);
    if (d.bho && d.bhi && d.bhv) {
      for (let h = d.bho[b]; h < d.bho[b + 1] && h + 1 < d.bhi.length; h++) {
        const offset = flat.length / 2;
        if (appendRing(d.bhv, d.bhi[h], d.bhi[h + 1], flat)) holeIndices.push(offset);
      }
    }
    const count = flat.length / 2, t = earcut(flat, holeIndices);
    if (!t.length) continue;
    // Process the exterior last, leaving its coordinates for the tower pass.
    for (let r = holeIndices.length; r >= 0; r--) {
      const first = r ? holeIndices[r - 1] : 0, n = (holeIndices[r] ?? count) - first;
      if (n > rx.length) {
        rx = new Float32Array(n); rz = new Float32Array(n);
        start = new Float32Array(n); total = new Float32Array(n);
      }
      for (let i = 0; i < n; i++) { rx[i] = flat[(first + i) * 2] / 50; rz[i] = flat[(first + i) * 2 + 1] / 50; }
      ringWalls(d, edges, n, H, seed, s, styles, r > 0);
    }
    // Roof, sunk behind the parapet. Test winding on the actual packed grid.
    const y = H - s.parapet, v0 = B.n;
    B.room(count, t.length);
    for (let i = 0; i < flat.length; i += 2) vertex(flat[i] / 50, y, flat[i + 1] / 50, 0, 1, 0, s.blank, s.blank, 2, 0, s.roof, s.roofKind, 0, H, seed);
    for (let i = 0; i < t.length; i += 3) {
      const p = t[i] * 2, q = t[i + 1] * 2, r = t[i + 2] * 2;
      const cross = (flat[q] - flat[p]) * (flat[r + 1] - flat[p + 1]) - (flat[q + 1] - flat[p + 1]) * (flat[r] - flat[p]);
      if (cross < 0) tris(v0 + p / 2, v0 + q / 2, v0 + r / 2);
      if (cross > 0) tris(v0 + p / 2, v0 + r / 2, v0 + q / 2);
    }
    if (H > 28) { // Machine rooms and helipads.
      let A = 0, cx = 0, cz = 0, e = 0, el = 0; for (let i = 0; i < k; i++) { const j = (i + 1) % k, c = rx[i] * rz[j] - rx[j] * rz[i]; A += c; cx += (rx[i] + rx[j]) * c; cz += (rz[i] + rz[j]) * c; const l = Math.hypot(rx[j] - rx[i], rz[j] - rz[i]); if (l > el) { el = l; e = i; } }
      if (A < 180 || !el) continue;
      cx /= 3 * A; cz /= 3 * A; A /= 2;
      const radius = clearance(cx, cz, flat, holeIndices);
      if (radius < 1.5) continue;
      const j = (e + 1) % k, ux = (rx[j] - rx[e]) / el, uz = (rz[j] - rz[e]) / el; let w = Math.sqrt(A) * (0.2 + 0.1 * hash(seed, 30)), dd = Math.sqrt(A) * (0.16 + 0.1 * hash(seed, 31));
      const fit = Math.min(1, radius / Math.hypot(w, dd)); w *= fit; dd *= fit;
      const h = 2.6 + 2.6 * hash(seed, 32), tone = PENT[Math.floor(hash(seed, 33) * 4)]; block(cx, cz, ux, uz, w, dd, y, H + h, s, tone, CONCRETE, seed);
      if (w > 5) block(cx + ux * w * 0.4, cz + uz * w * 0.4, ux, uz, w * 0.3, dd * 0.55, H + h, H + h + 2.2, s, PENT[2], CONCRETE, seed);
      const R = Math.min(9, Math.sqrt(A) * .3);
      if (H > 60 && A > 420 && radius >= R && (d.bf[b] & 1 || d.bz[b] === 5 || hash(seed, 34) < 0.45)) { // Helipad on its own slab.
        const Y = H + h + (w > 5 ? 2.9 : 0.7), ring = (r: number, q: number, c: RGB) => { B.room(17, 48); const m = vertex(cx, q, cz, 0, 1, 0, s.blank, s.blank, 2, 0, c, 2, 0, H, seed); for (let i = 0; i < 16; i++) vertex(cx + Math.cos(i * 0.3927) * r, q, cz + Math.sin(i * 0.3927) * r, 0, 1, 0, s.blank, s.blank, 2, 0, c, 2, 0, H, seed); for (let i = 0; i < 16; i++) tris(m, m + 1 + ((i + 1) % 16), m + 1 + i); };
        ring(R, Y, PAD); ring(R * 0.72, Y + 0.04, PADIN); ring(R * 0.62, Y + 0.08, PAD);
        // Orient the painted H with the long axis of the roof.
        const stripe = (a: number, b: number, l: number) => {
          B.room(4, 6);
          const v = B.n;
          for (const [u, v] of [[a, -l], [b, -l], [b, l], [a, l]]) {
            vertex(cx + R * (ux * u - uz * v), Y + .13, cz + R * (uz * u + ux * v), 0, 1, 0, s.blank, s.blank, 2, 0, PADIN, 2, 0, H, seed);
          }
          tris(v, v + 2, v + 1, v, v + 3, v + 2);
        };
        stripe(-.32, -.19, .42); stripe(.19, .32, .42); stripe(-.19, .19, .07);
        for (let i = 0; i < 16; i++) { const a = i * 0.3927, c = a + 0.3927; wall(cx + Math.cos(a) * R, cz + Math.sin(a) * R, cx + Math.cos(c) * R, cz + Math.sin(c) * R, Y - 0.7, Y, 0, 0.3, s.blank, s.blank, 1, 0, DARK, H, seed); }
      }
    }
  }
  if (!B.i) return null;
  const n = B.n * 4, g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(B.pos.subarray(0, n), 4)).setAttribute("normal", new BufferAttribute(B.nor.subarray(0, n), 4, true)).setAttribute("aFacade", new BufferAttribute(B.a.subarray(0, n), 4)).setAttribute("aTint", new BufferAttribute(B.b.subarray(0, n), 4, true)).setAttribute("aWall", new BufferAttribute(B.c.subarray(0, n), 4));
  g.setIndex(new BufferAttribute(B.idx.subarray(0, B.i), 1)); g.boundingSphere = B.sphere();
  return g;
}
