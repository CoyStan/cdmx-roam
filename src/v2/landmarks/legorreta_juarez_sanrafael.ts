import { Color, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math, tau = 2 * PI, sides = [-1, 1];
const brick = 1, stone = 2, metal = 3, pane = 4, room = 5, lamp = 6, wash = 7, water = 8;
const cream = 0xf3dcb7, sand = 0xc8ad89, slate = 0x364654, iron = 0x252730;
const brass = 0xc79751, glass = 0x345361, amber = 0xffcc79;

// Kit writes indexed geometry directly into one batch. Its fourth tone byte
// distinguishes finishes, including individually lit windows, within the draw.
class Model extends Kit {
  private tint = new Color();
  private edge = new Vector3();
  private normal = new Vector3();

  face(color: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const n = this.normal.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
      .cross(this.edge.set(c[0]-a[0], c[1]-a[1], c[2]-a[2])).setLength(127);
    const rgb = this.tint.setHex(color).toArray().map(v => Math.round(Math.sqrt(v) * 255));
    const i = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.tone.push(...rgb, kind);
    }
    this.idx.push(i, i+1, i+2);
    if (d) this.idx.push(i, i+2, i+3);
  }

  // Lay out a facade looking down +Z, then turn just the newly built vertices.
  at(x: number, z: number, angle: number, draw: () => void) {
    const start = this.pos.length, c = cos(angle), s = sin(angle);
    draw();
    for (let i = start; i < this.pos.length; i += 3) {
      const u = this.pos[i], v = this.pos[i+2], nx = this.nor[i], nz = this.nor[i+2];
      this.pos[i] = x + u*c + v*s;
      this.pos[i+2] = z + v*c - u*s;
      this.nor[i] = nx*c + nz*s;
      this.nor[i+2] = nz*c - nx*s;
    }
  }

  panel(x: number, y: number, z: number, w: number, h: number, color: number, kind = 0) {
    const l = x-w/2, r = x+w/2, b = y-h/2, t = y+h/2;
    this.face(color, kind, [l,b,z], [r,b,z], [r,t,z], [l,t,z]);
  }

  hip(x: number, z: number, y: number, w: number, d: number, h: number, inset: number) {
    const ring = (i: number, level: number): Point[] => [
      [x-w/2+i,level,z+d/2-i], [x+w/2-i,level,z+d/2-i],
      [x+w/2-i,level,z-d/2+i], [x-w/2+i,level,z-d/2+i],
    ];
    const base = ring(0,y), top = ring(inset,y+h);
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4;
      this.face(slate, 0, base[i], base[j], top[j], top[i]);
    }
    this.face(0x46535a, 0, top[0], top[1], top[2], top[3]);
  }

  finish(T: Three, name: string) {
    const material = dress(new T.MeshStandardMaterial({ name }), "legorreta-juarez-sanrafael", shader => {
      const varyings = "varying vec3 vPaint, vSite, vAxis; flat varying float vSurface;";
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>
          attribute vec4 tone;
          ${varyings}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vPaint = tone.rgb * tone.rgb;
          vSurface = floor(tone.a * 255. + .5);
          vSite = position;
          vAxis = normal;`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          ${varyings}`)
        .replace("#include <color_fragment>", `
          vec3 paint = vPaint, warm = vec3(1.,.57,.23);
          vec3 glow = paint * vec3(.10,.085,.08);
          float polish = .82, alloy = 0.;
          if (vSurface == ${brick}. || vSurface == ${stone}.) {
            bool clay = vSurface == ${brick}.;
            vec2 p = abs(vAxis.y) > .72 ? vSite.xz :
              vec2(dot(vSite.xz,vec2(vAxis.z,-vAxis.x)),vSite.y);
            p /= clay ? vec2(.31,.126) : vec2(1.22,.57);
            vec2 fw = max(fwidth(p),vec2(.001));
            p.x += .5 * mod(floor(p.y),2.);
            vec2 edge = .5 - abs(fract(p)-.5);
            vec2 joint = smoothstep(vec2(.012),vec2(.012)+fw,edge);
            vec3 q = fract(floor(p).xyx * vec3(.1031,.1030,.0973));
            q += dot(q,q.yzx + 33.33);
            float toneShift = fract((q.x+q.y)*q.z)-.5;
            vec3 unit = paint * (1. + toneShift * (clay ? .48 : .16));
            vec3 mortar = clay ? vec3(.48,.32,.22) : paint*.63;
            float fade = 1. - smoothstep(.16,.8,max(fw.x,fw.y));
            paint = mix(paint,mix(mortar,unit,joint.x*joint.y),fade);
            glow = paint * vec3(1.,.73,.48) * (.16 + .42*exp(-.2*vSite.y));
          } else if (vSurface == ${metal}.) {
            alloy = .62; polish = .32;
          } else if (vSurface == ${pane}. || vSurface == ${room}.) {
            alloy = .34; polish = .16;
            glow = vSurface == ${room}. ? warm * (.85 + .16*sin(vSite.y*1.7)) : vec3(.014,.024,.04);
          } else if (vSurface == ${lamp}.) {
            glow = paint * 3.4; polish = .28;
          } else if (vSurface == ${wash}.) {
            glow = paint * vec3(1.,.76,.55) * (.42 + .64*exp(-.16*vSite.y));
          } else if (vSurface == ${water}.) {
            float wave = sin(3.7*vSite.z + uTime*2.3 + 2.*sin(vSite.x*1.9 - uTime));
            paint *= .91 + .19*wave;
            glow = paint * (.91 + .24*wave + .54*vSite.y);
            polish = .13; alloy = .27;
          }
          diffuseColor.rgb = paint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = polish;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = alloy;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
    });
    const group = new T.Group(), mesh = new T.Mesh(this.geometry(), material);
    group.name = mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
}

const hotelName = "Hotel Camino Real Polanco";
function caminoReal(T: Three) {
  const k = new Model(), pink = 0xe60974, ochre = 0xf6ad23, plum = 0x861040;
  k.box(0,.12,0,96,.24,72,0xb49d87,stone);
  // Set each gallery back from its planted parapet. The two end walls
  // extend beyond the rooms to enclose the arrival court.
  k.box(0,3,-21,90,5.6,25,ochre,wash);
  for (let i = 0; i < 4; i++) {
    const y = 5.8 + i*3.45, w = 84 - i*4, d = 23 - i*2.2;
    k.box(0,y+1.7,-21,w,3.4,d,0xe49a29);
    k.box(0,y+3.41,-21,w+1.3,.34,d+1.5,ochre,wash);
    for (const s of sides) k.at(0,-21+s*d/2, s < 0 ? PI : 0, () => {
      for (let j = -9; j <= 9; j++) {
        const pitch = w/20, x = j*pitch;
        k.panel(x,y+1.6,.04,pitch-.38,2.86,glass,(i*7+j*3)%5 ? pane : room);
        k.box(x-pitch/2,y+1.6,.53,.23,3.22,1.1,0xefac36);
      }
      k.box(0,y+.4,.92,w,.82,.35,ochre,wash);
      k.box(0,y+.87,.92,w-.5,.14,.24,0x486139);
    });
  }
  k.box(0,20.3,-24,37,1.5,10,0xb87926);
  k.box(-39,6.8,4,12,13.2,27,pink,wash);
  k.box(38,5.2,5,14,10,32,ochre,wash);
  k.box(29,6,15,3,11.6,32,pink,wash);
  k.box(36,7.5,28,11,6,3,pink,wash);
  k.box(43,3.1,28,3,5.8,3,pink,wash);
  k.box(0,2.94,-8.4,43,5.32,.5,glass,room);
  for (let i = -10; i <= 10; i++) k.box(i*2,2.95,-8.08,.11,5.32,.18,iron,metal);
  k.box(0,5.57,-4.8,54,.68,10,ochre,wash);
  k.box(0,5.19,-.45,47,.09,.18,amber,lamp);
  for (const s of sides) k.box(s*19,2.73,-1,1.2,5.02,1.6,plum);

  // A freestanding celosia. Each square cell narrows to a circular throat,
  // with front and back spandrels and a deep, shadowed inner surface.
  k.at(-24,21,-.28,() => {
    const width = 24, pitch = 2.4;
    for (const s of sides) {
      k.box(s*12.3,5.52,0,.6,9.6,1.1,pink,wash);
      k.box(0,5.52+s*5.04,0,width+1.2,.48,1.1,pink,wash);
    }
    for (let row = 0; row < 4; row++) for (let col = 0; col < 10; col++) {
      const x = (col-4.5)*pitch, y = 1.92+pitch*row;
      const point = (a: number, z: number, r = 1.04): Point => [x+r*cos(a),y+r*sin(a),z];
      const edge = (a: number, z: number) => point(a,z,1.2/Math.max(Math.abs(cos(a)),Math.abs(sin(a))));
      for (let i = 0; i < 16; i++) {
        const a = i*tau/16, b = (i+1)*tau/16;
        k.face(pink,wash,edge(a,.55),edge(b,.55),point(b,.55),point(a,.55));
        k.face(pink,wash,edge(b,-.55),edge(a,-.55),point(a,-.55,.78),point(b,-.55,.78));
        k.face(sin(a) > 0 ? plum : 0xfa4294,wash,point(a,.55),point(b,.55),point(b,-.55,.78),point(a,-.55,.78));
      }
    }
  });

  // Travertine coping surrounds a breaking spiral of turquoise water.
  const z = 15;
  k.lathe(0,z,[[10.5,.24],[10.5,.48],[9.6,.48],[9.6,.72],[9,.72],[9,.31]],64,cream,stone);
  k.lathe(0,z,[[9.67,.49],[9.67,.56],[9.6,.56]],64,0x77f8ed,lamp);
  const ripple = (i: number, j: number): Point => {
    const a = i*tau/48, r = j*.75;
    const crest = ((1+cos(3*a-r*1.75))/2)**3;
    const y = .52 + sin(PI*j/12) * (.21 + 1.04*crest + .15*sin(5*a+r));
    return [r*cos(a),y,z+r*sin(a)];
  };
  for (let i = 0; i < 48; i++) for (let j = 1; j <= 12; j++) {
    const a = ripple(i,j), b = ripple(i+1,j), c = ripple(i,j-1), d = ripple(i+1,j-1);
    const tint = (a[1]+b[1]+c[1]+d[1])/4 > 1.24 ? 0x9afaf1 : 0x10a8ab;
    k.face(tint,water,a,c,b);
    if (j > 1) k.face(tint,water,b,c,d);
  }
  for (let i = 0; i < 24; i++) {
    const a = tau*i/24;
    k.lathe(10.05*cos(a),z+10.05*sin(a),[[.15,.48],[.15,.52],[0,.52]],8,0xffe2ad,lamp);
  }
  // Narrow beds of cypresses separate the drop-off from the garden walls.
  for (const [x,mid] of [[24.3,13],[-41,26]]) {
    k.box(x,.49,mid,3.7,.5,15.5,ochre,wash);
    k.box(x,.79,mid,3.16,.26,15,0x526936);
    for (let j = -2; j <= 2; j++) {
      const tz = mid+2.87*j, h = 4.7 + 1.5*cos(j*2+x);
      k.lathe(x,tz,[[.14,.9],[.14,1.68]],6,0x644a32);
      k.lathe(x,tz,[[0,1.23],[.87,1.6],[.98,h*.65],[.53,h],[0,h+1]],9,j%2 ? 0x305a37 : 0x3f7041);
      k.box(x+Math.sign(x)*-1.65,.78,tz,.18,.11,.66,amber,lamp);
    }
  }
  return k.finish(T,hotelName);
}

const cineName = "Cine Ópera";
function opera(T: Three) {
  const k = new Model(), travertine = 0xe1cbab, bronze = 0x705239, enamel = 0x61212b;
  k.box(0,.14,0,38.8,.28,73.8,sand,stone);
  k.box(0,10.2,-6,36,20,60,0xb49e87,stone);
  k.box(0,22,-22,32,4,25,0x988777);
  k.hip(0,-5,20.2,36.8,59,2.6,4);
  k.at(0,-36,PI,() => {
    k.box(0,19.8,.07,36.8,.52,.57,cream,stone);
    for (let j = -3; j <= 3; j++) {
      k.box(j*5,10,.12,.76,19.45,.38,sand,stone);
      k.box(j*5,23,-1.38,.81,2.18,.47,sand,stone);
    }
    for (const x of [-12.5,0,12.5]) {
      k.box(x,2,.34,3.53,3.52,.29,0x484345,metal);
      k.box(x,2,.51,.1,3.49,.08,bronze,metal);
      k.box(x,3.92,.55,4.12,.26,1.52,travertine,stone);
      k.box(x,3.68,.58,.94,.19,.18,amber,lamp);
    }
  });
  for (const s of sides) {
    for (let i = 0; i < 9; i++) {
      const z = -33+i*6.6;
      k.box(s*18.2,10,z,.55,19.5,.87,sand,stone);
      k.box(s*18.09,15,z+2.9,.24,2.6,3,iron,metal);
      for (let j = 0; j < 5; j++) k.box(s*18.24,14+j*.49,z+2.9,.19,.13,3,bronze,metal);
    }
    k.box(s*18.25,19.85,-6,.72,.49,60,cream,stone);
  }
  k.box(0,14.2,27,36.4,28,9,travertine,stone);
  k.box(0,3.2,33.2,25,5.9,3.5,iron,metal);
  for (let i = -6; i <= 6; i++) {
    k.box(i*1.85,2.94,35,1.67,4.9,.18,glass,room);
    k.box(i*1.85,4.35,35.12,1.68,.11,.1,brass,metal);
    k.box(i*1.85+.57,1.9,35.16,.07,.85,.1,brass,metal);
  }
  // A bowed organ-like front with flutes radial to the central auditorium.
  const arc = (a: number, r: number, y: number): Point => [r*sin(a),y,11.1+r*cos(a)];
  const band = (bottom: number, top: number, radius: number, color: number, kind: number) => {
    for (let i = -15; i < 15; i++) {
      const a = i*.036, b = a+.036;
      k.face(color,kind,arc(a,radius,bottom),arc(b,radius,bottom),arc(b,radius,top),arc(a,radius,top));
      k.face(color,kind,arc(a,radius,top),arc(b,radius,top),arc(b,20,top),arc(a,20,top));
    }
  };
  band(7,30.5,25,travertine,stone);
  band(8.2,16.6,25.16,0x365152,pane);
  band(16.6,17.1,25.63,brass,metal);
  band(29.8,30.65,25.66,cream,wash);
  band(30.65,31.45,25.22,sand,stone);
  for (let i = -15; i < 15; i++) {
    const a = i*.036, b = a+.036;
    k.face(sand,stone,arc(b,20,28),arc(a,20,28),arc(a,20,31.45),arc(b,20,31.45));
  }
  for (let i = -14; i <= 14; i++) {
    const a = i*.036;
    k.at(25*sin(a),11.1+25*cos(a),a,() => {
      k.box(0,12.43,.22,.17,8.32,.32,bronze,metal);
      k.box(0,23.46,.15,.58,12.72,.36,0xcfb394,stone);
      k.box(0,23.46,.36,.32,12.72,.16,cream,wash);
      k.box(0,17.2,.45,.21,.21,.17,amber,lamp);
      for (const y of [10.4,13.8,15.5]) k.box(0,y,.25,.91,.12,.12,brass,metal);
    });
  }
  // Sunburst over the centre bay, with a gilded stepped crest.
  for (let i = -6; i <= 6; i++) {
    const a = i*.205, r = 6.4 - Math.abs(i)*.22;
    k.pipe([[1.55*sin(a),19+1.55*cos(a),36.79],[r*sin(a),19+r*cos(a),36.79]],
      .21,.045,5,brass,metal);
  }
  k.disc(0,19,36.86,1.94,32,bronze,metal);
  k.disc(0,19,36.9,1.67,32,amber,lamp);
  for (let i = -3; i <= 3; i++) {
    const h = 4.6-Math.abs(i)*1.14;
    k.box(i*1.1,30.45+h/2,35.35,1.09,h,2.3,travertine,stone);
    k.box(i*1.1,30.45+h/2,36.55,.16,h-.3,.18,brass,metal);
  }

  // Mirrored bas-relief muses with pleated dresses and radial headdresses.
  for (const s of sides) {
    const x = s*15.26;
    k.box(x,15.76,32.8,6.22,31,7.5,travertine,stone);
    k.box(x,18.4,36.59,4.64,22.8,.24,0x987358,stone);
    for (let j = 0; j < 3; j++) {
      k.box(x,31.85+1.17*j,32.8,6.48-j*1.04,1.19,7.84-j*.75,cream,stone);
      k.box(x,32.36+1.17*j,32.8,6.58-j*1.04,.16,7.98-j*.75,brass,metal);
    }
    for (const t of sides) {
      k.box(x+t*2.62,16,36.66,.57,30,.6,cream,wash);
      k.box(x+t*2.62,17.1,37,.12,26,.1,brass,metal);
      k.pipe([[x+t*.68,20.7,37.04],[x+t*1.77,22.36,37.12],[x+t*1.28,24.75,37.1]],
        .35,.18,7,cream,wash);
    }
    for (let j = -5; j <= 5; j++) {
      const a = j*.254;
      k.pipe([[x+.9*sin(a),24+.9*cos(a),36.84],[x+2.26*sin(a),24+4.95*cos(a),36.84]],
        .13,.24,5,brass,metal);
      k.pipe([[x+j*.39,8.52,37],[x+j*.11,18.2,37.1]],.29,.12,5,j%2 ? cream : sand,wash);
    }
    k.lathe(x,37,[[.66,17.8],[.98,20.85],[.35,21.6],[.31,22.12]],10,cream,wash);
    k.ball(x,22.93,37,.87,12,7,cream,wash,1.36);
    k.ball(x,23.78,36.92,1,12,5,bronze,metal,.69);
    k.box(x,8.26,36.92,4.52,.65,1.25,cream,wash);
    k.box(x,3.57,36.67,4.15,5.56,.34,iron,metal);
    k.box(x,3.57,36.89,3.71,5.04,.12,enamel,wash);
    k.disc(x,3.57,37,1.29,20,brass,metal);
    k.disc(x,3.57,37.03,1.02,20,0xffe6bd,lamp);
  }

  // Cascading canopy, individual bulbs, a brass ticket kiosk and tube lettering.
  k.lathe(0,37.1,[[1.6,.28],[1.6,1.38],[1.82,1.48],[1.82,1.63],[1.52,1.68]],16,bronze,metal);
  k.lathe(0,37.1,[[1.5,1.68],[1.5,3.83]],16,glass,room);
  k.lathe(0,37.1,[[1.78,3.83],[1.78,4.14],[0,4.45]],16,brass,metal);
  for (let i = 0; i < 12; i++) k.box(1.51*cos(i*tau/12),2.75,37.1+1.51*sin(i*tau/12),.1,2.18,.1,brass,metal);
  k.box(0,7.08,38,25,2.46,7.4,enamel,wash);
  for (const [y,w,d] of [[5.49,28,8.4],[5.95,26.5,8],[8.33,26,7.94],[8.79,24.4,7.5]]) {
    k.box(0,y,38,w,.38,d,bronze,metal);
    k.box(0,y+.1,38,w+.1,.09,d+.1,amber,lamp);
    for (let i = -21; i <= 21; i++) k.disc(i*w/44,y-.06,38.04+d/2,.093,8,0xffdf9d,lamp);
  }
  const stroke = (x: number, path: number[][]) =>
    k.pipe(path.map(([u,v]): Point => [x+u,6.25+v,41.85]),.091,.091,6,amber,lamp);
  stroke(-5.6,Array.from({ length: 25 }, (_,i) => [.85*cos(i*tau/24),.88+.88*sin(i*tau/24)]));
  stroke(-5.6,[[-.18,1.92],[.39,2.19]]);
  stroke(-3.5,[[0,0],[0,1.76],[1.16,1.76],[1.55,1.53],[1.55,1.12],[1.16,.87],[0,.87]]);
  stroke(-.84,[[1.6,0],[0,0],[0,1.76],[1.6,1.76]]);
  stroke(-.84,[[0,.88],[1.24,.88]]);
  stroke(1.83,[[0,0],[0,1.76],[1.14,1.76],[1.49,1.48],[1.49,1.13],[1.14,.88],[0,.88]]);
  stroke(1.83,[[.83,.88],[1.58,0]]);
  stroke(4.46,[[0,0],[.91,1.76],[1.82,0]]);
  stroke(4.46,[[.34,.65],[1.48,.65]]);
  for (const s of sides) for (let j = -1; j <= 1; j++) k.box(s*9.42,7.14+.34*j,41.77,4.26-Math.abs(j),.11,.09,brass,metal);
  return k.finish(T,cineName);
}

// Recessed glass, transom, divided lights and a segmental limestone surround.
// The sill height is common to both rectangular and round-headed bays.
function windowBay(k: Model, x: number, y: number, z: number, width: number, height: number,
  lit: boolean, arch: boolean) {
  const kind = lit ? room : pane, r = width/2, rise = arch ? .72*r : 0;
  const h = height-rise, spring = y+h;
  k.panel(x,y+h/2-(arch ? .065 : 0),z+.025,width+.36,h+(arch ? .13 : .26),cream);
  k.panel(x,y+h/2,z+.05,width,h,glass,kind);
  k.panel(x,y+h/2,z+.084,.085,h,iron,metal);
  k.panel(x,spring-.29,z+.088,width,.09,iron,metal);
  if (arch) {
    const arc = (a: number, offset: number, depth: number): Point =>
      [x+(r+offset)*cos(a),spring+(rise+offset)*sin(a),z+depth];
    for (let i = 0; i < 6; i++) {
      const a = PI*i/6, b = PI*(i+1)/6;
      k.face(glass,kind,[x,spring,z+.05],arc(a,0,.05),arc(b,0,.05));
      k.face(i%2 ? cream : 0xe7c89d,0,arc(a,0,.07),arc(a,.19,.07),arc(b,.19,.07),arc(b,0,.07));
    }
    k.panel(x,spring,z+.092,width,.09,iron,metal);
  }
}

const condesaName = "Edificio Condesa";
function condesa(T: Three) {
  const k = new Model(), russet = 0xa34b37;
  k.box(0,.11,0,98,.22,48,0xb4a495,stone);
  // Four wings enclose a planted court with a central cross passage.
  for (const s of sides) {
    k.box(0,.29,6*s,58,.14,6.8,0x537543);
    k.box(0,.38,6*s,54,.14,1.9,0x6b883f);
    k.box(0,.47,6*s,2.8,.18,7.2,sand,stone);
  }
  k.lathe(0,0,[[2.4,.22],[2.4,.65],[2.1,.65],[2.1,.53]],24,cream);
  k.lathe(0,0,[[2.1,.54],[0,.54]],24,0x3f817f,pane);
  for (let side = 0; side < 4; side++) k.at(0,0,side*PI/2,() => {
    const long = side%2 === 0, length = long ? 88 : 23, front = long ? 21.5 : 44;
    const z = front-5, count = long ? 17 : 6, pitch = long ? 4.48 : 3.78;
    k.box(0,5.48,z,length,10.56,10,russet,brick);
    k.box(0,1.85,z,length+.12,3.3,10.16,0xc5a984,stone);
    for (const [y,h,extra] of [[.48,.51,.55],[3.53,.28,.54],[6.94,.17,.38],[10.29,.23,.53],[10.67,.37,1]]) {
      k.box(0,y,z,length+extra,h,10+extra,cream,stone);
    }
    k.hip(0,z,10.85,length+.8,10.86,2.68,2.05);
    for (let j = 0; j < count; j++) {
      const x = (j-(count-1)/2)*pitch;
      for (let floor = 0; floor < 3; floor++) {
        const entry = long && !floor && j === 8;
        const lit = (j*7+floor*3+side*11)%9 < 5;
        const y = .83+floor*3.29;
        windowBay(k,x,entry ? .26 : y,front+(floor ? 0 : .08),entry ? 2.88 : 1.74,
          entry ? 2.97 : 2.24,entry || lit,!floor);
        if (entry) {
          k.box(x,1.37,front+.21,.14,2.28,.15,0x5c311e);
          k.box(x,3.4,front+.37,3.93,.28,.91,cream);
        } else if (!floor) {
          k.box(x,3.09,front+.22,.37,.45,.31,cream);
        }
        if (floor === 1 && j%2 === 0) {
          k.box(x,y-.09,front+.41,2.94,.2,1.05,cream,stone);
          k.box(x,y+.83,front+.91,2.89,.085,.09,iron,metal);
          for (let bar = -5; bar <= 5; bar++) k.panel(x+bar*.27,y+.39,front+.91,.067,.83,iron,metal);
          for (const s of sides) k.box(x+s*1.4,y+.83,front+.47,.075,.085,.9,iron,metal);
        } else if (floor === 2) {
          k.box(x,y-.06,front+.11,2.23,.17,.4,cream);
        }
      }
      if (j%2 === 0) {
        k.box(x,11.6,front-.52,1.82,1.76,1.43,cream);
        k.panel(x,11.66,front+.22,1.38,1.23,glass,j%4 ? room : pane);
        k.panel(x,11.66,front+.25,.08,1.23,iron);
        k.hip(x,front-.53,12.47,2.23,1.84,.56,.7);
      }
      if (j%4 === 1) {
        k.box(x,13.65,z,1.23,1.72,1.12,russet,brick);
        k.box(x,14.52,z,1.53,.23,1.42,cream);
      }
    }
    k.at(0,front-10,PI,() => {
      const n = long ? 15 : 4;
      for (let i = 0; i < n; i++) for (let floor = 0; floor < 3; floor++) {
        windowBay(k,(i-(n-1)/2)*4.35,.93+3.29*floor,floor ? 0 : .08,1.56,2.02,(i+floor+side)%3 === 0,false);
      }
    });
  });
  // A double-curved mansard and a small brass lantern crown each corner.
  for (const s of sides) for (const t of sides) {
    const x = 42*s, z = 18*t;
    k.lathe(x,z,[[4.84,.22],[4.84,3.5],[4.65,3.64],[4.65,10.7]],12,russet,brick,PI/12);
    for (const y of [.49,3.52,6.94,10.46]) {
      k.lathe(x,z,[[4.65,y-.18],[5,y-.11],[5,y+.11],[4.65,y+.19]],12,cream,0,PI/12);
    }
    k.lathe(x,z,[[5.13,10.65],[4.42,11.49],[3.88,13.68],[3.33,14.49],[2.52,14.86],[0,14.86]],16,slate);
    k.lathe(x,z,[[2.76,14.74],[2.76,14.99],[.83,15.1],[.83,15.58],[0,16.23]],12,0x56716e,metal);
    k.lathe(x,z,[[.09,16.08],[.09,16.84],[0,17.09]],8,brass,metal);
    for (let j = -1; j <= 4; j++) {
      const a = Math.atan2(s,t) + (j-1.5)*PI/6;
      k.at(x,z,a,() => {
        for (let f = 0; f < 3; f++) windowBay(k,0,.88+3.29*f,f ? 4.5 : 4.68,1.39,2.14,(j+f)%3 !== 0,false);
        if (j%2 === 0) {
          k.box(0,12.17,4.07,1.38,1.82,1.03,cream);
          k.panel(0,12.17,4.61,1,1.43,glass,room);
          k.hip(0,4.07,13.05,1.68,1.39,.49,.59);
        }
      });
    }
  }
  return k.finish(T,condesaName);
}

const museoName = "Museo de Cera & Castillo de Londres";
function museo(T: Three) {
  const k = new Model(), red = 0xa43a28, tile = 0x273748, copper = 0x4a6b65;
  k.box(2.8,.13,0,46,.26,45,0xbdab99,stone);
  k.box(1,5.03,-2.9,36,9.6,31,red,brick);
  for (const [y,h,w] of [[.78,1.12,.46],[4.95,.42,.47],[9.18,.25,.41],[9.72,.47,1.14]]) {
    k.box(1,y,-2.9,36+w,h,31+w,cream,stone);
  }
  k.hip(1,-2.9,9.94,37.4,32.46,4.2,5.1);
  for (const s of sides) {
    k.at(1+s*18,-2.9,s*PI/2,() => {
      for (let i = -3; i <= 3; i++) {
        const x = 3.94*i;
        for (const y of [1.63,5.65]) {
          windowBay(k,x,y,0,1.85,2.78,(i+s)%3 !== 0,true);
          k.box(x,y-.1,.13,2.45,.18,.44,cream);
          k.box(x,y+2.8,.14,.28,.41,.22,cream);
        }
        k.box(x+1.9,5.26,.08,.46,8,.48,0x8a3322,brick);
        if (i%2 === 0) {
          k.box(x,10.74,-.75,2.26,1.9,2.3,red,brick);
          windowBay(k,x,10.13,.4,1.23,1.3,true,true);
          k.hip(x,-.75,11.69,2.72,2.8,1.36,1.23);
        }
      }
    });
    k.box(1+s*10,13.61,-8,1.67,4.16,1.95,red,brick);
    k.box(1+s*10,15.7,-8,2.02,.32,2.3,sand,stone);
    for (const t of sides) k.lathe(1+s*10+t*.43,-8,[[.31,15.8],[.37,16.53],[0,16.53]],8,0x8d452d,brick);
  }
  k.at(1,-18.4,PI,() => {
    for (let i = -4; i <= 4; i++) for (let f = 0; f < 2; f++) {
      windowBay(k,3.75*i,1.56+f*4.1,0,1.93,2.87,(i+f)%2 === 0,true);
    }
  });

  // Projecting gable bays with carved bargeboards, rosettes and little pinnacles.
  function gable(x: number, z: number, width: number, rise: number, entrance: boolean) {
    k.at(x,z,0,() => {
      const r = width/2, eave = 9.94, peak = eave+rise;
      k.box(0,5.05,-3.1,width,9.7,6.2,red,brick);
      k.box(0,4.95,-3.1,width+.44,.38,6.7,cream,stone);
      k.box(0,eave-.2,-3.1,width+.65,.46,6.8,cream,stone);
      k.face(red,brick,[-r,eave,0],[r,eave,0],[0,peak,0]);
      k.face(red,brick,[r,eave,-8],[-r,eave,-8],[0,peak,-8]);
      for (const s of sides) {
        const edge: Point = [s*r,eave,0], ridge: Point = [0,peak,0];
        const back: Point = [s*r,eave,-8], end: Point = [0,peak,-8];
        if (s > 0) k.face(tile,0,ridge,edge,back,end);
        else k.face(tile,0,edge,ridge,end,back);
        k.pipe([[s*(r+.26),eave-.22,.13],[0,peak+.12,.13]],.27,.17,8,cream,stone);
        k.pipe([[s*(r-.58),eave,.12],[0,peak-.59,.12]],.1,.1,6,sand);
        k.box(s*(r-.27),5.28,.09,.55,9.4,.55,cream,stone);
        for (let j = 0; j < 6; j++) k.box(s*(r-.32),1.69+j*1.36,.17,.81,.35,.53,sand,stone);
        k.lathe(s*(r-.18),.13,[[.34,eave],[.32,eave+.62],[0,eave+1.38]],8,cream,stone);
        windowBay(k,s*width*.19,5.61,0,width*.24,3.06,true,true);
        if (!entrance) windowBay(k,s*width*.19,1.42,0,width*.24,2.86,true,true);
      }
      k.lathe(0,0,[[.25,peak-.12],[.14,peak+.7],[0,peak+1.44]],8,brass,metal);
      k.disc(0,11.37,.06,1.09,24,cream,stone);
      k.disc(0,11.37,.09,.84,24,0xdba15a,lamp);
      for (let j = 0; j < 8; j++) {
        const a = j*tau/8;
        k.pipe([[0,11.37,.14],[.85*cos(a),11.37+.85*sin(a),.14]],.055,.055,5,iron,metal);
      }
      if (entrance) {
        windowBay(k,0,.73,0,3.9,3.83,true,true);
        for (const s of sides) {
          k.box(s*.96,1.96,.14,1.86,2.57,.14,0x5e3025);
          k.panel(s*.96,2.24,.23,1.39,1.56,glass,room);
          k.box(s*.23,1.87,.27,.11,.51,.13,brass,metal);
          k.box(s*2.79,3.04,.37,.14,.14,.9,iron,metal);
          k.lathe(s*2.79,.8,[[.09,2.28],[.34,2.53],[.34,3.03],[0,3.35]],6,iron,metal);
          k.lathe(s*2.79,.8,[[.28,2.42],[.39,2.96]],6,amber,lamp);
        }
        for (let j = 0; j < 4; j++) k.box(0,.32+j*.13,1.08-j*.26,6.74-j*.43,.13,2.29-j*.52,cream,stone);
        k.box(0,5.14,.64,6.32,.24,1.61,cream,stone);
        k.box(0,6.13,1.38,6.24,.09,.1,iron,metal);
        for (let j = -12; j <= 12; j++) k.box(j*.25,5.69,1.38,.05,.9,.06,iron,metal);
      }
    });
  }
  gable(-4.5,18,9.48,5.47,true);
  gable(6.25,15.74,9.61,4.23,false);

  // Polygonal turrets have separate window bays on each facet. Flared
  // copper skirts meet the slate cones just above the lantern storey.
  function turret(x: number, z: number, r: number, crown: number, spike: number) {
    const apothem = r*cos(PI/8);
    k.lathe(x,z,[[r,.26],[r,crown]],8,red,brick,PI/8);
    for (const y of [1.14,4.95,9.53,crown-.26]) {
      k.lathe(x,z,[[r,y-.23],[r+.31,y-.06],[r+.31,y+.16],[r,y+.25]],8,cream,stone,PI/8);
    }
    for (let j = 0; j < 8; j++) k.at(x,z,j*PI/4,() => {
      const w = r*.42;
      for (let f = 0; f < 3; f++) {
        const y = [1.67,5.65,10.01][f];
        windowBay(k,0,y,apothem,w,f === 2 ? crown-10.78 : 2.88,f === 2 || (j+f)%3 !== 1,true);
        k.box(0,y-.11,apothem+.13,w+.56,.19,.42,cream,stone);
      }
      k.box(r*.363,5.42,apothem,.18,7.98,.27,sand,stone);
    });
    const top = crown+spike;
    k.lathe(x,z,[[r,crown-.12],[r+.63,crown+.21],[r-.12,crown+1.22]],16,copper,metal);
    k.lathe(x,z,[[r-.12,crown+1.22],[.21,top]],16,tile);
    for (let i = 0; i < 8; i++) {
      const a = i*PI/4, base = r-.11;
      k.pipe([[x+base*cos(a),crown+1.22,z+base*sin(a)],[x+.21*cos(a),top,z+.21*sin(a)]],
        .082,.034,5,copper,metal);
    }
    k.lathe(x,z,[[.28,top-.06],[.28,top+.22],[.07,top+.43],[0,top+1.77]],8,brass,metal);
    k.ball(x,top+.49,z,.25,8,5,brass,metal);
  }
  turret(-14.04,13.59,4.58,13.83,8.18);
  turret(15.13,12.07,3.85,12.99,6.83);
  turret(18.32,-13.48,3.38,12.42,5.49);
  return k.finish(T,museoName);
}

// The registry projects new sites and keeps the baked locations of replacements.
// Match their original clockwise headings in the engine's south-positive Z frame.
export const landmarks = [
  { id: "hotel_camino_real_polanco", footprint: [82, 58], name: hotelName, district: "Polanco",
    lat: 19.4293, lon: -99.1788, radius: 60, build: caminoReal },
  { id: "cine_opera_1949", replaces: "cine_opera_san_rafael", name: cineName, district: "San Rafael",
    lat: 19.4395, lon: -99.1605, heading: -286*PI/180, radius: 50, build: opera },
  { id: "edificio_condesa_1911", replaces: "edificio_condesa", name: condesaName, district: "Condesa",
    lat: 19.4167, lon: -99.1748, radius: 57, build: condesa },
  { id: "museo_cera_castillo_londres", replaces: "museo_cera_ripley_juarez", name: museoName, district: "Juárez",
    lat: 19.4278, lon: -99.1568, heading: -153*PI/180, radius: 43, build: museo },
] satisfies V2LandmarkPack;

export default landmarks;
