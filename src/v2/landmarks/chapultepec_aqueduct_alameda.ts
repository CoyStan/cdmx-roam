import { Color, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math, sides = [-1, 1];
const cantera = 0xd4ae8d, pale = 0xf5d9b4, shade = 0x966d57, lava = 0x74443d;
const bronze = 0xb58143, iron = 0x302932, glass = 0x334450, amber = 0xffb65c;
const TEZONTLE = 13, ARCH = 14, PIER = 15, WATER = 16, TERRACE = 17;
const span = 6.1;

// Local metres. The registry projects the pin and sets the pavement elevation.
class Stone extends Kit {
  private tint = new Color();
  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const u = new Vector3(...b).sub(new Vector3(...a));
    const v = new Vector3(...c).sub(new Vector3(...a));
    const n = u.cross(v).normalize().multiplyScalar(127);
    const color = this.tint.setHex(hex).toArray().map(x => Math.round(255 * Math.sqrt(x)));
    const i = this.pos.length / 3;
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.tone.push(...color, kind);
    }
    this.idx.push(i, i + 1, i + 2);
    if (d) this.idx.push(i, i + 2, i + 3);
  }
  panel(x: number, y: number, z: number, w: number, h: number, hex: number, kind = 0) {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2;
    this.face(hex, kind, [l, b, z], [r, b, z], [r, t, z], [l, t, z]);
  }

  // Sweep a moulding around a half ellipse. A straight middle section turns
  // the fountain profile into the broad, round-ended cinema canopy.
  sweep(z: number, depth: number, flat: number, profile: [number, number][], hex: number, kind = 0) {
    const edge = (i: number, [r, y]: [number, number]): Point => {
      const right = i > 12;
      const a = (i - (right ? 13 : 12)) * PI / 24;
      return [(right ? flat : -flat) + r * sin(a), y, z + depth * r * cos(a)];
    };
    for (let i = 0; i < 25; i++) {
      if (i === 12 && !flat) continue;
      for (let j = 1; j < profile.length; j++) {
        const p = profile[j - 1], q = profile[j];
        const a = edge(i, p), b = edge(i + 1, p), c = edge(i + 1, q), d = edge(i, q);
        if (i === 12) this.face(hex, kind, a, b, c, d);
        else if (!p[0]) this.face(hex, kind, a, c, d);
        else if (!q[0]) this.face(hex, kind, a, b, c);
        else this.face(hex, kind, a, b, c, d);
      }
    }
  }
}

function monument(T: Three, name: string, heading = 0) {
  const group = new T.Group(), parts: BufferGeometry[] = [];
  group.name = name;
  group.rotation.y = -heading * PI / 180;
  function add(k: Kit, x = 0, z = 0, yaw = 0) {
    parts.push(k.geometry().rotateY(yaw).translate(x, 0, z));
  }
  function finish(offsetZ = 0) {
    const material = dress(new T.MeshStandardMaterial(), "chapultepec-alameda", s => {
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 tone; varying vec4 vTone; varying vec3 vMetres;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vTone = vec4(tone.rgb * tone.rgb, tone.a * 255.); vMetres = position;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec4 vTone; varying vec3 vMetres;
        float grain(vec3 p) {
          p = fract(p * .1031); p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }`)
        .replace("#include <color_fragment>", `
          float kind = floor(vTone.a + .5), h = vMetres.y;
          vec3 base = vTone.rgb, light = base * vec3(.38, .23, .13);
          float polish = .86, metal = 0.;
          if (kind == ${TEZONTLE}. || kind == ${PIER}.) {
            vec3 p = vMetres * vec3(1.64, 3.6, 1.64);
            p.xz += .5 * mod(floor(p.y), 2.);
            float fade = 1. - smoothstep(.18, 1.1, length(fwidth(p)));
            float joint = smoothstep(.42, .49, abs(fract(p.y) - .5));
            base *= 1. + fade * (.69 * (grain(floor(p)) - .5) - .31 * joint);
            light = base * vec3(.57, .36, .2);
          }
          if (kind == ${PIER}. || kind == ${ARCH}.) {
            float dx = mod(vMetres.x + ${span / 2}, ${span}) - ${span / 2};
            float cone = dx / (.34 + .36 * h);
            float beam = 6.2 * exp(-cone * cone - .27 * h);
            light = base * vec3(1., .46, .13) * (.34 + beam);
          } else if (kind == ${WATER}.) {
            float ripple = sin(15. * length(vMetres.xz - vec2(0., 1.3)) - 2.2 * uTime);
            base += vec3(.04, .1, .11) * ripple;
            light = base * vec3(.24, .58, .62);
            polish = .12; metal = .24;
          } else if (kind == ${TERRACE}.) {
            light = base * vec3(1.6, .84, .33);
          } else if (kind == ${CAT.GLOBE}.) {
            light = base * vec3(4., 3., 1.9);
          } else if (kind == ${CAT.LED}.) {
            light = base * 4.4;
          } else if (kind == ${CAT.GLASS}.) {
            polish = .2; metal = .25; light = vec3(.46, .21, .065);
          } else if (kind == ${CAT.METAL}. || kind == ${CAT.GOLD}.) {
            polish = .37; metal = .64;
          }
          diffuseColor.rgb = base;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = polish;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += light * uNight;");
    });
    const mesh = new T.Mesh(parts.length === 1 ? parts[0] : mergeGeometries(parts), material);
    if (parts.length > 1) for (const part of parts) part.dispose();
    mesh.position.z = offsetZ;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
  return { add, finish };
}

function aqueduct(T: Three) {
  const { add, finish } = monument(T, "Acueducto de Chapultepec (Arcos de Belén)", -12.65);
  const k = new Stone(), length = 20 * span + 2, spring = 2.36;
  k.box(0, .09, 0, length + 1, .18, 4, 0x81716a);
  for (const s of sides) {
    k.box(0, .22, s * 1.9, length + 1, .12, .2, cantera);
    k.box(0, 5.63, s * .69, length, .46, .34, lava, PIER);
    k.box(0, 5.94, s * .69, length + .16, .16, .46, cantera, ARCH);
  }
  k.box(0, 5.3, 0, length, .24, 1.88, shade, ARCH);
  k.box(0, 5.44, 0, length + .15, .12, 2.04, cantera, ARCH);
  for (let i = -10; i <= 10; i++) {
    const x = i * span;
    k.box(x, .39, 0, 2.14, .42, 2.18, shade, ARCH);
    k.box(x, .68, 0, 1.98, .16, 2.02, cantera, ARCH);
    k.box(x, 1.4, 0, 1.68, 1.28, 1.74, lava, PIER);
    k.box(x, 2.1, 0, 1.8, .12, 1.86, shade, ARCH);
    k.box(x, 2.26, 0, 1.98, .2, 2.06, cantera, ARCH);
    const end = Math.abs(i) === 10;
    k.box(x + (end ? Math.sign(i) * .31 : 0), 3.77, 0, end ? 1.38 : .76, 2.82, 1.52, lava, PIER);
    for (const s of sides) {
      k.box(x, .23, s * 1.32, .64, .1, .34, iron, CAT.METAL);
      k.box(x, .29, s * 1.32, .49, .04, .21, amber, CAT.GLOBE);
      for (const edge of sides) k.box(x + edge * .72, 1.4, s * .87, .22, 1.28, .12, shade, ARCH);
      k.box(x, 4.63, s * .79, .63, .64, .13, shade, ARCH);
      k.disc(x, 4.63, s * .87, .24, 8, cantera, ARCH, s);
    }
    if (i === 10) break;
    // Real open soffits. Each wedge has two cut faces and a recessed
    // spandrel above it, so the skyline reads from both carriageways.
    const arc = (j: number, r: number, z: number): Point =>
      [x + span / 2 - r * cos(j * PI / 17), spring + r * sin(j * PI / 17), z];
    for (let j = 0; j < 17; j++) {
      const key = j === 8, color = key ? pale : [cantera, 0xba9072, 0xc79f82][(j + i + 12) % 3];
      const r = 2.21, outer = 2.67;
      k.face(shade, ARCH, arc(j, r, -.92), arc(j + 1, r, -.92), arc(j + 1, r, .92), arc(j, r, .92));
      for (const s of sides) {
        const a = s > 0 ? j : j + 1, b = s > 0 ? j + 1 : j;
        const u = arc(a, outer, s * .76), v = arc(b, outer, s * .76);
        k.face(lava, PIER, u, v, [v[0], 5.18, v[2]], [u[0], 5.18, u[2]]);
        const p = arc(a, outer, s * .92), q = arc(b, outer, s * .92);
        k.face(color, ARCH, arc(a, r, s * .92), arc(b, r, s * .92), q, p);
        k.face(shade, ARCH, p, q, v, u);
        if (key) k.box(x + span / 2, 4.82, s * .95, .42, .67, .19, pale, ARCH);
      }
    }
  }
  add(k);
  // The supplied pin lies north of the avenue. The two primary lanes in
  // the baked road data straddle this centreline, clear of Monterrey.
  return finish(67.5);
}

function fountain(T: Three) {
  const { add, finish } = monument(T, "Fuente del Salto del Agua", 279);
  const k = new Stone(), stone = 0xb69b80, dark = 0x786253, water = 0x50b7b9;
  k.box(0, .12, -1.17, 10.6, .24, 2.1, dark);
  k.box(0, .52, -1.18, 9.8, .56, 1.78, stone);
  k.box(0, 1, -1.16, 9.52, .4, 1.68, shade);
  k.box(0, 1.26, -1.12, 9.72, .18, 1.94, pale);
  k.sweep(-.15, .78, 0, [[5.3, 0], [5.3, .24], [5.02, .24], [5.02, .4], [0, .4]], stone);
  k.sweep(-.15, .78, 0, [[4.78, .4], [4.78, .54], [4.61, .62], [4.69, 1.03],
    [4.86, 1.15], [4.86, 1.27], [4.41, 1.27], [4.34, 1.08], [4.34, .4]], cantera);
  k.sweep(-.15, .78, 0, [[4.37, 1.11], [0, 1.11]], water, WATER);

  // Carved cresting rises from the side scrolls to the central cartouche.
  const line = [[0, 6.04], [.68, 5.96], [1.21, 5.73], [1.56, 5.38], [1.85, 5.28],
    [2.18, 5.32], [2.56, 4.76], [3.1, 4.34], [3.76, 4.14], [4.46, 4.1]];
  for (const s of sides) {
    for (let j = 1; j < line.length; j++) {
      const [x, y] = line[s > 0 ? j - 1 : j], [u, v] = line[s > 0 ? j : j - 1];
      const a = s * x, b = s * u;
      k.face(stone, 0, [a, 1.35, -.39], [b, 1.35, -.39], [b, v, -.39], [a, y, -.39]);
      k.face(shade, 0, [b, 1.35, -1.82], [a, 1.35, -1.82], [a, y, -1.82], [b, v, -1.82]);
      k.face(cantera, 0, [a, y, -.39], [b, v, -.39], [b, v, -1.82], [a, y, -1.82]);
      for (const [dy, z, radius, color] of [[0, -.36, .17, pale], [-.27, -.37, .086, shade]])
        k.pipe([[a, y + dy, z], [b, v + dy, z]], radius, radius, 8, color);
    }
    k.box(s * 4.45, 2.72, -1.12, .25, 2.75, 1.46, shade);
    for (const [a, h] of [[4.28, 4.09], [1.84, 5.23]]) {
      const x = s * a;
      k.lathe(x, -.23, [[.47, 1.32], [.47, 1.69], [.36, 1.83], [.29, 2.07], [.26, h - .55],
        [.38, h - .4], [.38, h - .28], [.49, h - .15], [.49, h], [0, h]], 10, cantera);
      k.box(x, h + .06, -.33, 1.02, .16, 1.13, pale);
      k.lathe(x, -.54, [[.32, h + .14], [.23, h + .31], [.41, h + .56],
        [.32, h + .8], [.17, h + .88], [0, h + 1.23]], 9, stone);
      for (let j = -2; j <= 2; j++) {
        const dx = sin(j * .61), dz = cos(j * .61);
        k.pipe([[x + dx * .29, 2.04, -.23 + dz * .29], [x + dx * .26, h - .54, -.23 + dz * .26]], .038, .03, 5, pale);
      }
    }
    // Paired volutes with a raised bead following each spiral.
    k.disc(s * 3.04, 3.05, -.34, 1.04, 24, dark, 0);
    const curl = (i: number, z: number): Point => {
      const t = i / 40, angle = .72 + t * PI * 3.55, r = 1.12 - t * .99;
      return [s * (3.04 + r * cos(angle)), 3.05 + r * sin(angle), z];
    };
    for (let j = 0; j < 40; j++) {
      const r = .21 - .107 * j / 40;
      k.pipe([curl(j, -.21), curl(j + 1, -.21)], r, r, 8, cantera);
      k.pipe([curl(j, r - .22), curl(j + 1, r - .22)], .049, .049, 5, pale);
    }
    k.ball(s * 3.04, 3.05, -.12, .19, 9, 5, pale);
    k.pipe([[s * 2.09, 4.83, -.24], [s * 2.57, 4.34, -.22], [s * 3.89, 3.78, -.2]], .24, .16, 9, pale);
  }

  // Shell bowl on fluted supports and three falling streams.
  k.sweep(-.22, .88, 0, [[.38, 1.08], [.52, 1.83], [.81, 2.16], [1.39, 2.41],
    [1.54, 2.61], [1.54, 2.74], [1.37, 2.74], [1.32, 2.55], [0, 2.55]], pale);
  k.sweep(-.22, .88, 0, [[1.36, 2.67], [0, 2.67]], water, WATER);
  for (let j = -5; j <= 5; j++) {
    const a = j * .26;
    k.pipe([[.46 * sin(a), 1.66, .41 * cos(a) - .22], [1.45 * sin(a), 2.53, 1.28 * cos(a) - .22]], .061, .13, 6, stone);
  }
  for (const x of [-.86, 0, .86]) {
    const z = x ? .91 : 1.14;
    k.ball(x, 2.68, z, .16, 8, 5, shade);
    const flow: Point[] = [];
    for (let j = 0; j <= 9; j++) flow.push([x * (1 + j * .022), 2.69 - .0197 * j * j, z + j * .156]);
    k.pipe(flow, .065, .037, 7, 0x94d7d6, WATER);
    for (const r of [.18, .36]) k.lathe(x * 1.2, z + 1.404, [[r, 1.11], [r - .04, 1.129], [r - .07, 1.11]], 14, 0x9bdeda, WATER);
  }

  k.disc(0, 4.03, -.33, 1.33, 28, shade, 0);
  k.disc(0, 4.03, -.28, 1.13, 28, dark, 0);
  for (let j = 0; j < 18; j++) {
    const a = j * PI / 9;
    k.ball(1.2 * cos(a), 4.03 + 1.2 * sin(a), -.22, .135, 6, 4, pale);
  }
  // Spread wings with separate tapered flight feathers, tail and hooked beak.
  for (const s of sides) {
    k.pipe([[s * .13, 4.28, .01], [s * .67, 4.85, .02], [s * 1.4, 5.16, .01]], .27, .09, 8, cantera);
    for (let j = 0; j < 7; j++)
      k.pipe([[s * (.3 + j * .127), 4.49 + j * .077, .07],
        [s * (.54 + j * .167), 3.74 + j * .219, .1]], .127, .027, 7, j % 2 ? stone : pale);
    k.pipe([[s * .08, 3.82, .08], [s * .39, 3.23, .09]], .12, .18, 6, cantera);
  }
  k.ball(0, 4.12, .14, .36, 10, 7, cantera, 0, 1.45);
  k.ball(-.1, 4.68, .17, .24, 10, 6, pale);
  k.ball(-.17, 4.73, .39, .037, 6, 4, iron);
  k.pipe([[-.25, 4.66, .24], [-.49, 4.62, .24], [-.56, 4.49, .24]], .116, .024, 6, bronze);
  for (let j = -2; j <= 2; j++) k.pipe([[j * .18, 6.02, -.98], [j * .41, 7.48 - .23 * Math.abs(j), -.98]], .18, .036, 7, cantera);
  k.ball(0, 6.52, -.87, .47, 10, 6, pale);
  add(k);
  return finish();
}

// Stroked capitals for the enamel fascia and both faces of the projecting blade.
const letters: Record<string, number[][]> = {
  M: [[0, 0, 0, 6, 2, 2.5, 4, 6, 4, 0]], E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3.4, 3]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]], R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [2, 3, 4, 0]],
  O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]],
  P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3]], L: [[0, 6, 0, 0, 4, 0]],
  I: [[1, 6, 3, 6], [2, 6, 2, 0], [1, 0, 3, 0]], A: [[0, 0, 2, 6, 4, 0], [.8, 2.4, 3.2, 2.4]],
  N: [[0, 0, 0, 6, 4, 0, 4, 6]], K: [[0, 0, 0, 6], [4, 6, 0, 3, 4, 0]],
  U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]], Z: [[0, 6, 4, 6, 0, 0, 4, 0]],
};

function lettering(k: Stone, word: string, y: number, z: number, scale: number, color: number, kind: number, vertical = false) {
  [...word].forEach((letter, i) => {
    const offset = i - (word.length - 1) / 2;
    const x = vertical ? 0 : offset * 6.5, h = vertical ? -offset * 8.35 : 0;
    for (const stroke of letters[letter]) for (let j = 2; j < stroke.length; j += 2) {
      const a = stroke[j - 2], b = stroke[j - 1], dx = stroke[j] - a, dy = stroke[j + 1] - b;
      const r = .45 / Math.hypot(dx, dy);
      const corner = (t: number, side: number): Point => [
        (x + a - 2 + dx * t - side * dy * r) * scale, y + (h + b - 3 + dy * t + side * dx * r) * scale, z,
      ];
      k.face(color, kind, corner(-r, -1), corner(1 + r, -1), corner(1 + r, 1), corner(-r, 1));
    }
  });
}

function theater(T: Three) {
  const { add, finish } = monument(T, "Teatro Metropólitan");
  const k = new Stone(), limestone = 0xe9cda4, sand = 0xc4a07c, red = 0xac2531;
  const neon = 0xff4936, mint = 0x6de6dd, opal = 0xffedb3, enamel = 0x372433;
  // Auditorium, fly tower and the stepped foyer facing Independencia.
  k.box(0, 10.3, -1, 34.6, 20.6, 62, sand);
  k.box(0, 23.8, -21, 31, 6.4, 21, limestone);
  k.box(0, 27.15, -21, 31.6, .3, 21.6, bronze, CAT.METAL);
  for (const s of sides) {
    for (let j = 0; j < 10; j++) {
      const z = 26 - 6 * j;
      k.box(s * 17.36, 10.32, z, .44, 20.64, .85, limestone);
      for (const y of [6, 13.8]) {
        k.box(s * 17.35, y, z + 2.8, .16, 3.4, 2.94, glass, CAT.GLASS);
        k.box(s * 17.48, y, z + 2.8, .13, 3.5, .15, bronze, CAT.METAL);
        k.box(s * 17.45, y - 1.79, z + 2.8, .4, .18, 3.32, pale);
      }
    }
    k.box(s * 17.34, 20.68, -1, .74, .49, 62.4, pale);
    for (let j = 0; j < 3; j++) k.box(s * 9, 21 + j * .48, 4, 9 - j * 1.2, .96, 19, 0x897e72);
  }
  for (let j = 0; j < 5; j++) {
    const h = 21 + j * 2.13, w = [35, 28, 17, 10, 5.2][j], z = 30.2 + .34 * j;
    k.box(0, h / 2, z - 3, w, h, 6, j % 2 ? sand : limestone);
    k.box(0, h - .28, z - 3, w + .46, .56, 6.6, pale);
    k.box(0, h - .91, z + .06, w, .16, .19, bronze, CAT.GOLD);
  }
  for (const s of sides) {
    for (const [x, top, z, w] of [[15.55, 19.5, 30.2, 2.4], [11.2, 21.72, 30.54, 3.96],
      [6.61, 23.8, 30.88, 2.28], [3.74, 25.84, 31.22, 1.54]]) {
      const h = top - 7.7;
      k.panel(s * x, top - h / 2, z + .04, w, h, enamel);
      for (let j = -1; j <= 1; j++) {
        const a = s * x + j * w * .302;
        k.panel(a, top - h / 2, z + .09, w * .236, h - .38, glass, CAT.GLASS);
        for (let b = 0; b < 4; b++) k.panel(a, 9 + b * (h - 2) / 4, z + .13, w * .24, .14, bronze);
      }
      for (const edge of sides) {
        const a = s * x + edge * (w / 2 + .16);
        k.box(a, top / 2, z + .14, .31, top, .54, pale);
        k.box(a, top / 2 + 3.74, z + .43, .09, top - 7.48, .055, amber, CAT.GLOBE);
      }
      // Fans of gilded rays at the foot of each vertical window bay.
      for (let j = -3; j <= 3; j++) {
        const u = s * x + j * w / 7, y = 10.1 - Math.abs(j) * .47;
        k.face(j % 2 ? bronze : pale, CAT.GOLD, [s * x, 7.65, z + .2], [u + .11, y, z + .2], [u - .11, y, z + .2]);
      }
    }
    for (let j = 0; j < 3; j++) {
      const a = s * (1.1 + j * .55);
      k.box(a, 17.98, 31.74, .27, 20.4 - j * 1.1, .56, pale);
      k.box(a, 17.98, 32.05, .095, 20.4 - j * 1.1, .08, neon, CAT.LED);
    }
    // Framed display cases and brass rails flank the ticket lobby.
    k.box(s * 15.61, 2.65, 30.57, 3.49, 5.3, .6, enamel);
    k.panel(s * 15.61, 2.65, 30.91, 2.66, 4.25, bronze, CAT.GOLD);
    k.panel(s * 15.61, 2.65, 30.94, 2.36, 3.94, red);
    for (let j = 0; j < 5; j++) k.panel(s * 15.61, 1.34 + j * .32, 30.97, 1.94 - j * .31, .12, opal, CAT.GLOBE);
    k.disc(s * 15.61, 3.51, 30.97, .76, 16, opal, CAT.GLOBE);
  }
  k.box(0, 2.6, 31.12, 27.7, 5.2, 1.08, enamel);
  for (let j = -6; j <= 6; j++) {
    const x = j * 2.04;
    k.panel(x, 2.49, 31.71, 1.91, 4.84, bronze, CAT.GOLD);
    k.panel(x, 2.5, 31.75, 1.68, 4.42, glass, CAT.GLASS);
    for (const y of [.48, 1.61, 3.65]) k.box(x, y, 31.8, 1.8, .12, .12, bronze, CAT.GOLD);
    k.box(x + .63, 1.92, 31.86, .095, .94, .13, pale, CAT.GOLD);
  }
  // Rounded marquee with a luminous message board, pinstripes and a ring
  // of individual bulbs. The rear chord sits inside the entrance lintel.
  k.box(0, 6.18, 30.91, 27.9, 2.31, 1.59, red);
  k.sweep(31.67, 1, 8.5, [[0, 4.98], [5.5, 4.98], [5.5, 7.53], [0, 7.53]], red);
  k.sweep(31.67, 1, 8.5, [[5.54, 5.53], [5.54, 7.06]], opal, CAT.GLOBE);
  for (const y of [5.05, 5.36, 7.17, 7.48])
    k.sweep(31.67, 1, 8.5, [[5.49, y - .07], [5.68, y - .05], [5.68, y + .05], [5.49, y + .07]], y === 5.36 || y === 7.17 ? mint : amber, CAT.LED);
  lettering(k, "METROPOLITAN", 6.29, 37.26, .193, enamel, 0);
  for (const s of sides) for (let i = 0; i < 23; i++) {
    const a = Math.max(0, i - 11) * PI / 24;
    const x = s * (Math.min(i + .5, 11.5) * 8.5 / 11.5 + 5.21 * sin(a));
    k.ball(x, 4.96, 31.67 + 5.21 * cos(a), .139, 6, 4, opal, CAT.GLOBE);
  }
  for (let i = 0; i < 4; i++) k.box(0, 4.94, 32.35 + i, 20, .09, .12, opal, CAT.GLOBE);

  // Two readable sides and a separate neon edge towards the street.
  k.box(0, 20.46, 34.11, 1.22, 25.92, 4.26, enamel);
  for (let j = 0; j < 3; j++) {
    k.box(0, 33.58 + j * .42, 34.11, 1.41 - j * .28, .42, 4.4 - j * 1.05, red);
    k.box((j - 1) * .38, 20.49, 36.28, .135, 25.73, .12, j === 1 ? neon : mint, CAT.LED);
  }
  for (const s of sides) {
    const blade = new Stone();
    blade.panel(0, 20.49, .64, 4.12, 25.68, red);
    blade.panel(0, 20.49, .66, 3.56, 25.25, enamel);
    for (const edge of sides) blade.panel(edge * 1.83, 20.49, .7, .117, 25.66, mint, CAT.LED);
    lettering(blade, "METROPOLITAN", 20.09, .73, .239, neon, CAT.LED, true);
    lettering(blade, "TEATRO", 32.52, .73, .082, opal, CAT.GLOBE);
    add(blade, 0, 34.11, s * PI / 2);
  }
  for (const y of [10, 17, 24, 28]) k.box(0, y, 31.72, .91, .65, 1.4, iron, CAT.METAL);
  add(k);
  return finish();
}

function windowArch(k: Stone, x: number, base: number, spring: number, r: number, z: number, door = false) {
  const h = spring - base, y = base + h / 2, pane = door ? 0x512c22 : glass, kind = door ? 0 : CAT.GLASS;
  k.panel(x, y, z, r * 2, h, pane, kind);
  const point = (i: number, radius: number, depth: number): Point =>
    [x - radius * cos(i * PI / 9), spring + radius * sin(i * PI / 9), z + depth];
  for (let j = 0; j < 9; j++) {
    k.face(pane, kind, point(j + 1, r, 0), point(j, r, 0), [x, spring, z]);
    k.face(j === 4 ? pale : cantera, 0, point(j, r, .12), point(j + 1, r, .12),
      point(j + 1, r + .25, .12), point(j, r + .25, .12));
  }
  for (const s of sides) k.panel(x + s * (r + .125), y, z + .12, .25, h, cantera);
  k.panel(x, spring, z + .05, 2 * r, .11, iron);
  k.panel(x, y + r / 2, z + .06, .11, h + r, iron);
  k.panel(x, y, z + .05, r * 2, .09, bronze);
}

function museum(T: Three) {
  const { add, finish } = monument(T, "Museo Kaluz (Antiguo Hotel Cortés)");
  const k = new Stone(), tezontle = 0x643735, pink = 0xbe8c74, deck = 0x875b43;
  // Four wings leave the central patio open through both storeys.
  k.box(0, .06, 0, 14, .12, 12, 0xb49b80);
  for (const s of sides) {
    for (const [y, h, color, kind] of [[5.15, 10.3, tezontle, TEZONTLE], [10.38, .16, deck, 0]]) {
      k.box(0, y, s * 13, 42, h, 14, color, kind);
      k.box(s * 14, y, 0, 14, h, 12, color, kind);
    }
  }
  k.lathe(0, 0, [[1.95, .12], [1.95, .37], [1.72, .46], [1.72, .64], [1.49, .64], [1.49, .29]], 16, cantera);
  k.lathe(0, 0, [[1.5, .54], [0, .54]], 16, 0x61b0ad, WATER);
  k.lathe(0, 0, [[.43, .53], [.2, 1.36], [.95, 1.68], [.96, 1.81], [0, 1.81]], 12, pink);

  for (let i = 0; i < 4; i++) {
    const wall = new Stone(), patio = new Stone(), yaw = i * PI / 2;
    const w = i % 2 ? 40 : 42, d = i % 2 ? 21 : 20;
    for (const [y, h, over, color] of [[.42, .84, .16, shade], [4.97, .25, .25, pink],
      [5.21, .23, .34, cantera], [9.89, .21, .23, pink], [10.19, .4, .43, cantera],
      [10.44, .12, .52, pale], [10.82, .64, .08, tezontle], [11.19, .13, .17, cantera]])
      wall.box(0, y, 0, w + over * 2, h, over * 2, color, color === tezontle ? TEZONTLE : 0);
    for (let j = -4; j <= 4; j++) {
      const x = j * (w - 4.6) / 8, entry = i === 0 && j === 0;
      if ((i === 0 && j === -4) || (i === 3 && j === 4)) continue;
      windowArch(wall, x, entry ? .04 : .94, entry ? 2.95 : 3.18, entry ? 1.54 : 1.01, .21, entry);
      windowArch(wall, x, 5.52, 8.12, .94, .12);
      for (const s of sides) {
        wall.panel(x + s * 1.07, 8.14, .31, .56, .18, pale);
      }
      wall.panel(x, 9.35, .31, .39, .46, pale);
      wall.box(x, 5.45, .4, 2.98, .22, 1.06, cantera);
      for (const y of [5.69, 6.55]) wall.box(x, y, .87, 2.66, .08, .09, iron, CAT.METAL);
      for (let n = -4; n <= 4; n++) wall.panel(x + .32 * n, 6.05, .88, .067, 1, iron, CAT.METAL);
      if (entry) {
        for (const s of sides) {
          const a = s * 1.82;
          wall.lathe(a, .38, [[.45, 0], [.45, .66], [.27, .96], [.26, 3.02], [.44, 3.34], [.44, 3.6]], 8, cantera);
          for (let n = 0; n < 3; n++) wall.panel(s * .77, .57 + n * .92, .32, 1.11, .72, 0x79412e);
          wall.disc(s * .23, 1.51, .38, .117, 8, bronze, CAT.GOLD);
        }
        wall.box(0, 4.93, .51, 4.19, .83, .49, iron);
        lettering(wall, "KALUZ", 4.92, .78, .094, pale, CAT.GLOBE);
      }
      // Stone piers and a continuous concealed light below the roof rail.
      wall.box(x, 10.97, 0, .59, 1.02, .62, pink);
      wall.box(x, 11.54, 0, .73, .14, .73, pale);
      if (j % 2 === 0) {
        wall.lathe(x, 0, [[.19, 11.61], [.1, 11.98], [.3, 12.04]], 6, iron, CAT.METAL);
        wall.ball(x, 12.22, 0, .236, 7, 4, 0xffda91, CAT.GLOBE);
      }
    }
    wall.box(0, 10.37, .46, w - .24, .074, .08, amber, CAT.GLOBE);
    wall.box(-w / 2 + .21, 5.28, 0, .74, 9.66, .56, pink);
    add(wall, d * sin(yaw), d * cos(yaw), yaw);

    const width = i % 2 ? 12 : 14, offset = i % 2 ? 7 : 6;
    for (let j = -1; j <= 1; j++) {
      for (const y of [.15, 5.18]) windowArch(patio, j * width / 3, y, y + 2.76, 1.42, .09);
    }
    for (const y of [5, 10.46, 11.36])
      patio.box(0, y, 0, width, .19, .45, y === 11.36 ? iron : cantera);
    for (let j = -3; j <= 3; j++) patio.box(j * width / 6, 10.92, 0, .11, .91, .11, iron);
    add(patio, -offset * sin(yaw), -offset * cos(yaw), yaw);
  }

  // Carved diagonal niche over a bowed balcony at the southwest corner.
  const corner = new Stone();
  corner.box(0, 5.22, -.14, 4.32, 10.44, 3.58, pink);
  for (const [y, h, w] of [[.35, .7, 4.54], [4.79, .28, 4.58], [5.02, .18, 4.79],
    [9.96, .21, 4.55], [10.23, .34, 4.81]]) corner.box(0, y, 1.54, w, h, .77, cantera);
  windowArch(corner, 0, .86, 3.07, 1.14, 1.72);
  windowArch(corner, 0, 5.43, 8.03, 1.26, 1.72);
  corner.sweep(1.61, .68, 0, [[.56, 4.32], [1.47, 4.91], [2.03, 5.09], [2.03, 5.38], [0, 5.38]], pale);
  for (const y of [5.48, 6.44]) corner.sweep(1.61, .68, 0,
    [[1.84, y - .05], [1.91, y - .05], [1.91, y + .05], [1.84, y + .05]], iron, CAT.METAL);
  for (let j = -8; j <= 8; j++) {
    const a = j * PI / 16;
    corner.pipe([[1.87 * sin(a), 5.38, 1.61 + 1.27 * cos(a)], [1.87 * sin(a), 6.46, 1.61 + 1.27 * cos(a)]], .043, .043, 5, iron, CAT.METAL);
  }
  for (const s of sides) {
    corner.lathe(s * 1.67, 1.83, [[.43, 5.28], [.38, 5.8], [.24, 6.12], [.22, 8.19],
      [.43, 8.41], [.43, 8.64], [.29, 8.79], [0, 9.21]], 9, cantera);
    corner.pipe([[s * 1.84, 8.67, 1.83], [s * 1.28, 8.97, 1.91], [s * .82, 9.54, 1.92],
      [0, 9.84, 1.96]], .17, .13, 7, pale);
  }
  corner.disc(0, 9.67, 2.03, .56, 12, pink, 0);
  corner.disc(0, 9.67, 2.08, .42, 8, pale, 0);
  corner.lathe(0, 2.13, [[.5, 5.37], [.5, 5.87], [.34, 6.02], [.53, 6.13],
    [.25, 7.42], [.4, 7.89], [.16, 8.08]], 10, cantera);
  corner.ball(0, 8.33, 2.13, .27, 9, 6, pale, 0, 1.17);
  add(corner, -19.89, 18.89, -PI / 4);

  // Set-back terrace pergola with hanging lights and planted benches.
  for (const s of sides) {
    k.box(s * 10, 10.84, 16.8, 9, .76, 1.21, deck);
    k.box(s * 10, 11.41, 16.8, 8.76, .44, 1.05, 0x435b39);
    for (let j = -2; j <= 2; j++) {
      k.box(j * 7, 11.96, 12 + s * 2.84, .16, 3, .16, iron, CAT.METAL);
      k.lathe(j * 7, 12 + s * 2.84, [[.12, 12.78], [.35, 13.17], [.13, 13.36]], 7, amber, CAT.GLOBE);
    }
    k.box(0, 13.47, 12 + s * 2.84, 29, .22, .2, deck, TERRACE);
  }
  for (let i = -16; i <= 16; i++) k.box(i * .9, 13.66, 12, .25, .19, 6.58, deck, TERRACE);
  add(k);
  return finish();
}

const district = "Centro Histórico";
export const landmarks = [
  { id: "acueducto_chapultepec", name: "Acueducto de Chapultepec (Arcos de Belén)", district: "Juárez",
    lat: 19.4235, lon: -99.1665, radius: 94, build: aqueduct },
  { id: "fuente_salto_del_agua_v2", replaces: "fuente_salto_del_agua", name: "Fuente del Salto del Agua", district,
    lat: 19.4271, lon: -99.1422, radius: 10, build: fountain },
  { id: "teatro_metropolitan_v2", replaces: "teatro_metropolitan", name: "Teatro Metropólitan", district,
    lat: 19.4331, lon: -99.1456, radius: 41, heading: 170.5 * Math.PI / 180, build: theater },
  { id: "museo_kaluz_v2", replaces: "museo_kaluz", name: "Museo Kaluz (Antiguo Hotel Cortés)", district,
    lat: 19.4366, lon: -99.1466, radius: 33, build: museum },
] satisfies V2LandmarkPack;
export default landmarks;
