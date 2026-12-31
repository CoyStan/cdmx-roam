import * as THREE from "three";
import viewpoints from "../core/viewpoints.json";
import { dress, env } from "../core/env";
import type { Chunk, Game } from "../core/types";
import type { WorldIndex } from "../world/chunks";
import type { Hero } from "../world/landmarks";
import { inflate } from "../core/pack";
import { containsPoint, type Field, LIFT, type Polygon, type SurfaceLayer, World } from "../world/collide";
import { project, type V2BuildContext, type V2LandmarkSpec } from "./types";

// Exclude entire remote districts at build time. Mixed packs still need
// per-site checks at their final, possibly overridden, world coordinates.
const packs = import.meta.glob<Record<string, unknown>>([
  "./landmarks/*.ts", "!./landmarks/{santa_fe,sur_iconos,norte_iconos}.ts",
]);

type XZ = { x: number; z: number };
type Mount = {
  id: string; name: string; kind: "legacy" | "v2_replacement" | "v2_new";
  spec_id: string | null; world_pivot: XZ & { y: number }; rotation_rad: number;
  poi_marker: XZ; approach_point: XZ;
  walkable_surface_hint: { field: Field | null; hill: boolean; rebuild_from_mesh: boolean; dominant_low_plane_m?: number };
};
export type RuntimeManifest = { schema_version: 1; landmarks: Mount[] };
export type RoamSite = XZ & { id: string; name: string; district?: string; height: number; approach_point: XZ };

type Area = ((x: number, z: number, radius?: number) => boolean) & { landmarkSubtraction?: boolean };

export function playableArea({ bounds: [west, north, east, south], size, chunks, landmarkSubtraction }: WorldIndex & { landmarkSubtraction?: boolean }): Area {
  const baked = new Set(chunks.map(([x, z]) => x + "," + z));
  const inside = (x: number, z: number, radius = 0) => {
    if (!(x - radius >= west && z - radius >= north && x + radius <= east && z + radius <= south)) return false;
    for (let i = Math.floor((x - radius) / size); i <= Math.floor((x + radius) / size); i++)
      for (let j = Math.floor((z - radius) / size); j <= Math.floor((z + radius) / size); j++)
        if (!baked.has(i + "," + j)) return false;
    return true;
  };
  return Object.assign(inside, { landmarkSubtraction });
}

function isSpec(value: unknown): value is V2LandmarkSpec {
  const s = value as Partial<V2LandmarkSpec> | undefined;
  return !!s && typeof s.id === "string" && !!s.id && typeof s.name === "string" &&
    typeof s.build === "function" && Number.isFinite(s.lat) && Number.isFinite(s.lon);
}

interface Entry {
  spec: V2LandmarkSpec;
  anchor?: Hero;
  mount?: Mount;
  pack: string;
  contours?: Polygon[];
  surface?: SurfaceLayer;
  x: number;
  z: number;
  reach: number;
  group?: THREE.Object3D;
  staged?: boolean;
  failed?: boolean;
  calls: number;
  colorCalls: number;
  shadowCalls: number;
  casters: THREE.Mesh[];
}

// v2-walls.bin is gzip(JSON) in manifest order, V2 records only. Drop each
// repeated closing point and delta-code rounded world millimetres from (0,0)
// per ring. Only new sites need the separate projected exclusion polygons.
type Footprint = [id: string, walls: Polygon[], exclusion?: Polygon[]];
async function footprints(): Promise<Footprint[]> {
  const bytes = await inflate("landmarks/v2-walls.bin");
  const rows: Footprint[] = JSON.parse(new TextDecoder().decode(bytes));
  for (const [id, walls, lots = []] of rows) {
    if (!walls.length) throw new Error("Empty V2 contour: " + id);
    for (const polygon of [...walls, ...lots]) {
      if (!polygon.length) throw new Error("Empty V2 polygon: " + id);
      for (const ring of polygon) {
        if (ring.length < 6 || ring.length % 2 || !ring.every(Number.isSafeInteger))
          throw new Error("Malformed V2 contour: " + id);
        const startX = ring[0], startZ = ring[1];
        let x = 0, z = 0, area = 0;
        for (let i = 0; i < ring.length; i += 2) {
          area += x * ring[i + 1] - z * ring[i];
          x += ring[i]; z += ring[i + 1];
          if (!Number.isSafeInteger(x) || !Number.isSafeInteger(z)) throw new Error("Invalid V2 contour: " + id);
          ring[i] = x / 1000; ring[i + 1] = z / 1000;
        }
        area += x * startZ - z * startX;
        if (ring === polygon[0] ? area <= 0 : area >= 0) throw new Error("Invalid V2 winding: " + id);
      }
    }
  }
  return rows;
}

function bounds(ring: number[]) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    left = Math.min(left, ring[i]); right = Math.max(right, ring[i]);
    top = Math.min(top, ring[i + 1]); bottom = Math.max(bottom, ring[i + 1]);
  }
  return { left, right, top, bottom };
}

// Legacy packs cannot represent split buildings or holes. Only remove rings
// proven wholly inside a solid, leaving partial overlaps for the offline bake.
function covered(building: number[], lot: Polygon) {
  if (!containsPoint(lot, building[0], building[1])) return false;
  for (const ring of lot) {
    if (containsPoint([building], ring[0], ring[1])) return false; // Enclosed courtyard.
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const ax = ring[j], az = ring[j + 1], bx = ring[i], bz = ring[i + 1];
      for (let u = 0, v = building.length - 2; u < building.length; v = u, u += 2) {
        const cx = building[v], cz = building[v + 1], dx = building[u], dz = building[u + 1];
        const sideC = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        const sideD = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
        if (sideC * sideD > 0) continue;
        const sideA = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx);
        const sideB = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
        if (sideA * sideB <= 0) return false;
      }
    }
  }
  return true;
}

function reserveLots(polygons: Polygon[]) {
  const lots = polygons.map(polygon => ({ polygon, ...bounds(polygon[0]) }));
  return ({ x, z, data }: Chunk) => {
    // Rings can straddle a chunk seam. Int16 coordinates bound their reach.
    const reach = 32768 / 50;
    const near = lots.filter(l => l.right >= x - reach && l.left <= x + reach && l.bottom >= z - reach && l.top <= z + reach);
    if (!near.length) return;
    let kept = 0;
    for (let i = 0; i < data.pk.length; i++) {
      const px = x + data.pp[i * 2] / 50, pz = z + data.pp[i * 2 + 1] / 50;
      if (near.some(l => px >= l.left && px <= l.right && pz >= l.top && pz <= l.bottom && containsPoint(l.polygon, px, pz))) continue;
      if (i !== kept) {
        data.pk[kept] = data.pk[i]; data.pr[kept] = data.pr[i]; data.ps[kept] = data.ps[i];
        data.pp[kept * 2] = data.pp[i * 2]; data.pp[kept * 2 + 1] = data.pp[i * 2 + 1];
      }
      kept++;
    }
    if (kept < data.pk.length) {
      data.pk = data.pk.subarray(0, kept); data.pr = data.pr.subarray(0, kept);
      data.ps = data.ps.subarray(0, kept); data.pp = data.pp.subarray(0, kept * 2);
    }
    const ring: number[] = [];
    for (let b = 0, offset = 0; b < data.bn.length; b++) {
      ring.length = 0;
      for (let i = 0; i < data.bn[b]; i++) ring.push(x + data.bv[offset++] / 50, z + data.bv[offset++] / 50);
      const box = bounds(ring);
      if (near.some(l => box.left >= l.left && box.right <= l.right && box.top >= l.top && box.bottom <= l.bottom &&
        covered(ring, l.polygon))) data.bh[b] = 0;
    }
  };
}

function release(group: THREE.Object3D) {
  group.removeFromParent();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  group.traverse(o => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if ("geometry" in o && o.geometry instanceof THREE.BufferGeometry) o.geometry.dispose();
    if ("material" in o && o.material) {
      for (const material of [o.material].flat()) if (material instanceof THREE.Material) materials.add(material);
    }
  });
  for (const material of materials) {
    for (const v of Object.values(material)) if (v instanceof THREE.Texture) textures.add(v);
    if ("uniforms" in material && material.uniforms && typeof material.uniforms === "object") {
      for (const u of Object.values(material.uniforms as Record<string, { value?: unknown }>)) {
        if (u?.value instanceof THREE.Texture) textures.add(u.value);
      }
    }
    material.dispose();
  }
  for (const tex of textures) {
    tex.dispose();
    const img = tex.image as { width?: number; height?: number } | undefined;
    if (typeof HTMLCanvasElement !== "undefined" && img instanceof HTMLCanvasElement) {
      img.width = 0;
      img.height = 0;
    }
  }
}

/** Install physical contours once, independent of visual streaming.
 * Swap only the visible model, and only after its replacement builds successfully. */
export async function loadV2Packs(game: Game, heroes: Hero[], inside: ReturnType<typeof playableArea>) {
  const context: V2BuildContext = {
    THREE, game, dress, env, project,
    elevation: (x, z) => game.collider.floor(x, z, .15),
  };
  const catalog = new Map(heroes.map(h => [h.id, h]));
  const entries = new Map<string, Entry>(), active = new Set<string>(), selectedDetails = new Set<string>();
  const [modules, shapes, metadata] = await Promise.all([
    Promise.all(Object.entries(packs).map(async ([path, load]) => [path, await load()] as const)),
    footprints(),
    inside.landmarkSubtraction ? inflate("world/landmark_manifest.json.gz")
      .then(bytes => JSON.parse(new TextDecoder().decode(bytes)) as RuntimeManifest) : undefined,
  ]);
  for (const [path, mod] of modules) {
    const pack = path.split("/").pop()!.replace(/\.ts$/, "");
    // Most packs expose the same specs through named and default exports.
    for (const spec of new Set(Object.values(mod).flat())) {
      if (!isSpec(spec)) continue;
      const id = spec.replaces ?? spec.id;
      const anchor = catalog.get(id);
      const { x, z } = anchor ?? project(spec.lat, spec.lon);
      if (!inside(x, z, spec.radius)) continue;
      if (entries.has(id)) throw new Error("Duplicate landmark: " + id);
      const reach = game.quality.mobile
        ? 110 + (spec.radius ?? 30) + Math.min(anchor?.height ?? 0, 80)
        : 360 + (spec.radius ?? 30) + (anchor?.height ?? 0) * 2;
      entries.set(id, { spec, anchor, pack, x, z, reach, calls: 0, colorCalls: 0, shadowCalls: 0, casters: [] });
    }
  }
  // Keep the marked bake’s exact mounts and pins. Reviewed arrival points
  // override only the approach. Unmarked packs use the original catalogue.
  const markers = new Map<string, RoamSite>();
  const views: Partial<Record<string, XZ>> = viewpoints;
  if (inside.landmarkSubtraction) {
    if (metadata?.schema_version !== 1) throw new Error("Unsupported landmark manifest");
    for (const row of metadata.landmarks) {
      const { id, kind, spec_id, world_pivot: pivot, poi_marker: pin, approach_point: approach } = row;
      const entry = entries.get(id), hero = catalog.get(id);
      const expected = entry ? (hero ? "v2_replacement" : "v2_new") : "legacy";
      if ((!hero && !entry) || markers.has(id) || kind !== expected || spec_id !== (entry?.spec.id ?? null) ||
          ![pivot.x, pivot.y, pivot.z, row.rotation_rad, pin.x, pin.z, approach.x, approach.z].every(Number.isFinite) ||
          row.walkable_surface_hint.rebuild_from_mesh !== !!entry)
        throw new Error("Invalid landmark join: " + id);
      if (entry) { entry.mount = row; entry.x = pivot.x; entry.z = pivot.z; }
      markers.set(id, { id, name: row.name, district: entry?.spec.district, ...pin, height: hero?.height ?? 0, approach_point: views[id] ?? approach });
    }
    if (markers.size !== heroes.length + Array.from(entries.values()).filter(e => !e.anchor).length)
      throw new Error("Incomplete landmark manifest");
  }
  const seen = new Set<string>(), lots: Polygon[] = [];
  for (const [id, , exclusion] of shapes) {
    const entry = entries.get(id);
    if (!entry || seen.has(id) || (entry.anchor ? exclusion !== undefined : !exclusion?.length))
      throw new Error("Invalid landmark walls: " + id);
    seen.add(id);
    if (!inside.landmarkSubtraction && exclusion) lots.push(...exclusion);
  }
  if (!seen.size || seen.size !== entries.size) throw new Error("Incomplete landmark walls");

  if (!(game.collider instanceof World)) throw new Error("Landmark walls require the city collider");
  const world = game.collider;
  for (const [id, walls] of shapes) {
    const entry = entries.get(id)!;
    world.addLandmarkWalls(walls, entry.anchor);
    entry.contours = walls;
  }
  if (lots.length) game.chunks.onAdd.push(reserveLots(lots));
  const sites: (Omit<RoamSite, "approach_point"> & { approach_point?: XZ })[] = metadata ? Array.from(markers.values()) : [
    ...heroes.filter(h => !entries.has(h.id)).map(({ id, name, x, z, height }) => ({ id, name, x, z, height })),
    ...Array.from(entries, ([id, { spec, x, z, anchor }]) => ({
      id, name: spec.name, district: spec.district, x, z, height: anchor?.height ?? 0,
    })),
  ];

  function mount(id: string, e: Entry) {
    try {
      const model = e.spec.build(THREE, context);
      const group = model instanceof THREE.Object3D ? model : model.group;
      if (!group?.isObject3D) throw new Error("Expected a Three.js object");
      if (e.mount) {
        group.rotation.y = e.mount.rotation_rad;
        group.position.set(e.x, e.mount.world_pivot.y, e.z);
      } else {
        group.rotation.y += e.spec.heading ?? (id === "parroquia_coyoacan" ? Math.PI : 0);
        group.position.set(e.x, e.anchor ? LIFT : context.elevation(e.x, e.z), e.z);
      }
      e.colorCalls = e.shadowCalls = 0;
      group.traverseVisible(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const materials = Array.isArray(o.material) ? (o.geometry as THREE.BufferGeometry).groups.map(g => o.material[g.materialIndex ?? 0]) : [o.material];
        for (const m of materials) {
          if (!m?.visible) continue;
          e.colorCalls += m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 2 : 1;
          if (o.castShadow) e.shadowCalls++;
        }
        if (o.castShadow) e.casters.push(o);
      });
      e.surface = world.addLandmarkSurfaces(group, e.pack, e.contours!, e.anchor);
      game.scene.add(group);
      e.group = group;
    } catch (error) { e.failed = true; console.warn("V2 landmark", id, error); }
  }

  // A fast car can cover the outer ring in a few seconds. Prepare the
  // model and its shader here, but leave the proxy, collision and draw budget
  // unchanged until it crosses the original activation distance.
  const lead = game.quality.mobile ? 45 : 160;
  const evictGap = (game.quality.mobile ? 45 : 80) + lead;
  const maxMounted = game.quality.maxV2Landmarks ?? (game.quality.mobile ? 6 : Infinity);
  let compile: ((object: THREE.Object3D) => Promise<unknown>) | undefined;
  function dropEntry(e: Entry) {
    if (!e.group) return;
    e.surface?.(false); e.surface = undefined;
    release(e.group); e.group = undefined; e.staged = false; e.casters.length = 0;
  }
  function stage(id: string, e: Entry) {
    mount(id, e);
    if (!e.group) return;
    e.staged = true;
    e.group.visible = false;
    e.surface?.(false);
    if (compile) void compile(e.group).catch(error => console.warn("landmark shader", id, error));
  }
  async function prepare(warm: NonNullable<typeof compile>) {
    // The initial scene-wide warm-up includes these hidden models.
    let stagedCount = 0;
    for (const [id, e] of entries) {
      if (stagedCount >= maxMounted) break;
      if (Math.hypot(e.x - game.focus.x, e.z - game.focus.z) >= e.reach + lead) continue;
      stage(id, e);
      if (e.group) stagedCount++;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    compile = warm;
  }

  // Prioritize distance to the visible footprint, breaking ties by centre.
  // The same queue includes legacy details and new sites with no baked proxy.
  function select(budget: number, details: Hero[] = []) {
    const near: { priority: number; id: string; entry?: Entry }[] = [];
    const distance = (x: number, z: number) => Math.hypot(x - game.focus.x, z - game.focus.z);
    const priority = (d: number, radius: number) => Math.max(0, d - radius) + d * .1;
    active.clear();
    selectedDetails.clear();
    for (const h of details) near.push({ priority: priority(distance(h.x, h.z), h.radius), id: h.id });
    let ahead: { id: string; entry: Entry; gap: number } | undefined;
    const mounted: { gap: number; entry: Entry }[] = [];
    for (const [id, e] of entries) {
      const d = distance(e.x, e.z), gap = d - e.reach;
      if (e.group && gap > evictGap) dropEntry(e);
      if (e.failed) continue;
      if (e.group && !e.staged && gap > (game.quality.mobile ? 45 : 80)) {
        e.group.visible = false;
        e.surface?.(false);
        e.staged = true;
      }
      if (e.group) mounted.push({ gap, entry: e });
      if (gap < 0) e.staged = false;
      if (gap < 0 || (e.group && !e.staged)) near.push({ priority: priority(d, e.spec.radius ?? 30), id, entry: e });
      else if (!e.group && gap < lead && (!ahead || gap < ahead.gap)) ahead = { id, entry: e, gap };
    }
    if (mounted.length > maxMounted) {
      mounted.sort((a, b) => b.gap - a.gap);
      let remaining = mounted.length;
      for (const item of mounted) {
        if (remaining <= maxMounted) break;
        dropEntry(item.entry);
        remaining--;
      }
    }
    near.sort((a, b) => a.priority - b.priority);
    // Spread mesh construction and canvas painting over separate frames.
    const next = near.find(n => n.entry && !n.entry.group);
    if (next?.entry) mount(next.id, next.entry);
    else if (ahead && mounted.length < maxMounted) stage(ahead.id, ahead.entry);
    for (const { id, entry: e } of near) {
      if (!e) {
        if (budget >= 2) { selectedDetails.add(id); budget -= 2; }
        continue;
      }
      if (!e.group) continue;
      // Keep all surfaces sharp before spending the extra pass on shadows.
      const shadows = e.colorCalls + e.shadowCalls <= budget;
      e.calls = e.colorCalls + (shadows ? e.shadowCalls : 0);
      e.group.visible = e.calls <= budget;
      e.surface?.(e.group.visible);
      if (!e.group.visible) continue;
      for (const mesh of e.casters) mesh.castShadow = shadows;
      active.add(id);
      budget -= e.calls;
    }
    return budget;
  }
  return { context, sites, prepare, select, active, entries, selectedDetails };
}
