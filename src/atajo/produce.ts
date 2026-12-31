import { BatchedMesh, Matrix4, type Mesh, Sphere, Vector3 } from "three";
import { reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import { clamp, type Body } from "../drive/body";
import { specOf } from "../drive/catalog";
import { furnitureMaterial } from "../world/furniture-material";
import { CAT, Kit } from "../world/furniture-models";
import { courses, START } from "./course";

// Local X is the lane, positive to the driver's right. +Z faces the grid.
// Use the street tangent here. The car heading interpolates into the next bend.
const mid = 348, centre = { ...START }, next = { ...START };
courses.avenue.at(mid, 0, centre);
courses.avenue.at(mid + 1, 0, next);
const heading = Math.atan2(next.x - centre.x, next.z - centre.z);
const fx = Math.sin(heading), fz = Math.cos(heading);
const { METAL, TRIM, WARM, LEAF } = CAT;
const cream = 0xffefcb, ink = 0x103135, iron = 0x364342, gold = 0xffb723;
const orange = 0xff7d12, lime = 0xa5ca29;

// Painted slice and a broad arrow on a cantilever at the kerb. Both boards
// face approaching traffic, even when the first load has been knocked over.
function board(k: Kit, s: number, side: number, peel: number) {
  const z = mid - s, post = -side * 4.75, x = -side * 2.37, y = 3.45;
  k.box(post, 2.19, z, .13, 4.38, .13, iron, METAL)
    .box(post, .12, z, .45, .24, .52, ink)
    .box(x, 4.32, z, 4.99, .12, .12, iron, METAL)
    .pipe([[post, 1.77, z], [-side * 3.2, 3.27, z]], .057, .057, 6, iron, METAL)
    .box(x, y, z + .1, 4.81, 1.71, .12, cream, TRIM)
    .box(x, y, z + .17, 4.67, 1.57, .045, ink, TRIM)
    .box(x, y - .73, z + .2, 4.65, .09, .03, peel, WARM);
  const u = -3.87 * side;
  k.disc(u, y, z + .21, .59, 20, peel, TRIM)
    .disc(u, y, z + .22, .51, 20, cream, TRIM)
    .disc(u, y, z + .23, .455, 20, peel, WARM);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + .15;
    k.pipe([[u, y, z + .24], [u + .46 * Math.cos(a), y + .46 * Math.sin(a), z + .24]], .032, .012, 4, cream, TRIM);
  }
  k.box(-side * 2.06, y, z + .216, 2.06, .4, .036, cream, WARM);
  const n = k.pos.length / 3;
  k.pos.push(-side * 1.08, y - .65, z + .24, -.17 * side, y, z + .24, -side * 1.08, y + .65, z + .24);
  for (let i = 0; i < 3; i++) { k.nor.push(0, 0, 127); k.tone.push(255, 237, 197, WARM); }
  k.idx.push(n, n + 1, n + 2);
}

function market() {
  const k = new Kit();
  board(k, 315, 1, orange);
  board(k, 359, -1, lime);
  // Striped canvas over the pallets beside each truck. The camionetas
  // themselves belong to the fleet and occupy s=321 and s=376.
  for (const sign of [1, -1]) {
    const z = mid - (sign === 1 ? 327.5 : 365.8), colour = sign === 1 ? 0xe75325 : 0x058166;
    const x = -3.21 * sign;
    for (const d of [-2.49, 2.49]) {
      k.box(x - 1.49 * sign, 1.28, z + d, .067, 2.56, .067, iron, METAL)
        .box(x, 2.45, z + d, 3.09, .072, .072, iron, METAL)
        .pipe([[x - sign * 1.49, 1.65, z + d], [x - sign * .52, 2.46, z + d]], .037, .037, 6, iron, METAL);
    }
    for (let j = 0; j < 9; j++) {
      const a = x + (j - 4) * .36, paint = j % 2 ? cream : colour;
      k.box(a, 2.56, z, .36, .048, 5.35, paint, TRIM, 0, .032)
        .box(a, 2.37, z + 2.67, .36, .23, .046, paint, TRIM)
        .disc(a, 2.265, z + 2.699, .18, 10, paint, TRIM);
    }
    for (let j = 0; j < 10; j++)
      k.box(x + 1.61 * sign, 2.38 - .017 * (j - 4.5), z + .53 * (j - 4.5), .044, .36, .53, j % 2 ? colour : cream, TRIM);
  }
  // The taper leaves the Mérida intersection clear. Cones are soft markers.
  for (const [s, x] of [[240,-4.8],[252,-4.35],[264,-3.65],[276,-2.85],[299,-1.45],[304,-.5],[309,.35],[313,1],
    [335,4.75],[340,4],[345,2.85],[350,1.4],[354,.1],[358,-.92]]) {
    const z = mid - s;
    k.box(x, .036, z, .45, .072, .45, ink)
      .lathe(x, z, [[.192,.07],[.107,.41],[.055,.64],[0,.64]], 7, gold, TRIM)
      .lathe(x, z, [[.137,.31],[.11,.425]], 7, cream, WARM);
  }
  return k.geometry();
}

const halfX = .44, halfZ = .49, height = .38;
function crate(peel = 0, bins = 1, low = false) {
  const k = new Kit(), top = (bins - 1) * height;
  for (let i = 0; i < bins; i++) {
    const y = i * height;
    const paint = i < bins - 1 || !peel ? 0xbc733b : peel === orange ? 0xc93820 : 0x08765c;
    k.box(0, y, 0, .83, .36, .926, 0x683c24)
      .box(0, y - .103, 0, .87, .128, .963, 0xd09352)
      .box(0, y + .079, 0, .87, .153, .963, paint, TRIM);
    for (const x of [-.385, .385]) k.box(x, y, 0, .081, height, .98, 0xe3ad6f);
  }
  if (peel) {
    for (let j = 0; j < 12; j++) {
      const colour = j % 3 ? peel : peel === orange ? gold : 0x67b728;
      const x = (j % 4 - 1.5) * .194, z = (Math.floor(j / 4) - 1) * .259;
      k.ball(x, top + .197 + .034 * Math.sin(j * 8), z, .117, low ? 5 : 6, low ? 2 : 3, colour, TRIM, .96);
    }
    k.ball(.06, top + .308, .25, .12, 6, 3, peel, TRIM)
      .ball(.15, top + .41, .25, .084, 5, 3, 0x408235, LEAF, .32);
  }
  return k.geometry();
}

function fruit(colour: number) {
  return new Kit().ball(0, 0, 0, .115, 7, 4, colour, TRIM)
    .ball(.044, .107, .015, .05, 5, 3, 0x30682d, LEAF, .51).geometry();
}

// Match the fleet's overlapping collision discs for the race car.
const car = specOf("deportivo"), radius = car.width / 2 + .03;
const count = Math.max(2, Math.ceil((car.length - 2 * radius) / (radius * 1.25)) + 1);
const discs = Array.from({ length: count }, (_, i) => (car.length / 2 - radius) * (1 - 2 * i / (count - 1)));
type Load = {
  kind: 1 | 2; x: number; s: number; bins: number; first: number;
  age: number; kick: number; vx: number; vz: number;
};

export function createProduce(g: Game, prepare?: (mesh: Mesh) => void) {
  // Without WEBGL_multi_draw the renderer issues a draw per visible
  // instance. Keep an intact stack together until the first collision.
  const low = g.quality.mobile || g.quality.tier === "low";
  const shapes = [market(), crate(), fruit(orange), fruit(lime),
    ...[orange, lime].flatMap(peel => [2, 3, 4].map(n => crate(peel, n, low)))];
  const material = furnitureMaterial();
  // 48 stacks on the street and a broken rectangle of pallets by the
  // orange van. At most four crates and two pieces of loose fruit each.
  const batch = new BatchedMesh(1 + (48 + 20) * 6, shapes.reduce((n, p) => n + p.attributes.position.count, 0),
    shapes.reduce((n, p) => n + p.index!.count, 0), material);
  const [stalls, empty, looseOrange, looseLime, ...stacks] = shapes.map(p => {
    const id = batch.addGeometry(p);
    p.dispose();
    return id;
  });
  batch.name = "Querétaro · frutas";
  batch.sortObjects = false;
  batch.castShadow = !low;
  batch.receiveShadow = true;
  batch.position.set(centre.x, 0, centre.z);
  batch.rotation.y = heading + Math.PI;
  batch.boundingSphere = new Sphere(new Vector3(0, 2, 35), 80);
  batch.addInstance(stalls);
  const loads: Load[] = [], matrix = new Matrix4(), pitch = new Matrix4();
  function stack(kind: 1 | 2, x: number, s: number, bins: number) {
    const first = batch.addInstance(empty);
    for (let i = 1; i < bins; i++) batch.addInstance(empty);
    for (let i = 0; i < 2; i++) batch.addInstance(kind === 1 ? looseOrange : looseLime);
    loads.push({ kind, x, s, bins, first, age: -1, kick: 0, vx: 0, vz: 0 });
  }
  for (const [kind, side, start, end] of [[1, 1, 315, 333], [2, -1, 359, 381]] as const) {
    for (let row = 0; row < 6; row++) {
      const s = start + halfZ + row * (end - start - 2 * halfZ) / 5;
      const canopy = kind === 1 ? row === 3 || row === 4 : row === 1 || row === 2;
      for (let col = 0; col < (canopy ? 6 : 3); col++) {
        stack(kind, side * (.71 - col * .9), s, 2 + (row + col) % 3);
      }
    }
  }
  // The 15 cm pavement here runs from −5.2 to −10.75 m. Leave a path
  // along the shops and a gap at the van's side door. The same fruit
  // physics apply to cutting behind the sign as through the slalom.
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      if (row === 2 && col < 2) continue;
      stack(1, -5.96 - .92 * col, 318.48 + row * 1.11, 2 + (row + 2 * col) % 3);
    }
  }
  // Share the live furniture program. A bare batch forces a new shader
  // variant to compile the moment the market comes into view at speed.
  prepare?.(batch);
  g.scene.add(batch);
  let contacts = 0, moving = 0;
  function reset() {
    contacts = moving = 0;
    for (const l of loads) {
      l.age = -1;
      batch.setGeometryIdAt(l.first, stacks[(l.kind - 1) * 3 + l.bins - 2]);
      batch.setMatrixAt(l.first, matrix.makeTranslation(l.x, (l.x < -5 ? .15 : 0) + height / 2, mid - l.s));
      for (let i = 1; i < l.bins + 2; i++) batch.setVisibleAt(l.first + i, false);
    }
    update(0);
  }

  function step(b: Body): 0 | 1 | 2 {
    const dx = b.x - centre.x, dz = b.z - centre.z;
    const s = mid + dx * fx + dz * fz, lane = dz * fx - dx * fz;
    if (s < 311 || s > 385 || (s > 337 && s < 355) || lane < -11.5 || lane > 7) return 0;
    const speed = Math.hypot(b.vx, b.vz);
    if (speed < .2) return 0;
    const cs = Math.cos(b.heading - heading), sn = Math.sin(b.heading - heading);
    const half = halfX * Math.abs(cs) + halfZ * Math.abs(sn);
    let mass = 0, event: 0 | 1 | 2 = 0;
    for (let j = 0; j < loads.length; j++) {
      const l = loads[j], ds = l.s - s, dl = l.x - lane;
      if (l.age >= 0 || Math.abs(ds) > 3 || Math.abs(dl) > 3) continue;
      for (let i = 0; i < discs.length; i++) {
        const d = discs[i], u = Math.max(0, Math.abs(ds - d * cs) - halfZ), v = Math.max(0, Math.abs(dl + d * sn) - halfX);
        if (u * u + v * v >= radius * radius) continue;
        // How much wood lies across the car's path? Using first-tick
        // penetration would make an identical strike depend on frame phase.
        const across = dl * cs + ds * sn;
        const depth = clamp((radius + half - Math.abs(across)) / (2 * half), 0, 1);
        mass += (.03 + .97 * depth ** 1.5) * .1 * l.bins / 3;
        if (!(contacts & l.kind)) { event = l.kind; contacts |= l.kind; }
        l.age = 0;
        l.kick = Math.min(1, speed / 26) * (.6 + .4 * depth);
        l.vx = (b.vz * fx - b.vx * fz) * .1 + Math.sign(dl) * l.kick * 3;
        l.vz = -(b.vx * fx + b.vz * fz) * .11;
        batch.setGeometryIdAt(l.first, empty);
        moving++;
        break;
      }
    }
    if (mass) {
      const keep = 1 / (1 + mass);
      b.vx *= keep; b.vz *= keep; b.forward *= keep; b.slip *= keep;
    }
    return event;
  }

  function update(dt: number) {
    const x = g.focus.x - centre.x, z = g.focus.z - centre.z;
    batch.visible = x * x + z * z < 280 * 280;
    if (!moving) return;
    const calm = reducedMotion();
    for (let j = 0; j < loads.length; j++) {
      const l = loads[j];
      if (l.age < 0 || l.age >= 2) continue;
      const start = l.age === 0;
      const t = l.age = calm ? 2 : Math.min(2, l.age + dt);
      if (t === 2) moving--;
      for (let i = 0; i < l.bins + 2; i++) {
        const id = l.first + i, loose = i >= l.bins;
        if (calm && i) { batch.setVisibleAt(id, false); continue; }
        if (start && i) batch.setVisibleAt(id, true);
        // Closed-form drag and ballistic arcs keep debris independent of
        // frame rate. Two pieces of fruit per load get a bounce and a roll.
        const seed = ((id * 37) % 23) / 22, side = i % 2 ? 1 : -1;
        const drag = loose ? 1.55 : 2.8, travel = (1 - Math.exp(-drag * t)) / drag;
        const vx = l.vx + side * (1 + seed) * (loose ? 2.4 : 1.55) * l.kick;
        const vz = l.vz * (.55 + seed * .75);
        const roll = loose ? travel * Math.hypot(vx, vz) / .115 : side * Math.PI * Math.min(1, t * (1.9 + seed));
        const floor = loose ? .115 : .19 * Math.abs(Math.cos(roll)) + halfZ * Math.abs(Math.sin(roll));
        const y0 = loose ? l.bins * height : i * height;
        const up = (loose ? 3 + seed * 2 : 1 + seed * 1.6) * l.kick;
        const hit = (up + Math.sqrt(up * up + 30 * y0)) / 15;
        const bounce = t - hit;
        const y = t < hit ? y0 + t * (up - 7.5 * t) : Math.max(0, bounce * ((15 * hit - up) * (loose ? .42 : .13) - 7.5 * bounce));
        const yaw = loose ? Math.atan2(vx, vz) : side * (seed + .35) * travel * 4;
        const margin = loose ? 4.82 : 4.36;
        matrix.makeRotationY(yaw).multiply(pitch.makeRotationX(roll));
        const unloading = l.x < -5;
        const px = unloading ? clamp(l.x + vx * travel, -10.12, -5.75) : clamp(l.x + vx * travel, -margin, margin);
        matrix.setPosition(px, floor + y + (unloading ? .15 : 0), mid - l.s + vz * travel);
        batch.setMatrixAt(id, matrix);
      }
    }
  }

  reset();
  return { step, update, reset, dispose() { batch.removeFromParent(); batch.dispose(); material.dispose(); } };
}
