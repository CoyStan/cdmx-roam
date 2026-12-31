// Low plants of the medians and the parks: clipped hedges along the lawns, agaves,
// flower beds and grass. Everything is found from the lawn polygons of each chunk.
import { BufferAttribute, BufferGeometry } from "three";
import type { Chunk } from "../core/types";
import { district } from "./ground-map";

export const HEDGE = 0, AGAVE = 1, ORANGE = 2, PINK = 3, WHITE = 4, SHRUB = 5;
let seed = 1; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

class Build {
  p: number[] = []; o: number[] = []; n: number[] = []; t: number[] = []; l: number[] = []; i: number[] = [];
  vertex(p: number[], n: number[], c: number[], layer: number, u = 0.5, v = 0, ao = 1, phase = 0) {
    const m = Math.hypot(n[0], n[1], n[2]) || 1; this.p.push(p[0] * 1000, p[1] * 1000, p[2] * 1000, 0); this.o.push(0, 0, 0, 0); this.n.push((n[0] / m) * 127, (n[1] / m) * 127, (n[2] / m) * 127, 0);
    this.t.push(...c.map((x) => 255 * Math.sqrt(Math.max(0, Math.min(1, x)))), layer); this.l.push(u * 255, v * 255, Math.min(1, ao) * 255, phase); return this.p.length / 4 - 1;
  }
  /** Square card of half side s around c, facing n, turned by a. */
  card(c: number[], n: number[], s: number, a: number, color: number[], layer: number, ao: number, light = n) {
    const m = Math.hypot(n[0], n[1], n[2]) || 1, d = n.map((x) => x / m), up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], r = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]], q = Math.hypot(r[0], r[1], r[2]); r.forEach((x, k) => (r[k] = x / q));
    const w = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]], ca = Math.cos(a) * s, sa = Math.sin(a) * s, ph = Math.floor(R() * 255), id: number[] = [];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const u = x * ca - y * sa, v = x * sa + y * ca; id.push(this.vertex([0, 1, 2].map((k) => c[k] + r[k] * u + w[k] * v), light, color, layer, (x + 1) / 2, (y + 1) / 2, ao, ph)); }
    this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]);
  }
  done() {
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(Int16Array.from(this.p), 4)); g.setAttribute("off", new BufferAttribute(Int16Array.from(this.o), 4)); g.setAttribute("normal", new BufferAttribute(Int8Array.from(this.n), 4));
    g.setAttribute("tint", new BufferAttribute(Uint8Array.from(this.t), 4)); g.setAttribute("leaf", new BufferAttribute(Uint8Array.from(this.l), 4)); g.setIndex(new BufferAttribute(Uint16Array.from(this.i), 1)); return g;
  }
}

function hedge(small: boolean, variant: number) {
  const b = new Build(), W = 0.62, D = 0.26, H = 0.46 + variant * .018, dark = [0.032, 0.066, 0.027]; seed = 71 + variant * 1789;
  for (const [n, a, c] of [[[0, 0, 1], [1, 0, 0], [0, 0, D]], [[0, 0, -1], [-1, 0, 0], [0, 0, -D]], [[0, 1, 0], [1, 0, 0], [0, 0, 0]], [[1, 0, 0], [0, 0, -1], [W, 0, 0]], [[-1, 0, 0], [0, 0, 1], [-W, 0, 0]]] as [number[], number[], number[]][]) {
    const flat = n[1] > 0.5, s = Math.abs(a[0]) > 0.5 ? W : D, id = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([x, y]) => b.vertex(flat ? [x * W, H, (0.5 - y) * 2 * D] : [c[0] + a[0] * x * s, y * H, c[2] + a[2] * x * s], n, dark, 4, 0.5, 0, 0.5 + 0.5 * y)); b.i.push(id[0], id[1], id[2], id[0], id[2], id[3]);
  }
  for (let k = 0, m = small ? 16 : 30; k < m; k++) {
    // Stagger sprays along the clipped rim and both faces. Keep the base
    // shaded and let a few new shoots stand above the top of the hedge.
    const top = k % 3 === 0, side = k % 3 === 1 ? 1 : -1;
    const x = ((Math.floor(k / 3) + R()) / Math.ceil(m / 3) * 2 - 1) * W;
    const y = top ? H + R() * .055 : .11 + R() * (H - .12), z = top ? (R() * 2 - 1) * D : side * D;
    const n = top ? [R() - .5, 1.2, R() - .5] : [R() - .5, .28, side];
    const tone = .74 + .53 * R();
    b.card([x, y, z], n, small ? .29 : .225, top ? R() * 6.3 : R() - .5,
      [.064 * tone, .133 * tone, .045 * tone], 1, mix(.36, 1, y / H), [n[0] * .5, n[1] + .4, n[2] * .7]);
  }
  return b.done();
}
function agave() {
  const b = new Build(); seed = 23;
  for (let k = 0; k < 19; k++) {
    const a = k * 2.39996, f = k / 18, el = mix(1.4, 0.32, f ** 0.7), L = mix(0.5, 0.86, f) * (0.9 + 0.2 * R()), c = Math.cos(a), s = Math.sin(a), tone = 0.85 + 0.3 * R(), col = [0.13 * tone, 0.215 * tone, 0.185 * tone], pale = [0.33, 0.35, 0.2];
    const at = (r: number, w: number, lift: number, e: number) => { const x = Math.cos(e) * r, y = Math.sin(e) * r + 0.05; return [c * x - s * w - c * Math.sin(e) * lift, y + Math.cos(e) * lift, s * x + c * w - s * Math.sin(e) * lift]; };
    const n = (w: number) => [-c * Math.sin(el) - s * w, Math.cos(el) + 0.25, -s * Math.sin(el) + c * w], v = [b.vertex(at(0.03, -0.05, 0, el), n(-0.5), col, 4, 0.5, 0, 0.35), b.vertex(at(0.03, 0.05, 0, el), n(0.5), col, 4, 0.5, 0, 0.35), b.vertex(at(L * 0.45, -0.085, 0.045, el), n(-0.7), pale, 4, 0.5, 0, 0.9), b.vertex(at(L * 0.45, 0, 0, el), n(0), col, 4, 0.5, 0, 0.8), b.vertex(at(L * 0.45, 0.085, 0.045, el), n(0.7), pale, 4, 0.5, 0, 0.9), b.vertex(at(L, 0, 0, el - 0.1), n(0), [0.16, 0.1, 0.05], 4)];
    b.i.push(v[0], v[3], v[2], v[0], v[1], v[3], v[1], v[4], v[3], v[2], v[3], v[5], v[3], v[4], v[5]);
  }
  return b.done();
}
function flowers(a: number[], z: number[]) {
  const b = new Build(); seed = 47;
  for (let k = 0; k < 7; k++) b.card([(R() - 0.5) * 0.7, 0.1 + R() * 0.08, (R() - 0.5) * 0.7], [R() - 0.5, 1, R() - 0.5], 0.26, R() * 6.3, [0.05, 0.12, 0.025], 1, 0.7, [0, 1, 0]);
  for (let k = 0; k < 13; k++) { const t = R(), s = 0.8 + 0.45 * R(); b.card([(R() - 0.5) * 0.8, 0.2 + R() * 0.16, (R() - 0.5) * 0.8], [R() - 0.5, 0.9, R() - 0.5], 0.2 + R() * 0.07, R() * 6.3, a.map((x, i) => mix(x, z[i], t) * s), 0, 1, [(R() - 0.5) * 0.6, 1, (R() - 0.5) * 0.6]); }
  return b.done();
}
function shrub() {
  const b = new Build(); seed = 91;
  for (let k = 0; k < 26; k++) { const u = R() * 6.283, v = R(), h = Math.sqrt(1 - v * v), n = [Math.cos(u) * h, v, Math.sin(u) * h], t = 0.75 + 0.55 * R(), bloom = R() < 0.2; b.card([n[0] * 0.5, 0.1 + n[1] * 0.62, n[2] * 0.5], [n[0] + R() - 0.5, n[1] + 0.3, n[2] + R() - 0.5], 0.3, R() * 6.3, bloom ? [0.62, 0.04, 0.2] : [0.075 * t, 0.15 * t, 0.032 * t], bloom ? 0 : 1, mix(0.45, 1, v), [n[0], n[1] + 0.3, n[2]]); }
  return b.done();
}
export const coverModels = (small: boolean) => [hedge(small, 0), agave(), flowers([0.86, 0.26, 0.015], [0.9, 0.42, 0.02]), flowers([0.75, 0.03, 0.2], [0.82, 0.16, 0.42]), flowers([0.8, 0.76, 0.7], [0.72, 0.55, 0.75]), shrub(), hedge(small, 1), hedge(small, 2)];
export function tuft() {
  const b = new Build(); seed = 13;
  for (let k = 0; k < 7; k++) {
    const a = R() * 6.283, r = R() * 0.13, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.09 + R() * 0.1, c = Math.cos(a + R()), s = Math.sin(a + R()), w = 0.011, lean = 0.03 + R() * 0.06, t = 0.8 + 0.5 * R(), g = [0.115 * t, 0.205 * t, 0.03 * t], n = [c * 0.4, 1, s * 0.4];
    const v = [b.vertex([x - s * w, -0.02, z + c * w], n, g, 5, 0.5, 0, 0.5, k * 30), b.vertex([x + s * w, -0.02, z - c * w], n, g, 5, 0.5, 0, 0.5, k * 30), b.vertex([x - s * w * 0.8 + c * lean * 0.4, y * 0.6, z + c * w * 0.8 + s * lean * 0.4], n, g, 5, 0.5, 0, 0.9, k * 30), b.vertex([x + s * w * 0.8 + c * lean * 0.4, y * 0.6, z - c * w * 0.8 + s * lean * 0.4], n, g, 5, 0.5, 0, 0.9, k * 30), b.vertex([x + c * lean, y, z + s * lean], n, g.map((q) => q * 1.3), 5, 0.5, 0, 1, k * 30)];
    b.i.push(v[0], v[1], v[2], v[1], v[3], v[2], v[2], v[3], v[4]);
  }
  return b.done();
}

const N = 1024;
/** Lawn of a chunk as a bitmap of half metres, and its low plants as x, z, turn, scale, kind. */
export class Lawn {
  bits = new Uint8Array((N * N) / 8); items: Float32Array; any = false;
  has(x: number, z: number) { const i = Math.floor((x - this.c.x + 256) * 2), j = Math.floor((z - this.c.z + 256) * 2); return i >= 0 && j >= 0 && i < N && j < N && (this.bits[(j * N + i) >> 3] & (1 << (i & 7))) !== 0; }
  constructor(private c: Chunk) {
    const d = c.data, p = d.gp, out: number[] = [], edges = new Map<number, number>();
    for (let t = 0; t < d.gi.length; t += 3) {
      if (d.gm[d.gi[t]] !== 3) continue; this.any = true;
      const v = [d.gi[t], d.gi[t + 1], d.gi[t + 2]], q = v.map((i) => [(p[i * 2] / 50 + 256) * 2, (p[i * 2 + 1] / 50 + 256) * 2]);
      for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], key = Math.min(a, b) * 65536 + Math.max(a, b); edges.set(key, (edges.get(key) ?? 0) + 1); }
      const lo = Math.min(q[0][1], q[1][1], q[2][1]), hi = Math.max(q[0][1], q[1][1], q[2][1]);
      for (let y = Math.max(0, Math.ceil(lo - 0.5)); y <= Math.min(N - 1, hi - 0.5); y++) {
        let l = 1e9, h = -1e9; const cy = y + 0.5;
        for (let k = 0; k < 3; k++) { const [ax, ay] = q[k], [bx, by] = q[(k + 1) % 3]; if (ay === by || cy < Math.min(ay, by) || cy > Math.max(ay, by)) continue; const x = ax + ((cy - ay) / (by - ay)) * (bx - ax); l = Math.min(l, x); h = Math.max(h, x); }
        for (let x = Math.max(0, Math.ceil(l - 0.5)); x <= Math.min(N - 1, h - 0.5); x++) this.bits[(y * N + x) >> 3] |= 1 << (x & 7);
      }
    }
    if (this.any) {
      const wide = this.bits.reduce((s, b) => s + (b ? 1 : 0), 0) / this.bits.length > 0.45; // Inside Chapultepec the undergrowth is loose.
      for (const [key, n] of edges) {
        if (n !== 1) continue;
        const a = Math.floor(key / 65536), b = key % 65536, ax = p[a * 2] / 50, az = p[a * 2 + 1] / 50, bx = p[b * 2] / 50, bz = p[b * 2 + 1] / 50, l = Math.hypot(bx - ax, bz - az);
        if (l < 0.7 || (Math.abs(ax) > 255.9 && Math.abs(bx) > 255.9) || (Math.abs(az) > 255.9 && Math.abs(bz) > 255.9)) continue;
        const dx = (bx - ax) / l, dz = (bz - az) / l, m = Math.max(1, Math.round(l / 1.2)), mx = c.x + (ax + bx) / 2, mz = c.z + (az + bz) / 2, side = this.has(mx - dz * 0.7, mz + dx * 0.7) ? 1 : -1, turn = Math.atan2(-dz, dx);
        for (let k = 0; k < m; k++) {
          const s = ((k + 0.5) / m) * l, x = c.x + ax + dx * s - dz * side * 0.5, z = c.z + az + dz * s + dx * side * 0.5, paseo = district(x, z) < 0.3, cell = hash(Math.floor(x / 17), Math.floor(z / 17));
          if (!this.has(x, z) || cell > (paseo ? 0.88 : wide ? 0.1 : 0.42)) continue;
          const variant = Math.floor(hash(z, x) * 3);
          out.push(x, z, turn, Math.min(1.12, l / m / 1.2 + 0.06), variant ? SHRUB + variant : HEDGE);
          const fx = x - dz * side * 1.0, fz = z + dx * side * 1.0; if (hash(Math.floor(x / 9) + 3, Math.floor(z / 9)) < (paseo ? 0.7 : 0.35) && this.has(fx, fz)) out.push(fx, fz, hash(x, z) * 6, 0.85 + hash(z, x) * 0.4, ORANGE + Math.floor(hash(Math.floor(x / 26), Math.floor(z / 26) + 9) * 3));
        }
      }
      for (let j = 0; j < 512; j += 3) for (let i = 0; i < 512; i += 3) {
        const x = c.x - 256 + i + hash(i, j + c.cx) * 3, z = c.z - 256 + j + hash(j, i + c.cz) * 3; if (!this.has(x, z)) continue;
        if (!this.has(x + 1.6, z) || !this.has(x - 1.6, z) || !this.has(x, z + 1.6) || !this.has(x, z - 1.6)) continue;
        const h = hash(x, z), paseo = district(x, z) < 0.3, patch = hash(Math.floor(x / 13), Math.floor(z / 13)); let kind = -1;
        if (paseo) kind = patch < 0.34 ? (h < 0.8 ? AGAVE : -1) : patch < 0.62 ? (h < 0.9 ? ORANGE + Math.floor(patch * 100) % 3 : -1) : h < 0.12 ? SHRUB : -1;
        else kind = patch < 0.05 ? (h < 0.8 ? ORANGE + Math.floor(patch * 60) % 3 : -1) : patch < 0.09 ? (h < 0.6 ? AGAVE : -1) : h < (wide ? 0.05 : 0.035) ? SHRUB : -1;
        if (kind >= 0) out.push(x, z, h * 60, 0.8 + hash(z, x) * 0.55, kind);
      }
    }
    this.items = Float32Array.from(out);
  }
}
export { hash };
