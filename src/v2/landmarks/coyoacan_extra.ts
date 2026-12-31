import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
const { sin, cos, PI } = Math;
const GLASS = 1, LAMP = 2, SKYLIGHT = 3, STUCCO = 4, STONE = 5, BRICK = 6, LAVA = 7, COURT = 8;
const iron = 0x2c2827, honey = 0xffd18a, cream = 0xefd6a5, ash = 0x59504d;

// Flat facets share the packed colour, surface and index buffers of Kit.
class Building extends Kit {
  face(color: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const u = b[0]-a[0], v = b[1]-a[1], w = b[2]-a[2];
    const p = c[0]-a[0], q = c[1]-a[1], r = c[2]-a[2];
    const nx = v*r-w*q, ny = w*p-u*r, nz = u*q-v*p;
    const scale = 127 / Math.hypot(nx, ny, nz), i = this.pos.length / 3;
    for (const point of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...point);
      this.nor.push(nx*scale, ny*scale, nz*scale);
      this.tone.push(color >> 16, (color >> 8) & 255, color & 255, surface);
    }
    this.idx.push(i,i+1,i+2);
    if (d) this.idx.push(i,i+2,i+3);
  }

  // Open barrel vault between solid jambs. Rotate a quarter turn for side bays.
  arch(x: number, y: number, z: number, span: number, rise: number, pier: number,
       depth: number, color: number, surface = 0, side: false | "side" | "shared" = false) {
    const radius = span / 2, top = rise + radius + pier;
    const at = (u: number, h: number, v: number): Point =>
      side ? [x+v, y+h, z-u] : [x+u, y+h, z+v];
    // The two belfry side vaults share the front and rear corner piers.
    if (side !== "shared") for (const s of [-1,1]) {
      this.box(...at(s*(radius+pier/2), top/2, 0), pier, top, depth, color, surface, side ? PI/2 : 0);
    }
    const n = span > 5 ? 20 : 10;
    const arc = (i: number, s: number, cap = false) =>
      at(-radius*cos(PI*i/n), cap ? top : rise+radius*sin(PI*i/n), s*depth/2);
    for (let i = 0; i < n; i++) {
      const j = i+1;
      this.face(color,surface,arc(i,1),arc(j,1),arc(j,1,true),arc(i,1,true));
      this.face(color,surface,arc(j,-1),arc(i,-1),arc(i,-1,true),arc(j,-1,true));
      this.face(color,surface,arc(i,-1),arc(j,-1),arc(j,1),arc(i,1));
    }
    this.face(color,surface,arc(0,1,true),arc(n,1,true),arc(n,-1,true),arc(0,-1,true));
  }

  // Rectangular sloping courses, also used for the glazed roof lanterns.
  batter(x: number, y: number, z: number, width: number, height: number, depth: number,
         inset: number, color: number, surface: number) {
    const corner = (sx: number, sz: number, t: number): Point =>
      [x+sx*(width/2-t*inset), y+t*height, z+sz*(depth/2-t*inset)];
    for (const s of [-1,1]) {
      this.face(color,surface,corner(-s,s,0),corner(s,s,0),corner(s,s,1),corner(-s,s,1));
      this.face(color,surface,corner(s,s,0),corner(s,-s,0),corner(s,-s,1),corner(s,s,1));
    }
    this.face(color,surface,corner(-1,1,1),corner(1,1,1),corner(1,-1,1),corner(-1,-1,1));
  }
}

function finish(THREE: Three, name: string, k: Building) {
  const material = dress(new THREE.MeshStandardMaterial(), "coyoacan-extra", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLocal = position; vFace = normal;
        vPaint = tone.rgb * tone.rgb;
        vSurface = floor(tone.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;
      float stoneSeed(vec2 cell) {
        vec3 p = fract(cell.xyx * vec3(.1031,.1137,.1379));
        p += dot(p,p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float finishRough = .88;
        float h = max(0., vLocal.y);
        if (vSurface == ${GLASS}. || vSurface == ${SKYLIGHT}.) {
          finishRough = .18;
          glow = vec3(1.,.49,.14) * (vSurface == ${SKYLIGHT}. ? 2.6 : .54);
        } else if (vSurface == ${LAMP}.) {
          glow = paint * 4.;
        } else if (vSurface == ${STUCCO}.) {
          glow = paint * (.18 + .62 * exp(-.15*h));
        } else if (vSurface == ${COURT}.) {
          vec2 cloister = abs(vLocal.xz - vec2(11.,-3.)) - vec2(7.9);
          vec2 atrium = abs(vLocal.xz - vec2(-17.,18.)) - vec2(4.,0.);
          float d2 = min(dot(cloister,cloister),dot(atrium,atrium));
          glow = paint * vec3(1.,.56,.22) * exp(-.19*d2);
        } else if (vSurface >= ${STONE}. && abs(vFace.y) < .8) {
          // Stagger the joints per course and fade the pattern at street distance.
          float along = abs(vFace.x) > .5 ? vLocal.z : vLocal.x;
          vec2 grid = vec2(along,h) / (vSurface == ${BRICK}. ? vec2(.39,.16) : vec2(1.05,.49));
          vec2 fw = max(fwidth(grid),vec2(.001));
          grid.x += vSurface == ${BRICK}. ? .5*mod(floor(grid.y),2.) : stoneSeed(vec2(floor(grid.y),1.));
          vec2 edge = abs(fract(grid)-.5);
          vec2 joint = smoothstep(vec2(.46,.43)-fw*.5,vec2(.46,.43)+fw*.5,edge);
          float block = .72 + .56 * stoneSeed(floor(grid));
          float detail = 1. - smoothstep(.3,1.,max(fw.x,fw.y));
          paint *= mix(1., mix(block,.48,max(joint.x,joint.y)),detail);
          if (vSurface == ${LAVA}.) {
            // Warm grazing light at the same six metre spacing as the ground spots.
            float dx = abs(mod(along+3.,6.)-3.);
            float beam = dx / (.48+.19*h);
            glow = paint * vec3(1.,.51,.17) * (1.25 + 22.*exp(-beam*beam-.115*h));
          }
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = finishRough;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
  const group = new THREE.Group(), mesh = new THREE.Mesh(k.geometry(), material);
  group.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

function agave(k: Building, x: number, y: number, z: number, size: number) {
  for (let i = 0; i < 13; i++) {
    const a = 2.4*i, reach = size*(1-i*.064);
    k.pipe([[x,y,z],[x+.37*reach*sin(a),y+.36*size,z+.37*reach*cos(a)],
      [x+reach*sin(a),y+1.55*size-reach,z+reach*cos(a)]],
      size*.17,.008,4,[0x3c7360,0x779d78,0x528477][i%3]);
  }
}

function cenart(THREE: Three) {
  const k = new Building(), clay = 0xd55632, pink = 0xe31670, yellow = 0xffb617;
  const plum = 0x692340, pane = 0x295267;
  k.box(0,.1,0,92,.2,60,0xd7ad87);

  // A transparent foyer under a long red studio block. Each light well has
  // a dark curb, four sloping panes and raised glazing bars.
  k.box(3,3.2,-15,62,6,21,pane,GLASS);
  k.box(3,9,-16,66,6,23,clay,STUCCO);
  for (let x = -27; x <= 33; x += 3) {
    k.box(x,3.1,-4.38,.16,5.8,.3,plum);
    k.box(x,8.9,-27.58,1.05,2.8,.24,pane,GLASS);
  }
  for (let x = -21; x <= 27; x += 8) {
    k.box(x,12.23,-16,6.8,.46,15,plum);
    k.batter(x,12.46,-16,6.3,2.5,14.5,2.8,0x8cc5c6,SKYLIGHT);
    for (const s of [-1,1]) for (let z = -20; z <= -12; z += 4) {
      k.pipe([[x+s*3.18,12.47,z],[x+s*.36,15,z]],.085,.085,5,iron);
    }
  }

  // Tall ochre screen with deep square apertures and a recessed blue spine.
  k.box(-34,17,-10,13,34,13,yellow,STUCCO);
  k.box(-34,20,-3.41,11.8,26,.25,pane,GLASS);
  for (let i = 0; i <= 4; i++) k.box(-40+3*i,20,-2.25,1.15,28,2.6,yellow,STUCCO);
  for (let i = 0; i <= 9; i++) k.box(-34,6.5+3*i,-2.24,13,1.12,2.65,yellow,STUCCO);
  k.box(-34,3.1,-2.3,13,5.8,2.4,yellow,STUCCO);
  for (const s of [-1,1]) k.box(-34+s*5.6,36,-10,1.8,4,13,yellow,STUCCO);
  k.box(-34,39,-10,13,2,13,yellow,STUCCO);
  k.box(-34,34.05,-10,9.4,.1,11,0x72b1b8,SKYLIGHT);

  // A circular cut through the high magenta wall, framed by a square.
  const ring = (i: number, front: number, outer: boolean): Point => {
    const a = PI*i/16, r = outer ? 9/Math.max(Math.abs(sin(a)),Math.abs(cos(a))) : 5.9;
    return [26+r*cos(a),17+r*sin(a),8+front*1.7];
  };
  k.box(26,4.1,8,18,7.8,3.4,pink,STUCCO);
  for (let i = 0; i < 32; i++) {
    const j = i+1;
    for (const s of [-1,1]) {
      const a = s > 0 ? i : j, b = s > 0 ? j : i;
      k.face(pink,STUCCO,ring(a,s,false),ring(a,s,true),ring(b,s,true),ring(b,s,false));
    }
    k.face(plum,STUCCO,ring(i,1,false),ring(j,1,false),ring(j,-1,false),ring(i,-1,false));
    k.face(pink,STUCCO,ring(i,-1,true),ring(j,-1,true),ring(j,1,true),ring(i,1,true));
  }
  k.lathe(36,-5,[[7,.2],[7,19],[0,19]],32,clay,STUCCO);
  k.lathe(36,-5,[[6.3,19],[5,20.7],[0,20.7]],32,0x82c6bf,SKYLIGHT);

  // Staggered archways across the forecourt and a ribbon of reflecting water.
  k.arch(-12,.2,6,17,7.5,3.5,4.8,pink,STUCCO);
  k.arch(-17,.2,15,13,4.2,2.5,3.6,clay,STUCCO);
  for (let i = 0; i < 5; i++) k.arch(-4+6*i,.2,19,4,3,1,2.2,yellow,STUCCO);
  k.box(8,.34,25,48,.28,6,plum);
  k.box(8,.49,25,47.3,.07,5.4,0x308e9b);
  for (let i = 0; i < 6; i++) {
    const z = 2+4.6*i;
    k.box(40,.55,z,3,.7,3,pink,STUCCO);
    k.lathe(40,z,[[.26,.9],[.21,2.3]],6,0x644433);
    k.lathe(40,z,[[0,1.8],[1.2,2.6],[.94,6],[0,9+i%3]],9,0x346341);
  }
  return finish(THREE,"CENART · Centro Nacional de las Artes",k);
}

function lantern(k: Building, x: number, y: number, z: number) {
  k.lathe(x,z,[[.21,y],[.14,y+.36],[.065,y+.45],[.065,y+2.34],[.3,y+2.44]],6,iron);
  k.lathe(x,z,[[.2,y+2.44],[.32,y+3.03]],6,honey,LAMP);
  k.lathe(x,z,[[.39,y+3.03],[.39,y+3.12],[.07,y+3.35],[0,y+3.43]],6,iron);
}

function churubusco(THREE: Three) {
  const k = new Building(), rock = 0x76625a, lime = 0xe2bf8c, tile = 0x9c4734, bronze = 0xad7635;
  k.box(0,.1,0,70,.2,54,0xbc9e7e,COURT);
  // The nave, its buttresses and the carved entrance facing the atrium.
  k.box(-17,6.1,-4,14,11.8,34,rock,STONE);
  k.box(-17,12,-4,14.7,.54,34.5,lime);
  for (const s of [-1,1]) for (let z = -19; z <= 11; z += 6) {
    k.batter(-17+s*7,.2,z,3,10,1.9,.55,ash,STONE);
    if (z > -19) k.box(-17+s*7.04,8.3,z-2.8,.17,2.8,1.35,0x584236,GLASS);
  }
  k.box(-17,6.3,13.26,9.8,12.2,.56,lime);
  k.box(-17,3.6,13.6,4.7,6.8,.25,0x542d24);
  k.arch(-17,.2,13.86,4.4,3.8,.85,.63,0xb18259);
  k.box(-17,3.1,13.77,.12,5.8,.12,iron);
  for (const s of [-1,1]) {
    for (const dx of [3.3,4.24]) {
      const x = -17+s*dx;
      k.lathe(x,13.85,[[.49,.2],[.49,1.2],[.34,1.45],[.29,6.25],[.5,6.65],[.5,6.92]],8,cream);
      k.lathe(x,13.85,[[.34,7.33],[.24,10.85],[.39,11.2],[0,11.2]],8,cream);
    }
  }
  k.box(-17,7.22,13.91,9.5,.44,1.05,cream);
  for (const [r,color] of [[1.68,0xae845d],[1.41,cream],[1.16,0x44352c]]) {
    k.disc(-17,9.6,14.24-r*.12,r,20,color,r < 1.2 ? GLASS : 0);
  }
  k.box(-17,9.6,14.2,.13,2.4,.15,iron);
  k.box(-17,9.6,14.2,2.4,.13,.15,iron);
  for (let i = 0; i < 4; i++) k.box(-17,12.52+i*.49,13.24,10.5-i*2,.5,1.25,cream);
  const cross = (x: number, y: number, z: number) => {
    k.box(x,y+1.15,z,.18,2.3,.18,iron);
    k.box(x,y+1.6,z,1.46,.18,.18,iron);
  };
  cross(-17,14.2,13.2);

  // Octagonal drum and a glazed blue, gold and ivory tile pattern between ribs.
  k.lathe(-17,-10,[[6.9,12],[6.9,15.3],[7.18,15.6],[7.18,16],[0,16]],8,lime,0,PI/8);
  const dome = (i: number, j: number): Point => {
    const a = PI*i/16, b = 1.45*j/9, r = 6.46*cos(b);
    return [-17+r*sin(a),16+6.1*sin(b),-10+r*cos(a)];
  };
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 9; j++) {
      const color = [0x27607a,0xf4bc47,0x318790,cream][(i+j)%4];
      k.face(color,0,dome(i,j),dome(i+1,j),dome(i+1,j+1),dome(i,j+1));
    }
    if (i%4 === 0) {
      const a = PI*i/16;
      k.pipe(Array.from({length:10},(_,j) => dome(i,j)),.17,.1,5,cream);
      k.box(-17+6.4*sin(a),13.94,-10+6.4*cos(a),1.55,2.3,.22,0x584236,GLASS,a);
    }
  }
  k.lathe(-17,-10,[[1,21.86],[1,22.35],[.73,22.4],[.73,23.6],[.94,23.7],[0,25]],8,lime);
  cross(-17,24.8,-10);

  // Two open belfry stages with suspended bronze bells, pinnacles and cupola.
  k.box(-28,6.5,9,7.6,12.6,7.6,rock,STONE);
  for (let i = 0; i < 2; i++) {
    const y = 12.8+6*i, w = 7.6-i*1.4, span = w-3.2;
    k.box(-28,y,9,w+.85,.6,w+.85,cream);
    for (const s of [-1,1]) {
      const d = s*(w/2-.8);
      k.arch(-28,y+.3,9+d,span,1.7+.7*i,1.6,1.6,lime);
      k.arch(-28+d,y+.3,9,span,1.7+.7*i,1.6,1.6,lime,0,"shared");
      for (const t of [-1,1]) {
        const x = -28+s*(w/2-.15), z = 9+t*(w/2-.15);
        k.lathe(x,z,[[.48,y+.25],[.28,y+1],[.27,y+4.8],[.52,y+5.45],[.52,y+5.8]],8,cream);
      }
    }
    k.box(-28,y+5.95,9,w+.32,.46,w+.32,cream);
    k.box(-28,y+4.72,9,.36,.36,w,iron);
    k.lathe(-28,9,[[1.5,y+1.35],[1.54,y+1.58],[1.08,y+2.18],[.92,y+3.32],
      [.6,y+3.72],[.16,y+3.78],[.16,y+4.72]],16,bronze);
    k.ball(-28,y+1.29,9,.31,8,4,iron);
  }
  k.lathe(-28,9,[[3.1,25],[3.04,26],[2.62,27.4],[1.4,28.7],[.6,29],[0,30]],16,tile);
  cross(-28,29.8,9);

  // Four covered cloister walks around a planted court with a tiered fountain.
  for (const s of [-1,1]) {
    k.box(11+s*16,4.17,-3,8,7.94,40,rock,STONE);
    k.box(11,4.17,-3+s*16,24,7.94,8,rock,STONE);
    k.box(11+s*15,8.25,-3,10.5,.42,40.4,tile);
    k.box(11,8.25,-3+s*15,19.5,.42,10.5,tile);
    for (let i = 0; i < 4; i++) {
      const d = 5*i-7.5;
      k.arch(11+d,.2,-3+s*10,4,3,.5,.9,lime);
      k.arch(11+s*10,.2,-3+d,4,3,.5,.9,lime,0,"side");
      k.box(11+d,6.9,-3+s*10,5,2.4,.9,lime);
      k.box(11+s*10,6.9,-3+d,.9,2.4,5,lime);
      k.box(11+d,6.88,-3+s*9.54,1.4,1.76,.12,iron,GLASS);
      k.box(11+s*9.54,6.88,-3+d,.12,1.76,1.4,iron,GLASS);
      k.box(11+d,5.1,-3+s*20,1.9,3,.25,cream);
      k.box(11+d,5.1,-3+s*20.15,1.44,2.5,.16,iron,GLASS);
    }
    for (const t of [-1,1]) {
      k.box(11+5*s,.28,-3+5*t,5.8,.16,5.8,0x648140,COURT);
      lantern(k,11+s*7.9,.2,-3+t*7.9);
    }
  }
  k.lathe(11,-3,[[3,.2],[3,.9],[2.65,1],[2.65,.8],[0,.8]],12,lime);
  k.lathe(11,-3,[[2.64,.83],[0,.83]],12,0x408189);
  k.lathe(11,-3,[[.65,.82],[.31,1.78],[1.44,2.13],[1.44,2.36],[.23,2.36],[.14,3.36],[0,3.6]],12,cream);

  for (const s of [-1,1]) {
    k.box(s*33,1.96,0,1.4,3.52,51,ash,STONE);
    k.box(s*33,3.8,0,1.7,.29,51,lime);
    lantern(k,-17+4*s,.2,18);
  }
  k.box(0,1.96,-25,65,3.52,1.4,ash,STONE);
  for (const [x,w] of [[-27,11],[-1,23],[24,17]]) {
    k.box(x,1.96,25,w,3.52,1.4,ash,STONE);
    k.box(x,3.8,25,w,.29,1.74,lime);
    for (let i = 1; i < w; i += 3) k.box(x-w/2+i,4.24,25,1.26,.7,1.36,ash,STONE);
  }
  k.arch(-17,.2,25,6,3,1.5,2,lime);
  k.arch(13,.2,25,3,2.6,1,2,lime);
  return finish(THREE,"Ex Convento de Churubusco · Museo de las Intervenciones",k);
}

function trotsky(THREE: Three) {
  const k = new Building(), red = 0xa72129, ochre = 0xe29b39, brick = 0xb95a39;
  k.box(0,.1,0,38,.2,30,0xbba183);
  // The garden paths meet at the entrance to the study.
  k.box(2,.22,3,28,.08,18,0x678249);
  k.box(-4,.28,4,2.4,.08,20,0xe4c99b);
  k.box(2,.28,0,28,.08,2,0xe4c99b);
  k.box(5,.29,5,5.6,.1,10,0xdac19d);

  // High masonry enclosure with a red stucco band and a stone footing.
  function wall(x: number, z: number, length: number, side = false) {
    const turn = side ? PI/2 : 0;
    k.box(x,1.52,z,length,2.64,1.14,ash,STONE,turn);
    k.box(x,3.96,z,length,2.24,1.05,red,STUCCO,turn);
    k.box(x,5.18,z,length,.26,1.25,ochre,0,turn);
    for (let i = 2; i < length; i += 4) {
      const d = i-length/2;
      k.box(x+(side ? 0 : d),2.64,z+(side ? d : 0),.76,4.96,1.42,0x764639,BRICK,turn);
    }
  }
  wall(-12.5,14,11);
  wall(8.5,14,19);
  wall(0,-14,36);
  for (const s of [-1,1]) wall(s*18,0,29,true);
  k.arch(-4,.2,14,4,2.5,1,1.5,ochre,STUCCO);
  k.box(-4,2.52,13.9,4.12,4.6,.35,0x363531);
  for (let i = -4; i <= 4; i++) k.box(-4+i*.43,2.04,14.13,.085,3.64,.1,iron);
  k.disc(-4,3.45,14.1,1.05,18,0x92724d,GLASS);
  k.box(-4,6,14,6.6,.62,1.88,red,STUCCO);
  for (const s of [-1,1]) lantern(k,-4+3.57*s,.2,15.22);

  // Brick guard post with a projecting lookout and a continuous dark firing slit.
  k.batter(15.6,.2,11.6,5.8,5.4,5.8,.48,brick,BRICK);
  k.box(15.6,5.76,11.6,5.94,.38,5.94,ash);
  k.box(15.6,6.57,11.6,5.6,1.24,5.6,brick,BRICK);
  k.box(15.6,7.51,11.6,4.95,.64,4.95,0x191c1e);
  for (const s of [-1,1]) for (const t of [-1,1]) {
    k.box(15.6+s*2.28,7.51,11.6+t*2.28,1.04,.64,1.04,brick,BRICK);
  }
  k.box(15.6,8.38,11.6,5.6,1.1,5.6,brick,BRICK);
  k.box(15.6,9.04,11.6,6.1,.28,6.1,0x937659);
  k.box(15.6,9.34,11.6,5.5,.32,5.5,brick,BRICK);

  // Courtyard house, barred amber windows and a covered ochre veranda.
  k.box(3,3.29,-9.15,28,6.18,8.2,red,STUCCO);
  k.box(3,6.58,-9.15,28.45,.42,8.68,ochre);
  k.box(-14.2,2.84,-3,6.2,5.28,20,ochre,STUCCO);
  k.box(-14.2,5.68,-3,6.6,.4,20.5,red,STUCCO);
  for (let i = 0; i < 7; i++) {
    const x = -9+4*i;
    k.box(x,2.72,-5,2.46,3.6,.31,ochre);
    k.box(x,2.72,-4.81,1.96,3.13,.19,0x584639,GLASS);
    for (const s of [-1,0,1]) k.box(x+.46*s,2.72,-4.67,.07,3.2,.1,iron);
    k.box(x,2.64,-4.66,2,.1,.12,iron);
    k.box(x,2.49,-2.1,.26,4.58,.26,0x614134);
  }
  k.box(-4,2.37,-4.52,2.57,4.18,.32,0x483228);
  k.box(3,4.92,-3.46,27.8,.28,3.74,0x93372c,0,0,.11);
  for (let z = -10; z <= 6; z += 4) {
    k.box(-11.05,2.84,z,.22,3.32,2.4,red);
    k.box(-10.89,2.84,z,.16,2.84,1.9,iron,GLASS);
  }

  // The low memorial stele and its folded red flag rise out of the garden.
  k.box(5,.56,5,4,.44,3.6,ash,STONE);
  k.box(5,.97,5,3,.38,2.6,0x928d81);
  k.box(5,2.37,5,2.22,2.42,1.05,0xbab2a4);
  k.box(5,2.53,5.55,1.48,.87,.08,0x51443b);
  k.pipe([[5,3.55,5],[5,8,5]],.055,.045,6,iron);
  for (let i = 0; i < 6; i++) {
    const flag = (j: number, h: number): Point => [5+j*.48,6.26+h+.14*sin(j*1.6),5+.28*sin(j*1.3)];
    k.face(0xe3262a,STUCCO,flag(i,0),flag(i+1,0),flag(i+1,1.6),flag(i,1.6));
    k.face(0xca1b22,STUCCO,flag(i,1.6),flag(i+1,1.6),flag(i+1,0),flag(i,0));
  }
  for (const [x,z] of [[-8,4],[-8,10],[.4,9],[11,4],[10,10]]) {
    agave(k,x,.27,z,1.42);
    const h = 3.6+sin(x)*1.25;
    for (const s of [-1,0,1]) {
      const y = .27+h*(s === 0 ? 1.3 : .83);
      if (s === 0) k.pipe([[x,.27,z],[x,y,z]],.32,.19,7,0x366947);
      else k.pipe([[x,.96,z],[x+s*.86,1.42,z],[x+s*.86,y,z]],.22,.19,7,0x366947);
      k.ball(x+s*.86,y,z,.19,7,3,0x568456);
    }
  }
  return finish(THREE,"Museo Casa de León Trotsky",k);
}

function anahuacalli(THREE: Three) {
  const k = new Building(), basalt = 0x423d3b, cornice = 0x56504a, shadow = 0x252325;
  const onyx = 0xc08a40;
  k.box(0,.1,0,52,.2,48,0x736960,STONE);
  // Broad battered wings flank a narrower, taller central sanctuary.
  k.batter(0,.2,-2,45,2.4,30,1.1,basalt,LAVA);
  k.box(0,2.77,-2,43.6,.34,28.6,cornice,LAVA);
  for (const s of [-1,1]) {
    const x = s*15;
    k.batter(x,2.94,-2,12.5,7.8,27,1.5,basalt,LAVA);
    k.box(x,11.04,-2,10.6,.6,25,shadow,LAVA);
    k.box(x,11.66,-2,11.35,.64,25.7,cornice,LAVA);
    k.batter(x,11.98,-2,10.6,3.1,25,.78,basalt,LAVA);
    k.box(x,15.3,-2,9.94,.44,24.35,cornice,LAVA);
    // Inset translucent stone strips under projecting eyebrow lintels.
    for (let j = -2; j <= 2; j++) {
      const z = -2+4.45*j;
      k.box(s*19.92,13.46,z,.88,2.44,3.4,shadow);
      k.box(s*20.4,13.46,z,.12,1.89,2.88,onyx,GLASS);
      k.box(s*20.48,13.46,z,.14,2.04,.21,iron);
      k.box(s*20.24,14.76,z,1.35,.28,3.72,cornice,LAVA);
    }
    for (const t of [-1,1]) {
      k.box(x,13.44,-2+t*12.08,6.7,2.28,1,shadow);
      for (let i = -2; i <= 2; i++) {
        k.box(x+i*1.24,13.44,-2+t*12.62,.89,1.8,.12,onyx,GLASS);
      }
    }
  }

  // The stair dies into a deep portal. Two sloping jambs continue past the
  // roof of the wings as independent piers carrying the upper frieze.
  k.batter(0,2.94,-3.5,21.8,13,25,2,basalt,LAVA);
  k.box(0,6.5,9,8.3,7.12,2.35,shadow);
  k.box(0,6,10.2,5.8,6.12,.15,0x412919,GLASS);
  for (let i = -3; i <= 3; i++) k.box(i*.8,6,10.32,.19,6.12,.18,iron);
  for (const s of [-1,1]) {
    k.batter(s*7,.2,12.7,8.5,2.74,5,.33,basalt,LAVA);
    k.batter(s*7,2.94,10,7.8,12.96,8.8,1.5,basalt,LAVA);
    k.box(s*3.22,6.86,11.45,.68,7.84,3.86,cornice,LAVA);
    k.box(s*3.84,7.62,13.03,.54,9.36,1.42,basalt,LAVA);
  }
  k.box(0,10.5,11.6,8.6,1.42,4.8,cornice,LAVA);
  k.box(0,13.54,10.43,10.1,4.68,4.82,basalt,LAVA);
  for (let i = -3; i <= 3; i++) k.box(i*1.13,13.48,12.89,.6,3.16,.16,onyx,SKYLIGHT);
  const step = (2.94-.2)/12;
  for (let i = 0; i < 12; i++) {
    k.box(0,.2+(i+.5)*step,15.65-i*.29,6.18,step,11.14-i*.58,i%2 ? cornice : basalt,STONE);
  }

  // Overhanging cornices, stepped stone reliefs and a recessed roof terrace.
  k.box(0,16.18,-.4,20.62,.6,28.6,shadow,LAVA);
  k.box(0,16.8,-.4,21.36,.64,29.2,cornice,LAVA);
  k.batter(0,17.12,-.4,19.96,4.54,27.8,.91,basalt,LAVA);
  k.box(0,21.91,-.4,19.27,.5,26.62,cornice,LAVA);
  k.box(0,22.31,-.4,17.96,.3,25.75,shadow);
  for (const s of [-1,1]) {
    for (let i = -2; i <= 2; i++) {
      const x = 3.4*i;
      for (let j = 0; j < 3; j++) {
        k.box(x,18.18+j*.92,-.4+s*(13.85-.19*j),3-j*.9,.93,.74,cornice,LAVA);
      }
      k.box(x,18.36,-.4+s*14.25,1.05,1.42,.12,shadow);
    }
    k.box(s*8.8,22.78,-.4,.72,1.22,25.65,basalt,LAVA);
    k.box(0,22.78,-.4+s*12.46,17,1.22,.73,basalt,LAVA);
    for (let i = -2; i <= 2; i++) {
      k.box(s*9.72,19.42,-.4+i*4.82,1.16,3.04,1.96,cornice,LAVA);
    }
  }
  k.batter(0,22.46,-2,10.6,1.4,12,1.3,0x976a38,GLASS);
  for (const s of [-1,1]) {
    for (let i = -3; i <= 3; i++) {
      if (i || s < 0) {
        const z = s > 0 ? (Math.abs(i) === 1 ? 15.5 : 14.6) : -18;
        k.box(6*i,.32,z,1.26,.24,.76,iron);
        k.box(6*i,.46,z,1,.08,.52,honey,LAMP);
      }
    }
    for (let i = -2; i <= 1; i++) {
      k.box(s*23.6,.32,i*6,.76,.24,1.26,iron);
      k.box(s*23.6,.46,i*6,.52,.08,1,honey,LAMP);
    }
    for (let i = 0; i < 4; i++) agave(k,s*(9+i*4.4),.2,19+sin(i),1.5);
  }
  return finish(THREE,"Museo Diego Rivera Anahuacalli",k);
}

export const landmarks = [
  { id: "cenart", name: "CENART · Centro Nacional de las Artes", district: "Churubusco", lat: 19.3563, lon: -99.1422, radius: 56, build: cenart },
  { id: "ex_convento_churubusco", name: "Ex Convento de Churubusco · Museo de las Intervenciones", district: "Churubusco", lat: 19.3554, lon: -99.1489, radius: 45, build: churubusco },
  { id: "museo_casa_trotsky", replaces: "casa_leon_trotsky", name: "Museo Casa de León Trotsky", district: "Coyoacán", lat: 19.3574, lon: -99.1597, radius: 25, build: trotsky },
  { id: "anahuacalli", name: "Museo Diego Rivera Anahuacalli", district: "Coyoacán", lat: 19.3235, lon: -99.1436, radius: 36, build: anahuacalli },
] satisfies V2LandmarkSpec[];

export default landmarks;
