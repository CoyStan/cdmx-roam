import { Color } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
type Plan = [number, number][];
const { PI, cos, sin } = Math;
const METAL = 1, LAMP = 2, LOBBY = 3, STONE = 4, OFFICE = 5, HOTEL = 6, CURVE = 7;
const bronze = 0xba8752, silver = 0xc7d6dd, steel = 0x566a75, iron = 0x273138;
const honey = 0xffbc63, ice = 0x9bdfff, limestone = 0xddc7a5, cream = 0xf9e8c9;
const sides = [-1, 1];

// Rings run from left to right across the +Z elevation, then around the back.
function ring(plan: Plan, y: number): Point[] {
  return plan.map(([x,z]) => [x,y,z]);
}

class Tower extends Kit {
  private tint = new Color();

  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(x,y,z), i = this.pos.length/3;
    const rgb = this.tint.setHex(hex).toArray().map(v => Math.round(Math.sqrt(v)*255));
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(x*scale,y*scale,z*scale);
      this.tone.push(...rgb,kind);
    }
    this.idx.push(i,i+1,i+2);
    if (d) this.idx.push(i,i+2,i+3);
  }

  // Convex shells with exposed soffits, including slanted roof planes.
  shell(base: Point[], top: Point[], colors: number[], kind: number, soffit = true) {
    for (let i = 0; i < base.length; i++) {
      const j = (i+1)%base.length;
      this.face(colors[i%colors.length],kind,base[i],base[j],top[j],top[i]);
      if (i && j) {
        this.face(steel,METAL,top[0],top[i],top[j]);
        if (soffit) this.face(iron,METAL,base[0],base[j],base[i]);
      }
    }
  }

  rim(points: Point[], r: number, hex: number, kind: number) {
    for (let i = 0; i < points.length; i++) {
      this.pipe([points[i],points[(i+1)%points.length]],r,r,6,hex,kind);
    }
  }
}

function assemble(T: Three, k: Tower, name: string) {
  const material = dress(new T.MeshStandardMaterial(), "reforma-angel-skyline", shader => {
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
      float suiteSeed(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1137,.1099));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vTint, glow = vec3(0.);
        float rough = .81, metal = 0.;
        if (vKind >= ${OFFICE}. && abs(vSide.y) < .6) {
          bool hotel = vKind >= ${HOTEL}.;
          bool curved = vKind == ${CURVE}.;
          float along = dot(vLocal.xz, normalize(vec2(vSide.z,-vSide.x)));
          vec2 grid = vec2(along / 1.65, (vLocal.y - 10.) / 4.);
          if (hotel) grid = vec2(along / 1.55, (vLocal.y - 18.) / 4.);
          if (curved) grid = vec2(atan(vLocal.x,vLocal.z+78.) / .025, (vLocal.y-12.) / 3.4);
          vec2 fw = max(fwidth(grid), vec2(.001));
          vec2 edge = .5 - abs(fract(grid) - .5);
          vec2 bar = vec2(.022, curved ? .104 : .059);
          vec2 pane = smoothstep(bar, bar+fw, edge);
          float fade = smoothstep(.18,.94,max(fw.x,fw.y));
          vec2 cell = floor(grid);
          vec2 side = floor(vSide.xz * 8. + .5);
          float seed = suiteSeed(cell + side);
          float room = suiteSeed(vec2(floor(cell.x / (hotel ? 2. : 4.)),cell.y) + side);
          float lit = step(hotel ? .41 : .64,room);
          vec3 lamp = hotel ? vec3(1.,.54,.21) : mix(vec3(.54,.79,1.),vec3(1.,.61,.22),step(.72,room));
          // Warm suites come on in groups at dusk. At night the full
          // mix of occupied offices and hotel rooms takes over.
          float early = (1. - smoothstep(.16, .65, uNight)) * step(.78, room);
          lamp += early * vec3(3.2, 1.37, .39);
          float blind = smoothstep(.22,.27,fract(grid.y) + .44*seed);
          float reflection = .72 + .42*seed + .23*smoothstep(10.,160.,vLocal.y);
          paint = mix(vec3(.033,.051,.069),paint*reflection,pane.x*pane.y*(.76+.24*blind));
          paint = mix(paint,.89*vTint,fade);
          glow = lamp * mix(pane.x*pane.y*lit*(.34+.56*seed)*blind,hotel ? .26 : .16,fade);
          rough = .16;
          metal = .39;
        } else if (vKind == ${METAL}.) {
          rough = .3; metal = .54;
        } else if (vKind == ${LAMP}.) {
          glow = paint * 3.1;
        } else if (vKind == ${LOBBY}.) {
          rough = .18; metal = .29;
          glow = vec3(.71,.38,.14);
        } else if (vKind == ${STONE}.) {
          glow = paint * vec3(.55,.31,.13) * exp(-.09*vLocal.y);
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new T.Group(), mesh = new T.Mesh(k.geometry(),material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

// Three arched entrances, carved surrounds and wrought-iron French balconies.
function townhouse(k: Tower) {
  const sand = 0xb69976, glazing = 0x30404a;
  k.box(0,6.4,25.5,17.6,12,11,limestone,STONE);
  for (const [y,w,h] of [[.75,18,.7],[5.69,18.2,.38],[10.93,18,.24],[11.4,18.6,.38],[12.5,18.2,.23]]) {
    k.box(0,y,25.5,w,h,w-6.4,sand,STONE);
    k.box(0,y+h/2,25.5,w+.12,.12,w-6.28,cream,STONE);
  }
  for (const x of [-8,-2.6,2.6,8]) {
    for (let j = 0; j < 9; j++) k.box(x,.75+j*.55,31.14,1.05,.5,.38,limestone,STONE);
    k.box(x,8.34,31.13,.74,4.9,.46,cream,STONE);
    for (const y of [6.14,10.54]) k.box(x,y,31.21,1.1,.37,.66,sand,STONE);
    k.box(x,12.75,31.04,.86,.82,.86,limestone,STONE);
    k.ball(x,13.26,31.04,.31,8,4,cream,STONE);
  }
  for (const x of [-5.3,0,5.3]) {
    const r = x ? 1.37 : 1.72;
    k.box(x,1.95,31.18,2*r,3.1,.44,glazing,LOBBY);
    const arch = (j: number, radius: number, z: number): Point =>
      [x+radius*cos(j*PI/12),3.5+radius*sin(j*PI/12),z];
    for (let i = 0; i < 12; i++) {
      k.face(glazing,LOBBY,[x,3.5,31.4],arch(i,r,31.4),arch(i+1,r,31.4));
      k.face(i%2 ? cream : limestone,STONE,arch(i,r,31.68),arch(i,r+.36,31.68),
        arch(i+1,r+.36,31.68),arch(i+1,r,31.68));
      k.face(limestone,STONE,arch(i,r+.36,31),arch(i+1,r+.36,31),arch(i+1,r+.36,31.68),arch(i,r+.36,31.68));
      k.face(sand,STONE,arch(i,r,31.4),arch(i,r,31.68),arch(i+1,r,31.68),arch(i+1,r,31.4));
      if (i && i%3 === 0) k.pipe([[x,3.5,31.44],arch(i,r,31.44)],.05,.05,5,bronze,METAL);
    }
    k.box(x,3.5+r+.17,31.59,.45,.58,.43,cream,STONE);
    k.box(x,1.95,31.44,.11,3.1,.12,bronze,METAL);
    k.box(x,3.5,31.44,2*r,.13,.12,bronze,METAL);
    k.box(x,8.13,31.08,2.64,3.65,.22,glazing,LOBBY);
    for (const s of sides) {
      k.box(x+s*(r+.18),1.95,31.34,.36,3.1,.68,cream,STONE);
      k.box(x+s*1.46,8.16,31.23,.28,3.95,.52,cream,STONE);
      k.box(x+s*.45,8.16,31.23,.085,3.76,.13,bronze,METAL);
      k.box(x+s*1.68,6.91,31.92,.08,1.05,1.37,iron,METAL);
    }
    k.box(x,9.15,31.24,2.7,.1,.14,bronze,METAL);
    k.box(x,10.15,31.23,3.64,.34,.8,cream,STONE);
    k.box(x,6.23,31.84,3.76,.28,1.84,limestone,STONE);
    for (let j = -7; j <= 7; j++) k.box(x+j*.24,6.91,32.6,.067,1.1,.07,iron,METAL);
    for (const y of [6.59,7.36,7.49]) k.box(x,y,32.6,3.48,.08,.11,iron,METAL);
  }
  k.face(cream,STONE,[-3.6,12.6,31.65],[3.6,12.6,31.65],[0,14.42,31.65]);
  for (const s of sides) {
    k.pipe([[s*3.62,12.6,31.65],[0,14.45,31.65]],.18,.18,6,sand,STONE);
    for (const z of [22,25.5,29]) for (const y of [3,8.2]) {
      k.box(s*8.82,y,z,.12,3,1.82,glazing,LOBBY);
      k.box(s*8.93,y+1.6,z,.32,.26,2.33,cream,STONE);
    }
  }
  k.disc(0,13.26,31.69,.45,16,bronze,METAL);
}

function sofitel(T: Three) {
  const k = new Tower();
  k.box(0,.2,0,19.6,.4,67,0xb2a596);
  k.box(0,9,-5.5,16.8,17.2,51,0x274454,LOBBY);
  townhouse(k);
  // Bronze portal suspended above the 1938 house, with a recessed glass spine.
  k.box(0,17.59,-3,18.8,.82,57,bronze,METAL);
  k.box(0,88,-3,18,140,55.8,0x31576a,HOTEL);
  for (const s of sides) {
    for (let j = -9; j <= 9; j++) {
      k.box(s*9.07,88,-3+j*3.1,.49,140,j%3 ? .14 : .43,bronze,METAL);
    }
    for (let j = -2; j <= 2; j++) k.box(j*3.1,88,-3+s*27.96,.18,140,.39,bronze,METAL);
    for (const z of [-30.94,24.94]) {
      k.box(s*8.82,88,z,.94,140,.84,bronze,METAL);
      k.box(s*8.82,88,z+Math.sign(z)*.44,.14,140,.09,0xd59d59,LAMP);
    }
    for (let z = -29; z < 20; z += 4) k.box(s*8.45,8.8,z,.41,16.8,.34,bronze,METAL);
    k.box(s*9.18,88,-7,.62,140,3.3,iron,METAL);
    for (const z of [-8.64,-5.36]) k.box(s*9.53,88,z,.22,140,.25,bronze,METAL);
  }
  for (const y of [50,102,146,157.6]) k.box(0,y,-3,18.7,.63,56.5,bronze,METAL);

  // Sky Bar opens toward Reforma beneath a cantilevered, slatted pergola.
  k.box(0,158,-2,19.6,.76,59,iron,METAL);
  k.box(0,158.41,-2,19.64,.18,59.1,honey,LAMP);
  k.box(0,163.5,-10,17.6,10,41,0x3c626c,LOBBY);
  k.box(0,169.25,-10,18.9,1.5,42.8,bronze,METAL);
  for (let j = 0; j <= 12; j++) k.box(0,164.7,10.8+j*1.26,19,.37,.47,bronze,METAL);
  for (const s of sides) {
    k.box(s*9,164.34,18.3,.48,.42,16.6,honey,LAMP);
    k.box(s*9,159.12,18.9,.21,1.24,17.1,0x7dabad,METAL);
    for (const z of [12,24]) k.box(s*9,161.44,z,.36,5.88,.36,bronze,METAL);
    for (const z of [14,18,22]) {
      k.box(s*7.8,158.95,z,1.6,.9,3.3,iron,METAL);
      k.ball(s*7.8,159.7,z,.87,8,5,0x528046,0,1.4);
      k.ball(s*5.8,162.9,z,.4,8,5,honey,LAMP);
      k.box(s*5.8,163.92,z,.065,1.38,.065,bronze,METAL);
    }
    for (let z = -29; z <= 9; z += 3.8) k.box(s*8.87,163.5,z,.42,10,.23,bronze,METAL);
  }
  k.box(0,159.08,27.28,18.24,1.16,.22,0x7dabad,METAL);
  k.box(0,159.71,27.28,18.46,.16,.29,honey,LAMP);
  k.box(0,164.35,26.18,18.5,.4,.43,honey,LAMP);
  k.box(0,159.15,14,10,1.3,1.85,bronze,METAL);
  k.box(0,159.9,14,10.5,.2,2.2,honey,LAMP);
  for (let j = -3; j <= 3; j++) k.lathe(j*1.38,16,[[.13,158.5],[.13,159.2],[.47,159.2],[.47,159.4],[0,159.4]],8,iron,METAL);
  return assemble(T,k,"Sofitel Mexico City Reforma");
}

function latino(T: Three) {
  const k = new Tower();
  k.box(0,.2,0,51,.4,44,0x9a9994);
  k.box(0,5,0,43,9.2,32,0x264a60,LOBBY);
  for (const s of sides) {
    for (let x = -20; x <= 20; x += 4) k.box(x,5,s*16.13,.44,9.2,.66,silver,METAL);
    for (const x of [-21,21]) {
      k.pipe([[x,.4,s*17],[x*.7,10,s*17]],.7,.47,8,silver,METAL);
    }
    k.box(0,5.8,s*18.8,21,.53,6.3,steel,METAL);
    k.box(0,5.67,s*21.98,20.8,.22,.15,ice,LAMP);
  }
  k.box(0,9.62,0,50,.76,39.5,steel,METAL);

  // The long bevel and the west shoulder recede in three unequal steps.
  const plan = (step: number): Plan => {
    const x = -24+step*5, z = 18.5-step*1.35;
    return [[x+6,z],[14,z],[24,z-10],[24,-13],[18,-18.5],[x+3,-18.5],[x,-15.5],[x,z-6]];
  };
  const heights = [10,114,142,162,174];
  for (let level = 0; level < 4; level++) {
    const shape = plan(level), lo = heights[level], hi = heights[level+1];
    const base = ring(shape,lo), roof = ring(shape,hi);
    k.shell(base,roof,[0x427ca0,0x85bdd1,0x295783,0x679abb],OFFICE,level === 0);
    k.rim(roof,.43,silver,METAL);
    for (let i = 0; i < shape.length; i++) {
      const [x,z] = shape[i], [xx,zz] = shape[(i+1)%shape.length];
      const yaw = Math.atan2(z-zz,xx-x);
      const bays = Math.max(1,Math.round(Math.hypot(xx-x,zz-z)/3.3));
      for (let j = 0; j < bays; j++) {
        const px = x+(xx-x)*j/bays, pz = z+(zz-z)*j/bays;
        k.box(px,(lo+hi)/2,pz,j ? .26 : .72,hi-lo,j ? .89 : 1.21,silver,METAL,yaw);
        if (!j && (i === 1 || i === 5)) {
          k.box(px+.63*sin(yaw),(lo+hi)/2,pz+.63*cos(yaw),.19,hi-lo,.1,ice,LAMP,yaw);
        }
      }
    }
    if (level < 3) k.rim(ring(shape,hi-.67),.17,ice,LAMP);
  }
  // A diagonal crown climbs to 185 m. Each blade terminates on its edge.
  const crown = plan(3);
  const peak = (x: number) => 178+(x+9)*7/33;
  const tips: Point[] = crown.map(([x,z]) => [x,peak(x)-.45,z]);
  k.shell(ring(crown,174),tips,[0x5583a0,0x80aec2],METAL,false);
  k.rim(tips,.38,ice,LAMP);
  for (let i = 0; i < crown.length; i++) {
    const [x,z] = crown[i], [xx,zz] = crown[(i+1)%crown.length];
    const yaw = Math.atan2(z-zz,xx-x), n = Math.ceil(Math.hypot(xx-x,zz-z)/1.65);
    for (let j = 0; j < n; j++) {
      const px = x+(xx-x)*j/n, pz = z+(zz-z)*j/n, h = peak(px)-174;
      k.box(px,174+h/2,pz,.34,h,1.08,silver,METAL,yaw);
      k.box(px+.56*sin(yaw),174+h/2,pz+.56*cos(yaw),.24,h,.12,ice,LAMP,yaw);
    }
  }
  return assemble(T,k,"Torre Reforma Latino");
}

function punta(T: Three) {
  const k = new Tower();
  // A truncated tip keeps the two chamfered glass faces distinct at street level.
  const wedge = (tip: number): Plan => [[tip,-7],[18,15],[26,10],[26,-15],[tip+3,-12]];
  const lobby: Plan = [[-16,-6],[15,12],[23,8],[23,-13],[-13,-10]];
  // Only the upper glass projects over the avenue. Return the plinth along
  // the lobby corner and carry its rear edge under the westernmost column.
  const plinth = wedge(-27);
  plinth[2] = [23.25,8.2];
  plinth[4] = [-24,-12.65];
  k.shell(ring(plinth,-.15),ring(plinth,.5),[0xaea79a],0);
  k.shell(ring(lobby,.5),ring(lobby,10),[0x38626e],LOBBY);
  for (let i = 0; i <= 7; i++) {
    const x = -16+i*4.4, z = -6+i*2.56;
    k.pipe([[x,.5,z],[x-1,10,z+2]],.32,.5,6,silver,METAL);
  }
  for (const x of [-12,-4,4,12,20]) k.box(x,5.2,-12.8,.53,9.6,.55,silver,METAL);
  k.box(7,5,-15,22,.59,5,steel,METAL);
  k.box(7,4.9,-17.54,21,.22,.14,ice,LAMP);

  // Inclined stem, full-width cantilever and the return above the open garden.
  function glass(lo: number, hi: number, start: number, end: number) {
    const a = wedge(start), b = wedge(end);
    const colors = [0x347f91,0x81bdc6,0x285571,0x457795,0x8bced5];
    const base = ring(a,lo), top = ring(b,hi);
    const at = (i: number, t: number, u: number): Point => {
      const j = (i+1)%a.length;
      const axis = (n: number) => (a[i][n]*(1-u)+a[j][n]*u)*(1-t) + (b[i][n]*(1-u)+b[j][n]*u)*t;
      return [axis(0),lo+(hi-lo)*t,axis(1)];
    };
    for (let i = 0; i < a.length; i++) {
      // Subdivide warped faces at each floor so the transoms follow the glass.
      const j = (i+1)%a.length;
      const rows = start === end || (i !== 0 && i !== 3) ? 1 : (hi-lo)/4;
      for (let row = 0; row < rows; row++) {
        const t = row/rows, next = (row+1)/rows;
        k.face(colors[i],OFFICE,at(i,t,0),at(i,t,1),at(i,next,1),at(i,next,0));
      }
      if (i && j) {
        if (lo !== 46) k.face(iron,METAL,base[0],base[j],base[i]);
        if (hi === 94) k.face(steel,METAL,top[0],top[i],top[j]);
      }
      k.pipe([base[i],top[i]],.44,.44,6,silver,METAL);
      const n = [15,3,7,16,2][i];
      for (let j = 1; j < n; j++) {
        k.pipe([at(i,0,j/n),at(i,1,j/n)],.115,.115,5,steel,METAL);
      }
    }
    for (let y = lo+4; y < hi; y += 4) {
      const t = (y-lo)/(hi-lo);
      k.rim(ring(wedge(start+(end-start)*t),y),.13,silver,METAL);
    }
    if (lo !== 46) k.rim(base,.36,silver,METAL);
    k.rim(top,.36,silver,METAL);
  }
  glass(10,46,-18,-32);
  glass(46,94,-32,-32);
  glass(106,162,-33,-28);
  const garden: Plan = [[-6,-6],[15,6],[21,3],[21,-12],[-3,-10]];
  k.shell(ring(garden,94),ring(garden,106),[0x316369],LOBBY,false);
  k.rim(ring(wedge(-32),95.25),.11,silver,METAL);
  k.rim(ring(wedge(-33),105.52),.2,ice,LAMP);
  for (const z of [-8,-3]) {
    for (const x of [-24,0]) k.pipe([[-11,94,z],[x,106,z]],.55,.55,7,silver,METAL);
  }
  for (let i = 0; i < 12; i++) {
    const x = -27+i*4, z = -7+(x+32)*.44;
    k.box(x,94.64,z,.13,1.28,.13,silver,METAL);
    k.box(x,94.49,z-1.7,3.4,.98,1.75,limestone,0,-.4145);
    k.ball(x,95.25,z-1.7,1.05,8,4,0x578448,0,.7);
    if (i%2) {
      k.pipe([[x,95,z-1.7],[x,98,z-1.7]],.18,.1,6,0x6b5036);
      k.ball(x,98.7,z-1.7,1.57,8,5,0x36724c,0,1.33);
    }
  }
  const roof: Point[] = wedge(-28).map(([x,z]) => [x,167.8-(x+28)*.086,z]);
  k.shell(ring(wedge(-28),162),roof,[0x508899,0x375f77],METAL,false);
  k.rim(roof,.38,ice,LAMP);
  return assemble(T,k,"Torre Punta Reforma");
}

function fiesta(T: Three) {
  const k = new Tower(), concrete = 0xe7d9bd, ochre = 0xb18e61;
  // Concentric arcs keep the horizontal slab edges and vertical room dividers
  // aligned with the shader's two panes per bay on both faces of the hotel.
  const point = (j: number, r: number, y: number): Point => [r*sin(j*.05),y,r*cos(j*.05)-78];
  function arc(inner: number, outer: number, lo: number, hi: number, bays: number, hex: number, kind: number) {
    for (let j = -bays; j < bays; j++) {
      const a = point(j,outer,lo), b = point(j+1,outer,lo), c = point(j+1,outer,hi), d = point(j,outer,hi);
      const e = point(j,inner,lo), f = point(j+1,inner,lo), g = point(j+1,inner,hi), h = point(j,inner,hi);
      k.face(hex,kind,a,b,c,d);
      k.face(hex,kind,f,e,h,g);
      k.face(hex,0,d,c,g,h);
      k.face(hex,0,e,f,b,a);
      if (j === -bays) k.face(hex,0,e,a,d,h);
      if (j === bays-1) k.face(hex,0,b,f,g,c);
    }
  }
  arc(59,99,0,.42,12,0xa69987,0);
  arc(62,93,.42,11.4,12,0x34484e,LOBBY);
  for (const y of [5.7,11.4]) arc(61,94,y-.43,y+.6,12,concrete,STONE);
  for (let j = -12; j <= 12; j++) {
    for (const r of [62,93]) {
      k.box(...point(j,r,5.75),.56,10.9,1.04,ochre,STONE,j*.05);
    }
  }
  // Porte-cochere and paired, splayed concrete columns facing the glorieta.
  arc(92,103,5.31,5.94,4,ochre,METAL);
  arc(102.93,103.07,5.4,5.63,4,honey,LAMP);
  for (const j of [-3,-1.5,1.5,3]) {
    for (const s of sides) k.pipe([point(j,98,.42),point(j+s*.49,99,5.4)],.31,.22,7,concrete,STONE);
  }
  arc(68,88,12,83.4,11,0x48636e,CURVE);
  for (let i = 0; i <= 21; i++) {
    const y = 12+i*3.4;
    arc(67.48,88.52,y-.36,y+.36,11,concrete,0);
  }
  for (let j = -11; j <= 11; j++) {
    const yaw = j*.05;
    for (const r of [68,88]) {
      const outer = r > 78 ? 1 : -1;
      k.box(...point(j,r+outer*.44,47.7),.36,72.2,1.46,concrete,0,yaw);
      k.box(...point(j,r+outer*1.18,47.7),.14,72.2,.065,ochre,METAL,yaw);
    }
  }
  for (const j of [-11,11]) {
    for (let r = 69; r <= 87; r += 2) {
      k.box(...point(j,r,47.7),.8,72,1.64,concrete,0,j*.05);
    }
  }
  // Set-back supper club, floating cornice and a louvred service penthouse.
  arc(70,86,83.76,87.5,10,0x425660,LOBBY);
  arc(67,89,87.5,88.35,11,concrete,0);
  for (let j = -10; j <= 10; j++) {
    for (const r of [69.9,86.1]) k.box(...point(j,r,85.62),.33,3.75,.55,bronze,METAL,j*.05);
  }
  for (const r of [67,89]) arc(r-.07,r+.07,87.69,87.95,11,honey,LAMP);
  arc(73,83,88.35,91,6,steel,METAL);
  for (let i = 0; i < 4; i++) arc(72.8,83.2,88.8+i*.64,89+i*.64,6,concrete,0);
  return assemble(T,k,"Hotel Fiesta Americana Reforma");
}

// The loader resolves the first three sites to their baked collision fields.
// Punta is catalogued as Reforma 180. Fiesta uses project(lat, lon) directly.
export const landmarks = [
  { id: "sofitel_reforma_sky_bar", replaces: "sofitel_mexico_city_reforma", name: "Sofitel Mexico City Reforma",
    district: "Cuauhtémoc", lat: 19.4275, lon: -99.1667, heading: 25.7*PI/180, radius: 36, build: sofitel },
  { id: "reforma_latino_silver_crown", replaces: "torre_reforma_latino", name: "Torre Reforma Latino",
    district: "Juárez", lat: 19.4287, lon: -99.1628, heading: 26.43*PI/180, radius: 35, build: latino },
  { id: "torre_punta_reforma", replaces: "torre_reforma_180", name: "Torre Punta Reforma",
    district: "Juárez", lat: 19.4293, lon: -99.1613, radius: 37, build: punta },
  { id: "hotel_fiesta_americana_reforma", name: "Hotel Fiesta Americana Reforma",
    district: "Juárez", lat: 19.4326, lon: -99.1538, heading: -2.07, radius: 58, build: fiesta },
] satisfies V2LandmarkPack;

export default landmarks;
