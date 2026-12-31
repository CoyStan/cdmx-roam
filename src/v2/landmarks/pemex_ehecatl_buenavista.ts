import { Color } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const { PI, cos, sin } = Math, tau = 2*PI, sides = [-1,1];
const METAL = 1, LAMP = 2, OFFICE = 3, BEACON = 4, MASONRY = 5;
const WARM = 6, HALL = 7, SKY = 8, WASH = 9;
const ink = 0x25343b, steel = 0x899da0, ivory = 0xeee9d9, chalk = 0xd4cebc;
const amber = 0xffcd84, ice = 0xd2f2ff, basalt = 0x514948, bronze = 0x917050;

class Model extends Kit {
  private color = new Color();
  skylight?: Model;

  quad(hex: number, kind: number, a: Point, b: Point, c: Point, d: Point) {
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
    const nx = u[1]*v[2]-u[2]*v[1], ny = u[2]*v[0]-u[0]*v[2], nz = u[0]*v[1]-u[1]*v[0];
    const scale = 127/Math.hypot(nx,ny,nz), start = this.pos.length/3;
    const rgb = this.color.setHex(hex).toArray().map(value => Math.round(Math.sqrt(value)*255));
    for (const point of [a,b,c,d]) {
      this.pos.push(...point);
      this.nor.push(nx*scale,ny*scale,nz*scale);
      this.tone.push(...rgb,kind);
    }
    this.idx.push(start,start+1,start+2,start,start+2,start+3);
  }
}

// One shared shader variant for the opaque batches and the clear Metro roof.
function surface(T: Three, clear = false) {
  const material = new T.MeshStandardMaterial(clear ? {
    transparent: true, opacity: .27, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
  } : {});
  return dress(material, "pemex-ehecatl-buenavista", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal, vSide;
      flat varying float vKind;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vKind = floor(tone.a * 255. + .5);
        vLocal = position;
        vSide = normal;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vSide;
      flat varying float vKind;
      float paneSeed(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1137,.1099));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 tint = vPaint, glow = vec3(0.);
        float rough = .84, metal = 0., y = vLocal.y;
        if (vKind == ${OFFICE}. && abs(vSide.y) < .5) {
          float axis = abs(vSide.x) > .5 ? vLocal.z : vLocal.x;
          vec2 grid = vec2(axis / 1.65, (y - 8.) / 3.9);
          vec2 line = .5 - abs(fract(grid) - .5);
          vec2 fw = max(fwidth(grid),vec2(.001));
          vec2 glass = smoothstep(vec2(.022,.13),vec2(.022,.13)+fw,line);
          float fade = smoothstep(.24,.98,max(fw.x,fw.y));
          vec2 cell = floor(grid) + vSide.xz * 31.;
          float rnd = paneSeed(cell);
          float lit = step(.66, paneSeed(vec2(floor(cell.x/3.),cell.y)));
          float pane = mix(glass.x * glass.y,.7,fade);
          tint = mix(vec3(.042,.027,.021),tint * mix(.65+.7*rnd,1.,fade),pane);
          vec3 lamp = mix(vec3(1.,.67,.33),vec3(.64,.82,1.),step(.7,rnd));
          glow = lamp * pane * mix(lit * (.3+.65*rnd),.2,fade);
          rough = .14; metal = .45;
        } else if (vKind == ${MASONRY}.) {
          float a = length(vLocal.xz) > .01 ? atan(vLocal.x,vLocal.z) : 0.;
          float beam = pow(.5 + .5*cos(a*8.), 4.);
          glow = tint * vec3(1.,.52,.18) * (.6 + 4.2*beam) * exp(-.23*y);
        } else if (vKind == ${HALL}.) {
          float north = max(0.,-vSide.z);
          glow = mix(vec3(.43,.31,.18),vec3(.44,.86,1.25),north) * (.65+.35*smoothstep(6.,23.,y));
          rough = .16; metal = .33;
        } else if (vKind == ${SKY}.) {
          rough = .12; metal = .29; glow = vec3(.09,.2,.27);
        } else if (vKind == ${WARM}.) {
          glow = vec3(1.08,.52,.15); rough = .23; metal = .18;
        } else if (vKind == ${METAL}.) {
          rough = .31; metal = .55;
        } else if (vKind == ${WASH}.) {
          glow = tint * vec3(.52,.35,.19);
        } else if (vKind == ${LAMP}.) {
          glow = tint * 2.5;
        } else if (vKind == ${BEACON}.) {
          glow = tint * (1.4 + 8. * smoothstep(.75,.96,cos(3.6*uTime)));
        }
        diffuseColor.rgb = tint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
}

function finish(T: Three, k: Model) {
  const mesh = new T.Mesh(k.geometry(),surface(T));
  mesh.receiveShadow = true;
  mesh.castShadow = !k.skylight;
  if (k.skylight) {
    // Spend the second draw on real transparency over the archaeology.
    mesh.add(new T.Mesh(k.skylight.geometry(),surface(T,true)));
  }
  return mesh;
}

// The signs use flush, continuous runs of enamel in a five-row lettering grid.
const glyphs: Record<string, number[]> = {
  A:[2,5,7,5,5], B:[6,5,6,5,6], E:[7,4,6,4,7], G:[7,4,5,5,7],
  I:[7,2,2,2,7], L:[4,4,4,4,7], M:[17,27,21,17,17], N:[9,13,11,9,9],
  P:[6,5,6,4,4], S:[7,4,7,1,7], T:[7,2,2,2,2], U:[5,5,5,5,7],
  V:[5,5,5,5,2], X:[5,5,2,5,5], " ":[],
};
function sign(k: Model, word: string, y: number, z: number, unit: number, side: number) {
  const width = (c: string) => c === "M" ? 5 : c === "N" ? 4 : 3;
  let left = (1 - [...word].reduce((n,c) => n+width(c)+1,0))/2;
  for (const c of word) {
    const w = width(c);
    glyphs[c].forEach((row,j) => {
      const on = (i: number) => i < w && (row & (1 << (w-1-i)));
      for (let i = 0; i < w; i++) {
        if (!on(i)) continue;
        const start = i;
        while (on(i+1)) i++;
        const x0 = side*(left+start)*unit, x1 = side*(left+i+1)*unit, h = y+(1.5-j)*unit;
        k.quad(ivory,LAMP,[x0,h,z],[x1,h,z],[x1,h+unit,z],[x0,h+unit,z]);
      }
    });
    left += w+1;
  }
}

function pemex() {
  const k = new Model(), gold = 0xc8aa82, red = 0xff2919;
  k.box(0,.18,0,77,.36,62,0xbcb6a7);
  k.box(0,4.1,0,45,7.6,27,0x385053,HALL);
  for (const s of sides) {
    for (let x = -21; x <= 21; x += 3) k.box(x,4.1,s*13.62,.22,7.6,.33,bronze,METAL);
    for (const x of [-23,-13,13,23]) {
      k.pipe([[x,.35,s*15],[x-2.6,8,s*17]],.81,.66,6,chalk,WASH);
      k.pipe([[x,.35,s*15],[x+2.6,8,s*17]],.81,.66,6,chalk,WASH);
    }
    for (let j = 0; j < 5; j++) k.box(0,.45+j*.18,s*(24-j*.74),22,.18,.76,chalk);
    k.box(0,.81,s*17,22,.9,7.4,ivory);
    k.box(0,5.35,s*18,23,.53,10,ink,METAL);
    k.box(0,5.29,s*23.05,22.8,.15,.2,amber,LAMP);
    k.box(0,6.67,s*19.4,17,2.37,.5,0x00684a);
    sign(k,"PEMEX",6.67,s*19.68,.34,s);
  }

  // Double-height base, then fifty office floors. At each setback the outer
  // fins stop on a deeper transfer slab, exposing the bronze end elevations.
  k.box(0,7.78,0,61,.84,40,chalk,WASH);
  let floor = 0;
  for (const [count,w,d] of [[8,56,36],[28,51,32],[10,46,30],[4,39,27]]) {
    const base = 8+floor*3.9, h = count*3.9;
    k.box(0,base+h/2,0,w,h,d,0x624c41,OFFICE);
    for (let j = 1; j <= count; j++) {
      const y = base+3.9*j, transfer = j === count;
      const out = transfer ? 5.8 : 2.6;
      k.box(0,y-.46,0,w+out-.4,.28,d+out-.4,0x503c33,METAL);
      k.box(0,y,0,w+out,transfer ? 1.18 : .69,d+out,transfer ? ivory : 0xc6ad91,WASH);
      k.box(0,y+.41,0,w+1.2,.14,d+1.2,bronze,METAL);
      if (transfer) for (const s of sides) {
        k.box(0,y+.06,s*(d+out+.1)/2,w+out,.19,.17,amber,LAMP);
        k.box(s*(w+out+.1)/2,y+.06,0,.17,.19,d+out,amber,LAMP);
      }
    }
    for (const s of sides) {
      for (const t of sides) {
        const x = t*(w/2-1);
        k.box(x,base+h/2,s*(d/2+.82),1.92,h,1.54,chalk,WASH);
        k.box(x,base+h/2,s*(d/2+1.64),.51,h,.14,bronze,METAL);
      }
      k.box(s*(w/2+.93),base+h/2,0,2.3,h,9.6,0xb29979,WASH);
      for (let j = -2; j <= 2; j++) k.box(s*(w/2+2.18),base+h/2,j*1.7,.3,h,.7,ink,METAL);
    }
    floor += count;
  }

  k.box(0,204.21,0,35,1.35,23,ink,METAL);
  k.lathe(-5,0,[[12,204.82],[12,205.32],[0,205.32]],48,0x426e60);
  k.lathe(-5,0,[[10,205.36],[9.52,205.36]],48,ivory,WASH);
  for (const s of sides) k.box(-5+s*2.6,205.36,0,1.3,.08,9,ivory,WASH);
  k.box(-5,205.36,0,3.9,.08,1.15,ivory,WASH);
  for (let i = 0; i < 12; i++) {
    const a = i*tau/12;
    k.ball(-5+11.58*sin(a),205.44,11.58*cos(a),.24,6,4,0x44ffba,LAMP);
  }
  for (const s of sides) for (const t of sides) {
    k.ball(s*21,203.85,t*15,.42,8,4,red,BEACON);
    k.pipe([[13+s*2,204.88,-6+t*2],[13,211,-6]],.19,.1,5,steel,METAL);
  }
  k.lathe(13,-6,[[.48,204.8],[.22,211],[.14,213.45]],10,ivory,METAL);
  for (const y of [208,210,212]) k.box(13,y,-6,3,.2,.29,red,METAL);
  k.ball(13,213.45,-6,.55,10,6,red,BEACON);
  return k;
}

function ehecatl() {
  const k = new Model(), orange = 0xfa6814, rail = 0x647474;
  const rock = [0x866056,0x704b43,0x9d7965,0x624f49,0x917265,0x79544d];
  // Build up the concourse around the excavated floor, keeping the lowest
  // tread above the underlying city pavement. Two opposed stairs enter it.
  k.box(0,.12,0,37,.24,37,0x948779);
  k.lathe(0,0,[[10.1,.25],[9.78,.25]],48,basalt);
  for (const s of sides) {
    k.box(s*14.75,1.14,0,7.5,1.8,37,chalk);
    for (const t of sides) k.box(t*7,1.14,s*14.75,8,1.8,7.5,chalk);
    for (let j = 0; j < 10; j++) {
      const h = .18*(j+1);
      k.box(0,.24+h/2,s*(10.75+j*.43),6,h,.43,j%2 ? chalk : 0xb4ada0);
      k.box(0,.19+h,s*(10.53+j*.43),5.88,.044,.044,amber,LAMP);
    }
    k.box(0,1.14,s*16.67,6,1.8,3.66,chalk);
    for (let j = 0; j < 11; j++) {
      const h = 2.04*(j+1)/12;
      k.box(0,h/2,s*(22.49-j*.38),24,h,.38,j%2 ? 0xbab4a6 : chalk);
    }
    for (const x of [-10,0,10]) {
      k.pipe([[x,1.1,s*22.45],[x,2.94,s*18.5]],.064,.064,6,rail,METAL);
      for (const [z,h] of [[22.45,.17],[18.5,2.04]]) k.box(x,h+.46,s*z,.1,.92,.1,rail,METAL);
    }
    for (const t of sides) {
      k.box(t*7,1.08,s*10.96,8,1.68,.15,basalt);
      k.box(t*7,1.84,s*10.86,8,.11,.1,amber,LAMP);
      for (const y of [2.54,3.07]) k.box(t*7,y,s*11.14,8,.085,.085,rail,METAL);
      for (let j = 0; j <= 4; j++) k.box(t*(3+j*2),2.58,s*11.14,.08,1.08,.08,rail,METAL);
      k.pipe([[t*2.86,1.34,s*10.65],[t*2.86,3.07,s*14.81]],.06,.06,6,rail,METAL);
      for (const [z,h] of [[10.7,.42],[14.7,2.04]]) k.box(t*2.86,h+.47,s*z,.1,.96,.1,rail,METAL);
    }
    k.box(s*10.96,1.08,0,.15,1.68,22,basalt);
    k.box(s*10.86,1.84,0,.1,.11,22,amber,LAMP);
    for (const y of [2.54,3.07]) k.box(s*11.14,y,0,.085,.085,22.3,rail,METAL);
    for (let j = -5; j <= 5; j++) k.box(s*11.14,2.58,j*2,.08,1.08,.08,rail,METAL);
    // Pino Suárez interchange colours on the glazed gallery walls.
    k.box(s*17.1,3.78,0,2.7,3.48,29,0x304957,HALL);
    for (const [y,color] of [[4.7,0xf04b91],[4.97,0x1688d4]]) k.box(s*15.69,y,0,.17,.22,29,color,LAMP);
    for (let j = -6; j <= 6; j++) k.box(s*15.62,3.3,j*2.32,.23,2.52,.18,steel,METAL);
    k.box(s*16.2,5.63,0,4.6,.32,30,ivory);
    for (const t of sides) {
      const x = s*13.93, z = t*15.85;
      k.box(x,3.25,z,.24,2.42,.23,ink,METAL);
      k.box(x,4.79,z,2.53,2.07,.31,orange,WASH);
      const p = (u: number,h: number): Point => [x+u,h,z+t*.19];
      for (const u of [-.45,.45]) {
        k.pipe([p(u-.45,4.13),p(u-.45,5),p(u-.33,5.28),p(u,5.42),p(u+.33,5.28),
          p(u+.45,5),p(u+.45,4.13)],.107,.107,5,ivory,LAMP);
      }
    }
  }

  // Exposed, staggered courses of volcanic stone over a darker mortar core.
  // The top ring is incomplete, with the surviving masonry taller at the rear.
  for (let level = 0; level < 4; level++) {
    const r = 6.4-level*1.12, y = .25+level*.88, n = 48-level*6;
    k.lathe(0,0,[[r-.06,y],[r-.42,y+.74],[r-.26,y+.74],[r-.26,y+.88],[0,y+.88]],n,basalt,MASONRY);
    k.lathe(0,0,[[r-.22,y+.76],[r-.22,y+.85]],n,level%2 ? 0xb78061 : 0x994a34,MASONRY);
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) {
      const a = tau*(i+.5*(j%2))/n, b = a+tau/n-.004;
      const base = y+j*.245, radius = r-j*.12+.042*sin(i*45+j);
      const point = (t: number, dr: number, dy: number): Point =>
        [(radius+dr)*sin(t),base+dy,(radius+dr)*cos(t)];
      const color = rock[(i*7+j*3+level+Math.floor(i/3))%rock.length];
      k.quad(color,MASONRY,point(a,0,0),point(b,0,0),point(b,-.11,.228),point(a,-.11,.228));
      k.quad(color,MASONRY,point(a,-.11,.228),point(b,-.11,.228),point(b,-.26,.228),point(a,-.26,.228));
    }
  }
  for (let i = 3; i <= 17; i++) {
    const a = tau*i/20;
    for (let j = 0; j < (i > 6 && i < 15 ? 3 : 1); j++) {
      k.box(1.83*sin(a),3.91+j*.28,1.83*cos(a),.55,.27,.62,rock[(i+j)%rock.length],MASONRY,a);
    }
  }
  for (let i = 0; i < 16; i++) {
    const h = .22*(i+1);
    k.box(0,.25+h/2,8.56-i*.38,3.44,h,.39,rock[(i+1)%rock.length],MASONRY);
  }
  for (const s of sides) {
    k.box(s*1.99,2.03,5.66,.57,.46,7.09,0xa18169,MASONRY,0,Math.atan2(.22,.38));
    for (let i = 0; i < 8; i++) {
      const h = .44*(i+1);
      k.box(s*1.99,.25+h/2,8.37-i*.76,.53,h,.76,basalt,MASONRY);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = tau*i/8, x = 9.39*sin(a), z = 9.39*cos(a);
    k.box(x,.37,z,.71,.25,.51,ink,METAL,a);
    k.box(x,.52,z,.56,.08,.35,amber,LAMP,a,-.5);
  }

  // Shallow peaked skylight with a ridge cap, narrow rafters and open sides.
  const glass = k.skylight = new Model();
  const roof = (x: number,z: number): Point => [x,8.69-.18*Math.abs(x),z];
  for (const s of sides) {
    for (const z of [-11,-5.5,0,5.5,11]) {
      k.box(s*11.58,4.35,z,.26,4.62,.26,ink,METAL);
      k.pipe([[s*11.58,5.18,z],roof(s*9.41,z)],.1,.1,5,steel,METAL);
    }
    for (let i = 0; i < 4; i++) {
      const x = s*i*3, end = x+s*3;
      glass.quad(0x7bc5d5,SKY,roof(x,11.7*s),roof(end,11.7*s),roof(end,-11.7*s),roof(x,-11.7*s));
      k.pipe([roof(end,11.7),roof(end,-11.7)],.1,.1,6,ink,METAL);
    }
    for (let i = -4; i <= 4; i++) {
      const z = i*2.75;
      k.pipe([roof(0,z),roof(s*12,z)],.1,.1,6,steel,METAL);
    }
    k.box(s*11.58,6.54,0,.39,.34,23.4,ink,METAL);
    k.box(s*11.58,6.35,0,.23,.06,22.9,ice,LAMP);
  }
  k.box(0,8.71,0,.32,.28,23.5,steel,METAL);
  return k;
}

function buenavista() {
  const k = new Model(), red = 0xb32739, blue = 0x46798e, silver = 0xb9c9cb;
  k.box(0,.16,0,120,.32,120,0xbcb7ac);
  // North is -Z. Glazed vault on a pair of lower concrete concourses.
  const crown = (x: number) => 10+18*(1-(x/36)**2);
  const roof = (x: number,z: number,dy = 0): Point => [x,crown(x)+dy,z];
  const arch = (z: number,dy = 0) => Array.from({length:19},(_,j) => roof(j*4-36,z,dy));
  for (let x = -36; x < 36; x += 4) {
    const end = x+4;
    k.quad((x+36)%12 === 4 ? 0x6c9ba9 : 0x94bac4,SKY,
      roof(x,39),roof(end,39),roof(end,-39),roof(x,-39));
    k.pipe([roof(x,-39,.08),roof(x,39,.08)],.16,.16,5,steel,METAL);
    for (const s of sides) {
      const a = s*x, b = s*end, z = s*34;
      k.quad(blue,HALL,[a,.32,z],[b,.32,z],roof(b,z),roof(a,z));
      const h = crown(a);
      k.box(a,(h+.32)/2,z+s*.16,.28,h-.32,.44,silver,METAL);
      k.quad(silver,METAL,roof(a,z),roof(b,z),roof(b,s*39),roof(a,s*39));
      // Double chord truss along the projecting edge of the barrel.
      for (const dx of [0,4]) k.pipe([roof(x+dx,s*38.7),roof(x+2,s*38.7,-1.75)],.13,.13,5,ivory,WASH);
    }
  }
  k.pipe([roof(36,-39,.08),roof(36,39,.08)],.16,.16,5,steel,METAL);
  for (let j = -5; j <= 5; j++) {
    const z = j*7.74;
    k.pipe(arch(z),.37,.37,6,ivory,WASH);
    for (const s of sides) {
      k.box(s*36,5.15,z,.98,9.7,.92,chalk,WASH);
      k.pipe([[s*36,5,z],[s*39.52,8.15,z]],.34,.24,5,chalk,WASH);
    }
  }
  for (const s of sides) {
    // One transom per row, clipped to the parabola of the end wall.
    for (let y = 4; y < 28; y += 3) {
      const span = 72*Math.min(1,Math.sqrt((28-y)/18));
      k.box(0,y,s*34.14,span,.12,.21,ink,METAL);
    }
    k.box(s*44,4.21,0,16,7.78,68,0x344e58,HALL);
    k.box(s*44,8.29,0,20,.7,77,ivory,WASH);
    k.box(s*36,9.33,0,.41,1.39,68,blue,HALL);
    k.box(s*54,8.13,0,.15,.19,76,red,LAMP);
    for (let i = -5; i <= 5; i++) {
      k.box(s*52,4.17,i*6.6,1.12,7.72,.89,chalk);
      k.box(s*52.6,4.31,i*6.6,.13,5.71,.18,ice,LAMP);
    }
    k.pipe(arch(s*38.7,-1.75),.29,.29,6,silver,METAL);
    k.pipe(arch(s*39.04,-.41),.12,.12,6,ice,LAMP);
    for (const x of [-36,36]) {
      k.box(x,5.17,s*34.15,.62,9.74,.52,silver,METAL);
      k.pipe([[x,1,s*37.2],[x*.72,16.83,s*37.2]],.45,.37,6,chalk,WASH);
    }
    // Sunburst braces behind a two-sided station clock.
    for (let i = -4; i <= 4; i++) {
      k.pipe([[0,16.7,s*34.55],roof(i*6,s*34.55,-.56)],.16,.16,5,ivory,WASH);
    }
    k.disc(0,16.7,s*34.84,3.7,48,ink,METAL,s);
    k.disc(0,16.7,s*34.89,3.31,48,ivory,WASH,s);
    for (let i = 0; i < 12; i++) {
      const a = tau*i/12;
      k.pipe([[s*2.65*sin(a),16.7+2.65*cos(a),s*34.94],[s*3.13*sin(a),16.7+3.13*cos(a),s*34.94]],.1,.1,4,ink);
    }
    k.pipe([[s*-1.35,18,s*34.99],[0,16.7,s*34.99],[s*2.09,17.95,s*34.99]],.16,.16,5,ink);
    k.disc(0,16.7,s*35.18,.29,12,red,LAMP,s);

    k.box(0,6.1,s*37.21,58,.69,7.31,ivory,WASH);
    k.box(0,5.89,s*40.91,57.9,.21,.14,amber,LAMP);
    k.box(0,8.17,s*38,32,3.52,.68,red);
    sign(k,"BUENAVISTA",8.17,s*38.37,.52,s);
    for (let j = -6; j <= 6; j++) {
      k.box(j*4,3.03,s*34.49,3.69,5.42,.71,ink,METAL);
      for (const t of sides) k.box(j*4+t*.9,2.96,s*34.88,1.66,4.93,.1,blue,WARM);
      if (j%2 === 0) k.box(j*4,3.05,s*39,.65,5.46,.65,ivory,WASH);
    }
  }

  // Paired sidings with sleepers, buffers, yellow safety lines and platforms.
  for (const x of [-32,-16,0,16,32]) {
    k.box(x,.36,-50.35,5,.08,19.25,basalt);
    for (let j = 0; j < 16; j++) {
      const z = -41.18-j*1.2;
      k.quad(0x695549,0,[x-1.5,.42,z],[x+1.5,.42,z],[x+1.5,.42,z-.34],[x-1.5,.42,z-.34]);
    }
    for (const s of sides) {
      k.box(x+s*.76,.51,-50.35,.15,.18,19.25,silver,METAL);
      k.box(x+s*.76,.99,-42,.24,.82,.34,ink,METAL);
      k.box(x+s*3,.39,-50.35,.23,.13,19.25,0xffbb2e);
    }
    k.box(x,1.48,-42,2.91,.42,.53,red,WASH);
  }
  for (const x of [-24,-8,8,24]) {
    k.box(x,.74,-50.35,8,.84,19.25,chalk);
    k.box(x,5.42,-50,10,.34,20,steel,METAL);
    for (const z of [-45,-55]) {
      k.box(x,3.24,z,.37,4.21,.37,ink,METAL);
      for (const s of sides) k.pipe([[x,3.87,z],[x+s*3.56,5.34,z]],.14,.11,5,silver,METAL);
    }
  }

  for (let i = -12; i <= 12; i++) k.box(4.6*i,.334,49.7,.14,.028,20,basalt);
  for (const x of [-47,-34,-21,21,34,47]) {
    k.box(x,.73,50,9,.82,4,basalt);
    k.box(x,1.17,50,9.35,.21,4.29,chalk);
    k.box(x,1.4,50,8.5,.58,3.48,0x456c4d);
    k.box(x,.76,52.53,7,.21,1.04,bronze);
    for (const t of sides) k.box(x+t*2.95,.51,52.53,.4,.4,.75,ink,METAL);
    k.box(x,4.54,47.21,.21,8.44,.21,ink,METAL);
    k.box(x,8.76,47.21,3.5,.23,.86,ink,METAL);
    k.box(x,8.59,47.21,3.38,.14,.81,ice,LAMP);
  }
  return k;
}

function lagunilla() {
  const k = new Model(), teal = 0x186460, brick = 0x954c39;
  const canvas = [0xd63954,0x079c94,0xffaa23,0x2b75ae,0xc52377,0xef5c29,0x63a145];
  k.box(0,.13,0,98,.26,70,0xb1a594);
  k.box(0,2.27,0,81,4.02,53,0x45403a);
  k.box(0,4.39,0,84,.34,56,brick);

  // Each umbrella drains at its centre. The raised midpoints of the four
  // edges draw a continuous sequence of scallops along both streets.
  const divisions = 6;
  for (let col = 0; col < 6; col++) for (let row = 0; row < 4; row++) {
    const x = col*14-35, z = row*14-21;
    const shell = (i: number,j: number): Point => {
      const u = i*2/divisions-1, v = j*2/divisions-1;
      return [x+7*u,6.35+3.4*(u*u+v*v-2*u*u*v*v),z+7*v];
    };
    // Share vertices within a shell. Its analytic slope gives a smooth
    // concrete surface while keeping a crease along each adjoining bay.
    const tint = new Color((col+row)%2 ? 0xe1ddcc : 0xd6d4c9).toArray().map(v => Math.round(Math.sqrt(v)*255));
    const stride = divisions+1;
    for (let i = 0; i <= divisions; i++) for (let j = 0; j <= divisions; j++) {
      const u = i*2/divisions-1, v = j*2/divisions-1;
      const nx = -6.8*u*(1-2*v*v), nz = -6.8*v*(1-2*u*u);
      const scale = 127/Math.hypot(nx,7,nz), p = k.pos.length/3;
      k.pos.push(...shell(i,j));
      k.nor.push(nx*scale,7*scale,nz*scale);
      k.tone.push(...tint,0);
      if (i && j) {
        k.idx.push(p-stride-1,p-stride,p,p-stride-1,p,p-1);
      }
    }
    const edge = (point: (j: number) => Point) => {
      for (let i = 0; i < divisions; i++) {
        const a = point(i), b = point(i+1);
        const lower: Point = [a[0],a[1]-.26,a[2]], upper: Point = [b[0],b[1]-.26,b[2]];
        k.quad(ivory,WASH,lower,upper,b,a);
        k.quad(0x85a7a6,WARM,[a[0],4.55,a[2]],[b[0],4.55,b[2]],upper,lower);
        if (i%2 === 0) k.box(a[0],(4.55+lower[1])/2,a[2],.15,lower[1]-4.55,.15,teal,METAL);
      }
    };
    if (row === 3) edge(i => shell(i,divisions));
    if (row === 0) edge(i => shell(divisions-i,0));
    if (col === 5) edge(i => shell(divisions,divisions-i));
    if (col === 0) edge(i => shell(0,i));
  }

  // Run a row of stalls around each elevation. Recessed gates separate
  // the two banks of striped canvas on the long sides of the hall.
  for (let side = 0; side < 4; side++) {
    const angle = side*PI/2, c = cos(angle), s = sin(angle);
    const bays = side%2 ? 8 : 12, depth = side%2 ? 42 : 28;
    const at = (u: number,y: number,out: number): Point =>
      [c*u+s*(depth+out),y,c*(depth+out)-s*u];
    const box = (u: number,y: number,out: number,w: number,h: number,d: number,color: number,kind = 0,pitch = 0) =>
      k.box(...at(u,y,out),w,h,d,color,kind,angle,pitch);
    box(0,4.14,0,bays*7,.17,.37,amber,LAMP);
    box(0,5.13,.04,bays*7,.16,.21,teal,METAL);
    for (let i = 0; i < bays; i++) {
      const x = (i+.5-bays/2)*7;
      box(x-3.5,2.24,-.16,.42,3.96,.55,chalk);
      if (bays === 12 && Math.abs(x) < 7) {
        box(x,2.18,-1.39,6.62,3.84,.32,teal,METAL);
        for (const t of [-2,0,2]) box(x+t,2.1,-1.18,1.72,3.67,.15,0x3c6263,HALL);
        continue;
      }
      const color = canvas[(i*3+side*4)%canvas.length];
      box(x,2.17,-1.36,6.6,3.82,.34,i%2 ? teal : brick);
      box(x,3.86,.27,5.66,.12,.16,amber,LAMP);
      box(x,3.41,1.37,6.8,.12,4.73,color,0,.22);
      box(x,2.73,3.67,6.8,.38,.1,color);
      for (let j = -3; j <= 3; j++) {
        const u = x+j*.92;
        const stripe = (dx: number,out: number) => at(u+dx,3.488-(out-1.37)*Math.tan(.22),out);
        k.quad(ivory,0,stripe(-.108,3.66),stripe(.108,3.66),stripe(.108,-.92),stripe(-.108,-.92));
      }
      for (const t of sides) box(x+t*3.21,1.6,3.45,.09,2.68,.09,ink,METAL);
      box(x,.72,1.86,5.86,.92,1.54,0x86543c);
      box(x,1.21,1.86,6,.12,1.72,chalk);
      for (let j = -2; j <= 2; j++) {
        box(x+1.14*j,1.44,1.86,1.02,.34,1.34,canvas[(i+side+j+7)%canvas.length]);
      }
    }
    if (bays === 12) {
      box(0,3.88,1.51,14.3,.34,5.72,teal,METAL);
      box(0,4.99,3.98,16.67,2.12,.58,brick);
      sign(k,"LA LAGUNILLA",4.99,c*(depth+4.31),.293,c);
      for (const t of sides) box(t*6.61,2,3.62,.33,3.48,.33,chalk);
    }
  }
  return k;
}

// The loader mounts replacements at the baked x,z, even for Buenavista
// whose old centre lies north of the region. Apply the survey correction
// to the child in local axes, before the registry turns the whole group.
function replacement(site: Omit<V2LandmarkSpec,"build">, x: number, z: number, model: () => Model): V2LandmarkSpec {
  return {
    ...site,
    build(T, context) {
      const group = new T.Group(), mesh = finish(T,model());
      group.name = site.name;
      if (context?.project) {
        const target = context.project(site.lat,site.lon);
        mesh.position.set(target.x-x,0,target.z-z).applyAxisAngle(new T.Vector3(0,1,0),-(site.heading ?? 0));
      }
      group.add(mesh);
      return { group };
    },
  };
}

export const landmarks = [
  replacement({ id: "torre_pemex_anzures", replaces: "torre_ejecutiva_pemex", name: "Torre Ejecutiva Pemex",
    district: "Anzures", lat: 19.4394, lon: -99.1748, heading: -32.0801*PI/180, radius: 88 }, -758.9,-1336.6,pemex),
  replacement({ id: "adoratorio_ehecatl_quetzalcoatl", replaces: "piramide_ehecatl_pino_suarez",
    name: "Pirámide de Ehécatl (Metro Pino Suárez)", district: "Centro Histórico", lat: 19.4253, lon: -99.1331,
    radius: 68 }, 3670.1,190.09,ehecatl),
  replacement({ id: "buenavista_tren_suburbano", replaces: "estacion_buenavista", name: "Estación Buenavista (Tren Suburbano)",
    district: "Buenavista", lat: 19.4457, lon: -99.1525, heading: -10.3*PI/180, radius: 234 }, 1635.38,-2212.21,buenavista),
  replacement({ id: "mercado_de_la_lagunilla", replaces: "mercado_lagunilla", name: "Mercado de la Lagunilla",
    district: "La Lagunilla", lat: 19.4437, lon: -99.1355, heading: -5.4*PI/180, radius: 166 }, 3476.96,-1880.91,lagunilla),
] satisfies V2LandmarkPack;

export default landmarks;
