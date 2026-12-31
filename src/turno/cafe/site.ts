import type { Game, Place } from "../../core/types";

// Seven metres along the south face of 0,2 / 33488. Local +Z faces
// Álvaro Obregón. The sidewalk is level all the way to the kerb.
export const VERA_CAFE = { x: 33.108996, y: .15, z: 1108.115940, heading: .2341421634 };
const s = Math.sin(VERA_CAFE.heading), c = Math.cos(VERA_CAFE.heading);
export function fromCafe(u: number, v: number) {
  return { x: VERA_CAFE.x + u*c + v*s, z: VERA_CAFE.z - u*s + v*c };
}

// Leave both mug hooks visible above the walker's shoulders in portrait.
export const CAFE_APPROACH = { ...fromCafe(0, 3.4), heading: -2.8032, onFoot: true };
export const CAFE_STOP = { ...fromCafe(0, 8.5), heading: -1.3578 };
export const cafe:Place = {
  ...CAFE_APPROACH,id:"story-foto-cafe",es:"La de Siempre",en:"La de Siempre",
  sub:"Álvaro Obregón · Roma Norte",
};
// Missing or still-loading scenery must never block the pavement.
export const cafeFronts = new WeakSet<Game>();

// In the storefront's local frame. A cup rests on the work surface or
// hangs by its handle from one of these two brass pegs.
export const CAFE_TABLE = { x: -2, y: .79, z: 1.06 };
export const CAFE_HOOKS = {
  window:  { x: -1.49, y: 1.54, z: .53 },
  counter: { x: 1.52, y: 1.55, z: .78 },
};

// Feed the street layout only while the storefront is present. The
// building collider already supplies the wall behind the shop.
export function cafeContacts(add: (x: number, z: number, r: number) => void) {
  const put = (u: number, v: number, r: number) =>
    add(VERA_CAFE.x + u*c + v*s, VERA_CAFE.z - u*s + v*c, r);
  for (let i = 0; i < 4; i++) put(CAFE_TABLE.x - .51 + i*.34, CAFE_TABLE.z, .396);
  for (let i = 0; i < 7; i++) put(.66 + i*.36, .429, .405);
  for (let i = 0; i < 6; i++) put(-2.94 + i*.39, .184, .19);
  put(3.02, 1.097, .254);
}
