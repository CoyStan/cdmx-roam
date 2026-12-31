// La camioneta: an old stake-bed pickup with a loudspeaker. Original, generic
// shapes, built from boxes the first time the mission starts and added to the
// fleet batch, so it drives, collides, lights up and sounds like any other car.
import { BatchedMesh, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, type Scene } from "three";
import { STREET, type Spec, type Vehicle } from "../../drive/catalog";
import type { Fleet, Kind } from "../../drive/fleet";
import { packVehicleGeometry } from "../vehicles/extra_drivable_vehicles";
import { TRUCK } from "./shared/rules.mjs";

export const TRUCK_ID = "fierro";
const deg = Math.PI / 180;
/** Local metres: +Z forward, +X the driver's left. The bed floor and its inner box hold the pile. */
export const BED = { floor: .93, back: -2.56, front: -.42, half: .82, rail: 1.92 };

const spec: Spec = {
  length: 5.36, width: 1.94, height: 2.36, wheelbase: 3.3, wheelRadius: .37, reverseKmh: TRUCK.reverseKmh,
  accel: TRUCK.accel, brake: TRUCK.brake, steerLow: 33 * deg, steerHigh: 6.6 * deg, yawResponse: 5, cornering: .8,
  grip: 7, driftGrip: 2.05, driftYaw: .66, arm: 8.4, eye: [.43, 1.66, .78],
  suspension: { frequency: 4.7, damping: .3, pitch: .015, roll: .021, bounce: .024 },
  axles: { front: 1.7, rear: -1.6, face: .9, rim: .2 }, gears: 4, idle: 600, red: 3600,
};
/** What the load may change. Everything else stays as built. */
const empty = { accel: spec.accel, roll: spec.suspension.roll, pitch: spec.suspension.pitch, frequency: spec.suspension.frequency };

const vehicle: Vehicle = {
  id: TRUCK_ID, name: "Camioneta de fierro viejo", short: "Fierro viejo", kindEs: "Camioneta de redilas", kindEn: "Stake-bed pickup",
  accent: "#e8a13a", thumb: "vehicles/pesero.webp", topKmh: TRUCK.topKmh, stats: [3, 3, 4, 8], spec,
};

type Surface = "paint" | "metal" | "pane" | "head" | "stop" | "cabin" | "signal";
const teal = 0x3d8a86, tealDark = 0x2f6d6a, cream = 0xe9dcc0, rust = 0x8b4a27, wood = 0x9b6a3b, woodDark = 0x7a5230;
const black = 0x161b24, rubber = 0x22252e, steel = 0x7c8794, chrome = 0xcfd8dc, glass = 0x1c3a4c, white = 0xfff4d6, red = 0xd4202a, amber = 0xffa224, grey = 0x9aa3ab;

function model() {
  const root = new Group(); root.name = TRUCK_ID;
  const part = (parent: Group, geo: BufferGeometry, color: number, x: number, y: number, z: number, surface: Surface = "paint") => {
    const mesh = new Mesh(geo, new MeshStandardMaterial({ color })); mesh.name = surface; mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  const box = (c: number, x: number, y: number, z: number, w: number, h: number, d: number, f: Surface = "paint", parent = root) => part(parent, new BoxGeometry(w, h, d), c, x, y, z, f);
  const wheels = {} as Record<"frontLeft" | "frontRight" | "rearLeft" | "rearRight", Group>;
  const { wheelRadius: r, axles: a } = spec, tyre = .25;
  for (const front of [true, false]) for (const side of [1, -1]) {
    const pivot = new Group(); pivot.position.set(side * (a.face - tyre / 2), r, front ? a.front : a.rear); root.add(pivot);
    wheels[((front ? "front" : "rear") + (side > 0 ? "Left" : "Right")) as keyof typeof wheels] = pivot;
    part(pivot, new CylinderGeometry(r, r, tyre, 14), rubber, 0, 0, 0).rotation.z = Math.PI / 2;
    part(pivot, new CylinderGeometry(a.rim, a.rim, .02, 10), front && side > 0 ? rust : steel, side * (tyre / 2 + .002), 0, 0, "metal").rotation.z = Math.PI / 2;
    part(pivot, new CylinderGeometry(.07, .07, .05, 8), black, side * (tyre / 2 + .02), 0, 0, "metal").rotation.z = Math.PI / 2;
  }
  // Frame, bumpers and a sagging exhaust.
  box(black, 0, .5, .05, 1.1, .16, 4.9);
  box(chrome, 0, .56, 2.62, 1.9, .16, .12, "metal"); box(steel, 0, .58, -2.64, 1.86, .13, .1, "metal");
  box(rust, .52, .57, 2.63, .5, .17, .125, "metal");
  // Nose: a square hood, a grille of bars and round lamps.
  box(teal, 0, .98, 2.02, 1.78, .5, 1.12); box(tealDark, 0, 1.25, 1.98, 1.6, .06, 1.02);
  box(rust, -.52, 1.0, 2.3, .72, .44, .5); // The fender that came from another truck.
  box(black, 0, .98, 2.59, 1.2, .34, .04);
  for (let i = 0; i < 5; i++) box(chrome, 0, .86 + i * .06, 2.615, 1.16, .022, .02, "metal");
  const head: [[number, number, number], [number, number, number]] = [[.72, .98, 2.6], [-.72, .98, 2.6]];
  for (const [x, y, z] of head) { part(root, new CylinderGeometry(.13, .13, .06, 12), chrome, x, y, z - .01, "metal").rotation.x = Math.PI / 2; part(root, new CylinderGeometry(.105, .105, .04, 12), white, x, y, z + .025, "head").rotation.x = Math.PI / 2; }
  for (const side of [1, -1]) box(amber, side * .72, .78, 2.6, .16, .07, .04, "signal");
  // Cab: tall and upright, one door in another colour.
  box(teal, 0, 1.02, .78, 1.86, .62, 1.42); box(teal, 0, 1.62, .5, 1.8, .6, .86); box(tealDark, 0, 1.95, .5, 1.84, .07, .98);
  box(cream, -.935, 1.02, .72, .03, .56, 1.02); // Passenger door.
  box(glass, 0, 1.6, .95, 1.6, .46, .05, "pane"); box(glass, 0, 1.62, .06, 1.5, .4, .04, "cabin");
  for (const side of [1, -1]) { box(glass, side * .905, 1.62, .5, .03, .42, .7, "cabin"); box(black, side * 1.0, 1.46, 1.02, .12, .2, .05); box(chrome, side * .94, 1.2, .62, .03, .035, .14, "metal"); }
  box(black, 0, 1.36, .97, 1.7, .05, .05); // Wiper rail.
  // The bed and its stake sides, patched with planks of different ages.
  box(woodDark, 0, BED.floor - .05, -1.5, 1.86, .1, 2.34);
  box(black, 0, .72, -1.5, 1.7, .34, 2.2);
  for (const side of [1, -1]) {
    for (let i = 0; i < 4; i++) box(woodDark, side * .92, 1.42, -2.55 + i * .7, .07, 1.0, .09);
    for (let i = 0; i < 4; i++) box(i === 2 && side > 0 ? cream : i % 2 ? wood : woodDark, side * .945, 1.07 + i * .25, -1.5, .035, .15, 2.3);
    box(red, side * .94, .78, -2.6, .08, .16, .05, "stop");
  }
  for (let i = 0; i < 3; i++) box(i === 1 ? wood : woodDark, 0, 1.1 + i * .27, -.36, 1.84, .16, .04);
  box(woodDark, 0, 1.06, -2.66, 1.84, .2, .04); // A low tail board: the load hangs over it.
  const stop: [[number, number, number], [number, number, number]] = [[.94, .78, -2.62], [-.94, .78, -2.62]];
  // Loudspeaker rack on the roof: two horns facing forward and back.
  box(steel, 0, 2.03, .5, 1.3, .04, .5, "metal");
  for (const [z, turn] of [[.74, 1], [.26, -1]] as const) {
    const horn = part(root, new CylinderGeometry(.21, .06, .34, 12, 1, true), grey, .0 + turn * .0, 2.2, z, "metal"); horn.rotation.x = turn * Math.PI / 2;
    part(root, new CylinderGeometry(.07, .07, .16, 8), black, 0, 2.2, z - turn * .2, "metal").rotation.x = Math.PI / 2;
    for (const side of [1, -1]) box(steel, side * .12, 2.1, z - turn * .12, .03, .16, .03, "metal");
  }
  // A spare on the side, a rope and the sign painted by hand.
  part(root, new CylinderGeometry(.34, .34, .2, 12), rubber, .99, 1.42, -2.0).rotation.z = Math.PI / 2;
  box(cream, 0, 1.36, -.335, 1.5, .5, .012);
  letters(root, "FIERRO", black, 0, 1.47, -.327, .034, Math.PI);
  letters(root, "VIEJO", red, 0, 1.25, -.327, .034, Math.PI);
  letters(root, "FIERRO VIEJO", black, .965, 1.57, -1.5, .03, Math.PI / 2);
  letters(root, "FIERRO VIEJO", black, -.965, 1.57, -1.5, .03, -Math.PI / 2);
  return { group: root, wheels, head, stop, exhaust: [-.5, .34, -2.6] as [number, number, number] };
}

// Five rows of three: enough for a sign painted with a wide brush.
const FONT: Record<string, number[]> = { F: [7, 4, 6, 4, 4], I: [7, 2, 2, 2, 7], E: [7, 4, 6, 4, 7], R: [6, 5, 6, 5, 5], O: [7, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], J: [1, 1, 1, 5, 7] };
function letters(parent: Group, text: string, color: number, x: number, y: number, z: number, unit: number, yaw: number) {
  const pos: number[] = [], index: number[] = [];
  [...text].forEach((ch, i) => FONT[ch]?.forEach((mask, row) => {
    for (let col = 0; col < 3; col++) {
      if (!(mask & (4 >> col))) continue;
      const left = (i * 4 + col - text.length * 2 + .5) * unit, top = (2.5 - row) * unit, k = pos.length / 3;
      pos.push(left, top - unit, 0, left + unit, top - unit, 0, left + unit, top, 0, left, top, 0);
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }));
  const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(index); geo.computeVertexNormals();
  const mesh = new Mesh(geo, new MeshStandardMaterial({ color })); mesh.name = "paint"; mesh.position.set(x, y, z); mesh.rotation.y = yaw; parent.add(mesh);
}

const installed = new WeakMap<Fleet, Kind>();
/** Adds the truck to the fleet batch once. Later runs reuse the same geometry. */
export function installTruck(fleet: Fleet, scene: Scene): Kind {
  const known = installed.get(fleet); if (known) return known;
  const batch = scene.getObjectByName("vehicles");
  if (!(batch instanceof BatchedMesh)) throw new Error("fleet batch missing");
  const m = model(), geo = packVehicleGeometry(m as Parameters<typeof packVehicleGeometry>[0]);
  batch.setGeometrySize(batch.geometry.getAttribute("position").count + geo.getAttribute("position").count, batch.geometry.getIndex()!.count + geo.getIndex()!.count);
  const index = batch.addGeometry(geo); geo.dispose();
  m.group.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshStandardMaterial).dispose(); } });
  const { length, width, height, wheelRadius, axles } = spec, r = width / 2 + .03, count = Math.max(2, Math.ceil((length - 2 * r) / (r * 1.25)) + 1);
  const kind: Kind = {
    id: TRUCK_ID, spec, length, width, height, geometry: [index, index, index], front: axles.front, rear: axles.rear, nose: length / 2, tail: -length / 2,
    radius: wheelRadius, head: m.head, stop: m.stop, exhaust: m.exhaust, bar: false, sign: null,
    discs: Array.from({ length: count }, (_, i) => ({ z: length / 2 - r - ((length - 2 * r) * i) / (count - 1), r })),
  };
  if (!STREET.some((v) => v.id === TRUCK_ID)) STREET.push(vehicle);
  fleet.kinds[TRUCK_ID] = kind; installed.set(fleet, kind);
  return kind;
}

/** load 0..1. A full truck pulls a little less and leans a lot more. It never gets faster than empty. */
export function setLoad(load: number) {
  const k = Math.max(0, Math.min(1, load));
  spec.accel = empty.accel * (1 - .14 * k);
  spec.suspension.roll = empty.roll * (1 + 1.5 * k);
  spec.suspension.pitch = empty.pitch * (1 + .9 * k);
  spec.suspension.frequency = empty.frequency * (1 - .22 * k);
}
