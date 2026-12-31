// Packs the fleet: six textured vehicles, the civil cars derived from them, the
// Metrobus trailer and three levels of detail each, in one vertex buffer and one
// atlas. The game draws every vehicle of the city with a single batched call.
//   public/vehicles/fleet.bin   geometry, see `arrays` at the end
//   public/vehicles/color.webp  base colour, 3 x 2 tiles of 512 and a strip of flat views for the far models
//   public/vehicles/normal.webp tangent normal in RG, lamps in B (front, rear, roof sign and light bar)
//   public/vehicles/orm.webp    R paint (0 none, detail around 0.7), G roughness, B metal
import { NodeIO } from "@gltf-transform/core";
import { MeshoptSimplifier as S } from "meshoptimizer";
import sharp from "sharp";
import { gzipSync } from "node:zlib";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sourceDir } from "./source-paths.mjs";
const SRC = sourceDir("CDMX_VEHICLES", "art/vehicles");
const OUT = sourceDir("CDMX_VEHICLES_OUT", "public/vehicles");
mkdirSync(OUT, { recursive: true }); await S.ready;
const T = 512, FAR = 288, W = T * 3, H = T * 2 + FAR, io = new NodeIO();
const AXLES = { taxi_rosa: [1.305, -1.255, 0.855, 0.31], patrulla_ssc: [1.49, -1.425, 0.905, 0.36], vocho_clasico: [1.306, -1.2, 0.815, 0.32], metrobus: [3.33, -2.865, 1.262, 0.48], pesero: [2.29, -1.461, 1.17, 0.41], deportivo: [1.404, -1.312, 0.935, 0.34] };
const manifest = Object.fromEntries(JSON.parse(readFileSync(SRC + "asset_manifest.json", "utf8")).vehicles.map((v) => [v.id, v]));
const color = Buffer.alloc(W * H * 3), normal = Buffer.alloc(W * H * 3), orm = Buffer.alloc(W * H * 3);
const models = {}, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

async function read(id, tile) {
  const d = await io.read(SRC + id + ".glb"), p = d.getRoot().listMeshes()[0].listPrimitives()[0];
  const pos = p.getAttribute("POSITION").getArray(), nor = p.getAttribute("NORMAL").getArray(), uv = p.getAttribute("TEXCOORD_0").getArray(), idx = p.getIndices().getArray(), n = pos.length / 3;
  const tex = {}; for (const t of d.getRoot().listTextures()) tex[t.getName().split("_").pop()] = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer();
  // Loose parts, to find wheels and the letters of the taxi signs.
  const ids = new Map(), weld = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((q) => Math.round(pos[i * 3 + q] * 5000)).join(); if (!ids.has(k)) ids.set(k, ids.size); weld[i] = ids.get(k); }
  const up = [...ids.values()], root = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let t = 0; t < idx.length; t += 3) { const a = root(weld[idx[t]]); up[root(weld[idx[t + 1]])] = a; up[root(weld[idx[t + 2]])] = root(a); }
  const box = new Map();
  for (let i = 0; i < n; i++) { const r = root(weld[i]), b = box.get(r) ?? box.set(r, [9, 9, 9, -9, -9, -9]).get(r); for (let q = 0; q < 3; q++) { b[q] = Math.min(b[q], pos[i * 3 + q]); b[q + 3] = Math.max(b[q + 3], pos[i * 3 + q]); } }
  const [zf, zr, face, R] = AXLES[id], hubs = [[1, zf], [-1, zf], [1, zr], [-1, zr]].map(([s, z]) => {
    const b = [...box.values()].find((b) => b[4] < 0.8 && b[1] < 0.03 && b[4] - b[1] > 0.5 && b[0] * s > 0 && Math.abs((b[2] + b[5]) / 2 - z) < 0.2);
    return b ? [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, (b[4] - b[1]) / 2, 1] : [s * (face - 0.12), R, z, R, 0];
  });
  const m = { pos: [], nor: [], uv: [], hub: [], idx: [] }, seen = new Map(), letters = [];
  const dark = (() => { let best = 0, l = 1e9; for (let i = 0; i < n; i++) if (pos[i * 3 + 1] < 0.6) { const k = (Math.min(T - 1, Math.floor(uv[i * 2 + 1] * T)) * T + Math.min(T - 1, Math.floor(uv[i * 2] * T))) * 3, v = Math.abs(tex.baseColor[k] + tex.baseColor[k + 1] + tex.baseColor[k + 2] - 60); if (v < l) { l = v; best = i; } } return [uv[best * 2], uv[best * 2 + 1]]; })();
  const put = (x, nx, u, hub) => { m.pos.push(...x); m.nor.push(...nx); m.uv.push((tile % 3 + u[0]) / 3, ((tile / 3 | 0) + u[1]) * T / H); m.hub.push(...hub); return m.pos.length / 3 - 1; };
  for (let t = 0; t < idx.length; t += 3) {
    let wheel = -1;
    const b = box.get(root(weld[idx[t]]));
    // Meshes with joined wheel wells have no separate tyre component.
    // Include both rear tyres of a bus and the tread across the bottom,
    // which extends beyond the hub radius in these scanned meshes.
    hubs.forEach((h, w) => {
      if (h[4] && (b[4] >= .8 || b[3] - b[0] >= .6)) return;
      const bus = id === "pesero" || id === "metrobus";
      const inside = h[4] ? Math.abs(h[0]) - .16 : face - (bus ? w < 2 ? .44 : .72 : .32);
      const limit = h[3] * (h[4] ? 1.05 : bus ? 1.15 : 1.08);
      for (let q = 0; q < 3; q++) {
        const i = idx[t + q] * 3;
        if (pos[i] * Math.sign(h[0]) < inside || Math.hypot(pos[i+1]-h[1], pos[i+2]-h[2]) > limit) return;
      }
      wheel = w;
    });
    if (b[1] > 1.5 && b[4] - b[1] < 0.1) letters.push(m.idx.length);
    for (let q = 0; q < 3; q++) {
      const i = idx[t + q], k = i * 8 + wheel + 1;
      if (!seen.has(k)) seen.set(k, put(pos.slice(i * 3, i * 3 + 3), nor.slice(i * 3, i * 3 + 3), uv.slice(i * 2, i * 2 + 2), wheel < 0 ? [0, 0, 0, 0] : [...hubs[wheel].slice(0, 3), wheel < 2 ? 2 : 1]));
      m.idx.push(seen.get(k));
    }
  }
  // A dark disc closes the wheel arch when the wheel turns.
  for (const h of hubs) if (!h[4]) {
    const s = Math.sign(h[0]), x = s * (face - 0.27), c = put([x, h[1], h[2]], [s, 0, 0], dark, [0, 0, 0, 0]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; put([x, h[1] + Math.sin(a) * h[3] * 0.97, h[2] + Math.cos(a) * h[3] * 1.02], [s, 0, 0], dark, [0, 0, 0, 0]); }
    for (let i = 0; i < 12; i++) { const a = c + 1 + i, b = c + 1 + ((i + 1) % 12); m.idx.push(...(s > 0 ? [c, b, a] : [c, a, b])); }
  }
  // Masks, texel by texel in the space of the vehicle.
  const at = manifest[id].anchors, lamp = new Uint8Array(T * T), paint = new Uint8Array(T * T), base = tex.baseColor;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], X = [a, b, c].map((i) => uv[i * 2] * T - 0.5), Y = [a, b, c].map((i) => uv[i * 2 + 1] * T - 0.5), det = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
    if (Math.abs(det) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...Y)) - 1); y <= Math.min(T - 1, Math.max(...Y) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...X)) - 1); x <= Math.min(T - 1, Math.max(...X) + 1); x++) {
      const v = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / det, w = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / det, u = 1 - v - w, e = -1.2 / Math.sqrt(Math.abs(det) + 1);
      if (u < e || v < e || w < e) continue;
      const P = [0, 1, 2].map((q) => pos[a * 3 + q] * u + pos[b * 3 + q] * v + pos[c * 3 + q] * w), k = y * T + x, r = base[k * 3] / 255, g = base[k * 3 + 1] / 255, l = base[k * 3 + 2] / 255, lum = r * 0.3 + g * 0.6 + l * 0.1, hi = Math.max(r, g, l), lo = Math.min(r, g, l), sat = (hi - lo) / Math.max(hi, 0.01);
      const reach = (p, sx, sy, sz) => { const d = Math.hypot((P[0] - p[0]) / sx, (P[1] - p[1]) / sy, (P[2] - p[2]) / sz); return 1 - smooth(0.75, 1, d); };
      let on = 0; const big = id === "metrobus" || id === "pesero" ? 0.8 : 1;
      for (const h of at.headlights) on = Math.max(on, reach(h, 0.34 * big, 0.17 * big, 0.45) * smooth(0.25, 0.6, lum) * (sat > 0.35 ? 0.3 : 1));
      for (const h of at.taillights) on = Math.max(on, reach(h, 0.36, 0.24, 0.4) * smooth(1.5, 2.2, r / Math.max(g, 0.02)) * smooth(0.12, 0.3, r) * (id === "taxi_rosa" ? 1 - smooth(0.35, 0.5, l) : 1) * (id === "metrobus" ? 0.4 : 1));
      if (at.taxi_sign) { const [sx, sy, sz] = at.taxi_sign; if (Math.abs(P[0] - sx) < 0.24 && P[1] > sy - 0.115 && Math.abs(P[2] - sz) < 0.14) on = Math.max(on, smooth(0.3, 0.7, lum)); }
      if (at.lightbar && P[1] > 1.53 && Math.abs(P[0]) < 0.68 && Math.abs(P[2] + 0.17) < 0.25) on = Math.max(on, smooth(0.25, 0.5, hi) * smooth(0.3, 0.6, sat));
      lamp[k] = Math.max(lamp[k], on * 255);
      let body = 0, detail = 0.7; const inWheel = hubs.some((h) => Math.hypot(P[1] - h[1], P[2] - h[2]) < h[3] * 1.04 && P[0] * h[0] > 0 && Math.abs(P[0]) > face - 0.3);
      if (!inWheel && P[1] > 0.17) {
        if (id === "taxi_rosa") { const pink = r > 0.35 && r > g * 1.5 && l > g * 1.25 && l > r * 0.35, white = lum > 0.55 && sat < 0.5; if (pink || white) { body = 1; detail = 0.7 * clamp(lum / (0.96 - 0.55 * smooth(0.1, 0.75, sat)), 0.55, 1.08); } }
        if (id === "vocho_clasico" || id === "pesero") { const green = g > 0.16 && g > r * 1.7 && g > l * 1.35, white = lum > (id === "pesero" ? 0.6 : 0.8) && sat < 0.2 && (P[1] > 0.95 && (id !== "pesero" || P[1] > 1.2)); if (green || white) { body = 1; detail = 0.7 * clamp(green ? (g / (id === "pesero" ? 0.38 : 0.5)) : lum / 0.93, 0.7, 1.08); } }
        if (id === "patrulla_ssc") { const navy = l > r * 1.25 && l > 0.06 && P[1] > 0.3 && lum < 0.2, white = lum > 0.6 && sat < 0.25, bar = P[1] > 1.45; if (navy || white || bar) { body = 1; detail = white && !bar ? 0.7 * clamp(lum / 0.93, 0.7, 1.05) : 0.7; } }
      }
      if (body && !(r > g * 1.5 && l > g * 1.2) && at.headlights.some((h) => reach(h, 0.3, 0.12, 0.4) > 0.2) && lum > 0.4 && id !== "pesero") body = id === "patrulla_ssc" ? 0 : id === "taxi_rosa" ? (Math.abs(P[1] - 0.73) < 0.075 ? 0 : 1) : 0;
      paint[k] = Math.max(paint[k], body * detail * 255);
    }
  }
  const ox = (tile % 3) * T, oy = (tile / 3 | 0) * T;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const s = (y * T + x) * 3, o = ((y + oy) * W + x + ox) * 3;
    for (let q = 0; q < 3; q++) color[o + q] = base[s + q];
    normal[o] = tex.normal[s]; normal[o + 1] = tex.normal[s + 1]; normal[o + 2] = lamp[s / 3];
    orm[o] = paint[s / 3]; orm[o + 1] = tex.metallicRoughness[s + 1]; orm[o + 2] = tex.metallicRoughness[s + 2];
  }
  m.letters = new Set(letters); m.dark = dark; m.tile = tile;
  return m;
}

const copy = (m) => ({ ...m, pos: [...m.pos], nor: [...m.nor], uv: [...m.uv], hub: [...m.hub], idx: [...m.idx] });
/** Moves every vertex. Wheels travel rigidly with their hub, grown by `grow`. */
function warp(m, f, grow = 1) {
  const o = copy(m);
  if (m.letters.size) o.idx = o.idx.filter((_, i) => !m.letters.has(i - (i % 3))); // No taxi letters on private cars.
  for (let i = 0; i < o.pos.length; i += 3) {
    const h = (i / 3) * 4, p = [o.pos[i], o.pos[i + 1], o.pos[i + 2]];
    if (o.hub[h + 3]) { const c = [o.hub[h], o.hub[h + 1], o.hub[h + 2]], z = f([0, 0.3, c[2]])[2], y = c[1] * grow; for (let q = 0; q < 3; q++) p[q] = (p[q] - c[q]) * (q ? grow : 1) + [c[0], y, z][q]; o.hub[h + 1] = y; o.hub[h + 2] = z; o.pos.splice(i, 3, ...p); }
    else o.pos.splice(i, 3, ...f(p));
  }
  // Fresh normals from the moved faces, blended over the welded vertices.
  const sum = new Map(), key = (v) => [0, 1, 2].map((q) => Math.round(o.pos[v * 3 + q] * 2000)).join();
  const before = new Map(), kb = (v) => [0, 1, 2].map((q) => Math.round(m.pos[v * 3 + q] * 2000)).join();
  const add = (src, map, k, a, b, c) => { const e = [0, 1, 2].map((q) => src[b * 3 + q] - src[a * 3 + q]), f = [0, 1, 2].map((q) => src[c * 3 + q] - src[a * 3 + q]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; for (const v of [a, b, c]) { const s = map.get(k(v)) ?? map.set(k(v), [0, 0, 0]).get(k(v)); for (let q = 0; q < 3; q++) s[q] += n[q]; } };
  for (let t = 0; t < o.idx.length; t += 3) { add(o.pos, sum, key, o.idx[t], o.idx[t + 1], o.idx[t + 2]); add(m.pos, before, kb, o.idx[t], o.idx[t + 1], o.idx[t + 2]); }
  for (let v = 0; v < o.pos.length / 3; v++) {
    if (o.hub[v * 4 + 3]) continue; const a = sum.get(key(v)), b = before.get(kb(v)); if (!a || !b) continue;
    const la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1, n = [0, 1, 2].map((q) => m.nor[v * 3 + q] + a[q] / la - b[q] / lb), l = Math.hypot(...n) || 1;
    for (let q = 0; q < 3; q++) o.nor[v * 3 + q] = n[q] / l;
  }
  return o;
}

/** Body and wheels are simplified apart so the wheels keep turning. */
function reduce(m, target, rim, weightUv = 1) {
  const n = m.pos.length / 3, P = new Float32Array(m.pos), A = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) A.set([m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], m.uv[i * 2], m.uv[i * 2 + 1]], i * 5);
  const groups = new Map(); for (let t = 0; t < m.idx.length; t += 3) { const h = m.idx[t] * 4, k = m.hub[h + 3] ? m.hub[h] + "," + m.hub[h + 2] : "body"; (groups.get(k) ?? groups.set(k, []).get(k)).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
  const out = { ...m, idx: [] };
  for (const [k, list] of groups) { const goal = (k === "body" ? target : rim) * 3, [r] = S.simplifyWithAttributes(new Uint32Array(list), P, 3, A, 5, [0.35, 0.35, 0.35, 3 * weightUv, 2 * weightUv], null, Math.min(goal, list.length), 1, target < 700 ? ["Permissive", "Prune"] : []); out.idx.push(...r); }
  return out;
}

/** Flat views of a vehicle in the strip under the tiles: side, roof, front and back. The far models wear them. */
function views(m, tile) {
  const ox = tile * 256, oy = T * 2, n = m.pos.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]); }
  const f = (v, k) => (v - lo[k]) / (hi[k] - lo[k]), list = [
    { x: 0, y: 0, w: 256, h: 96, at: (p) => [1 - f(p[2], 2), 1 - f(p[1], 1), -p[0]] }, // Right side, nose to the left.
    { x: 0, y: 96, w: 256, h: 96, at: (p) => [1 - f(p[2], 2), f(p[0], 0), p[1]] },
    { x: 0, y: 192, w: 128, h: 96, at: (p) => [f(p[0], 0), 1 - f(p[1], 1), p[2]] },
    { x: 128, y: 192, w: 128, h: 96, at: (p) => [1 - f(p[0], 0), 1 - f(p[1], 1), -p[2]] }];
  for (const [vi, v] of list.entries()) {
    const z = new Float32Array(v.w * v.h).fill(-1e9), P = (i) => { const [a, b, d] = v.at(m.pos.slice(i * 3, i * 3 + 3)); return [1 + a * (v.w - 2), 1 + b * (v.h - 2), d]; };
    for (let t = 0; t < m.idx.length; t += 3) {
      const I = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], facing = I.reduce((s, i) => s + [-m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], -m.nor[i * 3 + 2]][vi], 0); if (facing < 0.05) continue;
      const [p, q, r] = I.map(P), det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]); if (Math.abs(det) < 1e-6) continue;
      for (let y = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1]) - 1)); y <= Math.min(v.h - 1, Math.max(p[1], q[1], r[1]) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0]) - 1)); x <= Math.min(v.w - 1, Math.max(p[0], q[0], r[0]) + 1); x++) {
        const b = ((x + 0.5 - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (y + 0.5 - p[1])) / det, c = ((q[0] - p[0]) * (y + 0.5 - p[1]) - (x + 0.5 - p[0]) * (q[1] - p[1])) / det, a = 1 - b - c; if (a < -0.02 || b < -0.02 || c < -0.02) continue;
        const d = p[2] * a + q[2] * b + r[2] * c, k = y * v.w + x; if (d <= z[k]) continue; z[k] = d;
        const U = [0, 1].map((e) => m.uv[I[0] * 2 + e] * a + m.uv[I[1] * 2 + e] * b + m.uv[I[2] * 2 + e] * c), from = (Math.min(H - 1, Math.floor(U[1] * H)) * W + Math.min(W - 1, Math.floor(U[0] * W))) * 3, to = ((oy + v.y + y) * W + ox + v.x + x) * 3;
        for (let e = 0; e < 3; e++) { color[to + e] = color[from + e]; orm[to + e] = orm[from + e]; } normal[to] = normal[to + 1] = 128; normal[to + 2] = normal[from + 2];
      }
    }
    // Spread the border so that small mip levels stay clean.
    for (let pass = 0; pass < 14; pass++) { const old = z.slice(); for (let y = 0; y < v.h; y++) for (let x = 0; x < v.w; x++) { const k = y * v.w + x; if (old[k] > -1e8) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + dx, w = y + dy; if (u < 0 || w < 0 || u >= v.w || w >= v.h || old[w * v.w + u] < -1e8) continue; const a = ((oy + v.y + w) * W + ox + v.x + u) * 3, b = ((oy + v.y + y) * W + ox + v.x + x) * 3; for (const img of [color, normal, orm]) for (let e = 0; e < 3; e++) img[b + e] = img[a + e]; z[k] = 1; break; } } }
  }
  return (vi, p) => { const v = list[vi], [a, b] = v.at(p); return [(ox + v.x + 1 + clamp(a, 0, 1) * (v.w - 2)) / W, (oy + v.y + 1 + clamp(b, 0, 1) * (v.h - 2)) / H]; };
}
/** About 250 triangles dressed with the flat views: a hull and four prisms for wheels. */
function far(m, tile, target) {
  const view = views(m, tile), n = m.pos.length / 3, P = new Float32Array(m.pos), first = new Map(), weld = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((q) => Math.round(m.pos[i * 3 + q] * 500)).join(); if (!first.has(k)) first.set(k, i); weld[i] = first.get(k); }
  const body = []; for (let t = 0; t < m.idx.length; t += 3) if (!m.hub[m.idx[t] * 4 + 3]) { const v = [weld[m.idx[t]], weld[m.idx[t + 1]], weld[m.idx[t + 2]]]; if (v[0] !== v[1] && v[1] !== v[2] && v[0] !== v[2]) body.push(...v); }
  const clean = S.simplifyPrune(new Uint32Array(body), P, 3, 0.05); let [r] = S.simplify(clean, P, 3, target * 3, 0.4, []); if (r.length > target * 4.5) [r] = S.simplifySloppy(clean, P, 3, null, target * 3, 1);
  const o = { pos: [], nor: [], uv: [], hub: [], idx: [], letters: new Set(), dark: m.dark }, flat = [(tile % 3 + m.dark[0]) / 3, ((tile / 3 | 0) + m.dark[1]) * T / H], smoothN = new Map();
  const cross = (a, b, c) => { const e = [0, 1, 2].map((q) => P[b * 3 + q] - P[a * 3 + q]), f = [0, 1, 2].map((q) => P[c * 3 + q] - P[a * 3 + q]); return [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; };
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const faces = []; for (let t = 0; t < r.length; t += 3) { const c = cross(r[t], r[t + 1], r[t + 2]), u = unit(c); faces.push([[r[t], r[t + 1], r[t + 2]], u]); for (const i of [r[t], r[t + 1], r[t + 2]]) (smoothN.get(i) ?? smoothN.set(i, []).get(i)).push([u, Math.hypot(...c)]); }
  const vert = (p, nn, uv, hub = [0, 0, 0, 0]) => { o.pos.push(...p); o.nor.push(...nn); o.uv.push(...uv); o.hub.push(...hub); return o.pos.length / 3 - 1; };
  for (const [tri, u] of faces) {
    const [ax, ay, az] = u.map(Math.abs), vi = u[1] < -0.5 ? -1 : ay > 0.62 || (ay > ax && ay > az) ? 1 : ax > az ? 0 : u[2] > 0 ? 2 : 3;
    for (const i of tri) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], nn = [0, 0, 0]; for (const [v, w] of smoothN.get(i)) if (v[0] * u[0] + v[1] * u[1] + v[2] * u[2] > 0.6) for (let q = 0; q < 3; q++) nn[q] += v[q] * w; o.idx.push(vert(p, unit(nn), vi < 0 ? flat : view(vi, p))); }
  }
  const hubs = [...new Set(m.idx.map((i) => m.hub.slice(i * 4, i * 4 + 4).join()).filter((h) => !h.endsWith(",0")))].map((h) => h.split(",").map(Number));
  for (const h of hubs) {
    const s = Math.sign(h[0]), mine = []; for (let i = 0; i < n; i++) if (m.hub[i * 4 + 3] && Math.abs(m.hub[i * 4] - h[0]) + Math.abs(m.hub[i * 4 + 2] - h[2]) < 1e-6) mine.push(i);
    const R = h[1] * 1.025; let out = -9, inn = 9;
    for (const i of mine) { out = Math.max(out, P[i * 3] * s); inn = Math.min(inn, P[i * 3] * s); }
    inn = Math.max(inn, out - .22);
    const N = 8, ring = (x, k) => [s * x, h[1] + Math.sin(((k + 0.5) / N) * 6.2832) * R, h[2] + Math.cos(((k + 0.5) / N) * 6.2832) * R], c = vert([s * out, h[1], h[2]], [s, 0, 0], view(0, [0, h[1], h[2]]), h), a = [], b = [], d = [];
    for (let k = 0; k < N; k++) { const p = ring(out, k), q = ring(inn, k), nn = unit([0, p[1] - h[1], p[2] - h[2]]), edge = [0, h[1] + (p[1] - h[1]) * 0.93, h[2] + (p[2] - h[2]) * 0.93]; a.push(vert(p, [s, 0, 0], view(0, edge), h)); b.push(vert(p, nn, flat, h)); d.push(vert(q, nn, flat, h)); }
    for (let k = 0; k < N; k++) { const e = (k + 1) % N; o.idx.push(...(s > 0 ? [c, a[e], a[k]] : [c, a[k], a[e]])); o.idx.push(...(s > 0 ? [b[k], b[e], d[k], b[e], d[e], d[k]] : [b[k], d[k], b[e], b[e], d[k], d[e]])); }
  }
  return o;
}

const all = { pos: [], nor: [], uv: [], hub: [], idx: [] }, meta = {};
function save(id, m, style, source, light) {
  // hub.w: 0 body, 1 rear wheel, 2 front wheel, plus 4 x style.
  // Round off tread outliers before simplification so the tyres do not
  // pulse through the asphalt. Leave spokes and rims untouched.
  for (let i = 0; i < m.pos.length / 3; i++) {
    if (!m.hub[4*i+3]) continue;
    const y = m.hub[4*i+1], z = m.hub[4*i+2];
    const dy = m.pos[3*i+1]-y, dz = m.pos[3*i+2]-z, radius = Math.hypot(dy,dz);
    if (radius < .93*y) continue;
    const scale = y / radius;
    m.pos[3*i+1] = y + dy*scale;
    m.pos[3*i+2] = z + dz*scale;
  }
  // Keep a closed tread even when simplification removes the top of the
  // wheel under the fender. The open rim retains its textured spokes.
  const pivots = new Map();
  for (const i of m.idx) if (m.hub[i*4+3]) {
    const h = m.hub.slice(i*4,i*4+4);
    pivots.set(h.join(),h);
  }
  const lods = [m, reduce(m, 850, 76), light].map((l, level) => {
    const map = new Map(), v0 = all.pos.length / 3, i0 = all.idx.length;
    for (const i of l.idx) { if (!map.has(i)) { map.set(i, map.size); all.pos.push(...l.pos.slice(i * 3, i * 3 + 3)); all.nor.push(...l.nor.slice(i * 3, i * 3 + 3)); all.uv.push(...l.uv.slice(i * 2, i * 2 + 2)); all.hub.push(...l.hub.slice(i * 4, i * 4 + 3), l.hub[i * 4 + 3] + 4 * style); } all.idx.push(map.get(i)); }
    if (level < 2) for (const [x,r,z,turn] of pivots.values()) {
      const side = Math.sign(x), N = level ? 14 : 20, start = all.pos.length/3-v0;
      const width = Math.min(.095,r*.29);
      for (let j = 0; j < N; j++) {
        const a = j*2*Math.PI/N, c = Math.cos(a), s = Math.sin(a);
        for (const [off,scale,nx] of [[-width,1.005,0],[width,1.005,.47],[width+.006,.78,1]]) {
          const ny = Math.sqrt(1-nx*nx);
          all.pos.push(x+side*off,r+r*c*scale,z+r*s*scale);
          all.nor.push(side*nx,c*ny,s*ny);
          // Packed procedural rubber, same encoding as packVehicleGeometry.
          all.uv.push(30/255,32/255);
          all.hub.push(x,r,z,4*(3+36)+turn);
        }
        const u = start+3*j, v = start+3*((j+1)%N);
        for (let k = 0; k < 2; k++) {
          const a = u+k, b = v+k;
          if (side > 0) all.idx.push(a,b,a+1,b,b+1,a+1);
          else all.idx.push(a,a+1,b,b,a+1,b+1);
        }
      }
    }
    return [v0, all.pos.length/3-v0, i0, all.idx.length-i0];
  });
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const i of m.idx) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], m.pos[i * 3 + q]); hi[q] = Math.max(hi[q], m.pos[i * 3 + q]); }
  const hubs = [...new Set(m.idx.map((i) => m.hub.slice(i * 4, i * 4 + 4)).filter((h) => h[3] % 4).map((h) => h.map((v) => +v.toFixed(3)).join()))].map((s) => s.split(",").map(Number)).sort((a, b) => b[2] - a[2] || b[0] - a[0]);
  meta[id] = { lods, lo, hi, hubs, source, ...(manifest[id] ? { anchors: manifest[id].anchors } : {}) };
  console.log(id.padEnd(16), lods.map((l) => l[3] / 3).join(" "), lo.map((v) => v.toFixed(2)).join(","), hi.map((v) => v.toFixed(2)).join(","), "hubs", hubs.length);
}

const ids = Object.keys(AXLES); for (const [i, id] of ids.entries()) models[id] = await read(id, i);
const light = {}; for (const [i, id] of ids.entries()) light[id] = far(models[id], i, id === "metrobus" ? 120 : 165);
// Style 0: textured. 1: civil paint per instance. 2: delivery van, painted over the side windows.
for (const id of ids) save(id, models[id], 0, id, light[id]);
const derive = (id, from, style, f, grow) => save(id, warp(models[from], f, grow), style, from, warp(light[from], f, grow));
const lerpMap = (pairs) => (v) => { if (v <= pairs[0][0]) return v - pairs[0][0] + pairs[0][1]; for (let i = 1; i < pairs.length; i++) if (v <= pairs[i][0]) { const [a, b] = pairs[i - 1], [c, d] = pairs[i]; return b + ((v - a) / (c - a)) * (d - b); } const l = pairs[pairs.length - 1]; return v - l[0] + l[1]; };
const noSign = (roof, x, z0, z1) => ([a, b, c]) => [a, Math.abs(a) < x && c > z0 && c < z1 ? Math.min(b, roof) : b, c];
const flat = noSign(1.505, 0.26, -0.12, 0.2);
derive("sedan", "taxi_rosa", 1, flat);
// Hatchback: short tail and a roof that runs further back.
const tail = lerpMap([[-2.2, -1.86], [-1.6, -1.6], [2.2, 2.2]]);
derive("hatch", "taxi_rosa", 1, (p) => { const [x, y, z] = flat(p), up = smooth(1.0, 1.3, y) * smooth(-0.35, -1.0, z); return [x * 0.985, y * 1.02, tail(z) - up * 0.42]; });
// Sport utility: higher body, upright tail, bigger wheels.
const tall = lerpMap([[-2.2, -1.98], [-1.6, -1.6], [2.2, 2.2]]);
derive("suv", "taxi_rosa", 1, (p) => { const [x, y, z] = flat(p), up = smooth(1.0, 1.35, y) * smooth(-0.3, -1.05, z), h = 0.09 + y + Math.max(0, y - 0.45) * 0.17; return [x * 1.04, h + smooth(-1.0, -1.7, z) * smooth(0.8, 1.05, y) * 0.03, tall(z) - up * 0.62]; }, 1.13);
const roofBar = noSign(1.5, 0.75, -0.45, 0.12);
derive("berlina", "patrulla_ssc", 1, (p) => { const [x, y, z] = roofBar(p), front = 2.3 - 0.32 * smooth(0.45, 0.95, Math.abs(x)); return [x, y, Math.min(z, front)]; });
derive("vocho", "vocho_clasico", 1, noSign(1.575, 0.26, 0.05, 0.42));
derive("camioneta", "pesero", 2, (p) => p);
// Rear body of the articulated bus: the tail of the Metrobus, cut by a plane, behind a bellows.
{
  const cut = 0.35, dark = [models.metrobus.dark[0] / 3, (1 + models.metrobus.dark[1]) * T / H];
  const rear = (m, ribs) => {
    const b = copy(m); b.idx = []; const z = (i) => b.pos[i * 3 + 2], mix = (i, j) => { const t = (cut - z(i)) / (z(j) - z(i)); for (const [k, s] of [["pos", 3], ["nor", 3], ["uv", 2], ["hub", 4]]) for (let q = 0; q < s; q++) b[k].push(b[k][i * s + q] + (b[k][j * s + q] - b[k][i * s + q]) * t); return b.pos.length / 3 - 1; };
    for (let t = 0; t < m.idx.length; t += 3) { const I = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], poly = []; for (let q = 0; q < 3; q++) { const i = I[q], j = I[(q + 1) % 3]; if (z(i) <= cut) poly.push(i); if (z(i) <= cut !== z(j) <= cut) poly.push(mix(i, j)); } for (let q = 2; q < poly.length; q++) b.idx.push(poly[0], poly[q - 1], poly[q]); }
    const ring = (z, s) => [[1.2 * s, 0.42], [1.2 * s, 2.95], [0.95 * s, 3.08], [-0.95 * s, 3.08], [-1.2 * s, 2.95], [-1.2 * s, 0.42]].map(([x, y]) => [x, y, z]);
    { const s = b.pos.length / 3; for (const [x, y] of [[1.25, 0.4], [1.25, 3.22], [-1.25, 3.22], [-1.25, 0.4]]) { b.pos.push(x, y, cut - 0.01); b.nor.push(0, 0, 1); b.uv.push(...dark); b.hub.push(0, 0, 0, 0); } b.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); }
    for (let r = 0; r < ribs; r++) {
      const A = ring(0.25 + (r * 1.75) / ribs, r % 2 ? 1 : 0.94), B = ring(0.25 + ((r + 1) * 1.75) / ribs, r % 2 ? 0.94 : 1);
      for (let k = 0; k < 5; k++) { const q = [A[k], A[k + 1], B[k + 1], B[k]], e = q[1].map((v, i) => v - q[0][i]), f = q[3].map((v, i) => v - q[0][i]), c = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]], l = Math.hypot(...c) || 1, s = b.pos.length / 3; for (const v of q) { b.pos.push(...v); b.nor.push(...c.map((x) => -x / l)); b.uv.push(...dark); b.hub.push(0, 0, 0, 0); } b.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); }
    }
    return b;
  };
  save("remolque", rear(models.metrobus, 11), 0, "metrobus", rear(light.metrobus, 1));
}
const n = all.pos.length / 3, arrays = { pos: Int16Array.from(all.pos, (v) => Math.round(v * 2000)), nor: Int8Array.from({ length: n * 4 }, (_, i) => (i % 4 < 3 ? Math.round(all.nor[(i >> 2) * 3 + (i % 4)] * 127) : 0)), uv: Uint16Array.from(all.uv, (v) => Math.round(clamp(v, 0, 1) * 65535)), hub: Int16Array.from(all.hub, (v, i) => (i % 4 === 3 ? v : Math.round(v * 2000))), idx: Uint16Array.from(all.idx) };
const head = {}, parts = []; let at = 0;
for (const [k, a] of Object.entries(arrays)) { const type = a.constructor.name.replace("Array", "").toLowerCase(); head[k] = [type, at, a.length]; const b = Buffer.from(a.buffer), pad = (4 - (b.length % 4)) % 4; parts.push(b, Buffer.alloc(pad)); at += b.length + pad; }
let json = JSON.stringify({ meta, arrays: head }); while (Buffer.byteLength(json) % 4) json += " ";
const size = Buffer.alloc(4); size.writeUInt32LE(Buffer.byteLength(json)); writeFileSync(OUT + "fleet.bin", gzipSync(Buffer.concat([size, Buffer.from(json), ...parts]), { level: 9 }));
const raw = { raw: { width: W, height: H, channels: 3 } };
await sharp(color, raw).webp({ quality: 88, smartSubsample: true }).toFile(OUT + "color.webp");
await sharp(normal, raw).webp({ quality: 86, smartSubsample: true }).toFile(OUT + "normal.webp");
await sharp(orm, raw).webp({ quality: 84, smartSubsample: true }).toFile(OUT + "orm.webp");
for (const id of ids) copyFileSync(SRC + id + ".webp", OUT + id + ".webp");
console.log(n, "vertices", all.idx.length / 3, "triangles");
