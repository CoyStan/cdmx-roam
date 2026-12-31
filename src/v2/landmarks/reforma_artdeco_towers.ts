import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
const { PI, cos, sin } = Math;
const sides = [-1, 1];
const METAL = 1, LAMP = 2, STONE = 3, CROWN = 4, WHITE = 5, LOBBY = 6;
const OFFICE = 7, DIANA = 8, DECO = 9;
const steel = 0xa1b4bb, graphite = 0x283a42, bronze = 0xa67a42, gold = 0xe1ae5b;
const pearl = 0xf4f6f2, cream = 0xead9b8, limestone = 0xd2c4aa, basalt = 0x534d49;
const honey = 0xffcc80, ice = 0xb6eaff;

function assemble(T: Three, name: string, k: Kit) {
  const material = dress(new T.MeshStandardMaterial(), "reforma-artdeco-towers", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal, vSide;
      flat varying float vKind;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vLocal = position;
        vSide = normal;
        vKind = floor(tone.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vSide;
      flat varying float vKind;
      float suiteSeed(vec2 p) {
        vec3 h = fract(p.xyx * vec3(.1031, .1137, .1099));
        h += dot(h, h.yzx + 33.33);
        return fract((h.x + h.y) * h.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .8, metal = 0., y = vLocal.y;
        if (vKind >= ${OFFICE}. && abs(vSide.y) < .5) {
          bool deco = vKind == ${DECO}.;
          bool diana = vKind == ${DIANA}.;
          float along = dot(vLocal.xz, vec2(vSide.z, -vSide.x));
          vec2 grid = vec2(along / (deco ? 1.35 : 1.65), (y - (diana ? 10. : 8.)) / 4.);
          vec2 edge = .5 - abs(fract(grid) - .5);
          vec2 fw = max(fwidth(grid), vec2(.0001));
          vec2 frame = deco ? vec2(.038,.19) : vec2(.019,.085);
          vec2 pane = smoothstep(frame - .5 * fw, frame + .5 * fw, edge);
          float fade = smoothstep(.24,.96,max(fw.x,fw.y));
          float glass = mix(pane.x * pane.y, deco ? .57 : .8, fade);
          vec2 room = floor(grid) + floor(vSide.xz * 31. + .5);
          float seed = suiteSeed(room);
          float occupied = step(.63, suiteSeed(vec2(floor(room.x / 3.), room.y)));
          vec3 lamp = deco ? vec3(1.,.57,.23) : mix(vec3(.52,.79,1.),vec3(1.,.8,.56),step(.72,seed));
          glow = lamp * glass * mix(occupied * (.28 + .55 * seed), .2, fade);
          vec3 rail = deco ? vec3(.105,.079,.055) : vec3(.035,.065,.08);
          paint = mix(rail, paint * mix(.72 + seed * .56, 1., fade), glass);
          if (diana) {
            float band = 1. - smoothstep(.018, .025 + fw.y, edge.y);
            glow += vec3(.37,.72,1.) * mix(band,.06,fade);
          }
          rough = mix(.5,.13,glass);
          metal = .42;
        } else if (vKind == ${LOBBY}.) {
          rough = .17; metal = .34;
          glow = vec3(.54,.33,.15);
        } else if (vKind == ${METAL}.) {
          rough = .28; metal = .61;
        } else if (vKind == ${LAMP}.) {
          glow = 3.8 * paint;
        } else if (vKind == ${WHITE}.) {
          glow = paint * vec3(.39,.48,.57) * (.72 + .6 * smoothstep(110.,158.,y));
        } else if (vKind == ${STONE}. || vKind == ${CROWN}.) {
          float wash = vKind == ${CROWN}. ? .91 : .08 + .68 * exp(-.14 * y);
          glow = paint * vec3(1.,.65,.31) * wash * (1. - .53 * abs(vSide.y));
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new T.Group(), mesh = new T.Mesh(k.geometry(), material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

// Place details in metres along a facade, with positive depth facing the street.
function facade(k: Kit, x: number, z: number, yaw: number) {
  const c = cos(yaw), s = sin(yaw);
  return (u: number, y: number, out: number, w: number, h: number, d: number, color: number, kind = 0) =>
    k.box(x+u*c+out*s,y,z-u*s+out*c,w,h,d,color,kind,yaw);
}

function diana(T: Three) {
  const k = new Kit();
  k.box(0,.275,-7,58,.55,54,limestone);
  k.box(0,5,-7,46,9.7,30,0x274457,LOBBY);
  k.box(0,9.45,-7,55,1.1,39,pearl,WHITE);
  k.box(0,82,-7,52,144,36,0x20466d,DIANA);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2, width = i%2 ? 36 : 52, depth = i%2 ? 26 : 18;
    const wall = facade(k,depth*sin(a),-7+depth*cos(a),a);
    const bays = i%2 ? 2 : 3, span = width/bays;
    for (let u = 3; u < width-2; u += 2) wall(u-width/2,4.7,-2.95,.19,8.5,.3,steel,METAL);
    for (let j = 0; j <= bays; j++) {
      wall(j*span-width/2,4.7,-1.5,1.1,8.6,1.15,pearl,WHITE);
    }
    // Six stacked courses of structural diamonds. Offset the crossing beams
    // slightly so their broad faces never occupy the same plane.
    for (let row = 0; row < 6; row++) {
      for (let j = 0; j < bays; j++) for (const s of sides) {
        const u = (j+.5)*span-width/2, r = depth+.88+s*.06;
        k.box(u*cos(a)+r*sin(a),22+24*row,-7-u*sin(a)+r*cos(a),
          1.35,Math.hypot(span,24),1.65,pearl,WHITE,a+PI/2,s*Math.atan2(span,24));
      }
      wall(0,10+row*24,.34,width+.8,.66,.96,pearl,WHITE);
    }
    wall(-width/2-.32,82,.32,1.85,145,1.85,pearl,WHITE);
    wall(0,154.81,.48,width+1.9,.25,1.4,ice,LAMP);
    for (let j = 0; j < width; j += 2) wall(j-width/2+1,156.5,-1,.32,3,.84,pearl,WHITE);
  }
  k.box(0,154.22,-7,55,.98,39,pearl,WHITE);
  k.box(0,156,-7,49,2.6,33,graphite,METAL);
  k.lathe(0,-7,[[13,157.3],[13,157.93],[0,157.93]],40,steel,METAL);
  k.lathe(0,-7,[[11.7,158],[11.25,158]],40,pearl,WHITE);

  // Lower return along the east side leaves a sheltered entrance court.
  k.box(12,.275,33.5,30,.55,27,basalt);
  k.box(12,4,30,24,8,28,graphite,LOBBY);
  k.box(12,48,30,27,80,31,0x456a80,OFFICE);
  for (let y = 8; y <= 88; y += 4) k.box(12,y,30,28,.58,32,steel,METAL);
  for (const s of sides) {
    for (const x of [-1,25]) k.box(x,48,30+s*15.6,.96,81,1,pearl,WHITE);
    k.box(12+s*13.8,48,30,.42,80,4,pearl,WHITE);
  }
  k.box(12,89,30,24,2,27,graphite,METAL);
  k.box(-12,6,11,20,.65,8,graphite,METAL);
  k.box(-12,5.73,15,19.6,.18,.15,ice,LAMP);
  for (const x of [-21,-3]) k.box(x,3,14,.42,5.9,.42,steel,METAL);
  return assemble(T,"Torre Diana",k);
}

function flag(k: Kit, x: number, z: number, h: number) {
  k.lathe(x,z,[[.88,1.28],[.88,1.7],[.2,1.94],[.095,h]],10,steel,METAL);
  k.ball(x,h,z,.19,8,4,gold,METAL);
  // Fold the tricolour in short strips so it has a profile from the side.
  const wave = (i: number) => .42*sin(i*PI/3);
  for (let i = 0; i < 9; i++) {
    const dz = wave(i+1)-wave(i);
    k.box(x+(i+.5)*.6,h-1.94,z+wave(i)+dz/2,Math.hypot(.6,dz)+.02,3.1,.065,
      [0x087049,pearl,0xc92b38][Math.floor(i/3)],0,-Math.atan2(dz,.6));
  }
  for (const s of sides) k.disc(x+2.7,h-1.94,z+wave(4)+s*.046,.4,12,bronze,METAL,s);
}

function senado(T: Three) {
  const k = new Kit(), glass = 0x45777c;
  // The plaza and steps cross the kerb. Seat both below the lower asphalt.
  const base = -.15;
  k.lathe(0,0,[[49.5,base],[49.5,1.28],[0,1.28]],72,limestone);
  for (const r of [37,41,45,48]) k.lathe(0,0,[[r,1.31],[r-.32,1.31]],72,basalt);
  // Run the stairs from the plaza rim, clear of the Reforma traffic lane.
  // Extend the last tread under the curved rim to meet the existing landing
  // at both ends. Keep the 1.2 m contour used by the distant model intact.
  const tread = .64;
  for (let j = 0; j < 7; j++) {
    const top = .16*(j+1), front = 49.5+(7-j)*tread, back = j === 6 ? 48.7 : front-tread;
    k.box(0,(top+base)/2,(front+back)/2,24,top-base,front-back+.02,limestone);
  }
  k.box(0,(1.28+base)/2,48,24,1.28-base,1.42,limestone);
  for (const x of [-14,0,14]) flag(k,x,41,x ? 15 : 22);

  // The outer offices wrap the north court, leaving the south plaza open.
  for (let i = -12; i <= 12; i++) {
    const a = PI+i*PI/24, wall = facade(k,0,0,a);
    wall(0,4.3,39,5.94,7.4,13,graphite,LOBBY);
    wall(0,18,39.5,6.28,20,15,glass,OFFICE);
    for (const y of [8,12,16,20,24,28]) wall(0,y,40,6.45,.68,16,limestone,STONE);
    for (const r of [31.85,47.1]) wall(0,18,r,1.3,20.5,.84,cream,STONE);
    wall(0,4.3,31.8,1.1,7.45,1.3,limestone,STONE);
    wall(0,1.34,30.4,.68,.12,.6,honey,LAMP);
  }

  // Project the parliamentary slab beyond a narrower pair of shear walls.
  const office = facade(k,-29,13,-.21);
  office(0,6,0,12,11.8,20,graphite,LOBBY);
  for (const s of sides) office(s*6.4,6,0,1.1,12,23,cream,STONE);
  office(0,28,0,16,32,33,0x34535a,OFFICE);
  for (let y = 12; y <= 44; y += 4) office(0,y,0,17.3,.6,34,limestone,STONE);
  for (const s of sides) {
    office(0,28,s*16.6,16.8,32,.76,cream,STONE);
    office(0,27.8,s*17,3.4,30,.24,bronze,METAL);
    for (let u = -15; u <= 15; u += 3) office(s*8.14,28,u,.87,32,.28,steel,METAL);
    office(0,11.64,s*16.6,16.3,.18,.21,honey,LAMP);
  }
  office(0,44.75,0,14,1.1,30,basalt);

  // Pleno drum with a semicircle of projecting limestone blades, a shaded
  // glass lobby and three concentric steps up to the roof lantern.
  const z = 11;
  // A straight committee wing encloses the rear half of the chamber.
  k.box(0,4,-.5,33,6,23,0x375652,LOBBY);
  k.box(0,7.54,-.5,40.2,1.12,23,cream,STONE);
  k.box(0,15.5,-.5,37.4,15,23,glass,OFFICE);
  k.box(0,23.78,-.5,41,1.72,23,cream,CROWN);
  for (let x = -18; x <= 18; x += 3) k.box(x,15.5,-12,.49,15,.95,cream,STONE);
  k.lathe(0,z,[[16,1.28],[16,7]],64,0x375652,LOBBY);
  k.lathe(0,z,[[16,7],[20,7],[20,8],[18.6,8]],64,cream,STONE);
  k.lathe(0,z,[[18.6,8],[18.6,23]],64,glass,LOBBY);
  for (const y of [12,16,20]) k.lathe(0,z,[[18.72,y],[18.72,y+.22]],64,steel,METAL);
  for (let i = -16; i <= 16; i++) {
    const wall = facade(k,0,z,i*PI/32);
    wall(0,15.5,19.2,i%2 ? .29 : .8,15.4,1.72,cream,STONE);
    wall(0,3.86,16.12,.23,6.3,.45,bronze,METAL);
    if (i%2) continue;
    wall(0,7.98,20,.66,.15,.43,honey,LAMP);
    wall(0,1.36,21,.58,.16,.54,honey,LAMP);
  }
  k.lathe(0,z,[[18.6,23],[20.4,23],[20.4,24.6],[16,24.6],[16,25.6],[12,25.6],[12,26.4],[8,26.4]],64,cream,CROWN);
  k.lathe(0,z,[[20.46,23.1],[20.46,23.39]],64,honey,LAMP);
  k.lathe(0,z,[[8,26.4],[6,27.5],[0,28.2]],48,glass,METAL);
  k.box(0,5.55,29,14,.55,7,bronze,METAL);
  k.box(0,5.31,32.5,13.7,.18,.16,honey,LAMP);
  for (const s of sides) {
    k.box(s*6,3,32,.52,4.8,.52,bronze,METAL);
    for (let j = 0; j < 6; j++) {
      const x = s*(3+2*j);
      k.box(x,1.39,47-.011*x*x,.58,.22,.56,honey,LAMP);
    }
  }
  return assemble(T,"Senado de la República",k);
}

// A recessed bronze shopfront framed by stepped jambs and a sunburst grille.
function entrance(k: Kit, x: number, z: number, yaw: number) {
  const wall = facade(k,x,z,yaw);
  wall(0,3.85,.12,9.4,7.7,.45,basalt,STONE);
  wall(0,2.57,.42,7,4.9,.3,0x3b504d,LOBBY);
  for (let i = -3; i <= 3; i++) wall(i*1.12,2.55,.61,.12,4.9,.14,bronze,METAL);
  for (const s of sides) for (let j = 0; j < 3; j++) {
    wall(s*(3.64+j*.54),3.93-j*.28,.66-j*.17,.51,7.86-j*.56,.74,cream,STONE);
    wall(s*(3.64+j*.54),.45,.7-j*.17,.52,.9,.79,bronze,METAL);
  }
  for (let i = -5; i <= 5; i++) {
    const a = i*PI/12, h = 2.24+.58*Math.abs(sin(a));
    k.box(x+.5*h*sin(a)*cos(yaw)+.51*sin(yaw),5.08+.5*h*cos(a),
      z-.5*h*sin(a)*sin(yaw)+.51*cos(yaw),.21,h,.135,gold,METAL,yaw+PI/2,a);
  }
  wall(0,4.84,1.52,8.6,.36,3.1,bronze,METAL);
  wall(0,4.72,3.1,8.48,.14,.12,honey,LAMP);
}

// The floors share a four-metre pitch with the spandrels in the glass shader.
function tier(k: Kit, x: number, z: number, w: number, d: number, base: number,
  floors: number, bays: number, fluted: boolean, crown = false) {
  const h = 4*floors, y = base+h/2, kind = crown ? CROWN : STONE;
  const stone = fluted ? cream : 0xd6c3a3;
  k.box(x,y,z,w,h,d,fluted ? 0x40535a : 0x35505d,DECO);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2, width = i%2 ? d : w, depth = i%2 ? w : d;
    const wall = facade(k,x+depth/2*sin(a),z+depth/2*cos(a),a);
    const n = i%2 ? Math.round(bays*d/w) : bays;
    for (let j = 0; j <= n; j++) {
      const u = (j/n-.5)*(width-.66), edge = j === 0 || j === n;
      const size = edge ? 1.28 : fluted ? .98 : .69;
      wall(u,y,.18,size,h,.64,stone,kind);
      if (fluted) {
        for (const s of sides) wall(u+s*.25,y,.53,.16,h-.74,.18,0xffedca,kind);
        wall(u,base+h-.7,.38,size+.28,.46,.81,limestone,kind);
        wall(u,base+.37,.33,size+.16,.42,.64,bronze,METAL);
      } else {
        wall(u,y,.56,.24,h-.58,.18,edge ? gold : limestone,edge ? METAL : kind);
      }
    }
  }
  k.box(x,base+h-.32,z,w+1.74,.64,d+1.74,stone,kind);
  k.box(x,base+h-.71,z,w+1.84,.14,d+1.84,crown ? honey : bronze,crown ? LAMP : METAL);
}

function elMoro(T: Three) {
  const k = new Kit(), sandstone = 0xc4a889;
  // Two splayed wings recede from the central prow.
  for (const s of sides) {
    const wing = facade(k,s*15,.7,s*.55);
    wing(0,.27,0,30,.54,20,basalt);
    wing(0,4,0,29,8,18,graphite,LOBBY);
    wing(0,18,0,29,20,18,0x385260,DECO);
    for (const y of [8,12,16,20,24,28]) wing(0,y,0,30,.8,19,sandstone,STONE);
    for (let j = -4; j <= 4; j++) {
      for (const face of sides) wing(j*3.44,14,face*9,.82,28,1.14,cream,STONE);
    }
    wing(s*14.15,14,0,1.1,28,18.3,limestone,STONE);
    wing(0,29.2,0,26,2.1,15,sandstone,STONE);
  }
  k.box(0,4,-13,21,8,17,basalt,STONE);
  k.box(0,20,-13,20,24,16,0x465864,DECO);
  for (let j = -3; j <= 3; j++) k.box(j*3.1,20,-21,.9,24,.94,sandstone,STONE);
  k.box(0,32,-13,21,.74,17,limestone,STONE);
  k.box(0,4,3,24,8,31,basalt,STONE);
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      k.box(s*(6.3+i*2),4,18.55,1.55,6.9,.22,graphite,LOBBY);
      k.box(s*(7.25+i*2),4,18.8,.42,8,.66,limestone,STONE);
    }
  }
  entrance(k,0,18.5,0);
  tier(k,0,3,24,30,8,12,8,false);
  tier(k,0,4.5,19,27,56,2,6,false);
  tier(k,0,8.5,14.5,19,64,2,5,false,true);
  tier(k,0,11,10,12,72,2,3,false,true);

  // Staggered vertical fins run past each setback and into the beacon base.
  for (let i = -4; i <= 4; i++) {
    const top = 81-4.3*Math.abs(i), x = i*1.49;
    k.box(x,(top+8)/2,18.82,.83,top-8,1.42,cream,STONE);
    k.box(x,top-4.1,18.88,.68,8.6,1.54,cream,CROWN);
    k.box(x,top-4.1,19.68,.23,8.3,.12,honey,LAMP);
  }
  k.box(0,80.7,13,8,1.4,10,cream,CROWN);
  k.lathe(0,11,[[3.9,81.4],[3.9,82.2],[2.6,82.2],[2.6,83.4],[1.15,84],[.43,99],[.12,106.6]],20,bronze,METAL);
  for (const y of [83,85,97,99]) {
    const r = y < 90 ? 2.8 : 1.68;
    k.lathe(0,11,[[r,y],[r,y+.42],[.5,y+.42]],24,0xff653b,LAMP);
  }
  // Two upright neon hoops, open to the sky around a brass LN monogram.
  for (const [r,width,color] of [[5.65,.48,0xff4a28],[4.95,.2,honey]]) {
    for (let j = 0; j < 64; j++) {
      const a = j*PI/32;
      k.box(r*cos(a),91+r*sin(a),11,.64,(r+width/2)*2*Math.tan(PI/64),width,color,LAMP,PI/2,-a);
    }
  }
  for (const s of sides) {
    const z = 11+s*1.1;
    for (const y of [88.75,93.25]) k.box(0,y,11+s*.84,7,.18,.43,graphite,METAL);
    for (const x of [-2.55,.05,2.55]) k.box(x,91,z,.46,4.95,.25,honey,LAMP);
    k.box(-1.69,88.75,z,2.14,.46,.25,honey,LAMP);
    k.box(1.3,91,z,.25,5.4,.45,honey,LAMP,PI/2,-.5);
  }
  k.ball(0,106.6,11,.4,10,6,0xff4422,LAMP);
  return assemble(T,"Edificio El Moro (Lotería Nacional)",k);
}

function laNacional(T: Three) {
  const k = new Kit();
  k.box(0,.18,0,30,.36,28,basalt);
  k.box(0,4,0,28,8,26,0x38494b,LOBBY);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2, r = i%2 ? 14 : 13;
    const wall = facade(k,r*sin(a),r*cos(a),a);
    for (let j = -4; j <= 4; j++) {
      if (i === 2 && Math.abs(j) < 2) continue;
      const u = j*(i%2 ? 3.1 : 3.35);
      wall(u,4,.22,1.18,8,1.12,cream,STONE);
      wall(u,1,.26,1.44,2,1.21,basalt,STONE);
      wall(u,7.22,.31,1.59,.6,1.38,bronze,METAL);
      wall(u,4.55,.8,.28,3.6,.14,honey,LAMP);
    }
  }
  entrance(k,0,-13,PI);
  k.box(0,7.8,0,30,.86,28,limestone,STONE);
  tier(k,0,0,28,26,8,6,9,true);
  tier(k,.6,-.5,25,23,32,2,8,true);
  tier(k,1.4,-1.9,20,18,40,1,6,true,true);
  tier(k,1.4,-1.9,16,14,44,1,5,true,true);

  // Crown lantern with paired gilded reeds and stepped, floodlit shoulders.
  for (let i = 0; i < 3; i++) {
    k.box(1.4,48.5+i,-1.9,15-i*1.7,1,13-i*1.7,cream,CROWN);
    k.box(1.4,48.86+i,-1.9,15.17-i*1.7,.19,13.17-i*1.7,gold,METAL);
  }
  k.box(1.4,52.5,-1.9,9,3,7,graphite,LOBBY);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2, wall = facade(k,1.4,-1.9,a), r = i%2 ? 4.5 : 3.5;
    for (let j = -3; j <= 3; j++) {
      const u = j*(i%2 ? 1.1 : 1.45), h = 3.93-.29*Math.abs(j);
      wall(u,51+h/2,r,.49,h,.66,cream,CROWN);
      wall(u,51+h/2,r+.36,.15,h,.1,honey,LAMP);
    }
  }
  k.box(1.4,54.25,-1.9,9.6,.53,7.6,cream,CROWN);
  k.box(1.4,54.75,-1.9,7,.5,5,bronze,METAL);
  return assemble(T,"Edificio La Nacional",k);
}

// The loader retains each baked anchor and collision field. Use its local
// orientation as well, converting clockwise catalogue headings to Three.js yaw.
export const landmarks = [
  { id: "torre_diana_diagrid", replaces: "torre_diana", name: "Torre Diana", district: "Cuauhtémoc",
    lat: 19.4258, lon: -99.1726, heading: 26.3*PI/180, radius: 64, build: diana },
  { id: "senado_pleno", replaces: "senado_republica", name: "Senado de la República", district: "Tabacalera",
    lat: 19.4317, lon: -99.1566, heading: 24*PI/180, radius: 76, build: senado },
  { id: "el_moro_loteria", replaces: "edificio_el_moro", name: "Edificio El Moro (Lotería Nacional)", district: "Tabacalera",
    lat: 19.4357, lon: -99.1502, heading: 28*PI/180, radius: 40, build: elMoro },
  { id: "la_nacional_artdeco", replaces: "edificio_la_nacional", name: "Edificio La Nacional", district: "Centro Histórico",
    lat: 19.4342, lon: -99.1411, heading: 0, radius: 26, build: laNacional },
] satisfies V2LandmarkSpec[];

export default landmarks;
