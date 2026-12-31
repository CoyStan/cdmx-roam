// Stage 3. Packs the street furniture models into public/props/props.bin with a
// light version of each one. Run after bake-landmarks.mjs. Per vertex: position,
// normal, tone (gamma 2 colour) and a surface category, see furniture-models.ts.
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { sourceDir } from "./source-paths.mjs";
const OUT = sourceDir("CDMX_PROPS_OUT", "public/props");
const LIB = sourceDir("CDMX_LIBRARY", "art/models");
const CITY = process.env.CDMX_MODELS ? sourceDir("CDMX_MODELS", "") + "web/public/models/" : sourceDir("CDMX_PROPS", "art/props");
await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
// id: triangles wanted at each level, 0 keeps the original.
const MODELS = {
  banca_alameda: [LIB, 1100, 150], puesto_tacos_lona: [LIB, 0, 520], triciclo_tamales: [LIB, 2300, 420], maceton_reforma: [LIB, 1300, 220],
  parabus_reforma: [LIB, 0, 380], modulo_policia: [LIB, 0, 320], carro_organillero: [LIB, 0, 320], ecobici_bici: [LIB, 1200, 200],
  acceso_metro: [CITY, 0], ecobici_dock: [CITY, 0, 160], el_david: [CITY, 9000, 1300], kiosco_flores_cdmx: [CITY, 0, 200], metrobus_estacion: [CITY, 0],
  puesto_periodicos_cdmx: [CITY, 0, 170], toldo_tianguis_rosa: [CITY, 0, 200], totem_metro_cdmx: [CITY, 0],
};
const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));

/** Everything in one soup, welded by position, normal, colour and category. */
async function load(file) {
  const doc = await io.read(file), seen = new Map(), pos = [], nor = [], tone = [], idx = [];
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getWorldMatrix(); if (!n.getMesh()) continue;
    for (const q of n.getMesh().listPrimitives()) {
      const P = q.getAttribute("POSITION"), N = q.getAttribute("NORMAL"), C = q.getAttribute("COLOR_0"), U = q.getAttribute("TEXCOORD_0"), K = q.getAttribute("_PANEL"), map = [];
      for (let i = 0; i < P.getCount(); i++) {
        const p = P.getElement(i, []), v = N.getElement(i, []), c = C.getElement(i, []);
        const w = [0, 1, 2].map((k) => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]), o = [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2]), l = Math.hypot(...o) || 1;
        // The library stores sqrt(linear), the city models linear with a surface code.
        const panel = K ? Math.round(K.getElement(i, [])[0]) : 0, cat = K ? (panel === -1 ? 1 : panel === -5 ? 5 : panel === -6 ? 3 : panel === -7 ? 12 : 0) : Math.floor(U.getElement(i, [])[0]);
        const t = [0, 1, 2].map((k) => byte(255 * (K ? Math.sqrt(Math.max(0, c[k])) : c[k])));
        const key = [...w.map((x) => Math.round(x * 2000)), ...o.map((x) => Math.round((x / l) * 60)), ...t, cat].join();
        if (!seen.has(key)) { seen.set(key, pos.length / 3); pos.push(...w); nor.push(...o.map((x) => x / l)); tone.push(...t, cat); }
        map[i] = seen.get(key);
      }
      const I = q.getIndices(), n = I ? I.getCount() : P.getCount();
      for (let i = 0; i < n; i += 3) { const a = [0, 1, 2].map((k) => map[I ? I.getScalar(i + k) : i + k]); if (a[0] !== a[1] && a[1] !== a[2] && a[0] !== a[2]) idx.push(...a); }
    }
  }
  return { pos: new Float32Array(pos), nor, tone, idx: new Uint32Array(idx) };
}
function reduce(g, tris) {
  if (!tris || g.idx.length / 3 <= tris) return g.idx;
  const n = g.pos.length / 3, attr = new Float32Array(n * 7);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { attr[i * 7 + k] = g.nor[i * 3 + k]; attr[i * 7 + 3 + k] = g.tone[i * 4 + k] / 255; } attr[i * 7 + 6] = g.tone[i * 4 + 3]; }
  let [out, err] = MeshoptSimplifier.simplifyWithAttributes(g.idx, g.pos, 3, attr, 7, [0.15, 0.15, 0.15, 0.5, 0.5, 0.5, 0.6], null, tris * 3, 0.5, ["Permissive", "Prune"]);
  if (out.length > tris * 3 * 1.6) { const s = MeshoptSimplifier.simplifySloppy(out, g.pos, 3, null, tris * 3, 0.2); if (s[0].length > 60) [out, err] = s; }
  void err; return out;
}
const pos = [], nor = [], tone = [], idx = [], meta = { q: 1000, models: {} };
mkdirSync(OUT, { recursive: true });
for (const [id, [dir, ...levels]] of Object.entries(MODELS)) {
  const file = dir + id + ".glb"; if (!existsSync(file)) throw Error("Missing model: " + file);
  const g = await load(file), lods = [], size = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = 0; i < g.pos.length; i++) { size[i % 3] = Math.min(size[i % 3], g.pos[i]); size[3 + (i % 3)] = Math.max(size[3 + (i % 3)], g.pos[i]); }
  for (const want of levels) {
    const list = reduce(g, want), at = new Map(), v0 = pos.length / 3, i0 = idx.length;
    for (const i of list) {
      if (!at.has(i)) { at.set(i, pos.length / 3 - v0); for (let k = 0; k < 3; k++) { pos.push(Math.round(g.pos[i * 3 + k] * 1000)); nor.push(Math.round(g.nor[i * 3 + k] * 127)); } tone.push(...g.tone.slice(i * 4, i * 4 + 4)); }
      idx.push(at.get(i));
    }
    lods.push([v0, pos.length / 3 - v0, i0, idx.length - i0]);
  }
  meta.models[id] = lods; console.log(id.padEnd(24), g.idx.length / 3, "->", lods.map((l) => l[3] / 3 + "t/" + l[1] + "v").join("  "), size.map((v) => v.toFixed(2)).join(" "));
}
const parts = { pos: ["int16", new Int16Array(pos)], nor: ["int8", new Int8Array(nor)], tone: ["uint8", new Uint8Array(tone)], idx: ["uint16", new Uint16Array(idx)] }, arrays = {}, chunks = []; let at = 0;
for (const [k, [type, a]] of Object.entries(parts)) { arrays[k] = [type, at, a.length]; const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(pad)); at += b.length + pad; }
let head = JSON.stringify({ meta, arrays }); while (Buffer.byteLength(head) % 4) head += " ";
const n = Buffer.alloc(4); n.writeUInt32LE(Buffer.byteLength(head));
writeFileSync(OUT + "props.bin", gzipSync(Buffer.concat([n, Buffer.from(head), ...chunks]), { level: 9 }));
console.log("vertices", pos.length / 3, "triangles", idx.length / 3, "bytes", statSync(OUT + "props.bin").size);
