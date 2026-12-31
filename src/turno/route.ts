import type { Game, Place } from "../core/types";
import type { Pose } from "../drive/place";

// Orizaba is divided here. The pedestrian opening is on the opposite
// carriageway, which would start a new rider with a U-turn. Allow a full
// wheelbase before Querétaro's stop bar so the front tyre clears the paint.
export const MOTO_START: Pose = { x: 922.735, z: 1327.972, heading: -2.915889 };
export const CASA_LAMM: Pose = { x: 849, z: 950, heading: -1.36966 };
// In front of the print and the door, on the pavement. Keep the Atlas
// place distinct from the GPS pin so it never re-snaps to a vehicle lane.
export const STUDIO_DOOR:Place = {id:"foto-roma",x:890.26,z:1217.34,heading:-2.914,
  es:"Foto Roma",en:"Foto Roma",sub:"Orizaba · Zacatecas",onFoot:true};
export const FOTO_ROMA = { id: STUDIO_DOOR.id, name: STUDIO_DOOR.es, x:STUDIO_DOOR.x, z:STUDIO_DOOR.z };
export const TURN_POINTS = [
  { x: 902.660, z: 1223.357, distanceM: 107.91, direction: "right", street: "Zacatecas" },
  { x: 1145.710, z: 1173.083, distanceM: 356.14, direction: "left", street: "Mérida" },
  { x: 1080.402, z: 900.869, distanceM: 636.10, direction: "left", street: "Álvaro Obregón" },
] as const;

// Luz waits at the north kerb of Álvaro Obregón, just east of Mérida.
// Westbound all the way, she pulls in across Orizaba from the gallery.
export const PULL_OUT: Pose = { x: 1092.466, z: 895.968, heading: -1.365614 };
export const DROP_OFF: Pose = { x: 801.898, z: 957.182, heading: -1.365168 };

/** On the pavement alongside the front of the car, clear of its roofline. */
export function luzStandAt({ x, z, heading }: Pose): Pose {
  const s = Math.sin(heading), c = Math.cos(heading);
  return { x: x - c * 2.4 + s * 2.65, z: z + s * 2.4 + c * 2.65, heading: heading + Math.PI / 2 };
}
export const LUZ_STAND = luzStandAt(DROP_OFF);

/** Face Luz along the pavement. Both actors' carrying hands are on the
 * road side, in full view of the camera ahead of the parked car. */
export function courierStandAt(car: Readonly<Pose>): Pose {
  const luz = luzStandAt(car), h = car.heading;
  return { x: luz.x + .97*Math.sin(h), z: luz.z + .97*Math.cos(h), heading: h + Math.PI };
}

// Each traffic update replaces the short-lived list of car contacts.
// Reserve the handoff separately for walkers planning farther ahead.
export const customerSpace = new WeakMap<Game, { x: number; z: number; r: number }>();
export function customerBlocked(g: Game, x: number, z: number, r: number) {
  const spot = customerSpace.get(g);
  return !!spot && (x-spot.x)**2 + (z-spot.z)**2 < (r+spot.r)**2;
}
