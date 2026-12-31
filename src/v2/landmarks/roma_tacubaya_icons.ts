import { Color, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math, tau = 2*PI, sides = [-1,1];
const iron = 0x282e31, brass = 0xbc8a47, slate = 0x374957, glass = 0x385364;
const ivory = 0xffebc9, sand = 0xd8b48d, opal = 0xffdf9c, wood = 0x63382b;
const STONE = 1, BRICK = 2, TILE = 3, METAL = 4, DARK = 5, LIT = 6;
const LAMP = 7, JEWEL = 8, BEACON = 9, WASH = 10;

function finish(T: Three, k: Kit, name: string) {
  const material = dress(new T.MeshStandardMaterial({ name }), "roma-tacubaya-icons", shader => {
    const varyings = `varying vec3 vTint, vLocal, vAxis;
      flat varying float vFinish;`;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      ${varyings}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vTint = tone.rgb * tone.rgb;
        vFinish = floor(tone.a * 255. + .5);
        vLocal = position;
        vAxis = normal;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      ${varyings}
      float unitTint(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vTint, warm = vec3(1.,.56,.24);
        float polish = .81, metal = 0.;
        vec3 glow = paint * warm * .09;
        if (vFinish >= ${STONE}. && vFinish <= ${TILE}.) {
          bool ceramic = vFinish == ${TILE}.;
          bool brick = vFinish == ${BRICK}.;
          vec2 size = ceramic ? vec2(.23) : brick ? vec2(.32,.135) : vec2(1.15,.49);
          vec2 grid = abs(vAxis.y) > .7 ? vLocal.xz :
            vec2(dot(vLocal.xz, vec2(vAxis.z,-vAxis.x)),vLocal.y);
          grid /= size;
          vec2 fw = max(fwidth(grid),vec2(.001));
          if (!ceramic) grid.x += .5 * mod(floor(grid.y),2.);
          vec2 edge = .5 - abs(fract(grid) - .5);
          vec2 joint = smoothstep(vec2(.012),vec2(.012) + fw,edge);
          float fade = 1. - smoothstep(.18,.9,max(fw.x,fw.y));
          vec3 unit = paint * (1. + (unitTint(floor(grid)) - .5) * (brick ? .43 : .2));
          vec3 seam = brick ? vec3(.44,.29,.19) : paint * .52;
          paint = mix(paint,mix(seam,unit,joint.x*joint.y),fade);
          if (ceramic) polish = .32;
          glow = paint * warm * (.2 + .45*exp(-.25*vLocal.y));
        } else if (vFinish == ${METAL}.) {
          polish = .34; metal = .57;
        } else if (vFinish == ${DARK}. || vFinish == ${LIT}.) {
          polish = .18; metal = .34;
          glow = vFinish == ${LIT}. ? warm * .93 : vec3(.016,.031,.049);
        } else if (vFinish == ${LAMP}.) {
          glow = paint * 3.5;
        } else if (vFinish == ${JEWEL}.) {
          polish = .22; glow = paint * 1.94;
        } else if (vFinish == ${BEACON}.) {
          glow = paint * (3.6 + .55*sin(1.65*uTime));
        } else if (vFinish == ${WASH}.) {
          glow = paint * vec3(1.,.68,.36) * (.43 + .51*exp(-.22*vLocal.y));
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = polish;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new T.Group(), mesh = new T.Mesh(k.geometry(), material);
  group.name = mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

class Model extends Kit {
  private tint = new Color();
  private normal = new Vector3();
  private edge = new Vector3();

  face(color: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const n = this.normal.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
      .cross(this.edge.set(c[0]-a[0], c[1]-a[1], c[2]-a[2])).setLength(127);
    const rgb = this.tint.setHex(color).toArray().map(v => Math.round(Math.sqrt(v)*255));
    const first = this.pos.length/3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(n.x,n.y,n.z);
      this.tone.push(...rgb,kind);
    }
    this.idx.push(first,first+1,first+2);
    if (d) this.idx.push(first,first+2,first+3);
  }

  // Local facade coordinates: horizontal offset, elevation, outward projection.
  wall(x: number, z: number, yaw = 0) {
    const c = cos(yaw), s = sin(yaw);
    const at = (u: number, y: number, d = 0): Point => [x+u*c+d*s,y,z-u*s+d*c];
    const panel = (u: number, y: number, d: number, w: number, h: number, color: number, kind = 0) =>
      this.face(color,kind,at(u-w/2,y-h/2,d),at(u+w/2,y-h/2,d),at(u+w/2,y+h/2,d),at(u-w/2,y+h/2,d));
    const box = (u: number, y: number, d: number, w: number, h: number, depth: number, color: number, kind = 0) =>
      this.box(...at(u,y,d),w,h,depth,color,kind,yaw);
    const sash = (u: number, y: number, w: number, h: number, kind: number) => {
      panel(u,y,.025,w,h,iron);
      panel(u,y,.044,w-.16,h-.16,glass,kind);
      panel(u,y,.06,.074,h,iron);
      panel(u,y+h*.23,.064,w,.078,iron);
    };
    // Half-round opening with a recessed soffit. Open belfries omit the fanlight.
    const arch = (u: number, y: number, r: number, trim: number, depth: number,
        color: number, fill?: number, kind = DARK) => {
      const p = (i: number, radius: number, d: number) => at(u+radius*cos(i*PI/10),y+radius*sin(i*PI/10),d);
      for (let i = 0; i < 10; i++) {
        const a = p(i,r,depth), b = p(i+1,r,depth);
        this.face(color,WASH,a,p(i,r+trim,depth),p(i+1,r+trim,depth),b);
        this.face(sand,0,a,b,p(i+1,r,.025),p(i,r,.025));
        if (fill !== undefined) this.face(fill,kind,at(u,y,.025),p(i,r,.025),p(i+1,r,.025));
      }
    };
    return { at, panel, box, sash, arch };
  }
}

// Stroked channel letters share the facade batch and need no canvas or font.
const glyphs: Record<string,string> = {
  A: "002640 1333", B: "00063645433303 3342413000", C: "4536160501103041",
  D: "00062645412000", E: "46060040 0333", G: "45361605011030414323",
  I: "0646 2620 0040", J: "0646 3631201001", M: "0006234640", N: "00064046",
  O: "010516364541301001", P: "00063645433303", R: "00063645433303 2340",
  S: "453616050413334241301001", T: "0646 2620", U: "060110304146",
};
function sign(k: Model, label: string, y: number, z: number, size: number, colors: number[]) {
  for (let i = 0; i < label.length; i++) {
    if (label[i] === " ") continue;
    const x = (i-(label.length-1)/2)*6;
    for (const line of glyphs[label[i]].split(" ")) {
      for (let j = 2; j < line.length; j += 2) {
        const a = +line[j-2], b = +line[j-1], dx = +line[j]-a, dy = +line[j+1]-b;
        const l = Math.hypot(dx,dy);
        const p = (t: number, w: number): Point => [
          size*(x+a-2+(t*dx-w*dy)/l), y+size*(b-3+(t*dy+w*dx)/l), z];
        k.face(colors[i%colors.length],JEWEL,p(-.39,-.47),p(l+.39,-.47),p(l+.39,.47),p(-.39,.47));
      }
    }
  }
}

const ermitaName = "Edificio Ermita", lammName = "Centro Cultural Casa Lamm";
const churchName = "Parroquia de la Sagrada Familia", marketName = "Mercado de San Juan Pugibet";

function ermita(T: Three) {
  const k = new Model(), cream = 0xf2e1bf, teal = 0x245359, cherry = 0xa5392e;
  // A rounded prow tangent to both avenues. The last edge closes the wide rear.
  const angle = 1.38, radius = 4.35, center = 29.7, back = -33.6;
  const half = radius*sin(angle) + (center+radius*cos(angle)-back)/Math.tan(angle);
  const outline = (extra: number): [number,number][] => {
    const w = half + extra*(1+cos(angle))/sin(angle);
    const ring: [number,number][] = [[-w,back-extra]];
    for (let i = -5; i <= 5; i++) {
      const a = i*angle/5;
      ring.push([(radius+extra)*sin(a),center+(radius+extra)*cos(a)]);
    }
    ring.push([w,back-extra]);
    return ring;
  };
  const band = (low: number, high: number, extra: number, color: number, kind: number) => {
    const ring = outline(extra);
    ring.forEach(([x,z],i) => {
      const [u,v] = ring[(i+1)%ring.length];
      const a: Point = [x,low,z], b: Point = [u,low,v], c: Point = [u,high,v], d: Point = [x,high,z];
      k.face(color,kind,a,b,c,d);
      k.face(color,kind,[0,high,0],d,c);
      k.face(color,kind,[0,low,0],b,a);
    });
  };
  band(0,.34,.28,0x655450,0);
  band(.34,4.65,0,teal,0);
  band(4.65,27.5,0,cream,STONE);
  band(4.42,4.86,.47,ivory,WASH);
  const ring = outline(0);
  ring.forEach(([x,z],i) => {
    const [u,v] = ring[(i+1)%ring.length], length = Math.hypot(u-x,v-z);
    const wall = k.wall((x+u)/2,(z+v)/2,Math.atan2(z-v,u-x));
    const bays = Math.max(1,Math.round(length/3.36)), pitch = length/bays;
    for (let j = 0; j < bays; j++) {
      const a = (j-(bays-1)/2)*pitch;
      wall.sash(a,2.23,pitch-.13,3.67,LIT);
      if (bays > 1) wall.box(a-pitch/2,2.39,.1,.32,4.1,.42,cream,WASH);
      for (let f = 0; f < 7; f++) {
        const y = 6.43+3.16*f;
        const seed = i > 0 && i < 11 ? f+1 : i*41+j+17*f;
        wall.sash(a,y,pitch,1.92,sin(seed*42.3) > .22 ? LIT : DARK);
        if (bays > 1 && j%4 === 1) wall.box(a,y,.09,.32,2.12,.22,cream);
      }
    }
  });
  for (let f = 0; f < 7; f++) {
    const y = 6.43+3.16*f;
    band(y-1.14,y-.96,.23,ivory,WASH);
    band(y+.96,y+1.04,.13,teal,0);
  }
  band(26.9,27.22,.53,ivory,WASH);
  band(27.42,27.68,.28,teal,METAL);
  band(27.68,27.83,-.42,0x8d8375,0);
  // Long clerestory and stepped mechanical penthouse above the auditorium.
  k.box(0,28.54,-10,8.2,1.46,27,teal,DARK);
  k.box(0,29.35,-10,8.64,.21,27.4,cream);
  for (let i = -6; i <= 6; i++) k.box(0,28.61,-10+2*i,8.35,1.59,.14,ivory);
  for (let i = 0; i < 3; i++) k.box(0,28.25+i*.82,19,7.2-i*1.28,.86,11-i*1.4,cream,STONE);

  // A projecting cinema canopy with gilded edges and two rows of bulbs.
  k.box(0,.16,33.67,9.39,.32,5.66,0x655450,STONE);
  k.box(0,.08,36.67,9.72,.16,.43,sand,STONE);
  k.box(0,3.89,33.36,9.6,1.34,6.18,cherry,WASH);
  k.box(0,3.89,36.49,8.83,1.08,.12,teal);
  sign(k,"CINE ERMITA",3.89,36.57,.125,[opal]);
  for (const s of sides) {
    k.box(0,3.89+s*.64,33.36,9.89,.12,6.54,brass,METAL);
    for (let i = -15; i <= 15; i++) k.disc(.31*i,3.89+s*.63,36.65,.067,6,opal,LAMP);
    k.box(s*3.83,1.78,34.31,.24,2.94,.24,brass,METAL);
    k.box(s*3.83,1.75,34.45,.11,2.48,.06,opal,LAMP);
    k.box(s*4.82,3.89,33.46,.11,.78,5.72,teal);
    for (const y of [3.62,3.89,4.16]) k.box(s*4.89,y,33.46,.06,.064,5.63,opal,LAMP);
  }
  // Fluted lantern with concentric setbacks rising out of the prow.
  for (let i = -3; i <= 3; i++) {
    const h = 4.9-.78*Math.abs(i), x = i*.77, z = 33.9-.1*i*i;
    k.box(x,26.1+h/2,z,.73,h,.92,cream,WASH);
    k.box(x,26.52+h/2,z+.48,.17,h-1,.07,0xffb860,LAMP);
  }
  k.lathe(0,30,[[3.6,27.8],[3.6,28.7],[2.88,28.7],[2.88,29.43],[2.1,29.43],[2.1,30],[0,30]],16,cream,WASH);
  k.lathe(0,30,[[1.63,30],[1.63,32.53]],16,opal,BEACON);
  for (let i = 0; i < 8; i++) {
    const a = tau*i/8;
    k.box(1.63*sin(a),31.24,30+1.63*cos(a),.23,2.52,.25,teal,METAL,a);
  }
  k.lathe(0,30,[[1.88,32.5],[1.88,32.8],[1.36,32.8],[1.36,33.16],[.52,33.16],[.14,34.85],[0,34.85]],16,brass,METAL);
  return finish(T,k,ermitaName);
}

function lamm(T: Three) {
  const k = new Model(), limestone = 0xeadbc3, base = 0xb89980, cx = -2.5;
  k.box(0,.08,0,34,.16,27,0xbfa78e,STONE);
  k.box(cx,.57,-3.25,22.1,.84,17.14,base,STONE);
  k.box(cx,4.6,-3.25,21.5,7.4,16.5,limestone,STONE);
  // Two roof pitches meet at a narrow zinc roll. The front pavilion has
  // its own higher cap, interrupting the main cornice.
  function mansard(x: number, z: number, w: number, d: number, y: number) {
    const corners = (inset: number, h: number): Point[] => [
      [x-w+inset,y+h,z+d-inset],[x+w-inset,y+h,z+d-inset],
      [x+w-inset,y+h,z-d+inset],[x-w+inset,y+h,z-d+inset]];
    const eave = corners(0,0), hip = corners(1.27,3.12), top = corners(2.23,3.55);
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4;
      k.face(slate,0,eave[i],eave[j],hip[j],hip[i]);
      k.face(0x526470,0,hip[i],hip[j],top[j],top[i]);
      k.pipe([eave[i],hip[i],top[i]],.075,.056,5,0x88938d,METAL);
    }
    k.face(0x697476,0,top[0],top[1],top[2],top[3]);
    k.box(x,y+3.1,z,w*2-2.3,.13,d*2-2.3,0x768383,METAL);
  }
  for (const y of [1,4.34,8.13,8.43]) {
    const trim = y > 8.3 ? .48 : .25;
    k.box(cx,y,-3.25,21.5+2*trim,.23,16.5+2*trim,ivory,WASH);
  }
  mansard(cx,-3.25,11.24,8.75,8.54);
  k.box(cx,4.91,5.87,5.96,8.17,2.26,limestone,STONE);
  k.box(cx,9.04,5.32,6.58,.33,4.32,ivory,WASH);
  mansard(cx,4.52,3.29,2.96,9.2);
  for (let i = 0; i < 5; i++) k.box(cx,.24+.16*i,7.41,7.2-.36*i,.16,4.4-.76*i,base,STONE);

  const dormer = (x: number, z: number, yaw: number, y: number) => {
    const w = k.wall(x,z,yaw);
    w.box(0,y+.69,-.64,1.67,1.4,1.28,limestone);
    w.sash(0,y+.79,1.15,1.2,LIT);
    w.arch(0,y+1.39,.59,.23,.2,ivory,glass,LIT);
    w.box(0,y+.12,.06,1.91,.17,.31,ivory,WASH);
    for (const s of sides) w.box(.68*s,y+.74,.13,.19,1.32,.2,ivory);
    w.box(0,y+2.05,.19,.26,.34,.24,sand,WASH);
  };
  const bay = (x: number, z: number, yaw: number, seed: number) => {
    const w = k.wall(x,z,yaw);
    for (let f = 0; f < 2; f++) {
      const y = 1.26+3.56*f, kind = sin(seed+4*f) > -.42 ? LIT : DARK;
      w.sash(0,y+1.02,1.48,2.04,kind);
      w.arch(0,y+2.04,.74,.19,.21,ivory,glass,kind);
      w.box(0,y-.07,.1,2.06,.17,.37,ivory,WASH);
      w.box(0,y+2.85,.19,.33,.34,.23,sand,WASH);
      for (const s of sides) w.box(s*.837,y+1,.105,.19,2.07,.24,ivory,WASH);
    }
  };
  // Diamond ironwork with a continuous brass handrail.
  const balcony = (x: number, z: number, width: number) => {
    k.box(x,4.55,z+.47,width+.28,.22,1.26,ivory,WASH);
    for (const s of sides) {
      k.box(x+s*width/2,5.62,z+.51,.075,.078,1.04,iron,METAL);
      k.box(x+s*width*.36,4.3,z+.34,.26,.53,.65,sand,WASH);
    }
    const n = Math.round(width/.46);
    for (const h of [4.77,5.62]) k.box(x,h,z+1.02,width+.08,.078,.073,h>5 ? brass : iron,METAL);
    for (let i = 0; i <= n; i++) {
      const u = x+width*(i/n-.5);
      k.box(u,5.14,z+1.02,.048,.98,.06,iron,METAL);
      if (i === n) break;
      const m = u+width/(2*n);
      k.pipe([[m,4.81,z+1.02],[u,5.19,z+1.02],[m,5.56,z+1.02],
        [2*m-u,5.19,z+1.02],[m,4.81,z+1.02]],.032,.032,4,iron,METAL);
    }
  };
  for (const s of sides) {
    for (const offset of [4.88,8.41]) {
      const x = cx+s*offset;
      bay(x,5,0,x);
      balcony(x,5,2.46);
      dormer(x,5.54,0,8.54);
    }
    for (const offset of [3.13,10.18]) {
      const x = cx+s*offset;
      k.box(x,4.52,5.12,.58,7.34,.46,limestone,WASH);
      for (const y of [1.19,4.18,7.85]) k.box(x,y,5.14,.89,.35,.68,ivory,WASH);
    }
    for (let j = 0; j < 4; j++) {
      const z = -9.32+j*4;
      bay(cx+10.75*s,z,s*PI/2,j+3*s);
      if (j === 1 || j === 3) dormer(cx+11.28*s,z,s*PI/2,8.54);
    }
    for (let i = 0; i < 3; i++) bay(cx+s*(1.8+3.45*i),-11.5,PI,i+s);
    k.box(cx+7*s,11.07,-8.46,1.1,4.92,1.28,base,STONE);
    k.box(cx+7*s,13.52,-8.46,1.41,.31,1.56,ivory);
  }
  // Carved portico, paired French doors and a fanlight above the entry.
  const front = k.wall(cx,7);
  front.panel(0,1.99,.05,2.44,2.06,wood);
  front.arch(0,3.02,1.22,.22,.33,ivory,glass,LIT);
  for (let i = 1; i <= 5; i++) {
    const a = i*PI/6;
    k.pipe([front.at(0,3.02,.09),front.at(1.22*cos(a),3.02+1.22*sin(a),.09)],.036,.029,4,iron);
  }
  for (const s of sides) {
    front.panel(.61*s,2.31,.09,.94,1.13,glass,LIT);
    front.sash(.99*s,6.45,1.57,3.42,LIT);
    for (const offset of [1.75,2.53]) {
      k.lathe(cx+s*offset,7.26,[[.38,.96],[.38,1.33],[.25,1.48],[.22,4.06],
        [.35,4.26],[.35,4.51]],10,ivory,WASH);
      front.box(s*offset,6.62,.15,.25,3.76,.33,ivory,WASH);
    }
  }
  balcony(cx,7.13,5.87);
  dormer(cx,7.53,0,9.2);
  for (let i = -4; i <= 4; i++) front.box(i*.59,8.57,.17,.24,.48,.54,sand,WASH);

  // Garden court, lanterns and a low iron fence broken at the stair axis.
  k.lathe(12,1,[[2.75,.16],[2.75,.68],[2.51,.68],[2.51,.43]],24,limestone,WASH);
  k.lathe(12,1,[[2.52,.54],[0,.54]],24,0x468e95,METAL);
  k.lathe(12,1,[[.56,.54],[.32,1.37],[1.12,1.68],[1.12,1.8],[0,1.8]],16,sand,WASH);
  k.ball(12,2,1,.28,8,4,opal,LAMP);
  for (const z of [-6,8]) {
    k.lathe(12,z,[[.43,.16],[.24,.75],[.082,.91],[.082,3.14],[.31,3.28]],8,iron,METAL);
    k.ball(12,3.59,z,.36,8,5,opal,LAMP,1.22);
    k.lathe(12,z,[[.34,3.86],[.37,3.94],[0,4.21]],8,iron,METAL);
    k.box(15.07,.43,z,2.37,.56,5.8,base,STONE);
    for (let i = -1; i <= 1; i++) k.ball(15.07,1.66,z+i*1.84,1.04,7,4,0x47633b,0,1.16);
  }
  for (const s of sides) {
    const end = s*16.6, start = cx+s*2.52;
    k.box((start+end)/2,.32,13,Math.abs(end-start),.32,.44,base,STONE);
    k.box((start+end)/2,1.54,13,Math.abs(end-start),.09,.1,iron,METAL);
    for (let i = 0; i < Math.abs(end-start); i += .37) k.box(start+s*i,1.1,13,.047,1.3,.05,iron);
    for (const x of [start,end,cx+s*7.3]) {
      k.box(x,1.14,13,.63,1.96,.64,limestone,STONE);
      k.box(x,2.12,13,.83,.16,.83,ivory);
      k.ball(x,2.49,13,.31,8,5,opal,LAMP);
    }
    for (let i = 0; i < 6; i++) {
      const x = cx+s*(4.72+i*1.53);
      k.ball(x,.81,10.71,.91,7,4,i%2 ? 0x47633b : 0x547647,0,.87);
    }
  }
  return finish(T,k,lammName);
}

const brick = 0xab5039, cantera = 0xe3b88d, russet = 0x98513c, verdigris = 0x446761;

function roseWindow(k: Model, y: number, z: number) {
  k.disc(0,y,z,4.12,48,cantera,WASH);
  k.disc(0,y,z+.045,3.79,48,0x172e65,JEWEL);
  const colors = [0x3785ca,0xd93851,0x4baca7,0xffab36];
  const point = (a: number, r: number, d: number): Point => [r*cos(a),y+r*sin(a),z+d];
  // Twelve lancets in a lead matrix, with a second ring of alternating jewels.
  for (let i = 0; i < 12; i++) {
    const a = i*tau/12, color = colors[i%4];
    for (const s of sides) {
      const edge = a+s*.235;
      const facet: Point[] = [point(a,.73,.09),point(edge,2.01,.09),point(a,3.28,.09)];
      if (s > 0) facet.reverse();
      k.face(s > 0 ? color : colors[(i+1)%4],JEWEL,facet[0],facet[1],facet[2]);
    }
    k.pipe([point(a+.262,.55,.14),point(a+.262,2.94,.14)],.081,.068,5,cantera,WASH);
    const [x,h] = point(a+.262,3.25,0);
    k.disc(x,h,z+.1,.44,10,sand,WASH);
    k.disc(x,h,z+.13,.335,10,colors[(i+2)%4],JEWEL);
  }
  k.disc(0,y,z+.18,.81,16,cantera,WASH);
  k.disc(0,y,z+.22,.61,16,0xffbf52,JEWEL);
  for (let i = 0; i < 24; i++) {
    const a = i*tau/24;
    k.face(i%2 ? ivory : sand,WASH,point(a,3.82,.12),point(a,4.17,.12),
      point(a+.25,4.17,.12),point(a+.25,3.82,.12));
  }
}

function cross(k: Model, x: number, y: number, z: number) {
  k.box(x,y+1.35,z,.19,2.88,.19,brass,WASH);
  k.box(x,y+1.73,z,1.7,.2,.2,brass,WASH);
}

function belfry(k: Model, x: number, z: number) {
  // Two open stages. Each arch has a masonry spandrel and a bronze bell
  // visible through the opening from all four street directions.
  for (let tier = 0; tier < 2; tier++) {
    const y = 22+7*tier, w = 3.21-.35*tier, r = w-1.22, spring = y+4.18;
    k.box(x,y+.28,z,w*2+.71,.56,w*2+.71,cantera,WASH);
    for (const s of sides) for (const t of sides) {
      const u = x+s*(w-.61), v = z+t*(w-.61);
      k.box(u,y+3.72,v,1.22,6.4,1.22,brick,BRICK);
      for (const h of [.91,4.06]) k.box(u,y+h,v,1.46,.42,1.46,cantera,WASH);
      k.box(u+s*.5,y+2.52,v+t*.5,.38,2.82,.38,cantera,WASH);
    }
    for (let f = 0; f < 4; f++) {
      const a = f*PI/2, wall = k.wall(x+w*sin(a),z+w*cos(a),a);
      wall.arch(0,spring,r,.49,.28,cantera);
      for (let j = 0; j < 10; j++) {
        const p = (i: number, d: number) => wall.at(r*cos(i*PI/10),spring+r*sin(i*PI/10),d);
        const u = p(j,0), v = p(j+1,0);
        k.face(brick,BRICK,v,u,wall.at(r*cos(j*PI/10),y+6.8),wall.at(r*cos((j+1)*PI/10),y+6.8));
        k.face(sand,0,p(j,.025),p(j+1,.025),p(j+1,-1.22),p(j,-1.22));
      }
      wall.box(0,spring+r+.21,.24,.48,.72,.36,ivory,WASH);
    }
    k.box(x,y+6.86,z,w*2+.53,.39,w*2+.53,ivory,WASH);
    k.box(x,y+5.09,z,.31,3.4,.32,wood);
    k.lathe(x,z,[[1.31,y+1.53],[1.33,y+1.75],[1.04,y+2.04],[.82,y+3.32],
      [.54,y+3.67],[0,y+3.74]],14,brass,METAL);
    k.ball(x,y+1.52,z,.25,8,4,iron,METAL,1.48);
  }
  k.lathe(x,z,[[3.22,36],[3.22,36.54],[2.59,37.04],[2.12,39.49],
    [.7,42.04],[.36,43.68],[0,43.68]],8,verdigris,METAL,PI/8);
  for (let i = 0; i < 8; i++) {
    const a = PI/8+i*PI/4;
    const p = (r: number, h: number): Point => [x+r*cos(a),h,z+r*sin(a)];
    k.pipe([p(3.23,36.49),p(2.61,37.05),p(2.13,39.49),p(.72,42.04),p(.38,43.68)],.1,.045,5,brass,WASH);
  }
  k.ball(x,43.77,z,.43,8,4,brass,WASH);
  cross(k,x,44,z);
}

function church(T: Three) {
  const k = new Model();
  k.box(0,.31,0,23.3,.62,44.4,sand,STONE);
  k.box(0,6.05,0,22.44,11,44,brick,BRICK);
  k.box(0,15.12,0,12.5,8.2,44,russet,BRICK);
  k.lathe(0,-20,[[6.23,0],[6.23,14.5],[0,14.5]],20,brick,BRICK);
  k.lathe(0,-20,[[6.56,14.38],[6.56,14.82],[0,14.82]],20,cantera,WASH);
  k.lathe(0,-20,[[6.46,14.82],[.08,19.2],[0,19.2]],20,slate);
  for (const y of [1.13,4.15,12.54]) {
    k.lathe(0,-20,[[6.2,y],[6.46,y],[6.46,y+.27],[6.2,y+.27]],20,cantera,WASH);
  }
  // The apse windows lie on chords of the twenty-sided sanctuary.
  for (let i = 0; i < 8; i++) {
    const a = PI+(i-3.5)*PI/10, r = 6.23*cos(PI/20);
    const w = k.wall(r*sin(a),-20+r*cos(a),a);
    w.sash(0,7.96,1.23,5.92,LIT);
    w.arch(0,10.92,.615,.22,.23,cantera,glass,LIT);
    for (const s of sides) w.box(s*.725,7.96,.08,.21,5.96,.34,cantera,WASH);
  }
  // Gabled nave, lower aisles and regularly spaced buttresses.
  for (const s of sides) {
    k.face(slate,0,[s*6.72,19.1,s*22.5],[s*6.72,19.1,-s*22.5],
      [0,24.6,-s*22.5],[0,24.6,s*22.5]);
    k.face(brick,BRICK,[-6.64*s,19.1,22*s],[6.64*s,19.1,22*s],[0,24.6,22*s]);
    k.face(slate,0,[11.65*s,11.51,22*s],[11.65*s,11.51,-22*s],
      [6.19*s,14.53,-22*s],[6.19*s,14.53,22*s]);
    const rear = k.wall(s*8.75,-22,PI);
    k.face(brick,BRICK,[11.64*s,11.51,-22],[6.21*s,s>0 ? 11.51 : 14.52,-22],
      [6.21*s,s>0 ? 14.52 : 11.51,-22]);
    rear.sash(0,5.74,2.48,5.74,LIT);
    rear.arch(0,8.61,1.24,.36,.25,cantera,glass,LIT);
    for (const t of sides) rear.box(t*1.42,5.74,.13,.35,5.74,.3,cantera,WASH);
    rear.box(0,2.76,.17,3.55,.24,.46,cantera,WASH);
    k.box(s*11.24,11.39,0,.82,.41,44.58,cantera,WASH);
    k.box(s*6.33,19,0,.69,.46,44.63,cantera,WASH);
    for (let i = 0; i <= 7; i++) {
      const z = -21+i*5.47;
      k.box(11.46*s,5.61,z,1.26,10.95,1.16,cantera,STONE);
      k.box(11.62*s,1.49,z,1.43,2.52,1.52,sand,STONE);
      k.box(11.46*s,10.83,z,1.46,.34,1.45,ivory,WASH);
      if (i === 7) break;
      for (const upper of [false,true]) {
        const wall = k.wall(s*(upper ? 6.25 : 11.22),z+2.73,s*PI/2);
        const y = upper ? 17.35 : 8.4, h = upper ? 2.39 : 5.22, r = upper ? .93 : 1.24;
        wall.arch(0,y,r,.27,.22,cantera,glass,LIT);
        wall.sash(0,y-h/2,r*2,h,LIT);
        wall.box(0,y-h,.1,r*2+.61,.21,.42,sand,WASH);
        for (const t of sides) wall.box(t*(r+.12),y-h/2,.1,.24,h,.24,cantera);
      }
    }
    const x = s*8.92;
    k.box(x,11.2,19.2,6.6,21.6,6.62,brick,BRICK);
    for (const y of [1,9.75,17.93,21.87]) k.box(x,y,19.2,7.07,.49,7.11,cantera,WASH);
    for (const t of sides) k.box(x+2.93*t,11.1,22.62,.62,21.36,.58,cantera,STONE);
    const wall = k.wall(x,22.51);
    for (const y of [6.54,15.14]) {
      wall.sash(0,y-2.09,2.65,4.18,LIT);
      wall.arch(0,y,1.325,.4,.39,cantera,glass,LIT);
      for (const t of sides) wall.box(t*1.5,y-2.09,.18,.35,4.21,.43,cantera,WASH);
    }
    for (let i = -2; i <= 2; i++) wall.box(i,20,.11,.48,1.93,.24,cantera,WASH);
    k.pipe([[s*6.95,19.09,22.54],[0,24.8,22.54]],.31,.31,7,cantera,WASH);
  }
  k.lathe(-8.92,19.2,[[3.97,22.1],[3.97,22.62],[.48,26.12],[0,26.44]],8,slate,0,PI/8);
  cross(k,-8.92,26.37,19.2);
  belfry(k,8.92,19.2);
  cross(k,0,24.67,22.45);
  roseWindow(k,14.5,22.08);
  const front = k.wall(0,22);
  // A stepped arcade follows the rake above the rose.
  for (let i = -4; i <= 4; i++) {
    const u = i*1.09, h = 3.47-.63*Math.abs(i);
    front.panel(u,19.19+h/2,.04,.64,h,wood);
    front.arch(u,19.19+h,.32,.14,.21,sand,wood,0);
    front.box(u-.45,19.16+h/2,.12,.16,h,.24,cantera,WASH);
  }
  front.box(0,19.04,.15,11.22,.29,.4,cantera,WASH);
  front.box(0,9.75,.2,11.35,.46,.51,cantera,WASH);
  for (let i = -8; i <= 8; i++) front.box(i*.64,9.44,.24,.27,.31,.44,ivory,WASH);
  front.panel(0,2.91,.055,4.92,4.44,wood);
  front.arch(0,5.13,2.46,.47,.6,ivory,0xb86b32,JEWEL);
  for (let i = 0; i < 3; i++) {
    const r = 2.93+.49*i, d = .8+.32*i;
    front.arch(0,5.13,r,.49,d,i%2 ? sand : cantera);
    for (const s of sides) {
      const x = (r+.24)*s;
      k.lathe(x,22+d-.22,[[.35,.68],[.35,1.22],[.24,1.4],[.24,4.66],
        [.35,4.84],[.35,5.14]],10,i%2 ? sand : ivory,WASH);
    }
  }
  for (let i = 0; i < 4; i++) k.box(0,.1+.18*i,23.55,11-i*.51,.2,4.8-i*.98,sand,STONE);
  for (const s of sides) {
    for (const h of [1.92,3.89]) front.panel(s*1.22,h,.089,1.87,1.57,0x895239);
    front.box(s*.23,2.68,.14,.12,.56,.14,brass,METAL);
    front.box(s*4.96,4.43,.37,.48,1.19,.48,opal,LAMP);
  }
  // Ribbed cupola over the crossing.
  k.lathe(0,-10,[[5.85,19.34],[5.85,24.96],[6.06,25.19],[6.06,25.66]],16,cantera,STONE);
  k.lathe(0,-10,[[5.92,25.66],[5.28,28.25],[3.46,30.38],[1.43,31.35],[0,31.35]],16,verdigris,METAL);
  for (let i = 0; i < 16; i++) {
    const a = tau*i/16;
    const p = (r: number,h: number): Point => [r*sin(a),h,-10+r*cos(a)];
    k.pipe([p(5.93,25.66),p(5.3,28.25),p(3.47,30.38),p(1.44,31.35)],.09,.07,5,brass,WASH);
  }
  k.lathe(0,-10,[[1.34,31.3],[1.34,33.12],[0,33.12]],8,opal,LIT);
  k.lathe(0,-10,[[1.62,33.1],[.15,34.52],[0,34.52]],8,slate);
  cross(k,0,34.46,-10);
  return finish(T,k,churchName);
}

function market(T: Three) {
  const k = new Model(), jade = 0x147e79, porcelain = 0xe5dfc6, steel = 0x61777a;
  const colors = [0xf4543d,0xffbb27,0x56dac4,0xff7738,0xffda55];
  k.box(0,.11,1.3,66.1,.22,46.6,0xbaaa92,STONE);
  k.box(0,3.43,-4.6,64.8,6.5,34.8,porcelain,TILE);
  k.box(0,6.62,-4.6,65.56,.43,35.63,jade,TILE);

  // Three thin barrel shells, glazed end panels, radial steel mullions
  // and external ribs. Each strip follows the same half ellipse.
  for (let bay = -1; bay <= 1; bay++) {
    const x = bay*21.6;
    const curve = (i: number, z: number, lift = 0): Point =>
      [x-10.8*cos(PI*i/20),6.83+4.61*sin(PI*i/20)+lift,z];
    for (let i = 0; i < 20; i++) {
      const roof = i >= 8 && i < 12;
      k.face(roof ? 0x779699 : 0xced0be,roof ? DARK : 0,
        curve(i,13),curve(i+1,13),curve(i+1,-22.2),curve(i,-22.2));
      for (const z of [-22.2,13]) {
        const a = curve(i,z), b = curve(i+1,z), center: Point = [x,6.83,z];
        k.face(i%3 ? glass : 0x5d787d,i%3 ? LIT : DARK,center,z>0 ? b : a,z>0 ? a : b);
        if (i%2) k.pipe([center,a],.081,.069,4,steel,METAL);
      }
      for (let j = 0; j <= 6; j++) {
        const z = 13-j*35.2/6;
        k.face(steel,METAL,curve(i,z+.12,.1),curve(i+1,z+.12,.1),
          curve(i+1,z-.12,.1),curve(i,z-.12,.1));
        for (const s of sides) {
          const u = z+.12*s, a = s > 0 ? i : i+1, b = s > 0 ? i+1 : i;
          k.face(jade,TILE,curve(a,u,-.14),curve(b,u,-.14),curve(b,u,.1),curve(a,u,.1));
        }
      }
    }
  }

  for (const s of sides) {
    k.box(s*24.75,3.16,16.35,15.3,5.96,7.5,jade,TILE);
    k.box(s*24.75,6.21,16.32,15.88,.39,8.42,porcelain,TILE);
    const wall = k.wall(s*32.4,0,s*PI/2);
    for (let i = 0; i < 10; i++) {
      const z = i*4.15-18.83;
      wall.sash(z,4.5,3.89,2.04,i%3 ? LIT : DARK);
      wall.box(z,1.28,.063,4.16,2.09,.14,jade,TILE);
      wall.box(z+1.99,3.2,.16,.3,6.08,.36,porcelain,TILE);
    }
    const shop = k.wall(s*24.75,20.1);
    for (let i = -2; i <= 2; i++) {
      shop.sash(i*2.78,2.46,2.56,3.69,LIT);
      shop.box(i*2.78,4.82,.14,2.76,.64,.32,colors[i+2],TILE);
    }
    shop.box(0,4.35,1.08,15.72,.22,2.42,porcelain,WASH);
    for (let i = 0; i < 17; i++) {
      shop.box((i-8)*.91,4.17,2.23,.91,.34,.16,i%2 ? ivory : 0xde5335,WASH);
    }
    k.box(s*16.68,3.53,16.65,.87,6.66,7.73,porcelain,TILE);
    k.box(s*16.68,3.56,20.56,.83,6.72,.24,0xe65338,TILE);
  }
  const rear = k.wall(0,-22,PI);
  for (let i = -7; i <= 7; i++) {
    rear.sash(i*4.24,4.87,3.96,1.81,i%2 ? DARK : LIT);
    rear.box(i*4.24,1.98,.1,3.95,3.46,.22,i%3 ? jade : steel,TILE);
  }
  // Recessed doors behind the public arcade. Suspended lamps and striped
  // awnings pick out the produce stands on either side of the central aisle.
  const lobby = k.wall(0,12.8);
  for (let i = -5; i <= 5; i++) {
    lobby.sash(2.95*i,2.66,2.88,4.78,LIT);
    lobby.box(2.95*i,5.71,.11,2.89,1.05,.24,jade,TILE);
  }
  k.box(0,4.91,17.84,34.6,.38,10.15,porcelain,WASH);
  k.box(0,4.59,22.84,34.66,.29,.31,0xde4937,JEWEL);
  for (let i = -5; i <= 5; i++) {
    k.box(i*3.02,4.66,17.85,.17,.13,8.68,opal,LAMP);
    if (i%2) k.box(i*3.02,2.49,20.43,.33,4.55,.45,steel,METAL);
  }
  for (const s of sides) for (let stall = 0; stall < 3; stall++) {
    const x = s*(5.24+4.19*stall), z = 18.52;
    k.box(x,.74,z,3.89,1.04,1.58,wood);
    k.box(x,1.33,z,4.06,.17,1.84,ivory,WASH);
    k.box(x,.87,z+.81,3.47,.51,.11,colors[stall],WASH);
    for (const t of sides) k.box(x+1.88*t,2.25,z-.61,.089,2.04,.09,steel,METAL);
    for (let i = -4; i <= 4; i++) {
      const color = i%2 ? ivory : colors[stall];
      k.box(x+i*.45,3.2,z,.45,.11,2.47,color,WASH,0,.21);
      k.box(x+i*.45,2.82,z+1.21,.45,.28,.09,color,WASH);
    }
    k.ball(x,2.76,z,.19,6,4,opal,LAMP);
    for (let i = -3; i <= 3; i++) {
      const fruit = [0xe55528,0x90bd42,0xffb023,0xb13837][(i+3+stall)%4];
      for (const t of sides) k.ball(x+i*.49,1.61,z+t*.33,.25,6,3,fruit,WASH);
    }
  }
  // The upper frieze is set back from the leading edge of the canopy.
  k.box(0,6.93,20.09,32.68,3.76,.78,0x174f53,TILE);
  k.box(0,8.85,20.09,33.12,.22,1.04,porcelain,WASH);
  sign(k,"MERCADO SAN JUAN",7.49,20.51,.293,colors);
  sign(k,"PUGIBET",5.88,20.52,.151,[ivory]);
  for (const s of sides) {
    k.box(9.67*s,5.89,20.54,9.54,.13,.12,opal,LAMP);
    k.disc(15.33*s,7.45,20.52,.64,16,0xf65a38,JEWEL);
    k.disc(15.33*s,7.45,20.55,.36,12,opal,LAMP);
  }
  return finish(T,k,marketName);
}

// The loader keeps each baked field and projects the supplied coordinates
// only when the corresponding catalog entry is absent.
export const landmarks = [
  { id: "ermita_tacubaya", replaces: "edificio_ermita", name: ermitaName, district: "Tacubaya",
    lat: 19.4036, lon: -99.1856, heading: -195.6*PI/180, radius: 40, build: ermita },
  { id: "centro_cultural_casa_lamm", replaces: "casa_lamm_roma", name: lammName, district: "Roma Norte",
    lat: 19.4193, lon: -99.1604, radius: 23, build: lamm },
  { id: "sagrada_familia_roma", replaces: "parroquia_sagrada_familia", name: churchName, district: "Roma Norte",
    lat: 19.4184, lon: -99.1618, heading: -256.5*PI/180, radius: 29, build: church },
  { id: "mercado_san_juan_pugibet", replaces: "mercado_san_juan", name: marketName, district: "Centro Histórico",
    lat: 19.4307, lon: -99.1434, radius: 42, build: market },
] satisfies V2LandmarkPack;

export default landmarks;
