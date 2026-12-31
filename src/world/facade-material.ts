// The facade texture array and the two materials of the buildings.
// The images are blitted into the arrays by the GPU, so no pixels are ever
// touched by the CPU and the mipmaps come from the driver.
import {
  BufferAttribute, BufferGeometry, Camera, ClampToEdgeWrapping, DataTexture, DoubleSide, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, NoBlending, RepeatWrapping, Scene,
  ShaderMaterial, SRGBColorSpace, Texture, UnsignedByteType, Vector4, WebGLArrayRenderTarget, type WebGLRenderer,
} from "three";
import { dress } from "../core/env";
import { asset } from "../core/asset";
import type { Quality } from "../core/types";

export type Tone = "brick" | "stucco" | "concrete" | "deco" | "strong" | "pale" | "stone" | "tezontle";
export interface Layer {
  id: string; w: number; th: number; g: number; f: number; k: number; crown: number; cut: number[]; bays: number;
  bal?: [number, number][]; sill?: number; zone?: number[]; shop?: [number, number]; tone?: Tone; tower?: number;
}
export interface Facades { layers: Layer[]; colour: Texture; surface: Texture; signs: Texture }

async function source(url: string) {
  const r = await fetch(asset(url)); if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.blob();
}
function decode(b: Blob) {
  return createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}
function texture(b: ImageBitmap, srgb: boolean, mips = true) {
  const t = new Texture(b); t.flipY = false; t.generateMipmaps = mips; t.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter;
  t.magFilter = LinearFilter; if (srgb) t.colorSpace = SRGBColorSpace; t.needsUpdate = true;
  return t;
}
async function signImage(q: Quality) {
  if (!q.mobile && q.tier === "high") {
    try { return await decode(await source("facades/signs.webp")); }
    catch { /* A missing 2K sheet can still use the small print. */ }
  }
  return decode(await source("facades/signs_1024.webp"));
}

export async function loadFacades(renderer: WebGLRenderer, q: Quality): Promise<Facades> {
  const size = q.facadeSize >= 1024 ? 1024 : 512, info = (await fetch(asset("facades/facades.json")).then((r) => r.json())) as { width: number; height: number; stack: number; layers: Layer[] };
  const n = info.layers.length, stacks = Math.ceil(n / info.stack), W = size, H = (size * info.height) / info.width;
  const make = (w: number, h: number, srgb: boolean) => {
    const t = new WebGLArrayRenderTarget(w, h, n, { type: UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping });
    if (srgb) t.texture.colorSpace = SRGBColorSpace;
    t.texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), q.tier === "high" ? 8 : 4); (t.texture as Texture & { mipmapsAutoUpdate: boolean }).mipmapsAutoUpdate = false;
    return t;
  };
  const colour = make(W, H, true), surface = make(W / 2, H / 2, false);
  async function bake() {
    for (const t of [colour, surface]) (t.texture as Texture & { mipmapsAutoUpdate: boolean }).mipmapsAutoUpdate = false;
    const blit = new ShaderMaterial({
      glslVersion: GLSL3, depthTest: false, depthWrite: false, blending: NoBlending, uniforms: { a: { value: null }, b: { value: null }, r: { value: new Vector4() }, both: { value: 0 } },
      vertexShader: "out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }",
      // Colour carries the wall mask in alpha. Surface is normal xy, roughness and light mask.
      fragmentShader: "in vec2 v; out vec4 o; uniform sampler2D a, b; uniform vec4 r; uniform float both; void main(){ vec2 p = vec2(v.x, r.x + (1. - v.y) * r.y); vec4 m = texture(b, p); o = both < .5 ? vec4(texture(a, p).rgb, m.r) : vec4(texture(a, p).rg, m.b, m.g); }",
    });
    const tri = new Mesh(new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), blit); tri.frustumCulled = false;
    const scene = new Scene(), cam = new Camera(), auto = renderer.autoClear, before = renderer.getRenderTarget(); scene.add(tri);
    // Keep the requests concurrent. Hold just the current and next set of
    // decoded pixels, at most 54 MiB on desktop and 18 MiB on a phone.
    const files = Array.from({ length: stacks }, (_, s) => Promise.allSettled([source(`facades/c${s}_${size}.webp`), source(`facades/n${s}_512.webp`), source(`facades/m${s}_${size}.webp`)]));
    const unpack = async (row: typeof files[number]) => Promise.allSettled((await row).map(async file => {
      if (file.status === "rejected") throw file.reason;
      return decode(file.value);
    }));
    const pending = files.slice(0, 2).map(unpack);
    let done = 0;
    const temporary: Texture[] = [];
    try {
      for (let s = 0; s < stacks; s++) {
        const [c, nn, m] = (await pending[0]).map(result => {
          if (result.status === "rejected") throw result.reason;
          return result.value;
        });
        // The colour copy is 1:1. Only generate temporary mips for masks
        // and normals sampled at half size. Both finished arrays keep mips.
        const tc = texture(c, true, false), tn = texture(nn, false, nn.width > W / 2), tm = texture(m, false), rows = Math.min(info.stack, n - s * info.stack);
        temporary.push(tc, tn, tm);
        renderer.autoClear = false;
        for (let i = 0; i < rows; i++) {
          blit.uniforms.r.value.set(i / rows, 1 / rows, 0, 0); blit.uniforms.b.value = tm; done++;
          if (done === n) for (const t of [colour, surface]) (t.texture as Texture & { mipmapsAutoUpdate: boolean }).mipmapsAutoUpdate = true;
          blit.uniforms.a.value = tc; blit.uniforms.both.value = 0; renderer.setRenderTarget(colour, s * info.stack + i); renderer.render(scene, cam);
          blit.uniforms.a.value = tn; blit.uniforms.both.value = 1; renderer.setRenderTarget(surface, s * info.stack + i); renderer.render(scene, cam);
        }
        renderer.setRenderTarget(before); renderer.autoClear = auto;
        for (const t of temporary) { t.dispose(); (t.image as ImageBitmap).close(); }
        temporary.length = 0;
        pending.shift();
        if (s + 2 < stacks) pending.push(unpack(files[s + 2]));
      }
    } finally {
      for (const t of temporary) t.dispose();
      // A failed stack still owns its successful siblings and any later results.
      for (const row of pending) void row.then(results => {
        for (const r of results) if (r.status === "fulfilled") r.value.close();
      });
      renderer.setRenderTarget(before); renderer.autoClear = auto;
      blit.dispose(); tri.geometry.dispose();
    }
  }
  const baking = bake(), labels = signImage(q).catch(error => {
    console.warn("Facade signs unavailable", error);
    return undefined;
  });
  try { await baking; }
  catch (error) {
    colour.dispose(); surface.dispose();
    void labels.then(bitmap => bitmap?.close());
    throw error;
  }
  // Signs modulate vertex colours. An offline atlas can leave the shops
  // unlettered without dropping every building or orphaning the targets.
  const bitmap = await labels;
  let signs: Texture;
  if (bitmap) {
    signs = texture(bitmap, true); signs.anisotropy = 8;
    signs.addEventListener("dispose", () => bitmap.close());
  } else {
    signs = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    signs.colorSpace = SRGBColorSpace; signs.needsUpdate = true;
  }
  let rebaking = false, again = false;
  renderer.domElement?.addEventListener("webglcontextrestored", async () => {
    if (rebaking) { again = true; return; }
    rebaking = true;
    do {
      again = false;
      try { await bake(); } catch (e) { console.warn("facades restore", e); }
    } while (again);
    rebaking = false;
  });
  return { layers: info.layers, colour: colour.texture, surface: surface.texture, signs };
}

/** Walls, roofs and tower tops. See facade-mesh.ts for the vertex layout. */
export function wallMaterial(f: Facades, q: Quality) {
  const N = f.layers.length, v4 = (g: (l: Layer) => [number, number, number, number]) => f.layers.map((l) => new Vector4(...g(l)));
  const uniforms = {
    uFacade: { value: f.colour }, uSurface: { value: f.surface },
    uL0: { value: v4((l) => [l.w, l.th, l.g, l.f]) },
    // z: street, office or apartment tower. w: curtain-wall panes per 10 m.
    uL1: { value: v4((l) => [l.k, l.crown, l.id === "tower_resid" ? 2 : l.tower ?? 0, l.bays === 6 ? 6 : 8]) },
    // MAKE.resid in bake-facades: a window on each side of two recessed doors.
    uCut: { value: v4((l) => l.id === "tower_resid" ? [.33, .5, .67, 2] : [l.cut[0] ?? 2, l.cut[1] ?? 2, l.cut[2] ?? 2, l.cut[3] ?? 2]) },
  };
  const m = new MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  return dress(m, "facade-" + q.tier, (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", /* glsl */ `#include <common>
attribute vec4 aFacade, aTint, aWall;
uniform vec4 uL0[${N}], uL1[${N}];
varying vec3 vP; varying vec2 vU; flat varying vec4 vF, vS; flat varying vec3 vTint; flat varying float vKind;`)
      .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
vF = aFacade; vTint = aTint.rgb * aTint.rgb; vKind = floor(aTint.a * 255. + .5);
{ // Whole floors that fit between the ground floor and the crown, and the scale that makes them end at the roof.
  float H = aWall.y * .1; vec4 up = uL0[int(aFacade.x)], lo = uL0[int(aFacade.y)]; float c = uL1[int(aFacade.x)].y;
  float n = max(0., floor((H - lo.z - c) / up.w + .5)), k = clamp(H / (lo.z + c + n * up.w), .82, 1.3);
  vS = vec4(H / k, n, fract(aWall.w / 32.), aWall.w); vU = vec2(aWall.x / 1600., position.y * .02 / k); }`)
      .replace("#include <project_vertex>", /* glsl */ `vP = (batchingMatrix * vec4(transformed, 1.)).xyz;
#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uFacade, uSurface; uniform vec4 uL0[${N}], uL1[${N}], uCut[${N}];
varying vec3 vP; varying vec2 vU; flat varying vec4 vF, vS; flat varying vec3 vTint; flat varying float vKind;
float fRough, fMetal; vec2 fN; vec3 fGlow;
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }
vec2 mirror(vec2 p){ return 1. - abs(fract(p * .5) * 2. - 1.); }`)
      .replace("#include <map_fragment>", /* glsl */ `
fMetal = 0.; fN = vec2(0.); fGlow = vec3(0.);
float dist = length(vRay), seed = vS.w;
if (vF.z > 1.5) { // Roofs.
  vec2 p = vP.xz / 10., dx = dFdx(p), dy = dFdy(p); vec3 a = textureGrad(uFacade, vec3(mirror(p + seed * .013), vF.x), dx, dy).rgb;
  float big = vnoise(vP.xz * .21 + seed), l = a.g / .5;
  vec3 c = vTint * mix(1., l, .8) * mix(.74, 1.1, big);
  if (vKind < .5) { // Waterproofing rolls, with the seams showing.
    float w = max(fwidth(vP.x + vP.z), 1e-3), k = abs(fract(vP.x * .8 + vP.z * .6) - .5); c *= 1. - .22 * smoothstep(.04 + w, .0, k) * smoothstep(.6, .1, w); c = mix(c, vec3(.32, .3, .27), smoothstep(.62, .9, vnoise(vP.xz * .5 + 40.)) * .55); fRough = .72;
  } else if (vKind < 2.5) { c = mix(c, vec3(.2, .19, .17), smoothstep(.55, .95, vnoise(vP.xz * .33 + 9.)) * .5); fRough = .85; }
  else { c *= .8 + .45 * h12(floor(vP.xz * 9.)) * smoothstep(120., 30., dist) + .2 * smoothstep(30., 120., dist); fRough = .95; }
  diffuseColor.rgb = c;
} else if (vF.z > .5) { // Party walls and roof volumes.
  vec2 p = vec2(vU.x, vP.y / 7.5 + seed * .37); vec2 dx = dFdx(p), dy = dFdy(p); p.x += seed * .11;
  vec4 a = textureGrad(uFacade, vec3(mirror(p), vF.x), dx, dy); vec4 b = textureGrad(uSurface, vec3(mirror(p), vF.x), dx, dy);
  diffuseColor.rgb = a.rgb * vTint * 1.75 * mix(.86, 1.08, vnoise(vec2(vP.x + vP.z, vP.y * .5) * .3 + seed)); fN = (b.xy * 2. - 1.) * .8; fRough = .92;
  #ifdef STREET_DETAIL
  // Only the undecorated party wall material can take a masonry scan.
  vec3 world = cameraPosition + vRay;
  float k = uScans*(1.-smoothstep(32.,56.,dist));
  if (k>0.) {
    float kind = world.y<1.15 ? 1. : (fract(seed*.382)<.54 ? 2. : 0.);
    vec2 st = vec2(vU.x*10., -world.y)/(kind==2. ? 2.45 : 3.7) + fract(seed*.323);
    vec3 relief;
    vec3 face = scanned(kind,st,relief);
    diffuseColor.rgb = mix(diffuseColor.rgb,face*mix(vec3(1.),vTint*2.,.52),k*.63);
    fN = mix(fN,(relief.xy-.5)*1.9,k);
    fRough = mix(fRough,relief.z,k);
  }
  #endif
} else {
  float y = vU.y, H = vS.x, n = vS.y; int up = int(vF.x), lo = int(vF.y); vec4 L = uL0[up], G = uL0[lo]; vec4 X = uL1[up];
  float u = vU.x, dU = dFdx(vU.x), eU = dFdy(vU.x), dY = dFdx(y), eY = dFdy(y), id, v, wide = L.w, th = L.y; int layer = up; float fv;
  if (y > H - X.y) { id = n + 1.; v = th - (H - y); fv = .5; }
  else if (y < G.z || n < .5) { id = 0.; layer = lo; u *= L.x / G.x; dU *= L.x / G.x; eU *= L.x / G.x; th = G.y; v = y; fv = y / G.z; }
  else { float q = (y - G.z) / L.w, i = min(floor(q), n - 1.), j = i > n - 1.5 ? X.x - 1. : mod(i, X.x); id = i + 1.; v = L.z + (j + q - i) * L.w; fv = q - i; }
  vec2 dx = vec2(dU, dY / th), dy = vec2(eU, eY / th); vec3 p = vec3(u, v / th, float(layer));
  vec4 a = textureGrad(uFacade, p, dx, dy), b = textureGrad(uSurface, p, dx, dy);
  float dirt = vnoise(vec2(u * 7. + seed, vP.y * .23)), glass = smoothstep(.22, .48, b.a) * (1. - smoothstep(.62, .8, b.a)), warm = smoothstep(.62, .9, b.a);
  vec3 c = a.rgb * mix(vec3(1.), vTint * 1.62, a.a);
  c *= mix(1., mix(.8, 1.06, dirt), 1. - glass);
  float tower = X.z, shop = id < .5 ? mod(vF.w, 2.) : 0., building = vS.z;
  bool upper = id > .5 && id <= n, apartment = upper && tower > 1.5, office = upper && tower == 1.;
  float fu = fract(u), cell, a0, a1, pane = 1., span = 1.;
  if (tower > .5 && !apartment) {
    // Keep individual panes for frame AA and reflections. Behind them, a
    // single room spans two, three or four panes, always a divisor of count.
    float count = X.w, x = fu * count;
    if (office) span = building < .5 ? 2. : count * .5;
    cell = floor(u * count);
    a0 = floor(x / span) * span / count;
    a1 = a0 + span / count;
    float fw = (abs(dU) + abs(eU)) * count;
    float edge = .5 - abs(fract(x) - .5);
    float frame = smoothstep(.012, .04 + fw * .5, edge);
    float sill = id < .5 ? .06 : .265;
    pane = frame * smoothstep(sill, sill + .055, fv) * (1. - smoothstep(.91, .98, fv));
    pane = mix(pane, .6, smoothstep(.32, .95, fw)) * step(id, n);
  } else {
    vec4 cut = uCut[layer], past = step(cut, vec4(fu));
    cell = floor(u) * 5. + dot(past, vec4(1.));
    a0 = max(max(cut.x * past.x, cut.y * past.y), max(cut.z * past.z, cut.w * past.w));
    a1 = min(min(cut.x > fu ? cut.x : 1., cut.y > fu ? cut.y : 1.), min(cut.z > fu ? cut.z : 1., cut.w > fu ? cut.w : 1.));
    // The balcony rail is glass too, but only the doors behind it emit.
    if (apartment && fu > .33 && fu < .67) pane = smoothstep(.37, .40, fv);
  }
  vec2 key = vec2(cell + seed * 1.7, id * 3.1 + seed * .31);
  vec2 suite = vec2(floor(cell / span) + seed * 1.7, key.y);
  float r = h12(key), r2 = h12(suite + 17.3);
  float floorSeed = h12(vec2(id, seed)), tenant = h12(office ? suite : vec2(floor(key.x / 4.), key.y));
  // The first tenants switch on before street lighting reaches full strength.
  float roomTime = uNight + .32 * min(1., 6.45 * uNight) * (1. - uNight);
  float night = smoothstep(.08, .95, roomTime);
  // After hours, whole suites stay open on busy floors. Homes switch on
  // independently. No time or camera coordinates enter the room keys.
  float odds = tower > .5 ? .92 : mix(.38, .9, shop);
  if (upper) odds = office ? .075 + .14 * building + .54 * floorSeed * floorSeed
                           : .22 + .16 * building + .19 * floorSeed + (apartment ? .08 : 0.);
  float footprint = max((abs(dU) + abs(eU)) * (tower > .5 ? X.w : 2.), (abs(dY) + abs(eY)) * (tower > .5 ? 1. : .667));
  float small = smoothstep(.35, 1.1, footprint);
  float draw = office ? mix(tenant, r, .14) : r;
  float threshold = odds * mix(.26, 1., night);
  float lit = mix(smoothstep(draw - .028, draw + .028, threshold), odds * night, small) * smoothstep(.12, .4, roomTime + (1. - r2) * .12);
  lit *= pane;
  vec3 lamp = mix(vec3(1., .37, .105), vec3(1., .72, .43), r2);
  if (r2 > .83 || (tower > .5 && !apartment && floorSeed > .4)) lamp = mix(vec3(.51, .76, 1.), vec3(1., .87, .69), tenant);
  // Keep some cool offices on each block among the warm evening rooms.
  lamp = mix(lamp, vec3(1., .55, .155), smoothstep(.48, .94, uNight) * step(.36, tenant) * .83);
  lamp *= mix(vec3(1.), vec3(1.55, .96, .61), (roomTime - uNight) * 3.7);
  float room = .55 + .45 * fv;
#ifdef FACADE_ROOMS
  if (glass > .05 && dist < 90.) {
    vec3 N = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz), T = normalize(cross(vec3(0., 1., 0.), N)), R = vRay / dist; vec3 d = vec3(dot(R, T), R.y, max(-dot(R, N), .05));
    float wm = max((a1 - a0) * (layer == lo ? G.x : L.x), 1.); vec3 o = vec3((fu - a0) / max(a1 - a0, .05) * wm, fv * 3., 0.);
    vec3 t = vec3((d.x > 0. ? wm - o.x : o.x) / max(abs(d.x), 1e-3), (d.y > 0. ? 3. - o.y : o.y) / max(abs(d.y), 1e-3), 3.6 / d.z); float k = min(t.x, min(t.y, t.z)); vec3 h = o + d * k;
    float shade = k == t.z ? .8 : k == t.x ? .6 : d.y > 0. ? 1.15 : .32; float furn = k == t.z ? smoothstep(.02, .0, abs(h.x / wm - .3 - r * .4) - .16) * step(h.y, 1. + r2) : 0.;
    shade *= (1. - .5 * furn) * (1.15 - .5 * h.z / 3.6) + .5 * exp(-3. * length(h - vec3(wm * .5, 2.9, 1.8)));
    float curtain = r2 < .45 && id > .5 && !office ? smoothstep(.03, .0, (fu - a0) / max(a1 - a0, .05) - .18 - .3 * r) * (.75 + .25 * sin(u * 220.)) : 0.;
    float near = smoothstep(90., 45., dist); room = mix(room, mix(shade, .85, curtain), near);
    c = mix(c, c * .6 + mix(vec3(.05, .048, .042), vec3(.24, .22, .19), curtain) * shade, glass * near * (tower > .5 ? .25 * pane : .8));
  }
#endif
  // Let a lit ceiling taper down to a darker sill. Fade blinds out with the pane.
  float blind = smoothstep(.16, .23, 1. - fv + .28 * r2);
  if (upper) {
    // Roller shades are visible even with the lights off. Soften the hem
    // by the pixel footprint and lose detail before the panes go subpixel.
    float hem = 1.24 - .71 * r2 - .16 * r;
    float aa = .012 + (abs(dY) + abs(eY)) / L.w;
    float cover = smoothstep(hem - aa, hem + aa, fv) * (1. - small) * pane;
    blind = 1. - cover;
    if (office) c *= mix(vec3(1.), .38 + 1.65 * vTint, glass);
    c = mix(c, vec3(.23, .22, .20) + .13 * vTint, cover * glass * .56);
  }
  room *= mix(.46 + .82 * fv, 1., small) * mix(.38 + .62 * blind, 1., small);
  float power = tower > .5 ? (id < .5 ? .86 : .78) : id < .5 ? mix(.62, 1.15, shop) : .94;
  fGlow = lamp * glass * lit * room * power * (.18 + 1.48 * fract(r2 * 7.3)) * mix(1., .45 + 2.2 * dot(a.rgb, vec3(.33)), .5);
  fGlow += a.rgb * vec3(1., .72, .42) * warm * (.25 + 5. * smoothstep(.1, .8, uNight));
  // Ground contact and reveals take less sky. Glass keeps a cool reflected
  // component in the unlit panes instead of changing with the wall paint.
  c *= 1. - .30 * (1. - smoothstep(.04, 1.35, vP.y)) * (1. - glass);
  c = mix(c, c * mix(.82, .28, lit) + vec3(.009, .021, .033) * (1. - lit), glass);
  if (shop > .5) fGlow += a.rgb * vec3(1., .75, .45) * (1. - glass) * (1. - a.a) * night * .55 * smoothstep(1., .55, fv); // Shop light spills on signs and stalls.
  if (tower > .5 && id > n + .5) fGlow += mix(vec3(1., .62, .3), vec3(.3, .75, 1.), step(.5, h12(vec2(seed, 4.)))) * night * step(h12(vec2(seed, 9.)), .55) * .9 * smoothstep(.2, 1., b.b + .3) * (1. - glass);
  // Floodlights on the pavement.
  float beam = .55 + .45 * sin(u * 6.283 * max(1., floor(L.x / 3.2)) - 1.57), flood = vF.w > 1.5 ? 1. : .38;
  fGlow += c * mix(vec3(1., .56, .24), vec3(1., .72, .42), smoothstep(0., 14., vP.y)) * night * flood * (1. - glass) * (exp(-vP.y * (vF.w > 1.5 ? .11 : .3)) * 1.5 * beam + (vF.w > 1.5 ? .1 : .02));
  #ifdef STREET_WEAR
  if (dist < 65.) {
    float worn = (1.-glass);
    float streak = vnoise(vec2(u*54.,vP.y*.32)+seed);
    float runoff = smoothstep(.5,.93,.47*streak+.53*dirt);
    float soot = 1.-smoothstep(.25,1.32+dirt,vP.y);
    c *= 1.-worn*(.37*runoff+.3*soot);
  }
  #endif
  diffuseColor.rgb = c; fN = (b.xy * 2. - 1.) * (1. - glass) * smoothstep(160., 40., dist); fN += glass * pane * (vec2(r, r2) - .5) * (tower > .5 ? .012 : .03);
  fRough = mix(max(b.z, .48), (tower > .5 ? .09 : .135) + .065 * r * pane, glass);
  fMetal = glass * (tower > .5 ? .62 : .29);
  #ifdef STREET_DETAIL
  vec3 world = cameraPosition + vRay;
  // Painted doors, frames, lettering and lamps share their wall's
  // albedo. Only cut at actual modelled bays. Never overlay a wall scan.
  vec2 block = world.xz - uShopCenter;
  if (all(lessThan(abs(block),vec2(40.)))) {
    if (world.y < 8.*texture2D(uOpenings,block/80.+.5).r) discard;
  }
  #endif
}`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = fRough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = fMetal;")
      .replace("#include <normal_fragment_maps>", /* glsl */ `
{ vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, T = cross(up, normal); normal = dot(T, T) > .2 ? normalize(normal + normalize(T) * fN.x + up * fN.y) : normal; }`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += fGlow;");
    if (q.tier !== "low") s.fragmentShader = "#define FACADE_ROOMS\n" + s.fragmentShader;
  });
}

/** Parapets, cornices, balconies, awnings, signs and roof clutter. Colour in aTone.rgb, night glow in aTone.a. */
export function detailMaterial(f: Facades) {
  const m = new MeshStandardMaterial({ map: f.signs, alphaTest: 0.4, shadowSide: DoubleSide, roughness: 0.82, metalness: 0 });
  return dress(m, "facade-detail", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aTone; varying vec4 vTone; varying float vY;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTone = vec4(aTone.rgb * aTone.rgb, aTone.a); vY = position.y * .02;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vTone; varying float vY;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= vTone.rgb;")
      .replace("#include <emissivemap_fragment>", `float dark = smoothstep(.1, .85, uNight);
totalEmissiveRadiance += diffuseColor.rgb * dark * (vTone.a * 1.5 + vec3(1., .6, .3) * .35 * exp(-vY * .3));`);
  });
}
