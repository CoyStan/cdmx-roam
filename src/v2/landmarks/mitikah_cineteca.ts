import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
const { sin, cos, PI } = Math, TAU = 2 * PI;
const METAL = 1, LIGHT = 2, APARTMENTS = 3, BEACON = 4, SCREEN = 5, COBBLES = 6;
const WATER = 7, CANOPY = 8, GLASS = 9, STUCCO = 10;
const iron = 0x253337, cream = 0xf6e4c2, stone = 0xb49b84, amber = 0xffc375;

// Keep the cutouts, arch stones and curved curtain wall in the same batch as Kit.
class Model extends Kit {
  face(hex: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(nx, ny, nz), i = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx*scale, ny*scale, nz*scale);
      this.tone.push(hex >> 16, (hex >> 8) & 255, hex & 255, surface);
    }
    this.idx.push(i, i+1, i+2);
    if (d) this.idx.push(i, i+2, i+3);
  }
}

function assemble(THREE: Three, name: string, model: Model) {
  const material = dress(new THREE.MeshStandardMaterial(), "mitikah-cineteca", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLocal = position; vPaint = tone.rgb * tone.rgb;
        vSurface = floor(255. * tone.a + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal;
      flat varying float vSurface;
      float cellNoise(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .82, metal = 0.;
        if (vSurface == ${APARTMENTS}.) {
          // The cell angle follows the ellipse, so the last bay meets the first.
          vec2 p = (vLocal.xz - vec2(34.,59.)) / vec2(18.,30.);
          vec2 grid = vec2(atan(p.x,p.y) * (96. / 6.2831853) + 48., (vLocal.y - 13.) / 3.6);
          vec2 fw = max(fwidth(grid), vec2(.001));
          vec2 pane = smoothstep(vec2(.025,.09), vec2(.025,.09) + fw, .5 - abs(fract(grid)-.5));
          float fade = smoothstep(.24,1.,max(fw.x,fw.y));
          vec2 room = floor(grid / vec2(3.,1.));
          float seed = cellNoise(room), blind = cellNoise(floor(grid));
          float glass = mix(pane.x * pane.y,.75,fade);
          paint = mix(vec3(.24,.32,.37),paint * (.71+.35*blind),glass);
          float lit = step(.62,seed) * (.18+.81*blind);
          glow = mix(vec3(1.,.62,.28),vec3(.62,.8,1.),step(.86,seed))
               * glass * mix(lit,.19,fade);
          rough = .15; metal = .44;
        } else if (vSurface == ${METAL}.) {
          metal = .56; rough = .26;
        } else if (vSurface == ${LIGHT}.) {
          glow = 3.4 * paint;
        } else if (vSurface == ${BEACON}.) {
          glow = vec3(1.,.025,.006) * (1.5 + 14. * smoothstep(.65,.97,cos(uTime*3.4)));
        } else if (vSurface == ${SCREEN}.) {
          // A drifting sunset over two ridgelines on the outdoor screen.
          vec2 uv = (vLocal.xy - vec2(10.,6.5)) / vec2(20.,10.);
          float x = uv.x + .08*sin(uTime*.18);
          vec3 film = mix(vec3(1.,.38,.14),vec3(.09,.23,.57),uv.y+.35);
          film += vec3(1.8,1.48,.93) * (1.-smoothstep(.13,.135,length((uv-vec2(.16,.1))*vec2(2.,1.))));
          film = mix(film,vec3(.18,.12,.31),step(uv.y,-.12+.08*sin(13.*x)+.045*sin(31.*x)));
          film = mix(film,vec3(.026,.04,.11),step(uv.y,-.26+.075*cos(16.*x)));
          paint *= 1.-uNight; glow = film * (1.83+.04*sin(31.*uTime));
        } else if (vSurface == ${COBBLES}.) {
          vec2 p = vLocal.xz / vec2(.38,.26);
          p.x += .5 * mod(floor(p.y),2.);
          float seed = cellNoise(floor(p));
          float edge = length(max(abs(fract(p)-.5)-.32,0.));
          float grout = smoothstep(.11,.18,edge);
          float fade = smoothstep(.14,.85,length(fwidth(vLocal.xz / vec2(.38,.26))));
          paint *= mix(.84 + seed*.3 - grout*.39,.93,fade);
          vec2 delta = abs(vLocal.xz) - vec2(8.,7.);
          glow = paint * vec3(1.,.48,.15) * 2.1 * exp(-.14*dot(delta,delta));
        } else if (vSurface == ${WATER}.) {
          float ripple = sin(21.*length(vLocal.xz)-3.*uTime+sin(vLocal.z*8.));
          rough = .13; metal = .24;
          paint *= .95 + .18*ripple; glow = paint * (.32+.1*ripple);
        } else if (vSurface == ${CANOPY}.) {
          glow = paint * vec3(.27,.29,.35) * (1.+.5*cos(vLocal.x*.52));
        } else if (vSurface == ${GLASS}.) {
          metal = .27; rough = .17; glow = vec3(.54,.27,.095);
        } else if (vSurface == ${STUCCO}.) {
          glow = paint * vec3(.8,.46,.22) * exp(-.16*abs(vLocal.y-2.8));
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new THREE.Group(), mesh = new THREE.Mesh(model.geometry(), material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

function mitikah(THREE: Three) {
  const k = new Model(), silver = 0xd2e0e4, steel = 0x57717e, ink = 0x203947;
  // The baked anchor covers the whole mall. Its residential oval sits at (34,59).
  const oval = (i: number, y: number, r = 1): Point =>
    [34 + 18*r*sin(i*TAU/48), y, 59 + 30*r*cos(i*TAU/48)];
  const crest = (i: number) => 249 + 1.9 * Math.round(4 * (1 + cos(i*TAU/48 - .55)));
  for (let i = 0; i < 48; i++) {
    const a = i*TAU/48, top = crest(i), next = crest(i+1);
    const yaw = Math.atan2(30*sin(a),18*cos(a));
    const [x,,z] = oval(i,0);
    k.face(0x345667,GLASS,oval(i,0,.94),oval(i+1,0,.94),oval(i+1,13,.94),oval(i,13,.94));
    k.face([0x96bbcd,0xa7c2cf,0x8aaec3,0xabc6d2][i%4],APARTMENTS,
      oval(i,13),oval(i+1,13),oval(i+1,243.4),oval(i,243.4));
    k.face(steel,METAL,oval(i,243.4),oval(i+1,243.4),oval(i+1,next),oval(i,top));
    k.face(ink,METAL,oval(i,top),oval(i+1,next),[34,251,59]);
    k.box(x,(top+13)/2,z,i%3 ? .16 : .4,top-13,.46,silver,METAL,yaw);
    k.box(x,6.5,z,.5,13,.76,silver,METAL,yaw);
    for (const y of [70.6,128.2,185.8,243.4]) {
      k.face(ink,METAL,oval(i,y-.8,1.014),oval(i+1,y-.8,1.014),
        oval(i+1,y,1.014),oval(i,y,1.014));
    }
    // Deep projecting blades and luminous tips climb in steps above the roof.
    const [fx,,fz] = oval(i,0,1.024);
    k.box(fx,(top+2+231)/2,fz,.45,top+2-231,1.48,silver,METAL,yaw);
    k.box(fx,top+2.14,fz,.47,.28,1.5,0xc1eeff,LIGHT,yaw);
    k.box(fx+.75*sin(yaw), (243+top)/2, fz+.75*cos(yaw), .16,top-243,.08,0x93dfff,LIGHT,yaw);
    k.face(ink,METAL,oval(i,12.2,.94),oval(i+1,12.2,.94),oval(i+1,12.2,1.07),oval(i,12.2,1.07));
    k.face(silver,METAL,oval(i,12.2,1.07),oval(i+1,12.2,1.07),oval(i+1,13,1.07),oval(i,13,1.07));
    k.face(steel,METAL,oval(i,13,1.07),oval(i+1,13,1.07),oval(i+1,13),oval(i,13));
  }
  const [bx,,bz] = oval(4,0,1.024);
  k.lathe(bx,bz,[[.24,266.4],[.24,266.85]],8,steel,METAL);
  k.ball(bx,266.85,bz,.45,12,8,0xff2818,BEACON);

  // Chamfered shopping podium with three glazed roof lanterns and bronze screens.
  const plan = [[-87,-84],[9,-84],[14,-37],[9,17],[-31,59],[-87,59]];
  for (let i = 0; i < plan.length; i++) {
    const [x,z] = plan[i], [u,v] = plan[(i+1)%plan.length];
    const length = Math.hypot(x-u,z-v), yaw = Math.atan2(z-v,u-x);
    k.face(0xb9b9b2,0,[x,24,z],[-40,24,-12],[u,24,v]);
    k.face(0x304f5b,GLASS,[u,0,v],[x,0,z],[x,24,z],[u,24,v]);
    for (const y of [6,13,20,23.8]) k.box((x+u)/2,y,(z+v)/2,length,.61,1.5,silver,METAL,yaw);
    for (let j = 0; j < length/2.3; j++) {
      const t = j / Math.ceil(length/2.3);
      k.box(x+t*(u-x),15,z+t*(v-z),.55,17,1.24,j%3 ? 0xad8b68 : 0xd7ba91,METAL,yaw+.42);
    }
  }
  for (const z of [-56,-13,30]) {
    k.lathe(-39,z,[[16,24],[16,25],[13,27],[0,27]],24,steel,METAL);
    k.lathe(-39,z,[[14,26.5],[12,28],[0,29]],24,0x749dab,GLASS);
  }
  return assemble(THREE,"Torre Mítikah",k);
}

function cineteca(THREE: Three) {
  const k = new Model(), white = 0xf7f7ee, shade = 0xa1adb0, basalt = 0x393b41;
  k.box(0,.16,10,74,.32,102,0xbeb9af);
  k.box(10,.36,34,37,.1,36,0x679942);
  for (const s of [-1,1]) {
    // Dark cinema volumes frame the open concourse and the Foro al Aire Libre.
    const x = 24*s;
    k.box(x,2.8,-15,22,5,44,0x284452,GLASS);
    k.box(x,8.6,-15,23,7,45,basalt);
    for (let j = 0; j < 13; j++) {
      k.box(12.88*s,2.76,-36+j*3.5,.27,4.9,.19,shade,METAL);
      k.box(12.38*s,8.56,-36+j*3.5,.33,6.7,.32,0x796352);
    }
    k.box(x,5.15,7.57,22,.14,.14,amber,LIGHT);
    for (let j = 0; j < 4; j++) {
      const px = x + (j-1.5)*4.8;
      k.box(px,2.6,7.18,2.9,3.92,.4,basalt);
      k.box(px,2.6,7.41,2.56,3.56,.08,[0xdf603e,0x349ca1,0xdab03c,0x964367][j]);
      k.disc(px,2.98,7.47,.89,14,cream,0);
    }
  }
  k.box(-24,4.8,32,20,9,36,0x795844);
  for (let i = 0; i < 17; i++) k.box(-13.8,4.8,16+i*2,.6,9,.3,0xb99a78);
  k.box(10,6.1,54,22.4,11.6,1.1,basalt);
  k.face(0xf4f0e7,SCREEN,[20,1.5,53.4],[0,1.5,53.4],[0,11.5,53.4],[20,11.5,53.4]);
  for (const x of [-7,27]) for (let j = 0; j < 6; j++) {
    const z = 20 + j*5;
    k.box(x,.63,z,2.4,.52,1.1,0xc3b49c);
    k.box(x,.74,z-.56,1.85,.07,.05,amber,LIGHT);
  }

  // A folded roof falls into flared supports. Adjacent cells share their outer
  // edges, while the inner triangles vary in size across the span.
  const supports = [[-6,-30],[6,-30],[0,-10],[-12,20],[30,30],[-6,50]];
  const node = (i: number, j: number): Point => {
    const x = -36 + i*6 + (i > 0 && i < 12 && j%2 ? 3 : 0), z = -40+j*5;
    let y = 14.8 + .8*sin(x*.12 + z*.09);
    for (const [u,v] of supports) y -= Math.max(0,5.8-.59*Math.hypot(x-u,z-v));
    return [x,y,z];
  };
  const under = ([x,y,z]: Point): Point => [x,y-.54,z];
  function panel(a: Point, b: Point, c: Point) {
    const x = (a[0]+b[0]+c[0])/3, y = (a[1]+b[1]+c[1])/3, z = (a[2]+b[2]+c[2])/3;
    const size = .51 + .21*sin(.17*x+.08*z) + .09*cos(.41*z-.1*x);
    const inset = ([u,v,w]: Point): Point => [x+size*(u-x),y+size*(v-y),z+size*(w-z)];
    const corners = [a,b,c], inner = corners.map(inset);
    for (let j = 0; j < 3; j++) {
      const next = (j+1)%3, p = corners[j], q = corners[next], r = inner[next], s = inner[j];
      k.face(white,CANOPY,p,q,r,s);
      k.face(0xe5e8e5,CANOPY,under(q),under(p),under(s),under(r));
      k.face(shade,CANOPY,s,r,under(r),under(s));
      if ((p[0] === q[0] && Math.abs(p[0]) === 36) || (p[2] === q[2] && (p[2] === -40 || p[2] === 60))) {
        k.face(white,CANOPY,q,p,under(p),under(q));
      }
    }
  }
  for (let j = 0; j < 20; j++) for (let i = 0; i < 12; i++) {
    const a = node(i,j), b = node(i,j+1), c = node(i+1,j+1), d = node(i+1,j);
    if (j%2) { panel(a,b,c); panel(a,c,d); }
    else { panel(a,b,d); panel(b,c,d); }
  }
  for (const [x,z] of supports) {
    const col = (x+36)/6, row = (z+40)/5, low = node(col,row)[1];
    k.lathe(x,z,[[1.1,.32],[.72,3.3],[.87,low-1.3],[1.4,low-.1],[0,low-.1]],8,white,CANOPY);
    // Follow the six seams around this vertex to the underside of the roof.
    for (const [di,dj] of [[-1,0],[1,0],[-1,-1],[0,-1],[-1,1],[0,1]]) {
      const [u,v,w] = node(col+di,row+dj);
      k.pipe([[x,.4,z],[x+.17*(u-x),5,z+.17*(w-z)],[u,v-.43,w]],
        .32,.18,4,white,CANOPY);
    }
    k.lathe(x,z,[[1.15,.32],[1.15,.47],[1.08,.5]],8,0xffe3ae,LIGHT);
  }
  return assemble(THREE,"Cineteca Nacional",k);
}

// A clear semicircular passage with a recessed soffit, radial stone trim,
// and a rectangular spandrel that meets the cornice above it.
function arch(k: Model, x: number, z: number, radius: number, spring: number, wall: number) {
  const outer = radius+.32, top = spring+outer+.24;
  const at = (i: number, r: number, depth: number): Point =>
    [x+r*cos(i*PI/13),spring+r*sin(i*PI/13),z+depth];
  for (let i = 0; i < 13; i++) {
    const trim = i === 6 ? cream : [0xc6ad91,0xdcc4a4,0xd3b999][i%3];
    const a = at(i,radius,.62), b = at(i+1,radius,.62);
    const c = at(i,radius,-.62), d = at(i+1,radius,-.62);
    k.face(0x91715b,STUCCO,a,b,d,c);
    for (const side of [-1,1]) {
      const start = side === 1 ? i : i+1, end = side === 1 ? i+1 : i;
      const p = at(start,outer,.62*side), q = at(end,outer,.62*side);
      k.face(trim,STUCCO,at(start,radius,.62*side),p,q,at(end,radius,.62*side));
      k.face(wall,STUCCO,q,p,[p[0],top,p[2]],[q[0],top,q[2]]);
    }
  }
  for (const s of [-1,1]) {
    const edge = x+s*outer;
    k.face(wall,STUCCO,[edge,spring,z+s*.62],[edge,spring,z-s*.62],[edge,top,z-s*.62],[edge,top,z+s*.62]);
    k.box(x+s*(radius+.16),spring/2,z,.32,spring,1.24,stone,STUCCO);
    k.box(x+s*(radius+.16),spring-.1,z,.53,.21,1.48,cream,STUCCO);
    k.box(x+s*(radius+.16),.4,z,.51,.8,1.43,0x826f60);
  }
  k.box(x,top+.14,z,2*outer,.28,1.52,cream,STUCCO);
  k.box(x,top+.36,z,2*outer,.16,1.67,wall,STUCCO);
}

function tree(k: Model, x: number, z: number, h: number, seed: number) {
  k.lathe(x,z,[[.41,0],[.26,1.2],[.18,h*.72]],7,0x614732);
  for (let j = 0; j < 3; j++) {
    const a = seed+j*TAU/3, u = x+sin(a)*h*.15, v = z+cos(a)*h*.15;
    k.pipe([[x,h*.36,z],[u,h*.68,v]],.16,.08,5,0x624b38);
    k.ball(u,h*(.7+.053*j),v,h*.226,7,4,[0x315e39,0x50783d,0x678c47][j],0,1.18);
  }
  k.ball(x,h*.94,z,h*.21,7,4,seed%2 ? 0x638d4c : 0x49783d,0,1.22);
}

function lantern(k: Model, x: number, z: number) {
  k.lathe(x,z,[[.26,0],[.26,.5],[.12,.85],[.075,3.1],[.28,3.24]],7,iron,METAL);
  k.lathe(x,z,[[.24,3.24],[.35,3.93]],4,amber,LIGHT,PI/4);
  k.lathe(x,z,[[.43,3.93],[.43,4.02],[.09,4.28],[0,4.46]],4,iron,METAL,PI/4);
  for (const i of [-1,1]) for (const j of [-1,1]) {
    k.pipe([[x+.17*i,3.2,z+.17*j],[x+.25*i,3.96,z+.25*j]],.029,.029,4,iron,METAL);
  }
}

function viveros(THREE: Three) {
  const k = new Model(), clay = 0xba5233, sand = 0xc59160, green = 0x205848;
  k.box(0,.075,0,32,.15,8,0xc6b597);
  k.box(0,.09,-5,7,.18,8,sand);
  arch(k,0,0,3.12,3.42,clay);
  k.box(0,7.92,0,6.78,.82,1.24,clay,STUCCO);
  k.box(0,8.37,0,7,.16,1.54,cream,STUCCO);
  for (const s of [-1,1]) {
    arch(k,s*5.96,0,1.65,2.68,clay);
    for (const x of [s*3.71,s*8.2]) {
      const h = Math.abs(x) < 4 ? 7.56 : 5.51;
      k.box(x,h/2,0,.56,h,1.59,clay,STUCCO);
      k.box(x,.67,0,.84,1.34,1.87,stone);
      k.box(x,h,0,.92,.27,1.91,cream,STUCCO);
      k.lathe(x,0,[[.38,h+.12],[.23,h+.38],[.28,h+.54],[0,h+.83]],8,stone);
    }
    // Open iron fence beyond the side portals.
    k.box(s*12.25,.57,0,7.54,1.14,.76,clay,STUCCO);
    k.box(s*12.25,1.18,0,7.66,.15,.92,cream);
    for (const y of [1.44,2.84]) k.box(s*12.25,y,0,7.54,.08,.1,green,METAL);
    for (let i = 0; i < 25; i++) {
      const x = s*(8.65+.3*i);
      k.lathe(x,0,[[.038,1.2],[.038,2.91],[.086,2.96],[0,3.23]],5,green,METAL);
    }
    lantern(k,s*9.6,2.1);
    // Round botanical seal with a branching gold sapling.
    k.disc(0,7.7,s*.81,.89,24,cream,0,s);
    k.disc(0,7.7,s*.83,.76,24,green,0,s);
    k.pipe([[0,7.08,s*.86],[0,8.06,s*.86]],.055,.024,5,cream);
    for (const side of [-1,1]) for (let j = 0; j < 3; j++) {
      const y = 7.27+.23*j, x = side*(.44-.09*j);
      k.pipe([[0,y,s*.86],[x,y+.28,s*.86]],.064,.02,5,0xceac62);
      k.disc(x,y+.28,s*.88,.11,7,0xb3ce77,0,s);
    }
  }

  // The entrance path joins the near tangent of the ochre running loop.
  const oval = (i: number, offset: number, y: number): Point =>
    [(13+offset)*sin(i*TAU/64),y,-25+(20+offset)*cos(i*TAU/64)];
  for (let i = 0; i < 64; i++) {
    k.face(0x638643,0,[0,.12,-25],oval(i,-2,.12),oval(i+1,-2,.12));
    for (const [a,b,color] of [[-2,-1.84,cream],[-1.84,1.84,sand],[1.84,2,cream]]) {
      k.face(color,0,oval(i,a,.15),oval(i,b,.15),oval(i+1,b,.15),oval(i+1,a,.15));
    }
    if (i%2 === 0) k.face(0xffdd99,0,oval(i,-.054,.16),oval(i,.054,.16),oval(i+1,.054,.16),oval(i+1,-.054,.16));
  }
  for (let i = 0; i < 24; i++) {
    if (i < 3 || i > 21) continue;
    const [x,,z] = oval(i*64/24,4.5,0);
    tree(k,x,z,8.8+1.6*cos(i*4),i);
  }
  for (let i = 0; i < 12; i++) {
    const [x,,z] = oval(i*64/12,-5,0);
    tree(k,x,z,7.4+1.5*sin(i*2),i+5);
  }
  return assemble(THREE,"Arcos de Viveros de Coyoacán",k);
}

function fountain(k: Model) {
  const quarry = 0x99877b, edge = 0xc9b6a1, aqua = 0x60b4bd;
  k.lathe(0,0,[[4.5,.18],[4.5,.35],[4.1,.35],[4.1,.52],[3.82,.52],[3.82,1.06]],16,quarry);
  k.lathe(0,0,[[3.82,1.06],[3.98,1.14],[3.98,1.28],[3.5,1.28],[3.5,.98]],16,edge);
  k.lathe(0,0,[[3.53,1.08],[0,1.08]],16,aqua,WATER);
  k.lathe(0,0,[[1.12,1.06],[1.12,1.4],[.67,1.59],[.42,2.23],[.67,2.39],
    [1.83,2.78],[1.94,2.97],[1.94,3.1],[1.74,3.1],[1.74,2.92]],16,quarry);
  k.lathe(0,0,[[1.75,3.04],[0,3.04]],16,aqua,WATER);
  k.lathe(0,0,[[.44,3],[.3,3.38],[.22,3.86],[.98,4.2],[1.05,4.38],[0,4.38]],12,edge);
  k.lathe(0,0,[[.19,4.37],[.28,4.67],[.11,4.96],[0,5.08]],10,quarry);
  for (let i = 0; i < 8; i++) {
    const angle = TAU*i/8;
    for (const [r,y,span,fall] of [[1.81,3.11,1.18,2.04],[.96,4.41,.58,1.38]]) {
      const stream: Point[] = [];
      for (let j = 0; j <= 6; j++) {
        const t = j/6, d = r+span*t;
        stream.push([d*sin(angle),y+.42*t-(fall+.42)*t*t,d*cos(angle)]);
      }
      k.pipe(stream,.053,.025,5,0xa0dae2,WATER);
    }
    k.ball(3.83*sin(angle),.83,3.83*cos(angle),.19,7,4,edge);
  }
}

function sanJacinto(THREE: Three) {
  const k = new Model(), crimson = 0xa43733, ochre = 0xd68b38;
  k.box(0,.1,0,42,.2,40,0xb8afa2,COBBLES);
  // Deep covered arcade, contrasting limewash, shuttered balconies and tile eaves.
  for (let i = -3; i <= 3; i++) {
    const x = i*5, wall = i < 0 ? crimson : ochre, roof = i < 0 ? 10.6 : 9.9;
    arch(k,x,-12,2.18,2.9,wall);
    k.box(x,3.1,-17.5,5,5.8,4.8,wall,STUCCO);
    k.box(x,(roof+6)/2,-15.8,5,roof-6,8.2,wall,STUCCO);
    k.box(x,roof,-15.8,5,.27,8.55,cream,STUCCO);
    k.box(x,roof+.25,-15.8,5,.25,8.87,0xae4b32);
    for (const [y,z,h] of [[2.1,-15,3.8],[7.78,-11.6,2.57]]) {
      k.box(x,y,z,2.14,h,.25,cream,STUCCO);
      k.box(x,y,z+.16,1.77,h-.25,.16,0x48332a);
      k.box(x,y+.21,z+.26,1.39,h-.98,.08,0x436471,GLASS);
      k.box(x,y,z+.33,.09,h-.22,.09,iron);
      for (const side of [-1,1]) k.box(x+side*1.42,y,z+.13,.61,h-.12,.14,0x26584a);
    }
    k.box(x,6.48,-11.18,2.94,.18,1.28,stone);
    k.box(x,7.38,-10.64,2.91,.08,.08,iron,METAL);
    for (let j = -5; j <= 5; j++) k.box(x+j*.28,6.98,-10.64,.045,.82,.045,iron,METAL);
    for (const side of [-1,1]) k.box(x+side*1.4,7.38,-11.17,.08,.08,1.1,iron,METAL);
    k.box(x,5.87,-13.9,5,.25,2.48,stone);
    k.pipe([[x,5.8,-13.5],[x,4.42,-13.5]],.033,.033,5,iron,METAL);
    k.ball(x,4.3,-13.5,.23,8,4,amber,LIGHT,1.4);
  }
  fountain(k);
  for (const s of [-1,1]) for (const end of [-1,1]) {
    const x = 14*s, z = end < 0 ? -4 : 11;
    lantern(k,s*8,end*7);
    k.box(x,.34,z,7.4,.33,8.4,stone);
    k.box(x,.52,z,6.9,.15,7.9,0x638344);
    for (const j of [-1,1]) tree(k,x+.65*j,z+2.25*j,7.5+cos(x+j),j+end+s);
    // Iron garden benches facing the basin.
    for (const j of [-1,1]) k.box(9.7*s,.44,z+1.2*j,.61,.48,.12,iron,METAL);
    for (let i = 0; i < 4; i++) {
      k.box((9.43+.17*i)*s,.72,z,.14,.09,3,0x81482a);
      k.box(10.05*s,.86+.15*i,z,.09,.11,3,0x99552c);
    }
    for (const j of [-1,1]) k.box(10.05*s,.94,z+1.2*j,.1,.88,.09,iron,METAL);
  }
  return assemble(THREE,"Plaza San Jacinto · San Ángel",k);
}

export const landmarks = [
  { id: "mitikah", replaces: "mitikah", name: "Torre Mítikah", district: "Xoco", lat: 19.3596, lon: -99.1678, heading: -14.3063*PI/180, radius: 126, build: mitikah },
  { id: "cineteca_nacional", replaces: "cineteca_nacional", name: "Cineteca Nacional", district: "Xoco", lat: 19.3607, lon: -99.1645, heading: -.25, radius: 90, build: cineteca },
  { id: "arcos_viveros_coyoacan", name: "Arcos de Viveros de Coyoacán", district: "Coyoacán", lat: 19.3540, lon: -99.1717, radius: 54, build: viveros },
  { id: "plaza_san_jacinto", footprint: [36, 36], name: "Plaza San Jacinto · San Ángel", district: "San Ángel", lat: 19.3455, lon: -99.1893, heading: -.13, radius: 30, build: sanJacinto },
] satisfies V2LandmarkSpec[];

export default landmarks;
