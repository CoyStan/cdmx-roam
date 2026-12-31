import { Color, Vector3 } from "three";
import { dress } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";
import type { V2BuildContext } from "../types.ts";

type Three = typeof import("three");
type Point = [number, number, number];
const { sin, cos, PI } = Math, TAU = PI * 2;
const sides = [-1, 1];
const BRONZE = 1, LIGHT = 2, WATER = 3, SPRAY = 4, PAVERS = 5, BRICK = 6;
const WASH = 7, GLASS = 8, HONEY = 9, AMBER = 10, ORIEL = 11;
// The two non-solid categories in this pack are 3 and 4. Glazed inlays
// are vertical sheets, the reflecting pools sharing their tag are horizontal.
const INLAY = WATER;
const stone = 0xd6c2a4, limestone = 0xeee1c6, shadow = 0x927d69, iron = 0x343636;
const patina = 0x537469, bronze = 0x47594e, recess = 0x293f3b, gilt = 0xbd9457;
const opal = 0xffdfaa, pool = 0x529b9d, foam = 0xb8e5df;

function material(THREE: Three) {
  return dress(new THREE.MeshStandardMaterial(), "roma-condesa", (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vLocal = position; vFace = normal;
        vSurface = floor(tone.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;
      float stoneSeed(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .82, metal = 0.;
        vec3 warm = vec3(1.,.56,.23);
        if (vSurface == ${PAVERS}. || vSurface == ${BRICK}. || vSurface == ${ORIEL}.) {
          bool paving = vSurface == ${PAVERS}.;
          vec2 grid = paving ? vLocal.xz / vec2(.37,.23)
            : vec2(dot(vLocal.xz, vFace.zx * vec2(1.,-1.)),vLocal.y) / vec2(.31,.126);
          // An integer number of stretchers around the octagonal bay. The
          // wrap falls inside the building, behind the street-facing facets.
          if (vSurface == ${ORIEL}.) grid.x = atan(vLocal.x, vLocal.z - 8.36) * ${64/TAU};
          vec2 fw = max(fwidth(grid), vec2(.001));
          grid.x += .5 * mod(floor(grid.y), 2.);
          vec2 edge = .5 - abs(fract(grid) - .5);
          vec2 joint = smoothstep(vec2(.018,.035), vec2(.018,.035) + fw, edge);
          float detail = 1. - smoothstep(.22,1.,max(fw.x,fw.y));
          vec3 mortar = paving ? paint * .42 : vec3(.46,.31,.21);
          vec3 unit = paint * (.77 + .46 * stoneSeed(floor(grid)));
          paint = mix(paint, mix(mortar, unit, joint.x * joint.y), detail);
          glow = paint * warm * (paving ? .06 : .32);
        } else if (vSurface == ${INLAY}. && vFace.y == 0.) {
          vec2 uv = vec2(dot(vLocal.xz, vFace.zx * vec2(1.,-1.)),vLocal.y) * 6.;
          vec2 fw = max(fwidth(uv), vec2(.001));
          vec2 joint = smoothstep(vec2(.015), .015 + fw, .5 - abs(fract(uv) - .5));
          float detail = 1. - smoothstep(.18,.7,max(fw.x,fw.y));
          paint *= mix(1., .65 + joint.x * joint.y * (.29 + .12 * stoneSeed(floor(uv))), detail);
          rough = .47;
          glow = paint * vec3(1.,.73,.45) * 1.25;
        } else if (vSurface == ${WATER}. || vSurface == ${SPRAY}.) {
          float r = length(vLocal.xz);
          float wave = sin(6. * r - uTime * 2.4 + sin(vLocal.x * 3. + uTime))
                     * cos(4. * vLocal.z + uTime * 1.7);
          paint *= 1. + .24 * wave;
          rough = .16; metal = .23;
          float beam = pow(max(0.,cos(12. * atan(vLocal.z,vLocal.x))), 6.);
          glow = warm * (vSurface == ${SPRAY}. ? 1.42 + .32 * wave
              : (.22 + .85 * beam) * (.9 + .28 * wave));
        } else if (vSurface == ${BRONZE}.) {
          rough = .38; metal = .53;
          glow = paint * vec3(1.,.78,.43) * (.65 + max(0.,-vFace.y));
        } else if (vSurface == ${WASH}.) {
          glow = paint * vec3(1.,.66,.34) * (.16 + .92 * exp(-.42 * vLocal.y));
        } else if (vSurface == ${LIGHT}.) {
          glow = paint * 3.4;
        } else if (vSurface >= ${GLASS}.) {
          metal = .38; rough = .18;
          if (vSurface == ${HONEY}.) glow = vec3(1.,.66,.33) * 1.45;
          if (vSurface == ${AMBER}.) glow = warm * .76;
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
}

class Model extends Kit {
  private tint = new Color();
  private normal = new Vector3();
  private edge = new Vector3();

  face(color: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const n = this.normal.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
      .cross(this.edge.set(c[0]-a[0], c[1]-a[1], c[2]-a[2])).setLength(127);
    const rgb = this.tint.setHex(color).toArray().map(v => Math.round(Math.sqrt(v) * 255));
    const base = this.pos.length / 3;
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.tone.push(...rgb, surface);
    }
    this.idx.push(base, base+1, base+2);
    if (d) this.idx.push(base, base+2, base+3);
  }

  // Closed circular beam. Angles run from +Z towards +X.
  arc(x: number, z: number, inner: number, outer: number, low: number, high: number,
      start: number, end: number, count: number, color: number, surface = 0) {
    const p = (i: number, r: number, y: number): Point => {
      const a = start + (end-start) * i / count;
      return [x + r*sin(a), y, z + r*cos(a)];
    };
    for (let i = 0; i <= count; i++) {
      const a = p(i,inner,low), b = p(i,outer,low), c = p(i,outer,high), d = p(i,inner,high);
      if (!i) this.face(color,surface,a,b,c,d);
      if (i === count) {
        this.face(color,surface,d,c,b,a);
        break;
      }
      const e = p(i+1,inner,low), f = p(i+1,outer,low), g = p(i+1,outer,high), h = p(i+1,inner,high);
      this.face(color,surface,b,f,g,c);
      this.face(color,surface,c,g,h,d);
      this.face(color,surface,d,h,e,a);
      this.face(color,surface,a,e,f,b);
    }
  }

  // One lighting decision per apartment, shared across the panes of its sash.
  window(x: number, y: number, z: number, w: number, h: number, yaw: number, seed: number) {
    const p = (u: number, v: number, depth: number): Point =>
      [x + u*cos(yaw) + depth*sin(yaw), y+v, z - u*sin(yaw) + depth*cos(yaw)];
    const pane = (a: number, b: number, low: number, high: number, d: number, color: number, surface: number) =>
      this.face(color,surface,p(a,low,d),p(b,low,d),p(b,high,d),p(a,high,d));
    const u = w/2, v = h/2;
    const light = sin(seed * 78.23 + 1.7);
    pane(-u,u,-v,v,.018,iron,0);
    pane(.09-u,u-.09,.09-v,v-.09,.034,light > .1 ? 0x667476 : 0x385461,
      light > .72 ? HONEY : light > .1 ? AMBER : GLASS);
    pane(-.04,.04,-v,v,.05,iron,0);
    pane(-u,u,.42*v,.42*v+.07,.052,iron,0);
  }
}

function assemble(THREE: Three, name: string, body: Model, yaw: number, finish = material(THREE)) {
  const group = new THREE.Group();
  group.name = name;
  const mesh = new THREE.Mesh(body.geometry(), finish);
  mesh.rotation.y = yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { group };
}

// Parabolic streams embedded in the same draw as the basin.
function jets(k: Model, count: number, from: number, to: number, y: number, height: number) {
  for (let i = 0; i < count; i++) {
    const a = TAU * i / count, path: Point[] = [];
    for (let j = 0; j <= 10; j++) {
      const t = j / 10, r = from + (to-from)*t;
      path.push([r*sin(a), y + 4*t*(1-t)*height, r*cos(a)]);
    }
    k.pipe(path,.062,.037,4,foam,SPRAY);
    k.ball(to*sin(a),y+.05,to*cos(a),.23,6,3,foam,SPRAY,.35);
  }
}

function lion(k: Model, side: number) {
  const x = side * .85;
  // Barrel, haunch, shoulder and the outstretched forepaws.
  k.pipe([[x,2.64,.12],[x,2.79,.49],[x,2.72,1.14],[x,2.86,1.87]],.41,.53,9,patina,BRONZE);
  k.ball(x,2.64,.26,.48,8,5,bronze,BRONZE,1.13);
  for (const s of sides) {
    const dx = x + s*.29, stride = s*side*.18;
    k.pipe([[dx,2.73,.35],[dx,2.36,.68],[dx,2.12,.19],[dx,1.9,.23+stride]],.24,.12,7,bronze,BRONZE);
    k.pipe([[dx,2.91,1.91],[dx,2.35,1.82],[dx,1.92,2.07-stride]],.225,.125,7,patina,BRONZE);
    for (const z of [.34+stride,2.17-stride]) k.ball(dx,1.92,z,.21,7,4,patina,BRONZE,.64);
  }
  k.pipe([[x,2.77,.11],[x+side*.48,2.68,-.24],[x+side*.72,2.28,-.35],
    [x+side*.81,2.1,.04],[x+side*.77,2.42,.37]],.082,.05,6,bronze,BRONZE);
  k.ball(x+side*.77,2.44,.37,.115,6,4,recess,BRONZE,1.36);
  const head = x + side*.085;
  k.ball(head,3.13,2.01,.67,10,6,recess,BRONZE,1.14);
  for (let i = 0; i < 14; i++) {
    const a = i*TAU/14;
    k.pipe([[head+.46*sin(a),3.23+.49*cos(a),2.32],
      [head+.64*sin(a),3.12+.61*cos(a),2.11],
      [head+.69*sin(a),2.95+.67*cos(a),1.94]],.16,.026,5,i%2 ? bronze : 0x566459,BRONZE);
  }
  k.ball(head,3.26,2.43,.465,9,6,patina,BRONZE);
  for (const s of sides) {
    k.ball(head+s*.34,3.63,2.3,.14,6,4,bronze,BRONZE);
    k.ball(head+s*.195,3.35,2.827,.057,6,3,recess,BRONZE);
    k.ball(head+s*.118,3.12,2.82,.163,7,4,0x7a8871,BRONZE);
  }
  k.ball(head,3.237,2.957,.105,6,3,recess,BRONZE,.68);
  k.pipe([[x+side*.51,2.89,1.68],[x+side*.37,2.65,.37],[side*.96,2.73,-.63]],.061,.061,6,gilt,BRONZE);
}

function cibeles(THREE: Three) {
  const k = new Model();
  k.lathe(0,0,[[11.8,0],[11.8,.19],[11.57,.23]],64,shadow);
  k.lathe(0,0,[[11.57,.23],[0,.23]],64,0xa89e8f,PAVERS);
  for (const r of [9.35,10.88]) k.lathe(0,0,[[r+.16,.24],[r,.24]],64,limestone);
  k.lathe(0,0,[[8.95,.23],[8.95,.38],[8.51,.38],[8.51,.65],[8.61,.72],
    [8.61,.83],[8.03,.83],[8.03,.52]],56,stone,WASH);
  k.lathe(0,0,[[8.04,.66],[0,.66]],56,pool,WATER);
  k.lathe(0,0,[[4.45,.65],[4.34,.89],[4.83,1.12],[4.83,1.27],[4.47,1.27],[4.47,1]],40,limestone,WASH);
  k.lathe(0,0,[[4.5,1.19],[0,1.19]],40,pool,WATER);
  k.lathe(0,0,[[3.51,1.15],[3.31,1.51],[3.54,1.72],[3.54,1.82],[0,1.82]],20,shadow,WASH);
  // Rough blocks skirt the plinth, just above the spillway.
  for (let i = 0; i < 21; i++) {
    const a = i*TAU/21, r = 3.31+.12*cos(7*a);
    k.ball(r*sin(a),1.5+.07*sin(5*a),r*cos(a),.51+.085*sin(3*a),
      7,4,[0x99816a,0xae9377,0xbda182][i%3],WASH,.69);
  }
  jets(k,18,7.7,5.08,.645,1.57);
  for (let i = 0; i < 12; i++) {
    const a = TAU*i/12;
    k.pipe([[4.4*sin(a),1.18,4.4*cos(a)],[4.84*sin(a),1.34,4.84*cos(a)],
      [5.03*sin(a),1.16,5.03*cos(a)],[5.18*sin(a),.64,5.18*cos(a)]],.105,.071,5,foam,SPRAY);
  }

  // Cybele's car, with a pair of spoked wheels and a high curved seat.
  k.box(0,2.63,-1.39,1.96,.35,2.17,bronze,BRONZE);
  k.lathe(0,-1.48,[[.78,2.79],[1.12,3.52],[1.12,3.67],[0,3.67]],14,patina,BRONZE);
  k.arc(0,-1.48,.89,1.1,3.64,4.46,1.85,TAU-1.85,10,bronze,BRONZE);
  for (const s of sides) {
    lion(k,s);
    const wheel = (a: number, r: number): Point => [s*1.14,2.76+r*cos(a),-1.49+r*sin(a)];
    const rim: Point[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = TAU*i/20;
      rim.push(wheel(a,.85));
      if (i%2) k.pipe([wheel(a,0),wheel(a,.83)],.062,.045,5,gilt,BRONZE);
    }
    k.pipe(rim,.105,.105,7,bronze,BRONZE);
    k.ball(s*1.16,2.76,-1.49,.19,8,4,gilt,BRONZE);
  }
  // Gathered robe over the knees, mantle, orb, sceptre and mural crown.
  k.pipe([[0,2.44,-.11],[0,3.52,-.26],[0,3.88,-1.31],[0,4.68,-1.39]],.53,.41,10,patina,BRONZE);
  for (let i = -3; i <= 3; i++) {
    k.pipe([[i*.156,2.35,.27],[i*.145,3.66,.13],[i*.117,4.04,-.92]],.112,.078,5,i%2 ? bronze : patina,BRONZE);
  }
  k.ball(0,4.56,-1.38,.56,10,6,bronze,BRONZE,1.15);
  k.pipe([[-.4,4.74,-1.36],[-.73,4.25,-1.04],[-.53,4.36,-.49]],.205,.13,7,patina,BRONZE);
  k.ball(-.53,4.34,-.49,.148,7,4,patina,BRONZE);
  k.ball(-.53,4.54,-.48,.235,9,5,gilt,BRONZE);
  k.pipe([[.4,4.75,-1.35],[.73,4.24,-1.13],[.99,4.81,-.82]],.21,.12,7,patina,BRONZE);
  k.ball(.99,4.81,-.82,.16,7,4,patina,BRONZE);
  k.pipe([[.76,3.24,-.83],[1.18,6.18,-.82]],.047,.04,6,gilt,BRONZE);
  k.ball(1.18,6.2,-.82,.105,7,4,gilt,BRONZE,1.45);
  k.ball(0,5.27,-1.46,.46,9,5,recess,BRONZE,1.27);
  k.ball(0,5.34,-1.19,.36,10,6,0x738571,BRONZE,1.2);
  for (const s of sides) {
    k.ball(s*.145,5.39,-.878,.036,6,3,recess,BRONZE);
    k.ball(s*.43,4.72,-1.36,.202,7,4,bronze,BRONZE);
    k.ball(s*.25,2.38,.31,.224,7,4,patina,BRONZE,.56);
  }
  k.box(0,2.2,.17,1.17,.16,.78,bronze,BRONZE);
  k.box(0,2.02,.04,.82,.34,.65,bronze,BRONZE);
  k.ball(0,5.3,-.85,.079,6,4,bronze,BRONZE,1.32);
  k.lathe(0,-1.32,[[.4,5.59],[.48,5.95],[0,5.95]],12,gilt,BRONZE);
  for (let i = 0; i < 8; i++) {
    const a = TAU*i/8;
    k.box(.39*sin(a),6.04,-1.32+.39*cos(a),.19,.23,.16,gilt,BRONZE,a);
  }
  return assemble(THREE,"Fuente de Cibeles",k,PI/2);
}

// Flat ornament on an existing vertical surface. Keep all the courses in
// the host mesh, with the same tangent and tile phase across the whole panel.
function inlay(k: Model, x: number, z: number, yaw = 0) {
  const c = cos(yaw), s = sin(yaw);
  const at = (u: number, y: number, d: number): Point => [x+c*u+s*d,y,z-s*u+c*d];
  function rect(u: number, y: number, w: number, h: number, d: number, color: number) {
    const l = u-w/2, r = u+w/2, b = y-h/2, t = y+h/2;
    k.face(color,INLAY,at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d));
  }
  function line(a: number, b: number, u: number, v: number, width: number, d: number, color: number) {
    const scale = width / (2*Math.hypot(u-a,v-b)), dx = (u-a)*scale, dy = (v-b)*scale;
    k.face(color,INLAY,at(a+dy-dx,b-dx-dy,d),at(u+dy+dx,v-dx+dy,d),
      at(u-dy+dx,v+dx+dy,d),at(a-dy-dx,b+dx-dy,d));
  }
  return { at, rect, line };
}

// The park arrival faces the pavilion's south wall. Fit the azulejos to
// (-158.86,1615) to (-151.10,1614.04) in the park's existing near draw.
const panelX = -154.98 - (-190.22), panelZ = 1614.52 - 1688.33;
function parqueMexico(k: Model) {
  const { at, rect, line } = inlay(k,panelX,panelZ,Math.atan2(.96,7.76));
  const ink = 0x123e42, green = 0x117569, gold = 0xffb538, cream = 0xffefca;
  rect(0,3.72,7.38,6.96,.025,ink);
  rect(0,3.72,7.08,6.66,.037,gold);
  rect(0,3.72,6.9,6.48,.049,ink);
  // Painted rays, a sun disc and two stepped bowls with paired cascades.
  for (let i = 0; i < 15; i++) {
    const u = (i-7)*.45;
    k.face(i%2 ? 0xe8893e : 0xcb4d30,INLAY,at(0,4.04,.061),
      at(u+.225,6.88,.061),at(u-.225,6.88,.061));
  }
  const sun = (a: number) => at(1.16*cos(a),5.16+1.16*sin(a),.073);
  for (let i = 0; i < 24; i++) {
    k.face(gold,INLAY,at(0,5.16,.073),sun(i*TAU/24),sun((i+1)*TAU/24));
  }
  for (const s of sides) {
    // A pair of agaves in the lower corners.
    for (let j = -2; j <= 2; j++) {
      const x = 2.51*s, a = j*.39+.14*s, base = x+j*.19;
      k.face(j%2 ? 0x50b198 : green,INLAY,at(base-.095,2.5,.077),at(base+.095,2.5,.077),
        at(x+1.02*sin(a),2.5+2.42*cos(a),.077));
    }
    for (let j = 0; j < 3; j++) {
      const x = s*(.38+j*.32), h = 5.65-j*.23;
      line(.13*s,4.75,x,h,.104,.086,ink);
      line(x,h,1.22*x,h-.35,.104,.086,ink);
      // The two colors meet at the bend. Overlap the dark stroke in
      // relief so the square caps never compete at the same depth.
      line(1.22*x,h-.35,1.22*x,4.28,.104,.097,cream);
      rect(s*(.65+.31*j),3.42,.15,1.44,.089,j%2 ? foam : 0x36bcbc);
    }
  }
  rect(0,3.49,.69,1.48,.095,green);
  for (const [y,w] of [[2.68,3.96],[4.3,2.96]]) {
    k.face(green,INLAY,at(-w*.29,y-.49,.104),at(w*.29,y-.49,.104),at(w/2,y,.104),at(-w/2,y,.104));
    rect(0,y,w+.16,.13,.116,cream);
    rect(0,y-.42,w*.67,.1,.116,gold);
  }
  // Keep the name below the branches and inside the gap between the
  // player and passing walkers. Outer diamonds echo the basin tiles.
  rect(0,2.02,6.9,.12,.076,gold);
  for (const s of sides) {
    const x = s*2.89;
    k.face(gold,INLAY,at(x-.34,1.33,.075),at(x,.94,.075),at(x+.34,1.33,.075),at(x,1.72,.075));
  }
  const letters: Record<string,string[]> = {
    P:["0007474303"], A:["002740","1333"], R:["0007474303","2340"], Q:["0007474000","2240"],
    U:["07004047"], E:["47070040","0333"], M:["0007234740"], É:["47070040","0333","2839"],
    X:["0740","0047"], I:["2720","0747","0040"], C:["47070040"], O:["0007474000"],
  };
  [..."PARQUE MÉXICO"].forEach((ch,i) => {
    const x = (i-6)*.356-.11;
    for (const path of letters[ch] ?? []) {
      for (let j = 0; j < path.length-2; j += 2) {
        line(x+Number(path[j])*.055,1.02+Number(path[j+1])*.09,
          x+Number(path[j+2])*.055,1.02+Number(path[j+3])*.09,.073,.075,cream);
      }
    }
  });
}

function foro(THREE: Three, context?: V2BuildContext) {
  const k = new Model();
  const sand = 0xe5d8be, rose = 0xc39779, jade = 0x286862, ochre = 0xe8a34d;
  k.lathe(0,0,[[15.72,0],[15.72,.16]],60,shadow);
  k.lathe(0,0,[[15.72,.16],[0,.16]],60,0xcdbba3,PAVERS);
  for (const r of [5.8,6.1,10.8,11.2,15.2]) k.lathe(0,0,[[r+.12,.17],[r,.17]],60,rose);
  // Radial inlays in the dance floor and a broad, round stage apron.
  for (let i = 0; i < 24; i++) {
    const a = TAU*i/24, r = i%2 ? 3.85 : 5.5;
    k.face(i%2 ? stone : rose,0,[0,.181,0],[r*sin(a-.078),.181,r*cos(a-.078)],
      [r*sin(a+.078),.181,r*cos(a+.078)]);
  }
  for (let i = 0; i < 5; i++) {
    const r = 7.88-i*.36, y = .16+i*.18;
    k.lathe(0,-7.65,[[r,y],[r,y+.18],[i === 4 ? 0 : r-.37,y+.18]],44,i === 4 ? stone : sand,WASH);
  }
  for (const s of sides) {
    const start = s > 0 ? .54 : -2.55, end = s > 0 ? 2.55 : -.54;
    // Two concentric colonnades carry open rafters with projecting ends.
    for (const r of [11.93,14.57]) {
      k.arc(0,0,r-.27,r+.27,4.29,4.84,start,end,20,sand,WASH);
      k.arc(0,0,r-.31,r+.31,4.8,4.95,start,end,20,limestone);
      for (let j = 0; j <= 8; j++) {
        const a = start + (end-start)*j/8, x = r*sin(a), z = r*cos(a);
        k.box(x,.51,z,.86,.7,.86,rose,WASH,a);
        k.box(x,2.52,z,.5,3.42,.5,sand,WASH,a);
        k.box(x,4.15,z,.74,.35,.74,limestone,WASH,a);
        k.box(x,4.01,z,.59,.12,.59,jade,0,a);
        if (r > 13) {
          const { rect } = inlay(k,x,z,a);
          rect(0,2.38,.24,2.75,.265,jade);
          rect(0,3.42,.13,.4,.279,ochre);
        }
        if (r < 13) {
          k.box((r-.304)*sin(a),1.32,(r-.304)*cos(a),.18,.67,.11,opal,LIGHT,a);
        }
      }
    }
    for (let i = 0; i <= 32; i++) {
      const a = start + (end-start)*i/32, r = 13.25;
      k.box(r*sin(a),5.08,r*cos(a),i%4 ? .2 : .39,.32,4.45,limestone,WASH,a);
      if (!(i%4)) k.ball(r*sin(a),4.58,r*cos(a),.237,7,4,opal,LIGHT,1.26);
    }
    // Curved audience benches with openings at the central aisle.
    for (let j = 0; j < 3; j++) {
      const r = 7.35 + j*1.23;
      k.arc(0,0,r,r+.65,.16,.58+j*.15,s>0 ? .14 : -1.37,s>0 ? 1.37 : -.14,12,j%2 ? jade : rose,WASH);
      k.arc(0,0,r-.07,r+.72,.58+j*.15,.7+j*.15,s>0 ? .14 : -1.37,s>0 ? 1.37 : -.14,12,sand);
    }
  }

  // The five stage pylons fan out in plan. Each bears a recessed painted
  // panel with sunbeams, stepped shoulders and three raised vertical ribs.
  for (let i = -2; i <= 2; i++) {
    const a = -i*.355, x = -11.85*sin(a), z = -11.85*cos(a), top = 10 - .43*Math.abs(i);
    const at = (u: number, y: number, d: number): Point =>
      [x+u*cos(a)+d*sin(a),y,z-u*sin(a)+d*cos(a)];
    const block = (u: number, y: number, d: number, w: number, h: number, depth: number,
        color: number, surface = WASH) => k.box(...at(u,y,d),w,h,depth,color,surface,a);
    block(0,.68,0,3.22,1.04,1.89,rose);
    block(0,top/2,0,2.62,top-1.4,1.24,sand);
    block(0,top-.54,0,2.14,.43,1.32,stone);
    block(0,top-.19,0,1.56,.38,1.38,limestone);
    // The passport approach sees the back of the stage above the pergola.
    const back = inlay(k,x,z,a+PI), crown = top-.9;
    back.rect(0,(crown+1.35)/2,2.08,crown-1.35,.636,jade);
    for (const s of sides) {
      back.line(s*.86,crown-.25,0,crown-1.34,.14,.655,ochre);
      back.line(s*.86,crown-.86,0,crown-1.95,.14,.655,rose);
      back.rect(s*.73,(crown-.25)/2,.11,crown-3.43,.653,limestone);
    }
    back.rect(0,crown-.53,.28,.72,.656,opal);
    back.rect(0,(crown-.72)/2,.16,crown-3.9,.653,ochre);
    for (const u of [-.48,0,.48]) block(u,top-1.16,.73,.18,1.84,.23,limestone);
    block(0,4.21,.65,2.04,5.42,.1,jade);
    for (const s of sides) block(s*1.12,4.37,.73,.14,5.94,.25,limestone);
    const sun = at(0,3.05,.726);
    for (let j = 0; j < 8; j++) {
      const u = -1+j*.25;
      k.face(j%2 ? 0xb95638 : ochre,WASH,sun,at(u+.205,6.86,.726),at(u,6.86,.726));
    }
    for (let j = 0; j < 14; j++) {
      const rim = (t: number) => at(.55*cos(t),3.05+.55*sin(t),.754);
      k.face(0xf7c968,WASH,at(0,3.05,.754),rim(j*TAU/14),rim((j+1)*TAU/14));
    }
    for (let j = 0; j < 3; j++) block(0,1.76+j*.22,.74,1.94-.37*j,.125,.08,ochre);
    block(0,1.31,1.02,1.74,.15,.22,opal,LIGHT);
  }
  k.arc(0,0,11.54,12.06,6.99,7.47,PI-.75,PI+.75,20,sand,WASH);
  k.arc(0,0,11.46,11.55,7.09,7.19,PI-.75,PI+.75,20,opal,LIGHT);
  const stageCount = k.idx.length;
  if (context?.game) parqueMexico(k);
  const model = assemble(THREE,"Foro Lindbergh · Parque México",k,0);
  if (stageCount !== k.idx.length) {
    // Opposite ends of the park. Preserve one draw without submitting the
    // whole theatre when only the mural faces the arrival camera.
    const mesh = model.group.children[0] as import("three").Mesh, geo = mesh.geometry;
    const stage = new THREE.Sphere(new Vector3(0,5,0),17);
    const mural = new THREE.Sphere(new Vector3(panelX,3.72,panelZ),5.2);
    const view = new THREE.Frustum(), clip = new THREE.Matrix4(), total = geo.index!.count;
    const select = (camera: import("three").Camera) => {
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
      view.setFromProjectionMatrix(clip);
      const start = view.intersectsSphere(stage) ? 0 : stageCount;
      const end = view.intersectsSphere(mural) ? total : stageCount;
      geo.setDrawRange(start,end-start);
    };
    mesh.onBeforeRender = (_renderer,_scene,camera) => select(camera);
    mesh.onBeforeShadow = (_renderer,_object,_camera,light) => select(light);
    mesh.onAfterRender = mesh.onAfterShadow = () => geo.setDrawRange(0,Infinity);
  }
  return model;
}

function basurto(THREE: Three) {
  const k = new Model();
  const cream = 0xf1dfba, clay = 0xb8593e, oxblood = 0x823d2d, ivory = 0xffebcb;
  const pitch = 2.8, lobby = 4.1, roof = lobby + 13*pitch;
  k.box(0,.17,0,26.4,.34,26.6,shadow);
  k.box(0,2.18,0,24.8,3.68,23.7,oxblood,WASH);
  k.box(0,4,0,25.5,.34,24.3,cream);
  for (let i = -4; i <= 4; i++) {
    k.window(i*2.62,2.1,11.86,2.42,3.37,0,i);
    k.box(i*2.62+1.31,2.1,11.98,.18,3.6,.38,stone,WASH);
  }
  k.box(0,3.42,13.49,7.25,.42,3.58,clay,WASH);
  k.box(0,3.28,15.31,7.28,.13,.12,opal,LIGHT);
  for (const s of sides) k.box(s*3.23,1.89,14.56,.31,3.12,.31,gilt,BRONZE);

  // Lobby plus thirteen apartment floors. Shorter bays retreat on both
  // street fronts, leaving terraces below the central stair tower.
  const bay = (x: number, w: number, front: number, back: number, floors: number, color: number) => {
    const h = floors*pitch, z = (front+back)/2;
    k.box(x,lobby+h/2,z,w,h,front-back,color);
    k.box(x,lobby+h+.16,z,w+.23,.32,front-back+.25,ivory);
    k.box(x,lobby+h+.39,z,w-.13,.16,front-back-.14,clay);
  };
  bay(0,7.2,12.2,-12.81,13,cream);
  for (const s of sides) {
    for (let i = 0; i < 4; i++) k.window(s*12.4,2.04,i*5.6-8.4,4.1,2.73,s*PI/2,6*s+i);
    for (let i = 0; i < 3; i++) k.window(s*(1.97+4*i),2.04,-11.85,3.25,2.73,PI,13*s+i);
    for (const z of [-7.7,0,7.7]) k.window(s*3.6,roof-1.42,z,3.3,1.76,s*PI/2,15*s+z);
    bay(s*5.08,2.96,10.85,-12.15,12,clay);
    bay(s*9.38,5.64,7.8,-10.7,10,cream);
    const tall = 12*pitch, wing = 10*pitch;
    for (const x of [3.83,6.3]) k.box(s*x,lobby+tall/2,11,.33,tall,.48,cream,WASH);
    for (const z of [-8.88,-4.68,-.48,3.72]) {
      k.box(12.26*s,lobby+wing/2,z,.15,wing,3.53,clay);
    }
    k.box(s*3.25,lobby+13*pitch/2,12.42,.42,13*pitch,.69,clay,WASH);
    k.box(s*1.32,lobby+13*pitch/2,12.42,.32,13*pitch,.73,ivory,WASH);

    // Curved cantilever slabs and solid parapets wrap the street corners.
    const cx = s*9.15, cz = 7.8;
    k.lathe(cx,cz,[[2.67,lobby],[2.67,lobby+wing],[0,lobby+wing]],16,clay,0,PI/16);
    for (let f = 0; f < 13; f++) {
      const y = lobby + f*pitch, seed = f*17 + s*41;
      k.window(s*2.29,y+1.46,12.2,1.39,1.97,0,seed);
      k.window(s*1.73,y+1.55,-12.81,2.23,1.65,PI,seed+1);
      if (f >= 12) continue;
      k.window(s*5.07,y+1.4,10.85,1.9,2.17,0,seed+2);
      k.window(s*5.07,y+1.53,-12.15,1.81,1.61,PI,seed+3);
      if (f >= 10) {
        for (const z of [-9,-4.5,0,4.5,8.8]) k.window(s*6.56,y+1.4,z,2.67,1.9,s*PI/2,seed+z);
        continue;
      }
      for (let i = 0; i < 4; i++) {
        const z = -8.88+i*4.2;
        k.window(12.34*s,y+1.46,z,3.14,1.72,s*PI/2,seed+4+i);
      }
      for (const x of [7.99,10.65]) k.window(s*x,y+1.4,-10.7,2.05,1.73,PI,seed+x);
      for (let i = -2; i <= 4; i++) {
        const a = s*i*PI/8;
        k.window(cx+2.625*sin(a),y+1.37,cz+2.625*cos(a),.97,2.19,a,seed+8);
      }
      const start = s>0 ? -PI/4 : -PI/2, end = s>0 ? PI/2 : PI/4;
      k.arc(cx,cz,2.54,3.98,y,y+.2,start,end,9,ivory);
      k.arc(cx,cz,3.73,3.95,y+.19,y+.89,start,end,9,cream);
      const rail: Point[] = [];
      for (let i = 0; i <= 9; i++) {
        const a = start+(end-start)*i/9;
        rail.push([cx+3.85*sin(a),y+1.07,cz+3.85*cos(a)]);
        if (!(i%3)) k.box(cx+3.85*sin(a),y+.98,cz+3.85*cos(a),.064,.19,.064,iron);
      }
      k.pipe(rail,.05,.05,5,iron,BRONZE);
    }
  }
  k.box(0,(lobby+roof)/2,12.27,2.3,roof-lobby,.21,oxblood);
  for (let f = 0; f < 13; f++) {
    k.window(0,lobby+pitch*(f+.5),12.38,1.91,2.58,0,f+25);
  }
  // Stepped penthouse with a fluted central crest.
  k.box(0,roof+.81,1,5.42,1.32,15.4,clay);
  k.box(0,roof+1.57,1,5.69,.22,15.68,cream);
  for (let i = -2; i <= 2; i++) {
    const h = 2.31-.38*Math.abs(i);
    k.box(.46*i,roof+h/2,12.17,.33,h,1.05,ivory,WASH);
    k.box(.46*i,roof+h-.15,12.73,.19,.14,.08,opal,LIGHT);
  }
  return assemble(THREE,"Edificio Basurto",k,-52*PI/180);
}

// Ground-floor rejas, with matching brass bosses and leaded fanlights on
// the two gables and the three street-facing facets of the oriel.
function reja(k: Model, x: number, z: number, yaw: number, half: number) {
  const { rect, line } = inlay(k,x,z,yaw);
  const black = 0x192828, brass = 0xe4ac5c;
  rect(0,1.69,2*half,.12,.071,black);
  rect(0,3.17,2*half,.11,.071,black);
  for (const s of sides) {
    const u = half*s;
    rect(u,2.67,.102,2.18,.068,black);
    rect(u,2.67,.043,2.13,.083,brass);
    rect(.5*u,2.43,.047,1.42,.079,black);
    for (const t of sides) {
      line(.5*u,2.43+.56*t,.078*u,2.43,.06,.092,black);
      line(.5*u,2.43+.56*t,.922*u,2.43,.06,.092,black);
    }
    rect(.5*u,2.43,.135,.135,.104,brass);
    line(0,3.21,.91*u,3.66,.068,.081,brass);
    line(0,3.21,.31*u,3.66,.068,.081,brass);
  }
  rect(0,3.22,.19,.17,.096,brass);
}

function brujas(k: Model) {
  const brick = 0xb64c37, clinker = 0x83382e, slate = 0x354754, trim = 0xc68f68;
  k.box(0,.48,-1.7,28.9,.96,19.5,shadow);
  k.box(0,7.6,-1.7,28,13.4,18.8,brick,BRICK);
  for (const y of [1,4.34,7.67,11,14.33]) {
    k.box(0,y,-1.7,28.45,.24,19.18,y === 1 ? stone : trim,WASH);
  }
  k.box(0,14.58,-1.7,28.87,.32,19.58,stone,WASH);
  // Hipped slate roof with two projecting gables facing the square.
  for (const s of sides) {
    k.face(slate,0,[-14.52*s,14.74,-1.7+9.86*s],[14.52*s,14.74,-1.7+9.86*s],
      [10.32*s,18.69,-1.7],[-10.32*s,18.69,-1.7]);
    k.face(slate,0,[14.52*s,14.74,-1.7+9.86*s],[14.52*s,14.74,-1.7-9.86*s],[10.32*s,18.69,-1.7]);
    const x = s*8.72, top: Point = [x,19.2,8.65];
    k.box(x,7.72,7.98,5.56,14.1,1.14,clinker,BRICK);
    k.face(brick,BRICK,[x-2.78,14.74,8.55],[x+2.78,14.74,8.55],[x,19.2,8.55]);
    for (const j of sides) {
      const base: Point = [x+j*3.02,14.72,8.83];
      const ridge: Point = [x,19.2,-1.7], eave: Point = [base[0],14.72,-1.7];
      if (j > 0) k.face(slate,0,base,eave,ridge,top);
      else k.face(slate,0,top,ridge,eave,base);
      k.pipe([base,top],.17,.16,6,stone,WASH);
      k.box(x+j*2.77,8.01,8.6,.26,13.57,.27,trim,WASH);
    }
    k.disc(x,16.41,8.59,.84,16,stone,WASH);
    k.disc(x,16.41,8.61,.63,16,0x658081,AMBER);
    k.box(x,16.41,8.65,.085,1.28,.09,iron);
    k.box(x,16.41,8.65,1.28,.085,.09,iron);
    k.box(11.83*s,17.31,-4.7,.9,3.94,1.12,brick,BRICK);
    k.box(11.83*s,19.34,-4.7,1.17,.24,1.38,stone);
    for (let f = 0; f < 4; f++) {
      const y = 2.64 + f*3.33;
      for (let i = 0; i < 4; i++) {
        const u = s*[4.39,7.59,9.85,12.73][i], z = i === 1 || i === 2 ? 8.56 : 7.71;
        k.window(u,y,z,1.5,2.36,0,13*f+s*i);
        if (!f && (i === 1 || i === 2)) reja(k,u,z,0,.73);
        k.box(u,y+1.26,z+.13,1.84,.17,.31,stone,WASH);
        k.box(u,y-1.23,z+.13,1.83,.13,.34,trim);
        k.box(u,y+1.35,z+.21,.35,.38,.17,limestone);
      }
      for (let i = 0; i < 6; i++) {
        k.window(14*s,y,-9.56+3.12*i,1.58,2.23,s*PI/2,23*f+7*s+i);
      }
      for (let i = 0; i < 5; i++) k.window(s*(1.4+i*2.8),y,-11.1,1.57,2.27,PI,37*f+9*s+i);
      if (!f) continue;
      k.box(x,y-1.26,9.08,5,.2,1.18,stone,WASH);
      k.box(x,y-.33,9.58,4.91,.095,.095,iron);
      for (let j = -7; j <= 7; j++) k.box(x+j*.344,y-.75,9.58,.05,.84,.05,iron);
      for (const j of sides) k.box(x+2.41*j,y-.33,9.06,.09,.09,1.1,iron);
    }
  }

  // Faceted oriel and the paired attic windows beneath the witch's hat.
  const z = 8.36, turn = PI/8;
  k.lathe(0,z,[[3.53,0],[3.53,1.08],[3.23,1.26]],8,shadow,WASH,turn);
  k.lathe(0,z,[[3.23,1.26],[3.23,17.64]],8,brick,ORIEL,turn);
  for (const y of [4.28,7.61,10.94,14.27,17.49]) {
    k.lathe(0,z,[[3.22,y-.24],[3.48,y-.06],[3.48,y+.1],[3.22,y+.16]],8,trim,WASH,turn);
  }
  for (let i = -2; i <= 2; i++) {
    const a = i*PI/4, x = 3*sin(a), v = z+3*cos(a);
    if (Math.abs(i) < 2) reja(k,x,v,a,.87);
    for (let f = 0; f < 5; f++) {
      if (!i && f === 4) continue;
      k.window(x,2.68+3.33*f,v,1.77,2.2,a,7*f+i);
    }
    if (!i) continue;
    k.box(x,15.84,v,2.37,.15,.37,stone,WASH,a);
  }
  for (const s of sides) {
    k.window(.63*s,15.91,z+3,.95,1.69,0,6);
    k.box(.63*s,16.86,z+3.1,1.21,.18,.33,limestone,WASH);
  }
  k.face(stone,WASH,[-.31,14.39,z+3],[.31,14.39,z+3],[0,14.15,z+4.09]);
  for (const s of sides) {
    const tip: Point = [0,14.15,z+4.09], bridge: Point = [0,16.55,z+3.09];
    const cheek: Point = [.31*s,14.39,z+3];
    if (s > 0) k.face(trim,WASH,tip,cheek,bridge);
    else k.face(trim,WASH,tip,bridge,cheek);
  }
  k.lathe(0,z,[[3.23,17.62],[4.03,17.95],[4.03,18.16],[3.01,18.91],[.19,25.23],[0,25.23]],8,slate,0,turn);
  for (let i = 0; i < 8; i++) {
    const a = i*TAU/8+turn;
    k.pipe([[4.03*cos(a),18.16,z+4.03*sin(a)],[3.02*cos(a),18.91,z+3.02*sin(a)],
      [0,25.54,z]],.084,.035,5,0x76908b,BRONZE);
  }
  k.ball(0,25.38,z,.22,8,4,gilt,BRONZE);
  k.lathe(0,z,[[.088,25.4],[0,26.22]],6,iron,BRONZE);
}

function david(k: Model) {
  k.lathe(0,0,[[14,0],[14,.21],[13.5,.21],[13.5,.42],[13.12,.42],[13.12,.77],
    [12.69,.77],[12.69,.5]],48,stone,WASH);
  k.lathe(0,0,[[2.62,.54],[2.62,.92],[2.03,.92],[2.03,1.16],[1.44,1.34],
    [1.28,2.94],[1.89,3.14],[1.89,3.37],[0,3.37]],16,shadow,WASH);
  k.box(0,3.43,0,2.21,.18,1.72,bronze,BRONZE);
  k.box(0,2.19,1.39,1.08,.61,.09,bronze,BRONZE);
  // Weight on the straight right leg. The sling passes over the raised
  // left shoulder and down the back to the lowered right hand.
  for (const s of sides) {
    const x = s > 0 ? .54 : -.26, z = s > 0 ? .28 : 0;
    k.ball(x,3.59,z+.1,.212,7,4,patina,BRONZE,.55);
    k.pipe([[x,3.59,z],[x-.035,4.27,z-.05],[s*.28,4.67,z+.07]],.123,.185,8,bronze,BRONZE);
    k.ball(s*.28,4.65,z+.07,.196,7,4,patina,BRONZE,1.15);
    k.pipe([[s*.28,4.61,z+.07],[s*.28,5.22,z*.42],[s*.18-.06,5.64,0]],.172,.307,9,patina,BRONZE);
  }
  k.ball(-.05,5.69,0,.458,9,5,bronze,BRONZE,.86);
  k.pipe([[-.06,5.65,0],[.04,6.13,0],[.07,6.62,0],[.05,6.94,0]],.337,.467,10,patina,BRONZE);
  k.ball(.05,6.91,0,.534,10,5,patina,BRONZE,.62);
  k.ball(-.42,6.95,0,.207,7,4,patina,BRONZE);
  k.ball(.47,7,0,.205,7,4,patina,BRONZE);
  k.ball(.83,6.49,.26,.16,6,4,bronze,BRONZE);
  k.pipe([[-.42,6.95,0],[-.61,6.27,-.02],[-.54,5.44,.27]],.195,.115,8,bronze,BRONZE);
  k.ball(-.54,5.4,.27,.153,7,4,patina,BRONZE,1.4);
  k.pipe([[.47,7,0],[.83,6.43,.23],[.82,6.63,.43],[.51,7.22,.31]],.195,.124,7,bronze,BRONZE);
  k.ball(.51,7.23,.31,.152,7,4,patina,BRONZE,1.24);
  k.pipe([[.51,7.23,.31],[.43,7.19,-.21],[-.17,6.39,-.43],[-.54,5.4,.27]],.073,.045,5,recess,BRONZE);
  k.pipe([[.03,7,0],[.09,7.56,0]],.246,.2,8,bronze,BRONZE);
  k.ball(.11,7.72,.045,.333,10,6,patina,BRONZE,1.28);
  k.ball(.07,7.91,-.032,.381,9,5,bronze,BRONZE);
  k.ball(.34,7.71,.285,.079,6,3,bronze,BRONZE,1.48);
  for (let i = 0; i < 10; i++) {
    const a = TAU*i/10;
    k.ball(.07+.316*sin(a),7.93+.068*sin(3*a),-.03+.31*cos(a),.115,6,3,recess,BRONZE);
  }
}

function plaza(THREE: Three, context?: V2BuildContext) {
  const house = new Model(), park = new Model(), finish = material(THREE);
  brujas(house);
  const { group } = assemble(THREE,"Plaza Río de Janeiro · Edificio Río de Janeiro (Casa de las Brujas)",house,-PI/2+.216,finish);
  // The city already places the complete el_david furniture prop west of
  // the house. Keep a self-contained fountain when building in isolation.
  if (!context?.game) david(park);
  park.lathe(0,0,[[12.74,.62],[0,.62]],48,pool,WATER);
  jets(park,12,3.23,7.73,.61,1.34);
  park.lathe(0,0,[[18.9,0],[18.9,.12],[13.97,.12]],56,0xb9aca1,PAVERS);
  for (let i = 0; i < 8; i++) {
    const a = TAU*(i+.5)/8, x = 16.9*sin(a), z = 16.9*cos(a);
    park.arc(0,0,17.65,18.66,.12,.48,a-.24,a+.24,4,shadow);
    park.arc(0,0,17.72,18.59,.48,.78,a-.235,a+.235,4,i%2 ? 0x486944 : 0x638044);
    for (const s of sides) park.box(x+s*cos(a),.33,z-s*sin(a),.29,.41,.67,iron,0,a);
    park.box(x,.58,z,2.66,.15,.67,0x945d3d,0,a);
    park.box(x+.33*sin(a),.93,z+.33*cos(a),2.66,.55,.13,0x9d6946,0,a);
    if (i%2) continue;
    const u = 16.78*sin(a+.18), v = 16.78*cos(a+.18);
    park.lathe(u,v,[[.29,.12],[.21,.68],[.094,.83],[.078,3.63],[.26,3.76]],7,iron,BRONZE);
    park.ball(u,4.03,v,.332,8,5,opal,LIGHT);
  }
  const fountain = new THREE.Mesh(park.geometry(), finish);
  fountain.name = "Plaza Río de Janeiro · David";
  fountain.position.set(759.39-813.93,0,650.61-645.07);
  fountain.castShadow = fountain.receiveShadow = true;
  group.add(fountain);
  return { group };
}

export const landmarks = [
  { id: "fuente_cibeles", replaces: "fuente_cibeles", name: "Fuente de Cibeles", district: "Roma Norte", lat: 19.4197, lon: -99.1636, radius: 12, build: cibeles },
  { id: "foro_lindbergh", replaces: "foro_lindbergh", name: "Foro Lindbergh · Parque México", district: "Condesa", lat: 19.4126, lon: -99.1695, radius: 16, build: foro },
  { id: "edificio_basurto", replaces: "edificio_basurto", name: "Edificio Basurto", district: "Condesa", lat: 19.4119, lon: -99.1704, radius: 19, build: basurto },
  { id: "casa_de_las_brujas", replaces: "casa_de_las_brujas", name: "Plaza Río de Janeiro · Edificio Río de Janeiro (Casa de las Brujas)", district: "Roma Norte", lat: 19.4215, lon: -99.1604, radius: 74, build: plaza },
];

export default landmarks;
