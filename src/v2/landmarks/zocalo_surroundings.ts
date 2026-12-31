import { Color, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math, sides = [-1, 1];
const cantera = 0xe5c6a3, cream = 0xffebc6, buff = 0xb3876c, basalt = 0x645151;
const tezontle = 0x853c37, timber = 0x542e23, glass = 0x304655, iron = 0x27272c, gilt = 0xd9a249;
const LAVA = 13, WASH = 14, TILE = 15;

// Local metres, +Z south. Rotate each elevation directly into the shared Kit
// so even the lamp glass and tracery use one indexed draw and one shadow pass.
class Palace extends Kit {
  private tint = new Color();
  private normal = new Vector3();
  private edge = new Vector3();

  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const n = this.normal.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
      .cross(this.edge.set(c[0]-a[0], c[1]-a[1], c[2]-a[2])).setLength(127);
    const rgb = this.tint.setHex(hex).toArray().map(v => Math.round(255 * Math.sqrt(v)));
    const i = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.tone.push(...rgb, kind);
    }
    this.idx.push(i, i+1, i+2);
    if (d) this.idx.push(i, i+2, i+3);
  }

  panel(x: number, y: number, z: number, w: number, h: number, color: number, kind = 0) {
    const l = x-w/2, r = x+w/2, b = y-h/2, t = y+h/2;
    this.face(color, kind, [l,b,z], [r,b,z], [r,t,z], [l,t,z]);
  }

  facade(x: number, z: number, angle: number, draw: () => void) {
    const start = this.pos.length, c = cos(angle), s = sin(angle);
    draw();
    for (let i = start; i < this.pos.length; i += 3) {
      const px = this.pos[i], pz = this.pos[i+2], nx = this.nor[i], nz = this.nor[i+2];
      this.pos[i] = x + c*px + s*pz;
      this.pos[i+2] = z - s*px + c*pz;
      this.nor[i] = c*nx + s*nz;
      this.nor[i+2] = -s*nx + c*nz;
    }
  }

  // With a ceiling, fill both spandrels and leave a walk-through opening.
  arch(x: number, y: number, r: number, band: number, depth: number, ceiling?: number) {
    const steps = 9, front = depth/2, back = -front;
    const p = (i: number, radius: number, z: number): Point =>
      [x+radius*cos(i*PI/steps), y+radius*sin(i*PI/steps), z];
    for (let i = 0; i < steps; i++) {
      const key = i === 4, z = front + (key ? .11 : .045);
      const a = p(i,r,front), b = p(i+1,r,front);
      this.face(buff, WASH, a, b, p(i+1,r,back), p(i,r,back));
      this.face(key ? cream : i%2 ? cantera : 0xd1af8e, WASH,
        p(i,r,z), p(i,r+band,z), p(i+1,r+band,z), p(i+1,r,z));
      if (ceiling) {
        this.face(buff, 0, b, a, [a[0],ceiling,front], [b[0],ceiling,front]);
        this.face(cantera, 0, p(i,r,back), p(i+1,r,back), [b[0],ceiling,back], [a[0],ceiling,back]);
      }
    }
  }

  finish(T: Three, name: string) {
    const material = dress(new T.MeshStandardMaterial({ name }), "zocalo-surroundings", s => {
      const vars = "varying vec4 vFinish; varying vec3 vLocal;";
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 tone; ${vars}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vLocal = position;
          vFinish = vec4(tone.rgb * tone.rgb, tone.a * 255.);`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        ${vars}`)
        .replace("#include <color_fragment>", `
          float kind = floor(vFinish.a + .5), h = max(vLocal.y, 0.);
          float polish = .84, metal = 0.;
          vec3 tint = vFinish.rgb;
          vec3 amber = vec3(1., .54, .21);
          vec3 glow = tint * amber * (.15 + .22 * exp(-h * .15));
          vec2 wall = vec2(vLocal.x + vLocal.z, h);
          if (kind == ${LAVA}.) {
            vec2 p = wall * vec2(1.5, 3.);
            float detail = 1. - smoothstep(.25, 1.25, length(fwidth(p)));
            p.x += .5 * mod(floor(p.y), 2.);
            vec3 seed = fract(floor(p).xyx * vec3(.1031, .103, .0973));
            seed += dot(seed, seed.yzx + 33.33);
            vec2 edge = abs(fract(p) - .5);
            float grit = fract((seed.x + seed.y) * seed.z) - .5;
            tint *= 1. + detail * (.62 * grit + .24 * smoothstep(.43, .5, max(edge.x, edge.y)));
            glow = tint * amber * (.45 + .85 * exp(-h * .13));
          } else if (kind == ${TILE}.) {
            vec2 tile = wall * 2.;
            float detail = 1. - smoothstep(.22, 1., length(fwidth(tile)));
            vec2 p = abs(fract(tile) - .5);
            float d = p.x + p.y;
            vec3 motif = d < .12 ? vec3(.9,.45,.06) :
              (d < .36 || d > .79 ? vec3(.024,.15,.49) : tint);
            tint = mix(vec3(.53,.61,.68), motif, detail);
            polish = .26;
            glow = tint * vec3(.48,.36,.26);
          } else if (kind == ${WASH}.) {
            glow = tint * amber * (.39 + 1.67 * exp(-.16 * h));
          } else if (kind == ${CAT.GLASS}. || kind == ${CAT.WARM}.) {
            polish = .18; metal = .21;
            glow = amber * (kind == ${CAT.WARM}. ? 1.13 : .15);
          } else if (kind == ${CAT.GLOBE}.) {
            glow = vec3(4.4, 2.32, .76);
          } else if (kind == ${CAT.GOLD}. || kind == ${CAT.METAL}.) {
            polish = .34; metal = .67;
          }
          diffuseColor.rgb = tint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = polish;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
    });
    const group = new T.Group(), mesh = new T.Mesh(this.geometry(), material);
    group.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
}

function windowBay(k: Palace, x: number, y: number, w: number, h: number, warm = false) {
  k.panel(x,y,.055,w+.59,h+.64,cantera);
  k.panel(x,y,.09,w,h,glass,warm ? CAT.WARM : CAT.GLASS);
  k.panel(x,y,.13,.105,h,timber);
  k.panel(x,y+h*.21,.14,w,.12,timber);
  k.box(x,y+h/2+.23,.18,w+.92,.36,.55,cream);
}

function balcony(k: Palace, x: number, y: number, w: number) {
  k.box(x,y-.16,.58,w+.42,.32,1.44,cantera);
  for (const s of sides) {
    k.box(x+s*w*.38,y-.5,.39,.31,.42,.9,buff);
    k.box(x+s*w/2,y+1.14,.65,.09,.1,1.23,iron,CAT.METAL);
  }
  for (const h of [.17,1.14]) k.box(x,y+h,1.23,w+.08,.09,.1,iron,CAT.METAL);
  const bars = Math.ceil(w/.36);
  for (let j = 0; j <= bars; j++) {
    const a = x+w*(j/bars-.5);
    k.pipe([[a,y,1.23],[a,y+1.14,1.23]],.047,.04,4,iron,CAT.METAL);
    if (j%2) k.disc(a,y+.67,1.28,.126,4,gilt,CAT.GOLD);
  }
}

function lantern(k: Palace, x: number, y: number, z: number) {
  k.box(x,y-.61,z-.51,.12,.13,1.14,iron,CAT.METAL);
  k.lathe(x,z,[[.08,y-.78],[.36,y-.4],[.36,y-.32]],6,iron,CAT.METAL);
  k.lathe(x,z,[[.28,y-.32],[.37,y+.35]],6,0xffdea0,CAT.GLOBE);
  k.lathe(x,z,[[.47,y+.35],[.17,y+.62],[0,y+.85]],6,iron,CAT.METAL);
  for (const s of sides) k.pipe([[x+s*.28,y-.32,z],[x+s*.37,y+.35,z]],.032,.032,4,iron);
}

function portal(k: Palace, x: number, spring: number, r: number) {
  k.disc(x,spring,.08,r,24,glass,CAT.WARM);
  k.panel(x,spring/2,.12,2*r,spring,timber);
  k.arch(x,spring,r,.55,.84);
  for (let i = 1; i < 8; i++) {
    const a = i*PI/8;
    k.pipe([[x,spring,.17],[x+r*cos(a),spring+r*sin(a),.17]],.044,.045,4,iron);
  }
  for (const s of sides) {
    const a = x+s*(r+.31);
    k.box(a,spring/2,.21,.63,spring,.62,cantera,WASH);
    k.box(a,spring-.1,.29,.96,.37,.88,cream);
    k.box(a,.43,.22,.85,.86,.8,basalt);
    for (const f of [.25,.73]) k.panel(x+s*r*.51,spring*f,.15,r*.82,spring*.39,0x79442f);
    k.disc(x+s*.24,1.65,.18,.115,8,gilt,CAT.GOLD);
  }
  k.box(x,spring,.25,2*r,.16,.33,buff);
  k.box(x,spring+r+.28,.51,.56,.81,.42,cream,WASH);
}

function finial(k: Palace, x: number, y: number, z: number) {
  k.lathe(x,z,[[.57,y],[.53,y+.42],[.24,y+.65],[.45,y+1.03],[0,y+1.94]],6,cantera);
}

// Secondary street elevations, including the rear courtyard wings.
function elevation(k: Palace, width: number, bays: number, levels: number[], top: number) {
  for (const y of [1,top-.2,...levels.slice(1).map(h => h-3)])
    k.box(0,y,0,width+.3,.39,.74,y === 1 ? basalt : cantera);
  for (let i = 0; i < bays; i++) {
    const x = (i-(bays-1)/2)*width/bays;
    for (const y of levels) windowBay(k,x,y,1.87,3.28,(i+Math.floor(y))%5 === 0);
  }
}

function ayuntamiento(T: Three) {
  const k = new Palace();
  // The baked pin is near the rear. Keep the north gallery on the plaza side
  // of the pin, clear of Palacio de Hierro on the next block.
  k.box(0,10.75,-15,72,21.5,21,tezontle,LAVA);
  k.box(0,14.52,-27.75,72,13.96,4.5,tezontle,LAVA);
  k.box(0,21.55,-17.25,72.8,.37,26.2,cantera);
  k.box(0,21.8,-16,50,.23,12,basalt);
  for (let j = -3; j <= 3; j++) {
    k.box(j*6.86,22.22,-16,5.91,.73,10.2,0x63858b,CAT.GLASS);
    k.box(j*6.86,22.65,-16,.14,.18,10.34,iron);
  }
  for (const s of sides) k.facade(s*36,-15,s*PI/2,() => elevation(k,21,4,[3.88,11.1,17.88],21.45));
  k.facade(0,-4.5,0,() => elevation(k,72,13,[3.88,11.1,17.88],21.45));
  k.facade(0,-25.5,PI,() => {
    for (let i = -5; i <= 5; i++) {
      windowBay(k,i*6.4,3.3,3.02,5.92,i%3 === 0);
      k.box(i*6.4,7.33,2.08,.13,.54,.13,iron);
      k.ball(i*6.4,6.81,2.08,.37,6,4,cream,CAT.GLOBE,1.34);
    }
  });
  k.facade(0,-30,PI,() => {
    const pitch = 6.4;
    for (let j = 0; j <= 11; j++) {
      const x = (j-5.5)*pitch;
      k.box(x,2.08,0,1.16,4.16,1.23,cantera,WASH);
      k.box(x,.48,0,1.52,.96,1.59,basalt);
      k.box(x,4,0,1.66,.42,1.68,cream,WASH);
      k.box(x,5.93,0,1.16,3.54,1.14,buff);
      k.box(x,.17,1.04,.68,.34,.51,iron);
      k.box(x,.36,1.04,.54,.06,.32,0xffcc76,CAT.GLOBE);
      k.box(x,14.74,.19,.74,13.49,.64,cantera,WASH);
      for (const y of [8.4,14.09,20.96]) k.box(x,y,.24,1.16,.45,.99,cream);
      finial(k,x,22.52,0);
    }
    for (let j = -5; j <= 5; j++) {
      const x = j*pitch;
      k.arch(x,4.16,2.62,.45,1.14,7.71);
      windowBay(k,x,10.91,j ? 2.48 : 3.69,4.65,j%3 === 0);
      balcony(k,x,8.59,j ? 3.48 : 5.24);
      k.box(x,13.92,.32,4.12,.32,.96,buff);
      k.disc(x,14.22,.29,.46,8,cream,0);
      k.disc(x,14.22,.32,.26,4,gilt,CAT.GOLD);
      // The paired upper lights sit over a blue and white tiled frieze.
      for (const s of sides) {
        const a = x+s*1.19;
        k.disc(a,18.97,.06,.92,18,glass,CAT.GLASS);
        k.panel(a,17.68,.08,1.84,2.58,glass,CAT.GLASS);
        k.arch(a,18.97,.92,.26,.44);
        k.box(a+s*1.04,17.67,.11,.26,2.66,.39,cantera);
        k.panel(a,18.12,.14,.09,3.4,timber);
      }
      k.lathe(x,.21,[[.38,16.19],[.21,16.55],[.21,18.69],[.41,19]],6,cream);
      k.box(x,22.09,0,6.4,.91,.59,buff);
      if (j && Math.abs(j) < 5) {
        for (let tooth = -2; tooth <= 2; tooth++) k.box(x+tooth*1.22,22.71,0,.67,.69,.74,cantera);
      }
    }
    for (const y of [7.84,14.69,16.04,20.92,21.55]) k.box(0,y,.14,72.6,.41,1.44,cream);
    k.box(0,15.36,.39,72,.95,.57,cream,TILE);
    // Raised corner pavilions and a clock between scroll-shaped shoulders.
    for (const s of sides) {
      const x = s*32;
      k.box(x,23.55,-3.62,7.84,3.66,7.23,tezontle,LAVA);
      k.box(x,25.45,-3.62,8.37,.47,7.86,cream);
      for (const d of sides) {
        windowBay(k,x+d*1.28,23.94,1.14,1.96);
        for (const z of [-7,0]) finial(k,x+d*3.52,25.68,z);
      }
      k.pipe([[s*7,22.58,.44],[s*5.09,22.92,.44],[s*3.48,24.97,.44],
        [s*3.05,26.08,.44],[s*1.42,27.23,.44],[0,27.58,.44]],.38,.29,7,cream);
      k.disc(s*4.12,23.56,.51,.85,14,buff,0);
      k.disc(s*4.12,23.56,.55,.46,12,cream,0);
    }
    k.box(0,23.55,-.3,6.22,4.12,1.79,cantera);
    k.disc(0,24.62,.64,2.52,32,cantera,WASH);
    k.disc(0,24.62,.71,1.91,32,gilt,CAT.GOLD);
    k.disc(0,24.62,.76,1.66,32,cream,WASH);
    for (let i = 0; i < 12; i++) k.disc(1.41*sin(i*PI/6),24.62+1.41*cos(i*PI/6),.8,.103,6,iron,0);
    k.pipe([[-.7,25.1,.83],[0,24.62,.83],[.59,25.68,.83]],.075,.07,5,iron);
    finial(k,0,27.61,.41);
  });
  return k.finish(T,"Antiguo Palacio del Ayuntamiento");
}

function monteDePiedad(T: Three) {
  const k = new Palace(), red = 0x692f32;
  k.box(0,10,0,60,20,46,red,LAVA);
  for (const [y,h,d,color] of [[.62,1.24,.48,basalt],[7.93,.55,.8,buff],[8.34,.27,1,cream],
    [15.16,.47,.57,cantera],[19.64,.48,.82,buff],[20.05,.47,1.18,cream]])
    k.box(0,y,0,60+d,h,46+d,color);
  // Raised glass lantern over the central hall, with hips at both ends.
  k.box(0,20.64,0,34,.79,22,basalt);
  for (const s of sides) {
    k.face(0x638890,CAT.GLASS,[-16*s,21,10*s],[16*s,21,10*s],[10*s,23.6,0],[-10*s,23.6,0]);
    k.face(0x476876,CAT.GLASS,[16*s,21,10*s],[16*s,21,-10*s],[10*s,23.6,0]);
    for (let j = -6; j <= 6; j++)
      k.pipe([[j*2.65,21,10*s],[j*1.66,23.6,0]],.094,.094,4,iron,CAT.METAL);
    k.box(s*29.84,20.93,0,.59,1.32,46,cantera);
    k.box(0,20.93,s*22.84,59.2,1.32,.59,cantera);
    for (const d of sides) {
      for (let i = 0; i < 15; i++) k.box(s*29.48,1.89+i*1.19,d*22.48,i%2 ? 1.54 : 1.96,1.12,i%2 ? 1.96 : 1.54,cantera);
      finial(k,s*29.74,21.59,d*22.74);
    }
  }
  k.facade(-30,0,-PI/2,() => elevation(k,46,8,[4.17,11.56,17.4],20));
  for (const s of sides) k.facade(0,s*23,s>0 ? 0 : PI,() => {
    for (let j = -4; j <= 4; j++) {
      const x = j*6.32;
      if (j === 0) portal(k,0,4.72,2.26);
      else windowBay(k,x,4.2,2.12,4.56);
      windowBay(k,x,11.48,2.61,4.98,j%4 === 1);
      windowBay(k,x,17.32,2.08,2.48);
      if (s>0) balcony(k,x,9.01,3.37);
      k.box(x,20.97,.08,.97,1.55,.99,cream);
    }
  });
  // The three deep fanlights look east across the street to the cathedral.
  k.facade(30,0,PI/2,() => {
    for (let j = -3; j <= 3; j++) {
      const x = j*6.33;
      if (j%2 === 0) {
        portal(k,x,4.94,j ? 1.89 : 2.28);
      } else {
        windowBay(k,x,4.03,2.56,4.42);
        for (let b = -3; b <= 3; b++) k.panel(x+b*.35,4.06,.19,.082,4.46,iron,CAT.METAL);
        k.box(x,1.68,.22,3.38,.32,.67,buff);
      }
      windowBay(k,x,11.32,j ? 2.59 : 3.84,5.02,!j);
      balcony(k,x,8.82,j ? 3.71 : 5.37);
      // Opposed iron scrolls spiral in towards the centre of each grille.
      for (const s of sides) for (const offset of [-.81,.81]) {
        const curl: Point[] = [];
        for (let i = 0; i <= 8; i++) {
          const a = i*PI/4, r = .47-.041*i;
          curl.push([x+offset+s*(.31+r*sin(a)),9.46-r*cos(a),1.36]);
        }
        k.pipe(curl,.042,.032,4,iron,CAT.METAL);
      }
      for (const s of sides) {
        const a = x+s*(j ? 1.54 : 2.17);
        k.box(a,11.49,.24,.4,5.58,.56,cantera);
        k.box(a,13.96,.3,.79,.53,.69,cream);
        k.pipe([[x,14.98,.43],[a,14.24,.43]],.18,.18,5,cream);
      }
      k.disc(x,14.48,.31,.32,8,gilt,CAT.GOLD);
      if (j) windowBay(k,x,17.35,2.18,2.52);
      k.box(x,20.88,.1,1.26,1.8,1.12,buff);
      finial(k,x,21.74,.1);
    }
    for (const s of sides) {
      for (const a of [3.21,9.5,15.83]) {
        const x = a*s;
        k.box(x,4,.23,.58,7.86,.67,buff,WASH);
        lantern(k,x,4.85,1.13);
      }
      // Paired shafts frame the medallion of three gold spheres.
      k.lathe(s*2.45,.4,[[.57,15.43],[.38,15.89],[.36,18.71],[.65,19.19]],9,cream,WASH);
      k.pipe([[s*1.53,16.58,.49],[s*1.97,17.25,.49],[s*1.58,18.31,.49],
        [s*.78,18.78,.49],[0,18.67,.49]],.23,.17,6,cantera);
      k.box(s*2.5,20.98,.5,1.17,1.89,1.14,cream);
    }
    k.disc(0,17.21,.31,1.57,22,cantera,WASH);
    k.disc(0,17.21,.35,1.21,22,0x41636a,CAT.METAL);
    for (let i = -1; i <= 1; i++) k.ball(i*.58,17.13+(i ? .29 : -.35),.47,.36,9,5,gilt,CAT.GOLD);
    k.box(0,21.96,.22,6.04,.46,1.3,cream);
    k.box(0,20.94,.78,3.59,1.27,.46,0x364d49,CAT.METAL);
    for (const s of sides) {
      k.pipe([[0,21.39,1.04],[s*1.37,21.39,1.04],[s*.82,20.55,1.04],[0,21.39,1.04]],
        .064,.064,6,gilt,CAT.GOLD);
    }
  });
  return k.finish(T,"Nacional Monte de Piedad");
}

// The projecting stone drains have trunnions, a flared rim and a dark bore.
function cannon(k: Palace, x: number) {
  k.box(x,14.32,.48,.87,.86,1.24,buff);
  k.pipe([[x,14.52,.38],[x,14.32,2.41]],.43,.28,9,cantera);
  k.pipe([[x-.57,14.45,.88],[x+.57,14.45,.88]],.21,.21,7,cantera);
  for (const z of [1.14,2.27]) {
    const r = z>2 ? .39 : .46, y = 14.55-z*.1;
    k.pipe([[x,y,z-.11],[x,y,z+.13]],r,r,9,cream);
  }
  k.disc(x,14.32,2.41,.39,9,cream,0);
  k.disc(x,14.32,2.43,.21,9,iron,0);
  for (const s of sides) k.disc(x+s*.32,14.1,1.12,.18,7,basalt,0);
}

function patio(k: Palace) {
  k.box(0,.09,0,24,.18,20,0xd6b896);
  for (const s of sides) {
    k.box(0,.19,s*6,16,.02,.38,basalt);
    k.box(s*8,.19,0,.38,.02,12,basalt);
  }
  // The columns are shared by the arcades at the four corners.
  for (let i = 0; i < 4; i++) {
    const yaw = i*PI/2, count = i%2 ? 3 : 4, offset = i%2 ? 9.6 : 7.2;
    k.facade(-sin(yaw)*offset,-cos(yaw)*offset,yaw,() => {
      k.box(0,6.64,-1.29,count*4.8+.61,.4,3.12,cantera);
      for (let j = 0; j < count; j++) {
        const x = (j-count/2)*4.8, a = x+2.4;
        k.lathe(x,0,[[.55,.17],[.55,.78],[.36,1.08],[.32,3.81],[.57,4.13]],7,cantera,WASH);
        k.box(x,5.29,0,.74,2.36,.64,buff);
        k.arch(a,4.12,2.03,.27,.64,6.46);
        k.box(x,10.64,0,.42,7.69,.42,cantera);
        k.box(a,7.48,0,4.42,1.28,.26,buff);
        k.box(a,8.14,0,4.51,.19,.45,cream);
        for (const y of [3.09,10.03]) {
          const z = i%2 ? -2.4 : -2.8;
          k.panel(a,y,z+.04,2.81,4.71,cantera);
          k.panel(a,y,z+.08,2.26,4.21,glass,CAT.WARM);
          k.panel(a,y,z+.13,.12,4.21,timber);
        }
        if (j%2 === 1) lantern(k,x,3.28,.94);
      }
      k.box(0,14.64,-1.32,count*4.8+.69,.44,3.32,cantera);
    });
  }
  k.lathe(0,0,[[2.37,.18],[2.37,.57],[2.53,.66],[2.53,.84],[2.15,.84],[2.15,.51]],12,buff);
  k.lathe(0,0,[[2.16,.67],[0,.67]],12,0x42838b,CAT.GLASS);
  k.lathe(0,0,[[.74,.68],[.37,1.29],[.43,1.79],[1.27,2.16],[1.26,2.35],[.33,2.35],
    [.21,2.83],[.43,3.12],[0,3.54]],10,cantera,WASH);
}

function calimaya(T: Three) {
  const k = new Palace();
  for (const s of sides) {
    k.box(0,7.25,s*14.5,42,14.5,9,tezontle,LAVA);
    k.box(s*16.5,7.25,0,9,14.5,20,tezontle,LAVA);
  }
  patio(k);
  for (let i = 0; i < 4; i++) {
    const angle = i*PI/2, offset = i%2 ? 21 : 19, w = i%2 ? 38 : 42;
    const main = i === 3, street = main || i === 0;
    k.facade(sin(angle)*offset,cos(angle)*offset,angle,() => {
      if (!street) {
        elevation(k,w,7,[3.59,10.21],14.41);
        return;
      }
      for (const [y,h,d,c] of [[.52,1.04,.57,basalt],[6.79,.41,.82,buff],[7.09,.24,1.14,cream],
        [13.59,.32,.57,buff],[14.01,.43,.91,cantera],[14.84,.81,.61,tezontle],[15.31,.2,.84,cream]]) {
        k.box(0,y,0,w,h,d,c);
      }
      for (let j = -3; j <= 3; j++) {
        const x = j*w/7, corner = j === (main ? 3 : -3);
        if (!j && main) continue;
        windowBay(k,x,3.58,1.99,3.81);
        for (let b = -3; b <= 3; b++) k.panel(x+b*.295,3.58,.17,.076,3.84,iron,CAT.METAL);
        windowBay(k,x,10.06,corner ? 2.77 : 2.24,4.9,corner || j === 1);
        if (!corner) balcony(k,x,7.61,3.18);
        k.box(x,12.92,.21,3.62,.28,.69,buff);
        k.disc(x,13.08,.39,.41,8,cream,WASH);
        if (j || !main) cannon(k,x);
      }
      // The balcony turns the street corner on a carved, stepped corbel.
      const s = main ? 1 : -1, edge = s*w/2;
      k.box(edge-s*2.06,7.38,.81,7.31,.49,1.87,cream);
      k.box(edge-s*2.14,8.2,1.57,7,.95,.31,buff);
      k.box(edge-s*2.14,8.8,1.54,7.29,.26,.56,cream);
      for (let j = 0; j < 7; j++) {
        const x = edge+s*(1-j);
        k.disc(x,8.19,1.76,.39,8,cream,0);
        k.disc(x,8.19,1.8,.22,4,basalt,0);
        k.box(x,6.98,.67,.49,.49,1.39,cantera);
      }
      k.box(edge-s*.36,10.73,.13,.94,6.39,.85,cantera,WASH);
      for (let j = 0; j < 5; j++) k.box(edge-s*.36,9+j*.91,.43,1.19,.29,.62,cream);
      if (main) {
        portal(k,0,4.36,2.14);
        for (const side of sides) {
          const a = side*3.08;
          k.lathe(a,.38,[[.66,0],[.66,1.01],[.46,1.43],[.42,5.48],[.72,5.94],[.73,6.77]],8,cantera,WASH);
          lantern(k,a,4.19,1.57);
          for (let j = 0; j < 5; j++) {
            const y = 7.43+j*1.08;
            k.lathe(a,.41,[[.38,y],[.73,y+.36],[.49,y+.8],[.38,y+1.08]],7,cantera,WASH);
          }
          k.pipe([[side*3.56,13.12,.68],[side*2.52,13.32,.68],[side*1.81,14.44,.68],
            [side*.89,15.11,.68],[0,15.18,.68]],.27,.19,7,cream);
          finial(k,a,15.4,0);
        }
        windowBay(k,0,10.03,3.67,4.91,true);
        balcony(k,0,7.59,5.1);
        k.disc(0,14.27,.75,1.23,14,cantera,WASH);
        k.disc(0,14.27,.78,.84,8,basalt,0);
        k.disc(0,14.27,.81,.54,4,cream,0);
      }
    });
  }
  k.lathe(-21,19,[[.47,5.18],[.96,5.78],[.83,6.14],[1.37,6.58],[1.69,7.22]],9,cantera,WASH);
  k.lathe(-21,19,[[.69,0],[.54,5.2]],8,basalt);
  finial(k,-21,15.41,19);
  return k.finish(T,"Museo de la Ciudad de México");
}

function cross(k: Palace, x: number, y: number, z: number) {
  k.box(x,y+1.23,z,.16,2.56,.16,gilt,CAT.GOLD);
  k.box(x,y+1.69,z,1.49,.16,.16,gilt,CAT.GOLD);
}

function belfry(k: Palace, x: number) {
  const z = -2.78, stone = 0x9f7462;
  k.box(x,8.4,z,6.16,16.8,6.19,stone,LAVA);
  for (const y of [.62,6.41,12.96,16.47,17.12,22.78,23.41])
    k.box(x,y,z,6.73,.5,6.73,y === 17.12 || y === 23.41 ? cream : cantera);
  for (const s of sides) for (const d of sides) {
    const a = x+s*2.52, b = z+d*2.52;
    k.box(a,8.4,b,1.34,16.8,1.34,buff,WASH);
    k.box(a,19.86,b,1.26,5.21,1.26,stone);
    k.lathe(a+s*.36,b+d*.36,[[.53,17.3],[.53,17.97],[.31,18.28],[.31,21.76],[.54,22.33]],7,cantera,WASH);
    finial(k,a,23.66,b);
  }
  // All four arches are open, with a suspended bronze bell visible inside.
  for (let i = 0; i < 4; i++) {
    const yaw = i*PI/2;
    k.facade(x+2.54*sin(yaw),z+2.54*cos(yaw),yaw,() => {
      k.arch(0,20.35,1.54,.34,.82,22.54);
      for (const s of sides) {
        k.box(s*1.74,19.87,0,.4,5.19,.82,cantera);
        k.box(s*1.77,20.21,.1,.81,.39,1.16,cream);
      }
      if (i === 0 || i === (x>0 ? 1 : 3)) {
        for (const y of [3.42,9.54,14.57]) {
          k.disc(0,y,.72,1.14,14,cantera,WASH);
          k.disc(0,y,.75,.83,14,glass,CAT.GLASS);
          k.panel(0,y,.79,.12,1.68,iron);
          k.panel(0,y,.79,1.68,.12,iron);
        }
        lantern(k,0,5.12,1.57);
      }
    });
  }
  k.box(x,22.53,z,5.62,.28,5.62,basalt);
  k.pipe([[x,20.64,z],[x,22.53,z]],.13,.14,6,iron);
  k.lathe(x,z,[[1.09,18.71],[1.11,18.92],[.77,19.24],[.59,20.52],[.44,20.84],[0,20.96]],12,0xab783f,CAT.GOLD);
  k.ball(x,18.63,z,.24,7,4,iron);
  k.lathe(x,z,[[3.04,23.64],[2.62,24.08],[2.34,25.47],[1.44,26.42],[.71,26.8],
    [.54,27.38],[.81,27.59],[0,28.37]],12,0xc48650,TILE);
  cross(k,x,28.3,z);
}

function crossing(k: Palace) {
  const z = -23.4;
  k.lathe(0,z,[[7.56,13.6],[7.56,15.39],[7.07,15.71],[7.07,19.17],[7.47,19.42],[7.47,19.91]],12,cantera,WASH,PI/12);
  k.lathe(0,z,[[7.47,19.91],[6.93,22.83],[5.66,25.11],[3.7,26.91],[1.68,27.68],[0,27.68]],24,0x357974);
  for (let i = 0; i < 12; i++) {
    const yaw = i*PI/6;
    k.facade(0,z,yaw,() => {
      k.panel(0,17.49,6.86,2.04,2.85,buff);
      k.panel(0,17.49,6.9,1.43,2.41,glass,CAT.WARM);
      k.panel(0,17.49,6.95,.1,2.42,iron);
      k.pipe([[0,19.92,7.47],[0,22.83,6.93],[0,25.11,5.66],[0,26.91,3.7],
        [0,27.68,1.68]],.17,.11,5,cream);
    });
  }
  k.lathe(0,z,[[1.75,27.49],[1.86,27.92],[1.34,28.15],[1.34,29.62],[1.58,29.83],
    [.9,30.72],[0,31.1]],8,cantera,WASH);
  cross(k,0,31.04,z);
}

function church(k: Palace) {
  k.box(0,7,-18,13.68,14,36,0x934f41,LAVA);
  k.box(0,7.08,-23.4,25,14.16,11.65,0x934f41,LAVA);
  for (const s of sides) {
    k.facade(s*6.84,-11.71,s*PI/2,() => elevation(k,11.52,3,[4.13,10.38],13.85));
    k.facade(s*12.5,-23.4,s*PI/2,() => {
      elevation(k,11.65,3,[4.13,10.38],14.16);
      for (const a of sides) k.box(a*5.16,6.38,.29,1.18,12.76,1.28,cantera);
    });
    k.box(s*3.35,15.3,-11.8,15.56,.43,7.31,0x934534,0,PI/2,s*.37);
    belfry(k,s*9.12);
  }
  k.facade(0,-36,PI,() => elevation(k,13.68,3,[4.13,10.38],14));
  crossing(k);
  k.box(0,15.98,-1.94,12.11,4.12,3.88,0xa46953,LAVA);
  portal(k,0,4.78,2.46);
  for (const s of sides) {
    for (const d of [3.53,5.21]) {
      const x = s*d;
      k.box(x,1.01,.48,1.39,2.02,1.31,basalt);
      for (let i = 0; i < 5; i++) {
        const y = 2+i*1.07;
        k.lathe(x,.67,[[.41,y],[.69,y+.37],[.45,y+.88],[.41,y+1.07]],8,cantera,WASH);
      }
      k.box(x,7.52,.51,1.49,.63,1.52,cream);
      k.lathe(x,.65,[[.79,8.45],[.53,9.1],[.32,10.19],[.64,11.62],[.41,12.19],
        [.33,14.44],[.73,15.23]],8,cantera,WASH);
      finial(k,x,16.54,.56);
    }
    for (let i = 0; i < 6; i++) {
      const a = i*PI/6;
      k.pipe([[s*1.87*cos(a),11.96+s*1.87*sin(a),.42],[s*2.51*cos(a),11.96+s*2.51*sin(a),.46]],.16,.07,6,gilt,CAT.GOLD);
    }
    k.pipe([[s*5.96,16.61,.64],[s*4.26,16.52,.64],[s*3.58,17.55,.64],[s*3,19.18,.64],
      [s*1.81,20.49,.64],[0,20.88,.64]],.44,.31,7,cream);
    k.disc(s*3.85,17.41,.69,.86,13,cantera,WASH);
    k.disc(s*3.85,17.41,.74,.41,10,buff,0);
    lantern(k,s*3.49,4.3,2);
  }
  for (const y of [8.04,8.57,15.61,16.18]) k.box(0,y,.41,12.45,.45,1.79,cantera,WASH);
  k.disc(0,11.96,.11,2.14,24,cream,WASH);
  k.disc(0,11.96,.19,1.69,24,glass,CAT.WARM);
  for (let j = 0; j < 8; j++) {
    const a = j*PI/4;
    k.pipe([[0,11.96,.31],[1.69*cos(a),11.96+1.69*sin(a),.31]],.073,.073,5,iron);
    k.disc(1.09*cos(a),11.96+1.09*sin(a),.29,.33,8,0x365e7c,CAT.GLASS);
  }
  k.disc(0,11.96,.42,.47,12,gilt,CAT.GOLD);
  k.disc(0,17.96,.15,2.91,24,buff,WASH);
  k.disc(0,18.43,.29,1.17,16,basalt,0);
  k.lathe(0,.66,[[.76,16.35],[.42,17.41],[.55,18.13],[.25,18.39]],8,cream,WASH);
  k.ball(0,18.66,.66,.38,8,5,cantera,WASH);
  cross(k,0,21.07,.65);
}

// MUNAE has its own baked building. Extend only its south elevation into
// the plaza, using the offset between the two catalogue anchors in metres.
function estampa(k: Palace) {
  const pearl = 0xf2e3ca;
  k.box(0,5.49,-.79,28.41,10.98,1.58,0xd0b18e);
  for (let i = -3; i <= 3; i++) {
    const x = i*3.93;
    if (i === 0) portal(k,0,3.19,1.27);
    else windowBay(k,x,2.75,1.72,2.95);
    windowBay(k,x,7.76,1.81,3.36,i%2 === 0);
    k.box(x,5.84,.27,2.54,.24,.71,pearl);
    for (const s of sides) k.pipe([[x,10.47,.43],[x+s*1.31,9.93,.43]],.128,.13,5,pearl);
  }
  for (const y of [5.24,10.83,11.31]) k.box(0,y,.09,28.93,.37,1.02,pearl);
  for (const s of sides) {
    for (const a of [1.99,5.91,13.72]) {
      const x = s*a;
      k.box(x,.59,.46,1.16,1.18,1.29,cantera);
      k.lathe(x,.66,[[.58,1.16],[.47,1.54],[.39,1.81],[.33,9.86],[.62,10.31],[.62,10.68]],9,pearl,WASH);
    }
    k.pipe([[0,14.06,1.1],[s*6.91,11.48,1.1]],.29,.29,6,pearl);
    lantern(k,s*3.94,4.63,1.04);
  }
  k.box(0,11.06,.62,13.93,.84,1.46,pearl);
  k.face(cantera,0,[-6.92,11.44,1.05],[6.92,11.44,1.05],[0,14.09,1.05]);
  k.disc(0,12.39,1.15,.86,16,basalt,0);
  k.disc(0,12.39,1.18,.66,12,gilt,CAT.GOLD);
  for (let j = -9; j <= 9; j++) k.box(j*.69,10.62,1.14,.34,.33,.48,cream);
}

function santaVeracruz(T: Three) {
  const k = new Palace();
  k.facade(-11,6,-PI/2,() => church(k));
  k.facade(-33.72,-4.82,0,() => estampa(k));
  k.box(-29,.07,7.25,36,.14,24.2,0xad9587);
  for (let i = 0; i < 4; i++) {
    k.box(-33.72,.085+i*.075,-2.21-i*.65,13.87,.17+i*.15,.66,cantera);
    k.box(-14.14+i*.63,.086+i*.075,6,.64,.172+i*.15,11.63,cantera);
  }
  for (const s of sides) {
    k.box(-29,.16,7.25+s*9.93,32,.04,.43,basalt);
    k.box(-29+s*15.76,.16,7.25,.43,.04,19.41,basalt);
    for (const d of sides) {
      const x = -29+s*12.4, z = 7.25+d*7.63;
      k.lathe(x,z,[[.54,.14],[.54,.86],[.21,1.11],[.15,3.73],[.46,4.08]],7,iron,CAT.METAL);
      k.ball(x,4.55,z,.53,8,5,cream,CAT.GLOBE,1.23);
      k.lathe(x,z,[[.55,4.99],[.22,5.31],[0,5.64]],7,iron,CAT.METAL);
    }
  }
  k.lathe(-29,7.25,[[5.88,.14],[5.88,.19],[5.38,.19],[5.38,.15]],20,basalt);
  for (let j = 0; j < 16; j++) {
    const a = j*PI/8, p = (r: number, t: number): Point => [-29+r*cos(t),.17,7.25+r*sin(t)];
    k.face(j%2 ? cream : basalt,0,p(0,0),p(2.3,a+PI/16),p(5.2,a),p(2.3,a-PI/16));
  }
  return k.finish(T,"Plaza y Parroquia de la Santa Veracruz (MUNAE)");
}

const district = "Centro Histórico";
export const landmarks = [
  { id: "zocalo_ayuntamiento", replaces: "antiguo_palacio_ayuntamiento", district,
    name: "Antiguo Palacio del Ayuntamiento (Gobierno de la CDMX)", lat: 19.4316, lon: -99.1342,
    heading: -8*PI/180, radius: 49, build: ayuntamiento },
  { id: "zocalo_monte_piedad", replaces: "monte_de_piedad", district,
    name: "Nacional Monte de Piedad", lat: 19.4337, lon: -99.1343, radius: 41, build: monteDePiedad },
  { id: "pino_suarez_calimaya", replaces: "museo_ciudad_mexico", district,
    name: "Museo de la Ciudad de México (Palacio de los Condes de Santiago de Calimaya)",
    lat: 19.4292, lon: -99.1329, radius: 33, build: calimaya },
  { id: "plaza_santa_veracruz_munae", replaces: "parroquia_santa_veracruz", district,
    name: "Plaza y Parroquia de la Santa Veracruz (MUNAE)", lat: 19.4366, lon: -99.1422,
    radius: 52, build: santaVeracruz },
] satisfies V2LandmarkPack;
export default landmarks;
