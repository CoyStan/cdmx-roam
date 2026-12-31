import { Color, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math, signs = [-1, 1];
const cantera = 0xe2c5a1, ochre = 0xb58d70, ivory = 0xffebc9, basalt = 0x645452;
const iron = 0x282429, brass = 0xc38a3e, timber = 0x502e25, glass = 0x304250;
const TEZONTLE = 13, LIT_STONE = 14;

// Local metres, +Z south. Build each elevation facing +Z, then turn it into
// its place in the footprint. All parts share Kit's indexed, gamma-2 layout.
class Stonework extends Kit {
  private tint = new Color();
  face(hex: number, a: Point, b: Point, c: Point, d?: Point, kind = 0) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(x,y,z), i = this.pos.length / 3;
    const rgb = this.tint.setHex(hex).toArray().map(v => Math.round(Math.sqrt(v) * 255));
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(x*scale, y*scale, z*scale);
      this.tone.push(...rgb, kind);
    }
    this.idx.push(i, i+1, i+2);
    if (d) this.idx.push(i, i+2, i+3);
  }

  panel(x: number, y: number, z: number, w: number, h: number, hex: number, kind = 0) {
    this.face(hex, [x-w/2,y-h/2,z], [x+w/2,y-h/2,z], [x+w/2,y+h/2,z], [x-w/2,y+h/2,z], kind);
  }

  // Radial voussoirs with a real soffit. Leave the opening clear in arcades.
  arch(x: number, y: number, z: number, r: number, band: number, depth: number, stone: number, n = 9) {
    const p = (i: number, radius: number, at = z): Point =>
      [x + radius*cos(i*PI/n), y + radius*sin(i*PI/n), at];
    for (let i = 0; i < n; i++) {
      const key = i === (n-1)/2, outer = r + band * (key ? 1.32 : 1);
      this.face(key ? ivory : stone, p(i,r), p(i,outer), p(i+1,outer), p(i+1,r));
      this.face(ochre, p(i,r), p(i+1,r), p(i+1,r,z-depth), p(i,r,z-depth));
      if (depth > .5) {
        this.face(stone, p(i,outer,z-depth), p(i+1,outer,z-depth), p(i+1,outer), p(i,outer));
        this.face(stone, p(i+1,r,z-depth), p(i+1,outer,z-depth), p(i,outer,z-depth), p(i,r,z-depth));
      }
    }
  }
}

function building(T: Three, name: string, heading = 8) {
  const parts: BufferGeometry[] = [];
  function add(k: Kit, x = 0, z = 0, turn = 0) {
    parts.push(k.geometry().rotateY(turn).translate(x, 0, z));
  }
  function finish() {
    const material = dress(new T.MeshStandardMaterial(), "centro-palaces", s => {
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 tone;
        varying vec4 vStone;
        varying vec3 vLocal;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vStone = vec4(tone.rgb * tone.rgb, tone.a * 255.);
          vLocal = position;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec4 vStone;
        varying vec3 vLocal;`)
        .replace("#include <color_fragment>", `
          float kind = floor(vStone.a + .5), polish = .83, metal = 0.;
          vec3 tint = vStone.rgb;
          float h = max(vLocal.y, 0.);
          vec3 wash = vec3(1., .68, .37) * (.18 + .32 * exp(-.14 * h));
          vec3 glow = tint * wash;
          if (kind == ${TEZONTLE}.) {
            vec2 p = vec2((vLocal.x + vLocal.z) * 1.35, h * 3.);
            p.x += .5 * mod(floor(p.y), 2.);
            vec2 edge = abs(fract(p) - .5);
            vec3 q = fract(floor(p).xyx * vec3(.1031, .103, .0973));
            q += dot(q, q.yzx + 33.33);
            float grain = fract((q.x + q.y) * q.z);
            float detail = 1. - smoothstep(.25, 1.4, length(fwidth(p)));
            tint *= 1. + detail * (.65 * (grain - .5) + .32 * smoothstep(.42, .5, max(edge.x, edge.y)));
            float beam = pow(max(0., cos(vLocal.x * .58)), 6.) * exp(-.14 * h);
            glow = tint * vec3(1., .53, .24) * (.43 + 2.1 * beam);
          } else if (kind == ${LIT_STONE}.) {
            glow = tint * vec3(.85, .5, .21);
          } else if (kind == ${CAT.GLASS}.) {
            polish = .23; metal = .24; glow = vec3(.24, .102, .034);
          } else if (kind == ${CAT.WARM}.) {
            polish = .32; glow = vec3(1.24, .54, .14);
          } else if (kind == ${CAT.GLOBE}.) {
            glow = tint * vec3(4.5, 3.1, 1.7);
          } else if (kind == ${CAT.METAL}. || kind == ${CAT.GOLD}.) {
            polish = .32; metal = .63;
          }
          diffuseColor.rgb = tint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = polish;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
    });
    const group = new T.Group(), mesh = new T.Mesh(mergeGeometries(parts), material);
    for (const part of parts) part.dispose();
    group.name = name;
    group.rotation.y = -heading * PI / 180;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
  return { add, finish };
}

function windowBay(k: Stonework, x: number, y: number, w: number, h: number, trim = cantera, lit = false) {
  k.panel(x, y, .04, w+.52, h+.56, trim);
  k.panel(x, y, .075, w, h, glass, lit ? CAT.WARM : CAT.GLASS);
  k.panel(x, y, .11, .105, h, timber);
  k.panel(x, y+h*.18, .12, w, .11, timber);
  k.box(x, y-h/2-.14, .16, w+.87, .28, .49, trim);
}

function balcony(k: Stonework, x: number, y: number, w: number, z = 0) {
  k.box(x,y-.15,z+.66,w+.38,.3,1.48,cantera);
  for (const side of signs) {
    k.box(x+side*w*.38,y-.51,z+.48,.32,.46,.9,ochre);
    k.box(x+side*w/2,y+1.12,z+.68,.09,.1,1.32,iron,CAT.METAL);
  }
  for (const h of [.17,1.12]) k.box(x,y+h,z+1.32,w+.1,.095,.1,iron,CAT.METAL);
  const bars = Math.ceil(w/.34);
  for (let i = 0; i <= bars; i++) {
    const a = x + w*(i/bars-.5);
    k.pipe([[a,y,z+1.32],[a,y+1.1,z+1.32]],.048,.038,4,iron,CAT.METAL);
    if (i%2 === 1) k.disc(a,y+.63,z+1.37,.13,4,brass,CAT.GOLD);
  }
}

function lantern(k: Stonework, x: number, y: number, z: number) {
  k.box(x,y-.62,z-.55,.13,.13,1.18,iron,CAT.METAL);
  k.lathe(x,z,[[.09,y-.76],[.39,y-.44],[.39,y-.35]],6,iron,CAT.METAL);
  k.lathe(x,z,[[.29,y-.35],[.4,y+.39]],6,0xffdf96,CAT.GLOBE);
  for (const s of signs) k.pipe([[x+s*.29,y-.35,z],[x+s*.4,y+.39,z]],.04,.04,4,iron);
  k.lathe(x,z,[[.48,y+.39],[.18,y+.63],[0,y+.88]],6,iron,CAT.METAL);
}

// Carved scrolls curl in towards the central shield.
function crest(k: Stonework, y: number, z: number) {
  for (const s of signs) {
    const spiral: Point[] = [];
    for (let i = 0; i <= 13; i++) {
      const a = i*.46, r = 1.09-i*.067;
      spiral.push([s*(1.99-r*cos(a)),y+r*sin(a),z]);
    }
    k.pipe(spiral,.23,.1,5,cantera);
    k.pipe([[s*3.7,y-.6,z-.12],[s*2.3,y-.4,z-.12],[s*1.15,y+.85,z-.12],[0,y+1.42,z-.12]],.18,.26,6,ivory);
  }
  k.ball(0,y+.16,z,.92,10,6,ochre,CAT.PLAIN,1.28);
  k.disc(0,y+.17,z+.93,.65,8,ivory,LIT_STONE);
  for (let j = 0; j < 8; j++) {
    const a = j*PI/4;
    k.disc(.4*cos(a),y+.17+.4*sin(a),z+.95,.18,5,brass,CAT.GOLD);
  }
}

function portal(k: Stonework, spring: number, r: number) {
  k.box(0,spring/2,.23,2*r+.54,spring,.56,timber);
  k.disc(0,spring,.53,r,20,timber,CAT.PLAIN);
  k.arch(0,spring,.94,r,.56,.48,cantera,13);
  for (const s of signs) {
    for (let j = 0; j < 3; j++) {
      const y = spring*(j+.5)/3;
      k.panel(s*r/2,y,.55,r-.19,spring/3-.16,0x88523a);
      k.panel(s*r/2,y,.59,r-.41,spring/3-.39,0x653525);
    }
    k.disc(s*.28,spring*.44,.64,.14,10,brass,CAT.GOLD);
    k.box(s*(r+.27),spring/2,.44,.56,spring,.98,cantera);
    const x = s*(r+1.13), top = spring+r+.48;
    k.box(x,top/2,.25,1.15,top,.66,ochre);
    k.lathe(x,.86,[[.72,0],[.72,1],[.5,1.3],[.44,top-1.18],[.64,top-.9],
      [.49,top-.63],[.75,top-.33],[.75,top]],8,cantera,LIT_STONE,PI/8);
    for (let j = 0; j < 4; j++) k.box(x,1.65+j*(top-3.2)/4,.9,1.06,.17,1.04,ivory);
    lantern(k,s*(r+2.22),3.75,1.1);
  }
  for (let j = 1; j < 8; j++) {
    const a = j*PI/8;
    k.pipe([[0,spring,.6],[r*cos(a),spring+r*sin(a),.6]],.075,.05,4,brass,CAT.GOLD);
  }
  k.box(0,spring+r+.78,.61,2*r+4.1,.58,1.61,cantera,LIT_STONE);
}

function fountain(k: Kit, x: number, z: number, y: number) {
  k.lathe(x,z,[[2.85,y],[2.85,y+.34],[3,y+.49],[2.52,y+.49],[2.52,y+.34]],8,ochre);
  k.lathe(x,z,[[2.53,y+.35],[0,y+.35]],8,0x428883,CAT.GLASS);
  k.lathe(x,z,[[.93,y+.34],[.46,y+.65],[.25,y+1.55],[1.32,y+1.9],[1.32,y+2.09],
    [.25,y+2.1],[.14,y+2.56],[0,y+2.71]],10,cantera);
}

// The walks sit inside the open court. The corner spans at Medicina meet
// over suspended keystones, with the usual corner columns omitted.
function cloister(b: ReturnType<typeof building>, cx: number, cz: number, w: number, d: number,
  bays: number, rows: number, levels: number, floor: number, hanging = false) {
  for (let wall = 0; wall < 4; wall++) {
    const yaw = wall*PI/2, span = wall%2 ? d : w, count = wall%2 ? rows : bays;
    const back = (wall%2 ? w : d)/2, step = span/count, k = new Stonework();
    for (let j = 0; j < levels; j++) {
      const base = j*floor, top = base+floor, r = step/2-.29, spring = top-.72-r*.71;
      k.box(0,top-.18,-1.15,span+4.6,.36,3,cantera);
      k.box(0,top+.29,0,span,.58,.38,ochre);
      for (let i = 0; i < count; i++) {
        const x = step*(i-count/2), a = x+step/2;
        if (!i && !j && hanging) {
          k.lathe(x,0,[[0,spring-1.12],[.55,spring-.59],[.31,spring-.36],[.66,spring]],8,cantera);
        } else {
          k.box(x,(base+spring)/2,0,.58,spring-base,.58,cantera);
          k.box(x,spring-.13,0,.93,.26,.9,ivory);
        }
        const rise = top-.34-spring;
        k.panel(x,spring+rise/2,.28,.58,rise,cantera);
        if (i === count-1) k.panel(x+step,spring+rise/2,.28,.58,rise,cantera);
        // Shallow elliptical arches keep headroom on the long sides.
        const point = (n: number, z: number): Point =>
          [a+r*cos(n*PI/6),spring+r*.71*sin(n*PI/6),z];
        for (let n = 0; n < 6; n++) {
          const p = point(n,.28), q = point(n+1,.28);
          k.face(cantera,p,[p[0],top-.34,.28],[q[0],top-.34,.28],q);
          k.face(ochre,p,q,point(n+1,-.28),point(n,-.28));
        }
        k.panel(a,base+floor*.43,-2.43,step*.4,floor*.68,timber,j ? CAT.GLASS : CAT.PLAIN);
      }
    }
    b.add(k,cx-back*sin(yaw),cz-back*cos(yaw),yaw);
  }
}

function iturbide(T: Three) {
  const b = building(T,"Palacio de Iturbide"), k = new Stonework();
  // Madero runs along the north elevation. Set the gallery wall back 3 m.
  for (const s of signs) {
    k.box(s*22.5,12,0,21,24,20,0x792e30,TEZONTLE);
    k.box(0,8.4,s*15,66,16.8,10,0x792e30,TEZONTLE);
    k.box(0,20.4,s < 0 ? -13.5 : 15,66,7.2,s < 0 ? 7 : 10,0x792e30,TEZONTLE);
    k.box(s*32.56,20.4,-18.5,.88,7.2,3,cantera);
    for (const [y,h,over,color] of [[.62,1.24,.18,basalt],[9.22,.44,.4,ochre],[16.83,.39,.54,cantera],
      [23.9,.56,.57,ochre],[24.35,.36,.84,ivory],[24.88,.74,.13,cantera]]) {
      k.box(0,y,s*20,66+2*over,h,2*over,color);
      k.box(s*33,y,0,2*over,h,40,color);
    }
  }
  k.box(0,.08,0,24,.16,20,0xb78a6a);
  fountain(k,0,0,.16);
  cloister(b,0,0,19,15,4,3,2,8.4);
  for (const s of signs) {
    k.box(0,24.15,s*10,24.42,.37,.43,cantera);
    k.box(s*12,24.15,0,.43,.37,20,cantera);
    const upper = new Stonework();
    for (let j = -2; j <= 2; j++) {
      upper.panel(j*4.55,20.13,.055,2.91,4.39,cantera);
      upper.panel(j*4.55,20.13,.09,2.31,3.79,glass,CAT.GLASS);
    }
    b.add(upper,0,s*10,s>0 ? PI : 0);
    k.box(0,24.03,s*15,66,.06,10,0x9a6451);
    k.box(s*22.5,24.03,0,21,.06,20,0x9a6451);
  }
  b.add(k);
  for (let i = 0; i < 4; i++) {
    const f = new Stonework(), yaw = i*PI/2, count = i%2 ? 6 : 11;
    for (let j = 0; j < count; j++) {
      const x = (j-(count-1)/2)*6;
      if (i !== 2 || Math.abs(x)>6) {
        windowBay(f,x,3.72,2.37,4.54);
        windowBay(f,x,7.59,1.93,1.48,ochre);
        windowBay(f,x,12.78,2.62,5.28);
        f.box(x,15.71,.17,3.82,.39,.61,cantera);
        if (i === 2) {
          balcony(f,x,9.79,3.71);
          f.disc(x,16.04,.52,.39,8,ivory,CAT.PLAIN);
          for (let bar = -3; bar <= 3; bar++) f.panel(x+bar*.34,3.72,.16,.076,4.54,iron);
        }
      }
      if (i !== 2) {
        f.panel(x,20.31,.055,2.8,4.4,ochre);
        f.panel(x,20.31,.09,2.24,3.88,glass,CAT.GLASS);
        f.panel(x,20.31,.13,.13,3.88,timber);
      }
    }
    const offset = i%2 ? 33 : 20;
    b.add(f,offset*sin(yaw),offset*cos(yaw),yaw);
  }
  const front = new Stonework(), gallery = new Stonework();
  portal(front,5.65,2.75);
  for (const s of signs) {
    const x = s*6.28;
    windowBay(front,x,4.59,1.62,5.28);
    windowBay(front,x,12.61,1.96,4.87);
    front.box(s*3.6,13.03,.45,1.36,6.6,1.11,cantera);
    for (let j = 0; j < 6; j++) {
      const y = 10.05+j*1.09;
      front.lathe(s*3.6,1.19,[[.38,y],[.76,y+.38],[.52,y+.95],[.38,y+1.09]],6,j%2 ? ochre : ivory);
      front.ball(s*4.66,y,.52,.32,6,3,cantera);
    }
  }
  windowBay(front,0,12.29,4.46,4.92,ivory,true);
  balcony(front,0,9.78,5.96,.74);
  crest(front,15.65,1.37);
  front.box(0,23.61,-1.38,66,.6,3.7,cantera);
  for (let j = 0; j <= 11; j++) {
    const x = -33+j*6;
    front.lathe(x,0,[[.63,17],[.63,17.66],[.38,17.85],[.32,20.23],[.65,20.5]],8,cantera,LIT_STONE);
    front.lathe(x,0,[[.61,25.25],[.33,25.75],[.49,26.26],[0,27.21]],6,cantera);
    if (j === 11) break;
    front.arch(x+3,20.5,.38,2.53,.43,.79,cantera);
    front.box(x+3,17.53,0,5.16,1,.5,ochre);
    front.box(x+3,18.12,0,5.2,.19,.68,ivory);
    windowBay(gallery,x+3,19.94,3.35,4.75,ochre,true);
  }
  front.box(0,25.57,0,8,.73,.97,ochre);
  crest(front,26.54,.27);
  front.lathe(0,0,[[.55,27.3],[.76,27.95],[.38,28.39],[.65,29],[0,30.15]],8,cantera);
  b.add(front,0,-20,PI);
  b.add(gallery,0,-17,PI);
  return b.finish();
}

function ildefonso(T: Three) {
  const b = building(T,"Antiguo Colegio de San Ildefonso"), k = new Stonework(), red = 0x722e31;
  // Three adjoining courtyards and the taller auditorium on the west end.
  for (const [x,z,w,d] of [[0,-29,136,10],[0,2,136,8],[-63,-13,10,22],
    [-21,-13,6,22],[20,-13,8,22],[61,-13,14,22]]) {
    k.box(x,9,z,w,18,d,red,TEZONTLE);
    k.box(x,18.05,z,w,.1,d,0x9e6654);
  }
  for (const [x,w] of [[-41,34],[-1,34],[39,30]]) {
    k.box(x,.09,-13,w,.18,22,0xc6a689);
    cloister(b,x,-13,w-5,17,5,3,2,6);
    for (const s of signs) {
      k.box(x,17.88,-13+s*11,w,.44,.55,cantera);
      k.box(x+s*w/2,17.88,-13,.55,.44,22,cantera);
      const upper = new Stonework();
      for (let j = -2; j <= 2; j++) upper.panel(j*w/5,14.82,.07,2.42,3.44,glass,CAT.GLASS);
      b.add(upper,x,-13+s*11,s>0 ? PI : 0);
    }
    if (x === 39) {
      fountain(k,x,-13,.18);
    } else {
      for (const sx of signs) for (const sz of signs) {
        k.box(x+sx*5.34,.32,-13+sz*3,9,.29,4.8,cantera);
        k.box(x+sx*5.34,.52,-13+sz*3,8.55,.19,4.35,0x50623b,CAT.LEAF);
      }
    }
  }
  k.box(-34,8.5,27,66,17,42,red,TEZONTLE);
  k.box(-34,17.15,27,66.76,.44,42.62,cantera);
  k.box(-34,18.26,27,60,1.8,32,basalt);
  for (let j = -4; j <= 4; j++) {
    k.box(-34+j*6.38,19.25,27,4.82,.23,27,0x708181,CAT.GLASS);
    k.box(-34+j*6.38,19.48,27,.23,.35,27.5,basalt);
  }
  b.add(k);
  for (const [cx,cz,width,turn,count] of [[0,-34,136,PI,21],[33.5,6,69,0,11],[-34,48,66,0,10],
    [-68,-14,40,-PI/2,6],[68,-14,40,PI/2,6],[-67,27,42,-PI/2,6],[-1,27,42,PI/2,6]]) {
    const f = new Stonework(), main = turn === PI, height = cz>=27 ? 17 : 18;
    for (const [y,h,d,color] of [[.58,1.16,.42,basalt],[6,.43,.59,ochre],[12,.32,.6,cantera],
      [height-.4,.44,.72,ochre],[height,.36,1.04,cantera]]) f.box(0,y,0,width,h,d,color);
    for (let j = 0; j < count; j++) {
      const x = (j-(count-1)/2)*width/count;
      if (main && x === 0) continue;
      for (const y of [3.37,8.95,14.63]) {
        f.panel(x,y,.05,2.82,3.97,cantera);
        f.panel(x,y,.08,2.24,3.36,glass,CAT.GLASS);
        f.panel(x,y,.12,.13,3.41,timber);
        if (main) {
          f.panel(x,y+.63,.14,2.27,.14,timber);
          f.box(x,y-1.9,.17,3.24,.28,.58,ochre);
          f.panel(x,y+2.08,.14,.64,.5,ivory);
        }
      }
      if (main && j%2 === 0) {
        f.box(x,.18,.79,.75,.36,.6,iron);
        f.panel(x,.25,1.11,.47,.14,0xffcf8f,CAT.GLOBE);
      }
    }
    if (main) {
      portal(f,4.17,2.3);
      windowBay(f,0,10.2,3.25,4.75,ivory,true);
      for (const side of signs) {
        f.box(side*2.41,10.18,.58,.78,5.45,.83,cantera);
        f.box(side*2.41,12.84,.61,1.41,.54,1.14,ivory);
        f.lathe(side*3.84,.37,[[.54,17.98],[.54,18.89],[.26,19.14],[0,20.26]],6,cantera);
      }
      f.box(0,13.35,.51,6.67,.5,1.15,cantera);
      crest(f,14.56,.72);
      f.box(0,18.52,0,6.83,1.02,1.06,cantera);
      f.lathe(0,0,[[.9,19],[.42,19.52],[.62,20],[0,20.8]],8,ochre);
    }
    b.add(f,cx,cz,turn);
  }
  return b.finish();
}

function medicina(T: Three) {
  const b = building(T,"Palacio de la Escuela de Medicina"), k = new Stonework(), red = 0x893f37;
  // The diagonal closes the southwest corner between the two street wings.
  for (const [x,z,w,d] of [[0,-19,48,10],[-19,0,10,28],[19,0,10,28],[5,19,38,10]]) {
    k.box(x,7.87,z,w,15.74,d,red,TEZONTLE);
    k.box(x,15.76,z,w,.04,d,0x986450);
  }
  k.face(ochre,[-24,0,14],[-14,0,24],[-14,15.78,24],[-24,15.78,14]);
  k.face(0x986450,[-24,15.78,14],[-14,15.78,24],[-14,15.78,14]);
  k.box(0,.1,0,28,.2,28,0xd0af89);
  for (const s of signs) {
    k.box(0,.21,s*9.7,19.7,.02,.32,basalt);
    k.box(s*9.7,.21,0,.32,.02,19.7,basalt);
  }
  fountain(k,0,0,.2);
  cloister(b,0,0,23,23,4,4,2,7.88,true);
  b.add(k);
  for (const [cx,cz,yaw,w,n] of [[5,24,0,38,6],[-24,-5,-PI/2,38,6],[24,0,PI/2,48,8],[0,-24,PI,48,8]]) {
    const f = new Stonework();
    for (const [y,h,d,color] of [[.69,1.38,.5,basalt],[7.1,.48,.64,ochre],[7.5,.32,.86,cantera],
      [15.12,.76,.68,cantera],[15.68,.38,1.22,ivory],[16.19,.67,.41,ochre]]) {
      f.box(0,y,0,w+.38,h,d,color);
    }
    for (let i = 0; i < n; i++) {
      const x = (i-(n-1)/2)*w/n;
      windowBay(f,x,3.94,2.21,4.38);
      windowBay(f,x,10.8,2.44,5.13);
      f.box(x,13.67,.19,3.59,.41,.56,cantera);
      f.disc(x,14.04,.26,.37,8,ivory,CAT.PLAIN);
      f.box(x,16.54,.02,.83,1.16,.78,cantera);
      if (n === 6) {
        balcony(f,x,7.96,3.34);
        for (let j = -3; j <= 3; j++) f.panel(x+j*.32,3.94,.16,.083,4.39,iron);
        f.box(x,6.42,.15,3.3,.42,.66,cantera);
        if (i%2 === 1) lantern(f,x-w/(2*n),4.59,1.04);
      }
    }
    b.add(f,cx,cz,yaw);
  }
  const corner = new Stonework();
  portal(corner,6.34,2.62);
  corner.box(0,9.88,.55,13.95,.56,1.42,ivory,LIT_STONE);
  windowBay(corner,0,12.51,3.38,4.15,ivory,true);
  balcony(corner,0,10.35,4.8,.22);
  for (const s of signs) {
    const x = s*5.92;
    corner.box(x,7.95,.35,1.4,15.9,.95,cantera);
    for (let j = 0; j < 9; j++) {
      corner.box(x,1.03+j*1.64,.69,1.56,.4,1.09,ivory);
      corner.disc(s*4.79,1.05+j*1.64,.12,.39,4,cantera,CAT.PLAIN);
    }
    corner.lathe(s*3.24,.71,[[.78,10.1],[.55,10.89],[.43,13.73],[.76,14.24],[.76,14.7]],8,cantera,LIT_STONE);
    corner.lathe(x,.52,[[.72,15.7],[.61,16.57],[.35,16.77],[.58,17.3],[0,18.28]],8,cantera);
  }
  corner.box(0,15.29,.57,14.49,.97,1.4,cantera);
  corner.box(0,15.98,.48,14.64,.41,1.77,ivory);
  crest(corner,16.89,.57);
  b.add(corner,-19,19,-PI/4);
  return b.finish();
}

const white = 0xf7f1df, pearl = 0xe0d4c0, shade = 0xb6a898;
function corinthian(k: Stonework, x: number, z: number) {
  k.box(x,.58,z,1.86,1.16,1.86,pearl);
  k.lathe(x,z,[[.98,1.16],[.98,1.44],[.76,1.65],[.84,1.8],[.66,2.05],
    [.56,13.91],[.7,14.09],[.62,14.28],[.96,15.43]],14,white);
  for (let j = 0; j < 12; j++) {
    const a = j*PI/6, dx = cos(a), dz = sin(a);
    k.pipe([[x+.65*dx,2.04,z+.65*dz],[x+.55*dx,13.91,z+.55*dz]],.049,.04,4,pearl);
    // Acanthus leaves splay out from the bell below the volutes.
    k.pipe([[x+.59*dx,14.21,z+.59*dz],[x+.91*dx,14.82,z+.91*dz],
      [x+1.02*dx,14.66,z+1.02*dz]],.17,.054,5,pearl);
  }
  for (const s of signs) {
    k.disc(x+s*.74,15.21,z+.94,.32,10,white,CAT.PLAIN);
    k.disc(x+s*.74,15.21,z+.96,.17,8,shade,CAT.PLAIN);
  }
  k.box(x,15.64,z,2.19,.43,2.12,white);
}

function marquee(k: Stonework) {
  const wine = 0x722336, opal = 0xffe2a7;
  k.box(0,5.66,3.75,19.7,.4,7.5,wine);
  k.box(0,5.42,3.79,19.97,.14,7.57,brass,CAT.GOLD);
  k.box(0,6.39,7.26,19.58,1.58,.42,wine);
  k.panel(0,6.39,7.5,19.26,1.02,opal,CAT.WARM);
  for (const s of signs) {
    k.box(0,6.39+s*.79,7.27,20,.11,.65,brass,CAT.GOLD);
    k.box(s*9.64,6.39,3.58,.34,1.49,7.18,wine);
    k.box(s*9.83,6.39,3.58,.06,.77,7.18,opal,CAT.WARM);
    for (let j = 0; j <= 42; j++) k.disc((j-21)*.45,6.39+s*.63,7.52,.094,7,opal,CAT.GLOBE);
    for (let j = 0; j < 8; j++) k.ball(s*9.66,5.32,.67+j*.88,.13,6,3,opal,CAT.GLOBE);
    k.pipe([[s*9.43,11.42,.1],[s*9.43,7.16,7.22]],.065,.065,6,brass,CAT.GOLD);
    lantern(k,s*11.77,4.42,2.31);
  }
  // Stroke lettering on the opal sign stays in the same draw as its bulbs.
  const glyphs: Record<string, number[][]> = {
    E: [[3,4,0,4,0,0,3,0],[0,2,2.5,2]],
    S: [[3,4,.6,4,0,3.45,0,2.58,.6,2,2.4,2,3,1.4,3,.5,2.4,0,0,0]],
    P: [[0,0,0,4,2.4,4,3,3.4,3,2.6,2.4,2,0,2]],
    R: [[0,0,0,4,2.4,4,3,3.4,3,2.6,2.4,2,0,2],[1.1,2,3,0]],
    A: [[0,0,1.5,4,3,0],[.55,1.46,2.45,1.46]],
    N: [[0,0,0,4,3,0,3,4]], Z: [[0,4,3,4,0,0,3,0]],
    I: [[.3,4,2.7,4],[1.5,4,1.5,0],[.3,0,2.7,0]],
  };
  Array.from("ESPERANZA IRIS").forEach((letter,i) => {
    for (const line of glyphs[letter] ?? []) {
      for (let j = 2; j < line.length; j += 2) {
        const x = (i-6.5)*1.26+(line[j-2]-1.5)*.25, y = 6.39+(line[j-1]-2)*.19;
        const dx = (line[j]-line[j-2])*.25, dy = (line[j+1]-line[j-1])*.19;
        const scale = .062/Math.hypot(dx,dy), a = -dy*scale, b = dx*scale;
        k.face(wine,[x-a,y-b,7.55],[x+dx-a,y+dy-b,7.55],[x+dx+a,y+dy+b,7.55],[x+a,y+b,7.55]);
      }
    }
  });
}

function teatro(T: Three) {
  const b = building(T,"Teatro de la Ciudad Esperanza Iris",0), k = new Stonework();
  k.box(0,9,-1.5,28,18,51,pearl);
  k.box(0,21.81,-20.5,27.2,7.62,13,shade);
  k.box(0,26.02,-20.5,28.5,.8,13.97,white);
  // The stage house and loading doors face the service street.
  const rear = new Stonework();
  for (const y of [1,6.3,14.8,18.1]) rear.box(0,y,0,28.7,.45,.72,white);
  for (let j = -2; j <= 2; j++) {
    const x = j*5.38;
    rear.box(x,21.87,-.25,3.81,4.16,.58,basalt);
    for (let i = 0; i < 10; i++) rear.box(x,20.03+i*.41,.12,3.74,.18,.27,shade);
    windowBay(rear,x,10.39,2.36,4.52,white);
    rear.box(x,13.14,.28,3.62,.37,.7,white);
    rear.disc(x,16.48,.08,.87,16,white,CAT.PLAIN);
    rear.disc(x,16.48,.12,.61,16,glass,CAT.GLASS);
    if (Math.abs(j) === 2) windowBay(rear,x,3.62,2.16,3.41,white);
    else {
      rear.box(x,2.86,.26,4.62,5.72,.64,iron,CAT.METAL);
      for (let i = 0; i < 11; i++) rear.panel(x,.3+i*.49,.62,4.29,.41,basalt);
      rear.box(x,5.91,.58,4.96,.24,1.42,white);
    }
  }
  for (const s of signs) {
    lantern(rear,s*8.11,4.33,1.15);
    k.box(s*13.66,21.87,-20.5,.21,6.37,11.87,pearl);
    for (let j = -2; j <= 2; j++) k.box(s*13.82,21.87,-20.5+j*2.19,.24,6.96,.44,white);
  }
  b.add(rear,0,-27,PI);
  // Ribbed barrel roof over the auditorium, behind the stone frontispiece.
  const roof = (i: number, z: number): Point => [12*cos(i*PI/14),18+5*sin(i*PI/14),z];
  for (let j = 0; j < 14; j++) {
    k.face(0x64847f,roof(j,18),roof(j,-14),roof(j+1,-14),roof(j+1,18),CAT.METAL);
    k.face(0x47625e,[0,18,18],roof(j,18),roof(j+1,18));
    k.pipe([roof(j,-14),roof(j,18)],.076,.076,5,brass,CAT.METAL);
  }
  for (const s of signs) {
    const side = new Stonework();
    for (const y of [1,6.3,14.8,18.1]) side.box(0,y,0,51.3,.45,.72,white);
    for (let i = -4; i <= 4; i++) {
      const x = i*5.46;
      side.box(x,9,.03,.61,17.89,.51,white);
      for (const y of [3.72,10.34]) windowBay(side,x+2.13,y,1.7,3.45,shade);
    }
    b.add(side,14*s,-1.5,s*PI/2);
  }
  b.add(k);
  const f = new Stonework();
  for (let i = -1; i <= 1; i++) {
    const x = i*5.4;
    windowBay(f,x,2.81,4.12,5.01,shade,true);
    f.panel(x,2.85,.19,.21,5.16,brass,CAT.GOLD);
    f.disc(x,11.33,.08,2.03,24,glass,CAT.GLASS);
    f.arch(x,11.33,.41,2.03,.41,.4,white,13);
    f.panel(x,9.31,.11,4.06,4.06,glass,CAT.GLASS);
    f.panel(x,10.33,.14,.16,6.02,brass,CAT.GOLD);
    f.panel(x,11.33,.16,4.14,.16,brass,CAT.GOLD);
    f.box(x,7.34,.23,4.68,.42,.76,white);
    for (const s of signs) f.box(x+s*2.21,9.33,.18,.38,4,.48,white);
  }
  for (const s of signs) {
    const x = s*11.81;
    f.box(x,9.27,.55,4.47,18.54,1.15,white);
    for (let j = 0; j < 9; j++) f.box(x,.46+j*.81,.74,4.64,.75,1.1,pearl);
    f.box(x,10.75,1.19,2.48,5.26,.28,shade);
    f.panel(x,10.75,1.36,1.99,4.87,glass,CAT.GLASS);
    f.box(x,8.11,1.44,3.03,.41,.79,white);
    f.disc(x,14.41,1.19,1.03,16,shade,CAT.PLAIN);
    f.disc(x,14.41,1.22,.76,16,white,LIT_STONE);
    for (let j = 0; j < 10; j++) {
      const a = j*PI/5;
      f.pipe([[x+.23*cos(a),14.41+.23*sin(a),1.24],
        [x+.65*cos(a),14.41+.65*sin(a),1.33]],.115,.042,5,ochre);
    }
    f.disc(x,14.41,1.35,.24,10,brass,CAT.GOLD);
    f.box(x,18.48,.53,4.9,.64,2.37,white);
    f.lathe(x,.51,[[1.1,18.8],[.6,19.31],[.98,20.03],[.81,20.47],[0,20.47]],10,pearl);
    for (const a of [2.7,8.1]) corinthian(f,s*a,3.19);
  }
  f.box(0,16.78,2.29,20.12,1.9,4.57,pearl);
  f.box(0,17.83,2.29,21.38,.44,4.97,white);
  for (let j = -16; j <= 16; j++) f.box(j*.61,17.46,4.65,.29,.38,.48,white);
  // Front and back tympana, raking cornices, a gilt lyre and laurel sprays.
  f.face(pearl,[-10.5,18,4.49],[10.5,18,4.49],[0,22.94,4.49]);
  f.face(shade,[10.5,18,0],[-10.5,18,0],[0,22.94,0]);
  for (const s of signs) {
    f.box(s*5.33,20.57,2.45,5.36,.52,12.07,white,CAT.PLAIN,PI/2,s*Math.atan2(4.94,10.5));
    f.pipe([[0,18.65,4.69],[s*.99,18.95,4.69],[s*1.4,19.82,4.69],
      [s*1.23,20.7,4.69],[s*1.66,21.31,4.69]],.22,.16,8,brass,CAT.GOLD);
    for (let j = 0; j < 6; j++) {
      const x = s*(2.2+j*.79), y = 19.14-.09*j;
      f.pipe([[x,y,4.61],[x+s*.95,y+1.34-.19*j,4.68]],.27,.024,6,white,LIT_STONE);
      f.pipe([[x,y,4.61],[x+s*.93,y-.48,4.68]],.17,.03,6,white,LIT_STONE);
    }
  }
  f.box(0,20.72,4.72,2.82,.16,.18,brass,CAT.GOLD);
  for (let j = -3; j <= 3; j++) f.box(j*.27,19.8,4.71,.058,1.84,.07,brass,CAT.GOLD);
  marquee(f);
  b.add(f,0,24);
  return b.finish();
}

// The registry resolves these catalogue keys before projecting the fallback pins.
const district = "Centro Histórico";
export const landmarks = [
  { id: "palacio_iturbide", replaces: "palacio_iturbide", name: "Palacio de Iturbide", district,
    lat: 19.4335, lon: -99.1394, radius: 46, build: iturbide },
  { id: "colegio_san_ildefonso", replaces: "colegio_san_ildefonso", name: "Antiguo Colegio de San Ildefonso", district,
    lat: 19.4362, lon: -99.1306, radius: 89, build: ildefonso },
  { id: "palacio_escuela_medicina", replaces: "palacio_escuela_medicina", name: "Palacio de la Escuela de Medicina (Antigua Inquisición)", district,
    lat: 19.4375, lon: -99.1328, radius: 40, build: medicina },
  { id: "teatro_esperanza_iris", replaces: "teatro_esperanza_iris", name: "Teatro de la Ciudad Esperanza Iris", district,
    lat: 19.4366, lon: -99.1380, radius: 36, build: teatro },
] satisfies V2LandmarkPack;
export default landmarks;
