import { Color } from "three";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math, tau = 2 * PI, sides = [-1, 1];
const iron = 0x24292b, cream = 0xffe4b8, gold = 0xe9ac48, opal = 0xffe6b1;
const glass = 0x395458, cantera = 0xbd8872, ashlar = 0xe6b899, wood = 0x945332;
const PAVING = 13, BRICK = 14, WATER = 15, BLOOM = 16;

// Flat cutouts, arch soffits and letter strokes use the same packed vertex
// layout as the city's turned metalwork. Each catalog anchor is one draw.
class Site extends Kit {
  private tint = new Color();
  face(color: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
    const scale = 127 / Math.hypot(nx, ny, nz), first = this.pos.length / 3;
    const rgb = this.tint.setHex(color).toArray().map(v => Math.round(255 * Math.sqrt(v)));
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx*scale, ny*scale, nz*scale);
      this.tone.push(...rgb, kind);
    }
    this.idx.push(first, first+1, first+2);
    if (d) this.idx.push(first, first+2, first+3);
  }

  // A true opening with an intrados, recessed back and alternating voussoirs.
  arch(x: number, spring: number, z: number, r: number, depth: number, trim: number, color: number) {
    const point = (i: number, radius: number, offset: number): Point =>
      [x + radius*cos(i*PI/12), spring + radius*sin(i*PI/12), z + offset];
    for (let i = 0; i < 12; i++) {
      const a = point(i,r,0), b = point(i+1,r,0), c = point(i,r,-depth), d = point(i+1,r,-depth);
      const top = spring + r + trim;
      this.face(color, 0, b,a,[a[0],top,z],[b[0],top,z]);
      this.face(color, 0, c,d,[d[0],top,z-depth],[c[0],top,z-depth]);
      this.face(cantera, 0, a,b,d,c);
      const width = i === 5 || i === 6 ? trim * 1.3 : trim;
      this.face(i%2 ? ashlar : cream, 0, point(i,r,.04),point(i,r+width,.04),
        point(i+1,r+width,.04),point(i+1,r,.04));
    }
  }

  finish(T: Three, name: string, yaw = 0) {
    const group = new T.Group();
    group.name = name;
    group.rotation.y = yaw;
    const material = dress(new T.MeshStandardMaterial({ name, roughness: .8 }), "markets-plazas", s => {
      const varyings = "varying vec4 vFinish; varying vec3 vLocal, vAxis;";
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 tone; ${varyings}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vFinish = vec4(tone.rgb * tone.rgb, tone.a * 255.);
          vLocal = position; vAxis = normal;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        ${varyings}
        float speck(vec2 p) {
          vec3 q = fract(p.xyx * .1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }`)
        .replace("#include <color_fragment>", `
          float kind = floor(vFinish.a + .5), polish = .8, metal = 0.;
          vec3 tint = vFinish.rgb, warm = vec3(1.,.58,.25);
          vec3 glow = tint * warm * (.13 + .4 * exp(-.14 * vLocal.y));
          float u = abs(vAxis.x) > abs(vAxis.z) ? vLocal.z : vLocal.x;
          if (kind == ${PAVING}. || kind == ${BRICK}.) {
            vec2 q = kind == ${PAVING}. ? vLocal.xz / 1.16 : vec2(u * 2.8, vLocal.y * 7.);
            if (kind == ${BRICK}.) q.x += .5 * mod(floor(q.y), 2.);
            vec2 edge = .5 - abs(fract(q) - .5);
            float line = min(edge.x,edge.y);
            float fade = 1. - smoothstep(.12,.85,length(fwidth(q)));
            tint *= 1. + fade * (.28 * (speck(floor(q)) - .5) - .42 * (1. - smoothstep(.01,.04,line)));
            glow = tint * warm * (kind == ${PAVING}. ? .14 : .48);
          } else if (kind == ${CAT.GLASS}.) {
            polish = .16; metal = .3;
            glow = warm * (.57 + .41 * speck(floor(vec2(u*.63, vLocal.y*.27))));
          } else if (kind == ${CAT.GLOBE}.) {
            glow = tint * 4.2;
          } else if (kind == ${CAT.METAL}. || kind == ${CAT.GOLD}.) {
            metal = .57; polish = .33;
          } else if (kind == ${CAT.TRIM}.) {
            glow = tint * vec3(1.,.76,.5) * (.48 + .72 * exp(-.14 * vLocal.y));
          } else if (kind == ${WATER}.) {
            polish = .12; metal = .44;
            glow = tint * .57;
          } else if (kind == ${CAT.LEAF}. || kind == ${BLOOM}.) {
            vec2 patchCoord = vec2(u, vLocal.y + vLocal.z*.31) * 12.;
            tint *= .8 + .49 * speck(floor(patchCoord));
            glow = tint * (kind == ${BLOOM}. ? .68 : .24);
          }
          diffuseColor.rgb = tint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = polish;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
    });
    const mesh = new T.Mesh(this.geometry(), material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
}

// Channel letters in a 4 x 6 grid keep signs identical in headless builds.
const letters: Record<string,string> = {
  A: "002640 1333", C: "4536160501103041", D: "00063645413000", E: "46060040 0333",
  I: "0646 2620 0040", J: "0646 3631201001", L: "060040", M: "0006234640",
  N: "00064046", O: "010516364541301001", "Ó": "010516364541301001 2738",
  P: "00063645433303", R: "00063645433303 2340", S: "453616050413334241301001", T: "0646 2620",
};
function sign(k: Site, label: string, y: number, z: number, width: number, color: number) {
  const unit = width / (label.length*6 - 2);
  for (let i = 0; i < label.length; i++) {
    if (label[i] === " ") continue;
    for (const line of letters[label[i]].split(" ")) {
      for (let j = 2; j < line.length; j += 2) {
        const x = +line[j-2], h = +line[j-1], dx = +line[j] - x, dy = +line[j+1] - h;
        const length = Math.hypot(dx,dy);
        const at = (t: number, w: number): Point => [
          (6*i + x + (dx*t - dy*w)/length)*unit - width/2,
          y + (h - 3 + (dy*t + dx*w)/length)*unit, z,
        ];
        k.face(color, CAT.GLOBE, at(-.22,-.37), at(length+.22,-.37), at(length+.22,.37), at(-.22,.37));
      }
    }
  }
}

const fiesta = [0xfa427d, 0xffb71e, 0x12baad, 0xb765e3, 0xf44c2d, 0x86c841];
function garland(k: Site, z: number, y: number, span: number, count: number, paper = false) {
  const sag = span * .044, curve = (i: number) => (coshAt(i) - coshAt(0)) * sag;
  function coshAt(i: number) { return Math.cosh(2.6 * (i/count - .5)); }
  const cord: Point[] = [];
  for (let i = 0; i <= count; i++) {
    const x = span*(i/count - .5), h = y + curve(i);
    cord.push([x,h,z]);
    if (i === count) break;
    k.ball(x,h-.1,z,.105,5,2,opal,CAT.GLOBE,1.36);
    if (!paper) continue;
    // Cut a central diamond from each sheet and scallop the lower edge.
    const color = fiesta[(i + Math.abs(z)) % fiesta.length];
    const at = (u: number, v: number): Point =>
      [x + u*span/count, h + u*(curve(i+1)-curve(i)) - v, z + v*.17*sin(i*3.7)];
    const outer = [at(.1,0),at(.9,0),at(.9,.95),at(.1,.95)];
    const hole = [at(.35,.48),at(.5,.21),at(.65,.48),at(.5,.76)];
    for (let j = 0; j < 4; j++) {
      const n = (j+1)%4;
      k.face(color,BLOOM,outer[j],outer[n],hole[n],hole[j]);
      k.face(color,BLOOM,hole[j],hole[n],outer[n],outer[j]);
      const u = .1 + j*.2;
      k.face(color,BLOOM,at(u,.95),at(u+.2,.95),at(u+.1,1.12));
      k.face(color,BLOOM,at(u+.1,1.12),at(u+.2,.95),at(u,.95));
    }
  }
  k.pipe(cord,.026,.026,4,iron);
}

function garibaldi(T: Three) {
  const k = new Site(), jade = 0x19695c, coral = 0xc53439;
  k.box(0,.05,0,90,.1,52,0xc1b1a3,PAVING);
  for (const s of sides) {
    k.box(0,.106,s*23,86,.012,.55,0x755b54);
    k.box(s*43,.106,0,.55,.012,46,0x755b54);
    k.lathe(0,0,[[10+s*.16,.115],[10+s*.16+.15,.115]],48,0x78534a);
  }
  // The cantina faces south across the square, between two painted fondas.
  for (const i of [-1,0,1]) {
    const x = i*28, top = i ? 9.8 : 12.5, color = i < 0 ? 0xe48c32 : i ? 0x19a69d : coral;
    k.box(x,top/2,-20,27.96,top,12,color,CAT.TRIM);
    k.box(x,top,-20,28,.44,12.8,cream);
    k.box(x,top-.52,-13.88,28,.22,.45,gold);
    k.box(x,2.13,-13.88,28,4.26,.36,i ? 0x733635 : jade);
    k.box(x,4.46,-13.6,28,.36,1.5,cream);
    for (let j = -2; j <= 2; j++) {
      const bx = x + j*5.42;
      k.box(bx,2.12,-13.67,3.96,4.1,.14,ashlar);
      k.box(bx,2.04,-13.54,3.45,3.91,.16,glass,CAT.GLASS);
      k.box(bx,2.04,-13.42,.13,3.91,.14,wood);
      k.box(bx,3.25,-13.4,3.51,.14,.16,wood);
      k.box(bx,6.92,-13.92,2.85,3.47,.32,cream);
      k.box(bx,6.92,-13.72,2.46,3.14,.16,glass,CAT.GLASS);
      k.box(bx,6.92,-13.59,.12,3.14,.14,wood);
      k.box(bx,5.25,-13.36,3.52,.24,1.34,ashlar);
      k.box(bx,6.22,-12.79,3.32,.1,.1,iron);
      for (let b = -3; b <= 3; b++) k.box(bx+b*.54,5.76,-12.8,.055,.93,.06,iron);
      for (const s of sides) k.box(bx+s*1.62,5.95,-13.3,.09,.53,1.08,iron);
    }
  }
  k.box(0,10.18,-13.51,25,2.84,.55,0x53152d);
  for (const s of sides) {
    k.box(0,10.18+s*1.29,-13.19,24.7,.076,.1,0xff413e,CAT.GLOBE);
    k.disc(11.5*s,10.18,-13.17,.55,12,gold,CAT.GLOBE);
    k.disc(11.5*s,10.18,-13.16,.36,12,coral,0);
  }
  sign(k,"SALÓN TENAMPA",10.09,-13.16,20.1,opal);

  // Octagonal bandstand, flared copper roof, and paired notes on the rail.
  k.lathe(0,0,[[6.7,.1],[6.7,.38],[6.28,.38],[6.28,.67],[5.86,.67],[5.86,1],[0,1]],8,ashlar,0,PI/8);
  k.lathe(0,0,[[0,5.68],[6.63,5.68],[6.63,6.08],[5,6.35],[1.1,8.44],[0,8.75]],8,jade,CAT.METAL,PI/8);
  k.lathe(0,0,[[6.66,5.79],[6.66,5.95]],8,opal,CAT.GLOBE,PI/8);
  k.lathe(0,0,[[.64,8.47],[.51,8.98],[.17,9.18],[0,10]],8,gold,CAT.GOLD);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, b = a+PI/8, x = 5.12*sin(b), z = 5.12*cos(b);
    k.lathe(x,z,[[.29,1],[.29,1.66],[.15,1.85],[.12,5.2],[.39,5.67]],8,jade,CAT.METAL);
    k.ball(x,5.17,z,.23,7,4,opal,CAT.GLOBE);
    k.pipe([[6.63*sin(b),6.09,6.63*cos(b)],[5*sin(b),6.39,5*cos(b)],
      [1.1*sin(b),8.49,1.1*cos(b)]],.062,.043,5,gold,CAT.GOLD);
    if (i%4 === 0) continue;
    const at = (u: number, h: number): Point => [4.73*sin(a)+u*cos(a),h,4.73*cos(a)-u*sin(a)];
    for (const h of [1.26,2.42]) k.pipe([at(-2,h),at(2,h)],.075,.075,6,jade,CAT.METAL);
    for (const u of [-1,1]) {
      k.pipe([at(u-.38,1.5),at(u-.38,2.14),at(u+.38,2.32),at(u+.38,1.66)],.065,.065,5,gold,CAT.GOLD);
      for (const s of sides) k.ball(...at(u+s*.38-.1,1.57+s*.08),.18,6,3,gold,CAT.GOLD,.76);
    }
  }
  for (const z of [-11,-7,9,19]) {
    for (const s of sides) {
      k.lathe(s*37,z,[[.34,.1],[.34,.76],[.14,1],[.1,8.55]],7,iron,CAT.METAL);
      k.ball(s*37,8.61,z,.25,7,4,opal,CAT.GLOBE);
    }
    garland(k,z,8.42,74,28,true);
  }
  return k.finish(T,"Plaza Garibaldi",-4.6*PI/180);
}

function santoDomingo(T: Three) {
  const k = new Site(), red = 0x9a5142, bronze = 0x45605a;
  // The portales run north to south. Local +Z points across the square, east.
  k.box(0,.04,20,92,.08,56,0xb8a89a,PAVING);
  k.box(0,3,-2,91,6,11.8,red,BRICK);
  k.box(0,10,-.55,91,8,14.7,red,BRICK);
  for (const y of [6.1,13.64,14.28]) k.box(0,y,-.5,91.6,.33,15.3,ashlar);
  const bay = 6.4;
  for (let i = -7; i <= 7; i++) {
    const x = i*bay;
    k.box(x,1.7,6.25,1.1,3.4,1.1,cantera);
    for (const y of [.35,3.18]) k.box(x,y,6.25,1.36,.46,1.48,ashlar);
    if (i === 7) break;
    const c = x + bay/2;
    k.arch(c,3.4,6.8,2.65,1.1,.32,cantera);
    k.box(c,9.94,6.86,2.65,4.63,.35,ashlar);
    k.box(c,9.94,7.12,2.17,4.09,.23,glass,CAT.GLASS);
    k.box(c,9.94,7.26,.12,4.1,.15,iron);
    k.box(c,7.79,7.29,3.24,.28,1.25,cantera);
    for (const h of [8.32,8.93]) k.box(c,h,7.83,3.08,.08,.08,iron);
    for (const s of sides) k.box(c+s*1.47,8.38,7.83,.085,1.1,.085,iron);
    // Timber counters, letterpress flywheels and stacks of ivory paper.
    k.box(c,2.07,4,3.73,4.1,.23,glass,CAT.GLASS);
    k.box(c,1.02,5.3,3.86,.2,1.3,wood);
    k.box(c,.51,5.28,3.46,.93,.92,0x55312b);
    k.box(c+.9,1.26,5.5,1.06,.28,.74,cream);
    k.box(c-.65,1.61,5.3,.78,1.09,.48,iron,CAT.METAL);
    k.box(c-.65,1.95,5.6,1.12,.15,.87,iron);
    k.disc(c-1.08,1.62,5.84,.48,12,iron,CAT.METAL);
    k.disc(c-1.08,1.62,5.86,.32,12,0x8e6951,0);
    k.disc(c-1.08,1.62,5.89,.1,8,gold,CAT.GOLD);
    k.box(c,5.9,5.47,1.55,.12,.22,opal,CAT.GLOBE);
  }
  // Fuente de la Corregidora, with the seated Josefa and a folded letter.
  const z = 22;
  k.lathe(0,z,[[5,.08],[5,.27],[4.55,.27],[4.55,.76],[4.69,.86],[4.69,1],[4.19,1],[4.19,.57]],24,cantera);
  k.lathe(0,z,[[4.2,.78],[0,.78]],32,0x3d918c,WATER);
  k.lathe(0,z,[[2.15,.73],[2.15,1.03],[1.5,1.27],[1.2,2.53],[1.67,2.7],[1.67,2.95],[0,2.95]],8,ashlar,CAT.TRIM,PI/8);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4;
    const at = (r: number,y: number): Point => [r*sin(a),y,z+r*cos(a)];
    k.ball(...at(1.31,2.14),.19,6,3,bronze,CAT.METAL);
    k.pipe([at(1.44,2.14),at(2,2.27),at(2.56,2.1),at(3.08,1.61),at(3.5,.76)],.056,.032,5,0x9adad9,WATER);
  }
  k.box(0,3.59,z-.28,1.46,1.27,1.21,bronze,CAT.METAL);
  k.lathe(0,z+.69,[[.89,2.95],[.71,3.44],[.6,4.04],[.28,4.25]],10,bronze,CAT.METAL);
  k.lathe(0,z,[[.66,3.76],[.46,4.32],[.66,4.96],[.26,5.21]],10,bronze,CAT.METAL);
  k.ball(0,5.51,z+.07,.36,10,6,bronze,CAT.METAL,1.22);
  k.ball(0,5.58,z-.27,.26,7,4,bronze,CAT.METAL);
  for (const s of sides) k.pipe([[s*.55,4.94,z],[s*.72,4.39,z+.22],[s*.28,4.55,z+.77]],.18,.12,7,bronze,CAT.METAL);
  k.box(0,4.63,z+.79,.65,.48,.04,0xb7a277,CAT.GOLD,0,-.36);

  // Retain every original solid and its winding. The collider and offline
  // manifest both treat _panel -5 as decoration, including on the counters.
  const first = k.pos.length/3;
  printStalls(k,bay);
  corregidora(k,z);
  const built = k.finish(T,"Plaza de Santo Domingo",PI/2);
  const mesh = built.group.children[0];
  if (mesh instanceof T.Mesh) {
    const panels = new Int8Array(k.pos.length/3).fill(-5,first);
    mesh.geometry.setAttribute("_panel",new T.BufferAttribute(panels,1));
  }
  return built;
}

function printStalls(k: Site,bay: number) {
  const colors = [0x25655b,0xa23f2a,0x2b4867,0x743634,0x276568];
  const shops = ["COPIAS","TARJETAS","NOTAS","SELLOS","IMPRENTA","PAPEL","RECETARIOS",
    "COPIAS","IMPRENTA CHELO","CARTELES","TINTAS","DIPLOMAS","IMPRESOS","SELLOS"];
  const brown = 0x542922, ebony = 0x222933, straw = 0xe7c28a;
  function panel(x:number,y:number,z:number,w:number,h:number,color:number,kind=0) {
    const a=x-w/2,b=x+w/2,l=y-h/2,u=y+h/2;
    k.face(color,kind,[a,l,z],[b,l,z],[b,u,z],[a,u,z]);
  }
  for (const [i,name] of shops.entries()) {
    const x = (i-6.5)*bay, chelo = i===8;
    const paint = chelo ? 0x125177 : colors[i%colors.length], line = chelo ? 0xff7a32 : straw;
    // Painted shutters, a transom and pinned specimen sheets behind the
    // counter. Alternate open and rolled-down sections along the arcade.
    panel(x,2.12,4.13,3.66,3.98,paint);
    panel(x,2.15,4.15,3.39,1.97,i%3 ? 0x6f5950 : 0x486160);
    for (let j=0;j<6;j++) panel(x,1.34+j*.284,4.16,3.39,.033,ebony);
    for (const d of sides) panel(x+1.73*d,2.13,4.2,.073,3.91,brown);
    const samples = chelo ? 4 : i%3;
    for (let j=0;j<samples;j++) {
      const u = x+1.26-j*.71, h = 2.36+.14*sin(i+j);
      panel(u,h,4.21,.59,.84,j%2 ? 0xe4b465 : cream);
      panel(u,h+.26,4.22,.5,.12,paint);
      panel(u,h-.22,4.22,.39,.035,brown);
      k.disc(u,h,4.23,.12,6,colors[(i+j+2)%5],0);
      panel(u,h+.404,4.23,.14,.08,straw);
    }
    // Lift the existing channel letters off the wall. Chelo's H has two
    // straight stems with the same stroke weight as the other capitals.
    panel(x,3.6,4.22,3.83,.73,brown);
    panel(x,3.6,4.24,3.74,.66,paint,CAT.TRIM);
    for (const d of sides) panel(x,3.6+d*.277,4.26,3.53,.021,line,CAT.TRIM);
    const w = Math.min(3.35,(name.length*6-2)*.056);
    const start = k.pos.length;
    sign(k,name.replace("H"," "),3.6,4.27,w,cream);
    for (let p=start;p<k.pos.length;p+=3) {
      k.pos[p]+=x;
      k.tone[4*p/3+3]=CAT.TRIM;
    }
    if (chelo) {
      const unit=w/(name.length*6-2), h=x-w/2+(6*name.indexOf("H")+2)*unit;
      for (const d of sides) panel(h+2*d*unit,3.6,4.27,.74*unit,6.44*unit,cream,CAT.TRIM);
      panel(h,3.6,4.27,4*unit,.74*unit,cream,CAT.TRIM);
    }

    // Aged drawer fronts, a paper band and several runs waiting for pickup.
    for (const d of sides) {
      panel(x+.83*d,.55,5.75,1.55,.59,wood);
      panel(x+.83*d,.55,5.76,1.46,.5,0x64392e);
      panel(x+.83*d,.64,5.77,.31,.079,0xb5793d,CAT.METAL);
    }
    panel(x,1.055,5.956,3.79,.029,straw);
    for (const y of [1.17,1.33,1.37]) panel(x+.9,y,5.881,1.05,.012,0xb68a5a);
    panel(x+.74,1.26,5.892,.18,.276,paint);
    const thick = .095+.046*(i%4);
    k.box(x+.88,1.4+thick/2,5.47,.87,thick,.62,i%2 ? 0xffb34e : 0xf8ead2,0,.09);
    k.box(x+.89,1.41+thick,5.47,.87,.022,.62,paint,0,.09);
    if (chelo || i%2) {
      k.box(x+.22,1.235,5.48,.2,.23,.25,0x194076);
      k.box(x+.22,1.365,5.48,.215,.035,.26,gold,CAT.METAL);
      panel(x+.22,1.235,5.613,.14,.1,cream);
    }
    // A six-spoke flywheel, brass pin and lacquered red pull on the press.
    const u=x-1.08;
    k.disc(u,1.62,5.864,.306,14,0x2c2827,0);
    for (let j=0;j<6;j++) {
      const a=j*PI/3+i*.39;
      const at=(r:number,w:number):Point=>[u+r*cos(a)-w*sin(a),1.62+r*sin(a)+w*cos(a),5.876];
      k.face(0x9d7652,CAT.METAL,at(.075,-.037),at(.322,-.026),at(.322,.026),at(.075,.037));
    }
    k.disc(u,1.62,5.896,.047,7,iron,CAT.METAL);
    panel(x-.345,2.007,5.895,.49,.029,gold,CAT.METAL);
    panel(x-.495,1.59,5.55,.34,.23,0xb87c3e,CAT.METAL);
    panel(x-.495,1.59,5.56,.28,.16,ebony);
    const end:Point=[x-.12+(i%3)*.064,2.27+(i%2)*.115,5.73];
    k.pipe([[x-.49,1.86,5.53],end],.036,.025,5,iron,CAT.METAL);
    k.ball(...end,.071,6,3,0xcb4325);
    // Narrow ironwork and deep blue-green shutters above the arcade.
    panel(x,10.87,7.345,2.16,.11,iron);
    for (const d of [-1.08,-.54,0,.54,1.08]) panel(x+d,8.414,7.85,.046,1.015,iron);
    if (i%3!==1) {
      const u=x+(i%2 ? 1 : -1)*.73;
      panel(u,9.99,7.36,.69,3.92,0x33564c);
      for (let j=0;j<7;j++) panel(u,8.36+.51*j,7.38,.6,.055,0x203c36);
    }
  }
}

function corregidora(k: Site,z: number) {
  const dark = 0x263c39, bronze = 0x48675e, green = 0x66877b, high = 0x829984;
  // Pleats fan out over the seated knees, moving across the skirt towards
  // the foot of the pedestal. Alternate folded and sunlit facets.
  const rows = [[2.96,.912,-.06],[3.41,.768,.01],[3.93,.668,.105],[4.09,.574,.078],[4.233,.36,.02]];
  function skirt(i:number,j:number):Point {
    const [h,r,shift]=rows[j], a=i*.154+shift;
    const w=r+(i%2 ? 0 : .083);
    return [w*sin(a),h,z+.69+w*cos(a)];
  }
  for (let i=-10;i<10;i++) for (let j=0;j<rows.length-1;j++) {
    k.face(i%2 ? bronze : 0x57776a,CAT.METAL,skirt(i,j),skirt(i+1,j),skirt(i+1,j+1),skirt(i,j+1));
  }
  // Swept hair around the forehead and a separate chignon at the nape.
  function hair(i:number,t:number):Point {
    const a=i*PI/9;
    const edge=-.38+Math.max(0,cos(a))*.98-.104*cos(2*a);
    const f=edge+(1.46-edge)*t;
    return [.388*sin(a)*cos(f),5.51+.47*sin(f),z+.058+.394*cos(a)*cos(f)];
  }
  for (let i=0;i<18;i++) for (let j=0;j<3;j++) {
    const lo=j/3,hi=(j+1)/3;
    k.face(i%3 ? dark : 0x304a42,CAT.METAL,hair(i,lo),hair(i+1,lo),hair(i+1,hi),hair(i,hi));
  }
  k.ball(0,5.91,z-.084,.176,9,4,dark,CAT.METAL,.66);
  k.lathe(0,z+.025,[[.165,5.076],[.194,5.247],[0,5.28]],10,bronze,CAT.METAL);
  for (const s of sides) {
    const at=(x:number,y:number,depth:number):Point=>[s*x,y,z+depth];
    k.pipe([at(0,5.74,.394),at(.147,5.70,.375),at(.281,5.63,.303),at(.353,5.55,.17),
      at(.36,5.59,-.052),at(.19,5.656,-.329)],.035,.066,6,0x344e47,CAT.METAL);
    k.ball(...at(.35,5.456,.123),.06,7,4,bronze,CAT.METAL,1.45);
    k.ball(...at(.357,5.355,.131),.034,6,3,high,CAT.METAL,1.6);
    k.pipe([at(.061,5.564,.424),at(.13,5.585,.409),at(.209,5.56,.356)],
      .018,.011,5,dark,CAT.METAL);
    k.pipe([at(.073,5.493,.424),at(.132,5.511,.406),at(.192,5.504,.368)],
      .017,.012,5,0x213835,CAT.METAL);
    k.pipe([at(.073,5.482,.424),at(.132,5.481,.409),at(.178,5.489,.38)],
      .01,.007,4,green,CAT.METAL);
    // Mantilla and cuff edges; each wrist turns towards a paper corner.
    for (let j=0;j<2;j++) {
      k.pipe([at(.179,5.16-j*.075,.208),at(.402,5.081-j*.091,.32),
        at(.535,4.977-j*.097,.388),at(.355,4.866-j*.113,.532),at(.08,4.809-j*.103,.613)],
        .071,.046,7,j ? bronze : green,CAT.METAL);
    }
    k.pipe([at(.544,4.976,.09),at(.67,4.86,.192),at(.78,4.53,.27)],
      .096,.086,6,green,CAT.METAL);
    k.pipe([at(.478,4.477,.53),at(.433,4.496,.589)],.163,.16,9,green,CAT.METAL);
    k.ball(...at(.352,4.559,.775),.105,9,5,bronze,CAT.METAL,1.07);
    k.pipe([at(.386,4.54,.824),at(.317,4.553,.853),at(.262,4.612,.85)],.043,.032,6,green,CAT.METAL);
    k.ball(...at(.262,4.612,.85),.032,6,3,green,CAT.METAL);
    for (let j=0;j<3;j++) {
      const y=4.47+j*.037, t=.895-j*.014;
      k.pipe([at(.383,y+.014,t-.049),at(.331,y,t),at(.303,y+.009,t+.004)],.023,.017,5,bronze,CAT.METAL);
    }
  }
  k.pipe([[0,5.587,z+.423],[0,5.411,z+.483],[0,5.385,z+.457]],.026,.054,6,green,CAT.METAL);
  k.pipe([[-.085,5.326,z+.393],[0,5.32,z+.412],[.085,5.326,z+.393]],.014,.014,5,dark,CAT.METAL);
  k.disc(0,4.989,z+.66,.093,12,high,CAT.METAL);
  k.disc(0,4.989,z+.666,.059,9,dark,CAT.METAL);
  // The painted flap follows the actual .65 × .48 letter and its -.36 rad
  // pitch. From the photo mark neither hand crosses the wax seal.
  const letter=(u:number,v:number,d:number):Point=>[u,4.63+v*cos(.36)+d*sin(.36),z+.79-v*sin(.36)+d*cos(.36)];
  k.face(0xf3cf8a,CAT.TRIM,letter(-.307,-.218,.024),letter(.307,-.218,.024),letter(.307,.218,.024),letter(-.307,.218,.024));
  k.face(0x906437,0,letter(-.307,.206,.029),letter(0,-.104,.029),letter(.307,.206,.029));
  k.face(0xffe6a3,CAT.TRIM,letter(-.307,.215,.034),letter(0,-.05,.034),letter(.307,.215,.034));
  const seal=(i:number)=>letter(.068*cos(i*PI/6),.068*sin(i*PI/6)-.044,.041);
  for (let i=0;i<12;i++) k.face(0xb53621,0,letter(0,-.044,.041),seal(i),seal(i+1));
  k.face(gold,CAT.TRIM,letter(0,-.085,.045),letter(.025,-.044,.045),letter(0,-.006,.045),letter(-.025,-.044,.045));
}

function church(T: Three) {
  const k = new Site(), volcanic = 0x934d40, copper = 0x52867b;
  // Nave and octagonal crossing drum under a ribbed, lantern-topped dome.
  k.box(0,9.5,0,24,19,72,volcanic,BRICK);
  k.box(0,19.33,0,24.75,.66,72.8,ashlar);
  k.box(0,20.45,0,14,1.65,71,cantera);
  for (const s of sides) {
    for (let i = -3; i <= 3; i++) {
      const z = i*9;
      k.box(s*12.37,8.96,z,1.63,17.92,1.74,cantera);
      k.box(s*12.04,14.4,z+4,.24,5.26,2.72,glass,CAT.GLASS);
    }
  }
  k.lathe(0,-17,[[9.2,19],[9.2,23.6],[9.67,23.9],[9.67,24.38],[8.77,24.38]],8,ashlar,CAT.TRIM,PI/8);
  k.lathe(0,-17,[[8.84,24.3],[8.25,27.74],[6.33,30.7],[2.04,33.1],[0,33.23]],24,0xd3a332);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, b = a + PI/8;
    k.box(8.49*sin(a),21.94,-17+8.49*cos(a),2.15,2.91,.16,glass,CAT.GLASS,a);
    const point = (r: number, y: number): Point => [r*sin(b),y,-17+r*cos(b)];
    k.pipe([point(8.84,24.33),point(8.25,27.8),point(6.33,30.78),point(2.04,33.18)],.19,.13,6,cream);
  }
  k.lathe(0,-17,[[1.97,33],[1.97,35.17],[2.31,35.41],[1.57,36.87],[0,37.61]],8,cantera);
  // Three diminishing orders of paired carved shafts, niches and cornices.
  k.box(0,10.64,36.51,15.26,21.28,1.4,cantera,CAT.TRIM);
  const orders = [[0,8.8,7.75],[8.8,6.94,6.91],[15.74,5.74,5.42]];
  for (const [base,h,r] of orders) {
    k.box(0,base+h-.26,37.52,2*r,.55,1.82,ashlar,CAT.TRIM);
    k.box(0,base+h-.73,37.76,2*r-.48,.38,1.64,cream);
    for (const s of sides) {
      for (const offset of [1,2.34]) {
        const x = s*(r-offset);
        k.box(x,base+.61,37.61,1.13,1.22,1.33,ashlar);
        k.lathe(x,37.83,[[.63,base+1.22],[.43,base+1.56],[.53,base+h*.53],
          [.34,base+h-1.62],[.61,base+h-1.24],[.61,base+h-.89]],8,ashlar,CAT.TRIM);
        k.ball(x,base+h-1.11,38.42,.29,6,3,cream,CAT.TRIM);
      }
    }
    const radius = r*.32, spring = base+h-radius-1.35;
    k.box(0,(base+spring)/2,37.31,radius*2,spring-base,.19,base ? glass : 0x482520,base ? CAT.GLASS : 0);
    k.disc(0,spring,37.42,radius,24,base ? glass : 0x482520,base ? CAT.GLASS : 0);
    k.arch(0,spring,38.02,radius,.59,.39,cantera);
    for (const s of sides) k.box(s*(radius+.22),(base+spring)/2,37.72,.48,spring-base,.62,cream);
    k.box(0,(base+spring+radius)/2,37.48,.14,spring+radius-base,.12,gold,CAT.GOLD);
  }
  for (const s of sides) {
    k.pipe([[s*7.73,19.57,36.84],[s*5.33,21.63,36.84],[s*3.54,21.84,36.84],
      [s*1.94,24.08,36.84],[0,24.86,36.84]],.38,.31,8,cream);
    k.ball(s*5.06,22.31,37.07,.63,8,4,ashlar);
    k.box(s*3.9,22.18,36.48,2.12,1.41,1.02,cantera);
  }
  k.box(0,22.71,36.49,5.9,2.5,1.36,cantera);
  k.disc(0,22.92,37.24,1.02,20,cream,CAT.TRIM);
  k.disc(0,22.92,37.25,.73,16,glass,CAT.GLASS);
  // Open belfry with two tiers, suspended bells and a copper cupola.
  const tx = -10, tz = 31;
  k.box(tx,10.12,tz,8.8,20.24,9.25,volcanic,BRICK);
  for (const s of sides) k.box(tx+s*3.75,10,tz+4.69,1.31,20,.4,ashlar);
  for (const [y,r,h] of [[20,4.43,9.27],[29.27,3.65,7.8]]) {
    k.box(tx,y+.37,tz,2*r+1.42,.74,2*r+1.42,ashlar,CAT.TRIM);
    k.box(tx,y+h-.41,tz,2*r+.68,.82,2*r+.68,ashlar,CAT.TRIM);
    for (const a of sides) for (const b of sides) {
      const x = tx+a*(r-.87), z = tz+b*(r-.87);
      k.box(x,y+h/2,z,1.74,h,1.74,cantera);
      k.lathe(x,z,[[1.36,y+.68],[1.36,y+1.35],[1.19,y+1.54],[1.19,y+h-1.75],
        [1.48,y+h-1.52],[1.48,y+h-.78]],4,ashlar,CAT.TRIM,PI/4);
      k.ball(x,y+h+.28,z,.62,7,4,cream);
    }
    k.arch(tx,y+h-r+.51,tz+r,r-1.74,1.74,.44,cantera);
    k.lathe(tx,tz,[[1.73,y+2.48],[1.78,y+2.73],[1.32,y+3.21],[.91,y+5.14],
      [.26,y+5.62],[.18,y+h-.79]],12,0xb38348,CAT.GOLD);
    k.ball(tx,y+2.52,tz,.38,7,4,iron);
  }
  k.lathe(tx,tz,[[4.08,37],[4.08,37.65],[3.53,38.03],[3.07,40.32],[1.08,42.46],
    [1.08,43.07],[0,43.64]],12,copper,CAT.METAL);
  for (const [x,y,z] of [[tx,43.37,tz],[0,24.4,36.84],[0,37.39,-17]]) {
    k.box(x,y+1.87,z,.23,3.86,.23,gold,CAT.GOLD);
    k.box(x,y+2.57,z,2.21,.23,.23,gold,CAT.GOLD);
  }
  return k.finish(T,"Templo de Santo Domingo",-8*PI/180);
}

function jamaica(T: Three) {
  const k = new Site(), teal = 0x147977, frame = 0x31514e;
  k.box(0,.06,0,102,.12,56,0xb29f8b,PAVING);
  k.box(0,3.06,-4,96,5.88,40,0xb35c41,BRICK);
  k.box(0,5.38,-4,96.36,2.22,40.26,glass,CAT.GLASS);
  // Six offset barrel vaults. The raised edge exposes a continuous band
  // of northlight glazing, divided into panes by the transverse ribs.
  for (let i = 0; i < 6; i++) {
    const left = i*16 - 48;
    const section = (j: number, z: number): Point => {
      const t = j/6;
      return [left+16*t, 6.53+4.28*t+2.69*sin(PI*t), z];
    };
    for (let j = 0; j < 6; j++) {
      k.face(0xabc4bc,CAT.METAL,section(j,16.5),section(j+1,16.5),section(j+1,-24.5),section(j,-24.5));
      for (const z of [-24.5,16.5]) {
        const a = section(j,z), b = section(j+1,z);
        const c: Point = [b[0],6.4,z], d: Point = [a[0],6.4,z];
        if (z > 0) k.face(teal,0,d,c,b,a);
        else k.face(teal,0,a,b,c,d);
      }
    }
    k.box(left+15.94,8.61,-4,.12,4.38,41,0x698983,CAT.GLASS);
    k.box(left+16,10.81,-4,.26,.24,41.26,cream);
    for (let j = 0; j <= 6; j++) {
      const z = 16.5 - 41*j/6;
      k.pipe(Array.from({length:7},(_, n) => section(n,z)),.15,.15,4,cream);
      k.box(left+16,8.56,z,.24,4.35,.2,frame);
    }
    for (const z of [-24.22,16.22]) {
      for (let j = 0; j < 8; j++) k.box(left+j*2,5.4,z,.13,2.25,.21,frame);
      k.box(left+8,6.4,z,16,.33,.65,cream);
      k.box(left+8,4.31,z,16,.36,.68,teal);
    }
  }
  for (const s of sides) for (let j = -3; j <= 3; j++) {
    k.box(48.18*s,3.28,-4+j*6.62,.51,6.56,.58,ashlar);
  }
  k.box(0,2.19,16.12,11.6,4.18,.22,glass,CAT.GLASS);
  for (let j = -3; j <= 3; j++) k.box(j*1.86,2.18,16.31,.11,4.21,.18,frame);
  k.box(0,4.41,20,14,.32,8.24,frame);
  k.box(0,5.68,23.76,19,2.8,.83,teal);
  sign(k,"MERCADO JAMAICA",5.73,24.2,17.7,cream);
  for (const s of sides) k.box(6.6*s,2.19,23.55,.48,4.38,.53,frame);

  // Aisles of striped canvas over stepped banks of florist buckets. The
  // offset flower heads give each bunch a dark heart and sunlit outer petals.
  const flowers = [[0xff7900,0xffb719],[0xc60762,0xff38af],[0xa20c29,0xf22434]];
  const canvas = [0xf55337,0x02978a,0xe73273,0xf7a11a];
  for (const s of sides) for (let i = 0; i < 6; i++) {
    const x = s*(10.85 + i*6.72), color = canvas[(i+(s+1))%4];
    for (const t of sides) k.box(x+t*3.18,1.74,23.65,.12,3.48,.12,frame);
    k.box(x,3.74,20.34,6.65,.14,8.04,color,0,0,.13);
    k.box(x,3.05,24.27,6.67,.46,.12,color);
    for (let j = -2; j <= 2; j++) {
      const u = x+j*1.32;
      k.face(cream,0,[u-.16,3.31,24.32],[u+.16,3.31,24.32],[u+.16,4.35,16.36],[u-.16,4.35,16.36]);
      k.face(cream,0,[u-.16,2.82,24.35],[u+.16,2.82,24.35],[u+.16,3.28,24.35],[u-.16,3.28,24.35]);
    }
    k.box(x,3.51,20.71,4.58,.14,.24,opal,CAT.GLOBE);
    for (let row = 0; row < 2; row++) {
      const y = .52 + row*.75, z = 25 - row*1.46;
      k.box(x,y/2,z,6.32,y,1.47,wood);
      for (let j = 0; j < 4; j++) {
        const u = x + (j-1.5)*1.54, palette = flowers[(i+j+row+3)%3];
        k.lathe(u,z,[[.31,y],[.45,y+.51]],5,0x3d6761,CAT.METAL);
        k.lathe(u,z,[[.27,y+.42],[.59,y+.97]],5,0x498737,CAT.LEAF);
        for (let b = 0; b < 5; b++) {
          const a = b*tau/4 + j*1.9, r = b === 4 ? 0 : .42;
          k.ball(u+r*cos(a),y+1.27-r*.83,z+r*sin(a),.39,4,2,palette[b === 4 ? 0 : 1],BLOOM,1.14);
        }
      }
    }
  }
  return k.finish(T,"Mercado de Jamaica");
}

function roma(T: Three) {
  const k = new Site(), brick = 0x974e39, steel = 0x292f30, oak = 0xba7647;
  k.box(0,.06,0,20,.12,38,0xa29a8e,PAVING);
  k.box(0,5.2,-2.25,19.6,10.4,32.5,brick,BRICK);
  // Projecting steel frame, inset restaurant windows and an open entrance canopy.
  for (const y of [.23,5.19,10.38]) {
    k.box(0,y,.22,20.3,.4,37.68,steel,CAT.METAL);
    k.box(0,y+.14,19.08,20.44,.12,.25,0x596264,CAT.METAL);
  }
  for (const x of [-9.67,-5.63,5.63,9.67]) {
    k.box(x,5.29,16.49,.45,10.58,5.07,brick,BRICK);
    k.box(x,5.36,19.1,.58,10.72,.39,steel,CAT.METAL);
  }
  for (const s of sides) {
    for (let i = 0; i <= 6; i++) {
      const z = -18.18 + i*5.31;
      k.box(s*9.93,5.22,z,.35,10.44,.36,steel,CAT.METAL);
      if (i === 6) break;
      for (const y of [2.65,7.85]) {
        k.box(s*9.83,y,z+2.65,.11,2.89,3.99,glass,CAT.GLASS);
        for (let j = -1; j <= 1; j++) k.box(s*9.95,y,z+2.65+j,.12,3.02,.09,iron);
        k.box(s*9.92,y-1.51,z+2.65,.35,.14,4.24,iron);
      }
    }
    k.box(7.63*s,5.3,18.65,3.55,10.2,.52,0x214b30,CAT.LEAF);
    // Interlocking pockets of foliage on the two full-height garden panels.
    const foliage = [0x418044,0x91aa42,0x285d35,0x499351,0x627e32];
    for (let row = 0; row < 15; row++) for (let j = 0; j < 5; j++) {
      const x = s*(6.24+j*.67+(row%2)*.14), y = .69 + row*.65;
      const seed = row*13+j*7+s;
      k.ball(x,y,18.97+.13*sin(seed),.44+.07*cos(seed),5,3,foliage[(row*row+j*3+s+1)%5],CAT.LEAF,1.24);
    }
    k.box(s*7.63,.4,19.12,3.63,.58,.8,iron,CAT.METAL);
    k.box(s*7.63,.71,19.39,3.38,.07,.11,opal,CAT.GLOBE);
  }
  for (const y of [2.7,7.8]) {
    k.box(0,y,14.05,10.86,4.83,.17,glass,CAT.GLASS);
    for (let i = -4; i <= 4; i++) k.box(i*1.34,y,14.25,.11,4.89,.28,iron,CAT.METAL);
    k.box(0,y+1.07,14.26,10.87,.11,.21,iron);
    for (const x of [-4,-2,0,2,4]) {
      k.box(x,y+1.79,16.37,.046,1.26,.046,iron);
      k.lathe(x,16.37,[[.45,y+.96],[.13,y+1.39],[0,y+1.41]],8,0xb47344,CAT.GOLD);
      k.ball(x,y+.96,16.37,.23,7,4,opal,CAT.GLOBE);
    }
  }
  for (const s of sides) {
    k.pipe([[s*5.54,5.41,18.95],[0,9.96,18.95]],.11,.11,6,steel,CAT.METAL);
    k.box(s*3.75,1.12,16.37,3.1,.21,1.7,oak);
    k.box(s*3.75,.72,16.37,2.72,.69,1.35,steel);
  }
  k.box(0,6.19,19.26,11.42,1.83,.43,iron,CAT.METAL);
  sign(k,"MERCADO ROMA",6.21,19.51,10.41,cream);
  k.box(0,5.32,19.55,11.59,.1,.18,opal,CAT.GLOBE);

  // Rooftop beer garden with a back bar and shared trestle tables.
  k.box(0,10.62,0,19.6,.15,36.85,wood);
  for (const s of sides) {
    for (const y of [11.19,11.87]) {
      k.box(0,y,s*18.32,19.37,.1,.09,steel);
      k.box(s*9.64,y,0,.09,.1,36.7,steel);
    }
    for (let i = -4; i <= 4; i++) k.box(i*2.39,11.28,s*18.32,.09,1.21,.09,steel);
    for (let i = -7; i <= 7; i++) k.box(s*9.64,11.28,i*2.41,.09,1.21,.09,steel);
  }
  k.box(0,12.17,-15,17,3.04,5.2,brick,BRICK);
  k.box(0,12.28,-12.33,14,1.96,.27,glass,CAT.GLASS);
  k.box(0,11.64,-11.86,15.2,.19,1.4,oak);
  k.box(0,13.82,-14.28,18.3,.32,7.2,steel,CAT.METAL);
  for (const x of [-7,0,7]) k.box(x,12.25,-11,.15,2.97,.15,steel);
  for (const z of [-9,-3,3,9,15]) {
    for (const s of sides) k.box(s*9.54,12.56,z,.15,3.88,.15,steel,CAT.METAL);
    garland(k,z,14.43,19.08,14);
  }
  for (const x of [-5.2,0,5.2]) for (const z of [-5,1,7,13]) {
    k.box(x,11.53,z,1.13,.13,3.97,oak);
    for (const s of sides) {
      k.box(x+s*.98,11.15,z,.45,.12,3.97,oak);
      k.box(x,11.08,z+1.47*s,2.32,.13,.18,iron);
      for (const t of sides) k.pipe([[x+t*.75,10.69,z+1.47*s],[x+t*.37,11.51,z+1.47*s]],.083,.083,4,steel);
    }
  }
  for (const s of sides) for (const z of [-6,1,8,15]) {
    const x = s*8.55;
    k.box(x,11.05,z,1.31,.76,3.21,steel);
    for (let j = -1; j <= 1; j++) k.ball(x,11.67,z+j,.69,6,4,0x578443,CAT.LEAF,1.11);
  }
  return k.finish(T,"Mercado Roma",-168.5*PI/180);
}

// The plaza and church have independent baked fields. As in Plaza Tolsá,
// the loader swaps each at its own anchor and retains the original collisions.
export const temploSantoDomingo = {
  id: "templo_santo_domingo", replaces: "templo_santo_domingo", name: "Templo de Santo Domingo",
  district: "Centro Histórico", lat: 19.43853717, lon: -99.13363609, radius: 46, build: church,
} satisfies V2LandmarkSpec;

export const landmarks = [
  { id: "plaza_garibaldi", replaces: "plaza_garibaldi", name: "Plaza Garibaldi", district: "Centro Histórico",
    lat: 19.4407, lon: -99.1389, radius: 53, build: garibaldi },
  { id: "portales_santo_domingo", replaces: "portales_santo_domingo", name: "Plaza de Santo Domingo", district: "Centro Histórico",
    lat: 19.4375, lon: -99.1337, radius: 67, build: santoDomingo },
  { id: "mercado_jamaica", replaces: "mercado_jamaica", name: "Mercado de Jamaica", district: "Jamaica",
    lat: 19.4079, lon: -99.1235, radius: 59, build: jamaica },
  { id: "mercado_roma_cdmx", replaces: "mercado_roma_cdmx", name: "Mercado Roma", district: "Roma Norte",
    lat: 19.4139, lon: -99.1642, radius: 23, build: roma },
] satisfies V2LandmarkSpec[];

export default landmarks;
