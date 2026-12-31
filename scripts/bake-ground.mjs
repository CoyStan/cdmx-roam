// Ground textures. node scripts/bake-ground.mjs
// Writes public/ground/albedo.webp (sRGB) and detail.webp (normal x, normal y, roughness):
// vertical strips of square layers in the order of LAYERS. Every layer tiles.
import sharp from "sharp";
import { sourceDir } from "./source-paths.mjs";
const SRC = sourceDir("CDMX_TEXTURES", "art/tex"), S = 1024, N = S * S;
let seed = 7; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const raw = async (f) => (await sharp(SRC + f).resize(S, S).removeAlpha().raw().toBuffer());
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v), wrap = (v) => ((v % S) + S) % S;

/** Tone moves the mean of the texture to `mean`, keeps `sat` of its colour and `con` of its contrast. */
async function photo(name, { mean, sat = 1, con = 1, rough = [0.6, 1], bump = 1 }) {
  const a = await raw(name + "_albedo.png"), n = await raw(name + "_normal.png"), o = await raw(name + "_orm.png"), m = [0, 0, 0];
  for (let i = 0; i < N * 3; i++) m[i % 3] += a[i] / N;
  const gm = (m[0] + m[1] + m[2]) / 3, A = Buffer.alloc(N * 3), D = Buffer.alloc(N * 3);
  for (let i = 0; i < N; i++) {
    const g = (a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2]) / 3;
    for (let c = 0; c < 3; c++) A[i * 3 + c] = clamp(mean[c] + (g - gm) * con + (a[i * 3 + c] - m[c] - (g - gm)) * sat);
    D[i * 3] = clamp(128 + (n[i * 3] - 128) * bump); D[i * 3 + 1] = clamp(128 + (n[i * 3 + 1] - 128) * bump); D[i * 3 + 2] = clamp(255 * (rough[0] + (rough[1] - rough[0]) * (o[i * 3 + 1] / 255)));
  }
  return [A, D];
}
function relief(h, k, rough) {
  const D = Buffer.alloc(N * 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h[y * S + wrap(x + 1)] - h[y * S + wrap(x - 1)], dy = h[wrap(y + 1) * S + x] - h[wrap(y - 1) * S + x], i = (y * S + x) * 3, l = Math.hypot(dx * k, dy * k, 1);
    D[i] = clamp(128 - (dx * k * 127) / l); D[i + 1] = clamp(128 - (dy * k * 127) / l); D[i + 2] = clamp(255 * rough);
  }
  return D;
}
function grass() { // Blades from dark to light, 2 m wide.
  const A = new Float32Array(N * 3), H = new Float32Array(N);
  for (let i = 0; i < N; i++) { const k = 0.8 + R() * 0.4; A[i * 3] = 38 * k; A[i * 3 + 1] = 46 * k; A[i * 3 + 2] = 22 * k; }
  const blades = 26000;
  for (let b = 0; b < blades; b++) {
    const t = b / blades, clover = R() < 0.035; let x = R() * S, y = R() * S, a = R() * 6.283; const l = 22 + R() * 46, w = 1.1 + R() * 1.7, bend = (R() - 0.5) * 0.05, dry = R() < 0.07;
    const lum = (0.42 + 0.66 * t) * (0.8 + R() * 0.4), c = dry ? [170, 160, 92] : [96 + R() * 34, 134 + R() * 22, 44 + R() * 20];
    if (clover) { // Three round leaves.
      for (let q = 0; q < 3; q++) { const cx = x + Math.cos(a + q * 2.094) * 6, cy = y + Math.sin(a + q * 2.094) * 6; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const d = Math.hypot(i, j); if (d > 5.6) continue; const k = wrap(Math.round(cy + j)) * S + wrap(Math.round(cx + i)), e = lum * (1.05 - d * 0.05); A[k * 3] = 72 * e; A[k * 3 + 1] = 140 * e; A[k * 3 + 2] = 62 * e; H[k] = t + 0.3 - d * 0.02; } }
      continue;
    }
    for (let s = 0; s < l; s++) {
      const f = s / l, r = w * (1 - f * f); x += Math.cos(a); y += Math.sin(a); a += bend;
      for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) { if (i * i + j * j > r * r + 0.4) continue; const k = wrap(Math.round(y + j)) * S + wrap(Math.round(x + i)), e = lum * (0.72 + 0.4 * f); A[k * 3] = c[0] * e; A[k * 3 + 1] = c[1] * e; A[k * 3 + 2] = c[2] * e; H[k] = t * 0.8 + f * 0.5; }
    }
  }
  return [Buffer.from(Uint8ClampedArray.from(A)), relief(H, 1.6, 0.92)];
}
function gravel(size, count, base, spread) { // Rounded grains with their own light.
  const A = new Float32Array(N * 3), H = new Float32Array(N);
  for (let i = 0; i < N; i++) { const k = 0.5 + R() * 0.25; for (let c = 0; c < 3; c++) A[i * 3 + c] = base[c] * k; }
  for (let g = 0; g < count; g++) {
    const x = R() * S, y = R() * S, r = size[0] + Math.pow(R(), 3) * (size[1] - size[0]), sx = 0.7 + R() * 0.5, a = R() * 6.28, ca = Math.cos(a), sa = Math.sin(a), lum = 0.72 + R() * 0.62, hue = R(), z = (g / count) * 0.8;
    for (let j = -Math.ceil(r * 1.3); j <= r * 1.3; j++) for (let i = -Math.ceil(r * 1.3); i <= r * 1.3; i++) {
      const u = (i * ca + j * sa) / sx, v = -i * sa + j * ca, d = (u * u + v * v) / (r * r); if (d > 1) continue;
      const k = wrap(Math.round(y + j)) * S + wrap(Math.round(x + i)), h = Math.sqrt(1 - d), e = lum * (0.62 + 0.45 * h);
      for (let c = 0; c < 3; c++) A[k * 3 + c] = (base[c] + (hue - 0.5) * spread[c]) * e; H[k] = z + h * r * 0.12;
    }
  }
  return [Buffer.from(Uint8ClampedArray.from(A)), relief(H, 0.9, 0.95)];
}
const LAYERS = [
  await photo("asfalto", { mean: [104, 102, 100], con: 0.7, sat: 0.4, rough: [0.7, 1], bump: 1.2 }), // 0 asphalt
  await photo("estuco", { mean: [172, 166, 154], con: 0.62, sat: 0.12, rough: [0.7, 1], bump: 1 }), // 1 cement
  await photo("recinto", { mean: [104, 103, 103], con: 1.2, sat: 1, rough: [0.5, 1], bump: 1 }), // 2 dark volcanic stone
  await photo("cantera", { mean: [176, 170, 156], con: 1, sat: 1, rough: [0.55, 1], bump: 1 }), // 3 light stone
  await photo("cantera_rosa", { mean: [186, 154, 136], con: 0.95, sat: 0.55, rough: [0.55, 1], bump: 1 }), // 4 pink stone
  grass(), // 5
  gravel([2.2, 9], 60000, [168, 84, 60], [40, 34, 30]), // 6 tezontle
  gravel([1.6, 12], 42000, [122, 98, 74], [40, 40, 40]), // 7 soil
];
for (const [k, file, q] of [[0, "albedo", 74], [1, "detail", 76]])
  await sharp(Buffer.concat(LAYERS.map((l) => l[k])), { raw: { width: S, height: S * LAYERS.length, channels: 3 } }).webp({ quality: q, smartSubsample: true, effort: 5 }).toFile(`public/ground/${file}.webp`);
console.log("ground", LAYERS.length, "layers");
