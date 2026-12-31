import { Color } from "three";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
type Lights = [centerX: number, centerZ: number, offsetX: number, offsetZ: number];
const { PI, sin, cos } = Math, signs = [-1, 1];
const paving = 13, masonry = 14, tile = 15, skylight = 16;
const cream = 0xffe3b2, cantera = 0xcf9c7e, basalt = 0x715c56, clay = 0xab442c;
const iron = 0x292a29, wood = 0x603020, amber = 0xffc674, brass = 0xcd903d;
const ochre = 0xeca62e, indigo = 0x244581, jade = 0x168a78, rose = 0xe03569;

class Barrio extends Kit {
  private tint = new Color();

  // Flat cuts and roof panels use the same packed vertex layout as the turned work.
  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const u = b[0]-a[0], v = b[1]-a[1], w = b[2]-a[2];
    const p = c[0]-a[0], q = c[1]-a[1], r = c[2]-a[2];
    const nx = v*r-w*q, ny = w*p-u*r, nz = u*q-v*p;
    const scale = 127 / Math.hypot(nx,ny,nz), first = this.pos.length/3;
    const rgb = this.tint.setHex(hex).toArray().map(t => Math.round(255*Math.sqrt(t)));
    for (const vertex of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...vertex);
      this.nor.push(nx*scale,ny*scale,nz*scale);
      this.tone.push(...rgb,kind);
    }
    this.idx.push(first,first+1,first+2);
    if (d) this.idx.push(first,first+2,first+3);
  }

  // Model each elevation towards +Z in local metres. The registry turns the whole site.
  place(x: number, z: number, yaw: number, draw: () => void) {
    const start = this.pos.length, c = cos(yaw), s = sin(yaw);
    draw();
    for (let i = start; i < this.pos.length; i += 3) {
      const px = this.pos[i], pz = this.pos[i+2], nx = this.nor[i], nz = this.nor[i+2];
      this.pos[i] = x+c*px+s*pz;
      this.pos[i+2] = z-s*px+c*pz;
      this.nor[i] = c*nx+s*nz;
      this.nor[i+2] = -s*nx+c*nz;
    }
  }

  // A level crown fills the wall above a real opening. Without one the outer
  // edge follows the arch, leaving individual projecting stone voussoirs.
  arch(x: number, y: number, z: number, r: number, depth: number, color: number,
       trim: number, crown?: number) {
    const n = r < 1 ? 8 : 13;
    const edge = (i: number, outer: boolean, side: number): Point => {
      const a = PI*i/n, radius = r + (outer ? trim : 0);
      return [x-radius*cos(a), outer && crown ? crown : y+radius*sin(a), z+side*depth/2];
    };
    for (let i = 0; i < n; i++) {
      const a = edge(i,false,1), b = edge(i+1,false,1), c = edge(i+1,true,1), d = edge(i,true,1);
      const e = edge(i,false,-1), f = edge(i+1,false,-1), g = edge(i+1,true,-1), h = edge(i,true,-1);
      const stone = !crown && i%2 ? cream : color;
      this.face(stone,0,a,b,c,d);
      this.face(stone,0,h,g,f,e);
      this.face(stone,0,e,f,b,a);
      if (!crown) this.face(stone,0,d,c,g,h);
    }
    if (crown) this.face(color,0,edge(0,true,1),edge(n,true,1),edge(n,true,-1),edge(0,true,-1));
  }

  finish(T: Three, name: string, gate: Lights, garden: Lights) {
    const material = dress(new T.MeshStandardMaterial(), "coyoacan-barrio-gems", shader => {
      shader.uniforms.uGate = { value: new T.Vector4(...gate) };
      shader.uniforms.uGarden = { value: new T.Vector4(...garden) };
      const vars = "varying vec3 vLocal, vPaint, vSide; flat varying float vKind;";
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 tone; ${vars}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vLocal = position; vSide = normal;
          vPaint = tone.rgb * tone.rgb; vKind = floor(tone.a * 255. + .5);`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
        ${vars}
        uniform vec4 uGate, uGarden;
        float seedBlock(vec2 p) {
          vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
          q += dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float lanternDistance(vec4 lamps) {
          vec2 d = abs(vLocal.xz - lamps.xy) - lamps.zw;
          return dot(d,d);
        }`)
        .replace("#include <color_fragment>", `
          vec3 paint = vPaint;
          float finishRough = .86, finishMetal = 0.;
          float dusk = smoothstep(.08,.38,uNight);
          vec3 warm = vec3(1.,.49,.16);
          if (vKind == ${paving}. || vKind == ${masonry}. || vKind == ${tile}.) {
            bool roof = vKind == ${tile}.;
            vec2 grid = abs(vSide.y) > .6 ? vLocal.xz :
              vec2(abs(vSide.x) > .6 ? vLocal.z : vLocal.x, vLocal.y);
            grid /= roof ? vec2(.23,.37) : (vKind == ${paving}. ? vec2(.39,.27) : vec2(.74,.33));
            vec2 fw = max(fwidth(grid),vec2(.001));
            if (!roof) grid.x += seedBlock(vec2(floor(grid.y),.5));
            vec2 joint = smoothstep(vec2(.45)-fw*.5,vec2(.45)+fw*.5,abs(fract(grid)-.5));
            float nearView = 1.-smoothstep(.24,.9,max(fw.x,fw.y));
            float mottling = .35*(seedBlock(floor(grid))-.5);
            if (roof) mottling += .15*sin(6.283*grid.x);
            paint *= 1.+nearView*(mottling-.36*max(joint.x,joint.y));
          }
          float h = vLocal.y - 3.;
          float pool = exp(-.15*min(lanternDistance(uGate),lanternDistance(uGarden))-.095*h*h);
          vec3 glow = paint*(vec3(.31,.22,.16)*uNight + 1.9*warm*pool*dusk);
          if (vKind == ${CAT.WARM}.) {
            glow = paint*(.12+4.6*dusk);
            finishRough = .3;
          } else if (vKind == ${CAT.GLASS}. || vKind == ${skylight}.) {
            glow = warm*dusk*(vKind == ${skylight}. ? .72 : .46);
            finishRough = .22;
          } else if (vKind == ${CAT.METAL}. || vKind == ${CAT.GOLD}.) {
            finishMetal = .65; finishRough = .34;
          }
          diffuseColor.rgb = paint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = finishRough;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = finishMetal;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow;");
    });
    const group = new T.Group(), mesh = new T.Mesh(this.geometry(),material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.name = name;
    group.add(mesh);
    return { group };
  }
}

function lantern(k: Barrio, x: number, z: number, wall = false) {
  if (wall) {
    k.box(x,3.34,z-.61,.2,.79,.16,iron,CAT.METAL)
      .pipe([[x,3.26,z-.6],[x,3.76,z-.39],[x,3.81,z],[x,3.53,z]],.055,.043,5,iron,CAT.METAL);
  } else {
    k.lathe(x,z,[[.26,.12],[.26,.39],[.135,.6],[.07,2.49],[.2,2.6]],6,iron,CAT.METAL);
  }
  k.lathe(x,z,[[0,2.54],[.26,2.64],[.26,2.72]],4,iron,CAT.METAL,PI/4)
    .lathe(x,z,[[.24,2.72],[.33,3.27]],4,amber,CAT.WARM,PI/4)
    .lathe(x,z,[[.43,3.27],[.43,3.34],[.08,3.53],[0,3.63]],4,iron,CAT.METAL,PI/4);
  for (const s of signs) for (const t of signs) {
    k.pipe([[x+s*.17,2.7,z+t*.17],[x+s*.24,3.29,z+t*.24]],.026,.031,4,iron,CAT.METAL);
  }
}

function tree(k: Barrio, x: number, z: number, size: number, blossom = false) {
  const palette = blossom ? [0x7456ab,0xab83d8,0x9074cb,0xb799df] : [0x407044,0x66993d,0x56873e,0x8eac49];
  const at = (dx: number, y: number, dz: number): Point => [x+size*dx,y*size,z+size*dz];
  k.pipe([at(0,.14,0),at(.18,2.4,-.1),at(0,4.9,.25)],.33*size,.14*size,7,wood);
  for (let j = 0; j < 5; j++) {
    const a = j*2.4+x, dx = cos(a), dz = sin(a), y = 5.1+.45*j;
    k.pipe([at(.12,2.5+.36*j,0),at(1.1*dx,y-1.3,1.1*dz),at(1.67*dx,y,1.67*dz)],
      .18*size,.075*size,5,wood);
    k.ball(...at(1.56*dx,y,1.56*dz),1.84*size,7,4,palette[j%4],CAT.LEAF,.78);
    if (blossom) k.ball(...at(2.56*dx,y-.58,2.56*dz),size,6,3,0x536d44,CAT.LEAF,.68);
  }
  k.ball(...at(0,7.04,0),1.9*size,7,4,palette[2],CAT.LEAF,.78);
}

function windowBay(k: Barrio, x: number, z: number, trim: number, y = 3.04) {
  k.box(x,y,z,2.17,3.34,.31,trim)
    .box(x,y-1.63,z+.12,2.41,.21,.59,cantera)
    .box(x,y+1.63,z+.1,2.42,.25,.52,cream);
  // Only the front of the panes and grille is visible inside the stone reveal.
  const panel = (dx: number, dy: number, w: number, h: number, depth: number, color: number, kind: number) => {
    const l = x+dx-w/2, r = l+w, b = y+dy-h/2, t = b+h, p = z+depth;
    k.face(color,kind,[l,b,p],[r,b,p],[r,t,p],[l,t,p]);
  };
  panel(0,0,1.72,2.89,.17,0x594641,CAT.GLASS);
  for (const s of [-1,0,1]) panel(s*.44,0,.074,2.96,.2,iron,CAT.METAL);
  for (const s of signs) panel(0,s*.68,1.8,.081,.22,iron,CAT.METAL);
}

// A recessed opening, dressed jambs, a carved keystone and paired finials.
function portal(k: Barrio, x: number, z: number, color: number) {
  k.arch(x,3.47,z,1.88,.79,cantera,.49);
  k.arch(x,3.47,z+.1,2.37,.55,cream,.16);
  for (const s of signs) {
    const dx = x+s*2.24;
    k.box(dx,1.82,z,.72,3.3,.77,cantera,masonry)
      .box(dx,.59,z,.98,.87,1,basalt)
      .box(dx,3.43,z,1.02,.34,1.06,cream)
      .lathe(x+s*2.91,z,[[.44,.17],[.44,1.12],[.32,1.26],[.27,5.31],[.46,5.55],[.46,5.79]],8,color)
      .box(x+s*2.91,5.92,z,1.04,.34,1.03,cream)
      .lathe(x+s*2.91,z,[[.27,6.07],[.39,6.44],[.16,6.8],[0,7.21]],7,cantera);
    lantern(k,x+s*3.8,z+.52,true);
  }
  k.box(x,5.76,z+.24,.59,.85,.64,cream)
    .disc(x,5.84,z+.58,.21,10,brass,CAT.GOLD);
}


function cross(k: Barrio, x: number, y: number, z: number) {
  k.box(x,y+.78,z,.12,1.65,.12,iron,CAT.METAL)
    .box(x,y+1.08,z,1.08,.12,.13,iron,CAT.METAL)
    .disc(x,y+1.08,z+.08,.16,8,brass,CAT.GOLD);
}

function belfry(k: Barrio) {
  // The bell hangs free between four open arches. Eight cream ribs divide
  // the little red cupola into gores, with a cross above the lantern.
  k.box(0,4.74,0,3.12,9.48,3.12,0xe5ae72)
    .box(0,9.48,0,3.58,.38,3.58,cream)
    .box(0,9.79,0,3.33,.24,3.33,cantera);
  for (let i = 0; i < 4; i++) {
    k.place(0,0,i*PI/2,() => {
      k.box(1.19,11.38,1.19,.72,3,.72,cantera)
        .box(1.19,11.31,1.19,.81,.21,.81,cream)
        .box(1.19,12.78,1.19,.87,.27,.87,cream);
      k.arch(0,11.32,1.19,.83,.7,0xe5ae72,0,12.86);
      k.arch(0,11.32,1.53,.78,.18,cream,.22);
    });
  }
  k.box(0,12.06,0,.27,1.8,.28,wood)
    .lathe(0,0,[[.67,10.51],[.68,10.65],[.47,10.87],[.36,11.51],[0,11.68]],12,0xb17438,CAT.METAL)
    .ball(0,10.46,0,.15,7,4,brass,CAT.GOLD,1.37)
    .box(0,13,0,3.48,.29,3.48,cream)
    .lathe(0,0,[[1.69,13.1],[1.69,13.4],[1.46,13.5],[1.34,14.12],[.98,14.7],[.36,15.1],[0,15.23]],8,clay,0,PI/8);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4+PI/8;
    const rib = (r: number, y: number): Point => [r*cos(a),y,r*sin(a)];
    k.pipe([rib(1.49,13.48),rib(1.37,14.12),rib(1,14.7),rib(.33,15.13)],.087,.054,5,cream);
  }
  cross(k,0,15.14,0);
}

function conchita(T: Three) {
  const k = new Barrio(), stucco = 0xe8ad6e;
  // A raised oval curb outlines the cobbled plaza.
  k.lathe(0,0,[[16.5,0],[16.5,.18],[16,.18],[16,.14]],48,cantera)
    .lathe(0,0,[[16,.14],[0,.14]],48,0xb99c87,paving);
  for (let i = 2; i < k.pos.length; i += 3) k.pos[i] *= 1.31;
  for (const s of signs) {
    for (const [x,z,size] of [[10,-10,.99],[13.2,1,1.18],[9.1,13.3,1.04]]) {
      k.lathe(s*x,z,[[1.79,.14],[1.79,.46],[1.53,.46],[1.53,.34],[0,.34]],12,basalt);
      tree(k,s*x,z,size+s*.06,true);
    }
    lantern(k,s*6.4,15.2);
    k.box(s*6.61,.66,12.4,3.14,.16,.67,wood,0,-s*.59);
    for (const t of signs) k.box(s*6.61+t*.92,.39,12.4+s*t*.62,.29,.52,.55,cantera,0,-s*.59);
  }
  k.box(0,3.83,-1,9.3,7.38,18,stucco)
    .box(0,.74,-1,9.56,1.19,18.23,basalt,masonry)
    .box(0,7.58,-1,9.72,.33,18.4,cream)
    .box(0,7.83,-1,9.47,.2,18.2,clay,tile);
  for (const s of signs) {
    for (const z of [-9.45,-4.8,-.15,4.5]) {
      k.box(4.68*s,3.66,z,1.36,7.05,.91,cantera,masonry)
        .box(4.68*s,7.18,z,1.52,.26,1.05,cream);
      if (z < 4) k.box(4.69*s,5.36,z+2.3,.18,2.27,1.46,cream)
        .box(4.81*s,5.36,z+2.3,.12,1.87,1.06,0x966142,CAT.GLASS);
    }
  }
  k.place(-5.38,6.51,0,() => belfry(k));
  k.lathe(0,-4.87,[[3.8,7.9],[3.8,9.42],[4,9.51],[4,9.81],[0,9.81]],8,cream,0,PI/8)
    .lathe(0,-4.87,[[3.58,9.8],[3.38,10.86],[2.79,11.76],[1.64,12.54],[.54,12.94],[0,13]],16,clay)
    .lathe(0,-4.87,[[.72,12.83],[.55,13.18],[.55,13.89],[0,14.39]],8,cream);
  for (let j = 0; j < 8; j++) {
    const a = PI*j/4;
    k.box(3.54*sin(a),8.68,-4.87+3.54*cos(a),.85,1.08,.17,0x91513b,CAT.GLASS,a);
  }
  cross(k,0,14.23,-4.87);

  // Panelled timber doors and a two-tier carved retablo with a lobed crest.
  k.box(0,4.77,8.12,8.68,9.26,.61,cantera,masonry)
    .box(0,1.82,8.47,3.82,3.34,.16,wood)
    .disc(0,3.47,8.51,1.9,26,wood,0);
  portal(k,0,8.61,cream);
  for (const s of signs) {
    for (const y of [1.14,2.65,4.08]) {
      k.box(s*.91,y,8.57,1.51,1.22,.1,0xa85a32)
        .box(s*.91,y,8.64,1.27,1.01,.08,0x753321);
    }
    k.ball(s*.24,2.26,8.76,.105,6,3,brass,CAT.GOLD);
    k.lathe(s*2.17,8.64,[[.38,6.32],[.38,6.58],[.25,6.79],[.2,9.16],[.41,9.34],[.41,9.58]],8,cream);
    for (let j = 0; j < 4; j++) {
      k.disc(s*(3.76-.35*j),9.04+.37*j,8.49,.53,12,cream,0)
        .disc(s*(3.76-.35*j),9.04+.37*j,8.53,.32,10,cantera,0);
    }
  }
  k.box(0,6.22,8.57,8.91,.38,1.28,cream)
    .box(0,9.62,8.35,5.61,.34,1.19,cream)
    .box(0,10.04,8.17,3.56,.76,.86,stucco)
    .disc(0,10.33,7.73,1.39,26,stucco,0,-1)
    .disc(0,10.33,8.63,1.39,26,cream,0)
    .disc(0,10.33,8.68,1.11,20,clay,0);
  k.arch(0,10.33,8.2,1.27,1.08,cantera,.31);
  cross(k,0,11.8,8.23);
  for (let j = 0; j < 12; j++) {
    const a = PI*j/6;
    k.disc(1.23*cos(a),7.94+1.23*sin(a),8.58,.29,9,cream,0);
  }
  k.disc(0,7.94,8.61,1.23,24,clay,0)
    .disc(0,7.94,8.65,1,24,amber,CAT.GLASS);
  for (let j = 0; j < 8; j++) {
    const a = PI*j/4;
    k.pipe([[0,7.94,8.69],[cos(a),7.94+sin(a),8.69]],.05,.04,4,iron,CAT.METAL);
  }
  return k.finish(T,"Capilla de la Conchita",[0,9.13,3.8,0],[0,15.2,6.4,0]);
}

// Raised fascia lettering laid out directly on the facade, with no font or canvas dependency.
function marketSign(k: Barrio) {
  const letters: Record<string,string[]> = {
    M: ["10001","11011","10101","10001","10001"],
    E: ["111","100","110","100","111"], R: ["1110","1001","1110","1010","1001"],
    C: ["111","100","100","100","111"], A: ["010","101","111","101","101"],
    D: ["110","101","101","101","110"], O: ["111","101","101","101","111"],
    Y: ["101","101","010","010","010"], N: ["1001","1101","1111","1011","1001"],
    " ": ["00","00","00","00","00"],
  };
  const title = "MERCADO COYOACAN", unit = .29;
  let x = -.5*unit*([...title].reduce((w,ch) => w+letters[ch][0].length+1,0)-1);
  k.box(0,5.35,.46,21.7,2.32,.4,clay);
  for (const [i,ch] of [...title].entries()) {
    for (const [j,row] of letters[ch].entries()) {
      for (const run of row.matchAll(/1+/g)) {
        const l = x+run.index*unit, r = l+run[0].length*unit, y = 5.96-j*unit;
        k.face(cream,0,[l,y-unit,.69],[r,y-unit,.69],[r,y,.69],[l,y,.69]);
      }
    }
    if (i === title.length-2) {
      k.face(cream,0,[x+.28,6.02,.69],[x+.54,6.02,.69],[x+.88,6.32,.69],[x+.53,6.32,.69]);
    }
    x += (letters[ch][0].length+1)*unit;
  }
}

function stall(k: Barrio, x: number, i: number) {
  const color = [rose,jade,0xed652c,indigo,0xe4a316,0xb52e37][i%6];
  k.box(x,1.92,.31,5.21,3.54,.18,0x542d25)
    .box(x,2.38,.42,4.84,2.17,.1,0x875639,CAT.GLASS)
    .box(x,.69,1.61,4.63,1.04,1.07,color)
    .box(x,1.24,1.61,4.84,.14,1.19,cream)
    .box(x,3.38,.84,3.89,.1,.12,amber,CAT.WARM);
  for (const s of signs) k.box(x+s*2.53,1.65,2.63,.088,3,.088,iron,CAT.METAL);
  // Stripe seams continue down the pointed valance.
  for (let j = -3; j <= 3; j++) {
    const dx = x+j*.8, fabric = j%2 ? color : cream;
    const a: Point = [dx-.4,3.09,2.89], b: Point = [dx+.4,3.09,2.89];
    const c: Point = [dx+.4,4.04,.16], d: Point = [dx-.4,4.04,.16];
    k.face(fabric,0,a,b,c,d);
    k.face(fabric,0,d,c,b,a);
    k.face(fabric,0,[dx-.4,3.09,2.89],[dx,2.72,2.89],[dx+.4,3.09,2.89]);
  }
  for (let j = -1; j <= 1; j++) {
    const dx = x+j*1.36;
    if (i%2) {
      // Bright bowls stacked on the tostada counter.
      k.lathe(dx,1.62,[[.17,1.31],[.36,1.55],[.33,1.6],[0,1.6]],5,j%2 ? jade : clay)
        .ball(dx,1.61,1.62,.29,5,2,[0x679433,0xf0b82a,0xc83218][(j+2)%3],0,.47);
    } else {
      // Painted earthenware and hanging woven runners.
      k.lathe(dx,1.65,[[.15,1.31],[.29,1.56],[.14,1.83],[.15,1.94],[0,1.94]],5,j%2 ? indigo : ochre);
      k.face(j%2 ? rose : jade,0,[dx-.47,1.84,.6],[dx+.47,1.84,.6],[dx+.47,3.3,.6],[dx-.47,3.3,.6]);
      k.face(cream,0,[dx-.47,2.23,.62],[dx+.47,2.23,.62],[dx+.47,2.42,.62],[dx-.47,2.42,.62]);
    }
  }
}

function vault(k: Barrio, x: number) {
  // Two curved shoulders frame a raised, glazed ridge over each aisle.
  const roof = (i: number, z: number): Point => {
    const a = .064*i;
    return [x+24.5*sin(a),6.8+24.5*(cos(a)-cos(.512)),z];
  };
  for (const s of signs) {
    for (let i = 1; i < 8; i++) {
      const a = roof(s*i,0), b = roof(s*(i+1),0);
      const dx = b[0]-a[0], dy = b[1]-a[1];
      k.box((a[0]+b[0])/2,(a[1]+b[1])/2,0,62.6,.17,Math.hypot(dx,dy)+.012,
        i%2 ? 0xe4c49a : 0xf2d8b1,0,PI/2,-Math.atan(dy/dx));
    }
    const edge = roof(s,0);
    k.box(edge[0],10.36,0,.11,.99,62,0x86c4c8,skylight)
      .box(x+.79*s,10.91,0,62.35,.13,1.77,0x87b8c1,skylight,PI/2,.13*s);
    for (let j = -5; j <= 5; j++) k.box(edge[0],10.36,6*j,.18,1,.14,iron,CAT.METAL);
    for (let i = -8; i < 8; i++) {
      const a = roof(s*i,s*31), b = roof(s*(i+1),s*31);
      k.face(i%2 ? 0x7b9ca4 : 0x89b0b2,skylight,[a[0],6.26,a[2]],[b[0],6.26,b[2]],b,a);
      k.box(a[0],(a[1]+6.26)/2,a[2],.099,a[1]-6.26,.21,clay);
    }
    k.box(x,10.31,s*31,3.18,1.1,.12,0x87b8c1,skylight);
  }
  for (let j = -1; j <= 1; j++) {
    const z = j*31.08;
    k.pipe(Array.from({length:17},(_,i) => roof(i-8,z)),.14,.14,4,clay)
      .box(x,10.98,z,3.54,.14,.18,clay);
    const lampZ = j*17;
    k.box(x,8.57,lampZ,.064,4.82,.064,iron)
      .lathe(x,lampZ,[[.6,5.69],[.24,6.1],[.1,6.22]],7,jade)
      .ball(x,5.71,lampZ,.39,6,3,amber,CAT.WARM,.72);
  }
}

function mercado(T: Three) {
  const k = new Barrio();
  k.box(0,.09,0,79,.18,69,0xb9987b,paving);
  for (const x of [-24,0,24]) vault(k,x);
  // Two rows of food counters leave the cross aisle and both gates clear.
  for (const z of [-14,14]) for (const [i,x] of [-26,-6,6,26].entries()) {
    k.box(x,.72,z,6.6,1.08,12.4,[jade,rose,clay,indigo][i])
      .box(x,1.33,z,6.9,.17,12.7,cream)
      .box(x,3.56,z,7.3,.29,13.1,[ochre,jade,rose,ochre][i])
      .box(x,3.34,z,.26,.15,11,amber,CAT.WARM);
    for (const s of signs) {
      k.box(x,2.38,z+5.62*s,.19,2.12,.19,iron,CAT.METAL);
      for (const j of [-1,0,1]) k.box(x+s*2.36,1.61,z+j*3.8,1.49,.43,3.07,[0x71a334,0xe1562b,ochre][1+j]);
    }
  }
  for (const x of [-12,12]) {
    k.box(x,6.62,0,.54,.44,62,clay);
    for (const z of [-21,-10,0,10,21]) k.box(x,3.35,z,.45,6.39,.45,ochre);
  }
  for (const s of signs) {
    k.place(0,s*31,s < 0 ? PI : 0,() => {
      k.box(0,5.24,0,72.6,2.54,.63,ochre)
        .box(0,6.58,0,73,.32,1.17,clay);
      marketSign(k);
      for (const t of signs) {
        for (const x of [6,12,24,30,36]) k.box(t*x,3.37,.21,.54,6.48,.59,clay,masonry);
        k.box(t*18,4.24,.8,6.54,.31,2.41,cream)
          .box(t*18,4.01,.8,5.6,.15,1.94,amber,CAT.WARM)
          .box(t*9,2.07,0,13,3.86,.57,ochre,masonry)
          .box(t*28.75,2.07,0,14.5,3.86,.57,ochre,masonry);
        for (const [i,x] of [3,9,25,31].entries()) stall(k,t*x,i+(t < 0 ? 1 : 0)+(s < 0 ? 1 : 0));
      }
      k.box(0,2.07,0,5,3.86,.57,ochre,masonry);
    });
    k.place(36*s,0,s*PI/2,() => {
      k.box(0,5.68,0,62,2,.58,ochre).box(0,6.76,0,62.35,.29,.84,clay);
      for (const t of signs) lantern(k,t*3.62,.86,true);
      for (const t of signs) k.box(t*17.1,2.46,0,27.8,4.6,.6,clay,masonry);
      for (let j = -4; j <= 4; j++) {
        if (!j) continue;
        const x = j*6.8;
        k.box(x,3,0,5.32,3.64,.68,ochre)
          .box(x,3.17,0,4.96,2.8,.73,0x564233,CAT.GLASS)
          .box(x,3.17,0,.15,2.86,.8,wood)
          .box(x,4.86,.78,5.8,.14,2.3,j%2 ? jade : rose,0,0,.27);
      }
    });
  }
  return k.finish(T,"Mercado de Coyoacán",[0,0,18,31.8],[0,0,36.86,3.62]);
}

// A pair of wings leaves a vaulted passage all the way through to the garden.
function entrance(k: Barrio, z: number, halfWidth: number, depth: number, wall: number, trim: number) {
  const span = halfWidth-2, mid = z-depth/2;
  for (const s of signs) {
    const x = s*(2+span/2);
    k.box(x,3.21,mid,span,6.12,depth,wall)
      .box(x,.66,mid,span,1.02,depth+.12,basalt,masonry)
      .box(x,1.24,mid,span,.19,depth+.22,trim);
  }
  k.arch(0,3.47,mid,2,depth,wall,0,6.27);
  k.box(0,6.39,mid,halfWidth*2+.35,.3,depth+.53,cream)
    .box(0,6.64,mid,halfWidth*2+.51,.21,depth+.69,clay,tile)
    .box(0,5.34,mid,.07,.4,.07,iron,CAT.METAL)
    .box(0,5.13,mid,.77,.08,.78,amber,CAT.WARM);
  portal(k,0,z+.11,trim);
}

function eaves(k: Barrio, x: number, z: number, span: number, y: number) {
  k.box(x,y,z,span,.21,2.38,clay,tile,0,.34)
    .box(x,y-.45,z+1.06,span,.19,.21,wood);
  const count = Math.floor(span/.46);
  for (let j = 0; j < count; j++) {
    const dx = x+span*((j+.5)/count-.5);
    k.pipe([[dx,y+.51,z-1.12],[dx,y-.28,z+1.15]],.098,.126,4,j%3 ? 0xd46439 : 0xbb492b);
  }
}

function flowerBed(k: Barrio, x: number, z: number) {
  k.box(x,.34,z,4.27,.4,3.46,cantera)
    .box(x,.55,z,3.95,.14,3.16,0x5d793b);
  for (let i = 0; i < 7; i++) {
    const a = 2*PI*i/7, dx = x+1.42*cos(a), dz = z+1.06*sin(a);
    k.ball(dx,.8,dz,.71,6,3,i%2 ? 0x347044 : 0x699537,CAT.LEAF,.73)
      .ball(dx,1.23,dz,.33,5,3,i%2 ? rose : 0xffae1c,CAT.LEAF,.62);
  }
}

function folkTree(k: Barrio, x: number, z: number) {
  // Painted clay árbol de la vida, with curling branches, rosettes and a sun.
  k.lathe(x,z,[[1.3,.16],[1.3,.58],[.94,.69],[.94,.94],[0,.94]],12,indigo)
    .lathe(x,z,[[.71,.93],[.52,1.28],[.22,1.5],[.19,4.82]],8,clay);
  for (const s of signs) {
    for (let i = 0; i < 3; i++) {
      const dx = x+s*(2.04-.41*i), y = 2.57+i*.99;
      k.pipe([[x,y-1.14,z],[dx-s*.37,y-.92,z],[dx+s*.31,y-.56,z],[dx,y,z]],
        .183,.115,6,i%2 ? jade : 0xe66522);
      for (let j = 0; j < 6; j++) {
        const a = j*PI/3;
        k.ball(dx+.34*cos(a),y+.34*sin(a),z,.22,5,3,[rose,ochre,indigo][i]);
      }
      k.ball(dx,y,z+.07,.26,6,3,i%2 ? rose : ochre);
    }
  }
  for (let j = 0; j < 10; j++) {
    const a = j*PI/5;
    k.pipe([[x,5.06,z],[x+.9*cos(a),5.06+.9*sin(a),z]],.16,.032,5,0xe24024);
  }
  k.ball(x,5.06,z,.57,10,5,ochre);
}

function museo(T: Three) {
  const k = new Barrio();
  k.box(0,.09,0,41,.18,31,0xc79a74,paving);
  entrance(k,14.56,19.8,9.56,ochre,indigo);
  for (const s of signs) {
    for (const dx of [5.68,9.67,13.66,17.65]) {
      windowBay(k,s*dx,14.56,indigo,3.38);
      k.box(s*dx,5.52,14.61,2.09,.49,.23,indigo);
      for (const i of [-1,0,1]) k.disc(s*dx+.56*i,5.52,14.75,.15,8,cream,0);
    }
    eaves(k,s*11.95,14.84,16.2,6.4);
    k.box(s*19.45,3.44,14.63,.59,5.79,.39,indigo);
    k.place(0,5,PI,() => {
      for (const x of [5.87,10.24,14.61,18.14]) windowBay(k,s*x,0,indigo);
    });
  }
  // Taller exhibition hall on the west and a low indigo garden wall opposite.
  k.box(11.56,4.31,-4.51,16.46,8.28,19.02,ochre)
    .box(11.56,.77,-4.51,16.7,1.2,19.17,indigo)
    .box(11.56,8.39,-4.51,16.94,.49,19.52,cream)
    .box(11.56,8.77,-4.51,17.07,.32,19.61,clay,tile)
    .box(-19.33,1.72,-4.51,.8,3.08,19.02,indigo)
    .box(-19.33,3.35,-4.51,1.04,.23,19.02,cream)
    .box(-8,1.72,-13.64,22.7,3.08,.76,ochre)
    .box(-8,3.35,-13.64,22.7,.23,1.04,clay);
  k.place(3.33,-4.51,-PI/2,() => {
    eaves(k,0,.56,19.42,6.52);
    for (let j = -2; j <= 2; j++) {
      if (j) windowBay(k,j*3.77,0,indigo);
      else k.box(0,2.52,.11,2.98,4.68,.34,indigo).box(0,2.37,.34,2.55,4.38,.17,wood);
      k.box(j*3.77,7.55,.04,2.3,.91,.19,indigo)
        .box(j*3.77,7.55,.17,1.91,.56,.13,0x5f8498,CAT.GLASS);
    }
  });
  k.place(11.56,-14.02,PI,() => {
    for (const x of [-6,-2,2,6]) windowBay(k,x,0,indigo,4.84);
  });
  k.place(19.79,-4.51,PI/2,() => {
    for (let i = -2; i <= 2; i++) windowBay(k,i*3.72,0,indigo,4.84);
  });
  // A stepped blue and ivory parapet and a flower in relief above the entry.
  k.box(0,6.44,14.12,7.07,.48,2.4,indigo)
    .box(0,7.09,14.09,5.14,.87,2.16,ochre)
    .box(0,7.57,14.1,5.5,.27,2.35,cream)
    .disc(0,7.38,14.95,1.21,20,ochre,0,-1)
    .disc(0,7.38,15.3,1.21,20,indigo,0)
    .disc(0,7.38,15.34,.91,20,cream,0);
  for (let j = 0; j < 8; j++) {
    const a = j*PI/4;
    k.disc(.54*cos(a),7.38+.54*sin(a),15.4,.19,8,j%2 ? rose : jade,0);
  }
  k.disc(0,7.38,15.42,.29,10,ochre,0);
  folkTree(k,-7.94,-4.22);
  for (const z of [-9.76,1.27]) {
    flowerBed(k,-14.42,z);
    tree(k,-14.42,z,.82);
  }
  for (const x of [-12.9,-3.1]) for (const z of [-8.74,.3]) lantern(k,x,z);
  // Hanging papel picado follows the sag of each cord across the patio.
  for (const z of [-8.2,1.15]) {
    const cord = (i: number): Point => [-18.94+i*1.54,3.3+i*.211-.77*sin(i*PI/14),z];
    k.pipe(Array.from({length:15},(_,i) => cord(i)),.03,.03,4,iron);
    for (let i = 0; i < 14; i++) {
      const [x,y] = cord(i), top = cord(i+1)[1], c = [jade,rose,ochre,indigo][i%4];
      const a: Point = [x+.13,y,z], b: Point = [x+1.41,top,z];
      const d: Point = [x+.13,y-.86,z], e: Point = [x+1.41,top-.86,z];
      k.face(c,0,d,e,b,a);
      k.face(c,0,a,b,e,d);
    }
  }
  return k.finish(T,"Museo Nacional de Culturas Populares",[0,15.19,3.8,0],[-8,-4.22,4.9,4.52]);
}


function loggia(k: Barrio) {
  // Five open bays, with a deep tiled walk behind the columns.
  k.box(0,5.42,-1.34,22.67,.31,3.69,wood);
  eaves(k,0,.12,22.96,5.69);
  for (let i = -2; i <= 2; i++) {
    const x = i*4.4;
    k.arch(x,2.93,0,1.8,.64,0xba5937,0,5.28);
    k.arch(x,2.93,.32,1.76,.18,cantera,.26);
    windowBay(k,x,-2.94,cantera);
    k.box(x,4.95,-1.34,.07,.68,.07,iron)
      .ball(x,4.51,-1.34,.22,6,3,amber,CAT.WARM,1.34);
  }
  for (let i = 0; i <= 5; i++) {
    const x = (i-2.5)*4.4;
    k.box(x,.62,0,.96,.94,.97,basalt,masonry)
      .lathe(x,0,[[.47,1.09],[.32,1.29],[.26,2.61],[.46,2.82],[.46,3]],8,cantera)
      .box(x,3.02,0,1.07,.26,1.02,cream)
      .box(x,4.2,0,.8,2.18,.64,0xba5937);
  }
}

function hacienda(T: Three) {
  const k = new Barrio(), red = 0xa53825;
  k.box(0,.085,0,40,.17,41,0xb3977b,paving);
  entrance(k,19,19,7,red,cantera);
  k.box(0,3.23,-15.5,38,6.12,7,red)
    .box(0,6.42,-15.5,38.6,.38,7.62,cantera)
    .box(0,6.73,-15.5,38.8,.29,7.83,clay,tile);
  k.place(0,-9,0,() => loggia(k));
  for (const s of signs) {
    const x = 15.5*s;
    k.box(x,3.23,0,7,6.12,24,red)
      .box(x,.76,0,7.24,1.18,24,basalt,masonry)
      .box(x,6.36,0,7.51,.29,24,cantera)
      .box(x,6.65,0,7.82,.31,24,clay,tile);
    k.place(x,0,s*PI/2,() => {
      for (const dx of [-15.4,-10.4,-5.2,0,5.2,10.4,15.4]) windowBay(k,dx,3.51,cantera,3.37);
    });
    k.place(x,0,-s*PI/2,() => {
      eaves(k,0,4.06,23.5,5.66);
      for (const dx of [-7.5,-2.5,2.5,7.5]) windowBay(k,dx,3.5,cream);
    });
    for (const dx of [5.96,10.26,14.56]) {
      windowBay(k,s*dx,19,cantera,3.34);
      k.box(s*dx,5.33,19.09,2.81,.21,.68,cantera)
        .box(s*dx,5.51,19.09,3.07,.17,.81,cream);
      k.place(0,-19,PI,() => windowBay(k,s*dx,0,cantera));
    }
    for (const dx of [18.32,8.08]) {
      k.box(s*dx,3.22,19.04,.98,6.1,.61,cantera,masonry)
        .box(s*dx,6.3,19.05,1.28,.41,.95,cream);
    }
    // Broken pediment with rolled ends and a central carved shield.
    k.box(s*2.6,6.32,19.08,2.26,.36,1.38,cantera)
      .box(s*1.5,7.11,18.98,1.78,.82,1.08,red)
      .disc(s*1.91,7.29,19.56,.72,16,cantera,0)
      .disc(s*1.91,7.29,19.61,.46,16,cream,0)
      .disc(s*1.91,7.29,19.66,.26,12,basalt,0);
    k.pipe([[s*2.54,7.21,19.56],[s*2.26,7.86,19.56],[s*1.06,8.31,19.56],[s*.53,8.87,19.56]],
      .17,.13,6,cream);
    for (const z of [-5.46,5.46]) {
      flowerBed(k,s*6.4,z);
      tree(k,s*6.4,z,.91+.14*s);
      lantern(k,s*3.61,z);
    }
    k.box(s*8.55,.69,0,.78,.19,3.74,wood)
      .box(s*8.91,1.14,0,.13,.84,3.65,wood);
    for (const t of signs) k.box(s*8.55,.39,t*1.39,.67,.5,.24,basalt);
  }
  k.box(0,7.35,18.94,2.21,1.98,1.24,cantera)
    .box(0,8.47,19,2.47,.27,1.46,cream)
    .disc(0,7.54,19.62,.88,18,basalt,0)
    .disc(0,7.54,19.67,.71,18,cream,0)
    .disc(0,7.54,19.71,.53,18,cantera,0)
    .lathe(0,19,[[.49,8.59],[.4,8.94],[.19,9.16],[0,9.64]],8,cantera);
  for (const dx of [-9.1,-4.55,4.55,9.1]) k.place(0,12,PI,() => windowBay(k,dx,0,cantera));
  // A tiered basin on the axis from Francisco Sosa through the portal.
  k.lathe(0,0,[[2.49,.17],[2.49,.43],[2.29,.51],[2.29,.84],[2.06,.84],[2.06,.58],[0,.58]],12,cantera)
    .lathe(0,0,[[2.06,.74],[0,.74]],12,0x458d89,CAT.METAL)
    .lathe(0,0,[[.48,.69],[.31,1.43],[1.09,1.83],[1.09,1.98],[.24,1.98],[.12,2.62],[0,2.76]],12,cream);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4;
    const jet = (r: number, y: number): Point => [r*cos(a),y,r*sin(a)];
    k.pipe([jet(.98,1.98),jet(1.16,2.04),jet(1.43,1.82),jet(1.62,1.38),jet(1.73,.74)],
      .036,.022,4,0x93d3ce);
  }
  return k.finish(T,"Casa de Cultura Jesús Reyes Heroles",[0,19.63,3.8,0],[0,0,3.61,5.46]);
}

// The loader resolves the baked anchor before projecting the fallback pin.
// The two courtyard houses face north. Catalogue bearings are clockwise degrees.
const district = "Coyoacán";
export const landmarks = [
  { id: "coyoacan_conchita", replaces: "capilla_la_conchita", name: "Capilla de la Conchita (Plaza de la Concepción)",
    district, lat: 19.3474, lon: -99.1588, radius: 22, heading: -106.9 * Math.PI / 180, build: conchita },
  { id: "coyoacan_mercado", replaces: "mercado_de_coyoacan", name: "Mercado de Coyoacán",
    district, lat: 19.3526, lon: -99.1623, heading: 11.9*PI/180, radius: 53, build: mercado },
  { id: "coyoacan_culturas_populares", replaces: "museo_culturas_populares_coyoacan", name: "Museo Nacional de Culturas Populares",
    district, lat: 19.3500, lon: -99.1636, radius: 26, heading: 7.4 * Math.PI / 180, build: museo },
  { id: "coyoacan_reyes_heroles", replaces: "casa_cultura_reyes_heroles", name: "Casa de Cultura Jesús Reyes Heroles",
    district, lat: 19.3490, lon: -99.1674, heading: PI-1.4*PI/180, radius: 29, build: hacienda },
] satisfies V2LandmarkPack;

export default landmarks;
