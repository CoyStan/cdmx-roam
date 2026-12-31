import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
const { PI, cos, sin } = Math;
const TAU = PI * 2;
const METAL = 1, WINDOW = 2, LIGHT = 3, NEON = 4, STONE = 5, TILE = 6, COBBLE = 7, WATER = 8;
const AZULEJO = 9, jade = 0x17635e;
const iron = 0x253d38, brass = 0xc78f40, opal = 0xffda91, basalt = 0x605752;
const sand = 0xd6bc99, pale = 0xf0dcbc, rose = 0xa77b67;
const frontonName = "Frontón México", temploName = "Templo de San Hipólito";
const parqueName = "Parque España · Monumento a Lázaro Cárdenas", plazaName = "Plaza Popocatépetl";

// Keep the tile courses, uplights and paving in model space so headings can change.
function assemble(THREE: Three, name: string, k: Kit) {
  const material = dress(new THREE.MeshStandardMaterial(), "condesa-revolucion", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLocal = position;
        vPaint = tone.rgb * tone.rgb;
        vSurface = floor(tone.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal;
      flat varying float vSurface;
      float joint(vec2 uv, vec2 fw) {
        vec2 edge = abs(fract(uv) - .5);
        vec2 face = 1. - smoothstep(vec2(.45) - fw * .5, vec2(.45) + fw * .5, edge);
        return mix(face.x * face.y, .82, smoothstep(.25, .9, max(fw.x, fw.y)));
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float gloss = .86, metal = 0.;
        float y = vLocal.y;
        if (vSurface == ${METAL}.) {
          gloss = .34; metal = .63;
        } else if (vSurface == ${WINDOW}.) {
          gloss = .16; metal = .35;
          glow = vec3(1.65,.73,.22) * (.32 + paint.g) * (.84 + .16 * sin(y * 1.4));
        } else if (vSurface == ${LIGHT}. || vSurface == ${NEON}.) {
          glow = paint * (vSurface == ${NEON}. ? 5.8 : 3.3);
        } else if (vSurface == ${STONE}.) {
          float x = abs(vLocal.x);
          float dist = min(abs(x - 3.8), abs(x - 9.));
          float beam = dist / (.48 + .22 * y);
          glow = paint * vec3(1.,.61,.27) * (.16 + 3.1 * exp(-beam * beam - .12 * y));
        } else if (vSurface == ${TILE}.) {
          vec2 dome = vLocal.xz + vec2(0., 8.);
          float a = atan(dome.x, dome.y);
          vec2 uv = vec2(a * 12.732395, asin(clamp((y - 19.) / 6.4, 0., .999)) * 13.);
          vec2 lattice = vec2(uv.x + uv.y, uv.x - uv.y);
          float tile = mod(dot(floor(lattice), vec2(1.)), 2.);
          paint = mix(vec3(.63,.49,.31), mix(vPaint, vec3(.075,.27,.31), tile), joint(lattice, max(fwidth(lattice), vec2(.001))));
          gloss = .31;
          glow = paint * .45;
        } else if (vSurface == ${COBBLE}. || vSurface == ${AZULEJO}.) {
          float r = length(vLocal.xz);
          float a = atan(vLocal.x, vLocal.z);
          // Measure the footprint on the continuous tangent. Differentiating
          // atan or the staggered course index leaves a stripe at each wrap.
          vec2 tangent = vec2(vLocal.z,-vLocal.x) / r;
          float arc = abs(dot(dFdx(vLocal.xz),tangent)) + abs(dot(dFdy(vLocal.xz),tangent));
          bool tile = vSurface == ${AZULEJO}.;
          float row = tile ? (y-.57)/.47 : r * 3.;
          float count = tile ? 48. : floor(row) * 3. + 2.;
          vec2 uv = vec2(a * .15915494 * count + (tile ? .5 : .5 * mod(floor(row),2.)), row);
          vec2 fw = max(vec2(arc * .15915494 * count / r, fwidth(row)), vec2(.001));
          float fade = smoothstep(.25,.9,max(fw.x,fw.y));
          if (tile) {
            vec2 p = abs(fract(uv)-.5);
            float aa = min(.5, fw.x+fw.y)*.5;
            float diamond = mix(1. - smoothstep(.34-aa,.34+aa,p.x+p.y),.23,fade);
            paint = mix(vec3(.61,.43,.24), mix(paint,vec3(.94,.58,.17),diamond), joint(uv,fw));
            gloss = .36;
            glow = paint * .65;
          } else {
            float shade = mix(fract(dot(floor(uv), vec2(.617,.321))),.5,fade);
            paint *= .46 + joint(uv,fw) * (.39 + .26 * shade);
            vec2 toLamp = vec2(r - 9., 9. * sin(a * 4.) / 4.);
            glow = paint * vec3(1.,.63,.27) * 1.4 * exp(-.24 * dot(toLamp, toLamp));
          }
        } else if (vSurface == ${WATER}.) {
          float ripple = sin(length(vLocal.xz) * 14. - uTime * 3. + sin(vLocal.x * 6. + uTime));
          paint *= 1. + .19 * ripple;
          gloss = .12; metal = .3;
          glow = paint * (.54 + .23 * ripple);
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gloss;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new THREE.Group(), mesh = new THREE.Mesh(k.geometry(), material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

// Local horizontal and outward axes along a facade or tangent to a circle.
function frame(k: Kit, x: number, z: number, yaw: number) {
  const s = sin(yaw), c = cos(yaw);
  const at = (u: number, y: number, d = 0): Point => [x + c*u + s*d, y, z - s*u + c*d];
  function box(u: number, y: number, d: number, w: number, h: number, depth: number, color: number, surface = 0) {
    k.box(...at(u, y, d), w, h, depth, color, surface, yaw);
  }
  return { at, box };
}

// Channel lettering on both the main canopy and its return towards the monument.
const letters: Record<string, number[][]> = {
  F: [[0,0, 0,2, 1,2], [0,1, .8,1]],
  R: [[0,0, 0,2, .8,2, 1,1.8, 1,1.2, .8,1, 0,1], [.36,1, 1,0]],
  O: [[.2,0, 0,.2, 0,1.8, .2,2, .8,2, 1,1.8, 1,.2, .8,0, .2,0]],
  N: [[0,0, 0,2, 1,0, 1,2]],
  T: [[0,2, 1,2], [.5,2, .5,0]],
  M: [[0,0, 0,2, .5,.95, 1,2, 1,0]],
  E: [[1,0, 0,0, 0,2, 1,2], [0,1, .85,1]],
  X: [[0,0, 1,2], [0,2, 1,0]], I: [[.5,0, .5,2]],
  C: [[1,.2, .8,0, .2,0, 0,.2, 0,1.8, .2,2, .8,2, 1,1.8]],
};

function marquee(k: Kit, x: number, z: number, yaw: number, label: string, scale: number) {
  const { at, box } = frame(k, x, z, yaw);
  const w = (label.length * 1.52 + .6) * scale;
  box(0, 4.9, 0, w, 2.94*scale, 2.6, 0x393131, METAL);
  for (const s of [-1,1]) {
    box(0, 4.9+s*1.48*scale, 0, w+.34, .14, 2.86, brass, METAL);
    box(0, 4.9+s*1.48*scale, 1.46, w+.3, .085, .08, 0xff5731, NEON);
  }
  for (let i = 0; i < label.length; i++) {
    const ch = label[i], u = ((i - (label.length-1)/2)*1.52 - .5)*scale;
    if (ch === " ") continue;
    const strokes = letters[ch.normalize("NFD")[0]];
    for (const stroke of ch === "Ó" || ch === "É" ? [...strokes, [.4,2.18,.75,2.42]] : strokes) {
      const points: Point[] = [];
      for (let j = 0; j < stroke.length; j += 2) {
        points.push(at(u + stroke[j]*scale, 4.9 + (stroke[j+1]-1.12)*scale, 1.36));
      }
      k.pipe(points, .076*scale, .076*scale, 6, 0xffcb6b, NEON);
    }
  }
  for (let i = -Math.floor(w); i <= Math.floor(w); i++) {
    k.ball(...at(i*.48, 4.9-1.48*scale-.08, 1.1), .084, 5, 3, opal, LIGHT);
  }
}

function fronton(THREE: Three) {
  const k = new Kit(), cream = 0xffe6b7, honey = 0xe2ad52, bronze = 0x72412d;
  k.box(0, 9.25, -4.8, 42, 18.5, 60.4, cream);
  k.box(0, 18.5, -4.8, 42.6, .55, 61, honey, METAL);
  k.box(0, 19.2, -5, 36, 1.1, 56, 0xad9988);
  for (let i = -2; i <= 2; i++) {
    k.box(i*6, 19.95, -5, 3.2, .55, 51, bronze, METAL);
    k.box(i*6, 20.28, -5, 2.85, .15, 50.6, 0x668285, WINDOW);
  }
  // Ribbed hall walls with high clerestories and a lower band of ticket windows.
  for (const side of [-1,1]) {
    const wall = frame(k, side*21, -4.8, side*PI/2);
    wall.box(0, 1, .08, 60.4, 2, .28, bronze);
    for (let i = -5; i <= 5; i++) {
      const u = i*5.4;
      wall.box(u, 11.5, .08, 4.42, 8.6, .26, bronze);
      wall.box(u, 11.5, .24, 3.94, 7.94, .1, i%3 ? 0x586b6c : 0xb98c5a, WINDOW);
      wall.box(u, 4.2, .14, 3.94, 2.9, .32, 0x4e5150, WINDOW);
      for (const d of [-.68,.68]) wall.box(u+d, 11.5, .34, .13, 8, .19, honey, METAL);
      wall.box(u+2.7, 9.6, .22, .56, 17.4, .72, pale);
    }
    for (const y of [6.1,16.7,17.45]) wall.box(0, y, .4, 60.6, .23, .5, honey, METAL);
    const x = side*17.35;
    k.box(x, 10.8, 30.32, 8.9, 21.6, 11.1, cream);
    k.box(x, 21.95, 30.32, 7.8, .78, 10.7, honey);
    k.box(x, 22.75, 30.32, 5.8, .98, 10.2, pale);
    for (const face of [frame(k, x, 35.87, 0), frame(k, side*21.8, 30.32, side*PI/2)]) {
      face.box(0, 10.8, .1, 5.9, 19.9, .36, bronze);
      for (let j = -2; j <= 2; j++) {
        const h = 23.95 - Math.abs(j)*1.06;
        face.box(1.32*j, h/2, .45, .59, h, .92, cream);
        face.box(1.32*j, h/2+1, .96, .16, h-2.2, .12, honey, METAL);
        if (j < 2) {
          for (const y of [2.6,8.1,13,17.9]) face.box(1.32*j+.66, y, .33, .61, 4.22, .21, 0xb37b4c, WINDOW);
        }
      }
    }
  }
  k.box(0, 10.35, 25.75, 26.4, 20.7, .9, cream);
  k.box(0, 10.12, 26.31, 25.5, 18.82, .36, bronze);
  for (let j = -4; j <= 4; j++) {
    const x = j*2.78, top = 23.6 - .86*Math.abs(j);
    k.box(x, 1.98, 26.61, 2.42, 3.86, .38, 0x464342, WINDOW);
    k.box(x, 1.92, 26.85, .1, 3.84, .14, brass, METAL);
    k.box(x, 11.85, 26.58, 2.4, 10.68, .2, 0x866245, WINDOW);
    for (const y of [8.8,11.8,14.8]) k.box(x, y, 26.77, 2.5, .23, .25, honey, METAL);
    for (const s of [-1,1]) k.box(x+s*.44, 11.8, 26.8, .1, 10.7, .12, brass, METAL);
    k.box(x, top-1.55, 26.1, 2.78, 3.1, 1.4, cream);
    k.box(x, top-.06, 26.12, 2.78, .24, 1.52, honey, METAL);
    for (const s of [-1,1]) {
      k.box(x+s*1.23, top/2, 26.95, .26, top, .74, cream);
      k.pipe([[x,17.3,26.96],[x+s*.95,top-.46,26.96]], .12,.055,5,honey,METAL);
    }
  }
  // Service doors and clerestory on the short rear elevation.
  k.box(0, 1.06, -35.09, 42, 2.12, .34, bronze);
  for (let i = -3; i <= 3; i++) {
    const x = i*5.86;
    k.box(x, 12.2, -35.11, 4.84, 7.15, .26, bronze);
    for (const dx of [-1.48,0,1.48]) {
      k.box(x+dx, 12.2, -35.27, 1.29, 6.58, .12, 0x586b6c, WINDOW);
    }
    k.box(x, 3.51, -35.28, 4.56, 7.02, .38, 0x6d594c, METAL);
    for (let j = 1; j <= 7; j++) k.box(x, j*.9, -35.5, 4.55, .08, .13, bronze);
    k.box(x, 7.65, -35.3, 5.18, .31, .83, honey, METAL);
  }
  marquee(k, 0, 27.95, 0, "FRONTÓN MÉXICO", 1.05);
  marquee(k, -23.4, 30.32, -PI/2, "FRONTÓN", .87);
  return assemble(THREE, frontonName, k);
}

function cross(k: Kit, x: number, y: number, z: number, h: number, color: number) {
  k.box(x, y+h*.5, z, h*.105, h, h*.1, color, METAL);
  k.box(x, y+h*.68, z, h*.67, h*.11, h*.115, color, METAL);
}

function bellTower(k: Kit, x: number) {
  // Diagonal belfry stages leave a sightline through each pair of arches.
  const z = 12, turn = PI/4;
  k.box(x, 7.45, z, 6.25, 14.9, 6.25, rose, STONE);
  k.box(x, 15, z, 7, .65, 7, sand, STONE);
  for (const s of [-1,1]) {
    k.box(x+s*2.65, 7.6, z+3.14, .58, 14.7, .5, sand, STONE);
    k.box(x+Math.sign(x)*3.13, 7.6, z+s*2.68, .54, 14.7, .58, sand, STONE);
    for (const y of [3.4,7.5,11.6]) {
      k.box(x+s*1.12, y, z+3.14, 1.7, 3.45, .15, 0x81574a, STONE);
      k.box(x+s*1.12, y, z+3.25, 1.28, 3.04, .16, 0xb58b73, STONE);
    }
  }
  for (const [base,h,w] of [[15.32,5.5,4.92],[21.32,4.35,4]]) {
    k.box(x, base+.08, z, w+.62, .6, w+.62, pale, STONE, turn);
    const end = base+h, r = w*.29;
    for (let j = 0; j < 4; j++) {
      const a = turn + j*PI/2;
      const { at, box } = frame(k, x+w*.5*sin(a), z+w*.5*cos(a), a);
      box(w*.395, base+h/2, -w*.105, w*.21, h, w*.21, rose, STONE);
      box(w*.395, base+h/2, .08, .45, h-.68, .3, sand, STONE);
      box(w*.395, end-r-.48, .08, .88, .28, .54, pale, STONE);
      const arch: Point[] = [];
      for (let i = 0; i <= 10; i++) arch.push(at(r*cos(i*PI/10), end-r-.48+r*sin(i*PI/10), -.18));
      k.pipe(arch, .32, .32, 6, sand, STONE);
      box(0, end-.43, -.05, .49, .62, .68, pale, STONE);
    }
    k.box(x, end-.1, z, w+.45, .51, w+.45, sand, STONE, turn);
    k.box(x, end+.26, z, w+.94, .23, w+.94, pale, STONE, turn);
    k.pipe([[x, end-1.94, z],[x,end,z]], .11,.11,6,iron,METAL);
    k.lathe(x,z,[[.84,end-2.94],[.86,end-2.79],[.54,end-2.42],[.39,end-1.81],[0,end-1.62]],12,brass,METAL);
    k.ball(x,end-3,z,.21,7,4,iron,METAL);
  }
  k.lathe(x,z,[[2.1,26],[2.1,26.5],[1.82,26.8],[1.57,27.9],[.85,28.8],[.38,29.16],[0,29.16]],12,rose,STONE);
  k.ball(x,29.34,z,.43,8,5,brass,METAL);
  cross(k,x,29.5,z,2.91,brass);
}

function templo(THREE: Three) {
  const k = new Kit(), volcanic = 0x8b5549;
  k.box(0, 6.8, -3.2, 11.5, 13.6, 34, volcanic, STONE);
  k.box(0, 6.2, -8, 24, 12.4, 8, rose, STONE);
  k.lathe(0,-19,[[5.6,0],[5.6,12.8],[5,14],[0,14]],12,volcanic,STONE);
  k.disc(0,11.26,-19.01,5.16,16,rose,STONE,-1);
  k.box(0, 13.56, -3.2, 12.2, .55, 34.3, sand, STONE);
  k.box(0, 12.4, -8, 24.6, .56, 8.55, pale, STONE);
  k.pipe([[0,11.26,-19],[0,11.26,13.6]], 5.16,5.16,16,0xad7760,STONE);
  for (const side of [-1,1]) {
    bellTower(k, side*9);
    const wall = frame(k, side*5.75, 0, side*PI/2);
    for (const z of [-18,-13,-3,1,5,9]) {
      wall.box(-side*z, 6.65, .26, 1.03, 13.3, .98, sand, STONE);
      wall.box(-side*z, 3.4, .76, 1.36, 6.8, .68, rose, STONE);
      wall.box(-side*(z+1.94), 10, .03, 1.52, 3.23, .18, 0x544843, WINDOW);
    }
  }
  // Octagonal drum, diamond tile courses, raised ribs and a glazed lantern.
  k.lathe(0,-8,[[6.38,12],[6.38,18.6],[6.68,18.6],[6.68,19],[0,19]],8,sand,STONE,PI/8);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, s = sin(a), c = cos(a);
    const { box } = frame(k,5.92*s,-8+5.92*c,a);
    box(0,16.85,0,1.76,2.96,.24,volcanic,STONE);
    box(0,16.85,.13,1.27,2.51,.16,0x9e774c,WINDOW);
    box(0,16.85,.23,.11,2.55,.15,brass,METAL);
    const rib: Point[] = [];
    for (let j = 0; j <= 8; j++) {
      const t = j*PI/18, r = 6.24*cos(t);
      rib.push([r*s,19+6.4*sin(t),-8+r*c]);
    }
    k.pipe(rib,.16,.1,6,pale,STONE);
  }
  const cap: [number,number][] = [];
  for (let j = 0; j <= 8; j++) cap.push([6.24*cos(j*PI/18),19+6.4*sin(j*PI/18)]);
  k.lathe(0,-8,cap,32,0xe4ac37,TILE);
  k.lathe(0,-8,[[1.47,25.23],[1.47,25.6],[1.12,25.78],[1.12,27.65]],8,sand,STONE);
  k.lathe(0,-8,[[1.43,27.64],[1.43,27.95],[.94,28.82],[.3,29.31],[0,29.31]],8,brass,METAL);
  for (let i = 0; i < 8; i++) {
    const a = (i+.5)*PI/4;
    k.box(1.06*sin(a),26.73,-8+1.06*cos(a),.53,1.46,.12,0xc88442,WINDOW,a);
  }
  cross(k,0,29.28,-8,2.38,brass);

  // Deep stone portal with paired shafts, broken pediment and a rose window.
  k.box(0, .075, 17.9, 25, .15, 7.2, 0xb9a99a);
  for (let i = 0; i < 3; i++) k.box(0,.21+i*.14,15.64,11.4-i*.57,.14,5.8-i*.97,sand);
  k.box(0,8.7,13.96,11.73,17.4,1.48,rose,STONE);
  k.box(0,5.3,14.78,9.8,9.64,.38,sand,STONE);
  k.disc(0,5.45,15.03,2.4,24,0x43281e,0);
  k.box(0,3,15.04,4.8,4.91,.17,0x482a20);
  for (let i = -4; i <= 4; i++) k.box(i*.51,3.12,15.17,.45,4.57,.11,0x683d29);
  for (let i = 0; i <= 16; i++) {
    const a = i*PI/16;
    k.pipe([[2.38*cos(a),5.45+2.38*sin(a),15.2],[2.94*cos(a),5.45+2.94*sin(a),15.2]],
      .23, .29, 6, i%2 ? pale : sand, STONE);
  }
  for (const y of [9.15,9.78,16.98]) k.box(0,y,15.1,11.46,.39,1.73,pale,STONE);
  for (const side of [-1,1]) {
    for (const x of [side*3.52,side*4.78]) {
      k.lathe(x,15.39,[[.68,.56],[.68,1.62],[.48,1.98],[.38,8.23],[.67,8.4],[.67,9]],8,rose,STONE);
      k.lathe(x*.87,15.04,[[.54,9.94],[.35,10.56],[.29,16.25],[.58,16.7]],8,sand,STONE);
    }
    k.pipe([[5.6*side,17.24,15],[3.9*side,17.48,15],[2.43*side,19.11,15],[1.12*side,19.51,15]],
      .33,.41,7,sand,STONE);
    for (const x of [3.8,9]) {
      k.lathe(side*x,18.87,[[.36,.15],[.36,.35],[0,.35]],8,iron,METAL);
      k.lathe(side*x,18.87,[[.29,.36],[0,.36]],8,opal,LIGHT);
    }
  }
  for (const [r,z,color,cat] of [[2.28,14.81,pale,STONE],[1.89,14.88,volcanic,STONE],[1.62,14.93,0xa17443,WINDOW]]) {
    k.disc(0,13.2,z,r,24,color,cat);
  }
  for (let i = 0; i < 12; i++) {
    const a = i*TAU/12;
    k.pipe([[0,13.2,15],[1.64*sin(a),13.2+1.64*cos(a),15]],.08,.06,5,iron,METAL);
  }
  k.disc(0,13.2,15.1,.46,12,opal,LIGHT);
  k.box(0,18.31,14.24,2.6,2.94,1.87,sand,STONE);
  cross(k,0,19.71,14.24,2.66,brass);
  // Corner shrine overlooking the intersection.
  k.box(10.79,1.58,20.1,2.17,2.87,1.42,rose,STONE);
  k.box(10.79,3.11,20.1,2.48,.31,1.78,pale,STONE);
  k.disc(10.79,1.77,20.86,.87,16,basalt,STONE);
  cross(k,10.79,1.04,20.97,1.46,brass);
  cross(k,10.79,3.26,20.1,1.92,basalt);
  return assemble(THREE, temploName, k);
}

function tree(k: Kit, x: number, z: number, seed: number) {
  const h = 4.35 + .56*sin(seed*3.8), bark = 0x624b37;
  const fork: Point = [x+.24*sin(seed),h*.62,z+.18*cos(seed)];
  k.pipe([[x,0,z],fork,[x,h+.47,z]],.32,.13,7,bark);
  for (let j = 0; j < 4; j++) {
    const a = seed + j*2.4, r = 1.28 + .41*cos(a*3);
    const end: Point = [x+r*sin(a),h+.57*sin(a*2),z+r*cos(a)];
    k.pipe([fork,end],.15,.075,5,bark);
    k.ball(...end,1.84+.23*cos(a),6,4,[0x395d3b,0x54773e,0x477441,0x668a49][j],0,.81);
  }
  k.ball(x,h+1.42,z,2.14,7,4,seed%2 ? 0x62864a : 0x789650,0,.84);
}

function globe(k: Kit, x: number, z: number) {
  k.lathe(x,z,[[.24,.12],[.24,.39],[.14,.62],[.077,1],[.067,3.25],[.22,3.42]],8,iron,METAL);
  k.ball(x,3.69,z,.34,8,5,opal,LIGHT);
  k.lathe(x,z,[[.13,4],[.09,4.11],[0,4.2]],7,brass,METAL);
}

function bench(k: Kit, x: number, z: number, yaw: number) {
  const { at, box } = frame(k,x,z,yaw);
  for (const side of [-1,1]) {
    const u = side*.89;
    for (const s of [-1,1]) k.pipe([at(u,.12,s*.32),at(u,.59,s*.21)],.055,.041,5,iron,METAL);
    k.pipe([at(u,.6,.34),at(u,.6,-.25),at(u,1.32,-.43)],.051,.056,6,iron,METAL);
    k.pipe([at(u,.6,.24),at(u,.84,.33),at(u,.93,.22),at(u,.93,-.33)],.04,.04,6,iron,METAL);
  }
  for (let i = 0; i < 4; i++) {
    box(0,.65,i*.14-.18,2.16,.069,.12,i%2 ? 0x995637 : 0xaa6642);
    box(0,.82+i*.15,-.27-i*.038,2.16,.116,.068,i === 3 ? 0xaf693b : jade);
  }
}

// Palm in high relief, with a projecting thumb, staggered knuckles and brass cuff.
function hand(k: Kit) {
  const patina = 0x517565, edge = 0x74917a;
  k.pipe([[-.35,1.19,-.51],[-.14,2.89,-.45],[0,4.18,-.38]],.96,1.27,9,patina,METAL);
  k.ball(0,4.31,-.54,1.71,12,8,patina,METAL,1.07);
  k.box(-.28,1.86,-.45,2.26,.39,2.16,brass,METAL);
  for (const [x,dx,top,r] of [[-1.09,-.36,8.16,.39],[-.34,-.11,8.78,.42],[.46,.2,8.43,.39],[1.16,.48,7.55,.34]]) {
    const tip: Point = [x+dx,top,-.59];
    k.pipe([[x,4.9,-.34],[x,5.69,-.28],[x+dx*.59,top-1.12,-.41],tip],r+.06,r,8,patina,METAL);
    k.ball(...tip,r,8,5,edge,METAL);
    k.pipe([[x,5.35,.1],[x+dx*.59,top-1.12,-.03],[x+dx,top,-.29]],.065,.036,5,edge,METAL);
  }
  k.pipe([[-.67,3.55,.25],[-1.45,4.04,.19],[-2.02,4.91,-.03],[-2.62,5.54,-.26]],.69,.36,9,patina,METAL);
  k.ball(-2.62,5.54,-.26,.36,8,5,edge,METAL);
  k.pipe([[-1.43,4.64,.42],[-.63,4.37,1.02],[-.14,3.71,1.04],[-.21,3.19,.76]],.088,.045,6,edge,METAL);
  k.pipe([[-.89,4.96,.72],[.21,4.71,1.13],[1.37,5.16,.17]],.072,.054,6,edge,METAL);
}

function parque(THREE: Three) {
  const k = new Kit();
  k.box(0,.06,0,15.6,.12,18,0x527043);
  k.box(0,.14,2.88,9.6,.08,12.2,0xc9b392);
  for (let i = -5; i <= 5; i++) k.box(0,.187,3+i*1.12,9.6,.018,.037,0x887e72);
  for (const side of [-1,1]) {
    k.box(4.79*side,.2,2.9,.26,.17,12.2,sand);
    for (const z of [2.44,6.48]) bench(k,side*3.91,z,-side*PI/2);
    globe(k,side*4.56,4.52);
    for (let j = 0; j < 3; j++) tree(k, side*(6.5+.51*sin(j)), -5.6+6.35*j, j+side*3);
  }
  for (let j = 0; j < 4; j++) {
    k.box(0,.26+j*.2,-1.72,12.1-j*.55,.2,6.68-j*.58,j%2 ? sand : rose);
  }
  // The two wings sweep forward on a common radius, stepping down at the ends.
  for (let i = -9; i <= 9; i++) {
    const a = i*.083, h = 8.95 - .55*Math.max(0,Math.abs(i)-2);
    const { box } = frame(k,8.38*sin(a),5.44-8.38*cos(a),-a);
    box(0, (h+.96)/2, 0, .75, h-.96, 1.07, i%2 ? sand : 0xcdb08e, STONE);
    box(0, h+.12, 0, .78, .24, 1.24, pale, STONE);
    box(0, h-.21, .55, .68, .11, .13, brass, METAL);
    if (Math.abs(i) > 4) {
      box(0, (h+1.4)/2, .56, .19, h-2, .21, pale, STONE);
      box(0, 1.46, .58, .61, .57, .23, rose, STONE);
    }
  }
  k.box(0,5.34,-2.16,5.7,8.69,.77,basalt,STONE);
  k.box(0,9.77,-2.16,5.93,.23,.92,pale,STONE);
  k.disc(0,5.85,-1.74,2.65,32,0xa97940,METAL);
  for (let j = 0; j < 28; j++) {
    const a = j*TAU/28;
    k.pipe([[1.52*sin(a),5.85+1.52*cos(a),-1.69],[2.6*sin(a),5.85+2.6*cos(a),-1.69]],.04,.098,5,opal,METAL);
  }
  k.box(0,1.12,-.64,3.8,.34,2.37,rose,STONE);
  hand(k);
  for (const s of [-1,1]) {
    k.lathe(s*3.8,.54,[[.29,.56],[.29,.68],[0,.68]],8,iron,METAL);
    k.lathe(s*3.8,.54,[[.24,.69],[0,.69]],8,opal,LIGHT);
  }
  return assemble(THREE,parqueName,k);
}

function fountain(k: Kit) {
  const water = 0x52a7ad, foam = 0x98dce1;
  // Concentric catch basins with an octagonal pavilion above the upper pool.
  k.lathe(0,0,[[4.96,.18],[4.96,.36],[4.64,.36],[4.64,.57],[4.33,.57]],32,rose);
  k.lathe(0,0,[[4.33,.57],[4.33,1.04]],32,jade,AZULEJO);
  k.lathe(0,0,[[4.33,1.04],[4.43,1.09],[4.43,1.26],[3.97,1.26],[3.97,.73]],32,jade);
  k.lathe(0,0,[[4.46,1.19],[4.46,1.31],[3.94,1.31],[3.94,1.15]],32,pale);
  k.lathe(0,0,[[3.97,1.11],[0,1.11]],32,water,WATER);
  k.lathe(0,0,[[1.58,1.1],[1.47,1.67],[2.49,2.01]],24,sand);
  k.lathe(0,0,[[2.49,2.01],[2.49,2.19],[2.32,2.19],[2.32,2.01]],24,jade);
  k.lathe(0,0,[[2.32,2.13],[0,2.13]],24,water,WATER);
  k.lathe(0,0,[[1.57,2.12],[1.57,2.46],[0,2.46]],8,rose,0,PI/8);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, s = sin(a), c = cos(a);
    const jet: Point[] = [];
    for (let j = 0; j <= 6; j++) {
      const t = j/6, r = 2.27 + t*1.18;
      jet.push([r*s,2.13+3.4*t-4.42*t*t,r*c]);
    }
    k.pipe(jet,.083,.042,6,foam,WATER);
    k.ball(3.45*s,1.12,3.45*c,.23,7,3,foam,WATER,.38);
    const { at, box } = frame(k,1.22*s,1.22*c,a);
    box(.51,3.52,0,.33,2.26,.37,pale);
    box(.51,2.66,0,.45,.41,.47,rose);
    const arch: Point[] = [];
    for (let j = 0; j <= 8; j++) arch.push(at(.51*cos(j*PI/8),4.08+.54*sin(j*PI/8)));
    k.pipe(arch,.16,.16,6,sand);
    box(0,4.7,0,.97,.19,.35,jade);
  }
  k.lathe(0,0,[[0,4.71],[1.78,4.71],[1.78,4.91],[1.44,4.91]],8,pale,0,PI/8);
  k.lathe(0,0,[[1.44,4.91],[1.44,5.13],[1.15,5.13]],8,brass,METAL,PI/8);
  k.lathe(0,0,[[1.15,5.13],[.83,5.56],[.41,5.82],[0,5.82]],8,jade,0,PI/8);
  k.lathe(0,0,[[.94,2.45],[.59,2.82],[.59,3.54],[.77,3.78],[0,3.78]],8,basalt);
  k.ball(0,3.97,0,.39,10,6,opal,LIGHT);
  k.ball(0,5.94,0,.28,8,5,brass,METAL);
}

function plaza(THREE: Three) {
  const k = new Kit();
  k.lathe(0,0,[[16.4,0],[16.4,.2],[15.94,.2],[15.94,.15],[0,.15]],64,basalt);
  k.lathe(0,0,[[15.94,.17],[4.88,.17]],48,0xb9aa9a,COBBLE);
  for (const r of [5.3,8.3,14.85,15.7]) k.lathe(0,0,[[r,.19],[r-.19,.19]],48,sand);
  // Eight planted islands leave radial openings from the street to the water.
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, b = a+PI/8, x = sin(b), z = cos(b);
    globe(k,9*sin(a),9*cos(a));
    const { box, at } = frame(k,12*x,12*z,b);
    box(0,.28,0,6.06,.22,4.22,rose);
    box(0,.4,0,5.65,.08,3.83,0x527441);
    tree(k,12*x,12*z,i+1);
    for (let j = 0; j < 4; j++) {
      k.ball(...at((j-1.5)*1.27,.71,1.22),.88,5,3,j%2 ? 0x406b40 : 0x608348,0,.8);
    }
    if (i%2) bench(k,9.14*x,9.14*z,b+PI);
  }
  fountain(k);
  return assemble(THREE,plazaName,k);
}

export const landmarks = [
  { id: "fronton_mexico", replaces: "fronton_mexico", name: frontonName, district: "Tabacalera", lat: 19.4366, lon: -99.1536, radius: 46, build: fronton },
  { id: "templo_san_hipolito", replaces: "templo_san_hipolito", name: temploName, district: "Guerrero", lat: 19.4383, lon: -99.1476, radius: 30, build: templo },
  { id: "parque_espana_monumento", replaces: "parque_espana_monumento", name: parqueName, district: "Condesa", lat: 19.4150, lon: -99.1726, heading: -39.3*PI/180, radius: 14, build: parque },
  { id: "plaza_popocatepetl", footprint: [28, 28], name: plazaName, district: "Hipódromo", lat: 19.4148, lon: -99.1684, radius: 17, build: plaza },
] satisfies V2LandmarkSpec[];

export default landmarks;
