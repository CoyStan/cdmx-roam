// Local metres, +Z forward, +X driver's left. All parts join the existing fleet draw.
import {
  BatchedMesh, BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute,
  Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type Scene,
} from "three";
import { env } from "../../core/env";
import { CATALOG, type Spec, type Vehicle } from "../../drive/catalog";
import type { Fleet, Kind } from "../../drive/fleet";
import { QUAD } from "../../drive/quads";
import { optionalModels, packVehicleGeometry } from "./extra_drivable_vehicles";

type Id = "vocho_eco" | "ambulancia" | "ecobici";
type Point = [number, number, number];
type Pair = [Point, Point];
type Model = Parameters<typeof packVehicleGeometry>[0] & { sign?: Point };
type Pivot = keyof Model["wheels"];
export type NostalgiaVehicle = Vehicle & {
  id: Id;
  nameEs: string;
  nameEn: string;
  mass: number;
  build: () => Model;
};

const sides = [1, -1] as const, deg = Math.PI / 180;
const black = 0x101923, rubber = 0x212432, chrome = 0xd9e7ec, steel = 0x778b9c;
const glass = 0x1e4056, white = 0xfafcff, red = 0xec102f, amber = 0xffaa20;
const emerald = 0x008453, crimson = 0xc90c35, green = 0x007656, lime = 0x9be321;
const finish = { paint: 0, metal: 1, pane: 2, head: 3, stop: 4, cabin: 5, led: 6, red: 7, white: 8, signal: 9 };
type Finish = keyof typeof finish;

function part(p: Group, geo: BufferGeometry, color: number, x = 0, y = 0, z = 0, surface: Finish = "paint") {
  const mesh = new Mesh(geo, new MeshStandardMaterial({
    color, metalness: surface === "metal" ? .64 : .1, roughness: surface === "pane" ? .18 : .42,
  }));
  mesh.name = surface;
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}

function box(p: Group, c: number, x: number, y: number, z: number, w: number, h: number, d: number, f?: Finish) {
  return part(p, new BoxGeometry(w, h, d), c, x, y, z, f);
}

function disc(p: Group, c: number, x: number, y: number, z: number, r: number, d: number, f: Finish, forward = false) {
  const m = part(p, new CylinderGeometry(r, r, d, 12), c, x, y, z, f);
  if (forward) m.rotation.x = Math.PI / 2;
  else m.rotation.z = Math.PI / 2;
  return m;
}

function rod(p: Group, c: number, a: Point, b: Point, width: number, depth = width, f: Finish = "metal") {
  const v = new Vector3(...b).sub(new Vector3(...a));
  const m = box(p, c, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, width, v.length(), depth, f);
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), v.normalize());
  return m;
}

function surface(vertices: number[], indices: number[]) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Stitch successive cross sections. Open profiles are used for wings and wheel rims.
function loft(p: Group, c: number, rows: Point[][], closed = true, flip = false, f?: Finish) {
  const indices: number[] = [], n = rows[0].length;
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < (closed ? n : n-1); j++) {
      const a = i*n+j, b = i*n+(j+1)%n;
      indices.push(a, b, a+n, b, b+n, a+n);
    }
  }
  if (flip) indices.reverse();
  return part(p, surface(rows.flat(2), indices), c, 0, 0, 0, f);
}

// Horizontal body sections: elevation, half width, tail, nose, corner radius.
type Section = [number, number, number, number, number];
function shell(p: Group, c: number, sections: Section[], f?: Finish) {
  const rows = sections.map(([y,x,back,front,r]) => {
    const row: Point[] = [];
    for (let i = 0; i < 4; i++) {
      const cx = i === 0 || i === 3 ? x-r : r-x, cz = i < 2 ? front-r : back+r;
      for (let j = 0; j <= 3; j++) {
        const t = (i*3+j)*Math.PI/6;
        row.push([cx + r*Math.cos(t), y, cz + r*Math.sin(t)]);
      }
    }
    return row;
  });
  loft(p, c, rows, true, true, f);
  for (const row of [rows[0], rows[rows.length-1]]) {
    const indices: number[] = [];
    for (let i = 1; i < row.length-1; i++) indices.push(0, i, i+1);
    if (row !== rows[0]) indices.reverse();
    part(p, surface(row.flat(), indices), c, 0, 0, 0, f);
  }
}

const glyphs: Record<string, number[]> = {
  A: [2,5,7,5,5], B: [6,5,6,5,6], C: [7,4,4,4,7], D: [6,5,5,5,6],
  E: [7,4,6,4,7], I: [7,2,2,2,7], L: [4,4,4,4,7], M: [17,27,21,17,17],
  O: [7,5,5,5,7], R: [14,9,14,10,9], T: [7,2,2,2,2], U: [5,5,5,5,7],
  X: [5,5,2,5,5], "9": [7,5,7,1,7], "1": [2,6,2,2,7],
};

// One quad per horizontal run. The fleet needs no font or dynamic texture.
function label(p: Group, text: string, c: number, x: number, y: number, z: number, unit: number, yaw = 0, lit = false) {
  const vertices: number[] = [], indices: number[] = [];
  const widths = [...text].map(ch => ch === "M" ? 5 : ch === "R" ? 4 : 3);
  let cursor = -(widths.reduce((n,w) => n+w+1,0)-1)/2;
  [...text].forEach((ch, i) => {
    const width = widths[i];
    glyphs[ch].forEach((mask, row) => {
      for (let col = 0; col < width; col++) {
        if (!(mask & (1 << (width-1-col)))) continue;
        const left = (cursor+col)*unit, top = (2.5-row)*unit;
        while (col+1 < width && mask & (1 << (width-2-col))) col++;
        const right = (cursor+col+1)*unit, bottom = top-unit, k = vertices.length/3;
        vertices.push(left,bottom,0, right,bottom,0, right,top,0, left,top,0);
        indices.push(k,k+1,k+2, k,k+2,k+3);
      }
    });
    cursor += width+1;
  });
  const m = part(p, surface(vertices, indices), c, x, y, z, lit ? "led" : "paint");
  m.rotation.y = yaw;
  return m;
}

function pair(x: number, y: number, z: number): Pair { return [[x,y,z], [-x,y,z]]; }

function cycleWheel(wheel: Group, s: Spec, side: number) {
  // Half a tyre and alternating spokes per pivot, sharing the same steering axis.
  const r = s.wheelRadius, rim = s.axles.rim;
  const rows: Point[][] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i*Math.PI/12;
    rows.push([[0,r],[.022,r-.008],[.027,r-.034],[.015,rim],[.015,rim-.016],[0,rim-.016]]
      .map(([x,h]) => [side*x,h*Math.cos(t),h*Math.sin(t)]));
  }
  loft(wheel, rubber, rows.map(row => row.slice(0,4)), false, side > 0);
  loft(wheel, chrome, rows.map(row => row.slice(3)), false, side > 0, "metal");
  for (let i = 0; i < 8; i++) {
    const t = (i + (side < 0 ? .5 : 0))*Math.PI/4;
    rod(wheel, steel, [side*.029,0,0], [side*.007,rim*Math.cos(t),rim*Math.sin(t)], .006);
  }
  disc(wheel, black, side*.026, 0, 0, .043, .052, "metal");
}

function chassis(id: Id, s: Spec, head: Pair, stop: Pair, exhaust: Point): Model {
  const group = new Group(), wheels = {} as Model["wheels"];
  group.name = id;
  const { axles: a, wheelRadius: r } = s, bike = id === "ecobici", half = r*.31;
  for (const front of [true,false]) for (const side of sides) {
    const name = ((front ? "front" : "rear") + (side > 0 ? "Left" : "Right")) as Pivot;
    const wheel = wheels[name] = new Group();
    wheel.name = name;
    wheel.position.set(bike ? 0 : side*(a.face-half), r, front ? a.front : a.rear);
    group.add(wheel);
    if (bike) {
      cycleWheel(wheel, s, side);
      continue;
    }
    disc(wheel, rubber, 0, 0, 0, r, 2*half, "paint");
    disc(wheel, id === "vocho_eco" ? white : steel, side*half, 0, 0, a.rim, .015, "metal");
    disc(wheel, chrome, side*(half+.016), 0, 0, a.rim*.69, .035, "metal");
    for (let i = 0; i < 6; i++) {
      const t = i*Math.PI/3;
      box(wheel, black, side*(half+.009), Math.cos(t)*a.rim*.83, Math.sin(t)*a.rim*.83,
        .009, .024, .05).rotation.x = t;
    }
  }
  return { group, wheels, head, stop, exhaust };
}

// The Vocho's four wings swell out from the narrow bonnet and engine cover.
function wing(p: Group, side: number, axle: number) {
  const rows: Point[][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i*Math.PI/12;
    rows.push([[.742,.353,.354],[.816,.372,.373],[.824,.442,.418],
      [.765,.51,.483],[.621,.56,.528],[.396,.587,.497]].map(([x,w,h]) =>
      [side*x,.31 + h*Math.sin(t),axle + w*Math.cos(t)]));
  }
  loft(p, emerald, rows, false, side > 0);
}

function vocho(s: Spec) {
  const m = chassis("vocho_eco", s, pair(.623,.624,1.785), pair(.628,.59,-1.785), [-.344,.239,-1.97]);
  const p = m.group;
  shell(p, emerald, [
    [.235,.396,-1.846,1.836,.24], [.403,.483,-1.962,1.96,.29],
    [.618,.486,-1.904,1.873,.315], [.792,.467,-1.756,1.551,.31],
    [.933,.432,-1.461,1.046,.273], [.982,.394,-1.284,.815,.23],
  ]);
  shell(p, emerald, [
    [.269,.626,-.852,.857,.14], [.424,.698,-.88,.88,.14],
    [.796,.698,-.898,.892,.132], [.96,.682,-1.367,.869,.244],
    [1.014,.664,-1.326,.814,.247],
  ]);
  shell(p, glass, [[1.011,.66,-1.313,.811,.239],[1.352,.584,-.854,.628,.215]], "pane");
  shell(p, white, [
    [1.344,.605,-.902,.656,.231],[1.391,.584,-.839,.62,.257],
    [1.471,.48,-.68,.491,.295],[1.511,.307,-.49,.301,.236],
  ]);
  for (const side of sides) {
    for (const axle of [s.axles.front,s.axles.rear]) wing(p,side,axle);
    // A, B and broad rear pillars, quarter-light divider, door trim and running board.
    loft(p, white, [
      [[side*.635,1.011,.697],[side*.548,1.011,.785]],
      [[side*.562,1.35,.525],[side*.484,1.35,.603]],
    ], false, side > 0);
    loft(p, white, [
      [[side*.667,1.011,-.926],[side*.667,1.011,-1.074],[side*.635,1.011,-1.198],
       [side*.545,1.011,-1.288],[side*.421,1.011,-1.322]],
      [[side*.591,1.35,-.543],[side*.591,1.35,-.639],[side*.562,1.35,-.75],
       [side*.48,1.35,-.833],[side*.369,1.35,-.862]],
    ], false, side < 0);
    rod(p, white, [side*.663,1.006,-.115], [side*.588,1.365,-.134], .055,.069,"paint");
    rod(p, chrome, [side*.661,1.012,.412], [side*.589,1.35,.37], .021);
    box(p, chrome, side*.701,.824,-.013,.024,.023,1.65,"metal");
    box(p, chrome, side*.716,.777,.019,.035,.036,.147,"metal");
    box(p, black, side*.728,.293,0,.166,.068,1.777);
    box(p, chrome, side*.811,.296,0,.011,.03,1.747,"metal");
    box(p, white, side*.698,.608,.078,.019,.246,.639);
    label(p, "TAXI", emerald, side*.711,.607,.078,.033,side*Math.PI/2);
    rod(p, chrome, [side*.661,1.007,.576],[side*.818,1.092,.521],.03);
    box(p, chrome, side*.831,1.111,.517,.134,.094,.048,"metal");
    box(p, glass, side*.831,1.111,.49,.114,.076,.01,"pane");
    disc(p, chrome, side*.623,.624,1.726,.146,.119,"metal",true);
    disc(p, 0xfff5ce, side*.623,.624,1.789,.114,.035,"head",true);
    box(p, amber, side*.668,.835,1.359,.086,.053,.145,"signal");
    disc(p, black, side*.628,.59,-1.717,.105,.13,"paint",true);
    disc(p, red, side*.628,.59,-1.785,.085,.032,"stop",true);
    box(p, amber, side*.628,.697,-1.748,.101,.044,.041,"signal");
    box(p, chrome, 0,.379,side*1.988,1.319,.114,.094,"metal");
    for (const x of sides) {
      rod(p, chrome, [x*.636,.379,side*1.988],[x*.801,.379,side*1.833],.09,.111);
      box(p, chrome, x*.453,.414,side*2.016,.064,.202,.064,"metal");
    }
    rod(p, black, [side*.365,1.019,.821], [side*.063,1.064,.794], .013);
    box(p, black, side*.344,.242,-1.874,.055,.056,.2,"metal");
  }
  rod(p, chrome, [0,.944,1.038],[0,.805,1.552],.019);
  rod(p, chrome, [0,.805,1.552],[0,.626,1.887],.019);
  box(p, chrome, 0,.52,1.949,.078,.044,.046,"metal");
  for (let i = 0; i < 3; i++) {
    box(p, black, 0,.931-i*.033,-1.478-i*.068,.592,.021,.03).rotation.x = 1.11;
  }
  box(p, white, 0,.553,-1.941,.423,.137,.034);
  label(p,"CDMX",black,0,.553,-1.963,.02,Math.PI);
  box(p, black, -.184,1.094,.779,.458,.133,.035).rotation.x = -.493;
  label(p,"LIBRE",0xff1517,-.184,1.094,.803,.02,0,true).rotation.x = -.493;
  m.sign = [0,1.595,-.042];
  box(p, black, 0,1.513,-.042,.516,.046,.224);
  box(p, 0xffedba, ...m.sign,.474,.137,.186,"led");
  for (const side of sides) label(p,"TAXI",black,0,1.595,-.042+side*.096,.025,side > 0 ? 0 : Math.PI);
  return m;
}

// A cutaway cab with a taller rescue box and twin access doors.
function ambulance(s: Spec) {
  const m = chassis("ambulancia", s, pair(.752,.879,2.955), pair(.982,.751,-2.949), [-.852,.25,-2.91]);
  const p = m.group;
  box(p, black, 0,.559,0,1.526,.496,5.78);
  for (const [a,b] of [[-2.914,-2.217],[-1.303,.635],[.635,1.503],[2.417,2.91]]) {
    box(p, white, 0,.626,(a+b)/2,b < 1 ? 2.144 : 1.965,.456,b-a);
  }
  for (const axle of [s.axles.front,s.axles.rear]) {
    const w = axle > 0 ? .98 : 1.074;
    for (const side of sides) {
      const rows: Point[][] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i*Math.PI/10;
        rows.push([[w-.082,.437],[w+.034,.437],[w+.034,.481],[w-.03,.481]].map(([x,r]) =>
          [side*x,.396 + r*Math.sin(t),axle + r*Math.cos(t)]));
      }
      loft(p, black, rows, false, side > 0);
      // Fill just the corners above each rounded wheel opening.
      const cheek: Point[][] = rows.map((row,i) => [
        [side*w,row[1][1],row[1][2]], [side*w,.851,axle+.46*Math.cos(i*Math.PI/10)],
      ]);
      loft(p, white, cheek, false, side > 0);
    }
  }
  shell(p, white, [[.844,1.075,-2.923,.635,.073],[2.757,1.075,-2.923,.635,.073],[2.845,.987,-2.843,.555,.072]]);
  shell(p, white, [[.82,.983,.566,2.939,.123],[1.205,.981,.566,2.925,.127],[1.361,.963,.567,2.32,.137]]);
  shell(p, glass, [[1.358,.949,.633,2.291,.116],[2.141,.883,.633,1.786,.122]],"pane");
  shell(p, white, [[2.133,.922,.601,1.837,.119],[2.249,.87,.602,1.731,.12]]);
  box(p, black, 0,.437,2.944,2.006,.198,.162);
  box(p, chrome, 0,.931,2.943,1.056,.536,.046,"metal");
  box(p, black, 0,.931,2.973,.984,.474,.031);
  for (let i = 0; i < 5; i++) box(p, chrome, 0,.751+i*.089,2.997,.978,.023,.028,"metal");
  label(p,"ERUM",crimson,0,1.245,2.788,.043).rotation.x = -1.32;
  box(p, black, 0,.377,-2.927,2.174,.127,.196);
  box(p, steel, 0,.451,-2.938,1.647,.032,.158,"metal");
  box(p, green, 0,2.53,-2.929,2.012,.347,.024);
  label(p,"ERUM",white,0,2.531,-2.948,.053,Math.PI);
  for (const side of sides) {
    const yaw = side*Math.PI/2;
    box(p, white, side*.919,1.738,.735,.127,.816,.22);
    rod(p, white, [side*.903,1.327,2.225],[side*.843,2.155,1.73],.111,.123,"paint");
    rod(p, black, [side*.939,1.36,1.515],[side*.879,2.14,1.425],.042);
    rod(p, black, [side*.919,1.451,1.967],[side*1.142,1.524,2.009],.049);
    box(p, black, side*1.153,1.61,2.01,.166,.329,.11);
    box(p, steel, side*1.153,1.61,1.95,.132,.295,.018,"pane");
    box(p, black, side*.99,1.259,.901,.039,.054,.226);
    box(p, green, side*.983,1.086,1.474,.022,.211,1.613);
    label(p,"911",white,side*1.002,1.087,1.234,.031,yaw);
    box(p, black, side*.752,.91,2.917,.441,.338,.059);
    box(p, white, side*.752,.879,2.955,.367,.182,.039,"head");
    box(p, amber, side*.752,1.026,2.959,.368,.056,.032,"signal");
    box(p, side > 0 ? red : white, side*.521,1.222,2.861,.239,.069,.066,side > 0 ? "red" : "white");
    rod(p, black, [side*.681,1.399,2.285],[side*.164,1.53,2.202],.024);
    // Side stripe, rescue insignia and reflective chevrons.
    box(p, green, side*1.079,1.168,-1.144,.024,.25,3.412);
    box(p, crimson, side*1.079,.956,-1.144,.023,.095,3.412);
    box(p, crimson, side*1.079,2.496,-1.144,.021,.085,3.412);
    label(p,"ERUM",green,side*1.087,1.994,-.695,.111,yaw);
    label(p,"CDMX",crimson,side*1.087,1.537,-.695,.045,yaw);
    for (let i = 0; i < 3; i++) {
      box(p, green, side*1.089,1.911,-2.272,.025,.863,.24).rotation.x = i*Math.PI/3;
    }
    box(p, white, side*1.108,1.911,-2.272,.02,.52,.066);
    box(p, white, side*1.108,1.911,-2.272,.02,.067,.305);
    for (let i = 0; i < 5; i++) {
      box(p, i%2 ? green : crimson, side*1.078,.631,-1.086+i*.345,.023,.392,.167).rotation.x = -.505;
    }
    for (const z of [-2.601,.323]) {
      box(p, black, side*1.078,2.673,z,.055,.174,.376);
      box(p, z > 0 ? white : red, side*1.112,2.673,z,.038,.123,.313,z > 0 ? "white" : "red");
    }
    box(p, steel, side*.427,1.429,-2.93,.843,1.828,.034,"metal");
    box(p, white, side*.427,1.429,-2.952,.806,1.787,.023);
    box(p, black, side*.427,1.88,-2.971,.674,.681,.03);
    box(p, glass, side*.427,1.88,-2.992,.618,.632,.017,"pane");
    if (side > 0) label(p,"911",white,.427,1.864,-3.005,.044,Math.PI);
    else label(p,"CDMX",white,-.427,1.864,-3.005,.032,Math.PI);
    box(p, black, side*.127,1.453,-2.99,.141,.063,.062);
    for (let i = 0; i < 5; i++) {
      const y = .543 + i*.138;
      const stripe = surface([side*.022,y+.24,0, side*.822,y,0, side*.822,y+.137,0, side*.022,y+.377,0],
        side < 0 ? [0,1,2,0,2,3] : [0,2,1,0,3,2]);
      part(p, stripe, i%2 ? green : crimson, 0,0,-2.974);
    }
    box(p, black, side*.982,.87,-2.913,.168,.55,.052);
    box(p, red, side*.982,.751,-2.949,.129,.246,.042,"stop");
    box(p, amber, side*.982,1.016,-2.949,.129,.13,.042,"signal");
    box(p, side > 0 ? red : white, side*.881,2.53,-2.96,.203,.198,.047,side > 0 ? "red" : "white");
    box(p, chrome, side*.913,2.857,-1.18,.048,.049,3.142,"metal");
  }
  box(p, white, 0,2.91,-1.269,1.214,.163,1.046);
  for (let i = 0; i < 6; i++) box(p, steel, 0,2.999,-1.581+i*.125,.914,.019,.056,"metal");
  box(p, black, 0,2.863,.263,1.877,.083,.357);
  m.beacons = pair(.502,2.988,.263);
  for (const [i, pos] of m.beacons.entries()) {
    box(p, i ? white : red, ...pos,.814,.162,.307,i ? "white" : "red");
    for (const dz of sides) box(p, chrome, pos[0],pos[1],pos[2]+dz*.155,.027,.159,.013,"metal");
  }
  return m;
}

const blinkRed = 0xff1239;
function ecobici(s: Spec) {
  const m = chassis("ecobici", s, pair(.028,.907,.847), pair(.028,.753,-.896), [0,-2,0]);
  const p = m.group, crank: Point = [0,.302,-.103], stem: Point = [0,.973,.323];
  rod(p, lime, crank, [0,.363,.185],.095,.089,"paint");
  rod(p, lime, [0,.363,.185],[0,.794,.365],.095,.089,"paint");
  rod(p, black, crank, [0,.916,-.261],.057);
  rod(p, lime, [0,.314,-.106],[0,.654,-.192],.071,.072,"paint");
  rod(p, black, [0,.669,.397],stem,.071);
  rod(p, chrome, stem, [0,1.137,.289],.041);
  box(p, black, 0,.936,-.262,.223,.079,.267);
  box(p, lime, 0,.908,-.262,.221,.021,.266);
  box(p, black, 0,.877,-.262,.109,.048,.111);
  disc(p, black, ...crank,.108,.135,"metal");
  disc(p, steel, ...crank,.049,.197,"metal");
  box(p, black, -.088,.364,-.33,.056,.086,.522).rotation.x = .077;
  // Rear wheel skirt, rack and integrated brake lamp.
  box(p, black, 0,.74,-.548,.202,.038,.655);
  box(p, black, 0,.752,-.859,.163,.089,.065);
  box(p, blinkRed, 0,.753,-.896,.122,.054,.017,"stop");
  for (const side of sides) {
    const rear: Point = [side*.064,.344,-.556], front: Point = [side*.064,.344,.556];
    rod(p, black, rear, [side*.042,.302,-.103],.033);
    rod(p, black, rear, [side*.033,.698,-.207],.029);
    rod(p, steel, rear, [side*.07,.74,-.828],.018);
    rod(p, lime, front, [side*.039,.7,.401],.048,.042,"paint");
    rod(p, chrome, [side*.104,.302,-.103],[side*.104,.302+side*.153,-.103],.027).userData.crank = 1 * side;
    box(p, black, side*.148,.302+side*.153,-.103,.129,.027,.09).userData.crank = 2 * side;
    box(p, amber, side*.215,.302+side*.153,-.103,.009,.018,.072).userData.crank = 2 * side;
    box(p, lime, side*.07,.603,-.517,.024,.222,.531);
    label(p,"ECO",black,side*.086,.607,-.517,.032,side*Math.PI/2);
    rod(p, steel, [0,1.132,.289],[side*.244,1.149,.256],.034);
    rod(p, rubber, [side*.222,1.149,.26],[side*.327,1.152,.182],.045,.045,"paint");
    rod(p, black, [side*.093,.785,.512],[side*.035,.767,.362],.024);
  }
  // Shallow, flared wire basket. Both top rails and the base are open.
  for (const y of [.79,.914,1.038]) {
    const w = .186 + (y-.79)*.19, d = .138 + (y-.79)*.146;
    for (const side of sides) {
      box(p, black, side*w,y,.627,.014,.014,2*d);
      box(p, black, 0,y,.627+side*d,2*w,.014,.014);
    }
  }
  for (const side of sides) {
    for (let i = -3; i <= 3; i++) {
      rod(p, steel, [i*.062,.79,.627+side*.138],[i*.078,1.038,.627+side*.174],.009);
    }
    for (let i = -1; i <= 1; i++) {
      rod(p, steel, [side*.186,.79,.627+i*.069],[side*.234,1.038,.627+i*.087],.009);
    }
  }
  for (let i = -2; i <= 2; i++) box(p, black, i*.062,.788,.627,.012,.011,.276);
  box(p, lime, 0,.907,.795,.224,.103,.037);
  box(p, black, 0,.907,.817,.161,.083,.043);
  box(p, white, 0,.907,.842,.123,.053,.015,"head");
  box(p, 0xe5fbff, 0,.907,.852,.083,.033,.009,"led");

  // Seated rider with offset feet on the crank, a reflective jacket and a vented helmet.
  const riderStart = p.children.length;
  const jacket = 0x216178, denim = 0x24344b, skin = 0xa35e41;
  const torso = part(p, new SphereGeometry(1,10,6),jacket,0,1.254,-.136);
  torso.scale.set(.209,.36,.144);
  torso.rotation.x = .341;
  box(p, lime, 0,1.301,-.269,.308,.039,.026).rotation.x = .341;
  for (const side of sides) {
    const elbow: Point = [side*.227,1.184,.048], hand: Point = [side*.277,1.157,.225];
    rod(p, jacket, [side*.145,1.427,-.084],elbow,.114,.112,"paint");
    rod(p, jacket, elbow,hand,.086,.086,"paint");
    box(p, black, ...hand,.086,.085,.096);
    const knee: Point = [side*.145,.612+side*.119,.024+side*.106];
    rod(p, denim, [side*.105,1.004,-.233],knee,.144,.136,"paint").userData.crank = 3 * side;
    rod(p, denim, knee,[side*.153,.406+side*.153,-.156],.106,.113,"paint").userData.crank = 4 * side;
    box(p, white, side*.153,.364+side*.153,-.09,.111,.085,.232).userData.crank = 2 * side;
  }
  part(p,new SphereGeometry(1,10,6),skin,0,1.654,.016).scale.set(.14,.178,.155);
  part(p,new SphereGeometry(1,10,5),lime,0,1.765,.009).scale.set(.164,.118,.185);
  box(p, black, 0,1.719,.127,.275,.033,.179);
  box(p, glass, 0,1.662,.154,.214,.047,.041,"pane");
  for (const side of sides) {
    rod(p, black, [side*.132,1.731,-.018],[side*.103,1.545,.065],.016);
    rod(p, black, [side*.137,1.67,.028],[side*.101,1.67,.152],.018);
  }
  for (const part of p.children.slice(riderStart)) part.userData.rider = true;
  // A curved mudguard over the front tyre, below the basket.
  const guard: Point[][] = [];
  for (let i = 0; i <= 14; i++) {
    const t = (-49 + i*12)*deg;
    guard.push([[-.046,.354],[-.04,.375],[.04,.375],[.046,.354]].map(([x,r]) =>
      [x,.344+r*Math.cos(t),.556-r*Math.sin(t)]));
  }
  loft(p, black, guard, false);
  for (const side of sides) box(p, black, side*.056,1.873,.013,.026,.014,.139);
  for (const part of p.children.slice(-2)) part.userData.rider = true;
  return m;
}

// Inline garage art uses the same 320 by 180 view box as the other V2 pack.
const icons: Record<Id,string> = {
  vocho_eco: `
    <path fill="#fcfdfa" d="M51 114Q66 50 129 43Q186 34 213 82L225 104Z"/>
    <path fill="#23455a" d="M76 85Q90 57 132 53L133 85ZM142 52Q182 48 201 84H142Z"/>
    <rect x="124" y="31" width="43" height="13" rx="3" fill="#ffe7a4"/>
    <path fill="#008453" d="M30 125Q26 100 67 85H211Q271 88 287 127V137H30Z"/>
    <path d="M42 129Q68 66 110 127H212Q246 66 280 127" fill="none" stroke="#036748" stroke-width="7"/>
    <path d="M22 132H46M269 132H295M109 132H210" stroke="#dfe6e7" stroke-width="6"/>
    <path d="M141 98H193V118H141Z" fill="white"/>
    <path d="M145 102h10m-5 0v12m8 0v-12h7v12m-7-6h7m4-6 10 12m0-12-10 12m17 0v-12" stroke="#008453" stroke-width="2.8" fill="none"/>
    <ellipse cx="274" cy="111" rx="6" ry="9" fill="#fff1bc"/><path stroke="#fa2426" stroke-width="7" d="M34 109v10"/>
    <rect x="170" y="72" width="27" height="9" fill="#ff2332"/> `,
  ambulancia: `
    <path fill="#fafcfe" d="M21 135V32H205V54H251L274 88L299 99V135Z"/>
    <path fill="#1d3c51" d="M213 61H246L263 87H213Z"/>
    <path stroke="#007656" stroke-width="11" d="M21 95H283M66 64H31m9-16 18 32m0-32L40 80"/>
    <path stroke="#cc0e3b" stroke-width="5" d="M21 105H296M24 41H203"/>
    <path stroke="#cc0e3b" stroke-width="10" d="M176 27H199M295 110V123"/>
    <path stroke="#eee" stroke-width="10" d="M158 27H175"/>
    <path d="M98 53H81V78H98M81 65H94M107 78V53H123V65H107L125 78M134 53V78H151V53M161 78V53L172 66L183 53V78" stroke="#007656" stroke-width="5" fill="none"/>
    <path d="M112 131L124 111M145 131L157 111M178 131L190 111" stroke="#cb1237" stroke-width="12"/>
    <path d="M128 131L140 111M161 131L173 111M194 131L206 111" stroke="#007656" stroke-width="12"/> `,
  ecobici: `
    <g fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path d="M79 112L119 63L146 126L79 112M240 112L205 38H183" stroke="#131e2b" stroke-width="8"/>
      <path d="M127 79L146 126L184 113L215 61" stroke="#9be321" stroke-width="10"/>
      <path d="M100 55H132M47 68H110" stroke="#14212e" stroke-width="9"/>
      <path d="M228 63L223 32H270L263 63ZM226 47H266M239 33V61M254 33V61" stroke="#8295a4" stroke-width="4"/>
      <path d="M62 85H100" stroke="#9be321" stroke-width="19"/>
      <path d="M43 68H49" stroke="#ff1239" stroke-width="6"/>
      <path d="M270 46H275" stroke="white" stroke-width="7"/>
      <path d="M146 126L157 142H166" stroke="#768495" stroke-width="5"/>
    </g>`,
};
function thumbnail(id: Id) {
  const bike = id === "ecobici";
  const wheels = (bike ? [79,240] : [73,249]).map(x => bike
    ? `<circle cx="${x}" cy="112" r="39" fill="none" stroke="#131e2b" stroke-width="8"/>
       <path d="M${x} 77v70m-35-35h70m-60-25 50 50m0-50-50 50" stroke="#a6b4c2" stroke-width="2"/>`
    : `<circle cx="${x}" cy="131" r="22" fill="#131e2b"/><circle cx="${x}" cy="131" r="12" fill="#bfced8"/>
       <circle cx="${x}" cy="131" r="7" fill="#f2f6f8"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><ellipse cx="160" cy="152" rx="141" ry="7" fill="#121a27"/>${bike ? wheels+icons[id] : icons[id]+wheels}</svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

function vehicle(data: Omit<NostalgiaVehicle, "name" | "thumb" | "build">, factory: (s: Spec) => Model): NostalgiaVehicle {
  return { ...data, name: data.nameEs, thumb: thumbnail(data.id), build: () => factory(data.spec) };
}

export const NOSTALGIA_DRIVABLE_VEHICLES: NostalgiaVehicle[] = [
  vehicle({
    id: "vocho_eco", nameEs: "Vocho Taxi Ecológico 1995", nameEn: "1995 Eco Taxi Beetle", short: "Vocho Eco",
    kindEs: "Taxi ecológico", kindEn: "Classic eco taxi", accent: "#24d28c", topKmh: 132, mass: 840, stats: [5,7,9,2],
    spec: {
      length: 4.096, width: 1.65, height: 1.664, wheelbase: 2.4, wheelRadius: .31, reverseKmh: 31,
      accel: 7.9, brake: 12.6, steerLow: 41*deg, steerHigh: 6.8*deg, yawResponse: 11.8, cornering: 1.22,
      grip: 8.7, driftGrip: 1.72, driftYaw: 1.16, arm: 5.95, eye: [.287,1.214,.665],
      suspension: { frequency: 9.9, damping: .54, pitch: .0068, roll: .0076, bounce: .008 },
      axles: { front: 1.2, rear: -1.2, face: .774, rim: .19 }, gears: 4, idle: 825, red: 5100,
    },
  }, vocho),
  vehicle({
    id: "ambulancia", nameEs: "Ambulancia ERUM CDMX", nameEn: "CDMX ERUM Ambulance", short: "ERUM",
    kindEs: "Rescate y urgencias médicas", kindEn: "Emergency medical rescue", accent: "#ff355d", topKmh: 164, mass: 4180, stats: [6,7,7,8],
    spec: {
      length: 6.05, width: 2.22, height: 3.069, wheelbase: 3.72, wheelRadius: .396, reverseKmh: 29,
      accel: 7.2, brake: 12.2, steerLow: 37*deg, steerHigh: 6.1*deg, yawResponse: 7.8, cornering: 1.04,
      grip: 8.3, driftGrip: 2.3, driftYaw: .72, arm: 8.72, eye: [.43,1.816,1.917],
      suspension: { frequency: 8.3, damping: .63, pitch: .0063, roll: .0087, bounce: .009 },
      axles: { front: 1.96, rear: -1.76, face: .988, rim: .24 }, gears: 6, idle: 740, red: 4650,
    },
  }, ambulance),
  vehicle({
    id: "ecobici", nameEs: "Ecobici CDMX", nameEn: "CDMX Ecobici", short: "Ecobici",
    kindEs: "Bicicleta pública", kindEn: "Bike-share cruiser", accent: "#9be321", topKmh: 32, mass: 24, stats: [1,4,10,1],
    spec: {
      length: 1.81, width: .694, height: 1.883, wheelbase: 1.112, wheelRadius: .344, reverseKmh: 5,
      accel: 3.35, brake: 7.9, steerLow: 48*deg, steerHigh: 9*deg, yawResponse: 16, cornering: 1.12,
      grip: 10.4, driftGrip: 3.2, driftYaw: .52, arm: 3.84, eye: [0,1.673,.251],
      suspension: { frequency: 13, damping: .74, pitch: .0049, roll: -.018, bounce: .006 },
      axles: { front: .556, rear: -.556, face: .027, rim: .296 }, gears: 3, idle: 40, red: 115,
    },
  }, ecobici),
];

// The extra pack already decodes the shared hub/UV format. Check at compile
// time so either installer can run first. Supply the same hooks when used alone.
function kindOf(vehicle: NostalgiaVehicle, model: Model, index: number): Kind {
  const { id, spec } = vehicle, { length, width, height, wheelRadius, axles } = spec;
  const r = width/2 + .03, count = Math.max(2, Math.ceil((length-2*r)/(r*1.25))+1);
  return {
    id, spec, length, width, height, geometry: [index,index,index], front: axles.front, rear: axles.rear,
    nose: length/2, tail: -length/2, radius: wheelRadius, head: model.head, stop: model.stop,
    exhaust: model.exhaust, bar: !!model.beacons, sign: model.sign ?? null,
    discs: Array.from({ length: count }, (_,i) => ({ z: length/2-r-(length-2*r)*i/(count-1), r })),
  };
}

// Keep the normal siren toggle, replacing only the police sedan's low blue/red halos.
function ambulanceLights(fleet: Fleet, kind: Kind, beacons: Pair) {
  const commit = fleet.commit;
  fleet.commit = function(dt) {
    kind.bar = false;
    try { commit.call(this, dt); } finally { kind.bar = true; }
    for (const car of fleet.cars) {
      if (car.kind !== kind || car.flash <= .02 || car.lod < 0) continue;
      const c = Math.cos(car.heading), s = Math.sin(car.heading);
      for (const [i, [x,y,z]] of beacons.entries()) {
        const phase = (env.uTime.value*1.9 + i*.5)%1;
        if (phase >= .5 || (phase*6)%1 <= .35) continue;
        const power = car.flash*(.45 + .55*fleet.night());
        fleet.quads.add(QUAD.HALO, car.x+c*x+s*z, car.y+y+car.heave, car.z-s*x+c*z, 3.1,3.1,0,
          1.6*power, (i ? 1.54 : .035)*power, (i ? 1.46 : .045)*power, 0);
      }
    }
  };
}

const installed = new WeakSet<Fleet>();
function installFleet(fleet: Fleet, scene: Scene) {
  if (installed.has(fleet)) return;
  const batch = scene.getObjectByName("vehicles");
  if (!(batch instanceof BatchedMesh)) throw new Error("Create the vehicle fleet before installing the nostalgia models");
  const entries = optionalModels(NOSTALGIA_DRIVABLE_VEHICLES);
  const vertices = entries.reduce((n,e) => n + e.geo.getAttribute("position").count, batch.geometry.getAttribute("position").count);
  const indices = entries.reduce((n,e) => n + e.geo.getIndex()!.count, batch.geometry.getIndex()!.count);
  batch.setGeometrySize(vertices, indices);
  for (const { vehicle, model, geo } of entries) {
    const index = batch.addGeometry(geo);
    geo.dispose();
    const kind = fleet.kinds[vehicle.id] = kindOf(vehicle, model, index);
    if (model.beacons) ambulanceLights(fleet, kind, model.beacons);
  }
  installed.add(fleet);
}

/** Register before createUi, then call the installer with (fleet, g.scene) after createFleet. */
export function registerNostalgiaDrivableVehicles() {
  for (const v of NOSTALGIA_DRIVABLE_VEHICLES) if (!CATALOG.some(({ id }) => id === v.id)) CATALOG.push(v);
  return installFleet;
}
