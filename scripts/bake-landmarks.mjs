// Stage 2. Copies the landmark models inside the corridor and derives what the
// game needs to walk on them: a one metre height field per landmark.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { MeshoptDecoder } from "meshoptimizer";
import { gzipSync } from "node:zlib";
import { project as ROOT, sourceDir } from "./source-paths.mjs";
const SRC = sourceDir("CDMX_MODELS", ".sources/models");
if (!existsSync(SRC + "assets/index.json")) {
  throw new Error("External import needs CDMX_MODELS (assets/index.json and web/public/models). For the supplied city use npm run bake. See map/README.md.");
}
const REG = JSON.parse(readFileSync(ROOT + "scripts/region.json", "utf8"));
const [W, S, E, N] = REG.bbox, [LON0, LAT0] = REG.origin, [KX, KZ] = REG.metres_per_degree;
await MeshoptDecoder.ready;

function readGlb(file) {
  const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const view = (i) => {
    const v = j.bufferViews[i], x = v.extensions?.EXT_meshopt_compression;
    if (!x) return { data: bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), stride: v.byteStride };
    const out = new Uint8Array(x.count * x.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, x.count, x.byteStride, bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter);
    return { data: out, stride: x.byteStride };
  };
  const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const accessor = (i) => {
    const a = j.accessors[i], v = view(a.bufferView), c = comps[a.type], w = size[a.componentType], stride = v.stride || c * w;
    const dv = new DataView(v.data.buffer, v.data.byteOffset, v.data.byteLength), out = new Float32Array(a.count * c);
    for (let k = 0; k < a.count; k++) for (let q = 0; q < c; q++) {
      const at = (a.byteOffset ?? 0) + k * stride + q * w;
      out[k * c + q] = w === 4 ? (a.componentType === 5126 ? dv.getFloat32(at, true) : dv.getUint32(at, true)) : w === 2 ? dv.getUint16(at, true) : dv.getUint8(at);
    }
    return out;
  };
  return j.meshes.flatMap((m) => m.primitives.map((p) => ({ pos: accessor(p.attributes.POSITION), idx: accessor(p.indices), panel: p.attributes._PANEL === undefined ? null : accessor(p.attributes._PANEL) })));
}

const index = JSON.parse(readFileSync(SRC + "/assets/index.json", "utf8"));
mkdirSync(ROOT + "public/landmarks", { recursive: true }); mkdirSync(ROOT + "public/props", { recursive: true }); mkdirSync(ROOT + ".cache", { recursive: true });
// Vehicles, trees and lamps have their own systems in the game.
const SKIP = new Set(["taxi_cdmx", "metrobus_articulado", "microbus_verde_cdmx", "trolebus_cdmx", "jacaranda", "fresno", "luminaria_cdmx", "banca_cdmx", "trajinera_xochimilco", "cancha_parque_cdmx"]);
const heroes = [], props = [], fields = [], masks = [];
let at = 0;
const { from_row, first_column, end_column } = REG.south_corridor;
const inside = (x, y, m = 0.0) => x > W - m && x < E + m && y > S - m && y < N + m &&
  ((LAT0 - y - m) * KZ < from_row * REG.chunk_m ||
    ((x - LON0 + m) * KX > first_column * REG.chunk_m && (x - LON0 - m) * KX < end_column * REG.chunk_m));
for (const m of index) {
  const id = m.id ?? m.index, dir = `${SRC}/web/public/models/`;
  if (SKIP.has(id)) continue;
  if (m.places) {
    const places = m.places.filter((p) => inside(p[0], p[1])).map((p) => [+((p[0] - LON0) * KX).toFixed(2), +((LAT0 - p[1]) * KZ).toFixed(2), p[2], p[3]]);
    if (!places.length || !existsSync(dir + id + ".glb")) continue;
    // The furniture meshes ship together in props.bin. Only placements go here.
    props.push({ id, name: m.name, places }); continue;
  }
  if (!inside(m.x, m.y, 0.0005) || !existsSync(dir + id + ".glb")) continue;
  copyFileSync(dir + id + ".glb", ROOT + "public/landmarks/" + id + ".glb");
  const lod1 = existsSync(dir + id + ".lod1.glb");
  if (lod1) copyFileSync(dir + id + ".lod1.glb", ROOT + "public/landmarks/" + id + ".lod1.glb");
  const X = (m.x - LON0) * KX, Z = (LAT0 - m.y) * KZ, a = (-(m.heading ?? 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const parts = readGlb(dir + id + ".glb");
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, top = 0, tris = 0;
  for (const p of parts) {
    tris += p.idx.length / 3;
    for (let i = 0; i < p.pos.length; i += 3) { // Turn about +Y, compass degrees clockwise.
      const x = p.pos[i] * ca + p.pos[i + 2] * sa + X, z = -p.pos[i] * sa + p.pos[i + 2] * ca + Z;
      p.pos[i] = x; p.pos[i + 2] = z;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (p.pos[i + 1] > top) top = p.pos[i + 1];
    }
  }
  x0 = Math.floor(x0) - 1; z0 = Math.floor(z0) - 1; const w = Math.ceil(x1) + 1 - x0, h = Math.ceil(z1) + 1 - z0;
  const hill = id === "castillo_chapultepec", low = new Float32Array(w * h), mask = new Uint8Array(w * h);
  for (const p of parts) for (let t = 0; t < p.idx.length; t += 3) {
    const [A, B, C] = [p.idx[t] * 3, p.idx[t + 1] * 3, p.idx[t + 2] * 3];
    if (p.panel && p.panel[p.idx[t]] === -5) continue; // Tree crowns are not ground.
    const P = p.pos, l = Math.max(Math.hypot(P[A] - P[B], P[A + 1] - P[B + 1], P[A + 2] - P[B + 2]), Math.hypot(P[C] - P[B], P[C + 1] - P[B + 1], P[C + 2] - P[B + 2]), Math.hypot(P[A] - P[C], P[A + 1] - P[C + 1], P[A + 2] - P[C + 2]));
    const n = Math.min(400, Math.ceil(l / 0.45)) || 1;
    for (let i = 0; i <= n; i++) for (let k = 0; k <= n - i; k++) {
      const u = i / n, v = k / n, q = 1 - u - v, y = P[A + 1] * q + P[B + 1] * u + P[C + 1] * v;
      const c = Math.floor(P[A] * q + P[B] * u + P[C] * v - x0) + Math.floor(P[A + 2] * q + P[B + 2] * u + P[C + 2] * v - z0) * w;
      if (y > 0.3) mask[c] = Math.max(mask[c], y > 3 ? 2 : 1);
      if ((hill || y < 2.4) && y > low[c]) low[c] = y;
    }
  }
  const scale = (hill ? top : 2.4) / 255, data = Uint8Array.from(low, (v) => Math.min(255, Math.round(v / scale)));
  fields.push(data); masks.push(mask);
  heroes.push({ id, name: m.name, x: +X.toFixed(2), z: +Z.toFixed(2), heading: m.heading ?? 0, height: +top.toFixed(1), radius: +Math.hypot(w / 2, h / 2).toFixed(1), tris, lod1, hill: hill || undefined, ids: m.ids, field: { x: x0, z: z0, w, h, scale: +scale.toFixed(6), at } });
  at += data.length;
}
const pub = ROOT + "public/landmarks/";
writeFileSync(pub + "fields.bin", gzipSync(Buffer.concat(fields), { level: 9 }));
writeFileSync(ROOT + ".cache/masks.bin", Buffer.concat(masks));
writeFileSync(ROOT + ".cache/landmarks.json", JSON.stringify(heroes));
writeFileSync(pub + "landmarks.json", JSON.stringify({ heroes: heroes.map(({ ids, ...h }) => h), props }));
console.log(heroes.length, "landmarks", props.map((p) => p.id + ":" + p.places.length).join(" "), at, "cells");
