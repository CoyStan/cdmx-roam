/** From the bakery to the loading zone just before Chiapas. Keep the
 * kerb clear of parked cars and the crates people use to save a space.
 * Moving traffic, lights, crossing paths and the far kerb stay live. */
export const BAKERY_BAY = { x: 910.53, z: 1330.49, heading: .2381 };
const dx = Math.sin(BAKERY_BAY.heading), dz = Math.cos(BAKERY_BAY.heading);
export function inLoadingBay(x: number, z: number) {
  if (z < 1329 || z > 1523 || x < 909 || x > 960) return false;
  return Math.abs((x - BAKERY_BAY.x) * dz - (z - BAKERY_BAY.z) * dx) < .85;
}
