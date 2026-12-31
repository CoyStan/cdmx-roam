import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";

type Three = Pick<typeof import("three"), "Group" | "Mesh" | "MeshStandardMaterial">;
type Point = [number, number, number];
const { sin, cos, PI } = Math, TAU = 2 * PI;
const GLASS = 1, COPPER = 2, LAMP = 3, PORTAL = 4, GOLD = 5, STONE = 6, OFFICE = 7, PLAZA = 8, RUIN = 9;
const cantera = 0xeadbc2, sand = 0xc7ad90, tezontle = 0x89463b, basalt = 0x514943;
const gilt = 0xf6b934, bronze = 0x725034, ink = 0x292629, amber = 0xffcc83;
const nuevaName = "Nueva Basílica de Guadalupe";
const antiguaName = "Antigua Basílica de Guadalupe";
const plazaName = "Plaza de las Tres Culturas · Tlatelolco";

class Model extends Kit {
  face(hex: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const scale = 127 / Math.hypot(nx, ny, nz), start = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx * scale, ny * scale, nz * scale);
      this.tone.push(hex >> 16, (hex >> 8) & 255, hex & 255, surface);
    }
    this.idx.push(start, start + 1, start + 2);
    if (d) this.idx.push(start, start + 2, start + 3);
  }
}

function material(THREE: Three) {
  return dress(new THREE.MeshStandardMaterial(), "norte-iconos", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vSurface = floor(tone.a * 255. + .5);
        vLocal = position; vFace = normal;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;
      float norteHash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1137,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        vec3 warm = vec3(1.,.57,.23);
        float rough = .84, metal = 0.;
        float y = vLocal.y;
        if (vSurface == ${GLASS}.) {
          rough = .17; metal = .37;
          glow = warm * (.095 + .26 * vPaint.r);
        } else if (vSurface == ${COPPER}.) {
          rough = .46; metal = .27;
          glow = paint * (.22 + .48 * smoothstep(14.,40.,y));
        } else if (vSurface == ${LAMP}.) {
          glow = paint * 3.1;
        } else if (vSurface == ${PORTAL}.) {
          rough = .25;
          glow = warm * (.46 + 1.55 * vPaint.r + .38 * smoothstep(3.,9.,y));
        } else if (vSurface == ${GOLD}.) {
          rough = .31; metal = .48;
          glow = paint * vec3(1.3,.95,.48);
        } else if (vSurface == ${STONE}. || vSurface == ${RUIN}.) {
          vec2 uv = abs(vFace.y) > .7 ? vLocal.xz :
            vec2(abs(vFace.x) > .7 ? vLocal.z : vLocal.x, y);
          vec2 block = uv * vec2(1.25,2.7);
          vec2 fw = max(fwidth(block),vec2(.001));
          block.x += .5 * mod(floor(block.y),2.);
          vec2 joint = smoothstep(vec2(.43), vec2(.46) + fw, abs(fract(block) - .5));
          float detail = 1. - smoothstep(.28,1.,max(fw.x,fw.y));
          paint *= 1. + detail * (.31 * (norteHash(floor(block)) - .5) - .24 * max(joint.x,joint.y));
          float wash = .22 + .62 * exp(-.09 * y) + .18 * smoothstep(17.,30.,y);
          glow = paint * warm * wash * (vSurface == ${RUIN}. ? .42 : 1.);
        } else if (vSurface == ${OFFICE}. && abs(vFace.z) > .9) {
          vec2 pane = vec2((vLocal.x - 6.) / 2., (y - 7.) / 4.);
          float fade = smoothstep(.22,.9,max(fwidth(pane.x),fwidth(pane.y)));
          float seed = norteHash(floor(pane) + vFace.z * 9.);
          rough = .18; metal = .44;
          paint *= mix(.78 + .44 * seed, 1., fade);
          glow = warm * mix(step(.83,seed) * .5, .085, fade);
        } else if (vSurface == ${PLAZA}.) {
          // Light pools follow the two rows of low lanterns on the central walk.
          float lampX = clamp(floor(vLocal.x / 16. + .5), -3., 3.) * 16.;
          vec2 delta = vec2(vLocal.x - lampX, abs(vLocal.z - 13.) - 5.);
          glow = warm * (.018 + .36 * exp(-.12 * dot(delta,delta)));
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
}

function assemble(THREE: Three, name: string, k: Model, yaw: number) {
  const group = new THREE.Group(), mesh = new THREE.Mesh(k.geometry(), material(THREE));
  group.name = name;
  mesh.rotation.y = yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

function cross(k: Model, x: number, y: number, z: number, h: number) {
  k.box(x,y+h*.5,z,h*.098,h,h*.098,gilt,GOLD);
  k.box(x,y+h*.7,z,h*.57,h*.095,h*.11,gilt,GOLD);
}

// Local +Z is the facade normal. The fanlight, voussoirs and door leaves
// share a spring line, including on the seven radial bays at Tepeyac.
function portal(k: Model, x: number, z: number, yaw: number, base: number, spring: number, r: number, trim: number) {
  const at = (u: number, y: number, d: number): Point =>
    [x + u*cos(yaw) + d*sin(yaw), y, z - u*sin(yaw) + d*cos(yaw)];
  const arc = (i: number, radius: number, depth: number) =>
    at(radius*cos(i*PI/12), spring + radius*sin(i*PI/12), depth);
  const h = spring - base, mid = base + h/2;
  k.face(0x85532b,PORTAL,at(-r,base,0),at(r,base,0),at(r,spring,0),at(-r,spring,0));
  for (const s of [-1,1]) {
    k.box(...at(s*r*.5,mid,.04),r*.94,h*.94,.07,0x633e29,PORTAL,yaw);
    k.box(...at(s*r*1.09,mid,.04),r*.18,h,r*.24,trim,STONE,yaw);
    k.box(...at(s*r*1.09,spring,.05),r*.32,r*.16,r*.32,cantera,STONE,yaw);
  }
  for (let i = 0; i < 12; i++) {
    k.face(i%2 ? 0xfbb449 : 0xb76329,PORTAL,at(0,spring,0),arc(i,r,0),arc(i+1,r,0));
    k.face(i%3 === 1 ? cantera : trim,STONE,arc(i,r,.09),arc(i,r*1.18,.09),
      arc(i+1,r*1.18,.09),arc(i+1,r,.09));
    if (i%2 === 1) k.pipe([at(0,spring,.07),arc(i,r,.07)],r*.025,r*.018,4,bronze);
  }
  k.box(...at(0,mid,.09),r*.065,h,.1,bronze,0,yaw);
  k.box(...at(0,spring,.1),2*r,r*.08,.12,bronze,0,yaw);
}

function nueva(THREE: Three) {
  const k = new Model(), teal = 0x29685f, concrete = 0xd3c4ab;
  const polar = (a: number, r: number, h: number): Point => [r*sin(a), h, r*cos(a)];
  // The atrium fans out from the circular flight of steps.
  for (let i = -12; i <= 12; i++) {
    const a = i*PI/36, b = (i+1)*PI/36;
    if (i < 12) for (const [inner,outer] of [[51,62],[62,63],[63,76],[76,77],[77,89]]) {
      const color = outer-inner === 1 ? 0x998372 : i%2 ? 0xdcc9b0 : 0xd4bda2;
      k.face(color,0,polar(a,outer,.14),polar(b,outer,.14),polar(b,inner,.14),polar(a,inner,.14));
    }
    if (i%3 === 0) {
      k.box(...polar(a,85,.79),.8,1.3,.8,basalt,0,a);
      k.box(...polar(a,85,1.54),.73,.22,.73,amber,LAMP,a);
    }
  }
  for (let i = 0; i < 5; i++) {
    const r = 53-i*.83, h = i*.21;
    k.lathe(0,0,[[r,h],[r,h+.21],[i === 4 ? 0 : r-.83,h+.21]],72,i%2 ? sand : concrete);
  }

  // A curved generatrix runs from a lifted front eave to an off-axis lantern.
  // Each standing seam has a raised edge, visible even in silhouette.
  const bays = 36, step = TAU/bays;
  const rise = (a: number) => Math.max(0,cos(a)) ** 6;
  function roof(a: number, t: number, seam = 0): Point {
    const r = (50 + 2*rise(a))*(1-t) + 3.1*t;
    const y = 11.7 + 28.3*(.38*t + .62*t*t) + 9.5*rise(a)*(1-t) + seam*sin(PI*t);
    return [r*sin(a),y,r*cos(a)-15*t];
  }
  const copper = [0x538f7d,0x609e88,0x498c80,0x579782,0x509483];
  for (let i = 0; i < bays; i++) {
    const a = (i-.5)*step, b = a+step, mid = a+step/2;
    for (let j = 0; j < 9; j++) {
      const t = j/9, u = (j+1)/9, edge = a + step*.066;
      k.face(teal,COPPER,roof(a,t),roof(edge,t,.32),roof(edge,u,.32),roof(a,u));
      k.face(copper[i%5],COPPER,roof(edge,t,.32),roof(b,t),roof(b,u),roof(edge,u,.32));
    }
    const eave = (angle: number, drop: number): Point => {
      const [x,y,z] = roof(angle,0);
      return [x,y-drop,z];
    };
    const rim = (angle: number) => polar(angle,45,roof(angle,0)[1]-1.15);
    k.face(teal,COPPER,eave(a,1),eave(b,1),roof(b,0),roof(a,0));
    k.face(sand,0,eave(a,1),rim(a),rim(b),eave(b,1));
    k.face(0x374f52,GLASS,polar(a,45,1.05),polar(b,45,1.05),rim(b),rim(a));
    k.pipe([polar(a,46,1.05),polar(a,48.5,rim(a)[1])],.54,.94,8,concrete,STONE);
    const h = (rim(a)[1]+rim(b)[1])/2;
    k.box(...polar(mid,44.95,h-1.1),7.89,.29,.38,concrete,0,mid);
    k.box(...polar(mid,45.12,h-1.34),7.48,.1,.15,amber,LAMP,mid);
    if (i <= 3 || i >= bays-3) {
      const [x,,z] = polar(mid,45.09,0), lift = rise(mid);
      portal(k,x,z,mid,1.05,5.6+3.3*lift,2.78,concrete);
      for (let j = -2; j <= 2; j++) {
        k.box(...polar(mid+j*.029,45.16,h-3.34),.88,2.85,.32,
          [0xbd6f33,0x367c73,0xe1a64c][Math.abs(j)],GLASS,mid);
      }
    } else {
      for (let j = -1; j <= 1; j++) {
        k.box(...polar(mid+j*.044,45.08,(h+1.05)/2),.17,h-1.05,.32,bronze,0,mid);
      }
      k.box(...polar(mid,45.2,3.1),7.86,4.1,.56,0xb48b6b,STONE,mid);
    }
  }
  k.lathe(0,-15,[[3.12,39.9],[3.12,40.7],[2.36,41.4],[2.36,43],[0,43]],36,teal,COPPER);
  k.lathe(0,-15,[[2.4,41.6],[2.4,42.35]],36,gilt,GOLD);
  cross(k,0,43,-15,11.6);
  // Sunburst above the main doors.
  k.disc(0,14.34,45.65,1.84,24,gilt,GOLD);
  k.disc(0,14.34,45.69,1.33,24,teal,COPPER);
  for (let i = 0; i < 16; i++) {
    const ray = (a: number, r: number): Point => [r*cos(a),14.34+r*sin(a),45.66];
    const a = i*TAU/16;
    k.face(gilt,GOLD,ray(a-.1,1.8),ray(a,i%2 ? 2.14 : 2.46),ray(a+.1,1.8));
  }
  cross(k,0,13.31,45.81,2.1);
  return assemble(THREE,nuevaName,k,1.12);
}

// Four open arches around a suspended bell. The soffits are visible from below.
function belfry(k: Model, x: number, z: number, y: number, scale: number) {
  const slab = (level: number, width: number, h: number, color: number) =>
    k.box(x,y+scale*level,z,width*scale,h*scale,width*scale,color,STONE);
  slab(.36,7.6,.72,cantera);
  for (const dx of [-1,1]) for (const dz of [-1,1]) {
    k.box(x+dx*2.37*scale,y+3.55*scale,z+dz*2.37*scale,1.74*scale,5.7*scale,1.74*scale,cantera,STONE);
    k.box(x+dx*2.37*scale,y+4.16*scale,z+dz*2.37*scale,2*scale,.34*scale,2*scale,sand,STONE);
  }
  for (let side = 0; side < 4; side++) {
    const a = side*PI/2;
    const at = (u: number, h: number, d: number): Point =>
      [x+scale*(u*cos(a)+d*sin(a)),y+scale*h,z+scale*(d*cos(a)-u*sin(a))];
    const arch = (i: number, d: number) => at(1.5*cos(i*PI/8),4.16+1.5*sin(i*PI/8),d);
    const top = (i: number, d: number) => at(1.5*cos(i*PI/8),6.4,d);
    for (let i = 0; i < 8; i++) {
      k.face(i%2 ? cantera : sand,STONE,arch(i+1,3.24),arch(i,3.24),top(i,3.24),top(i+1,3.24));
      k.face(sand,STONE,arch(i,1.5),arch(i+1,1.5),top(i+1,1.5),top(i,1.5));
      k.face(basalt,0,arch(i,1.5),arch(i,3.24),arch(i+1,3.24),arch(i+1,1.5));
    }
    k.box(...at(0,5.98,3.29),.58*scale,.78*scale,.29*scale,cantera,STONE,a);
  }
  k.lathe(x,z,[[1.15,2.23],[.86,2.74],[.65,3.98],[.18,4.36],[.15,6.4]]
    .map(([r,h]) => [r*scale,y+h*scale]),10,bronze,GOLD);
  k.ball(x,y+2.19*scale,z,.25*scale,6,4,bronze);
  slab(6.54,7.22,.46,sand);
  slab(6.96,7.66,.38,cantera);
}

function bellTower(k: Model, x: number, z: number) {
  k.box(x,10.85,z,7.5,20.5,7.5,tezontle,STONE);
  for (const dx of [-1,1]) for (const dz of [-1,1]) {
    k.box(x+dx*3.46,10.85,z+dz*3.46,.93,20.6,.93,cantera,STONE);
  }
  for (const h of [1.55,13.7,19.95,20.8]) k.box(x,h,z,8.2,.53,8.2,cantera,STONE);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2;
    k.box(x+3.78*sin(a),16.75,z+3.78*cos(a),1.56,3.85,.23,ink,GLASS,a);
    k.box(x+3.81*sin(a),14.82,z+3.81*cos(a),2.3,.33,.5,sand,STONE,a);
  }
  belfry(k,x,z,21,1);
  belfry(k,x,z,28.15,.73);
  k.lathe(x,z,[[2.69,33.36],[2.69,34.1],[2.22,35.4],[1.07,36.8],[.45,37.22],[0,37.22]],8,tezontle,STONE,PI/8);
  k.lathe(x,z,[[2.8,33.49],[2.8,33.93]],8,cantera,STONE,PI/8);
  cross(k,x,37.19,z,2.18);
}

function tiledDome(k: Model) {
  const z = -3;
  k.lathe(0,z,[[10.6,18],[10.6,25.15],[11.15,25.46],[11.15,26.15],[0,26.15]],16,cantera,STONE,PI/16);
  for (let i = 0; i < 16; i++) {
    const a = i*TAU/16, b = a+PI/16;
    k.box(10.43*sin(a),22.42,z+10.43*cos(a),2.18,3.94,.25,0x644337,PORTAL,a);
    k.box(10.58*sin(b),22.59,z+10.58*cos(b),.68,5.4,.55,sand,STONE,b);
  }
  const tile = (i: number, j: number, lift = 0): Point => {
    const a = i*TAU/48, angle = j*1.42/10, r = (10.73+lift)*cos(angle);
    return [r*sin(a),26.1+(11.82+lift)*sin(angle),z+r*cos(a)];
  };
  for (let i = 0; i < 48; i++) {
    for (let j = 0; j < 10; j++) {
      const color = [0xf2ad20,0xfac53e,0xe89a16,0xffd453][(i+j*3)%4];
      k.face(color,GOLD,tile(i,j),tile(i+1,j),tile(i+1,j+1),tile(i,j+1));
    }
    if (i%6 === 0) for (let j = 0; j < 10; j++) {
      // Follow the meridian with a triangular ridge so the rib tapers with the tiles.
      k.face(cantera,STONE,tile(i-.19,j),tile(i,j,.28),tile(i,j+1,.28),tile(i-.19,j+1));
      k.face(sand,STONE,tile(i,j,.28),tile(i+.19,j),tile(i+.19,j+1),tile(i,j+1,.28));
    }
  }
  k.lathe(0,z,[[2,37.68],[2,38.3],[1.58,38.52],[1.58,41.1],[2,41.26],[2,41.61],[0,41.61]],8,cantera,STONE,PI/8);
  k.lathe(0,z,[[1.83,41.61],[1.48,42.72],[.43,43.53],[0,43.53]],12,gilt,GOLD);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4;
    k.box(1.49*sin(a),39.84,z+1.49*cos(a),.69,1.92,.18,bronze,PORTAL,a);
  }
  cross(k,0,43.48,z,3.65);
}

function antigua(THREE: Three) {
  const k = new Model();
  for (let i = 0; i < 4; i++) k.box(0,.1+i*.2,1,47-i, .2,62-i*1.3,i%2 ? sand : cantera);
  k.box(0,8.85,0,37,16.1,49,tezontle,STONE);
  k.box(0,18.26,0,17,5.58,50,0xab6550,STONE);
  k.box(0,17.71,-3,38,4.7,16,tezontle,STONE);
  for (const s of [-1,1]) {
    k.box(13.55*s,16.99,0,10.1,.55,49.5,cantera,STONE);
    k.box(8.5*s,20.85,0,.69,.72,50.45,cantera,STONE);
    for (let j = -2; j <= 2; j++) {
      const z = 7.1*j;
      k.box(18.53*s,9.74,z,1.36,14.6,1.36,sand,STONE);
      k.box(18.63*s,15.89,z,1.72,.69,1.73,cantera,STONE);
      k.box(18.54*s,10.75,z+3.55,.28,5.33,2.2,ink,GLASS);
    }
    for (const z of [-21,21]) bellTower(k,16.78*s,z);
  }
  tiledDome(k);
  // Layered stone retablo with paired columns, a lobed crest and a central oculus.
  k.box(0,11.2,25.16,13.8,20.8,1.16,sand,STONE);
  for (const s of [-1,1]) {
    portal(k,s*9.85,24.72,0,.8,5.44,1.82,cantera);
    k.box(s*9.85,8.26,24.83,5.68,.57,.87,cantera,STONE);
    k.disc(s*9.85,11.53,24.72,1.78,16,cantera,STONE);
    k.disc(s*9.85,11.53,24.76,1.29,16,bronze,GLASS);
    for (const x of [3.98,5.77]) {
      k.box(s*x,2.04,26,1.65,2.48,1.52,cantera,STONE);
      k.lathe(s*x,26,[[.81,3.28],[.81,3.76],[.59,4],[.48,10.73],[.83,11.09],[.83,11.62]],8,cantera,STONE);
      k.lathe(s*x,26,[[.74,12.34],[.49,13],[.42,18.73],[.76,19.17],[.76,19.57]],8,cantera,STONE);
      k.ball(s*x,20.83,26,.57,8,5,cantera,STONE,1.54);
    }
  }
  portal(k,0,25.87,0,.8,6.8,3.03,cantera);
  for (const y of [11.95,19.93]) k.box(0,y,25.97,14.5,.78,1.86,cantera,STONE);
  k.disc(0,15.96,25.82,3.04,32,cantera,STONE);
  k.disc(0,15.96,25.86,2.49,32,bronze,PORTAL);
  for (let i = 0; i < 12; i++) {
    const a = i*PI/6;
    k.pipe([[0,15.96,25.98],[2.45*sin(a),15.96+2.45*cos(a),25.98]],.08,.06,4,bronze);
  }
  const crest = (i: number): Point => [i*.77,21.6+3.3*(1+cos(i*PI/10))+.62*sin(i*PI/3)**2,25.65];
  for (let i = -10; i < 10; i++) {
    const a = crest(i), b = crest(i+1);
    k.face(tezontle,STONE,[a[0],20.2,25.65],[b[0],20.2,25.65],b,a);
    k.face(sand,STONE,[b[0],20.2,24.6],[a[0],20.2,24.6],[a[0],a[1],24.6],[b[0],b[1],24.6]);
    k.face(cantera,STONE,a,b,[b[0],b[1],24.6],[a[0],a[1],24.6]);
    k.pipe([a,b],.32,.32,6,cantera,STONE);
  }
  k.disc(0,23.9,25.81,2.22,20,cantera,STONE);
  k.disc(0,23.9,25.87,1.71,20,gilt,GOLD);
  cross(k,0,27.98,25.23,3.44);
  return assemble(THREE,antiguaName,k,-.21);
}

function excavations(k: Model) {
  const stone = [0x766c62,0x87796a,0x615953,0x968572,0x7c716a];
  // Battered walls and projecting courses step back on all four sides.
  const x = -27, z = -23;
  k.box(x,.3,z+2,65,.24,52,0x868457);
  for (let i = 0; i < 5; i++) {
    const y = .42 + 1.38*i, w = 21-2.36*i, d = 15-1.87*i;
    const corner = (j: number, inset: number, h: number): Point => [
      x + (j%4 < 2 ? 1 : -1)*(w-inset), y+h, z + (j%4 === 0 || j%4 === 3 ? 1 : -1)*(d-inset),
    ];
    for (let j = 0; j < 4; j++) {
      k.face(stone[(j+i)%5],RUIN,corner(j,0,0),corner(j+1,0,0),corner(j+1,.69,1.16),corner(j,.69,1.16));
    }
    k.box(x,y+1.27,z,2*w-.84,.22,2*d-.84,stone[(i+1)%5],RUIN);
    for (const s of [-1,1]) {
      for (let j = 0; j < 6; j++) {
        const u = 7 + (w-7)*(j+.5)/6;
        k.box(x+s*u,y+1.46,z+d-1.04,(w-7)/6-.06,.16+.19*((i+j*3)%4),1.04,stone[(i+j)%5],RUIN);
      }
    }
  }
  // Two parallel stair runs, bounded by three sloping stone stringers.
  for (const s of [-1,1]) for (let i = 0; i < 23; i++) {
    const h = (i+1)*.3;
    k.box(x+s*3.15,.42+h/2,1.86-i*.81,5.46,h,.83,stone[(i+2)%5],RUIN);
  }
  for (const dx of [-6.3,0,6.3]) {
    k.box(x+dx,3.96,-7.05,.93,.92,19.94,0xa18f73,RUIN,0,Math.atan2(6.9,18.63));
  }
  // Broken shrine foundations, an outlying altar and low excavation walls.
  function wall(x0: number, z0: number, count: number, alongZ: boolean) {
    for (let i = 0; i < count; i++) {
      const h = .37 + .17*((i*7+count)%5);
      k.box(x0+(alongZ ? 0 : i*1.54),.42+h/2,z0+(alongZ ? i*1.54 : 0),
        alongZ ? 1.26 : 1.51,h,alongZ ? 1.51 : 1.26,stone[i%5],RUIN);
    }
  }
  wall(-56,-44,26,true);
  wall(-53,-43,12,false);
  wall(-2,-40,19,true);
  wall(-55,-3,11,false);
  wall(-17,-4,9,false);
  for (const s of [-1,1]) {
    for (let j = 0; j < 5; j++) {
      k.box(x+s*5.4,7.86,z-3+j*1.41,1.39,1.08,1.38,stone[j],RUIN);
      k.box(x+s*(1.25+j*1.49),7.71,z-4.42,1.44,.78,1.49,stone[4-j],RUIN);
    }
  }
  for (let i = 0; i < 3; i++) k.box(-39,.63+.9*i,32,25-3*i,.9,18-3*i,stone[i],RUIN);
  for (let j = 0; j < 9; j++) k.box(-39,.33+.3*j,45.7-.87*j,6,.3,.91,sand,RUIN);
  for (const s of [-1,1]) {
    for (let j = 0; j < 7; j++) {
      const h = .76+.34*((j*5+(s+1))%4);
      k.box(-39+s*7.3,2.88+h/2,27+j*1.58,1.83,h,1.52,stone[j%5],RUIN);
    }
  }
}

function santiago(k: Model) {
  const wall = 0x774f42, pale = 0xbda58a;
  // Long convent nave with a raised barrel vault and massive side buttresses.
  k.box(27,.49,-22,36,.62,48,pale);
  k.box(27,8.41,-24,22,15.22,40,wall,STONE);
  k.box(27,16.15,-24,22.9,.57,40.65,pale,STONE);
  const vault = (i: number, z: number): Point => [27+9.9*cos(i*PI/12),16.42+4.48*sin(i*PI/12),z];
  for (let i = 0; i < 12; i++) {
    k.face(0x9e5a43,STONE,vault(i,-4),vault(i,-44),vault(i+1,-44),vault(i+1,-4));
    k.face(wall,STONE,[27,16.42,-44],vault(i+1,-44),vault(i,-44));
    k.face(wall,STONE,[27,16.42,-4],vault(i,-4),vault(i+1,-4));
  }
  for (const s of [-1,1]) for (let i = 0; i < 5; i++) {
    const z = -9-i*7.87;
    k.box(27+s*11.95,7.48,z,2.8,13.36,1.84,0x886252,STONE);
    k.box(27+s*11.95,14.35,z,3.13,.5,2.24,pale,STONE);
    k.box(27+s*11.04,11.87,z-3.93,.17,4.38,1.78,ink,GLASS);
    k.box(27+s*11.12,9.6,z-3.93,.38,.32,2.32,pale,STONE);
  }
  // Carved portal and a single square campanile.
  k.box(27,10.48,-3.95,14.6,19.36,1.58,wall,STONE);
  k.box(27,10.55,-3.1,10.14,19.5,.91,pale,STONE);
  portal(k,27,-2.57,0,.8,6.45,2.87,cantera);
  for (const s of [-1,1]) {
    k.lathe(27+s*4.16,-2.33,[[.85,.8],[.85,2.5],[.58,2.83],[.52,9.37],[.89,9.89],[.89,10.34]],8,cantera,STONE);
    k.box(27+s*4.16,14.83,-2.55,1.04,7.63,1.07,cantera,STONE);
    k.box(27+s*6.39,10.2,-3.18,1.16,18.8,1.18,pale,STONE);
    k.lathe(27+s*6.39,-3.18,[[.92,19.6],[.92,20.16],[.38,20.37],[0,22.35]],6,sand,STONE);
  }
  for (const y of [10.65,18.88]) k.box(27,y,-2.5,11.5,.68,1.89,cantera,STONE);
  k.disc(27,14.86,-2.51,2.89,24,cantera,STONE);
  k.disc(27,14.86,-2.44,2.13,24,ink,GLASS);
  k.box(27,14.86,-2.36,.29,4.36,.19,bronze);
  k.box(27,14.86,-2.36,4.36,.29,.19,bronze);
  k.face(pale,STONE,[20.1,19.2,-2.67],[33.9,19.2,-2.67],[27,23.28,-2.67]);
  k.face(wall,STONE,[33.9,19.2,-2.67],[20.1,19.2,-2.67],[27,23.28,-2.67]);
  for (const s of [-1,1]) k.pipe([[27+s*6.9,19.2,-2.67],[27,23.28,-2.67]],.37,.37,6,cantera,STONE);
  cross(k,27,23.19,-2.66,2.95);
  k.box(13.82,10.11,-7.23,7.49,18.62,7.49,wall,STONE);
  for (const dx of [-1,1]) k.box(13.82+dx*3.36,10.1,-3.48,.92,18.6,.83,pale,STONE);
  for (const y of [9.4,17.73,19.15]) k.box(13.82,y,-7.23,7.96,.61,7.96,pale,STONE);
  belfry(k,13.82,-7.23,19.42,1.09);
  k.lathe(13.82,-7.23,[[3.85,27.16],[3.85,27.77],[2.86,29.94],[.78,31.2],[0,31.2]],8,0x9b553b,STONE,PI/8);
  cross(k,13.82,31.18,-7.23,2.54);
  for (let j = 0; j < 4; j++) k.box(27,.26+j*.15,4.29-j*.66,16,.15,.68,pale);
}

function torre(k: Model) {
  const glass = 0x354c55, limestone = 0xc9c4b5, frame = 0x777d78;
  k.box(26,.52,35,57,.68,24,basalt);
  k.box(26,3.68,35,34,5.64,10,glass,GLASS);
  for (const s of [-1,1]) {
    for (let i = 0; i <= 10; i++) {
      k.box(6+4*i,3.68,35+s*6.56,.8,5.64,1.02,limestone);
    }
    k.box(26,5.51,35+s*8.4,47,.48,4.95,frame);
    k.box(26,5.25,35+s*10.7,46,.13,.21,amber,LAMP);
  }
  k.box(26,49,35,40,84,14,glass,OFFICE);
  for (const s of [-1,1]) {
    k.box(26+s*21.18,48.77,35,2.4,85.1,15.18,limestone);
    for (let i = 0; i <= 21; i++) {
      k.box(26,7+i*4,35+s*7.12,40,.73,.43,frame);
    }
    for (let i = 0; i <= 20; i++) {
      k.box(6+i*2,49,35+s*7.34,i%5 ? .18 : .41,84,.37,limestone);
    }
  }
  k.box(26,6.77,35,45.22,.86,15.65,limestone);
  k.box(26,91.46,35,45.22,1.17,15.65,limestone);
  k.box(26,93.67,35,37.3,3.25,11.7,basalt);
  k.box(26,95.56,35,39.5,.55,12.44,limestone);
}

function tlatelolco(THREE: Three) {
  const k = new Model();
  k.box(0,.09,0,128,.18,100,0xc7b7a3,PLAZA);
  for (let x = -56; x <= 56; x += 8) k.box(x,.195,13,.21,.03,13,0x907e6f,PLAZA);
  for (const z of [8,18]) {
    k.box(0,.195,z,126,.03,.55,0x887970,PLAZA);
    for (let x = -48; x <= 48; x += 16) {
      k.box(x,.75,z,.57,1.1,.57,basalt);
      k.box(x,1.42,z,.5,.27,.5,amber,LAMP);
      k.box(x,1.6,z,.65,.1,.65,bronze);
      k.box(x+5,.51,z,4.2,.61,.97,basalt);
      k.box(x+5,.92,z,4.37,.22,1.14,sand);
    }
  }
  excavations(k);
  santiago(k);
  torre(k);
  return assemble(THREE,plazaName,k,-.13);
}

// A named import lets the separate visit omit both Tepeyac builders.
export const plazaTresCulturas = {
  id: "plaza_tres_culturas", name: plazaName, district: "Tlatelolco", lat: 19.4511, lon: -99.1372, radius: 82, build: tlatelolco,
};

export const landmarks = [
  { id: "nueva_basilica_guadalupe", name: nuevaName, district: "Villa de Guadalupe", lat: 19.4848, lon: -99.1174, radius: 89, build: nueva },
  { id: "antigua_basilica_guadalupe", name: antiguaName, district: "Villa de Guadalupe", lat: 19.4849, lon: -99.1157, radius: 40, build: antigua },
  plazaTresCulturas,
];

export default landmarks;
