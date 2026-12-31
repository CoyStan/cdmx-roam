import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Point = [number, number, number];
type Section = [x: number, y: number, z: number, rx: number, rz: number];
const { sin, cos, PI } = Math, tau = PI * 2;
const sides = [-1, 1];
const STONE = 1, BRONZE = 2, LIGHT = 3, YELLOW = 4, GLASS = 5, STEEL = 6;
const PARK = 7, LEAF = 8, PALACE = 9, PANE = 10, WALL = 11;
const bronze = 0x65543b, patina = 0x38544b, edge = 0xb18a50, dark = 0x283635;
const cream = 0xe9d2a8, sand = 0xcba779, ochre = 0x9e744f, amber = 0xffcb7c;

// Flat facets share Kit's indexed geometry with the turned stone and metalwork.
class Model extends Kit {
  face(color: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(nx, ny, nz), start = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx*scale, ny*scale, nz*scale);
      this.tone.push(color >> 16, (color >> 8) & 255, color & 255, kind);
    }
    this.idx.push(start, start+1, start+2);
    if (d) this.idx.push(start, start+2, start+3);
  }

  // Horizontal cross sections, bottom first. Offset centres give the castings
  // their pose and let the planes of the steel horse fold along diagonal seams.
  form(color: number, kind: number, sections: Section[], n = 8) {
    const point = ([x,y,z,rx,rz]: Section, i: number): Point =>
      [x + rx*sin(i*tau/n), y, z + rz*cos(i*tau/n)];
    const bottom = sections[0], top = sections[sections.length-1];
    for (let i = 0; i < n; i++) {
      this.face(color,kind,[bottom[0],bottom[1],bottom[2]],point(bottom,i+1),point(bottom,i));
      for (let j = 1; j < sections.length; j++) {
        const low = sections[j-1], high = sections[j];
        this.face(color,kind,point(low,i),point(low,i+1),point(high,i+1));
        this.face(color,kind,point(low,i),point(high,i+1),point(high,i));
      }
      this.face(color,kind,[top[0],top[1],top[2]],point(top,i),point(top,i+1));
    }
  }

  lamps(r: number, y: number, count: number, offset = 0) {
    for (let i = 0; i < count; i++) {
      const a = offset+tau*i/count, x = r*sin(a), v = r*cos(a);
      this.box(x,y+.04,v,.68,.09,.34,dark,STEEL,a);
      this.box(x,y+.1,v,.55,.045,.25,amber,LIGHT,a);
    }
  }
}

function finish(T: Three, name: string, model: Model) {
  // A single draw per anchor. Use local metres for the pools of light so they
  // turn with the building and fade with the same dusk uniform as the streets.
  const material = dress(new T.MeshStandardMaterial(), "reforma-corridor", s => {
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vTint, vSite, vSide;
      flat varying float vKind;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vTint = tone.rgb * tone.rgb;
        vSite = position; vSide = normal;
        vKind = floor(tone.a * 255. + .5);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vTint, vSite, vSide;
      flat varying float vKind;`)
      .replace("#include <color_fragment>", `
        vec3 base = vTint, glow = vec3(0.);
        vec3 warm = vec3(1.,.61,.29);
        float rough = .79, metal = 0.;
        float x = vSite.x, y = vSite.y, z = vSite.z;
        float u = abs(vSide.z) > abs(vSide.x) ? x : z;
        if (vKind == ${LIGHT}.) {
          glow = 4. * base;
        } else if (vKind == ${BRONZE}.) {
          metal = .58; rough = .37;
          glow = (base + .036) * warm * (1.9 - .98 * vSide.y);
        } else if (vKind == ${STONE}.) {
          float beam = (min(abs(x),abs(z)) - 2.) / (.44 + y*.19);
          glow = base * warm * (.25 + 2.2 * exp(-beam*beam - .105*y));
        } else if (vKind == ${YELLOW}.) {
          metal = .16; rough = .32;
          glow = base * (.38 + 1.45 * exp(-.085*y)) * (1. - .48*vSide.y);
        } else if (vKind == ${STEEL}.) {
          metal = .56; rough = .31;
        } else if (vKind == ${GLASS}. && abs(vSide.y) < .5) {
          vec2 grid = vec2((x*vSide.z - z*vSide.x)/1.65, (y-8.)/3.5);
          vec2 w = max(fwidth(grid),vec2(.001));
          vec2 pane = smoothstep(vec2(.024,.09),vec2(.024,.09)+w, .5-abs(fract(grid)-.5));
          float fade = smoothstep(.2,1.,max(w.x,w.y));
          vec2 cell = floor(grid/vec2(3.,1.)) + vSide.xz*13.;
          vec3 h = fract(cell.xyx * vec3(.103,.109,.137));
          h += dot(h,h.yzx+31.7);
          float seed = fract((h.x+h.y)*h.z);
          float glass = mix(pane.x*pane.y,.74,fade);
          base = mix(vec3(.014,.024,.036),base*(.81+.35*seed),glass);
          rough = .17; metal = .49;
          glow = glass * mix(warm,vec3(.49,.74,1.),step(.91,seed))
               * mix(step(.72,seed)*(.24+.31*seed),.13,fade);
        } else if (vKind == ${PARK}. || vKind == ${LEAF}.) {
          float r = length(vSite.xz);
          float ring = r - 9.8;
          float light = .14 + 1.3*exp(-.72*ring*ring) + 1.6*exp(-.2*y-.09*r);
          glow = base * light * (vKind == ${LEAF}. ? vec3(1.,.95,.48) : warm);
        } else if (vKind == ${PALACE}. || vKind == ${WALL}.) {
          float dx = mod(u,6.) - 3.;
          float beam = dx / (.58 + y*.15);
          glow = base * warm * (.17 + 1.28*exp(-beam*beam-.079*y));
          if (vKind == ${WALL}. && vSide.z < .5 && abs(vSide.y) < .5) {
            vec2 q = abs(fract(vec2(u/6.,(y-1.)/6.))-.5);
            float aperture = (1.-smoothstep(.19,.21,q.x))*(1.-smoothstep(.29,.31,q.y))*step(y,19.);
            base = mix(base,vec3(.04,.068,.083),aperture);
            glow = mix(glow,.28*warm,aperture);
          }
        } else if (vKind == ${PANE}.) {
          rough = .23; metal = .32;
          glow = warm * (.19 + .46 * step(.5,fract(floor((x+3.)/6.)*.37 + floor(y/9.)*.26)));
        }
        diffuseColor.rgb = base;`)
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

function cuauhtemoc(T: Three) {
  const k = new Model(), basalt = 0x555052, pink = 0xb88f78, ledge = 0xd7b599;
  k.lathe(0,0,[[14,0],[14,.13],[12,.13],[12,.31],[9.6,.31],[9.6,.55],[0,.55]],48,basalt,STONE);
  k.lathe(0,0,[[13.65,.14],[12.25,.14]],48,0x506033);
  for (let j = 0; j < 7; j++) {
    const size = 13.4 - j*.72;
    k.box(0,.67+j*.24,0,size,.24,size,j%2 ? pink : ledge,STONE);
  }
  k.box(0,2.48,0,8.9,.5,8.9,basalt,STONE);
  k.box(0,3.87,0,7.94,2.28,7.94,pink,STONE);
  k.box(0,5.12,0,8.36,.32,8.36,ledge,STONE);
  k.box(0,5.48,0,7.55,.4,7.55,basalt,STONE);
  k.box(0,7.78,0,5.1,4.2,5.1,pink,STONE);
  k.box(0,10.02,0,6.85,.38,6.85,ledge,STONE);
  k.box(0,10.56,0,6.48,.7,6.48,basalt,STONE);
  k.box(0,11.04,0,6.95,.26,6.95,pink,STONE);
  k.box(0,11.4,0,4.9,.46,4.9,ledge,STONE);
  k.box(0,11.86,0,3.9,.46,3.9,patina,BRONZE);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2;
    const p = (x: number, y: number, z: number): Point => [x*cos(a)+z*sin(a),y,z*cos(a)-x*sin(a)];
    // Recessed narrative tablets, stepped fret and gilt sun medallions.
    k.box(...p(0,3.83,4),5.72,1.86,.16,dark,BRONZE,a);
    for (let j = -3; j <= 3; j++) {
      const x = j*.73, y = 4.16+.18*cos(j*2.6);
      k.pipe([p(x-.19,3.14,4.1),p(x,y-.22,4.14)],.27,.16,6,bronze,BRONZE);
      k.ball(...p(x,y,4.15),.19,6,4,edge,BRONZE);
      k.pipe([p(x+.24,3.14,4.23),p(x+.39,4.55,4.23)],.03,.045,4,edge,BRONZE);
      k.box(...p(x*.99,10.56,3.27),.54,.42,.14,ledge,STONE,a);
      k.box(...p(x*.99+.14,10.65,3.35),.28,.24,.05,basalt,STONE,a);
    }
    k.box(...p(0,7.78,2.58),3.55,3.56,.16,basalt,STONE,a);
    k.pipe([p(0,7.8,2.64),p(0,7.8,2.87)],1.07,.98,24,edge,BRONZE);
    k.ball(...p(0,7.8,2.73),.89,12,6,patina,BRONZE);
    for (let j = 0; j < 24; j++) {
      const ray = (t: number): Point => p(.98*cos(t),7.8+.98*sin(t),2.87);
      k.face(edge,BRONZE,p(0,7.8,2.87),ray(j*tau/24),ray((j+1)*tau/24));
    }
    for (let j = 0; j < 12; j++) {
      const t = j*tau/12;
      k.pipe([p(.9*sin(t),7.8+.9*cos(t),2.75),p(1.45*sin(t),7.8+1.45*cos(t),2.75)],.15,.02,5,edge,BRONZE);
    }
    // Paired feathered serpents wrap the corner shafts.
    for (const s of sides) {
      const [x,,z] = p(2.38*s,0,2.92);
      k.lathe(x,z,[[.59,5.68],[.59,6],[.36,6.24],[.31,9.28],[.57,9.5],[.57,9.84]],10,bronze,BRONZE);
      const coil: Point[] = [];
      for (let j = 0; j <= 24; j++) {
        const t = j*PI/4;
        coil.push([x+.36*sin(t),6.18+j*.13,z+.36*cos(t)]);
      }
      k.pipe(coil,.092,.13,5,patina,BRONZE);
      k.box(...p(2.38*s,9.44,3.21),.55,.36,.78,patina,BRONZE,a);
      k.box(...p(2.38*s,9.54,3.61),.36,.07,.04,edge,BRONZE,a);
      k.box(...p(2*s,2.29,4.45),.64,.12,.19,amber,LIGHT,a);
    }
  }
  k.lamps(7.7,.55,8,PI/8);
  // Staggered feet, cloak blown back, feather crown and throwing arm.
  for (const s of sides) {
    k.pipe([[s*.32,14.23,0],[s*.48,13.27,s*.34],[s*.65,12.23,s*.49]],.31,.155,8,bronze,BRONZE);
    k.form(patina,BRONZE,[[s*.65,12.09,s*.49+.1,.21,.39],[s*.65,12.31,s*.49,.18,.26]]);
  }
  k.form(patina,BRONZE,[[.52,12.53,-.85,1.08,.34],[.27,14.26,-.66,.84,.39],[0,15.75,-.2,.72,.29]]);
  k.form(bronze,BRONZE,[[0,13.78,0,.78,.57],[0,14.58,0,.46,.36],[0,15.42,0,.72,.46],
    [0,15.84,0,.79,.36],[0,16.02,0,.24,.23]]);
  k.lathe(0,0,[[.53,14.46],[.55,14.61]],10,edge,BRONZE);
  k.form(edge,BRONZE,[[0,15.59,.02,.51,.46],[0,15.87,0,.77,.43],[0,16.04,0,.31,.32]]);
  k.form(bronze,BRONZE,[[0,15.96,.11,.19,.22],[0,16.32,.11,.34,.34],[0,16.62,.05,.35,.35],[0,16.82,0,.21,.24]]);
  k.form(bronze,BRONZE,[[0,16.22,.47,.084,.085],[0,16.46,.4,.055,.065]],5);
  for (const s of sides) {
    k.pipe([[s*.05,16.42,.43],[s*.25,16.47,.33]],.04,.057,5,dark,BRONZE);
    k.ball(s*.34,16.21,.1,.095,7,4,edge,BRONZE,1.58);
  }
  k.lathe(0,.06,[[.39,16.53],[.39,16.69],[0,16.76]],12,edge,BRONZE);
  for (let i = -6; i <= 6; i++) {
    const t = i*.25, r = 1.32-.05*Math.abs(i);
    k.pipe([[.27*sin(t),16.52+.22*cos(t),-.12],[.75*sin(t),16.52+.7*cos(t),-.3],
      [r*sin(t),16.52+r*cos(t),-.56]],.14,.035,5,i%2 ? patina : bronze,BRONZE);
  }
  k.pipe([[-.6,15.64,0],[-1.19,16.05,-.22],[-1.28,16.94,.08]],.24,.14,8,bronze,BRONZE);
  k.ball(-1.28,16.94,.08,.21,8,5,bronze,BRONZE);
  k.pipe([[-2.42,15.04,-1.25],[-.14,18.84,1.41]],.066,.055,8,edge,BRONZE);
  k.pipe([[-.14,18.84,1.41],[.21,19.42,1.82]],.16,.008,5,patina,BRONZE);
  k.pipe([[.61,15.67,0],[1.12,15.04,.05],[1.26,14.82,.64]],.25,.16,8,bronze,BRONZE);
  k.disc(1.22,14.79,.73,.84,24,patina,BRONZE,-1);
  k.disc(1.22,14.79,.84,.84,24,patina,BRONZE);
  k.pipe([[1.22,14.79,.72],[1.22,14.79,.85]],.85,.85,24,edge,BRONZE);
  for (let j = 0; j < 12; j++) {
    const t = j*tau/12;
    k.pipe([[1.22+.78*sin(t),14.79+.78*cos(t),.86],
      [1.22+.33*sin(t+.36),14.79+.33*cos(t+.36),.88]],.075,.022,5,edge,BRONZE);
  }
  k.ball(1.22,14.79,.85,.27,10,6,edge,BRONZE);
  return finish(T,"Monumento a Cuauhtémoc",k);
}

function caballito(T: Three) {
  const k = new Model(), ink = 0x172935, blue = 0x315368, trim = 0x718891;
  function extrude(outline: number[][], bottom: number, top: number, color: number, kind: number) {
    for (let i = 0; i < outline.length; i++) {
      const [x,z] = outline[i], [u,v] = outline[(i+1)%outline.length];
      k.face(color,kind,[x,bottom,z],[u,bottom,v],[u,top,v],[x,top,z]);
      k.face(color,kind,[0,top,0],[x,top,z],[u,top,v]);
      k.face(color,kind,[0,bottom,0],[u,bottom,v],[x,bottom,z]);
    }
  }
  // Clipped corners carry the glass continuously around the tower.
  function slab(rx: number, rz: number, cut: number, bottom: number, top: number, color: number, kind: number) {
    extrude([[-rx+cut,rz],[rx-cut,rz],[rx,rz-cut],[rx,-rz+cut],
      [rx-cut,-rz],[-rx+cut,-rz],[-rx,-rz+cut],[-rx,rz-cut]],bottom,top,color,kind);
  }
  // The southeast edge follows Reforma's frontage road, leaving the
  // pavement between the kerb and the raised plaza clear for pedestrians.
  extrude([[-32,50.3],[3.5,50.3],[32,30.8],[32,-26.7],[-32,-26.7]],0,.52,0xaaa399,0);
  slab(21.6,15.7,4,.52,8,blue,GLASS);
  slab(24,18,4,7.55,8.15,ink,STEEL);
  slab(23.1,16.5,4.95,8.15,130.5,blue,GLASS);
  for (let j = 1; j <= 35; j++) {
    const y = 8+j*3.5;
    slab(23.24,16.64,5,y-.22,y+.03,j%7 ? ink : trim,STEEL);
  }
  slab(23.35,16.75,5,130.54,132.1,ink,STEEL);
  slab(19,13,4,132.1,134.9,0x48606c,STEEL);
  slab(19.1,13.1,4,134.9,135,amber,LIGHT);
  for (const s of sides) {
    for (const t of sides) {
      k.box(s*18.1,69.2,t*16.62,.38,122.5,.46,trim,STEEL);
      k.box(s*23.21,69.2,t*11.55,.46,122.5,.38,trim,STEEL);
      k.ball(s*15,135.24,t*11,.27,8,4,0xff3722,LIGHT);
    }
    for (let i = -5; i <= 5; i++) {
      k.box(i*3.3,69.25,s*16.54,.11,122.5,.17,ink,STEEL);
      if (i%2) k.lathe(i*3.3,s*16.8,[[.46,.52],[.46,7.55]],10,trim,STEEL);
    }
    k.box(s*28,.85,0,4.8,.66,38,ink,STEEL);
    k.box(s*28,1.2,0,4.45,.06,37.6,0x3f6642);
    for (let i = -3; i <= 3; i++) k.ball(s*28,1.53,i*5,1.85,9,5,0x456437,0,.64);
    const lampZ = s > 0 ? 26.5 : 36;
    k.box(s*30,.65,lampZ,3.4,.26,7,ink,STEEL);
    k.box(s*30,.82,lampZ,2.9,.1,6.5,amber,LIGHT);
  }
  k.box(0,5.9,18.7,21,.43,6.5,trim,STEEL);
  k.box(0,5.72,21.97,20.8,.13,.11,amber,LIGHT);

  // Sebastián's horse is a monumental head. A narrow folded throat carries
  // the cantilevered muzzle, with a fan of stiff yellow plates down the mane.
  const sun = 0xffd600, lemon = 0xffe52a, gold = 0xf5ad00;
  k.box(-3,.66,36.5,24,.28,15,0xb7aa95,0,-.11);
  k.box(-3,1.07,36.5,21.6,.54,12,ink,STEEL,-.11);
  k.form(sun,YELLOW,[[-3,1.34,36.5,10.5,5.9],[-2,6.8,36.5,8.6,5.1],
    [1,12.6,36.5,5.1,4.4],[-.6,19.1,36.5,5.9,4.7],[-3,23,36.5,4.7,3.6]],6);
  k.form(lemon,YELLOW,[[-13,11.4,36.5,2.05,2.32],[-13.4,14.4,36.5,3.1,3.2],
    [-9,18.3,36.5,5.6,3.3],[-5.7,22.1,36.5,6.6,4.7],[-3.6,24.2,36.5,3.9,3]],8);
  for (let i = 0; i < 6; i++) {
    const x = 5.8-i*.93, y = 3.7+i*3.17;
    k.form(i%2 ? gold : sun,YELLOW,[[x-1.7,y,36.5,1.9,3.1],[x+1.7,y+3.4,36.5,3,3.75],
      [x+3.3,y+6.2,36.5,1.95,2.48]],4);
  }
  for (const s of sides) {
    // Ears splay apart at the poll. Recessed eyes and nostrils break the folds.
    k.form(sun,YELLOW,[[-4.6,22,36.5+s*2,2.45,1.75],[-3.1,24.9,36.5+s*3,1.8,1.03],
      [-2.2,28.4,36.5+s*3.95,.28,.19]],4);
    const cheek = (x: number, y: number, depth: number): Point => [x,y,36.5+s*depth];
    const fold = (color: number, a: Point, b: Point, c: Point) =>
      k.face(color,YELLOW,a,s>0 ? b : c,s>0 ? c : b);
    const A = cheek(-11,19.3,3.1), B = cheek(-3.4,16,4.26), C = cheek(-1.8,22,4.25);
    const ridge = cheek(-6.3,20,5.4);
    fold(sun,A,B,ridge);
    fold(gold,B,C,ridge);
    fold(lemon,C,A,ridge);
    fold(0x81520c,cheek(-8.95,20.3,4.85),cheek(-7.2,20.25,5.33),cheek(-6.7,21.12,5.23));
    k.box(-14.1,14.15,36.5+s*3.12,1.55,.45,.18,0xb77709,STEEL);
    for (let j = -2; j <= 2; j++) k.box(-3+j*4,1.39,36.5+s*5.55,1.3,.12,.29,amber,LIGHT,-.11);
  }
  return finish(T,"El Caballito Amarillo y Torre del Caballito",k);
}

function ahuehuete(T: Three) {
  const k = new Model(), limestone = 0xe1cbaa, taupe = 0xb49a7d;
  k.lathe(0,0,[[15.5,0],[15.5,.16],[14.9,.16],[14.9,.32],[13.3,.32],[13.3,.52],
    [12.7,.52],[12.7,.72],[12,.72],[12,.91],[0,.91]],64,limestone,PARK);
  k.lathe(0,0,[[10.2,.92],[9.4,.92]],64,taupe,PARK);
  k.lathe(0,0,[[9.89,.93],[9.71,.93]],64,amber,LIGHT);
  k.lathe(0,0,[[6.7,.91],[6.7,1.24],[6.25,1.24],[6.25,1.62],[5.83,1.62],[5.83,1.9],[0,1.9]],48,taupe,PARK);
  k.lathe(0,0,[[5.45,1.9],[5.45,1.94],[0,1.94]],48,0x707c40,PARK);
  k.lamps(6.9,.91,16);
  // Four openings interrupt the turned balusters and continuous chord rails.
  for (let i = 0; i < 32; i++) {
    if (i%8 === 0 || i%8 === 7) continue;
    const a = (i+.5)*tau/32, radius = 11.32, mid = radius*cos(PI/32);
    for (const y of [1.01,2.01]) {
      k.box(mid*sin(a),y,mid*cos(a),2*radius*sin(PI/32)+.05,.18,.42,limestone,PARK,a);
    }
    for (let j = i%8 === 1 ? 1 : 0; j < 3; j++) {
      const t = (i+j/3)*tau/32;
      k.lathe(radius*sin(t),radius*cos(t),[[.16,1.1],[.1,1.31],[.17,1.56],[.09,1.8],[.14,1.92]],5,limestone,PARK);
    }
    if (i%8 === 1 || i%8 === 6) {
      const t = (i+(i%8===6 ? 1 : 0))*tau/32, x = radius*sin(t), z = radius*cos(t);
      k.box(x,1.53,z,.66,1.24,.66,taupe,PARK,t);
      k.box(x,2.17,z,.8,.18,.8,limestone,PARK,t);
      k.ball(x,2.43,z,.23,7,4,amber,LIGHT);
    }
  }

  // Fluted buttress roots divide into a few large leaders. The smaller limbs
  // carry overlapping fans of foliage with pendant tips at the outside edge.
  const bark = 0x785138, leaves = [0x58782f,0x3d622e,0x78953e,0x507638,0x759448];
  k.form(bark,PARK,[[0,1.92,0,2,1.84],[.09,3.35,0,1.18,1.07],[-.22,5.6,.08,.85,.79],
    [.16,8.2,.14,.54,.53],[-.4,12.8,0,.15,.18]],11);
  for (let i = 0; i < 11; i++) {
    const t = i*tau/11, r = 2.8+.83*cos(3*t);
    k.pipe([[r*sin(t),1.95,r*cos(t)],[1.32*sin(t),2.6,1.32*cos(t)],
      [.69*sin(t)-.14,5.25+.65*cos(t),.64*cos(t)]],.48,.21,6,i%2 ? bark : 0x92694c,PARK);
  }
  for (let j = 0; j < 18; j++) {
    const a = j*2.39996, h = 4.05+j*.43, r = 5.6-.18*j+.8*sin(j*3.7);
    const x = r*sin(a), z = r*cos(a), y = h+2.5+.65*cos(5*a), w = 2.28+.38*sin(3*a);
    k.pipe([[0,h,0],[x*.45,h+1.6,z*.45],[x,y,z]],.34-.008*j,.083,6,bark,PARK);
    k.pipe([[x*.45,h+1.6,z*.45],[x*.74+cos(a),y+.37,z*.74-sin(a)]],.16,.046,5,bark,PARK);
    k.ball(x,y,z,w,8,4,leaves[j%5],LEAF,.71);
    k.ball(x*.7+cos(a),y+.97,z*.7-sin(a),w*.72,7,4,leaves[(j+2)%5],LEAF,.88);
    for (const s of sides) {
      const v = a+.17*s;
      k.ball(x+1.37*sin(v)+s*.6*cos(v),y-.69,z+1.37*cos(v)-s*.6*sin(v),
        .86,5,3,leaves[(j+3+s)%5],LEAF,1.47+.48*sin(j+s));
    }
  }
  k.ball(-.51,14.4,0,2.14,8,5,0x83994c,LEAF,.96);
  return finish(T,"Glorieta del Ahuehuete",k);
}

// Both palaces face local +Z. The registry turns Minería across Calle de Tacuba.
function palace(k: Model, museum: boolean) {
  const z = museum ? 29 : 40, height = museum ? 20.6 : 18.9;
  const stone = museum ? 0xd3a66d : 0xb79c81, trim = museum ? cream : 0xdac6ab;
  const slate = 0x384749, window = 0x283b42;
  k.box(0,height/2,0,90,height,2*z,stone,WALL);
  for (const [y,h,d,c] of [[.68,1.36,.28,ochre],[8.21,.56,.59,trim],[8.75,.39,.32,ochre],
    [height-.73,.55,.38,ochre],[height,.9,.86,trim],[height+.81,.72,.22,stone]]) {
    k.box(0,y,0,90+d*2,h,2*(z+d),c,PALACE);
  }
  k.box(0,height+1.18,0,88,.07,2*z-2,slate,STEEL);

  // Inset glazing, fanlights and the keystones are drawn on the street side.
  function panel(x: number, y: number, front: number, w: number, h: number, color: number, kind = PALACE) {
    k.face(color,kind,[x-w/2,y,front],[x+w/2,y,front],[x+w/2,y+h,front],[x-w/2,y+h,front]);
  }
  function opening(x: number, y: number, front: number, r: number, h: number, arch: boolean, door = false) {
    const spring = y+h, pane = door ? 0x312620 : window;
    panel(x,y,front,2*r+.58,h,ochre);
    panel(x,y,front+.035,2*r,h,pane,door ? STEEL : PANE);
    panel(x,y,front+.067,.12,h,dark,STEEL);
    panel(x,y+h*.68,front+.07,2*r,.13,dark,STEEL);
    if (arch) {
      const at = (i: number, radius: number, depth: number): Point =>
        [x+radius*cos(PI*i/8),spring+radius*sin(PI*i/8),front+depth];
      for (let i = 0; i < 8; i++) {
        k.face(window,PANE,[x,spring,front+.035],at(i,r,.035),at(i+1,r,.035));
        k.face(i%2 ? trim : stone,PALACE,at(i,r,.05),at(i,r+.33,.05),at(i+1,r+.33,.05),at(i+1,r,.05));
      }
      panel(x,spring+r-.11,front+.09,.44,.62,trim);
    } else {
      panel(x,spring,front+.05,2*r+.85,.34,trim);
    }
  }

  for (let i = -7; i <= 7; i++) {
    const x = 6*i;
    if (Math.abs(i)>1) {
      opening(x,1.48,z+.05,1.37,4.17,museum);
      opening(x,9.43,z+.05,1.48,4.72,museum);
      k.box(x,9.34,z+.42,3.85,.27,1,trim,PALACE);
      panel(x,9.5,z+.94,3.57,.13,dark,STEEL);
      panel(x,10.42,z+.94,3.57,.12,dark,STEEL);
      for (let j = -3; j <= 3; j++) panel(x+j*.55,9.51,z+.95,.07,1,dark,STEEL);
      if (museum) {
        opening(x,17.27,z+.05,1.1,1.37,false);
      } else {
        k.face(trim,PALACE,[x-2.18,14.51,z+.12],[x+2.18,14.51,z+.12],[x,15.7,z+.12]);
        panel(x,16.39,z+.08,2.46,1.06,slate,PANE);
      }
    }
    if (i<7 && Math.abs(x+3)>9) {
      k.box(x+3,height/2,z+.17,.86,height,.44,trim,PALACE);
      k.box(x+3,.37,z+1.3,.7,.14,.36,amber,LIGHT);
    }
  }
  // Three portal arches and a giant order support the centre pavilion.
  k.box(0,height/2,z+.54,19.65,height,1.68,stone,PALACE);
  for (let j = 0; j < 5; j++) {
    k.box(0,.18+j*.16,z+3.34-j*.33,21-j*.37,.2,4.1-j*.66,trim,PALACE);
  }
  for (const x of [-6,0,6]) {
    opening(x,.91,z+1.42,1.93,4.81,true,true);
    opening(x,9.27,z+1.42,1.81,5.51,museum);
    k.box(x,8.46,z+1.98,5.98,.58,1.48,trim,PALACE);
    k.box(x,8.89,z+2.61,5.9,.17,.16,dark,STEEL);
  }
  for (const x of [-9,-3,3,9]) {
    k.box(x,1.41,z+1.98,1.76,1.16,1.58,ochre,PALACE);
    k.lathe(x,z+1.98,[[.79,1.99],[.59,2.33],[.53,7.59],[.77,7.96]],8,trim,PALACE);
    k.lathe(x,z+1.98,[[.81,8.71],[.62,9.31],[.51,16.55],[.85,17.31]],8,trim,PALACE);
    k.box(x,17.46,z+1.98,1.93,.42,1.92,trim,PALACE);
    k.box(x,.97,z+3.1,.72,.14,.32,amber,LIGHT);
  }
  k.box(0,18.12,z+1.45,21.1,.92,3.32,trim,PALACE);
  k.box(0,19.14,z+1.29,20.7,1.12,2.74,ochre,PALACE);
  k.box(0,19.97,z+1.46,21.86,.62,3.45,trim,PALACE);
  if (museum) {
    // Copper pavilion roofs, finials and the sculpted crest above the entrance.
    for (const x of [-39,0,39]) {
      const w = x ? 6 : 10.34;
      k.box(x,21.58,z-4.65,w*2,1.73,10.9,trim,PALACE);
      k.form(slate,STEEL,[[x,22.44,z-4.65,w*1.08,6.01],[x,24.91,z-4.65,w*.81,4.44],
        [x,25.67,z-4.65,w*.56,3.19]],8);
      k.box(x,25.8,z-4.65,w,.32,4.72,edge,STEEL);
      for (const s of sides) {
        k.lathe(x+s*(w-.55),z+.55,[[.5,22.45],[.25,23.27],[.42,23.59],[0,24.3]],7,trim,PALACE);
      }
    }
    k.disc(0,21.6,z+1.75,2.08,16,ochre,PALACE);
    k.disc(0,21.6,z+1.8,1.55,16,cream,PALACE);
    k.disc(0,21.6,z+1.84,1.11,16,patina,BRONZE);
    for (const s of sides) {
      for (let i = 0; i < 5; i++) {
        k.pipe([[s*1.45,20.43,z+1.85],[s*(3+i),23.18-i*.56,z+1.85]],.4,.07,5,cream,PALACE);
      }
    }
  } else {
    k.face(trim,PALACE,[-11,20.28,z+2.94],[11,20.28,z+2.94],[0,24.86,z+2.94]);
    k.face(stone,PALACE,[11,20.28,z-1],[-11,20.28,z-1],[0,24.86,z-1]);
    for (const side of sides) {
      const end = 11*side;
      const front: Point = [end,20.28,z+2.94], back: Point = [end,20.28,z-1];
      const ridge: Point = [0,24.86,z+2.94], rear: Point = [0,24.86,z-1];
      if (side>0) k.face(trim,PALACE,front,back,rear,ridge);
      else k.face(trim,PALACE,back,front,ridge,rear);
    }
    k.face(stone,PALACE,[-8.86,20.73,z+2.99],[8.86,20.73,z+2.99],[0,24.26,z+2.99]);
    for (const s of sides) {
      k.pipe([[s*11.39,20.3,z+3],[0,25,z+3]],.34,.34,6,trim,PALACE);
      k.box(s*28,20.42,z-.25,33,.4,1.1,trim,PALACE);
      for (let j = 0; j < 6; j++) {
        k.box(s*(12+j*6),20.96,z-.25,1.07,.76,1.07,trim,PALACE);
      }
    }
    k.disc(0,22.14,z+3.05,1.02,12,edge,BRONZE);
  }
}

function carlosIV(k: Model) {
  const z = 45.6, plinth = 0x927361;
  for (let i = 0; i < 3; i++) {
    k.box(0,.16+i*.15,z,7.6-i*.63,.15,5.94-i*.63,i%2 ? cream : sand,PALACE);
  }
  for (const [y,h,w,d,c] of [[.76,.48,5.74,3.92,plinth],[1.16,.32,5.36,3.59,cream],
    [2.31,2,4.83,3.14,sand],[3.4,.22,5.18,3.51,plinth],[3.65,.29,5.62,3.9,cream],[3.92,.25,5.45,3.74,patina]]) {
    k.box(0,y,z,w,h,d,c,PALACE);
  }
  for (const s of sides) {
    k.box(0,2.29,z+s*1.59,2.97,1.34,.09,edge,BRONZE);
    k.box(0,2.29,z+s*1.65,2.79,1.16,.05,dark,BRONZE);
    k.disc(0,2.29,z+s*1.69,.45,12,edge,BRONZE,s);
    for (const t of sides) {
      k.box(t*2.12,2.31,z+s*1.55,.36,1.98,.29,cream,PALACE);
      k.box(t*2.19,.59,z+s*2.06,.49,.13,.2,amber,LIGHT);
    }
  }
  // Horse in passage, with a bent foreleg, arched neck and trailing tail.
  const cast = 0x64513b, shadow = 0x423d2f;
  k.form(cast,BRONZE,[[-.12,5.44,z,1.11,.32],[-.08,5.87,z,1.76,.63],
    [-.11,6.4,z,1.82,.68],[-.19,6.87,z,1.45,.39]],10);
  k.form(bronze,BRONZE,[[1.04,5.84,z,.56,.47],[1.28,6.58,z,.76,.55],
    [1.56,7.37,z,.62,.37],[1.97,7.89,z,.46,.32],[2.14,8.07,z,.27,.22]]);
  k.form(cast,BRONZE,[[2.52,6.89,z,.21,.21],[2.48,7.14,z,.34,.27],
    [2.19,7.72,z,.46,.36],[2.09,8.01,z,.35,.27]]);
  k.pipe([[.74,6.51,z],[.96,7.37,z],[1.44,7.98,z],[2.03,8.03,z]],.22,.11,7,patina,BRONZE);
  k.pipe([[-1.58,6.45,z],[-2.06,6.14,z],[-2.19,5.26,z+.18],[-2.65,4.39,z+.25]],.28,.11,8,shadow,BRONZE);
  for (const s of sides) {
    const v = z+s*.39;
    k.ball(-1.14,6.19,v,.52,8,5,cast,BRONZE,1.31);
    k.pipe([[-1.14,6.05,v],[-1.14+s*.27,5.52,v],[-1.55+s*.27,4.99,v]],.33,.13,7,cast,BRONZE);
    const rear = -1.58+s*.52;
    k.pipe([[-1.55+s*.27,5,v],[rear,4.22,v]],.14,.095,6,bronze,BRONZE);
    k.ball(rear+.06,4.16,v,.19,6,4,shadow,BRONZE,.7);
    k.pipe([[2,7.92,z+s*.16],[1.95,8.4,z+s*.27]],.13,.018,6,bronze,BRONZE);
    k.ball(2.26,7.73,z+s*.315,.075,6,4,dark,BRONZE);
    k.pipe([[2.64,7.3,z+s*.19],[2.29,7.31,z+s*.39],[2,7.96,z+s*.31]],.045,.05,5,edge,BRONZE);
    k.pipe([[2.42,7.16,z+s*.25],[1.32,6.97,z+s*.53],[.54,7.49,z-.29]],.035,.034,5,edge,BRONZE);
  }
  k.pipe([[1.18,6.12,z-.38],[1.19,5.1,z-.42],[1.01,4.23,z-.42]],.27,.099,7,cast,BRONZE);
  k.ball(1.08,4.16,z-.42,.19,6,4,shadow,BRONZE,.7);
  k.pipe([[1.23,6.15,z+.4],[1.91,5.44,z+.45],[1.62,4.98,z+.44],[1.45,4.82,z+.44]],.25,.097,7,cast,BRONZE);
  k.ball(1.5,4.75,z+.44,.17,6,4,shadow,BRONZE,.77);

  // Draped royal mantle, cuirass, boots, reins and raised baton.
  k.form(patina,BRONZE,[[-.87,6.38,z,.71,.66],[-.55,7.02,z,.69,.61],[-.31,7.98,z,.27,.43]]);
  k.form(bronze,BRONZE,[[-.17,6.68,z,.42,.46],[-.16,7.4,z,.28,.35],
    [-.1,7.91,z,.37,.54],[-.07,8.12,z,.23,.29]]);
  k.ball(-.04,8.39,z,.31,9,6,cast,BRONZE,1.27);
  k.ball(-.18,8.5,z,.32,8,5,shadow,BRONZE,1.14);
  k.ball(.24,8.39,z,.08,6,4,bronze,BRONZE);
  k.lathe(-.07,z,[[.34,8.55],[.34,8.64]],10,edge,BRONZE);
  for (const s of sides) {
    k.pipe([[-.19,6.93,z+s*.25],[.36,6.51,z+s*.72],[.16,5.68,z+s*.76]],.23,.11,7,bronze,BRONZE);
    k.pipe([[.1,5.68,z+s*.76],[.44,5.63,z+s*.76]],.14,.089,6,shadow,BRONZE);
  }
  k.pipe([[-.09,7.91,z-.43],[.13,7.47,z-.5],[.56,7.51,z-.29]],.16,.105,7,cast,BRONZE);
  k.pipe([[-.07,7.91,z+.42],[.33,7.79,z+.63],[.77,8.08,z+.66]],.16,.1,7,cast,BRONZE);
  k.ball(.77,8.08,z+.66,.128,7,4,cast,BRONZE);
  k.pipe([[.6,7.87,z+.66],[1.29,8.79,z+.66]],.044,.06,6,edge,BRONZE);
}

function tolsa(T: Three) {
  const k = new Model();
  palace(k,true);
  k.box(0,.04,44.75,64,.08,31.5,0xc4b29a);
  for (let i = -5; i <= 5; i++) {
    k.box(i*6,.087,44.75,.11,.014,31.5,ochre);
  }
  for (const z of [35,39,52,56]) k.box(0,.093,z,64,.008,.16,ochre);
  // Cast-iron standards frame the statue without crossing the central axis.
  for (const x of [-15,15]) for (const z of [36,55]) {
    k.lathe(x,z,[[.39,.08],[.39,.31],[.21,.61],[.17,1.12],[.09,1.29],[.07,4.17],
      [.22,4.34],[.13,4.5]],8,dark,STEEL);
    k.ball(x,4.78,z,.32,8,5,0xffe2a7,LIGHT);
    for (const s of sides) {
      k.pipe([[x,3.61,z],[x+s*.64,3.89,z],[x+s*.76,4.13,z]],.07,.051,5,dark,STEEL);
      k.ball(x+s*.76,4.35,z,.24,7,4,0xffe2a7,LIGHT);
    }
  }
  carlosIV(k);
  return finish(T,"Plaza Tolsá · MUNAL y El Caballito de Carlos IV",k);
}

function mineria(T: Three) {
  const k = new Model();
  palace(k,false);
  return finish(T,"Palacio de Minería",k);
}

// Plaza Tolsá spans two independent baked collision fields. A separate
// replacement lets the registry retire each original facade at its own anchor.
export const palacioMineria = {
  id: "palacio_mineria", replaces: "palacio_mineria", name: "Palacio de Minería", district: "Centro Histórico",
  lat: 19.43547, lon: -99.13958, heading: PI-.155, radius: 73, build: mineria,
} satisfies V2LandmarkSpec;

export const landmarks = [
  { id: "monumento_cuauhtemoc", replaces: "monumento_cuauhtemoc", name: "Monumento a Cuauhtémoc",
    district: "Juárez", lat: 19.4310, lon: -99.1591, heading: .459-PI/2, radius: 22, build: cuauhtemoc },
  { id: "torre_caballito", replaces: "torre_caballito", name: "El Caballito Amarillo (Sebastián) y Torre del Caballito",
    district: "Tabacalera", lat: 19.4357, lon: -99.1502, radius: 60, build: caballito },
  { id: "glorieta_ahuehuete", replaces: "glorieta_ahuehuete", name: "Glorieta del Ahuehuete",
    district: "Cuauhtémoc", lat: 19.4290, lon: -99.1636, radius: 24, build: ahuehuete },
  { id: "museo_munal", replaces: "museo_munal", name: "Plaza Tolsá · MUNAL y Palacio de Minería",
    district: "Centro Histórico", lat: 19.4359, lon: -99.1394, heading: -.155, radius: 72, build: tolsa },
] satisfies V2LandmarkSpec[];

export default landmarks;
