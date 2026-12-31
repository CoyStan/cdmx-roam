import type { Point, RoadRoute } from "../../core/navigation";
import type { Pose } from "../../drive/place";
import { stops } from "../../v2/mosaic/route";

export const start = stops[1].at;
export const finish = stops[2].at;
const nodes: Point[] = [start,...stops[2].via, finish];
const d = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.z-b.z);
let total = 0;
const points = nodes.map((p,i) => {
  if (i) total += d(nodes[i-1],p);
  return { ...p,distanceM:total };
});
export const path: RoadRoute = {points,distanceM:total};

export function along(point:Point) {
  let best = Infinity, at = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i], dx = b.x-a.x, dz = b.z-a.z, length = b.distanceM-a.distanceM;
    const t = Math.min(1,Math.max(0,((point.x-a.x)*dx+(point.z-a.z)*dz)/(length*length)));
    const gap = (a.x+t*dx-point.x)**2+(a.z+t*dz-point.z)**2;
    if (gap < best) { best = gap; at = a.distanceM+t*length; }
  }
  return at;
}

export function walkMark(s:number,side:number,out:Pose) {
  s = Math.max(0,Math.min(s,total));
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i];
    if (b.distanceM < s) continue;
    const length = b.distanceM-a.distanceM, dx = (b.x-a.x)/length, dz = (b.z-a.z)/length;
    out.x = a.x + (s-a.distanceM)*dx + side*dz;
    out.z = a.z + (s-a.distanceM)*dz - side*dx;
    out.heading = Math.atan2(dx,dz);
    return;
  }
}
