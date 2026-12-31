import { Color } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";

type Three = typeof import("three");
type Point = [number, number, number];
const { sin, cos, PI } = Math, TAU = PI * 2;
const GLASS = 1, METAL = 2, LIGHT = 3, STONE = 4, BRONZE = 5, SOFFIT = 6;
const FALL = 7, POOL = 8, LAKE = 9, LOBBY = 10, BOAT = 20;
const ivory = 0xeadbc0, sand = 0xc3ad90, iron = 0x293537, amber = 0xffd28a;
const museumName = "Museo Nacional de Antropología", hallName = "Auditorio Nacional";
const lakeName = "Lago de Chapultepec & Casa del Lago";

class Model extends Kit {
  private tint = new Color();

  // Hard edges for folded relief, cut stone, hulls and the curved concrete fascia.
  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
    const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
    const nx = y*w - z*v, ny = z*u - x*w, nz = x*v - y*u;
    const scale = 127 / Math.hypot(nx, ny, nz), first = this.pos.length / 3;
    const { r, g, b: blue } = this.tint.setHex(hex);
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx * scale, ny * scale, nz * scale);
      this.tone.push(255 * Math.sqrt(r), 255 * Math.sqrt(g), 255 * Math.sqrt(blue), kind);
    }
    this.idx.push(first, first + 1, first + 2);
    if (d) this.idx.push(first, first + 2, first + 3);
  }
}

function finish(THREE: Three, name: string, yaw: number, body: Model, water?: Model) {
  const material = dress(new THREE.MeshStandardMaterial(), "chapultepec-cultural", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      uniform float uTime;
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vKind;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vKind = floor(tone.a * 255. + .5);
        vLocal = position; vFace = normal; vPaint = tone.rgb * tone.rgb;
        if (vKind >= ${BOAT}.) {
          float phase = uTime * 1.45 + 3.9 * vKind;
          transformed.y += .045 * sin(phase);
          transformed.xz += vec2(.18 * cos(.37 * phase), .24 * sin(.46 * phase));
        }`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vKind;`)
      .replace("#include <color_fragment>", `
        vec3 baseTint = vPaint, glow = vec3(0.);
        vec3 warm = vec3(1., .57, .22);
        float rough = .8, metal = 0., y = vLocal.y;
        vec2 p = vLocal.xz;
        if (vKind == ${GLASS}. || vKind == ${LOBBY}.) {
          rough = .13; metal = .38;
          float pane = .67 + .25 * sin(floor(p.x * .5) * 7. + floor(y * .25) * 19.);
          glow = warm * pane * (vKind == ${LOBBY}. ? 2.4 : .88);
        } else if (vKind == ${LIGHT}.) {
          glow = 4.2 * baseTint;
        } else if (vKind == ${METAL}.) {
          rough = .31; metal = .59;
        } else if (vKind == ${STONE}.) {
          float along = abs(vFace.x) > .7 ? p.y : p.x;
          float dx = abs(mod(along + 4., 8.) - 4.);
          float beam = dx / (.55 + .22 * y);
          glow = baseTint * warm * (.15 + 2.7 * exp(-beam*beam - .105*y));
        } else if (vKind == ${BRONZE}.) {
          rough = .36; metal = .64;
          float flutes = .55 + .45 * cos(8. * atan(p.x, p.y));
          glow = (baseTint + .048) * warm * (.94 + 6. * flutes * exp(-.15*y));
        } else if (vKind == ${SOFFIT}.) {
          glow = baseTint * warm * (.21 + 2.8 * exp(-.075 * length(p)));
        } else if (vKind == ${FALL}.) {
          float flow = y * 4. + uTime * 13. + dot(p, vec2(13., 17.));
          float foam = .5 + .5 * sin(flow) * cos(flow * .37);
          rough = .12;
          baseTint *= .65 + foam;
          glow = mix(vec3(.2,.56,.65), warm, smoothstep(6.,11.,y)) * (.28 + foam);
        } else if (vKind == ${POOL}. || vKind == ${LAKE}.) {
          float wave = sin(p.x * 1.7 + p.y * 3.5 + uTime * 1.3)
                     + sin(p.y * 6.8 - p.x * .57 - uTime * 1.8);
          rough = .12 + .032 * wave; metal = .32;
          baseTint *= 1. + .09 * wave;
          float shine = smoothstep(.75, 1.94, wave);
          if (vKind == ${POOL}.) {
            float ring = length(p);
            float ripple = sin(9. * ring - uTime * 5.);
            baseTint *= 1. + .17 * ripple;
            glow = warm * (.12 + shine) * (exp(-.2 * abs(ring - 6.)) + .32);
          } else {
            float streak = cos(.78 * p.y + .57 * wave);
            glow = warm * (.12 + shine) * pow(.5 + .5 * streak, 5.) * exp(-.055 * abs(p.x - 29.));
          }
        } else if (vKind >= ${BOAT}.) {
          rough = .34;
        }
        diffuseColor.rgb = baseTint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new THREE.Group();
  group.name = name;
  group.rotation.y = yaw;
  const solid = new THREE.Mesh(body.geometry(), material);
  solid.castShadow = solid.receiveShadow = true;
  group.add(solid);
  if (water) {
    const surface = new THREE.Mesh(water.geometry(), material);
    surface.name = name === museumName ? "El Paraguas" : "Lago y lanchas";
    surface.receiveShadow = true;
    group.add(surface);
  }
  return { group };
}

function paraguas(k: Model, water: Model) {
  const bronze = 0x815336, patina = 0x375247, gilt = 0xcf9153;
  k.lathe(0,0,[[1.85,.22],[1.85,.66],[1.5,.9],[1.5,10.8]],48,bronze,BRONZE);
  for (const y of [1,3.3,7.6,10.3]) {
    k.lathe(0,0,[[1.49,y],[1.64,y+.05],[1.64,y+.18],[1.49,y+.23]],32,gilt,BRONZE);
  }
  // Eight relief panels wrapped around the shaft. Raised masks, stepped
  // headdresses and opposing chevrons catch the light from the basin.
  for (let i = 0; i < 8; i++) {
    const a = TAU * i / 8;
    const at = (u: number, y: number, r = 1.53): Point =>
      [r * sin(a + u), y, r * cos(a + u)];
    const ridge = (y: number, h: number, w: number, color: number) => {
      const peak = at(0,y+h*.52,1.82);
      const edge = [at(-w,y+h*.45),at(0,y),at(w,y+h*.45),at(0,y+h)];
      edge.forEach((p,j) => k.face(j % 2 ? color : bronze,BRONZE,p,edge[(j+1)%4],peak));
    };
    ridge(3.63,3.8,.37,patina);
    for (const s of [-1,1]) {
      k.box(...at(s*.16,5.97,1.71),.37,.15,.16,gilt,BRONZE,a+s*.16);
      k.pipe([at(s*.35,4.82),at(s*.21,4.33,1.72),at(0,4.16,1.67)],.065,.08,5,gilt,BRONZE);
      for (let j = 0; j < 3; j++) {
        const u = s*(.06+j*.115);
        k.pipe([at(u,6.36,1.68),at(u,7.52-j*.24,1.56)],.105,.04,5,gilt,BRONZE);
      }
    }
    k.box(...at(0,5.52,1.81),.2,.83,.2,bronze,BRONZE,a);
    k.box(...at(0,4.92,1.74),.54,.12,.16,gilt,BRONZE,a);
    for (const y of [1.27,2.23,7.9,9.05]) ridge(y,.95,.36,i%2 ? patina : gilt);
    k.box(...at(0,.4,2.55),.84,.1,.34,amber,LIGHT,a);
  }

  // Single suspension mast and stay fans above the 82 by 54 metre canopy.
  k.box(0,11.45,0,82,.94,54,0xb7a888,SOFFIT);
  k.box(0,12.03,0,82.2,.24,54.2,ivory);
  for (let x = -40; x <= 40; x += 4) k.box(x,10.86,0,.32,.34,54,ivory,SOFFIT);
  for (let z = -26; z <= 26; z += 4) k.box(0,10.84,z,82,.38,.28,ivory,SOFFIT);
  k.lathe(0,0,[[1.25,12],[.91,24],[1.22,24.45],[1.22,25.5],[.68,26],[.68,28.7],[0,28.7]],24,iron,METAL);
  for (const s of [-1,1]) {
    for (let x = -40; x <= 40; x += 8) {
      k.pipe([[0,25,0],[x,12,s*26]],.11,.085,5,0x8a8780,METAL);
    }
    for (let z = -18; z <= 18; z += 9) {
      k.pipe([[0,24.6,0],[40*s,12,z]],.12,.09,5,0x8a8780,METAL);
    }
    k.box(0,10.83,s*26.95,82,.18,.1,amber,LIGHT);
    k.box(40.95*s,10.83,0,.1,.18,54,amber,LIGHT);
  }

  k.lathe(0,0,[[7.6,.14],[7.6,.53],[7.14,.53],[7.14,.28]],64,0x716861);
  water.lathe(0,0,[[7.16,.38],[0,.38]],64,0x34797c,POOL);
  k.lathe(0,0,[[5,10.94],[5,10.52],[5.45,10.52],[5.45,10.94]],64,iron,METAL);
  k.lathe(0,0,[[5.02,10.49],[5.44,10.49]],64,amber,LIGHT);
  // Gaps between ribbons let the bronze show through without alpha sorting.
  for (let i = 0; i < 120; i++) {
    const a = i * TAU / 120, width = .007 + .005 * sin(31*i);
    const sheet = (angle: number, y: number, r: number): Point => [sin(angle)*r,y,cos(angle)*r];
    const jet = (y: number, r: number, spread: number): Point[] =>
      [sheet(a-width*spread,y,r),sheet(a+width*spread,y,r)];
    const base = jet(.39,5.85+.55*cos(i*7),1.8), bend = jet(8.4,5.64+.2*sin(i*5),1);
    const top = jet(10.53,5.25,1.2);
    const tint = [0x96d6db,0xe3f3e7,0x6cacbf,0xbad6c9][i%4];
    for (const [lo,hi] of [[base,bend],[bend,top]]) {
      water.face(tint,FALL,lo[0],lo[1],hi[1],hi[0]);
      water.face(tint,FALL,hi[0],hi[1],lo[1],lo[0]);
    }
    const r = 5.85+.55*cos(i*7);
    water.face(0xd0eeea,FALL,sheet(a-.036,.4,r-.32),sheet(a+.036,.4,r-.32),sheet(a,.62,r));
    water.face(0xe2efe3,FALL,sheet(a+.038,.4,r+.54),sheet(a-.038,.4,r+.54),sheet(a,.62,r));
  }
}

function museum(THREE: Three) {
  const k = new Model(), water = new Model(), basalt = 0x584f46;
  k.box(-22,.08,0,288,.16,132,0xb3aa98);
  // A continuous stone plinth, recessed gallery glazing and a pierced upper screen.
  for (const s of [-1,1]) {
    k.box(-38,6.86,46*s,236,13.4,27,sand,STONE);
    k.box(-38,3.36,32.2*s,224,6.4,.8,0x35515b,GLASS);
    k.box(-38,6.64,30*s,228,.58,5.6,basalt);
    k.box(-38,10,31.4*s,224,6.1,.95,0x504e45);
    k.box(-38,13.8,44*s,240,.6,34,ivory,STONE);
    for (let x = -144; x <= 72; x += 8) {
      k.box(x,3.4,29*s,.78,6.52,1.05,ivory,STONE);
      k.box(x,.24,27.9*s,1.25,.13,.52,amber,LIGHT);
      k.box(x,10.15,30.55*s,.65,6.6,.65,ivory,STONE);
      for (let j = 0; j < 4; j++) {
        const u = x-3+j*2;
        const at = (t: number, y: number): Point => [u - s*t,y,s*(30 + Math.abs(t))];
        k.face(sand,STONE,at(-.73,6.9),at(0,6.9),at(0,13.4),at(-.73,13.4));
        k.face(ivory,STONE,at(0,6.9),at(.73,6.9),at(.73,13.4),at(0,13.4));
      }
    }
    // The entrance wings frame an open sight line to the fountain.
    k.box(62,6.95,23*s,40,13.6,20,ivory,STONE);
    k.box(82.2,3.87,23*s,.48,7.3,16,0x384950,GLASS);
    for (let i = 0; i < 6; i++) k.box(84+i*.57,.1+.08*(5-i),23*s,.59,.16,17,sand);
    k.box(71,3.75,12.4*s,1.1,7.3,1.1,basalt);
  }
  k.box(65,12.1,0,42,9.6,39,ivory,STONE);
  k.box(86.1,11.63,0,.28,4.5,32,basalt);
  marquee(k,"MNA",11.63,86.29,.53,PI/2);
  for (const side of [-1,1]) {
    k.box(86.27,11.63,side*10,.06,.12,9,amber,LIGHT);
  }
  for (let z = -12; z <= 12; z += 4) k.box(85.4,7.25,z,.64,.14,2.8,amber,LIGHT);
  k.box(-133,7,0,50,13.68,64,sand,STONE);
  k.box(-107.6,5.9,0,.9,11.5,43,0x384c4b,GLASS);
  for (let z = -24; z <= 24; z += 8) k.box(-105,6.8,z,2,13.28,1.25,ivory,STONE);
  // Long reflecting pool beyond the shade line.
  k.box(-73,.3,0,49,.3,33,basalt);
  water.box(-73,.465,0,47.8,.05,31.8,0x387e82,POOL);
  for (const s of [-1,1]) {
    k.box(-73,.48,16.3*s,49,.16,.58,ivory);
    for (let x = -94; x < -49; x += 8) k.box(x,.58,16.3*s,1.8,.05,.26,amber,LIGHT);
  }
  for (let x = -100; x <= 36; x += 8) k.box(x,.17,0,.045,.014,54,0x837968);
  paraguas(k,water);
  return finish(THREE,museumName,-.156,k,water);
}

// Strokes in a 4 by 6 grid keep the marquee legible without a canvas or font.
function marquee(k: Model, text: string, y: number, z: number, unit: number, yaw = 0) {
  const glyphs: Record<string,string> = {
    A: "002640 1333", U: "060110304146", D: "00062645412000",
    I: "0646 2620 0040", T: "0646 2620", O: "010516364541301001",
    R: "00063645433303 2340", N: "00064046", C: "4536160501103041",
    L: "060040", M: "0006234640",
  };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " ") continue;
    const left = (i * 6 - (text.length * 6 - 2) / 2) * unit;
    for (const stroke of glyphs[text[i]].split(" ")) {
      for (let j = 2; j < stroke.length; j += 2) {
        const x0 = +stroke[j-2], y0 = +stroke[j-1];
        const dx = +stroke[j] - x0, dy = +stroke[j+1] - y0;
        const size = Math.hypot(dx,dy), c = dx/size, s = dy/size;
        const at = (t: number, w: number): Point => {
          const x = left + (x0 + t*c - w*s)*unit;
          return [x*cos(yaw) + z*sin(yaw), y + (y0 - 3 + t*s + w*c)*unit, z*cos(yaw) - x*sin(yaw)];
        };
        k.face(0xffefcc,LIGHT,at(-.21,-.38),at(size+.21,-.38),at(size+.21,.38),at(-.21,.38));
      }
    }
  }
}

function luna(k: Model) {
  // An offset opening and an uneven rounded lip give the moon its heavy lower arc.
  const x = 31, z = 72, n = 40;
  k.box(x,5.63,z,6.5,.46,4.5,0x524f49,STONE);
  k.box(x,6.08,z,2.7,.52,1.65,0x25403a,METAL);
  const at = (i: number, j: number): Point => {
    const a = i * TAU/n, b = j*TAU/10;
    const r = 2.19 + (.78 - .34*sin(a) + .11*cos(3*a))*cos(b);
    return [x + cos(a)*r + .13*sin(2*a), 9.3 + sin(a)*r, z + .82*sin(b) + .36*cos(a)];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < 10; j++) {
    const tint = [0x608474,0x526e5c,0x527664,0x456555][(i+3*j)%4];
    k.face(tint,BRONZE,at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1));
  }
  for (const s of [-1,1]) k.box(x+2.5*s,5.89,z+1.6,.62,.08,.36,amber,LIGHT);
}

function auditorium(THREE: Three) {
  const k = new Model(), concrete = 0xc8b294, dark = 0x434441, olive = 0x545d41;
  // Raked hall, fly tower, shoulders and the wide stair up from Reforma.
  k.box(0,.1,99,138,.2,20,0xa1988d);
  for (let i = 0; i < 26; i++) {
    const h = .4 + .2*i;
    k.box(0,h/2,93-.53*i,124,h,.53,i%2 ? 0xb7a899 : 0xc1b3a5);
    if (i%5 === 0) for (const x of [-52,-24,24,52]) k.box(x,h-.11,93.28-.53*i,3,.08,.04,amber,LIGHT);
  }
  k.box(0,2.7,10,126,5.4,139,0x938474);
  k.box(0,17.6,-14,104,24.4,86,concrete,STONE);
  k.box(0,31,-48,44,6,42,0xbba58a,STONE);
  k.box(0,34.28,-48,45,.56,43,dark,METAL);
  for (const s of [-1,1]) {
    k.box(54*s,17.4,-9,13,24,102,0xaa9884,STONE);
    k.box(61*s,20.65,43,6,30.5,47,concrete,STONE);
    for (let j = 0; j < 11; j++) {
      const z = j*8-52;
      k.box(60.6*s,16.5,z,.6,22.2,1.25,ivory,STONE);
      k.box(61*s,15,z+4,.4,15,4.9,0x304654,GLASS);
    }
    for (let j = 0; j < 6; j++) k.box(65*s,8+j*3.9,-11,9,.58,74,concrete,STONE);
    for (let j = 0; j < 8; j++) k.box(s*65.3,16.4,-39+8*j,1.3,22,1.3,dark);
    k.box(59*s,17.9,69,8,25,6,concrete,STONE);
    // Tall recessed poster panels on the two end piers.
    k.box(59*s,18,72.07,6.8,19,.2,iron,METAL);
    k.box(59*s,18,72.22,6.25,18.4,.14,s<0 ? 0x932644 : 0x176073);
    for (let i = 0; i < 7; i++) {
      k.disc(59*s + 1.2*sin(i),22-i*1.55,72.34+i*.012,1.68-.13*i,16,
        [0xed9041,0xffcf77,0xe24d39,0x292844][i%4],0);
    }
    for (const x of [22,52]) {
      const rail: Point[] = [[x*s,1.35,93],[x*s,6.44,79.5],[x*s,6.44,76]];
      k.pipe(rail,.085,.085,6,iron,METAL);
      for (let i = 0; i <= 5; i++) k.box(x*s,.82+i*1.02,93-i*2.7,.13,1.1,.13,iron,METAL);
    }
  }

  // Bowed curtain wall behind the massive overhang. The gallery bands
  // follow the arc in plan, leaving the foyer open across its full height.
  const front = (x: number) => 47 - .0045*x*x;
  for (let i = -28; i < 28; i++) {
    const x = 2*i, z = front(x), next = front(x+2);
    const pane = (offset: number, y: number, depth = 0): Point =>
      [x+offset,y,(offset ? next : z)+depth];
    k.face([0x366272,0x428090,0x335866,0x729199][(i+28)%4],LOBBY,
      pane(0,5.4),pane(2,5.4),pane(2,29),pane(0,29));
    k.box(x,17.2,z+.12,.2,23.6,.38,dark,METAL);
    for (const y of [9.8,16.6,23.4]) {
      k.face(iron,METAL,pane(0,y-.3,.22),pane(2,y-.3,.22),pane(2,y+.3,.22),pane(0,y+.3,.22));
    }
    if (i%4 === 0) {
      k.box(x,17,55,1.15,23.2,1.15,concrete,STONE);
      k.box(x,5.46,56.2,.9,.12,.55,amber,LIGHT);
      k.box(x,29,48,1,1.4,45,ivory,STONE);
    }
  }
  k.box(0,29.73,47,118,.42,43,0x56737a,GLASS);
  for (let i = -13; i <= 13; i++) k.box(i*4,30.03,47,.38,.4,43,iron,METAL);
  // Long gate of olive metal blades under a slim illuminated canopy.
  k.box(0,10.75,57,108,.73,6,olive,METAL);
  k.box(0,10.5,60.03,107,.13,.1,amber,LIGHT);
  for (let i = -60; i <= 60; i++) {
    if (Math.abs(i%12) < 3) continue;
    k.box(i*.87,8,58,.24,5.2,.58,olive,METAL,.35);
  }
  // The top edge fans forward at the centre and returns to the end piers.
  const lip = (x: number, y: number, inset = 0): Point =>
    [x,y,75 - .00165*x*x - inset + (y-30)*.14];
  for (let i = -16; i < 16; i++) {
    const x = i*4, b = x+4;
    k.face(i%2 ? concrete : 0xc0ab8e,STONE,lip(x,28),lip(b,28),lip(b,36),lip(x,36));
    k.face(ivory,0,lip(x,36),lip(b,36),lip(b,36,12),lip(x,36,12));
    k.face(sand,0,lip(b,36,12),lip(x,36,12),lip(x,28,12),lip(b,28,12));
    k.face(0xb2997b,0,lip(x,28,12),lip(b,28,12),lip(b,28),lip(x,28));
    k.face(amber,LIGHT,lip(x,28.2,-.04),lip(b,28.2,-.04),lip(b,28.38,-.04),lip(x,28.38,-.04));
  }
  for (const s of [-1,1]) {
    const a = 64*s;
    k.face(concrete,STONE,lip(a,28,6-6*s),lip(a,28,6+6*s),lip(a,36,6+6*s),lip(a,36,6-6*s));
  }
  for (let x = -60; x <= 60; x += 20) {
    k.lathe(x,66-.00165*x*x,[[.29,36],[.29,36.46],[0,36.46]],8,iron,METAL);
    k.ball(x,36.56,66-.00165*x*x,.23,6,4,0xff3324,LIGHT);
  }
  k.box(0,32.04,75.4,54,5.4,.96,0x33352d,METAL);
  marquee(k,"AUDITORIO NACIONAL",32.04,75.93,.46);
  // Twin plaza billboards and a warm line of ticket windows below the gate.
  for (const s of [-1,1]) {
    k.box(45*s,7.2,63,12,3.6,4,olive,METAL);
    for (let j = -2; j <= 2; j++) k.box(45*s+j*2.19,7.18,65.07,1.92,1.75,.15,0x4b6869,LOBBY);
    k.box(45*s,9.2,63,13,.4,5,ivory);
    for (const u of [-5,5]) k.box(43*s+u,2.39,99,.45,4.4,.5,iron,METAL);
    k.box(43*s,4.5,99,17,3.6,.62,iron,METAL);
    marquee(k,"AUDITORIO",4.5,99.34,.28);
    for (const y of [2.9,6.1]) k.box(43*s,y,99.34,16.6,.09,.07,amber,LIGHT);
  }
  luna(k);
  return finish(THREE,hallName,PI-.03,k);
}

function pavilion(k: Model) {
  const stucco = 0xe2c18b, trim = 0xffedd2, terracotta = 0xa75a40, green = 0x26534b;
  // Rusticated base, string courses and a flat tiled roof behind a parapet.
  k.box(0,.16,5,37,.32,25,0xaf9980);
  k.box(0,.83,0,32.8,1.14,16.7,0x8b7463,STONE);
  k.box(0,4.89,0,32,7.12,16,stucco,STONE);
  for (const [y,h,d] of [[1.38,.22,.64],[4.64,.18,.54],[4.89,.21,.84],[8.18,.19,.53],[8.46,.31,1.1]]) {
    k.box(0,y,0,32+d,h,16+d,trim,STONE);
  }
  k.box(0,8.66,0,32,.14,16,terracotta);
  for (let x = -15; x <= 15; x++) k.box(x,8.74,0,.055,.055,15.5,0xcf805e);
  for (let wall = 0; wall < 4; wall++) {
    const a = wall*PI/2, depth = wall%2 ? 16 : 8, half = wall%2 ? 2 : 4;
    const at = (u: number, y: number, offset: number): Point =>
      [u*cos(a)+(depth+offset)*sin(a),y,(depth+offset)*cos(a)-u*sin(a)];
    const bar = (u: number, y: number, offset: number, width: number, height: number, size: number,
      color: number, kind = 0) => k.box(...at(u,y,offset),width,height,size,color,kind,a);
    const panel = (u: number, halfWidth: number, low: number, high: number, offset: number,
      color: number, kind: number) => {
      const l = u-halfWidth, r = u+halfWidth;
      k.face(color,kind,at(l,low,offset),at(r,low,offset),at(r,high,offset),at(l,high,offset));
    };
    bar(0,8.91,0,depth === 8 ? 32.4 : 16.4,.62,.4,stucco,STONE);
    bar(0,9.24,0,depth === 8 ? 32.6 : 16.6,.12,.6,trim);
    for (let i = -half; i <= half; i++) {
      const u = i * (wall%2 ? 3 : 3.5);
      for (const floor of [0,1]) {
        const foot = floor ? 5.24 : 1.58, spring = foot + 1.87;
        const door = !floor && Math.abs(i) < 2 && wall !== 2;
        const low = door ? 1.46 : foot+.27;
        panel(u,.78,low,spring,.09,green,GLASS);
        bar(u,low-.09,.18,2.02,.18,.41,trim);
        panel(u,.04,low,spring,.13,iron,METAL);
        panel(u,.78,spring-.05,spring+.05,.14,green,0);
        for (const s of [-1,1]) {
          panel(u+s*.87,.09,low,spring,.25,trim,STONE);
          for (const end of [-1,1]) {
            const edge = u+s*.87+end*.09, a = .125*(1+end), b = .25-a;
            k.face(trim,STONE,at(edge,low,a),at(edge,low,b),at(edge,spring,b),at(edge,spring,a));
          }
        }
        const arch = (j: number, radius: number, offset: number): Point =>
          at(u+radius*cos(j*PI/8),spring+radius*sin(j*PI/8),offset);
        for (let j = 0; j < 8; j++) {
          k.face(0x355450,GLASS,at(u,spring,.09),arch(j,.79,.09),arch(j+1,.79,.09));
          k.face(trim,STONE,arch(j,.78,.25),arch(j,.96,.25),arch(j+1,.96,.25),arch(j+1,.78,.25));
        }
        bar(u,spring+.87,.23,.29,.35,.18,ivory,STONE);
      }
      if (i < half) {
        const x = u + (wall%2 ? 1.5 : 1.75);
        bar(x,4.89,.11,.34,6.7,.27,ivory,STONE);
        bar(x,8,.17,.59,.23,.32,trim);
      }
    }
    for (const s of [-1,1]) {
      const u = s*(wall%2 ? 7.55 : 15.55);
      bar(u,4.82,.11,.69,6.87,.28,ivory,STONE);
      bar(u,8.86,.05,.91,.98,.82,trim);
    }
  }
  // Pediments on the west entrance and the lake facade.
  for (const s of [-1,1]) {
    const apex: Point = [s*16.42,10.1,0];
    const left: Point = [s*16.42,9.02,s*5.3], right: Point = [s*16.42,9.02,-s*5.3];
    k.face(stucco,STONE,left,right,apex);
    k.pipe([left,apex,right],.15,.15,6,trim,STONE);
    k.box(s*16.42,9,0,.47,.25,11,trim);
    k.box(s*17.55,.87,0,3.3,1.16,7.4,sand,STONE);
    for (let i = 0; i < 7; i++) {
      const h = 1.29-.175*i;
      k.box(s*(19.4+.39*i),h/2,0,.4,h,7.6+i*.39,i%2 ? sand : ivory);
    }
  }
  // Deep veranda with paired stair flights, cast iron rails and globe lanterns.
  k.box(0,.86,10,32,1.08,4.1,sand,STONE);
  k.box(0,1.44,10,32.4,.13,4.4,ivory);
  k.box(0,4.9,10,32.5,.32,4.6,trim);
  for (let i = -4; i <= 4; i++) {
    const x = i*3.75;
    k.lathe(x,11.52,[[.31,1.5],[.31,1.85],[.17,1.94],[.15,4.39],[.33,4.54],[.33,4.8]],8,trim,STONE);
    k.box(x,5.56,11.94,.22,1.04,.22,green,METAL);
  }
  for (const h of [5.23,6.05]) k.box(0,h,11.94,31,.09,.11,green,METAL);
  for (let j = -40; j <= 40; j++) {
    const x = j*.375;
    for (const s of [-1,1]) k.face(green,METAL,[x-s*.025,5.23,11.94],[x+s*.025,5.23,11.94],
      [x+s*.025,6.05,11.94],[x-s*.025,6.05,11.94]);
  }
  for (const s of [-1,1]) {
    for (let j = 0; j < 7; j++) {
      const h = 1.33-.16*j;
      k.box(s*9,(h+.32)/2,12.4+.4*j,4.2+j*.27,h-.32,.41,ivory);
    }
    for (const x of [5.7,12.3]) {
      k.lathe(s*x,12,[[.35,.32],[.35,1.74],[.14,1.92],[.09,2.99],[.22,3.12]],8,green,METAL);
      k.ball(s*x,3.37,12,.31,8,5,0xffdfac,LIGHT);
    }
  }
}

function pedalBoat(k: Model, x: number, z: number, angle: number, paint: number, index: number) {
  const kind = BOAT + index, white = 0xfff4da;
  const at = (u: number, y: number, v: number): Point =>
    [x+u*cos(angle)+v*sin(angle),y,z+v*cos(angle)-u*sin(angle)];
  const box = (u: number, y: number, v: number, w: number, h: number, d: number, color: number, tilt = 0) =>
    k.box(...at(u,y,v),w,h,d,color,kind,angle,tilt);
  // Two upswept pontoons, recessed foot wells and a pair of moulded seats.
  for (const s of [-1,1]) {
    const hull = (u: number, y: number, v: number): Point => at(.78*s+u,y,v);
    const outline = [[-.22,-1.56],[.22,-1.56],[.29,-1.33],[.29,1.04],[.13,1.7],[-.13,1.7],[-.29,1.04],[-.29,-1.33]];
    for (let j = 0; j < outline.length; j++) {
      const [u,v] = outline[j], [b,d] = outline[(j+1)%outline.length];
      const rim = (w: number, l: number) => hull(w,.39 + .16*Math.max(0,l-1),l);
      k.face(paint,kind,hull(u*.68,-.2,v*.84),rim(u,v),rim(b,d),hull(b*.68,-.2,d*.84));
      k.face(white,kind,hull(0,.4,0),rim(b,d),rim(u,v));
    }
    box(.36*s,.32,-.46,.65,.27,.67,paint);
    box(.36*s,.65,-.78,.66,.61,.15,white,-.19);
    box(.36*s,.85,-.83,.69,.16,.19,paint,-.19);
    for (const pedal of [-1,1]) {
      const u = .36*s+.14*pedal;
      k.pipe([at(u,.27,.36),at(u,.27+.14*pedal,.52)],.031,.031,4,iron,kind);
      box(u,.27+.14*pedal,.52,.21,.06,.15,iron);
    }
    for (const v of [-1.09,.29]) box(.83*s,1.04,v,.049,1.36,.049,white);
  }
  box(0,.1,0,1.23,.17,2.76,iron);
  box(0,.32,1.12,1.8,.25,.48,paint,.12);
  box(0,.29,-1.24,1.76,.25,.5,paint);
  box(0,.36,.18,.15,.37,1.66,white);
  k.pipe([at(0,.51,.39),at(0,.81,.12)],.035,.035,5,iron,kind);
  box(0,.81,.12,.45,.065,.075,iron);
  // Candy stripes and a scalloped valance over the two seats.
  for (let i = -3; i <= 3; i++) {
    const color = i%2 ? paint : white;
    for (const s of [-1,1]) {
      const l = (i-s*.5)*.29, r = (i+s*.5)*.29;
      k.face(color,kind,at(l,1.72,.52),at(r,1.72,.52),at(r,1.72,-1.32),at(l,1.72,-1.32));
      k.face(color,kind,at(l,1.57,.52),at(r,1.57,.52),at(r,1.72,.52),at(l,1.72,.52));
      k.face(color,kind,at(l,1.57,.52),at(i*.29,1.51,.52),at(r,1.57,.52));
    }
  }
}

function lake(THREE: Three) {
  const k = new Model(), water = new Model();
  pavilion(k);
  // The baked lake starts east of the house. Follow its bank and sink the
  // far edge of the rippled cove into the city's own water at local y = -.05.
  const bank = [[-53,-8],[-21,17],[39,33],[69,50],[80,69]];
  for (let i = 1; i < bank.length; i++) {
    const [z,x] = bank[i-1], [v,u] = bank[i];
    const lakeTint = 0x315f5a;
    water.face(lakeTint,LAKE,[x,0,z],[u,0,v],[94,0,v],[94,0,z]);
    water.face(lakeTint,LAKE,[94,0,z],[94,0,v],[107,-.1,v],[107,-.1,z]);
  }
  water.face(0x315f5a,LAKE,[-8,0,-53],[94,0,-53],[94,-.1,-66],[-20,-.1,-66]);
  // Timber landing, transverse float and paired mooring piles.
  for (let i = 0; i < 36; i++) k.box(21.5+i*.41,.32,0,.397,.21,3.2,i%3 ? 0xa8734d : 0xb77c55);
  for (let i = -16; i <= 16; i++) k.box(37.9,.32,i*.41,3.7,.21,.398,i%3 ? 0xad7450 : 0xbf865c);
  for (const s of [-1,1]) {
    for (const x of [23,27,31,35]) k.lathe(x,s*1.49,[[.16,-.16],[.16,.89],[0,.89]],8,0x684a36);
    for (const x of [36.3,39.5]) {
      k.lathe(x,s*6.55,[[.18,-.2],[.18,1.1],[0,1.1]],8,iron,METAL);
      k.lathe(x,s*6.55,[[.19,.92],[.19,1.04]],8,amber,LIGHT);
    }
  }
  const boats = [
    [41.3,-3.5,.04,0xe74d36],[41.3,2.3,3.06,0x269bb8],[52,14,-.65,0xffb721],
    [58,-8,1.1,0x359a78],[39,-22,-1.28,0xeb597f],[70,32,2.7,0x3a8cce],
    [78,-28,2.01,0xe99726],[68,59,-.9,0xdf4531],
  ];
  boats.forEach(([x,z,angle,color],i) => pedalBoat(water,x,z,angle,color,i));
  return finish(THREE,lakeName,0,k,water);
}

export const landmarks = [
  { id: "museo_antropologia", replaces: "museo_antropologia", name: museumName, district: "Chapultepec", lat: 19.4260, lon: -99.1863, radius: 179, build: museum },
  { id: "auditorio_nacional", replaces: "auditorio_nacional", name: hallName, district: "Chapultepec", lat: 19.4252, lon: -99.1947, radius: 130, build: auditorium },
  { id: "casa_del_lago_chapultepec", replaces: "casa_del_lago_chapultepec", name: lakeName, district: "Chapultepec", lat: 19.4216, lon: -99.1852, radius: 134, build: lake },
];

export default landmarks;
