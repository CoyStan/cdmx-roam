// Shadows and sky light for the whole city, beyond the reach of the shadow map.
// A height field of the footprints is swept once per sun position: every cell learns how
// high the shadow over it reaches. A second channel holds the blurred height of the roofs,
// which tells how much sky a street sees. The materials read both with one lookup.
import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, Matrix4, RGFormat, ShaderChunk, ShaderLib, Vector3, Vector4 } from "three";
import { env } from "../core/env";
import { SIZE } from "../core/region";
import type { Chunk, Game } from "../core/types";
import type { Field } from "../world/collide";

export const shade = { uShadeMap: { value: null as unknown as DataTexture }, uShadeBox: { value: new Vector4(0, 0, 1, 1) }, uShadeFrom: { value: new Matrix4() }, uShadeSun: { value: new Vector3(1, 0, 0) } };

/** Teaches the built-in lights a stable tent filter, the far shadow and the narrow sky of the streets. Call before any material compiles. */
export function patchLights(hardwarePCF: boolean) {
  const empty = new DataTexture(new Uint16Array([DataUtils.toHalfFloat(-9), 0]), 1, 1, RGFormat, HalfFloatType); empty.needsUpdate = true; shade.uShadeMap.value = empty;
  Object.assign(env, shade); for (const k of ["physical", "standard", "lambert", "phong", "toon"] as const) { const l = (ShaderLib as any)[k]; if (l) Object.assign(l.uniforms, { uShadeMap: { value: empty }, uShadeBox: { value: new Vector4(0, 0, 1, 1) }, uShadeFrom: { value: new Matrix4() }, uShadeSun: { value: new Vector3(1, 0, 0) } }); }
  const chunk = ShaderChunk as Record<string, string>, swap = (name: string, from: string | RegExp, to: string) => { const next = chunk[name].replace(from, () => to); if (next === chunk[name]) console.warn("light patch", name); chunk[name] = next; };
  // Separable [1,2,1] tent. Combine neighbouring weights in each hardware
  // comparison so a sub-texel move changes weights continuously (four reads).
  if (hardwarePCF) swap("shadowmap_pars_fragment", /float phi = interleavedGradientNoise[\s\S]*?\) \* 0\.2;/, `
    vec2 uv = shadowCoord.xy * shadowMapSize - .5, f = fract(uv);
    vec2 center = (floor(uv) + .5) * texelSize;
    vec2 a = 3. - 2. * f, b = 1. + 2. * f;
    vec2 lo = center - texelSize * (1. - f) / a;
    vec2 hi = center + texelSize * (1. + f / b);
    shadow = (a.x * a.y * texture(shadowMap, vec3(lo, shadowCoord.z))
            + b.x * a.y * texture(shadowMap, vec3(hi.x, lo.y, shadowCoord.z))
            + a.x * b.y * texture(shadowMap, vec3(lo.x, hi.y, shadowCoord.z))
            + b.x * b.y * texture(shadowMap, vec3(hi, shadowCoord.z))) * .0625;`);
  chunk.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform sampler2D uShadeMap; uniform vec4 uShadeBox; uniform mat4 uShadeFrom; uniform vec3 uShadeSun;
  float shadeSky = 1.;
  // near: the answer of the shadow map. Outside its box the swept heights take over.
  float shadeFar(float near, vec4 coord, vec3 n){
    vec3 at = (uShadeFrom * vec4(coord.xyz, 1.)).xyz; n = n * mat3(viewMatrix);
    vec2 uv = (at.xz + n.xz * 5. + uShadeSun.xz * 1.5 - uShadeBox.xy) * uShadeBox.zw, inside = step(vec2(0.), uv) * step(uv, vec2(1.));
    vec2 h = texture2D(uShadeMap, uv).rg; float ok = inside.x * inside.y;
    float open = h.y - max(at.y, 0.); open = max(.5 * (open + sqrt(open * open + 90.)) - 2., 0.) * ok; shadeSky = 1. / (1. + open * .031);
    float far = mix(1., smoothstep(-1.6, 1.8, at.y - h.x), ok);
    vec3 q = abs(coord.xyz - .5) * 2.; return mix(near, far, smoothstep(.86, .99, max(max(q.x, q.y), q.z)));
  }
#endif`;
  swap("lights_fragment_begin", /getShadow\( directionalShadowMap\[ i \],[^;]*?vDirectionalShadowCoord\[ i \] \)/, "shadeFar(getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ), vDirectionalShadowCoord[ i ], geometryNormal)");
  swap("lights_fragment_maps", "irradiance += getIBLIrradiance( geometryNormal );", "irradiance += .50 * getIBLIrradiance( geometryNormal );");
  chunk.lights_fragment_maps += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  #if defined( RE_IndirectDiffuse )
    // The hemisphere already accounts for diffuse sky and ground bounce.
    // Occlude the low-frequency environment more than glossy reflections.
    irradiance *= shadeSky;
  #endif
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    radiance *= mix(1., shadeSky, .65);
  #endif
#endif`;
}

type Hero = { hill?: boolean; field: Field };
export class CityShade {
  private W: number; private H: number; private roofs: Float32Array; private over: Float32Array; private sky: Float32Array; private tmp: Float32Array; private out: Uint16Array;
  private job: Generator<void> | null = null; private dirty = false; private wait = 0; private known = new Set<string>(); private lut = new Uint16Array(4096);
  private dir = new Vector3(0, 1, 0); private x0 = 0; private z0 = 0; private rebuild = true; private first = true; private stale = true;
  constructor(private g: Game, private cell: number) {
    // A local window keeps the sweep cost independent of the extent of the city.
    this.W = this.H = Math.ceil(2 * (g.quality.chunkRadius + 1.5 * SIZE) / cell);
    this.center();
    const n = this.W * this.H;
    this.roofs = new Float32Array(n); this.over = new Float32Array(n); this.sky = new Float32Array(n); this.tmp = new Float32Array(n); this.out = new Uint16Array(n * 2);
    for (let i = 0; i < 4096; i++) this.lut[i] = DataUtils.toHalfFloat(i / 12 - 9);
    const t = new DataTexture(this.out, this.W, this.H, RGFormat, HalfFloatType); t.magFilter = t.minFilter = LinearFilter; t.wrapS = t.wrapT = ClampToEdgeWrapping; shade.uShadeMap.value.dispose(); shade.uShadeMap.value = t;
    shade.uShadeBox.value.set(this.x0, this.z0, 1 / (this.W * cell), 1 / (this.H * cell));
    g.chunks.onAdd.push((c) => this.add(c));
  }
  private center() {
    this.x0 = Math.round(this.g.focus.x / SIZE) * SIZE - this.W * this.cell / 2;
    this.z0 = Math.round(this.g.focus.z / SIZE) * SIZE - this.H * this.cell / 2;
  }
  private *heroes() {
    const w = this.g.collider as unknown as { heroes?: Hero[]; data?: Uint8Array }; if (!w.heroes || !w.data) return;
    for (const { field: f } of w.heroes) {
      if (f.x + f.w < this.x0 || f.z + f.h < this.z0 || f.x > this.x0 + this.W * this.cell || f.z > this.z0 + this.H * this.cell) continue;
      for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
        const v = w.data[f.at + j * f.w + i] * f.scale; if (v < 1) continue;
        const a = Math.floor((f.x + i - this.x0) / this.cell), b = Math.floor((f.z + j - this.z0) / this.cell); if (a < 0 || b < 0 || a >= this.W || b >= this.H) continue;
        const k = b * this.W + a; if (v > this.roofs[k]) this.roofs[k] = v;
      }
      yield;
    }
  }
  private add(c: Chunk) {
    const key = c.cx + "," + c.cz; if (this.known.has(key)) return; this.known.add(key); this.dirty = true;
    const d = c.data, s = this.cell; let at = 0;
    for (let b = 0; b < d.bn.length; b++) {
      const n = d.bn[b], h = d.bh[b] / 10; let z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < n; i++) { const z = d.bv[(at + i) * 2 + 1]; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const oz = c.z - this.z0, ox = c.x - this.x0;
      for (let j = Math.max(0, Math.ceil((z0 / 50 + oz) / s - 0.5)); j <= Math.min(this.H - 1, (z1 / 50 + oz) / s - 0.5); j++) {
        const z = (j + 0.5) * s - oz; let lo = 1e9, hi = -1e9; // Rings are nearly convex at this scale.
        for (let i = 0; i < n; i++) { const p = at + i, q = at + ((i + 1) % n), az = d.bv[p * 2 + 1] / 50, bz = d.bv[q * 2 + 1] / 50; if (az > z === bz > z) continue; const x = d.bv[p * 2] / 50 + ((z - az) / (bz - az)) * (d.bv[q * 2] / 50 - d.bv[p * 2] / 50); if (x < lo) lo = x; if (x > hi) hi = x; }
        for (let i = Math.max(0, Math.ceil((lo + ox) / s - 0.5)); i <= Math.min(this.W - 1, (hi + ox) / s - 0.5); i++) { const k = j * this.W + i; if (h > this.roofs[k]) this.roofs[k] = h; }
      }
      at += n;
    }
  }
  /** Starts a new sweep for this light. The texture changes when it is complete. */
  aim(dir: Vector3) { this.dir.copy(dir); this.job = this.run(); }
  private *run(): Generator<void> {
    if (this.rebuild) {
      yield* this.heroes();
      for (const c of this.g.chunks.list.values()) { this.add(c); yield; }
      this.rebuild = false;
    }
    const { W, H, roofs, over, sky, tmp, cell } = this, d = this.dir.clone(), l = Math.hypot(d.x, d.z) || 1e-3, dx = d.x / l, dz = d.z / l, slope = Math.max(0.05, d.y / l), blurred = this.stale || this.dirty; this.dirty = false; this.stale = true;
    // March away from the light. Rows are always the outer loop, from the lit side, so every cell finds its two sources done.
    const alongX = Math.abs(dx) >= Math.abs(dz), main = alongX ? dx : dz, side = (alongX ? dz : dx) / Math.abs(main), drop = (slope * cell) / Math.abs(main), f = Math.abs(side), up = Math.sign(main), sg = Math.sign(side) || 1, rowSign = alongX ? sg : up;
    for (let n = 0; n < H; n++) {
      const j = rowSign > 0 ? H - 1 - n : n, o = j * W;
      if (alongX) {
        const p = Math.max(0, Math.min(H - 1, j + sg)) * W; let i = up > 0 ? W - 1 : 0; over[o + i] = -9;
        for (let k = 1; k < W; k++) { const ka = o + i, kb = p + i; i -= up; const a = roofs[ka] > over[ka] ? roofs[ka] : over[ka], b = roofs[kb] > over[kb] ? roofs[kb] : over[kb], v = a + (b - a) * f - drop; over[o + i] = v > -9 ? v : -9; }
      } else if (n === 0) over.fill(-9, o, o + W);
      else { const p = (j + up) * W; for (let i = 0; i < W; i++) { const ka = p + i, kb = p + Math.max(0, Math.min(W - 1, i + sg)), a = roofs[ka] > over[ka] ? roofs[ka] : over[ka], b = roofs[kb] > over[kb] ? roofs[kb] : over[kb], v = a + (b - a) * f - drop; over[o + i] = v > -9 ? v : -9; } }
      if ((n & 15) === 15) yield;
    }
    // Roof heights blurred over some 50 m.
    const R = Math.max(1, Math.round(22 / cell)), m = 1 / (2 * R + 1);
    const blur = function* (src: Float32Array, dst: Float32Array, rows: number, cols: number, sr: number, sc: number) {
      for (let j = 0; j < rows; j++) { let s = 0; const o = j * sr; for (let i = -R; i <= R; i++) s += src[o + Math.max(0, Math.min(cols - 1, i)) * sc]; for (let i = 0; i < cols; i++) { dst[o + i * sc] = s * m; s += src[o + Math.min(cols - 1, i + R + 1) * sc] - src[o + Math.max(0, i - R) * sc]; } if ((j & 31) === 31) yield; }
    };
    if (blurred) { yield* blur(roofs, tmp, H, W, W, 1); yield* blur(tmp, sky, W, H, 1, W); yield* blur(sky, tmp, H, W, W, 1); yield* blur(tmp, sky, W, H, 1, W); } // Independent of the sun.
    this.stale = false;
    for (let k = 0, n = W * H; k < n; k++) { this.out[k * 2] = this.lut[Math.min(4095, ((over[k] + 9) * 12) | 0)]; this.out[k * 2 + 1] = this.lut[Math.min(4095, ((sky[k] + 9) * 12) | 0)]; if ((k & 65535) === 65535) yield; }
  }
  /** Runs for about `ms`. */
  update(dt: number, ms: number) {
    const { x, z } = this.g.focus;
    if (Math.abs(x - this.x0 - this.W * this.cell / 2) > SIZE || Math.abs(z - this.z0 - this.H * this.cell / 2) > SIZE) {
      this.center();
      this.known.clear(); this.roofs.fill(0); this.rebuild = this.stale = true;
      this.job = this.run();
    }
    if (!this.job && this.dirty && (this.wait -= dt) < 0) { this.wait = 2.5; this.job = this.run(); }
    if (!this.job) return;
    if (this.first && this.known.size) { ms = 1e9; this.first = false; }
    const t = performance.now(); let end = false;
    do end = !!this.job.next().done; while (!end && performance.now() - t < ms);
    if (end) {
      // Keep the old projection with the old texture until both can be swapped.
      shade.uShadeBox.value.set(this.x0, this.z0, 1 / (this.W * this.cell), 1 / (this.H * this.cell));
      this.job = null; shade.uShadeMap.value.needsUpdate = true;
      shade.uShadeSun.value.copy(this.dir).setY(0).normalize();
    }
  }
  finish() { if (this.job) this.update(0, 1e9); }
}
