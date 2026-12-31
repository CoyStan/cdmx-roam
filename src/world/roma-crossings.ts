import { GROUND, type Chunk, type Graph } from "../core/types";
import { COVER } from "./ground-shader";

// Corners with no crossing paint in the original street tiles. Select
// intersections by position so road IDs can change on a new map bake.
const corners = [
  [920,1317], [903,1223,"Calle Orizaba"],         // Bend before Zacatecas
  [1018,1199], [1146,1173],                       // Zacatecas
  [1120,1070], [1086,924], [1080,901],            // Mérida and both sides of the median
  [957,927], [833,953],                           // Álvaro Obregón
] as const;

interface Stripe {
  x: number; z: number; dx: number; dz: number;
  half: number; depth: number; surface: number;
}
const empty: Stripe[] = [];

/** Reuse the ground batch, paint wear, shadows and distance cut. Each
 * strip belongs to exactly one tile even if it crosses a tile boundary. */
export function crossingPaint(c: Chunk, graph: Graph): Stripe[] {
  if (c.cx < 1 || c.cx > 2 || c.cz < 1 || c.cz > 2) return empty;
  const bands: Stripe[] = [];
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const [x,z,bend] of corners) {
    if (Math.floor(x / 512) !== c.cx || Math.floor(z / 512) !== c.cz) continue;
    const arms = graph.around(x, z, 2).filter(e => {
      const n = e.pts.length;
      return e.cls < 6 && (Math.hypot(e.pts[0]-x, e.pts[1]-z) < 1.2 ||
        Math.hypot(e.pts[n-2]-x, e.pts[n-1]-z) < 1.2);
    });
    for (const e of arms) {
      const incoming = Math.hypot(e.pts[0]-x, e.pts[1]-z) > 1.2;
      let cross = 0;
      for (const other of arms) if (other.name !== e.name) cross = Math.max(cross, other.half);
      // Skip short links inside a split junction. Leave the full central
      // garden and the curved slip lane free of overlapping rectangles.
      if (!cross || e.length < 2 * (cross + 5) || e.back) continue;
      // On the curved approach, take the crossing back to the straight
      // kerbs so it cannot meet the bars on the adjacent carriageway.
      if (e.name === bend) cross += 4;
      const width = Math.min(e.half - .28, 5.2);
      const strip = (offset: number, depth: number, surface: number) => {
        graph.at(e, incoming ? e.length - offset : offset, p);
        bands.push({ ...p, half: width, depth, surface });
      };
      strip(cross + 2.04, 2.8, GROUND.ZEBRA);
      if (incoming) strip(cross + 4.39, .38, COVER.STOPLINE);
    }
  }
  return bands;
}
