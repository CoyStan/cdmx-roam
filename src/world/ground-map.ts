// One small picture of the whole city, 4 or 8 m per texel, filled as the chunks load.
// r: street lamp light, g: fallen jacaranda petals, b: tree crowns (their shade),
// a: district, 1 Centro Histórico, 0 Paseo de la Reforma, 0.5 the rest.
import { DataTexture, LinearFilter, RGBAFormat, Vector4, RepeatWrapping, LinearMipmapLinearFilter } from "three";
import { NW, SE, SIZE } from "../core/region";
import { asset } from "../core/asset";
import { PROP, type Chunk, type Game, type Graph } from "../core/types";
import type { WorldIndex } from "./chunks";

const COARSE = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
const MOBILE = COARSE && typeof screen !== "undefined" && Math.min(screen.width, screen.height) < 900;
const TEXEL = MOBILE ? 16 : COARSE ? 8 : 4;
const X0 = Math.floor(NW.x / SIZE) * SIZE, Z0 = Math.floor(NW.z / SIZE) * SIZE;
const W = (Math.ceil(SE.x / SIZE) * SIZE - X0) / TEXEL, H = (Math.ceil(SE.z / SIZE) * SIZE - Z0) / TEXEL;
const REACH = new Float32Array([8, 8, 10.5, 8.5, 3.6]); // Crown radius at scale 1.
export const cityUniforms = { uCity: { value: null as DataTexture | null }, uCityBox: { value: new Vector4(X0, Z0, W * TEXEL, H * TEXEL) }, uGrain: { value: null as DataTexture | null } };
export const CITY_PARS = /* glsl */ `
uniform sampler2D uCity, uGrain; uniform vec4 uCityBox;
vec4 cityAt(vec2 xz){ return texture2D(uCity, (xz - uCityBox.xy) / uCityBox.zw); }
`;
let made: Promise<void> | null = null, bytes: Uint8Array | null = null;
/** 1 Centro Histórico, 0 Paseo de la Reforma, 0.5 the rest. */
export function district(x: number, z: number) { const i = Math.floor((x - X0) / TEXEL), j = Math.floor((z - Z0) / TEXEL); return !bytes || i < 0 || j < 0 || i >= W || j >= H ? 0.5 : bytes[(j * W + i) * 4 + 3] / 255; }

/** Match the green channel of cityAt() used for flowers on the road. */
export function blossomAt(x: number, z: number) {
  if (!bytes) return 0;
  const u = (x-X0)/TEXEL-.5, v = (z-Z0)/TEXEL-.5;
  const i = Math.floor(u), j = Math.floor(v);
  if (i<0 || j<0 || i>=W-1 || j>=H-1) return 0;
  const a = (j*W+i)*4+1, b = a+4*W, f = u-i, t = v-j;
  const row = bytes[a]*(1-f) + bytes[a+4]*f;
  return (row*(1-t) + (bytes[b]*(1-f)+bytes[b+4]*f)*t)/255;
}

/** Pure CPU generator for tileable 256x256x4 5-octave smoothstep noise. */
export function buildGrainPixels(): Uint8Array {
  const S = 256, data = new Uint8Array(S * S * 4), sum = new Float32Array(S * S);
  const g = new Float32Array(128 * 128);
  // Precompute sub-cell smoothstep weights for the 5 power-of-2 octave scales (step = 32,16,8,4,2).
  const faTables: Float32Array[] = [];
  for (let o = 0, step = 32; o < 5; o++, step >>= 1) {
    const tbl = new Float32Array(step);
    for (let s = 0; s < step; s++) {
      const a = s / step;
      tbl[s] = a * a * (3 - 2 * a);
    }
    faTables.push(tbl);
  }
  let seed = 11;
  for (let c = 0; c < 4; c++) {
    sum.fill(0);
    for (let o = 0, n = 8, step = 32, k = 1; o < 5; o++, n <<= 1, step >>= 1, k *= 0.55) {
      const n2 = n * n, mask = n - 1, fa = faTables[o];
      for (let i = 0; i < n2; i++) {
        seed = (seed * 16807) % 2147483647;
        g[i] = seed / 2147483647;
      }
      for (let cy = 0; cy < n; cy++) {
        const r0 = cy * n, r1 = ((cy + 1) & mask) * n;
        for (let sy = 0; sy < step; sy++) {
          const fb = fa[sy], omfb = 1 - fb;
          let outIdx = (cy * step + sy) * S;
          for (let cx = 0; cx < n; cx++) {
            const cx1 = (cx + 1) & mask;
            const left = (g[r0 + cx] * omfb + g[r1 + cx] * fb) * k;
            const diff = (g[r0 + cx1] * omfb + g[r1 + cx1] * fb) * k - left;
            for (let sx = 0; sx < step; sx++) {
              sum[outIdx++] += left + diff * fa[sx];
            }
          }
        }
      }
    }
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < S * S; i++) {
      const v = sum[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const inv = 255 / (hi - lo);
    for (let i = 0; i < S * S; i++) data[i * 4 + c] = Math.round((sum[i] - lo) * inv);
  }
  return data;
}

/** Tileable fractal noise, four independent channels. */
function grain() {
  const t = new DataTexture(buildGrainPixels(), 256, 256, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Pure CPU city district + Reforma corridor rasterizer (shared with benchmarks/workers). */
export function buildCityBase(world: WorldIndex, graph: Graph, texel = TEXEL): { data: Uint8Array; width: number; height: number; x0: number; z0: number } {
  const x0 = Math.floor(NW.x / SIZE) * SIZE, z0 = Math.floor(NW.z / SIZE) * SIZE;
  const width = (Math.ceil(SE.x / SIZE) * SIZE - x0) / texel, height = (Math.ceil(SE.z / SIZE) * SIZE - z0) / texel;
  const data = new Uint8Array(width * height * 4);
  const { x: gx, z: gz, w: gw, h: gh, cell, data: rle } = world.grid;
  const zone = new Uint8Array(gw * gh);
  for (let i = 0, at = 0; i < rle.length; i += 2) {
    if (String(world.colonias[rle[i]]).toUpperCase().startsWith("CENTRO")) zone.fill(1, at, at + rle[i + 1]);
    at += rle[i + 1];
  }
  const invCell = 1 / cell;
  const colA = new Int32Array(width);
  for (let i = 0; i < width; i++) {
    const a = Math.floor((x0 + (i + 0.5) * texel - gx) * invCell);
    colA[i] = a >= 0 && a < gw ? a : -1;
  }
  const u32 = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const A128 = 0x80000000 >>> 0, A255 = 0xff000000 >>> 0;
  for (let j = 0; j < height; j++) {
    const z = z0 + (j + 0.5) * texel, b = Math.floor((z - gz) * invCell);
    const rowPix = j * width;
    if (b < 0 || b >= gh) {
      u32.fill(A128, rowPix, rowPix + width);
      continue;
    }
    const zRow = b * gw;
    for (let i = 0; i < width; i++) {
      const a = colA[i];
      u32[rowPix + i] = a >= 0 && zone[zRow + a] ? A255 : A128;
    }
  }
  const invTex = 1 / texel, q = 62 * invTex, q2 = q * q, invQ = 1 / q, invFall = 128 / 0.14;
  const maxI = width - 1, maxJ = height - 1;
  for (let ei = 0; ei < graph.edges.length; ei++) {
    const e = graph.edges[ei];
    if (e.cls >= 5 || !e.name.includes("Reforma")) continue;
    // Walk polyline linearly instead of re-scanning segments from 0 on each s += 14 step.
    const pts = e.pts, nPts = pts.length;
    let segIdx = 0, segStart = 0;
    let ax = pts[0], az = pts[1], dx = pts[2] - ax, dz = pts[3] - az, segL = Math.hypot(dx, dz) || 1e-6;
    for (let s = 0; s <= e.length; s += 14) {
      while (s > segStart + segL && segIdx + 5 < nPts) {
        segStart += segL;
        segIdx += 2;
        ax = pts[segIdx]; az = pts[segIdx + 1];
        dx = pts[segIdx + 2] - ax; dz = pts[segIdx + 3] - az;
        segL = Math.hypot(dx, dz) || 1e-6;
      }
      const ds = s - segStart;
      const ox = ax + (dx / segL) * ds, oz = az + (dz / segL) * ds;
      if (ox >= 1750) continue;
      const u = (ox - x0) * invTex - 0.5, v = (oz - z0) * invTex - 0.5;
      let j0 = Math.ceil(v - q); if (j0 < 0) j0 = 0;
      let j1 = Math.floor(v + q); if (j1 > maxJ) j1 = maxJ;
      for (let j = j0; j <= j1; j++) {
        const dy = j - v, dy2 = dy * dy;
        const rem = q2 - dy2;
        if (rem <= 0) continue;
        const half = Math.sqrt(rem);
        let i0 = Math.ceil(u - half); if (i0 < 0) i0 = 0;
        let i1 = Math.floor(u + half); if (i1 > maxI) i1 = maxI;
        const rowOff = j * width * 4;
        for (let i = i0; i <= i1; i++) {
          const ddx = i - u, dist2 = ddx * ddx + dy2;
          if (dist2 >= q2) continue;
          const d = Math.sqrt(dist2) * invQ;
          const val = d < 0.86 ? 0 : (d - 0.86) * invFall;
          const k = rowOff + i * 4 + 3;
          if (val < data[k]) data[k] = val;
        }
      }
    }
  }
  return { data, width, height, x0, z0 };
}

/** Stamps one chunk's lamps, tree shade and jacaranda petals into the city texture buffer. */
export function stampChunkProps(data: Uint8Array, width: number, height: number, x0: number, z0: number, texel: number, c: Chunk) {
  const d = c.data, pk = d.pk, pp = d.pp, pr = d.pr, ps = d.ps;
  const cx = c.x, cz = c.z, invTex = 1 / texel, maxI = width - 1, maxJ = height - 1;
  const qLamp = 15 * invTex, qLamp2 = qLamp * qLamp, invQLamp = 1 / qLamp;
  const twoPiOver256 = (Math.PI * 2) / 256;

  for (let idx = 0; idx < pk.length; idx++) {
    const kind = pk[idx];
    if (kind === PROP.LAMP || kind === PROP.REFORMA_LAMP) {
      const a = pr[idx] * twoPiOver256;
      const x = cx + pp[idx * 2] / 50 + Math.sin(a) * 1.8;
      const z = cz + pp[idx * 2 + 1] / 50 + Math.cos(a) * 1.8;
      const u = (x - x0) * invTex - 0.5, v = (z - z0) * invTex - 0.5;
      let j0 = Math.ceil(v - qLamp); if (j0 < 0) j0 = 0;
      let j1 = Math.floor(v + qLamp); if (j1 > maxJ) j1 = maxJ;
      for (let j = j0; j <= j1; j++) {
        const dy = j - v, dy2 = dy * dy, rem = qLamp2 - dy2;
        if (rem <= 0) continue;
        const half = Math.sqrt(rem);
        let i0 = Math.ceil(u - half); if (i0 < 0) i0 = 0;
        let i1 = Math.floor(u + half); if (i1 > maxI) i1 = maxI;
        const rowOff = j * width * 4;
        for (let i = i0; i <= i1; i++) {
          const ddx = i - u, dist2 = ddx * ddx + dy2;
          if (dist2 >= qLamp2) continue;
          const r = Math.sqrt(dist2) * invQLamp;
          const k = rowOff + i * 4;
          const vNext = data[k] + 170 * Math.pow(1 - r, 1.7);
          data[k] = vNext > 255 ? 255 : vNext;
        }
      }
    } else if (kind < 5) {
      const x = cx + pp[idx * 2] / 50, z = cz + pp[idx * 2 + 1] / 50;
      const r = REACH[kind] * (ps[idx] / 100);
      const rad = r * 1.15 > 5.7 ? r * 1.15 : 5.7;
      const q = rad * invTex, q2 = q * q, invQ = 1 / q;
      const rRatio = r / 5.7, strength = 255 * (rRatio >= 1 ? 1 : rRatio * rRatio);
      const u = (x - x0) * invTex - 0.5, v = (z - z0) * invTex - 0.5;
      let j0 = Math.ceil(v - q); if (j0 < 0) j0 = 0;
      let j1 = Math.floor(v + q); if (j1 > maxJ) j1 = maxJ;
      for (let j = j0; j <= j1; j++) {
        const dy = j - v, dy2 = dy * dy, rem = q2 - dy2;
        if (rem <= 0) continue;
        const half = Math.sqrt(rem);
        let i0 = Math.ceil(u - half); if (i0 < 0) i0 = 0;
        let i1 = Math.floor(u + half); if (i1 > maxI) i1 = maxI;
        const rowOff = j * width * 4;
        for (let i = i0; i <= i1; i++) {
          const ddx = i - u, dist2 = ddx * ddx + dy2;
          if (dist2 >= q2) continue;
          const dVal = Math.sqrt(dist2) * invQ;
          const t = (1 - dVal) * 2.4;
          const val = strength * (t >= 1 ? 1 : t);
          const k = rowOff + i * 4 + 2;
          if (val > data[k]) data[k] = val;
        }
      }
      if (kind === PROP.JACARANDA) {
        const pRad = r * 1.35 > 6.5 ? r * 1.35 : 6.5;
        const pq = pRad * invTex, pq2 = pq * pq, invPq = 1 / pq;
        let pj0 = Math.ceil(v - pq); if (pj0 < 0) pj0 = 0;
        let pj1 = Math.floor(v + pq); if (pj1 > maxJ) pj1 = maxJ;
        for (let j = pj0; j <= pj1; j++) {
          const dy = j - v, dy2 = dy * dy, rem = pq2 - dy2;
          if (rem <= 0) continue;
          const half = Math.sqrt(rem);
          let i0 = Math.ceil(u - half); if (i0 < 0) i0 = 0;
          let i1 = Math.floor(u + half); if (i1 > maxI) i1 = maxI;
          const rowOff = j * width * 4;
          for (let i = i0; i <= i1; i++) {
            const ddx = i - u, dist2 = ddx * ddx + dy2;
            if (dist2 >= pq2) continue;
            const dVal = Math.sqrt(dist2) * invPq;
            const k = rowOff + i * 4 + 1;
            const vNext = data[k] + 190 * Math.pow(1 - dVal, 1.2);
            data[k] = vNext > 255 ? 255 : vNext;
          }
        }
      }
    }
  }
}

/** Creates the picture once. Ground and flora share it. */
export function cityMap(g: Game): Promise<void> { return (made ??= build(g)); }

async function build(g: Game) {
  const world = g.worldIndex ?? (await fetch(asset("world/world.json")).then((r) => r.json())) as WorldIndex;
  const { data } = buildCityBase(world, g.graph, TEXEL);
  bytes = data;
  const tex = new DataTexture(data, W, H, RGBAFormat); tex.magFilter = tex.minFilter = LinearFilter; tex.needsUpdate = true;
  cityUniforms.uCity.value = tex; cityUniforms.uGrain.value = grain();
  // A patch travels to the card for each chunk, never the whole picture.
  const P = SIZE / TEXEL + 8, seen = new Set<string>(); let live = false;
  const add = (c: Chunk) => {
    const k = c.cx + "," + c.cz; if (seen.has(k)) return; seen.add(k);
    stampChunkProps(data, W, H, X0, Z0, TEXEL, c);
    if (!live) { tex.needsUpdate = true; return; }
    const i0 = Math.max(0, Math.min(W - P, (c.x - SIZE / 2 - X0) / TEXEL - 4)), j0 = Math.max(0, Math.min(H - P, (c.z - SIZE / 2 - Z0) / TEXEL - 4)), sub = new Uint8Array(P * P * 4);
    for (let j = 0; j < P; j++) sub.set(data.subarray(((j0 + j) * W + i0) * 4, ((j0 + j) * W + i0 + P) * 4), j * P * 4);
    // Straight to the card: the helper of the library asks the driver for its state, which stalls the frame.
    const gl = g.renderer.getContext() as WebGL2RenderingContext;
    if (gl.isContextLost()) { tex.needsUpdate = true; return; }
    const own = (g.renderer.properties.get(tex) as { __webglTexture?: WebGLTexture }).__webglTexture; if (!own) { tex.needsUpdate = true; return; }
    g.renderer.state.activeTexture(gl.TEXTURE0); g.renderer.state.bindTexture(gl.TEXTURE_2D, own); const st = g.renderer.state; st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4); st.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, i0, j0, P, P, gl.RGBA, gl.UNSIGNED_BYTE, sub); g.renderer.state.unbindTexture();
  };
  for (const c of g.chunks.list.values()) add(c);
  g.chunks.onAdd.push(add);
  g.renderer.domElement?.addEventListener("webglcontextrestored", () => { tex.needsUpdate = true; });
  requestAnimationFrame(() => requestAnimationFrame(() => { if (!g.renderer.getContext().isContextLost()) g.renderer.initTexture(tex); live = true; }));
}
