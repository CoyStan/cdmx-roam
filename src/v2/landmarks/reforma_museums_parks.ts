import { Color, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math;
const sides = [-1, 1];
const GLASS = 1, IRON = 2, LIGHT = 3, TILE = 4, MOSAIC = 5, WATER = 6, STONE = 7, COURT = 8, LANTERN = 9;
const ivory = 0xffe5ae, bronze = 0x473f36, paving = 0xbfb2a0, pane = 0x497483;

// Kit packs linear colour (square-root encoded) and a finish index into tone.
// Add convex panels for the pool, sculpted relief, roof pitches and fanlights.
class Model extends Kit {
  private tint = new Color();
  panel(color: number, kind: number, points: Point[]) {
    const [a, b, c] = points.map(p => new Vector3(...p));
    const n = b.sub(a).cross(c.sub(a)).normalize().multiplyScalar(127);
    const { r, g, b: blue } = this.tint.setHex(color);
    const start = this.pos.length / 3;
    for (const p of points) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.tone.push(255 * Math.sqrt(r), 255 * Math.sqrt(g), 255 * Math.sqrt(blue), kind);
    }
    for (let i = 2; i < points.length; i++) this.idx.push(start, start + i - 1, start + i);
  }
}

function finish(T: Three, k: Model, name: string, yaw = 0) {
  const material = dress(new T.MeshStandardMaterial({ name }), "reforma-museums-parks", s => {
    const varyings = `
      varying vec3 vPaint, vLocal, vAxis;
      flat varying float vFinish;`;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 tone;
        ${varyings}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vFinish = floor(tone.a * 255. + .5);
        vLocal = position;
        vAxis = normal;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        ${varyings}
        // Fade mortar lines as the tile pitch falls below a pixel.
        float joints(vec2 cell, vec2 footprint, float width) {
          vec2 edge = abs(fract(cell + .5) - .5);
          vec2 line = 1. - smoothstep(vec2(width), vec2(width) + footprint, edge);
          return max(line.x, line.y) * (1. - smoothstep(.12, .65, max(footprint.x, footprint.y)));
        }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.), warm = vec3(1., .53, .19);
        float rough = .78, metal = .0, y = vLocal.y;
        vec3 axis = abs(vAxis);
        vec2 uv = axis.y > max(axis.x, axis.z) ? vLocal.xz :
          vec2(axis.x > axis.z ? vLocal.z : vLocal.x, y);
        vec2 footprint = max(fwidth(uv), vec2(.0001));
        if (vFinish == ${GLASS}. || vFinish == ${LANTERN}.) {
          rough = .16;
          metal = .38;
          float bay = sin(dot(floor(uv / vec2(2., 3.)), vec2(8.3, 4.7)));
          paint *= .95 + .09 * bay;
          glow = warm * (.63 + .17 * bay + .12 * cos(2.1 * y));
          if (vFinish == ${LANTERN}.) glow *= 2.15;
        } else if (vFinish == ${IRON}.) {
          rough = .34;
          metal = .58;
        } else if (vFinish == ${LIGHT}.) {
          glow = paint * 3.6;
        } else if (vFinish == ${TILE}. || vFinish == ${MOSAIC}. || vFinish == ${WATER}.) {
          float scale = vFinish == ${MOSAIC}. ? 8. : 3.;
          vec2 cell = uv * scale;
          float grain = fract(sin(dot(floor(cell), vec2(5.73, 13.17))) * 731.41);
          float fade = 1. - smoothstep(.16, .65, scale * max(footprint.x, footprint.y));
          paint *= 1. + fade * (grain - .5) * .39 - .44 * joints(cell, footprint * scale, .017);
          rough = .25 + fade * grain * .16;
          glow = paint * (.22 + .54 * exp(-.16 * y));
          if (vFinish == ${WATER}.) {
            float wave = sin(uv.x * 2.4 + uv.y * 4. + uTime) + sin(uv.y * 5.7 - uv.x - uTime * 1.4);
            float glint = smoothstep(1.4, 2., wave);
            paint *= 1. + .12 * wave + .55 * glint;
            rough = .13 + .03 * wave;
            metal = .32;
            glow = paint * (.31 + .57 * glint);
          }
        } else if (vFinish == ${STONE}.) {
          vec2 pitch = vec2(2.4, 1.2);
          float veins = sin(uv.y * 30. + 1.8 * sin(uv.x * .9) + sin(uv.y * 5.));
          paint *= 1. + .035 * veins - .31 * joints(uv / pitch, footprint / pitch, .006);
          float beam = (mod(uv.x + 3., 6.) - 3.) / (.45 + .18 * y);
          glow = warm * paint * (.09 + 1.3 * exp(-beam * beam - .14 * y));
        } else if (vFinish == ${COURT}.) {
          vec2 lamp = vec2(mod(vLocal.x + 3., 6.) - 3., vLocal.z - 23.);
          glow = paint * warm * (.12 + 2.7 * exp(-.26 * dot(lamp, lamp)));
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new T.Group();
  group.name = name;
  group.rotation.y = yaw;
  const mesh = new T.Mesh(k.geometry(), material);
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

const papaloteName = "Papalote Museo del Niño";
const tlalocName = "Fuente de Tláloc (Cárcamo de Dolores)";
const memoriaName = "Museo Memoria y Tolerancia & Plaza Juárez";
const chopoName = "Museo Universitario del Chopo";

function papalote(T: Three) {
  const k = new Model();
  const blue = 0x144bb9, indigo = 0x193886, sky = 0x2888cf, pink = 0xe32d75, yellow = 0xffbc19;
  k.box(0, .12, 0, 57, .24, 66, paving, COURT);
  k.box(-39, 9.4, -47, 32, 18.8, 49, blue, TILE);
  k.box(-39, 19, -47, 32.6, .4, 49.6, indigo, TILE);
  for (let i = -2; i <= 2; i++) {
    k.box(-39, 19.45, -47 + 8 * i, 23.2, .51, 3.8, blue, TILE);
    k.box(-39, 19.76, -47 + 8 * i, 22.4, .17, 2.94, pane, GLASS);
    for (let j = -3; j <= 3; j++) k.box(-39 + j * 3, 19.86, -47 + 8 * i, .17, .1, 3, sky, TILE);
  }
  // Deep yellow reveals on the tall projection hall.
  for (const side of sides) {
    for (let i = -3; i <= 3; i++) {
      const z = i * 6 - 47;
      k.box(-39 + side * 16.1, 11, z, .25, 8, 2.2, yellow, TILE);
      k.box(-39 + side * 16.25, 11, z, .15, 7.4, 1.6, pane, GLASS);
    }
    k.box(-39, 11, -47 + side * 24.6, 24, 1.4, .28, pane, GLASS);
  }
  k.box(-39, 4.2, -17.4, 49, 8.4, 10.8, pink, TILE);
  k.box(-35, 3.75, -11.9, 34, 6.9, .28, pane, GLASS);
  for (let i = -4; i <= 4; i++) k.box(-35 + i * 4, 3.7, -11.5, .46, 7.4, .95, yellow, TILE);
  k.box(-35, 7.6, -11.4, 35, .28, 1.5, yellow, TILE);
  k.lathe(-4, -44, [[13, 0], [13, 9], [0, 9]], 36, sky, TILE);
  k.lathe(-4, -44, [[13.1, 6], [13.1, 7.9]], 36, pane, GLASS);
  k.lathe(-4, -44, [[13.3, 9], [13.3, 9.5], [0, 11]], 36, yellow, TILE);
  k.box(-6, 3.2, -25, 14, 6.4, 16, indigo, TILE);

  // The sphere dips behind its drum. A continuous gold ring separates
  // the glazed lobby from the tiled shell at the spring line.
  k.lathe(0, 0, [[15.9, .24], [15.9, 6.2]], 64, 0x21476c, GLASS);
  k.lathe(0, 0, [[16.15, 5.75], [16.15, 6.18], [15.7, 6.18]], 64, yellow, LIGHT);
  for (let j = 0; j < 40; j++) {
    const a = j * PI / 20;
    k.box(15.92 * sin(a), 3, 15.92 * cos(a), .21, 5.65, .32, indigo, TILE, a);
  }
  const shell: [number, number][] = [];
  for (let j = 0; j <= 28; j++) {
    const a = -.32 + (PI / 2 + .32) * j / 28;
    shell.push([16.8 * cos(a), 11.2 + 16.8 * sin(a)]);
  }
  k.lathe(0, 0, shell, 80, blue, TILE);
  // Curved bands of coloured seats face the sphere.
  for (const s of sides) {
    for (let j = -4; j <= 4; j++) {
      const a = s * (PI / 2 + j * .18);
      const x = 21 * sin(a), z = 21 * cos(a);
      k.box(x, .54, z, 3.59, .6, 1.13, j % 2 ? pink : yellow, TILE, a);
      k.box(x * 1.029, .87, z * 1.029, 3.59, 1.26, .27, blue, TILE, a);
    }
  }

  // A diagonal spine leads out to the sawtooth galleries and conical roofs.
  const angle = PI / 4;
  function wing(u: number, v: number, y: number, w: number, h: number, d: number, color: number, kind = TILE) {
    k.box(41 + (u + v) * Math.SQRT1_2, y, 37 + (v - u) * Math.SQRT1_2, w, h, d, color, kind, angle);
  }
  wing(0, -1.5, .09, 74, .18, 54, paving, 0);
  wing(0, -12, 5.6, 74, 11.2, 15, blue);
  wing(0, -19.6, 3.6, 72, 6.6, .24, pane, GLASS);
  for (let i = -6; i <= 6; i++) wing(i * 6, -20, 3.7, .6, 7.4, 1.2, yellow);
  for (let i = -2; i <= 2; i++) {
    const u = i * 14, h = 12 + (i % 2 === 0 ? 2 : 0);
    wing(u, 7, h / 2, 13.8, h, 26, i % 2 === 0 ? blue : pink);
    wing(u, 20, h * .6, 11.8, 2.6, .3, pane, GLASS);
    wing(u, 20.45, h * .6 + 1.5, 12, .32, 1.2, yellow);
    const point = (du: number, v: number, rise: number): Point =>
      [41 + (u + du + v) * Math.SQRT1_2, h + rise, 37 + (v - u - du) * Math.SQRT1_2];
    for (const s of sides) {
      const end = 7 + s * 13;
      const gable = [point(-6.9, end, 0), point(6.9, end, 0), point(-3, end, 5)];
      k.panel(blue, TILE, s > 0 ? gable : gable.reverse());
      const slope = [point(-3, 20, 5), point(s * 6.9, 20, 0), point(s * 6.9, -6, 0), point(-3, -6, 5)];
      k.panel(s > 0 ? blue : sky, s > 0 ? TILE : GLASS, s > 0 ? slope : slope.reverse());
      for (let j = -3; j <= 3; j++) {
        const v = 7 + j * 4;
        k.pipe([point(-3, v, 5), point(s * 6.9, v, 0)], .11, .11, 5, indigo, TILE);
      }
    }
    wing(u - 3, 7, h + 5, .39, .32, 26.2, yellow);
  }
  for (const [x, z, r, h] of [[20, 30, 9, 24], [37, 13, 7, 20], [67, 14, 5, 22]]) {
    k.lathe(x, z, [[r, .1], [r, 12], [0, h]], 32, blue, TILE);
    k.lathe(x, z, [[r + .12, 10], [r + .12, 11.4]], 32, sky, GLASS);
    k.ball(x, h, z, .48, 10, 6, yellow, LIGHT);
  }

  // Courtyard gate with a tiled kite and a row of floor lights.
  for (const side of sides) {
    k.box(side * 8, 5.6, 26, 4, 11, 2.2, yellow, TILE);
    k.box(side * 8, 11.9, 26, 4, 1.6, 2.2, pink, TILE);
  }
  k.box(0, 10.9, 26, 12, 3.6, 2.2, yellow, TILE);
  k.box(0, 9.08, 26, 11.9, .12, 1.9, ivory, LIGHT);
  for (let i = -4; i <= 4; i++) k.box(i * 6, .27, 23, .55, .08, .55, ivory, LIGHT);
  for (const s of sides) {
    const top: Point[] = [[0, 11, 27.18], [s * 1.75, 11, 27.18], [0, 12.52, 27.18]];
    const bottom: Point[] = [[0, 11, 27.18], [0, 9.24, 27.18], [s * 1.75, 11, 27.18]];
    k.panel(s > 0 ? pink : blue, TILE, s > 0 ? top : top.reverse());
    k.panel(s > 0 ? sky : 0x2ead70, TILE, s > 0 ? bottom : bottom.reverse());
  }
  return finish(T, k, papaloteName, -PI / 12);
}

function tlaloc(T: Three) {
  const k = new Model();
  const jade = 0x229a8a, lapis = 0x224a81, ochre = 0xe9aa38, clay = 0xb84829;
  const shell = 0xffedc0, ink = 0x292f34, sand = 0xc8a580;
  // Faceted apron of the basin, narrow at the pump house, bowed at the feet.
  const rim = [[-12, 2], [-30, 16], [-22, 21], [-12, 24.5], [0, 26], [12, 24.5],
    [22, 21], [30, 16], [12, 2]];
  for (let i = 0; i < rim.length; i++) {
    const [x, z] = rim[i], [u, v] = rim[(i + 1) % rim.length];
    const span = Math.hypot(u - x, v - z), yaw = Math.atan2(z - v, u - x);
    k.panel(0x32bdb7, WATER, [[0, .48, 14], [x, .48, z], [u, .48, v]]);
    k.box((x + u) / 2, .39, (z + v) / 2, span + .4, .78, 1.1, sand, STONE, yaw);
    k.box((x + u) / 2, .8, (z + v) / 2, span, .06, .42, lapis, MOSAIC, yaw);
    for (let j = 1; j < span / 3; j++) {
      const t = j * 3 / span;
      k.box(x + t * (u - x), .85, z + t * (v - z), .29, .06, .31, ivory, LIGHT, yaw);
    }
  }

  // Horizontal rings of tesserae form the goggles, ear spools and pectoral.
  function medallion(x: number, y: number, z: number, r: number, colors: number[]) {
    colors.forEach((color, i) => {
      const outer = r * (1 - i / colors.length), inner = r * (1 - (i + 1) / colors.length);
      const h = y + i * .09;
      k.lathe(x, z, [[outer, h - .17], [outer, h], [inner, h]], 20, color, MOSAIC);
    });
  }
  // Broad, low relief with a bevel running continuously around the silhouette.
  function relief(x: number, z: number, rx: number, rz: number, h: number, color: number, yaw = 0) {
    const ring = (scale: number, y: number): Point[] => Array.from({ length: 16 }, (_, i) => {
      const u = rx * scale * cos(i * PI / 8), v = -rz * scale * sin(i * PI / 8);
      return [x + u * cos(yaw) + v * sin(yaw), y, z - u * sin(yaw) + v * cos(yaw)];
    });
    const base = ring(1, .4), top = ring(.82, h);
    for (let i = 0; i < base.length; i++) {
      const j = (i + 1) % base.length;
      k.panel(color, MOSAIC, [base[i], base[j], top[j], top[i]]);
    }
    k.panel(color, MOSAIC, top);
  }
  relief(0, 14.4, 4.6, 5.7, 1.94, jade);
  relief(0, 10.9, 6.7, 2.35, 2.16, lapis);
  relief(0, 7.9, 3.84, 3.25, 2.72, ochre);
  k.box(0, 2.72, 5.6, 6.5, .45, 1.02, clay, MOSAIC);
  for (let i = -4; i <= 4; i++) {
    const length = 1.65 - Math.abs(i) * .17;
    k.box(i * .69, 2.36, 5.32 - length / 2, .59, 1.2, length, i % 2 ? jade : lapis, MOSAIC);
    k.box(i * .69, 2.99, 5.36 - length, .54, .11, .35, shell, MOSAIC);
  }
  for (const s of sides) {
    medallion(s * 1.38, 2.87, 7.38, 1.22, [ink, jade, shell, ink]);
    medallion(s * 3.76, 2.27, 8.2, 1.02, [lapis, ochre, clay]);
    relief(s * 3.76, 8.2, 1.23, 1.26, 2.16, jade);
    k.box(s * 1.85, 2.82, 10.25, .46, .61, 1.43, shell, MOSAIC, s * .16);
    // One bent arm presents a handful of maize, the other a stream of water.
    const elbow = s > 0 ? 13.6 : 9.4, hand = s > 0 ? 12.5 : 8.2;
    relief(s * 7.4, (11 + elbow) / 2, 4.8, 1.5, 1.64, ochre, -s * Math.atan2(elbow - 11, 6));
    relief(s * 12.3, (elbow + hand) / 2, 3.65, 1.42, 1.51, jade, -s * Math.atan2(hand - elbow, 4.5));
    relief(s * 15.2, hand, 2.16, 1.67, 1.64, clay);
    medallion(s * 10.2, 1.77, elbow, 1.2, [ink, shell, lapis]);
    for (let j = -2; j <= 2; j++) {
      relief(s * (17 - .14 * j * j), hand + .51 * j, 1.26, .27, 1.21, ochre, -s * j * .14);
    }
    for (let j = 0; j < 3; j++) {
      k.ball(s * (14.5 + j * .63), 1.82, hand, .33, 8, 5, s > 0 ? 0x62cdda : ochre, MOSAIC, .78);
    }
    // Curling water glyphs inlaid into the pool floor beside each palm.
    for (let j = 0; j < 3; j++) {
      const path: Point[] = [];
      for (let a = 0; a <= 24; a++) {
        const t = a / 24, radius = (1 - t) * 2.13 + .18;
        path.push([s * (19 + 2.52 * j - radius * cos(t * 7)), .49,
          hand + 3.53 + j * .72 + radius * sin(t * 7)]);
      }
      k.pipe(path, .18, .07, 4, j % 2 ? shell : lapis, MOSAIC);
    }
    // Folded knees and striped sandals.
    const knee = s > 0 ? 20.3 : 17.2, foot = s > 0 ? 21.4 : 20;
    relief(s * 4.5, (16.4 + knee) / 2, 4.9, 2.05, 1.81, clay, -s * Math.atan2(knee - 16.4, 6.5));
    relief(s * 10.15, (knee + foot) / 2, 3.76, 1.57, 1.52, ochre, -s * Math.atan2(foot - knee, 5));
    medallion(s * 7.6, 1.96, knee, 1.37, [lapis, jade, shell]);
    relief(s * 13.6, foot, 2.55, 1.49, 1.4, lapis);
    for (let i = -1; i <= 1; i++) k.box(s * (13.6 + .55 * i), 1.45, foot, .29, .16, 2.24, i ? jade : shell, MOSAIC);
  }
  k.box(0, 2.91, 8.52, .81, .63, 1.76, jade, MOSAIC);
  k.box(0, 2.79, 9.47, 4.8, .48, 1.19, clay, MOSAIC);
  k.box(0, 3.04, 9.65, 3.75, .08, .51, ink, MOSAIC);
  for (let i = -2; i <= 2; i++) k.box(i * .55, 3.11, 9.58, .43, .12, .38, shell, MOSAIC);
  medallion(0, 2.26, 13.55, 2.23, [ink, ochre, clay, shell, lapis]);
  for (let i = -4; i <= 4; i++) k.box(.82 * i, 2.03, 16.43, .78, .23, 1.1, i % 2 ? lapis : ochre, MOSAIC);

  // Cárcamo portico, ochre drum and shallow copper cupola.
  for (let i = 0; i < 5; i++) k.box(0, .09 + i * .18, -1.1 - i * .56, 25 - i, .18, 6.2 - i * 1.12, sand, STONE);
  k.box(0, .46, -15.3, 21.6, .92, 22.8, sand, STONE);
  k.box(0, 4.1, -16.9, 19.8, 6.4, 18.6, 0xc78c5b, STONE);
  k.box(0, 3.77, -7.54, 15.6, 5.7, .2, 0x28434a, GLASS);
  for (let i = -3; i <= 3; i++) {
    k.box(i * 3, 4.04, -4.47, .92, 6.32, 1.12, sand, STONE);
    k.box(i * 3, 6.98, -4.47, 1.32, .44, 1.46, ivory, STONE);
    k.box(i * 3, .95, -3.84, .49, .1, .17, ivory, LIGHT);
    for (const s of sides) k.box(s * 9.94, 4.3, -17 + i * 2.41, .16, 3.76, 1.29, pane, GLASS);
  }
  k.box(0, 7.49, -15, 21.7, .62, 23.8, sand, STONE);
  k.box(0, 7.91, -15, 22.2, .24, 24.1, bronze, IRON);
  for (let i = -9; i <= 9; i++) {
    k.box(i * 1.1, 7.49, -3.06, .68, .36, .16, i % 2 ? lapis : clay, MOSAIC);
  }
  k.lathe(0, -16.6, [[9, 8], [9, 8.95], [8.46, 9.1], [7.7, 10.19], [6, 11.48], [4, 12.27], [2, 12.75], [0, 12.9]], 40, 0x8b7c59, IRON);
  for (let j = 0; j < 20; j++) {
    const a = j * PI / 10;
    const at = (r: number, y: number): Point => [r * cos(a), y, r * sin(a) - 16.6];
    k.pipe([at(8.53, 9.1), at(7.77, 10.22), at(6.05, 11.53), at(4, 12.34), at(2, 12.82), at(.28, 12.9)],
      .095, .045, 4, bronze, IRON);
  }
  return finish(T, k, tlalocName);
}

function memoria(T: Three) {
  const k = new Model();
  const stone = 0xe7d8bd, edge = 0x847f75, glass = 0x355361, frame = 0x283738;
  k.box(0, .16, 0, 54, .32, 41, paving);
  k.box(0, 15.9, -14.1, 52, 31.16, 12.2, stone, STONE);
  // The recessed back of the atrium is visible through the open steel frame.
  k.box(0, 15.42, -7.95, 18.8, 30.2, .23, glass, GLASS);
  for (let i = -4; i <= 4; i++) k.box(i * 2, 15.4, -7.79, .11, 30, .19, frame, IRON);
  for (let i = 0; i < 6; i++) {
    const y = 4.7 + i * 4.8;
    k.box(0, y, -6, 19.5, .32, 4, edge, IRON);
    k.box(0, y - .19, -4.18, 18.9, .08, .24, ivory, LIGHT);
    k.box(0, y + 1, -4, 19, .09, .11, frame, IRON);
    for (let j = -4; j <= 4; j++) k.box(2 * j, y + .56, -4, .06, .92, .06, frame, IRON);
  }

  for (const s of sides) {
    const x = s * 17.8;
    // A stone gallery cantilevers past each glazed ground floor.
    k.box(x, 2.67, .38, 16.4, 4.7, 16.76, glass, GLASS);
    for (let j = -4; j <= 4; j++) {
      k.box(x + 1.96 * j, 2.7, 8.8, .11, 4.7, .17, frame, IRON);
      k.box(s * 26, 2.7, j * 2, .18, 4.7, .12, frame, IRON);
    }
    for (const u of sides) k.box(x + u * 7.3, 2.69, 10.5, .86, 4.74, .98, stone, STONE);
    k.box(x, 4.95, 9.63, 14, .15, .26, ivory, LIGHT);
    const slot = s > 0 ? 15 : 23.4;
    k.box(x, (5 + slot) / 2, 1.55, 16.4, slot - 5, 19.1, stone, STONE);
    k.box(x, slot + .81, 1.32, 16, 1.62, 18.6, glass, GLASS);
    k.box(x, (slot + 1.62 + 31.5) / 2, 1.55, 16.4, 31.5 - slot - 1.62, 19.1, stone, STONE);
    for (let j = -4; j <= 4; j++) {
      k.box(x + j * 1.96, slot + .81, 10.63, .12, 1.62, .14, frame, IRON);
      k.box(s * 25.84, slot + .81, 1.35 + j * 2, .13, 1.62, .11, frame, IRON);
    }
    k.box(s * 9.55, 17.7, 1.3, .17, 25.36, 18.55, edge, IRON);
    for (let j = 0; j < 5; j++) {
      k.box(s * 9.41, 6 + j * 4.8, 1, .12, .16, 17.8, ivory, LIGHT);
    }
    k.box(x, 31.52, -4.6, 15.3, .09, 30.32, edge);
    for (let j = -2; j <= 2; j++) k.box(x + j * 2.5, 31.61, -5, 1.8, .16, 21, 0x656969, IRON);
  }
  // A floating amber cube, screened by folded metal fins. The open front
  // and gaps between roof purlins keep the light well visible from above.
  const size = 11, mid = 16.3;
  k.box(0, mid, 2.35, size, size, size, 0xc59863, LANTERN);
  for (const s of sides) {
    for (const t of sides) {
      k.box(s * 5.24, 26.44, 2.35 + t * 5.24, .14, 9.28, .14, bronze, IRON);
      k.box(s * 5.57, mid, 2.35 + t * 5.57, .18, 11.4, .18, bronze, IRON);
    }
    k.box(0, mid + s * 5.55, 2.35, 11.5, .16, 11.5, bronze, IRON);
    for (let i = -10; i <= 10; i++) {
      const u = i * .52;
      const yaw = .64 * sin(i * .57);
      k.box(u, mid, 2.35 + s * 5.63, .16, 11, .43, 0x965e35, IRON, yaw);
      k.box(s * 5.63, mid, 2.35 + u, .43, 11, .16, 0x965e35, IRON, yaw);
    }
  }
  for (let j = -5; j <= 5; j++) {
    const y = mid + j * .98;
    k.box(0, y, 8.22, 11.37, .1, .15, bronze, IRON);
    for (let i = -5; i <= 5; i++) {
      if ((i * i + j * j + 3 * i * j) % 5 === 0) continue;
      k.box(i * 1.04, y + .28 * sin(i - j), 8.29, .79, .16, .13, 0xcb995a, IRON, .23);
    }
  }
  k.box(0, 30.81, 10.48, 19.4, 1.36, 1.12, stone, STONE);
  for (let j = -5; j <= 5; j++) {
    k.box(j * 1.76, 30.98, 1.03, .15, .52, 18.25, frame, IRON);
    if (Math.abs(j) > 3) k.box(j * 1.76, 15.24, 10.6, .17, 29.84, .27, frame, IRON);
  }
  for (let j = -4; j <= 4; j++) k.box(0, 31.29, 1 + j * 2, 19.2, .16, .14, edge, IRON);
  k.box(0, 2.48, 6.4, 18.8, 4.32, .23, pane, GLASS);
  for (let i = -5; i <= 5; i++) k.box(i * 1.8, 2.48, 6.55, .1, 4.32, .18, frame, IRON);
  k.box(0, 4.72, 9.54, 15.1, .27, 6.72, frame, IRON);
  k.box(0, 4.55, 12.37, 14.6, .13, .21, ivory, LIGHT);
  // Plaza Juárez: a causeway through twin fields of terracotta volcanoes.
  for (const s of sides) {
    k.box(14.4 * s, .42, 15.9, 22.6, .2, 7.7, frame);
    k.box(14.4 * s, .53, 15.9, 22, .06, 7.15, 0x427c79, WATER);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) {
      const x = s * (4.67 + i * 1.76 + (j % 2) * .52), z = 13.32 + j * 1.69;
      const h = 1.02 + .42 * (.5 + .5 * sin(i * 2 + j * 4));
      k.lathe(x, z, [[.76, .55], [.29, h], [.17, h], [.12, .58]], 8, 0xb95833);
    }
  }
  return finish(T, k, memoriaName);
}

function chopo(T: Three) {
  const k = new Model();
  const iron = 0x173f36, verdigris = 0x417669, glass = 0x78a6a7, roof = 0x587e80, brick = 0x94503e;
  function rib(path: Point[], radius = .12, color = iron) {
    k.pipe(path, radius, radius, 4, color, IRON);
  }
  const arch = (z: number, radius = 1): Point[] => Array.from({ length: 17 }, (_, j) => {
    const a = j * PI / 16;
    return [9.5 * cos(a) * radius, 23 + 7.2 * sin(a) * radius, z];
  });
  k.box(0, .18, 0, 31, .36, 54, paving);
  // Sweep the nave vault from one fanlight to the other.
  const front = arch(25), rear = arch(-25);
  for (let j = 0; j < 16; j++) {
    k.panel(j % 4 === 1 ? glass : roof, GLASS, [front[j], rear[j], rear[j + 1], front[j + 1]]);
    const [x, y] = front[j];
    k.box(x, y, 0, .13, .16, 50, iron, IRON);
  }
  k.box(0, 30.52, 0, 3.4, 1.22, 50.6, verdigris, IRON);
  k.box(0, 31.23, 0, 3.82, .24, 51, iron, IRON);
  for (let i = -5; i <= 5; i++) {
    const z = i * 5;
    rib(arch(z, 1.012), .17);
    for (const s of sides) {
      k.box(15 * s, 7.12, z, .4, 13.58, .37, iron, IRON);
      k.box(9.5 * s, 19.72, z, .34, 7.25, .33, iron, IRON);
      rib([[15 * s, 13.87, z], [9.5 * s, 16.75, z]], .22);
      if (i === 5) continue;
      // X braces in the lower bays, divided lights above the aisle roofs.
      for (const t of sides) {
        rib([[15.18 * s, 2.87, z + 2.5 + t * 2.42], [15.18 * s, 8.1, z + 2.5 - t * 2.42]], .09);
        k.box(9.51 * s, 19.8, z + 2.5 + t * .86, .14, 6.22, .11, iron, IRON);
      }
      k.box(15.06 * s, 8.18, z + 2.5, .17, 10.74, .16, iron, IRON);
    }
  }
  for (const s of sides) {
    k.box(s * 14.62, 1.6, 0, .79, 2.54, 50.2, brick);
    k.box(s * 14.86, 8.17, 0, .28, 10.94, 50, glass, GLASS);
    for (const y of [2.83, 8.1, 10.86, 13.56]) k.box(s * 15, y, 0, .44, .25, 50.44, iron, IRON);
    k.box(s * 9.36, 19.74, 0, .27, 6.68, 50, glass, GLASS);
    for (const y of [16.54, 19.78, 22.96]) k.box(s * 9.5, y, 0, .4, .28, 50.4, iron, IRON);
    const pitch: Point[] = [[15.3 * s, 13.65, 25], [15.3 * s, 13.65, -25],
      [9.45 * s, 16.64, -25], [9.45 * s, 16.64, 25]];
    k.panel(verdigris, IRON, s > 0 ? pitch : pitch.reverse());
    // End elevations, including the radial tracery in the half-round windows.
    const z = s * 25;
    const fan = arch(z);
    k.panel(glass, GLASS, s > 0 ? fan : fan.reverse());
    rib(arch(z + s * .15, .72), .16, verdigris);
    rib(arch(z + s * .18, .39), .18);
    for (const [x, y] of arch(z).slice(1, -1)) rib([[0, 23, z + s * .2], [x, y, z + s * .2]], .1);
    k.box(0, 12.96, z - s * .16, 19, 20.08, .32, glass, GLASS);
    k.box(0, 1.67, z - s * .23, 30, 2.66, .46, brick);
    for (let i = -6; i <= 6; i++) k.box(i * 1.56, 12.96, z + s * .09, .15, 20.2, .28, iron, IRON);
    for (let j = 0; j <= 6; j++) k.box(0, 3 + j * 10 / 3, z + s * .18, 19, .29, .36, iron, IRON);
    for (const t of sides) {
      const end: Point[] = [[9.5 * t, 2.86, z], [15 * t, 2.86, z], [15 * t, 13.7, z], [9.5 * t, 16.6, z]];
      k.panel(glass, GLASS, s === t ? end : end.reverse());
      k.box(12.24 * t, 8.54, z + s * .08, .17, 12, .28, iron, IRON);
      k.box(12.24 * t, 8.1, z + s * .1, 5.6, .26, .28, iron, IRON);
    }
  }
  // Hammered scrolls in the spandrels. Keep each strip in the plane of
  // the facade, with a broad foot tapering to the tip of the volute.
  function scroll(x: number, y: number, z: number, side: number, scale: number) {
    function edge(j: number, sign: number): Point {
      const t = j / 24, a = 2.7 * PI * t;
      const r = (1.17 - t + sign * (.09 - .045 * t)) * scale;
      return [x - side * cos(a) * r, y + sin(a) * r, z];
    }
    for (let i = 0; i < 24; i++) {
      const strip = [edge(i, -1), edge(i, 1), edge(i + 1, 1), edge(i + 1, -1)];
      k.panel(verdigris, IRON, side < 0 ? strip : strip.reverse());
    }
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 3.12;
    for (const s of sides) scroll(x + .78 * s, 21.32, 25.46, s, .67);
    k.disc(x, 21.32, 25.48, .2, 10, 0xcc9952, IRON);
  }
  for (let i = -6; i <= 6; i++) {
    k.lathe(0, i * 4, [[.3, 31.32], [.19, 31.85], [.29, 32.14], [0, 32.96]], 6, iron, IRON);
  }
  // South portal and projecting entrance gallery on the east flank.
  k.box(0, 3.24, 25.4, 12, 5.8, .69, iron, IRON);
  for (let j = -2; j <= 2; j++) {
    k.box(j * 2.26, 3.1, 25.8, 2, 5.44, .19, pane, LANTERN);
    k.box(j * 2.26, 2.75, 25.94, .11, 4.75, .14, iron, IRON);
  }
  k.box(0, 6.19, 25.94, 13.2, .35, 2.12, verdigris, IRON);
  k.box(0, 6, 26.75, 12.5, .08, .15, ivory, LIGHT);
  k.box(16.74, 3.38, 8, 3.4, 6.54, 16.8, pane, GLASS);
  k.box(17.55, 6.71, 8, 5.2, .24, 17.55, verdigris, IRON);
  for (let j = -4; j <= 4; j++) k.box(18.48, 3.37, 8 + j * 2, .21, 6.68, .23, iron, IRON);
  for (let j = 0; j < 3; j++) k.box(19.98 - .32 * j, .06 + j * .12, 8, 3.2 - .64 * j, .12, 14, paving);

  // Paired iron towers. Flared eaves carry octagonal lanterns and needle spires.
  for (const s of sides) {
    const x = s * 9.6, z = 22.48;
    k.box(x, 2.44, z, 5.5, 4.2, 5.89, brick);
    k.box(x, 18.38, z, 4.76, 27.68, 5.23, 0x427673, GLASS);
    for (const y of [4.5, 10, 15.5, 21, 26.5, 32]) {
      k.box(x, y, z, 5.48, .42, 5.86, iron, IRON);
      k.box(x, y + .29, z, 5.25, .14, 5.73, verdigris, IRON);
      if (y === 32) continue;
      for (const t of sides) {
        rib([[x + t * 2.43, y, z + 2.89], [x - t * 2.43, y + 5.5, z + 2.89]], .135);
        rib([[x + s * 2.49, y, z + t * 2.55], [x + s * 2.49, y + 5.5, z - t * 2.55]], .12);
        scroll(x + t * 1.15, y + 2.75, z + 3.05, t, .93);
      }
      k.disc(x, y + 2.75, z + 3.07, .45, 16, iron, IRON);
      k.disc(x, y + 2.75, z + 3.09, .26, 12, 0xca9550, IRON);
    }
    for (const t of sides) for (const u of sides) {
      const px = x + t * 2.43, pz = z + u * 2.69;
      k.box(px, 18.4, pz, .38, 28, .39, iron, IRON);
      k.lathe(px, pz, [[.44, 32], [.44, 32.6], [.21, 33.25], [.26, 34], [0, 35.7]], 6, verdigris, IRON);
    }
    k.lathe(x, z, [[3.95, 32.14], [3.95, 32.68], [2.35, 34.6], [0, 34.6]], 4, verdigris, IRON, PI / 4);
    k.lathe(x, z, [[2.46, 34.52], [2.46, 34.82], [2.21, 34.89]], 8, iron, IRON, PI / 8);
    k.lathe(x, z, [[2.27, 34], [2.27, 37.4]], 8, ivory, LANTERN, PI / 8);
    k.lathe(x, z, [[2.8, 37.32], [2.8, 37.64], [1.51, 39.3], [.47, 43.8], [.16, 45]], 8, iron, IRON, PI / 8);
    for (let j = 0; j < 8; j++) {
      const a = (j + .5) * PI / 4;
      const at = (r: number, y: number): Point => [x + r * cos(a), y, z + r * sin(a)];
      rib([at(2.28, 34), at(2.28, 37.4)], .14);
      rib([at(2.83, 37.64), at(1.54, 39.3), at(.48, 43.8)], .087, verdigris);
    }
    k.ball(x, 44.86, z, .41, 8, 5, 0xd4a15c, IRON);
    k.lathe(x, z, [[.14, 45], [0, 47]], 8, iron, IRON);
  }
  return finish(T, k, chopoName);
}

export const landmarks = [
  { id: "papalote_museo_del_nino", replaces: "papalote_museo_nino", name: papaloteName, district: "Chapultepec", lat: 19.4121, lon: -99.1945, radius: 100, build: papalote },
  { id: "fuente_de_tlaloc", replaces: "fuente_tlaloc_carcamo", name: tlalocName, district: "Chapultepec", lat: 19.4148, lon: -99.1994, radius: 36, build: tlaloc },
  { id: "memoria_tolerancia_plaza_juarez", replaces: "museo_memoria_tolerancia", name: memoriaName, district: "Alameda Central", lat: 19.4342, lon: -99.1445, radius: 36, heading: 80.8 * Math.PI / 180, build: memoria },
  { id: "museo_universitario_del_chopo", replaces: "museo_del_chopo", name: chopoName, district: "Santa María la Ribera", lat: 19.4408, lon: -99.1566, radius: 36, build: chopo },
] satisfies V2LandmarkSpec[];

export default landmarks;
