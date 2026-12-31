// Walls come from the real footprints, one segment per visible facade, in a hash
// of 8 m cells. Loaded floors follow the actual terrain and active landmark
// triangles. Keep the old hill field for pre-stream planting queries.
import { BIT, GroundHeight, ROAD_SIZE as N, roadMask } from "./ground-height";
import type { CityLimits } from "./city-limits";
import { Color, InstancedMesh, Matrix4, Mesh, type Object3D, Vector3 } from "three";
import { NW, SE, SIZE, corridor } from "../core/region";
import { inflate } from "../core/pack";
import type { Chunk, Collider } from "../core/types";

const CELL = 8, SURFACE_LIMIT = 6;
export const LIFT = 0.13; // Landmarks stand on the pavement.
// Match the authored 2.4 m low field and the summit terrace in castle_masks.
// The remaining faces still participate in horizontal wall/camera sections.
const PLATFORM = LIFT + 2.4, SUMMIT = LIFT + 43.02;
export type Field = { x: number; z: number; w: number; h: number; scale: number; at: number };
type Hero = { hill?: boolean; field: Field };
export type Polygon = number[][]; // Open rings of alternating world x,z. Exterior first, then holes.

export function containsPoint(rings: Polygon, x: number, z: number) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
      if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
    }
  }
  return inside;
}

const key = (i: number, j: number) => (i + 2048) * 4096 + j + 2048;
// Keep distant probes from wrapping onto a loaded tile in the next column.
const tileKey = (i: number, j: number) => i >= -2048 && i < 2048 && j >= -2048 && j < 2048
  ? key(i, j) : i + "," + j;
const heroKey = (x: number, z: number) => key(Math.floor(x / 64), Math.floor(z / 64));

// Both indices live for exactly one tile load. Keep a single map entry.
class CollisionTile extends GroundHeight {
  readonly roads: Uint8Array;
  constructor(c: Chunk) {
    super(c);
    this.roads = c.terrain?.roads ?? roadMask(c.data);
  }
}

// Visit every cell touched by a segment, including short crossings near a
// grid corner. Use the same traversal for wall insertion and camera rays.
function segmentCells(ax: number, az: number, bx: number, bz: number, visit: (id: number) => void) {
  if (az > bz) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; }
  const end = Math.floor(bz / CELL);
  let from = Math.floor(ax / CELL);
  for (let j = Math.floor(az / CELL); j <= end; j++) {
    const to = Math.floor((j === end ? bx : ax + (bx - ax) * ((j + 1) * CELL - az) / (bz - az)) / CELL);
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) visit(key(i, j));
    from = to;
  }
}

// The same pack-local categories and crown palettes as the manifest builder.
// Water jets, leaves and other decoration must not turn into steps or walls.
const nonSolid: Record<string, number[]> = {
  cdmx_markets_plazas: [5, 15, 16], cdmx_plazas_fountains: [4, 5], centro_palaces: [5],
  centro_sur_extra: [5], chapultepec_aqueduct_alameda: [16], chapultepec_bosque_icons: [6, 7],
  chapultepec_extra: [7, 8, 9], chapultepec_gateway: [4, 5], condesa_revolucion: [8],
  coyoacan: [5, 14], coyoacan_barrio_gems: [5], legorreta_juarez_sanrafael: [8],
  mitikah_cineteca: [7], reforma_corridor: [8], reforma_museums_parks: [6],
  roma_condesa: [3, 4], san_angel_icons: [6], unam_campus_extra: [13],
};
const crowns: Record<string, number[]> = {
  benito_juarez_icons: [0x60753e, 0x486539, 0x7555a4, 0x9666c1, 0xba8dd9, 0x8054b1, 0xaa82d3, 0xb594e0],
  legorreta_juarez_sanrafael: [0x305a37, 0x3f7041],
  cdmx_plazas_fountains: [0x365638, 0x557441, 0x668748, 0x809645],
  condesa_revolucion: [0x395d3b, 0x54773e, 0x477441, 0x668a49, 0x62864a, 0x789650],
  mitikah_cineteca: [0x315e39, 0x50783d, 0x678c47, 0x638d4c, 0x49783d],
};
type Face = { a: Vector3; b: Vector3; c: Vector3; walkable: boolean; ceiling: boolean; hill: boolean };
export type SurfaceLayer = (visible: boolean) => void;

function heightAt(a: Vector3, b: Vector3, c: Vector3, x: number, z: number) {
  // Like Three's vertical ray, measure each signed sub-area relative to
  // the query. A shared edge then has exactly opposite signs in its two
  // triangles, even at the lip of a narrow step far from the origin.
  const ax = a.x - x, az = a.z - z, bx = b.x - x, bz = b.z - z, cx = c.x - x, cz = c.z - z;
  const u = bx * cz - bz * cx, v = cx * az - cz * ax, w = ax * bz - az * bx;
  if ((u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0)) return -Infinity;
  const det = u + v + w;
  return det ? a.y + ((b.y - a.y) * v + (c.y - a.y) * w) / det : -Infinity;
}

export class World implements Collider {
  dynamic: Collider["dynamic"] = [];
  private walls = new Map<number, number[]>(); // ax, az, bx, bz, height, owner
  private wallCells = new Map<Chunk, Set<number>>();
  private contours: Polygon[] = []; // Negative wall owners are permanent landmark contours.
  private replaced = new Set<Hero>();
  limits?: CityLimits;
  private ground = new Map<number | string, CollisionTile>();
  private lastX = NaN;
  private lastZ = NaN;
  private lastFloor = 0;
  private surfaces = new Map<number, Set<Face>>();
  private refined = new Set<Polygon>();
  private rebuilt = new Map<Hero, number>();
  private data = new Uint8Array();
  private heroCells = new Map<number, Hero[]>();

  async load(heroes: Hero[]) {
    const bytes = new Uint8Array(await inflate("landmarks/fields.bin"));
    for (const { field } of heroes) {
      if (field.at + field.w * field.h > bytes.length) throw new Error("Incomplete landmarks/fields.bin");
    }
    this.data = bytes; this.heroCells.clear();
    for (const h of heroes) for (let i = Math.floor(h.field.x / 64); i <= Math.floor((h.field.x + h.field.w) / 64); i++)
      for (let j = Math.floor(h.field.z / 64); j <= Math.floor((h.field.z + h.field.h) / 64); j++) (this.heroCells.get(key(i, j)) ?? this.heroCells.set(key(i, j), []).get(key(i, j))!).push(h);
  }
  private indexWall(ax: number, az: number, bx: number, bz: number, height: number, owner: number, cells?: Set<number>) {
    segmentCells(ax, az, bx, bz, id => {
      cells?.add(id);
      let walls = this.walls.get(id);
      if (!walls) this.walls.set(id, walls = []);
      walls.push(ax, az, bx, bz, height, owner);
    });
  }
  addLandmarkWalls(polygons: Polygon[], anchor?: Hero) {
    // The manifest section is a ground-level obstacle. Cover the full 2.4 m
    // walkable field range plus lift and foot clearance, without inventing roofs.
    for (const polygon of polygons) {
      const owner = -this.contours.push(polygon);
      for (const ring of polygon) {
        for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2)
          this.indexWall(ring[j], ring[j + 1], ring[i], ring[i + 1], 3, owner);
      }
    }
    if (anchor && !anchor.hill && polygons.length) this.replaced.add(anchor);
  }
  // One layer per rendered LOD. Switch faces atomically with the visual slot.
  // The returned switch retains no meshes, materials or geometry buffers.
  addLandmarkSurfaces(group: Object3D, pack: string, contours: Polygon[], anchor?: Hero): SurfaceLayer {
    const layer = new Map<number, Face[]>(), hill = !!anchor?.hill;
    const skip = nonSolid[pack] ?? [];
    const leaves = new Set(crowns[pack]?.map(hex => new Color(hex).toArray()
      .reduce((rgb, f) => rgb * 256 + Math.round(255 * Math.sqrt(f)), 0)));
    const matrix = new Matrix4(), normal = new Vector3(), edge = new Vector3();
    group.updateMatrixWorld(true);
    group.traverseVisible(mesh => {
      if (!(mesh instanceof Mesh)) return;
      const { index, attributes: { position, tone, _panel, panel }, groups } = mesh.geometry;
      const ranges = Array.isArray(mesh.material) ? groups : [{ start: 0, count: index?.count ?? position.count }];
      for (let k = 0; k < (mesh instanceof InstancedMesh ? mesh.count : 1); k++) {
        if (mesh instanceof InstancedMesh) { mesh.getMatrixAt(k, matrix); matrix.premultiply(mesh.matrixWorld); }
        else matrix.copy(mesh.matrixWorld);
        const vertices: Vector3[] = [];
        const point = (i: number) => vertices[i] ??= new Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix);
        for (const range of ranges) {
          const mat = Array.isArray(mesh.material) ? mesh.material[range.materialIndex] : mesh.material;
          if (!mat.visible || !mat.opacity || /foliage|water|spray|reflecting pools/i.test(mat.name)) continue;
          for (let i = range.start; i < range.start + range.count; i += 3) {
            const first = index ? index.getX(i) : i;
            if ((_panel ?? panel)?.getX(first) === -5) continue;
            if (tone?.itemSize === 4) {
              const t = tone.array, p = first * 4;
              if (skip.includes(t[p + 3]) || (!t[p + 3] && leaves.has(t[p] * 65536 + t[p + 1] * 256 + t[p + 2]))) continue;
            }
            let a = point(first), b = point(index ? index.getX(i + 1) : i + 1), c = point(index ? index.getX(i + 2) : i + 2);
            if ((!hill && Math.min(a.y, b.y, c.y) > SURFACE_LIMIT) || Math.max(a.y, b.y, c.y) <= 0) continue;
            normal.subVectors(b, a).cross(edge.subVectors(c, a));
            const walkable = normal.y > 0 && (hill || normal.y >= Math.hypot(normal.x, normal.z));
            const ceiling = normal.y < 0 && -normal.y >= Math.hypot(normal.x, normal.z);
            if (a.y > b.y) [a, b] = [b, a];
            if (b.y > c.y) [b, c] = [c, b];
            if (a.y > b.y) [a, b] = [b, a];
            if (!walkable && !ceiling && a.y === c.y) continue;
            const face = { a, b, c, walkable, ceiling, hill };
            for (let u = Math.floor(Math.min(a.x, b.x, c.x) / CELL); u <= Math.floor(Math.max(a.x, b.x, c.x) / CELL); u++)
              for (let v = Math.floor(Math.min(a.z, b.z, c.z) / CELL); v <= Math.floor(Math.max(a.z, b.z, c.z) / CELL); v++) {
                const id = key(u, v);
                let cell = layer.get(id);
                if (!cell) layer.set(id, cell = []);
                cell.push(face);
              }
          }
        }
      }
    });
    let active = false;
    const toggle = (visible: boolean) => {
      if (visible === active) return;
      this.lastX = NaN;
      active = visible;
      for (const [id, faces] of layer) {
        let cell = this.surfaces.get(id);
        if (!cell) this.surfaces.set(id, cell = new Set());
        for (const face of faces) {
          if (visible) cell.add(face); else cell.delete(face);
        }
        if (!cell.size) this.surfaces.delete(id);
      }
      for (const polygon of contours) {
        if (visible) this.refined.add(polygon); else this.refined.delete(polygon);
      }
      if (anchor) {
        const count = (this.rebuilt.get(anchor) ?? 0) + (visible ? 1 : -1);
        if (count) this.rebuilt.set(anchor, count); else this.rebuilt.delete(anchor);
      }
    };
    toggle(true);
    return toggle;
  }
  // Intersect a horizontal plane with each triangle in this cell. Vertices
  // are sorted by height, so the long edge always contains one endpoint.
  private sections(id: number, y: number, visit: (ax: number, az: number, bx: number, bz: number) => void) {
    const faces = this.surfaces.get(id);
    if (!faces) return;
    for (const { a, b, c } of faces) {
      if (y < a.y || y >= c.y) continue;
      const d = y < b.y ? a : c, t = (y - a.y) / (c.y - a.y), u = (y - d.y) / (b.y - d.y);
      visit(a.x + t * (c.x - a.x), a.z + t * (c.z - a.z), d.x + u * (b.x - d.x), d.z + u * (b.z - d.z));
    }
  }
  add(c: Chunk) {
    const d = c.data, owner = key(c.cx, c.cz), cells = new Set<number>(); let at = 0;
    this.lastX = NaN;
    this.ground.set(tileKey(c.cx, c.cz), new CollisionTile(c));
    this.wallCells.set(c, cells);
    const { bho, bhi, bhv } = d as typeof d & { bho?: Uint32Array; bhi?: Uint32Array; bhv?: Int16Array };
    for (let b = 0; b < d.bn.length; b++) {
      const n = d.bn[b], h = d.bh[b] / 10;
      if (!h) { at += n; continue; }
      for (let i = 0; i < n; i++) {
        if (!d.be[at + i] || d.bb[at + i] > 12) continue;
        const k = at + ((i + 1) % n), ax = c.x + d.bv[(at + i) * 2] / 50, az = c.z + d.bv[(at + i) * 2 + 1] / 50, bx = c.x + d.bv[k * 2] / 50, bz = c.z + d.bv[k * 2 + 1] / 50;
        this.indexWall(ax, az, bx, bz, h, owner, cells);
      }
      // Inner rings are clockwise, so the same normal points into the court.
      if (bho && bhi && bhv) for (let hole = bho[b]; hole < bho[b + 1]; hole++) {
        const start = bhi[hole], end = bhi[hole + 1];
        for (let i = start, j = end - 1; i < end; j = i++)
          this.indexWall(c.x + bhv[j * 2] / 50, c.z + bhv[j * 2 + 1] / 50,
            c.x + bhv[i * 2] / 50, c.z + bhv[i * 2 + 1] / 50, h, owner, cells);
      }
      at += n;
    }
  }
  remove(c: Chunk) {
    this.lastX = NaN;
    this.ground.delete(tileKey(c.cx, c.cz));
    const owner = key(c.cx, c.cz);
    // A wall can cross a chunk seam. Keep the neighbour's segments in shared cells.
    for (const id of this.wallCells.get(c) ?? []) {
      const w = this.walls.get(id)!;
      let n = 0;
      for (let k = 0; k < w.length; k += 6) if (w[k + 5] !== owner) {
        if (n !== k) w.copyWithin(n, k, k + 6);
        n += 6;
      }
      if (n) w.length = n; else this.walls.delete(id);
    }
    this.wallCells.delete(c);
  }
  onRoad(x: number, z: number) {
    const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE), m = this.ground.get(tileKey(cx, cz))?.roads;
    if (!m) return false;
    const i = Math.floor((z - cz * SIZE) / BIT) * N + Math.floor((x - cx * SIZE) / BIT);
    return (m[i >> 3] & (1 << (i & 7))) !== 0;
  }
  private field(h: Hero, i: number, j: number) { const f = h.field; return i < 0 || j < 0 || i >= f.w || j >= f.h ? 0 : this.data[f.at + j * f.w + i] * f.scale; }
  private near(x: number, z: number) { return this.heroCells.get(heroKey(x, z)); }
  floor(x: number, z: number, y: number, walking = false) {
    // The static spawn/vehicle ceiling is lower than some staircases. Follow
    // a tread above it only when the walker can actually step onto it. Never
    // cache a height from this query for a car or someone below a roof.
    const climb = walking && y + .62 > PLATFORM && y < SURFACE_LIMIT + 1;
    const platform = climb ? Math.min(SURFACE_LIMIT, y + .62) : PLATFORM;
    // Walking, landing and shadows probe the same position with different y.
    // Only reuse contacts independent of y, until a tile or layer changes.
    let reusable = !climb && y <= 100;
    if (reusable && x === this.lastX && z === this.lastZ) return this.lastFloor;
    let g = this.ground.get(tileKey(Math.floor(x / SIZE), Math.floor(z / SIZE)))?.at(x, z) ?? .15;
    // A stale field from an unloaded neighbour can otherwise raise a player
    // through a courtyard or hide a nearby model's true paving. Flora also
    // asks for the relief from high above before the castle is streamed.
    if (y > 100) for (const h of this.near(x, z) ?? []) {
      if (!h.hill || this.rebuilt.has(h)) continue;
      const u = x - h.field.x, v = z - h.field.z; if (u < 0 || v < 0 || u >= h.field.w || v >= h.field.h) continue;
      const i = Math.floor(u - .5), j = Math.floor(v - .5), a = u - .5 - i, b = v - .5 - j;
      const t = (this.field(h, i, j) * (1 - a) + this.field(h, i + 1, j) * a) * (1 - b)
        + (this.field(h, i, j + 1) * (1 - a) + this.field(h, i + 1, j + 1) * a) * b;
      if (t > .02) g = Math.max(g, t + LIFT);
    }
    const faces = this.surfaces.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    // Resolve against the upper skin, even after a low spawn or a mesh
    // arriving underneath the player. The side sections in resolve enforce
    // step height. A downward face with standing clearance is an overhead
    // span, so its roof must not become the ground in an open passage.
    let floor = g, overhead = Infinity;
    if (faces) for (const { a, b, c, walkable, ceiling, hill } of faces) {
      const limit = hill ? SUMMIT : platform;
      if ((!walkable && (!ceiling || hill)) || c.y <= g || a.y > limit) continue;
      const top = heightAt(a, b, c, x, z);
      if (top === -Infinity || top > limit) continue;
      if (ceiling) {
        if (top >= g + 1.75) {
          reusable = false;
          if (y < top) overhead = Math.min(overhead, top);
        }
      } else floor = Math.max(floor, top);
    }
    if (!faces || floor < overhead - 1e-8) {
      if (reusable) {
        this.lastX = x; this.lastZ = z; this.lastFloor = floor;
      }
      return floor;
    }
    // Rare multi-level contact. Keep the highest tread below the span.
    for (const { a, b, c, walkable } of faces) {
      if (!walkable || c.y <= g || a.y >= overhead) continue;
      const top = heightAt(a, b, c, x, z);
      if (top < overhead - 1e-8) g = Math.max(g, top);
    }
    return g;
  }
  resolve(p: { x: number; z: number }, r: number, y: number, step = 0.62) {
    const bounded = this.limits?.constrain(p, r);
    // Offline bake tools can query the collider before streaming starts.
    const x = p.x, z = p.z;
    if (!this.limits) {
      p.x = Math.max(NW.x + r, Math.min(SE.x - r, x));
      p.z = Math.max(NW.z + r, Math.min(SE.z - r, z));
      if (p.z > corridor.join - r) {
        const inner = Math.max(corridor.west + r, Math.min(corridor.east - r, p.x));
        if (Math.abs(inner - p.x) < p.z - corridor.join + r) p.x = inner;
        else p.z = corridor.join - r;
      }
    }
    let hit = !!bounded || x !== p.x || z !== p.z;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      // Thin piers and concave contours can put several opposing edges in
      // reach. Resolve the nearest boundary once per pass, including vertices.
      let nearest = r, owner = 0, nx = 0, nz = 0, normalX = 0, normalZ = 0;
      const contact = (ax: number, az: number, bx: number, bz: number, source = 0) => {
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
        if (!l2) return;
        const t = Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.z - az) * ez) / l2));
        const qx = p.x - ax - ex * t, qz = p.z - az - ez * t, d = Math.hypot(qx, qz);
        if (d >= nearest) return;
        nearest = d; owner = source; nx = qx; nz = qz;
        normalX = ez / Math.sqrt(l2); normalZ = -ex / Math.sqrt(l2);
      };
      for (let i = Math.floor((p.x - r) / CELL); i <= Math.floor((p.x + r) / CELL); i++) for (let j = Math.floor((p.z - r) / CELL); j <= Math.floor((p.z + r) / CELL); j++) {
        const id = key(i, j), w = this.walls.get(id);
        this.sections(id, y + step, contact);
        if (w) for (let k = 0; k < w.length; k += 6) {
          if (w[k + 4] < y + .3 || (w[k + 5] < 0 && this.refined.has(this.contours[-w[k + 5] - 1]))) continue;
          contact(w[k], w[k + 1], w[k + 2], w[k + 3], w[k + 5]);
        }
      }
      if (nearest < r) {
        // With outward winding (reversed for holes), an exact hit uses the
        // edge normal. Inside a solid, cross the boundary before adding radius.
        // Exposed facades can cross adjacent buildings. Their individual
        // back faces cannot determine whether the centre is inside a solid.
        const inside = owner < 0 && containsPoint(this.contours[-owner - 1], p.x, p.z);
        const distance = inside ? -nearest : nearest;
        const push = r - distance + 1e-3;
        p.x += (nearest > 1e-8 ? nx / distance : normalX) * push;
        p.z += (nearest > 1e-8 ? nz / distance : normalZ) * push;
        moved = true;
      }
      const heroes = this.near(p.x, p.z);
      if (heroes) for (const h of heroes) {
        if (this.replaced.has(h) || this.rebuilt.has(h)) continue;
        const f = h.field, lim = y + (h.hill ? 1.5 : step) - LIFT;
        for (let i = Math.floor(p.x - r - f.x); i <= Math.floor(p.x + r - f.x); i++) for (let j = Math.floor(p.z - r - f.z); j <= Math.floor(p.z + r - f.z); j++) {
          if (this.field(h, i, j) <= lim) continue;
          const nx = Math.max(f.x + i, Math.min(p.x, f.x + i + 1)), nz = Math.max(f.z + j, Math.min(p.z, f.z + j + 1)), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
          if (d >= r) continue;
          if (d > 1e-5) { p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d); }
          else { const cx = p.x - (f.x + i + 0.5), cz = p.z - (f.z + j + 0.5); if (Math.abs(cx) > Math.abs(cz)) p.x += Math.sign(cx || 1) * (0.5 - Math.abs(cx) + r); else p.z += Math.sign(cz || 1) * (0.5 - Math.abs(cz) + r); }
          moved = true;
        }
      }
      if (!moved) break;
      hit = true;
    }
    return this.limits?.constrain(p, r) || hit;
  }
  sweep(x0: number, z0: number, x1: number, z1: number, y: number) {
    let best = 1; const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1e-6;
    const intersect = (ax: number, az: number, bx: number, bz: number) => {
      const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) return;
      const qx = ax - x0, qz = az - z0, t = (qx * ez - qz * ex) / den, u = (qx * dz - qz * dx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
    };
    segmentCells(x0, z0, x1, z1, c => {
      this.sections(c, y, intersect);
      const w = this.walls.get(c); if (!w) return;
      for (let k = 0; k < w.length; k += 6) {
        if (w[k + 4] < y || (w[k + 5] < 0 && this.refined.has(this.contours[-w[k + 5] - 1]))) continue;
        intersect(w[k], w[k + 1], w[k + 2], w[k + 3]);
      }
    });
    // Remember one 64 m cell with no legacy fields for this ray. Keep
    // testing every sample in cells with even one unreplaced field.
    let empty = NaN;
    for (let s = 0; s <= l * best; s += 0.7) {
      const x = x0 + (dx * s) / l, z = z0 + (dz * s) / l;
      const id = heroKey(x, z);
      if (id === empty) continue;
      const heroes = this.heroCells.get(id);
      empty = id;
      if (!heroes) continue;
      for (const h of heroes) {
        if (this.replaced.has(h) || this.rebuilt.has(h)) continue;
        empty = NaN;
        if (this.field(h, Math.floor(x - h.field.x), Math.floor(z - h.field.z)) > (h.hill ? y : Math.min(2.2, y))) return s / l;
      }
    }
    return best;
  }
}
