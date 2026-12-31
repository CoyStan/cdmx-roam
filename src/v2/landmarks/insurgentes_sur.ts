import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
type Plan = [number, number];
const { sin, cos, PI } = Math;
const TAU = 2 * PI;
const GLASS = 1, STEEL = 2, LAMP = 3, OFFICE = 4, TERRACE = 5, WALL = 6, SAND = 7, FLOWER = 8;
const silver = 0xc6d5da, charcoal = 0x26323b, ivory = 0xf3e4c4, amber = 0xffcb75;

// Flat planes share Kit's packed colour and normal attributes with the turned parts.
class Model extends Kit {
  face(hex: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(nx,ny,nz), start = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx*scale, ny*scale, nz*scale);
      this.tone.push(hex >> 16, (hex >> 8) & 255, hex & 255, surface);
    }
    this.idx.push(start,start+1,start+2);
    if (d) this.idx.push(start,start+2,start+3);
  }
}

function finish(T: Three, name: string, k: Model) {
  const material = dress(new T.MeshStandardMaterial(), "insurgentes-sur", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vLocal, vPaint, vFace;
      flat varying float vKind;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLocal = position; vPaint = tone.rgb * tone.rgb; vFace = normal;
        vKind = floor(tone.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vLocal, vPaint, vFace;
      flat varying float vKind;
      float surHash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1137,.1378));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .83, metal = 0.;
        if (vKind == ${OFFICE}.) {
          vec2 tangentDir = normalize(vec2(vFace.z, -vFace.x));
          vec2 bay = vec2(dot(vLocal.xz,tangentDir) / 1.78, (vLocal.y - 32.) / 4.);
          vec2 width = max(fwidth(bay), vec2(.0001));
          vec2 edge = .5 - abs(fract(bay) - .5);
          vec2 panes = smoothstep(vec2(.022,.058), vec2(.022,.058) + width, edge);
          float fade = smoothstep(.18, .86, max(width.x,width.y));
          float glass = mix(panes.x * panes.y, .83, fade);
          vec2 cell = floor(bay);
          float seed = surHash(cell);
          float lightOn = step(.65, surHash(vec2(floor(cell.x/3.),cell.y) + floor(vFace.xz*15.)));
          vec3 tint = paint * (.75 + .47 * smoothstep(30.,144.,vLocal.y));
          paint = mix(vec3(.11,.19,.23), tint * mix(.81 + .36*seed,1.,fade), glass);
          glow = mix(vec3(1.,.63,.28), vec3(.56,.81,1.), step(.72,seed))
               * glass * mix(lightOn * (.27 + .65*seed), .19, fade);
          rough = .14; metal = .53;
        } else if (vKind == ${GLASS}.) {
          rough = .17; metal = .36; glow = vec3(.54,.29,.11);
        } else if (vKind == ${STEEL}.) {
          rough = .31; metal = .58;
        } else if (vKind == ${LAMP}.) {
          glow = paint * 3.4;
        } else if (vKind == ${TERRACE}.) {
          float angle = atan(vLocal.x,vLocal.z);
          float aisle = smoothstep(.977,.992,cos(16.*angle));
          paint = mix(paint,vec3(.74,.65,.47),aisle);
          glow = paint * (.32 + .57 * pow(max(0.,cos(8.*angle)),4.));
        } else if (vKind == ${WALL}.) {
          float dx = 5.1 * sin(16.*atan(vLocal.x,vLocal.z));
          float beam = dx / (.34 + .17*vLocal.y);
          glow = paint * vec3(1.,.66,.34) * (.09 + 3.1 * exp(-beam*beam - .09*vLocal.y));
        } else if (vKind == ${SAND}.) {
          float r = length(vLocal.xz);
          paint *= .92 + .16*surHash(floor(vLocal.xz*4.));
          paint = mix(paint, vec3(.96,.88,.71),1.-smoothstep(.07,.17,min(abs(r-21.),abs(r-23.))));
          glow = paint * (.83 - .012*r);
        } else if (vKind == ${FLOWER}.) {
          glow = paint * .52;
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uNight * glow;");
  });
  const group = new T.Group(), mesh = new T.Mesh(k.geometry(), material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group, material };
}

// One texel per tessera. Paint in rows so the canvas and the headless texture
// share the same artwork, including the small variations in the glazed tiles.
function riveraMosaic(T: Three) {
  const w = 512, h = 104, pixels = new Uint8Array(w*h*4);
  const ink = 0x21172c, sea = 0x087d89, jade = 0x38c5a5, blue = 0x204072;
  const gold = 0xffbf30, red = 0xcc3033, orange = 0xef6125, cream = 0xffedc2, clay = 0xbc572c;
  function span(y: number, left: number, right: number, color: number) {
    if (y < 0 || y >= h) return;
    for (let x = Math.max(0,Math.round(left)); x < Math.min(w,Math.round(right)); x++) {
      const at = (y*w+x)*4;
      pixels[at] = color >> 16; pixels[at+1] = color >> 8; pixels[at+2] = color; pixels[at+3] = 255;
    }
  }
  function oval(x: number, y: number, rx: number, ry: number, color: number) {
    for (let j = -ry; j <= ry; j++) {
      const dx = rx * Math.sqrt(1 - (j/ry)**2);
      span(y+j,x-dx,x+dx,color);
    }
  }
  function shape(color: number, ...points: Plan[]) {
    const ys = points.map(p => p[1]), end = Math.max(...ys);
    for (let y = Math.min(...ys); y < end; y++) {
      const cuts: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x0,y0] = points[i], [x1,y1] = points[(i+1)%points.length];
        if ((y0 > y) !== (y1 > y)) cuts.push(x0 + (x1-x0)*(y-y0)/(y1-y0));
      }
      cuts.sort((a,b) => a-b);
      for (let i = 0; i < cuts.length; i += 2) span(y,cuts[i],cuts[i+1],color);
    }
  }
  // The history of Mexican theatre unfolds between two red stage curtains.
  for (let y = 0; y < h; y++) span(y,0,w,y < 64 ? blue : sea);
  for (let i = 0; i < 36; i++) {
    const tip = (a: number): Plan => [256+Math.round(145*cos(a)),49+Math.round(83*sin(a))];
    shape([orange,gold,red,cream][i%4],[256,49],tip(i*TAU/36),tip((i+1)*TAU/36));
  }
  for (const side of [-1,1]) {
    const x = (n: number) => 256 + n*side;
    for (let j = 0; j < 4; j++) {
      const u = 213 + j*12;
      shape(j%2 ? red : 0x8c1739,[x(u-59),0],[x(u+12),0],[x(u+16),104],[x(u-14),104],[x(u+2),54]);
      shape(gold,[x(u-56),0],[x(u-48),0],[x(u+2),54]);
    }
    // Twin masks, one smiling and one sombre, above the audience.
    const m = x(165);
    oval(m,38,31,32,ink);
    oval(m,36,27,29,side > 0 ? cream : jade);
    for (const s of [-1,1]) {
      shape(ink,[m+s*4,28],[m+s*22,23],[m+s*16,35],[m+s*6,34]);
      oval(m+s*12,30,3,2,gold);
    }
    shape(clay,[m,29],[m+6,43],[m-4,43]);
    if (side > 0) shape(ink,[m-16,55],[m,45],[m+16,55],[m,51]);
    else shape(ink,[m-16,46],[m,51],[m+16,46],[m,57]);
    for (let i = 0; i < 7; i++) {
      const u = x(82 + i*23), v = 74 + (i%3)*5;
      oval(u,v+26,19,22,ink);
      oval(u,v+24,15,18,[red,sea,cream,orange][i%4]);
      oval(u,v,10,13,ink); oval(u-side*2,v,8,10,i%2 ? clay : 0xe88c47);
      oval(u-side*4,v-1,2,1,ink);
      if (side < 0) {
        oval(u,v-8,16,4,gold); oval(u,v-12,7,6,gold);
      } else {
        shape(ink,[u-8,v-7],[u-10,v-22],[u+9,v-22],[u+8,v-7]);
        oval(u,v-8,14,3,ink);
      }
    }
  }
  // Cantinflas between the two crowds, with a tilted cap, red scarf and coin.
  oval(256,49,48,48,ink); oval(256,49,44,44,sea);
  shape(ink,[237,55],[205,73],[171,45],[162,56],[204,92],[235,80],
    [232,104],[286,104],[279,76],[310,89],[348,50],[337,42],[306,69],[273,54]);
  shape(0xe68642,[235,62],[204,79],[171,49],[167,55],[204,86],[235,74]);
  shape(0xe68642,[275,61],[308,76],[341,44],[344,49],[309,83],[274,72]);
  oval(168,49,9,8,clay); oval(342,45,9,8,clay);
  oval(343,34,10,10,ink); oval(343,34,8,8,gold); oval(343,34,4,5,orange);
  shape(cream,[238,59],[254,66],[273,57],[282,104],[235,104]);
  shape(red,[235,52],[275,51],[262,66],[277,87],[257,73],[251,84],[248,65]);
  oval(255,36,21,24,ink); oval(255,37,17,20,0xe78c48);
  shape(clay,[256,28],[263,43],[254,42]);
  for (const s of [-1,1]) {
    oval(255+s*8,33,5,4,cream); oval(254+s*8,33,2,3,ink);
    oval(255+s*8,27,6,2,ink); oval(255+s*10,46,3,2,ink);
  }
  shape(ink,[246,47],[254,49],[265,46],[257,53],[252,53]);
  shape(ink,[227,26],[234,10],[264,5],[276,15],[278,25],[259,19]);
  shape(blue,[231,22],[237,12],[264,8],[271,14]);
  let seed = 1953;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    const light = .83 + .26 * (seed >>> 24) / 255;
    for (let c = 0; c < 3; c++) pixels[i+c] = Math.min(255,pixels[i+c]*light);
  }
  const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const ctx = canvas?.getContext("2d");
  let map;
  if (canvas && ctx) {
    canvas.width = w; canvas.height = h;
    const image = ctx.createImageData(w,h);
    image.data.set(pixels); ctx.putImageData(image,0,0);
    map = new T.CanvasTexture(canvas);
  } else {
    map = new T.DataTexture(pixels,w,h);
    map.flipY = true;
  }
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.NearestFilter;
  map.needsUpdate = true;
  return dress(new T.MeshStandardMaterial({ map, roughness: .58 }), "insurgentes-rivera", shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      vec2 tile = vMapUv * vec2(${w}.,${h}.);
      vec2 edge = .5 - abs(fract(tile)-.5);
      vec2 fw = fwidth(tile);
      float grout = (1.-smoothstep(.08,.55,max(fw.x,fw.y))) *
                    (1.-smoothstep(.016,.09,min(edge.x,edge.y)));
      diffuseColor.rgb *= 1. - .49 * grout;`)
      .replace("#include <emissivemap_fragment>", `
        float pool = pow(max(0.,cos(6.2831853 * (vMapUv.x * 9. - .5))), 3.);
        totalEmissiveRadiance += uNight * diffuseColor.rgb * vec3(1.,.73,.44)
          * (.94 + pool * 1.6 * exp(-2.4 * vMapUv.y));`);
  });
}

const theaterName = "Teatro de los Insurgentes";
function theater(T: Three) {
  const k = new Model(), plaster = 0xd7c2a0, stone = 0x69504a;
  const front = (x: number) => 23 - 5*(x/24)**2;
  for (let i = 0; i < 3; i++) {
    k.box(0,.09+.18*i,3,51-i*.8,.18,53-i*.8,plaster);
  }
  k.box(0,8.97,-19,32,17.94,17,stone);
  k.box(0,18.12,-19,32.6,.36,17.6,plaster);
  k.box(0,2.67,-.5,40,4.26,32,0x285063,GLASS);
  k.box(0,10.2,.65,48,10.8,34.3,plaster);
  k.box(0,15.72,.55,48.3,.24,34.5,ivory);
  for (const s of [-1,1]) {
    k.box(21.7*s,2.64,0,3.4,4.3,32,stone);
    k.box(23.97*s,10.23,17.92,.06,10.4,.24,plaster);
    for (let i = 0; i < 11; i++) {
      k.box(24.04*s,10.15,-15+i*3.1,.24,10.6,.38,stone);
    }
    k.box(15*s,2.54,17.3,6,4,3.6,stone);
    k.box(15*s,2.75,19.13,5.5,1.8,.1,0x734232,GLASS);
    k.box(15*s,1.8,19.42,5.8,.16,.7,ivory);
  }
  for (let i = -9; i <= 9; i++) {
    k.box(i*2,2.64,15.6,.13,4.18,.24,silver,STEEL);
    if (i%2 === 0) k.lathe(i*2.6,19,[[.28,.54],[.38,4.25]],10,ivory);
  }
  // Sweep the marquee and coping along the same curve as the tesserae.
  function slab(back: number, depth: number, bottom: number, top: number, color: number) {
    for (let i = 0; i < 36; i++) {
      const p = (j: number, y: number, outside: boolean): Point => {
        const x = j*48/36-24;
        return [x,y,outside ? front(x)+depth : back];
      };
      const a = p(i,bottom,true), b = p(i+1,bottom,true), c = p(i+1,top,true), d = p(i,top,true);
      const e = p(i,bottom,false), f = p(i+1,bottom,false), g = p(i+1,top,false), h = p(i,top,false);
      k.face(color,0,a,b,c,d);
      k.face(color,0,d,c,g,h);
      k.face(color,0,e,f,b,a);
      k.face(color,0,f,e,h,g);
      if (i === 0) k.face(color,0,e,a,d,h);
      if (i === 35) k.face(color,0,b,f,g,c);
    }
  }
  slab(15,4.7,4.15,5.03,0x492937);
  slab(17.8,.23,15.43,15.84,ivory);
  for (let i = 0; i < 9; i++) {
    const x = (i-4)*48/9, a = Math.atan(10*x/(24*24));
    k.box(x,5.11,front(x)+1.1,1.6,.22,.48,charcoal,STEEL,a);
    k.box(x,5.24,front(x)+1.1,1.5,.07,.35,amber,LAMP,a);
  }
  // Luminous channel lettering follows the bowed fascia, even at the ends.
  const letters: Record<string, string[]> = {
    T: ["0828","1810"], E: ["28080020","0424"], A: ["001820","0424"],
    R: ["0008282404","1420"], O: ["0008282000"], D: ["00081827211000"],
    L: ["080020"], S: ["280804242000"], I: ["0828","1810","0020"],
    N: ["00082028"], U: ["08002028"], G: ["280800202414"],
  };
  const title = "TEATRO DE LOS INSURGENTES";
  for (let i = 0; i < title.length; i++) {
    for (const stroke of letters[title[i]] ?? []) {
      const point = (j: number): Point => {
        const x = (i-(title.length-1)/2)*1.05 + (Number(stroke[j])-1)*.29;
        return [x,4.29+Number(stroke[j+1])*.075,front(x)+4.77];
      };
      for (let j = 2; j < stroke.length; j += 2) {
        k.pipe([point(j-2),point(j)],.055,.055,5,amber,LAMP);
      }
    }
  }
  const { group } = finish(T,theaterName,k);
  const wall = new T.PlaneGeometry(48,10.4,36,1);
  const pos = wall.getAttribute("position");
  for (let i = 0; i < pos.count; i++) pos.setZ(i,front(pos.getX(i))+.03);
  wall.computeVertexNormals();
  const mural = new T.Mesh(wall,riveraMosaic(T));
  mural.name = "Diego Rivera · Historia del teatro en México";
  mural.position.y = 10.23;
  mural.receiveShadow = true;
  group.add(mural);
  return { group };
}

const ringName = "Plaza de Toros México";
function bullring(T: Three) {
  const k = new Model(), concrete = 0xb8afa0, crimson = 0xb31129;
  const ring = (profile: Plan[], color: number, kind = 0) => k.lathe(0,0,profile,64,color,kind);
  ring([[85,0],[85,.21],[0,.21]],0xd5b993);
  ring([[27,.24],[0,.24]],0xe4ad61,SAND);
  // Callejón between the red timber boards and the first row of barreras.
  ring([[27.45,.21],[27.45,1.88],[27,1.88],[27,.21]],crimson,TERRACE);
  ring([[27.52,1.87],[27.52,2],[26.94,2],[26.94,1.87]],ivory);
  ring([[30.8,2.12],[30.2,2.12],[30.2,.21]],crimson,TERRACE);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2 + PI/8;
    k.box(26.6*sin(a),1.15,26.6*cos(a),4.4,1.82,.28,crimson,TERRACE,a);
    k.box(26.6*sin(a),2.12,26.6*cos(a),4.5,.14,.34,ivory,0,a);
  }
  // Two banks, separated by a concourse and the shaded entrances below the upper tier.
  for (let i = 0; i < 20; i++) {
    const r = 30.8 + 2.4*i + (i >= 10 ? 3 : 0), y = 2.12 + .55*i + (i >= 10 ? 1.6 : 0);
    ring([[r+2.4,y+.55],[r+2.4,y],[r,y]], [0xaea89f,0xcac3b6,0xbfb7aa][i%3],TERRACE);
  }
  ring([[57.8,9.22],[57.8,7.62],[54.8,7.62]],0x726c65,TERRACE);
  ring([[82.2,.21],[82.2,14.72],[81.8,14.72]],concrete,WALL);
  for (const y of [5.2,10.1,14.72]) ring([[82.1,y-.35],[83.5,y],[83.5,y+.4],[81.8,y+.4]],ivory,WALL);
  ring([[83.5,15.12],[83.5,15.85],[81.8,15.85],[81.8,14.72]],crimson,TERRACE);
  for (let i = 0; i < 32; i++) {
    const a = i*TAU/32;
    const box = (r: number, y: number, w: number, h: number, d: number, color: number, kind = 0) =>
      k.box(r*sin(a),y,r*cos(a),w,h,d,color,kind,a);
    box(82.5,7.3,1.45,14.6,1.8,ivory,WALL);
    box(84,.43,1.6,.44,.8,charcoal,STEEL);
    box(84,.69,1.33,.09,.65,amber,LAMP);
    if (i%2) {
      box(57.3,8.44,4.3,1.7,1.24,charcoal);
      box(57.1,9.36,5.1,.26,1.75,ivory);
      box(82.9,2.51,6.3,4.6,.35,0x482431);
      box(83.2,4.86,7.5,.49,1.1,crimson);
    }
    if (i%4 === 0) {
      box(82.6,18.2,.56,5.6,.63,charcoal,STEEL);
      box(82.6,21.3,7.6,2.4,.7,charcoal,STEEL);
      for (let j = -2; j <= 2; j++) {
        k.box(82.15*sin(a)+j*1.46*cos(a),21.3,82.15*cos(a)-j*1.46*sin(a),
          1.23,1.93,.28,0xfff2cc,LAMP,a,-.22);
      }
    }
  }
  const { group } = finish(T,ringName,k);
  return { group };
}

const towerName = "Torre Manacar";
function manacar(T: Three) {
  const k = new Model();
  // The shopping centre follows the oblique street corner. The offices rake
  // out over the narrow end of the podium and taper on the other three sides.
  const base: Plan[] = [[-8,39],[6,39],[21,34],[33,27],[47,-24],[-28,-60],[-56,-6]];
  const foot: Plan[] = [[7,41],[21,37],[42,-19],[-45,-2]];
  const crown: Plan[] = [[15,62],[26,59],[22,0],[-12,9]];
  function podium(y: number, scale: number): Point[] {
    return base.map(([x,z]) => [x*scale,y,z*scale]);
  }
  function cap(points: Point[], center: Point, color: number) {
    points.forEach((a,i) => k.face(color,STEEL,center,a,points[(i+1)%points.length]));
  }
  function band(lo: Point[], hi: Point[], color: number, kind: number) {
    lo.forEach((a,i) => {
      const next = (i+1)%lo.length;
      k.face(color,kind,a,lo[next],hi[next],hi[i]);
    });
  }
  band(podium(0,1),podium(.48,1),0x938d88,0);
  cap(podium(.48,1),[0,.48,0],0xc2b7a8);
  band(podium(.48,.94),podium(8,.94),0x264558,GLASS);
  for (let i = 0; i < base.length; i++) {
    const [x,z] = base[i], [u,v] = base[(i+1)%base.length];
    const n = Math.ceil(Math.hypot(u-x,v-z)/4);
    for (let j = 0; j < n; j++) {
      const cx = x+(u-x)*j/n, cz = z+(v-z)*j/n;
      k.pipe([[cx*.95,.48,cz*.95],[cx*.98,8,cz*.98]],.24,.45,6,silver,STEEL);
    }
  }
  for (let i = 0; i < 3; i++) {
    const y = 8+i*8;
    band(podium(y,i === 0 ? .94 : .994),podium(y,1),charcoal,STEEL);
    band(podium(y,1),podium(y+1.25,1),charcoal,STEEL);
    band(podium(y+1.25,1),podium(y+1.44,1),amber,LAMP);
    band(podium(y+1.44,1),podium(y+8,.994),0x50798b,OFFICE);
  }
  cap(podium(32,.994),[0,32,0],0x87999f);
  k.box(-7,33.6,-26,30,3.2,17,0x78919c,STEEL,-.44);
  for (let j = 0; j < 6; j++) {
    k.box(-7+(j-2.5)*4,35.34,-26+(j-2.5)*1.9,3,.28,13,charcoal,STEEL,-.44);
  }
  const pt = (i: number, roof: boolean): Point => {
    const [x,z] = (roof ? crown : foot)[i];
    return [x,roof ? 144 : 32,z];
  };
  const mix = (a: Point, b: Point, t: number): Point =>
    [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  const tints = [0x89b8ce,0x40789b,0x6798b3,0x548dab];
  for (let i = 0; i < 4; i++) {
    const j = (i+1)%4, a = pt(i,false), b = pt(j,false), c = pt(j,true), d = pt(i,true);
    k.face(tints[i],OFFICE,a,b,c);
    k.face([0xa6cadb,0x79a9bd,0x5284a2,0x91b9cc][i],OFFICE,a,c,d);
    k.pipe([a,d],.52,.32,8,silver,STEEL);
    k.pipe([a,c],.26,.26,6,silver,STEEL);
    k.pipe([d,c],.4,.4,6,silver,STEEL);
    // Break the spandrel at the diagonal to keep it flush on both facets.
    for (let floor = 1; floor < 28; floor++) {
      const t = floor/28, r = floor%7 === 0 ? .29 : .115;
      k.pipe([mix(a,d,t),mix(a,c,t),mix(b,c,t)],r,r,5,floor%7 ? silver : charcoal,STEEL);
    }
    k.ball(d[0],144.32,d[2],.27,6,3,0xff3821,LAMP);
  }
  cap(foot.slice().reverse().map(([x,z]) => [x,32,z]),[4,32,17],charcoal);
  cap(crown.map((_,i) => pt(i,true)),[12,144,30],0x425d70);
  const { group } = finish(T,towerName,k);
  return { group };
}

const parkName = "Parque Hundido · Reloj Floral";
function floralClock(T: Three) {
  const garden = new Model(), dial = new Model();
  const stone = 0xc8b99c, turf = 0x27603a, brass = 0xe3ac40;
  // Keep the sunken court above the street mesh by raising the planted banks.
  garden.lathe(0,0,[[16.2,0],[14.4,1.68],[12.8,1.68],[9,.14],[0,.14]],64,0x629339);
  garden.lathe(0,0,[[9.4,.32],[9.4,.45],[9,.45],[9,.21],[5.7,.21]],64,stone);
  garden.lathe(0,0,[[14.4,1.68],[14.4,1.75],[12.8,1.75]],64,stone);
  for (let j = 0; j < 4; j++) {
    const a = j*PI/2;
    for (let i = 0; i < 8; i++) {
      const r = 9.27+i*.48;
      garden.box(r*sin(a),.22+i*.19,r*cos(a),2.45,.4,.5,i%2 ? stone : ivory,0,a);
    }
    for (const s of [-1,1]) {
      const x = 12.4*sin(a)+s*1.6*cos(a), z = 12.4*cos(a)-s*1.6*sin(a);
      garden.box(x,1.99,z,.32,.93,.32,charcoal,STEEL,a);
      garden.box(x,2.46,z,.33,.31,.33,amber,LAMP,a);
    }
  }
  for (let i = 0; i < 32; i++) {
    if (i%8 === 0) continue;
    const a = i*TAU/32;
    garden.ball(11.44*sin(a),1.12,11.44*cos(a),1.28,7,4,i%3 ? 0x377932 : 0x8eb941,0,.72);
    if (i%2 === 0 || cos(a) > .78) continue;
    const x = 14.6*sin(a), z = 14.6*cos(a), y = 4.4+.55*sin(i*7);
    garden.pipe([[x,1.08,z],[x,y,z]],.26,.12,6,0x6d4c35);
    garden.ball(x,y,z,1.78,8,5,i%5 ? 0x235f37 : 0x7459a8,0,1.18);
    garden.ball(x+.85,y+.76,z-.25,1.35,7,4,i%5 ? 0x498434 : 0xa688d2);
  }

  const tilt = .42, height = 2.66;
  const foot = (i: number, top: boolean): Point => {
    const a = i*TAU/64, z = 5.55*cos(a);
    return [5.55*sin(a),top ? height - .22*cos(tilt) - z*sin(tilt) : .14,z*cos(tilt) - .22*sin(tilt)];
  };
  for (let i = 0; i < 64; i++) {
    garden.face(i%2 ? 0x3d6330 : 0x487836,0,foot(i,false),foot(i+1,false),foot(i+1,true),foot(i,true));
  }
  dial.lathe(0,0,[[5.65,-.26],[5.65,.04],[5.48,.04],[5.48,0],[0,0]],64,turf,FLOWER);
  dial.lathe(0,0,[[5.66,-.22],[5.66,-.04],[5.45,-.04]],64,stone);
  dial.lathe(0,0,[[4.74,.025],[4.65,.025]],64,brass,FLOWER);
  dial.lathe(0,0,[[3.42,.025],[3.35,.025]],64,ivory,FLOWER);

  // Two borders of marigolds and begonias surround a twelve-lobed rosette.
  const colors = [0xf74849,0xffb31b,0xffec9e,0xdf2970];
  function blossom(x: number, z: number, r: number, color: number) {
    const petal = (a: number, scale: number): Point => [x+r*scale*sin(a),.09,z+r*scale*cos(a)];
    for (let i = 0; i < 5; i++) {
      const a = i*TAU/5;
      dial.face(color,FLOWER,[x,.23,z],petal(a-.58,.56),petal(a,1),petal(a+.58,.56));
    }
    dial.lathe(x,z,[[r*.31,.235],[0,.235]],5,0xffde52,FLOWER);
  }
  for (let i = 0; i < 72; i++) {
    const a = i*TAU/72;
    blossom(5.11*sin(a),5.11*cos(a),.36,colors[Math.floor(i/3)%4]);
  }
  for (let i = 0; i < 12; i++) {
    const a = i*TAU/12;
    for (let j = 0; j < 5; j++) {
      const t = a+(j-2)*.113, r = 3.02-.16*(j-2)**2;
      blossom(r*sin(t),r*cos(t),.32,colors[(i+j%2)%4]);
    }
    for (let j = 0; j < 3; j++) {
      const r = 1.95-j*.52;
      blossom(r*sin(a),r*cos(a),.4,colors[(i+2)%4]);
    }
  }
  // Face the dial towards +Z, with XII at the high edge.
  for (let i = 0; i < 60; i++) {
    const a = -i*TAU/60;
    dial.box(-4.49*sin(a),.07,-4.49*cos(a),i%5 ? .055 : .14,.1,i%5 ? .14 : .29,ivory,FLOWER,a);
  }
  const numerals = ["XII","I","II","III","IV","V","VI","VII","VIII","IX","X","XI"];
  numerals.forEach((numeral,i) => {
    const a = -i*TAU/12;
    for (let j = 0; j < numeral.length; j++) {
      const letter = numeral[j], offset = (j-(numeral.length-1)/2)*.35;
      for (const s of letter === "I" ? [0] : [-1,1]) {
        const x = offset + (letter === "V" ? s*.08 : 0);
        dial.box(x*cos(a)-3.9*sin(a),.09,-x*sin(a)-3.9*cos(a),.087,.13,.61,ivory,FLOWER,a-s*.31);
      }
    }
  });
  function hand(a: number, length: number, w: number, y: number) {
    const point = (r: number, offset: number, lift: number): Point =>
      [r*sin(a)+offset*cos(a),y+lift,-r*cos(a)+offset*sin(a)];
    for (const edge of [true,false]) {
      const width = edge ? w+.075 : w, dy = edge ? 0 : .035;
      dial.face(edge ? charcoal : ivory,FLOWER,point(-.73,0,dy),point(.62,width,dy),
        point(length,0,dy),point(.62,-width,dy));
    }
  }
  hand(-1.01,2.84,.22,.39);
  hand(PI/3,4.3,.16,.48);
  dial.lathe(0,0,[[.35,0],[.35,.56],[.24,.64],[0,.64]],16,brass,STEEL);
  const { group, material } = finish(T,parkName,garden);
  const face = new T.Mesh(dial.geometry(),material);
  face.name = "Reloj Floral";
  face.rotation.x = tilt;
  face.position.y = height;
  face.receiveShadow = true;
  group.add(face);
  return { group };
}

export const landmarks = [
  { id: "teatro_insurgentes", replaces: "teatro_insurgentes", name: theaterName, district: "San José Insurgentes", lat: 19.3611, lon: -99.1819, radius: 41, heading: 72.5 * Math.PI / 180, build: theater },
  { id: "plaza_toros_mexico", replaces: "plaza_toros_mexico", name: ringName, district: "Ciudad de los Deportes", lat: 19.3836, lon: -99.1802, radius: 86, build: bullring },
  { id: "torre_manacar", replaces: "torre_manacar", name: towerName, district: "Insurgentes Mixcoac", lat: 19.3694, lon: -99.1817, radius: 68, build: manacar },
  { id: "parque_hundido_reloj", replaces: "parque_hundido_reloj", name: parkName, district: "Extremadura Insurgentes", lat: 19.3788, lon: -99.1782, radius: 17, build: floralClock },
] satisfies V2LandmarkSpec[];

export default landmarks;
