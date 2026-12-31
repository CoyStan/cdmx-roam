import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
const { cos, sin, PI } = Math;
const TAU = 2 * PI;
const METAL = 1, LOBBY = 2, LIGHT = 3, WHITE = 4, DOME = 5, STONE = 6;
const VIRREYES = 7, UNO = 8, HOTEL = 9;
const silver = 0xc0ced1, charcoal = 0x263843, ivory = 0xf3f0e4, amber = 0xffd497;
const bronze = 0xa98758, limestone = 0xd3c1a3, basalt = 0x625d5a;

class Model extends Kit {
  // Planar cladding and arch stones share the Kit mesh and surface codes.
  quad(hex: number, surface: number, a: Point, b: Point, c: Point, d: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(nx, ny, nz), i = this.pos.length / 3;
    for (const p of [a,b,c,d]) {
      this.pos.push(...p);
      this.nor.push(nx*scale, ny*scale, nz*scale);
      this.tone.push(hex >> 16, (hex >> 8) & 255, hex & 255, surface);
    }
    this.idx.push(i,i+1,i+2,i,i+2,i+3);
  }
}

function assemble(T: Three, name: string, model: Model) {
  const material = dress(new T.MeshStandardMaterial(), "reforma-skyscrapers", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vTint, vLocal, vSide;
      flat varying float vKind;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vTint = tone.rgb * tone.rgb;
        vKind = floor(tone.a * 255. + .5);
        vLocal = position;
        vSide = normal;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vTint, vLocal, vSide;
      flat varying float vKind;
      float roomSeed(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .1137, .1099));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vTint, glow = vec3(0.);
        float rough = .82, metal = 0.;
        float y = vLocal.y;
        if (vKind >= ${VIRREYES}. && abs(vSide.y) < .6) {
          bool hotel = vKind == ${HOTEL}.;
          float along = abs(vSide.x) > .65 ? vLocal.z : vLocal.x;
          vec2 grid = vKind == ${VIRREYES}. ? vec2(along / 1.8, (y-12.) / 4.2)
                    : vec2(along / 1.65, (y-8.) / 3.8);
          if (hotel) grid = vec2(atan(vLocal.x,vLocal.z) * (80. / 6.2831853), (y-16.) / 3.6);
          vec2 fw = max(fwidth(grid), vec2(.001));
          vec2 edge = .5 - abs(fract(grid) - .5);
          vec2 bars = smoothstep(vec2(.018,.06), vec2(.018,.06) + fw, edge);
          float fade = smoothstep(.18, .95, max(fw.x,fw.y));
          float pane = mix(bars.x * bars.y, .8, fade);
          vec2 cell = floor(grid);
          vec2 offset = hotel ? vec2(0.) : floor(vSide.xz * 19. + .5);
          float seed = roomSeed(cell + offset);
          float occupied = step(hotel ? .48 : .65, roomSeed(vec2(floor(cell.x / (hotel ? 2. : 3.)), cell.y) + offset));
          vec3 lamp = hotel ? vec3(1.,.56,.21) : mix(vec3(1.,.76,.43), vec3(.56,.79,1.), step(.53,seed));
          glow = lamp * pane * mix(occupied * (.29 + .67*seed), .2, fade);
          paint = mix(vec3(.03,.055,.073), paint * mix(.72 + .5*seed, .97, fade), pane);
          if (hotel) {
            float band = 1. - smoothstep(.025, .045 + fw.y, edge.y);
            paint = mix(paint, vec3(.7,.75,.74), band * (1. - fade));
          }
          rough = mix(.46, .12, pane);
          metal = .43;
        } else if (vKind == ${METAL}.) {
          rough = .29; metal = .57;
        } else if (vKind == ${LOBBY}.) {
          rough = .15; metal = .38;
          glow = vec3(.54,.31,.12);
        } else if (vKind == ${LIGHT}.) {
          glow = paint * 3.6;
        } else if (vKind == ${WHITE}.) {
          glow = paint * (.68 + .55 * abs(vSide.y) + .45 * smoothstep(95.,120.,y));
        } else if (vKind == ${DOME}.) {
          rough = .32;
          glow = vec3(2.6,.38,.026) * (.7 + .3 * vSide.y);
        } else if (vKind == ${STONE}.) {
          glow = paint * vec3(.65,.38,.17) * exp(-.18 * y);
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new T.Group(), mesh = new T.Mesh(model.geometry(), material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

function virreyes(T: Three) {
  const k = new Model();
  k.box(0,.2,0,101,.4,47,0xafa99d);
  k.box(-22,6,0,44,11.2,29,0x305261,LOBBY);
  k.box(15,3.7,0,33,6.6,24,0x536a71,LOBBY);
  k.box(16,7.4,0,38,.8,31,ivory,WHITE);
  for (const s of [-1,1]) {
    for (let x = -42; x <= -2; x += 5) k.box(x,6,s*14.6,.26,11.2,.42,silver,METAL);
    for (const x of [-42,-24,-6]) {
      k.pipe([[x,.51,s*16],[x+5,12,s*16]],1.2,.91,8,ivory,WHITE);
      k.pipe([[x,.51,s*16],[x-5,12,s*16]],1.2,.91,8,ivory,WHITE);
    }
    k.box(16,7,s*15.4,37,.18,.22,amber,LIGHT);
    for (let i = 0; i < 5; i++) k.box(16,.51+i*.22,s*(21-i*.59),27,.22,.62,limestone);
    k.box(16,.95,s*15.85,27,1.1,5.65,limestone);
  }

  // A fixed west shear wall and a 52 m overhang. The two long elevations
  // narrow in depth as the cantilever grows. All lattice nodes follow the skin.
  const at = (u: number, v: number, side: number, out = 0): Point =>
    [-47 + (43 + 52*v)*u, 12 + 105*v, side*(18 - 3*v + out)];
  for (const s of [-1,1]) {
    const a = s < 0 ? 1 : 0, b = 1-a;
    k.quad(0x426d7e,VIRREYES,at(a,0,s),at(b,0,s),at(b,1,s),at(a,1,s));
    for (let floor = 1; floor < 25; floor++) {
      const v = floor/25;
      k.pipe([at(0,v,s,.08),at(1,v,s,.08)],.14,.14,5,0xa6b9bb,METAL);
    }
    for (let row = 0; row < 10; row++) for (let col = 0; col < 8; col++) {
      const flip = (row+col) % 2;
      const p = at((col+flip)/8,row/10,s,.45), q = at((col+1-flip)/8,(row+1)/10,s,.45);
      k.pipe([p,q],.65,.65,6,ivory,WHITE);
    }
    for (const u of [0,1]) k.pipe([at(u,0,s),at(u,1,s)],1.22,1.22,8,ivory,WHITE);
  }
  k.quad(0x264b60,VIRREYES,at(1,0,1),at(1,0,-1),at(1,1,-1),at(1,1,1));
  for (let i = -3; i <= 3; i++) {
    const s = i/4;
    k.pipe([at(1,0,s),at(1,1,s)],.31,.31,6,silver,METAL);
  }
  for (let i = 0; i < 5; i++) for (const s of [-1,1]) {
    k.pipe([at(1,i/5,s),at(1,(i+.5)/5,0),at(1,(i+1)/5,s)],.86,.86,8,ivory,WHITE);
  }
  k.quad(ivory,WHITE,at(0,0,-1),at(0,0,1),at(0,1,1),at(0,1,-1));
  for (let j = -3; j <= 3; j++) k.box(-47.1,64.5,j*3.65,.33,105,1.25,0x476574,VIRREYES);
  k.box(-25.5,11.6,0,46,1.4,38,ivory,WHITE);
  k.box(.5,117.6,0,98,1.35,32,ivory,WHITE);
  k.box(.5,118.46,0,97,.37,31,0xccf6ff,LIGHT);
  k.box(-8,119.8,0,68,2.4,23,0x899c9e,METAL);
  k.lathe(-28,0,[[12,120.99],[12,121.3],[0,121.3]],32,charcoal,METAL);
  k.lathe(-28,0,[[10.8,121.33],[10.4,121.33]],32,ivory,WHITE);
  return assemble(T,"Torre Virreyes",k);
}

function chapultepecUno(T: Three) {
  const k = new Model(), ice = 0xb6edff, steel = 0x7395a7;
  k.box(0,.18,0,40,.36,64,basalt);
  k.box(0,4,0,29,7.6,49,0x294756,LOBBY);
  k.box(0,7.68,0,37,.64,59,silver,METAL);
  for (const s of [-1,1]) {
    for (let z = -24; z <= 24; z += 4) k.box(s*15,4,z,.52,7.6,.45,steel,METAL);
    k.box(0,5.3,s*28,22,.44,7.5,charcoal,METAL);
    k.box(0,5.23,s*31.8,21.5,.17,.2,ice,LIGHT);
    for (const x of [-10,10]) k.box(x,2.75,s*31,.41,4.8,.41,silver,METAL);
  }

  // 58 glazed levels with bevelled corners. The south face draws back 6 m.
  const top = 8 + 58*3.8;
  const corner = (i: number, t: number): Point => {
    const x = [-13,13,17,17,13,-13,-17,-17][i%8];
    const z = [29,29,25,-25,-29,-29,-25,25][i%8];
    return [x,8+(top-8)*t,z > 0 ? z-6*t : z];
  };
  for (let i = 0; i < 8; i++) {
    k.quad(i%2 ? 0x74a8bc : 0x285878,UNO,corner(i,0),corner(i+1,0),corner(i+1,1),corner(i,1));
    k.pipe([corner(i,0),corner(i,1)],.59,.59,6,silver,METAL);
    if (i%2) continue;
    const edge = (t: number, u: number, lift: number): Point => {
      const [x,y,z] = corner(i,t), [xx,,zz] = corner(i+1,t);
      return [x+(xx-x)*u+lift*sin(i*PI/4),y,z+(zz-z)*u+lift*cos(i*PI/4)];
    };
    const bays = i%4 ? 16 : 8;
    for (let j = 1; j < bays; j++) {
      k.pipe([edge(0,j/bays,.12),edge(1,j/bays,.12)],.105,.105,5,steel,METAL);
    }
    for (let row = 0; row < 6; row++) {
      const t = row/6, next = (row+1)/6;
      for (const u of [0,1]) {
        const p = edge(t,u,.42), q = edge(next,1-u,.42);
        k.pipe([p,q],.58,.58,6,silver,METAL);
      }
      k.pipe([edge(next,0,.35),edge(next,1,.35)],.41,.41,6,steel,METAL);
    }
    // Silver blades with inset luminous edges climb to the high corner.
    for (let j = 0; j <= bays; j++) {
      const [x,,z] = edge(1,j/bays,0);
      const h = 5 + 7.6*((x+17)/34)*((z+29)/48);
      const yaw = i*PI/4;
      k.box(x,top+h/2,z,.45,h,1.3,silver,METAL,yaw);
      k.box(x+.69*sin(yaw),top+h/2,z+.69*cos(yaw),.31,h,.15,ice,LIGHT,yaw);
    }
  }
  k.box(0,top,-3,34,.5,52,charcoal,METAL);
  k.box(0,top+2.3,-3,28,4.5,43,steel,METAL);
  for (let i = 0; i < 4; i++) k.box(0,top+1+i,-3,28.4,.23,43.4,charcoal,METAL);
  k.lathe(0,-11,[[11,top+4.55],[11,top+4.95],[0,top+4.95]],32,steel,METAL);
  k.lathe(0,-11,[[10,top+5],[9.6,top+5]],32,ice,LIGHT);
  return assemble(T,"Torre Chapultepec Uno R509",k);
}

function stRegis(T: Three) {
  const k = new Model(), pearl = 0xdae1df, pewter = 0x748991;
  // Terraced stone podium, curved drop-off canopy and bronze colonnade.
  k.box(-6,.24,-3,58,.48,72,limestone);
  k.box(-6,7.9,-7,51,15,57,0x425a62,LOBBY);
  for (const y of [6,11,15.6]) k.box(-6,y,-7,53,.8,59,limestone,STONE);
  for (const side of [-1,1]) {
    for (let z = -34; z <= 20; z += 6) {
      k.box(-6+side*25.6,8,z,.72,15.1,.96,limestone,STONE);
    }
    for (let x = -30; x <= 18; x += 4) {
      k.box(x,8,-7+side*28.55,.33,15.2,.47,bronze,METAL);
    }
  }
  k.lathe(-4,21,[[0,5.4],[15.2,5.4],[15.2,6.1],[0,6.1]],40,bronze,METAL);
  k.lathe(-4,21,[[15.24,5.52],[15.24,5.77]],40,amber,LIGHT);
  for (const a of [-1.25,-.77,.77,1.25]) {
    k.lathe(-4+13*sin(a),21+13*cos(a),[[.61,.48],[.44,.96],[.44,5],[.74,5.4]],12,limestone,STONE);
  }
  k.lathe(0,0,[[0,15],[23.7,15],[23.7,16],[0,16]],80,pearl,METAL);

  // Continuous curved glazing with paired silver ribs and recessed sky terraces.
  let y = 16;
  for (const [radius, floors, glass] of [[23,8,0x7b9dab],[22,20,0x799eae],[20.5,5,0x8bafba],[17,3,0x607f91]]) {
    const roof = y + floors*3.6;
    k.lathe(0,0,[[radius,y],[radius,roof]],80,glass,HOTEL);
    for (let i = 0; i < 40; i++) {
      const a = TAU*i/40;
      const r = radius+.13;
      k.box(r*sin(a),(y+roof)/2,r*cos(a),i%5 ? .21 : .62,roof-y,.48,pearl,METAL,a);
      if (i%5 === 0) k.box((r+.26)*sin(a),(y+roof)/2,(r+.26)*cos(a),.15,roof-y,.09,bronze,METAL,a);
    }
    k.lathe(0,0,[[radius,roof-.7],[radius+.47,roof-.7],[radius+.47,roof],[0,roof]],80,pewter,METAL);
    k.lathe(0,0,[[radius+.5,roof-.43],[radius+.5,roof-.15]],80,amber,LIGHT);
    y = roof;
  }
  // Split coronet of vertical fins above the penthouse.
  k.lathe(0,0,[[13,y],[13,y+2.7],[0,y+2.7]],48,pewter,METAL);
  for (let i = 0; i < 40; i++) {
    const a = TAU*i/40, h = 1.5 + 3*sin(a)**2;
    k.box(16*sin(a),y+h/2,16*cos(a),.49,h,1.3,pearl,METAL,a);
    k.box(16.69*sin(a),y+h/2,16.69*cos(a),.22,h,.13,amber,LIGHT,a);
  }
  return assemble(T,"Torre St. Regis Reforma",k);
}

// Stone portals face the lower court. Each voussoir has an exposed intrados.
function arch(k: Model, angle: number) {
  const point = (x: number, y: number, depth: number): Point =>
    [x*cos(angle)+(43+depth)*sin(angle),y,(43+depth)*cos(angle)-x*sin(angle)];
  for (const s of [-1,1]) {
    const [x,,z] = point(s*4.6,0,0);
    k.box(x,1.56,z,1.6,2.5,4,basalt,STONE,angle);
    k.box(x,2.72,z,1.94,.26,4.3,limestone,STONE,angle);
  }
  for (let i = 0; i < 12; i++) {
    const end = (j: number, depth: number, upper = false) => {
      const t = PI*j/12;
      return point((upper ? 5.4 : 3.8)*cos(t),upper ? 6.1 : 2.82+2.26*sin(t),depth);
    };
    const a = end(i,-2), b = end(i+1,-2), c = end(i+1,-2,true), d = end(i,-2,true);
    const e = end(i,2), f = end(i+1,2), g = end(i+1,2,true), h = end(i,2,true);
    const stone = [0xb49c83,0x967f6a,0xab9077][i%3];
    k.quad(stone,STONE,a,b,c,d);
    k.quad(stone,STONE,f,e,h,g);
    k.quad(basalt,STONE,a,e,f,b);
    k.quad(limestone,STONE,d,c,g,h);
  }
  for (const s of [-1,1]) {
    const a = point(s*5.4,2.82,-2*s), b = point(s*5.4,2.82,2*s);
    k.quad(basalt,STONE,a,point(s*5.4,6.1,-2*s),point(s*5.4,6.1,2*s),b);
    const [x,,z] = point(s*3.35,0,-2.18);
    k.box(x,.45,z,.55,.13,.43,amber,LIGHT,angle);
  }
}

function insurgentes(T: Three) {
  const k = new Model(), orange = 0xff650b, stone = 0xafa292, paving = 0xc6b9a9;
  // Keep the court just above the map pavement. Raise the perimeter around
  // it so the stair treads and lower entrances remain visible at street level.
  k.lathe(0,0,[[43,0],[43,.32],[0,.32]],64,paving);
  for (const r of [19,22,29,35,40]) {
    k.lathe(0,0,[[r,.35],[r-.53,.35]],64,basalt);
  }
  for (let i = 0; i < 32; i++) {
    const a = TAU*i/32;
    k.box(29*sin(a),.34,29*cos(a),.16,.026,21,basalt,0,a);
  }
  // Broad stairs between portals, with a continuous promenade across the top.
  for (let i = 0; i < 8; i++) {
    const a = TAU*i/8;
    arch(k,a);
    const mid = a+PI/8;
    for (let j = 0; j < 12; j++) {
      const r = 36+j*.81, height = .31*(j+1);
      k.box(r*sin(mid),.32+height/2,r*cos(mid),18.6+j*.55,height,.85,j%3 ? stone : paving,0,mid);
    }
    for (const s of [-1,1]) {
      const angle = mid+s*.25;
      k.pipe([[35*sin(angle),1.24,35*cos(angle)],[46*sin(angle),5.1,46*cos(angle)]],.085,.085,5,charcoal,METAL);
      for (const r of [36,44]) {
        k.box(r*sin(angle),.86+.35*(r-35),r*cos(angle),.12,.9,.12,charcoal,METAL);
      }
    }
    const x = 31*sin(mid), z = 31*cos(mid);
    k.box(x,.65,z,9,.66,3.4,basalt,STONE,mid);
    k.box(x,1.02,z,9.4,.18,3.8,limestone,STONE,mid);
    k.box(x,1.24,z,8.5,.35,2.5,0x467353,0,mid);
    const lx = 33*sin(a+.22), lz = 33*cos(a+.22);
    k.box(lx,2.84,lz,.18,5,.18,charcoal,METAL,a);
    k.box(lx,5.36,lz,2.6,.24,.7,charcoal,METAL,a);
    k.box(lx,5.21,lz,2.4,.1,.63,amber,LIGHT,a);
  }
  // Leave a passage through the bank under each section of the promenade.
  k.lathe(0,0,[[52,3.58],[52,4.04],[45,4.04],[45,3.58],[52,3.58]],64,stone,STONE);
  const rim = (i: number, r: number, y: number): Point => [r*sin(i*TAU/64),y,r*cos(i*TAU/64)];
  for (let i = 0; i < 64; i++) {
    const j = i+1;
    if (i%8 === 0 || i%8 === 7) {
      k.quad(paving,0,rim(i,52,.32),rim(j,52,.32),rim(j,43,.32),rim(i,43,.32));
    } else {
      k.quad(stone,STONE,rim(i,52,0),rim(j,52,0),rim(j,52,3.58),rim(i,52,3.58));
      k.quad(basalt,STONE,rim(j,45,.32),rim(i,45,.32),rim(i,45,3.58),rim(j,45,3.58));
    }
    if (i%8 === 1 || i%8 === 7) {
      const [from,to] = i%8 === 1 ? [45,52] : [52,45];
      k.quad(basalt,STONE,rim(i,from,0),rim(i,to,0),rim(i,to,3.58),rim(i,from,3.58));
    }
  }
  k.lathe(0,0,[[51.8,4.04],[51.8,4.89],[51.3,4.89],[51.3,4.04]],64,basalt,STONE);
  k.lathe(0,0,[[51.24,4.55],[51.24,4.33]],64,amber,LIGHT);
  k.lathe(0,0,[[49.4,4.08],[49,4.08]],64,limestone);

  // A glowing segmented vault over a dark glazed drum. Black ribs meet
  // the circular skylight, with line 1 pink just below the eaves.
  k.lathe(0,0,[[14,.32],[14,4.68]],48,0x263843,LOBBY);
  k.lathe(0,0,[[14,4.5],[18,4.5],[18,5.05]],48,charcoal,METAL);
  k.lathe(0,0,[[18.03,4.65],[18.03,4.91]],48,0xf15497,LIGHT);
  const profile: [number,number][] = [[18,5.05],[17.2,6.12],[15,7.2],[11.6,8.08],[7.6,8.66],[3.6,8.91]];
  k.lathe(0,0,profile,48,orange,DOME);
  k.lathe(0,0,[[3.6,8.91],[3.6,9.1],[0,9.1]],24,charcoal,METAL);
  for (let i = 0; i < 24; i++) {
    const a = TAU*i/24;
    k.pipe(profile.map(([r,y]) => [r*sin(a),y+.04,r*cos(a)]),.11,.07,4,charcoal,METAL);
    k.box(14*sin(a),2.4,14*cos(a),.24,4.2,.43,silver,METAL,a);
    if (i%6) continue;
    // Double-arched Metro mark, built from strokes on an orange light box.
    k.box(16*sin(a),4.47,16*cos(a),2.8,.15,.21,charcoal,METAL,a);
    k.box(16*sin(a),3.41,16*cos(a),3.1,2.1,.32,orange,DOME,a);
    const mark = (x: number, y: number): Point => [x*cos(a)+16.21*sin(a),y,16.21*cos(a)-x*sin(a)];
    for (const x of [-.52,.52]) {
      k.pipe([mark(x-.52,2.67),mark(x-.52,3.69),mark(x-.39,3.96),mark(x,4.11),
        mark(x+.39,3.96),mark(x+.52,3.69),mark(x+.52,2.67)],.115,.115,5,ivory,LIGHT);
    }
  }
  return assemble(T,"Glorieta de los Insurgentes",k);
}

// The catalogue calls R509 Punto Chapultepec. Reuse its distant silhouette
// and collision field, as for the other three existing sites.
export const landmarks = [
  { id: "virreyes_el_dorito", replaces: "torre_virreyes", name: "Torre Virreyes", district: "Lomas de Chapultepec",
    lat: 19.4267, lon: -99.2036, heading: -72.9889*PI/180, radius: 56, build: virreyes },
  { id: "torre_chapultepec_uno_r509", replaces: "punto_chapultepec", name: "Torre Chapultepec Uno R509", district: "Cuauhtémoc",
    lat: 19.4241, lon: -99.1753, heading: .43, radius: 39, build: chapultepecUno },
  { id: "torre_st_regis_reforma", replaces: "torre_st_regis", name: "Torre St. Regis Reforma", district: "Cuauhtémoc",
    lat: 19.4263, lon: -99.1726, heading: .45, radius: 54, build: stRegis },
  { id: "glorieta_de_los_insurgentes", replaces: "glorieta_insurgentes", name: "Glorieta de los Insurgentes", district: "Juárez",
    lat: 19.4234, lon: -99.1632, radius: 53, build: insurgentes },
] satisfies V2LandmarkSpec[];

export default landmarks;
