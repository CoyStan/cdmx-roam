export type Step = { x: number; z: number };
export const threshold = -2.24;

/** Floor clearances in metres in the same frame as the storefront. Keep
 * the camera inside the parapet and out of the sleeping alcove furniture. */
export function clearFloor(x:number,z:number) {
  if (!Number.isFinite(x+z) || x<.53 || x>9.7 || z< -3.98 || z>-.54) return false;
  if (x<5.21) {
    if ((x<1.25 || x>4.23) && (z< -3.15 || z> -1.27)) return false;
    if (x>4.26 && z> -1.51) return false;
    return true;
  }
  if (x<6) return Math.abs(z-threshold)<.36;
  if (z< -3.72 || z>-.77) return false;
  return !(x<9.1 && z> -1.65);
}

export function moveInside(p:Step,dx:number,dz:number) {
  const length = Math.hypot(dx,dz);
  if (!Number.isFinite(length)) return;
  const n = Math.max(1,Math.ceil(Math.min(length,14)/.055)), scale = 1/Math.max(1,length/14)/n;
  for (let i=0;i<n;i++) {
    if (clearFloor(p.x+dx*scale,p.z)) p.x+=dx*scale;
    if (clearFloor(p.x,p.z+dz*scale)) p.z+=dz*scale;
  }
}
