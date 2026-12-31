import { Vector3 } from "three";

// North pavement of Álvaro Obregón. +Z follows the row towards
// Orizaba, +X points in towards the buildings, away from traffic.
export const street = { x:801.62751, y:.15, z:951.72221, heading:1.77642465 };
export const spots = [2.6,7.3,12] as const;
export const tarp = { half:.745, reach:1.73, height:1.14 } as const;

const c = Math.cos(street.heading), s = Math.sin(street.heading);
export function atStreet(x: number, z: number, y=0) {
  return new Vector3(street.x+c*x+s*z,street.y+y,street.z-s*x+c*z);
}
