// Bakes the data for the Fierro Viejo mission from the game's own packs.
//   node scripts/bake-fierro.mjs
// Writes
//   public/fierro-viejo/puntos-v1.bin        sidewalk spots where an old thing may wait (client and server)
//   server/fierro-viejo/data/edificios-v1.bin  coarse grid of building interiors (server only)
// A spot is kept only on a baked sidewalk beside the asphalt of a street that
// belongs to the largest strongly connected part of the drivable graph, clear
// of buildings, parks, water, plazas, crossings, furniture and landmarks.
import { gunzipSync, gzipSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const TYPES = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array };
function readPack(file) {
  let bytes = readFileSync(file);
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes);
  const b = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), n = new DataView(b).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), arrays = {};
  for (const [k, [type, at, count]] of Object.entries(head.arrays)) arrays[k] = new TYPES[type](b, 4 + n + at, count);
  return { meta: head.meta, arrays };
}
export function writePack(file, meta, arrays) {
  const table = {}, parts = []; let at = 0;
  for (const [k, a] of Object.entries(arrays)) {
    const type = Object.entries(TYPES).find(([, T]) => a instanceof T)[0];
    at = Math.ceil(at / a.BYTES_PER_ELEMENT) * a.BYTES_PER_ELEMENT;
    table[k] = [type, at, a.length];
    parts.push([at, new Uint8Array(a.buffer, a.byteOffset, a.byteLength)]);
    at += a.byteLength;
  }
  let head = Buffer.from(JSON.stringify({ meta, arrays: table }));
  // Typed views need an aligned start: pad the header so 4 + n is a multiple of 8.
  const pad = (8 - ((4 + head.length) % 8)) % 8;
  head = Buffer.concat([head, Buffer.alloc(pad, 0x20)]);
  const out = Buffer.alloc(4 + head.length + at);
  out.writeUInt32LE(head.length, 0); head.copy(out, 4);
  for (const [o, bytes] of parts) out.set(bytes, 4 + head.length + o);
  writeFileSync(file, gzipSync(out, { level: 9 }));
  return out.length;
}

const world = JSON.parse(readFileSync("public/world/world.json", "utf8"));
const [X0, Z0, X1, Z1] = [Math.floor(world.bounds[0]) - 2, Math.floor(world.bounds[1]) - 2, Math.ceil(world.bounds[2]) + 2, Math.ceil(world.bounds[3]) + 2];
const W = X1 - X0, H = Z1 - Z0;
const NONE = 255, SIDEWALK = 1, ROADS = new Set([0, 9, 10, 11, 12]);
const ground = new Uint8Array(W * H).fill(NONE); // Material under each square metre.
const solid = new Uint8Array(W * H); // 1 inside a building footprint (courts excluded).
const busy = new Uint8Array(W * H); // Furniture, trees and parked cars.

// Scan conversion at cell centres. `rings` are closed loops of x,z in metres, even-odd.
function fill(rings, put) {
  let lo = Infinity, hi = -Infinity;
  for (const r of rings) for (let i = 1; i < r.length; i += 2) { if (r[i] < lo) lo = r[i]; if (r[i] > hi) hi = r[i]; }
  const j0 = Math.max(0, Math.ceil(lo - Z0 - .5)), j1 = Math.min(H - 1, Math.floor(hi - Z0 - .5)), xs = [];
  for (let j = j0; j <= j1; j++) {
    const z = Z0 + j + .5; xs.length = 0;
    for (const r of rings) for (let i = 0, n = r.length / 2; i < n; i++) {
      const k = (i + 1) % n, az = r[i * 2 + 1], bz = r[k * 2 + 1];
      if ((az <= z) === (bz <= z)) continue;
      xs.push(r[i * 2] + ((z - az) / (bz - az)) * (r[k * 2] - r[i * 2]));
    }
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const i0 = Math.max(0, Math.ceil(xs[q] - X0 - .5)), i1 = Math.min(W - 1, Math.floor(xs[q + 1] - X0 - .5));
      for (let i = i0; i <= i1; i++) put(j * W + i);
    }
  }
}

let buildings = 0;
for (const [cx, cz] of world.chunks) {
  const d = readPack(`public/world/c_${cx}_${cz}.bin`).arrays, ox = (cx + .5) * 512, oz = (cz + .5) * 512;
  for (let t = 0; t < d.gi.length; t += 3) {
    const a = d.gi[t], b = d.gi[t + 1], c = d.gi[t + 2], m = d.gm[a];
    fill([[ox + d.gp[a * 2] / 50, oz + d.gp[a * 2 + 1] / 50, ox + d.gp[b * 2] / 50, oz + d.gp[b * 2 + 1] / 50, ox + d.gp[c * 2] / 50, oz + d.gp[c * 2 + 1] / 50]],
      (i) => { if (ground[i] === NONE || m === SIDEWALK) ground[i] = m; });
  }
  let at = 0;
  for (let b = 0; b < d.bn.length; b++) {
    const n = d.bn[b];
    if (d.bh[b]) {
      const ring = [];
      for (let i = 0; i < n; i++) ring.push(ox + d.bv[(at + i) * 2] / 50, oz + d.bv[(at + i) * 2 + 1] / 50);
      const rings = [ring];
      if (d.bho) for (let hole = d.bho[b]; hole < d.bho[b + 1]; hole++) {
        const r = []; for (let i = d.bhi[hole]; i < d.bhi[hole + 1]; i++) r.push(ox + d.bhv[i * 2] / 50, oz + d.bhv[i * 2 + 1] / 50);
        rings.push(r);
      }
      // Walls hidden by a neighbour are skipped by World.add, but the block as a whole is closed.
      fill(rings, (i) => { solid[i] = 1; });
      buildings++;
    }
    at += n;
  }
  const mark = (x, z, r) => { for (let j = Math.floor(z - r - Z0); j <= Math.floor(z + r - Z0); j++) for (let i = Math.floor(x - r - X0); i <= Math.floor(x + r - X0); i++) if (i >= 0 && j >= 0 && i < W && j < H) busy[j * W + i] = 1; };
  for (let i = 0; i < d.pk.length; i++) mark(ox + d.pp[i * 2] / 50, oz + d.pp[i * 2 + 1] / 50, d.pk[i] < 20 ? 1.4 : 1.1);
}
console.log(`ground and ${buildings} buildings rasterised, ${W} x ${H} m`);

// --- Server grid: 2 m cells that lie at least 2 m inside a ground-standing building.
const deep = new Uint8Array(W * H);
for (let j = 2; j < H - 2; j++) for (let i = 2; i < W - 2; i++) {
  if (solid[j * W + i] !== 1) continue; let all = true;
  for (let v = -2; v <= 2 && all; v++) for (let u = -2; u <= 2; u++) if (solid[(j + v) * W + i + u] !== 1) { all = false; break; }
  if (all) deep[j * W + i] = 1;
}
const CELL = 2, GW = Math.ceil(W / CELL), GH = Math.ceil(H / CELL), bits = new Uint8Array(Math.ceil((GW * GH) / 8)); let blocked = 0;
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
  const a = j * CELL * W + i * CELL;
  if (i * CELL + 1 < W && j * CELL + 1 < H && deep[a] && deep[a + 1] && deep[a + W] && deep[a + W + 1]) { bits[(j * GW + i) >> 3] |= 1 << ((j * GW + i) & 7); blocked++; }
}
mkdirSync("server/fierro-viejo/data", { recursive: true });
const gridBytes = writePack("server/fierro-viejo/data/edificios-v1.bin", { version: 1, x: X0, z: Z0, w: GW, h: GH, cell: CELL, outline: world.outline }, { bits });
console.log(`building grid ${GW} x ${GH}, ${(blocked * CELL * CELL / 1e6).toFixed(2)} km2 blocked, ${gridBytes} bytes raw`);

// --- Streets.
const g = readPack("public/world/graph.bin"), r = g.arrays, E = r.a.length, N = r.node.length / 2;
const edges = [];
for (let id = 0; id < E; id++) {
  const pts = r.pts.subarray(r.off[id] * 2, r.off[id + 1] * 2); let length = 0;
  for (let i = 2; i < pts.length; i += 2) length += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
  edges.push({ id, a: r.a[id], b: r.b[id], cls: r.cls[id], fwd: r.fwd[id], back: r.back[id], half: r.hw[id] / 20, walk: r.flag[id], pts, length, name: g.meta.names[r.name[id]] });
}
// Largest strongly connected component of the streets a car may use (classes 0..5, one ways respected).
const out = Array.from({ length: N }, () => []), into = Array.from({ length: N }, () => []);
for (const e of edges) if (e.cls <= 5) { out[e.a].push(e.b); into[e.b].push(e.a); if (e.back) { out[e.b].push(e.a); into[e.a].push(e.b); } }
function component() {
  const order = [], seen = new Uint8Array(N);
  for (let s = 0; s < N; s++) {
    if (seen[s]) continue; const stack = [[s, 0]]; seen[s] = 1;
    while (stack.length) { const top = stack[stack.length - 1], list = out[top[0]]; if (top[1] < list.length) { const n = list[top[1]++]; if (!seen[n]) { seen[n] = 1; stack.push([n, 0]); } } else { order.push(top[0]); stack.pop(); } }
  }
  const comp = new Int32Array(N).fill(-1), size = []; let c = 0;
  for (let k = order.length - 1; k >= 0; k--) {
    if (comp[order[k]] >= 0) continue; const stack = [order[k]]; comp[order[k]] = c; let n = 0;
    while (stack.length) { const v = stack.pop(); n++; for (const u of into[v]) if (comp[u] < 0) { comp[u] = c; stack.push(u); } }
    size.push(n); c++;
  }
  const best = size.indexOf(Math.max(...size));
  return { comp, best, share: size[best] / N };
}
const { comp, best, share } = component();
console.log(`drivable graph: ${(share * 100).toFixed(1)}% of nodes in the main component`);

// Spatial index of street segments for the crossing test.
const CELLS = new Map(), GRID = 64, cellKey = (i, j) => (i + 512) * 4096 + j + 512;
for (const e of edges) if (e.cls <= 6) for (let i = 0; i + 2 < e.pts.length; i += 2) {
  const ax = e.pts[i], az = e.pts[i + 1], bx = e.pts[i + 2], bz = e.pts[i + 3];
  for (let u = Math.floor(Math.min(ax, bx) / GRID); u <= Math.floor(Math.max(ax, bx) / GRID); u++) for (let v = Math.floor(Math.min(az, bz) / GRID); v <= Math.floor(Math.max(az, bz) / GRID); v++) {
    const k = cellKey(u, v); (CELLS.get(k) ?? CELLS.set(k, []).get(k)).push(e, i);
  }
}
function roadWithin(x, z, self, pad) {
  for (let u = Math.floor((x - 30) / GRID); u <= Math.floor((x + 30) / GRID); u++) for (let v = Math.floor((z - 30) / GRID); v <= Math.floor((z + 30) / GRID); v++) {
    const list = CELLS.get(cellKey(u, v)); if (!list) continue;
    for (let q = 0; q < list.length; q += 2) {
      const e = list[q], i = list[q + 1]; if (e === self) continue;
      const ax = e.pts[i], az = e.pts[i + 1], dx = e.pts[i + 2] - ax, dz = e.pts[i + 3] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < e.half + pad) return true;
    }
  }
  return false;
}
const at = (x, z) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
const near = (grid, x, z, radius, test) => { for (let v = -radius; v <= radius; v++) for (let u = -radius; u <= radius; u++) { const k = at(x + u, z + v); if (k < 0 || test(grid[k])) return true; } return false; };
function inside(x, z, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if ((az > z) !== (bz > z) && x < ax + ((z - az) / (bz - az)) * (bx - ax)) c = !c; } return c; }
function edgeOfCity(x, z) { let d = Infinity; const o = world.outline; for (let i = 0; i < o.length - 1; i++) { const [ax, az] = o[i], dx = o[i + 1][0] - ax, dz = o[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; }
const heroes = JSON.parse(readFileSync("public/landmarks/landmarks.json", "utf8")).heroes;

const SETBACK = 1.3, STEP = 22, px = [], pz = [], ph = [], pe = []; const why = {};
const skip = (k) => { why[k] = (why[k] ?? 0) + 1; };
for (const e of edges) {
  // Ordinary streets only: no motorways or main roads, and no living streets (16 de Septiembre, Génova, the
  // Zócalo), where no scrap truck goes.
  if (e.cls < 2 || e.cls > 4 || e.length < 46 || e.half < 2.4 || !(e.walk & 3)) continue;
  if (comp[e.a] !== best || comp[e.b] !== best) { skip("island"); continue; }
  let s = 14, seg = 0, done = 0;
  const v = e.pts;
  for (; s <= e.length - 14; s += STEP) {
    let t = s - done, l = 0;
    for (;;) { l = Math.hypot(v[seg * 2 + 2] - v[seg * 2], v[seg * 2 + 3] - v[seg * 2 + 1]) || 1e-6; if (t <= l || seg * 2 + 4 >= v.length) break; t -= l; done += l; seg++; }
    const dx = (v[seg * 2 + 2] - v[seg * 2]) / l, dz = (v[seg * 2 + 3] - v[seg * 2 + 1]) / l, cx = v[seg * 2] + dx * t, cz = v[seg * 2 + 1] + dz * t;
    // A few streets are drawn as paving from wall to wall: they do not look like a street, so nothing waits there.
    const mid = at(cx, cz); if (mid < 0 || !ROADS.has(ground[mid])) { skip("paved street"); continue; }
    // The right hand normal of a -> b is (-dz, dx): same convention as laneOffset in src/drive/place.ts.
    for (const side of [1, -1]) {
      if (!(e.walk & (side > 0 ? 1 : 2))) continue;
      const nx = -dz * side, nz = dx * side, x = cx + nx * (e.half + SETBACK), z = cz + nz * (e.half + SETBACK), k = at(x, z);
      if (k < 0 || ground[k] !== SIDEWALK) { skip("no sidewalk"); continue; }
      // The whole footprint of the thing and its owner stays on the sidewalk.
      if ([[1.1, 0], [-1.1, 0], [0, .9], [0, -.5], [1.1, .9], [-1.1, .9]].some(([a, b]) => { const q = at(x + dx * a + nx * b, z + dz * a + nz * b); return q < 0 || ground[q] !== SIDEWALK; })) { skip("narrow sidewalk"); continue; }
      const lane = at(cx + nx * Math.max(0, e.half - 1.6), cz + nz * Math.max(0, e.half - 1.6));
      if (lane < 0 || !ROADS.has(ground[lane])) { skip("no asphalt"); continue; }
      if (near(solid, x, z, 2, (m) => m !== 0)) { skip("building"); continue; }
      if (near(busy, x, z, 1, (m) => m !== 0)) { skip("furniture"); continue; }
      if (roadWithin(x, z, e, 1.2)) { skip("crossing"); continue; }
      if (heroes.some((h) => Math.hypot(h.x - x, h.z - z) < (h.radius ?? 30) + 14)) { skip("landmark"); continue; }
      if (!inside(x, z, world.outline) || edgeOfCity(x, z) < 260) { skip("city limit"); continue; }
      px.push(x); pz.push(z); ph.push(Math.atan2(nx, nz)); pe.push(e.id);
    }
  }
}
// Parks, water and plazas from the atlas polygons: a second, independent source.
const map = readPack("public/world/map.bin").arrays, areas = [];
for (const [o, p] of [[map.go, map.gp], [map.wo, map.wp], [map.po, map.pp]]) for (let i = 0; i + 1 < o.length; i++) {
  const ring = []; let lox = Infinity, hix = -Infinity, loz = Infinity, hiz = -Infinity;
  for (let k = o[i]; k < o[i + 1]; k++) { const x = p[k * 2], z = p[k * 2 + 1]; ring.push([x, z]); lox = Math.min(lox, x); hix = Math.max(hix, x); loz = Math.min(loz, z); hiz = Math.max(hiz, z); }
  areas.push({ ring, lox, hix, loz, hiz });
}
const keep = [];
for (let i = 0; i < px.length; i++) {
  const x = px[i], z = pz[i];
  // The atlas outlines overlap the kerb by a metre or two: test a point one metre further in.
  const qx = x + Math.sin(ph[i]) * 1, qz = z + Math.cos(ph[i]) * 1;
  let hits = 0; for (const a of areas) if (qx >= a.lox && qx <= a.hix && qz >= a.loz && qz <= a.hiz && inside(qx, qz, a.ring)) hits++;
  if (hits % 2) { skip("park, water or plaza"); continue; }
  keep.push(i);
}
const p = new Int16Array(keep.length * 2), h = new Uint8Array(keep.length), e = new Uint16Array(keep.length);
keep.forEach((i, n) => { p[n * 2] = Math.round(px[i] * 2); p[n * 2 + 1] = Math.round(pz[i] * 2); h[n] = Math.round(((ph[i] / (Math.PI * 2)) % 1 + 1) % 1 * 256) & 255; e[n] = pe[i]; });
mkdirSync("public/fierro-viejo", { recursive: true });
const bytes = writePack("public/fierro-viejo/puntos-v1.bin", { version: 1, unit: .5, setback: SETBACK, count: keep.length }, { p, h, e });
console.log(`${keep.length} spots kept, ${bytes} bytes raw`, why);
