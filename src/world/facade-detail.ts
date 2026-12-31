// Everything that sticks out of a building, drawn only near the player:
// parapets, cornices, balconies, awnings, signs, murals and the life of the azoteas.
// aTone.rgb is sqrt(linear) colour over the signs atlas, aTone.a its glow at night.
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from "three";
import type { ChunkArrays, Tier } from "../core/types";
import type { RoofPlace } from "./rooftops";
import { shopEdge } from "../v2/scenes/shops";
import { inside } from "./facade-mesh";
import { CONCRETE, CREAM, DARK, facadeRuns, hash, modules, rgb, WHITE, type RGB, type Styles } from "./facade-style";

let CAP = 60000;
let pos = new Int16Array(CAP * 4), nor = new Int8Array(CAP * 4), uv = new Uint16Array(CAP * 2), tone = new Uint8Array(CAP * 4), idx = new Uint32Array(CAP * 5);
let n = 0, m = 0, x0 = 0, x1 = 0, z0 = 0, z1 = 0, y1 = 0;
const grow = () => { CAP *= 2; const p = pos, q = nor, u = uv, t = tone, i = idx; pos = new Int16Array(CAP * 4); pos.set(p); nor = new Int8Array(CAP * 4); nor.set(q); uv = new Uint16Array(CAP * 2); uv.set(u); tone = new Uint8Array(CAP * 4); tone.set(t); idx = new Uint32Array(CAP * 5); idx.set(i); };
type UV = [number, number, number, number]; // u0, v0 (top), u1, v1 (bottom) in atlas pixels of 2048.
type V3 = [number, number, number];
const PLAIN: UV = [1060, 1960, 1110, 2010], DOOR: UV = [1282, 1922, 1406, 2046], CAGE: UV = [1409, 1921, 1535, 2047], CLOTHES: UV = [1537, 1921, 1663, 2010], SOLAR: UV = [1666, 1922, 1790, 2046];
const BLOOM: UV = [1794, 1922, 1918, 2046], FERN: UV = [1922, 1922, 2046, 2046];
const GAS = rgb("d9d6cc"), STEEL = rgb("9aa1a3"), POT = rgb("a8583a"), W255: RGB = [255, 255, 255];

function put(p: V3, nx: number, ny: number, nz: number, u: number, v: number, c: RGB, glow: number) {
  if (n >= CAP - 8) grow();
  const o = n * 4, X = Math.round(p[0] * 50), Y = Math.round(p[1] * 50), Z = Math.round(p[2] * 50);
  pos[o] = X; pos[o + 1] = Y; pos[o + 2] = Z; nor[o] = nx * 127; nor[o + 1] = ny * 127; nor[o + 2] = nz * 127; uv[n * 2] = u * 31.999; uv[n * 2 + 1] = v * 31.999; tone[o] = c[0]; tone[o + 1] = c[1]; tone[o + 2] = c[2]; tone[o + 3] = glow;
  if (X < x0) x0 = X; if (X > x1) x1 = X; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; if (Y > y1) y1 = Y; n++;
}
/** a bottom left, b bottom right, c top right, d top left, seen from the front. */
function quad(a: V3, b: V3, c: V3, d: V3, t: UV, col: RGB, glow = 0) {
  const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = d[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2]; let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const i = n; put(a, nx, ny, nz, t[0], t[3], col, glow); put(b, nx, ny, nz, t[2], t[3], col, glow); put(c, nx, ny, nz, t[2], t[1], col, glow); put(d, nx, ny, nz, t[0], t[1], col, glow);
  idx[m++] = i; idx[m++] = i + 1; idx[m++] = i + 2; idx[m++] = i; idx[m++] = i + 2; idx[m++] = i + 3;
}
/** Seen from both sides. */
const sheet = (a: V3, b: V3, c: V3, d: V3, t: UV, col: RGB, glow = 0) => { quad(a, b, c, d, t, col, glow); quad(b, a, d, c, [t[2], t[1], t[0], t[3]], col, glow); };
/** A frame on a wall or a roof: o origin, r to the right of the viewer, f towards the viewer. */
interface Frame { x: number; z: number; rx: number; rz: number; fx: number; fz: number }
const at = (f: Frame, a: number, y: number, d: number): V3 => [f.x + f.rx * a + f.fx * d, y, f.z + f.rz * a + f.fz * d];
/** Box from a0 to a1 along, y0 to y1, d0 to d1 towards the viewer. faces: 1 front 2 top 4 bottom 8 sides 16 back. */
function box(f: Frame, a0: number, a1: number, b0: number, b1: number, d0: number, d1: number, c: RGB, faces = 15, t: UV = PLAIN, glow = 0) {
  if (faces & 1) quad(at(f, a0, b0, d1), at(f, a1, b0, d1), at(f, a1, b1, d1), at(f, a0, b1, d1), t, c, glow);
  if (faces & 2) quad(at(f, a0, b1, d1), at(f, a1, b1, d1), at(f, a1, b1, d0), at(f, a0, b1, d0), PLAIN, c);
  if (faces & 4) quad(at(f, a0, b0, d0), at(f, a1, b0, d0), at(f, a1, b0, d1), at(f, a0, b0, d1), PLAIN, c);
  if (faces & 8) { quad(at(f, a0, b0, d0), at(f, a0, b0, d1), at(f, a0, b1, d1), at(f, a0, b1, d0), t === DOOR ? PLAIN : t, c, glow); quad(at(f, a1, b0, d1), at(f, a1, b0, d0), at(f, a1, b1, d0), at(f, a1, b1, d1), t === DOOR ? PLAIN : t, c, glow); }
  if (faces & 16) quad(at(f, a1, b0, d0), at(f, a0, b0, d0), at(f, a0, b1, d0), at(f, a1, b1, d0), PLAIN, c);
}
function cylinder(f: Frame, y: number, r: number, l: number, c: RGB) { // Lying gas tank.
  const i = n; for (let s = 0; s <= 8; s++) { const a = s * 0.7854, u = Math.sin(a), v = Math.cos(a); for (const e of [-l / 2, l / 2]) { const p = at(f, e, y + r + u * r, v * r); put(p, f.fx * v, u, f.fz * v, 1085, 1985, c, 0); } }
  for (let s = 0; s < 8; s++) { const a = i + s * 2; idx[m++] = a; idx[m++] = a + 1; idx[m++] = a + 3; idx[m++] = a; idx[m++] = a + 3; idx[m++] = a + 2; }
  for (const e of [-1, 1]) { const o = n; put(at(f, (e * l) / 2 + e * r * 0.35, y + r, 0), f.rx * e, 0, f.rz * e, 1085, 1985, c, 0); for (let s = 0; s <= 8; s++) { const a = s * 0.7854; put(at(f, (e * l) / 2, y + r + Math.sin(a) * r, Math.cos(a) * r), f.rx * e, 0, f.rz * e, 1085, 1985, c, 0); } for (let s = 1; s <= 8; s++) { idx[m++] = o; idx[m++] = o + s; idx[m++] = o + s + 1; } }
  box(f, -l * 0.35, -l * 0.25, y - 0.15, y + r * 0.6, -r * 0.6, r * 0.6, DARK, 9); box(f, l * 0.25, l * 0.35, y - 0.15, y + r * 0.6, -r * 0.6, r * 0.6, DARK, 9);
}

const MAX = 256, ax = new Float32Array(MAX), az = new Float32Array(MAX), start = new Float32Array(MAX), total = new Float32Array(MAX);
const sign = (i: number): UV => [(i % 4) * 512 + 1, Math.floor(i / 4) * 128 + 1, (i % 4) * 512 + 511, Math.floor(i / 4) * 128 + 127];
const PAINTED = new Set(["tiendita", "taller", "condesa_cafe", "condesa_fluted", "roma_modern", "roma_brick", "roma_neoclassical", "centro_deco"]), FASCIA = [DARK, WHITE, CREAM, rgb("7a2f2a"), rgb("23493f"), rgb("2c4a66"), rgb("c99a3a"), rgb("8c4a2c")];
const RAIL = [1536, 1664, 1792];

export function meshDetail(d: ChunkArrays, own: number[], first: Uint32Array, styles: Styles, tier: Tier, place: RoofPlace): BufferGeometry | null {
  n = m = 0; x0 = z0 = 1e9; x1 = z1 = -1e9; y1 = 0;
  for (const b of own) {
    const k = d.bn[b], o = first[b], H = d.bh[b] / 10, seed = d.bs[b]; if (k < 3 || k > MAX || H < 2) continue;
    const s = styles.of(d, b), L = styles.layers[s.up], G = styles.layers[s.low]; let q = 50; const rnd = () => hash(seed + b * 31, q++);
    for (let i = 0; i < k; i++) { ax[i] = d.bv[(o + i) * 2] / 50; az[i] = d.bv[(o + i) * 2 + 1] / 50; }
    facadeRuns(ax, az, k, (i) => d.be[o + i], start, total);
    const frame = (i: number): Frame & { len: number } => { const j = (i + 1) % k, dx = ax[j] - ax[i], dz = az[j] - az[i], l = Math.hypot(dx, dz) || 1e-3; return { x: ax[j], z: az[j], rx: -dx / l, rz: -dz / l, fx: dz / l, fz: -dx / l, len: l }; };
    const fr: ReturnType<typeof frame>[] = []; for (let i = 0; i < k; i++) fr.push(frame(i));
    // Parapet: inner face and coping.
    const roof = H - s.parapet, t = s.tower ? 0.24 : 0.18;
    for (let i = 0; i < k; i++) {
      const f = fr[i], p = fr[(i + k - 1) % k], c = fr[(i + 1) % k]; // The previous edge meets at a (right end), the next one at b (left end).
      const inset = (g: Frame): [number, number] => { const c0 = 1 + f.fx * g.fx + f.fz * g.fz, w = -t / Math.max(0.35, c0); return [(f.fx + g.fx) * w, (f.fz + g.fz) * w]; };
      const pb = inset(c), pa = inset(p), j = (i + 1) % k, a: V3 = [ax[i] + pa[0], H, az[i] + pa[1]], e: V3 = [ax[j] + pb[0], H, az[j] + pb[1]];
      quad([ax[j], H, az[j]], [ax[i], H, az[i]], a, e, PLAIN, s.tower ? CONCRETE : s.trim); quad([a[0], roof, a[2]], [e[0], roof, e[2]], e, a, PLAIN, s.party);
    }
    const rail = s.stoneRail ? 2 : L.tone === "strong" || L.tone === "pale" ? 1 : 0, railColour: RGB = rail === 2 ? W255 : W255;
    for (let i = 0; i < k; i++) {
      const kind = d.be[o + i], f = fr[i], len = f.len; if (kind === 1) {
        // Painted walls.
        const low = d.bb[o + i] / 10, free = H - low - 1; if (len > 7 && free > 6.5 && rnd() < 0.09) { const w = Math.min(len - 1.2, free, 13), y = low + 0.8 + (free - w) * 0.5, a = len / 2, u = Math.floor(rnd() * 4) * 512; box(f, a - w / 2, a + w / 2, y, y + w, 0, 0.04, W255, 1, [u + 2, 1026, u + 510, 1534]); }
        continue;
      }
      if (kind !== 2 || total[i] < 1.9) continue;
      const T = total[i], left = T - start[i] - len; // Metres from the left end of the run to the left end of this wall.
      const mods = modules(L, T), per = T / mods, sc = s.scale, base = s.ground * sc, low = d.bb[o + i] / 10, endL = left < 0.05, endR = left + len > T - 0.05;
      const fancy = L.tone === "stone" || L.tone === "tezontle" || L.tone === "stucco" || L.tone === "brick" && L.g > 4, trim = L.tone === "stone" ? s.tint : L.tone === "pale" || L.tone === "concrete" ? s.trim : CREAM;
      const a0 = endL ? -0.2 : 0, a1 = len + (endR ? 0.2 : 0);
      if (!s.tower) {
        const yc = H - L.crown * sc; if (fancy) { box(f, a0, a1, yc + 0.02, yc + 0.17, 0, 0.22, trim, 15); box(f, a0, a1, yc + 0.17, yc + 0.32, 0, 0.42, trim, 15); } box(f, a0, a1, H - 0.1, H + 0.06, -0.02, fancy ? 0.2 : 0.1, trim, 15);
        if (s.floors > 0 && low < base) box(f, a0, a1, base - 0.04, base + 0.12, 0, fancy ? 0.2 : 0.1, trim, 15);
      } else { const yc = H - L.crown * sc; box(f, a0, a1, H - 0.18, H + 0.08, 0, 0.18, CONCRETE, 15); if (low < base) box(f, a0, a1, base - 0.1, base + 0.18, 0, 0.35, L.id === "tower_dark" ? DARK : CONCRETE, 15); if (L.id === "tower_fins" && len > 3) for (let x = ((-left % 1.25) + 1.25) % 1.25; x < len; x += 1.25) box(f, x - 0.06, x + 0.06, base, yc, 0, 0.45, WHITE, 9); }
      // Balconies in front of the painted ones.
      if (L.bal && tier !== "low" && s.floors > 0) for (let fl = 0; fl < Math.min(s.floors, tier === "high" ? 4 : 2); fl++) {
        const y = base + (fl * L.f + (L.sill ?? 0)) * sc; if (y - 1 < low || y > H - 2) continue;
        for (let mo = 0; mo < mods; mo++) for (const [p0, p1] of L.bal) {
          const g0 = (mo + p0 / L.w) * per - left, g1 = (mo + p1 / L.w) * per - left; if (g0 < 0.05 || g1 > len - 0.05) continue;
          const w = g1 - g0, h = 0.98 * sc, D = 0.62, u = Math.floor(hash(seed, fl * 7 + mo) * 6) * 128, r = RAIL[rail], cu = (x: number): UV => [u + 1, r + 1, u + 1 + Math.min(1500, x * 128), r + 127];
          box(f, g0 - 0.06, g1 + 0.06, y - 0.14, y, 0, D + 0.06, rail === 1 ? s.trim : trim, 15);
          sheet(at(f, g0, y, D), at(f, g1, y, D), at(f, g1, y + h, D), at(f, g0, y + h, D), cu(w), railColour);
          sheet(at(f, g0, y, 0), at(f, g0, y, D), at(f, g0, y + h, D), at(f, g0, y + h, 0), cu(D), railColour); sheet(at(f, g1, y, D), at(f, g1, y, 0), at(f, g1, y + h, 0), at(f, g1, y + h, D), cu(D), railColour);
          if (w < 4 && hash(seed, fl * 13 + mo * 5 + p0 * 3) < 0.4) { const c = g0 + w * (0.25 + 0.5 * hash(seed, fl + mo * 3 + p0)); box(f, c - 0.35, c + 0.35, y, y + 0.24, D - 0.28, D - 0.06, POT, 11); const b2 = hash(seed, mo + fl) < 0.5 ? BLOOM : FERN; sheet(at(f, c - 0.46, y + 0.16, D - 0.16), at(f, c + 0.46, y + 0.16, D - 0.16), at(f, c + 0.46, y + 0.86, D - 0.1), at(f, c - 0.46, y + 0.86, D - 0.1), b2, W255); sheet(at(f, c - 0.4, y - 0.02, D + 0.09), at(f, c + 0.4, y - 0.02, D + 0.09), at(f, c + 0.4, y + 0.6, D + 0.02), at(f, c - 0.4, y + 0.6, D + 0.02), b2, W255); }
        }
      }
      // Shops.
      if (!s.shop || low > 1 || H < 2.9) continue;
      const slots = Math.max(1, Math.round(len / 4.8)), wide = len / slots; if (wide < 2.6) continue;
      // Register dimensional trade-specific bays instead of layering an
      // unrelated sign or blade over the kit's ground floor.
      if (shopEdge(d, b, o + i, len, Math.min(base, H) - 0.08, f)) continue;
      // Kits with a painted name keep it, or get a new fascia over the whole front.
      const named = PAINTED.has(G.id), fascia = named && hash(seed, 41) < 0.62, bare = named && !fascia, level = Math.min(base, H) * (s.tower ? 0.92 : 0.94);
      if (fascia) box(f, 0.05, len - 0.05, level - 0.98, level + 0.02, 0.02, 0.09, FASCIA[Math.floor(hash(seed, 42) * FASCIA.length)], 15);
      for (let q1 = 0; q1 < slots; q1++) {
        const c = (q1 + 0.5) * wide, top = level, r = bare ? 1 : fascia ? rnd() * 0.6 : rnd(), which = Math.floor(rnd() * 24), ws = Math.min(3.4, wide * 0.82), hs = ws / 4;
        if (s.tower && r > 0.35) continue;
        if (r < 0.5) box(f, c - ws / 2, c + ws / 2, top - hs, top, 0.05, 0.17, W255, 1, sign(which), 150), box(f, c - ws / 2, c + ws / 2, top - hs, top, 0.03, 0.17, DARK, 14);
        const ya = fascia ? top - 1.02 : r < 0.5 ? top - hs - 0.06 : bare ? top - 1 : top - 0.05, drop = 0.62, out = 1.25, wa = Math.min(wide - 0.3, 3.8);
        if (rnd() < 0.5 && ya > 2.9 && !s.tower) { // Toldo with its valance.
          const st = Math.floor(rnd() * 8) * 128, reps = 1; for (let g = 0; g < 2 * reps; g++) { const e0 = c - wa / 2 + (g * wa) / 2, e1 = e0 + wa / 2, uvs: UV = [st + 2, 1922, st + 126, 2030]; sheet(at(f, e0, ya - drop, out), at(f, e1, ya - drop, out), at(f, e1, ya, 0.05), at(f, e0, ya, 0.05), uvs, W255, 14); sheet(at(f, e0, ya - drop - 0.26, out), at(f, e1, ya - drop - 0.26, out), at(f, e1, ya - drop, out), at(f, e0, ya - drop, out), [st + 2, 1990, st + 126, 2046], W255, 10); }
          for (const e of [-1, 1]) { const g = c + (e * wa) / 2, i0 = n; put(at(f, g, ya, 0.05), f.rx * e, 0, f.rz * e, st + 8, 1960, W255, 0); put(at(f, g, ya - drop, out), f.rx * e, 0, f.rz * e, st + 24, 1990, W255, 0); put(at(f, g, ya - drop, 0.05), f.rx * e, 0, f.rz * e, st + 8, 1990, W255, 0); idx[m++] = i0; idx[m++] = i0 + 1; idx[m++] = i0 + 2; idx[m++] = i0; idx[m++] = i0 + 2; idx[m++] = i0 + 1; }
        }
        if (rnd() < 0.36 && H > 4) { // Blade sign over the pavement.
          const g = c + wide * 0.44, y = Math.min(top + 0.25, H - 1.2), u = Math.floor(rnd() * 8) * 256, face: UV = [u + 2, 770, u + 254, 1022], S = 0.85;
          box(f, g - 0.03, g + 0.03, y + S, y + S + 0.05, 0, 1.12, DARK, 15); quad(at(f, g - 0.06, y, 0.2), at(f, g - 0.06, y, 0.2 + S), at(f, g - 0.06, y + S, 0.2 + S), at(f, g - 0.06, y + S, 0.2), face, W255, 190); quad(at(f, g + 0.06, y, 0.2 + S), at(f, g + 0.06, y, 0.2), at(f, g + 0.06, y + S, 0.2), at(f, g + 0.06, y + S, 0.2 + S), face, W255, 190);
          quad(at(f, g - 0.06, y, 0.2 + S), at(f, g + 0.06, y, 0.2 + S), at(f, g + 0.06, y + S, 0.2 + S), at(f, g - 0.06, y + S, 0.2 + S), PLAIN, DARK); quad(at(f, g - 0.06, y, 0.2), at(f, g + 0.06, y, 0.2), at(f, g + 0.06, y, 0.2 + S), at(f, g - 0.06, y, 0.2 + S), PLAIN, DARK);
        }
      }
    }
    // The azotea.
    // Foto Roma has a purpose-built room, tinaco and washing line. Match
    // the footprint too, since another block can share its 16-bit seed.
    if (seed === 11672 && k === 4 && d.bv[2*o] === 5867 && d.bv[2*o+1] === -3405) continue;
    let A = 0, e = 0, bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (let i = 0; i < k; i++) { const j = (i + 1) % k; A += ax[i] * az[j] - ax[j] * az[i]; if (fr[i].len > fr[e].len) e = i; bx0 = Math.min(bx0, ax[i]); bx1 = Math.max(bx1, ax[i]); bz0 = Math.min(bz0, az[i]); bz1 = Math.max(bz1, az[i]); }
    A = Math.abs(A / 2); if (A < 22) continue;
    const E = fr[e], taken: number[] = [];
    const spot = (r: number): Frame | null => { for (let g = 0; g < 7; g++) { const x = bx0 + (bx1 - bx0) * rnd(), z = bz0 + (bz1 - bz0) * rnd(); let ok = inside(x, z, k, ax, az); for (let i = 0; ok && i < k; i++) { const p = fr[i], dx = x - p.x, dz = z - p.z, a = Math.max(0, Math.min(p.len, dx * p.rx + dz * p.rz)); if (Math.hypot(dx - p.rx * a, dz - p.rz * a) < r + 0.25) ok = false; } for (let i = 0; ok && i < taken.length; i += 3) if (Math.hypot(x - taken[i], z - taken[i + 1]) < r + taken[i + 2]) ok = false; if (ok) { taken.push(x, z, r); const f = rnd() < 0.5 ? 1 : -1; return { x, z, rx: E.rx * f, rz: E.rz * f, fx: E.fx * f, fz: E.fz * f }; } } return null; };
    const y = roof; let f: Frame | null;
    if (H < 28) {
      if (A > 70 && rnd() < 0.72 && (f = spot(1.9))) { box(f, -1.3, 1.3, y, y + 2.5, -1.2, 1.2, s.party, 25); box(f, -1.5, 1.5, y + 2.5, y + 2.66, -1.4, 1.4, CONCRETE, 31); quad(at(f, -0.5, y, 1.23), at(f, 0.5, y, 1.23), at(f, 0.5, y + 2, 1.23), at(f, -0.5, y + 2, 1.23), DOOR, W255); if (rnd() < 0.7) place(rnd() < 0.78 ? "black" : "blue", f.x, y + 2.66, f.z); }
      const tanks = A > 220 ? 3 : A > 60 ? 2 : 1; for (let i = 0; i < tanks; i++) if ((f = spot(0.8))) { const h = rnd() < 0.5 ? 0.5 : 1.1; box(f, -0.7, 0.7, y, y + h, -0.7, 0.7, CONCRETE, 27); place(rnd() < 0.8 ? "black" : "blue", f.x, y + h, f.z); }
      if (rnd() < 0.55 && (f = spot(0.9))) cylinder(f, y + 0.25, 0.32, 1.3, GAS);
      if (A > 80 && rnd() < 0.42 && (f = spot(1.8))) { for (const g of [-1, 1]) { sheet(at(f, -1.5, y, g), at(f, 1.5, y, g), at(f, 1.5, y + 1.9, g), at(f, -1.5, y + 1.9, g), CAGE, W255); sheet(at(f, g * 1.5, y, -1), at(f, g * 1.5, y, 1), at(f, g * 1.5, y + 1.9, 1), at(f, g * 1.5, y + 1.9, -1), CAGE, W255); } sheet(at(f, -1.4, y + 0.3, 0.3), at(f, 1.4, y + 0.3, 0.3), at(f, 1.4, y + 1.75, 0.3), at(f, -1.4, y + 1.75, 0.3), CLOTHES, W255); }
      else if (A > 45 && rnd() < 0.4 && (f = spot(1.6))) { for (const g of [-1.5, 1.5]) box(f, g - 0.03, g + 0.03, y, y + 1.9, -0.03, 0.03, STEEL, 25); sheet(at(f, -1.5, y + 0.55, 0), at(f, 1.5, y + 0.55, 0), at(f, 1.5, y + 1.85, 0), at(f, -1.5, y + 1.85, 0), CLOTHES, W255); }
      if (A > 60 && rnd() < 0.3 && (f = spot(1.4))) sheet(at(f, -1.1, y + 0.35, 0.8), at(f, 1.1, y + 0.35, 0.8), at(f, 1.1, y + 1.25, -0.6), at(f, -1.1, y + 1.25, -0.6), SOLAR, W255);
      if (rnd() < 0.42 && (f = spot(0.4))) { box(f, -0.025, 0.025, y, y + 3.4, -0.025, 0.025, STEEL, 25); for (let g = 0; g < 4; g++) box(f, -0.7 + g * 0.1, 0.7 - g * 0.1, y + 2.5 + g * 0.25, y + 2.53 + g * 0.25, -0.02, 0.02, STEEL, 17); }
    }
    if (A > 160 || H > 28) { const c = Math.min(6, Math.floor(A / 170) + 1); for (let i = 0; i < c; i++) if ((f = spot(1.5))) { place("ac", f.x, y, f.z, Math.atan2(f.fx, f.fz)); } }
  }
  if (!m) return null;
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos.subarray(0, n * 4), 4)).setAttribute("normal", new BufferAttribute(nor.subarray(0, n * 4), 4, true)).setAttribute("uv", new BufferAttribute(uv.subarray(0, n * 2), 2, true)).setAttribute("aTone", new BufferAttribute(tone.subarray(0, n * 4), 4, true));
  g.setIndex(new BufferAttribute(idx.subarray(0, m), 1)); g.boundingSphere = new Sphere(new Vector3((x0 + x1) / 2, y1 / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1, z1 - z0) / 2 + 20);
  return g;
}
