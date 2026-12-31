import { Color, Vector2, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const { PI, cos, sin, sqrt } = Math, TAU = 2 * PI;
const STONE = 1, METAL = 2, LIGHT = 3, WATER = 4, JET = 5, GLAZE = 6, PAVING = 7, TILE = 8;
const ivory = 0xf3e6c9, cantera = 0xcaa58a, rose = 0xa87560, slate = 0x544949;
const iron = 0x213e38, gold = 0xdca646, amber = 0xffce81, pool = 0x27aaa8;
const cobalt = 0x154590, porcelain = 0xfff8dd, jade = 0x16827b;
const alamedaName = "Alameda Central · Fuente Central y Glorieta";
const riscoName = "Museo Casa del Risco · Fuente de Talavera (San Ángel)";
const pushkinName = "Jardín Pushkin (Roma Norte)";
const sucreName = "Parque Mariscal Sucre & Kiosco (Del Valle)";

// Local metres. At angle zero the radius points along +Z and the tangent along +X.
function polar(a: number, r: number, y: number, tangent = 0): Point {
  return [r*sin(a) + tangent*cos(a), y, r*cos(a) - tangent*sin(a)];
}

class Plaza extends Kit {
  private color = new Color();
  lights: Vector2[] = [];

  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const u = new Vector3(...b).sub(new Vector3(...a));
    const v = new Vector3(...c).sub(new Vector3(...a));
    const n = u.cross(v).normalize().multiplyScalar(127);
    const rgb = this.color.setHex(hex).toArray().map(t => Math.round(255*sqrt(t)));
    const base = this.pos.length/3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(n.x,n.y,n.z);
      this.tone.push(...rgb,kind);
    }
    this.idx.push(base,base+1,base+2);
    if (d) this.idx.push(base,base+2,base+3);
  }

  // Curved beams, garden edging and seats with closed ends.
  arc(a: number, b: number, steps: number, r: number, width: number,
      bottom: number, top: number, hex: number, kind = STONE) {
    const section = (angle: number) => [
      polar(angle,r+width/2,bottom), polar(angle,r+width/2,top),
      polar(angle,r-width/2,top), polar(angle,r-width/2,bottom),
    ];
    let left = section(a);
    this.face(hex,kind,left[0],left[1],left[2],left[3]);
    for (let i = 1; i <= steps; i++) {
      const right = section(a+(b-a)*i/steps);
      for (let j = 0; j < 4; j++) {
        const next = (j+1)%4;
        this.face(hex,kind,left[j],right[j],right[next],left[next]);
      }
      left = right;
    }
    this.face(hex,kind,left[3],left[2],left[1],left[0]);
  }
}

function finish(THREE: Three, name: string, k: Plaza) {
  // Approximate the warm pools on the ground within the same opaque batch.
  const lights = k.lights;
  const alameda = name === alamedaName;
  const material = dress(new THREE.MeshStandardMaterial(), "cdmx-plazas-" + lights.length + "-" + alameda, shader => {
    shader.uniforms.uPlazaLights = { value: lights };
    const varyings = `
      varying vec3 vPaint, vLocal;
      flat varying float vKind;`;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 tone; ${varyings}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vKind = floor(tone.a * 255. + .5);
        vLocal = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform vec2 uPlazaLights[${lights.length}]; ${varyings}`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, warm = vec3(1.,.53,.19), glow = vec3(0.);
        vec2 p = vLocal.xz;
        float y = vLocal.y, rough = .84, metal = 0.;
        if (vKind == ${LIGHT}.) {
          glow = 4.2 * paint;
        } else if (vKind == ${PAVING}.) {
          ${alameda ? `
          // Staggered limestone flags. Fade narrow joints before they alias.
          vec2 cell = p * vec2(1.2, 1.8);
          cell.x += .5 * mod(floor(cell.y), 2.);
          vec2 edge = abs(fract(cell) - .5);
          float joint = smoothstep(.467, .5, max(edge.x,edge.y));
          float fleck = fract(52.982 * fract(dot(floor(cell),vec2(.06711,.00584))));
          paint *= .65 + .14 * fleck - .25 * joint * (1. - smoothstep(6., 18., vViewPosition.z));
          // Each of the eight lamps sits on the same radius as its stone seat.
          float foot = 0.;` : ""}
          float spill = .04;
          for (int i = 0; i < ${lights.length}; i++) {
            vec2 d = p - uPlazaLights[i];
            ${alameda ? `
            vec2 radial = uPlazaLights[i] / 17.34;
            vec2 seat = abs(vec2(dot(d,radial)+1.71, dot(d,vec2(-radial.y,radial.x))));
            foot += (1.-smoothstep(.18,.85,seat.x)) * (1.-smoothstep(1.35,2.,seat.y))
                  + 1.-smoothstep(.01,.21,dot(d,d));` : ""}
            spill += 1.35 * exp(-.115 * dot(d,d));
          }
          ${alameda ? "paint *= 1. - .55 * min(1., foot);" : ""}
          glow = warm * paint * spill;
        } else if (vKind == ${STONE}.) {
          ${alameda ? "paint *= .53 + .27 * smoothstep(.2, 1.4, y);" : ""}
          glow = warm * paint * (.09 + .52 * exp(-.29*y));
        } else if (vKind == ${METAL}.) {
          metal = .55; rough = .36;
          glow = warm * (.045 + .47 * paint);
        } else if (vKind == ${GLAZE}. || vKind == ${TILE}.) {
          if (vKind == ${TILE}.) {
            vec2 cell = vLocal.xy * 3.;
            vec2 edge = abs(fract(cell) - .5);
            float grout = smoothstep(.44,.5,max(edge.x,edge.y));
            paint = mix(paint,vec3(.8,.7,.53),.63*grout);
          }
          rough = .22;
          glow = paint * vec3(.73,.56,.42);
        } else if (vKind == ${WATER}.) {
          float ripple = sin(5.*p.x + 2.*p.y + 1.7*uTime) + sin(6.*p.y - 2.1*uTime + sin(3.*p.x));
          float glint = smoothstep(1.47,2.,ripple);
          paint = paint * (1. + .14*ripple) + glint * vec3(.35,.49,.44);
          rough = .15 + .035*ripple; metal = .29;
          glow = paint * .76 + warm * glint * .56;
        } else if (vKind == ${JET}.) {
          float foam = .78 + .21*sin(15.*y + 9.*uTime + 8.*p.x);
          paint *= foam; rough = .16;
          glow = paint * vec3(.58,1.15,1.22);
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uNight * glow;");
  });
  const group = new THREE.Group(), mesh = new THREE.Mesh(k.geometry(),material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

function lamp(k: Plaza, x: number, z: number, yaw: number, lantern = false) {
  k.lights.push(new Vector2(x,z));
  k.lathe(x,z,[[.33,.06],[.33,.38],[.21,.49],[.18,.97],[.1,1.14],[.072,3.73],
    [.18,3.91],[.13,4.06],[.13,4.41]],8,iron,METAL);
  if (lantern) {
    k.lathe(x,z,[[.11,4.27],[.29,4.41],[.44,5.09]],6,amber,LIGHT);
    k.lathe(x,z,[[.48,5.08],[.22,5.26],[.093,5.36],[0,5.63]],6,iron,METAL);
    for (let i = 0; i < 6; i++) {
      const a = i*PI/3;
      k.pipe([[x+.29*cos(a),4.41,z+.29*sin(a)],[x+.44*cos(a),5.09,z+.44*sin(a)]],.032,.032,4,iron,METAL);
    }
    return;
  }
  for (const side of [-1,1]) {
    const at = (u: number, y: number): Point => [x+side*u*cos(yaw),y,z-side*u*sin(yaw)];
    k.pipe([at(0,3.18),at(.26,3.21),at(.62,3.5),at(.74,3.83)],.059,.044,5,iron,METAL);
    k.pipe([at(0,3.72),at(.31,3.69),at(.39,3.56),at(.27,3.52)],.035,.028,4,iron,METAL);
    const [u,,v] = at(.74,0);
    k.lathe(u,v,[[.05,3.76],[.19,3.89],[.19,3.96]],6,gold,METAL);
    k.ball(u,4.15,v,.255,7,4,amber,LIGHT,1.16);
    k.lathe(u,v,[[.19,4.36],[.07,4.46],[0,4.61]],6,iron,METAL);
  }
  k.ball(x,4.68,z,.344,8,5,0xffdf9b,LIGHT,1.12);
  k.lathe(x,z,[[.24,4.94],[.09,5.07],[0,5.35]],8,iron,METAL);
}

function bench(k: Plaza, a: number, r: number) {
  k.box(...polar(a,r,.66),3.48,.18,.85,ivory,STONE,a);
  k.box(...polar(a,r+.34,1.04),3.27,.66,.17,cantera,STONE,a,.14);
  k.box(...polar(a,r+.39,1.4),3.44,.12,.26,ivory,STONE,a);
  for (const s of [-1,1]) {
    k.box(...polar(a,r,.37,s*1.28),.34,.52,.63,cantera,STONE,a);
    k.box(...polar(a,r,.88,s*1.56),.2,.35,.77,ivory,STONE,a);
    k.ball(...polar(a,r+.38,1.54,s*1.59),.143,6,3,cantera,STONE);
  }
}

function stream(k: Plaza, from: Point, to: Point, rise: number, width: number) {
  const arc: Point[] = [];
  for (let i = 0; i <= 7; i++) {
    const t = i/7;
    arc.push([from[0]*(1-t)+to[0]*t,from[1]*(1-t)+to[1]*t+4*rise*t*(1-t),from[2]*(1-t)+to[2]*t]);
  }
  k.pipe(arc,width,.61*width,4,0xb9ebed,JET);
  k.ball(...to,width*2.8,6,3,0xd4f2e9,JET,.43);
}

function alameda(THREE: Three) {
  const k = new Plaza();
  k.lathe(0,0,[[19,-.15],[19,.12],[0,.12]],96,0xd6c8aa,PAVING);
  // Two-tone marble compass points alternate between the eight park approaches.
  for (let i = 0; i < 16; i++) {
    const a = i*PI/8, t = PI/16;
    const root = polar(a,6.8,.14), tip = polar(a,i%2 ? 13.6 : 17.5,.14);
    k.face(ivory,PAVING,root,tip,polar(a+t,8.3,.14));
    k.face(i%2 ? rose : slate,PAVING,root,polar(a-t,8.3,.14),tip);
    if (i%2) {
      const [x,,z] = polar(a,17.34,0);
      lamp(k,x,z,a);
      bench(k,a,15.63);
    }
  }
  for (const r of [6.55,6.91,17.65,18.53]) k.lathe(0,0,[[r,.16],[r-.18,.16]],64,slate,PAVING);
  k.lathe(0,0,[[6.2,.12],[6.2,.32],[5.93,.32],[5.93,.49],[5.53,.49],[5.53,.98]],56,cantera,STONE);
  k.lathe(0,0,[[5.53,.89],[5.72,1.01],[5.72,1.19],[5.02,1.19],[5.02,.86]],56,ivory,STONE);
  k.lathe(0,0,[[5.05,1.01],[0,1.01]],56,pool,WATER);
  k.lathe(0,0,[[1.58,.93],[1.58,1.34],[1.16,1.51],[.96,2.1],[1.34,2.34],
    [.78,2.57],[.6,3.68],[.38,4.45],[.6,4.71],[.32,5.32],[.25,5.81],[0,5.84]],24,cantera,STONE);
  for (const [r,y,landing,level] of [[2.85,3.35,4.12,1.02],[1.56,5.19,2.18,3.33]]) {
    k.lathe(0,0,[[r*.22,y-.97],[r*.38,y-.72],[r*.7,y-.54],[r*.94,y-.25],
      [r,y-.12],[r,y],[r-.15,y],[r-.22,y-.18]],32,ivory,STONE);
    k.lathe(0,0,[[r-.15,y-.035],[0,y-.035]],32,pool,WATER);
    for (let j = 0; j < 8; j++) {
      const a = j*PI/4;
      stream(k,polar(a,r-.1,y),polar(a,landing,level),.69,.075);
      k.ball(...polar(a+PI/8,r*.89,y-.36),.18,7,4,cantera,STONE,1.21);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i+.5)*PI/4;
    stream(k,polar(a,.12,5.78),polar(a,1.05,5.16),1.11,.065);
    k.ball(...polar(a,4.68,1.04),.15,6,3,amber,LIGHT,.58);
  }
  return finish(THREE,alamedaName,k);
}

// A recessed dish with a raised gilt rim and a six-petal painted centre.
function plate(k: Plaza, x: number, y: number, z: number, r: number, ink: number) {
  const at = (i: number, scale: number, depth: number): Point =>
    [x+r*scale*cos(i*PI/6),y+r*scale*sin(i*PI/6),z+depth*r];
  for (let i = 0; i < 12; i++) {
    const j = i+1;
    k.face(i%2 ? ink : gold,GLAZE,at(i,1,0),at(j,1,0),at(j,.88,.31),at(i,.88,.31));
    k.face(porcelain,GLAZE,at(i,.88,.31),at(j,.88,.31),at(j,.6,.17),at(i,.6,.17));
    const a = at(i,.6,.17), b = at(j,.6,.17), mid = at(i+.5,.27,.17);
    k.face(ink,GLAZE,a,b,mid);
    k.face(i%2 ? ivory : ink,GLAZE,mid,b,at(0,0,.17));
    k.face(i%2 ? ink : ivory,GLAZE,a,mid,at(0,0,.17));
  }
  k.disc(x,y,z+.18*r,.15*r,8,gold,GLAZE);
}

function shell(k: Plaza, x: number, y: number, z: number, r: number) {
  const edge = (i: number): Point => {
    const a = (i-8)*.152;
    return [x+r*sin(a),y+r*cos(a)*(i%2 ? 1 : .94),z+r*(i%2 ? .35 : .08)];
  };
  for (let i = 0; i < 16; i++) {
    k.face(i%2 ? porcelain : 0xe0ad68,GLAZE,[x,y,z],edge(i+1),edge(i));
  }
  k.ball(x,y,z,r*.16,7,4,ivory,GLAZE);
}

// A barrel-vaulted passage with a stone archivolt at each end.
function portal(k: Plaza, front: number, back: number) {
  const point = (i: number, r: number, z: number): Point => [r*cos(i*PI/16),3.1+r*sin(i*PI/16),z];
  for (let i = 0; i < 16; i++) {
    k.face(rose,STONE,point(i,2,front),point(i+1,2,front),point(i+1,2,back),point(i,2,back));
    for (const s of [-1,1]) {
      const z = s > 0 ? front : back;
      const j = s > 0 ? i : i+1, a = point(j,2,z), b = point(j+s,2,z);
      k.face(cantera,STONE,b,a,[a[0],5.6,z],[b[0],5.6,z]);
      k.face(i%2 ? ivory : cantera,STONE,point(j,2.38,z+s*.06),point(j+s,2.38,z+s*.06),
        point(j+s,2,z+s*.06),point(j,2,z+s*.06));
    }
  }
  for (const s of [-1,1]) {
    k.box(s*2.19,1.67,front+.06,.38,3.04,.31,cantera,STONE);
    k.box(s*2.19,3.08,front+.08,.57,.28,.45,ivory,STONE);
  }
}

function courtyard(k: Plaza) {
  const ochre = 0xd78c49, wine = 0x993f2f;
  k.box(0,.03,0,32,.44,32,0xc7815d,PAVING);
  k.box(0,5.2,-12.5,32,10,7,ochre,STONE);
  for (const s of [-1,1]) {
    k.box(s*12.5,5.2,0,7,10,18,ochre,STONE);
    k.box(s*9,5.2,12.5,14,10,7,ochre,STONE);
  }
  k.box(0,7.9,12.5,4,4.6,7,ochre,STONE);
  portal(k,16,9);
  // The upper gallery overlooks the open courtyard. Its outer walls face the street.
  for (let side = 0; side < 4; side++) {
    const a = side*PI/2;
    const wall = (u: number, y: number, r: number, w: number, h: number, d: number,
        color: number, kind = STONE) => k.box(...polar(a,r,y,u),w,h,d,color,kind,a);
    const panel = (u: number, y: number, r: number, w: number, h: number, color: number, kind = STONE) => {
      k.face(color,kind,polar(a,r,y-h/2,u-w/2),polar(a,r,y-h/2,u+w/2),
        polar(a,r,y+h/2,u+w/2),polar(a,r,y+h/2,u-w/2));
    };
    wall(0,10.31,12.5,side%2 ? 17.7 : 32,.23,7.3,wine);
    wall(0,10.59,15.91,32,.4,.36,cantera);
    wall(0,10.85,15.91,32.2,.14,.54,ivory);
    wall(0,5.57,16,32,.33,.35,ivory);
    wall(0,9.89,16,32,.36,.46,cantera);
    wall(0,10.42,9,18,.43,.42,ivory);
    for (let j = -3; j <= 3; j++) {
      const u = j*4.25;
      for (const y of [2.84,7.72]) {
        if (side === 0 && j === 0 && y < 5) continue;
        panel(u,y,16.045,2.09,3.08,cantera);
        panel(u,y,16.15,1.62,2.66,0x463933);
        panel(u,y,16.18,1.32,2.25,j%2 ? 0x345056 : 0x966239,GLAZE);
        panel(u,y,16.21,.09,2.48,iron,METAL);
        wall(u,y-1.48,16.18,2.26,.22,.54,ivory);
      }
    }
    if (side === 2) continue;
    wall(0,5.48,8.12,side%2 ? 18 : 14.2,.31,2.04,cantera);
    wall(0,6.58,7.18,17,.11,.12,iron,METAL);
    for (let j = -2; j <= 2; j++) {
      const u = j*3.55;
      wall(u,7.8,8.98,1.89,3.48,.2,rose);
      wall(u,7.8,8.83,1.51,3.12,.18,0x60432e);
      if (side === 0 && j === 0) continue;
      const [x,,z] = polar(a,7.45,0,u);
      k.lathe(x,z,[[.41,.24],[.41,.76],[.26,.94],[.21,4.88],[.39,5.09],[.39,5.35]],8,ivory,STONE);
      wall(u,6.02,7.18,.15,1.16,.19,iron,METAL);
    }
    for (let j = -12; j <= 12; j++) {
      const [x,,z] = polar(a,7.18,0,j*.67);
      k.pipe([[x,5.62,z],[x,6.59,z]],.042,.042,3,iron,METAL);
    }
    for (const u of [-5.32,5.32]) {
      const [x,,z] = polar(a,7.89,0,u);
      k.lights.push(new Vector2(x,z));
      k.lathe(x,z,[[0,4.48],[.19,4.48],[.24,4.96]],6,amber,LIGHT);
      k.lathe(x,z,[[.28,4.96],[.06,5.2],[.06,5.34]],6,iron,METAL);
    }
  }
}

function risco(THREE: Three) {
  const k = new Plaza();
  courtyard(k);
  // Stepped retablo, flanked by paired spiral volutes and urns.
  for (const [w,y,h] of [[12.6,3.53,6.5],[9.6,7.48,1.4],[6.2,8.98,1.6],[3.4,10.56,1.56]]) {
    k.box(0,y,-8.32,w,h,1.46,cantera,STONE);
    k.box(0,y,-7.51,w-.42,h-.12,.22,cobalt,TILE);
    k.box(0,y+h/2,-7.48,w+.26,.18,.48,gold,GLAZE);
  }
  for (const s of [-1,1]) {
    for (const [x,top] of [[5.53,6.77],[3.97,8.17],[2.32,9.76]]) {
      const u = s*x;
      k.lathe(u,-7.41,[[.42,top],[.19,top+.25],[.42,top+.55],[.27,top+.81],[.35,top+.9],[0,top+.93]],9,porcelain,GLAZE);
      k.ball(u,top+1.07,-7.41,.21,7,4,jade,GLAZE,1.29);
      for (let j = 0; j < 3; j++) plate(k,u,2.06+1.48*j,-7.39,.553,j%2 ? cobalt : jade);
      shell(k,u,5.88,-7.32,.79);
    }
    for (let i = 0; i < 3; i++) {
      const curl: Point[] = [];
      for (let j = 0; j <= 16; j++) {
        const t = j/16, a = 2.26*PI*t, r = 1.08-.91*t;
        curl.push([s*(4.45-1.58*i+r*cos(a)),6.78+1.48*i+r*sin(a),-7.04]);
      }
      k.pipe(curl,.158,.077,6,i%2 ? porcelain : gold,GLAZE);
      const [u,v] = curl[0];
      k.pipe([[u,v,-7.54],curl[0]],.18,.137,6,gold,GLAZE);
    }
    for (const [x,y] of [[2.35,7.47],[3.94,7.47],[2.32,8.95]]) plate(k,x*s,y,-7.38,.594,cobalt);
    shell(k,1.03*s,9.99,-7.36,1.19);
  }
  plate(k,0,8.25,-7.38,1.41,jade);
  plate(k,0,10.57,-7.38,.69,cobalt);
  shell(k,0,4.77,-7.28,1.93);
  k.lathe(0,-4.17,[[4.12,.24],[4.12,.6],[3.87,.65],[3.87,1.17],[3.46,1.17],[3.46,.79]],32,jade,GLAZE);
  k.lathe(0,-4.17,[[3.51,1.03],[0,1.03]],32,pool,WATER);
  for (let i = 0; i < 32; i++) {
    const a = (i+.5)*TAU/32, [x,y,z] = polar(a,3.65,1.21);
    k.box(x,y,z-4.17,.66,.135,.57,i%2 ? porcelain : cobalt,GLAZE,a);
    const tile = (u: number, y: number): Point => {
      const [tx,,tz] = polar(a,3.88,y,u);
      return [tx,y,tz-4.17];
    };
    k.face(i%2 ? gold : porcelain,GLAZE,tile(0,.68),tile(.22,.88),tile(0,1.08),tile(-.22,.88));
  }
  k.lathe(0,-6.32,[[.73,.96],[.73,1.36],[.37,1.79],[.44,2.35]],16,cobalt,GLAZE);
  k.lathe(0,-6.83,[[.41,2.85],[.25,3.41],[.36,4.03]],16,jade,GLAZE);
  for (const [y,r,z] of [[4.73,1.02,-6.83],[2.96,1.68,-6.32]]) {
    k.lathe(0,z,[[.24,y-.92],[.72*r,y-.56],[r,y-.21],[r,y],[r-.12,y],[r-.19,y-.24]],24,porcelain,GLAZE);
    k.lathe(0,z,[[r+.01,y-.25],[r+.01,y-.12]],24,cobalt,GLAZE);
    k.lathe(0,z,[[r-.13,y-.05],[0,y-.05]],24,pool,WATER);
    for (let j = -2; j <= 2; j++) {
      const [x,,d] = polar(j*.43,r-.04,y);
      stream(k,[x,y,z+d],[x*1.34,y>4 ? 2.92 : 1.04,z+d+(y>4 ? .65 : .89)],.54,.072);
    }
  }
  stream(k,[0,5.16,-7.3],[0,4.69,-6.45],.36,.1);
  return finish(THREE,riscoName,k);
}

function tree(k: Plaza, x: number, z: number, h: number) {
  const bark = 0x674d39;
  k.pipe([[x,.04,z],[x-.16,h*.44,z],[x+.2,h*.8,z]],.29,.11,6,bark);
  for (let j = 0; j < 4; j++) {
    const a = j*2.4+x, r = j === 3 ? .12 : h*.148;
    const crown: Point = [x+r*sin(a),h*(.64+j*.08),z+r*cos(a)];
    k.pipe([[x-.16,h*.39,z],crown],.15,.063,5,bark);
    k.ball(...crown,h*.201,7,4,[0x365638,0x557441,0x668748,0x809645][j],0,1.14);
  }
}

function bust(k: Plaza) {
  const bronze = 0x654c36, patina = 0x486052;
  for (const [y,w,h] of [[.29,3.7,.28],[.55,3.1,.24],[.79,2.53,.24],[1.12,1.94,.43],
    [2.17,1.58,1.67],[3.08,1.86,.19],[3.25,1.67,.15]]) k.box(0,y,0,w,h,w,slate,STONE);
  k.box(0,2.23,.817,1.13,.91,.075,bronze,METAL);
  for (let j = 0; j < 4; j++) k.box(0,2.48-j*.16,.864,j===0 ? .85 : .57,.047,.032,gold,METAL);
  k.lathe(0,0,[[.49,3.31],[.49,3.55],[.68,3.83],[.56,4.16],[.27,4.4],[.25,4.71]],12,bronze,METAL);
  k.pipe([[-.86,3.95,0],[0,4.02,0],[.86,3.95,0]],.31,.31,10,patina,METAL);
  for (const s of [-1,1]) {
    k.ball(s*.81,3.95,0,.32,8,5,patina,METAL);
    k.pipe([[.49*s,4.29,-.09],[.45*s,4.27,.27],[.12*s,3.67,.61]],.16,.049,6,bronze,METAL);
    k.pipe([[s*.42,4.36,.24],[0,4.31,.42]],.11,.16,7,patina,METAL);
  }
  k.ball(0,4.96,.085,.475,12,8,bronze,METAL,1.24);
  k.ball(-.048,4.74,.285,.305,10,6,bronze,METAL,1.12);
  k.pipe([[-.045,5.06,.49],[-.1,4.88,.68],[-.11,4.84,.54]],.077,.085,6,bronze,METAL);
  for (const s of [-1,1]) {
    k.ball(s*.17-.053,5,.51,.062,6,4,patina,METAL,.56);
    k.pipe([[s*.27-.055,5.09,.45],[s*.074-.055,5.07,.533]],.051,.039,5,bronze,METAL);
    k.ball(s*.45,4.92,.085,.104,7,4,bronze,METAL,1.45);
  }
  k.ball(0,5.23,-.06,.506,10,6,patina,METAL,.94);
  for (let j = 0; j < 18; j++) {
    const a = .79+j*.274;
    k.ball(...polar(a,.453,5.1+.27*cos(a)+.053*sin(12*a)),.134,6,4,j%2 ? bronze : patina,METAL,1.18);
  }
}

function garland(k: Plaza, a: Point, b: Point, n: number, sag: number) {
  const cable: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i/n, x = a[0]*(1-t)+b[0]*t, z = a[2]*(1-t)+b[2]*t;
    const y = a[1]*(1-t)+b[1]*t-4*sag*t*(1-t);
    cable.push([x,y,z]);
    if (i > 0 && i < n) {
      k.lathe(x,z,[[.062,y-.12],[.05,y]],4,iron,METAL);
      k.ball(x,y-.19,z,.108,6,3,i%3 ? amber : 0xffe6ac,LIGHT,1.19);
    }
  }
  k.pipe(cable,.024,.024,4,iron,METAL);
}

function pushkin(THREE: Three) {
  const k = new Plaza(), wood = 0xa45730, red = 0xae4333;
  k.lathe(0,0,[[21,-.2],[21,.15],[0,.15]],80,0xd7b98f,PAVING);
  // Raised planting wedges leave eight clear approaches to the central medallion.
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, b = a+PI/4;
    k.arc(a+.096,b-.096,7,16.66,8.23,.14,.32,ivory);
    k.arc(a+.112,b-.112,7,16.66,7.76,.31,.43,0x708940,0);
    const [x,,z] = polar((a+b)/2,17.7,0);
    tree(k,x,z,7.2+1.53*sin(2*i));
    for (let j = -2; j <= 2; j++) {
      const p = (a+b)/2+j*.093;
      k.ball(...polar(p,13.56,.59),.72,6,3,0x446032,0,.63);
      k.ball(...polar(p,13.5,.98),.33,5,3,j%2 ? 0xe75b70 : 0xf59d39,0,.62);
    }
    for (const s of [-1,1]) k.box(...polar(a,12.04,.163,s*1.03),.22,.021,17.5,rose,PAVING,a);
  }
  k.lathe(0,0,[[3.49,.19],[3.17,.19]],48,rose,PAVING);
  bust(k);

  // Forked piers carry two curved concrete beams and a fan of timber louvers.
  const start = PI-1.44, end = PI+1.44, span = (end-start)/6;
  for (const r of [8.6,11.4]) k.arc(start,end,36,r,.36,4.41,4.89,ivory);
  for (let i = 0; i <= 48; i++) {
    const a = start+i*span/8;
    k.box(...polar(a,10,5.045),.22,.33,4.65,i%4 ? wood : red,STONE,a);
    if (i%8) continue;
    k.box(...polar(a,10,1.71),.47,3.13,.56,ivory,STONE,a);
    for (const s of [-1,1]) {
      k.pipe([polar(a,10,2.68),polar(a,10+s*1.4,4.52)],.345,.21,6,ivory,STONE);
    }
    if (i === 48) continue;
    k.arc(a+.081,a+span-.081,5,10,.83,.15,.54,rose);
    k.arc(a+.069,a+span-.069,5,10,1.02,.54,.73,wood);
    garland(k,polar(a,8.55,4.48),polar(a+span,8.55,4.48),6,.43);
    const [x,,z] = polar(a+span/2,8.24,0);
    k.lights.push(new Vector2(x,z));
  }
  for (const s of [-1,1]) {
    const a = s*.65, [x,,z] = polar(a,11,0);
    k.lathe(x,z,[[.19,.1],[.19,.74],[.1,.85],[.077,4.74],[0,4.79]],7,iron,METAL);
    k.ball(x,4.84,z,.18,7,4,amber,LIGHT);
    garland(k,polar(PI-s*1.44,10,4.89),[x,4.67,z],9,.69);
    k.lights.push(new Vector2(x,z));
  }
  garland(k,polar(-.65,11,4.67),polar(.65,11,4.67),14,1.12);
  return finish(THREE,pushkinName,k);
}

// Each octagonal roof facet has its own rows of glazed tiles and raised hip ribs.
function cupola(k: Plaza) {
  const profile = [[5.61,5.99],[5.04,6.13],[4.47,6.34],[3.94,6.62],[3.53,6.97],
    [3.15,7.37],[2.81,7.79],[2.37,8.19],[1.83,8.52],[1.16,8.8]];
  const tiles = [0x17756c,0x248579,0x356c61,0x377f72];
  const half = PI/8;
  k.lathe(0,0,[[0,5.78],[5.62,5.78],[5.62,5.99]],8,iron,METAL,half);
  k.lathe(0,0,[[5.64,5.85],[5.64,5.94]],8,gold,METAL,half);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4;
    const tilePoint = (row: number, col: number): Point => {
      const [r,y] = profile[row];
      return polar(a,r*cos(half),y,(col/4-1)*r*sin(half));
    };
    for (let row = 0; row < profile.length-1; row++) for (let j = 0; j < 8; j++) {
      const accent = (row === 1 && j%2 === 1) || (row === 6 && j%4 === 1);
      const color = accent ? 0xe4b958 : tiles[(j*3+row*(row+1)+i)%4];
      k.face(color,GLAZE,tilePoint(row,j),tilePoint(row,j+1),tilePoint(row+1,j+1),tilePoint(row+1,j));
    }
    k.pipe(profile.map((_,row) => tilePoint(row,0)),.084,.054,5,gold,METAL);
    k.ball(...polar(a-half,5.61,6.07),.141,6,4,gold,METAL);
    const [x,,z] = polar(a-half,1.04,0);
    k.lathe(x,z,[[.092,8.78],[.074,9.76]],5,iron,METAL);
  }
  k.lathe(0,0,[[1.22,8.74],[1.24,8.95],[1,9.02],[.99,9.67],[1.31,9.72]],8,iron,METAL,half);
  k.lathe(0,0,[[1.006,9.06],[1.006,9.57]],8,amber,LIGHT,half);
  k.lathe(0,0,[[1.39,9.69],[1.32,9.87],[.93,10.02],[.79,10.45],[.52,10.73],[.16,10.92]],16,jade,GLAZE);
  k.lathe(0,0,[[.21,10.89],[.1,11.34],[0,11.98]],10,gold,METAL);
  k.ball(0,11.23,0,.227,9,5,gold,METAL);
}

function bandstand(k: Plaza) {
  const half = PI/8, r = 4.36, edge = r*cos(half);
  k.lathe(0,0,[[4.98,.08],[4.98,.44],[4.72,.44],[4.72,1.33],[4.94,1.33],[4.94,1.57],[0,1.57]],8,cantera,STONE,half);
  k.lathe(0,0,[[4.76,.58],[4.76,1.18]],8,rose,STONE,half);
  k.lathe(0,0,[[4.96,1.35],[4.96,1.53]],8,ivory,STONE,half);
  for (let j = 0; j < 6; j++) {
    const h = 1.57-(j+1)*.2;
    k.box(0,(.15+h)/2,4.74+j*.38,2.85,h-.15,.38,ivory,STONE);
  }
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, [x,,z] = polar(a-half,r,0);
    const at = (u: number, y: number) => polar(a,edge,y,u);
    k.lathe(x,z,[[.24,1.56],[.23,1.94],[.16,2.08],[.13,2.61],[.087,2.74],
      [.081,5.12],[.19,5.33],[.22,5.81]],8,iron,METAL);
    for (const y of [2.56,5.29]) k.lathe(x,z,[[.21,y],[.21,y+.1]],8,gold,METAL);
    const arch: Point[] = [];
    for (let j = 0; j <= 12; j++) {
      const t = PI*j/12;
      arch.push(at(-1.67*cos(t),4.22+1.35*sin(t)));
    }
    k.pipe(arch,.085,.085,4,iron,METAL);
    for (const s of [-1,1]) {
      const scroll: Point[] = [];
      for (let j = 0; j <= 8; j++) {
        const t = j/8, angle = -PI/2+TAU*t, size = .48-.37*t;
        scroll.push(at(s*(1.25+size*cos(angle)),5.31+size*sin(angle)));
      }
      k.pipe(scroll,.046,.035,3,iron,METAL);
      k.ball(...scroll[8],.094,6,3,gold,METAL);
    }
    k.pipe([at(0,5.82),at(0,5.24)],.046,.046,4,iron,METAL);
    k.ball(...at(0,5.09),.183,7,4,amber,LIGHT,1.3);
    if (i === 0) continue;
    for (const y of [1.78,2.66]) k.box(...at(0,y),3.32,.092,.13,iron,METAL,a);
    for (let j = -2; j <= 2; j++) {
      const u = j*.618;
      k.pipe([at(u,1.78),at(u+.31,2.22),at(u,2.66),at(u-.31,2.22),at(u,1.78)],.034,.034,4,iron,METAL);
      k.pipe([at(u,1.78),at(u,2.66)],.026,.026,3,gold,METAL);
    }
  }
  cupola(k);
}

function sucre(THREE: Three) {
  const k = new Plaza();
  const corner = (i: number, r: number, y: number) => polar(i*TAU/3,r,y);
  k.face(0x728948,0,corner(0,21.8,.1),corner(1,21.8,.1),corner(2,21.8,.1));
  for (let i = 0; i < 3; i++) {
    const a = i*TAU/3;
    const outer = corner(i,25,.1), next = corner(i+1,25,.1);
    k.face(cantera,STONE,corner(i,25,-.18),corner(i+1,25,-.18),next,outer);
    k.face(ivory,PAVING,outer,next,corner(i+1,21.8,.1),corner(i,21.8,.1));
    k.box(...polar(a,14.04,.126),2.31,.046,16.62,0xd5b991,PAVING,a);
    k.box(...polar(a+PI,8.75,.126),2.25,.046,6.42,0xd5b991,PAVING,a);
    const [x,,z] = polar(a,14.5,0,2.99);
    tree(k,x,z,7.7+i*.63);
    for (const s of [-1,1]) {
      const [u,,v] = polar(a,10.05,0,s*3.31);
      lamp(k,u,v,a,true);
      for (let j = 0; j < 4; j++) {
        k.ball(...polar(a,7.91+j*.63,.44,s*2.83),.64,6,3,0x476630,0,.85);
        k.ball(...polar(a,7.91+j*.63,.81,s*2.88),.39,6,3,j%2 ? 0xf89539 : 0xcd4970,0,.69);
      }
    }
  }
  k.lathe(0,0,[[7.37,.08],[7.37,.174],[0,.174]],48,0xe3c9a3,PAVING);
  k.lathe(0,0,[[7.18,.183],[6.93,.183]],48,rose,PAVING);
  bandstand(k);
  return finish(THREE,sucreName,k);
}

// The loader projects unanchored pins. The museum keeps its baked footprint and yaw.
export const landmarks = [
  { id: "alameda_central_fuente_central", name: alamedaName, district: "Centro Histórico",
    lat: 19.4357, lon: -99.1441, heading: -.16, radius: 20, build: alameda },
  { id: "casa_del_risco_fuente_talavera", replaces: "casa_del_risco_san_angel", name: riscoName, district: "San Ángel",
    lat: 19.3455, lon: -99.1920, heading: 3.27*PI/180, radius: 24, build: risco },
  { id: "jardin_pushkin", footprint: [33, 33], name: pushkinName, district: "Roma Norte",
    lat: 19.4227, lon: -99.1566, heading: -.18, radius: 22, build: pushkin },
  { id: "parque_mariscal_sucre_kiosco", footprint: [33, 33], name: sucreName, district: "Del Valle",
    lat: 19.3965, lon: -99.1642, heading: .18, radius: 26, build: sucre },
] satisfies V2LandmarkPack;

export default landmarks;
