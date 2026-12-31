// Shaders of the street furniture: the batched material, halos, pools of light,
// hanging cables and the droplets of fountains and steam. One draw call each.
import { CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, ZeroFactor, type IUniform } from "three";
import { dress, env, HAZE_PARS } from "../core/env";

// The perpendicular approaches swap after 14.5 s of green + 2.5 s amber.
// CPU drivers, walkers, emissive lenses and halos all read these seconds.
export const CYCLE = 34, GREEN = 14.5, AMBER = CYCLE / 2;
/** Shared by lamps, halos and pools: every lamp wakes up at its own moment of the dusk. */
export const lampSeed = (x: number, z: number) => { const v = x * 0.1373 + z * 0.0713; return v - Math.floor(v); };
export const lampOn = (seed: number, night: number) => { const t = Math.max(0, Math.min(1, (night - 0.13 - 0.16 * seed) / 0.07)); return t * t * (3 - 2 * t); };
const SHARED = /* glsl */ `
float lampSeed(vec2 p){ return fract(p.x * .1373 + p.y * .0713); }
float lampOn(float h){ return smoothstep(.13 + .16 * h, .2 + .16 * h, uNight) * (h > .985 ? step(.35, fract(sin(floor(uTime * 9.)) * 43.7)) : 1.); }
// 0 red, 1 yellow, 2 green. Same clock as signalPhase().
float signalLit(vec2 p, float axis){ float t = mod(uTime + dot(p, vec2(.045, .03)) + axis * ${(CYCLE / 2).toFixed(1)}, ${CYCLE.toFixed(1)}); return t < ${GREEN.toFixed(1)} ? 2. : t < ${AMBER.toFixed(1)} ? 1. : 0.; }`;

export function furnitureMaterial() {
  return dress(new MeshStandardMaterial({ roughness: 0.8, metalness: 0 }), "furniture", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      uniform float uTime, uNight; attribute vec4 tone; varying vec3 vTone, vAt, vNw; flat varying float vCat; flat varying vec3 vKind; ${SHARED}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vTone = tone.rgb * tone.rgb; vCat = floor(tone.a * 255. + .5); vec4 at4 = vec4(position, 1.); vNw = normal; vKind = vec3(0.);
        #ifdef USE_BATCHING
          at4 = batchingMatrix * at4; vNw = mat3(batchingMatrix) * vNw; vec2 root = batchingMatrix[3].xz, face = normalize(batchingMatrix[2].xz);
          // The paint on a rolling crate must travel with it. The local
          // z axis stays fixed while it tips, unlike its world position.
          vKind = vec3(face.x, lampOn(lampSeed(root)), signalLit(root, abs(face.x) > abs(face.y) ? 0. : 1.));
        #endif
        vAt = at4.xyz; vNw = normalize(vNw);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vTone, vAt, vNw; flat varying float vCat; flat varying vec3 vKind; vec3 furGlow; float furRough, furMetal;
      float fh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(fh(i), fh(i+vec2(1,0)), f.x), mix(fh(i+vec2(0,1)), fh(i+vec2(1,1)), f.x), f.y); }`)
      .replace("#include <color_fragment>", `
        vec3 c = vTone; furGlow = vec3(0.); furRough = .82; furMetal = 0.; float k = vCat, wear = fn(vAt.xz * 7. + vAt.y * 5.);
        if (k < .5) { c *= .9 + .16 * wear; }
        else if (k < 1.5) { furRough = .12; furMetal = .35; c = c * .8 + .02; furGlow = c * vec3(1., .8, .55) * uNight * .35; }
        else if (k < 2.5) { furRough = .42 + .2 * wear; furMetal = .35; c *= .9 + .15 * wear; }
        else if (k < 3.5) { furRough = .5; furGlow = c * mix(vec3(1.), vec3(1., .8, .55), .5) * (.06 + 1.9 * smoothstep(.12, .3, uNight)); }
        else if (k < 4.5) { furRough = .6; c *= .9 + .2 * wear; }
        else if (k < 5.5) { furRough = .75; c *= .8 + .35 * wear; furGlow = c * uSunColor * .05 * max(0., .5 - .5 * dot(vNw, uSunDir)); }
        else if (k < 6.5) { // Painted by chance: market colours.
          float h = fract(vKind.x * 7.31) * 6.; vec3 p = h < 1.6 ? vec3(.83, .05, .32) : h < 2.6 ? vec3(.02, .2, .52) : h < 3.4 ? vec3(.86, .36, .02) : h < 4.3 ? vec3(.02, .36, .2) : h < 5.2 ? vec3(.72, .03, .03) : vec3(.85, .6, .05);
          c *= p * (.9 + .2 * wear);
        }
        else if (k < 7.5) { furRough = .22; float rim = 1. - abs(dot(normalize(vNw), normalize(vAt - cameraPosition))); furGlow = mix(vec3(1., .74, .42), vec3(1., .5, .18), rim * .8) * vKind.y * 3.6; c *= .93; }
        else if (k < 10.5) { float on = 1. - step(.5, abs(k - 8. - vKind.z)); furRough = .3; furGlow = c * on * mix(3.2, 4.6, uNight); c *= mix(.12, .6, on); }
        else if (k < 11.5) { furRough = .3; furGlow = vec3(1., .72, .4) * vKind.y * 5.; }
        else { furRough = .3; furMetal = .75; }
        diffuseColor.rgb = c;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = furRough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = furMetal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += furGlow;");
  });
}

/** Instances of one small shape, every one described by two vec4. */
export class Swarm {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly a: Float32Array; readonly b: Float32Array; count = 0;
  constructor(readonly max: number, corners: number[], index: number[], material: ShaderMaterial, order: number) {
    const geo = new InstancedBufferGeometry(); geo.setAttribute("position", new BufferAttribute(new Float32Array(corners), 3)); geo.setIndex(index);
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4);
    geo.setAttribute("aA", new InstancedBufferAttribute(this.a, 4).setUsage(DynamicDrawUsage)); geo.setAttribute("aB", new InstancedBufferAttribute(this.b, 4).setUsage(DynamicDrawUsage));
    geo.instanceCount = 0; this.mesh = new Mesh(geo, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false;
  }
  begin() { this.count = 0; }
  push(ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number) {
    if (this.count >= this.max) return; const i = this.count++ * 4, { a, b } = this;
    a[i] = ax; a[i + 1] = ay; a[i + 2] = az; a[i + 3] = aw; b[i] = bx; b[i + 1] = by; b[i + 2] = bz; b[i + 3] = bw;
  }
  end() {
    const g = this.mesh.geometry; g.instanceCount = this.count; this.mesh.visible = this.count > 0;
    for (const k of ["aA", "aB"]) { const t = g.getAttribute(k) as InstancedBufferAttribute; t.clearUpdateRanges(); t.addUpdateRange(0, this.count * 4); t.needsUpdate = true; }
  }
}
const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], QI = [0, 1, 2, 0, 2, 3];
const OUTPUT = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
const HAZE_LEFT = "float clearAir(float d){ return exp(-uHazeAmount * d * 1.3); }";
const material = (key: string, vertexShader: string, fragmentShader: string, extra: Record<string, IUniform> = {}, additive = true) => {
  const m = new ShaderMaterial({ vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: additive ? OneFactor : OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  Object.assign(m.uniforms, env, extra); m.customProgramCacheKey = () => "cdmx-" + key; return m;
};

/** aA: position, size. aB: colour (or pole x,z,rot), kind (0..1 lamp, 2/3 signal, 4 stands). */
export const halos = (max: number) => new Swarm(max, QUAD, QI, material("halo", `
  ${HAZE_PARS} ${SHARED} ${HAZE_LEFT}
  uniform vec2 uScreen;
  attribute vec4 aA, aB; varying vec2 vUv; varying vec3 vC;
  void main(){
    vUv = position.xy; vec3 at = aA.xyz, c = aB.rgb; float on, radius = aA.w;
    if (aB.w < 1.5) on = lampOn(aB.w);
    else if (aB.w < 3.5) {
      float lit = signalLit(aB.xy, aB.w - 2.);
      at.y += (lit - 1.) * -.34 * aA.w;
      c = lit < .5 ? vec3(1., .025, .01) : lit < 1.5 ? vec3(1., .46, .015) : vec3(.01, 1., .24);
      vec2 eye = cameraPosition.xz - at.xz;
      float depth = max(1., length(eye));
      float facing = dot(eye, vec2(sin(aB.z),cos(aB.z))) / depth;
      on = smoothstep(.22, .7, facing) * mix(.22 + .32 * smoothstep(25., 70., depth), .85, uNight);
      // Keep a distant lens from blinking out between pixels. Cap the
      // apparent size and fade on oblique views, especially across lanes.
      float focal = .5 * projectionMatrix[1][1] * uScreen.y;
      radius = max(.85 * aA.w, min(2.35, depth * 9. / max(340., focal)));
    }
    else on = smoothstep(.12, .3, uNight);
    vec4 mv = viewMatrix * vec4(at, 1.); float d = length(mv.xyz), size = radius * (1. + .5 * smoothstep(40., 260., d)), least = d * .0042; float grown = max(size, least);
    mv.xyz *= max(0., 1. - .7 / max(d, .8)); mv.xy += position.xy * grown;
    vC = c * on * min(1., size / grown + .35) * clearAir(d) * smoothstep(1., 4., d);
    gl_Position = on < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv;
  }`, `
  varying vec2 vUv; varying vec3 vC;
  void main(){ float r = length(vUv); if (r > 1.) discard; float g = .95 * exp(-r * r * 34.) + .2 * exp(-r * r * 7.) * (1. - r) + .05 * pow(1. - r, 2.); gl_FragColor = vec4(vC * g, 1.); ${OUTPUT} }`, screen), 20);

/** Light on the pavement. aA: position, heading. aB: half length, half depth, colour mix, seed. */
export const pools = (max: number) => new Swarm(max, QUAD, [0, 2, 1, 0, 3, 2], material("pool", `
  ${HAZE_PARS} ${SHARED} ${HAZE_LEFT}
  attribute vec4 aA, aB; varying vec2 vUv, vAt; varying vec3 vC;
  void main(){
    vUv = position.xy; float c = cos(aA.w), s = sin(aA.w); vec2 q = position.xy * aB.xy; vec3 at = aA.xyz + vec3(q.x * c + q.y * s, 0., -q.x * s + q.y * c); vAt = at.xz;
    float on = aB.w > 1.5 ? smoothstep(.12, .3, uNight) : lampOn(aB.w), d = distance(cameraPosition, at);
    vC = mix(vec3(1., .62, .3), vec3(1., .42, .13), aB.z) * on * clearAir(d); gl_Position = on < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.);
  }`, `
  varying vec2 vUv, vAt; varying vec3 vC; uniform float uNight;
  void main(){ float r = length(vUv); if (r > 1.) discard; float f = 1. / pow(1. + r * r * 6., 1.5) * (1. - smoothstep(.55, 1., r)); gl_FragColor = vec4(vC * f * .115 * smoothstep(.1, .8, uNight), 1.); ${OUTPUT} }`), 2);

export const screen = { uScreen: { value: new Vector2(1600, 900) } };
/** Hanging wires. aA: start, sag. aB: end, radius. Never thinner than a pixel, they fade instead. */
export function cables(max: number) {
  const n = 12, corners: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) { corners.push(i / n, -1, 0, i / n, 1, 0); if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
  return new Swarm(max, corners, index, material("cable", `
    ${HAZE_PARS} attribute vec4 aA, aB; uniform vec2 uScreen; varying float vA; varying vec3 vRay2;
    void main(){
      float t = position.x, sway = sin(uTime * .9 + aA.x + aA.w * 9.) * .06 * aA.w; vec3 d = aB.xyz - aA.xyz, side = normalize(vec3(-d.z, 0., d.x) + 1e-4), p = aA.xyz + d * t; float k = 4. * t * (1. - t); p.y -= aA.w * k; p += side * sway * k;
      vec3 tan3 = d - vec3(0., aA.w * 4. * (1. - 2. * t), 0.); vec4 c0 = projectionMatrix * viewMatrix * vec4(p, 1.), c1 = projectionMatrix * viewMatrix * vec4(p + normalize(tan3) * .2, 1.);
      vec2 dir = (c1.xy / c1.w - c0.xy / c0.w) * uScreen; dir = dir / max(length(dir), 1e-5); vec2 n = vec2(-dir.y, dir.x);
      float px = aB.w * projectionMatrix[1][1] * uScreen.y * .5 / max(c0.w, .1), w = max(px, .75);
      vRay2 = p - cameraPosition; float dist = length(vRay2); vA = min(1., px / w) * (1. - smoothstep(110., 165., dist)); c0.xy += n * position.y * w * 2. / uScreen * c0.w; gl_Position = c0;
    }`, `
    ${HAZE_PARS} varying float vA; varying vec3 vRay2;
    void main(){ gl_FragColor = vec4(aerial(vec3(.012, .012, .014) + uSunColor * .004, vRay2, cameraPosition.y) * vA, vA); ${OUTPUT} }`, screen, false), 6);
}

const DROPS = 30;
/** Water and steam without state. aA: mouth, kind (0 water, 1 steam). aB: speed, size. */
export function jets(max: number) {
  const corners: number[] = [], index: number[] = [];
  for (let i = 0; i < DROPS; i++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) corners.push(x, y, i / DROPS); index.push(...QI.map((q) => q + i * 4)); }
  return new Swarm(max, corners, index, material("jet", `
    ${HAZE_PARS} attribute vec4 aA, aB; varying vec2 vUv; varying vec4 vC;
    float r1(float n){ return fract(sin(n * 91.7) * 4375.5); }
    void main(){
      float id = position.z, own = r1(id * 31. + aA.x + aA.z), t, size, a; vec3 p; vec2 along = vec2(0., 1.); float stretch = 1.;
      vec3 light = uHazeFar * .75 + uSunColor * .09 + vec3(.34, .42, .5) * uNight;
      if (aA.w < .5) {
        float g = 9.8, life = 2. * aB.y / g + .12; t = fract(uTime / life + id) * life; vec3 v = aB.xyz * (1. + (own - .5) * .09); v.xz += (vec2(own, r1(own * 7.)) - .5) * .28;
        p = aA.xyz + v * t; p.y -= .5 * g * t * t; vec3 vel = v - vec3(0., g * t, 0.); vec3 vv = mat3(viewMatrix) * vel; along = length(vv.xy) > .2 ? normalize(vv.xy) : along; stretch = 1.4 + length(vv.xy) * .42;
        size = aB.w * (.55 + 1.1 * t / life); a = .62 * (1. - .55 * t / life);
        float glint = pow(max(0., sin(t * 19. + own * 120.)), 10.);
        light += glint * (.38 * uSunColor + uNight * vec3(.57, .79, 1.));
      } else {
        float f = fract(uTime * .3 * (.8 + .4 * own) + id); p = aA.xyz + vec3(sin(f * 5. + own * 6.) * .13 * f + f * f * .35, f * 1.35, cos(f * 4. + own * 9.) * .13 * f) * aB.w; p.xz += (vec2(own, r1(own * 5.)) - .5) * aB.xz;
        size = (.07 + .3 * f) * aB.w; a = .1 * smoothstep(0., .15, f) * (1. - f) * (1. - f); light = uHazeFar * .7 + uSunColor * .1 + vec3(.9, .6, .34) * uNight * .8;
      }
      vec4 mv = viewMatrix * vec4(p, 1.); vec2 n = vec2(-along.y, along.x); mv.xy += (n * position.x + along * position.y * stretch) * size;
      vUv = position.xy; vC = vec4(aerial(light, p - cameraPosition, cameraPosition.y), a); gl_Position = projectionMatrix * mv;
    }`, `
    varying vec2 vUv; varying vec4 vC; void main(){ float r = dot(vUv, vUv); if (r > 1.) discard; float a = vC.a * (1. - r) * (1. - r); gl_FragColor = vec4(vC.rgb, 1.); ${OUTPUT} gl_FragColor *= a; }`, {}, false), 12);
}
