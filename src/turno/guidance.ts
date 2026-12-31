import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial } from "three";
import { clamp } from "../drive/body";
import type { Game } from "../core/types";
import type { RoadRoute } from "../core/navigation";
import type { Pose } from "../drive/place";
import { sample, totalMetres } from "./course";

const mint = new Color("#71ffce"), dark = new Color("#142720"), amber = new Color("#ffb91f");
const segments = 48;

/** Sparse paint on the street. Resample the pavement only for a new mark,
 * and use one transparent draw including the marker above Luz. */
export function createGuidance(g: Game) {
  const geo = new BufferGeometry(), points = new Float32Array(segments*18), colours = new Float32Array(segments*18);
  const position = new BufferAttribute(points, 3).setUsage(DynamicDrawUsage);
  const colour = new BufferAttribute(colours, 3).setUsage(DynamicDrawUsage);
  geo.setAttribute("position", position);
  geo.setAttribute("color", colour);
  const mat = new MeshBasicMaterial({
    vertexColors: true, side: DoubleSide, transparent: true, depthWrite: false,
    toneMapped: false, opacity: .89, polygonOffset: true, polygonOffsetUnits: -1, polygonOffsetFactor: -1,
  });
  mat.forceSinglePass = true;
  const mesh = new Mesh(geo, mat);
  mesh.name = "Ruta · Primer turno";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  g.scene.add(mesh);
  const marks = Array.from({length: 12}, () => ({ x: 0, z: 0, heading: 0, y: 0, s: -1 }));
  let k = 0;
  function point(x: number, y: number, z: number, color: Color) {
    color.toArray(colours, k);
    points[k++] = x; points[k++] = y; points[k++] = z;
  }
  function stripe(p: Pose, side: number, y: number, scale: number, color: Color) {
    const sn = Math.sin(p.heading) * scale, cs = Math.cos(p.heading) * scale;
    const x = p.x - cs * side - sn * .36, z = p.z + sn * side - cs * .36;
    const ax = p.x + sn * .42, az = p.z + cs * .42;
    const dx = sn * .46 * scale, dz = cs * .46 * scale;
    point(ax,y,az,color); point(x,y,z,color); point(x-dx,y,z-dz,color);
    point(ax,y,az,color); point(x-dx,y,z-dz,color); point(ax-dx,y,az-dz,color);
  }
  let lastRoad: RoadRoute | undefined;
  function update(s: number, turnIn: number, along: boolean, car?: Readonly<Pose>, road?: RoadRoute) {
    k = 0;
    if (lastRoad !== road) {
      lastRoad = road;
      for (const mark of marks) mark.s = -1;
    }
    if (along) {
      const pitch = turnIn < 53 ? 6 : 17;
      const first = Math.ceil((s+4)/pitch);
      for (let i = first; i <= first+(pitch === 6 ? 6 : 2); ++i) {
        const d = i*pitch;
        if (d > (road?.distanceM ?? totalMetres) - 9) break;
        const p = marks[i%marks.length];
        if (d !== p.s) {
          if (road) {
            const { points } = road;
            let i = 1;
            while (i < points.length && points[i].distanceM < d) ++i;
            if (i >= points.length) break;
            const a = points[i-1], b = points[i], mix = (d-a.distanceM)/Math.max(.001,b.distanceM-a.distanceM);
            p.x = a.x+(b.x-a.x)*mix;
            p.z = a.z+(b.z-a.z)*mix;
            p.heading = Math.atan2(b.x-a.x,b.z-a.z);
          } else sample(d, p);
          p.y = g.collider.floor(p.x, p.z, .15) + .047;
          p.s = d;
        }
        const scale = clamp((d-s-4)/4, 0, 1) * (pitch === 6 ? 1.06 : .9);
        if (scale < .1) continue;
        stripe(p, 1, p.y, scale*1.14, dark);
        stripe(p,-1, p.y, scale*1.14, dark);
        stripe(p, 1, p.y+.01, scale, mint);
        stripe(p,-1, p.y+.01, scale, mint);
      }
    }
    if (car) {
      const dx = g.camera.position.x-car.x, dz = g.camera.position.z-car.z, l = Math.hypot(dx,dz);
      if (l > 3 && l < 105) {
        const y = g.collider.floor(car.x, car.z, .15)+2.04, scale = clamp(l*.024, .35, 1.3);
        for (const side of [-1, 1]) {
          const x = car.x + dz/l*scale*side, z = car.z - dx/l*scale*side;
          point(car.x,y,car.z,amber); point(x,y+scale*.85,z,amber); point(x,y+scale*1.45,z,amber);
          point(car.x,y,car.z,amber); point(x,y+scale*1.45,z,amber); point(car.x,y+scale*.6,car.z,amber);
        }
      }
    }
    mesh.visible = k > 0;
    geo.setDrawRange(0, k/3);
    if (k) { position.needsUpdate = true; colour.needsUpdate = true; }
  }
  return { update, hide() { mesh.visible = false; }, dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); } };
}
