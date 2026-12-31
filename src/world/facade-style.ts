// Decides how each building looks. Everything derives from the seed that all
// the pieces of a building share, so the mesher and the detail pass agree.
import type { ChunkArrays } from "../core/types";
import type { Layer, Tone } from "./facade-material";

/** sRGB hex to bytes that hold sqrt(linear), which the shaders square. */
export const rgb = (h: string): [number, number, number] => [0, 2, 4].map((i) => Math.round(255 * Math.sqrt(Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)))) as [number, number, number];
const list = (s: string) => s.split(" ").map(rgb);
export type RGB = [number, number, number];

const CALM = list("ca6f4e dba552 ecd8ae a5b897 e2a498 9dbccb d88f6c f0e5cd b65a45 e6c380 92ae9c e8cdb4 c98b82 efe3cf b9c7b4 d9b7a2");
const BARRIO = list("3b95a0 dc5d45 eeb544 e294b2 74ad62 f2ead8 f5f1e6 bdb7ab aba59b 4a78b0 d8763c f0d283 8f67a0 efe9dc cbc4b4 e7a681 f4efe2 c9544e 5aa88f e9ddc4");
const TONES: Record<Tone, RGB[]> = {
  brick: list("a5533c 8f4230 b0604a 7d3a2c b8765a 9c4a34 e8dcc8 a5533c"),
  stone: list("bdb09a c9a593 d8c8a8 a99f90 c8b290 b7a598"),
  tezontle: list("8e3c33 7e3730 994a3c 733a35 a3523f"),
  pale: list("efe5d0 e8d8b8 f2efe6 e3d3b2 ecd3b0 c9d6c8 dfc8a4 bfd2da ecc9b4"),
  concrete: list("bcb09c cbbfaa a89c8a d6ccb8 c2ad90"),
  deco: list("a9c4b0 ecd9b0 e6b3a4 a9c3cf efe5cf d9c38a c4b6cb"),
  strong: BARRIO, stucco: CALM,
};
const CENTRO = list("a9503f cbb48e bda99a d9a68f e6d5b0 cb8d50 d8b66e b5a094 e0c39c 9c6a58");
// Curtain walls have no paint mask. Use their spare facade colour for glass
// finishes, in the same zone order as ChunkArrays.bz. Party walls keep paint.
const GLAZING = [
  list("d9b18a b58e74 a69488 849b98"), // Centro, bronze and smoke
  list("b6c1a2 b58d72 c7ad9a 759997"), // Roma
  list("86b3a4 92b8c5 a3aaa0 d3bda1"), // Condesa
  list("558897 819ab3 73aba3 cfa274 687580 b8c5ca"), // Reforma
  list("8caaa0 a2a8aa 7393a3 c19d81"), // Other barrios
  list("758290 91adbb 67897b c0ae96 a5c8c8"), // Polanco
];
export const CREAM = rgb("ecdfc6"), CONCRETE = rgb("b3aca0"), DARK = rgb("33383b"), WHITE = rgb("f1ede4");
const TRIMS = list("ecdfc6 f1ede4 d9c9ab c9bca6");
const RAW = list("c2bbb0 b3aca1 cec7ba"), STAINED = list("e6dfd0 ddd3c0 efe9dc cfc6b6"), BLOCK = list("a8664c b07a5e 9c5a44 c2a48c"), ROOFS = [list("a8483a b2543f 9a4638"), list("e2ded4 d6d2c8"), list("a09a90 b0a99e 8f8a82"), list("8c857a 7d776d")];

export function hash(seed: number, k: number) { let h = Math.imul(seed + 1 + k * 7919, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export const pick = <T>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))];

export interface Style {
  up: number; low: number; court: number; blank: number; // Layers.
  tint: RGB; party: RGB; trim: RGB; roof: RGB; roofKind: number;
  shop: boolean; flood: boolean; tower: boolean; stoneRail: boolean;
  parapet: number; floors: number; scale: number; ground: number; // Whole upper floors, metres per kit metre, ground floor in kit metres.
}

export class Styles {
  private id: Record<string, number> = {}; readonly stucco: number;
  constructor(readonly layers: Layer[]) { layers.forEach((l, i) => (this.id[l.id] = i)); this.stucco = this.id.stucco; }
  private weighted(r: number, w: (l: Layer, i: number) => number) {
    let sum = 0; for (let i = 0; i < this.layers.length; i++) sum += w(this.layers[i], i);
    r *= sum; for (let i = 0; i < this.layers.length; i++) { r -= w(this.layers[i], i); if (r < 0) return i; }
    return this.id.casa;
  }
  of(d: ChunkArrays, b: number): Style {
    const s = d.bs[b], z = d.bz[b], H = Math.max(1, d.bh[b]) / 10, f = d.bf[b], L = this.layers, id = this.id, r = hash(s, 1), office = (f & 4) > 0;
    const shop = office || hash(s, 2) < [0.72, 0.42, 0.46, 0.42, 0.3, 0.3][z];
    let up: number; const corporate = (f & 1 && H > 25) || (f & 2 && H > 28 && r < 0.6) || (f & 1 && H > 11 && r < 0.45);
    // Portal de Mercaderes, between the Gran Hotel and the Majestic.
    // Source 1330981 is 28.9 m tall, just over the glass tower cutoff.
    if (z === 0 && s === 53922 && H === 28.9) up = id.centro_cantera;
    else if (corporate) up = pick([id.tower_teal, id.tower_dark, id.tower_fins, id.tower_teal, id.tower_dark, id.tower_ribbon], hash(s, 3));
    else if (H > 28) {
      const w = [[2, 5, 0.7, 0.6, 2], [0.8, 3, 0.8, 1, 5], [0.8, 2.5, 0.6, 1, 6], [2.2, 3.5, 1.8, 2, 2.5], [0.5, 4, 0.3, 0.8, 5], [2, 1.5, 1.6, 1.6, 4]][z], q = ["tower_teal", "tower_ribbon", "tower_dark", "tower_fins", "tower_resid"];
      let a = hash(s, 3) * w.reduce((x, y) => x + y, 0), i = 0; while (i < 4 && (a -= w[i]) > 0) i++; up = id[q[i]];
    } else if (H > 17 && r < 0.4) up = r < 0.18 ? id.tower_ribbon : id.tower_resid;
    else up = this.weighted(hash(s, 4), (l) => {
      if (!l.zone) return 0;
      const need = l.g + l.crown + (l.k > 1 ? l.f : 0); let w = l.zone[z];
      if (H < need * 0.9) w *= H < (l.g + l.crown) * 0.92 ? 0.12 : 0.5; if (H > 15 && l.k === 1) w *= 0.15; if (H < 9 && l.k > 1 && l.id !== "casa") w *= 0.6;
      return w;
    });
    const U = L[up], tower = !!U.tower;
    let low = up;
    if (!tower) {
      const fits = U.shop![shop ? 0 : 1] > 0, keep = fits && hash(s, 5) < (z === 0 || U.g > 5 ? 0.8 : 0.45);
      if (!keep) low = this.weighted(hash(s, 6), (l) => (l.w !== 10 && (U.w !== l.w || shop)) || l.g > H * 0.86 ? 0 : (l.shop?.[shop ? 0 : 1] ?? 0) * (0.25 + (l.zone?.[z] ?? 0)) * (l.tone === "stone" || l.tone === "tezontle" ? (U.tone === "stone" || U.tone === "tezontle" ? 3 : 0.15) : 1));
    }
    let tones = z === 0 && (U.tone === "stucco" || U.tone === "strong" || U.tone === "deco") ? CENTRO : z === 4 && U.tone === "stucco" ? BARRIO : U.tone ? TONES[U.tone] : tower ? (z === 0 ? [...CENTRO, ...TONES.pale] : hash(s, 13) < 0.42 ? CALM : [...TONES.pale, ...TONES.concrete]) : CALM;
    if ((z === 1 || z === 2) && U.tone === "strong") tones = CALM;
    const paint = pick(tones, hash(s, 7)), q = hash(s, 8), brick = q > 0.86, party = q < (tower ? 0.75 : 0.6) ? paint : brick ? pick(BLOCK, hash(s, 9)) : q < 0.74 ? pick(RAW, hash(s, 9)) : pick(STAINED, hash(s, 9));
    const curtain = up === id.tower_teal || up === id.tower_dark || up === id.tower_fins;
    const tint = curtain ? pick(GLAZING[z], hash(s, 14)) : paint;
    const k = hash(s, 10), roofKind = tower ? (k < 0.6 ? 2 : 3) : k < 0.46 ? 0 : k < 0.62 ? 1 : k < 0.86 ? 2 : 3;
    const G = L[low], n = Math.max(0, Math.floor((H - G.g - U.crown) / U.f + 0.5)), scale = Math.max(0.82, Math.min(1.3, H / (G.g + U.crown + n * U.f)));
    return {
      up, low, court: tower ? up : id.court, blank: brick ? id.tabique : id.stucco, tint, party, trim: pick(TRIMS, hash(s, 11)), roof: pick(ROOFS[roofKind], hash(s, 12)), roofKind,
      shop, flood: z === 0 || (f & 1) > 0, tower, stoneRail: U.id === "centro_cantera", parapet: H > 28 ? 1.1 : H < 3.4 ? 0.3 : 0.8, floors: n, scale, ground: G.g,
    };
  }
}

/** Neighbouring walls of one class that read as one facade. Fills `run` per edge with start and length. */
export function facadeRuns(ax: Float32Array, az: Float32Array, k: number, kind: (i: number) => number, start: Float32Array, total: Float32Array) {
  const dx = (i: number) => ax[(i + 1) % k] - ax[i], dz = (i: number) => az[(i + 1) % k] - az[i], len = (i: number) => Math.hypot(dx(i), dz(i)) || 1e-3;
  const joins = (i: number, j: number) => kind(i) === kind(j) && (dx(i) * dx(j) + dz(i) * dz(j)) / (len(i) * len(j)) > 0.88;
  let first = 0; for (let i = 0; i < k; i++) if (!joins((i + k - 1) % k, i)) { first = i; break; }
  for (let q = 0; q < k; ) {
    let n = 1, sum = len((first + q) % k); start[(first + q) % k] = 0;
    while (q + n < k && joins((first + q + n - 1) % k, (first + q + n) % k)) { start[(first + q + n) % k] = sum; sum += len((first + q + n) % k); n++; }
    for (let i = 0; i < n; i++) total[(first + q + i) % k] = sum;
    q += n;
  }
}
/** Modules of a layer along a run of L metres, whole bays only. Short walls show a slice of the module. */
export function modules(l: Layer, L: number) {
  const bay = l.w / l.bays, n = L / bay;
  if (l.bays === 1 && n < 0.72) return n;
  return Math.max(1, Math.round(n)) / l.bays;
}
