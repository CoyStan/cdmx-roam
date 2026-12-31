import { fitPlates } from "./cdmx_traffic_variants";
// Local metres, +Z forward, +X driver's left. Build once, then join the fleet draw.
import {
  BatchedMesh, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry,
  Group, Matrix3, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector3, type Scene,
} from "three";
import { CATALOG, type Spec, type Vehicle } from "../../drive/catalog";
import type { Fleet, Kind } from "../../drive/fleet";
import { QUAD } from "../../drive/quads";
import { env } from "../../core/env";
import { MOTO } from "../../life/moto";
import { ahorita } from "../../turno/ahorita";

type Point = [number, number, number];
type Pair = [Point, Point];
type Id = "combi" | "trolebus" | "moto" | "bomberos";
type Pivot = "frontLeft" | "frontRight" | "rearLeft" | "rearRight";
type Model = {
  group: Group;
  wheels: Record<Pivot, Group>;
  head: Pair;
  stop: Pair;
  exhaust: Point;
  beacons?: Pair;
  setLadderExtension?: (fraction: number) => void;
};
export type ExtraVehicle = Vehicle & {
  id: Id;
  nameEs: string;
  nameEn: string;
  mass: number; // kg, for consumers that use physical mass
  build: () => Model;
};

const black = 0x151d29, rubber = 0x222634, steel = 0x748699, chrome = 0xdce9ee;
const glass = 0x19394f, sky = 0x49778c, ivory = 0xfff1cf, amber = 0xffa224;
const white = 0xf7fcff, red = 0xe30d27, sides = [1, -1] as const;
const deg = Math.PI / 180;
const finish = { paint: 0, metal: 1, pane: 2, head: 3, stop: 4, cabin: 5, led: 6, red: 7, white: 8, signal: 9, enamel: 10 };
type Finish = keyof typeof finish;

function group(parent: Group, name: string, x = 0, y = 0, z = 0) {
  const part = new Group();
  part.name = name;
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function part(parent: Group, geo: BufferGeometry, color: number, x: number, y: number, z: number, surface: Finish = "paint") {
  const material = new MeshStandardMaterial({
    color, metalness: surface === "metal" ? .64 : .1, roughness: surface === "pane" ? .18 : .42,
  });
  const mesh = new Mesh(geo, material);
  mesh.name = surface;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function box(p: Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number, f?: Finish) {
  return part(p, new BoxGeometry(w, h, d), c, x, y, z, f);
}

// Extruded rounded rectangle. Rotate the local face to form a roof, window or fairing.
function panel(p: Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number, r: number, f?: Finish) {
  const a = w / 2, b = h / 2, s = new Shape();
  s.moveTo(-a + r, -b);
  s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r);
  s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b);
  s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r);
  s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  const geo = new ExtrudeGeometry(s, { depth: d, curveSegments: 2, bevelEnabled: false });
  return part(p, geo.translate(0, 0, -d / 2), c, x, y, z, f);
}

function deck(p: Group, c: number, y: number, z: number, w: number, h: number, d: number, r: number) {
  panel(p, c, 0, y, z, w, d, h, r).rotation.x = -Math.PI / 2;
}

function strut(p: Group, c: number, a: Point, b: Point, w: number, depth = w) {
  const v = new Vector3(...b).sub(new Vector3(...a));
  const m = box(p, c, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, w, v.length(), depth, "metal");
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), v.normalize());
}

function disc(p: Group, c: number, x: number, y: number, z: number, r: number, d: number, f: Finish, front = false, segments = 12) {
  const m = part(p, new CylinderGeometry(r, r, d, segments), c, x, y, z, f);
  if (front) m.rotation.x = Math.PI / 2;
  else m.rotation.z = Math.PI / 2;
}

function pair(x: number, y: number, z: number): Pair { return [[x, y, z], [-x, y, z]]; }

function chassis(id: Id, spec: Spec, head: Pair, stop: Pair, exhaust: Point): Model {
  const root = new Group(), wheels = {} as Record<Pivot, Group>;
  root.name = id;
  const { wheelRadius: r, axles: a } = spec, bike = id === "moto";
  const tire = bike ? .054 : r * .65;
  for (const front of [true, false]) for (const side of sides) {
    const name = (front ? "front" : "rear") + (side > 0 ? "Left" : "Right") as Pivot;
    // A rounded crown keeps the tyre in contact when the scooter banks.
    const wheel = wheels[name] = group(root, name, bike ? 0 : side * (a.face - tire / 2), r, front ? a.front : a.rear);
    const edge = bike ? tire : tire / 2;
    if (!bike) disc(wheel, rubber, 0, 0, 0, r, tire, "paint");
    else if (side === 1) {
      part(wheel, new TorusGeometry(r-tire, tire, 10, 24).rotateY(Math.PI/2), 0x1d1d20, 0, 0, 0);
      disc(wheel, rubber, 0, 0, 0, r - tire, tire * 1.78, "paint");
    }
    disc(wheel, steel, side * edge, 0, 0, a.rim, .014, "metal");
    for (let i = 0; i < 3; i++) {
      box(wheel, chrome, side * (edge + .01), 0, 0, .015, a.rim * 1.8, .033, "metal").rotation.x = i * Math.PI / 3;
    }
    disc(wheel, id === "combi" ? ivory : black, side * (edge + .019), 0, 0, a.rim * .45, .032, "metal");
  }
  return { group: root, wheels, head, stop, exhaust };
}

// Fill the sill between wheel wells, leaving room for the tyres to steer.
function sill(p: Group, spec: Spec, c: number, top: number, bottom: number) {
  const { length, width, axles, wheelRadius: r } = spec, end = length / 2 - .11, gap = r + .065;
  box(p, black, 0, (top + bottom) / 2, 0, width - 1.8 * r, top - bottom, length - .3);
  for (const z of [axles.front, axles.rear]) {
    // A curved sheet around each wheel well hides the square sill corners.
    const arch = new Shape();
    arch.moveTo(-gap, bottom);
    arch.lineTo(-gap, top);
    arch.lineTo(gap, top);
    arch.lineTo(gap, bottom);
    arch.lineTo(r+.038, bottom);
    for (let i = 0; i <= 8; i++) {
      const angle = i * Math.PI / 8;
      arch.lineTo((r+.038) * Math.cos(angle), r + (r+.038)*Math.sin(angle));
    }
    arch.lineTo(-r-.038, bottom);
    for (const side of sides) {
      const geo = new ExtrudeGeometry(arch, { depth: .068, bevelEnabled: false });
      part(p, geo, c, side*(width/2-.034), 0, z).rotation.y = side*Math.PI/2;
    }
  }
  for (const [lo, hi] of [[-end, axles.rear-gap], [axles.rear+gap, axles.front-gap], [axles.front+gap, end]]) {
    box(p, c, 0, (top + bottom) / 2, (hi + lo) / 2, width - .035, top - bottom, hi - lo);
  }
}

function lamps(model: Model, w: number, h: number) {
  for (const [x, y, z] of model.head) box(model.group, white, x, y, z, w, h, .045, "head");
  for (const [x, y, z] of model.stop) box(model.group, red, x, y, z, w * .83, h * 1.25, .045, "stop");
}

// Five-row lettering stays readable without DOM, fonts, atlas slots or additional files.
const letters: Record<string, number[]> = {
  A: [2,5,7,5,5], B: [6,5,6,5,6], C: [7,4,4,4,7], D: [6,5,5,5,6],
  E: [7,4,6,4,7], I: [7,2,2,2,7], J: [7,1,1,5,2], L: [4,4,4,4,7], M: [5,7,7,5,5],
  N: [5,7,7,7,5], O: [7,5,5,5,7], R: [6,5,6,5,5], S: [7,4,7,1,7],
  T: [7,2,2,2,2], "9": [7,5,7,1,7], U: [5,5,5,5,7], X: [5,5,2,5,5], "1": [2,6,2,2,7],
  "0": [7,5,5,5,7], "3": [7,1,7,1,7], "5": [7,4,7,1,7], "4": [5,5,7,1,1], "7": [7,1,2,2,2], K: [5,5,6,5,5], H: [5,5,7,5,5], "/": [1,1,2,4,4],
};
function label(p: Group, text: string, c: number, x: number, y: number, z: number, unit: number, yaw = 0, lit = false) {
  const sign = group(p, text, x, y, z);
  sign.rotation.y = yaw;
  if (p.userData.handlebar) sign.userData.handlebar = true;
  const geo = new BufferGeometry(), pos: number[] = [], indices: number[] = [];
  [...text].forEach((ch, i) => letters[ch]?.forEach((mask, row) => {
    for (let col = 0; col < 3; col++) {
      if (!(mask & (4 >> col))) continue;
      const left = (i * 4 + col - text.length * 2 + .5) * unit, top = (2.5 - row) * unit;
      let run = 1;
      while (col < 2 && mask & (2 >> col)) { col++; run++; }
      const right = left + unit * (run - .05), bottom = top - unit * .95, k = pos.length / 3;
      pos.push(left,bottom,0, right,bottom,0, right,top,0, left,top,0);
      indices.push(k,k+1,k+2, k,k+2,k+3);
    }
  }));
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  part(sign, geo, c, 0, 0, 0, lit ? "led" : "paint");
}

function combi(s: Spec) {
  const m = chassis("combi", s, pair(.61, .87, 2.196), pair(.74, .84, -2.18), [-.61,.23,-2.2]);
  const p = m.group, green = 0x00895e;
  sill(p, s, ivory, .72, .31);
  deck(p, green, .965, 0, 1.8, .5, 4.34, .26);
  deck(p, ivory, 1.565, 0, 1.78, .72, 4.31, .29);
  deck(p, ivory, 1.975, 0, 1.86, .145, 4.39, .32);
  deck(p, 0xfff8e7, 2.08, 0, 1.69, .09, 4.14, .35);
  for (const side of sides) {
    // Split screen with a shallow V and an ivory centre post.
    const wind = panel(p, glass, side*.403, 1.554, 2.158, .746, .574, .039, .104, "pane");
    wind.rotation.y = side * .074;
    strut(p, black, [side*.2,1.31,2.217], [side*.64,1.43,2.18], .026);
    for (const z of [-1.41, -.48, .45, 1.38]) {
      panel(p, glass, side*.89, 1.554, z, .833, .554, .035, .085, "cabin").rotation.y = side*Math.PI/2;
      box(p, sky, side*.909, 1.767, z, .014, .043, .762);
    }
    box(p, chrome, side*.902, 1.159, 0, .025, .034, 3.92, "metal");
    box(p, chrome, side*.912, 1.048, .98, .04, .038, .17, "metal");
    box(p, green, side*.888, .598, .07, .025, .046, 1.606);
    box(p, chrome, side*.954, 1.44, 1.77, .19, .034, .03, "metal");
    box(p, black, side*1.026, 1.503, 1.77, .134, .205, .054);
    disc(p, chrome, side*.61, .87, 2.168, .143, .055, "metal", true);
    disc(p, white, side*.61, .87, 2.201, .109, .027, "head", true);
    disc(p, amber, side*.682, 1.086, 2.174, .049, .034, "signal", true);
    box(p, red, side*.74, .84, -2.176, .129, .23, .056, "stop");
    for (let i = 0; i < 4; i++) box(p, black, side*.905, .805+i*.051, -1.742, .014, .022, .255);
    strut(p, ivory, [0,.701,2.18], [side*.666,1.21,2.18], .055, .022);
    box(p, chrome, side*.672, 2.311, -.22, .035, .036, 2.83, "metal");
    for (const z of [-1.61, -.24, 1.17]) box(p, steel, side*.672, 2.218, z, .034, .224, .036, "metal");
    box(p, ivory, 0, .425, side*2.183, 1.838, .14, .134);
    box(p, chrome, 0, .447, side*2.254, 1.724, .043, .012, "metal");
  }
  for (let i = 0; i < 8; i++) box(p, 0xc28e57, 0, 2.157, i*.39-1.59, 1.38, .045, .116);
  for (const z of [-1.61, 1.17]) box(p, chrome, 0, 2.311, z, 1.36, .035, .035, "metal");
  disc(p, chrome, 0, 1.03, 2.194, .137, .045, "metal", true);
  disc(p, green, 0, 1.03, 2.221, .104, .019, "paint", true);
  for (const side of sides) strut(p, ivory, [0,.973,2.237], [side*.069,1.09,2.237], .026, .012);
  panel(p, glass, 0, 1.54, -2.157, 1.342, .54, .038, .11, "cabin");
  box(p, ivory, 0, .774, -2.175, 1.146, .364, .035);
  label(p, "RUTA 1", green, 0, .78, -2.199, .04, Math.PI);
  label(p, "CDMX", ivory, 0, 1.444, -2.181, .039, Math.PI);
  return m;
}

function trolebus(s: Spec) {
  const m = chassis("trolebus", s, pair(.911,.762,5.851), pair(1.073,.867,-5.85), [0,-2,0]);
  const p = m.group, blue = 0x0755d4, cyan = 0x16e4f4, navy = 0x0a223f;
  sill(p, s, blue, 1.065, .254);
  deck(p, blue, 1.22, 0, 2.55, .333, 11.7, .198);
  deck(p, navy, 2.19, 0, 2.53, 1.63, 11.65, .23);
  deck(p, blue, 3.089, 0, 2.55, .202, 11.7, .257);
  deck(p, white, 3.205, 0, 2.41, .064, 11.54, .22);
  panel(p, glass, 0, 1.928, 5.827, 2.253, 1.511, .032, .17, "pane");
  panel(p, glass, 0, 2.128, -5.828, 2.18, 1.267, .03, .17, "pane");
  box(p, black, 0, 2.835, 5.834, 2.218, .329, .036);
  label(p, "EJE CENTRAL", 0xffba43, 0, 2.835, 5.858, .046, 0, true);
  label(p, "STE", white, 0, .791, 5.804, .068);
  box(p, cyan, 0, 1.039, 5.802, 1.72, .043, .024);
  box(p, navy, 0, .51, 5.804, 1.583, .096, .029);
  label(p, "EJE CENTRAL", cyan, 0, 2.587, -5.849, .042, Math.PI, true);
  label(p, "STE", white, 0, 1.209, -5.86, .049, Math.PI);
  for (const side of sides) {
    for (let i = 0; i < 8; i++) {
      const z = i*1.39 - 4.865;
      const door = side < 0 && (i === 0 || i === 3 || i === 7);
      if (door) {
        box(p, black, -1.272, 1.583, z, .038, 2.636, 1.365);
        for (const half of sides) {
          box(p, glass, -1.296, 1.652, z + half*.329, .021, 2.375, .582, "pane");
          box(p, cyan, -1.31, 1.296, z + half*.329, .014, .112, .582);
        }
      } else {
        box(p, glass, side*1.266, 2.17, z, .023, 1.33, 1.318, "pane");
        box(p, sky, side*1.281, 2.714, z, .009, .089, 1.318);
        box(p, cyan, side*1.28, 1.334, z, .024, .139, 1.392);
        box(p, white, side*1.28, 1.194, z, .023, .062, 1.392);
      }
    }
    const badgeZ = side === 1 ? .093 : 1.789;
    label(p, "STE", white, side*1.267, .726, badgeZ, .08, side*Math.PI/2);
    label(p, "CDMX", cyan, side*1.267, .717, badgeZ - 1.245, .052, side*Math.PI/2);
    strut(p, cyan, [side*1.269,.329,-2.18], [side*1.269,1.204,-1.696], .115, .021);
    box(p, navy, side*1.062, .855, -5.814, .389, .402, .085);
    box(p, black, side*.912, .755, 5.779, .532, .28, .132);
    box(p, cyan, side*.911, .918, 5.844, .52, .044, .019, "led");
    box(p, amber, side*1.089, 1.113, -5.849, .173, .07, .035, "signal");
    box(p, navy, side*1.344, 2.725, 5.323, .307, .084, .08);
    box(p, blue, side*1.479, 2.484, 5.338, .16, .492, .205);
    strut(p, black, [side*.66,1.268,5.857], [side*.233,1.846,5.857], .039);
    // Insulators, shoe and two trailing collector poles.
    const x = side*.49;
    box(p, steel, x, 3.393, -.787, .333, .329, .922, "metal");
    strut(p, black, [x,3.514,-.64], [side*.704,4.878,-5.535], .078);
    strut(p, cyan, [x,3.51,-.64], [side*.556,3.924,-2.11], .095);
    box(p, chrome, side*.704, 4.897, -5.535, .14, .08, .46, "metal");
    strut(p, steel, [side*.704,4.871,-5.535], [side*.82,3.237,-5.679], .024);
  }
  box(p, white, 0, 3.4, 2.633, 1.972, .347, 4.22);
  for (let i = 0; i < 7; i++) box(p, steel, 0, 3.582, 1.325 + i*.443, 1.56, .028, .214);
  for (const side of sides) box(p, navy, 0, .363, side*5.814, 2.393, .184, .172);
  for (let i = 0; i < 4; i++) box(p, navy, 0, .579+i*.1, -5.799, 1.433, .059, .04);
  lamps(m, .39, .115);
  return m;
}

// Join rounded cross-sections instead of stacking boxy panels. Keep a
// separate cap normal so the seat and box lid have a crisp rolled edge.
function mould(p: Group, color: number, sections: [number, number, number, number, number][], surface?: Finish) {
  const vertices: number[] = [], indices: number[] = [], count = 16;
  for (const [y, z, w, d, r] of sections) {
    const start = vertices.length / 3;
    for (let i = 0; i < count; i++) {
      const corner = i >> 2, a = (corner + i%4/3)*Math.PI*.5;
      const x = (corner < 2 ? 1 : -1)*(w*.5 - r);
      const depth = (corner === 0 || corner === 3 ? 1 : -1)*(d*.5 - r);
      vertices.push(x+r*Math.sin(a), y, z+depth+r*Math.cos(a));
      if (!start) continue;
      const k = start+i, next = start + (i+1)%count;
      indices.push(k-count,next-count,k, next-count,next,k);
    }
  }
  for (const end of [0,sections.length-1]) {
    const start = vertices.length/3;
    vertices.push(...vertices.slice(end*count*3,(end+1)*count*3));
    for (let i=1; i<count-1; i++) indices.push(start,start+i+(end?0:1),start+i+(end?1:0));
  }
  const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3)).setIndex(indices);
  g.computeVertexNormals();
  part(p, g, color, 0, 0, 0, surface);
}

function fender(p: Group, color: number, z: number, r: number, front: boolean) {
  const arc = front ? 2.05 : 2.56, tube = r + .053, segments = 16;
  const geo = new TorusGeometry(tube, .038, 8, segments, arc), pos = geo.attributes.position;
  for (let i=0; i<pos.count; i++) {
    const k = i % (segments+1), a = arc*k/segments;
    const fade = k === 0 || k === segments ? 0 : 1;
    const x = tube*Math.cos(a), y = tube*Math.sin(a);
    pos.setXYZ(i, x+(pos.getX(i)-x)*fade, y+(pos.getY(i)-y)*fade, pos.getZ(i)*2.53*fade);
  }
  geo.rotateZ(Math.PI*.5 - arc*.5 + (front ? -.075 : .26)).rotateY(Math.PI/2);
  part(p, geo, color, 0, r, z, "enamel").userData.fender = front;
}

function deliveryCase(p: Group) {
  const graphite = 0x302f34, trim = 0x1c1b20;
  // Insulated carrier with a rolled lid, carry handle, woven webbing,
  // twin buckles and a continuous reflective band for the night ride.
  deck(p, trim, .826, -.703, .49, .038, .487, .055);
  deck(p, graphite, 1.011, -.703, .498, .342, .466, .049);
  deck(p, 0xe1d4b8, .947, -.703, .503, .038, .47, .05);
  deck(p, trim, 1.175, -.703, .515, .067, .483, .055);
  mould(p, 0x48454a, [
    [1.202,-.703,.514,.48,.055], [1.215,-.703,.506,.474,.052],
    [1.223,-.703,.486,.451,.054], [1.228,-.703,.412,.384,.067],
  ]);
  deck(p, 0xfca432, 1.193, -.703, .518, .012, .486, .055);
  box(p, trim, 0, 1.243, -.703, .136, .018, .034);
  for (const side of sides) {
    box(p, trim, side*.064, 1.234, -.703, .019, .022, .034);
    box(p, trim, side*.181, 1.027, -.938, .027, .33, .014);
    box(p, steel, side*.181, 1.113, -.948, .036, .042, .012, "metal");
    box(p, trim, side*.181, 1.114, -.955, .024, .023, .005);
    label(p, "AHORITA", ivory, side*.253, 1.057, -.703, .011, side*Math.PI/2);
  }
  const decal = ahorita.map(points => {
    const s = new Shape();
    points.forEach(([x,y], i) => i === 0 ? s.moveTo(x,-y) : s.lineTo(x,-y));
    return s;
  });
  const logo = new ShapeGeometry(decal).translate(-15,16,0).scale(.0085,.0085,1);
  part(p, logo, 0xffbf00, 0, 1.056, -.941).rotation.y = Math.PI;
}

// A low, padded camera case with a cognac leather flap, brass fasteners
// and a chrome luggage rail. Leave the tail lamp and plate unobstructed.
function photoCase(p: Group) {
  const leather = 0x783d29, canvas = 0xc08a50, brass = 0xf6bd5a, ink = 0x112b41;
  mould(p, ink, [[.81,-.707,.46,.422,.056], [.843,-.707,.472,.432,.061]]);
  mould(p, canvas, [
    [.84,-.706,.415,.343,.046], [.865,-.706,.451,.379,.053],
    [.986,-.706,.453,.38,.045], [1.036,-.706,.426,.36,.042],
  ]);
  mould(p, leather, [
    [.989,-.706,.463,.387,.045], [1.041,-.706,.46,.386,.046],
    [1.066,-.706,.433,.367,.05], [1.075,-.706,.38,.315,.052],
  ]);
  box(p, leather, 0, 1.104, -.706, .148, .022, .036);
  for (const side of sides) {
    const x = side*.159;
    box(p, brass, side*.066, 1.087, -.706, .016, .034, .031, "metal");
    box(p, leather, x, .936, -.898, .031, .15, .011);
    box(p, brass, x, .954, -.906, .041, .039, .009, "metal");
    box(p, ink, x, .952, -.912, .019, .009, .004);
    strut(p, chrome, [side*.208,.819,-.53], [side*.249,.881,-.61], .017);
    strut(p, chrome, [side*.249,.881,-.61], [side*.249,.881,-.941], .017);
    label(p, "35", ink, side*.228, .944, -.707, .014, side*Math.PI/2);
  }
  box(p, chrome, 0, .881, -.941, .515, .017, .017, "metal");

  // Match the concentric rings on Foto Roma’s printed edition. Flat
  // vector shapes keep the badge legible without another texture.
  const badge = group(p, "Foto Roma · 35 mm", 0, .968, -.904);
  badge.rotation.y = Math.PI;
  const camera = new Shape();
  camera.moveTo(-.102,-.061);
  camera.lineTo(.102,-.061); camera.lineTo(.102,.038);
  camera.lineTo(.045,.038); camera.lineTo(.028,.059);
  camera.lineTo(-.028,.059); camera.lineTo(-.045,.038);
  camera.lineTo(-.102,.038); camera.closePath();
  part(badge, new ShapeGeometry(camera), brass, 0, 0, 0);
  for (const [i, color] of [ink,0xd83b2f,ivory,ink].entries()) {
    part(badge, new CircleGeometry(.054-i*.011, 20), color, 0, -.002, .002+i*.0015);
  }
}

function moto(s: Spec) {
  const m = chassis("moto", s, pair(.044,1.071,.645), pair(.057,.676,-.964), [-.201,.278,-.87]);
  const p = m.group, orange = 0xff650d, graphite = 0x302f34, trim = 0x1c1b20;
  deck(p, graphite, MOTO.footboard - .045, .05, .412, .09, .777, .106);
  mould(p, orange, [
    [.35,-.377,.272,.491,.125], [.38,-.420,.385,.623,.183],
    [.452,-.454,.463,.728,.214], [.531,-.471,.482,.773,.223],
    [.614,-.479,.453,.753,.201], [.684,-.452,.365,.697,.169],
  ], "enamel");
  mould(p, trim, [
    [.649,-.341,.354,.661,.161], [.665,-.337,.394,.697,.187],
    [.722,-.331,.413,.727,.196], [.761,-.318,.392,.705,.173],
    [.789,-.316,.371,.666,.152], [.807,-.314,.314,.607,.121],
  ]);
  mould(p, orange, [
    [.236,.371,.322,.136,.061], [.269,.391,.386,.177,.084],
    [.349,.414,.408,.19,.089], [.649,.46,.43,.213,.096],
    [.827,.472,.405,.184,.089], [.952,.476,.331,.16,.077],
    [1.014,.477,.219,.113,.052],
  ], "enamel");
  panel(p, ivory, 0, .696, .563, .215, .457, .026, .094).rotation.x = .047;
  panel(p, trim, 0, .787, .584, .104, .074, .013, .031).rotation.x = .047;
  box(p, chrome, 0, .787, .594, .087, .013, .01);
  fender(p, orange, s.axles.front, s.wheelRadius, true);
  fender(p, orange, s.axles.rear, s.wheelRadius, false);
  box(p, trim, 0, .51, -.919, .236, .135, .036);
  panel(p, trim, 0, .676, -.921, .274, .17, .064, .056);
  panel(p, red, 0, .676, -.96, .232, .13, .033, .044, "stop");

  // Mirror stalks, grips, headlight and dashboard share the steering stem.
  const bar = group(p, "manubrio");
  bar.userData.handlebar = true;
  panel(bar, orange, 0, 1.052, .489, .418, .154, .131, .071, "enamel");
  disc(bar, trim, 0, 1.071, .531, .128, .176, "paint", true, 24);
  disc(bar, chrome, 0, 1.071, .624, .116, .028, "metal", true);
  disc(bar, ivory, 0, 1.071, .644, .103, .014, "head", true);
  const clock = group(p, "tablero", 0, MOTO.dialY, MOTO.dialZ);
  clock.userData.handlebar = true;
  clock.rotation.x = MOTO.dialTilt;
  disc(clock, trim, 0, 0, 0, .087, .044, "paint", true, 28);
  disc(clock, chrome, 0, 0, -.024, .074, .008, "metal", true, 28);
  disc(clock, graphite, 0, 0, -.029, .068, .005, "pane", true, 28);
  for (let i = -4; i <= 4; i++) {
    const a = i * .53;
    box(clock, i < -2 ? amber : ivory, .054*Math.sin(a), .054*Math.cos(a), -.033, .004, .012, .002, "led").rotation.z = -a;
    if (i < 4) {
      const half = a+.265;
      box(clock, steel, .058*Math.sin(half), .058*Math.cos(half), -.033, .002, .006, .002, "led").rotation.z = -half;
    }
  }
  label(clock, "0", ivory, .033, -.018, -.033, .002, Math.PI, true);
  label(clock, "70", ivory, 0, .035, -.033, .002, Math.PI, true);
  label(clock, "140", amber, -.031, -.018, -.033, .002, Math.PI, true);
  label(clock, "KM/H", steel, 0, -.038, -.033, .0016, Math.PI, true);
  box(clock, orange, 0, .021, -.036, .005, .059, .003, "led").userData.needle = true;
  disc(clock, chrome, 0, 0, -.038, .009, .005, "metal", true);
  for (const side of sides) {
    const x = side*.095;
    strut(p, chrome, [x,.235,.7], [x,.966,.473], .038);
    strut(p, trim, [x,.235,.7], [x,.491,.62], .057);
    strut(p, steel, [x,.235,-.696], [x,.352,-.098], .064);
    strut(p, chrome, [x,.235,-.696], [x,.632,-.496], .036);
    strut(bar, steel, [side*.127,1.053,.477], [side*.273,MOTO.gripY,MOTO.gripZ], .033);
    disc(bar, rubber, side*MOTO.gripX, MOTO.gripY, MOTO.gripZ, .024, .154, "paint");
    disc(bar, trim, side*.234, MOTO.gripY, MOTO.gripZ, .038, .043, "paint");
    strut(bar, chrome, [side*.216,1.068,.412], [side*.357,1.045,.449], .008);
    // Seat the stalk in the grip collar. Its dark edge should still join
    // the mirror to the bars at the phone's chase-camera resolution.
    strut(bar, graphite, [side*.244,1.081,.412], [side*.341,1.258,.467], .02);
    const pod = group(p, "espejo", side*.35, 1.265, .466);
    pod.userData.handlebar = true;
    pod.rotation.set(.25, side*.30, 0, "YXZ");
    disc(pod, trim, 0, 0, 0, .066, .032, "paint", true, 24);
    disc(pod, steel, 0, 0, -.016, .058, .003, "metal", true, 24);
    disc(pod, sky, 0, 0, -.018, .055, .003, "pane", true, 24);
    disc(p, amber, side*.184, .677, -.926, .043, .069, "signal", true);
    disc(p, trim, side*.151, .875, .548, .04, .081, "paint", true);
    disc(p, amber, side*.151, .875, .59, .034, .017, "signal", true);
    strut(p, steel, [side*.164,.58,-.54], [side*.164,.835,-.896], .026);
    for (let i=0; i<3; ++i) box(p, trim, side*.236, .514-i*.019, -.454+i*.012, .009, .008, .164);
  }
  disc(p, steel, -.161, .263, -.654, .067, .512, "metal", true);
  disc(p, trim, -.161, .263, -.912, .044, .012, "paint", true);

  // Both racks share the frame, steering and wheels in the same draw.
  // Tag the nested lettering as well as the case so shadows switch too.
  const service = group(p, "Ahorita"), photo = group(p, "Foto Roma");
  deliveryCase(service);
  photoCase(photo);
  service.traverse(o => { o.userData.rack = -1; });
  photo.traverse(o => { o.userData.rack = -2; });

  // Traffic keeps a low-poly rider. The player has a separate skinned rig.
  const riderStart = p.children.length;
  const jacket = 0x193151;
  part(p, new SphereGeometry(.2, 10, 7), jacket, 0, 1.114, -.126).scale.set(1.13,1.835,.948);
  for (const side of sides) {
    strut(p, jacket, [side*.149,1.294,-.108], [side*.247,1.019,.103], .13);
    strut(p, jacket, [side*.247,1.019,.103], [side*MOTO.gripX,MOTO.gripY,MOTO.gripZ], .099);
    box(p, black, side*MOTO.gripX, MOTO.gripY, MOTO.gripZ, .1, .087, .107);
    strut(p, graphite, [side*.103,.856,-.214], [side*.155,.724,.178], .152);
    strut(p, graphite, [side*.155,.724,.178], [side*.143,.408,.048], .135);
    box(p, black, side*.143, .359, .1, .161, .112, .281);
  }
  part(p, new SphereGeometry(.193, 12, 8), orange, 0, 1.564, -.052).scale.set(.963,1.063,1.115);
  part(p, new SphereGeometry(.184, 12, 6), glass, 0, 1.566, .019, "pane").scale.set(1.018,.557,.967);
  for (const part of p.children.slice(riderStart)) part.userData.rider = true;
  return m;
}

function bomberos(s: Spec) {
  const m = chassis("bomberos", s, pair(.912,.837,4.092), pair(1.032,.827,-4.045), [.915,.29,-4]);
  const p = m.group, crimson = 0xc60727, gold = 0xffc240, aluminum = 0xb3c4d2;
  sill(p, s, crimson, 1.084, .364);
  deck(p, crimson, 1.976, 2.696, 2.476, 1.834, 2.695, .156);
  deck(p, white, 2.945, 2.696, 2.482, .132, 2.702, .158);
  panel(p, glass, 0, 2.235, 4.052, 2.229, .936, .034, .098, "pane");
  box(p, black, 0, 2.235, 4.08, .05, .94, .025);
  box(p, chrome, 0, 1.04, 4.053, 1.297, .839, .118, "metal");
  box(p, black, 0, 1.04, 4.118, 1.193, .764, .021);
  for (let i = 0; i < 7; i++) box(p, chrome, 0, .721+i*.106, 4.139, 1.192, .05, .036, "metal");
  label(p, "BOMBEROS", gold, 0, 1.604, 4.062, .043);
  box(p, crimson, 0, 1.896, -1.366, 2.43, 1.645, 5.324);
  box(p, steel, 0, 2.748, -1.366, 2.451, .104, 5.342, "metal");
  box(p, aluminum, 0, 1.846, -4.034, 1.667, 1.391, .04, "metal");
  label(p, "BOMBEROS", crimson, 0, 2.141, -4.066, .047, Math.PI);
  label(p, "CDMX", black, 0, 1.635, -4.066, .068, Math.PI);
  for (const side of sides) {
    for (const z of [2.033,3.264]) box(p, glass, side*1.244, 2.238, z, .04, .905, 1.074, "pane");
    box(p, white, side*1.248, 1.441, 2.695, .038, .188, 2.451);
    box(p, steel, side*1.25, 1.478, 2.651, .046, 1.361, .029, "metal");
    box(p, black, side*1.361, 2.54, 3.763, .297, .054, .044);
    label(p, "911", crimson, side*1.274, 1.441, 2.042, .033, side*Math.PI/2);
    box(p, amber, side*1.042, 2.786, 4.034, .128, .068, .051, "signal");
    box(p, chrome, side*1.033, .855, -4.039, .374, .37, .036, "metal");
    box(p, amber, side*1.033, .981, -4.068, .29, .058, .031, "signal");
    box(p, chrome, side*1.478, 2.345, 3.777, .165, .417, .129, "metal");
    box(p, chrome, side*.911, .911, 4.044, .466, .457, .079, "metal");
    box(p, amber, side*.911, 1.041, 4.091, .346, .103, .038, "signal");
    box(p, chrome, 0, .461, side*4.018, 2.49, .224, .264, "metal");
    box(p, gold, side*1.225, 1.111, -1.363, .036, .11, 5.257);
    box(p, red, side*1.059, 2.518, -4.041, .197, .152, .053, "stop");
    for (const z of [-3.136,-1.361,.412]) {
      box(p, aluminum, side*1.224, 1.902, z, .051, 1.273, 1.566, "metal");
      for (let i = 0; i < 6; i++) box(p, steel, side*1.255, 1.399+i*.19, z, .015, .025, 1.555);
      box(p, black, side*1.261, 1.424, z, .046, .061, .352);
    }
    for (let i = 0; i < 3; i++) box(p, gold, side*(.213+i*.288), .842, -4.048, .121, .491, .03).rotation.z = side*.633;
    for (const z of [-3.504, .861]) box(p, steel, side*.481, 2.969, z, .145, .375, .261, "metal");
  }
  lamps(m, .35, .144);
  box(p, black, 0, 3.045, 3.635, 1.962, .095, .317);
  m.beacons = pair(.505, 3.177, 3.635);
  box(p, red, ...m.beacons[0], .939, .176, .297, "red");
  box(p, white, ...m.beacons[1], .939, .176, .297, "white");
  const ladder = group(p, "ladder", 0, 3.182, -.606);
  const extension = group(ladder, "extension", 0, .167, 0);
  for (const stage of [ladder, extension]) {
    const w = stage === ladder ? 1.095 : .863;
    for (const side of sides) box(stage, aluminum, side*w/2, 0, 0, .077, .145, 6.563, "metal");
    for (let i = 0; i < 15; i++) box(stage, chrome, 0, 0, -3.053 + i*.437, w, .06, .083, "metal");
  }
  m.setLadderExtension = (fraction) => { extension.position.z = Math.max(0, Math.min(1, fraction)) * 4.95; };
  return m;
}

// Inline garage art keeps this pack independent of the baked vehicle images.
const icons: Record<Id, string> = {
  combi: '<rect x="42" y="44" width="234" height="92" rx="19" fill="#fff1cf"/><path d="M42 91h234v32H42z" fill="#00895e"/><path d="M56 58h206v26H56z" fill="#27495d"/><path d="M104 58v27m54-27v27m51-27v27" stroke="#fff1cf" stroke-width="6"/><path d="M96 44V31h149v13m-79-13v13" fill="none" stroke="#cdd7df" stroke-width="4"/>',
  trolebus: '<rect x="16" y="54" width="288" height="82" rx="10" fill="#146aef"/><path d="M16 63h288v40H16z" fill="#203d56"/><path d="M16 103h288" stroke="#16e4f4" stroke-width="8"/><path d="M65 63v40m48-40v40m48-40v40m48-40v40m48-40v40" stroke="#121e31" stroke-width="5"/><path d="M147 54L26 17m149 37L54 17" stroke="#b7d5ef" stroke-width="4"/>',
  moto: '<path d="M80 127l47-28h53l31-58h24m-21 9 28 77" fill="none" stroke="#e7edf2" stroke-width="11"/><path d="M67 83h90l-14 31H62zm138-26h25v43h-42z" fill="#ff6716"/><rect x="48" y="32" width="66" height="51" fill="#353338" rx="6"/><path d="M48 45h66" stroke="#ffad33" stroke-width="5"/><path d="M48 68h66" stroke="#efe5d7" stroke-width="6"/>',
  bomberos: '<path d="M22 135V57h190V46h73l14 47v42z" fill="#db1732"/><path d="M220 55h59l9 35h-68z" fill="#19394f"/><path d="M34 67h166v44H34z" fill="#bcc9d8"/><path d="M90 67v44m56-44v44" stroke="#be1734" stroke-width="5"/><path d="M26 48h213M26 33h213M22 117h277" stroke="white" stroke-width="5"/><path d="M30 41h209" stroke="#adbccd" stroke-width="15" stroke-dasharray="4 16"/><path d="M258 38h21" stroke="#ff1234" stroke-width="10"/>',
};
function thumbnail(id: Id) {
  const wheels = (id === "moto" ? [80,242] : [73,249]).map(x =>
    `<circle cx="${x}" cy="131" r="21" fill="#0e1520"/><circle cx="${x}" cy="131" r="11" fill="#afc3d1"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><ellipse cx="160" cy="149" rx="141" ry="7" fill="#121a27"/>${icons[id]}${wheels}</svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

function vehicle(data: Omit<ExtraVehicle, "name" | "thumb" | "build">, factory: (spec: Spec) => Model): ExtraVehicle {
  return { ...data, name: data.nameEs, thumb: thumbnail(data.id), build: () => factory(data.spec) };
}

export const EXTRA_DRIVABLE_VEHICLES: ExtraVehicle[] = [
  vehicle({
    id: "combi", nameEs: "Combi Ruta CDMX", nameEn: "CDMX Route Van", short: "Combi",
    kindEs: "Combi de ruta", kindEn: "Route minibus", accent: "#41d29a", topKmh: 114, mass: 1530, stats: [4,5,8,4],
    spec: {
      length: 4.52, width: 1.8, height: 2.33, wheelbase: 2.42, wheelRadius: .327, reverseKmh: 26,
      accel: 5.85, brake: 10.5, steerLow: 39*deg, steerHigh: 7*deg, yawResponse: 9.6, cornering: 1.04,
      grip: 7.8, driftGrip: 1.58, driftYaw: 1.02, arm: 7.1, eye: [.32,1.592,2.056],
      suspension: { frequency: 7.85, damping: .5, pitch: .008, roll: .009, bounce: .012 },
      axles: { front: 1.28, rear: -1.14, face: .885, rim: .192 }, gears: 4, idle: 850, red: 4800,
    },
  }, combi),
  vehicle({
    id: "trolebus", nameEs: "Trolebús STE", nameEn: "STE Trolleybus", short: "Trolebús",
    kindEs: "Transporte eléctrico", kindEn: "Electric trolleybus", accent: "#31daff", topKmh: 80, mass: 12800, stats: [3,3,4,10],
    spec: {
      length: 11.8, width: 2.55, height: 4.937, wheelbase: 6.1, wheelRadius: .487, reverseKmh: 16,
      accel: 3.65, brake: 8.1, steerLow: 39*deg, steerHigh: 8*deg, yawResponse: 3.85, cornering: .66,
      grip: 7.3, driftGrip: 2.8, driftYaw: .29, arm: 14.5, eye: [.49,2.22,5.72],
      suspension: { frequency: 6.2, damping: .65, pitch: .005, roll: .009, bounce: .009 },
      axles: { front: 3.23, rear: -2.87, face: 1.247, rim: .304 }, gears: 1, idle: 500, red: 3600,
    },
  }, trolebus),
  vehicle({
    id: "moto", nameEs: "Moto Repartidor", nameEn: "Delivery Scooter", short: "Moto",
    kindEs: "Moto de reparto", kindEn: "Delivery scooter", accent: "#ff853b", topKmh: 128, mass: 178, stats: [5,9,10,1],
    spec: {
      motorcycle: true,
      length: 2.1, width: .85, height: 1.77, wheelbase: 1.395, wheelRadius: .235, reverseKmh: 10,
      accel: 12.75, brake: 15.4, steerLow: 45*deg, steerHigh: 4.4*deg, yawResponse: 17.6, cornering: 1.4,
      grip: 10.1, driftGrip: 2.1, driftYaw: 1.15, arm: 4.25, eye: [0,1.525,.05],
      suspension: { frequency: 14.8, damping: .76, pitch: .0065, roll: -.017, bounce: .009 },
      axles: { front: .7, rear: -.695, face: .072, rim: .154 }, gears: 5, idle: 1350, red: 9200,
    },
  }, moto),
  vehicle({
    id: "bomberos", nameEs: "Bomberos CDMX", nameEn: "CDMX Fire Engine", short: "Bomberos",
    kindEs: "Heroico Cuerpo de Bomberos", kindEn: "Fire and rescue", accent: "#ff5264", topKmh: 126, mass: 10300, stats: [5,4,5,9],
    spec: {
      length: 8.3, width: 2.49, height: 3.422, wheelbase: 4.34, wheelRadius: .496, reverseKmh: 23,
      accel: 4.55, brake: 9.3, steerLow: 36*deg, steerHigh: 7.3*deg, yawResponse: 5.05, cornering: .77,
      grip: 7.1, driftGrip: 2.35, driftYaw: .53, arm: 11.2, eye: [.47,2.319,3.95],
      suspension: { frequency: 7.15, damping: .61, pitch: .0069, roll: .009, bounce: .011 },
      axles: { front: 2.568, rear: -1.772, face: 1.225, rim: .307 }, gears: 6, idle: 650, red: 3200,
    },
  }, bomberos),
];

// Match scripts/bake-vehicles.mjs. Bits 0..1 of hub.w are read by carTurn in
// both the colour and depth programs. Preserve styles 0..2 for the atlas.
// New styles store the finish and blue byte. The two UV channels carry R,G.
export function packVehicleGeometry(model: Model): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], hub: number[] = [], idx: number[] = [];
  const v = new Vector3(), normalMatrix = new Matrix3(), wheels = new Map<Group, number>();
  for (const [name, pivot] of Object.entries(model.wheels)) wheels.set(pivot, name.startsWith("front") ? 2 : 1);
  model.group.updateMatrixWorld(true);
  model.group.traverse(o => {
    if (!(o instanceof Mesh)) return;
    const geo: BufferGeometry = o.geometry, p = geo.getAttribute("position"), n = geo.getAttribute("normal");
    const parent = o.parent as Group, turn = wheels.get(parent) ?? 0;
    const center = turn ? parent.position : model.group.position;
    const rgb = o.material.color.getHex(), style = 3 + finish[o.name as Finish] * 256 + (rgb & 255);
    const offset = pos.length / 3;
    normalMatrix.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyNormalMatrix(normalMatrix);
      nor.push(Math.round(v.x*127), Math.round(v.y*127), Math.round(v.z*127), 0);
      uv.push((rgb >> 16) * 257, ((rgb >> 8) & 255) * 257);
      // Non-wheel vertices have no pivot. Use their free channels for the
      // seated rider flag, signed crank part and end of each limb segment.
      if (o.userData.rack) hub.push(o.userData.rack, 0, 0, style*4);
      else if (o.userData.fender) hub.push(4, 0, Math.round(o.position.z*2000), style*4);
      else if (parent.userData.handlebar) hub.push(o.userData.needle ? 3 : 2, 0, 0, style*4);
      else if (o.userData.crank || o.userData.rider) hub.push(o.userData.rider ? 1 : 0, o.userData.crank ?? 0, p.getY(i) > 0 ? 1 : 0, style*4);
      else hub.push(Math.round(center.x*2000), Math.round(center.y*2000), Math.round(center.z*2000), style*4+turn);
    }
    const index = geo.getIndex();
    for (let i = 0; i < (index?.count ?? p.count); i++) idx.push(offset + (index ? index.getX(i) : i));
  });
  return fitPlates(model.group.name, new BufferGeometry()
    .setAttribute("position", new BufferAttribute(new Float32Array(pos), 3))
    .setAttribute("normal", new BufferAttribute(new Int8Array(nor), 4, true))
    .setAttribute("uv", new BufferAttribute(new Uint16Array(uv), 2, true))
    .setAttribute("hub", new BufferAttribute(new Int16Array(hub), 4))
    .setIndex(new BufferAttribute(new Uint16Array(idx), 1)));
}

function kindOf(vehicle: ExtraVehicle, model: Model, index: number): Kind {
  const { id, spec } = vehicle, { length, width, height, wheelRadius, axles } = spec;
  const r = width / 2 + .03, count = Math.max(2, Math.ceil((length - 2*r) / (r*1.25)) + 1);
  return {
    id, spec, length, width, height, geometry: [index,index,index], front: axles.front, rear: axles.rear,
    nose: length/2, tail: -length/2, radius: wheelRadius, head: model.head, stop: model.stop,
    exhaust: model.exhaust, bar: !!model.beacons, sign: null,
    discs: Array.from({ length: count }, (_, i) => ({ z: length/2 - r - (length-2*r)*i/(count-1), r })),
  };
}

// The standard bar emits a police-blue halo at sedan height. Keep the normal
// siren input and lamp levels, substituting only the roof effects at commit.
function fireLights(fleet: Fleet, kind: Kind, beacons: Pair) {
  const commit = fleet.commit;
  fleet.commit = function(dt) {
    kind.bar = false;
    try { commit.call(this, dt); } finally { kind.bar = true; }
    for (const car of fleet.cars) {
      if (car.kind !== kind || car.flash <= .02 || car.lod < 0) continue;
      const c = Math.cos(car.heading), s = Math.sin(car.heading);
      for (const [i, [x,y,z]] of beacons.entries()) {
        const phase = (env.uTime.value * 1.9 + i*.5) % 1;
        if (phase >= .5 || (phase*6)%1 <= .35) continue;
        const intensity = car.flash * (.45 + .55*fleet.night());
        const px = car.x + c*x + s*z, pz = car.z - s*x + c*z;
        fleet.quads.add(QUAD.HALO, px, car.y+y, pz, 3.1, 3.1, 0, 1.6*intensity,
          (i ? 1.54 : .035)*intensity, (i ? 1.46 : .045)*intensity, 0);
      }
    }
  };
}

/** One optional builder may fail on a constrained device. Leave the rest
 * of the fleet and the pedestrian start available. The garage populates
 * lazily after boot, so a failed model cannot be selected there either. */
export function optionalModels<V extends Vehicle & { build(): Model }>(vehicles: readonly V[]) {
  return vehicles.flatMap(vehicle => {
    try {
      const model = vehicle.build();
      return [{ vehicle, model, geo: packVehicleGeometry(model) }];
    } catch (err) {
      const index = CATALOG.indexOf(vehicle);
      if (index >= 0) CATALOG.splice(index, 1);
      console.warn("Unavailable vehicle", vehicle.id, err);
      return [];
    }
  });
}

const installed = new WeakMap<Fleet, (fraction: number) => void>();
function installFleet(fleet: Fleet, scene: Scene) {
  const existing = installed.get(fleet);
  if (existing) return existing;
  const batch = scene.getObjectByName("vehicles");
  if (!(batch instanceof BatchedMesh)) throw new Error("Create the vehicle fleet before installing the extra models");
  const entries = optionalModels(EXTRA_DRIVABLE_VEHICLES);
  const vertices = entries.reduce((n, e) => n + e.geo.getAttribute("position").count, batch.geometry.getAttribute("position").count);
  const indices = entries.reduce((n, e) => n + e.geo.getIndex()!.count, batch.geometry.getIndex()!.count);
  batch.setGeometrySize(vertices, indices);
  for (const { vehicle, model, geo } of entries) {
    const index = batch.addGeometry(geo);
    geo.dispose();
    const kind = fleet.kinds[vehicle.id] = kindOf(vehicle, model, index);
    if (model.beacons) fireLights(fleet, kind, model.beacons);
  }
  const fire = entries.find(e => e.vehicle.id === "bomberos")?.model;
  const extend = (fraction: number) => {
    if (!fire?.setLadderExtension) return;
    fire.setLadderExtension(fraction);
    const geo = packVehicleGeometry(fire);
    batch.setGeometryAt(fleet.kinds.bomberos.geometry[0], geo);
    geo.dispose();
  };
  installed.set(fleet, extend);
  return extend;
}

/** Call before createUi. Invoke the returned installer with (fleet, g.scene)
 * after createFleet. Its return value sets the shared ladder extension (0..1). */
export function registerExtraDrivableVehicles() {
  for (const v of EXTRA_DRIVABLE_VEHICLES) if (!CATALOG.some(({ id }) => id === v.id)) CATALOG.push(v);
  return installFleet;
}
