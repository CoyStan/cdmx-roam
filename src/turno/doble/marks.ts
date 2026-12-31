/** Coordinates on the plaza, in metres. Positive u is right as seen by the
 * panoramic camera. Positive v is behind the group, towards the monument. */
export const azimuth = 2.979, face = azimuth - Math.PI;
const c = -Math.cos(azimuth), s = Math.sin(azimuth), x0 = 1359.76, z0 = -973.81;

export function spot(u: number, v = 0) {
  return { x: x0 + c * u + s * v, z: z0 + s * u - c * v };
}

export function local({ x, z }: { x: number; z: number }) {
  return { u: c * (x - x0) + s * (z - z0), v: s * (x - x0) - c * (z - z0) };
}
