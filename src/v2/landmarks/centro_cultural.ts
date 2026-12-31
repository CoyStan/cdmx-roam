import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
type XY = [number, number];
const { PI, sin, cos } = Math;
const sides = [-1, 1];
const METAL = 1, NEON = 2, WARM = 3, PLAZA = 4, BOOKS = 5, STONE = 6, TEZONTLE = 7;
const brass = 0xcb8c3c, basalt = 0x524744, bone = 0xedd6af, amber = 0xffcb70;
const steel = 0x435764, silver = 0xa7bdbe, terra = 0xb74629;

// Flat facets share the indexed Kit mesh and its packed colour and surface data.
class Model extends Kit {
  face(hex: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(x,y,z), start = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(x*scale,y*scale,z*scale);
      this.tone.push(hex >> 16, (hex >> 8) & 255, hex & 255, surface);
    }
    this.idx.push(start,start+1,start+2);
    if (d) this.idx.push(start,start+2,start+3);
  }
}

function finish(THREE: Three, name: string, k: Model) {
  const group = new THREE.Group();
  group.name = name;
  const material = dress(new THREE.MeshStandardMaterial(), "centro-cultural", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal;
      flat varying float vKind;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vKind = floor(tone.a * 255. + .5);
        vLocal = position;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal;
      flat varying float vKind;
      float tileSeed(vec2 cell) {
        vec3 p = fract(cell.xyx * vec3(.1031,.1030,.0973));
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float y = vLocal.y;
        if (vKind == ${NEON}.) {
          glow = paint * 3.4;
        } else if (vKind == ${WARM}.) {
          glow = paint * vec3(1.65,1.12,.66);
        } else if (vKind == ${PLAZA}.) {
          vec2 d = vec2(mod(vLocal.x + 4.,8.) - 4., vLocal.z - 39.);
          float wash = exp(-dot(d,d) * .047) * (1. - smoothstep(24.,33.,abs(vLocal.x)));
          glow = vec3(1.,.48,.15) * (.08 + .93 * wash) * smoothstep(24.,33.,vLocal.z);
        } else if (vKind == ${BOOKS}.) {
          // Rows of books with varied spine widths and headroom under each shelf.
          float u = (vLocal.z + vLocal.x) * 6.;
          vec2 cell = vec2(floor(u),floor(y * 2.));
          float seed = tileSeed(cell);
          float row = fract(y * 2.);
          float spine = smoothstep(.01,.11,fract(u)) * step(row,.65 + .26 * seed);
          float fade = smoothstep(.35,1.5,fwidth(u));
          vec3 cover = mix(vec3(.08,.21,.21),paint,seed);
          paint = mix(mix(vec3(.08,.046,.025),cover,spine),paint * .57,fade);
          glow = vec3(1.,.51,.16) * mix(.23 + .65 * seed + .44 * step(.91,row),.6,fade);
        } else if (vKind == ${STONE}. || vKind == ${TEZONTLE}.) {
          if (vKind == ${TEZONTLE}.) {
            vec2 p = vec2((vLocal.x + vLocal.z) * 1.34, y * 2.9);
            p.x += .5 * mod(floor(p.y),2.);
            vec2 edge = abs(fract(p) - .5);
            float mortar = smoothstep(.43,.5,max(edge.x,edge.y));
            float fade = smoothstep(.3,1.,fwidth(y * 2.9));
            paint *= mix(.74 + .46 * tileSeed(floor(p)) + mortar * .48,1.,fade);
          }
          glow = paint * vec3(1.,.57,.24) * (.18 + .92 * exp(-.17*y));
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = vKind == ${METAL}. ? .29 : .83;`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = vKind == ${METAL}. ? .57 : 0.;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const mesh = new THREE.Mesh(k.geometry(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

const pink = 0xff188a, gold = 0xffc326, ink = 0x211930;
const arenaName = "Arena México";

// Tube paths in a 4 by 6 grid. Each glyph follows the tangent of the marquee.
const letters: Record<string, XY[][]> = {
  A: [[[0,0],[1.65,6],[2.35,6],[4,0]],[[.8,2.1],[3.2,2.1]]],
  R: [[[0,0],[0,6],[3,6],[4,5],[4,3.8],[3,2.9],[0,2.9]],[[2,2.9],[4,0]]],
  E: [[[4,6],[0,6],[0,0],[4,0]],[[0,3],[3.4,3]]],
  N: [[[0,0],[0,6],[4,0],[4,6]]],
  M: [[[0,0],[0,6],[2,2.6],[4,6],[4,0]]],
  X: [[[0,0],[4,6]],[[0,6],[4,0]]],
  I: [[[.6,0],[3.4,0]],[[2,0],[2,6]],[[.6,6],[3.4,6]]],
  C: [[[4,5],[3,6],[1,6],[0,5],[0,1],[1,0],[3,0],[4,1]]],
  O: [[[3,0],[1,0],[0,1],[0,5],[1,6],[3,6],[4,5],[4,1],[3,0]]],
};
letters.É = [...letters.E, [[1.6,7],[2.9,7.85]]];

function marquee(k: Model) {
  const front = (x: number) => 43 - .009*x*x;
  const edge = (x: number, y: number): Point => [x,y,front(x)];
  for (let x = -32; x < 32; x += 2) {
    const b = x + 2;
    k.face(0xe5daca,0,edge(x,12.6),edge(b,12.6),[b,12.6,31],[x,12.6,31]);
    k.face(0xe9a36b,WARM,[x,6.2,31],[b,6.2,31],edge(b,6.2),edge(x,6.2));
    for (const [lo,hi,color,kind] of [
      [6.2,6.48,gold,NEON],[6.48,6.8,ink,0],[6.8,7.06,pink,NEON],
      [7.06,12,ink,0],[12,12.35,pink,NEON],[12.35,12.6,gold,NEON],
    ]) k.face(color,kind,edge(x,lo),edge(b,lo),edge(b,hi),edge(x,hi));
    k.ball(x+1,6.03,front(x+1)-.55,.21,6,4,amber,NEON);
  }
  for (const s of sides) {
    const x = s*32;
    if (s > 0) k.face(ink,0,[x,6.2,31],[x,12.6,31],edge(x,12.6),edge(x,6.2));
    else k.face(ink,0,edge(x,6.2),edge(x,12.6),[x,12.6,31],[x,6.2,31]);
  }
  k.face(ink,0,[32,6.2,31],[-32,6.2,31],[-32,12.6,31],[32,12.6,31]);
  for (const [i,letter] of [..."ARENA MÉXICO"].entries()) {
    if (letter === " ") continue;
    const mid = (i-5.5)*3.9;
    for (const stroke of letters[letter]) {
      const points = stroke.map(([u,v]): Point => {
        const x = mid + (u-2)*.66;
        return [x,7.52+v*.54,front(mid)-.018*mid*(x-mid)+.32];
      });
      k.pipe(points,.21,.21,8,i < 5 ? gold : 0xff459f,NEON);
      for (const p of [points[0], points[points.length-1]]) k.ball(...p,.21,6,4,i < 5 ? gold : 0xff459f,NEON);
    }
  }
}

// Paired luchador masks above the box offices, with contrasting brows and laces.
function mask(k: Model, side: number) {
  const x = side*27, color = side > 0 ? 0x167aba : 0xe71e4c;
  const point = (u: number, v: number, depth: number): Point => [x+u,17+v,32.2+depth];
  const outline: XY[] = [[0,-4],[2.4,-2.7],[3.2,1.4],[2.2,3.5],[0,4],[-2.2,3.5],[-3.2,1.4],[-2.4,-2.7]];
  for (let i = 0; i < outline.length; i++) {
    k.face(color,STONE,point(0,0,.64),point(...outline[i],0),point(...outline[(i+1)%8],0));
  }
  for (const s of sides) {
    k.pipe([point(s*.16,.14,.78),point(s*2.5,1.5,.47),point(s*1.9,-.5,.55),point(s*.3,-.7,.76)],.23,.18,6,gold,NEON);
    k.pipe([point(s*.65,.03,.79),point(s*1.85,.46,.7)],.19,.27,6,ink);
    k.pipe([point(s*.18,2.4,.47),point(s*1.4,3.35,.21)],.19,.04,5,bone);
  }
  k.box(x,15,32.86,2.1,.55,.19,ink);
  k.box(x,14.56,32.86,2.4,.16,.2,gold,NEON);
}

function arena(THREE: Three) {
  const k = new Model(), concrete = 0xc6bcaf;
  k.box(0,.12,0,95,.24,94,0xb29c8b,PLAZA);
  k.box(0,8,-5,80,15.6,70,0x857473,STONE);
  k.box(0,18,-5,74,5,67,concrete,STONE);
  // Shallow vaulted roof with rolled seams above the stepped concrete bowl.
  const roof = (x: number, z: number): Point => [x,30-9.5*(x/37)**2,z];
  for (let i = 0; i < 24; i++) {
    const x = 37*(i/12-1), b = 37*((i+1)/12-1);
    k.face(0x92999b,METAL,roof(x,28.5),roof(b,28.5),roof(b,-38.5),roof(x,-38.5));
    k.pipe([roof(x,28.5),roof(x,-38.5)],.14,.14,5,silver,METAL);
    for (const s of sides) {
      const z = s > 0 ? 28.5 : -38.5;
      const a = x*s, c = b*s;
      k.face(concrete,STONE,[a,20,z],[c,20,z],roof(c,z),roof(a,z));
    }
  }
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const x = s*(38-i*3), h = 13+i*3;
      k.box(x,h/2,30,3,h,4,concrete,STONE);
      k.box(x,h,30,3.15,.4,4.4,0x9a2a40);
      k.box(x+s, h/2,32.14,.24,h,.22,i%2 ? pink : gold,NEON);
    }
    for (let i = -5; i <= 5; i++) {
      const z = -5+i*6;
      k.box(s*40,8,z,1.4,15.8,1.4,concrete,STONE);
      k.box(s*40.1,12,z+2.95,.35,3.1,4.4,ink);
      k.box(s*40.3,10.5,z+2.95,.32,.18,4.5,amber,NEON);
    }
    k.box(s*27,14.4,30.7,7.6,14.8,2.8,ink);
    mask(k,s);
    k.box(s*29,2.8,32,8,5.6,3.5,0xa62644,STONE);
    for (let j = -1; j <= 1; j++) k.box(s*29+j*2.4,2.9,33.8,2,1.9,.18,0xfab565,WARM);
  }
  k.box(0,14,30.4,46,12,2.8,0x8f203f,STONE);
  for (let x = -22; x <= 22; x += 2) k.box(x,16.3,31.8,.64,7.6,1.24,concrete,STONE);
  k.box(0,3.2,30.6,48,6,1,0xe69752,WARM);
  for (let x = -24; x <= 24; x += 2) {
    k.box(x,3.2,31.3,.22,6,.44,ink,METAL);
    if (x%8) continue;
    k.box(x,3.2,33,.85,6,1.1,concrete,STONE);
    k.box(x,6,36,1.65,.3,.9,amber,NEON);
    k.box(x,.52,45,.53,.6,.53,basalt);
    k.box(x,.9,45,.45,.16,.45,amber,NEON);
  }
  marquee(k);
  return finish(THREE,arenaName,k);
}

const libraryName = "Biblioteca Vasconcelos";

function garden(k: Model, side: number) {
  const x = side*24;
  k.box(x,.35,22,11,.4,114,0x496642);
  for (let i = 0; i < 14; i++) {
    const z = -30+i*8, tx = x+2*sin(i*3.7+side), h = 4 + 1.6*cos(i*5+side);
    k.pipe([[tx,.5,z],[tx+.35,h,z]],.32,.17,6,0x69503e);
    k.ball(tx+.35,h+1.35,z,2.55,6,4,i%2 ? 0x38734d : 0x548348,0,1.26);
    k.ball(tx-1.25,h+.45,z+.8,1.9,5,3,0x719548);
    k.ball(tx+1.6,.93,z-2,1.85,5,3,0x729442,0,.62);
    // Folded leaves along the inner edge of each bed.
    for (let j = 0; j < 9; j++) {
      const a = j*2*PI/9+i, r = j%2 ? 1.35 : 1.96;
      const leaf = (u: number, v: number, y: number): Point =>
        [side*20.5+u*sin(a)+v*cos(a),y,z+3.5+u*cos(a)-v*sin(a)];
      const tip = leaf(r,0,3.6-r), root = leaf(0,0,.5);
      k.face(0x448474,0,root,leaf(.68,-.39,1.26),tip);
      k.face(0x76a361,0,root,tip,leaf(.68,.39,1.26));
    }
    k.box(side*17.8,.82,z,.34,1.3,.34,steel,METAL);
    k.box(side*17.8,1.55,z,.35,.24,.35,amber,NEON);
  }
}

function library(THREE: Three) {
  const k = new Model(), glass = new Model();
  // The northern world edge is 44 m from the anchor. Carry the nave south.
  const back = -32, front = 76, center = (back+front)/2;
  k.box(0,.1,center,61,.2,118,0xadad9d);
  k.box(0,2.3,center,13,4.3,92,0x384e55,METAL);
  k.box(0,4.8,center,24,.8,108,0xb5b4a7);
  k.box(0,24.4,center,37,.8,110,steel,METAL);
  k.box(0,25.1,center,8,.75,107,0x719ca3,METAL);
  for (const s of sides) {
    garden(k,s);
    const z = s > 0 ? front : back;
    glass.face(0,0,[-12*s,5,z],[12*s,5,z],[18*s,24,z],[-18*s,24,z]);
    glass.face(0,0,[12*s,5,z],[12*s,5,center-s*54],[18*s,24,center-s*54],[18*s,24,z]);
    for (let j = -4; j <= 4; j++) {
      k.pipe([[j*2.4,5,z],[j*3.6,24,z]],.115,.115,5,silver,METAL);
    }
    for (let j = 0; j <= 5; j++) {
      const x = 12+j*1.2, y = 5+j*3.8;
      k.box(s*x,y,center,.42,.26,108,silver,METAL);
      k.box(0,y,z,x*2,.26,.38,silver,METAL);
    }
    k.box(0,4.22,z,12,.26,7,silver,METAL);
    k.box(0,4.04,z+s*3.45,12,.13,.15,amber,NEON);
    k.box(0,2.26,z-8*s,12.7,4,.32,0xc19b6a,WARM);

    for (let i = 0; i < 12; i++) {
      const mid = back+4.5+9*i;
      for (const edge of [-3.75,3.75]) {
        k.box(s*9.8,14.6,mid+edge,.16,18.8,.16,steel,METAL);
      }
      for (let level = 0; level < 5; level++) {
        const x = s*(8.4+level*.82+(i%2)*.72), y = 6.5+level*3.5;
        // Alternating suspended galleries, with exposed end panels and task lights.
        k.box(x,y,mid,5.8,.28,8.1,steel,METAL);
        k.box(x,y+1.42,mid,4.5,2.5,7.35,(i+level)%2 ? 0xe7a953 : 0xba7250,BOOKS);
        k.box(x,y+2.8,mid,4.9,.22,7.7,silver,METAL);
        k.box(x+s*2.64,y+.2,mid,.13,.12,7.84,0xffdb91,NEON);
      }
      if (s > 0 && i%3 === 1) k.box(0,13.5,mid,16,.29,2.8,silver,METAL);
    }
  }
  for (let i = 0; i <= 12; i++) {
    const z = back+i*9;
    k.box(0,24.95,z,37.2,.38,.52,silver,METAL);
    k.box(0,25.56,z,8.2,.27,.45,silver,METAL);
    for (const s of sides) {
      k.pipe([[12*s,5,z],[18*s,24,z]],.43,.43,6,0xb5b9b2);
      if (i === 12) continue;
      k.pipe([[12*s,5,z+4.5],[18*s,24,z+4.5]],.1,.1,5,silver,METAL);
      if (i%2 === 0) {
        k.pipe([[s*8,.2,z+4.5],[s*11.3,4.68,z+1]],.72,.48,6,0x989e95);
        k.pipe([[s*8,.2,z+4.5],[s*11.3,4.68,z+8]],.72,.48,6,0x989e95);
      }
    }
  }
  const model = finish(THREE,libraryName,k);
  // Front faces only, so the far wall never blends over the illuminated stacks.
  const pane = new THREE.Mesh(glass.geometry(),dress(new THREE.MeshStandardMaterial({
    color: 0x77b7c0, roughness: .15, metalness: .26, transparent: true, opacity: .36, depthWrite: false,
  })));
  pane.name = "Muro cortina";
  model.group.add(pane);
  return model;
}

// Local X follows the gallery. Positive Z faces the visitor. The underside
// and reverse face of each arch stay visible through the open colonnade.
function gallery(k: Model, x: number, z: number, angle: number) {
  const c = cos(angle), s = sin(angle);
  const at = (u: number, y: number, v: number): Point => [x+u*c+v*s,y,z-u*s+v*c];
  function box(u: number, y: number, v: number, w: number, h: number, d: number, color: number, kind = STONE) {
    k.box(...at(u,y,v),w,h,d,color,kind,angle);
  }
  function arch(u: number, spring: number, r: number, trim: number, depth: number, color: number, kind = STONE, steps = 10) {
    const p = (i: number, radius: number, face: number): Point =>
      at(u-radius*cos(PI*i/steps),spring+radius*sin(PI*i/steps),face*depth/2);
    for (let i = 0; i < steps; i++) {
      const a = p(i,r,1), b = p(i+1,r,1), e = p(i,r+trim,1), f = p(i+1,r+trim,1);
      const A = p(i,r,-1), B = p(i+1,r,-1), E = p(i,r+trim,-1), F = p(i+1,r+trim,-1);
      k.face(color,kind,a,b,f,e);
      k.face(color,kind,B,A,E,F);
      k.face(color,kind,A,B,b,a);
      k.face(color,kind,e,f,F,E);
    }
  }
  // Each corner pier belongs to the gallery that starts there.
  function arcade(count: number, base: number, color: number) {
    for (let i = 0; i < count; i++) {
      const u = (i-count/2)*6;
      box(u,base+1.52,0,.84,3.04,.86,color);
      box(u,base+.27,0,1.14,.54,1.12,basalt);
      box(u,base+2.94,0,1.18,.24,1.12,bone);
      arch(u+3,base+3.06,2.52,.48,.84,color,STONE,8);
      // Recess the spandrels slightly behind the projecting stone archivolt.
      for (const side of sides) {
        const p = (j: number, top = false): Point => at(u+3-side*3*cos(j*PI/8),
          base+(top ? 6.12 : 3.06+3*sin(j*PI/8)),side*.32);
        for (let j = 0; j < 8; j++) {
          k.face(color,STONE,p(j,false),p(j+1,false),p(j+1,true),p(j,true));
        }
      }
    }
    box(0,base+6.14,0,count*6+1,.38,1.25,bone);
  }
  return { at, box, arch, arcade };
}

const papel = [0xed2979,0x089d9b,0xffb721,0x9455c8,0xf15428,0x70b743,0x278cc7];
function garland(k: Model, z: number, y: number, width: number, count: number, seed: number) {
  const cord = (i: number): Point => {
    const t = i/count-.5;
    return [width*t,y-1.28+5.12*t*t,z+.4*sin(t*5+seed)];
  };
  const line: Point[] = [];
  for (let i = 0; i <= count; i++) line.push(cord(i));
  k.pipe(line,.035,.035,4,0x493939);
  for (const end of [line[0],line[count]]) {
    const [x,,w] = end;
    k.pipe([[x,6.39,z === 26 ? 24.6 : w],end],.072,.072,5,basalt,METAL);
  }
  for (let i = 0; i < count; i++) {
    const color = papel[(i+seed)%papel.length];
    const p = (u: number, v: number): Point => {
      const [x,h,w] = cord(i+.5+u*.43);
      return [x,h-v*1.35,w+v*(.3+.25*sin(i+seed))];
    };
    // Diamond cutouts and three scallops along the hem.
    const outer = [p(-1,0),p(1,0),p(1,.84),p(-1,.84)];
    const hole = [p(0,.13),p(.53,.42),p(0,.72),p(-.53,.42)];
    function paper(a: Point, b: Point, c: Point) {
      k.face(color,STONE,a,b,c);
      k.face(color,STONE,c,b,a);
    }
    for (let j = 0; j < 4; j++) {
      const next = (j+1)%4;
      paper(outer[j],outer[next],hole[j]);
      paper(outer[next],hole[next],hole[j]);
    }
    for (let j = 0; j < 3; j++) {
      const u = -1+j*2/3;
      paper(p(u,.84),p(u+1/3,1.04),p(u+2/3,.84));
    }
    if (i%2 === 0) k.ball(...cord(i),.105,5,3,amber,NEON);
  }
}

const marketName = "Mercado de Artesanías La Ciudadela";
function market(THREE: Three) {
  const k = new Model(), ochre = 0xd49744, adobe = 0xb35b31;
  k.box(0,.12,0,61,.24,54,0xd19e71);
  // Leave a passage through the front wing to the courtyard.
  for (const s of sides) {
    k.box(s*16.5,3.24,20,24,6,9,ochre,STONE);
    k.box(s*16.5,6.42,20,24.5,.48,10,terra,STONE);
    k.box(s*23.25,3.24,-3,10.5,6,37,ochre,STONE);
    k.box(s*23.25,6.39,-3,11,.53,37,terra,STONE);
    for (let i = 0; i < 4; i++) {
      const x = s*(7.5+i*6);
      k.box(x,2.45,24.58,3.7,4.4,.21,0x693726);
      k.box(x,2.75,24.72,3.18,3.24,.16,0xdc8c3c,WARM);
      k.box(x,4.5,25.48,4.4,.22,2.1,papel[(i+3)%7],STONE,0,.32);
      k.box(x,1.08,25,4,.42,1.2,adobe,STONE);
      for (let j = -1; j <= 1; j++) k.box(x+j*.83,2.86,24.86,.1,3.4,.14,basalt,METAL);
    }
  }
  k.box(0,3.24,-20,36,6,9,ochre,STONE);
  k.box(0,6.42,-20,36,.48,10,terra,STONE);
  for (let i = 0; i < 4; i++) {
    const angle = i*PI/2;
    const g = gallery(k,-12*sin(angle),-12*cos(angle),angle);
    g.arcade(4,.24,ochre);
    g.box(0,6.66,-2.85,i%2 ? 23 : 35.8,.28,6.9,terra);
    g.box(0,6.87,.44,24.5,.18,.55,adobe);
    for (let j = 0; j < 4; j++) {
      if (i === 2 && (j === 1 || j === 2)) continue;
      const u = j*6-9;
      g.box(u,2.41,-3.6,5.17,4.31,.44,0x683328);
      g.box(u,1,-2.35,4.48,1.42,1.2,adobe);
      g.box(u,1.76,-2.35,4.69,.17,1.32,bone);
      for (let l = 0; l < 5; l++) {
        const color = papel[(l+j+2*i)%7];
        g.box(u+l*.87-1.74,3.18,-3.31,.81,2.4,.17,color);
        g.box(u+l*.87-1.74,2.55,-3.2,.81,.17,.1,bone);
      }
      k.ball(...g.at(u,4.5,-1.2),.29,6,4,amber,NEON);
    }
  }
  const gate = gallery(k,0,24.85,0);
  for (const s of sides) {
    gate.box(s*4.69,2.22,0,1.42,4,1.8,adobe);
    gate.box(s*4.69,4.17,0,1.75,.4,2,bone);
    gate.box(s*4.69,2.12,1,.21,3.79,.18,amber,NEON);
    gate.box(s*5.4,5.79,0,1,3.4,1.54,ochre);
    k.ball(s*5.4,7.8,24.85,.47,8,5,bone,STONE);
  }
  gate.arch(0,4.36,4,1.45,1.6,adobe,STONE,20);
  gate.arch(0,4.36,3.97,.18,1.87,amber,NEON,20);
  gate.arch(0,4.36,5.19,.28,1.82,bone,STONE,20);
  for (let i = 0; i < 19; i++) {
    const a = PI*(i+.5)/19, x = 4.68*cos(a), y = 4.36+4.68*sin(a);
    k.disc(x,y,25.71,.34,4,papel[i%7],STONE);
    k.disc(x,y,25.74,.12,6,amber,NEON);
  }
  for (const z of [-9,-3,3,9]) garland(k,z,7.12,24,13,z+10);
  garland(k,26,7.36,54,28,3);
  return finish(THREE,marketName,k);
}

const museumName = "Museo Franz Mayer";
const cantera = 0xcba78a, tezontle = 0x813f38;

function portico(k: Model, x: number, z: number) {
  const g = gallery(k,x,z,0);
  g.box(0,3.46,0,5.2,6.66,.26,0x392926);
  g.box(0,3.46,.22,.15,6.66,.18,brass,METAL);
  for (const s of sides) {
    const u = s*3.04;
    g.box(u,2.19,.25,1,4.1,1,cantera);
    g.box(u,4.16,.25,1.34,.32,1.37,bone);
    g.box(s*1.25,2.5,.18,1.84,3.73,.14,0x72422b);
    g.box(s*1.25,4.96,.25,1.83,.76,.16,0xe4ae67,WARM);
    const px = x+4.35*s;
    k.lathe(px,z+.45,[[.86,.23],[.86,1.13],[.61,1.38],[.47,6.83],[.73,7.08],[.73,7.49]],10,cantera,STONE);
    g.box(s*4.35,7.58,.44,1.7,.23,1.65,bone);
    g.box(s*4.35,8.55,.34,1.04,1.4,1.05,cantera);
    k.ball(px,9.48,z+.34,.49,8,5,bone,STONE);
    g.box(s*3.04,3.46,1,.49,.82,.52,amber,NEON);
    g.box(s*3.04,3.95,1,.68,.17,.73,basalt,METAL);
  }
  g.arch(0,4.29,2.55,1.04,1.26,cantera);
  g.arch(0,4.29,2.57,.19,1.49,bone);
  g.box(0,7.41,.69,.77,1.52,.67,bone);
  g.box(0,7.92,.39,11.24,.54,1.76,cantera);
  // Scrolled broken pediment framing the carved roundel.
  for (const s of sides) {
    const scroll: Point[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = i*PI/10, r = 1.55-.074*i;
      scroll.push(g.at(s*(2.19+r*cos(a)),9.38+r*sin(a),.84));
    }
    k.pipe(scroll,.31,.18,7,bone,STONE);
    k.pipe([g.at(4.7*s,8.16,.72),scroll[0]],.29,.31,7,bone,STONE);
  }
  k.disc(x,9.65,z+.78,1.53,16,cantera,STONE);
  k.disc(x,9.65,z+.83,1.15,16,0x384b49,METAL);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4;
    k.pipe([g.at(0,9.65,.9),g.at(sin(a),9.65+cos(a),.9)],.09,.05,5,brass,METAL);
  }

  // Terracotta espadaña with two open bell bays, hanging bronze and clappers.
  g.box(0,12.38,0,12,.52,2.34,cantera);
  g.box(0,13.35,0,10.75,1.55,1.8,terra);
  g.box(0,14.18,0,11.1,.35,2.01,bone);
  for (const u of [-4,0,4]) {
    g.box(u,15.86,0,1.12,3.1,1.45,terra);
    g.box(u,17.33,0,1.48,.34,1.72,cantera);
  }
  for (const s of sides) {
    const u = s*2;
    g.arch(u,17.5,1.43,.57,1.35,terra);
    g.arch(u,17.5,1.4,.17,1.56,bone);
    g.box(u,17.93,0,.17,1.81,.2,basalt,METAL);
    k.lathe(x+u,z,[[.93,15.56],[.99,15.74],[.75,15.95],[.58,16.93],[.32,17.18],[0,17.22]],12,brass,METAL);
    k.ball(x+u,15.52,z,.23,7,4,basalt,METAL);
    g.box(4*s,18.4,0,1.07,2,1.32,terra);
    k.ball(x+s*4,19.85,z,.55,8,4,cantera,STONE);
  }
  g.box(0,19.54,0,8,.35,1.63,cantera);
  g.box(0,20.21,0,5.6,1.05,1.23,terra);
  g.arch(0,20.7,1.46,.66,1.2,terra);
  k.disc(x,20.7,z+.72,1.47,16,bone,STONE);
  k.disc(x,20.7,z+.76,1.08,12,terra,STONE);
  g.box(0,23.71,0,.29,2.66,.31,basalt,METAL);
  g.box(0,24.07,0,1.75,.28,.33,basalt,METAL);
}

function museum(THREE: Three) {
  const k = new Model();
  // The two wings project on either side of the neighbouring church.
  k.box(0,.1,-6,69,.2,38,cantera);
  for (const s of sides) {
    const x = s*26;
    k.box(x,6.11,0,17,11.84,49,tezontle,TEZONTLE);
    k.box(x,.45,0,17.34,.88,49.44,basalt);
    k.box(x,11.91,0,17.75,.53,49.65,cantera,STONE);
    k.box(x,12.28,0,17.98,.28,49.86,terra);
    k.box(0,6.1,-6+s*15,35,11.84,7,tezontle,TEZONTLE);
    k.box(0,12.1,-6+s*15,35.12,.59,7.5,cantera,STONE);
    const wall = gallery(k,s*34.5,0,s*PI/2);
    wall.box(0,6.17,0,49,.37,.71,cantera);
    for (let i = -4; i <= 4; i++) {
      const u = i*5.32;
      for (const y of [3.16,8.84]) {
        wall.box(u,y,.13,2.56,3.71,.48,cantera);
        wall.box(u,y,.42,1.96,3.12,.16,0x422e28);
        wall.box(u,y,.54,1.67,2.87,.14,i%3 ? 0xb37e48 : 0x635348,WARM);
        wall.box(u,y,.65,.15,2.91,.16,basalt,METAL);
        wall.box(u,y+1.79,.22,2.88,.28,.98,bone);
        wall.box(u,y-1.84,.27,2.91,.31,.91,cantera);
      }
    }
    for (const dx of [-7.22,7.22]) {
      k.box(x+dx,6.13,24.53,1.04,12.02,.91,cantera,STONE);
      k.lathe(x+dx,24.53,[[.69,12.41],[.69,12.96],[.3,13.4],[.16,14.3],[0,14.51]],8,bone,STONE);
    }
  }
  portico(k,26,24.58);
  const west = gallery(k,-26,24.52,0);
  for (const u of [-4.6,0,4.6]) {
    west.box(u,5.47,.15,3.56,8.34,.6,cantera);
    west.box(u,5.42,.51,2.68,7.44,.24,0x62463c,WARM);
    west.arch(u,9.43,1.32,.47,1.04,cantera);
    for (let i = -2; i <= 2; i++) west.box(u+i*.5,5.44,.73,.11,7.57,.14,basalt,METAL);
    west.box(u,5.42,.76,3.24,.28,.33,bone);
  }
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2;
    const g = gallery(k,-9*sin(a),-6-9*cos(a),a);
    g.arcade(3,.2,cantera);
    g.arcade(3,6.46,cantera);
    g.box(0,12.85,-1.32,i%2 ? 16.4 : 24.86,.32,4.22,terra);
    g.box(0,6.47,-1.32,i%2 ? 16.4 : 24.86,.24,4.22,cantera);
    if (i%2) {
      g.box(0,6.45,-6,23,.31,5.15,cantera);
      g.box(0,12.78,-6,23,.42,5.15,terra);
    }
    for (const u of [-6,0,6]) {
      g.box(u,7.4,0,5.38,.15,.21,basalt,METAL);
      for (let j = -3; j <= 3; j++) g.box(u+j*.66,6.91,0,.075,.97,.09,basalt,METAL);
      k.ball(...g.at(u,4.49,-1.24),.26,6,4,amber,NEON);
    }
    g.box(0,.35,2.44,8,.32,1.7,0x466637);
  }
  k.lathe(0,-6,[[3.2,.2],[3.2,.76],[2.91,.83],[2.76,.66],[0,.66]],16,cantera,STONE);
  k.lathe(0,-6,[[2.8,.7],[0,.7]],16,0x427d7e,METAL);
  k.lathe(0,-6,[[.66,.7],[.32,1.85],[1.52,2.26],[1.52,2.47],[.22,2.47],[.21,3.23],[0,3.43]],12,bone,STONE);
  return finish(THREE,museumName,k);
}

export const landmarks = [
  { id: "arena_mexico", replaces: "arena_mexico", name: arenaName, district: "Doctores", lat: 19.4247, lon: -99.1520, radius: 68, build: arena },
  { id: "biblioteca_vasconcelos", name: libraryName, district: "Buenavista", lat: 19.4461, lon: -99.1506, radius: 87, build: library },
  { id: "mercado_ciudadela", footprint: [58, 52], name: marketName, district: "Centro", lat: 19.4278, lon: -99.1494, heading: -11.2*PI/180, radius: 41, build: market },
  { id: "museo_franz_mayer", replaces: "museo_franz_mayer", name: museumName, district: "Centro Histórico", lat: 19.4373, lon: -99.1432, heading: -12.7*PI/180, radius: 44, build: museum },
] satisfies V2LandmarkSpec[];

export default landmarks;
