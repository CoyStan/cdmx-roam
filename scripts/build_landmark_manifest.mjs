// Run with Node >=22.15. Python needs numpy and Shapely >=2.1.
// No Vite server, renderer, cached geometry, or modifications to city packs.
import assert from "node:assert/strict";
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "meshoptimizer";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = root + ".cache/registry/";
mkdirSync(out, {recursive: true});
const json = path => JSON.parse(readFileSync(root + path, "utf8"));
const index = json("public/world/world.json");
const region = json("scripts/region.json");
const round = n => +n.toFixed(6);

// Run the actual registry (including its mount and reserveLots callbacks).
// Supply only the Vite-specific import features and local asset transport.
const files = globSync("landmarks/*.ts", { cwd: root + "src/v2" }).sort();
const modules = new Map();
globalThis.landmarkImports = patterns => {
  const selected = new Set();
  for (const pattern of patterns) {
    const exclude = pattern.startsWith("!");
    for (const f of globSync(pattern.replace(/^!\.\//, "").replace(/^\.\//, ""), { cwd: root + "src/v2" }))
      if (exclude) selected.delete(f);
      else selected.add(f);
  }
  return Object.fromEntries([...selected].sort().map(f => [f, () => modules.get(f)]));
};
registerHooks({
  resolve(spec, context, next) {
    if (spec.startsWith(".") && context.parentURL?.endsWith(".ts") && !/\.\w+$/.test(spec)) spec += ".ts";
    return next(spec, context);
  },
  load(url, context, next) {
    if (url.endsWith("/scripts/region.json"))
      return { format: "module", source: "export default " + JSON.stringify(region), shortCircuit: true };
    if (!url.endsWith(".ts")) return next(url, context);
    const source = readFileSync(new URL(url), "utf8")
      .replace("import.meta.glob", "globalThis.landmarkImports")
      .replace("import.meta.env.BASE_URL", '""');
    return { format: "module", source: transformSync(fileURLToPath(url), source).code, shortCircuit: true };
  },
});
globalThis.fetch = async path => {
  assert.match(path, /^(world\/c_-?\d+_-?\d+|landmarks\/fields)\.bin$/);
  return new Response(readFileSync(root + "public/" + path));
};
const { loadV2Packs, playableArea } = await import("../src/v2/loadV2Packs.ts");
const { World, LIFT } = await import("../src/world/collide.ts");
const { readPack } = await import("../src/core/pack.ts");
const { project } = await import("../src/core/region.ts");
const source = new Map();
for (const f of files) {
  const mod = await import("../src/v2/" + f);
  modules.set(f, mod);
  for (const spec of new Set(Object.values(mod).flat()))
    if (typeof spec?.build === "function") source.set(spec, f.slice("landmarks/".length));
}
const inside = playableArea(index);
const heroes = json("public/landmarks/landmarks.json").heroes.filter(h => inside(h.x, h.z));
const catalog = new Map(heroes.map(h => [h.id, h]));
const game = { quality: {}, chunks: { onAdd: [] }, collider: new World(), scene: new THREE.Scene() };
await game.collider.load(heroes);
const packs = await loadV2Packs(game, heroes, inside);
const { entries, sites } = packs;
const lots = [...entries].filter(([, e]) => !e.anchor && e.spec.footprint);
const counts = {
  playable_catalog: heroes.length,
  legacy: sites.length - entries.size,
  v2_replacement: [...entries.values()].filter(e => e.anchor).length,
  v2_new: sites.length - heroes.length,
  declared_lots: lots.length,
  active: sites.length,
};
console.log(counts);
assert.equal(new Set(sites.map(s => s.id)).size, sites.length);
const byId = (a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function inspect({ id, name, x, z }) {
  const hero = catalog.get(id), entry = entries.get(id), spec = entry?.spec;
  const pin = spec && project(spec.lat, spec.lon);
  const delta = hero && pin ? Math.hypot(pin.x - x, pin.z - z) : null;
  const pack = spec ? source.get(spec) : "public/landmarks/" + id + ".glb";
  let group;
  if (entry) {
    game.focus = { x, z };
    packs.select(Infinity);
    group = entry.group;
    assert(group, "Failed to mount " + id);
    group.removeFromParent();
    entry.group = undefined;
  } else {
    const bytes = readFileSync(root + pack);
    group = new THREE.Group();
    group.add((await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "")).scene);
    group.position.set(x, LIFT, z);
    group.rotation.y = -hero.heading * Math.PI / 180;
  }
  group.updateMatrixWorld(true);
  const offset = new THREE.Vector3();
  // A transform shared by the whole model is distinct from an off-centre
  // component (e.g. David in the Casa de las Brujas pack) or asymmetric mesh.
  let shared = group;
  while (shared.children.length === 1 && !shared.isMesh) shared = shared.children[0];
  shared.getWorldPosition(offset).sub(group.position);
  const yaw = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().extractRotation(shared.matrixWorld), "YXZ").y;
  const applied = spec ? spec.heading ?? (id === "parroquia_coyoacan" ? Math.PI : 0) : group.rotation.y;
  const internalYaw = Math.atan2(Math.sin(yaw - applied), Math.cos(yaw - applied));
  const componentOffsets = [];
  if (spec && shared === group && group.children.length > 1) {
    for (const child of group.children) {
      const { x, z } = child.position.clone().applyQuaternion(group.quaternion);
      if (Math.hypot(x, z) > 1e-5) componentOffsets.push({ name: child.name, x: round(x), z: round(z) });
    }
  }
  const detected = !!spec && (offset.length() > 1e-5 || Math.abs(internalYaw) > 1e-5);
  const info = {
    id, name, kind: !spec ? "legacy" : hero ? "v2_replacement" : "v2_new",
    source_pack: pack, spec_id: spec?.id ?? null, replaces_id: entry && hero ? id : null,
    declared_replaces_id: spec?.replaces ?? null,
    anchor_source: hero ? "catalog" : "gps", world_pivot: { x, z, y: group.position.y },
    rotation_rad: group.rotation.y, registry_yaw_rad: applied,
    component_offsets: componentOffsets, internal_offset_detected: detected,
    internal_offset: detected ? { x: round(offset.x), z: round(offset.z), y: round(offset.y), yaw_rad: round(internalYaw) } : null,
    gps_lat: spec?.lat ?? +(region.origin[1] - z / region.metres_per_degree[1]).toFixed(9),
    gps_lon: spec?.lon ?? +(region.origin[0] + x / region.metres_per_degree[0]).toFixed(9),
    gps_source: spec ? "spec" : "inverse_projected_catalog",
    catalog_to_pin: delta === null ? null : { x: round(pin.x - x), z: round(pin.z - z) },
    catalog_delta_m: delta === null ? null : round(delta),
    audit_flag: detected ? "compensating_offset_present" : delta > 50 ? "large_delta_kept_anchor" : "ok",
    poi_marker: { x, z },
    walkable_surface_hint: { field: hero?.field ?? null, hill: !!hero?.hill, rebuild_from_mesh: !!spec },
    old_lot: !hero && spec.footprint ? { dimensions: spec.footprint, yaw_rad: spec.heading ?? 0 } : null,
  };
  return { info, group };
}

// Kit tone codes are pack-local. Water, jets and foliage are not solid.
// Several tree builders use category 0 for their crown palettes.
const nonSolid = {
  cdmx_markets_plazas: [5, 15, 16], cdmx_plazas_fountains: [4, 5], centro_palaces: [5],
  centro_sur_extra: [5], chapultepec_aqueduct_alameda: [16], chapultepec_bosque_icons: [6, 7],
  chapultepec_extra: [7, 8, 9], chapultepec_gateway: [4, 5], condesa_revolucion: [8],
  coyoacan: [5, 14], coyoacan_barrio_gems: [5], legorreta_juarez_sanrafael: [8],
  mitikah_cineteca: [7], reforma_corridor: [8], reforma_museums_parks: [6],
  roma_condesa: [3, 4], san_angel_icons: [6], unam_campus_extra: [13],
};
const crownColors = {
  benito_juarez_icons: [0x60753e, 0x486539, 0x7555a4, 0x9666c1, 0xba8dd9, 0x8054b1, 0xaa82d3, 0xb594e0],
  legorreta_juarez_sanrafael: [0x305a37, 0x3f7041],
  cdmx_plazas_fountains: [0x365638, 0x557441, 0x668748, 0x809645],
  condesa_revolucion: [0x395d3b, 0x54773e, 0x477441, 0x668a49, 0x62864a, 0x789650],
  mitikah_cineteca: [0x315e39, 0x50783d, 0x678c47, 0x638d4c, 0x49783d],
};
function triangles(group, info) {
  const pack = info.source_pack.replace(/\.ts$/, "");
  const skip = new Set(nonSolid[pack]);
  const leaves = new Set(crownColors[pack]?.map(hex => new THREE.Color(hex).toArray()
    .reduce((rgb, f) => rgb * 256 + Math.round(255 * Math.sqrt(f)), 0)));
  const blocks = [];
  group.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const { attributes: { position: pos, tone, _panel }, index } = mesh.geometry;
    const instance = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
      if (mesh.isInstancedMesh) mesh.getMatrixAt(k, instance);
      const matrix = new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, instance);
      const xyz = new Float64Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
        v.y -= info.world_pivot.y;
        v.toArray(xyz, i * 3);
      }
      const n = index?.count ?? pos.count, data = new Float64Array(n * 3);
      let at = 0;
      const vertex = i => index ? index.getX(i) : i;
      const ranges = Array.isArray(mesh.material) ? mesh.geometry.groups : [{ start: 0, count: n }];
      for (const range of ranges) {
        const mat = Array.isArray(mesh.material) ? mesh.material[range.materialIndex] : mesh.material;
        if (!mat.visible || !mat.opacity || /foliage|water|spray|reflecting pools/i.test(mat.name)) continue;
        for (let j = range.start; j < range.start + range.count; j += 3) {
          const a = vertex(j);
          if (_panel?.getX(a) === -5) continue;
          if (tone) {
            const t = tone.array, p = a * 4;
            if (skip.has(t[p + 3]) || (!t[p + 3] && leaves.has(t[p]*65536 + t[p+1]*256 + t[p+2]))) continue;
          }
          for (let q = j; q < j + 3; q++) {
            const i = vertex(q) * 3;
            data[at++] = xyz[i]; data[at++] = xyz[i + 1]; data[at++] = xyz[i + 2];
          }
        }
      }
      blocks.push(Buffer.from(data.buffer, 0, at * 8));
    }
  });
  return Buffer.concat(blocks);
}

// Keep the prepared rings and old deletion flags paired by chunk and ordinal.
// The collider needs only those chunks containing a new mount point.
async function worldData() {
  const needed = new Set([...entries.values()].filter(e => !e.anchor)
    .map(e => [Math.floor(e.x / index.size), Math.floor(e.z / index.size)].join()));
  const chunks = [];
  for (const [cx, cz] of index.chunks) {
    const { arrays: data } = await readPack(`world/c_${cx}_${cz}.bin`);
    const x = (cx + .5) * index.size, z = (cz + .5) * index.size;
    const chunk = { cx, cz, x, z, data };
    const before = data.bh.slice();
    for (const reserve of game.chunks.onAdd) reserve(chunk);
    if (needed.has([cx, cz].join())) game.collider.add(chunk);
    const { bn, bv, bh, gp, gi, gm } = data;
    const water = [], paths = [];
    for (let i = 0; i < gi.length; i += 3) {
      const material = gm[gi[i]];
      if (![1, 4, 6].includes(material)) continue;
      const u = gp[2*gi[i]] + gp[2*gi[i+1]] + gp[2*gi[i+2]];
      const v = gp[2*gi[i]+1] + gp[2*gi[i+1]+1] + gp[2*gi[i+2]+1];
      const point = { x: +(x + u/150).toFixed(3), z: +(z + v/150).toFixed(3) };
      if (inside(point.x, point.z, 0.5) && !game.collider.resolve(point, 0.45, 0.15)) paths.push(u,v);
    }
    for (let i = 0; i < gi.length; i += 3) if (gm[gi[i]] === 5)
      for (let j = i; j < i + 3; j++) water.push(gp[gi[j]*2], gp[gi[j]*2+1]);
    assert(before.every(h => h > 0));
    chunks.push({ cx, cz, x, z, bn: [...bn], bv: [...bv], removed: [...bh].map(h => h === 0), water, paths });
  }
  return chunks;
}

// Binary Float64 triplets keep projection independent of chunk quantization.
// Shapely operates on the emitted polygons, including all islands and holes.
const geometry = String.raw`
import sys, json, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import shapely as s
from shapely.geometry import mapping

stream = sys.stdin.buffer
def read():
    return json.loads(stream.readline())

def polygons(g):
    if g.geom_type == 'Polygon':
        return [g] if not g.is_empty else []
    return [p for sub in getattr(g, 'geoms', []) for p in polygons(sub)]

def canonical(g):
    # Quantize only the final union. Preserve topology and deterministic winding.
    g = s.set_precision(g, .001)
    g = s.MultiPolygon(polygons(g))
    g = s.set_precision(s.orient_polygons(s.normalize(g)), 0)
    assert g.is_valid
    return g

def crossing(t, h):
    # Roll each straddling face so the lone vertex is first.
    above = t[:,:,1] > h
    n = above.sum(axis=1)
    i = (above == (n == 1)[:,None]).argmax(axis=1)
    a,b,c = t[np.arange(len(t))[:,None],(i[:,None]+np.arange(3))%3].transpose(1,0,2)
    def cut(v):
        return a + ((h-a[:,1])/(v[:,1]-a[:,1]))[:,None]*(v-a)
    return a,b,c,cut(b),cut(c),n == 1

def project(t):
    # Clip at local +30 cm before projecting. A two-high triangle makes a quad.
    threshold = float(np.float32(.3))  # authored vertex heights are Float32
    above = (t[:,:,1] > threshold).sum(axis=1)
    a,b,c,d,e,one = crossing(t[(above>0)&(above<3)], threshold)
    tri = np.concatenate([t[above==3], np.stack([a[one],d[one],e[one]],1),
        np.stack([b[~one],c[~one],e[~one]],1), np.stack([b[~one],e[~one],d[~one]],1)])
    xy = tri[:,:,[0,2]]
    u,v = (xy[:,1:] - xy[:,:1]).transpose(1,0,2)
    area = abs(u[:,0]*v[:,1]-u[:,1]*v[:,0])
    order = np.argsort(-area, kind='stable')
    faces = s.polygons(xy[order[area[order]>1e-10]])
    # Large roof faces usually cover thousands of detail faces. Only skip
    # triangles proved to be covered, never infer coverage from a centroid.
    cover = s.Polygon()
    for count in [64, 512, len(faces)]:
        if not len(faces): break
        cover = s.union_all([cover, s.union_all(faces[:count])])
        faces = faces[count:]
        if len(faces):
            s.prepare(cover)
            faces = faces[~s.covers(cover, faces)]
    return canonical(cover)

def walls(t):
    # Cross-section above step height. Horizontal roof projections would seal
    # passages. Node the section lines and use winding to retain courtyards.
    h = 1.2
    high = (t[:,:,1] > h).sum(axis=1)
    a,b,c,d,e,one = crossing(t[(high>0)&(high<3)], h)
    edges = np.stack((d,e),axis=1)[:,:,[0,2]].round(4)
    edges[one] = edges[one,::-1]
    lines = s.union_all(s.linestrings(edges))
    faces = s.get_parts(s.polygonize(s.get_parts(lines)))
    x,z = s.get_coordinates(s.point_on_surface(faces)).T
    (x1,z1),(x2,z2) = edges.transpose(1,2,0)
    filled = []
    for i,(px,pz) in enumerate(zip(x,z)):
        side = (x2-x1)*(pz-z1) - (z2-z1)*(px-x1)
        up = (z1<=pz)&(z2>pz)&(side>0)
        down = (z2<=pz)&(z1>pz)&(side<0)
        if up.sum() != down.sum(): filled.append(faces[i])
    return canonical(s.union_all(filled))

def model(info, raw):
    t = np.frombuffer(raw,dtype='<f8').reshape(-1,3,3)
    assert len(t) and np.isfinite(t).all(), info['id']
    exclusion = project(t)
    # An open or inconsistently wound surface can otherwise seal a void.
    wall = canonical(walls(t).intersection(exclusion))
    p = info['world_pivot']
    if info['catalog_to_pin']:
        v = info['catalog_to_pin']
        pin = s.Point(p['x']+v['x'],p['z']+v['z'])
        info['pin_distance_to_mesh_m'] = round(pin.distance(exclusion),3)
    # Dominant near-horizontal low surface, advisory only. Neither an underside
    # nor a small step should silently become an entire walkable polygon.
    y = t[:,:,1]
    flat = (np.ptp(y,axis=1) < .001) & (y[:,0] > .02) & (y[:,0] <= .62)
    if flat.any():
        a,b,c = t[flat][:,:,[0,2]].transpose(1,0,2)
        area = abs((b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(c[:,0]-a[:,0])*(b[:,1]-a[:,1]))
        bins = np.bincount(np.round(y[flat,0]*100).astype(int),weights=area)
        if bins.max() > 0: info['walkable_surface_hint']['dominant_low_plane_m'] = bins.argmax().item()/100
    info['solid_triangles'] = len(t)
    info['exclusion_footprint'] = mapping(exclusion)
    info['wall_footprint'] = mapping(wall)
    info['exclusion_area_m2'] = round(exclusion.area,6)
    info['wall_area_m2'] = round(wall.area,6)
    if exclusion.is_empty or wall.is_empty:
        info['audit_flag'] = 'needs_manual_review'
    return info, exclusion, wall

meta = read()
jobs = []
with ThreadPoolExecutor(4) as pool:
    for _ in range(meta['counts']['active']):
        info, size = read()
        jobs.append(pool.submit(model, info, stream.read(size)))
    chunks = read()
    results = []
    for j, job in enumerate(jobs):
        results.append(job.result())
        if (j+1)%25 == 0: print('Projected', j+1, file=sys.stderr)
records, exclusions, sections = map(list,zip(*results))
`;

async function run() {
  const python = process.env.PYTHON ?? (existsSync(root + ".venv/bin/python") ? root + ".venv/bin/python" : "python3");
  const child = spawn(python, ["-c", geometry + simulation], { stdio: ["pipe", "pipe", "inherit"] });
  const done = once(child, "close");
  const parts = [];
  child.stdout.on("data", b => parts.push(b));
  child.stdin.on("error", () => {}); // worker failure is checked below
  async function send(data) {
    await new Promise((resolve, reject) => child.stdin.write(data, e => e ? reject(e) : resolve()));
  }
  try {
    const chunks = await worldData();
    console.log("Read", chunks.length, "chunks. Runtime deleted", chunks.reduce((n,c) => n + c.removed.filter(Boolean).length, 0));
    await send(JSON.stringify({ counts, outline: index.outline, region }) + "\n");
    for (const site of sites.sort(byId)) {
      const { info, group } = await inspect(site);
      const raw = triangles(group, info);
      await send(JSON.stringify([info, raw.length]) + "\n");
      await send(raw);
    }
    await send(JSON.stringify(chunks) + "\n");
  } finally {
    child.stdin.end();
  }
  const [code] = await done;
  assert.equal(code, 0, "Geometry worker failed");
  return JSON.parse(Buffer.concat(parts));
}
const simulation = String.raw`
# Use the exact baked rings even when a building crosses a chunk seam.
buildings, ids, old, water, paths = [], [], [], [], []
for c in chunks:
    center = np.array([c['x'], c['z']])
    lengths = np.asarray(c['bn'], dtype=int)
    if len(lengths):
        xy = center + np.array(c['bv']).reshape(-1,2)/50
        rings = s.linearrings(xy, indices=np.repeat(np.arange(len(lengths)),lengths))
        buildings.extend(s.polygons(rings))
        ids.extend(f"{c['cx']},{c['cz']}/{i}" for i in range(len(lengths)))
        old.extend(c['removed'])
    if c['water']:
        water.extend(s.polygons(center + np.array(c['water']).reshape(-1,3,2)/50))
    if c['paths']:
        paths.append(center + np.array(c['paths']).reshape(-1,2)/150)
buildings = np.array(buildings)
invalid = ~s.is_valid(buildings)
buildings[invalid] = s.buffer(buildings[invalid], 0)
assert s.is_valid(buildings).all()
old = np.asarray(old)
bt = s.STRtree(buildings)
areas = s.area(buildings)
removed_area = float(areas[old].sum())

# Pick a reachable surface type from the baked ground, outside *all* original
# generic rings, water, other landmarks and the local shell. No route claim.
xy = np.concatenate(paths).round(3)
points = s.points(xy)
pt = s.STRtree(points)
blocked = s.STRtree([*buildings,*exclusions,*sections,*water])
world = s.Polygon(meta['outline']).buffer(-1)
s.prepare(world)
for r,foot in zip(records,exclusions):
    pivot = r['world_pivot']
    offset = r['internal_offset'] or {'x':0, 'z':0}
    target = s.Point(pivot['x']+offset['x'], pivot['z']+offset['z'])
    for radius in [40,100,200,400,800]:
        k = pt.query(target, predicate='dwithin', distance=radius)
        if not len(k): continue
        k = k[s.contains(world,points[k])]
        bad = blocked.query(points[k],predicate='dwithin',distance=1.0)[0]
        k = np.delete(k,np.unique(bad))
        if len(k):
            i = k[np.lexsort((k,s.distance(points[k],target)))[0]]
            r['approach_point'] = dict(zip(('x','z'),xy[i]))
            break
    else: raise ValueError('No clear approach to '+r['id'])

def rectangle(r):
    p = r['world_pivot']
    w,d,u,v = (r['old_lot']['dimensions']+[0,0])[:4]
    a = r['old_lot']['yaw_rad']
    c,b = math.cos(a), math.sin(a)
    return s.Polygon([(p['x']+c*x+b*z,p['z']-b*x+c*z)
        for x,z in [(u-w/2,v-d/2),(u-w/2,v+d/2),(u+w/2,v+d/2),(u+w/2,v-d/2)]])

def subtract(shapes):
    # Union only relevant clips per building, so shared area is counted once.
    hits = {}
    for i,foot in shapes:
        for k in bt.query(foot,predicate='intersects'):
            hits.setdefault(k,[]).append((i,foot))
    loss = np.zeros(len(areas))
    owners = {}
    for k, clips in hits.items():
        g = buildings[k]
        cut = s.union_all([f for i,f in clips]) if len(clips)>1 else clips[0][1]
        rem = s.difference(g,cut)
        assert rem.is_valid and abs(g.area-rem.area-s.intersection(g,cut).area)<1e-5
        loss[k] = g.area-rem.area
        owners[k] = [records[i]['id'] for i,f in clips]
    loss[loss<1e-8] = 0
    return loss, owners

def m2(n):
    return round(float(n),6)

def summarize(loss):
    hits = loss>0
    consumed = hits & (areas-loss<1e-8)
    return dict(touched=int(hits.sum()), fully_removed=int(consumed.sum()),
        area_removed_m2=m2(loss.sum()), net_saved_m2=m2(removed_area-loss.sum()),
        previously_deleted_surviving=int((old & ~consumed).sum()),
        previously_deleted_untouched=int((old & ~hits).sum()),
        retained_from_old_m2=m2(removed_area-loss[old].sum()),
        additional_hits=int((~old & hits).sum()), additional_loss_m2=m2(loss[~old].sum()))

rects = [(i,rectangle(r)) for i,r in enumerate(records) if r['old_lot']]
rect_loss, rect_owners = subtract(rects)
stats = dict(chunks=len(chunks), buildings=len(buildings), repaired_rings=int(invalid.sum()),
    old_runtime=dict(deleted=int(old.sum()), removed_m2=m2(removed_area),
        rectangle_overlap_m2=m2(rect_loss[old].sum()), collateral_m2=m2(removed_area-rect_loss[old].sum()),
        zero_overlap=int((old & (rect_loss==0)).sum())))
masks = dict(declared_sites=[i for i,f in rects],
    all_new=[i for i,r in enumerate(records) if r['kind']=='v2_new'],
    all_v2=[i for i,r in enumerate(records) if r['kind']!='legacy'],
    all_active=range(len(records)))
for key, selected in masks.items():
    loss, owners = subtract((i,exclusions[i]) for i in selected)
    stats[key] = dict(sites=len(selected),**summarize(loss))
    if key=='all_new':
        stats['old_buildings'] = [dict(building=ids[k],area_m2=m2(areas[k]),
            rectangle_ids=rect_owners.get(k,[]),rectangle_overlap_m2=m2(rect_loss[k]),
            mesh_ids=owners.get(k,[]),mesh_overlap_m2=m2(loss[k]),retained_m2=m2(areas[k]-loss[k]))
            for k in np.flatnonzero(old)]
print(json.dumps(dict(**meta,landmarks=records,simulation=stats),allow_nan=False,separators=(',',':')))
`;

const manifest = await run();
for (const r of manifest.landmarks) {
  assert(!game.collider.resolve({ ...r.approach_point }, 0.45, 0.15), "Blocked approach at " + r.id);
  assert(r.exclusion_area_m2 > 0 && r.wall_area_m2 > 0, "Check geometry at " + r.id);
}
const { old_buildings, ...summary } = manifest.simulation;
console.log(summary);

const large = manifest.landmarks.filter(r => r.catalog_delta_m > 50)
  .sort((a, b) => b.catalog_delta_m - a.catalog_delta_m || byId(a, b));
const { old_runtime: old, all_new: fresh, all_active: all } = summary;
assert.equal(summary.buildings, index.stats.buildings);
assert.equal(old.deleted, old_buildings.length);
assert.equal(counts.active, manifest.landmarks.length);
manifest.counts.large_catalog_delta = large.length;
manifest.schema_version = 1;
manifest.coordinates = {
  units: "metres", axes: "x east, z south, y up", polygon: "GeoJSON MultiPolygon with local [x,z] rings, exterior CCW, holes CW",
  grid_m: 0.001, exclusion_above_pivot_m: 0.3, wall_section_above_pivot_m: 1.2,
  rotation_rad: "Mounted root yaw, including any builder root rotation",
  internal_offset: "Shared builder translation in world axes and builder yaw relative to the registry. Already applied to geometry.",
  catalog_delta_m: "Distance to independent V2 pin, null when either input is absent",
};
const fixed = (n, digits=2) => n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const row = (label, m) => [
  label, m.sites, m.touched, m.fully_removed, fixed(m.area_removed_m2), fixed(m.net_saved_m2),
].join(" | ");
const hotel = old_buildings.filter(b => b.rectangle_ids.includes("hotel_camino_real_polanco"))
  .sort((a,b) => b.area_m2 - a.area_m2)[0];
const translated = manifest.landmarks.filter(r => r.internal_offset?.x || r.internal_offset?.z);
const yawOnly = manifest.landmarks.filter(r => r.internal_offset_detected && !translated.includes(r));
const audit = [
  "# CDMX Roam V2.5 landmark audit",
  "",
  "Keep the existing pivots. The playable catalog has " + counts.playable_catalog + " landmarks. " +
    counts.v2_replacement + " receive V2 models and " + counts.legacy + " keep their detailed GLBs. " +
    counts.v2_new + " additions bring the active total to " + counts.active + ". No GPS overrides were applied.",
  "",
  "## Building subtraction",
  "",
  "Across " + summary.chunks + " chunks and " + fixed(summary.buildings,0) + " generic rings, the runtime removed " +
    old.deleted + " buildings covering " + fixed(old.removed_m2) + " m². Only " + fixed(old.rectangle_overlap_m2) +
    " m² intersected the oriented lots. Collateral loss was " + fixed(old.collateral_m2) + " m², including " +
    old.zero_overlap + " buildings with zero intersection.",
  "",
  "| Exclusion scope | Sites | Buildings hit | Fully lost | Removed m² | Net saved m² |",
  "|---|---:|---:|---:|---:|---:|",
  "| Runtime whole-building deletion | " + counts.declared_lots + " | " + old.deleted + " | " + old.deleted + " | " + fixed(old.removed_m2) + " | 0.00 |",
  ...[["Same lots, mesh subtraction",summary.declared_sites],["All new sites",fresh],
    ["All V2 models",summary.all_v2],["Entire active manifest",all]].map(([label,m]) => "| " + row(label,m) + " |"),
  "",
  "**All " + counts.v2_new + " new sites save " + fixed(fresh.net_saved_m2,6) + " m² net.** " +
    fresh.previously_deleted_surviving + " of the original " + old.deleted + " retain area (" +
    fresh.previously_deleted_untouched + " untouched, " + (fresh.previously_deleted_surviving-fresh.previously_deleted_untouched) +
    " partially clipped). They retain " + fixed(fresh.retained_from_old_m2) + " m². Another " + fresh.additional_hits +
    " buildings lose " + fixed(fresh.additional_loss_m2) + " m². Applying every manifest polygon saves " +
    fixed(all.net_saved_m2,6) + " m² net and leaves " + all.previously_deleted_surviving + " original victims with positive area.",
  "",
  "Hotel Camino Real, chunk and ring " + hotel.building + ", illustrates the cost. Its lot overlapped " +
    fixed(hotel.rectangle_overlap_m2) + " m² of a " + fixed(hotel.area_m2) + " m² building. The mesh cuts " +
    fixed(hotel.mesh_overlap_m2) + " m² and retains " + fixed(hotel.retained_m2) + " m².",
  "",
  "These are alternative runs on the same baked rings. Shapely subtracts the union of intersecting footprints per building, retaining every positive-area fragment. " +
    summary.repaired_rings + " invalid packed rings were repaired with buffer(0). Areas sum per building. Already excluded pre-bake buildings cannot be recovered here.",
  "",
  "## Largest 20 anchor discrepancies",
  "",
  large.length + " of " + counts.v2_replacement + " replacements exceed 50 m. The loader resolves the catalog key before the fallback GPS pin. " +
    "The vector goes from the retained pivot to that pin. Gap measures pin distance to the projected solid. " +
    "The cause column distinguishes placement logic from internal transforms. Source data alone cannot establish which coordinate is geographically correct.",
  "",
  "| Runtime ID | Delta m | Pin Δx, Δz m | Gap m | Placement cause |",
  "|---|---:|---:|---:|---|",
  ...large.slice(0,20).map(r => {
    const v = r.catalog_to_pin, o = r.internal_offset;
    const cause = (r.spec_id === r.id ? "Catalog ID" : "Replacement key") + " wins over pin" +
      (!o ? "" : o.x || o.z ? ", child translated" : ", yaw only " + fixed(o.yaw_rad,3) + " rad");
    return "| " + r.id + " | " + fixed(r.catalog_delta_m,1) + " | " + fixed(v.x,1) + ", " + fixed(v.z,1) +
      " | " + fixed(r.pin_distance_to_mesh_m,1) + " | " + cause + " |";
  }),
  "",
  "## Geometry and use",
  "",
  "- " + translated.length + " models translate a shared child and " + yawOnly.length + " more supply yaw alone. " +
    "unam.ts shifts the stadium bowl by (-78.58, 12.55) m. unam_campus_extra.ts shifts the tower by (-57.05936, -48.026) m onto its pin. " +
    "polanco.ts supplies Soumaya’s 0.72 rad yaw. Applying these corrections again would misplace the meshes.",
  "- Node runs the TypeScript registry, including its original reserveLots callback, loaded-chunk elevations and full Three.js transforms. " +
    "The catalog is public/landmarks/landmarks.json. Legacy GPS values invert its rounded pivots. Markers stay at runtime coordinates.",
  "- Exclusions union projected solid triangles clipped above 0.30 m from each mount, omitting identified water, sprays and foliage. " +
    "Local [x,z] MultiPolygons preserve holes and separate parts on a 1 mm grid. Walls use closed contours at 1.20 m clipped to the projection. " +
    "Open meshes and elevation changes need collision review. Low planes are hints, and replacement fields still describe legacy models.",
  "- Approaches use baked sidewalk, path or plaza triangle centers clear of the height fields and more than 1 m from water, generic buildings and manifest solids. " +
    "Route connectivity and moving obstacles are untested.",
  "",
  "Reproduce with node scripts/build_landmark_manifest.mjs using Node 22.15+, installed project dependencies and Python with NumPy and Shapely 2.1+. " +
    "PYTHON can override the sibling audit environment. The JSON includes all old victims keyed by chunk and zero-based ring.",
  "",
].join("\n");
const data = JSON.stringify(manifest) + "\n";
assert(!data.includes("\u2014") && !audit.includes("\u2014"));
writeFileSync(out + "landmark_manifest.json", data);
writeFileSync(out + "landmark_manifest_audit.md", audit);
