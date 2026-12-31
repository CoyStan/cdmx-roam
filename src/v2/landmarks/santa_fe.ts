import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Point = [number, number, number];
type Plan = [number, number];
const { sin, cos, PI } = Math;
const TAU = PI * 2;
const GLASS = 1, METAL = 2, LAMP = 3, ARCOS = 4, SAMARA = 5, WATER = 6, BEACON = 7, STONE = 8;
const iron = 0x34434a, silver = 0xb6c9ca, amber = 0xffc77a;
const arcosName = "Torre Arcos Bosques (El Pantalón)";
const parkName = "Parque La Mexicana";
const samaraName = "Torre Santa Fe / Corporativo Samara";

class Model extends Kit {
  // Keep the curved shell, arch and curtain walls in the same batch as the fittings.
  face(hex: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const scale = 127 / Math.hypot(nx, ny, nz), start = this.pos.length / 3;
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(nx * scale, ny * scale, nz * scale);
      this.tone.push(hex >> 16, (hex >> 8) & 255, hex & 255, surface);
    }
    this.idx.push(start, start + 1, start + 2);
    if (d) this.idx.push(start, start + 2, start + 3);
  }
}

// Samara's floor plates move east by half a metre per storey.
const shift = (y: number) => (y - 68) / 8;

function assemble(THREE: Three, name: string, model: Model, yaw: number) {
  const finish = dress(new THREE.MeshStandardMaterial(), "santa_fe", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vLocal = position;
        vFace = normal;
        vSurface = floor(tone.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;
      float sfHash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1137,.1099));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .82, metal = 0.;
        if ((vSurface == ${ARCOS}. || vSurface == ${SAMARA}.) && abs(vFace.y) < .5) {
          bool blue = vSurface == ${SAMARA}.;
          vec2 wall = vLocal.xz;
          if (blue) wall.x -= (vLocal.y - 68.) / 8.;
          float along = dot(wall, normalize(vec2(vFace.z, -vFace.x)));
          vec2 grid = vec2(along / 2., blue ? (vLocal.y - 12.) / 4. : (vLocal.y - 8.) / 3.6);
          vec2 fw = max(fwidth(grid), vec2(.001));
          vec2 edge = abs(fract(grid) - .5);
          vec2 bars = smoothstep((blue ? vec2(.47,.44) : vec2(.45,.32)) - .5 * fw,
                                 (blue ? vec2(.47,.44) : vec2(.45,.32)) + .5 * fw, edge);
          float fade = smoothstep(.26, 1.1, max(fw.x, fw.y));
          float pane = mix((1. - bars.x) * (1. - bars.y), blue ? .83 : .58, fade);
          vec2 cell = floor(grid);
          float seed = sfHash(cell + 27. * vFace.xz);
          float office = step(.66, sfHash(vec2(floor(cell.x / 3.), cell.y) + 83. * vFace.zx));
          vec3 trim = blue ? vec3(.055,.106,.13) : vec3(.50,.32,.22);
          paint = mix(trim, paint * mix(.74 + .52 * seed, 1., fade), pane);
          rough = mix(blue ? .42 : .76, .12, pane);
          metal = .48 * pane;
          glow = mix(vec3(1.,.62,.27), vec3(.55,.8,1.), step(.74, seed))
               * pane * mix(office * (.24 + .65 * seed), .18, fade);
          if (blue) glow += vec3(.11,.43,.61) * (1. - pane);
        } else if (vSurface == ${GLASS}.) {
          rough = .12; metal = .46; glow = vec3(.37,.22,.10);
        } else if (vSurface == ${METAL}.) {
          rough = .32; metal = .57;
        } else if (vSurface == ${LAMP}.) {
          glow = paint * 3.4;
        } else if (vSurface == ${BEACON}.) {
          glow = vec3(1.,.014,.003) * (1. + 9. * smoothstep(.67,.99,cos(3.6 * uTime)));
        } else if (vSurface == ${STONE}.) {
          float grain = sfHash(floor(vLocal.xz * 19.) + floor(vLocal.y * 19.));
          paint *= 1. + (grain - .5) * .19 * (1. - smoothstep(.015,.12,length(fwidth(vLocal))));
          glow = paint * vec3(1.,.64,.35) * (.06 + .55 * smoothstep(115.,154.,vLocal.y));
        } else if (vSurface == ${WATER}.) {
          vec2 p = vLocal.xz;
          float swell = sin(dot(p,vec2(.76,1.54)) + uTime * 1.15);
          float ripple = sin(dot(p,vec2(-.95,4.7)) - uTime * 1.7 + 1.4 * swell);
          float glint = smoothstep(1.36,1.96,swell + ripple) * (1. - smoothstep(.15,1.,length(fwidth(p))));
          float rim = pow(1. - clamp(abs(normalize(vRay).y),0.,1.), 4.);
          paint = mix(paint * (1. + .14 * swell), uHazeFar, .44 * rim + .48 * glint);
          glow = vec3(.025,.096,.14) * (.36 + rim + glint);
          rough = .19 - .1 * glint; metal = .23;
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new THREE.Group(), mesh = new THREE.Mesh(model.geometry(), finish);
  group.name = name;
  mesh.rotation.y = yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

function arcos(THREE: Three) {
  const k = new Model(), granite = 0xc59676, edge = 0xe3bd97, bronze = 0x855e49, windows = 0x364b52;
  k.box(0,.2,0,94,.4,51,0xb9aba0);
  for (const s of [-1,1]) {
    const x = 26*s;
    k.box(x,4.2,0,25,7.6,28,0x34505a,GLASS);
    k.box(x,80,0,28,144,32,windows,ARCOS);
    for (const f of [-1,1]) {
      for (let j = -3; j <= 3; j++) {
        const pier = x + j*4;
        k.box(pier,4.2,15*f,1.1,7.6,1.8,granite,STONE);
        k.box(pier,80,16.14*f,j % 3 ? .38 : 1.12,144,.46,granite,STONE);
      }
      k.box(x,5.1,18*f,17,.48,7.8,bronze,METAL);
      k.box(x,5.02,21.94*f,16.7,.16,.12,amber,LAMP);
      for (const side of [-1,1]) {
        k.box(x+side*13.32,76.2,15.45*f,1.36,151.6,2.2,edge,STONE);
      }
      // Wide strips of polished stone frame a deep slot on the outer ends.
      k.box(s*40.32,76.2,f*10,1.1,151.6,11.8,granite,STONE);
      k.box(s*40.96,76.2,f*4.2,.32,151.6,.46,edge,STONE);
      k.box(s*12.23,61.2,f*15.96,.62,121.6,.96,edge,STONE);
      k.box(s*11.88,61.2,f*15.91,.12,121.6,.24,amber,LAMP);
    }
    for (let i = 0; i <= 40; i++) {
      const y = 8 + 3.6*i;
      k.box(x,y,0,28.1,i % 5 ? .48 : .88,32.45,i % 5 ? granite : edge,STONE);
    }
    k.box(x,154,0,27,4,31,granite,STONE);
    k.box(x,157.7,0,22,3.4,25,bronze,METAL);
    for (let i = 0; i < 4; i++) k.box(x,156.6+i*.8,0,22.5,.25,25.5,edge,STONE);
    k.box(x,160,0,19,1.2,22,granite,STONE);
    for (const f of [-1,1]) k.ball(x+8*s,160.9,9*f,.38,8,4,0xff2416,BEACON);
  }

  // A vaulted soffit closes the opening only at the crown. Each voussoir
  // extends through the whole depth of the bridge, with a recessed light strip.
  const vault = (i: number, z: number, r = 12): Point =>
    [-r*cos(PI*i/32), 122 + r*sin(PI*i/32), z];
  for (let i = 0; i < 32; i++) {
    const j = i + 1;
    k.face(bronze,STONE,vault(i,-16),vault(j,-16),vault(j,16),vault(i,16));
    for (const f of [-1,1]) {
      const a = f > 0 ? i : j, b = f > 0 ? j : i, z = f*16;
      const p = vault(a,z), q = vault(b,z);
      k.face(granite,STONE,p,q,[q[0],137,z],[p[0],137,z]);
      k.face(i%2 ? edge : 0xdab18e,STONE,vault(a,z*1.006),vault(b,z*1.006),
        vault(b,z*1.006,13.6),vault(a,z*1.006,13.6));
      k.pipe([vault(i,15.91*f,11.88),vault(j,15.91*f,11.88)],.13,.13,6,amber,LAMP);
    }
  }
  k.box(0,144.5,0,24,15,32,windows,ARCOS);
  for (const f of [-1,1]) {
    for (let j = -2; j <= 2; j++) k.box(j*4,144.5,f*16.1,.45,15,.45,granite,STONE);
    for (let j = 0; j < 4; j++) k.box(0,137.6+j*3.6,f*16.1,24,.48,.45,granite,STONE);
    k.box(0,152.9,f*16.4,82,.26,.22,amber,LAMP);
  }
  k.box(0,152.3,0,82,1,33,edge,STONE);
  k.box(0,154.25,0,26,3,30,granite,STONE);
  k.box(0,155.8,0,78,.48,32,edge,STONE);
  return assemble(THREE,arcosName,k,-.43);
}

function amphitheater(k: Model) {
  const shell = 0xecebdc, oak = 0xae6942;
  k.lathe(0,-18,[[12,.18],[12,1.08],[0,1.08]],40,0x8a644d);
  k.lathe(0,-18,[[12.06,.89],[12.06,1]],40,amber,LAMP);
  // The roof fans out towards the audience. Its curved leading edge rises
  // high above the stage, with a timber lining and transverse steel ribs.
  function roof(i: number, t: number, offset = 0): Point {
    const u = i/12, crown = 1 - u*u;
    return [u*(12 + 7*t), 2.1 + 3*t + crown*(4.4 + 7*t) + offset, -29 + t*(19 + crown*5)];
  }
  for (let i = -12; i < 12; i++) {
    const j = i+1;
    for (let row = 0; row < 4; row++) {
      const a = row/4, b = (row+1)/4;
      k.face(shell,0,roof(i,a),roof(i,b),roof(j,b),roof(j,a));
      k.face(i%2 ? oak : 0xc28651,0,roof(i,a,-.5),roof(j,a,-.5),roof(j,b,-.5),roof(i,b,-.5));
      if (i%4 === 0) k.pipe([roof(i,a,-.5),roof(i,b,-.5)],.16,.16,6,iron,METAL);
    }
    k.face(shell,0,roof(i,1,-.5),roof(j,1,-.5),roof(j,1),roof(i,1));
    k.face(shell,0,roof(j,0,-.5),roof(i,0,-.5),roof(i,0),roof(j,0));
    k.pipe([roof(i,1,-.47),roof(j,1,-.47)],.11,.11,6,amber,LAMP);
    k.pipe([roof(i,.5,-.55),roof(j,.5,-.55)],.18,.18,6,silver,METAL);
  }
  for (const s of [-1,1]) {
    const a = roof(s*12,0), b = roof(s*12,1);
    k.pipe([a,b],.4,.4,8,shell,METAL);
    for (const t of [0,.5,1]) k.pipe([[s*(12+5*t),.17,-29+17*t],roof(s*12,t)],.52,.28,8,iron,METAL);
    k.pipe([[s*11,.18,-29],roof(s*8,0)],.42,.26,8,iron,METAL);
  }
  // Three banks of seats separated by radial aisles.
  const seat = (r: number, a: number, y: number): Point => [r*sin(a),y,r*cos(a)-18];
  for (let row = 0; row < 8; row++) {
    const r = 15 + row*2, y = .62 + row*.43;
    for (let i = 0; i < 24; i++) {
      const a = (i-12)*.071 + (i%8 === 0 ? .034 : 0);
      const b = (i-11)*.071 - (i%8 === 7 ? .034 : 0);
      const base = row === 0 ? .18 : y-.43;
      k.face(0xd5c4a9,0,seat(r,b,base),seat(r,a,base),seat(r,a,y),seat(r,b,y));
      k.face(row%2 ? 0x93ab55 : 0x7e9c4e,0,seat(r+.54,a,y),seat(r+2,a,y),seat(r+2,b,y),seat(r+.54,b,y));
      k.face(oak,0,seat(r,a,y),seat(r+.54,a,y),seat(r+.54,b,y),seat(r,b,y));
      if (row === 7) k.face(0x998978,0,seat(r+2,a,.18),seat(r+2,b,.18),seat(r+2,b,y),seat(r+2,a,y));
      if (i%8 === 0) k.face(0xbda98c,0,seat(r,a,.18),seat(r+2,a,.18),seat(r+2,a,y),seat(r,a,y));
      if (i%8 === 7) k.face(0xbda98c,0,seat(r+2,b,.18),seat(r,b,.18),seat(r,b,y),seat(r+2,b,y));
    }
  }
}

function mexicana(THREE: Three) {
  const k = new Model(), sand = 0xd8c7ab, limestone = 0xeee0c7;
  const lawn = (i: number, y: number): Point => {
    const a = TAU*i/80;
    return [119*sin(a),y,57*cos(a)*(1 + .55*sin(a)**2)];
  };
  for (let i = 0; i < 80; i++) {
    k.face(0x799449,0,[0,.18,0],lawn(i,.18),lawn(i+1,.18));
    k.face(0x59683f,0,lawn(i,0),lawn(i+1,0),lawn(i+1,.18),lawn(i,.18));
  }
  function bollard([x,y,z]: Point) {
    k.lathe(x,z,[[.17,y],[.13,y+.79]],6,iron,METAL);
    k.lathe(x,z,[[.13,y+.79],[.15,y+1.12]],6,amber,LAMP);
    k.lathe(x,z,[[.18,y+1.12],[.18,y+1.2],[0,y+1.2]],6,iron,METAL);
  }
  function tree(x: number, z: number, i: number) {
    const h = 4.3 + 1.3*sin(i*4.5), r = 2.4 + .65*cos(i*2);
    k.pipe([[x,.18,z],[x,h,z]],.25,.15,5,0x684f3a);
    k.ball(x,h,z,r,7,4,[0x3e7146,0x557e3e,0x699348,0x526e37][i%4],0,1.18);
    k.ball(x+1.4,h-.65,z+.82,r*.66,6,3,0x74984c);
  }

  for (const s of [-1,1]) {
    // Each lake, its stone coping and its promenade share the same shoreline.
    const shore = (i: number, extra: number, y: number): Point => {
      const a = TAU*i/64, wave = 1 + .095*sin(3*a + s) + .055*cos(2*a);
      return [60*s + ((35 - 2*s)*wave + extra)*sin(a),y,((25 + s)*wave + extra)*cos(a)];
    };
    for (let i = 0; i < 64; i++) {
      const j = i+1;
      k.face(s > 0 ? 0x278c94 : 0x247b8d,WATER,[60*s,.27,0],shore(i,0,.27),shore(j,0,.27));
      k.face(0x857669,0,shore(j,0,.27),shore(i,0,.27),shore(i,0,.48),shore(j,0,.48));
      k.face(limestone,0,shore(i,.8,.48),shore(j,.8,.48),shore(j,0,.48),shore(i,0,.48));
      k.face(0xa5937f,0,shore(i,.8,.25),shore(j,.8,.25),shore(j,.8,.48),shore(i,.8,.48));
      k.face(sand,0,shore(i,5,.25),shore(j,5,.25),shore(j,.8,.25),shore(i,.8,.25));
      if (i%4 === 0) bollard(shore(i,4.65,.25));
    }
    for (let i = 0; i < 13; i++) tree((i-6)*14 + 2*sin(i),s*(43+3*cos(i*2)),i);
    for (let i = 0; i < 4; i++) tree(s*(108+2*sin(i)),i*12-18,i+2);
    for (let i = -2; i <= 2; i++) {
      const x = i*10, z = s*36;
      k.box(x,.78,z,4,.18,.86,0xba794b);
      for (const dx of [-1.5,1.5]) k.box(x+dx,.45,z,.28,.54,.69,iron,METAL);
    }
  }
  // Two walks join the lake circuits behind the stage and beyond the seating.
  for (const s of [-1,1]) {
    const path = (i: number, edge: number): Point => {
      const t = i/16;
      return [44*t,.31,(s > 0 ? 20 + 6*t*t : -33 + (6+1.5*t)*t*t) + edge];
    };
    for (let i = -16; i < 16; i++) {
      k.face(sand,0,path(i,2),path(i+1,2),path(i+1,-2),path(i,-2));
      if (i%4 === 0 && i !== -16) bollard(path(i,s*1.72));
    }
  }

  // A shallow timber span with twin handrails over the western lake.
  const bridge = (i: number, x: number, h: number): Point =>
    [-73+x,.35+h+2.3*cos(i*PI/32),i*1.61-1.25];
  for (let i = -16; i < 16; i++) {
    const j = i+1;
    k.face(i%2 ? 0xb57b54 : 0xc38a5e,0,bridge(i,-2,0),bridge(j,-2,0),bridge(j,2,0),bridge(i,2,0));
    for (const s of [-2,2]) {
      k.pipe([bridge(i,s,-.1),bridge(j,s,-.1)],.18,.18,5,iron,METAL);
      k.pipe([bridge(i,s,1.15),bridge(j,s,1.15)],.065,.065,5,amber,LAMP);
      if (i%2 === 0) k.pipe([bridge(i,s,0),bridge(i,s,1.15)],.075,.075,5,iron,METAL);
      if (i === 15) k.pipe([bridge(j,s,0),bridge(j,s,1.15)],.075,.075,5,iron,METAL);
      if (i%8 === 0 && i !== -16) k.pipe([[-73+s,.18,bridge(i,s,0)[2]],bridge(i,s,0)],.27,.27,6,iron,METAL);
    }
  }
  amphitheater(k);
  return assemble(THREE,parkName,k,.51);
}

function samara(THREE: Three) {
  const k = new Model(), teal = 0x25677f, ice = 0x90e4ff, deck = 0x355b5b;
  k.box(0,.2,0,86,.4,61,0xb3b1a9);
  for (let i = 0; i < 2; i++) {
    const w = 75 - i*9, d = 48 - i*6, y = .4 + i*5.8;
    k.box(0,y+2.6,0,w,5.2,d,0x284e5d,GLASS);
    k.box(0,y+5.5,0,w+2,.6,d+2,silver,METAL);
    for (const s of [-1,1]) {
      for (let x = -32; x <= 32; x += 4) k.box(x,y+2.6,s*(d/2+.14),.21,5.2,.42,iron,METAL);
      k.box(0,y+5.25,s*(d/2+1.04),w+2,.12,.12,amber,LAMP);
      for (let z = -18; z <= 18; z += 6) k.box(s*(w/2+.13),y+2.6,z,.39,5.2,.29,silver,METAL);
    }
  }
  for (const s of [-1,1]) {
    k.box(-6,4.25,s*26.5,25,.47,6.5,silver,METAL);
    for (const x of [-16,4]) for (const d of [-1,1]) {
      k.pipe([[x,.4,s*28],[x+2*d,4.1,s*28]],.24,.15,7,iron,METAL);
    }
  }

  // Clipped corners catch the light on four diagonal faces. All glazing,
  // spandrels and aluminium fins follow the same offset at each height.
  const plan: Plan[] = [[-20,18],[20,18],[26,12],[26,-12],[20,-18],[-20,-18],[-26,-12],[-26,12]];
  const point = (i: number, y: number, scale = 1): Point => {
    const [x,z] = plan[i%8];
    return [shift(y)+x*scale,y,z*scale];
  };
  const roof = 124;
  for (let i = 0; i < 8; i++) {
    const j = i+1;
    k.face(i%2 ? 0x47899b : teal,SAMARA,point(i,12),point(j,12),point(j,roof),point(i,roof));
    k.face(iron,METAL,[shift(roof),roof,0],point(i,roof),point(j,roof));
    k.pipe([point(i,12,1.004),point(i,roof,1.004)],.33,.33,8,silver,METAL);
    k.pipe([point(i,12,1.018),point(i,roof,1.018)],.105,.105,6,ice,LAMP);
    for (let y = 16; y <= roof; y += 4) {
      const belt = (y-12)%16 === 0;
      const h = belt ? .44 : .16;
      k.face(belt ? silver : iron,METAL,point(i,y-h,1.008),point(j,y-h,1.008),
        point(j,y,1.008),point(i,y,1.008));
      if (belt) k.pipe([point(i,y,1.01),point(j,y,1.01)],.07,.07,5,ice,LAMP);
    }
    if (i%2 === 0) {
      const bays = i%4 === 0 ? 10 : 6;
      for (let m = 1; m < bays; m++) {
        const fin = (y: number): Point => {
          const a = point(i,y,1.007), b = point(j,y,1.007);
          return [a[0]+(b[0]-a[0])*m/bays,y,a[2]+(b[2]-a[2])*m/bays];
        };
        k.pipe([fin(12),fin(roof)],.13,.13,5,silver,METAL);
      }
    }
  }
  // Louvered plant room beside the raised landing deck.
  const x = shift(roof)+5;
  k.box(x-23,126.3,0,10,4.6,24,iron,METAL);
  for (let j = 0; j < 6; j++) k.box(x-23,124.6+j*.76,0,10.4,.24,24.4,silver,METAL);
  for (const s of [-1,1]) {
    k.ball(x-27,128.85,s*11,.36,8,4,0xff1c10,BEACON);
    for (const d of [-1,1]) k.pipe([[x+6*s,124,6*d],[x+9*s,126.5,9*d]],.52,.37,8,silver,METAL);
  }
  k.lathe(x,0,[[0,126.45],[14,126.45],[14,127],[0,127]],48,deck,METAL);
  k.lathe(x,0,[[11.5,127.04],[10.8,127.04]],48,0xffce3d);
  for (const s of [-1,1]) k.box(x+3.25*s,127.05,0,1.65,.1,12,0xf4f6ec);
  k.box(x,127.05,0,4.85,.1,1.65,0xf4f6ec);
  for (let i = 0; i < 16; i++) {
    const a = TAU*i/16;
    k.lathe(x+13.6*sin(a),13.6*cos(a),[[.19,127],[.19,127.22],[0,127.22]],6,0x56ffc1,LAMP);
  }
  return assemble(THREE,samaraName,k,.32);
}

export const landmarks = [
  { id: "torre_arcos_bosques", name: arcosName, district: "Bosques de las Lomas", lat: 19.3863, lon: -99.2528, radius: 54, build: arcos },
  { id: "parque_la_mexicana", name: parkName, district: "Santa Fe", lat: 19.3574, lon: -99.2669, radius: 120, build: mexicana },
  { id: "torre_santa_fe", name: samaraName, district: "Santa Fe", lat: 19.3663, lon: -99.2618, radius: 53, build: samara },
] satisfies V2LandmarkSpec[];

export default landmarks;
