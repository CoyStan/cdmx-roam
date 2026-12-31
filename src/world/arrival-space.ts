// Reserve room for a person at every drop-in, including when the furniture
// in a neighbouring chunk is generated after the player has already arrived.
import type { BufferGeometry } from "three";
import { KINDS, STRIDE, type Block } from "./furniture-place";

type Point = { x: number; z: number };
type Disc = Point & { r: number };
type Footprint = { x: number; z: number; radius: number };
const clearance = .8; // Player radius, arms and room for the first step.

export function propBounds(models: Record<string, BufferGeometry[]>) {
  return KINDS.map(({ models: name }) => {
    let x = 0, z = 0;
    for (const model of models[name] ?? []) {
      const p = model.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > 2.3) continue; // The arm of a street lamp can span a whole lane.
        x = Math.max(x, Math.abs(p.getX(i)));
        z = Math.max(z, Math.abs(p.getZ(i)));
      }
    }
    return { x, z, radius: Math.hypot(x, z) };
  });
}

// Long objects such as bus platforms need an oriented footprint. A circle
// around the whole platform would block every door on adjacent lanes.
function touches(dx: number, dz: number, r: number, box: Footprint, angle: number, scale: number) {
  if (dx * dx + dz * dz >= (r + box.radius * scale) ** 2) return false;
  const c = Math.cos(angle), s = Math.sin(angle);
  const u = Math.max(0, Math.abs(dx * c - dz * s) - box.x * scale);
  const v = Math.max(0, Math.abs(dx * s + dz * c) - box.z * scale);
  return u * u + v * v < r * r;
}

export class ArrivalSpace {
  private cells = new Map<number, Point[]>();
  private x = Infinity;
  private z = Infinity;

  constructor(points: Point[], private bounds: Footprint[], private blocks: Map<string, Block>, private fixed: Disc[]) {
    for (const p of points) {
      const k = Math.floor(p.x / 32) * 65536 + Math.floor(p.z / 32);
      const list = this.cells.get(k) ?? [];
      list.push(p);
      this.cells.set(k, list);
    }
  }

  // Used at placement time only, including walk-only benches and shop fittings.
  reserved(x: number, z: number, radius: number, kind?: number, angle = 0, scale = 1) {
    const box = kind === undefined ? null : this.bounds[kind];
    const r = (box ? box.radius * scale : radius) + clearance;
    for (let i = Math.floor((x - r) / 32); i <= Math.floor((x + r) / 32); i++)
      for (let j = Math.floor((z - r) / 32); j <= Math.floor((z + r) / 32); j++) {
        const list = this.cells.get(i * 65536 + j);
        if (!list) continue;
        for (const p of list) {
          const dx = x - p.x, dz = z - p.z;
          if (box ? touches(dx, dz, clearance, box, angle, scale) : dx * dx + dz * dz < r * r) return true;
        }
      }
    return false;
  }

  // Edge recovery and car exits have no fixed coordinates. Walk-only
  // benches first appear after the mode switch, so protect the latest exit.
  land(p: Point) { this.x = p.x; this.z = p.z; }
  overlaps(x: number, z: number, radius: number) {
    return (x - this.x) ** 2 + (z - this.z) ** 2 < (radius + clearance) ** 2;
  }
  hides(x: number, z: number, kind: number, angle: number, scale: number) {
    return touches(this.x - x, this.z - z, clearance, this.bounds[kind], angle, scale);
  }

  // Test the already built blocks before choosing a lane or a door.
  occupied(x: number, z: number, radius = clearance) {
    for (const p of this.fixed) if ((x - p.x) ** 2 + (z - p.z) ** 2 < (p.r + radius) ** 2) return true;
    for (const b of this.blocks.values()) {
      if (Math.abs(b.x - x) > 320 || Math.abs(b.z - z) > 320) continue;
      for (let i = 0, o = 0; i < b.n; i++, o += STRIDE) {
        if (touches(x - b.data[o], z - b.data[o + 2], radius, this.bounds[b.kind[i]], b.data[o + 3], b.data[o + 4])) return true;
      }
    }
    return false;
  }
}
