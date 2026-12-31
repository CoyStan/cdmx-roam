import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math;
const tau = 2 * PI, sides = [-1, 1];
const WASH = 1, LAMP = 2, GLASS = 3, ROOM = 4, STAINED = 5, BRONZE = 6, BRICK = 7, MOSAIC = 8;
const ivory = 0xeee6d1, stone = 0xc9bcaa, iron = 0x2c3439, amber = 0xffda8b;

function noise(i: number) {
  const n = sin(73.13 * i + 9.67) * 43758.5453;
  return n - Math.floor(n);
}

// Kit packs sRGB-like paint and a surface code alongside each vertex. All the
// parts of a site share one indexed mesh, including the luminous surfaces.
class Model extends Kit {
  face(color: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(x,y,z), start = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(x*scale,y*scale,z*scale);
      this.tone.push(color >> 16, (color >> 8) & 255, color & 255, surface);
    }
    this.idx.push(start,start+1,start+2);
    if (d) this.idx.push(start,start+2,start+3);
  }
}

function finish(T: Three, name: string, k: Model, map: import("three").Texture | null = null) {
  const geometry = k.geometry();
  if (map) {
    const uv = new Float32Array(k.pos.length / 3 * 2);
    // Each mural is a separate quad, ordered from its lower left corner.
    for (let i = 0; i < k.tone.length / 4; i++) {
      if (k.tone[i*4+3] === MOSAIC) {
        uv.set([0,0, 1,0, 1,1, 0,1], i*2);
        i += 3;
      }
    }
    geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  }
  const material = dress(new T.MeshStandardMaterial({ map, side: T.DoubleSide }), "benito-juarez-icons", s => {
    const varyings = "varying vec3 vPaint, vLocal; flat varying float vFinish;";
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      ${varyings}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLocal = position;
        vPaint = tone.rgb * tone.rgb;
        vFinish = floor(tone.a * 255. + .5);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      ${varyings}`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .82, metal = 0.;
        if (vFinish == ${WASH}.) {
          glow = paint * vec3(.44,.32,.2) * (.32 + exp(-.09*vLocal.y));
        } else if (vFinish == ${LAMP}.) {
          glow = 3.2 * paint;
        } else if (vFinish == ${GLASS}. || vFinish == ${ROOM}.) {
          rough = .21; metal = .32;
          if (vFinish == ${ROOM}.) glow = vec3(1.,.55,.21) * (.52 + paint.g * 1.6);
        } else if (vFinish == ${STAINED}.) {
          rough = .26;
          glow = 1.75 * paint * vec3(1.,.83,.62) + vec3(.24,.085,.025);
        } else if (vFinish == ${BRONZE}.) {
          metal = .64; rough = .41;
          glow = paint * vec3(.95,.68,.4) + vec3(.025,.017,.008);
        } else if (vFinish == ${BRICK}.) {
          vec2 p = vec2((vLocal.x + vLocal.z * .37) * 3.6, vLocal.y * 9.);
          float fade = smoothstep(.18,.75,max(fwidth(p.x), fwidth(p.y)));
          p.x += .5 * mod(floor(p.y), 2.);
          vec2 edge = abs(fract(p) - .5);
          float mortar = smoothstep(.41,.49,max(edge.x,edge.y));
          paint = mix(paint, vec3(.54,.39,.28), .38 * mortar * (1.-fade));
        } else if (vFinish == ${MOSAIC}.) {
          paint = diffuseColor.rgb;
          glow = paint * vec3(.72,.61,.48);
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new T.Group(), mesh = new T.Mesh(geometry, material);
  group.name = mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

const churchName = "Iglesia de la Medalla Milagrosa (Félix Candela)";
function medalla(T: Three) {
  const k = new Model(), concrete = 0xe2d9c7, lead = 0x382e34;
  k.box(0,.08,2,30,.16,50,stone);
  k.box(0,.42,-2,26,.52,40,0x99897a);
  for (let i = 0; i < 4; i++) k.box(0,.225+i*.13,20.8-i*.8,15-i*.6,.13,.8,ivory);
  k.box(0,2.39,-2,25.96,3.42,39.96,0xab7253,WASH);

  // Triangular lights divided into a lattice of jewel tones with inset lead seams.
  const jewels = [0xffb138,0xd14528,0x347599,0xffdf78,0x259991,0xa63245];
  function lancet(a: Point, b: Point, peak: Point, n: number, offset: Point) {
    k.face(lead,0,a,b,peak);
    const at = (i: number, j: number): Point => [
      a[0]+(b[0]-a[0])*i/n+(peak[0]-a[0])*j/n+offset[0],
      a[1]+(peak[1]-a[1])*j/n,
      a[2]+(b[2]-a[2])*i/n+(peak[2]-a[2])*j/n+offset[2],
    ];
    function pane(i: number, j: number, direction: number) {
      const u = i+direction/3, v = j+direction/3;
      const p = (x: number,y: number) => at(.91*x+.09*u,.91*y+.09*v);
      const color = jewels[(Math.abs(2*i-j)+j+(direction > 0 ? 0 : 3)) % jewels.length];
      k.face(color,STAINED,p(i,j),p(i+direction,j),p(i,j+direction));
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n-j; i++) {
      pane(i,j,1);
      if (i+j < n-1) pane(i+1,j+1,-1);
    }
    for (const end of [a,b]) k.pipe([end,peak],.24,.14,8,ivory,WASH);
  }

  // Bilinear ruled patches: the inner ridge rises while the aisle edge dips.
  // Adjacent quarter shells share their straight generators at the springing.
  for (const side of sides) {
    for (let bay = 0; bay < 5; bay++) {
      const z = -18 + bay*8;
      lancet([13*side,4.1,z-4],[13*side,4.1,z+4],[13*side,11.8,z],7,[.035*side,0,0]);
      for (const end of sides) {
        for (let span = 0; span < 2; span++) {
          const patch = (i: number, j: number): Point => {
            const u = i/9, v = j/7;
            const low = span ? 4.1+7.7*u : 10.3-6.2*u;
            const high = span ? 10.4-6.3*u : 20.8-10.4*u;
            return [side*6.5*(span+u),low+(high-low)*v,z+4*end*v];
          };
          for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) {
            k.face(span ? concrete : ivory,WASH,patch(i,j),patch(i+1,j),patch(i+1,j+1),patch(i,j+1));
          }
          if (end > 0 || bay === 0) k.pipe([patch(0,7),patch(9,7)],.16,.16,6,ivory,WASH);
        }
        k.pipe([[side*6.5,4.1,z],[side*6.5,10.4,z+4*end]],.32,.14,6,concrete,WASH);
      }
      k.pipe([[side*13.55,.16,z],[side*13,11.8,z]],.52,.16,6,ivory,WASH);
      k.box(side*13.18,4,z,.44,.23,8,stone);
      k.box(side*13.09,2.1,z+3.4,.22,3.87,.54,ivory,WASH);
      for (const s of sides) {
        k.box(side*13.02,2.42,z+1.85*s,.14,1.94,1.28,lead);
        for (const j of [-1,0,1]) k.box(side*13.11,2.42,z+1.85*s+j*.34,.06,1.76,.24,j ? 0xe48732 : 0x30828c,STAINED);
      }
      k.box(side*13.52,.26,z+1,.34,.2,.36,amber,LAMP);
    }
    const z = side > 0 ? 18 : -22;
    lancet([-6.5,4.1,z],[6.5,4.1,z],[0,20.8,z],12,[0,0,.04*side]);
    for (const s of sides) {
      lancet([s*6.5,4.1,z],[s*13,4.1,z],[s*6.5,10.4,z],6,[0,0,.04*side]);
      k.face(concrete,WASH,[s*6.5,4.1,z],[s*6.5,10.4,z],[0,20.8,z]);
    }
  }
  k.box(0,3.98,18.84,15,.3,2.2,ivory,WASH);
  for (let i = -2; i <= 2; i++) {
    k.box(i*2.56,2.23,18.04,2.32,3.1,.2,0x59332a);
    k.box(i*2.56,3.55,18.16,2.18,.39,.05,amber,STAINED);
    for (const s of sides) k.box(i*2.56+s*.13,2.04,18.18,.04,.61,.08,amber,BRONZE);
  }
  k.box(0,11.4,18.34,.33,8,.36,ivory,WASH);
  k.box(0,12.8,18.34,3.8,.33,.36,ivory,WASH);

  // A hollow three-legged campanile with two suspended bells and a needle cross.
  const x = -10.6, z = 21;
  for (let i = 0; i < 3; i++) {
    const a = tau*i/3+PI/2;
    k.pipe([[x+2.3*sin(a),.16,z+2.3*cos(a)],[x+1.1*sin(a),17,z+1.1*cos(a)],[x,24.4,z]],.53,.09,6,ivory,WASH);
  }
  for (const y of [12,15.2]) {
    k.box(x,y+1.3,z,2.7,.2,.31,iron);
    k.lathe(x,z,[[.82,y],[.82,y+.14],[.53,y+.5],[.42,y+1],[0,y+1.28]],14,0xb58b46,BRONZE);
    k.ball(x,y,z,.2,8,4,iron);
  }
  k.box(x,24.9,z,.14,2.8,.14,amber,LAMP);
  k.box(x,25.45,z,1.44,.14,.14,amber,LAMP);
  return finish(T,churchName,k);
}

// A 240 by 72 stone frieze. The design is sampled per tessera, then each
// stone gets a different tint, a chipped edge and a narrow mortar joint.
function mural(T: Three) {
  const obsidian = 0x262336, jade = 0x118e8d, sky = 0x5bc5bd, clay = 0xbf492b;
  const ochre = 0xf1a532, sand = 0xffdf9e, blue = 0x255374;
  function motif(x: number, y: number) {
    const border = Math.min(y,71-y);
    if (border < 2) return obsidian;
    if (border < 8) {
      const step = Math.floor((x%18)/3);
      return border < 3 + (step < 3 ? step : 5-step)*2 ? clay : ochre;
    }
    // Solar disk, alternating stepped rays, square eyes and barred mouth.
    const dx = x-102, dy = y-37, r = Math.hypot(dx,dy);
    const angle = Math.atan2(dy,dx);
    if (r < 16) {
      const u = Math.abs(dx);
      if (u < 11 && dy > 2 && dy < 7) return u > 3 && u < 8 && dy < 5 ? sand : obsidian;
      if (u < 3 && dy >= -4 && dy <= 2) return clay;
      if (u < 9 && dy < -5 && dy > -10) return x%4 < 2 ? obsidian : sand;
      return ochre;
    }
    if (r < 19) return obsidian;
    if (r < 23) return Math.floor(angle*8/PI)%2 ? sky : jade;
    if (r < 26 + 6*cos(12*angle)) return clay;

    // Plumed serpent facing the sun. Its tail winds through the terraces.
    if (x < 82) {
      const u = x-46, v = y-37;
      if (u > -8 && u < 17 && v > -8 && v < 10) {
        const eye = Math.hypot(u-4,v-3);
        if (eye < 2.5 || eye > 5 && eye < 7) return obsidian;
        if (eye <= 5) return sand;
        return v < -5 ? obsidian : jade;
      }
      if (u >= 17 && u < 30 && v > -7 && v < 3) return u > 24 && v > -2 ? obsidian : sky;
      if (u > 7 && u < 28 && v < -7 && v > -13) return (u%6 < 3 && v > -11) ? sand : clay;
      if (v > 7 && v < 25 && u+v < 28 && u+v > -15) {
        return [obsidian,jade,sky,ochre,clay][Math.floor((u+v+15)/2)%5];
      }
      const tail = Math.abs(y - 26 - 8*sin(x*.19));
      if (x <= 40 && tail < 10) return tail > 7 ? obsidian : tail > 4 ? jade : sky;
    }
    // Lattice radio mast, radiating wavefronts and an airmail envelope.
    const u = Math.abs(x-166), v = y-45, wave = Math.hypot(u,v);
    if (wave < 4) return ochre;
    if (wave < 6) return obsidian;
    if (u > Math.abs(v)*.77 && wave < 30 && wave%7 < 3) return wave < 16 ? sand : sky;
    if (v < 0 && u < 2-v*.33) {
      return u > -v*.33-1 || Math.abs((-v%10)-5) < 1.1 || u < 1 ? obsidian : ochre;
    }
    if (x > 201 && x < 235 && y > 26 && y < 48) {
      if (x < 204 || x > 232 || y < 29 || y > 45 || Math.abs(y-34-Math.abs(x-218)*.71) < 1.5) return obsidian;
      return y > 34+Math.abs(x-218)*.71 ? sand : ochre;
    }
    if (y < 14 + 3*Math.floor(Math.abs((x%40)-20)/4)) return y < 15 ? clay : obsidian;
    return y > 52 + 5*sin(x*.1) ? jade : blue;
  }
  const size = 4, width = 240*size, height = 72*size;
  const data = new Uint8ClampedArray(width*height*4);
  for (let y = 0; y < 72; y++) for (let x = 0; x < 240; x++) {
    const color = motif(x,y), tint = .85+.28*noise(y*240+x);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const index = (y*size+j)*width+(x*size+i+(y%2)*2)%width;
      const light = tint * (i && j ? 1.06 : .76) * (.93+.14*noise(index));
      data[index*4] = (color>>16)*light;
      data[index*4+1] = ((color>>8)&255)*light;
      data[index*4+2] = (color&255)*light;
      data[index*4+3] = 255;
    }
  }
  const texture = new T.DataTexture(new Uint8Array(data.buffer),width,height);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const scopName = "Centro SCOP · Murales de O'Gorman y Chávez Morado";
function scop(T: Three) {
  const k = new Model(), basalt = 0x514b49, turquoise = 0x2c8a8b;
  k.box(0,.1,0,112,.2,86,stone);
  for (let i = -6; i <= 6; i++) k.box(i*8,.21,3,.23,.03,79,basalt);
  // Open colonnade below the continuous mural belt. The upper storeys
  // recede behind sun fins and alternating rows of office glazing.
  function wing(x: number,z: number,width: number,depth: number,turn: number,rows: number) {
    const at = (u: number,y: number,v: number): Point => [x+u*cos(turn)+v*sin(turn),y,z-u*sin(turn)+v*cos(turn)];
    const box = (u: number,y: number,v: number,w: number,h: number,d: number,c: number,kind = 0) =>
      k.box(...at(u,y,v),w,h,d,c,kind,turn);
    const belt = width*.3, top = 5+belt, roof = top+rows*3.25;
    box(0,2.6,0,width-8,4.8,depth-6,0x355461,ROOM);
    box(0,5+belt/2,0,width,belt,depth,basalt);
    box(0,4.95,0,width+1,.46,depth+1,ivory,WASH);
    box(0,top,0,width+1,.46,depth+1,ivory,WASH);
    box(0,(roof+top)/2,0,width-2,roof-top,depth-2,0x6e756d);
    box(0,roof+.22,0,width+.6,.44,depth+.6,ivory,WASH);
    box(0,roof+1.25,0,width*.36,2.1,depth*.45,stone);
    for (const side of sides) {
      const w = width/2*side, d = depth/2*side;
      k.face(0xffffff,MOSAIC,at(-w,5.2,d*1.005),at(w,5.2,d*1.005),at(w,top-.2,d*1.005),at(-w,top-.2,d*1.005));
      // On the returns, carry the pictorial band above a turquoise stone dado.
      box(w,5+belt/2,0,.12,belt-.48,depth,turquoise,WASH);
      k.face(0xffffff,MOSAIC,at(w+.09*side,top-6,d),at(w+.09*side,top-6,-d),
        at(w+.09*side,top-.4,-d),at(w+.09*side,top-.4,d));
      const bays = Math.round(width/3);
      for (let i = 0; i <= bays; i++) {
        const u = (i/bays-.5)*(width-2);
        if (i%2 === 0) {
          box(u,2.5,d-side,.65,4.6,.73,ivory,WASH);
          box(u,5.32,d+side*.24,1.8,.14,.19,amber,LAMP);
        }
        box(u,(top+roof)/2,d-side*.41,.19,roof-top,1.23,ivory,WASH);
        if (i === bays) break;
        const x1 = u+(width-2)/bays;
        for (let j = 0; j < rows; j++) {
          const y = top+j*3.25+.44, v = d-.94*side;
          k.face(0x436373,noise(i+31*j+side*123)>.62 ? ROOM : GLASS,
            at(u,y,v),at(x1,y,v),at(x1,y+2.35,v),at(u,y+2.35,v));
        }
      }
      for (let j = 1; j < rows; j++) box(0,top+j*3.25,d-side*.4,width-1,.27,1.48,ivory);
    }
  }
  wing(0,-29,102,18,0,3);
  for (const side of sides) wing(side*45,10,52,16,-side*PI/2,2);
  // Raised SCOP initials on the plaza ends of the two wings.
  const letters = [
    ["111","100","111","001","111"], ["111","100","100","100","111"],
    ["111","101","101","101","111"], ["111","101","111","100","100"],
  ];
  for (const side of sides) {
    k.box(side*45,23.8,35.2,14.4,5.6,.5,basalt);
    letters.forEach((glyph,i) => glyph.forEach((row,j) => {
      for (let col = 0; col < 3; col++) if (row[col] === "1") {
        k.box(side*45+(4*i+col-7)*.78,23.8+(2-j)*.78,35.55,.74,.74,.26,ivory,WASH);
      }
    }));
  }
  k.box(0,4.21,-16,29,.5,9,ivory,WASH);
  for (const side of sides) {
    k.box(12*side,2.1,-12,.6,3.8,.6,basalt);
    k.box(26*side,.4,13,9,.4,35,basalt);
    k.box(26*side,.63,13,8.5,.08,34.5,0x387f89,GLASS);
    for (let i = 0; i < 6; i++) {
      const z = -2+6*i;
      k.box(20*side,1.96,z,.14,3.5,.14,iron);
      k.box(20*side,3.76,z,.82,.24,.82,amber,LAMP);
    }
  }
  // Concentric steps and a winged bronze beacon in the centre of the forecourt.
  for (let i = 0; i < 4; i++) k.box(0,.36+i*.32,10,16-i*2,.32,13-i*2,i%2 ? ivory : basalt,WASH);
  k.lathe(0,10,[[2.6,1.48],[2.4,2.1],[1.24,7.9],[0,7.9]],8,basalt,WASH);
  k.lathe(0,10,[[1.36,7.9],[1.36,8.29],[0,8.29]],16,amber,LAMP);
  k.ball(0,9.92,10,1.83,20,10,0xb47a35,BRONZE);
  for (const side of sides) for (let i = 0; i < 6; i++) {
    const y = 8.3+i*.49, tip = side*(3.9+i*.94);
    k.face(0x568072,BRONZE,[side,y,10],[tip,y+1.3,10],[tip+side*.52,y+1.86,10],[side,y+.43,10]);
    k.pipe([[side,y,10],[tip,y+1.3,10]],.14,.07,6,0xbd883f,BRONZE);
  }
  return finish(T,scopName,k,mural(T));
}

const cupaName = "Centro Urbano Presidente Alemán (CUPA)";
function cupa(T: Three) {
  const k = new Model(), brick = 0xa54932, white = 0xf7efdf, lawn = 0x73804a;
  k.box(0,.06,0,208,.12,132,0xb8ae99);
  k.box(0,.15,-21,198,.06,79,lawn);
  k.box(0,.15,38,142,.06,48,lawn);

  // Five connected runs. Cutting the ends on constant X planes gives clean
  // mitres on both the acute and obtuse sides of every turn.
  for (let run = 0; run < 5; run++) {
    const slope = (run%2 ? -1 : 1)*31.75/36;
    const at = (u: number,y: number,v: number): Point => [-90+36*run+u,y,-20+slope*(u-18)+v];
    function slab(y: number, h: number, d: number, paint: number, kind: number) {
      for (const side of sides) {
        const z = d*side, x = side > 0 ? 36 : 0, level = side > 0 ? y+h : y;
        k.face(paint,kind,at(0,y,z),at(36,y,z),at(36,y+h,z),at(0,y+h,z));
        k.face(paint,kind,at(0,level,-d),at(36,level,-d),at(36,level,d),at(0,level,d));
        if ((side < 0 && run === 0) || (side > 0 && run === 4)) {
          k.face(paint,kind,at(x,y,-d),at(x,y,d),at(x,y+h,d),at(x,y+h,-d));
        }
      }
    }
    slab(4,.48,9.6,white,WASH);
    slab(4.48,30.72,7.8,run%2 ? 0xb25138 : brick,BRICK);
    slab(35.2,.42,9.6,white,WASH);
    slab(35.62,.32,8.94,0x746b61,0);
    for (const side of sides) {
      const z = 7.86*side;
      for (let i = 0; i < 6; i++) {
        const u = 3+6*i;
        k.box(...at(u,2.1,side*5.6),.83,3.8,.92,white,WASH,-Math.atan(slope));
        k.box(...at(u,3.94,side*7.7),1.74,.14,.3,amber,LAMP,-Math.atan(slope));
      }
      for (let floor = 0; floor < 10; floor++) {
        const y = 4.48+floor*3.07;
        for (let i = 0; i < 12; i++) {
          const u = i*3, seed = run*1000 + floor*24 + i + (side > 0 ? 12 : 0);
          const lit = noise(seed) > .55;
          const color = [0x3b5057,0x506670,0x75878a,0x566767][Math.floor(noise(seed+8051)*4)];
          for (const [a,b] of [[.18,1.08],[1.16,2.82]]) {
            k.face(color,lit ? ROOM : GLASS,at(u+a,y+.73,z),at(u+b,y+.73,z),at(u+b,y+2.57,z),at(u+a,y+2.57,z));
          }
        }
        // Continuous access galleries every third floor, with projecting
        // concrete aprons, a shadow gap below the handrail and thin uprights.
        if (floor%3 === 0) {
          const rail = side*9.51;
          k.face(white,WASH,at(0,y,z),at(36,y,z),at(36,y,rail),at(0,y,rail));
          for (const [base,h] of [[-.15,.87],[.98,.09]]) {
            k.face(white,WASH,at(0,y+base,rail),at(36,y+base,rail),at(36,y+base+h,rail),at(0,y+base+h,rail));
          }
          for (let i = 0; i < 12; i++) {
            const u = 3*i;
            k.face(iron,0,at(u,y+.72,rail),at(u+.08,y+.72,rail),at(u+.08,y+.98,rail),at(u,y+.98,rail));
          }
        } else {
          k.face(stone,0,at(0,y,z),at(36,y,z),at(36,y+.16,z),at(0,y+.16,z));
        }
      }
    }
    const x = -90+run*36, z = -20-18*slope;
    k.box(x,19.55,z,4.2,38.9,10.8,0x973d2e,BRICK);
    k.box(x,39.4,z,4.8,.8,11.4,white,WASH);
    for (const side of sides) {
      k.box(x,19.72,z+side*5.43,2.3,38.3,.18,0x34484c,GLASS);
      for (let i = 0; i < 12; i++) k.box(x,2.4+i*3.06,z+side*5.57,2.28,.22,.12,ivory,WASH);
    }
  }

  // Lower walk-ups frame the shared gardens and recreation courts.
  function walkup(x: number,z: number,turn: number,units: number) {
    const width = units*4;
    const at = (u: number,y: number,v: number): Point => [x+cos(turn)*u+sin(turn)*v,y,z-sin(turn)*u+cos(turn)*v];
    k.box(x,4.67,z,width,9,9.4,brick,BRICK,turn);
    for (let i = 0; i <= 3; i++) {
      const y = .18+3*i;
      k.box(x,y+.14,z,width+.4,.28,10.2,white,WASH,turn);
      if (i === 3) break;
      for (const side of sides) for (let j = 0; j < units; j++) {
        const a = j*4-width/2+.32, b = a+3.36, v = side*4.74;
        k.face(0x495f6c,noise(x+side*91+17*i+j)>.51 ? ROOM : GLASS,
          at(a,y+1,v),at(b,y+1,v),at(b,y+2.54,v),at(a,y+2.54,v));
      }
    }
  }
  walkup(-79,31,PI/2,10);
  walkup(79,26,PI/2,10);
  walkup(0,56,0,13);
  k.box(23,.22,29,37,.1,20,0xb25b3b);
  k.box(-26,.21,30,29,.1,16,ivory);
  k.box(-26,.28,30,27,.07,14,0x369baf,GLASS);
  for (const s of sides) {
    k.box(23,.28,29+s*8.6,34,.025,.12,ivory);
    k.box(23+s*17,.28,29,.12,.025,17.2,ivory);
    k.box(s*48,.2,32,3,.06,59,stone);
  }
  k.box(23,.28,29,.12,.025,17.2,ivory);
  for (let i = 0; i < 24; i++) {
    const x = i < 12 ? -88+i*16 : i < 18 ? -62 : 62;
    const z = i < 12 ? -57 : 8+(i%6)*9;
    const y = 4.6+noise(i)*2;
    k.pipe([[x,.15,z],[x,y,z]],.31,.16,5,0x66503c);
    k.ball(x,y,z,3.8,6,4,i%2 ? 0x60753e : 0x486539,0,1.14);
  }
  return finish(T,cupaName,k);
}

function villa(k: Model) {
  const patina = 0x497066, dark = 0x293e38, bronze = 0x53786a, brass = 0xb09054;
  const z = 6.3;
  for (let i = 0; i < 4; i++) k.box(0,.405+i*.29,z,8-i*.84,.29,5.7-i*.75,i%2 ? ivory : stone,WASH);
  k.box(0,2.68,z,4.5,2.52,2.44,0x957464,WASH);
  k.box(0,4.05,z,4.95,.27,2.91,ivory,WASH);
  k.box(0,4.28,z,4.6,.19,2.6,dark,BRONZE);
  for (const s of sides) {
    k.box(0,2.76,z+s*1.25,2.46,1.28,.09,dark,BRONZE);
    k.disc(0,2.78,z+s*1.31,.46,18,brass,BRONZE,s);
    for (let j = 0; j < 5; j++) k.box((j-2)*.18,2.74,z+s*1.33,.09,.53-Math.abs(j-2)*.11,.04,patina,BRONZE);
  }

  // Local sculpture coordinates start on the bronze plinth. Transform both
  // the sphere and its inverse-scaled normals to model muscles and clothing.
  const p = (x: number,y: number,d: number): Point => [x,4.375+y,z+d];
  function oval(x: number,y: number,d: number,w: number,h: number,b: number,color: number,tilt = 0) {
    const start = k.pos.length, c = cos(tilt), s = sin(tilt);
    k.ball(0,0,0,1,10,6,color,BRONZE);
    for (let i = start; i < k.pos.length; i+=3) {
      const u = k.pos[i], v = k.pos[i+1], t = k.pos[i+2];
      k.pos[i] = x+u*w*c-v*h*s;
      k.pos[i+1] = 4.375+y+u*w*s+v*h*c;
      k.pos[i+2] = z+d+t*b;
      const r = 127/Math.hypot(u/w,v/h,t/b);
      k.nor[i] = (u/w*c-v/h*s)*r;
      k.nor[i+1] = (u/w*s+v/h*c)*r;
      k.nor[i+2] = t/b*r;
    }
  }
  function cast(a: Point,b: Point,r: number,end: number,color = patina) {
    k.pipe([p(...a),p(...b)],r,end,9,color,BRONZE);
  }
  oval(-.1,1.8,0,1.45,.59,.54,patina,.055);
  oval(-1,1.84,0,.66,.68,.56,bronze);
  oval(.87,1.85,0,.63,.78,.52,patina,.23);
  oval(1.17,2.44,0,.51,.95,.41,bronze,-.41);
  oval(1.82,3.02,0,.63,.33,.28,patina,-.64);
  oval(2.21,2.7,0,.23,.2,.24,dark,-.51);
  cast([.72,2.34,0],[1.34,3.44,0],.25,.13,dark);
  k.pipe([p(-1.49,2.08,0),p(-1.86,1.81,.05),p(-2.12,1.04,.18),p(-2.54,.62,.22)],.22,.056,9,dark,BRONZE);
  for (const s of sides) {
    const d = s*.34;
    cast([1.53,3.2,d*.46],[1.47,3.65,d*.59],.112,.015,bronze);
    k.ball(...p(1.89,3.14,s*.258),.057,7,4,dark,BRONZE);
    // One raised foreleg, two staggered hocks and three grounded hooves.
    const hock: Point = [s > 0 ? -1.49 : -1.06,.85,d];
    const heel: Point = [s > 0 ? -1.59 : -.76,.13,d];
    cast([-.99,1.74,d],hock,.31,.126);
    cast(hock,heel,.139,.083);
    oval(heel[0]+.05,.105,d,.18,.108,.13,dark);
    const knee: Point = [s > 0 ? 1.67 : .93,s > 0 ? 1.34 : .83,d];
    const ankle: Point = [s > 0 ? 1.28 : 1.06,s > 0 ? .79 : .13,d];
    cast([.96,1.78,d],knee,.22,.124,bronze);
    cast(knee,ankle,.13,.072);
    oval(ankle[0]+.05,ankle[1]-.026,d,.17,.103,.12,dark,s > 0 ? -.78 : 0);
    k.pipe([p(2.19,2.83,s*.19),p(1.88,2.62,s*.28),p(1.1,2.64,s*.41),p(.49,2.97,s*.2)],.03,.025,6,dark,BRONZE);
    cast([1.57,3.3,s*.24],[2.08,2.63,s*.234],.036,.036,dark);
  }

  oval(-.24,2.33,0,.81,.22,.64,dark);
  oval(-.23,3.09,0,.38,.75,.464,patina,-.09);
  oval(-.12,3.98,0,.267,.36,.264,bronze);
  oval(.117,3.91,0,.093,.067,.19,dark);
  k.lathe(-.12,z,[[0,8.53],[.56,8.54],[.69,8.62],[.68,8.67],[.32,8.61],[.24,8.91],[0,8.93]],20,patina,BRONZE);
  k.lathe(-.12,z,[[.32,8.63],[.305,8.69]],20,brass,BRONZE);
  for (const s of sides) {
    cast([-.32,2.66,s*.27],[.32,2.18,s*.58],.199,.153,bronze);
    cast([.32,2.18,s*.58],[.12,1.58,s*.62],.154,.103,dark);
    oval(.24,1.54,s*.62,.23,.109,.118,dark);
    cast([-.19,3.51,s*.37],[-.08,2.99,s*.57],.165,.135);
    cast([-.08,2.99,s*.57],[.52,2.97,s*.2],.142,.091,bronze);
    k.ball(...p(.52,2.97,s*.2),.105,8,4,bronze,BRONZE);
    cast([-.37,3.62,s*.33],[.036,2.71,s*.31],.069,.07,brass);
  }
}

const parkName = "Parque de los Venados & Monumento a Francisco Villa";
function venados(T: Three) {
  const k = new Model(), cantera = 0xcb966e, grass = 0x66804b;
  k.lathe(0,0,[[24,0],[24,.15],[0,.15]],64,grass);
  k.lathe(0,0,[[23.8,.15],[23.8,.21],[20,.21],[20,.15]],64,stone);
  k.lathe(0,6.3,[[9.85,.15],[9.85,.26],[0,.26]],48,stone,WASH);
  for (const r of [6.6,9.25]) k.lathe(0,6.3,[[r,.27],[r-.23,.27]],48,cantera);
  for (let i = -3; i <= 3; i++) {
    const a = i*tau/10, end = -6.3*cos(a)+Math.sqrt(21*21-(6.3*sin(a))**2);
    const r = (end+9.5)/2;
    k.box(r*sin(a),.185,6.3+r*cos(a),2.18,.089,end-9.5,stone,0,a);
  }
  villa(k);

  // Raked open-air theatre. Leave three aisles between the curved benches.
  const seat = (a: number,r: number,y: number): Point => [sin(a)*r,y,-6.45-cos(a)*r];
  k.lathe(0,-6.45,[[5.8,.15],[5.8,.52],[0,.52]],40,cantera,WASH);
  k.box(0,.58,-3.65,8,.24,3.2,ivory,WASH);
  for (let row = 0; row < 8; row++) {
    const r = 6.4+row*.92, y = .62+row*.38;
    for (let i = 0; i < 32; i++) {
      const a = (i-16)*PI/32, b = (i-15)*PI/32;
      const aisle = i === 7 || i === 15 || i === 23;
      const h = y-(aisle ? .21 : 0);
      k.face(aisle ? stone : 0xa2644d,WASH,seat(a,r,.15),seat(b,r,.15),seat(b,r,h),seat(a,r,h));
      k.face(aisle ? stone : ivory,0,seat(a,r,h),seat(b,r,h),seat(b,r+.92,h),seat(a,r+.92,h));
      if (row === 7) k.face(cantera,WASH,seat(a,r+.92,.15),seat(b,r+.92,.15),seat(b,r+.92,h),seat(a,r+.92,h));
      for (const edge of [a,b]) if (aisle || edge === -PI/2 || edge === PI/2) {
        k.face(cantera,0,seat(edge,r,.15),seat(edge,r+.92,.15),seat(edge,r+.92,y),seat(edge,r,y));
      }
    }
  }
  for (const s of sides) {
    k.box(s*5.35,2.09,-5.82,.24,3.88,.24,iron);
    k.box(s*5.35,4.18,-5.82,1,.34,.66,amber,LAMP);
  }
  // Branching jacarandas alternate with shaded benches and opal park lamps.
  const blooms = [0x7555a4,0x9666c1,0xba8dd9,0x8054b1,0xaa82d3];
  for (let i = 0; i < 12; i++) {
    // Widen the gap on the approach to the statue.
    const a = (i+.5)*tau/12 + (i === 0 ? .1 : i === 11 ? -.1 : 0);
    const x = 18.35*sin(a), z = 18.35*cos(a);
    if (z < -15) continue;
    const h = 4.2+1.54*noise(i);
    k.pipe([[x,.15,z],[x-.18,h*.55,z+.22],[x,h,z]],.3,.132,7,0x594137);
    for (let b = 0; b < 5; b++) {
      const t = b*tau/5+a, dx = 1.76*cos(t), dz = 1.76*sin(t), y = h+noise(i*11+b)*1.8;
      k.pipe([[x-.12,h*.62,z+.16],[x+dx,y,z+dz]],.143,.063,5,0x60483e);
      k.ball(x+dx,y,z+dz,2.19,7,4,blooms[(i+b)%5],0,.78);
    }
    k.ball(x,h+1.82,z,2.36,7,4,0xb594e0,0,.76);
    const lx = 20.46*sin(a+.12), lz = 20.46*cos(a+.12);
    k.lathe(lx,lz,[[.18,.2],[.18,.56],[.08,.82],[.08,3.54]],6,iron);
    k.ball(lx,3.77,lz,.29,7,4,amber,LAMP);
    for (const y of [.53,.79]) {
      const r = y > .6 ? 19.98 : 19.7;
      k.box(r*sin(a),y,r*cos(a),2.78,y > .6 ? .34 : .18,y > .6 ? .14 : .66,0x855338,0,a);
    }
    for (const s of sides) k.box(19.7*sin(a)+s*cos(a),.34,19.7*cos(a)-s*sin(a),.16,.41,.48,iron,0,a);
  }
  return finish(T,parkName,k);
}

export const landmarks = [
  { id: "medalla_milagrosa_candela", replaces: "iglesia_medalla_milagrosa", name: churchName,
    district: "Narvarte", lat: 19.3897, lon: -99.1468, radius: 32, build: medalla },
  { id: "centro_scop_murales", name: scopName,
    district: "Narvarte", lat: 19.3935, lon: -99.1462, heading: -.15, radius: 72, build: scop },
  { id: "centro_urbano_presidente_aleman", replaces: "multifamiliar_cupa", name: cupaName,
    district: "Del Valle", lat: 19.3774, lon: -99.1674, heading: -13*PI/180, radius: 148, build: cupa },
  { id: "venados_monumento_villa", replaces: "parque_de_los_venados", name: parkName,
    district: "Benito Juárez", lat: 19.3728, lon: -99.1580, heading: -7*PI/180, radius: 36, build: venados },
] satisfies V2LandmarkSpec[];

export default landmarks;
