import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
const { sin, cos, PI } = Math;
const TAU = 2 * PI;
const MARBLE = 1, BRONZE = 2, LIGHT = 3, WATER = 4, SPRAY = 5, GLASS = 6, CONCRETE = 7, COPPER = 8;
const ivory = 0xf1ebdb, limestone = 0xc9bda8, bronze = 0x486157, gold = 0xad894e;
const amber = 0xffd18b, basalt = 0x514d49, steel = 0x303c3e;

class Model extends Kit {
  // Flat faces for battered walls, folded wings and the curved gallery bays.
  face(color: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(nx,ny,nz), start = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx*scale, ny*scale, nz*scale);
      this.tone.push(color >> 16, (color >> 8) & 255, color & 255, surface);
    }
    this.idx.push(start,start+1,start+2);
    if (d) this.idx.push(start,start+2,start+3);
  }

  slope(x: number, y: number, z: number, w: number, h: number, depth: number,
        inset: number, color: number, surface = CONCRETE) {
    const corner = (i: number, top: number): Point => [
      x + (i === 1 || i === 2 ? 1 : -1) * (w/2 - inset*top),
      y + h*top, z + (i < 2 ? 1 : -1) * (depth/2 - inset*top),
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4;
      this.face(color,surface,corner(i,0),corner(j,0),corner(j,1),corner(i,1));
    }
    this.face(color,surface,corner(0,1),corner(1,1),corner(2,1),corner(3,1));
  }
}

function finish(THREE: Three, name: string, k: Model) {
  const material = dress(new THREE.MeshStandardMaterial(), "chapultepec-gateway", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vSurface = floor(tone.a * 255. + .5);
        vLocal = position;
        vFace = normal;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .83, metal = 0.;
        float y = vLocal.y;
        if (vSurface == ${MARBLE}.) {
          // Alternating beams around the shafts, fading up to the capitals.
          float lobes = .5 + .5 * cos(6. * atan(vFace.x, vFace.z + .0001));
          float wash = (.42 + 1.9 * lobes) * exp(-.088 * max(y - 2., 0.));
          glow = paint * vec3(1.,.65,.3) * (.11 + wash);
          rough = .52;
        } else if (vSurface == ${BRONZE}.) {
          metal = .62; rough = .37;
          glow = vec3(1.,.55,.19) * (.095 + .72 * max(-vFace.y, 0.)) * (.6 + paint.r);
        } else if (vSurface == ${LIGHT}.) {
          glow = paint * 3.4;
        } else if (vSurface == ${WATER}. || vSurface == ${SPRAY}.) {
          float r = length(vLocal.xz);
          float wave = sin(7. * r - 2.3 * uTime + sin(vLocal.x * 3. + uTime));
          float crest = smoothstep(.52,.99,wave) * (1. - smoothstep(.18,1.,fwidth(r)));
          paint += vec3(.12,.22,.24) * crest;
          rough = .13; metal = .24;
          glow = vec3(.08,.58,.8) * (vSurface == ${SPRAY}. ? 1.55 : .32 + .55 * crest);
        } else if (vSurface == ${GLASS}.) {
          rough = .14; metal = .46;
          float light = .38 + paint.g + .14 * cos(.51 * vLocal.x + .39 * vLocal.z);
          glow = vec3(1.45,.74,.29) * light;
          paint *= .84 + .16 * sin(1.35 * y);
        } else if (vSurface == ${CONCRETE}.) {
          vec2 joint = vec2(vLocal.x + vLocal.z, y) / vec2(3.6,1.2);
          vec2 seam = abs(fract(joint + .5) - .5);
          vec2 width = max(fwidth(joint), vec2(.001));
          vec2 lines = (1. - smoothstep(vec2(.002),.004 + width,seam)) / (1. + 90. * width);
          paint *= 1. - .32 * max(lines.x,lines.y) * (1. - abs(vFace.y));
          glow = paint * vec3(.22,.13,.055);
        } else if (vSurface == ${COPPER}.) {
          rough = .42; metal = .5;
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uNight * glow;");
  });
  const group = new THREE.Group(), mesh = new THREE.Mesh(k.geometry(), material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

function eagle(k: Model, x: number, y: number, z: number, angle: number) {
  const at = (u: number, v: number, depth: number): Point =>
    [x + u*cos(angle) + depth*sin(angle), y + v, z - u*sin(angle) + depth*cos(angle)];
  k.ball(...at(0,.78,0),.52,8,5,bronze,BRONZE,1.65);
  k.ball(...at(-.16,1.55,.17),.33,8,4,0x77734b,BRONZE);
  k.pipe([at(-.29,1.59,.25),at(-.72,1.55,.39),at(-.67,1.36,.42)],.16,.025,5,gold,BRONZE);
  for (const side of [-1,1]) {
    const root = at(0,.58,0), elbow = at(side*1.22,1.76,-.18);
    const tip = at(side*2.92,2.14,-.43), edge = at(side*1.68,.73,-.36);
    for (const depth of [-.36,.19]) {
      const ridge = at(side*1.2,1.09,depth);
      const border = [root,elbow,tip,edge];
      if (depth * side > 0) border.reverse();
      border.forEach((p,i) => k.face(i%2 ? bronze : 0x66705a,BRONZE,ridge,p,border[(i+1)%4]));
    }
    for (let i = 0; i < 6; i++) {
      k.pipe([at(side*(.56+.22*i),.9+.16*i,-.04),at(side*(1.88+.28*i),.28+.36*i,-.45)],
        .18,.024,5,i%2 ? bronze : 0x736f49,BRONZE);
    }
  }
}

const altarName = "Altar a la Patria (Monumento a los Niños Héroes)";
function altar(THREE: Three) {
  const k = new Model();
  for (let i = 0; i < 6; i++) {
    const r = 26 - .52*i, y = .17*i;
    k.lathe(0,0,[[r,y],[r,y+.17],[i === 5 ? 0 : r-.52,y+.17]],56,i%2 ? limestone : 0xdcd5c6);
  }
  // A bowed parapet ties the six shafts together behind the central memorial.
  for (let i = -15; i < 15; i++) {
    const a = (i+.5)*.1;
    k.box(21*sin(a),2.22,7-21*cos(a),2.23,2.4,1.9,limestone,MARBLE,-a);
    k.box(21*sin(a),3.5,7-21*cos(a),2.32,.21,2.22,ivory,MARBLE,-a);
  }
  for (const a of [-1.5,-.9,-.3,.3,.9,1.5]) {
    const x = 21*sin(a), z = 7-21*cos(a);
    k.box(x,2.27,z,4.76,2.5,4.76,0xe3dace,MARBLE,-a);
    k.lathe(x,z,[[2.42,3.52],[2.42,3.9],[1.99,4.15],[1.91,4.5],[1.68,26.2],
      [1.93,26.46],[1.93,26.91],[0,26.91]],24,ivory,MARBLE);
    for (let j = 0; j < 16; j++) {
      const t = TAU*j/16;
      k.pipe([[x+1.88*sin(t),4.46,z+1.88*cos(t)],[x+1.66*sin(t),26.25,z+1.66*cos(t)]],
        .115,.094,5,0xe1d9cb,MARBLE);
    }
    k.lathe(x,z,[[1.96,26.46],[1.96,26.68]],24,gold,BRONZE);
    eagle(k,x,26.91,z,-a*.75);
    k.box(x-2.4*sin(a),2.32,z+2.4*cos(a),1.28,1.58,.09,bronze,BRONZE,-a);
    k.lathe(x-3.4*sin(a),z+3.4*cos(a),[[.41,1.02],[.39,1.15],[0,1.15]],10,amber,LIGHT);
  }
  // La Patria cradles a fallen cadet above the tomb.
  k.box(0,1.56,-6,10,1.08,6,limestone,MARBLE);
  k.slope(0,2.1,-6,8.8,1.3,5,.45,ivory,MARBLE);
  k.box(0,2.77,-3.69,4.6,.62,.19,bronze,BRONZE);
  k.slope(0,3.4,-6,3.6,4,2.8,.68,ivory,MARBLE);
  for (let i = -2; i <= 2; i++) {
    k.pipe([[i*.72,3.41,-4.64],[i*.41,7.24,-5.36]],.36,.21,6,0xe4dbca,MARBLE);
  }
  k.pipe([[0,7,-6],[0,9.26,-6.26],[-.21,9.89,-6.1]],1.12,.78,9,ivory,MARBLE);
  k.ball(-.34,10.48,-5.97,.78,9,6,ivory,MARBLE,1.23);
  for (const s of [-1,1]) {
    k.pipe([[s*.79,9.36,-6.1],[s*1.57,7.89,-5.56],[s*1.1,7.64,-4.26]],.48,.31,7,ivory,MARBLE);
  }
  k.pipe([[-1.64,8.28,-4.59],[-.42,7.93,-4.44],[.69,7.93,-4.54]],.68,.52,8,limestone,MARBLE);
  k.ball(-2.04,8.46,-4.59,.58,8,5,ivory,MARBLE);
  for (const s of [-1,1]) {
    k.pipe([[.49,7.95,-4.5+s*.26],[1.93,8.27,-4.5+s*.3],[2.84,7.05+s*.24,-4.5+s*.36]],
      .39,.21,7,limestone,MARBLE);
  }
  k.pipe([[-1.46,8.36,-4.23],[-1.11,7.42,-3.84],[-1.68,6.55,-3.96]],.27,.16,6,ivory,MARBLE);
  return finish(THREE,altarName,k);
}

// Radial poses put the workers' feet on the lower ledge and their hands
// against the central block or reaching out above the water.
function worker(k: Model, angle: number, pose: number) {
  const side = pose%2 ? -1 : 1, bend = pose%3, shift = side*(.37+.27*bend);
  const at = (x: number, y: number, z: number): Point => [
    (5.75+z)*sin(angle)+x*cos(angle), 3.65+y, (5.75+z)*cos(angle)-x*sin(angle),
  ];
  const patina = [0x497266,0x62684c,0x496154][bend];
  for (const s of [-1,1]) {
    const foot = at(s*1.03,.19,s*side*.45);
    k.ball(...foot,.38,6,4,bronze,BRONZE,.6);
    k.pipe([foot,at(s*.86+shift*.58,1.45,s===side ? .93 : -.15),at(s*.37,2.61-.24*bend,0)],
      .26,.47,7,bronze,BRONZE);
  }
  const shoulder = 4.25-.33*bend;
  k.ball(...at(0,2.53-.24*bend,0),.73,7,4,bronze,BRONZE,.84);
  k.pipe([at(0,2.53-.24*bend,0),at(shift*.41,shoulder-.85,.13),at(shift,shoulder,.29)],
    .5,.82,8,patina,BRONZE);
  k.ball(...at(shift,shoulder,.29),.83,8,4,patina,BRONZE,.62);
  k.pipe([at(shift,shoulder,.29),at(shift*1.3,shoulder+.75,.55)],.36,.27,6,patina,BRONZE);
  const head = at(shift*1.3,shoulder+.92,.56);
  k.ball(...head,.46,8,5,patina,BRONZE,1.24);
  k.ball(...at(shift*1.3,shoulder+.88,.98),.13,5,3,patina,BRONZE,1.4);
  if (bend !== 0) {
    k.ball(...at(shift*1.3,shoulder+1.24,.56),.54,8,4,bronze,BRONZE,.58);
    k.ball(...at(shift*1.3,shoulder+1.15,.63),.64,8,3,bronze,BRONZE,.1);
  }
  for (const s of [-1,1]) {
    const reach = side === s;
    const elbow = at(shift+s*1.33,shoulder+(reach ? .73-.63*bend : -.92),reach ? .78 : .23);
    const hand = reach ? at(shift+s*(1.51+.46*bend),shoulder+1.98-1.36*bend,.93)
      : at(shift+s*1.92,shoulder-.98+.51*bend,-.75);
    k.pipe([at(shift+s*.59,shoulder,.3),elbow,hand],.37,.22,7,patina,BRONZE);
    k.ball(...hand,.29,6,4,patina,BRONZE,1.2);
  }
}

const fountainName = "Fuente de Petróleos";
function fountain(THREE: Three) {
  const k = new Model();
  k.lathe(0,0,[[28,-.25],[28,.18],[26,.18],[26,.61],[25.4,.81],[24.6,.81],[24.6,.57]],64,limestone);
  k.lathe(0,0,[[24.6,.57],[13.8,.57]],64,0x33828a,WATER);
  k.lathe(0,0,[[14,.56],[13.6,1.58],[14.3,1.91],[14.3,2.19],[13.5,2.19],[13.5,2]],56,0xd3c3a4);
  k.lathe(0,0,[[13.5,2],[9,2]],56,0x4c969c,WATER);
  k.lathe(0,0,[[9.1,2],[8.6,2.86],[8.6,3.15],[8,3.15],[8,3.65],[0,3.65]],48,basalt);
  k.lathe(0,0,[[8.66,2.86],[8.66,3.02]],48,amber,LIGHT);
  for (let i = 0; i < 24; i++) {
    const a = i*TAU/24;
    const arc: Point[] = [];
    for (let j = 0; j <= 8; j++) {
      const t = j/8, r = 21.4 - 6.3*t;
      arc.push([r*sin(a),.56+(i%2 ? 10 : 17)*t*(1-t),r*cos(a)]);
    }
    k.pipe(arc,.11,.057,4,0xb0e7eb,SPRAY);
    k.lathe(15.1*sin(a),15.1*cos(a),[[.89,.58],[.52,.68],[0,.68]],8,0xade3df,SPRAY);
  }
  // The tapered stone pylon rises through a ring of bronze figures and pipework.
  k.slope(0,3.65,0,8.3,5.65,8.3,.71,0x827763,MARBLE);
  k.slope(0,9.3,0,6.8,15.6,6.8,1.56,0xe9d6b0,MARBLE);
  k.slope(0,24.9,0,3.68,1.02,3.68,1.25,0xf4e5c6,MARBLE);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2;
    for (const s of [-1,1]) {
      const at = (r: number, y: number): Point => [r*sin(a)+s*1.44*cos(a),y,r*cos(a)-s*1.44*sin(a)];
      k.pipe([at(3.35,10),at(1.88,24.64)],.091,.062,5,gold,BRONZE);
      k.pipe([at(5.6,3.71),at(5.6,7.4),at(5.29,7.98),at(3.22,8.1)],.31,.31,8,bronze,BRONZE);
    }
    k.box(3.47*sin(a),9.39,3.47*cos(a),5.4,.16,.22,amber,LIGHT,a);
  }
  for (let i = 0; i < 8; i++) worker(k,(i+.5)*TAU/8,i);
  // Raised numerals on the two broad faces follow the batter of the shaft.
  const bars = ["bc","abcdfg","abcdg","abcdefg"];
  const segments = [[0,1],[.41,.5],[.41,-.5],[0,-1],[-.41,-.5],[-.41,.5],[0,0]];
  for (const s of [-1,1]) bars.forEach((digits,i) => {
    for (const letter of digits) {
      const [dx,dy] = segments[letter.charCodeAt(0)-97], horizontal = "adg".includes(letter);
      const y = 12.72+dy;
      k.box(s*((i-1.5)*1.17+dx),y,s*(3.46-.1*(y-9.3)),horizontal ? .89 : .16,
        horizontal ? .16 : 1,.15,gold,BRONZE,0,-s*.1);
    }
  });
  return finish(THREE,fountainName,k);
}

function grove(k: Model, x: number, z: number, height: number) {
  k.pipe([[x,0,z],[x+.3,height*.54,z-.23]],.44,.26,7,0x63503e);
  for (let i = 0; i < 4; i++) {
    const a = i*2.37+x, r = height*(.1+.024*i);
    const p: Point = [x+r*sin(a),height*(.8-.092*i),z+r*cos(a)];
    k.pipe([[x+.2,height*.34,z-.14],p],.25,.11,5,0x63503e);
    k.ball(...p,height*.24,7,4,[0x788445,0x596f3c,0x49673a,0x667d42][i],0,.92);
  }
}

function agaves(k: Model, x: number, y: number, z: number) {
  for (let j = 0; j < 5; j++) {
    const cx = x+(j-2)*2.04, cz = z+.49*sin(j*4);
    for (let i = 0; i < 13; i++) {
      const a = i*2.4+j, r = .26+.076*i;
      const tip: Point = [cx+r*sin(a),y+1.94-r,cz+r*cos(a)];
      const edge = (s: number): Point => [cx+.47*r*sin(a)+s*.17*cos(a),y+.58,cz+.47*r*cos(a)-s*.17*sin(a)];
      const base: Point = [cx,y,cz];
      k.face(i%2 ? 0x6e9980 : 0x567963,0,base,edge(1),tip,edge(-1));
      k.face(0x406957,0,base,edge(-1),tip,edge(1));
    }
  }
}

const tamayoName = "Museo Tamayo";
function tamayo(THREE: Three) {
  const k = new Model(), aggregate = 0xb4a18c, umber = 0x8e7968, sand = 0xc5b49d;
  // Stepped earthworks leave a deep, level cut for the entrance stair.
  k.slope(0,-.22,-7,81,2.74,46,3.8,0x72814a,0);
  for (const side of [-1,1]) {
    for (let i = 0; i < 3; i++) {
      const x = side*(24.6+i*.45), z = 16-i*2.35;
      const w = 29-i*2.35, depth = 31-i*4.7;
      k.slope(x,i*.85,z,w,.86,depth,.98,0x687746,0);
      k.box(x,i*.85+.87,z,w-1.92,.1,depth-1.92,0x81904b);
      k.box(side*(10.02+i*1.6),i*.85+.48,z,.46,1.04,depth,aggregate,CONCRETE);
    }
    agaves(k,side*23,2.6,19);
    grove(k,side*36,26,10);
    grove(k,side*39,-21,13);
  }
  for (let i = 0; i < 15; i++) {
    const rise = (i+1)*.17;
    k.box(0,rise/2,31.5-i*.53,19.6,rise,.53,i%2 ? aggregate : sand);
  }
  k.box(0,1.275,18.3,19.65,2.55,11.03,aggregate,CONCRETE);
  for (const x of [-7.85,0,7.85]) {
    for (let i = 0; i < 4; i++) {
      const z = 31.5-i*2.65;
      k.pipe([[x,.17+i*.85,z],[x,1.2+i*.85,z]],.052,.052,6,steel);
    }
    k.pipe([[x,1.2,31.5],[x,3.75,23.55],[x,3.75,22.3]],.073,.073,6,steel);
  }
  // Offset galleries with sloping retaining walls and inset clerestories.
  function gallery(x: number, y: number, z: number, w: number, depth: number, h: number, color: number) {
    k.slope(x,y,z,w,h,depth,1.45,color);
    k.box(x,y+h+.58,z,w-4.4,1.16,depth-4.4,0x5e706b,GLASS);
    for (const s of [-1,1]) {
      for (let i = 0; i <= w-4.4; i += 2.55) {
        k.box(x+i-w/2+2.2,y+h+.58,z+s*(depth/2-2.2),.13,1.16,.24,steel);
      }
      for (let i = 0; i <= depth-4.4; i += 2.55) {
        k.box(x+s*(w/2-2.2),y+h+.58,z+i-depth/2+2.2,.24,1.16,.13,steel);
      }
    }
    k.box(x,y+h+1.27,z,w-2.6,.22,depth-2.6,umber,CONCRETE);
    k.box(x,y+h+1.67,z,w-2.38,.58,depth-2.38,sand,CONCRETE);
    k.box(x,y+h+1.99,z,w-3.4,.06,depth-3.4,0x84786a);
  }
  gallery(0,2.52,-10,69,30,4.7,aggregate);
  gallery(-21,2.52,10,24,15.5,4.46,umber);
  gallery(21.4,2.52,8,25,13,5.14,aggregate);
  gallery(-7,9.18,-9,42,23,3.48,aggregate);
  gallery(21,9.18,-12,13,17,2.17,umber);
  // Parallel roof lanterns above the tallest hall.
  for (let i = 0; i < 5; i++) {
    const x = -21+i*7;
    k.box(x,15.56,-9,5.55,.32,15,sand,CONCRETE);
    k.box(x,15.03,-9,5.35,.79,14.7,0x8b9b93,GLASS);
    for (const s of [-1,1]) k.box(x+s*2.6,15.1,-9,.24,1.1,15,aggregate,CONCRETE);
  }
  k.box(0,4.67,9,18.2,4.24,9,0x414f4e,GLASS);
  for (let x = -9; x <= 9; x += 1.5) k.box(x,4.67,13.56,.13,4.24,.22,steel);
  k.box(0,5.51,13.57,18,.14,.22,steel);
  k.box(0,7.23,11.84,19.4,.92,13.68,aggregate,CONCRETE);
  k.box(0,6.72,18.33,18.44,.11,.18,amber,LIGHT);
  for (const x of [-8.55,8.55]) k.box(x,4.66,16.7,.79,4.22,1.35,umber,CONCRETE);
  // Freestanding TAMAYO letters in the forecourt.
  k.box(-17.8,.96,33,13.6,2.08,.88,basalt,CONCRETE);
  const strokes: [number,number][][] = [
    [[0,1],[1,1]],[[.5,1],[.5,0]],
    [[1.3,0],[1.8,1],[2.3,0]],[[1.48,.36],[2.12,.36]],
    [[2.7,0],[2.7,1],[3.2,.4],[3.7,1],[3.7,0]],
    [[4.1,0],[4.6,1],[5.1,0]],[[4.28,.36],[4.92,.36]],
    [[5.42,1],[5.92,.5],[6.42,1]],[[5.92,.5],[5.92,0]],
    [[6.86,.2],[6.86,.8],[7.06,1],[7.66,1],[7.86,.8],[7.86,.2],[7.66,0],[7.06,0],[6.86,.2]],
  ];
  for (const stroke of strokes) {
    k.pipe(stroke.map(([x,y]): Point => [-23.21+x*1.38,.42+y*1.24,33.47]),.079,.079,6,ivory,LIGHT);
  }
  return finish(THREE,tamayoName,k);
}

const modernName = "Museo de Arte Moderno";
function modern(THREE: Three) {
  const k = new Model(), cream = 0xe7dfcd, copper = 0xa66643;
  // Four rounded lobes around each central skylight. The roof, glass and
  // promenade use the same radial section so each bay has a constant reveal.
  function pavilion(x: number, z: number, radius: number, height: number, bays: number) {
    const edge = (i: number, y: number, offset = 0): Point => {
      const a = i*TAU/bays;
      const r = radius*(1-.087*cos(4*a)) + offset;
      return [x+r*sin(a),y,z+r*cos(a)];
    };
    const crown = (i: number, y: number, r: number): Point =>
      [x+r*sin(i*TAU/bays),y,z+r*cos(i*TAU/bays)];
    const mid = height*.52, inner = radius*.34;
    for (let i = 0; i < bays; i++) {
      const j = i+1;
      function strip(y0: number, r0: number, y1: number, r1: number, color: number, surface = 0) {
        k.face(color,surface,edge(i,y0,r0),edge(j,y0,r0),edge(j,y1,r1),edge(i,y1,r1));
      }
      strip(-.17,2.5,.29,2.5,limestone);
      strip(.29,2.5,.29,0,limestone);
      strip(.29,0,mid,0,[0x47717a,0x4c676a,0x587f80,0x405e69][i%4],GLASS);
      strip(mid,0,height,0,[0x5a767d,0x536e73,0x466169][i%3],GLASS);
      strip(mid-.42,0,mid-.42,.93,basalt);
      strip(mid-.42,.93,mid+.19,.93,cream,CONCRETE);
      strip(mid+.19,.93,mid+.19,0,limestone);
      strip(height,0,height,2.17,limestone);
      strip(height,2.17,height+.15,2.17,amber,LIGHT);
      strip(height+.15,2.17,height+.87,2.17,cream,CONCRETE);
      const roof = (t: number) => edge(t,height+.87,2.17);
      const rim = (t: number) => crown(t,height+1.3,inner+1);
      k.face(i%2 ? 0xcfc5ae : 0xddd3be,0,roof(i),roof(j),rim(j),rim(i));
      const a = i*TAU/bays;
      k.box(...edge(i,(height+.29)/2),.13,height-.29,.26,steel,0,a);
      if (i%4 === 0) {
        const [px,,pz] = edge(i,0,1.46);
        k.lathe(px,pz,[[.22,.29],[.22,height]],8,cream,CONCRETE);
        k.pipe([roof(i),rim(i)],.068,.084,5,limestone);
      }
      if (i%2 === 0) {
        k.pipe([crown(i,height+2.5,inner),crown(i,height+3.95,inner*.64),crown(i,height+4.48,inner*.23)],
          .074,.052,5,0x694534,COPPER);
      }
    }
    k.lathe(x,z,[[inner+1,height+1.3],[inner,height+1.54],[inner,height+2.47]],bays,0x769598,GLASS);
    k.lathe(x,z,[[inner,height+2.47],[inner*.64,height+3.94],[inner*.23,height+4.47],[0,height+4.47]],bays,copper,COPPER);
    k.lathe(x,z,[[inner*.23,height+4.47],[inner*.23,height+4.64],[0,height+4.64]],24,0xb9c6bf,GLASS);
  }
  pavilion(-24,-3,22,8.65,64);
  pavilion(23,1,16,6.83,48);

  // A low glazed link opens onto the sculpture garden under a floating slab.
  k.box(2.5,.11,8,15,.35,28,limestone);
  k.box(2,2.28,1,19,4,9,0x426263,GLASS);
  for (let i = -5; i <= 9; i++) k.box(i,2.26,5.53,.1,3.96,.21,steel);
  k.box(2,4.51,4,18,.52,21,cream,CONCRETE);
  for (const x of [-3,7]) {
    k.lathe(x,12.4,[[.18,.28],[.18,4.3]],10,steel);
    k.box(x,4.21,9.81,.17,.09,8.1,amber,LIGHT);
  }
  for (let i = 0; i < 8; i++) {
    k.box(2,.21,14.68+i*.92,13.4,.19,.86,i%2 ? 0xd2c7b1 : 0xc8bca9);
  }
  // Open, interlocking painted steel arcs on a basalt plinth.
  k.lathe(-10,25,[[4.1,-.16],[4.1,.49],[0,.49]],32,basalt);
  for (let layer = 0; layer < 3; layer++) {
    const yaw = layer*PI/3, color = [0xb63320,0xe46525,0xf09a31][layer];
    const point = (a: number, r: number, depth: number): Point =>
      [-10+r*cos(a)*cos(yaw)+depth*sin(yaw),4.17+r*sin(a),25-r*cos(a)*sin(yaw)+depth*cos(yaw)];
    for (let i = 0; i < 18; i++) {
      const a = -PI*.61+i*.26, b = a+.26;
      const section = (t: number, j: number) => point(t,j<2 ? 3.95 : 2.87,j===0 || j===3 ? .22 : -.22);
      for (let j = 0; j < 4; j++) {
        const next = (j+1)%4;
        k.face(color,COPPER,section(a,j),section(a,next),section(b,next),section(b,j));
      }
      if (i === 0) k.face(color,COPPER,section(a,3),section(a,2),section(a,1),section(a,0));
      if (i === 17) k.face(color,COPPER,section(b,0),section(b,1),section(b,2),section(b,3));
    }
  }
  for (const [x,z] of [[-38,21],[-47,-24],[35,21],[40,-17]]) grove(k,x,z,11+sin(x));
  for (const x of [-26,22]) {
    k.box(x,.24,25,12,.48,3.4,cream,CONCRETE);
    k.box(x,.49,25,11.45,.07,2.95,0x564534);
    agaves(k,x,.52,25);
  }
  return finish(THREE,modernName,k);
}

export const landmarks = [
  { id: "altar_patria", replaces: "altar_a_la_patria", name: altarName, district: "Chapultepec", lat: 19.4204, lon: -99.1816, heading: 2.03, radius: 26, build: altar },
  { id: "fuente_petroleos", replaces: "fuente_de_petroleos", name: fountainName, district: "Lomas de Chapultepec", lat: 19.4267, lon: -99.2054, heading: 1.78, radius: 28, build: fountain },
  { id: "museo_tamayo", name: tamayoName, district: "Chapultepec", lat: 19.4258, lon: -99.1816, heading: .42, radius: 53, build: tamayo },
  { id: "museo_arte_moderno", name: modernName, district: "Chapultepec", lat: 19.4227, lon: -99.1795, heading: -2.72, radius: 59, build: modern },
] satisfies V2LandmarkSpec[];

export default landmarks;
