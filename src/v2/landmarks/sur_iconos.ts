import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";

type Three = typeof import("three");
type Point = [number, number, number];
const { sin, cos, PI } = Math;
const TAU = 2 * PI;
const FLOOD = 1, BULB = 2, TURF = 3, SEATS = 4, GLASS = 5, WATER = 6, PAINT = 7, STONE = 8;
const white = 0xfff9dc, gold = 0xffc525, ink = 0x242246, timber = 0x704327;

export class Model extends Kit {
  face(color: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(x,y,z), base = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(x*scale, y*scale, z*scale);
      this.tone.push(color >> 16, (color >> 8) & 255, color & 255, surface);
    }
    this.idx.push(base, base+1, base+2);
    if (d) this.idx.push(base, base+2, base+3);
  }
}

// The separate visit uses the same ripples and reflections under the lights.
export const landingWater = /* glsl */ `
          rough = .23;
          float wave = sin(p.y * 7. + sin(p.x * 1.8 + uTime) + uTime * 1.3)
                     + sin(p.y * 12. - p.x * .9 - uTime * 1.6);
          float crest = smoothstep(1.23, 2., wave);
          paint = paint * (.92 + .14 * wave) + vec3(.11,.21,.19) * crest;
          // Broken reflections under the four strings along the berths.
          float dx = abs(mod(p.x + .21 * wave, 10.) - 5.);
          float pool = exp(-1.65 * dx - .28 * max(0., abs(p.y + 3.) - 5.));
          glow = paint * .18 + vec3(1.,.46,.09) * pool * (.07 + .82 * crest);`;

function assemble(THREE: Three, name: string, k: Model, yaw: number) {
  const material = dress(new THREE.MeshStandardMaterial(), "sur-iconos", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vLocal = position;
        vSurface = floor(tone.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal;
      flat varying float vSurface;`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .84;
        vec2 p = vLocal.xz;
        if (vSurface == ${FLOOD}.) {
          glow = paint * 7.;
        } else if (vSurface == ${BULB}.) {
          glow = vec3(5., 2.25, .55);
        } else if (vSurface == ${TURF}.) {
          glow = paint * (1.05 + .35 * dot(p, p) / 4000.);
        } else if (vSurface == ${SEATS}.) {
          float row = vLocal.y * 2.;
          float fade = smoothstep(.18, .88, fwidth(row));
          paint *= mix(.86 + .14 * cos(row * 6.283185), .86, fade);
          glow = paint * .62;
        } else if (vSurface == ${GLASS}.) {
          rough = .21;
          glow = vec3(.86,.46,.15) * (.42 + .26 * cos(p.x * 1.9 + p.y * 1.5));
        } else if (vSurface == ${STONE}.) {
          glow = paint * vec3(.36,.28,.18) * exp(-.041 * vLocal.y);
        } else if (vSurface == ${PAINT}.) {
          glow = paint * vec3(.69,.49,.28);
          rough = .46;
        } else if (vSurface == ${WATER}.) {
          ${landingWater}
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new THREE.Group(), mesh = new THREE.Mesh(k.geometry(), material);
  group.name = name;
  mesh.rotation.y = yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

// Brush strokes on a 4 by 6 grid. Each pair of digits is one (x,y) point.
const strokes: Record<string, string> = {
  A: "002640 1333", C: "4536160501103041", D: "00062645412000",
  E: "46060040 0333", F: "000646 0333", H: "0006 4046 0343",
  I: "0646 2620 0040", L: "060040", M: "0006234640", O: "103041453616050110",
  Ó: "103041453616050110 1738", P: "00063645433303", R: "00063645433303 2340",
  T: "0646 2620", U: "060110304146", X: "0640 0046", Z: "06460040",
};

function lettering(k: Model, word: string, width: number, color: number, at: (x: number, y: number) => Point) {
  const unit = width / (word.length * 6 - 2);
  for (let i = 0; i < word.length; i++) {
    const origin = -width/2 + 6*i*unit;
    for (const path of strokes[word[i]].split(" ")) for (let j = 2; j < path.length; j += 2) {
      const x = +path[j-2], y = +path[j-1], dx = +path[j]-x, dy = +path[j+1]-y;
      const r = .51 / Math.hypot(dx,dy);
      const point = (t: number, s: number) => at(origin + (x + dx*t - dy*s)*unit, (y + dy*t + dx*s)*unit);
      k.face(color, PAINT, point(-r,-r), point(1+r,-r), point(1+r,r), point(-r,r));
    }
  }
}

function football(k: Model) {
  const y = .44;
  for (let i = 0; i < 14; i++) {
    const z = i*7.5 - 52.5;
    k.face(i % 2 ? 0x46ac45 : 0x32953f, TURF, [-34,y,z], [-34,y,z+7.5], [34,y,z+7.5], [34,y,z]);
  }
  function line(x: number, z: number, w: number, h: number) {
    k.face(0xffffff, TURF, [x-w/2,.47,z+h/2], [x+w/2,.47,z+h/2], [x+w/2,.47,z-h/2], [x-w/2,.47,z-h/2]);
  }
  function arc(z: number, start: number, sweep: number, count: number) {
    const p = (i: number, r: number): Point => [r*sin(start+sweep*i/count), .48, z+r*cos(start+sweep*i/count)];
    for (let i = 0; i < count; i++) k.face(0xffffff, TURF, p(i,9.27),p(i+1,9.27),p(i+1,9.03),p(i,9.03));
  }
  line(0,0,68,.24);
  k.lathe(0,0,[[.28,.48],[0,.48]],12,0xffffff,TURF);
  arc(0,0,TAU,40);
  for (const s of [-1,1]) {
    line(s*34,0,.24,105);
    line(0,s*52.5,68,.24);
    const angle = Math.acos(5.5/9.15);
    arc(s*41.5, (s === 1 ? PI : 0)-angle, 2*angle, 14);
    line(0,s*41.5,.43,.43);
    for (const [w,d] of [[40.32,16.5],[18.32,5.5]]) {
      line(0,s*(52.5-d),w,.24);
      for (const end of [-1,1]) line(end*w/2,s*(52.5-d/2),.24,d);
    }
    for (const end of [-1,1]) {
      const x = end*3.66;
      k.box(x,1.68,52.5*s,.17,2.48,.17,white,TURF);
      k.pipe([[x,2.9,52.5*s],[x,2.62,53.4*s],[x,.44,54.55*s]],.06,.06,4,white,TURF);
    }
    k.box(0,2.9,52.5*s,7.5,.17,.17,white,TURF);
    for (let i = 0; i <= 12; i++) {
      const x = (i-6)*.61;
      k.pipe([[x,.44,54.55*s],[x,2.62,53.4*s]],.022,.022,3,white,TURF);
    }
    for (let i = 0; i <= 5; i++) {
      const z = s*(54.55-i*.23);
      k.box(0,.44+i*.436,z,7.32,.034,.034,white,TURF);
    }
  }
}

// Concentric rounded rectangles. Each quadrant runs through a corner and then
// a straight, so the upper decks keep their long touchline galleries.
function rim(i: number, r: number, y: number, offset = 0): Point {
  const q = Math.floor(i/20), j = i % 20, a = (q + Math.min(j/12,1))*PI/2;
  const x = q < 2 ? 22 : -22, z = q === 0 || q === 3 ? 38 : -38;
  const t = Math.max(0,j-12)/8;
  return [x * (q%2 ? 1-2*t : 1) + r*sin(a) + offset*cos(a), y,
          z * (q%2 ? 1 : 1-2*t) + r*cos(a) - offset*sin(a)];
}

function azteca(THREE: Three) {
  const k = new Model();
  const cement = 0xb1ada3, pale = 0xd3cfc1, steel = 0x60696f, dark = 0x323e49;
  football(k);
  for (let i = 0; i < 80; i++) {
    const next = (i+1)%80;
    const a = (r: number, y: number) => rim(i,r,y);
    const b = (r: number, y: number) => rim(next,r,y);
    // Follow the section up the exterior, or down towards the field.
    function band(r: number, y: number, R: number, Y: number, color: number, surface = STONE) {
      k.face(color,surface,a(r,y),b(r,y),b(R,Y),a(R,Y));
    }
    k.face(0x236e3f,TURF,[0,.37,0],a(25,.37),b(25,.37));
    band(25,2.4,25,.37,[0x143b77,0xd92736,0xf1e7d1,0x18885b][i%4],PAINT);
    // Three banks, with dark recessed boxes and light balcony edges.
    function tier(r: number, y: number, run: number, rise: number, rows: number, color: number) {
      for (let row = 0; row < rows; row++) {
        const lo = r+run*row, h = y+rise*row;
        band(lo+run,h+rise,lo+run,h+rise-.55,steel);
        band(lo+run,h+rise-.55,lo,h,color,SEATS);
      }
      if (i%3 === 0) {
        const R = r+run*rows, H = y+rise*rows;
        k.face(pale,STONE,rim(i,R,H+.06,-.8),rim(i,R,H+.06,.8),rim(i,r,y+.06,.8),rim(i,r,y+.06,-.8));
      }
    }
    tier(25,2.4,5.75,3,4, i%5 === 1 ? 0x5782a3 : 0x39678e);
    band(51,17.4,48,14.4,0x27394a,GLASS);
    band(52,18,51,17.4,white);
    tier(52,18,4.5,2.5,3,0xb73a3b);
    band(68,28.5,65.5,25.5,dark,GLASS);
    band(69,29,68,28.5,white);
    tier(69,29,4,2.5,6,i%4 < 2 ? 0x335883 : 0x456f98);
    band(95,44,93,44,pale);
    band(95,48,95,44,dark);
    // Recessed gates and projecting walkways behind the splayed ribs.
    band(82,.14,68,.14,0xa49b90);
    band(82,0,82,.14,cement);
    band(68,0,68,7,dark);
    for (const t of [.25,.5,.75]) {
      const p = a(68.2,.14), q = b(68.2,.14);
      const post = (u: number, y: number): Point => [p[0]+u*(q[0]-p[0]),y,p[2]+u*(q[2]-p[2])];
      k.face(cement,STONE,post(t-.014,.14),post(t+.014,.14),post(t+.014,3.93),post(t-.014,3.93));
    }
    band(68.1,5.8,68.1,6.3,0xffdc96,GLASS);
    band(68.1,3.9,68.1,5.8,[0x186c59,0xe0dbbb,0xab2f34][Math.floor(i/3)%3],PAINT);
    band(68,7,75,8,cement);
    band(75,8,75,9.5,pale);
    band(75,9.5,74,9.5,cement);
    band(74,9.5,78,18,0x47545a);
    band(78,18,84,19,cement);
    band(84,19,84,20.6,pale);
    band(84,20.6,80,20.6,cement);
    band(80,20.6,86,31,dark,GLASS);
    band(86,31,91,32,cement);
    band(91,32,91,34,pale);
    band(91,34,88,34,cement);
    band(88,34,95,44,0x4b5157);
    band(95,44,95,48,cement);
    const rib = (r: number, y: number, w: number) => rim(i,r,y,w);
    for (const s of [-1,1]) {
      const A = rib(67,0,s*.82), B = rib(72,0,s*.82), C = rib(100,48,s*1.35), D = rib(93,48,s*1.35);
      if (s < 0) k.face(cement,STONE,A,B,C,D);
      else k.face(cement,STONE,B,A,D,C);
    }
    k.face(pale,STONE,rib(72,0,-.82),rib(72,0,.82),rib(100,48,1.35),rib(100,48,-1.35));
    // Folded roof, exposed radial ties and banks of lamps under the lip.
    band(65,48,101,48,steel);
    band(101,48,101,50,pale);
    band(101,50,64,52,i%2 ? 0xe4e3d7 : 0xc9cfcc);
    band(64,52,64,49,dark);
    band(64,49,65,48,steel);
    k.pipe([a(99,50),a(91,54),a(64,52)],.39,.21,4,steel);
    k.pipe([a(95,44),a(65,48)],.69,.22,4,cement);
    k.pipe([a(91,54),a(91,50)],.21,.21,4,steel);
    if (i%2 === 0) {
      // The bottom of each lamp is recessed, tipping the lens down.
      const top = a(62.8,51.6), end = b(62.8,51.6);
      const bottom = a(63.9,49.2), corner = b(63.9,49.2);
      k.face(steel,STONE,a(64,51.6),b(64,51.6),end,top);
      k.face(steel,STONE,top,end,corner,bottom);
      const lens = (t: number, upper: boolean): Point => {
        const radius = upper ? 62.8 : 63.76, h = upper ? 51.4 : 49.35;
        const p = a(radius,h), q = b(radius,h);
        return [p[0]+(q[0]-p[0])*t, h, p[2]+(q[2]-p[2])*t];
      };
      for (let j = 0; j < 4; j++) {
        const l = j/4+.018, r = l+.214;
        k.face(0xe3f5ff,FLOOD,lens(l,true),lens(r,true),lens(r,false),lens(l,false));
      }
    }
  }
  // Suspended displays above the goal lines.
  for (const side of [-1,1]) {
    for (const x of [-9,9]) k.box(x,47,side*103,.5,6,.5,steel);
    k.box(0,41.5,side*103,24,9,1.2,dark);
    k.box(0,41.5,side*102.3,23,8,.25,0x172941,PAINT);
    lettering(k,"AZTECA",19,white,(x,y) => [-side*x,39.8+y,side*102.1]);
    for (const s of [-1,0,1]) k.box(7*s,38.35,side*102.1,7,.55,.1,[0x15985f,white,0xdd2637][s+1],PAINT);
  }
  // South entrance canopy and illuminated channel letters.
  k.box(0,7.8,115,42,1.1,12,0x973330,STONE);
  k.box(0,10.25,120.3,40,6.3,1.8,dark);
  lettering(k,"AZTECA",26,white,(x,y) => [x,7.96+y,121.3]);
  for (const x of [-18,-8,8,18]) k.box(x,3.7,118,1.35,7.4,1.35,cement,STONE);
  return assemble(THREE,"Estadio Azteca",k,-.14);
}

type Livery = [name: string, hull: number, trim: number, flower: number];
const fleet: Livery[] = [
  ["LUPITA",  0xd62840, 0x008b77, 0xff8327],
  ["XÓCHITL", 0x027b9e, 0xd91866, 0xffd034],
  ["CDMX",    0xd31579, 0x7132ac, 0x20d5c1],
  ["FRIDA",   0x174eb7, 0xf04726, 0xff57a1],
  ["REFORMA", 0x00865b, 0xe43135, 0xff9834],
  ["AZTECA",  0xf05515, 0x136390, 0xe60d60],
];

function portada(k: Model, [name, hull, trim, flower]: Livery) {
  const z = 3.3, bow = (x: number) => .58 * (1 - (x/1.5)**2);
  // Crown of the arch, with painted fillets above and below the name.
  const at = (x: number, y: number, d = 0): Point => [x, y + bow(x), z+d];
  for (let i = 0; i < 16; i++) {
    const x = (i-8)*3/16, u = x+3/16;
    const panel = (lo: number, hi: number, color: number) =>
      k.face(color,PAINT,at(x,lo),at(u,lo),at(u,hi),at(x,hi));
    panel(2.15,2.24,gold);
    panel(2.24,3.04,white);
    panel(3.04,3.12,gold);
    panel(3.12,3.38,trim);
    k.face(hull,PAINT,at(x,3.38),at(u,3.38),at(u,3.38,-.16),at(x,3.38,-.16));
    k.face(hull,PAINT,at(u,2.15,-.16),at(x,2.15,-.16),at(x,3.38,-.16),at(u,3.38,-.16));
    k.face(gold,PAINT,at(x,2.15,-.16),at(u,2.15,-.16),at(u,2.15),at(x,2.15));
  }
  const width = name.length === 4 ? 2.1 : 2.5;
  lettering(k,name,width,ink,(x,y) => at(x,2.64 + y - 3*width/(6*name.length-2),.024));

  function blossom(x: number, y: number, radius: number, color: number) {
    const petal = (a: number, r: number): Point => [x+radius*r*sin(a), y+radius*r*cos(a), z+.044];
    for (let i = 0; i < 7; i++) {
      const a = i * TAU/7;
      k.face(color,PAINT,petal(a,.1),petal(a+.42,.57),petal(a,1),petal(a-.42,.57));
    }
    k.disc(x,y,z+.057,radius*.32,8,color === gold ? hull : gold,PAINT);
  }
  for (let i = -4; i <= 4; i++) {
    const x = i*.33;
    blossom(x,3.27+bow(x),i === 0 ? .25 : .18,[flower,white,gold][Math.abs(i)%3]);
  }
  for (const side of [-1,1]) {
    const x = side*1.29;
    k.box(x,1.52,z-.08,.38,1.94,.16,trim,PAINT);
    k.box(x+side*.18,1.45,z-.07,.06,1.8,.18,gold,PAINT);
    k.box(side*1.49,2.77,z-.08,.04,1.23,.16,hull,PAINT);
    for (let i = 0; i < 3; i++) {
      const y = .96 + .48*i;
      blossom(x,y,.185,[gold,flower,white][i]);
      for (const s of [-1,1]) {
        k.face(0x8ddb41,PAINT,[x,y+.24-s*.08,z+.03],[x+s*.14,y+.26,z+.03],[x,y+.24+s*.08,z+.03]);
      }
    }
  }
}

function trajinera(k: Model, colors: Livery, cx: number, cz: number, yaw: number) {
  const start = k.pos.length, [,hull,trim] = colors;
  // Flat-bottomed scow. Narrow both ends and turn up the boards at the bow.
  const sections = [[-5.65,.88,.79],[-4.35,1.3,.64],[-3.4,1.37,.62],[3.5,1.37,.62],[4.7,1.23,.72],[5.7,.82,.89]];
  const edge = (i: number, s: number, t: number): Point => {
    const [z,w,h] = sections[i];
    return [s*(w-.18*(1-t)), .04+(h-.04)*t, z*(.93+.07*t)];
  };
  for (let i = 0; i < sections.length-1; i++) {
    const j = i+1;
    k.face(i%2 ? 0xca873c : 0xe7a653,PAINT,edge(i,-1,1),edge(j,-1,1),edge(j,1,1),edge(i,1,1));
    for (const s of [-1,1]) {
      const l = s > 0 ? j : i, r = s > 0 ? i : j;
      const plank = (lo: number, hi: number, color: number) =>
        k.face(color,PAINT,edge(l,s,lo),edge(r,s,lo),edge(r,s,hi),edge(l,s,hi));
      plank(0,.64,hull);
      plank(.64,.82,gold);
      plank(.82,1,trim);
      k.pipe([edge(i,s,1),edge(j,s,1)],.077,.077,5,hull,PAINT);
    }
  }
  for (const s of [-1,1]) {
    const end = s > 0 ? sections.length-1 : 0;
    k.face(trim,PAINT,edge(end,-s,0),edge(end,s,0),edge(end,s,1),edge(end,-s,1));
    k.pipe([edge(end,-s,1),edge(end,s,1)],.08,.08,5,gold,PAINT);
    // Benches, uprights and the two slopes of the painted canopy.
    k.box(s*.87,.99,-.18,.39,.13,5.51,trim,PAINT);
    k.box(s*1.08,1.23,-.18,.08,.4,5.51,hull,PAINT);
    for (const z of [-3.24,-.2,2.87]) {
      k.box(s*1.23,1.59,z,.095,2,.095,gold,PAINT);
      k.box(s*.86,.8,z,.16,.4,.16,hull,PAINT);
    }
    k.box(s*1.36,2.5,-.17,.14,.19,6.67,hull,PAINT);
    for (let i = 0; i < 12; i++) {
      const z = -3.5+i*.55, u = z+.55;
      const a: Point = [0,2.88,z], b: Point = [s*1.48,2.6,z];
      const c: Point = [s*1.48,2.6,u], d: Point = [0,2.88,u];
      const stripe = i%6 === 0 || i%6 === 5 ? gold : i%3 === 1 ? trim : hull;
      const roof: [Point,Point,Point,Point] = s > 0 ? [d,c,b,a] : [a,b,c,d];
      k.face(stripe,PAINT,...roof);
      k.face(0x8c482e,0,roof[3],roof[2],roof[1],roof[0]);
      const tip: Point = [s*1.48,2.3,z+.275];
      k.face(i%2 ? gold : white,PAINT,s > 0 ? c : b,tip,s > 0 ? b : c);
    }
  }
  k.box(0,1.32,-.12,.82,.1,5.1,0xffd570,PAINT);
  for (const z of [-2,1.7]) k.box(0,.96,z,.23,.71,.23,timber);
  k.pipe([[-1.04,.79,-5.23],[-1.26,1.46,-2.25],[-1.44,2.05,.5]],.043,.036,5,0xb88147);
  // A second, flat nameboard faces passengers approaching from the landing.
  k.box(0,2.55,-3.49,2.83,.69,.1,trim,PAINT);
  k.box(0,2.55,-3.55,2.66,.56,.04,ink,PAINT);
  const width = Math.min(2.26, (colors[0].length*6-2)*.066);
  lettering(k,colors[0],width,white,(x,y) => [-x,2.35+y,-3.59]);
  portada(k,colors);

  // Bake each mooring angle into the shared mesh to keep one draw per site.
  const c = cos(yaw), s = sin(yaw);
  for (let i = start; i < k.pos.length; i += 3) {
    const x = k.pos[i], z = k.pos[i+2], nx = k.nor[i], nz = k.nor[i+2];
    k.pos[i] = cx + x*c + z*s;
    k.pos[i+2] = cz + z*c - x*s;
    k.nor[i] = nx*c + nz*s;
    k.nor[i+2] = nz*c - nx*s;
  }
}

function ahuejote(k: Model, x: number, z: number, seed: number) {
  const height = 12 + 2.6*sin(seed*3.7), bend = .6*cos(seed*2.1);
  k.pipe([[x,.2,z],[x+bend*.4,height*.31,z],[x+bend,height*.86,z]],.34,.07,6,0x5b4932);
  // Several narrow upright sprays give each willow a broken, feathery outline.
  for (let j = 0; j < 5; j++) {
    const angle = j*TAU/4 + seed, dx = j ? sin(angle) : 0, dz = j ? cos(angle) : 0;
    const top = height * (j ? .74+.13*sin(seed+j*4) : 1);
    const r = j ? .79 : 1.18;
    const base: Point = [x+bend*.3+dx*.28,height*.22,z+dz*.28];
    const tip: Point = [x+bend+dx*1.48,top,z+dz*1.48];
    const shoulder = (a: number): Point => [x+bend*.6+dx+sin(a)*r,top*.64,z+dz+cos(a)*r];
    for (let i = 0; i < 6; i++) {
      const a = shoulder(i*TAU/6), b = shoulder((i+1)*TAU/6);
      k.face(0x254f36,0,base,b,a);
      k.face([0x3f753c,0x578843,0x658f44,0x44753b][(seed+j+i)%4],0,a,b,tip);
    }
  }
}

function stringLights(k: Model, x: number, z: number, dx: number, dz: number) {
  const points: Point[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i/10, p: Point = [x+dx*t,5.56-3.4*t*(1-t),z+dz*t];
    points.push(p);
    if (i > 0 && i < 10) k.ball(p[0],p[1]-.12,p[2],.12,5,3,0xffdb86,BULB,1.32);
  }
  k.pipe(points,.025,.025,3,0x292624);
}

export const landing = { lat: 19.2478, lon: -99.1030, yaw: .12 };

/** Keep the original single-batch landmark unless the visit supplies a moving batch. */
export function drawLanding(k: Model, reforma = k) {
  k.box(0,.08,1.5,52,.16,27,0x247475,WATER);
  k.box(0,.26,-14.5,52,.52,5,0x739449);
  k.box(0,.23,16.5,52,.46,3,0x648b43);
  // Broad landing across the rear bank with four boarding fingers.
  const boards = [0xb47842,0xc08b51,0xa86e42,0xca9053,0xb88153];
  k.box(0,.47,-10.5,38,.36,3.4,timber);
  for (let i = 0; i < 100; i++) {
    const x = -19+i*.38;
    k.face(boards[i%5],PAINT,[x,.66,-8.8],[x+.365,.66,-8.8],[x+.365,.66,-12.2],[x,.66,-12.2]);
  }
  for (let i = 0; i < 4; i++) {
    const x = i*10-15;
    k.box(x,.47,-3.1,1.64,.36,11.4,timber);
    for (let j = 0; j < 30; j++) {
      const z = -8.8 + j*.38;
      k.face(boards[(i+j)%5],PAINT,[x-.82,.66,z],[x-.82,.66,z+.36],[x+.82,.66,z+.36],[x+.82,.66,z]);
    }
    for (const s of [-1,1]) for (const z of [-8.4,-4.9,-1.4,2.1]) {
      k.lathe(x+s*.74,z,[[.13,.1],[.13,1.13],[0,1.13]],6,timber);
      k.lathe(x+s*.74,z,[[.14,.94],[.14,1.06]],6,0xf1cd86);
    }
    for (const z of [-9,2.2]) k.lathe(x,z,[[.115,.64],[.087,5.78],[0,5.78]],6,0x613821);
    stringLights(k,x,-9,0,11.2);
    if (i < 3) stringLights(k,x,-9,10,0);
  }
  fleet.forEach((colors,i) => {
    const yaw = [-.065,.04,.058,-.055,-.028,.061][i];
    trajinera(colors[0] === "REFORMA" ? reforma : k,colors,(i-2.5)*5,-2.3+.52*sin(i*2.17),yaw);
  });

  for (let i = 0; i < 10; i++) ahuejote(k,-23+5*i,-14.7+sin(i*2),i);
  for (const s of [-1,1]) {
    for (let i = 0; i < 3; i++) ahuejote(k,s*(14+4.7*i),16.4+.5*sin(i),i+13+s);
  }
  // Irregular rafts of lily pads and clumps of reeds at the waterline.
  for (let i = 0; i < 55; i++) {
    const x = 24*sin(i*7.84), z = 14.42 - 1.3*(1+cos(i*2.1));
    const r = .21+.09*sin(i);
    k.lathe(x,z,[[r,.18+.004*(i%5)],[0,.18+.004*(i%5)]],7,i%2 ? 0x71a342 : 0x4b893b);
    if (i%5 === 0) k.ball(x,.26,z,.13,5,3,0xff9ac7,PAINT,.72);
    const base: Point = [x,.2,14.97];
    for (let j = 0; j < 5; j++) {
      const t = i+j*1.25;
      const tip: Point = [x+.44*cos(t),1.1+.38*sin(t*7),14.8+.39*sin(t)];
      const side: Point = [x+.06,.52,14.91];
      k.face(j%2 ? 0x729136 : 0xa5b44f,0,base,side,tip);
      k.face(0x698938,0,base,tip,side);
    }
  }
}

function xochimilco(THREE: Three) {
  const k = new Model();
  drawLanding(k);
  return assemble(THREE,"Embarcadero de Xochimilco & Trajineras",k,landing.yaw);
}

export const landmarks = [
  { id: "estadio_azteca", name: "Estadio Azteca", district: "Santa Úrsula Coapa", lat: 19.3029, lon: -99.1505, radius: 150, build: azteca },
  { id: "embarcadero_xochimilco", name: "Embarcadero de Xochimilco & Trajineras", district: "Xochimilco", lat: landing.lat, lon: landing.lon, radius: 32, build: xochimilco },
];

export default landmarks;
