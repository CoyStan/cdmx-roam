// The sky in one draw: gradient, sun, clouds, stars and the real sierras around the valley.
import { BackSide, BoxGeometry, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, NoColorSpace, OrthographicCamera, PlaneGeometry, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, TextureLoader, Vector3, Vector4, WebGLRenderTarget, ClampToEdgeWrapping, type Color, type Texture, type WebGLRenderer } from "three";
import { env, HAZE_PARS } from "../core/env";
import { asset } from "../core/asset";
import { readPack } from "../core/pack";

/** Tileable noise. R soft fbm, G ridged, B fine grain, A another fbm. */
export function noiseTile(N = 256) {
  const out = new Uint8Array(N * N * 4), hash = (x: number, y: number, s: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647 - 77); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const layer = (cells: number, seed: number) => {
    const o = new Float32Array(N * N), g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = hash(i % cells, (i / cells) | 0, seed);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * cells, v = (y / N) * cells, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      o[y * N + x] = (g[j * cells + i] * (1 - s) + g[j * cells + i1] * s) * (1 - t) + (g[j1 * cells + i] * (1 - s) + g[j1 * cells + i1] * s) * t;
    }
    return o;
  };
  const a = [4, 8, 16, 32, 64].map((c, i) => layer(c, i + 1)), b = [5, 10, 20, 40, 80].map((c, i) => layer(c, i + 11)), fine = layer(128, 31);
  for (let i = 0; i < N * N; i++) {
    let f = 0, r = 0, h = 0, w = 0.5; for (let k = 0; k < 5; k++) { f += a[k][i] * w; h += b[k][i] * w; r += (1 - Math.abs(b[k][i] * 2 - 1)) * w; w /= 2; }
    out[i * 4] = Math.max(0, Math.min(255, (f - 0.485) * 2.1 * 255 + 128)); out[i * 4 + 1] = Math.max(0, Math.min(255, r * 262)); out[i * 4 + 2] = fine[i] * 255; out[i * 4 + 3] = Math.max(0, Math.min(255, (h - 0.485) * 2.1 * 255 + 128));
  }
  const t = new DataTexture(out, N, N, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** The grey atlas of scripts/sky_bake.mjs unpacked into one RGBA panorama with mipmaps. */
async function clouds(renderer: WebGLRenderer, small: boolean, mobile = false): Promise<{ texture: Texture; rebake(): Promise<void> }> {
  const file = mobile ? "sky/clouds_m.webp" : small ? "sky/clouds_s.webp" : "sky/clouds.webp";
  const atlas = await new TextureLoader().loadAsync(asset(file));
  let rt: WebGLRenderTarget | null = null;
  async function bake() {
    // Reuse the browser image after a reset without keeping the temporary
    // GPU sheet or waiting for a network request while input is suspended.
    atlas.needsUpdate = true;
    atlas.colorSpace = NoColorSpace; atlas.generateMipmaps = false; atlas.minFilter = atlas.magFilter = NearestFilter;
    const w = atlas.image.width, h = atlas.image.height / 4;
    if (!rt) rt = new WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping, anisotropy: 4 });
    const m = new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: atlas } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: "uniform sampler2D map; varying vec2 vUv; float at(float k){ return texture2D(map, vec2(vUv.x, (vUv.y + 3. - k) / 4.)).r; } void main(){ gl_FragColor = vec4(at(0.), at(1.), at(2.), at(3.)); }" });
    const s = new Scene(), q = new Mesh(new PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q);
    const old = renderer.getRenderTarget();
    try { renderer.setRenderTarget(rt); renderer.render(s, new OrthographicCamera(-1, 1, 1, -1, 0, 1)); }
    finally { renderer.setRenderTarget(old); m.dispose(); q.geometry.dispose(); atlas.dispose(); }
  }
  await bake();
  return { texture: rt!.texture, rebake: bake };
}

export type SkyUniforms = Record<string, { value: any }>;
export async function createDome(renderer: WebGLRenderer, noise: Texture, small: boolean, u: Record<string, { value: Color | number | Vector3 }>, mobile = false) {
  const [cloud, hz] = await Promise.all([clouds(renderer, small, mobile), readPack<{ ang: Float32Array; top: Float32Array }>("world/horizon.bin")]);
  const A: number = hz.meta.samples, B: number = hz.meta.bands.length, half = new Uint16Array(A * B * 4), { ang, top } = hz.arrays; let popo = 0, best = 0;
  for (let b = 0; b < B; b++) for (let i = 0; i < A; i++) {
    // Keep the slope of each smoothed ridge in the spare blue channel. Fit
    // a line across five bearings (sum of k² = 10), in radians per radian.
    let s = 0, slope = 0, h = 0;
    for (let k = -2; k <= 2; k++) {
      const a = ang[b * A + ((i + k + A) % A)];
      s += a * (3 - Math.abs(k)); slope += a * k;
    }
    for (let k = -4; k <= 4; k++) h = Math.max(h, top[b * A + ((i + k + A) % A)] - Math.abs(k) * 60);
    const offset = (b * A + i) * 4;
    half[offset] = DataUtils.toHalfFloat(s * (10 / 9));
    half[offset + 1] = DataUtils.toHalfFloat(h / 1000);
    half[offset + 2] = DataUtils.toHalfFloat(slope * (A / (20 * Math.PI)));
    half[offset + 3] = DataUtils.toHalfFloat(1);
    const d = (i / A) * 360; if (b === 3 && d > 124 && d < 133 && ang[b * A + i] > best) { best = ang[b * A + i]; popo = i / A; }
  }
  const ridge = new DataTexture(half, A, B, RGBAFormat, HalfFloatType); ridge.wrapS = RepeatWrapping; ridge.magFilter = ridge.minFilter = LinearFilter; ridge.needsUpdate = true;
  const uniforms: SkyUniforms = { ...env, ...u, uNoise: { value: noise }, uCloud: { value: cloud.texture }, uRidge: { value: ridge }, uPopo: { value: new Vector4(popo, best, 0, 0) }, uEnv: { value: 0 } };
  const make = (uniforms: SkyUniforms) => new ShaderMaterial({
    name: "sky", uniforms, side: BackSide, depthWrite: false,
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }",
    fragmentShader: /* glsl */ `
precision highp float;
varying vec3 vDir;
${HAZE_PARS}
uniform vec3 uZenith, uMid, uBelt, uGlow, uDisc, uCloudLit, uCloudAmb, uCirrus, uCityGlow, uGroundEnv;
uniform vec4 uPopo;
uniform float uFall, uStars, uEnv, uCloudMix, uCloudCover, uMoon;
uniform sampler2D uNoise, uCloud, uRidge;
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 horizonTone(vec3 v){
  float toSun = pow(max(dot(normalize(vec3(v.x, 0.06, v.z)), normalize(vec3(uSunDir.x, 0.06, uSunDir.z))) * .5 + .5, 0.), 5.);
  return mix(uHazeFar, uHazeSun, toSun * .85);
}
void main(){
  vec3 v = normalize(vDir); float e = v.y, up = max(e, 0.);
  vec3 hz = horizonTone(v), col = uZenith + (uMid - uZenith) * exp(-up * 4.3);
  col = mix(col, hz, exp(-up * uFall));
  vec2 flat2 = normalize(v.xz + 1e-5), sun2 = normalize(uSunDir.xz);
  float face = dot(flat2, sun2), g = clamp(dot(v, uSunDir), 0., 1.);
  float airDepth = uHazeAmount * uHazeHeight;
  float belt = (up - .125) / .108;
  col += uBelt * (1. - smoothstep(-.8, .2, face)) * exp(-belt * belt);
  // A cool lunar aureole above the warmer glow of the valley.
  col += uMoon * vec3(.062, .089, .15) * (pow(g, 88.) * .38 + pow(g, 840.) * .62);
  float lift = smoothstep(-.02, .10, e);
  col += uGlow * (pow(g, 5.) * .17 + pow(g, 28.) * .42 + pow(g, 260.) * 1.8) * (.35 + .65 * lift);
  float az = atan(v.x, -v.z) / 6.2831853; if (az < 0.) az += 1.;
  float el = asin(clamp(e, -1., 1.));
  if (uStars > .01 && uEnv < .5 && e > 0.) {
    vec3 p = v * 210., c = fract(p) - .5; float h = h31(floor(p));
    col += vec3(.75, .85, 1.) * uStars * step(.990, h) * (1. - smoothstep(.02, .30, length(c))) * (h - .989) * 90. * smoothstep(.02, .35, e) * (.75 + .25 * sin(uTime * 3. + h * 900.));
  }
  vec3 disc = vec3(0.);
  if (uEnv < .5) { // Sun or moon.
    float a = acos(min(g, 1.)), w = fwidth(a) + 1e-5, r = mix(.0085, .0125, uMoon), d = 1. - smoothstep(r - w, r + w, a);
    vec3 q = (v - uSunDir * g) * 80.; float face2 = 1. - uMoon * .45 * smoothstep(.35, .7, texture2D(uNoise, q.xy * .16 + .3).r);
    disc = uDisc * d * face2;
  }
  float cover0 = 0.;
  if (e > 0.) {
    // High veil of ice, stretched by the wind.
    vec2 p = v.xz / (e + .20) * .5; vec2 bend = texture2D(uNoise, p * .13 + uTime * .00006).ra - .5;
    vec2 wind = vec2(dot(p, vec2(.93, .37)), dot(p, vec2(-.37, .93))) + bend * .34;
    float veil = texture2D(uNoise, vec2(wind.x * .22 + uTime * .0002, wind.y * 1.15)).r * .62 + texture2D(uNoise, vec2(wind.x * .7 + uTime * .0003, wind.y * 4.6)).a * .38;
    veil = smoothstep(.52, .92, veil) * smoothstep(.38, .72, texture2D(uNoise, p * .17 + .37).a);
    col = mix(col, uCirrus * (.75 + .6 * pow(g, 4.)), veil * .62 * smoothstep(.03, .3, e));
    // Carry the small eddies with the cloud bank. Keep the partial coverage
    // from the panorama's mip chain, especially on the smaller phone atlas.
    vec2 st = vec2(az + .055 * sin(uTime * .0035), sqrt(el / 1.5707963));
    vec2 n = texture2D(uNoise, vec2(st.x * 9., el * 5.) + uTime * .0006).ra - .5;
    st += n * vec2(.0011, .0022);
    vec2 dx = dFdx(st), dy = dFdy(st); if (abs(dx.x) > .5) dx.x = 0.; if (abs(dy.x) > .5) dy.x = 0.;
    vec4 t = textureGrad(uCloud, st, dx, dy); t.rgb *= t.rgb;
    vec2 grain = texture2D(uNoise, st * vec2(34., 9.) + n * .3).ga - .5;
    float density = clamp((t.a - .025) / .95, 0., 1.);
    density += dot(grain, vec2(.75, .55)) * density * (1. - density) * smoothstep(0., .12, e);
    float gap = (az - .336) / .045;
    float a = density * uCloudCover * (1. - .92 * exp(-gap * gap) * (1. - smoothstep(.10, .17, e)));
    // Direct light in RG, sky access in B. Thin edges scatter most where
    // the sun reaches them, leaving the bases lit mainly by the sky.
    float lit = mix(t.r, t.g, uCloudMix);
    float thin = 1. - density, silver = pow(g, 6.) * (.16 + thin * (.28 + .82 * lit + .42 * t.b));
    lit *= .65 + .32 * lit + .25 * t.b + .12 * grain.y;
    vec3 c = uCloudLit * (lit * (1. + .25 * (1. - g) * (1. - g)) + silver)
           + uCloudAmb * (.48 + .74 * t.b) + uCityGlow * (1. - t.b) * (.25 + .75 * exp(-up * 3.));
    c += uGlow * pow(g, 60.) * (.26 + .54 * thin);
    // More valley air along grazing rays. Use the same optical depth that
    // changes with the weather on the buildings below the cloud layer.
    float air = airDepth * (1. - up) / (up + airDepth);
    c = mix(c, mix(hz, col, .6), air);
    col = mix(col, c, a); cover0 = a;
  }
  col += disc * pow(1. - cover0, 4.);
  // Sierras, far to near. Heights are stretched so they read over the roofs, as they do to the eye.
  if (e < .16 && e > -.04) {
    float w = max(fwidth(e), 1e-5);
    float side = dot(sun2, vec2(-flat2.y, flat2.x));
    float mist = smoothstep(.12, .32, airDepth);
    float skyFill = smoothstep(0., .095, e);
    for (int b = 3; b >= 0; b--) {
      float fb = float(b), row = (fb + .5) / 4.; vec4 r = texture2D(uRidge, vec2(az, row)); float ang = r.x * .1;
      float edge = texture2D(uNoise, vec2(az * (19. + fb * 7.), fb * .27 + .1)).g - .55 + (texture2D(uNoise, vec2(az * (71. + fb * 9.), fb * .31)).r - .5) * .35;
      float sum = ang * (b == 3 ? 1.95 : 1.72) + edge * .0075 * smoothstep(.004, .02, ang) * (b == 3 ? .45 : 1.), cover = smoothstep(-w, w, sum - e) * step(.0015, ang);
      float rel = clamp(e / max(sum, 1e-4), 0., 1.), high = mix(2.3, r.y, rel);
      // The broad slopes catch side light. Narrow ravines descend from
      // the crest and fade into the valley air at the foot of each range.
      vec2 q = vec2(az * (46. - fb * 4.), rel * .46 + fb * .3);
      float n0 = texture2D(uNoise, q).g, n1 = texture2D(uNoise, q + vec2(side * .014, .012)).g;
      // Leave room for the folds in the snow even on steep, sunlit faces.
      float slopeLight = clamp(-side * r.z * 1.6, -.36, .36);
      float relief = clamp(.56 - face * .22 + slopeLight + (n0 - n1) * 4.8, .05, 1.3);
      vec3 rock = mix(vec3(.030, .052, .034), vec3(.10, .085, .075), smoothstep(3.2, 4.2, high + (n0 - .5) * .5));
      float snow = smoothstep(4.25, 4.75, high + (n0 - .5) * .9) * smoothstep(4.45, 4.95, r.y); rock = mix(rock, vec3(.86, .90, .97), snow * .92);
      vec3 lit = rock * (uSunColor * .95 * relief + uZenith * 1.3 + uMid * .5);
      // Separate the overlapping foothills from the high volcanoes. Rain
      // softens the distant bands first; all four meet the city haze at e=0.
      float transmission = b == 0 ? .66 : b == 1 ? .49 : b == 2 ? .37 : .28;
      transmission *= rel * (2. - rel);
      transmission = mix(transmission, .54, snow * rel) * smoothstep(.0015, .012, ang);
      transmission *= 1. - mist * (.15 + .12 * fb);
      vec3 air = mix(hz, uMid, (.23 + .08 * fb) * skyFill);
      lit = mix(air, lit, transmission);
      // Lights of the barrios that climb the hills.
      if (b < 2) { vec2 c = vec2(az * 2600., e * 900.); float l = step(.86, h31(vec3(floor(c), fb))) * smoothstep(.45, .1, length(fract(c) - .5)) * smoothstep(.55, .1, rel); lit += vec3(1., .6, .28) * l * uNight * .32; }
      col = mix(col, lit, cover);
    }
    // Don Goyo smokes a little.
    float dx = (az - uPopo.x) * 6.2831853, top = uPopo.y * 1.95;
    if (dx > -.01 && dx < .16) {
      float s = max(dx, 0.), axis = top + .004 + .016 * (1. - exp(-s * 42.)) + .05 * s, wide = .0028 + .085 * s;
      float puff = texture2D(uNoise, vec2(s * 9. - uTime * .0035, (e - axis) * 11.)).r * .7 + texture2D(uNoise, vec2(s * 27. - uTime * .006, e * 30.)).a * .4;
      float d = exp(-pow((e - axis) / wide, 2.)) * smoothstep(.25, .85, puff + .12) * (1. - smoothstep(.03, .15, s)) * smoothstep(-.004, .002, dx) * step(top * .985, e);
      col = mix(col, mix(hz, uCloudLit * .55 + uCloudAmb * .8, .5), d * .62);
    }
  }
  if (uEnv > .5) { // Reflections: streets below and a blurred row of buildings at eye level.
    float tower = texture2D(uNoise, vec2(floor(az * 46.) / 46. * 3.1, .4)).r * .30 + texture2D(uNoise, vec2(floor(az * 130.) / 130. * 2.3, .7)).r * .10 - .02;
    vec3 block = mix(uGroundEnv * (1.1 - .5 * face) + uCityGlow * .25, hz, .30);
    col = mix(col, block, smoothstep(.02, -.02, e - tower) * .8);
    col = mix(col, uGroundEnv + uCityGlow * .2, smoothstep(.0, -.12, e));
    col = min(col, vec3(3.));
  }
  gl_FragColor = vec4(max(col, 0.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const mesh = new Mesh(new BoxGeometry(2, 2, 2), make(uniforms)); mesh.frustumCulled = false; mesh.renderOrder = 900; mesh.name = "sky";
  // Same shader for the environment map, without the sun disc.
  const envScene = new Scene(), envMesh = new Mesh(mesh.geometry, make({ ...uniforms, uEnv: { value: 1 } })); envMesh.frustumCulled = false; envScene.add(envMesh);
  return { mesh, envScene, uniforms, rebake: cloud.rebake };
}
