// Decides what stands where. Reads the baked props of a chunk and adds the small
// life of the streets: bins, cones, bollards, shelters, wires, paper garlands.
import { inLoadingBay } from "./orizaba";
import { GROUND, PROP, type Chunk, type Edge, type Game } from "../core/types";
import type { PropSet } from "./landmarks";
import { lampSeed } from "./furniture-material";

/** One thing on the pavement: a kind of KINDS, position, heading and scale. */
export const STRIDE = 5; // x, y, z, rot, scale
export type Post = { id: number; x: number; y: number; z: number; rot: number; drops: number[] | null };
export type Garland = { ax: number; ay: number; az: number; bx: number; by: number; bz: number; seed: number };
export type Fountain = { x: number; y: number; z: number; r: number };
export interface Block { kind: Uint8Array; data: Float32Array; n: number; x: number; z: number; posts: Post[]; garlands: Garland[]; fountains: Fountain[] }

/** Models (nearest level first), metres where each level ends, and the light it carries. */
export type Kind = { models: string; far: number[]; light?: { y: number; z: number; tone: number; glow: number; pool: [number, number]; night?: boolean }; steam?: [number, number, number, number]; near?: number };
export const KINDS: Kind[] = [
  { models: "lamp_reforma", far: [60, 450], light: { y: 4.35, z: 0, tone: 0, glow: 2.5, pool: [8.5, 8.5] } },
  { models: "lamp_centro", far: [60, 450], light: { y: 4.3, z: 0, tone: 0, glow: 2.3, pool: [8, 8] } },
  { models: "lamp_modern", far: [60, 450], light: { y: 8.0, z: 1.8, tone: 0.15, glow: 2.6, pool: [14, 10] } },
  { models: "post", far: [60, 450], light: { y: 7.05, z: 1.35, tone: 0.85, glow: 2.3, pool: [11, 8.5] } },
  { models: "post_t", far: [60, 450], light: { y: 7.05, z: 1.35, tone: 0.85, glow: 2.3, pool: [11, 8.5] } },
  { models: "signal", far: [70, 300] },
  { models: "banca_alameda", far: [26, 130] },
  { models: "puesto_tacos_lona", far: [48, 230], light: { y: 2.0, z: 0.25, tone: 0.3, glow: 2.2, pool: [4.4, 4.0], night: true }, steam: [0.1, 1.15, -0.1, 1] },
  { models: "triciclo_tamales", far: [36, 180], light: { y: 1.9, z: 0, tone: 0.3, glow: 0.9, pool: [2.4, 2.4], night: true }, steam: [0.35, 1.6, 0, 0.9] },
  { models: "maceton_reforma", far: [30, 170] },
  { models: "bin", far: [110] },
  { models: "cone", far: [95] },
  { models: "bucket", far: [95] },
  { models: "crate", far: [95] },
  { models: "bollard", far: [22, 95] },
  { models: "parabus_reforma", far: [70, 300], light: { y: 2.25, z: 0, tone: 0, glow: 1.4, pool: [4, 3.2], night: true } },
  { models: "carro_organillero", far: [45, 160] },
  { models: "modulo_policia", far: [70, 260], light: { y: 2.7, z: 0.9, tone: 0, glow: 1.2, pool: [3, 3], night: true } },
  { models: "ecobici_bici", far: [24, 120] },
  { models: "mast", far: [500] },
  { models: "acceso_metro", far: [320], light: { y: 3.0, z: 0, tone: 0.1, glow: 1.6, pool: [4, 4], night: true } },
  { models: "ecobici_dock", far: [60, 240] },
  { models: "el_david", far: [90, 420] },
  { models: "kiosco_flores_cdmx", far: [70, 260], light: { y: 2.3, z: 0.6, tone: 0.1, glow: 1.8, pool: [4, 3.6], night: true } },
  { models: "metrobus_estacion", far: [600], light: { y: 3.6, z: 0, tone: 0, glow: 3, pool: [5, 17], night: true } },
  { models: "puesto_periodicos_cdmx", far: [70, 260], light: { y: 2.3, z: 0.6, tone: 0.1, glow: 1.6, pool: [3.6, 3.4], night: true } },
  { models: "toldo_tianguis_rosa", far: [70, 260], light: { y: 2.1, z: 0, tone: 0.3, glow: 1.2, pool: [3.4, 3.4], night: true } },
  { models: "totem_metro_cdmx", far: [320], light: { y: 3.8, z: 0, tone: 0.6, glow: 1.8, pool: [2.4, 2.4], night: true } },
];
const K = Object.fromEntries(KINDS.map((k, i) => [k.models, i])) as Record<string, number>;
export const LAMPS = 5, SIGNAL_KIND = K.signal, BOLLARD = K.bollard;

export const inCentro = (x: number, z: number) => x > 2130 && x < 4300 && z > -1750 && z < 700;
const inRoma = (x: number, z: number) => x > 60 && x < 1500 && z > 480 && z < 1900;
export const chance = (x: number, z: number, salt = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453; return v - Math.floor(v); };
const nameHash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return (h % 997) / 997; };
/** Hand placed: kind, x, z, heading. */
const EXTRA: [string, number, number, number][] = [
  // A tamalero in the plaza by Foto Roma. Keep the path past the benches open.
  ["triciclo_tamales", 903.572, 1212.957, .204],
  // Edificio Balmori forecourt. Leave the full sidewalk clear for the handoff.
  ["kiosco_flores_cdmx", 806.138, 948.125, -.92], ["maceton_reforma", 797.817, 949.861, .206],
  ["carro_organillero", 3548, -668, 0.4], ["carro_organillero", 2826, -845, 2.6], ["carro_organillero", 2478, -915, 0.2], ["carro_organillero", 3120, -712, 1.2],
  ["modulo_policia", 3562, -560, 1.2], ["modulo_policia", 3690, -690, -1.2], ["modulo_policia", 2700, -905, 1.6], ["modulo_policia", 70, 60, 0.8],
];

export class Placer {
  private posts = 0; private sets = new Map<string, [number, number, number, number, number][]>();
  constructor(private g: Game, props: PropSet[]) {
    const add = (k: number, x: number, z: number, rot: number, s: number) => { const q = Math.floor(x / 512) + "," + Math.floor(z / 512); (this.sets.get(q) ?? this.sets.set(q, []).get(q)!).push([k, x, z, rot, s]); };
    for (const p of props) if (K[p.id] !== undefined) for (const [x, z, h, s] of p.places) add(K[p.id], x, z, (-h * Math.PI) / 180, s);
    for (const [k, x, z, r] of EXTRA) add(K[k], x, z, r, 1);
  }
  build(c: Chunk): Block {
    const { g } = this, d = c.data, out: number[] = [], kinds: number[] = [], posts: Post[] = [], garlands: Garland[] = [];
    const cell = (x: number, z: number) => Math.round(x / 1.4) * 65536 + Math.round(z / 1.4), used = new Set<number>(), solid: number[] = [];
    const put = (k: number, x: number, z: number, rot: number, s = 1, y = g.collider.floor(x, z, 0.3)) => {
      if (g.arrivals?.reserved(x, z, 0, k, rot, s)) return;
      kinds.push(k); out.push(x, y, z, rot, s);
    };
    const wide = (x: number, z: number, r: number) => { for (let i = 0; i < solid.length; i += 2) if (Math.abs(solid[i] - x) < r && Math.abs(solid[i + 1] - z) < r) return false; return true; };
    const edges = g.graph.around(c.x, c.z, 256).filter((e) => { const x = (e.pts[0] + e.pts[e.pts.length - 2]) / 2, z = (e.pts[1] + e.pts[e.pts.length - 1]) / 2; return Math.floor(x / 512) === c.cx && Math.floor(z / 512) === c.cz; });
    const own = this.sets.get(c.cx + "," + c.cz) ?? [];
    for (const [k, x, z, rot, s] of own) { put(k, x, z, rot, s); solid.push(x, z); }
    const n = d.pk.length, at = (i: number) => [c.x + d.pp[i * 2] / 50, c.z + d.pp[i * 2 + 1] / 50, (d.pr[i] / 256) * Math.PI * 2, d.ps[i] / 100] as const;
    const kept: number[] = [];
    for (let i = 0; i < n; i++) { if (d.pk[i] < 20) { kept.push(c.x + d.pp[i * 2] / 50, c.z + d.pp[i * 2 + 1] / 50); } }
    // Shelters of Reforma, away from trunks.
    const shelters: number[] = [], p = { x: 0, z: 0, dx: 0, dz: 0 };
    for (const e of edges) {
      if (!e.name.includes("Reforma") || e.cls > 3 || e.length < 60) continue;
      let best = 1.3, bx = 0, bz = 0, br = 0;
      for (let s = 18; s < e.length - 18; s += 2.5) {
        g.graph.at(e, s, p); const o = e.half + 2.7, x = p.x - p.dz * o, z = p.z + p.dx * o; let room = 6;
        for (let i = 0; i < kept.length; i += 2) { const u = (kept[i] - x) * p.dx + (kept[i + 1] - z) * p.dz, v = -(kept[i] - x) * p.dz + (kept[i + 1] - z) * p.dx; room = Math.min(room, Math.max(Math.abs(u) - 1.6, Math.abs(v) - 0.4)); }
        if (room > best && g.collider.floor(x, z, 0.3) > 0.1 && g.collider.floor(x + p.dx * 2.4, z + p.dz * 2.4, 0.3) > 0.1 && g.collider.floor(x - p.dx * 2.4, z - p.dz * 2.4, 0.3) > 0.1) { best = room; bx = x; bz = z; br = Math.atan2(p.dz, -p.dx); }
      }
      if (best <= 1.3) continue;
      let near = false; for (let i = 0; i < shelters.length; i += 2) near ||= Math.hypot(shelters[i] - bx, shelters[i + 1] - bz) < 130;
      if (near) continue; shelters.push(bx, bz); solid.push(bx, bz); put(K.parabus_reforma, bx, bz, br);
    }
    for (let i = 0; i < n; i++) {
      const kind = d.pk[i]; if (kind < 20) continue;
      const [x, z, rot, s] = at(i), centro = inCentro(x, z);
      if (kind === PROP.LAMP || kind === PROP.REFORMA_LAMP) {
        let k = centro ? K.lamp_centro : K.lamp_reforma, size = s;
        if (kind === PROP.LAMP) { const q = g.graph.nearest(x, z, 26); k = !q || q.edge.cls <= 3 ? K.lamp_modern : lampSeed(x, z) < 0.24 ? K.post_t : K.post; }
        else if (!centro) { const q = g.graph.nearest(x, z, 26); if (q?.edge.name.includes("Reforma")) size *= 1.28; }
        if (!wide(x, z, 1.8)) continue;
        const y = g.collider.floor(x, z, 0.3); put(k, x, z, rot, size, y); used.add(cell(x, z));
        if (k === K.post || k === K.post_t) posts.push({ id: this.posts++, x, y, z, rot, drops: null });
        else if (chance(x, z, 3) < 0.3) { const bx = x + Math.cos(rot) * 1.3, bz = z - Math.sin(rot) * 1.3; if (g.collider.floor(bx, bz, 0.3) > 0.1) put(K.bin, bx, bz, rot); }
      } else if (kind === PROP.SIGNAL) put(K.signal, x, z, rot, s);
      else if (kind === PROP.BENCH || kind === PROP.PLANTER) { if (wide(x, z, 3.4)) put(kind === PROP.BENCH ? K.banca_alameda : K.maceton_reforma, x, z, rot, kind === PROP.PLANTER ? s * 1.05 : s); }
      else if (wide(x, z, 3.4)) { put(kind === PROP.TACOS ? K.puesto_tacos_lona : K.triciclo_tamales, x, z, rot, s); solid.push(x, z); }
    }
    // Places saved with cones, buckets and crates: gaps of one car in a parked row.
    for (let i = 0; i + 1 < d.cs.length; i++) {
      if (d.cr[i] !== d.cr[i + 1]) continue;
      const ax = c.x + d.cp[i * 2] / 50, az = c.z + d.cp[i * 2 + 1] / 50, bx = c.x + d.cp[i * 2 + 2] / 50, bz = c.z + d.cp[i * 2 + 3] / 50, l = Math.hypot(bx - ax, bz - az);
      if (l < 10.5 || l > 12.5 || chance(ax, az, 5) > 0.34 || inLoadingBay(ax, az)) continue;
      const q = chance(ax, az, 6), k = q < 0.45 ? K.cone : q < 0.8 ? K.bucket : K.crate, ux = (bx - ax) / l, uz = (bz - az) / l;
      for (const s of [-1.25, 1.2]) put(k, (ax + bx) / 2 + ux * s, (az + bz) / 2 + uz * s, q * 6 + s, 1, 0);
    }
    for (const e of edges) this.street(e, put, used, cell, garlands);
    return { kind: Uint8Array.from(kinds), data: Float32Array.from(out), n: kinds.length, x: c.x, z: c.z, posts, garlands, fountains: fountains(c) };
  }
  /** Bollards of the Centro and paper garlands from wall to wall. */
  private street(e: Edge, put: (k: number, x: number, z: number, r: number, s?: number, y?: number) => void, used: Set<number>, cell: (x: number, z: number) => number, garlands: Garland[]) {
    const { g } = this, h = nameHash(e.name || String(e.id)), mx = e.pts[0], mz = e.pts[1], centro = inCentro(mx, mz) && mx > 2700, p = { x: 0, z: 0, dx: 0, dz: 0 };
    if (e.cls > 5 || e.cls < 1 || !e.name) return;
    if (centro && h < 0.62) for (let s = 6; s < e.length - 6; s += 2.7) {
      g.graph.at(e, s, p);
      for (const side of [1, -1]) { const o = side * (e.half + 0.42), x = p.x - p.dz * o, z = p.z + p.dx * o; if (used.has(cell(x, z))) continue; const y = g.collider.floor(x, z, 0.3); if (y > 0.1 && y < 0.3) put(BOLLARD, x, z, 0, 1, y); }
    }
    if (e.cls < 3 || e.length < 40 || e.half > 7 || !((centro && h > 0.62) || (centro && h < 0.12) || (inRoma(mx, mz) && h < 0.13))) return;
    for (let s = 14, i = 0; s < e.length - 12; s += 8.5, i++) {
      g.graph.at(e, s, p); const skew = i % 2 ? 0.16 : -0.16, nx = -p.dz + p.dx * skew, nz = p.dx + p.dz * skew, R = 14;
      const a = g.collider.sweep(p.x, p.z, p.x + nx * R, p.z + nz * R, 7), b = g.collider.sweep(p.x, p.z, p.x - nx * R, p.z - nz * R, 7); if (a > 0.98 || b > 0.98 || (a + b) * R < 7) continue;
      const y = 6.3 + chance(p.x, p.z) * 0.7; garlands.push({ ax: p.x + nx * R * a, ay: y, az: p.z + nz * R * a, bx: p.x - nx * R * b, by: y + 0.3 * (i % 2), bz: p.z - nz * R * b, seed: chance(p.x, p.z, 2) });
    }
  }
}

/** Small round bodies of water are fountains. */
function fountains(c: Chunk): Fountain[] {
  const d = c.data, root = new Map<number, number>(), out: Fountain[] = [], find = (i: number): number => { let r = i; while (root.get(r) !== r) r = root.get(r)!; root.set(i, r); return r; };
  const spot = new Map<string, number>(), id = (i: number) => { const k = d.gp[i * 2] + "," + d.gp[i * 2 + 1], q = spot.get(k); if (q !== undefined) return q; spot.set(k, i); root.set(i, i); return i; };
  const tris: number[] = []; for (let t = 0; t < d.gi.length; t += 3) if (d.gm[d.gi[t]] === GROUND.WATER) tris.push(t);
  for (const t of tris) { const a = find(id(d.gi[t])); for (const k of [1, 2]) root.set(find(id(d.gi[t + k])), a); }
  const sum = new Map<number, number[]>();
  for (const t of tris) {
    const [i, j, k] = [d.gi[t] * 2, d.gi[t + 1] * 2, d.gi[t + 2] * 2], x = [d.gp[i], d.gp[j], d.gp[k]].map((v) => v / 50), z = [d.gp[i + 1], d.gp[j + 1], d.gp[k + 1]].map((v) => v / 50), a = Math.abs((x[1] - x[0]) * (z[2] - z[0]) - (x[2] - x[0]) * (z[1] - z[0])) / 2;
    const s = sum.get(find(id(d.gi[t]))) ?? [0, 0, 0, 1e9, 1e9, -1e9, -1e9, d.gy[d.gi[t]] / 100]; s[0] += a; s[1] += ((x[0] + x[1] + x[2]) / 3) * a; s[2] += ((z[0] + z[1] + z[2]) / 3) * a;
    s[3] = Math.min(s[3], ...x); s[4] = Math.min(s[4], ...z); s[5] = Math.max(s[5], ...x); s[6] = Math.max(s[6], ...z); sum.set(find(id(d.gi[t])), s);
  }
  for (const [a, x, z, x0, z0, x1, z1, y] of sum.values()) { const w = x1 - x0, h = z1 - z0; if (a > 5 && a < 500 && Math.max(w, h) < 2 * Math.min(w, h)) out.push({ x: c.x + x / a, y: y + 0.05, z: c.z + z / a, r: Math.min(w, h) / 2 }); }
  return out;
}
