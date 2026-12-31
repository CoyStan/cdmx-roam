// Street furniture models drawn by code: lamps, posts, signals, bins, cones and
// the monumental flagpole. Every vertex carries `tone`: gamma 2 colour and category.
import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";

export const CAT = { PLAIN: 0, GLASS: 1, METAL: 2, WARM: 3, TRIM: 4, LEAF: 5, TINT: 6, GLOBE: 7, RED: 8, YELLOW: 9, GREEN: 10, LED: 11, GOLD: 12 } as const;
type P3 = [number, number, number];
const TAU = Math.PI * 2;

export class Kit {
  pos: number[] = []; nor: number[] = []; tone: number[] = []; idx: number[] = [];
  private c = new Color();
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, t: number[]) {
    const l = Math.hypot(nx, ny, nz) || 1; this.pos.push(x, y, z); this.nor.push((nx / l) * 127, (ny / l) * 127, (nz / l) * 127); this.tone.push(...t); return this.pos.length / 3 - 1;
  }
  private t(hex: number, cat: number) { const c = this.c.setHex(hex); return [c.r, c.g, c.b].map((v) => Math.round(Math.sqrt(v) * 255)).concat(cat); }
  /** Box by centre and size, turned `ry` about its own axis. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: number, cat = 0, ry = 0, rx = 0) {
    const t = this.t(hex, cat), c = Math.cos(ry), s = Math.sin(ry), cx = Math.cos(rx), sxr = Math.sin(rx), turn = (a: P3): P3 => { const y1 = a[1] * cx - a[2] * sxr, z1 = a[1] * sxr + a[2] * cx; return [a[0] * c + z1 * s, y1, -a[0] * s + z1 * c]; };
    for (const [n, u, w] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]] as P3[][]) {
      const nn = turn(n as P3), b: number[] = [];
      for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = turn([((n[0] + u[0] * a + w[0] * d) * sx) / 2, ((n[1] + u[1] * a + w[1] * d) * sy) / 2, ((n[2] + u[2] * a + w[2] * d) * sz) / 2]); b.push(this.v(x + p[0], y + p[1], z + p[2], ...nn, t)); }
      this.idx.push(b[0], b[1], b[2], b[0], b[2], b[3]);
    }
    return this;
  }
  /** Turned profile [radius, height][] about a vertical axis. */
  lathe(x: number, z: number, profile: [number, number][], seg: number, hex: number, cat = 0, turn = 0) {
    const t = this.t(hex, cat);
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], dr = r1 - r0, dy = y1 - y0; if (Math.abs(dr) + Math.abs(dy) < 1e-6) continue;
      const first = this.pos.length / 3;
      for (let i = 0; i <= seg; i++) { const a = turn + (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a); this.v(x + c * r0, y0, z + s * r0, c * dy, -dr, s * dy, t); this.v(x + c * r1, y1, z + s * r1, c * dy, -dr, s * dy, t); }
      for (let i = 0; i < seg; i++) { const q = first + i * 2; if (r0 > 1e-4) this.idx.push(q, q + 1, q + 2); if (r1 > 1e-4) this.idx.push(q + 2, q + 1, q + 3); }
    }
    return this;
  }
  ball(x: number, y: number, z: number, r: number, seg: number, rings: number, hex: number, cat = 0, squash = 1) {
    const t = this.t(hex, cat), first = this.pos.length / 3;
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const b = (j / rings) * Math.PI, a = (i / seg) * TAU, n: P3 = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; this.v(x + n[0] * r, y + n[1] * r * squash, z + n[2] * r, ...n, t); }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const q = first + j * (seg + 1) + i; if (j) this.idx.push(q, q + 1, q + seg + 1); if (j < rings - 1) this.idx.push(q + 1, q + seg + 2, q + seg + 1); }
    return this;
  }
  /** Pipe through points. `r` may change from end to end. */
  pipe(points: P3[], r0: number, r1: number, seg: number, hex: number, cat = 0) {
    const t = this.t(hex, cat), first = this.pos.length / 3, d = new Vector3(), u = new Vector3(), w = new Vector3();
    points.forEach((p, k) => {
      const a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)], r = r0 + ((r1 - r0) * k) / (points.length - 1);
      d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); u.set(0, 1, 0); if (Math.abs(d.y) > 0.92) u.set(1, 0, 0); u.cross(d).normalize(); w.crossVectors(d, u);
      for (let i = 0; i <= seg; i++) { const g = (i / seg) * TAU, c = Math.cos(g), s = Math.sin(g), nx = u.x * c + w.x * s, ny = u.y * c + w.y * s, nz = u.z * c + w.z * s; this.v(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny, nz, t); }
    });
    for (let k = 0; k + 1 < points.length; k++) for (let i = 0; i < seg; i++) { const q = first + k * (seg + 1) + i; this.idx.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
    return this;
  }
  /** Flat disc facing `+Z` or `-Z`. */
  disc(x: number, y: number, z: number, r: number, seg: number, hex: number, cat: number, face = 1) {
    const t = this.t(hex, cat), m = this.v(x, y, z, 0, 0, face, t); for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU * face; this.v(x + Math.cos(a) * r, y + Math.sin(a) * r, z, 0, 0, face, t); if (i) this.idx.push(m, m + i, m + i + 1); }
    return this;
  }
  geometry() { return furnitureGeometry(new Float32Array(this.pos), new Int8Array(this.nor), 3, new Uint8Array(this.tone), new Uint32Array(this.idx)); }
}

/** The one vertex layout of the batch. Triangles are wound by their normals. */
export function furnitureGeometry(pos: Float32Array, nor: Int8Array, step: 3 | 4, tone: Uint8Array, idx: Uint32Array | Uint16Array) {
  const n = pos.length / 3, normal = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) normal[i * 4 + k] = nor[i * step + k];
  const index = Uint32Array.from(idx);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const q = (a / 3) * step, r = (b / 3) * step, s = (c / 3) * step, d = (uy * vz - uz * vy) * (nor[q] + nor[r] + nor[s]) + (uz * vx - ux * vz) * (nor[q + 1] + nor[r + 1] + nor[s + 1]) + (ux * vy - uy * vx) * (nor[q + 2] + nor[r + 2] + nor[s + 2]);
    if (d < 0) { const t = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = t; }
  }
  const g = new BufferGeometry(); g.setIndex(new BufferAttribute(index, 1)); g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("normal", new BufferAttribute(normal, 4, true)); g.setAttribute("tone", new BufferAttribute(tone, 4, true));
  return g;
}

const OPAL = 0xfff3dc, IRON_GREEN = 0x1d3a2c, IRON_BLACK = 0x1c1e22, STEEL = 0x8b9196, CONCRETE = 0xa9a397;

/** Cast iron lamp of the Porfiriato. Arms run along X. */
function porfirian(near: boolean, iron: number, globes: 2 | 3) {
  const k = new Kit(), H = 4.1, arm = 0.62, r = 0.215;
  if (!near) {
    k.lathe(0, 0, [[0.24, 0], [0.24, 0.5], [0.1, 0.9], [0.06, H]], 5, iron, CAT.METAL).box(0, H - 0.18, 0, arm * 2, 0.07, 0.06, iron, CAT.METAL);
    for (const x of [-arm, arm]) k.ball(x, H + 0.14, 0, r, 6, 4, OPAL, CAT.GLOBE); if (globes === 3) k.ball(0, H + 0.72, 0, r * 1.15, 6, 4, OPAL, CAT.GLOBE);
    return k.geometry();
  }
  k.lathe(0, 0, [[0, 0.0], [0.33, 0], [0.33, 0.1], [0.27, 0.14], [0.27, 0.2], [0.2, 0.28], [0.17, 0.62], [0.215, 0.7], [0.215, 0.77], [0.13, 0.86], [0.1, 1.04], [0.125, 1.1], [0.125, 1.15], [0.085, 1.22]], 12, iron, CAT.METAL);
  k.lathe(0, 0, [[0.082, 1.2], [0.058, 2.9], [0.1, 2.96], [0.1, 3.02], [0.055, 3.1], [0.05, 3.5], [0.115, 3.6], [0.09, 3.72], [0.05, 3.8], [0.045, H - 0.05]], 10, iron, CAT.METAL);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785; k.pipe([[Math.cos(a) * 0.29, 0.12, Math.sin(a) * 0.29], [Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24], [Math.cos(a) * 0.17, 0.6, Math.sin(a) * 0.17]], 0.045, 0.02, 5, iron, CAT.METAL); }
  for (const s of [-1, 1]) {
    k.pipe([[0, 3.42, 0], [s * 0.2, 3.34, 0], [s * 0.42, 3.42, 0], [s * 0.58, 3.62, 0], [s * arm, H - 0.16, 0]], 0.036, 0.028, 6, iron, CAT.METAL);
    k.pipe([[s * 0.05, 3.72, 0], [s * 0.2, 3.76, 0], [s * 0.31, 3.68, 0], [s * 0.29, 3.56, 0], [s * 0.2, 3.56, 0], [s * 0.2, 3.63, 0]], 0.022, 0.014, 5, iron, CAT.METAL);
    k.lathe(s * arm, 0, [[0.02, H - 0.22], [0.05, H - 0.17], [0.12, H - 0.06], [0.13, H - 0.02], [0.1, H]], 8, iron, CAT.METAL).ball(s * arm, H + 0.15, 0, r, 12, 8, OPAL, CAT.GLOBE).lathe(s * arm, 0, [[0.07, H + 0.345], [0.05, H + 0.39], [0.015, H + 0.42], [0.0, H + 0.5]], 7, iron, CAT.METAL);
  }
  if (globes === 3) k.lathe(0, 0, [[0.045, H - 0.05], [0.05, H + 0.3], [0.13, H + 0.44], [0.14, H + 0.48], [0.1, H + 0.5]], 9, iron, CAT.METAL).ball(0, H + 0.72, 0, r * 1.15, 12, 8, OPAL, CAT.GLOBE).lathe(0, 0, [[0.08, H + 0.945], [0.05, H + 1.0], [0.02, H + 1.03], [0, H + 1.16]], 7, iron, CAT.METAL);
  else k.lathe(0, 0, [[0.045, H - 0.05], [0.07, H + 0.02], [0.03, H + 0.12], [0.055, H + 0.2], [0, H + 0.42]], 8, iron, CAT.METAL);
  return k.geometry();
}

export const MODERN = { y: 8.05, z: 1.75 }, POST = { y: 7.1, z: 1.35 };
/** Slim avenue lamp, the arm reaches over the road (+Z). */
function modern(near: boolean) {
  const k = new Kit(), { y, z } = MODERN;
  if (!near) return k.pipe([[0, 0, 0], [0, 7.3, 0], [0, y, 0.5], [0, y + 0.1, z - 0.3]], 0.09, 0.05, 4, STEEL, CAT.METAL).box(0, y + 0.08, z, 0.26, 0.09, 0.7, STEEL, CAT.METAL).box(0, y + 0.02, z, 0.2, 0.05, 0.52, OPAL, CAT.LED).geometry();
  k.box(0, 0.02, 0, 0.42, 0.05, 0.42, 0x55595d, CAT.METAL).lathe(0, 0, [[0.13, 0], [0.13, 0.9], [0.1, 1.0], [0.095, 1.02]], 10, 0x3b4146, CAT.METAL).pipe([[0, 1, 0], [0, 4, 0], [0, 6.9, 0], [0, 7.5, 0.07], [0, 7.9, 0.34], [0, y + 0.08, 0.8], [0, y + 0.12, z - 0.3]], 0.092, 0.045, 8, STEEL, CAT.METAL);
  k.box(0, y + 0.11, z - 0.05, 0.27, 0.07, 0.86, 0x767c82, CAT.METAL).box(0, y + 0.16, z - 0.16, 0.19, 0.07, 0.5, 0x5b6167, CAT.METAL).box(0, y + 0.055, z + 0.03, 0.21, 0.05, 0.58, OPAL, CAT.LED);
  return k.box(0, 2.6, 0.13, 0.34, 0.5, 0.03, 0xe9e6df, CAT.PLAIN).geometry();
}
/** Concrete post of the barrios: crossarm, transformer, coils of cable and an orange lamp. */
function post(near: boolean, transformer: boolean) {
  const k = new Kit(), { y, z } = POST;
  k.lathe(0, 0, [[0.17, 0], [0.095, 9.4], [0, 9.42]], near ? 8 : 4, CONCRETE, CAT.PLAIN);
  k.box(0, 8.95, 0.1, 0.1, 0.12, 2.0, 0x6d5b46, CAT.PLAIN).pipe([[0, y - 0.7, 0.08], [0, y - 0.15, 0.5], [0, y + 0.06, z - 0.25]], 0.032, 0.028, near ? 6 : 3, STEEL, CAT.METAL).box(0, y + 0.08, z, 0.24, 0.13, 0.56, 0x6a7076, CAT.METAL).box(0, y - 0.01, z + 0.04, 0.18, 0.08, 0.36, 0xffd9a0, CAT.LED);
  if (!near) { if (transformer) k.lathe(0.42, 0, [[0, 6.1], [0.27, 6.12], [0.27, 7.0], [0, 7.05]], 6, 0x9aa09f, CAT.METAL); return k.geometry(); }
  for (const s of [-0.8, -0.3, 0.45, 0.95]) k.lathe(0, s + 0.1, [[0.035, 9.0], [0.06, 9.05], [0.035, 9.09], [0.055, 9.13], [0, 9.2]], 6, 0x7a3f2c, CAT.GLASS);
  k.box(0, 5.55, 0, 0.3, 0.07, 0.3, 0x55595d, CAT.METAL).box(0, 6.05, 0, 0.28, 0.06, 0.28, 0x55595d, CAT.METAL).box(0.02, 5.2, -0.2, 0.32, 0.42, 0.16, 0x25272a, CAT.TRIM).box(-0.16, 4.6, 0, 0.14, 0.3, 0.24, 0x9b9d9c, CAT.PLAIN);
  // Spare cable tied in loops, as the phone companies leave it.
  for (const [x, yy, r, s] of [[0.15, 5.55, 0.3, 0], [0.18, 5.45, 0.24, 0.6]]) { const p: P3[] = []; for (let i = 0; i <= 14; i++) { const a = (i / 14) * TAU; p.push([x + Math.sin(a * 2) * 0.02, yy + Math.cos(a) * r, Math.sin(a) * r * 0.8 + s * 0.1]); } k.pipe(p, 0.022, 0.022, 4, 0x17181a, CAT.TRIM); }
  if (transformer) k.lathe(0.44, 0, [[0, 6.08], [0.27, 6.1], [0.29, 6.16], [0.29, 6.98], [0.31, 7.0], [0.24, 7.1], [0, 7.14]], 12, 0xa8aeac, CAT.METAL).lathe(0.36, 0.1, [[0.04, 7.08], [0.05, 7.2], [0.03, 7.34], [0, 7.36]], 6, 0x7a3f2c, CAT.GLASS).lathe(0.5, -0.1, [[0.04, 7.08], [0.05, 7.2], [0.03, 7.34], [0, 7.36]], 6, 0x7a3f2c, CAT.GLASS).box(0.18, 6.55, 0, 0.2, 0.1, 0.12, 0x55595d, CAT.METAL).box(0.44, 6.55, 0.29, 0.22, 0.16, 0.02, 0xe8c327, CAT.PLAIN);
  return k.geometry();
}

export const SIGNAL_HEAD = { x: -4.6, y: 5.35, z: 0.23, side: 3.1 }; // Lit lenses: red on top, 0.34 m apart.
/** Mast on the right kerb. The arm reaches over the lanes (-X) and the lenses look at the drivers (+Z). */
function signal(near: boolean) {
  const k = new Kit(), seg = near ? 9 : 4, G = 0x3c4a42;
  k.lathe(0, 0, [[0.2, 0], [0.2, 0.35], [0.12, 0.45], [0.085, 6.0], [0, 6.05]], seg, G, CAT.METAL).pipe([[0, 5.7, 0], [-1.2, 6.0, 0], [-3.0, 6.12, 0], [-5.0, 6.14, 0]], 0.065, 0.045, near ? 7 : 3, G, CAT.METAL);
  const head = (x: number, y: number) => {
    k.box(x, y, 0, 0.62, 1.32, 0.03, 0xe3b21b, CAT.PLAIN).box(x, y, 0.1, 0.36, 1.08, 0.2, 0x16181a, CAT.TRIM);
    [CAT.RED, CAT.YELLOW, CAT.GREEN].forEach((c, i) => {
      const yy = y + 0.34 - i * 0.34, hex = [0xff2a1a, 0xffb400, 0x19ff7a][i]; k.disc(x, yy, 0.212, 0.125, near ? 14 : 6, hex, c);
      if (near) for (const s of [-1, 0, 1]) k.box(x + s * 0.115, yy + 0.125 - Math.abs(s) * 0.045, 0.28, s ? 0.02 : 0.22, s ? 0.12 : 0.02, 0.15, 0x16181a, CAT.TRIM, 0, 0);
    });
  };
  head(SIGNAL_HEAD.x, SIGNAL_HEAD.y); head(0.02, SIGNAL_HEAD.side); k.box(-0.0, SIGNAL_HEAD.side, -0.02, 0.1, 1.0, 0.16, G, CAT.METAL);
  if (near) k.box(-2.4, 5.68, 0.03, 1.7, 0.42, 0.03, 0x0f7a4b, CAT.PLAIN).box(-2.4, 5.76, 0.05, 1.2, 0.09, 0.01, 0xf1f3ee, CAT.PLAIN).box(-2.4, 5.6, 0.05, 0.8, 0.06, 0.01, 0xf1f3ee, CAT.PLAIN).box(0.17, 1.35, 0.02, 0.18, 0.3, 0.14, 0xe3b21b, CAT.PLAIN);
  return k.geometry();
}
function bin() { // Organic and inorganic waste.
  const k = new Kit(); k.box(0, 0.9, 0, 0.06, 0.9, 0.06, IRON_BLACK, CAT.METAL).box(0, 1.28, 0, 1.0, 0.05, 0.08, IRON_BLACK, CAT.METAL).box(0, 0.45, 0, 0.06, 0.9, 0.06, IRON_BLACK, CAT.METAL);
  [0x2f7d46, 0x6f757a].forEach((c, i) => { const x = i ? 0.28 : -0.28; k.lathe(x, 0, [[0, 0.42], [0.17, 0.42], [0.215, 1.05], [0.225, 1.08], [0.19, 1.09], [0.17, 1.0], [0, 0.98]], 10, c, CAT.PLAIN).box(x, 0.78, 0.2, 0.18, 0.18, 0.015, 0xf0efe8, CAT.PLAIN); });
  return k.geometry();
}
const cone = () => new Kit().box(0, 0.025, 0, 0.4, 0.05, 0.4, 0xe2571a, CAT.PLAIN).lathe(0, 0, [[0.155, 0.05], [0.117, 0.28]], 10, 0xf2641d).lathe(0, 0, [[0.117, 0.28], [0.086, 0.46]], 10, 0xf4f1ea).lathe(0, 0, [[0.086, 0.46], [0.035, 0.74], [0, 0.745]], 10, 0xf2641d).geometry();
/** Paint bucket full of cement with a stick: the kerb is taken. */
const bucket = () => new Kit().lathe(0, 0, [[0.13, 0], [0.165, 0.34], [0.175, 0.35], [0.175, 0.37], [0.15, 0.37], [0.145, 0.33], [0, 0.33]], 11, 0xffffff, CAT.TINT).pipe([[0, 0.3, 0], [0.03, 0.8, 0.02], [0.05, 1.25, 0.05]], 0.022, 0.02, 5, 0x9c6b3c).box(0.05, 1.12, 0.05, 0.3, 0.22, 0.02, 0xe8432e, CAT.PLAIN, 0.4).geometry();
const crate = () => new Kit().box(0, 0.17, 0, 0.48, 0.3, 0.34, 0xffffff, CAT.TINT).box(0, 0.325, 0, 0.42, 0.012, 0.28, 0x2a2622, CAT.TRIM).box(0, 0.24, 0, 0.5, 0.035, 0.36, 0xf4efe6, CAT.PLAIN).geometry();
/** Black iron bollard of the Centro. */
const bollard = (near: boolean) => near ? new Kit().lathe(0, 0, [[0.115, 0], [0.115, 0.07], [0.075, 0.12], [0.062, 0.62], [0.085, 0.65], [0.085, 0.69], [0.05, 0.72]], 9, IRON_BLACK, CAT.METAL).ball(0, 0.79, 0, 0.082, 8, 6, IRON_BLACK, CAT.METAL).geometry() : new Kit().lathe(0, 0, [[0.09, 0], [0.065, 0.7], [0.08, 0.8], [0, 0.87]], 4, IRON_BLACK, CAT.METAL).geometry();

export const FLAG = { x: 3627, z: -626, height: 50 };
function flagpole() {
  const k = new Kit(), q = Math.PI / 4;
  // Square steps: a lathe of four sides turned 45 degrees.
  for (let i = 0; i < 4; i++) { const r = (5.4 - i * 0.95) * Math.SQRT2; k.lathe(0, 0, [[r, i * 0.24], [r, (i + 1) * 0.24], [r - 1.36, (i + 1) * 0.24]], 4, i % 2 ? 0xcfc3b0 : 0xd9cfbf, CAT.PLAIN, q); }
  k.lathe(0, 0, [[2.1, 0.96], [2.1, 1.12], [1.86, 1.2], [1.8, 2.7], [2.05, 2.84], [2.05, 3.02], [0, 3.06]], 4, 0xe6ddcd, CAT.PLAIN, q);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI * 0.5; k.box(Math.sin(a) * 1.3, 1.95, Math.cos(a) * 1.3, 1.5, 0.9, 0.05, 0x7a5a2c, CAT.GOLD, a); }
  k.lathe(0, 0, [[0.75, 3.02], [0.75, 3.2], [0.5, 3.4], [0.46, 3.6]], 20, 0x8a6a34, CAT.GOLD).lathe(0, 0, [[0.42, 3.4], [0.36, 16], [0.27, 32], [0.17, FLAG.height - 0.6]], 16, 0xf2f1ec, CAT.PLAIN);
  return k.lathe(0, 0, [[0.17, FLAG.height - 0.6], [0.3, FLAG.height - 0.5], [0.3, FLAG.height - 0.35], [0.12, FLAG.height - 0.25]], 14, 0xc89a2e, CAT.GOLD).ball(0, FLAG.height + 0.12, 0, 0.42, 14, 10, 0xd9a52f, CAT.GOLD).geometry();
}
/** Small mast for the plazas. */
const mast = () => new Kit().lathe(0, 0, [[0.5, 0], [0.5, 0.25], [0.32, 0.3], [0.32, 0.55], [0.12, 0.62], [0.08, 11.6], [0, 11.65]], 8, 0xeceae4, CAT.PLAIN).ball(0, 11.72, 0, 0.13, 8, 6, 0xd9a52f, CAT.GOLD).geometry();
/** Metal arch rack for the bikes. */
const rack = () => new Kit().pipe([[-0.3, 0, 0], [-0.3, 0.7, 0], [-0.18, 0.86, 0], [0.18, 0.86, 0], [0.3, 0.7, 0], [0.3, 0, 0]], 0.028, 0.028, 6, 0xb9bec2, CAT.METAL).geometry();

/** Geometry per model id, nearest level first. */
export function drawnModels(): Record<string, BufferGeometry[]> {
  return {
    lamp_reforma: [porfirian(true, IRON_GREEN, 3), porfirian(false, IRON_GREEN, 3)], lamp_centro: [porfirian(true, IRON_BLACK, 2), porfirian(false, IRON_BLACK, 2)],
    lamp_modern: [modern(true), modern(false)], post: [post(true, false), post(false, false)], post_t: [post(true, true), post(false, true)],
    signal: [signal(true), signal(false)], bin: [bin()], cone: [cone()], bucket: [bucket()], crate: [crate()], bollard: [bollard(true), bollard(false)], flagpole: [flagpole()], mast: [mast()], rack: [rack()],
  };
}
