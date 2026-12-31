import type * as Three from "three";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";

type Engine = typeof Three;
type Point = [number, number, number];
const { PI, sin, cos } = Math;
const TAU = 2 * PI;
const stone = 0xb58672, cream = 0xffe2ad, ochre = 0xeda641, clay = 0xac4630;
const iron = 0x155347, gold = 0xe7aa45, bronze = 0x705039, glass = 0xffc574;
const brick = 13, water = 14, azulejo = 15, roseWindow = 16, doorPanel = 17;

// All coordinates are local metres. Kit packs gamma-2 colours and a surface id
// into tone. Keep even the illuminated parts in the same draw as the masonry.
function finish(THREE: Engine, k: Kit, name: string, lightXZ: [number, number], mirror = false) {
  const group = new THREE.Group();
  group.name = name;
  const material = dress(new THREE.MeshStandardMaterial(), "coyoacan", (s) => {
    // The four Centenario lamps form a rectangle, so folding both axes
    // gives the nearest pool of light with the same cost as a single lamp.
    s.uniforms.uCourtyard = { value: new THREE.Vector3(...lightXZ, mirror ? 1 : 0) };
    const vars = "varying vec3 vLocal, vPaint; flat varying float vSurface;";
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone; ${vars}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLocal = position; vPaint = tone.rgb * tone.rgb; vSurface = floor(tone.a * 255. + .5);
        if (vSurface == ${azulejo}.) vLocal.xy = tone.rg * vec2(255., 1.);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      ${vars}
      uniform vec3 uCourtyard;
      float tileHash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
        q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint;
        float metal = 0., rough = .84;
        float on = smoothstep(.09, .32, uNight);
        vec3 glow = paint * vec3(.52, .38, .32) * uNight;
        if (vSurface == ${CAT.WARM}.) {
          glow = paint * (.10 + 4.8 * on); rough = .32;
        } else if (vSurface == ${CAT.GLASS}.) {
          glow = paint * (.06 + 1.25 * on); rough = .27;
        } else if (vSurface == ${CAT.METAL}. || vSurface == ${CAT.GOLD}.) {
          rough = .38; metal = .62;
        } else if (vSurface == ${brick}.) {
          vec2 p = vLocal.xz / vec2(.56, .28);
          vec2 fw = max(fwidth(p), vec2(.001));
          p.x += .5 * mod(floor(p.y), 2.);
          vec2 d = abs(fract(p) - .5);
          vec2 joint = smoothstep(vec2(.475, .45) - fw, vec2(.5) + fw, d);
          float nearBrick = 1. - smoothstep(.25, 1., max(fw.x, fw.y));
          paint *= 1. + nearBrick * (.24 * (tileHash(floor(p)) - .5) - .38 * max(joint.x, joint.y));
          vec2 delta = mix(vLocal.xz, abs(vLocal.xz), uCourtyard.z) - uCourtyard.xy;
          glow = paint * (.13 * uNight + vec3(.86, .48, .17) * on * exp(-.064 * dot(delta, delta)));
        } else if (vSurface == ${azulejo}.) {
          // Four petals with a honey centre and a fine line of grout.
          float width = max(fwidth(vLocal.x), fwidth(vLocal.y));
          vec3 glaze = mix(vec3(.013, .145, .12), vec3(.016, .072, .24), uCourtyard.z);
          paint = vec3(.42, .31, .2);
          if (width < .35) {
            vec2 p = abs(fract(vLocal.xy) - .5);
            float edge = max(p.x, p.y), aa = max(.004, .55 * width);
            float petal = length(vec2(edge - .22, 1.45 * min(p.x, p.y)));
            vec3 tile = mix(glaze, vec3(.97, .81, .53), smoothstep(.18-aa, .18+aa, petal));
            tile = mix(vec3(.94, .37, .025), tile, smoothstep(.105-aa, .105+aa, length(p)));
            tile = mix(tile, glaze, smoothstep(.407-aa, .407+aa, edge));
            tile = mix(tile, vec3(.65, .48, .33), smoothstep(.475-aa, .475+aa, edge));
            paint = mix(tile, paint, smoothstep(.08, .35, width));
          }
          rough = .32;
          glow = paint * .38 * uNight;
        } else if (vSurface == ${roseWindow}. || vSurface == ${doorPanel}.) {
          // One roundel between each pair of spokes, repeated in brass on the doors.
          bool windowPane = vSurface == ${roseWindow}.;
          vec2 p = windowPane ? abs(vLocal.xy - vec2(0., 13.6)) / 1.67
            : abs(abs(vLocal.xy - vec2(0., 3.155)) - vec2(1.25, 1.295)) / .77;
          float r = length(p);
          float lobe = length(vec2(max(p.x, p.y), min(p.x, p.y)) - vec2(.575, .238));
          float aa = max(.005, .6 * fwidth(r));
          float band = min(abs(lobe - .218), min(abs(r - .38), abs(r - .86)));
          vec3 trim = windowPane ? vec3(.025, .052, .04) : vec3(.63, .275, .05);
          vec3 inset = windowPane ? mix(paint, vec3(.02, .19, .29), smoothstep(.20-aa, .20+aa, lobe)) : paint;
          vec3 motif = mix(trim, inset, smoothstep(.026-aa, .026+aa, band));
          paint = mix(motif, paint, smoothstep(.035, .09, aa));
          rough = windowPane ? .27 : .56;
          glow = paint * (windowPane ? .06 + 1.25 * on : .38 * uNight);
        } else if (vSurface == ${water}.) {
          // Highlights move outwards down the jets and across both pools.
          float crossWave = sin(dot(vLocal, vec3(37., 18., 33.)) + 3. * uTime);
          float ripple = sin(23. * length(vLocal.xz) - 6. * uTime + crossWave);
          float crest = smoothstep(.36, .98, .65 * ripple + .35 * crossWave) * (1. - smoothstep(22., 50., vViewPosition.z));
          paint = mix(paint * vec3(.47, .82, .96), vec3(.82, 1., 1.), .46 * crest);
          metal = .27; rough = .17 + .05 * ripple;
          glow = paint * (.54 * uNight + .16 * crest);
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow;");
  });
  const mesh = new THREE.Mesh(k.geometry(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

// Draw a facade along X facing +Z, then turn just its new vertices into place.
function place(k: Kit, x: number, y: number, z: number, yaw: number, draw: () => void) {
  const start = k.pos.length, c = cos(yaw), s = sin(yaw);
  draw();
  for (let i = start; i < k.pos.length; i += 3) {
    const px = k.pos[i], pz = k.pos[i + 2], nx = k.nor[i], nz = k.nor[i + 2];
    k.pos[i] = x + c * px + s * pz;
    k.pos[i + 1] += y;
    k.pos[i + 2] = z - s * px + c * pz;
    k.nor[i] = Math.round(c * nx + s * nz);
    k.nor[i + 2] = Math.round(-s * nx + c * nz);
  }
}

// A flat face with counterclockwise corners, used for cut stone and glazed tiles.
function face(k: Kit, a: Point, b: Point, c: Point, d: Point, color: number, cat = 0) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const scale = 127 / Math.hypot(nx, ny, nz), i = k.pos.length / 3;
  const rgb = [16, 8, 0].map(shift => {
    const v = ((color >> shift) & 255) / 255;
    return Math.round(255 * Math.sqrt(v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
  });
  for (const p of [a, b, c, d]) {
    k.pos.push(...p);
    k.nor.push(Math.round(nx * scale), Math.round(ny * scale), Math.round(nz * scale));
    k.tone.push(...rgb, cat);
  }
  k.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
}

// Extruded semicircular archivolt. A level upper edge fills the spandrels
// on freestanding gateways while leaving the passage below genuinely open.
function arch(k: Kit, x: number, spring: number, z: number, r: number, trim: number,
              depth: number, color: number, top?: number, steps = 14) {
  const edge = (i: number, outer: boolean, back: boolean): Point => {
    const angle = PI * i / steps, radius = r + (outer ? trim : 0);
    return [x + radius * cos(angle), outer && top ? top : spring + radius * sin(angle), z + (back ? -.5 : .5) * depth];
  };
  for (let i = 0; i < steps; i++) {
    const a = edge(i, false, false), b = edge(i, true, false), c = edge(i + 1, true, false), d = edge(i + 1, false, false);
    const e = edge(i, false, true), f = edge(i, true, true), g = edge(i + 1, true, true), h = edge(i + 1, false, true);
    face(k, a, b, c, d, color);
    face(k, h, g, f, e, color);
    face(k, a, d, h, e, color);
    face(k, b, f, g, c, color);
  }
}

function cross(k: Kit, x: number, y: number, z: number, size: number) {
  k.box(x, y + size * .5, z, .12 * size, size, .12 * size, gold, CAT.GOLD)
    .box(x, y + size * .7, z, .65 * size, size * .12, .14 * size, gold, CAT.GOLD);
}

function gateway(k: Kit, count: number, z: number) {
  const spacing = 5.8, span = spacing * count;
  for (let i = 0; i < count; i++) {
    const x = (i + .5) * spacing - span / 2;
    arch(k, x, 3.3, z, 2.2, 0, 1.1, ochre, 6.25);
    arch(k, x, 3.3, z, 2.13, .38, 1.32, cream);
    k.box(x, 5.66, z, .48, .74, 1.48, stone);
  }
  for (let i = 0; i <= count; i++) {
    const x = i * spacing - span / 2;
    k.box(x, 1.65, z, 1.4, 3.3, 1.1, ochre)
      .box(x, .48, z, 1.7, .96, 1.45, stone)
      .box(x, 3.19, z, 1.72, .28, 1.46, cream)
      .box(x, 4.76, z, 1.4, 3, 1.12, ochre)
      .box(x, 6.83, z, .78, .6, .78, cream)
      .ball(x, 7.35, z, .34, 7, 4, stone, CAT.PLAIN, 1.25);
  }
  k.box(0, 6.34, z, span + 1.68, .24, 1.6, cream)
    .box(0, 6.52, z, span + 1.8, .14, 1.68, clay);
}

function dome(k: Kit) {
  const z = -18;
  k.lathe(0, z, [[6.8, 13], [6.8, 14.1], [6.2, 14.5], [6.2, 18], [6.6, 18.2], [6.6, 18.7], [6.2, 19]], 16, ochre, 0, PI / 16);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4;
    place(k, sin(a) * 6.1, 0, z + cos(a) * 6.1, a, () => {
      k.box(0, 16.25, 0, 1.6, 2.8, .2, cream).box(0, 16.25, .12, 1.18, 2.32, .12, glass, CAT.GLASS)
        .box(0, 16.25, .2, .12, 2.42, .1, stone);
    });
  }
  const tile = (i: number, j: number): Point => {
    const a = i * TAU / 32, t = j * 1.4 / 10, r = cos(t) * 6.2;
    return [r * cos(a), 19 + 6.9 * sin(t), z + r * sin(a)];
  };
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 10; j++) {
      const color = j === 2 || j === 7 ? ((i + j) % 2 ? cream : 0x194c7b) : ((i + j) % 2 ? 0xe09832 : 0xf1bd55);
      face(k, tile(i, j), tile(i, j + 1), tile(i + 1, j + 1), tile(i + 1, j), color);
    }
    if (i % 4 === 0) k.pipe(Array.from({ length: 11 }, (_, j) => tile(i, j)), .14, .1, 5, cream);
  }
  k.lathe(0, z, [[1.32, 25.68], [1.32, 26], [.91, 26.2], [.91, 28], [1.15, 28.15], [.9, 28.7], [0, 29.25]], 8, cream);
  cross(k, 0, 29, z, 1.9);
}

function belfry(k: Kit) {
  const x = 12, z = -3;
  k.box(x, 8.5, z, 6.8, 17, 6.8, ochre).box(x, 1, z, 7.15, 2, 7.15, stone);
  for (const dx of [-3.05, 3.05]) for (const dz of [-3.05, 3.05]) k.box(x + dx, 8.6, z + dz, .92, 16.8, .92, cream);
  for (let tier = 0; tier < 2; tier++) {
    const y = 17 + tier * 6.3, r = 3.12 - tier * .54;
    k.box(x, y, z, 2 * r + 1.35, .55, 2 * r + 1.35, stone)
      .box(x, y + .38, z, 2 * r + 1.02, .25, 2 * r + 1.02, cream);
    for (let i = 0; i < 4; i++) {
      const a = PI * i / 2;
      place(k, x + r * sin(a), y, z + r * cos(a), a, () => {
        const inner = r - .68;
        k.box(r, 3.18, 0, 1.36, 5.74, 1.36, ochre)
          .box(r, 3.13, 0, 1.52, .32, 1.52, cream)
          .box(r, 5.85, 0, 1.56, .38, 1.56, cream);
        arch(k, 0, 3.1, 0, inner, 0, 1, ochre, 6.12, 10);
        arch(k, 0, 3.1, .1, inner - .14, .33, 1.23, cream, undefined, 10);
      });
    }
    k.box(x, y + 5.7, z, .28, 1.2, .28, iron)
      .lathe(x, z, [[1.29, y + 2], [1.34, y + 2.24], [1.08, y + 2.55], [.77, y + 4.18], [.48, y + 4.54], [0, y + 4.66]], 12, bronze, CAT.METAL)
      .ball(x, y + 1.93, z, .3, 7, 4, gold, CAT.GOLD, 1.35)
      .box(x, y + 4.96, z, 3.72, .66, .62, 0x563327);
  }
  k.box(x, 29.62, z, 6.9, .64, 6.9, cream)
    .lathe(x, z, [[3.1, 29.94], [3.1, 30.45], [2.8, 31.8], [1.72, 33], [.7, 33.6], [0, 34.35]], 12, clay);
  cross(k, x, 34, z, 2.5);
}

// Reuse the vertical stone course itself. Each lathe station has one bottom
// and one top vertex. Their two colour bytes carry continuous tile UVs.
function tileBand(k: Kit, r: number, bottom: number, top: number, sides: number, repeat: number, turn = 0) {
  const start = k.tone.length;
  k.lathe(0, 0, [[r, bottom], [r, top]], sides, 0, azulejo, turn);
  for (let i = 0; i <= sides; i++) {
    const j = start + i * 8;
    k.tone[j] = k.tone[j + 4] = i * repeat;
    k.tone[j + 5] = 255;
  }
}

function kiosk(k: Kit) {
  // Octagonal bandstand, with open bays at the two stair landings.
  const turn = PI / 8, radius = 4.45, halfBay = radius * sin(turn), apothem = radius * cos(turn);
  k.lathe(0, 0, [[5.75, 0], [5.75, .32], [5.3, .32], [5.3, .6], [4.92, .6], [4.92, 1.45], [5.03, 1.51], [5.03, 1.7], [0, 1.7]], 8, stone, 0, turn);
  tileBand(k, 4.96, .64, 1.36, 8, 6, turn);
  k.lathe(0, 0, [[0, 6.03], [5.64, 6.03], [5.64, 6.37], [4.31, 6.74], [2.38, 7.68], [1.06, 8.82], [.56, 9.65], [0, 9.65]], 8, 0x297765, CAT.METAL, turn)
    .lathe(0, 0, [[5.72, 6.08], [5.72, 6.23]], 8, gold, CAT.GOLD, turn)
    .lathe(0, 0, [[.66, 9.48], [.66, 9.79], [.14, 10.15], [.12, 10.62], [0, 10.72]], 8, gold, CAT.GOLD)
    .ball(0, 5.57, 0, .48, 10, 6, glass, CAT.WARM);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4;
    place(k, sin(a) * apothem, 0, cos(a) * apothem, a, () => {
      k.lathe(halfBay, 0, [[.22, 1.7], [.22, 2], [.13, 2.4], [.1, 5.38], [.23, 5.86], [.23, 6.03]], 7, iron, CAT.METAL)
        .lathe(halfBay, 0, [[.16, 2.54], [.16, 2.7]], 7, gold, CAT.GOLD);
      if (i % 4 === 0) {
        for (let j = 0; j < 5; j++) k.box(0, .17 * (j + 1), 2.32 - j * .41, 2.55, .34 * (j + 1), .46, cream);
      } else {
        for (const y of [1.94, 2.85]) k.box(0, y, 0, halfBay * 2, .095, .11, iron, CAT.METAL);
        for (const x of [-1.08, 0, 1.08]) {
          k.pipe([[x, 1.96, 0], [x - .49, 2.39, 0], [x, 2.83, 0], [x + .49, 2.39, 0], [x, 1.96, 0]], .045, .045, 4, iron, CAT.METAL);
        }
      }
      // Curved braces, rosettes and a sagging strand below each eave.
      for (const s of [-1, 1]) {
        k.pipe([[s * halfBay, 4.39, 0], [s * 1.48, 5.01, 0], [s * 1.1, 5.47, 0], [s * .56, 5.76, 0], [0, 5.84, 0]], .082, .072, 5, iron, CAT.METAL)
          .disc(s * 1.3, 5.66, .04, .19, 7, gold, CAT.GOLD)
          .disc(s * 1.3, 5.66, -.04, .19, 7, gold, CAT.GOLD, -1);
      }
      const strand: Point[] = [];
      for (let j = -3; j <= 3; j++) {
        const x = j * .65, y = 5.22 + .078 * j * j;
        strand.push([x, y, .63]);
        if (Math.abs(j) < 3) k.ball(x, y - .09, .63, .123, 6, 3, glass, CAT.WARM, 1.24);
      }
      k.pipe(strand, .025, .025, 4, iron, CAT.METAL);
    });
  }
  // Gilded eagle finial with upturned wings.
  for (const s of [-1, 1]) {
    k.pipe([[0, 10.78, 0], [.55 * s, 10.95, 0], [1.04 * s, 11.54, 0]], .2, .07, 6, gold, CAT.GOLD);
    for (let j = 0; j < 3; j++) k.pipe([[.47 * s, 10.94, 0], [(1.17 + j * .15) * s, 11.3 - j * .24, 0]], .12, .025, 4, gold, CAT.GOLD);
  }
  k.ball(0, 10.83, 0, .24, 6, 4, gold, CAT.GOLD, 1.64)
    .ball(.13, 11.25, 0, .16, 6, 3, gold, CAT.GOLD)
    .pipe([[.18, 11.27, 0], [.48, 11.19, 0]], .11, .015, 5, gold, CAT.GOLD);
}

function gardenBed(k: Kit, x: number, z: number) {
  k.box(x, .36, z, 4.6, .46, 7.4, stone)
    .box(x, .59, z, 4.74, .16, 7.53, cream)
    .box(x, .71, z, 4.26, .22, 7.06, 0x58743a);
  for (let i = -2; i <= 2; i++) {
    k.ball(x + .62 * cos(i * PI), .91, z + 1.23 * i, 1.36, 7, 4, i % 2 ? 0x385f33 : 0x517e3f, CAT.LEAF, .57);
    k.ball(x - .62 * cos(i * PI), 1.14, z + 1.23 * i, .57, 6, 3, i % 2 ? 0xd7503c : 0xf1a42e, CAT.LEAF, .68);
  }
}

function church(THREE: Engine) {
  const k = new Kit();
  k.box(0, .075, 11, 40, .15, 28, 0xc99372, brick)
    .box(0, 6.7, -16, 18, 13.4, 32, ochre)
    .box(0, 13.48, -16, 18.6, .46, 32.6, cream)
    .box(0, 14.06, -16, 17.9, .78, 31.9, clay)
    .box(0, 8.3, -.6, 18.6, 16.6, 1.42, 0xd39555)
    .box(0, 8.6, .12, 11.3, 17, .38, stone);
  for (const s of [-1, 1]) {
    for (const z of [-4, -11, -18, -25, -31]) {
      k.box(9 * s, 6.2, z, 1.48, 12.4, 1.25, stone)
        .box(9 * s, 12.4, z, 1.72, .4, 1.45, cream);
      if (z !== -31) k.box(9 * s, 9.68, z - 3.3, .22, 3.6, 1.72, cream)
        .box(9 * s, 9.68, z - 3.3, .25, 3.1, 1.29, glass, CAT.GLASS);
    }
    for (const x of [3.32, 4.96, 8.19]) {
      k.box(s * x, 1.23, .61, 1.22, 2.46, 1.1, 0x986754)
        .lathe(x * s, .81, [[.62, 2.42], [.62, 2.84], [.46, 3], [.4, 9.32], [.56, 9.58], [.61, 9.97]], 8, 0xe5bd92)
        .box(s * x, 13.6, .56, .71, 6.4, .92, cream)
        .box(s * x, 16.94, .57, 1.24, .63, 1.32, stone)
        .lathe(s * x, .57, [[.34, 17.25], [.47, 17.78], [.25, 18.26], [0, 18.99]], 7, cream);
    }
    k.box(s * 1.25, 3.03, .51, 2.49, 5.8, .28, 0x552b1e)
      .box(s * 2.79, 3.04, .64, .54, 5.86, .48, cream);
    for (const y of [1.86, 4.45]) k.box(s * 1.25, y, .69, 1.98, 2.12, .12, 0x844127)
      .box(s * 1.25, y, .76, 1.56, 1.78, .1, 0x67301d, doorPanel);
    k.ball(.31 * s, 3.11, .85, .124, 6, 3, gold, CAT.GOLD);
  }
  k.disc(0, 5.92, .6, 2.5, 24, 0x51261b, 0);
  arch(k, 0, 5.92, .69, 2.48, .62, .64, cream);
  k.box(0, 8.78, .94, .73, 1.08, .73, stone)
    .box(0, 10.14, .62, 18.78, .51, 1.6, cream)
    .box(0, 10.53, .64, 11.72, .36, 1.86, 0x935b48)
    .box(0, 16.61, .47, 18.95, .41, 1.45, cream)
    .disc(0, 13.6, .43, 2.4, 24, cream, 0)
    .disc(0, 13.6, .47, 1.95, 24, 0x81442a, 0)
    .disc(0, 13.6, .5, 1.67, 24, 0xffb453, roseWindow);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4;
    k.pipe([[0, 13.6, .57], [1.72 * cos(a), 13.6 + 1.72 * sin(a), .57]], .08, .06, 5, iron, CAT.METAL);
  }
  k.disc(0, 13.6, .68, .41, 12, gold, CAT.GOLD)
    .box(0, 17.92, -.14, 6, 2.22, 1.24, stone)
    .disc(0, 18.76, .51, 1.84, 18, cream, 0)
    .disc(0, 18.76, .54, 1.29, 18, clay, 0);
  arch(k, 0, 18.66, -.1, 1.58, .58, 1.49, cream);
  cross(k, 0, 20.55, 0, 2.65);
  dome(k);
  belfry(k);
  // Deep-set openings break up the tall shaft below the bells.
  for (const y of [6.8, 12.9]) {
    k.box(12, y, .44, 1.55, 2.76, .29, cream)
      .box(12, y, .62, .93, 2.28, .12, 0x4b3026)
      .box(12, y - 1.38, .55, 1.94, .25, .65, stone)
      .disc(12, y + 1.18, .58, .78, 14, cream, 0)
      .disc(12, y + 1.12, .67, .47, 12, 0x4b3026, 0);
  }
  gateway(k, 1, 7.2);
  for (const s of [-1, 1]) k.box(9.7 * s, .72, 7.2, 12.2, 1.44, 1.04, ochre)
    .box(9.7 * s, 1.5, 7.2, 12.2, .17, 1.19, cream);
  place(k, -10.4, .15, 16.7, 0, () => kiosk(k));
  gardenBed(k, 12.5, 16.7);
  return finish(THREE, k, "San Juan Bautista y Jardín Hidalgo", [-10.4, 16.7]);
}

// Cross sections along a sculpted contour in the animal's sagittal plane.
// Each station gives x, height and the two radii of an elliptical section.
type Section = [number, number, number, number];
function cast(k: Kit, z: number, path: Section[], color: number, sides = 8) {
  const rings = path.map(([x, y, r, width], i) => {
    const a = path[Math.max(i - 1, 0)], b = path[Math.min(i + 1, path.length - 1)];
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return Array.from({ length: sides }, (_, j): Point => {
      const u = TAU * j / sides;
      return [x - r * sin(t) * cos(u), y + r * cos(t) * cos(u), z + width * sin(u)];
    });
  });
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i];
    for (let j = 0; j < sides; j++) {
      const n = (j + 1) % sides;
      face(k, a[j], a[n], b[n], b[j], j === 0 || n === 0 ? 0x94704a : color, CAT.METAL);
    }
  }
}

function coyote(k: Kit, howl: boolean) {
  const patina = 0x466052, dark = 0x342d26;
  cast(k, 0, [[-1.04, 1.24, .06, .06], [-.89, 1.28, .36, .28], [-.63, 1.3, .44, .38],
    [-.22, 1.36, .34, .29], [.22, 1.32, .45, .37], [.53, 1.33, .53, .41],
    [.79, 1.37, .38, .31], [.91, 1.42, .08, .06]], bronze, 12);
  cast(k, 0, [[-.78, 1.36, .13, .12], [-1.09, 1.22, .17, .16], [-1.3, .9, .22, .2],
    [-1.53, .61, .24, .19], [-1.78, .48, .16, .13], [-2.02, howl ? .54 : .32, .016, .016]], patina);
  for (const s of [-1, 1]) {
    const step = s * (howl ? .09 : .26);
    cast(k, s * .235, [[-.7, 1.55, .08, .08], [-.72, 1.19, .31, .22], [-.55 + step, .83, .18, .14],
      [-.89 + step, .43, .105, .085], [-.81 + step, .09, .069, .068]], bronze);
    cast(k, s * .24, [[.48, 1.61, .09, .08], [.52, 1.23, .21, .16], [.46, .82, .112, .105],
      [.59 - step, .25, .072, .076], [.58 - step, .08, .068, .078]], bronze);
    for (const x of [-.74 + step, .66 - step]) {
      k.ball(x, .076, s * .24, .149, 7, 4, bronze, CAT.METAL, .61);
    }
  }
  const head = howl ? 2.24 : 2.02;
  cast(k, 0, [[.31, 1.21, .28, .26], [.55, 1.56, .44, .385], [.76, 1.84, .37, .31],
    [.98, head, .24, .23]], patina, 10);
  k.ball(1.01, head, 0, .342, 10, 7, bronze, CAT.METAL, .97);
  for (const s of [-1, 1]) {
    cast(k, s * .175, [[.93, head + .16, .17, .126], [.88, head + .37, .138, .097],
      [.79, head + .69, .012, .01]], bronze, 6);
    k.ball(1.216, head + .085, s * .252, .043, 6, 4, dark, CAT.METAL);
  }
  const lift = howl ? .45 : .07, reach = howl ? 1.58 : 1.72;
  cast(k, 0, [[1.1, head + .015, .215, .242], [1.35, head + lift * .52, .16, .168],
    [reach, head + lift, .089, .096]], bronze);
  cast(k, 0, [[1.05, head - .15, .126, .162], [1.32, head + lift * .38 - .2, .073, .12],
    [reach - .05, head + lift - (howl ? .31 : .16), .028, .073]], dark);
  k.ball(reach, head + lift, 0, .105, 7, 4, dark, CAT.METAL, .84);
}

function lamp(k: Kit, x: number, z: number) {
  k.lathe(x, z, [[.37, .14], [.37, .42], [.22, .64], [.18, 1.08], [.095, 1.36], [.078, 4.11],
    [.19, 4.21], [.19, 4.32], [.086, 4.4], [.086, 4.94]], 8, iron, CAT.METAL)
    .lathe(x, z, [[.2, 1.04], [.2, 1.18]], 8, gold, CAT.GOLD);
  for (const side of [-1, 0, 1]) {
    const px = x + side * .63, y = side ? 4.49 : 5.14;
    if (side) k.pipe([[x, 3.77, z], [px, 4.01, z], [px, 4.26, z]], .066, .053, 5, iron, CAT.METAL);
    k.ball(px, y, z, .252, 8, 5, 0xffcb7b, CAT.WARM, 1.25)
      .lathe(px, z, [[.22, y + .21], [.16, y + .31], [0, y + .49]], 6, iron, CAT.METAL);
  }
}

function centenario(THREE: Engine) {
  const k = new Kit();
  k.box(0, .08, 0, 33, .16, 29, 0xbc7758, brick);
  for (const s of [-1, 1]) {
    k.box(15.9 * s, .164, 0, .4, .04, 28, cream).box(0, .164, 13.8 * s, 32, .04, .4, cream);
    for (const z of [-8.3, 8.3]) lamp(k, 9.7 * s, z);
    gardenBed(k, 13 * s, 0);
    for (const z of [-2.3, 2.3]) {
      place(k, 9.87 * s, 0, z, -s * PI / 2, () => {
        for (const dx of [-1.04, 1.04]) {
          k.box(dx, .42, 0, .12, .54, .68, iron, CAT.METAL)
            .box(dx, .92, -.27, .1, .78, .1, iron, CAT.METAL);
        }
        for (const y of [.96, 1.19]) k.box(0, y, -.19, 2.63, .18, .1, 0x925031);
        k.box(0, .69, 0, 2.63, .11, .68, 0xae6741);
      });
    }
  }
  gateway(k, 3, -12.1);
  // Cantera steps, a concave lip and two distinct water surfaces.
  k.lathe(0, 0, [[7.7, .16], [7.7, .31], [7.34, .31], [7.34, .52], [6.91, .52],
    [6.8, .73]], 48, stone);
  tileBand(k, 6.8, .73, 1.02, 48, 3);
  k.lathe(0, 0, [[6.8, 1.02], [6.98, 1.13], [6.98, 1.31], [6.34, 1.31], [6.34, .84]], 48, stone)
    .lathe(0, 0, [[6.94, 1.31], [6.84, 1.39], [6.42, 1.39], [6.34, 1.31]], 48, 0xe9bb93)
    .lathe(0, 0, [[6.36, 1.095], [0, 1.095]], 48, 0x459893, water)
    .lathe(0, 0, [[2.75, 1], [2.75, 1.3], [2.18, 1.47], [1.93, 1.86], [3, 1.98],
      [3.58, 2.26], [3.58, 2.52], [3.25, 2.52], [3.25, 2.21]], 36, 0xc58b6e)
    .lathe(0, 0, [[3.59, 2.4], [3.65, 2.52], [3.56, 2.61], [3.21, 2.61], [3.21, 2.46]], 36, cream)
    .lathe(0, 0, [[3.25, 2.48], [0, 2.48]], 36, 0x6fbeb3, water)
    .lathe(0, 0, [[2.86, 2.4], [2.8, 2.72], [2.48, 2.91], [0, 2.91]], 12, 0x665247);
  for (let i = 0; i < 24; i++) {
    const a = TAU * i / 24;
    k.ball(6.81 * cos(a), .86, 6.81 * sin(a), .145, 7, 4, 0xe8b78e, 0, 1.29);
    if (i % 2) continue;
    const jet: Point[] = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8, r = 3.51 + 1.96 * t;
      jet.push([r * cos(a), 2.51 + 1.85 * t - 3.32 * t * t, r * sin(a)]);
    }
    k.pipe(jet, .082, .043, 5, 0x95dacc, water)
      .ball(5.47 * cos(a), 1.104, 5.47 * sin(a), .33, 8, 4, 0xbeeee0, water, .19);
  }
  // Stagger the pair across the plinth so each silhouette clears the other.
  place(k, .64, 2.91, .69, -.21, () => coyote(k, true));
  place(k, -.64, 2.91, -.69, PI - .21, () => coyote(k, false));
  return finish(THREE, k, "Fuente de los Coyotes y Jardín Centenario", [9.7, 8.3], true);
}

const azul = 0x0746b7, red = 0xbe3221, green = 0x106246, basalt = 0x42373a;

function shutter(k: Kit) {
  k.box(0, 2.68, .05, 2.58, 3.47, .19, red)
    .box(0, 2.68, .16, 2.08, 3.05, .14, 0x123833)
    .box(0, 4.48, .18, 2.91, .19, .48, clay)
    .box(0, .94, .15, 2.83, .21, .57, 0x8c291d)
    .box(0, 3.89, .238, 1.88, .42, .036, 0xffb454, CAT.GLASS);
  for (const s of [-1, 1]) {
    k.box(s * .487, 2.46, .246, .922, 2.33, .1, green);
    for (let j = 0; j < 10; j++) {
      k.box(s * .487, 1.56 + j * .199, .312, .754, .149, .058, j % 3 ? 0x23835c : 0x1e764e, 0, 0, -.28);
    }
  }
  for (let i = -2; i <= 2; i++) k.box(i * .368, 2.68, .404, .045, 3.06, .048, 0x162724, CAT.METAL);
  for (const y of [1.63, 3.65]) k.box(0, y, .416, 2.13, .055, .05, 0x162724, CAT.METAL);
}

// Inlaid block letters on the corner plaque, also visible without a DOM.
function museumSign(k: Kit) {
  // Each row is a five-bit mask, starting with the leftmost tile.
  const letters: Record<string, number[]> = {
    M: [17, 27, 21, 17, 17], U: [17, 17, 17, 17, 14], S: [15, 16, 14, 1, 30],
    E: [31, 16, 30, 16, 31], O: [14, 17, 17, 17, 14], F: [31, 16, 30, 16, 16],
    R: [30, 17, 30, 20, 18], I: [14, 4, 4, 4, 14], D: [30, 17, 17, 17, 30],
    A: [14, 17, 31, 17, 17], K: [18, 20, 24, 20, 18], H: [17, 17, 31, 17, 17], L: [16, 16, 16, 16, 31],
  };
  k.box(0, 3.36, .062, 2.42, 1.64, .13, basalt)
    .box(0, 3.36, .136, 2.28, 1.49, .057, cream);
  for (const [i, word] of ["MUSEO", "FRIDA", "KAHLO"].entries()) {
    for (let j = 0; j < word.length; j++) {
      const rows = letters[word[j]];
      for (let row = 0; row < 5; row++) {
        const bits = rows[row];
        for (let col = 0; col < 5; col++) {
          if (!(bits & (16 >> col))) continue;
          const x = (j - 2) * .403 + (col - 2) * .065, y = 3.79 - i * .425 + (2 - row) * .065;
          face(k, [x - .033, y - .033, .169], [x + .033, y - .033, .169],
            [x + .033, y + .033, .169], [x - .033, y + .033, .169], 0x35271f);
        }
      }
    }
  }
}

function doorway(k: Kit) {
  k.box(0, 2.31, .075, 3.89, 4.62, .38, red)
    .box(0, 4.66, .19, 4.38, .27, .69, clay)
    .box(0, 2.15, .29, 3.19, 4.3, .19, 0x153630)
    .box(0, 3.92, .392, 2.85, .47, .05, glass, CAT.GLASS);
  for (const s of [-1, 1]) {
    k.box(.764 * s, 1.89, .39, 1.46, 3.49, .1, green);
    for (const y of [1.08, 2.73]) k.box(.764 * s, y, .465, 1.17, 1.34, .092, 0x123e33)
      .box(.764 * s, y, .502, 1.02, 1.2, .084, 0x20734b);
    k.ball(.22 * s, 1.87, .58, .084, 8, 4, gold, CAT.GOLD);
    k.box(2.5 * s, 3.26, .21, .074, .076, .51, basalt)
      .lathe(2.5 * s, .43, [[.17, 2.68], [.23, 3.13]], 6, glass, CAT.WARM)
      .lathe(2.5 * s, .43, [[.295, 3.13], [.09, 3.31], [0, 3.37]], 6, basalt, CAT.METAL);
  }
  for (let j = -3; j <= 3; j++) k.box(j * .38, 3.92, .44, .06, .54, .06, green);
  k.box(0, .16, .64, 4.05, .32, 1.38, stone);
}

function palm(k: Kit, x: number, z: number, height: number, spread: number) {
  k.lathe(x, z, [[.27, 0], [.165, height - .31], [.35, height], [0, height + .12]], 8, 0x734e32);
  for (let i = 0; i < 13; i++) {
    const a = 2.4 * i, length = spread * (.64 + .36 * (i % 3) / 2);
    const droop = i % 2 ? .28 : 1.57;
    place(k, x, height, z, a, () => {
      const tip = (t: number, side: number): Point => {
        const w = .025 + .12 * length * sin(t * PI);
        return [side * w, length * (t - t * t * droop) - Math.abs(side) * w * .6, t * length];
      };
      for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
        const a = j / 4, b = a + .25, c = i % 3 ? 0x397644 : 0x769842;
        const p = tip(a, 0), q = tip(b, 0), r = tip(b, s), t = tip(a, s);
        face(k, p, q, r, t, c, CAT.LEAF);
        face(k, t, r, q, p, c, CAT.LEAF);
      }
    });
  }
}

function casaAzul(THREE: Engine) {
  const k = new Kit();
  // Two street wings meet at the southwest corner. The rear garden stays open.
  k.box(0, .075, 0, 35, .15, 27, 0xcc9470, brick)
    .box(0, 2.85, 8.25, 32, 5.7, 7.5, azul)
    .box(-12.25, 2.85, -3.75, 7.5, 5.7, 16.5, azul)
    .box(0, 5.71, 8.25, 32.22, .17, 7.74, clay)
    .box(-12.25, 5.71, -3.81, 7.74, .17, 16.38, clay)
    .box(0, 5.84, 8.25, 31.48, .1, 6.89, 0xcd8160)
    .box(-12.25, 5.84, -3.45, 6.89, .1, 16.5, 0xcd8160);
  const cornice = (width: number) => {
    k.box(0, .4, 0, width, .8, .17, basalt)
      .box(0, .81, .06, width, .11, .17, red)
      .box(0, 5.28, .06, width, .17, .32, red)
      .box(0, 5.53, .08, width, .36, .46, 0xd04d2b);
  };
  place(k, 0, 0, 12, 0, () => {
    cornice(32.22);
    place(k, -14.14, 0, 0, 0, () => museumSign(k));
    for (const x of [-10.45, -6.42, -2.39, 6.76, 10.34, 13.92]) place(k, x, 0, 0, 0, () => shutter(k));
    place(k, 2.17, 0, 0, 0, () => doorway(k));
  });
  place(k, -16, 0, 0, -PI / 2, () => {
    cornice(24.22);
    place(k, 10.18, 0, 0, 0, () => museumSign(k));
    for (const x of [-9.5, -5.42, -1.34, 2.74, 6.82]) place(k, x, 0, 0, 0, () => shutter(k));
  });
  place(k, 16, 0, 8.25, PI / 2, () => cornice(7.5));
  place(k, -12.25, 0, -12, PI, () => cornice(7.5));
  for (const x of [-5.63, 5.59, 11.7]) place(k, x, 0, 4.5, PI, () => shutter(k));
  place(k, 0, 0, 4.5, PI, () => doorway(k));
  for (const z of [-7.5, .32]) place(k, -8.5, 0, z, PI / 2, () => shutter(k));
  k.box(3.75, 1.79, -11.72, 24.5, 3.58, .56, azul)
    .box(3.75, 3.63, -11.72, 24.5, .23, .75, clay)
    .box(15.72, 1.79, -3.48, .56, 3.58, 15.96, azul)
    .box(15.72, 3.63, -3.48, .75, .23, 15.96, clay)
    .box(3.3, .26, -4.4, 17.5, .33, 9.2, 0x658046);
  for (const x of [-5.1, 11.7]) k.box(x, .38, -4.4, .45, .4, 9.2, stone);
  for (const z of [-8.88, .08]) k.box(3.3, .38, z, 17.5, .4, .45, stone);
  palm(k, -2.4, -5.6, 7.08, 3.35);
  palm(k, 9.6, -3.41, 6.05, 2.92);
  // Bougainvillea spills over the parapet in small clusters.
  for (const [x, z] of [[-7.6, 11.66], [9.1, 11.65], [-15.59, -3], [-15.61, 7.6]]) {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, px = x + cos(a) * .88, pz = z + sin(a) * .85;
      const y = 6.07 + .26 * sin(i * 4.5) - (px < -16 || pz > 12 ? .67 : 0);
      k.ball(px, y, pz, .58, 7, 4, i % 3 ? 0x29603b : 0x538440, CAT.LEAF, .76);
      if (i % 2) k.ball(px + .36 * cos(a), y + .19, pz + .36 * sin(a), .28, 6, 3, 0xe23a70, CAT.LEAF);
    }
  }
  return finish(THREE, k, "Museo Frida Kahlo · La Casa Azul", [2.17, 12.45]);
}

export const landmarks = [
  { id: "parroquia_coyoacan", name: "Parroquia de San Juan Bautista & Jardín Hidalgo Kiosk", district: "Coyoacán", lat: 19.3497, lon: -99.1623, radius: 35, heading: -104.6 * Math.PI / 180, build: church },
  { id: "fuente_coyotes", footprint: [30, 26], name: "Fuente de los Coyotes & Jardín Centenario", district: "Coyoacán", lat: 19.3497, lon: -99.1636, radius: 23, build: centenario },
  { id: "museo_frida_kahlo", name: "Museo Frida Kahlo · La Casa Azul", district: "Coyoacán", lat: 19.3551, lon: -99.1625, radius: 23, build: casaAzul },
];

export default landmarks;
