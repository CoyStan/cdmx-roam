import { Color } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos, hypot } = Math, TAU = 2 * PI;
const STONE = 1, BRONZE = 2, LAMP = 3, IRON = 4, PIER = 5, POOL = 6, SPRAY = 7, LATTICE = 8;
const cream = 0xede0c7, limestone = 0xccb89b, sand = 0xad9279, basalt = 0x514b49;
const bronze = 0x62533e, verdigris = 0x49675b, brass = 0xc39957, iron = 0x253839, amber = 0xffd389;
const lionsName = "Puerta de los Leones (Entrada Principal Chapultepec)";
const zooName = "Zoológico de Chapultepec · Arco de Entrada y Aviario";
const fountainName = "Fuente Monumental de Nezahualcóyotl";
const tribuneName = "Tribuna Monumental (Monumento al Escuadrón 201)";

class Model extends Kit {
  private tint = new Color();

  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2];
    const u = c[0]-a[0], v = c[1]-a[1], w = c[2]-a[2];
    const nx = y*w-z*v, ny = z*u-x*w, nz = x*v-y*u;
    const scale = 127/hypot(nx,ny,nz), first = this.pos.length/3;
    const { r, g, b: blue } = this.tint.setHex(hex);
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx*scale,ny*scale,nz*scale);
      this.tone.push(255*Math.sqrt(r),255*Math.sqrt(g),255*Math.sqrt(blue),kind);
    }
    this.idx.push(first,first+1,first+2);
    if (d) this.idx.push(first,first+2,first+3);
  }

  // Sweep a rectangular section in plan for the theatre or in elevation for the gate.
  arc(inner: number, outer: number, lo: number, hi: number, start: number, end: number,
      steps: number, hex: number, kind: number, spring?: number) {
    const corner = (i: number, j: number): Point => {
      const a = start+(end-start)*i/steps, r = j < 2 ? outer : inner;
      const depth = j === 0 || j === 3 ? lo : hi;
      return spring === undefined ? [r*cos(a),depth,-r*sin(a)] : [r*cos(a),spring+r*sin(a),depth];
    };
    for (let i = 0; i < steps; i++) for (let j = 0; j < 4; j++) {
      const next = (j+1)%4;
      this.face(hex,kind,corner(i,j),corner(i+1,j),corner(i+1,next),corner(i,next));
    }
    if (end-start === TAU) return;
    this.face(hex,kind,corner(0,0),corner(0,1),corner(0,2),corner(0,3));
    this.face(hex,kind,corner(steps,3),corner(steps,2),corner(steps,1),corner(steps,0));
  }
}

// One indexed batch per site. The loader supplies projection, elevation and yaw.
function finish(THREE: Three, name: string, k: Model) {
  const material = dress(new THREE.MeshStandardMaterial(), "chapultepec-bosque-icons", shader => {
    const varyings = `
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vKind;`;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 tone; ${varyings}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vKind = floor(tone.a * 255. + .5);
        vLocal = position;
        vFace = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>${varyings}`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.), warm = vec3(1., .56, .21);
        float rough = .82, metal = 0., y = vLocal.y;
        vec2 p = vLocal.xz;
        if (vKind == ${STONE}. || vKind == ${PIER}.) {
          float wash = .14 + 1.3 * exp(-.17 * y) * (1. - abs(vFace.y));
          if (vKind == ${PIER}.) {
            vec3 d = vec3(abs(p.x) - 10., y - 4.1, abs(p.y) - 2.22);
            wash += 3.6 / (1. + 2.2 * dot(d,d));
          }
          glow = warm * paint * wash;
        } else if (vKind == ${LAMP}.) {
          glow = 4.1 * paint;
        } else if (vKind == ${BRONZE}.) {
          metal = .62; rough = .39;
          glow = warm * (.13 + .48 * max(-vFace.y, 0.)) * (.62 + paint.r);
        } else if (vKind == ${IRON}. || vKind == ${LATTICE}.) {
          metal = .48; rough = .35;
          if (vKind == ${LATTICE}.) glow = vec3(.41,.58,.6) * (.28 + exp(-.12*y));
        } else if (vKind == ${POOL}.) {
          float ripple = sin(3.7*p.x + 2.3*p.y + 1.6*uTime)
                       + sin(6.1*p.y - 1.9*uTime + sin(p.x));
          float shimmer = smoothstep(1.25, 2., ripple);
          paint *= 1. + .13*ripple;
          paint += vec3(.22,.38,.39)*shimmer;
          rough = .14 + .03*ripple; metal = .32;
          // Submerged lamps run along both spillways, with broken reflections.
          vec2 d = vec2(mod(p.x+2.5,5.)-2.5, abs(p.y)-5.5);
          glow = .42*paint + warm*(1.5 + .3*ripple + shimmer)*exp(-.56*dot(d,d));
        } else if (vKind == ${SPRAY}.) {
          float foam = .55 + .28*sin(12.*y + 8.*uTime + p.x*21.);
          rough = .16; glow = vec3(.36,.68,.62)*foam;
          paint *= .6 + foam;
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uNight * glow;");
  });
  const group = new THREE.Group(), mesh = new THREE.Mesh(k.geometry(),material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

// The two animals recline on the pedestals, with muzzles turned towards the avenue.
function lion(k: Model, side: number) {
  const at = (x: number, y: number, z: number): Point => [side*(10+x),6.86+y,z];
  const dark = 0x302e26, highlight = 0x827154;
  k.pipe([at(1.73,.71,0),at(.28,.75,0),at(-1.1,1,0)],.72,.84,12,verdigris,BRONZE);
  k.ball(...at(1.65,.74,0),.88,10,6,bronze,BRONZE,.86);
  for (const s of [-1,1]) {
    k.ball(...at(1.37,.59,s*.49),.66,9,5,verdigris,BRONZE,.89);
    k.pipe([at(1.76,.32,s*.58),at(.56,.22,s*.69)],.34,.19,8,bronze,BRONZE);
    k.ball(...at(.51,.21,s*.67),.31,8,4,bronze,BRONZE,.65);
    const reach = s > 0 ? -2.64 : -2.36;
    k.pipe([at(-1.21,1.16,s*.46),at(-1.06,.39,s*.57),at(reach,.23,s*.56)],.42,.21,9,bronze,BRONZE);
    k.ball(...at(reach,.22,s*.56),.36,9,5,verdigris,BRONZE,.65);
    for (let j = -1; j <= 1; j++) k.ball(...at(reach-.24,.14,s*.56+j*.17),.125,6,4,highlight,BRONZE);
  }
  k.pipe([at(2,.99,0),at(2.48,.58,.29),at(2.35,.16,.86),at(1.69,.12,1.13),at(.9,.14,1.08)],
    .13,.078,7,verdigris,BRONZE);
  k.ball(...at(.8,.16,1.08),.18,7,4,bronze,BRONZE,.73);
  k.ball(...at(-1.23,1.6,0),.98,12,8,bronze,BRONZE,1.17);
  // Layered mane locks surround a raised brow, paired whisker pads and chin.
  const head = (u: number, y: number, out: number) => at(-1.54+.6*u-.8*out,y,.17+.8*u+.6*out);
  for (let i = 0; i < 17; i++) {
    const a = i*TAU/17, dx = cos(a), dy = sin(a);
    k.pipe([head(.65*dx,1.97+.67*dy,.05),head(.83*dx,1.82+.76*dy,.17),
      head(1.03*dx,1.44+.89*dy,-.11)],.235,.042,6,i%2 ? bronze : verdigris,BRONZE);
  }
  k.ball(...head(0,2.01,.32),.65,12,8,verdigris,BRONZE,1.1);
  for (const s of [-1,1]) {
    k.ball(...head(.49*s,2.52,.12),.21,8,5,bronze,BRONZE,1.21);
    k.ball(...head(.28*s,2.1,.886),.086,7,4,dark,BRONZE);
    k.pipe([head(.48*s,2.27,.67),head(.11*s,2.2,.98)],.12,.081,6,highlight,BRONZE);
    k.ball(...head(.168*s,1.81,.95),.227,9,5,highlight,BRONZE,.92);
  }
  k.ball(...head(0,1.96,1.09),.172,8,5,dark,BRONZE,.72);
  k.ball(...head(0,1.56,.84),.295,9,5,bronze,BRONZE,.7);
}

function sconce(k: Model, x: number, s: number) {
  const z = s*2.22;
  k.disc(x,3.17,1.61*s,.37,12,bronze,BRONZE,s);
  k.pipe([[x,3.15,s*1.59],[x,3.04,s*2.05],[x,3.23,z],[x,3.52,z]],.093,.068,7,iron,IRON);
  k.lathe(x,z,[[.07,3.39],[.33,3.58],[.33,3.66]],6,iron,IRON);
  k.lathe(x,z,[[.29,3.66],[.43,4.45]],6,amber,LAMP);
  k.lathe(x,z,[[.44,4.45],[.51,4.52],[.24,4.69],[.08,4.87],[0,4.92]],6,iron,IRON);
  for (let j = 0; j < 6; j++) {
    const a = j*PI/3;
    k.pipe([[x+.29*cos(a),3.66,z+.29*sin(a)],[x+.43*cos(a),4.46,z+.43*sin(a)]],.033,.032,4,iron,IRON);
  }
}

function lions(THREE: Three) {
  const k = new Model();
  for (const side of [-1,1]) {
    const x = side*10;
    k.box(x,3.53,0,5.55,4.64,3.18,limestone,PIER);
    for (const [y,h,w,d,color] of [
      [.21,.74,7.5,4.9,basalt],[.8,.44,6.92,4.22,sand],[1.18,.32,6.46,3.98,cream],
      [1.46,.24,6.02,3.67,sand],[5.48,.23,5.96,3.62,cream],[5.82,.46,6.24,3.81,sand],
      [6.17,.24,6.76,4.19,cream],[6.41,.24,7.16,4.48,limestone],[6.63,.2,6.66,3.9,sand],
    ]) k.box(x,y,0,w,h,d,color,PIER);
    k.box(x,6.795,0,6.36,.13,3.3,bronze,BRONZE);
    for (const s of [-1,1]) {
      sconce(k,x,s);
      for (const t of [-1,1]) {
        const u = x+2.34*t;
        k.box(u,3.45,1.61*s,.67,3.8,.36,sand,PIER);
        for (const y of [1.74,5.18]) k.box(u,y,1.63*s,.88,.29,.53,cream,PIER);
        for (let j = -1; j <= 1; j++) k.box(u+j*.19,3.46,1.8*s,.086,3.06,.062,limestone,PIER);
      }
      for (let j = -6; j <= 6; j++) k.box(x+j*.46,6.01,1.97*s,.26,.24,.27,cream,PIER);
    }
    lion(k,side);
    // Spearhead railings terminate at low secondary piers, leaving the centre open.
    const end = side*23;
    k.box(end,1.92,0,1.68,4.12,1.62,limestone,STONE);
    k.box(end,4.1,0,2,.33,1.94,cream,STONE);
    k.ball(end,4.62,0,.46,9,6,bronze,BRONZE);
    for (const y of [.39,2.76,3.11]) k.box(side*17.5,y,0,9.8,.14,.22,iron,IRON);
    for (let i = 0; i < 23; i++) {
      const u = side*(12.97+.4*i);
      k.box(u,1.82,0,.077,3.36,.077,iron,IRON);
      k.lathe(u,0,[[.048,3.43],[.128,3.58],[0,3.89]],4,brass,BRONZE);
    }
  }
  return finish(THREE,lionsName,k);
}

function canopy(k: Model, x: number, z: number, h: number) {
  k.pipe([[x,-.22,z],[x+.31,h*.53,z],[x-.3,h*.84,z+.2]],.56,.19,7,0x68523c);
  for (let i = 0; i < 5; i++) {
    const a = i*2.4+x, r = i === 4 ? 0 : h*.17;
    const crown: Point = [x+r*cos(a),h*(.61+.068*i),z+r*sin(a)];
    k.pipe([[x+.2,h*.41,z],crown],.25,.083,5,0x574635);
    k.ball(...crown,h*.214,7,4,[0x304e36,0x44663a,0x637e45,0x597740,0x748746][i],0,1.16);
  }
}

function aviary(k: Model) {
  const z = -30, r = 19, white = 0xe8f1e9;
  k.lathe(0,z,[[19.6,-.2],[19.6,.74],[18.45,.74],[18.45,.1],[0,.1]],48,0x667854);
  k.lathe(0,z,[[19.25,3.79],[19.25,4.1],[18.83,4.1],[18.83,3.79],[19.25,3.79]],48,white,LATTICE);
  for (let i = 0; i < 32; i++) {
    const a = TAU*i/32, x = r*cos(a), depth = z+r*sin(a);
    k.pipe([[x,.7,depth],[x,4,depth]],.17,.115,6,white,LATTICE);
    if (i%4 === 0) k.ball(x,3.86,depth,.26,6,4,amber,LAMP);
  }
  // Project four subdivided octahedron faces onto a hemisphere. Each patch
  // owns its starting meridian and leaves its ending meridian to the next.
  const n = 8;
  for (let q = 0; q < 4; q++) {
    const a = q*PI/2;
    const node = (i: number, j: number): Point => {
      const y = n-i-j, scale = r/hypot(i,j,y);
      return [scale*(i*cos(a)-j*sin(a)),4+y*scale,z+scale*(i*sin(a)+j*cos(a))];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < n-i; j++) {
      const p = node(i,j), b = node(i+1,j), c = node(i,j+1);
      k.pipe([p,b],.115,.115,5,white,LATTICE);
      k.pipe([b,c],.102,.102,5,white,LATTICE);
      if (i > 0) k.pipe([p,c],.115,.115,5,white,LATTICE);
    }
  }
  k.ball(0,23,z,.42,8,4,white,LATTICE);
  for (const s of [-1,1]) {
    canopy(k,23*s,-10,16+s);
    canopy(k,24*s,-29,20-s);
    canopy(k,15*s,-48,18+s);
    canopy(k,7*s,-33,11+s);
  }
}

function zoo(THREE: Three) {
  const k = new Model(), spring = 4.35;
  aviary(k);
  k.box(0,.035,-4.9,10,.14,15.6,0xb7a689);
  // Recessed archivolt, individual wedge stones and a projecting keystone.
  k.arc(4.86,6.49,-.88,.88,0,PI,38,sand,STONE,spring);
  for (let i = 0; i < 19; i++) {
    const keystone = i === 9, depth = keystone ? 1.32 : 1.05;
    k.arc(keystone ? 4.52 : 4.78,keystone ? 6.99 : 6.4,-depth,depth,
      PI*i/19+.004,PI*(i+1)/19-.004,2,i%2 ? cream : limestone,STONE,spring);
  }
  k.arc(6.44,6.71,-.98,.98,0,PI,38,cream,STONE,spring);
  k.arc(4.61,4.8,-.92,.92,0,PI,38,iron,IRON,spring);
  k.arc(4.55,4.62,.69,.81,0,PI,32,amber,LAMP,spring);
  // An iron fanlight over the walk-through opening, with a gilded paw seal.
  k.box(0,spring,0,9.69,.19,.21,iron,IRON);
  k.arc(1.31,1.45,-.11,.11,0,PI,16,iron,IRON,spring);
  for (let i = 1; i < 16; i++) {
    const a = i*PI/16;
    k.pipe([[1.35*cos(a),spring+1.35*sin(a),0],[4.65*cos(a),spring+4.65*sin(a),0]],.055,.072,5,iron,IRON);
  }
  k.disc(0,5.57,.18,1.12,24,iron,IRON);
  k.disc(0,5.57,-.12,1.12,24,iron,IRON,-1);
  k.arc(1.08,1.17,-.12,.18,0,TAU,24,brass,BRONZE,5.57);
  k.disc(0,5.32,.2,.43,12,brass,BRONZE);
  for (const s of [-1,1]) {
    k.disc(s*.53,5.79,.2,.164,9,brass,BRONZE);
    k.disc(s*.204,6.09,.2,.19,9,brass,BRONZE);
    k.box(s*5.63,2.07,0,1.78,4.5,1.99,limestone,STONE);
    k.box(s*5.63,.43,0,2.26,1.04,2.47,sand,STONE);
    k.box(s*5.63,4.19,0,2.32,.36,2.51,cream,STONE);
    for (let j = 0; j < 5; j++) k.box(s*5.63,1.29+.59*j,0,1.86,.55,2.05,j%2 ? limestone : cream,STONE);
    k.box(s*5.63,2.81,1.11,.52,1.36,.24,iron,IRON);
    k.box(s*5.63,2.81,1.25,.31,1.09,.11,amber,LAMP);
    k.box(s*13.82,2,0,1.4,4.25,1.4,limestone,STONE);
    k.box(s*13.82,4.09,0,1.75,.3,1.75,cream,STONE);
    k.ball(s*13.82,4.57,0,.38,8,4,amber,LAMP);
    for (const y of [.22,2.59,3.18]) k.box(s*9.81,y,0,6.81,.14,.19,iron,IRON);
    for (let j = 0; j < 17; j++) {
      const u = s*(6.62+j*.394);
      k.box(u,1.79,0,.087,3.51,.1,iron,IRON);
      k.lathe(u,0,[[.04,3.42],[.11,3.58],[0,3.83]],4,brass,BRONZE);
    }
  }
  return finish(THREE,zooName,k);
}

// Paired reliefs share one stone core. Each face has its own projecting
// cheek planes, ear spools, stepped brow and fan of carved feathers.
function monolith(k: Model, x: number, scale: number, rank: number) {
  const rock = [0x78695d,0x8e7a67,0x766558][rank], shadow = 0x453d38, edge = 0xb79b7a;
  const h = 2.55, w = 3.08*scale;
  k.box(x,h+3.47*scale,0,w,6.94*scale,2.14*scale,rock,STONE);
  k.box(x,h+6.95*scale,0,w+.29,.27*scale,2.38*scale,sand,STONE);
  for (const side of [-1,1]) {
    const at = (u: number, v: number, d: number): Point => [x+side*u*scale,h+v*scale,side*d*scale];
    const cut = (u: number, v: number, d: number, width: number, height: number, depth: number, color: number) =>
      k.box(...at(u,v,d),width*scale,height*scale,depth*scale,color,STONE);
    cut(0,3.68,1.09,2.34,2.84,.33,shadow);
    cut(0,3.69,1.25,1.72,2.38,.44,rock);
    cut(0,4.97,1.33,2.84,.37,.57,edge);
    cut(0,5.34,1.16,2.62,.29,.39,shadow);
    cut(0,3.75,1.63,.31,1.04,.48,edge);
    cut(0,2.92,1.53,1.04,.23,.31,shadow);
    cut(0,2.66,1.49,.87,.21,.23,sand);
    for (const s of [-1,1]) {
      cut(s*.52,4.39,1.55,.92,.23,.32,sand);
      cut(s*.5,4.13,1.49,.45,.15,.09,shadow);
      const ridge = at(s*.65,3.58,1.81);
      const corners = [at(s*.16,3.13,1.45),at(s*.86,3.14,1.45),at(s*.86,3.96,1.45),at(s*.16,3.96,1.45)];
      for (let j = 0; j < 4; j++) {
        const a = corners[j], b = corners[(j+1)%4];
        k.face(j%2 ? rock : sand,STONE,s > 0 ? a : b,s > 0 ? b : a,ridge);
      }
      k.disc(...at(s*1.18,3.53,1.3),.32*scale,10,edge,STONE,side);
      k.disc(...at(s*1.18,3.53,1.32),.18*scale,10,shadow,STONE,side);
      for (let j = 0; j < 3; j++) {
        cut(s*(.27+.39*j),2.09-.33*j,1.21,.68,.31,.38,j%2 ? rock : edge);
      }
      cut(s*1.16,.91,1.2,.34,1.18,.32,sand);
      cut(s*.71,.48,1.18,.65,.32,.36,sand);
    }
    for (let i = -3; i <= 3; i++) {
      const top = 7.14+(rank === 0 ? 1.72 : .56)-Math.abs(i)*.34;
      k.pipe([at(.32*i,5.39,1.21),at(.49*i,top-.28,1.08),at(.5*i,top,1.04)],
        .213*scale,.075*scale,5,i%2 ? rock : edge,STONE);
    }
  }
}

function fountain(THREE: Three) {
  const k = new Model(), water = 0x309b9b;
  // Two long mirrors flank a continuous raised channel and its basalt terraces.
  k.box(0,.02,0,45,.48,26,basalt);
  k.box(0,.39,0,43.8,.3,24.8,0x88796b,STONE);
  k.box(0,.675,0,41.8,.31,22.8,water,POOL);
  for (const s of [-1,1]) {
    k.box(0,.76,s*11.75,43.4,.52,.84,sand,STONE);
    k.box(s*21.28,.76,0,.84,.52,22.66,sand,STONE);
    for (let i = -10; i <= 10; i++) {
      k.box(2*i,1.072,s*11.75,1.96,.104,.92,i%2 ? limestone : sand,STONE);
    }
    for (let i = -5; i <= 5; i++) k.box(s*21.28,1.072,i*2.1,.92,.104,2.06,limestone,STONE);
  }
  for (let j = 0; j < 4; j++) {
    k.box(0,.98+.34*j,0,36-j*1.23,.35,7.9-.72*j,j%2 ? 0x695e52 : basalt,STONE);
  }
  k.box(0,2.27,0,31.7,.22,5.54,0x388883,POOL);
  k.box(0,2.42,0,30.9,.32,4.35,sand,STONE);
  for (let i = -2; i <= 2; i++) {
    const rank = Math.abs(i);
    monolith(k,i*5,1.46-.32*rank,rank);
  }
  for (const s of [-1,1]) {
    for (let i = -3; i <= 3; i++) {
      const x = i*5;
      k.box(x,2.32,s*2.77,2.26,.16,.18,basalt,STONE);
      // Each fall clears the stepped apron and lands above a submerged light.
      for (let j = -4; j <= 4; j++) {
        const arc: Point[] = [];
        for (let m = 0; m <= 4; m++) {
          const t = m/4;
          arc.push([x+.224*j*(1+.19*t),2.41+.33*t-1.93*t*t,s*(2.82+t*(2.68+.21*cos(j*3)))]);
        }
        k.pipe(arc,.108,.067,4,j%2 ? 0xbde9dc : 0x7acdcf,SPRAY);
      }
      for (let j = -2; j <= 2; j++) {
        k.ball(x+.49*j,.85,s*(5.51+.12*sin(i+j)),.32,6,3,0xafded4,SPRAY,.42);
      }
      k.box(x,1.23,s*3.61,1.15,.09,.21,amber,LAMP);
    }
  }
  return finish(THREE,fountainName,k);
}

function eagle(k: Model) {
  const y = 17.86;
  k.ball(0,y+1.05,0,.68,10,7,verdigris,BRONZE,1.66);
  k.pipe([[0,y+1.58,0],[-.16,y+2.12,.18],[-.43,y+2.29,.29]],.47,.31,9,bronze,BRONZE);
  k.ball(-.4,y+2.31,.29,.39,9,6,bronze,BRONZE);
  k.pipe([[-.63,y+2.34,.36],[-.99,y+2.27,.38],[-1.06,y+2.06,.39]],.16,.036,6,brass,BRONZE);
  for (const s of [-1,1]) {
    k.ball(-.56,y+2.41,.29+s*.32,.06,6,3,brass,BRONZE);
    k.pipe([[s*.31,y+.64,.2],[s*.4,y+.08,.29],[s*.42,y+.04,.68]],.16,.093,6,brass,BRONZE);
    // Two ridged layers of pinions fan up from each bent wing.
    const at = (u: number, h: number, d: number): Point => [s*u,y+h,d];
    k.pipe([at(.27,1.57,0),at(1.47,2.32,-.18),at(2.48,2.14,-.32)],.53,.29,9,verdigris,BRONZE);
    for (let row = 0; row < 2; row++) for (let i = 0; i < 11; i++) {
      const t = i/10, z = -.25+.39*row;
      const root = at(.36+1.61*t,1.1+1.14*t,z);
      const tip = at(1.74+2.74*t-.8*row,.29+3.38*t+.46*row,z-.27);
      const mid: Point = [(root[0]+tip[0])/2,(root[1]+tip[1])/2+.07,z];
      const edge: Point[] = [root,[mid[0],mid[1]-.29,z],tip,[mid[0],mid[1]+.29,z]];
      for (const face of [-1,1]) {
        const fold: Point = [mid[0],mid[1],z+.19*face];
        for (let j = 0; j < 4; j++) {
          const a = edge[j], b = edge[(j+1)%4];
          k.face(row ? verdigris : i%2 ? bronze : 0x716043,BRONZE,
            s*face > 0 ? a : b,s*face > 0 ? b : a,fold);
        }
      }
    }
  }
}

function tribune(THREE: Three) {
  const k = new Model();
  // The gallery faces the hill. Its concentric seating rises towards the back.
  k.lathe(0,0,[[10.08,-.21],[10.08,.18],[0,.18]],48,limestone);
  for (let i = 0; i < 7; i++) {
    k.arc(10+.92*i,10.92+.92*i,-.21,.45+.31*i,0,PI,42,i%2 ? limestone : 0xc3ae92,STONE);
  }
  k.arc(16.44,20.8,-.21,2.54,0,PI,42,cream,STONE);
  k.arc(19.63,20.68,2.54,3.87,0,PI,42,limestone,STONE);
  k.arc(19.5,20.82,3.87,4.06,0,PI,42,cream,STONE);
  for (let i = 0; i <= 14; i++) {
    const a = i*PI/14, x = 18.12*cos(a), z = -18.12*sin(a);
    k.box(x,2.8,z,1.69,.54,1.69,sand,STONE,a);
    k.lathe(x,z,[[.84,3.07],[.84,3.27],[.65,3.43],[.53,9.04],[.7,9.18],[.75,9.43]],14,cream,STONE);
    k.box(x,9.61,z,1.72,.38,1.72,limestone,STONE,a);
    k.box(16.96*cos(a),2.59,-16.96*sin(a),.29,.1,.87,amber,LAMP,a);
    if (i === 14) continue;
    const b = a+PI/28;
    k.box(19.56*cos(b),3.25,-19.56*sin(b),.17,.88,2.65,bronze,BRONZE,b);
    for (let j = -1; j <= 1; j++) {
      k.box(19.45*cos(b),3.25+j*.16,-19.45*sin(b),.07,.051,1.63-.17*Math.abs(j),brass,BRONZE,b);
    }
  }
  k.arc(16.97,20.32,9.8,10.12,0,PI,42,cream,STONE);
  k.arc(17.13,20.16,10.12,11.06,0,PI,42,limestone,STONE);
  k.arc(16.86,20.45,11.06,11.41,0,PI,42,cream,STONE);
  k.arc(17.01,17.13,10.89,11.02,0,PI,42,amber,LAMP);
  for (let i = 0; i < 56; i++) {
    const a = (i+.5)*PI/56;
    k.box(17.08*cos(a),10.42,-17.08*sin(a),.24,.52,.29,cream,STONE,a);
  }
  for (const s of [-1,1]) {
    k.box(s*18.5,6.16,.74,3.78,7.28,1.22,limestone,STONE);
    k.box(s*18.5,6.17,1.4,2.35,4.92,.19,bronze,BRONZE);
    for (let i = 0; i < 10; i++) {
      k.box(s*18.5,7.76-i*.36,1.52,i === 0 ? 1.72 : 1.23,.074,.061,brass,BRONZE);
    }
    for (let i = 0; i < 10; i++) {
      const h = 2.54-.24*i;
      k.box(s*18.5,h/2,1.61+i*.49,3.84,h,.49,i%2 ? limestone : cream,STONE);
    }
  }
  // A bronze dedication on the plinth, then a tapered shaft and an eagle in flight.
  for (let i = 0; i < 4; i++) k.box(0,.36+i*.35,0,7.6-i*.93,.36,7.6-i*.93,limestone,STONE);
  k.box(0,3.18,0,4.1,3.22,4.1,cream,STONE);
  k.box(0,3.17,2.06,3.52,2.28,.19,bronze,BRONZE);
  const bars = [[0,.7],[.34,.35],[.34,-.35],[0,-.7],[-.34,-.35],[-.34,.35],[0,0]];
  for (const [i,segments] of [[0,1,6,4,3],[0,1,2,3,4,5],[1,2]].entries()) {
    for (const j of segments) {
      const [x,y] = bars[j], horizontal = j%3 === 0;
      k.box((i-1)*1.04+x+(i === 2 ? -.34 : .14),3.17+y,2.18,horizontal ? .8 : .12,horizontal ? .12 : .7,.08,brass,BRONZE);
    }
  }
  k.pipe([[.77,3.66,2.18],[1.045,3.84,2.18]],.069,.069,5,brass,BRONZE);
  k.box(0,5.04,0,4.52,.5,4.52,limestone,STONE);
  k.lathe(0,0,[[1.98,5.29],[1.98,5.63],[1.55,5.95],[1.12,16.4],[1.67,16.86],
    [1.67,17.23],[1.31,17.31],[1.31,17.86],[0,17.86]],32,cream,STONE);
  for (const [y,r] of [[5.58,2],[16.97,1.69]]) k.lathe(0,0,[[r,y],[r,y+.089]],32,brass,BRONZE);
  for (let i = 0; i < 20; i++) {
    const a = i*TAU/20;
    k.pipe([[1.54*cos(a),5.96,1.54*sin(a)],[1.11*cos(a),16.4,1.11*sin(a)]],.091,.069,6,limestone,STONE);
  }
  eagle(k);
  return finish(THREE,tribuneName,k);
}

export const landmarks = [
  { id: "puerta_de_los_leones", name: lionsName, district: "Chapultepec", lat: 19.4237, lon: -99.1768, heading: 2.25, radius: 25, build: lions },
  { id: "zoologico_chapultepec", name: zooName, district: "Chapultepec", lat: 19.4235, lon: -99.1886, heading: .36, radius: 58, build: zoo },
  { id: "fuente_nezahualcoyotl", name: fountainName, district: "Chapultepec", lat: 19.4202, lon: -99.1869, heading: -.18, radius: 27, build: fountain },
  { id: "tribuna_escuadron_201", name: tribuneName, district: "Chapultepec", lat: 19.4193, lon: -99.1815, heading: PI, radius: 22, build: tribune },
] satisfies V2LandmarkPack;

export default landmarks;
