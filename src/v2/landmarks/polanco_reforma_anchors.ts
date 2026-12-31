import { Color, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2LandmarkSpec } from "../types.ts";

type V2LandmarkPack = V2LandmarkSpec[];
type Three = typeof import("three");
type Point = [number, number, number];
type Plan = [number, number][];
const { PI, sin, cos } = Math, tau = 2 * PI;
const sides = [-1, 1];
const METAL = 1, LAMP = 2, GLASS = 3, STONE = 4, BRICK = 5, OFFICE = 6, SILK = 7;
const silver = 0xcad8de, steel = 0x617887, ink = 0x233342, bronze = 0xb48246;
const ivory = 0xf3e5c9, limestone = 0xd9c3a0, amber = 0xffbb65, ice = 0xb6efff;

// Kit batches trim, masonry and glass into the same indexed mesh. Only the
// curtain walls need additional coordinates, in units of panes and storeys.
class Model extends Kit {
  private tint = new Color();
  private panes: [number, number, number, number][] = [];

  face(hex: number, kind: number, a: Point, b: Point, c: Point, d?: Point) {
    const p = new Vector3(...a);
    const n = new Vector3(...b).sub(p).cross(new Vector3(...c).sub(p)).normalize().multiplyScalar(127);
    const rgb = this.tint.setHex(hex).toArray().map(v => Math.round(Math.sqrt(v)*255));
    const i = this.pos.length/3;
    for (const v of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...v);
      this.nor.push(n.x,n.y,n.z);
      this.tone.push(...rgb,kind);
    }
    this.idx.push(i,i+1,i+2);
    if (d) this.idx.push(i,i+2,i+3);
  }

  // Plans wind from left to right across the +Z facade. Unwrap the perimeter
  // continuously so a lit room can turn the corner without a texture seam.
  walls(plan: Plan, low: number, high: number, hex: number, kind: number, floors = 0) {
    let u = 0;
    plan.forEach(([x,z],i) => {
      const [xx,zz] = plan[(i+1)%plan.length];
      if (floors) {
        const end = u + Math.max(1,Math.round(Math.hypot(xx-x,zz-z)/1.65));
        this.panes.push([this.pos.length/3,u,end,floors]);
        u = end;
      }
      this.face(hex,kind,[x,low,z],[xx,low,zz],[xx,high,zz],[x,high,z]);
    });
  }

  roof(plan: Plan, y: number, hex: number) {
    for (let i = 1; i < plan.length-1; i++) {
      this.face(hex,METAL,[plan[0][0],y,plan[0][1]],[plan[i][0],y,plan[i][1]],[plan[i+1][0],y,plan[i+1][1]]);
    }
  }

  build(T: Three, name: string) {
    const geometry = this.geometry();
    const grid = new Uint16Array(2*geometry.attributes.position.count);
    for (const [i,u,end,floors] of this.panes) grid.set([u,0,end,0,end,floors,u,floors],2*i);
    geometry.setAttribute("pane",new T.BufferAttribute(grid,2));
    const material = dress(new T.MeshStandardMaterial(), "polanco-reforma-anchors", s => {
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 tone;
        attribute vec2 pane;
        varying vec3 vPaint, vLocal, vSide;
        varying vec2 vPane;
        flat varying float vFinish;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vPaint = tone.rgb * tone.rgb;
          vFinish = floor(tone.a * 255. + .5);
          vPane = pane;
          vLocal = position;
          vSide = normal;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vPaint, vLocal, vSide;
        varying vec2 vPane;
        flat varying float vFinish;
        float variation(vec2 cell) {
          vec3 p = fract(cell.xyx * vec3(.1031,.1137,.0973));
          p += dot(p,p.yzx + 31.32);
          return fract((p.x+p.y)*p.z);
        }`)
        .replace("#include <color_fragment>", `
          vec3 paint = vPaint, glow = vec3(0.);
          float rough = .78, metal = 0.;
          if (vFinish == ${OFFICE}.) {
            vec2 fw = max(fwidth(vPane),vec2(.001));
            vec2 edge = .5-abs(fract(vPane)-.5);
            vec2 clearPane = smoothstep(vec2(.018,.09),vec2(.018,.09)+fw,edge);
            float distant = smoothstep(.14,.85,max(fw.x,fw.y));
            float glass = mix(clearPane.x*clearPane.y,.77,distant);
            vec2 cell = floor(vPane);
            float seed = variation(cell+19.);
            float lit = step(.61,variation(vec2(floor(cell.x/4.),cell.y)));
            vec3 lamp = mix(vec3(1.,.73,.43),vec3(.53,.79,1.),step(.52,seed));
            glow = glass * lamp * mix(lit*(.3+.55*seed),.21,distant);
            paint = mix(paint*.36,paint*mix(.77+.43*seed,1.,distant),glass);
            metal = .46;
            rough = mix(.45,.15,glass);
          } else if (vFinish == ${METAL}.) {
            rough = .31;
            metal = .56;
            glow = paint*.09;
          } else if (vFinish == ${LAMP}.) {
            glow = paint*3.1;
          } else if (vFinish == ${GLASS}.) {
            rough = .14;
            metal = .39;
            glow = vec3(.51,.29,.13)*(.68+.32*abs(vSide.z));
          } else if (vFinish == ${SILK}.) {
            glow = paint*(.85+.55*pow(abs(cos(vLocal.y*.54)),2.));
          } else if (vFinish == ${STONE}. || vFinish == ${BRICK}.) {
            if (vFinish == ${BRICK}. && abs(vSide.y)<.5) {
              vec2 course = vec2(dot(vLocal.xz,vec2(vSide.z,-vSide.x))/.34,vLocal.y/.115);
              vec2 fw = max(fwidth(course),vec2(.001));
              course.x += .5*mod(floor(course.y),2.);
              vec2 edge = .5-abs(fract(course)-.5);
              vec2 joint = smoothstep(vec2(.019,.045),vec2(.019,.045)+fw,edge);
              vec3 clay = paint*(.79+.38*variation(floor(course)));
              paint = mix(mix(vec3(.49,.35,.26),clay,joint.x*joint.y),paint,smoothstep(.12,.7,fw.y));
            }
            glow = paint*vec3(.95,.58,.29)*(.16+.8*exp(-.11*vLocal.y));
          }
          diffuseColor.rgb = paint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow*uNight;");
    });
    const group = new T.Group(), mesh = new T.Mesh(geometry,material);
    group.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
}

function carso(T: Three) {
  const k = new Model();
  // The separate Teatro Telcel field begins 16 m south of the Carso anchor.
  // Recess both towers on the north terrace, behind the museum forecourt.
  k.box(0,.2,-16,122,.4,52,0xbab9b2);
  k.box(0,5.2,-18,110,9.6,38,0x35596b,GLASS);
  for (const y of [5.4,9.9]) k.box(0,y,-18,112,.6,39.6,silver,METAL);
  for (const s of sides) {
    for (let i = 0; i < 10; i++) {
      const x = s*(20+i*3.8);
      k.box(x,5.3,1.12,.27,9.8,.46,silver,METAL);
      k.box(x,5.3,-37.13,.27,9.8,.46,silver,METAL);
    }
    for (let i = 0; i < 6; i++) {
      const x = s*(21+i*6);
      for (const dir of sides) k.pipe([[x,.4,3.1],[x+dir*2.9,9.85,3.1]],.29,.43,8,silver,METAL);
    }
    for (let j = 0; j < 6; j++) k.box(s*55.12,5.3,-34+j*6,.46,9.8,.27,silver,METAL);
    k.box(s*38,9.86,3,38,.7,6,silver,METAL);
    k.box(s*38,9.7,6.04,38,.18,.14,ice,LAMP);
  }
  // A bowed glass front rises into a barrel vault between the two shafts.
  const vault = (i: number, depth = 0): Point => {
    const t = i/10;
    return [19*t,10.22+9*(1-t*t),6-4*t*t-depth];
  };
  for (let i = -10; i < 10; i++) {
    const a = vault(i), b = vault(i+1), c = vault(i+1,33), d = vault(i,33);
    k.face(0x67949f,GLASS,[a[0],.4,a[2]],[b[0],.4,b[2]],b,a);
    k.face(0x91bdca,METAL,a,b,c,d);
    k.face(steel,METAL,[d[0],10.15,d[2]],d,c,[c[0],10.15,c[2]]);
    k.pipe([a,b],.24,.24,8,ice,LAMP);
  }
  for (let i = -10; i <= 10; i++) {
    const [x,y,z] = vault(i);
    k.box(x,(y+.4)/2,z+.05,.14,y-.4,.3,silver,METAL);
    k.pipe([vault(i),vault(i,33)],.15,.15,6,silver,METAL);
  }
  for (let j = 1; j <= 5; j++) {
    k.pipe(Array.from({length:21},(_,i) => vault(i-10,6*j)),.14,.14,6,steel,METAL);
  }
  for (const y of [5.4,9.8,14.2]) {
    const span = y > 10 ? 7 : 10;
    k.pipe(Array.from({length:2*span+1},(_,j): Point => {
      const [x,,z] = vault(j-span);
      return [x,y,z+.12];
    }),.12,.12,6,silver,METAL);
  }
  for (let j = -4; j <= 4; j++) k.box(j*1.83,5.3,-37.13,.2,9.8,.46,silver,METAL);
  k.box(0,4.75,7,15,.42,4.5,ink,METAL);
  k.box(0,4.69,9.28,15,.16,.12,amber,LAMP);

  for (const s of sides) {
    const x = s*33, z = -18, floors = s < 0 ? 25 : 23;
    const top = 10.2+floors*3.72;
    const oval = (extra: number): Plan => Array.from({length:48},(_,i) => {
      const a = tau*i/48;
      return [x+(21+extra)*sin(a),z+(16.5+extra)*cos(a)];
    });
    k.walls(oval(0),10.2,top,s < 0 ? 0x6794b1 : 0x729eb5,OFFICE,floors);
    k.roof(oval(.45),top+.4,steel);
    for (let j = 0; j <= floors; j++) {
      const y = 10.2+j*3.72, band = j%5 === 0 || j === floors;
      if (!band && j%2) continue;
      k.walls(oval(band ? .45 : .16),y-.15,y+(band ? .4 : .08),band ? silver : 0x9cb8c7,METAL);
      if (band) k.walls(oval(.48),y-.08,y+.09,ice,LAMP);
    }
    for (let i = 0; i < 24; i++) {
      const a = tau*i/24;
      k.box(x+21.05*sin(a),(top+10.2)/2,z+16.55*cos(a),i%6 ? .16 : .5,top-10.2,.46,silver,METAL,a);
    }
    // A silver crescent rises on the outer flank of each penthouse.
    for (let i = 0; i < 48; i++) {
      const tip = (j: number, height: number): Point => {
        const a = tau*j/48;
        return [x+20.7*sin(a),top+.4+height*(3.3+2.1*s*sin(a)),z+16.2*cos(a)];
      };
      k.face(0x527790,METAL,tip(i,0),tip(i+1,0),tip(i+1,1),tip(i,1));
      k.face(steel,METAL,[x,top+3.7,z],tip(i,1),tip(i+1,1));
      k.pipe([tip(i,1),tip(i+1,1)],.2,.2,6,ice,LAMP);
      if (i%2 === 0) k.pipe([tip(i,0),tip(i,1)],.15,.15,6,silver,METAL);
    }
    k.box(x,top+4.6,z,16,3,10,steel,METAL);
    for (let j = 0; j < 4; j++) k.box(x,top+4.45+j*.53,z,16.5,.17,10.5,silver,METAL);
  }
  return k.build(T,"Plaza Carso · Torres Gemelas");
}

function hsbc(T: Three) {
  const k = new Model(), red = 0xed0034, white = 0xfffaf2;
  k.box(0,.19,0,91,.38,35,0xb9b7aa);
  k.box(0,5.2,-2,80,9.6,25,0x285352,GLASS);
  for (const s of sides) {
    for (let j = -9; j <= 9; j++) k.box(j*4.2,5.2,-2+s*12.6,.32,9.6,.45,silver,METAL);
    for (let j = 0; j < 4; j++) k.box(s*40.1,5.2,-11+j*6,.4,9.6,.32,silver,METAL);
    k.box(s*29,5.2,11.1,12,9.6,2.4,limestone,STONE);
    for (const x of [11,19]) k.pipe([[s*x,.38,14],[s*(x+3),9.83,14]],.47,.66,10,silver,METAL);
  }
  k.box(0,10,-.5,84,1,31,steel,METAL);
  k.box(0,5.8,13.3,24,.66,7,ink,METAL);
  k.box(0,5.74,16.85,24,.19,.14,white,LAMP);
  for (let j = -4; j <= 4; j++) k.box(j*2.1,2.97,10.92,.11,5.2,.19,bronze,METAL);

  const plan = (r: number): Plan => [
    [-22,13+r],[22,13+r],[30+r,5],[30+r,-5],[22,-13-r],[-22,-13-r],[-30-r,-5],[-30-r,5],
  ];
  const base = 10.5, top = 119.5;
  k.walls(plan(0),base,top,0x398676,OFFICE,28);
  for (let j = 1; j <= 28; j++) {
    const y = base+(top-base)*j/28;
    k.walls(plan(.19),y-.19,y+.1,0x9ebeb8,METAL);
  }
  for (const s of sides) {
    for (let j = -6; j <= 6; j++) k.box(j*3.2,65,13.16*s,.18,109,.5,steel,METAL);
    for (let j = -2; j <= 2; j++) k.box(30.1*s,65,j*1.9,.44,109,.18,silver,METAL);
  }
  // Cross-braced cut corners, with a steel gusset at every crossing.
  for (const sx of sides) for (const sz of sides) {
    const node = (t: number, row: number): Point => [sx*(22.42+8*t),base+109*row/8,sz*(13.42-8*t)];
    for (const t of [0,1]) k.pipe([node(t,0),node(t,8)],.63,.63,8,silver,METAL);
    for (let j = 0; j < 8; j++) {
      for (const t of [0,1]) k.pipe([node(t,j),node(1-t,j+1)],.46,.46,8,silver,METAL);
      k.pipe([node(0,j),node(1,j)],.27,.27,6,steel,METAL);
      k.box(...node(.5,j+.5),1.44,1.55,1.2,ivory,METAL,sx*sz*PI/4);
    }
  }
  k.walls(plan(.64),top,top+1,silver,METAL);
  k.roof(plan(.64),top+1,ink);
  k.box(0,123,0,43,5,18,0x175149,METAL);
  for (let j = 0; j < 4; j++) k.box(0,121.2+j*1.15,0,43.5,.32,18.5,steel,METAL);

  // Inclined crown on both elevations, with the red and white hexagon set
  // into the dark centre panel and a continuous illuminated upper edge.
  for (const s of sides) {
    const rim = (j: number): Point => [j*2.5,130.2+4.8*sin(j*PI/20),s*(10.4-1.5*(j/10)**2)];
    for (let j = -10; j <= 10; j++) {
      const p = rim(j), foot: Point = [p[0],120.5,s*12];
      k.pipe([foot,p],.48,.21,6,silver,METAL);
      if (j < 10) {
        const q = rim(j+1), next: Point = [q[0],120.5,s*12];
        if (s > 0) k.face(0x205e56,METAL,foot,next,q,p);
        else k.face(0x205e56,METAL,next,foot,p,q);
        if (s > 0) {
          k.face(steel,METAL,p,q,[q[0],q[1],-q[2]],[p[0],p[1],-p[2]]);
          if (j%2 === 0) k.pipe([p,[p[0],p[1],-p[2]]],.16,.16,6,silver,METAL);
        }
        k.pipe([p,q],.32,.32,8,red,LAMP);
      }
    }
    k.box(0,124.8,s*12.25,16,8,.76,ink,METAL);
    const point = (x: number, y: number): Point => [x*s,124.8+y,12.67*s];
    for (const t of sides) {
      k.face(red,LAMP,point(0,0),point(3*t,-3*t),point(3*t,3*t));
      k.face(white,LAMP,point(0,0),point(3*t,3*t),point(-3*t,3*t));
      k.face(red,LAMP,point(3*t,3*t),point(3*t,-3*t),point(6*t,0));
    }
  }
  k.box(25,127.7,0,.7,14.4,18.2,silver,METAL);
  k.box(25,135.45,0,.86,1.1,18.4,red,LAMP);
  k.box(-25,122.9,0,.7,4.8,18.2,silver,METAL);
  k.box(-25,125.46,0,.86,.32,18.4,white,LAMP);
  return k.build(T,"Torre HSBC");
}

// Stroke lettering follows the curvature of the marquee, including its bulbs.
function marquee(k: Model, z: number) {
  const strokes: Record<string,number[][]> = {
    T: [[0,6,4,6],[2,6,2,0]], E: [[4,6,0,6,0,0,4,0],[0,3,3.4,3]],
    A: [[0,0,2,6,4,0],[.8,2.3,3.2,2.3]],
    R: [[0,0,0,6,3,6,4,5,4,4,3,3,0,3],[2,3,4,0]],
    O: [[1,0,0,1,0,5,1,6,3,6,4,5,4,1,3,0,1,0]],
    "1": [[.6,4.7,2.2,6,2.2,0],[.5,0,3.9,0]],
  };
  for (const [i,letter] of Array.from("TEATRO 1").entries()) {
    for (const line of strokes[letter] ?? []) {
      const path: Point[] = [];
      for (let j = 0; j < line.length; j+=2) {
        const a = ((i-3.5)*5.9+line[j]-2)*.031;
        path.push([17.4*sin(a),12.95+line[j+1]*.58,z+17.4*cos(a)]);
      }
      k.pipe(path,.17,.17,6,ivory,LAMP);
    }
  }
}

function teatro(T: Three) {
  const k = new Model(), claret = 0x771b35, gold = 0xffb84c, z = -12.5;
  // Align the auditorium and taller fly loft with the two roof lines behind
  // the street frontage. The rotunda cantilevers over the ticket hall.
  k.box(0,.15,-16.5,53.4,.3,40,0x978782);
  k.box(0,6.2,-11.8,52.9,12,28.4,claret,STONE);
  k.box(0,12.4,-11.8,53.4,.4,29,ink,METAL);
  k.box(6.6,10.8,-31.55,39.6,21.6,15.6,0x4d303d,STONE);
  k.box(6.6,21.9,-31.55,40.1,.6,16.1,bronze,METAL);
  k.box(7,23.2,-33,26,2,10,ink,METAL);
  for (let i = -5; i <= 5; i++) k.box(6.6+i*3.8,11,-39.41,.33,21.6,.33,bronze,METAL);
  for (const s of sides) {
    k.box(s*21.4,6.2,2.5,9.85,11.7,.54,ink,METAL);
    for (let i = 0; i < 3; i++) {
      const x = s*(18.4+i*3);
      k.box(x,5.9,2.93,2.57,5.1,.35,bronze,METAL);
      k.box(x,5.9,3.15,2.25,4.73,.11,i%2 ? 0xd8432b : 0xa42754,SILK);
      k.disc(x,6.36,3.22,.7,20,amber,LAMP);
      k.box(x,4.36,3.23,1.7,.1,.06,ivory,LAMP);
    }
    for (let i = 0; i < 8; i++) k.box(s*(17.6+i*1.13),10,2.85,.22,3.6,.42,gold,METAL);
    for (let j = 0; j < 10; j++) {
      const depth = -23+j*2.64;
      k.box(s*26.57,6.18,depth,.45,11.94,.36,bronze,METAL);
      k.box(s*26.84,8.71,depth,.11,5.3,.16,amber,LAMP);
    }
    for (const y of [7.65,8.33,9.01]) k.box(s*13.45,y,2.77,6.2,.13,.27,gold,LAMP);
    k.box(s*21.5,2,2.95,9.5,.21,.38,gold,LAMP);
  }
  k.lathe(0,z,[[15.9,.3],[15.9,6.4]],64,0x402633,GLASS);
  k.box(0,3.24,2.86,30,5.88,.78,0x412f39,GLASS);
  for (let j = -8; j <= 8; j++) {
    k.box(j*1.84,3.24,3.45,.15,5.9,.35,bronze,METAL);
    if (j%2) k.box(j*1.84+.25,1.8,3.65,.08,1,.12,ivory,METAL);
  }
  k.box(0,4.22,3.54,30,.13,.24,bronze,METAL);
  for (const s of sides) {
    k.box(s*11.15,2.29,3.66,5.64,3.98,.75,claret,STONE);
    for (const t of sides) {
      const x = s*11.15+t*1.35;
      k.box(x,2.25,4.07,2.22,1.78,.11,ink,GLASS);
      k.box(x,1.35,4.19,2.52,.17,.65,bronze,METAL);
      k.box(x,3.56,4.14,2.34,.13,.18,ivory,LAMP);
    }
  }
  // A stepped luminous soffit and two concentric rows of individual bulbs.
  const canopy = (i: number, r: number, y: number): Point => [r*sin(i*.055),y,z+r*cos(i*.055)];
  for (let i = -15; i < 15; i++) {
    const a = canopy(i,20.8,5.52), b = canopy(i+1,20.8,5.52);
    const c = canopy(i+1,20.8,6.93), d = canopy(i,20.8,6.93);
    k.face(bronze,METAL,a,b,c,d);
    k.face(bronze,METAL,b,a,canopy(i,15.8,6),canopy(i+1,15.8,6));
    k.face(bronze,METAL,d,c,canopy(i+1,17,7.52),canopy(i,17,7.52));
    for (const y of [5.67,6.71]) {
      k.face(gold,LAMP,canopy(i,20.84,y),canopy(i+1,20.84,y),canopy(i+1,20.84,y+.16),canopy(i,20.84,y+.16));
    }
  }
  for (const r of [17.9,19.85]) for (let i = -19; i <= 19; i++) {
    const a = i*.036;
    k.ball(r*sin(a),5.95-.096*(r-15.8),z+r*cos(a),.135,6,3,ivory,LAMP);
  }
  k.lathe(0,z,[[17,7.5],[17,17.6]],80,0x281a34,METAL);
  for (const y of [12.25,17.2]) k.lathe(0,z,[[17.12,y],[17.12,y+.19]],80,amber,LAMP);
  marquee(k,z);
  k.lathe(0,z,[[17,17.6],[16.5,23.1]],80,0xd12e50,SILK);
  k.lathe(0,z,[[16.5,23.1],[17,23.1],[17,23.55],[14.5,24],[9,25.22],[0,25.55]],80,ink,METAL);
  k.lathe(0,z,[[17.04,23.15],[17.04,23.42]],80,gold,LAMP);
  for (let i = 0; i < 64; i++) {
    const a = i*tau/64, h = 4.2+1.28*cos(a*4);
    const rib = (r: number, y: number): Point => [r*sin(a),y,z+r*cos(a)];
    k.pipe([rib(17.13,17.58),rib(16.65,23.14)],.18,.15,6,bronze,METAL);
    k.pipe([rib(17.28,17.6),rib(17.28-h*.086,17.6+h)],.085,.085,5,gold,LAMP);
    if (i%2 === 0) k.pipe([rib(16.9,23.57),rib(9,25.28),rib(.4,25.63)],.11,.08,5,bronze,METAL);
    if (cos(a) < .74) k.box(...rib(17.14,14.8),.19,4.6,.44,bronze,METAL,a);
  }
  return k.build(T,"Centro Cultural Teatro 1");
}

// Arched fanlights with radial glazing bars, projecting wedge stones and a
// larger keystone. The stone returns into the opening above the jambs.
function arch(k: Model, x: number, sill: number, spring: number, z: number, r: number) {
  const h = spring-sill, trim = r*.24, n = r > 1.5 ? 15 : 9;
  const at = (j: number, radius: number, depth: number): Point =>
    [x+radius*cos(j*PI/n),spring+radius*sin(j*PI/n),z+depth];
  k.face(ink,GLASS,[x-r,sill,z+.11],[x+r,sill,z+.11],[x+r,spring,z+.11],[x-r,spring,z+.11]);
  for (const s of sides) {
    const left = x+s*(r+trim/2);
    k.box(left,sill+h/2,z+.21,trim,h,.46,limestone,STONE);
    k.box(left,spring,z+.24,trim*1.6,.24,.58,ivory,STONE);
    const bar = x+s*r*.49;
    k.face(bronze,METAL,[bar-.04,sill,z+.15],[bar+.04,sill,z+.15],[bar+.04,spring,z+.15],[bar-.04,spring,z+.15]);
  }
  k.box(x,sill+h/2,z+.16,.13,h,.12,bronze,METAL);
  k.box(x,spring,z+.15,2*r,.12,.13,bronze,METAL);
  k.box(x,sill,z+.26,r*2+trim*3,.22,.64,limestone,STONE);
  for (let j = 0; j < n; j++) {
    const key = j === (n-1)/2, width = r+trim*(key ? 1.65 : 1);
    const a = at(j,r,.43), b = at(j+1,r,.43);
    const c = at(j+1,width,.43), d = at(j,width,.43);
    k.face(ink,GLASS,[x,spring,z+.11],at(j,r,.11),at(j+1,r,.11));
    k.face(j%2 ? ivory : limestone,STONE,a,d,c,b);
    k.face(limestone,STONE,b,at(j+1,r,0),at(j,r,0),a);
    k.face(ivory,STONE,d,at(j,width,0),at(j+1,width,0),c);
    if (j%3 === 0 && j) k.pipe([[x,spring,z+.17],at(j,r,.17)],.05,.05,5,bronze,METAL);
  }
}

function hospital(T: Three) {
  const k = new Model(), clay = 0xa24731, slate = 0x364552, green = 0x32968c;
  k.box(0,.14,0,124,.28,102,0xbdb29e);
  // The original entrance court and its two low, slate-roofed wings.
  function mansard(x: number, z: number, y: number, w: number, d: number, h: number) {
    const ring = (inset: number, level: number): Point[] => {
      const a = w/2-inset, b = d/2-inset;
      return [[x-a,y+level,z+b],[x+a,y+level,z+b],[x+a,y+level,z-b],[x-a,y+level,z-b]];
    };
    const eaves = ring(0,0), ridge = ring(h*.58,h);
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4;
      k.face(slate,METAL,eaves[i],eaves[j],ridge[j],ridge[i]);
      k.pipe([eaves[i],ridge[i]],.17,.17,6,bronze,METAL);
    }
    k.face(steel,METAL,ridge[0],ridge[1],ridge[2],ridge[3]);
    k.box(x,y-.28,z,w+.3,.56,d+.3,ivory,STONE);
  }
  for (const s of sides) {
    k.box(s*28,5.9,24,36,11.4,14,clay,BRICK);
    k.box(s*28,1,24,36.3,1.45,14.6,limestone,STONE);
    k.box(s*28,6.2,24,36.3,.32,14.6,ivory,STONE);
    mansard(s*28,24,11.85,37,15.6,3.4);
    for (let j = 0; j < 6; j++) {
      const x = s*(13.5+j*5.72);
      arch(k,x,2.05,4.24,31,1.18);
      arch(k,x,6.97,9.06,31,1.13);
      k.box(x,6,16.89,2.6,7.9,.25,ink,GLASS);
      k.box(x,10.28,16.77,3.1,.3,.41,limestone,STONE);
      if (j%2) {
        k.box(x,12.81,31,2.73,2.13,2.27,limestone,STONE);
        k.disc(x,12.84,32.16,.83,16,bronze,METAL);
        k.disc(x,12.84,32.19,.61,16,ink,GLASS);
        k.box(x,13.96,31,3.14,.22,2.73,slate,METAL);
      }
    }
    k.box(s*48,7.06,24,10,13.6,18,clay,BRICK);
    mansard(s*48,24,14.11,11.5,19.4,4.5);
    for (const dir of sides) {
      const x = s*48+dir*4.5;
      k.box(x,6.96,33.1,.98,13.32,.67,limestone,STONE);
      for (let j = 0; j < 9; j++) k.box(x,1+j*1.46,33.39,1.24,.62,.3,ivory,STONE);
      arch(k,s*48+dir*1.91,1.41,5.1,33,1.22);
      arch(k,s*48+dir*1.91,8.01,11.1,33,1.22);
    }
    for (const z of [18,24,30]) for (const y of [4.2,10]) {
      k.box(s*53.06,y,z,.15,3.65,2.11,ink,GLASS);
      k.box(s*53.12,y+1.91,z,.44,.25,2.66,ivory,STONE);
    }
    k.box(s*34,.65,40,31,.74,6.8,limestone,STONE);
    k.box(s*34,1.3,40,30,.8,5.9,0x457650);
    for (let j = 0; j < 6; j++) k.box(s*(20+j*5.5),1.13,43.32,1.4,.17,.22,amber,LAMP);
  }
  k.box(0,8.53,26,21.6,16.6,20,clay,BRICK);
  k.box(0,1.02,26,22,1.47,20.6,limestone,STONE);
  for (const x of [-6.6,0,6.6]) {
    arch(k,x,1.86,6.71,36,2.25);
    arch(k,x,10.74,13.42,36,1.62);
  }
  for (const x of [-9.94,-3.31,3.31,9.94]) {
    k.lathe(x,36.64,[[.78,1.72],[.78,2.5],[.56,2.76],[.49,9.35],[.85,9.77],[.85,10]],12,ivory,STONE);
    k.box(x,13.35,36.25,.87,6.44,.68,limestone,STONE);
    k.box(x,1.99,37.48,.72,.16,.32,amber,LAMP);
  }
  k.box(0,10.14,36.45,22.54,.47,2.08,ivory,STONE);
  for (let i = 0; i < 9; i++) k.box(0,.37+i*.18,44.4-i*.73,24-i*.33,.18,.76,limestone,STONE);
  k.box(0,1.045,37.07,21.33,1.65,2.3,limestone,STONE);
  mansard(0,26,17,23,22,5);
  k.face(limestone,STONE,[-10.9,17,37],[10.9,17,37],[0,21.8,37]);
  for (const s of sides) k.pipe([[s*11.4,17,37.13],[0,21.94,37.13]],.33,.33,8,ivory,STONE);
  k.disc(0,18.72,37.11,1.59,32,bronze,METAL);
  k.disc(0,18.72,37.14,1.28,32,ivory,SILK);
  k.pipe([[0,19.79,37.19],[0,18.72,37.19],[.76,18.95,37.19]],.09,.09,6,ink,METAL);
  k.lathe(0,26,[[4.4,22],[4.4,22.7],[3.8,22.7],[3.8,25.7],[4.3,26],[4.3,26.42]],16,limestone,STONE);
  k.lathe(0,26,[[4.3,26.42],[3.56,28.5],[2.07,30.07],[.4,30.8],[0,31]],24,0x487570,METAL);
  k.ball(0,31.12,26,.46,10,6,bronze,METAL);
  for (let i = 0; i < 12; i++) {
    const a = tau*i/12;
    k.box(3.81*sin(a),24.17,26+3.81*cos(a),1.06,2.04,.19,ink,GLASS,a);
  }

  // Set the surgical tower back across a glazed connecting gallery.
  k.box(0,3.78,5.5,12,7,21,0x42788a,GLASS);
  k.box(0,7.4,5.5,13,.39,21,ivory,STONE);
  k.box(8,4.24,-21,69,8,32,0x38747c,GLASS);
  k.box(8,8.28,-21,71,.86,34,ivory,STONE);
  const plan: Plan = [[-20,-8],[36,-8],[40,-12],[40,-32],[36,-36],[-20,-36],[-24,-32],[-24,-12]];
  k.walls(plan,8.71,62.71,0x64a7b4,OFFICE,14);
  k.roof(plan,62.71,steel);
  for (let j = 0; j <= 14; j++) {
    const y = 8.71+j*54/14;
    k.walls(plan.map(([x,z]) => [8+(x-8)*1.012,-22+(z+22)*1.025]),y-.31,y+.25,ivory,STONE);
  }
  for (const s of sides) {
    k.box(8+s*26,35.4,-7.65,2.2,55.24,1.44,ivory,STONE);
    k.box(8+s*26,35.4,-6.84,.26,55,.2,ice,LAMP);
    for (let j = -4; j <= 4; j++) k.box(8+s*32.17,35.75,-22+j*2.07,.75,54,.21,silver,METAL);
  }
  for (const s of sides) {
    for (let j = -7; j <= 7; j++) k.box(8+j*4.6,4.18,-21+s*16.06,.26,7.8,.44,silver,METAL);
    for (const z of [-32,-26,-20,-14,-8]) k.box(8+s*34.56,4.18,z,.44,7.8,.26,silver,METAL);
  }
  k.box(8,63.21,-22,60,1.17,27.4,ivory,STONE);
  k.box(8,65.2,-22,34,3.23,16,steel,METAL);
  for (let j = 0; j < 4; j++) k.box(8,64.1+j*.8,-22,34.5,.21,16.5,silver,METAL);
  for (let j = -1; j <= 1; j++) k.lathe(8+10*j,-22,[[3.7,66.8],[3.7,67.65],[0,67.65]],16,ink,METAL);
  for (const s of sides) {
    k.box(8,59,-22+s*14.49,8,10,1.14,green,METAL);
    k.box(8,59,-22+s*15.12,5.9,1.65,.18,ivory,LAMP);
    k.box(8,59,-22+s*15.14,1.65,5.9,.18,ivory,LAMP);
  }
  return k.build(T,"Hospital General de México · Pabellón Histórico y Torre");
}

// The registry resolves replacements to their baked map and collision anchors.
// Teatro 1 is a new site, projected from its street entrance by the loader.
export const landmarks = [
  { id: "plaza_carso_torres_gemelas", replaces: "plaza_carso_telcel", name: "Plaza Carso · Torres Gemelas",
    district: "Nuevo Polanco", lat: 19.4408, lon: -99.2036, radius: 75, build: carso },
  { id: "torre_hsbc_reforma", replaces: "torre_hsbc", name: "Torre HSBC",
    district: "Cuauhtémoc", lat: 19.4265, lon: -99.1695, heading: 26.3*PI/180, radius: 49, build: hsbc },
  { id: "centro_cultural_teatro_1", footprint: [50, 42], name: "Centro Cultural Teatro 1",
    district: "Roma Norte", lat: 19.4241, lon: -99.1553, heading: .235, radius: 49, build: teatro },
  { id: "hospital_general_pabellon_torre", replaces: "hospital_general_mexico", name: "Hospital General de México · Pabellón Histórico y Torre",
    district: "Doctores", lat: 19.4133, lon: -99.1520, heading: 170*PI/180, radius: 81, build: hospital },
] satisfies V2LandmarkPack;

export default landmarks;
