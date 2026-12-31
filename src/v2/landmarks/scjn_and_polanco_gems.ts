import { Color } from "three";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Point = [number, number, number];
const { PI, sin, cos } = Math, sides = [-1, 1];
const lava = 0x893d36, cantera = 0xe4c9a4, ivory = 0xffebc8, bronze = 0x60422d;
const iron = 0x29282c, glass = 0x324958, brass = 0xd69b45, silver = 0xc6d6df;
const TEZONTLE = 13, STONE = 14, OCEAN = 15, PAINT = 16, DIAMOND = 17;

// Strokes on a 3 by 5 grid, numbered left to right from the top.
// The signs stay in the same batch and need no canvas or font loading.
const letters: Record<string, number[][]> = {
  A: [[12,1,14],[6,8]], B: [[0,12,13,11,8,7,6],[0,1,5,7]],
  C: [[2,1,3,9,13,14]], D: [[0,12,13,11,5,1,0]], E: [[2,0,12,14],[6,8]],
  H: [[0,12],[2,14],[6,8]], I: [[1,13],[0,2],[12,14]], J: [[0,2,11,13,9]],
  L: [[0,12,14]], M: [[12,0,7,2,14]], N: [[12,0,14,2]],
  O: [[1,5,11,13,9,3,1]], P: [[12,0,1,5,7,6]], R: [[12,0,1,5,7,6],[7,14]],
  S: [[2,1,3,7,11,13,12]], U: [[0,9,13,11,2]],
};

// Extend the city's indexed furniture batch with planar masonry and folds.
class Site extends Kit {
  private tint = new Color();

  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const scale = 127 / Math.hypot(nx, ny, nz), i = this.pos.length / 3;
    const rgb = this.tint.setHex(hex).toArray().map(v => Math.round(255 * Math.sqrt(v)));
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(nx * scale, ny * scale, nz * scale);
      this.tone.push(...rgb, kind);
    }
    this.idx.push(i, i+1, i+2);
    if (d) this.idx.push(i, i+2, i+3);
  }

  panel(x: number, y: number, z: number, w: number, h: number, color: number, kind = 0) {
    const l = x-w/2, r = x+w/2, b = y-h/2, t = y+h/2;
    this.face(color, kind, [l,b,z], [r,b,z], [r,t,z], [l,t,z]);
  }

  // A facade is drawn facing local +Z. Bake its turn into just the new vertices.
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

  sign(label: string, x: number, y: number, z: number, h: number, color: number, kind: number) {
    const unit = h/4, half = h*.065;
    for (let i = 0; i < label.length; i++) {
      if (label[i] === " ") continue;
      const left = x + (i - (label.length-1)/2)*h*.88 - unit;
      for (const path of letters[label[i]]) for (let j = 1; j < path.length; j++) {
        const a = path[j-1], b = path[j];
        const ax = left + a%3*unit, ay = y + (2-Math.floor(a/3))*unit;
        const bx = left + b%3*unit, by = y + (2-Math.floor(b/3))*unit;
        const scale = half / Math.hypot(bx-ax, by-ay), dx = (bx-ax)*scale, dy = (by-ay)*scale;
        this.face(color, kind, [ax-dx+dy,ay-dy-dx,z], [bx+dx+dy,by+dy-dx,z],
          [bx+dx-dy,by+dy+dx,z], [ax-dx-dy,ay-dy+dx,z]);
      }
    }
  }

  finish(T: Three, name: string) {
    const group = new T.Group();
    group.name = name;
    const material = dress(new T.MeshStandardMaterial({ name }), "scjn-polanco-gems", s => {
      const varyings = "varying vec4 vFinish; varying vec3 vLocal, vAxis;";
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 tone; ${varyings}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vFinish = vec4(tone.rgb * tone.rgb, tone.a * 255.);
          vLocal = position; vAxis = normal;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        ${varyings}
        float grain(vec2 p) {
          vec3 q = fract(p.xyx * .1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }`)
        .replace("#include <color_fragment>", `
          float kind = floor(vFinish.a + .5), polish = .8, metal = 0.;
          vec3 tint = vFinish.rgb, amber = vec3(1.,.64,.31);
          float h = vLocal.y, u = abs(vAxis.x) > abs(vAxis.z) ? vLocal.z : vLocal.x;
          vec3 glow = tint * amber * .15;
          if (kind == ${STONE}. || kind == ${TEZONTLE}.) {
            bool red = kind == ${TEZONTLE}.;
            vec2 p = abs(vAxis.y) > .7 ? vLocal.xz : vec2(u,h);
            vec2 q = p * (red ? vec2(1.35,2.8) : vec2(.48,1.22));
            q.x += .5 * mod(floor(q.y),2.);
            vec2 edge = .5 - abs(fract(q) - .5);
            float joint = 1. - smoothstep(.006,.036,min(edge.x,edge.y));
            float detail = 1. - smoothstep(.22,1.,length(fwidth(q)));
            tint *= 1. + detail * ((grain(floor(q))-.5) * (red ? .47 : .13) - .27*joint);
            float beam = (mod(u+3.,6.)-3.) / (.36+.13*h);
            float wash = (.33 + 2.8*exp(-beam*beam)) * exp(-.099*h);
            glow = tint * vec3(1.,.74,.46) * (.27 + wash) * (1.-.84*abs(vAxis.y));
          } else if (kind == ${CAT.GLASS}. || kind == ${DIAMOND}.) {
            polish = .16; metal = .42;
            glow = amber * (kind == ${DIAMOND}. ? .11 + tint.b*.63 : .32 + .45*grain(floor(vec2(u/3.,h/5.))));
          } else if (kind == ${CAT.GOLD}. || kind == ${CAT.METAL}.) {
            polish = .31; metal = .62;
            glow = tint * (kind == ${CAT.GOLD}. ? amber*.78 : vec3(.1,.24,.41));
          } else if (kind == ${OCEAN}.) {
            polish = .17; metal = .38;
            glow = tint * vec3(.15,1.24,1.7) * (.67 + .32*cos(h*2. + u*.38 + uTime*.48));
          } else if (kind == ${CAT.LED}.) {
            glow = tint * 3.6;
          } else if (kind == ${PAINT}.) {
            glow = tint * .74;
          }
          diffuseColor.rgb = tint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = polish;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
    });
    const mesh = new T.Mesh(this.geometry(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
}

// Recessed doors, fanlight, stone soffit and a projecting keystone.
function portal(k: Site, x: number, z: number, base: number, spring: number, r: number, court: boolean) {
  const back = z - (court ? 1.25 : .65), height = spring-base, y = base+height/2;
  const frame = court ? brass : iron, relief = court ? cantera : ivory;
  k.panel(x,y,back,2*r,height,court ? bronze : glass,court ? CAT.METAL : CAT.GLASS);
  for (const s of sides) {
    k.box(x+s*(r+.26),y,(z+back)/2,.52,height,z-back+.08,relief,STONE);
    k.box(x+s*(r+.26),spring,z-.16,.88,.32,.69,ivory,STONE);
    for (let j = 0; j < 3; j++) {
      const py = base+(j+.5)*height/3;
      k.panel(x+s*r/2,py,back+.03,r-.2,height/3-.19,frame,CAT.GOLD);
      k.panel(x+s*r/2,py,back+.05,r-.36,height/3-.35,court ? 0x483329 : 0x274757,court ? CAT.METAL : CAT.GLASS);
      if (court) k.disc(x+s*r/2,py,back+.07,.24,8,brass,CAT.GOLD);
    }
  }
  k.box(x,y,back+.08,.12,height,.15,frame,CAT.METAL);
  k.box(x,spring,back+.08,2*r,.18,.18,frame,CAT.METAL);
  const arc = (i: number, radius: number, depth: number): Point =>
    [x+radius*cos(i*PI/15), spring+radius*sin(i*PI/15), depth];
  for (let i = 0; i < 15; i++) {
    const a = arc(i,r,z), b = arc(i+1,r,z), c = arc(i,r,back), d = arc(i+1,r,back);
    const trim = r + (i === 7 ? .84 : .51), top = spring+r+.9;
    k.face(glass,CAT.GLASS,[x,spring,back],c,d);
    k.face(cantera,STONE,a,b,d,c);
    k.face(i%2 ? relief : cantera,STONE,a,arc(i,trim,z),arc(i+1,trim,z),b);
    k.face(court ? 0xb59673 : 0xd7be97,STONE,b,a,[a[0],top,z-.04],[b[0],top,z-.04]);
    if (i%2) k.pipe([[x,spring,back+.06],arc(i,r,back+.06)],.053,.053,5,frame,CAT.METAL);
  }
}

// The roof openings expose the galleries from the aerial camera.
function gallery(k: Site, x: number, z: number, width: number, depth: number, floors: number[]) {
  for (let side = 0; side < 4; side++) {
    const a = side*PI/2, distance = (side%2 ? width : depth)/2;
    const span = side%2 ? depth : width, count = Math.round(span/4.6);
    k.facade(x-distance*sin(a),z-distance*cos(a),a,() => {
      for (const y of floors) {
        k.box(0,y-2.01,.21,span,.23,.48,cantera,STONE);
        for (let i = 0; i < count; i++) {
          const u = span*((i+.5)/count-.5);
          k.panel(u,y,.04,3.36,3.9,cantera,STONE);
          k.panel(u,y,.08,2.85,3.56,glass,CAT.GLASS);
          k.panel(u,y,.12,.12,3.56,bronze,CAT.METAL);
          k.panel(u,y+.81,.14,2.85,.12,bronze,CAT.METAL);
        }
      }
    });
  }
}

function court(T: Three) {
  const k = new Site();
  k.box(0,.12,0,81,.24,96,0xa99887,STONE);
  // Four open patios separated by two crossing galleries.
  for (const s of sides) {
    k.box(0,11.1,37*s,78,21.8,12,lava,TEZONTLE);
    k.box(33*s,11.1,0,12,21.8,62,lava,TEZONTLE);
    k.box(0,22.18,37*s,79.4,.48,13.4,cantera,STONE);
    k.box(33*s,22.18,0,13.4,.48,60.6,cantera,STONE);
    for (const end of sides) {
      gallery(k,15.5*s,17.75*end,23,26.5,[4.85,11.34,17.47]);
      k.box(15.5*s,.32,17.75*end,23,.18,26.5,0xbd9272,STONE);
      k.lathe(15*s,18*end,[[3,.4],[3,.92],[0,.92]],16,cantera,STONE);
      k.lathe(15*s,18*end,[[2.6,.94],[0,.94]],16,0x4d8c88);
    }
  }
  k.box(0,10,0,8,19.6,62,cantera,STONE);
  k.box(0,10,0,54,19.5,9,cantera,STONE);
  k.lathe(0,0,[[4,19.78],[4,20.53],[3.72,20.77]],16,bronze,CAT.METAL);
  k.lathe(0,0,[[3.72,20.77],[0,22.64]],16,0x82a5a5,DIAMOND);
  for (let i = 0; i < 16; i++) {
    const a = i*PI/8;
    k.pipe([[3.76*cos(a),20.79,3.76*sin(a)],[0,22.69,0]],.081,.081,5,brass,CAT.GOLD);
  }
  for (let i = 0; i < 4; i++) {
    const side = i%2, reach = side ? 39 : 43, half = side ? 43 : 39;
    k.facade(reach*sin(i*PI/2),reach*cos(i*PI/2),i*PI/2,() => {
      for (const y of [1.3,7.6,20.8,22.75]) {
        k.box(0,y,.1,half*2,y === 1.3 ? 2.2 : .51,.67,cantera,STONE);
      }
      for (const s of sides) k.box(s*(half-1),11.5,.1,1.96,22,.79,cantera,STONE);
      for (let j = -6; j <= 6; j++) {
        if (!i && Math.abs(j) <= 1) continue;
        const x = j*6;
        k.box(x,.33,.88,.78,.18,.36,0xffcb75,CAT.LED);
        for (const y of [4.85,11.34,17.47]) {
          const h = y < 6 ? 3.55 : 4.24;
          k.panel(x,y,.05,3.52,h+.68,cantera,STONE);
          k.panel(x,y,.09,2.78,h,glass,CAT.GLASS);
          k.panel(x,y,.12,.13,h,iron);
          k.panel(x,y+.74,.13,2.78,.13,iron);
          k.box(x,y-h/2-.16,.23,3.85,.32,.58,ivory,STONE);
          if (!i) {
            k.box(x,y+h/2+.34,.2,3.88,.27,.57,cantera,STONE);
            for (let p = -4; p <= 4; p++) k.panel(x+p*.32,y-h/2+.46,.55,.058,.94,iron);
            k.box(x,y-h/2+.96,.48,3.04,.09,.19,bronze,CAT.METAL);
          }
        }
      }
    });
  }

  for (let i = 0; i < 6; i++) k.box(0,.34+.19*i,45.3-.24*i,24-i*.44,.2,5.2-.48*i,cantera,STONE);
  k.box(0,12.4,43.22,22,22,.76,cantera,STONE);
  for (const x of [-6,0,6]) {
    portal(k,x,45,1.39,6.35,2.24,true);
    k.box(x,14.22,43.94,5.18,9.52,.78,ivory,STONE);
    k.panel(x,14.4,44.36,3.9,6.1,bronze,CAT.METAL);
    for (let j = -1; j <= 1; j++) {
      k.panel(x+j*1.2,14.4,44.4,1.04,5.74,glass,CAT.GLASS);
      k.panel(x,14.4+j*1.57,44.43,3.74,.12,brass,CAT.GOLD);
    }
    k.box(x,11.12,44.28,4.56,.38,1.58,cantera,STONE);
  }
  for (const x of [-9,-3,3,9]) {
    k.box(x,10.4,44.16,1.46,18,1.53,cantera,STONE);
    k.box(x,2.13,44.55,1.83,1.5,1.48,ivory,STONE);
    k.box(x,18.77,44.55,1.95,.72,1.4,ivory,STONE);
    k.box(x,10.9,44.99,.87,14.8,.22,ivory,STONE);
    k.box(x,1.48,45.56,.91,.17,.34,0xffcd7b,CAT.LED);
  }
  k.box(0,20.6,44.03,21.5,3.22,2.36,cantera,STONE);
  k.box(0,22.34,44,23,.58,3.25,ivory,STONE);
  k.sign("SCJN",0,20.57,45.26,1.91,bronze,CAT.GOLD);
  // Raking cornice and a bronze eagle in relief, with separate flight feathers.
  k.face(cantera,STONE,[-11,22.6,45.19],[11,22.6,45.19],[0,26.5,45.19]);
  k.face(cantera,STONE,[11,22.6,43],[-11,22.6,43],[0,26.5,43]);
  for (const s of sides) {
    k.face(ivory,STONE,[-11*s,22.6,44.095+s*1.095],[0,26.5,44.095+s*1.095],
      [0,26.5,44.095-s*1.095],[-11*s,22.6,44.095-s*1.095]);
    k.pipe([[s*11.3,22.57,45.34],[0,26.6,45.34]],.25,.25,8,ivory,STONE);
    for (let j = 0; j < 5; j++) {
      k.pipe([[s*.31,23.63+.13*j,45.46],[s*(2.58-.16*j),23.4+.33*j,45.45]],.29,.07,7,bronze,CAT.GOLD);
    }
  }
  k.ball(0,23.89,45.47,.54,10,6,bronze,CAT.GOLD,1.48);
  k.ball(-.18,24.76,45.51,.38,8,5,bronze,CAT.GOLD);
  k.pipe([[-.38,24.78,45.54],[-.94,24.61,45.6]],.21,.04,6,brass,CAT.GOLD);
  return k.finish(T,"Suprema Corte de Justicia de la Nación");
}

function alebrije(k: Site) {
  const pink = 0xf92379, jade = 0x00c7ac, mango = 0xffac12, violet = 0x6739cf;
  k.lathe(0,0,[[1.64,.24],[1.64,.59],[1.46,.75],[0,.75]],24,iron);
  k.lathe(0,0,[[1.66,.45],[1.66,.53]],24,mango,CAT.LED);
  k.ball(0,2,0,.91,14,9,jade,PAINT,1.13);
  k.ball(0,2.97,.52,.79,14,9,pink,PAINT);
  k.ball(0,2.72,1.06,.49,12,7,mango,PAINT,.62);
  k.ball(0,2.89,1.47,.17,9,5,iron,PAINT,.67);
  for (const s of sides) {
    for (const z of [-.46,.49]) {
      k.pipe([[s*.47,1.91,z],[s*.71,1.31,z-.15],[s*.7,.86,z]],.29,.18,9,violet,PAINT);
      k.ball(s*.7,.91,z+.07,.32,9,5,mango,PAINT,.62);
    }
    k.ball(s*.35,3.12,1.17,.2,9,6,ivory,PAINT);
    k.ball(s*.35,3.12,1.33,.103,8,5,iron);
    k.pipe([[s*.44,3.45,.39],[s*.74,3.97,.21],[s*.65,4.32,.12]],.21,.025,8,mango,PAINT);
    // Splayed, individually painted quills with contrasting eyespots.
    for (let j = 0; j < 7; j++) {
      const angle = .07+j*.182, x = s*(.44+2.61*cos(angle)), y = 1.87+2.69*sin(angle);
      k.pipe([[s*.47,2.1,-.18],[x*.82,y*.81+.39,-.51],[x,y,-.84]],.34,.028,8,
        [pink,mango,jade,violet][j%4],PAINT);
      k.ball(x*.82,y*.81+.39,-.33,.115,7,4,j%2 ? pink : mango,PAINT);
    }
    for (let j = 0; j < 4; j++) k.ball(s*(.29+j*.11),2.21-j*.16,.82-j*.082,.092,7,4,mango,PAINT);
  }
  k.pipe([[0,1.87,-.52],[-.5,1.48,-1.17],[-1.65,1.29,-1.4],[-2.06,1.68,-1.4],[-1.83,2.09,-1.45]],
    .23,.06,9,pink,PAINT);
}

function popular(T: Three) {
  const k = new Site(), jade = 0x267575;
  k.box(0,.12,0,38,.24,35,0xbca991,STONE);
  for (const s of sides) {
    k.box(s*14,7.42,-2,9,14.4,29,ivory,STONE);
    k.box(0,7.42,-2+s*11,19,14.4,7,ivory,STONE);
    k.box(s*14,14.86,-2,9.75,.48,29.85,cantera,STONE);
    k.box(0,14.86,-2+s*11,18.25,.48,7.85,cantera,STONE);
    k.facade(s*18.5,-2,s*PI/2,() => {
      for (let i = -3; i <= 3; i++) for (const y of [3.78,10.46]) {
        k.panel(i*3.8,y,.04,2.69,4.37,glass,CAT.GLASS);
        for (const dx of [-.49,.49]) k.panel(i*3.8+dx,y,.08,.1,4.37,jade,CAT.METAL);
        k.box(i*3.8,y+2.31,.21,3.22,.25,.62,cantera,STONE);
      }
    });
  }
  gallery(k,0,-2,19,15,[3.78,10.46]);
  k.facade(0,-16.5,PI,() => {
    for (let i = -4; i <= 4; i++) for (const y of [3.78,10.46]) {
      k.panel(i*3.8,y,.05,2.83,4.12,glass,CAT.GLASS);
      k.panel(i*3.8,y,.09,.12,4.12,jade,CAT.METAL);
    }
  });
  for (let i = 0; i < 5; i++) {
    const x = -15.36+5.65*i;
    portal(k,x,13.44,.24,4.21,2.09,false);
    k.box(x,10.95,12.84,4.97,7.56,.83,ivory,STONE);
    k.box(x,10.94,13.29,4.19,4.99,.15,cantera,STONE);
    for (const dx of [-1.22,0,1.22]) {
      k.panel(x+dx,10.99,13.41,1.04,4.11,glass,CAT.GLASS);
      k.panel(x+dx,11.94,13.44,1.04,.12,jade,CAT.METAL);
      k.box(x+dx,14.32,13.34,.6,1.1-Math.abs(dx)*.34,.44,cantera,STONE);
    }
    k.box(x-2.82,7.47,12.96,.62,14.46,1.31,cantera,STONE);
    k.box(x-2.82,7.47,13.64,.26,14.46,.18,ivory,STONE);
  }
  k.box(-4.06,7.6,13.43,28.49,.52,1.11,cantera,STONE);
  k.box(-4.06,14.97,13,28.65,.47,1.96,ivory,STONE);
  // Corner hose tower with stepped shoulders, fins and chevrons.
  k.box(14.21,12.16,9.31,8.6,23.94,9.55,ivory,STONE);
  k.box(14.21,24.87,9.31,7.08,1.52,7.99,cantera,STONE);
  k.box(14.21,26.33,9.31,5.76,1.43,6.84,ivory,STONE);
  k.box(14.21,27.82,9.31,3.94,1.56,4.97,jade,CAT.METAL);
  k.box(14.21,28.49,9.31,4.44,.25,5.47,ivory,STONE);
  for (const y of [27.28,27.73,28.18]) k.box(14.21,y,9.31,4.05,.08,5.08,0xffd385,CAT.LED);
  for (let i = 0; i < 4; i++) {
    const a = i*PI/2, r = i%2 ? 4.3 : 4.775;
    k.facade(14.21+r*sin(a),9.31+r*cos(a),a,() => {
      for (let j = -2; j <= 2; j++) {
        const top = 26.82-1.36*Math.abs(j);
        k.box(j*1.52,(top+8)/2,.16,.58,top-8,.7,cantera,STONE);
        k.box(j*1.52,(top+9)/2,.53,.21,top-9,.23,ivory,STONE);
        if (j < 2) k.panel(j*1.52+.76,19.38,.05,.79,7.58,glass,CAT.GLASS);
      }
      for (const s of sides) for (let j = 0; j < 3; j++) {
        k.pipe([[0,11.7+j*1.05,.69],[s*3.15,13.8+j*1.05,.69]],.18,.18,5,ivory,STONE);
      }
    });
  }
  k.panel(14.21,3.02,14.14,5.29,5.63,glass,CAT.GLASS);
  for (let j = -2; j <= 2; j++) k.box(14.21+j*1.31,3,14.24,.1,5.54,.19,jade,CAT.METAL);
  k.box(14.21,6.05,14.95,8.27,.56,3.23,jade,CAT.METAL);
  k.box(14.21,5.8,16.54,8.05,.14,.14,ivory,CAT.LED);
  k.box(14.21,8.82,14.62,7.52,4.93,1.04,jade,CAT.METAL);
  k.sign("MAP",14.21,8.84,15.18,2.33,ivory,CAT.LED);
  k.facade(5.71,15.7,-.21,() => alebrije(k));
  return k.finish(T,"Museo de Arte Popular");
}

function palacio(T: Three) {
  const k = new Site(), gold = 0xf4bf58, travertine = 0xead7b5;
  // Follow all eight edges so the glazing, cornices and lit soffits turn
  // the same chamfers as the entrance marquee.
  const plan = [[-22,24],[22,24],[35,11],[35,-11],[22,-24],[-22,-24],[-35,-11],[-35,11]];
  k.box(0,.14,0,75,.28,52,0xbfb4a5,STONE);
  for (let i = 0; i < plan.length; i++) {
    const [x,z] = plan[i], [ex,ez] = plan[(i+1)%plan.length];
    const width = Math.hypot(ex-x,ez-z), angle = Math.atan2(z-ez,ex-x);
    k.face(0xb8a684,STONE,[0,22,0],[x,22,z],[ex,22,ez]);
    k.facade((x+ex)/2,(z+ez)/2,angle,() => {
      k.panel(0,11.14,0,width,21.72,travertine,STONE);
      k.panel(0,3.46,.04,width,6.36,glass,CAT.GLASS);
      for (const y of [6.42,20.19,22]) {
        k.box(0,y,.42,width+.64,.42,1.01,brass,CAT.GOLD);
        k.box(0,y-.26,.63,width+.53,.12,.39,gold,CAT.LED);
      }
      const bays = Math.round(width/7.2), pitch = width/bays;
      for (let j = 0; j < bays; j++) {
        const center = (j+.5)*pitch-width/2;
        for (const dx of [-.5,-.25,0,.25]) {
          k.box(center+dx*pitch,3.32,.16,.11,6.08,.25,brass,CAT.GOLD);
        }
        k.box(center,4.56,.15,pitch,.12,.2,iron,CAT.METAL);
        k.box(center-pitch/2,3.27,.29,.52,5.98,.7,travertine,STONE);
        if (i === 1) continue;
        // Four different reflection planes meet at each projecting glass tip.
        const diamond: Point[] = [[center,6.93,.12],[center+pitch*.48,13.28,.12],
          [center,19.63,.12],[center-pitch*.48,13.28,.12]];
        const apex: Point = [center,13.28,2.48];
        for (let p = 0; p < 4; p++) {
          const a = diamond[p], b = diamond[(p+1)%4];
          k.face([0x243f4c,0x739396,0xabc0b9,0x41646c][p],DIAMOND,a,b,apex);
          k.pipe([a,b],.13,.13,6,brass,CAT.GOLD);
          k.pipe([a,apex],.061,.061,5,gold,CAT.GOLD);
        }
        k.box(center-pitch/2,13.34,.19,.26,13,.43,brass,CAT.GOLD);
      }
      if (i === 1) {
        k.box(0,13.35,.43,width-.3,13.3,.82,bronze,CAT.METAL);
        for (let j = -20; j <= 20; j++) k.box(j*.43,13.36,.97,.18,13,.36,brass,CAT.GOLD);
        k.box(0,12.31,1.34,17.66,6.24,.53,iron,CAT.METAL);
        k.sign("EL PALACIO",0,13.64,1.65,1.79,gold,CAT.LED);
        k.sign("DE HIERRO",0,10.93,1.65,1.76,gold,CAT.LED);
        for (const s of sides) {
          k.box(0,12.31+s*3.06,1.59,17.66,.14,.19,gold,CAT.LED);
          k.pipe([[0,15.69,1.26],[s*2.11,17.65,1.26],[0,19.61,1.26]],.14,.14,8,gold,CAT.LED);
          k.box(s*8.69,13.36,1.04,.32,13.39,.63,gold,CAT.GOLD);
          k.box(s*6.85,2.81,3.45,.25,5.06,.25,brass,CAT.GOLD);
        }
        k.box(0,5.59,2.26,16.07,.61,4.52,brass,CAT.GOLD);
        for (let j = 0; j < 4; j++) k.box(0,5.27,1.23+j,15.82,.08,.14,gold,CAT.LED);
      }
    });
  }
  // A low, hipped glass lantern stays visible from above.
  k.box(0,22.48,0,32,.96,17,bronze,CAT.METAL);
  for (const s of sides) {
    k.face(0x83a6a2,DIAMOND,[-16*s,22.96,8.5*s],[16*s,22.96,8.5*s],[10*s,26,0],[-10*s,26,0]);
    k.face(0x4b737a,DIAMOND,[16*s,22.96,8.5*s],[16*s,22.96,-8.5*s],[10*s,26,0]);
    for (let j = -8; j <= 8; j++) k.pipe([[2*j,23,8.5*s],[1.25*j,26,0]],.096,.096,6,brass,CAT.GOLD);
  }
  k.box(0,26,0,20.4,.27,.29,brass,CAT.GOLD);
  return k.finish(T,"El Palacio de los Palacios");
}

function aquarium(T: Three) {
  const k = new Site(), cyan = 0x45eeff, blue = 0x064572;
  const segments = 80;
  // All ribbons sample the same periodic wave. The outer lip flares out
  // over the glass drum and folds back toward a circular roof light.
  function section(i: number) {
    const a = 2*PI*i/segments, x = sin(a), z = cos(a);
    const crest = 7.28 + 1.52*sin(2*a+.65) + .67*cos(3*a);
    const at = (r: number, y: number): Point => [14*x*r,y,18*z*r];
    const rim: Point = [5*x,7.96,5*z];
    return [
      at(1,.29),at(1,2.9),at(1,crest*.34+1.97),at(1,crest*.34+2.14),
      at(1,crest-.92),at(1.11,crest-.92),at(1.11,crest-.72),at(1.11,crest-.27),
      at(1.11,crest-.1),at(1.11,crest+.14),at(.82,crest*.73+2.37),
      at(.58,crest*.39+4.98),rim,[5*x,8.24,5*z] as Point,
    ];
  }
  const rings = Array.from({length:segments},(_,i) => section(i));
  k.lathe(0,0,[[21.92,0],[21.92,.29],[0,.29]],64,0x899eae,STONE);
  const bands = [
    [blue,OCEAN],[0x12649a,OCEAN],[cyan,CAT.LED],[0x084877,OCEAN],
    [silver,CAT.METAL],[cyan,CAT.LED],[silver,CAT.METAL],[cyan,CAT.LED],
    [silver,CAT.METAL],[0xb0c8d9,CAT.METAL],[silver,CAT.METAL],[0x96b8c9,CAT.METAL],[cyan,CAT.LED],
  ];
  for (let i = 0; i < segments; i++) {
    const a = rings[i], b = rings[(i+1)%segments];
    for (const [j,[color,kind]] of bands.entries()) {
      k.face(color,kind,a[j],b[j],b[j+1],a[j+1]);
    }
    k.face(i%2 ? 0x2776a0 : 0x358fac,OCEAN,a[13],b[13],[0,9.28,0]);
    if (i%2 === 0) {
      k.pipe([a[0],a[4]],.067,.067,6,silver,CAT.METAL);
      k.pipe(a.slice(9,13),.054,.054,5,silver,CAT.METAL);
    }
    if (i%5 === 0) k.pipe([a[13],[0,9.31,0]],.055,.055,5,silver,CAT.METAL);
  }
  // Fish silhouettes and a trail of bubbles on each side of the entrance.
  for (const s of sides) {
    for (let j = 0; j < 7; j++) {
      const angle = s*(.61+.24*j), x = 14*sin(angle), z = 18*cos(angle);
      const y = 1.48+.69*sin(j*1.82), size = .58+.23*cos(j*2.6);
      k.facade(x,z,Math.atan2(x/196,z/324),() => {
        const nose: Point = [-size,y,.16], tail: Point = [size*.58,y,.16];
        k.face(0x79ddec,PAINT,nose,[0,y-size*.48,.23],tail,[0,y+size*.48,.23]);
        k.face(cyan,CAT.LED,tail,[size*1.12,y-size*.4,.15],[size*1.12,y+size*.4,.15]);
        for (let p = 0; p < 3; p++) k.disc(-size-.11*p,y+.36+p*.36,.19,.11-.024*p,9,cyan,PAINT);
      });
    }
  }
  k.box(0,2.07,17.85,9.2,3.57,1.25,0x12334d,OCEAN);
  for (let j = -4; j <= 4; j++) k.box(j*1.12,2.04,18.52,.09,3.54,.12,silver,CAT.METAL);
  k.box(0,3.76,18.7,11.62,.28,3.95,silver,CAT.METAL);
  k.box(0,3.61,20.61,11.52,.11,.13,cyan,CAT.LED);
  k.box(0,4.54,19.88,11.46,1.4,.56,0x102d4e,OCEAN);
  k.sign("ACUARIO INBURSA",0,4.54,20.21,.81,cyan,CAT.LED);
  for (const s of sides) k.lathe(s*5,19.88,[[.13,.29],[.13,3.68]],10,silver,CAT.METAL);
  return k.finish(T,"Acuario Inbursa");
}

// The loader owns projection and elevation. Replacement keys preserve the
// collision fields and distant models already associated with these sites.
export const landmarks = [
  { id: "scjn_pino_suarez", replaces: "suprema_corte_justicia", name: "Suprema Corte de Justicia de la Nación",
    district: "Centro Histórico", lat: 19.4313, lon: -99.1322, heading: -PI/2-.12, radius: 64, build: court },
  { id: "map_revillagigedo", replaces: "museo_arte_popular", name: "Museo de Arte Popular",
    district: "Centro Histórico", lat: 19.4335, lon: -99.1463, radius: 27, build: popular },
  { id: "palacio_de_hierro_polanco", footprint: [72, 52], name: "El Palacio de los Palacios (Palacio de Hierro Polanco)",
    district: "Polanco", lat: 19.4317, lon: -99.1912, heading: .18, radius: 46, build: palacio },
  { id: "acuario_inbursa", replaces: "acuario_inbursa_polanco", name: "Acuario Inbursa",
    district: "Polanco", lat: 19.4401, lon: -99.2054, heading: PI-.58, radius: 23, build: aquarium },
] satisfies V2LandmarkSpec[];

export default landmarks;
