import { Color, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math;
const tau = 2 * PI, sides = [-1, 1];
const STONE = 1, GLASS = 2, LAMP = 3, METAL = 4, TILE = 5, WATER = 6;
const BRICK = 7, STACK = 8, CYPRESS = 9, RELIEF = 10, CACTUS = 11;
const cream = 0xf5e6c9, iron = 0x303438, amber = 0xffe1a1, pane = 0x416176;
const cantera = 0xc39a76, pale = 0xe4c69c, clay = 0xa64b30, patina = 0x447063;

// Keep the Kit vertex layout for custom masonry, gables and ceramic panels.
class Model extends Kit {
  face(hex: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const normal = new Vector3().subVectors(new Vector3(...b), new Vector3(...a))
      .cross(new Vector3(...c).sub(new Vector3(...a))).setLength(127);
    const color = new Color(hex).toArray().map(v => Math.round(255 * Math.sqrt(v)));
    const base = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(normal.x, normal.y, normal.z);
      this.tone.push(...color, surface);
    }
    this.idx.push(base, base+1, base+2);
    if (d) this.idx.push(base, base+2, base+3);
  }

  build(T: Three, name: string) {
    const material = dress(new T.MeshStandardMaterial({ name }), "san-angel-icons", shader => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 tone;
        varying vec3 vPaint, vLocal, vAxis;
        flat varying float vFinish;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vPaint = tone.rgb * tone.rgb;
          vLocal = position;
          vAxis = abs(normal);
          vFinish = floor(tone.a * 255. + .5);`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vPaint, vLocal, vAxis;
        flat varying float vFinish;`)
        .replace("#include <color_fragment>", `
          vec3 paint = vPaint, glow = vec3(0.);
          float rough = .82, metal = 0.;
          float h = vLocal.y;
          float u = vAxis.x > vAxis.z ? vLocal.z : vLocal.x;
          vec2 wall = vec2(u, h);
          if (vFinish == ${BRICK}. || vFinish == ${STACK}. || vFinish == ${STONE}.) {
            bool stone = vFinish == ${STONE}.;
            if (vFinish == ${STACK}.) {
              vec2 radial = vLocal.xz - vec2(-15., -7.);
              wall.x = atan(radial.y, radial.x) * 1.53;
            }
            vec2 course = wall / (stone ? vec2(1.32,.57) : vec2(.48,.20));
            course.x += .5 * mod(floor(course.y), 2.);
            vec2 edge = abs(fract(course) - .5);
            float fade = (1. - smoothstep(.12, .68, length(fwidth(course)))) * (1. - vAxis.y);
            float joint = smoothstep(.42, .5, max(edge.x, edge.y));
            float fleck = fract(sin(dot(floor(course),vec2(12.1,35.7))) * 438.2);
            paint *= 1. + fade * ((fleck - .5) * .20 + joint * (stone ? -.24 : .52));
            float beam = abs(fract((u + 2.5) / 5.) - .5) / (.075 + .022 * h);
            glow = paint * vec3(1.,.72,.41) * (.25 + 1.35 * exp(-beam*beam - .09*h)) * (1. - .8*vAxis.y);
          } else if (vFinish == ${GLASS}.) {
            rough = .21;
            metal = .32;
            glow = vec3(.91,.49,.18) * (.49 + .19 * cos(floor(u*1.5) + floor(h*.6)));
          } else if (vFinish == ${LAMP}.) {
            glow = vec3(5.,2.55,.7);
          } else if (vFinish == ${METAL}. || vFinish == ${RELIEF}.) {
            rough = .36;
            metal = .62;
            if (vFinish == ${RELIEF}.) glow = paint * vec3(1.4,1.,.68);
          } else if (vFinish == ${TILE}.) {
            rough = .19;
            glow = paint * vec3(.72,.61,.48);
          } else if (vFinish == ${CYPRESS}.) {
            glow = paint * vec3(2.9,2.8,1.4) * exp(-.28*max(0.,h-1.));
          } else if (vFinish == ${CACTUS}.) {
            paint *= .84 + .16 * cos(10. * atan(vAxis.x, vAxis.z));
            glow = paint * .28;
          } else if (vFinish == ${WATER}.) {
            rough = .105;
            metal = .48;
            vec2 pool = vLocal.xz;
            float wave = sin(pool.y*9. + sin(pool.x*1.8 + uTime) + uTime)
                       + sin(pool.y*14. - pool.x - 1.4*uTime);
            paint *= 1. + .08*wave;
            // Break the stepped tower's reflection into moving ribbons.
            float depth = pool.y + .34*wave;
            float span = depth < 26. ? 6.3 : depth < 38. ? 4.5 : 2.8;
            float reflected = (1. - smoothstep(span-.35,span+.35,abs(pool.x+.33*wave)))
                            * (1. - smoothstep(42.,44.,depth)) * (.34 + .11*wave);
            paint = mix(paint,vec3(.64,.53,.39),reflected);
            glow = vec3(1.,.64,.26) * reflected;
          }
          diffuseColor.rgb = paint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uNight * glow;");
    });
    const group = new T.Group(), mesh = new T.Mesh(this.geometry(), material);
    group.name = mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
}

// A continuous covered walk with open bays. Build the front, back and curved
// soffit together so the openings read from both the gallery and the courtyard.
function arcade(k: Model, x: number, z: number, alongZ: boolean, count: number, pitch: number,
                spring: number, top: number, color: number, surface: number) {
  const r = pitch * .41, depth = .36, segments = surface === BRICK ? 8 : 10;
  const at = (u: number, y: number, v: number): Point => alongZ ? [x+v,y,z-u] : [x+u,y,z+v];
  const block = (u: number, y: number, w: number, h: number, d: number, hex: number) =>
    k.box(...at(u,y,0), alongZ ? d : w, h, alongZ ? w : d, hex, STONE);
  for (let i = 0; i <= count; i++) {
    const u = (i - count/2) * pitch;
    block(u, spring/2, pitch - 2*r, spring, .72, cantera);
    block(u, spring-.1, pitch - 2*r + .25, .21, .96, pale);
    block(u, .36, pitch - 2*r + .16, .7, .9, pale);
    if (i === count) break;
    const mid = u + pitch/2;
    for (let j = 0; j < segments; j++) {
      const a = PI*j/segments, b = PI*(j+1)/segments;
      const l = mid-r*cos(a), h = spring+r*sin(a), right = mid-r*cos(b), y = spring+r*sin(b);
      const leftEdge = j === 0 ? u : l, rightEdge = j === segments-1 ? u+pitch : right;
      for (const s of sides) {
        const v = depth*s;
        const A = at(l,h,v), B = at(right,y,v), C = at(rightEdge,top,v), D = at(leftEdge,top,v);
        if (s > 0) k.face(color,surface,A,B,C,D);
        else k.face(color,surface,D,C,B,A);
        if (j === 0) k.face(color,surface,at(u,spring,v), s>0 ? A : D, s>0 ? D : A);
        if (j === segments-1) k.face(color,surface,at(u+pitch,spring,v), s>0 ? C : B, s>0 ? B : C);
      }
      k.face(pale,STONE,at(l,h,-depth),at(right,y,-depth),at(right,y,depth),at(l,h,depth));
    }
    block(mid,spring+r+.08,.37,.38,.88,cream);
  }
}

function studios(T: Three) {
  const k = new Model(), red = 0xc63e25, blue = 0x1342c5, white = 0xf9f4df;
  k.box(0,.07,0,34,.14,24,0xc5b69d);
  k.box(0,.16,6,3.35,.05,12,0xe6d6c2);
  // Slender pilotis, recessed entries and the steel grids of the studio windows.
  for (const [x,w,d,color] of [[-7.8,13,10,red],[8.5,9,8,blue]]) {
    for (const s of sides) for (const t of [-1,0,1]) {
      k.lathe(x+t*(w/2-.62),s*(d/2-.6),[[.19,.14],[.19,3.1]],8,white);
    }
    k.box(x,1.59,-1.2,w*.45,2.9,d*.52,color);
    k.box(x,1.37,d*.26-1.16,1.48,2.44,.12,pane,GLASS);
    k.box(x,6.54,0,w,7.08,d,color);
    k.box(x,3.1,0,w+.24,.22,d+.24,white);
    k.box(x,10.16,0,w+.25,.16,d+.25,white);
    for (const s of sides) {
      const z = s*(d/2+.04);
      for (const [y,h] of [[4.71,1.42],[8.06,3.39]]) {
        const width = w - (color === red && y > 6 ? .7 : 2);
        k.box(x,y,z,width,h,.12,pane,GLASS);
        const n = Math.round(width/1.08);
        for (let i = 0; i <= n; i++) k.box(x+width*(i/n-.5),y,z+s*.08,.064,h,.09,iron,METAL);
        for (const t of [-.5,0,.5]) k.box(x,y+t*h,z+s*.09,width,.07,.1,iron,METAL);
        k.box(x,y-h/2-.07,z,width+.22,.14,.42,white);
      }
      k.box(x+s*w/2,4.75,0,.11,1.35,d*.65,pane,GLASS);
      for (let i = -2; i <= 2; i++) k.box(x+s*(w/2+.06),4.75,i*d*.13,.09,1.35,.07,iron);
    }
  }
  // Three asymmetric monitors. The vertical faces are glazed clerestories.
  for (let i = 0; i < 3; i++) {
    const a = -14.3 + i*4, b = a + 4;
    for (const s of sides) {
      const z = 5*s;
      k.face(white,0,[a,10.24,z],s>0 ? [b,10.24,z] : [a,12.36,z],s>0 ? [a,12.36,z] : [b,10.24,z]);
    }
    k.box(a,11.3,0,.11,2.12,10,pane,GLASS);
    for (let j = -4; j <= 4; j++) k.box(a-.07,11.3,j*1.2,.09,2.12,.07,iron);
    k.box(a+2,11.32,0,10.36,.15,Math.hypot(4,2.12)+.22,white,0,PI/2,Math.atan2(2.12,4));
  }

  // Bridge deck, tied girders and open guardrails landing on both terraces.
  k.box(1.35,10.15,.4,5.6,.18,1.44,iron,METAL);
  for (const s of sides) {
    const z = .4+s*.68;
    k.box(1.35,10,z,5.6,.28,.12,red);
    for (const y of [10.7,11.22]) k.box(1.35,y,z,5.65,.063,.063,iron,METAL);
    for (let i = 0; i < 7; i++) k.box(-1.4+i*.92,10.71,z,.065,1.06,.065,iron,METAL);
  }
  for (const z of [-3.95,3.95]) {
    k.box(8.5,10.72,z,9,.97,.13,blue);
    k.box(8.5,11.24,z,9,.09,.18,white);
  }
  k.lathe(10,-2,[[.84,10.24],[.84,11.52],[.67,11.68],[0,11.68]],14,iron,METAL);
  // Cantilevered spiral stair with a continuous handrail.
  k.lathe(11,5.45,[[.18,.14],[.18,11.13],[0,11.13]],10,white);
  const rail: Point[] = [];
  for (let i = 0; i < 48; i++) {
    const a = i*tau/24, y = .14+(i+1)*10.1/48;
    const at = (r: number, h: number): Point => [11+r*sin(a),h,5.45-r*cos(a)];
    k.box(...at(.79,y-.06),.4,.12,1.48,white,0,-a);
    if (i%2 === 1) k.pipe([at(1.43,y),at(1.43,y+.92)],.027,.027,4,iron);
    rail.push(at(1.43,y+.92));
  }
  k.pipe(rail,.04,.04,5,iron,METAL);
  k.box(11,10.15,4.13,1.5,.18,.76,white);

  // A living fence of columnar cacti with staggered green shoots and a gate.
  let index = 0;
  function cactus(x: number, z: number) {
    const i = index++, h = 2.08+.38*sin(i*2.37)+.32*cos(i*.83);
    const green = [0x457441,0x5b8a43,0x366944,0x70964b][i%4];
    k.lathe(x,z,[[.176,.14],[.196,h],[.13,h+.16],[0,h+.21]],5,green,CACTUS);
    if (i%4 === 1) k.lathe(x+.14,z+.15,[[.105,.14],[.128,h*.72],[0,h*.72+.15]],5,0x7f9947,CACTUS);
  }
  for (const s of sides) {
    for (let i = -36; i <= 36; i++) if (s<0 || Math.abs(i)>4) cactus(i*.45,s*11.5);
    for (let i = -25; i <= 25; i++) cactus(16.52*s,i*.447);
    k.box(s*1.91,1.42,11.5,.18,2.56,.22,iron);
    k.box(s*1.91,2.74,11.5,.2,.13,.25,amber,LAMP);
  }
  return k.build(T,"Museo Casa Estudio Diego Rivera y Frida Kahlo");
}

function cross(k: Model, x: number, y: number, z: number, size: number) {
  k.box(x,y+size*.5,z,.11*size,size,.1*size,iron,METAL);
  k.box(x,y+size*.68,z,.62*size,.11*size,.11*size,iron,METAL);
}

function talavera(k: Model, x: number, z: number, base: number, r: number, phase: number) {
  const cobalt = 0x174398, sun = 0xffbd27, ivory = 0xfff4dc;
  const y = base+r*.61;
  k.lathe(x,z,[[r,base],[r,y-.31],[r*1.07,y-.22],[r*1.07,y],[r,y]],16,pale,STONE);
  for (let i = 0; i < 8; i++) {
    const a = tau*(i+.5)/8;
    k.box(x+r*.98*sin(a),base+r*.26,z+r*.98*cos(a),r*.32,r*.39,.12,pane,GLASS,a);
  }
  // Repeat stepped diamonds between eight raised ceramic ribs. Stop below
  // the pole where the octagonal lantern takes over from the glazed shell.
  const point = (i: number, j: number, lift = 0): Point => {
    const a = tau*i/32, b = 1.39*j/10;
    return [x+(r+lift)*sin(a)*cos(b),y+(1.13*r+lift)*sin(b),z+(r+lift)*cos(a)*cos(b)];
  };
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 10; j++) {
      const ring = Math.abs(i%4-1.5) + Math.abs((j+phase)%6-2.5);
      const glaze = j === 0 || j === 9 ? sun : ring === 1 ? cobalt : ring === 2 ? ivory : ring === 3 ? sun : cobalt;
      k.face(glaze,TILE,point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1));
    }
    if (i%4 === 0) {
      const rib = Array.from({length: 11},(_,j) => point(i,j,.035));
      k.pipe(rib,.084,.052,4,ivory,TILE);
    }
  }
  const cap = y+1.1*r;
  k.lathe(x,z,[[r*.26,cap-.12],[r*.26,cap+.2],[r*.18,cap+.24],[r*.18,cap+1.21],
    [r*.25,cap+1.25],[r*.25,cap+1.44],[0,cap+1.44]],8,cream,STONE);
  k.lathe(x,z,[[r*.23,cap+1.44],[r*.16,cap+1.97],[0,cap+2.24]],12,cobalt,TILE);
  cross(k,x,cap+2.14,z,1.27);
}

function convent(T: Three) {
  const k = new Model(), x = 9;
  // The plaza occupies the north side of this catalog anchor. Keep the nave
  // and cloister on its southern edge, with the portal facing the forecourt.
  k.box(0,.09,12.5,51,.18,25,0xc5ab8b);
  k.box(x,6.64,10.6,12,12.92,20,cantera,STONE);
  k.box(x,5.31,5.8,27,10.26,9.6,cantera,STONE);
  k.box(x,10.54,5.8,27.54,.31,10.14,cream,STONE);
  k.box(x,13.17,10.6,12.64,.34,20.52,pale,STONE);
  for (const s of sides) {
    talavera(k,x+s*9.18,5.8,10.68,3.49,s+1);
    for (const z of [11.4,15.6,19.86]) {
      k.box(x+s*6.25,5.51,z,1.27,10.72,1.04,pale,STONE);
      k.box(x+s*6.25,10.9,z,1.5,.34,1.29,cream,STONE);
      k.box(x+s*6,9.1,z-2.1,.13,2.95,1.35,pane,GLASS);
    }
  }
  talavera(k,x,6.6,13.32,5.64,0);

  // Round-headed chapel windows, recessed behind stepped stone surrounds.
  function lancet(cx: number, z: number, yaw: number) {
    const at = (u: number, y: number, v: number): Point =>
      [cx+cos(yaw)*u+sin(yaw)*v,y,z-sin(yaw)*u+cos(yaw)*v];
    for (const [r,v,hex,finish] of [[1.05,.04,cream,STONE],[.83,.11,pane,GLASS]]) {
      k.box(...at(0,6,v),2*r,2.8,.11,hex,finish,yaw);
      for (let i = 0; i < 8; i++) {
        const arc = (a: number) => at(r*cos(a),7.4+r*sin(a),v+.055);
        k.face(hex,finish,at(0,7.4,v+.055),arc(i*PI/8),arc((i+1)*PI/8));
      }
    }
    k.box(...at(0,6.34,.19),.09,3.59,.08,iron,METAL,yaw);
    k.box(...at(0,7.4,.19),1.69,.09,.08,iron,METAL,yaw);
    k.box(...at(0,4.49,.14),2.46,.23,.52,pale,STONE,yaw);
  }
  for (const s of sides) {
    const cx = x+s*9.68;
    lancet(cx,10.6,0);
    lancet(cx,1,PI);
    lancet(x+s*13.5,5.8,s*PI/2);
    lancet(x+s*2.42,.6,PI);
    for (const z of [1.39,10.21]) {
      k.box(x+s*13.35,5.28,z,1.15,10.26,1.23,pale,STONE);
      k.box(x+s*13.35,1.01,z,1.41,1.65,1.51,cantera,STONE);
    }
  }

  // Paired engaged columns, a recessed fanlight and a scalloped gable.
  const door = 0x522d21;
  k.box(x,6.89,20.72,10.76,13.46,.56,0x986648,STONE);
  for (let i = 0; i < 4; i++) k.box(x,.27+i*.18,22.49-i*.24,10-i*.59,.18,3.7-i*.48,pale,STONE);
  k.disc(x,4.92,21.07,2.06,32,door,0);
  k.box(x,2.92,21.1,4.12,4.04,.16,door);
  for (let i = -4; i <= 4; i++) k.box(x+i*.45,2.92,21.2,.054,4.04,.07,0x98704d);
  for (const h of [1.35,3,4.58]) k.box(x,h,21.23,4.12,.099,.08,iron,METAL);
  for (let j = 0; j < 13; j++) {
    const a = PI*(j+.5)/13;
    k.box(x+2.34*cos(a),4.92+2.34*sin(a),21.24,.59,.61,j===6 ? .73 : .51,j%2 ? pale : cream,STONE,PI/2,-a);
  }
  for (const s of sides) {
    for (const u of [2.91,4.38]) {
      const cx = x+s*u;
      k.lathe(cx,21.3,[[.63,.88],[.63,1.82],[.51,1.97],[.56,2.23],[.41,2.41],[.34,6.55],
        [.53,6.73],[.45,6.91],[.64,7.18],[.64,7.54]],10,pale,STONE);
      k.box(cx,7.58,21.28,1.38,.26,1.31,cream,STONE);
      k.box(cx,13.12,21.12,.74,1.32,.72,pale,STONE);
      k.ball(cx,13.91,21.12,.39,8,4,cream,STONE);
    }
    k.box(x+3.66*s,4.27,21.26,.64,1.73,.31,amber,GLASS);
    k.box(x+2.11*s,10.2,21.14,.48,4.5,.5,pale,STONE);
    const scroll: Point[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = i*.27, r = 1.23-i*.05;
      scroll.push([x+s*(3.46+r*cos(a)),10.46+r*sin(a),21.22]);
    }
    k.pipe(scroll,.23,.11,6,cream,STONE);
  }
  k.box(x,7.94,21.19,11.55,.47,1.44,pale,STONE);
  k.box(x,12.52,21.05,11.25,.39,1.18,cream,STONE);
  k.disc(x,10.28,21.14,1.54,32,cream,STONE);
  k.disc(x,10.28,21.19,1.22,32,pane,GLASS);
  for (let i = 0; i < 8; i++) {
    const a = i*tau/8;
    k.pipe([[x,10.28,21.24],[x+1.22*cos(a),10.28+1.22*sin(a),21.24]],.064,.044,4,iron);
  }
  k.pipe([[x,13.22,20.43],[x,13.22,21.03]],2.38,2.38,32,pale,STONE);
  k.disc(x,13.22,20.43,2.38,32,pale,STONE,-1);
  k.disc(x,13.22,21.03,2.38,32,pale,STONE);
  k.disc(x,13.68,21.06,.72,16,cream,STONE);
  cross(k,x,15.42,20.85,2.1);

  // Four shaded cloister walks around a planted patio and two-tier fountain.
  const cx = -14.5, cz = 12.55;
  for (const s of sides) {
    for (const along of [false,true]) {
      const axis = (r: number) => [cx+(along ? s*r : 0),cz+(along ? 0 : s*r)];
      const [ax,az] = axis(7.2);
      arcade(k,ax,az,along,4,3.6,2.67,4.67,cantera,STONE);
      const [wx,wz] = axis(10.12), [rx,rz] = axis(8.73);
      if (!along && s>0) {
        arcade(k,wx,wz,false,5,4,2.54,4.66,cantera,STONE);
      } else {
        k.box(wx,2.42,wz,along ? .58 : 20.76,4.49,along ? 19.68 : .58,cantera,STONE);
        for (let j = -2; j <= 2; j++) {
          const u = wx+(along ? s*.29 : j*3.64), v = wz+(along ? j*3.64 : s*.29);
          k.box(u,2.76,v,along ? .12 : 1.24,1.92,along ? 1.24 : .12,pane,GLASS);
          k.box(u,1.71,v,along ? .51 : 1.57,.2,along ? 1.57 : .51,pale,STONE);
        }
      }
      k.box(rx,4.79,rz,along ? 3.94 : 21.4,.27,along ? 13.52 : 3.94,clay);
      k.box(ax,4.61,az,along ? .96 : 14.85,.24,along ? 14.85 : .96,pale,STONE);
    }
    for (const t of sides) k.box(cx+s*3.97,.31,cz+t*3.97,4.6,.27,4.6,0x6c8742);
  }
  k.lathe(cx,cz,[[1.97,.18],[1.97,.73],[1.68,.73],[1.68,.53],[0,.53]],16,pale,STONE);
  k.lathe(cx,cz,[[1.68,.63],[0,.63]],16,0x338482,TILE);
  k.lathe(cx,cz,[[.49,.6],[.23,1.62],[1.04,2],[1.04,2.15],[.22,2.15],[0,2.72]],12,cantera,STONE);
  return k.build(T,"Ex Convento del Carmen");
}

// Bas-relief procession on the two stone flanks. Layer silhouettes, sun rays,
// tools and the projecting folds of the banner over a recessed bronze ground.
function bronzePanel(k: Model, side: number) {
  const dark = 0x25443f, edge = 0xb69859;
  const at = (u: number, y: number, offset: number): Point => [side*(7.1+offset),y,-side*u];
  const slab = (u: number, y: number, depth: number, w: number, h: number, color: number) =>
    k.box(...at(u,y,depth),.16,h,w,color,RELIEF);
  slab(0,7.69,0,9.24,8.6,dark);
  for (const s of sides) {
    slab(s*4.56,7.69,.12,.18,8.58,edge);
    slab(0,7.69+s*4.22,.12,9.22,.18,edge);
  }
  for (let i = 0; i <= 18; i++) {
    const a = PI*i/18, r = Math.min(4.41,3.84/(sin(a)+.001));
    k.pipe([at(.9*cos(a),7.86+.9*sin(a),.12),at(r*cos(a),7.86+r*sin(a),.12)],.11,.036,5,edge,RELIEF);
  }
  for (let i = -2; i <= 2; i++) {
    const u = i*1.57, h = 9.51-Math.abs(i)*.61, d = .49-Math.abs(i)*.1;
    const bronze = i%2 ? 0x508273 : 0x739680;
    const p = (du: number, y: number) => at(u+du,y,d);
    k.ball(...p(0,h),.45,8,5,bronze,RELIEF,1.18);
    slab(u,h+.28,d+.2,1.11,.12,edge);
    k.pipe([p(0,h-.44),p(0,h-1.11),p(0,5.52)],.49,.61,7,bronze,RELIEF);
    for (const s of sides) {
      k.pipe([p(s*.25,5.72),p(s*.39,3.87)],.32,.21,6,bronze,RELIEF);
      k.pipe([p(s*.31,h-.78),p(s*.71,h-1.43),p(s*.75,h-.33+s*.6)],.23,.14,6,bronze,RELIEF);
    }
  }
  k.pipe([at(-.76,4.18,.72),at(-.76,11.5,.72)],.08,.08,6,edge,RELIEF);
  for (let i = 0; i < 4; i++) {
    const p = (j: number, y: number) => at(-.76+j*.84,y+.18*sin(j*2),.72+.11*cos(j*2));
    k.face(patina,RELIEF,p(i,10),p(i+1,10),p(i+1,11.32),p(i,11.32));
  }
}

function bombilla(T: Three) {
  const k = new Model(), limestone = 0xe0ccac, ash = 0xb69d80, gold = 0xc59c51;
  k.box(0,.08,20,33,.16,73,0xc3b9a5);
  for (let i = 0; i < 10; i++) {
    const span = 25-i*.8;
    k.box(0,.26+i*.2,0,span,.2,span,limestone,STONE);
  }
  k.box(0,7.65,0,14.1,11,14.1,ash,STONE);
  k.box(0,13.06,0,15.16,.54,15.16,limestone,STONE);
  k.box(0,19.38,0,11.4,12.2,11.4,limestone,STONE);
  // Setbacks and vertical flutes continue around all four faces.
  for (const s of sides) {
    bronzePanel(k,s);
    for (const t of sides) {
      k.box(s*6.18,8.29,t*6.18,2.91,12.32,2.91,limestone,STONE);
      for (let j = 0; j < 3; j++) {
        const u = 4.79-j*.76, h = 22.26+1.38*j;
        k.box(s*u,(h+13)/2,t*5.92,.59,h-13,.72,ash,STONE);
        k.box(t*5.92,(h+13)/2,s*u,.72,h-13,.59,ash,STONE);
      }
      k.box(t*5.16,8.36,s*7.56,.36,12.44,.34,cream,STONE);
      k.box(t*5.16,2.2,s*8.11,.53,.1,.45,amber,LAMP);
    }
    // Deeply nested portal with patterned metal grille and a winged sun.
    for (let i = 0; i < 4; i++) {
      const w = 9.32-i*.96, h = 9.88-i*.62;
      k.box(0,2.16+h/2,s*(7.23+i*.22),w,h,.43,i%2 ? ash : limestone,STONE);
    }
    k.box(0,5.72,s*8.17,5.18,7.12,.23,0x172e30,RELIEF);
    for (let i = -7; i <= 7; i++) {
      const h = 6.93-.35*(Math.abs(i)%3);
      k.box(i*.34,2.17+h/2,s*8.33,.076,h,.09,patina,RELIEF);
    }
    for (const y of [2.8,5.66,8.96]) k.box(0,y,s*8.36,5.14,.16,.12,gold,RELIEF);
    k.disc(0,16.8,s*5.84,1.29,28,patina,RELIEF,s);
    k.disc(0,16.8,s*5.9,.96,28,gold,RELIEF,s);
    for (const t of sides) for (let i = 0; i < 5; i++) {
      k.box(t*(1.64+i*.11),16.06+i*.36,s*5.91,1.51+i*.22,.26,.22,patina,RELIEF);
    }
    for (let i = -4; i <= 4; i++) {
      const h = 6.48-.44*Math.abs(i);
      k.box(i*.59,25.5-h/2,s*5.75,.26,h,.28,ash,STONE);
      k.box(s*5.75,25.5-h/2,i*.59,.28,h,.26,ash,STONE);
    }
  }
  for (let i = 0; i < 5; i++) {
    const size = 11.76-i*1.53;
    k.box(0,25.86+i*.9,0,size,.9,size,i%2 ? ash : limestone,STONE);
    k.box(0,26.28+i*.9,0,size+.23,.15,size+.23,cream,STONE);
  }

  k.box(0,.32,33,14,.2,35,0x2a6162,WATER);
  for (const s of sides) {
    k.box(s*7.29,.41,33,.58,.5,35,limestone,STONE);
    k.box(0,.41,33+s*17.8,15.16,.5,.6,limestone,STONE);
    k.box(s*14.36,.21,20,3.84,.22,72,0x658149);
    for (let i = 0; i < 12; i++) {
      const x = s*14.39, z = i*6.15-13.8, h = 8.2+.86*sin(i*4+s);
      k.lathe(x,z,[[.2,.3],[.16,2.5]],7,0x5b4030);
      k.lathe(x,z,[[0,1.12],[1.03,1.64],[1.21,h*.45],[.86,h*.78],[0,h+.8]],10,0x285638,CYPRESS);
      for (let j = 0; j < 4; j++) {
        const a = i+j*PI/2;
        k.lathe(x+.57*cos(a),z+.57*sin(a),[[0,1.48],[.77,2.22],[.61,h*.57],[0,h*.88]],6,
          j%2 ? 0x416739 : 0x345d2f,CYPRESS);
      }
      k.lathe(x-s*1.5,z,[[.24,.32],[.19,.5],[0,.5]],8,amber,LAMP);
    }
  }
  return k.build(T,"Parque de la Bombilla y Monumento a Álvaro Obregón");
}

function loreto(T: Three) {
  const k = new Model(), oxblood = 0x913b29, roof = 0x684238, basalt = 0x695e53;
  k.box(0,.12,0,76,.24,60,0xc8ac89);
  k.box(0,.25,0,39,.04,29,0xe2caaa);
  // Pitched mill sheds surround the courtyard. Each wing has a deep arcade,
  // a row of recessed shop fronts and a strip of high factory lights.
  function wing(x: number, z: number, yaw: number, bays: number, width: number) {
    const length = 5*bays;
    const at = (u: number, y: number, v: number): Point =>
      [x+u*cos(yaw)+v*sin(yaw),y,z-u*sin(yaw)+v*cos(yaw)];
    const box = (u: number, y: number, v: number, w: number, h: number, d: number,
                 color: number, finish = 0, slope = 0) => k.box(...at(u,y,v),w,h,d,color,finish,yaw,slope);
    const panel = (u: number, y: number, v: number, w: number, h: number, color: number, finish = 0) => {
      const a = (v < -width ? -1 : 1)*w/2;
      k.face(color,finish,at(u-a,y-h/2,v),at(u+a,y-h/2,v),at(u+a,y+h/2,v),at(u-a,y+h/2,v));
    };
    arcade(k,x,z,Math.abs(sin(yaw))>.5,bays,5,3.45,6.04,oxblood,BRICK);
    box(0,3.09,-(width+3.3)/2,length,5.7,width-3.3,clay,BRICK);
    box(0,7.64,-width/2,length,3.4,width,clay,BRICK);
    box(0,6.03,-1.47,length+.27,.27,4.09,pale,STONE);
    box(0,9.28,-width/2,length+.3,.3,width+.76,pale,STONE);
    const rise = 2.76, angle = Math.atan2(rise,width/2);
    for (const s of sides) {
      box(0,9.44+rise/2,-width/2+s*width/4,length+.59,.24,Math.hypot(width/2,rise)+.69,roof,0,s*angle);
      const u = s*length/2, ridge = at(u,9.44+rise,-width/2);
      k.face(oxblood,BRICK,at(u,9.42,s>0 ? 0 : -width),at(u,9.42,s>0 ? -width : 0),ridge);
    }
    box(0,12.26,-width/2,length+.66,.26,.4,clay);
    for (let j = 0; j < bays; j++) {
      const u = (j+.5-bays/2)*5;
      panel(u,2.41,-3.27,3.23,4.32,iron);
      panel(u,2.42,-3.24,2.94,3.96,pane,GLASS);
      panel(u,2.42,-3.21,.1,4.1,iron);
      panel(u,3.66,-3.2,3.06,.14,iron);
      for (const v of [.06,-width-.06]) {
        panel(u,7.65,v,3.23,1.94,pane,GLASS);
        box(u,8.7,v,3.54,.24,.47,pale,STONE);
        box(u,6.61,v,3.54,.2,.45,pale,STONE);
        for (const t of sides) panel(u+t*.54,7.65,v+Math.sign(v)*.034,.1,1.94,iron);
      }
      panel(u,2.88,-width-.07,2.66,3.8,pane,GLASS);
      box(u,4.88,-width-.1,3.12,.23,.44,pale,STONE);
      box(u-2.49,4.74,-width-.12,.51,9.12,.49,oxblood,BRICK);
    }
  }
  wing(0,-15,0,8,13);
  for (const s of sides) {
    wing(20*s,0,-s*PI/2,6,16);
    wing(12.5*s,15,PI,3,13);
    for (const t of sides) {
      k.box(s*28,4.78,t*21.5,16,9.09,13,oxblood,BRICK);
      k.box(s*28,9.42,t*21.5,16.48,.29,13.48,pale,STONE);
      k.box(s*28,9.61,t*21.5,15.74,.19,12.74,roof);
      // Paired industrial lights and a continuous sill wrap each corner.
      for (const along of [false,true]) {
        const at = (u: number, y: number, offset: number): Point =>
          along ? [s*(36+offset),y,t*21.5-s*u] : [s*28+t*u,y,t*(28+offset)];
        for (const u of [-3.1,3.1]) {
          for (const h of [3.12,7.29]) {
            k.face(pane,GLASS,at(u-1.69,h-1.27,.05),at(u+1.69,h-1.27,.05),
              at(u+1.69,h+1.27,.05),at(u-1.69,h+1.27,.05));
            k.face(iron,METAL,at(u-.09,h-1.27,.09),at(u+.09,h-1.27,.09),
              at(u+.09,h+1.27,.09),at(u-.09,h+1.27,.09));
          }
        }
        k.box(...at(0,5.22,.12),along ? .41 : 16,.34,along ? 13 : .41,pale,STONE);
        k.box(...at(0,1.66,.12),along ? .41 : 16,.22,along ? 13 : .41,pale,STONE);
      }
    }
  }
  // Entry lintel with raised cast metal letters.
  k.box(0,7.96,26.4,10.32,3.08,3.25,oxblood,BRICK);
  k.box(0,9.56,26.4,10.64,.29,3.67,pale,STONE);
  k.box(0,7.89,28.12,9.06,2.03,.26,basalt);
  // Each pair of digits gives one (x,y) point on a 2 by 3 lettering grid.
  const letters = ["030020","0003232000","0003232202 0220","23030020 0222","0323 1310","0003232000"];
  for (const [i,letter] of letters.entries()) for (const stroke of letter.split(" ")) {
    for (let j = 2; j < stroke.length; j += 2) {
      const point = (n: number): Point => [-3.91+i*1.39+Number(stroke[n])*.43,7.22+Number(stroke[n+1])*.44,28.31];
      k.pipe([point(j-2),point(j)],.075,.075,5,cream,TILE);
    }
  }

  // The stack has an open flared lip, a dark firebrick lining, iron hoops
  // and a stepped stone footing. The shader wraps brick courses around it.
  k.box(-15,1.34,-7,5.54,2.2,5.54,basalt,STONE);
  k.box(-15,2.56,-7,5.89,.29,5.89,pale,STONE);
  k.lathe(-15,-7,[[2.61,2.7],[2.61,4.2],[2.13,4.87],[1.25,26.68],[1.51,27.02],
    [1.51,27.7],[1.66,27.85],[1.66,28.24],[1.04,28.24]],24,clay,STACK);
  k.lathe(-15,-7,[[1.04,28.24],[1.04,25.85],[0,25.85]],24,0x32231f);
  for (let i = 0; i < 7; i++) {
    const y = 5.5+3.33*i, r = 2.18-.88*(y-4.87)/21.81;
    k.lathe(-15,-7,[[r-.09,y],[r,y],[r,y+.16],[r-.09,y+.16]],20,iron,METAL);
  }
  // Festoon cables droop between opposing galleries. Each pendant shares
  // the exact cable sample, including the short vertical socket.
  for (const z of [-10,-5,0,5,10]) {
    const cable: Point[] = [];
    for (let j = -10; j <= 10; j++) {
      const x = j*2, y = 4.52+.004*x*x;
      cable.push([x,y,z]);
      if (Math.abs(j)<10) {
        k.pipe([[x,y,z],[x,y-.18,z]],.041,.05,4,iron);
        k.ball(x,y-.28,z,.126,5,2,amber,LAMP,1.35);
      }
    }
    k.pipe(cable,.033,.033,4,iron);
  }
  for (const s of sides) for (const z of [-9,1,10]) {
    const x = s < 0 && z === -9 ? -9.5 : 11.5*s;
    k.lathe(x,z,[[.13,.27],[.13,1.1],[1.14,1.1],[1.14,1.21],[0,1.21]],10,0x865333);
    k.lathe(x,z,[[.055,1.21],[.055,3.26]],6,iron);
    k.lathe(x,z,[[2.39,2.76],[2.39,2.99],[.16,3.81],[0,3.88]],10,s>0 ? 0xbc452f : 0xd4a344);
    for (const t of sides) {
      k.box(x+1.53*t,.57,z,.66,.6,.74,basalt);
      k.box(x+1.85*t,1.16,z,.09,.67,.74,0x8b492f);
    }
  }
  k.lathe(0,0,[[3.77,.27],[3.77,.79],[3.44,.79],[3.44,.53],[0,.53]],20,cantera,STONE);
  k.lathe(0,0,[[3.44,.71],[0,.71]],20,0x467f76,TILE);
  k.lathe(0,0,[[.64,.7],[.38,1.82],[1.68,2.29],[1.68,2.5],[.31,2.5],[0,3.04]],14,pale,STONE);
  return k.build(T,"Plaza Loreto");
}

const district = "San Ángel";
export const landmarks = [
  { id: "san_angel_casa_estudio", footprint: [34, 24], replaces: "casa_estudio_diego_frida", name: "Museo Casa Estudio Diego Rivera y Frida Kahlo",
    district, lat: 19.3497, lon: -99.1920, heading: -11*PI/180, radius: 22, build: studios },
  { id: "san_angel_ex_convento", replaces: "convento_carmen_san_angel", name: "Ex Convento del Carmen (San Ángel)",
    district, lat: 19.3447, lon: -99.1886, heading: -.13, radius: 37, build: convent },
  { id: "san_angel_bombilla", replaces: "monumento_alvaro_obregon", name: "Parque de la Bombilla y Monumento a Álvaro Obregón",
    district, lat: 19.3455, lon: -99.1872, heading: -107.6*PI/180, radius: 60, build: bombilla },
  { id: "san_angel_plaza_loreto", replaces: "plaza_loreto_san_angel", name: "Plaza Loreto",
    district, lat: 19.3389, lon: -99.1928, radius: 49, build: loreto },
] satisfies V2LandmarkSpec[];

export default landmarks;
