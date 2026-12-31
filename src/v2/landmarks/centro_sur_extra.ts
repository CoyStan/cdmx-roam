import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
type Profile = [number, number][];
const { PI, sin, cos } = Math;
const TAU = 2 * PI;
const STEEL = 1, LIGHT = 2, WINDOW = 3, WASH = 4, WATER = 5, TURF = 6;
const cream = 0xffedc9, iron = 0x24343f, bronze = 0xb48143, amber = 0xffce76;

class Model extends Kit {
  // Flat folds share the packed vertex format of the turned parts.
  face(color: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(x,y,z), start = this.pos.length/3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(x*scale,y*scale,z*scale);
      this.tone.push(color >> 16,(color >> 8) & 255,color & 255,kind);
    }
    this.idx.push(start,start+1,start+2);
    if (d) this.idx.push(start,start+2,start+3);
  }
}

function finish(T: Three, name: string, k: Model) {
  const material = dress(new T.MeshStandardMaterial(), "centro-sur-extra", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal;
      flat varying float vKind;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vLocal = position;
        vKind = floor(tone.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal;
      flat varying float vKind;`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .82, metal = 0.;
        if (vKind == ${STEEL}.) {
          rough = .35; metal = .55;
        } else if (vKind == ${LIGHT}.) {
          glow = paint * 3.5;
        } else if (vKind == ${WINDOW}.) {
          rough = .2; metal = .25;
          glow = vec3(1.,.47,.14) * (.77 + .23 * sin(vLocal.y * 2.));
        } else if (vKind == ${WASH}.) {
          glow = paint * vec3(.55,.44,.33);
        } else if (vKind == ${WATER}.) {
          rough = .16; metal = .32;
          float ripple = sin(vLocal.z*14. + sin(vLocal.x*4. + uTime) + uTime*1.6);
          paint += vec3(.12,.24,.22) * smoothstep(.91,1.,ripple);
          glow = paint * .23;
        } else if (vKind == ${TURF}.) {
          paint *= .94 + .12 * step(0.,sin(vLocal.z * .5984));
          glow = paint * 1.25;
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uNight * glow;");
  });
  const group = new T.Group(), mesh = new T.Mesh(k.geometry(),material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

const stadiumName = "Estadio Ciudad de los Deportes";
function stadium(T: Three) {
  const k = new Model(), concrete = 0xc5bdb0, blue = 0x1254b3, red = 0xc52540;
  // The pitch clears the continuous terrain. A bank outside the low rim
  // brings pedestrians up to the concourse above the recessed lower tier.
  const rim = (i: number, r: number, y: number): Point => {
    const a = i*TAU/48, x = sin(a), z = cos(a);
    return [(46+r)*x*(1+.23*z*z),y,(65+r)*z*(1+.23*x*x)];
  };
  function band(r: number, y: number, next: number, top: number, color: number, aisle = false) {
    for (let i = 0; i < 48; i++) {
      const a = rim(i,r,y), b = rim(i+1,r,y), c = rim(i+1,next,top), d = rim(i,next,top);
      k.face(color,WASH,a,b,c,d);
      if (aisle && i%3 === 0) {
        const edge = (p: Point, q: Point): Point =>
          [p[0]*.84+q[0]*.16,p[1]+.035,p[2]*.84+q[2]*.16];
        k.face(cream,WASH,[a[0],a[1]+.035,a[2]],edge(a,b),edge(d,c),[d[0],d[1]+.035,d[2]]);
      }
    }
  }
  for (let i = 0; i < 48; i++) k.face(0x358546,TURF,[0,.22,0],rim(i,0,.22),rim(i+1,0,.22));
  const line = (x: number, z: number, w: number, d: number) =>
    k.box(x,.244,z,w,.038,d,0xf9fae5,WASH);
  line(0,0,68,.18);
  k.lathe(0,0,[[9.25,.264],[9.04,.264]],40,cream,WASH);
  for (const s of [-1,1]) {
    line(34*s,0,.18,105);
    line(0,52.5*s,68,.18);
    line(0,36*s,40.3,.18);
    line(0,47*s,18.3,.18);
    for (const t of [-1,1]) {
      line(20.15*t,44.25*s,.18,16.5);
      line(9.15*t,49.75*s,.18,5.5);
      k.box(t*3.66,1.47,s*52.5,.17,2.5,.17,cream,WASH);
      k.pipe([[t*3.66,2.68,s*52.5],[t*3.66,.23,s*54.7]],.06,.06,5,cream);
    }
    k.box(0,2.68,s*52.5,7.5,.17,.17,cream,WASH);
    k.lathe(0,41.5*s,[[.25,.27],[0,.27]],10,cream,WASH);
  }
  band(0,1.22,0,.22,blue);
  for (let row = 0; row < 16; row++) {
    const r = 2.4*row + (row >= 8 ? 3 : 0), y = 1.22+.74*row + (row >= 8 ? 1.8 : 0);
    const color = row === 7 || row >= 13 ? red : row%2 ? blue : 0x2871cd;
    band(r+2.4,y,r,y,color,true);
    band(r+2.4,y+.74,r+2.4,y,color);
  }
  band(22.2,7.14,19.2,7.14,concrete);
  band(22.2,8.94,22.2,7.14,iron);
  band(48,0,43,6.9,0x948b7c);
  band(43,6.9,43,15.9,concrete);
  band(43,15.9,41.4,15.9,red);
  band(41.4,15.9,41.4,14.86,blue);
  for (let i = 0; i < 48; i += 2) {
    const [x,,z] = rim(i,43,0);
    const [p,,q] = rim(i-1,43,0), [u,,v] = rim(i+1,43,0);
    const a = Math.atan2(q-v,u-p);
    k.box(x,10.8,z,1.4,10.2,1.8,cream,WASH,a);
    if (i%4) {
      for (let step = 0; step < 12; step++) {
        const distance = .45+step*.83, h = 6.9-step*.575;
        k.box(x+distance*sin(a),h/2,z+distance*cos(a),6.84,h,.86,concrete,0,a);
      }
      k.box(x,9.07,z,6.3,4.55,1.56,iron,0,a);
      k.box(x,11.54,z,8,.42,3.9,blue,WASH,a);
      k.box(x+sin(a),11.26,z+cos(a),5.8,.16,.3,amber,LIGHT,a);
    }
  }

  // Four braced pylons with lamp arrays pitched down towards midfield.
  for (const i of [6,18,30,42]) {
    const [x,,z] = rim(i,42,0), a = Math.atan2(x,z);
    const at = (u: number, y: number, d: number): Point =>
      [x+u*cos(a)+d*sin(a),y,z-u*sin(a)+d*cos(a)];
    for (const s of [-1,1]) {
      k.pipe([at(s*2.7,15,0),at(s*1.5,40,0)],.32,.22,6,iron,STEEL);
      for (let j = 0; j < 5; j++) {
        const r = 2.7-j*.24, y = 15+j*5;
        k.pipe([at(s*r,y,0),at(-s*(r-.24),y+5,0)],.115,.115,5,iron,STEEL);
      }
    }
    k.box(x,41,z,12,5.5,.76,iron,STEEL,a,-.35);
    for (let j = -3; j <= 3; j++) for (let row = -1; row <= 1; row++) {
      k.box(...at(j*1.63,40.8+row*1.55,-.56-row*.57),1.38,1.36,.5,0xe4f6ff,LIGHT,a,-.35);
    }
  }
  const { group } = finish(T,stadiumName,k);
  // The registry mounts replacements at the baked anchor (-1112.05, 4822.42).
  // Centre the pitch on the requested point within that local coordinate frame.
  group.children[0].position.set(-4.10,0,-6.54);
  return { group };
}

const clockName = "Torre del Reloj · Parque México";
function clock(T: Three) {
  const k = new Model(), stone = 0xd9c6a7, jade = 0x20665d, wood = 0x915133;
  const turn = (profile: Profile, color: number, kind = WASH) => k.lathe(0,0,profile,32,color,kind);
  turn([[3.6,0],[3.6,.17],[3.13,.17],[3.13,.34],[2.7,.34],[2.7,.51],[0,.51]],stone);
  turn([[1.97,.51],[1.97,1.16],[1.69,1.45],[1.44,7.09],[1.88,7.46],[1.88,10.59],[0,10.59]],stone);
  turn([[2,1.1],[2,1.24],[1.77,1.39]],jade);
  for (let i = 0; i < 16; i++) {
    const a = i*TAU/16;
    k.box(1.55*sin(a),4.26,1.55*cos(a),.21,5.85,.48,cream,WASH,a);
    if (i%4 === 0) {
      k.box(1.79*sin(a),4,1.79*cos(a),.44,4.7,.13,jade,0,a);
      k.box(1.87*sin(a),4.5,1.87*cos(a),.13,3.18,.06,amber,LIGHT,a);
    }
  }
  for (const y of [7.23,7.53,10.44,10.74]) {
    turn([[1.75,y-.14],[2.19,y],[2.19,y+.12],[1.75,y+.12]],cream);
  }
  turn([[1.89,10.52],[1.89,10.9],[1.52,11.13],[1.52,11.42],[1.08,11.42],[1.08,11.73],[0,11.73]],jade);
  turn([[.54,11.73],[.54,12.1],[.19,12.44],[.1,13.4],[0,13.4]],bronze,STEEL);

  for (let side = 0; side < 4; side++) {
    const a = side*PI/2;
    const at = (x: number, y: number, depth: number): Point =>
      [x*cos(a)+depth*sin(a),9.05+y,depth*cos(a)-x*sin(a)];
    k.box(...at(0,0,1.61),2.69,2.76,.63,stone,WASH,a);
    function dial(r: number, depth: number, color: number, kind: number) {
      const point = (j: number) => at(r*cos(j*TAU/40),r*sin(j*TAU/40),depth);
      for (let j = 0; j < 40; j++) k.face(color,kind,at(0,0,depth),point(j),point(j+1));
    }
    dial(1.31,1.94,jade,0);
    dial(1.21,1.955,bronze,STEEL);
    dial(1.13,1.97,0xffedb9,WASH);
    function stroke(t: number, r: number, end: number, width: number, depth: number) {
      const point = (length: number, offset: number) =>
        at(length*sin(t)+offset*cos(t),length*cos(t)-offset*sin(t),depth);
      k.face(iron,0,point(r,-width),point(r,width),point(end,width),point(end,-width));
    }
    for (let j = 0; j < 60; j++) {
      stroke(j*TAU/60,j%5 ? .997 : .83,1.073,j%5 ? .013 : .04,1.99);
    }
    stroke(-.96,-.13,.63,.066,2.01);
    stroke(PI/3,-.19,.91,.04,2.02);
    dial(.085,2.03,bronze,STEEL);
  }

  // Preserve a clear path between the clock and the Foro to its north.
  const cx = 10.4;
  k.lathe(cx,0,[[7.18,0],[7,.36],[6.49,.36],[6.49,.18]],48,0x978769);
  k.lathe(cx,0,[[6.5,.21],[0,.21]],48,0x246f72,WATER);
  const arch = (z: number) => .42+1.28*(1-(z/7.2)**2);
  for (let i = 0; i < 36; i++) {
    const z = (i-17.5)*.4;
    k.box(cx,arch(z),z,2.55,.17,.39,i%3 ? wood : 0xb27543,0,0,Math.atan(.04938*z));
  }
  for (const s of [-1,1]) {
    const x = cx+1.13*s;
    const rail = (h: number) => Array.from({ length: 13 },(_,i): Point => {
      const z = (i-6)*1.2;
      return [x,arch(z)+h,z];
    });
    k.pipe(rail(-.16),.17,.17,6,jade);
    k.pipe(rail(1.08),.075,.075,6,wood);
    k.pipe(rail(.54),.045,.045,5,jade);
    for (const [px,y,z] of rail(0)) {
      k.box(px,y+.45,z,.13,1.32,.13,jade);
      if (Math.abs(z) > 7) k.ball(px,y+1.2,z,.15,8,4,amber,LIGHT);
    }
  }
  for (const [x,z,s] of [[7,1,1],[6.2,2.15,1],[13.8,-1,-1]]) {
    k.ball(x,.34,z,.32,9,5,cream,0,.56);
    k.ball(x,.53,z+.21*s,.153,8,4,0x17584b);
    k.box(x,.505,z+.38*s,.14,.056,.15,0xffae29);
    k.lathe(x,z,[[.55,.226],[.525,.226]],20,0x83bcc0);
  }
  for (let i = 0; i < 24; i++) {
    const a = i*TAU/24;
    if (Math.abs(sin(a)) < .3 || i%5 === 0) continue;
    const x = cx+6.32*sin(a), z = 6.32*cos(a);
    for (const t of [-1,0,1]) {
      k.pipe([[x,.18,z],[x+t*.33,.84+.3*cos(i+t),z+.19*t]],.095,.018,4,0x65843c);
    }
    k.lathe(x-.47*sin(a),z-.47*cos(a),[[.31,.24],[0,.24]],9,0x629843);
    if (i%3 === 0) k.ball(x-.47*sin(a),.3,z-.47*cos(a),.14,6,3,0xf790a1);
  }
  return finish(T,clockName,k);
}

// Single-stroke fascia lettering, including the accent on Medellín.
const letters: Record<string,string[]> = {
  A: ["002840","1333"], C: ["48080040"], D: ["00082847412000"],
  E: ["48080040","0434"], G: ["480800404424"], I: ["0848","2820","0040"],
  Í: ["0848","2820","0040","2839"], L: ["080040"], M: ["0008244840"],
  N: ["00084048"], O: ["0008484000"], R: ["0008484404","2440"],
  S: ["480804444000"], X: ["0840","0048"],
};
function sign(k: Model, text: string, y: number, z: number, size: number, color: number) {
  for (let i = 0; i < text.length; i++) {
    for (const path of letters[text[i]] ?? []) {
      const point = (j: number): Point =>
        [(i-(text.length-1)/2)*size*.83+(Number(path[j])-2)*size*.13,y+Number(path[j+1])*size/8,z];
      for (let j = 2; j < path.length; j += 2) {
        const [x1,y1] = point(j-2), [x2,y2] = point(j);
        const dx = x2-x1, dy = y2-y1, t = .054*size/Math.hypot(dx,dy);
        const p = (x: number, h: number, s: number, end: number): Point =>
          [x+t*(end*dx-s*dy),h+t*(end*dy+s*dx),z];
        k.face(color,LIGHT,p(x1,y1,-1,-1),p(x2,y2,-1,1),p(x2,y2,1,1),p(x1,y1,1,-1));
      }
    }
  }
}

const marketName = "Mercado Medellín";
function market(T: Three) {
  const k = new Model(), brick = 0xac4231, tile = 0xf1b04b, teal = 0x0f625e;
  const canvas = [0xdd2543,0x0da392,0xffae1e,0xe94d85,0x3984be,0xed602f];
  const produce = [0x8ab52d,0xf44825,0xffb719,0xb23966,0x43984d];
  k.box(0,.13,0,81,.26,73,0xb9a38c);
  k.box(0,2.48,0,67,4.44,59,0x713922,WINDOW);
  k.box(0,5.52,0,72,1.64,64,brick,WASH);
  k.box(0,6.38,0,73,.24,65,cream);
  // Five shallow barrel roofs with glazed ridge strips and framed end lights.
  for (let bay = -2; bay <= 2; bay++) {
    const center = bay*14.4;
    const roof = (j: number, z: number): Point => {
      const t = (j-6)/6;
      return [center+7.2*t,6.5+3.7*(1-t*t),z];
    };
    for (let j = 0; j < 12; j++) {
      const glass = j === 5 || j === 6;
      k.face(glass ? 0x6a938e : j%2 ? 0xe6c393 : 0xd4ad7f,glass ? WINDOW : 0,
        roof(j,32),roof(j+1,32),roof(j+1,-32),roof(j,-32));
      for (const s of [-1,1]) {
        const p = roof(j,32*s), q = roof(j+1,32*s), base: Point = [center,6.5,32*s];
        k.face(0x37666b,WINDOW,base,s > 0 ? q : p,s > 0 ? p : q);
        k.pipe([p,q],.15,.15,5,cream);
        if (j%2 && j !== 1 && j !== 11) k.pipe([base,p],.073,.073,4,teal);
      }
    }
    for (const i of [0,5,7]) {
      const [x,h] = roof(i,0);
      k.box(x,h+.05,0,.2,.21,64.4,teal,STEEL);
    }
  }

  // The counters sit in deep arcades. Alternate short striped valances
  // with a taller, unobstructed central passage on each street.
  for (let side = 0; side < 4; side++) {
    const a = side*PI/2, depth = side%2 ? 36 : 32, width = side%2 ? 64 : 72;
    const span = width/12;
    const at = (x: number, y: number, d: number): Point =>
      [x*cos(a)+(depth+d)*sin(a),y,(depth+d)*cos(a)-x*sin(a)];
    const block = (x: number, y: number, d: number, w: number, h: number, length: number,
      color: number, kind = 0, tilt = 0) => k.box(...at(x,y,d),w,h,length,color,kind,a,tilt);
    block(0,4.56,0,width+.2,.38,1.1,tile,WASH);
    block(0,4.32,-1.73,width,.15,2.65,cream,WASH);
    for (let i = -6; i <= 6; i++) {
      if (i !== 0 && i !== 6) block(i*span,2.35,0,.43,4.21,.43,cream);
      if (i === 6) continue;
      const x = (i+.5)*span, index = i+6+side;
      block(x,4.17,-1.25,span*.62,.12,.28,amber,LIGHT);
      if (i === -1 || i === 0) continue;
      const color = canvas[index%canvas.length];
      block(x,3.83,1.25,span-.12,.17,3.54,color,WASH,.28);
      block(x,3.15,2.93,span-.12,.43,.15,color,WASH);
      for (const t of [-1,1]) {
        block(x+span*.32*t,3.93,1.25,.31,.04,3.54,cream,0,.28);
        block(x+span*.32*t,3.15,3.02,.31,.43,.035,cream);
      }
      block(x,.72,.92,span-.72,.92,1.36,teal);
      block(x,1.23,.92,span-.55,.12,1.51,0xce8747);
      for (let j = -1; j <= 1; j++) {
        block(x+j*span*.27,1.43,.9,span*.24,.29,1.2,produce[(index+j+1)%5],WASH,.16);
      }
    }
    block(0,3.91,1.01,span*2.1,.28,3.73,teal);
    block(0,3.74,2.7,span*1.82,.09,.21,amber,LIGHT);
  }
  k.box(0,5.92,32.64,24.3,2.94,.67,teal);
  k.box(0,7.42,32.68,24.7,.17,.9,tile,WASH);
  sign(k,"MERCADO MEDELLÍN",4.95,33.01,1.72,cream);
  return finish(T,marketName,k);
}

const congressName = "Centro Médico Siglo XXI · Unidad de Congresos";
function congress(T: Three) {
  const k = new Model(), marble = 0xf3f1e6, shadow = 0xb6c4c8, green = 0x135447;
  const ring = (profile: Profile, color: number, kind = 0) => k.lathe(0,0,profile,72,color,kind);
  ring([[36,0],[36,.28],[34,.28],[34,.56],[32,.56],[32,.84],[0,.84]],0xc5bfb2);
  ring([[25,.84],[25,6.98]],0x235061,WINDOW);
  ring([[24.98,6.89],[30,6.89],[30,7.43],[25,7.43]],marble,WASH);
  k.lathe(0,0,[[25,7.43],[25,9.3]],96,0x254657,WINDOW);
  ring([[25.1,6.53],[25.1,6.76]],amber,LIGHT);
  for (let i = 0; i < 72; i++) {
    const a = i*TAU/72;
    k.box(25*sin(a),5.07,25*cos(a),.17,8.46,.32,iron,STEEL,a);
    if (i%3 || i === 0) continue;
    for (const s of [-1,1]) {
      const b = a+s*PI/29;
      k.pipe([[27*sin(a),.84,27*cos(a)],[29*sin(b),6.92,29*cos(b)]],.44,.28,8,marble,WASH);
    }
    k.box(29.3*sin(a),.97,29.3*cos(a),.88,.26,.55,iron,STEEL,a);
    k.box(29.3*sin(a),1.13,29.3*cos(a),.72,.08,.42,amber,LIGHT,a);
  }

  // Each crest and its two valleys converge at the roof lantern. Fold
  // the soffit as well so the pleats are visible from the avenue.
  const shell = (i: number, j: number, underside = false): Point => {
    const a = i*TAU/96, t = j/10, fold = i%2 ? 0 : 1;
    const r = 4.6+27.4*t+fold*1.4*t;
    const y = 9.3+14.4*Math.sqrt(1-.94*t*t)-3.53*t*t
      + fold*2.35*t - (underside ? .48 : 0);
    return [r*sin(a),y,r*cos(a)];
  };
  const drum = (i: number): Point => [25*sin(i*TAU/96),9.3,25*cos(i*TAU/96)];
  for (let i = 0; i < 96; i++) {
    k.face(shadow,WASH,drum(i),drum(i+1),shell(i+1,7,true),shell(i,7,true));
    for (let j = 0; j < 10; j++) {
      const a = shell(i,j), b = shell(i+1,j), c = shell(i+1,j+1), d = shell(i,j+1);
      const color = i%2 ? 0xe1e5e2 : marble;
      k.face(color,WASH,a,d,c);
      k.face(color,WASH,a,c,b);
      if (j >= 7) {
        k.face(shadow,0,shell(i,j,true),shell(i+1,j,true),shell(i+1,j+1,true),shell(i,j+1,true));
      }
    }
    k.face(marble,WASH,shell(i,10,true),shell(i+1,10,true),shell(i+1,10),shell(i,10));
  }

  ring([[4.65,23.62],[4.65,24.15],[4.27,24.15]],marble,WASH);
  ring([[4.27,24.15],[4.27,25.35]],0x35616a,WINDOW);
  ring([[4.27,25.35],[5.13,25.35],[5.13,25.72],[0,26.26]],marble,WASH);

  k.box(0,4.71,29.1,18,.54,11,marble,WASH);
  k.box(0,5.58,34.23,16.6,1.72,.62,green);
  sign(k,"SIGLO XXI",5.01,34.59,1.12,cream);
  for (const s of [-1,1]) {
    k.box(8.41*s,2.64,31.22,.57,3.6,.62,marble);
    k.box(8.41*s,2.6,31.56,.19,3.4,.09,amber,LIGHT);
  }
  for (let j = 0; j < 4; j++) {
    k.box(0,.105+j*.21,37.25-j*1.5,16,.21,1.5,marble);
  }
  return finish(T,congressName,k);
}

export const landmarks = [
  { id: "estadio_azulgrana", replaces: "estadio_ciudad_deportes", name: stadiumName,
    district: "Ciudad de los Deportes", lat: 19.3835, lon: -99.1783, radius: 130, heading: 19.6 * Math.PI / 180, build: stadium },
  { id: "parque_mexico_reloj", name: clockName,
    district: "Hipódromo", lat: 19.4116, lon: -99.1695, radius: 18, build: clock },
  { id: "mercado_medellin_roma_sur", replaces: "mercado_medellin", name: marketName,
    district: "Roma Sur", lat: 19.4084, lon: -99.1626, radius: 55, heading: 11.7 * Math.PI / 180, build: market },
  { id: "siglo_xxi_unidad_congresos", footprint: [70, 70], name: congressName,
    district: "Doctores", lat: 19.4071, lon: -99.1536, heading: PI/2, radius: 40, build: congress },
] satisfies V2LandmarkSpec[];

export default landmarks;
