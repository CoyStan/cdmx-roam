// Ciudad Universitaria, local metres east (+X) and south (+Z).
import { Color, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";
import type { V2BuildContext, V2LandmarkSpec } from "../types";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const district = "Ciudad Universitaria", heading = 6.4 * Math.PI / 180;
const sides = [-1, 1];
const chalk = 0xeee8d6, concrete = 0xcac4b4, ash = 0x999589, basalt = 0x514b49;
const metal = 0x35434a, pane = 0x426778, gold = 0xd7a84b, navy = 0x15395c;
const WATER = 13, LAVA = 14, SHELL = 15;

// Extend the city's indexed, gamma-2 Kit for battered walls and curved skins.
class Campus extends Kit {
  private tint = new Color();

  vertex(p: Point, normal: Vector3, hex: number, kind: number) {
    const c = this.tint.setHex(hex);
    this.pos.push(...p);
    this.nor.push(...normal.normalize().multiplyScalar(127).toArray());
    this.tone.push(Math.round(255*Math.sqrt(c.r)), Math.round(255*Math.sqrt(c.g)),
      Math.round(255*Math.sqrt(c.b)), kind);
    return this.pos.length / 3 - 1;
  }

  quad(hex: number, kind: number, a: Point, b: Point, c: Point, d: Point) {
    const origin = new Vector3(...a);
    const n = new Vector3(...b).sub(origin).cross(new Vector3(...c).sub(origin));
    const i = this.pos.length / 3;
    for (const p of [a,b,c,d]) this.vertex(p, n, hex, kind);
    this.idx.push(i,i+1,i+2, i,i+2,i+3);
  }
}

function finish(T: Three, k: Campus, name: string) {
  const material = dress(new T.MeshStandardMaterial(), "cu-campus-extra", s => {
    const varyings = "varying vec3 vPaint, vLocal; flat varying float vKind;";
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      ${varyings}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLocal = position;
        vPaint = tone.rgb * tone.rgb;
        vKind = floor(255. * tone.a + .5);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      ${varyings}
      float stoneHash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = paint * vec3(.18,.135,.09);
        float finishRoughness = .86;
        if (vKind == ${WATER}.) {
          vec2 p = vLocal.xz;
          float a = sin(dot(p,vec2(2.6,4.1)) + 1.35*uTime);
          float b = sin(dot(p,vec2(-4.2,1.7)) + 1.8*a - uTime);
          float glint = pow(max(.5 + .25*(a+b), 0.), 8.);
          paint *= .92 + .08*b;
          paint += vec3(.46,.68,.72) * glint;
          // Submerged lights along the two long walls, five metres apart.
          vec2 lamp = vec2(mod(p.x+2.5,5.)-2.5, abs(p.y-26.)-11.9);
          glow = paint * 1.08 + vec3(.08,.75,1.2)/(1. + dot(lamp,lamp));
          finishRoughness = .18;
        } else if (vKind == ${LAVA}.) {
          vec2 p = vec2(vLocal.x + vLocal.z, vLocal.y) * vec2(1.55,3.1);
          p.x += stoneHash(vec2(floor(p.y),1.)) * 4.;
          vec2 edge = abs(fract(p)-.5);
          float joint = smoothstep(.437,.5,max(edge.x,edge.y));
          float contrast = 1. - smoothstep(.25,1.3,fwidth(vLocal.y)*3.1);
          paint *= 1. + contrast * (.65*(stoneHash(floor(p))-.5) - .42*joint);
          glow = paint * vec3(.98,.63,.34) * (.35 + exp(-.25*vLocal.y));
        } else if (vKind == ${CAT.WARM}. || vKind == ${CAT.GLASS}.) {
          finishRoughness = .24;
          glow = vKind == ${CAT.WARM}. ? vec3(1.,.54,.19) * (.52 + 2.*paint.g) : paint * .12;
        } else if (vKind == ${CAT.LED}.) {
          glow = paint * 3.2;
        } else if (vKind == ${SHELL}.) {
          glow = paint * vec3(.68,.52,.34);
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = finishRoughness;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * smoothstep(.08,.91,uNight);");
  });
  const mesh = new T.Mesh(k.geometry(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new T.Group();
  group.name = mesh.name = name;
  group.add(mesh);
  return { group };
}

const poolName = "Alberca Olímpica Universitaria";
function pool(T: Three) {
  const k = new Campus();
  // 1954. The marker is at the existing north building. Extend the deck
  // south from its entrance, with a diving well west of the 50 x 25 m course.
  k.box(0,.17,32,86,.34,39,concrete);
  for (const [x,w] of [[10,50],[-27,20]]) {
    k.box(x,.40,26,w+1.3,.12,26.3,chalk);
    k.box(x,.48,26,w+.36,.08,25.36,navy);
    k.box(x,.54,26,w,.08,25,0x19bace,WATER);
  }
  for (let lane = 0; lane < 10; lane++) {
    const z = 14.75 + lane*2.5;
    k.box(10,.589,z,46,.018,.18,0x117285);
    for (const side of sides) {
      k.box(10+side*23,.59,z,.18,.02,1.25,0x117285);
      k.box(10+side*25.5,.82,z,.44,.72,.46,ash);
      k.box(10+side*25.5,1.22,z,.82,.1,.74,chalk);
      k.box(10+side*25.5,1.295,z,.75,.05,.68,navy);
    }
    if (!lane) continue;
    const rope = lane === 5 ? gold : lane%2 ? 0x245f99 : chalk;
    for (let segment = 0; segment < 10; segment++) {
      k.box(-12.5+segment*5,.635,z-1.25,4.99,.115,.13,
        segment === 0 || segment === 9 ? 0xde5140 : rope);
    }
  }

  // Twin raking webs, tapered cantilevers and staggered take-offs. Platform
  // tops are measured from the water plane, including the non-slip finish.
  for (const s of sides) {
    k.pipe([[-40,.34,26+s*1.35],[-38.45,5.4,26+s*.72],[-39.5,10.4,26+s*.72]],.65,.43,8,concrete);
    k.pipe([[-41,.34,26+s*.74],[-39.25,10.36,26+s*.74]],.42,.32,8,chalk);
    k.box(-41.4,5.65,26+s*.45,.07,10.65,.07,metal);
  }
  for (let i = 0; i < 34; i++) k.box(-41.4,.65+i*.3,26,.065,.065,.92,metal);
  for (const [height,shift,tip] of [[5,-2.5,-33.6],[7.5,2.5,-33],[10,0,-32.4]]) {
    const y = .58 + height, z = 26+shift, length = tip+41.15;
    k.box(-40.04,y-.19,26+shift/2,2.23,.38,2.1+Math.abs(shift),chalk);
    k.box(tip-length/2,y-.155,z,length,.23,2,chalk);
    k.box(tip-length/2,y-.02,z,length,.04,1.9,0x427f87);
    for (const s of sides) {
      const edge = z+s*.94;
      k.pipe([[-39.6,y-.96,26+s*.62],[tip-.85,y-.23,z+s*.58]],.34,.08,6,concrete);
      for (const x of [-40.9,-39,-37]) k.box(x,y+.48,edge,.055,.96,.055,metal);
      for (const h of [.5,.96]) k.box(-38.95,y+h,edge,3.96,.055,.055,metal);
    }
  }
  // Open concrete stands with three banks of blue and ochre seat planks.
  for (let row = 0; row < 11; row++) {
    const z = 41.2 + row*.86, y = .72 + row*.41;
    k.box(0,y-.19,z,78,.38,.9,row%2 ? concrete : 0xbbb6a9);
    for (const x of [-26,0,26]) k.box(x,y+.073,z-.16,23,.146,.42,row===5 ? gold : navy);
  }
  for (let i = -6; i <= 6; i++) {
    const x = i*6.3;
    k.box(x,2.37,49.6,.48,4.1,.54,ash);
    k.box(x,2.33,45.65,.5,.48,9.58,concrete,0,0,-.445);
    k.box(x,5.3,50,.08,1.34,.08,metal);
  }
  k.box(0,4.65,50,78,.32,.38,concrete);
  k.box(0,5.96,50,78,.08,.08,metal);
  for (const x of [-37,37]) {
    k.box(x,7.44,50.6,.24,14.2,.24,metal);
    k.box(x,14.2,50.6,4.6,1.3,.39,metal);
    for (let j = -2; j <= 2; j++) k.box(x+j*.88,14.2,50.36,.74,1,.13,0xe4f3ff,CAT.LED);
  }
  return finish(T,k,poolName);
}

const courtsName = "Frontones de Ciudad Universitaria";
function courts(T: Three) {
  const k = new Campus();
  // Alberto T. Arai, 1952. The taludes have vertical playing faces inside, receding courses outside.
  // The setback between courses leaves a horizontal basalt ledge.
  function tier(x0: number, x1: number, z0: number, z1: number, y: number,
    h: number, dx: number, dz: number, color: number) {
    const a: Point = [x0,y,z0], b: Point = [x1,y,z0];
    const c: Point = [x1,y,z1], d: Point = [x0,y,z1];
    const A: Point = [x0+dx,y+h,z0+dz], B: Point = [x1,y+h,z0+dz];
    const C: Point = [x1,y+h,z1], D: Point = [x0+dx,y+h,z1];
    k.quad(color,LAVA,b,a,A,B);
    k.quad(color,LAVA,c,b,B,C);
    k.quad(color,LAVA,d,c,C,D);
    k.quad(color,LAVA,a,d,D,A);
    k.quad(0x625c56,CAT.PLAIN,A,D,C,B);
  }

  const lava = [0x383537,0x494446,0x504943,0x393638,0x584f49];
  k.box(0,.2,0,72,.4,50,0x343034,LAVA);
  for (let court = 0; court < 3; court++) {
    const x = -21 + court*22, rows = court === 1 ? 8 : 7;
    const face = -15, height = .4 + rows*1.65;
    k.box(x,.44,3,12.8,.12,36,0xb58c70);
    for (let r = 0; r < rows; r++) {
      const y = .4 + r*1.65, spread = (rows-r)*.69;
      tier(x-7-spread,x+7,face-1-spread,face,y,1.65,.49,.49,lava[(r+court)%5]);
      // The side wall descends in successively shorter terraces.
      tier(x-7-spread,x-6.4,face,21-r*2.9,y,1.65,.49,0,lava[(r+2)%5]);
    }
    k.box(x,height/2+.2,face+.06,12.78,height-.4,.12,0x48776e);
    k.box(x-6.32,4.53,-5.2,.16,8.05,19.6,0x527970);
    for (const y of [1.35,height-.5]) k.box(x,y,face+.15,12.8,.115,.065,0xe9c175);
    for (const s of sides) {
      k.box(x+s*6.12,height/2+.2,face+.15,.12,height-.48,.065,chalk);
      k.box(x+s*6.1,.517,3,.12,.034,35.86,chalk);
    }
    for (const z of [-6,2,14,20.5]) k.box(x,.518,z,12.1,.036,.12,chalk);
    k.box(x,.519,11.25,.12,.038,18.4,chalk);
    for (let i = 0; i < 9; i++) {
      k.box(x-6.2,1.12,-13+i*3.8,.08,1.22,.13,i===4 ? gold : chalk);
    }
    for (const s of sides) {
      k.box(x+s*5.7,height+.09,face-.75,.76,.18,.72,metal);
      k.box(x+s*5.7,height+.21,face-.75,.58,.08,.54,0xffd799,CAT.LED);
    }
  }
  // Fractured Pedregal outcrops break up the base of the masonry.
  for (let i = 0; i < 46; i++) {
    const x = -34 + i*1.48, r = .66+.39*Math.sin(i*1.73);
    k.lathe(x,-23-.56*Math.sin(i*2),[[1.2*r,.1],[r,.61],[r*.51,.65+r*.8],[0,.74+r*.8]],
      5,lava[i%5],CAT.PLAIN,i*.9);
  }
  return finish(T,k,courtsName);
}

const towerName = "Torre I de Humanidades y MUCA Campus";
const towerSite = { lat: 19.3316, lon: -99.1872 };
function humanities(T: Three, context?: V2BuildContext) {
  const k = new Campus();
  const panes = [0x53798a,0x759295,0x456272,0x547880,0x365569];
  k.box(0,.2,0,45,.4,26,concrete);
  k.box(0,.54,0,42,.28,23,basalt,LAVA);
  k.box(0,.76,0,42.4,.16,23.4,chalk);
  for (let i = 0; i < 5; i++) k.box(0,.485+i*.085,-12.8+i*.26,18,.09,.28,ash);
  // Recessed lobby, exposed round pilotis and a solid circulation spine.
  k.box(0,3.02,0,17,4.36,8,pane,CAT.WARM);
  for (const side of sides) {
    for (let i = -4; i <= 4; i++) {
      k.lathe(i*4.5,side*6,[[.5,.84],[.38,4.52],[.61,5.25]],10,concrete);
      k.box(i*2,3.02,side*4.03,.11,4.36,.17,metal);
    }
  }
  k.box(-16,3,0,4.2,4.4,8,basalt,LAVA);
  k.box(0,5.36,0,40,.56,17.6,chalk);
  const floors = 12, rise = 3.42, base = 5.64, roof = base + floors*rise;
  k.box(0,(roof+base)/2,0,37.6,roof-base,13.8,0x283e46);
  for (const side of sides) {
    k.box(side*19.08,(roof+base)/2,0,.56,roof-base,16.8,concrete);
    k.box(side*19.4,(roof+base)/2,0,.12,roof-base,10.6,0xad997b);
    for (let bay = -8; bay <= 8; bay++) {
      // Deep, regularly spaced solar fins alternate with fine metal mullions.
      k.box(bay*2.35,(roof+base)/2,side*7.83,.16,roof-base,1.88,chalk);
      if (bay < 8) k.box((bay+.5)*2.35,(roof+base)/2,side*7.08,.075,roof-base,.18,metal);
    }
    for (let floor = 0; floor < floors; floor++) {
      const y = base+floor*rise;
      k.box(0,y+.34,side*7.16,37.6,.68,.54,0xabb7ad);
      k.box(0,y+.11,side*7.94,38,.22,2.15,chalk);
      k.box(0,y+2.75,side*7.14,37.6,.1,.29,metal);
      for (let bay = 0; bay < 16; bay++) {
        const code = (bay*17 + floor*31 + side*5 + bay*floor*7 + 13) % 23;
        const lit = floor === 1 || floor === 2 || floor === 8 || code < 6;
        k.box((bay-7.5)*2.35,y+2.05,side*6.96,2.34,2.74,.15,panes[code%5],lit ? CAT.WARM : CAT.GLASS);
      }
    }
  }
  k.box(0,roof+.33,0,40,.66,18.1,chalk);
  k.box(0,roof+.73,0,38.9,.14,17,ash);
  k.box(-9,roof+1.95,0,11,2.3,7.6,concrete);
  k.box(-9,roof+3.2,0,12,.2,8.4,chalk);

  // MUCA's low exhibition hall and north-light monitors south of Rectoría.
  const hall = -60;
  k.box(hall,.5,53,55,1,74,basalt,LAVA);
  k.box(hall,4.8,55,53,7.6,68,concrete);
  k.box(hall,4.8,21,51,7.6,.22,pane,CAT.WARM);
  for (let i = -8; i <= 8; i++) k.box(hall+i*3,4.8,20.78,.18,7.6,.28,metal);
  k.box(hall,5.6,18.7,54,.33,5,ash);
  k.box(hall,8.8,55,55,.4,70,chalk);
  // Raised lettering on the canopy, facing the north approach.
  const letters = [
    ["10001","11011","10101","10001","10001"],
    ["10001","10001","10001","10001","11111"],
    ["11111","10000","10000","10000","11111"],
    ["11111","10001","11111","10001","10001"],
  ];
  k.box(hall,6.67,16.44,11,2.25,.35,navy);
  letters.forEach((letter,i) => letter.forEach((row,j) => {
    for (const match of row.matchAll(/1+/g)) {
      const length = match[0].length;
      const x = hall + (12 - i*6 - match.index - length/2)*.36;
      k.box(x,6.67+(2-j)*.36,16.21,.36*length,.36,.14,chalk,CAT.LED);
    }
  }));
  for (let i = 0; i < 8; i++) {
    const z = 21+i*8.5;
    k.box(hall,9.93,z,52,1.86,.18,0x668990,CAT.GLASS);
    k.box(hall,9.95,z+4,52.6,.2,8.25,chalk,0,0,.229);
    for (const s of sides) k.box(hall+s*25.94,9.45,z+2,.2,.9,4,ash);
  }
  // Bridge from the gallery to the architecture courtyards. Keep the lower
  // wings on the same site as the baked Facultad de Arquitectura field.
  k.box(18,4.86,19,86,.36,8,concrete);
  k.box(-23,4.86,25,4,.36,4,concrete);
  k.box(-29.25,4.86,25,8.5,.36,3.9,concrete);
  for (let i = -3; i <= 7; i++) {
    for (const s of sides) k.box(i*8,2.35,19+s*3,.38,4.7,.38,ash);
  }
  k.box(61,4.83,58,6,.3,84,concrete);
  for (let i = 0; i < 10; i++) k.box(61,2.35,23+i*8,.5,4.7,.5,ash);
  for (const [x,z] of [[69,-6],[116,6],[92,45],[133,39],[174,46],[92,84],[133,87],[174,84]]) {
    k.box(x,.5,z,33,1,16,basalt,LAVA);
    for (let level = 0; level < 3; level++) {
      const y = 1+level*3.48;
      k.box(x,y+1.53,z,31,3.12,14,pane,level===0 ? CAT.WARM : CAT.GLASS);
      k.box(x,y+3.25,z,33,.46,16.4,concrete);
    }
    for (const side of sides) {
      k.box(x+side*15.7,6,z,.54,10.6,15.6,0xb99e77);
      for (let i = -3; i <= 3; i++) k.box(x+i*4.4,6,z+side*7.32,.2,10.6,.56,chalk);
    }
  }
  const { group } = finish(T,k,towerName);
  const mesh = group.children[0];
  // The registry mounts replacements at the baked MUCA anchor. Keep the
  // tower at its own survey point and rotate the campus about that point.
  mesh.rotation.y = heading;
  if (context) {
    const mucaAnchor = { x: -1993.41, z: 10609.76 };
    const site = context.project(towerSite.lat,towerSite.lon);
    mesh.position.set(site.x - mucaAnchor.x,0,site.z - mucaAnchor.z);
  }
  return { group };
}

const pavilionName = "Pabellón de Rayos Cósmicos";
function pavilion(T: Three) {
  const k = new Campus();
  // The access point is in an existing block. The clear strip immediately
  // east of it follows the same campus axis as the laboratory.
  const x0 = 14, span = 5.3, halfBay = 3.5;
  k.box(x0,.14,1.6,15,.28,21,0xa7a396);
  k.box(x0,2.07,0,10.4,.28,13.8,concrete);
  k.box(x0,2.24,0,10.6,.08,14,chalk);
  for (const z of [-6.35,0,6.35]) for (const s of sides) {
    k.box(x0+s*3.1,.44,z,1.16,.32,.96,basalt,LAVA);
    k.pipe([[x0+s*3.1,.56,z],[x0+s*4.68,2.06,z]],.23,.36,4,concrete);
    k.pipe([[x0+s*3.1,.56,z],[x0+s*1.48,2.06,z]],.21,.34,4,concrete);
    k.box(x0+s*4.84,2.85,z,.22,1.26,.24,concrete);
  }

  // Félix Candela, 1951. Two adjoining saddles. Sample the analytic normal on each
  // skin and close the free edges with a 15 mm fascia. Both faces remain
  // visible from below without requiring a double-sided material.
  const nx = 30, nz = 18;
  function height(u: number, v: number) { return 6.04 - 2.69*u*u + .91*v*v; }
  for (const s of sides) {
    const center = s*halfBay;
    function point(u: number, v: number, underside = false): Point {
      return [x0+span*u, height(u,v)-(underside ? .015 : 0), center+halfBay*v];
    }
    for (const face of sides) {
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const u = 2*i/nx-1, v = 2*j/nz-1;
        const n = new Vector3(5.38*u/span,1,-1.82*v/halfBay).multiplyScalar(face);
        const a = k.vertex(point(u,v,face<0),n,face>0 ? 0xf4f0dc : concrete,SHELL);
        if (!i || !j) continue;
        const b = a-nx-1;
        k.idx.push(b-1,a-1,a, b-1,a,b);
      }
    }
    for (let i = 0; i < nx; i++) {
      const u = 2*i/nx-1, next = 2*(i+1)/nx-1;
      k.quad(chalk,SHELL,point(s*u,s,true),point(s*next,s,true),point(s*next,s),point(s*u,s));
      // The glazed end walls stop short of the overhanging shell.
      const z = s*6.36, v = (z-center)/halfBay;
      const a = s*u*.92, b = s*next*.92;
      k.quad(i%5 ? pane : 0x72999b,i%7 ? CAT.WARM : CAT.GLASS,
        [x0+span*a,2.28,z],[x0+span*b,2.28,z],
        [x0+span*b,height(b,v)-.018,z],[x0+span*a,height(a,v)-.018,z]);
      if (i%3 === 0) {
        const h = height(a,v)-2.28;
        k.box(x0+span*a,2.28+h/2,z+s*.035,.065,h,.09,metal);
      }
    }
    for (const side of sides) {
      for (let j = 0; j < nz; j++) {
        const v = side*(1-2*j/nz), next = side*(1-2*(j+1)/nz);
        k.quad(chalk,SHELL,point(side,v,true),point(side,next,true),point(side,next),point(side,v));
      }
      // Clerestories follow the curved eaves above the concrete spandrels.
      const u = side*.92, x = x0+span*u;
      k.box(x,2.89,s*3.18,.23,1.22,6.36,0xcdbf9e);
      for (let i = 0; i < nz; i++) {
        const z = s*3.18 + side*3.18*(1-2*i/nz), next = z-side*6.36/nz;
        const top = (at: number) => height(u,(at-center)/halfBay)-.015;
        k.quad(pane,CAT.WARM,[x,3.5,z],[x,3.5,next],[x,top(next),next],[x,top(z),z]);
        if (i%3 === 0) {
          const h = top(z)-3.5;
          k.box(x,3.5+h/2,z,.09,h,.055,metal);
        }
      }
    }
    k.box(x0+s*1.17,3.41,6.44,.11,2.26,.14,metal);
    k.box(x0+s*.58,3.41,6.45,1.06,2.26,.13,0x254659,CAT.GLASS);
    k.box(x0+s*.12,3.27,6.54,.05,.54,.05,gold);
  }
  k.box(x0,4.58,6.49,2.47,.09,.24,metal);
  k.box(x0,2.17,7.29,3.2,.22,1.03,chalk);
  for (let i = 0; i < 12; i++) k.box(x0,.36+i/6,11.25-i*.3,3,.173,.31,concrete);
  for (const s of sides) {
    const x = x0+s*1.4;
    for (let i = 0; i < 12; i += 3) k.box(x,.88+i/6,11.25-i*.3,.05,.92,.05,metal);
    k.pipe([[x,1.34,11.25],[x,3.22,7.86],[x,3.22,6.56],[x,2.22,6.56]],.035,.035,6,metal);
  }
  return finish(T,k,pavilionName);
}

export const landmarks = [
  { id: "alberca_olimpica_unam", footprint: [90, 44, 0, 32], name: poolName, district, lat: 19.3309, lon: -99.1840, heading, radius: 68, build: pool },
  { id: "frontones_unam", name: courtsName, district, lat: 19.3305, lon: -99.1892, heading, radius: 45, build: courts },
  { id: "torre_i_humanidades_muca_unam", replaces: "facultad_arquitectura_unam", name: towerName, district, ...towerSite, radius: 168, build: humanities },
  { id: "pabellon_rayos_cosmicos_unam", name: pavilionName, district, lat: 19.3270, lon: -99.1818, heading, radius: 25, build: pavilion },
] satisfies V2LandmarkPack;
export default landmarks;
