// The route of the day. Integer arithmetic only, so every JavaScript engine
// and the score service produce exactly the same list from the same date.
import { KINDS, ROUTE_ITEMS } from "./rules.mjs";

/** Calendar date in Mexico City, which keeps UTC-6 all year since 2022. */
export function mexicoDate(ms = Date.now()) {
  return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10);
}
export const validDay = (day) => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day + "T00:00:00Z"));

/** Deterministic 32 bit generator (xmur3 seed, sfc32 stream). */
export function random(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  const seed = () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
  let a = seed(), b = seed(), c = seed(), d = seed();
  const next = () => { a |= 0; b |= 0; c |= 0; d |= 0; const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0; return t >>> 0; };
  for (let i = 0; i < 12; i++) next();
  /** Integer in [0, n). */
  return (n) => Math.floor((next() / 4294967296) * n);
}

const ZONE = 520, DENSE = 150, START_CLEAR = 70, SPREAD = 70; // Half metres: a neighbourhood of 260 m around the start.
const sq = (v) => v * v;

/**
 * spots: { p: Int16Array of x,z in half metres, h: Uint8Array of the bearing from the street to the spot / 256 turns }.
 * Returns positions in half metres as integers; `h` and the start heading are bytes.
 */
export function buildRoute(spots, seed) {
  const { p, h } = spots, n = h.length, rnd = random("fierro-viejo|" + seed);
  if (n < 2000) throw new Error("spots");
  let centre = 0, pool = [];
  // A lively part of town: enough sidewalks within 260 m of the centre.
  for (let tries = 0; tries < 200; tries++) {
    centre = rnd(n); pool = [];
    const cx = p[centre * 2], cz = p[centre * 2 + 1];
    for (let i = 0; i < n; i++) if (sq(p[i * 2] - cx) + sq(p[i * 2 + 1] - cz) <= sq(ZONE)) pool.push(i);
    if (pool.length >= DENSE) break;
  }
  const cx = p[centre * 2], cz = p[centre * 2 + 1];
  const start = { x: cx - Math.round(SIN[h[centre]] * 6.4), z: cz - Math.round(COS[h[centre]] * 6.4), h: (h[centre] + 64) & 255 };
  const used = new Set([centre]), anchors = [], items = [], weights = KINDS.reduce((s, k) => s + k.weight, 0);
  const kind = () => { let t = rnd(weights); for (let k = 0; k < KINDS.length; k++) if ((t -= KINDS[k].weight) < 0) return k; return 0; };
  const far = (i, list, gap) => list.every((j) => sq(p[i * 2] - p[j * 2]) + sq(p[i * 2 + 1] - p[j * 2 + 1]) >= sq(gap));
  // The first houses sit at growing distances, so the opening map already offers near and far.
  const bands = [[70, 200], [120, 300], [200, 380], [280, 450], [340, 520]];
  let gap = SPREAD, misses = 0;
  while (items.length < ROUTE_ITEMS && misses < 4000) {
    const i = pool[rnd(pool.length)], d2 = sq(p[i * 2] - cx) + sq(p[i * 2 + 1] - cz), band = bands[anchors.length];
    if (used.has(i) || d2 < sq(START_CLEAR) || (band && (d2 < sq(band[0]) || d2 > sq(band[1]))) || !far(i, anchors, gap)) {
      if (++misses % 400 === 0) gap = Math.max(60, gap - 20);
      continue;
    }
    anchors.push(i); used.add(i);
    items.push({ x: p[i * 2], z: p[i * 2 + 1], h: h[i], k: kind() });
    // Sometimes the whole household comes out: neighbours on the same sidewalk.
    const roll = rnd(100), extra = roll < 32 ? 0 : roll < 72 ? 1 : 2; let last = i;
    for (let e = 0; e < extra && items.length < ROUTE_ITEMS; e++) {
      let pick = -1, bestD = Infinity;
      for (const j of pool) {
        if (used.has(j)) continue;
        const turn = (h[j] - h[i]) & 255, d = sq(p[j * 2] - p[last * 2]) + sq(p[j * 2 + 1] - p[last * 2 + 1]);
        if ((turn > 10 && turn < 246) || d < sq(24) || d > sq(110) || d >= bestD) continue;
        pick = j; bestD = d;
      }
      if (pick < 0) break;
      used.add(pick); last = pick;
      items.push({ x: p[pick * 2], z: p[pick * 2 + 1], h: h[pick], k: kind() });
    }
  }
  if (items.length < ROUTE_ITEMS) throw new Error("route");
  return { seed, start, items };
}

// Sine table in 1/256 turns, rounded to four decimals: identical everywhere.
const SIN = new Float64Array(256), COS = new Float64Array(256);
for (let i = 0; i < 256; i++) { SIN[i] = Math.round(Math.sin((i / 256) * Math.PI * 2) * 1e4) / 1e4; COS[i] = Math.round(Math.cos((i / 256) * Math.PI * 2) * 1e4) / 1e4; }

/** Metres and radians for the game. */
export function routeInMetres(route) {
  const turn = (b) => (b / 256) * Math.PI * 2;
  return {
    seed: route.seed,
    start: { x: route.start.x / 2, z: route.start.z / 2, heading: turn(route.start.h) },
    items: route.items.map((it, index) => ({ index, x: it.x / 2, z: it.z / 2, facing: turn(it.h), kind: it.k })),
  };
}

/** Strict shape check of a route received from the network. */
export function validRoute(route) {
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  return !!route && typeof route.seed === "string" && route.seed.length <= 40 && !!route.start &&
    int(route.start.x, -32768, 32767) && int(route.start.z, -32768, 32767) && int(route.start.h, 0, 255) &&
    Array.isArray(route.items) && route.items.length === ROUTE_ITEMS &&
    route.items.every((it) => it && int(it.x, -32768, 32767) && int(it.z, -32768, 32767) && int(it.h, 0, 255) && int(it.k, 0, KINDS.length - 1));
}
