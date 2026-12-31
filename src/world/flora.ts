// The streamed trees. Close to the camera they are models with leaf cards in one
// batch, with a real shadow; farther they are cards with baked views, all in one
// draw. Medians and parks get hedges, agaves, flowers and grass.
import { SceneryBatch } from "./scenery-batch";
import { Box3, BufferAttribute, BufferGeometry, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoColorSpace, Quaternion, Sphere, TextureLoader, Vector3, type Texture } from "three";
import { asset } from "../core/asset";
import { readPack } from "../core/pack";
import type { Chunk, Game, System } from "../core/types";
import { coverModels, hash, Lawn, tuft } from "./flora-cover";
import { farMaterial, floraUniforms, plantDepth, plantMaterial } from "./flora-shader";
import { groundUniforms } from "./ground";
import { cityMap } from "./ground-map";

type Model = { name: string; levels: [number, number, number, number][]; top: number; radius: number; group: number };
type Trees = { bounds: Box3; far: Float32Array; near: Float32Array; count: number; lawn: Lawn | null };
const UP = new Vector3(0, 1, 0);

export async function createFlora(g: Game): Promise<System> {
  const tier = g.quality.tier, high = tier === "high", low = tier === "low", mobile = g.quality.mobile;
  // A fixed 14 m overlap stipples a third of the low tier's 44 m range,
  // including the trunk 37.5 m from the opening chase camera. Retain the
  // same model budget and move the soft ground shade with the midpoint.
  const treeBand = high ? 14 : low ? 6 : 10;
  floraUniforms.uTreeBand.value = treeBand;
  const shadeOffset = (14 - treeBand) * .5;
  const NEAR = high ? 88 : low ? 44 : 66, LIGHT = high ? 38 : low ? 1 : 26, COVER = high ? 80 : low ? 32 : 55, FAR = high ? 2600 : low ? 350 : mobile ? 800 : 1100, GRASS = high ? (mobile ? 0 : 19) : low ? 0 : mobile ? 0 : 12, MAX = high ? (mobile ? 280 : 640) : low ? 170 : mobile ? 240 : 380, MAXC = high ? (mobile ? 800 : 2600) : low ? 420 : mobile ? 700 : 1300, MAXG = high ? (mobile ? 0 : 5200) : low ? 0 : mobile ? 0 : 1800;
  const load = async (f: string, aniso: number) => { const t: Texture = await new TextureLoader().loadAsync(asset("flora/" + (g.quality.mobile ? f.replace(".webp", "_half.webp") : f))); t.colorSpace = NoColorSpace; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = aniso; return t; };
  const [{ meta, arrays }, leaves, farColor, farNormal] = await Promise.all([readPack<Record<"position" | "off" | "normal" | "tint" | "leaf" | "index", any>>("flora/trees.bin"), load("leaves.webp", 4), load("far_color.webp", 2), load("far_normal.webp", 2), cityMap(g)]);
  const models = meta.models as Model[]; floraUniforms.uLeaves.value = leaves; floraUniforms.uFarColor.value = farColor; floraUniforms.uFarNormal.value = farNormal; floraUniforms.uLod.value.set(NEAR, COVER, FAR, GRASS);

  // Near models.
  const variants = models.slice(0, 6).map((_, group) => models.flatMap((m, i) => m.group === group ? [i] : []));
  const slices: BufferGeometry[] = [];
  for (const m of models) for (const [v, n, i, c] of m.levels) {
    const geo = new BufferGeometry(); for (const k of ["position", "off", "normal", "tint", "leaf"] as const) geo.setAttribute(k, new BufferAttribute(arrays[k].slice(v * 4, (v + n) * 4), 4));
    geo.setIndex(new BufferAttribute(arrays.index.slice(i, i + c), 1)); slices.push(geo);
  }
  const total = (l: BufferGeometry[], f: (b: BufferGeometry) => number) => l.reduce((s, b) => s + f(b), 0), batchOf = (l: BufferGeometry[], max: number, mode: number) => {
    const b = new SceneryBatch(max, total(l, (x) => x.getAttribute("position").count), total(l, (x) => x.index!.count), plantMaterial(mode)); b.sortObjects = false; b.frustumCulled = false; b.receiveShadow = true;
    const ids = l.map((x) => { const id = b.addGeometry(x); x.dispose(); return id; });
    g.scene.add(b); return { b, ids };
  };
  const near = batchOf(slices, MAX, 0), cover = batchOf(coverModels(low), MAXC, 1); near.b.castShadow = true; near.b.customDepthMaterial = plantDepth(); near.b.name = "trees"; cover.b.name = "cover";
  // Far cards: one buffer with every tree of the chunks in range, whole chunks at a time.
  const quad = new InstancedBufferGeometry(); quad.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const cap = high ? (mobile ? 28000 : 64000) : low ? 16000 : mobile ? 24000 : 42000, packed = new InstancedBufferAttribute(new Float32Array(cap * 4), 4); packed.setUsage(DynamicDrawUsage); quad.setAttribute("tree", packed); quad.instanceCount = 0;
  const far = new Mesh(quad, farMaterial(models)); far.frustumCulled = false; far.receiveShadow = !low; far.name = "far trees"; g.scene.add(far);
  const grass = MAXG ? new InstancedMesh(tuft(), plantMaterial(2), MAXG) : null; if (grass) { grass.frustumCulled = false; grass.receiveShadow = true; grass.count = 0; grass.name = "tufts"; g.scene.add(grass); }

  const world = new Map<Chunk, Trees>(), active: Chunk[] = []; let dirty = true;
  const add = (c: Chunk) => {
    const d = c.data, f: number[] = [], n: number[] = [], bounds = new Box3();
    // canopy.py adds this chunk-level array even if there are no tree records.
    const chm = (d as Chunk["data"] & { chm?: Uint8Array }).chm?.[0] === 2;
    const hill = Math.abs(c.x + 1483) < 256 + 151 && Math.abs(c.z - 722) < 256 + 117;
    const plant = (x: number, z: number, y: number, kind: number, r: number, scale: number) => {
      // Exact integer in Float32. Both LODs share the same centimetres and full scale byte.
      const base = Math.round(y * 100), size = Math.round(scale * 100);
      // The camera-facing card rotates around mid. Include its full diagonal
      // and the shader's centimetre rounding in the tile's conservative AABB.
      const model = models[kind], mid = (base + model.top * .5 * size) / 100;
      const pad = Math.SQRT2 * model.radius * size / 100 + .1;
      bounds.min.set(Math.min(bounds.min.x, x - pad), Math.min(bounds.min.y, mid - pad), Math.min(bounds.min.z, z - pad));
      bounds.max.set(Math.max(bounds.max.x, x + pad), Math.max(bounds.max.y, mid + pad), Math.max(bounds.max.z, z + pad));
      f.push(x, z, kind + r, base * 256 + size);
      n.push(x, z, r * Math.PI * 2, size / 100, kind, base / 100);
    };
    for (let i = 0; i < d.pk.length; i++) {
      const k = d.pk[i]; if (k > 4) continue;
      const x = c.x + d.pp[i * 2] / 50, z = c.z + d.pp[i * 2 + 1] / 50;
      const kind = k === 0 ? (chm ? d.pr[i] & 1 : hash(x, z) < 0.5 ? 0 : 1) : k + 1;
      const y = chm && hill ? Math.max(0.14, g.collider.floor(x, z, 500) - 0.25) : 0.14;
      // Rotation still selects the original height class. Resolve the form
      // once, before packing either LOD or computing the tile bounds.
      const choices = variants[kind], form = choices[Math.floor(hash(z, x) * choices.length)];
      plant(x, z, y, form, d.pr[i] / 256, d.ps[i] / 100);
    }
    // Only legacy packs need synthetic slope trees.
    if (hill && !chm) {
      const top = (x: number, z: number) => g.collider.floor(x, z, 500);
      for (let j = 0; j < 512; j += 6.4) for (let i = 0; i < 512; i += 6.4) {
        const h = hash(i + c.cx * 80, j + c.cz * 80), x = c.x - 256 + i + h * 4.5, z = c.z - 256 + j + hash(j, i) * 4.5; if (Math.abs(x + 1483) > 149 || Math.abs(z - 722) > 115) continue;
        const y = top(x, z); if (y < 0.6) continue;
        const d = [top(x + 2.4, z) - y, top(x - 2.4, z) - y, top(x, z + 2.4) - y, top(x, z - 2.4) - y].map(Math.abs), steep = Math.max(...d); if (steep > 3 || steep < 0.45 || h > 0.8) continue;
        plant(x, z, y - 0.25, h < 0.3 ? 3 : h < 0.55 ? 2 : h < 0.76 ? 4 : 0, Math.floor(hash(z, x) * 256) / 256, 0.5 + hash(x, z) * 0.32);
      }
    }
    active.push(c);
    world.set(c, { bounds, far: Float32Array.from(f), near: Float32Array.from(n), count: n.length / 6, lawn: null }); dirty = true;
  };
  for (const c of g.chunks.list.values()) add(c);
  g.chunks.onAdd.push(add); g.chunks.onRemove.push((c) => { if (world.delete(c)) active.splice(active.indexOf(c), 1); dirty = true; });

  const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), eye = new Vector3(1e9, 0, 0), farEye = new Vector3(1e9, 0, 0), coverEye = new Vector3(1e9, 0, 0), grassEye = new Vector3(1e9, 0, 0);
  const away = (c: Chunk, x: number, z: number) => Math.hypot(Math.max(Math.abs(c.x - x) - 256, 0), Math.max(Math.abs(c.z - z) - 256, 0));
  // Both passes scan every allocated slot. Fill consecutive IDs on demand
  // and reuse them on subsequent visits, keeping the same batch capacities.
  function place(b: SceneryBatch, i: number, id: number, x: number, y: number, z: number, r: number, k: number) {
    if (i === b.instanceCount) b.addInstance(id);
    else {
      if (b.getGeometryIdAt(i) !== id) b.setGeometryIdAt(i, id);
      b.setVisibleAt(i, true);
    }
    b.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(UP, r), s.setScalar(k * 0.001))); // Vertices are millimetres.
  }
  let usedNear = 0, usedCover = 0;
  // Keep the original distance order and cap even when some tiles are out
  // of view. Turning must never evict a visible tree near the far boundary.
  const cards: { bounds: Box3; data: Float32Array; visible: boolean }[] = [];
  const packedTiles: Float32Array[] = [];
  // Keep pending ranges until the renderer consumes them. Three leaves them
  // intact on the first upload, which already sends the full buffer.
  packed.onUpload(() => packed.clearUpdateRanges());
  let repack = false;
  function fillFar(e: Vector3) {
    const list = [...world].map(([c, t]) => [away(c, e.x, e.z), t] as const)
      .filter(([d, t]) => d < FAR && t.count).sort((a, b) => a[0] - b[0]);
    cards.length = 0;
    let left = cap;
    for (const [, t] of list) {
      const data = left < t.count ? t.far.subarray(0, left * 4) : t.far;
      cards.push({ bounds: t.bounds, data, visible: false });
      left -= t.count;
      if (left <= 0) break;
    }
    repack = true;
  }
  // Run after the player, vehicle and photo systems have written this frame's
  // camera, before Three uploads instance attributes. Far cards cast no shadows.
  const before = g.scene.onBeforeRender, cardView = new Frustum(), projection = new Matrix4();
  g.scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    const camera = args[2];
    cardView.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const tile of cards) {
      const visible = cardView.intersectsBox(tile.bounds);
      if (tile.visible !== visible) { tile.visible = visible; repack = true; }
    }
    if (!repack) return;
    repack = false;
    // Tile data is immutable. Keep the common prefix in both buffers when
    // streaming or a turn changes only the tail of the visible list.
    let at = 0, start = -1, n = 0;
    for (const tile of cards) if (tile.visible) {
      if (start < 0 && packedTiles[n] !== tile.data) start = at;
      if (start >= 0) {
        packed.array.set(tile.data, at);
        packedTiles[n] = tile.data;
      }
      n++;
      at += tile.data.length;
    }
    packedTiles.length = n;
    quad.instanceCount = at / 4;
    if (start >= 0) { packed.addUpdateRange(start, at - start); packed.needsUpdate = true; }
  };
  // Fixed max heap. Visible crowns outrank off-screen shadow casters. Keep
  // references and offsets so a crowded refill needs no temporary objects.
  const scores = new Float64Array(MAX), offsets = new Uint32Array(MAX), sources = new Array<Float32Array | null>(MAX);
  const view = new Frustum(), clip = new Matrix4(), lastClip = new Matrix4(), crown = new Sphere();
  const reach = (NEAR + 6) ** 2, penalty = reach + 1;
  let crowded = false;
  function retain(a: Float32Array, o: number, score: number, n: number) {
    let i = n;
    if (n < MAX) {
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (scores[parent] >= score) break;
        scores[i] = scores[parent]; sources[i] = sources[parent]; offsets[i] = offsets[parent]; i = parent;
      }
    } else {
      if (score >= scores[0]) return;
      i = 0;
      while (2 * i + 1 < MAX) {
        let child = 2 * i + 1;
        if (child + 1 < MAX && scores[child + 1] > scores[child]) child++;
        if (scores[child] <= score) break;
        scores[i] = scores[child]; sources[i] = sources[child]; offsets[i] = offsets[child]; i = child;
      }
    }
    scores[i] = score; sources[i] = a; offsets[i] = o;
  }
  function fillNear(e: Vector3) {
    let n = 0;
    g.camera.updateMatrixWorld();
    clip.multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse);
    if (!dirty && crowded && lastClip.equals(clip)) return;
    view.setFromProjectionMatrix(lastClip.copy(clip));
    if (e.y < NEAR + 75) for (let j = 0; j < active.length; j++) {
      const c = active[j];
      if (away(c, e.x, e.z) > NEAR + 6) continue;
      const a = world.get(c)!.near;
      for (let o = 0; o < a.length; o += 6) {
        const d2 = (a[o] - e.x) ** 2 + (a[o + 1] - e.z) ** 2 + (e.y - a[o + 5]) ** 2;
        if (d2 > reach) continue;
        const model = models[a[o + 4]], scale = a[o + 3];
        crown.center.set(a[o], a[o + 5] + model.top * scale * 0.5, a[o + 1]);
        crown.radius = model.radius * scale + 1;
        retain(a, o, view.intersectsSphere(crown) ? d2 : d2 + penalty, n++);
      }
    }
    // On overflow re-evaluate on turns. Bring the shared fade inward if even
    // the visible trees exceed the budget, so omitted trees still have cards.
    crowded = n > MAX;
    floraUniforms.uLod.value.x = crowded && scores[0] < penalty ? Math.min(NEAR, Math.sqrt(scores[0])) : NEAR;
    n = Math.min(n, MAX);
    for (let i = 0; i < n; i++) {
      const a = sources[i]!, o = offsets[i], d2 = scores[i] >= penalty ? scores[i] - penalty : scores[i];
      const id = near.ids[a[o + 4] * 2 + (d2 > (LIGHT + 3) ** 2 ? 1 : 0)];
      place(near.b, i, id, a[o], a[o + 5], a[o + 1], a[o + 2], a[o + 3]);
    }
    for (let i = n; i < usedNear; i++) near.b.setVisibleAt(i, false);
    usedNear = n;
    // Release references to unloaded chunks without resizing the heap.
    sources.fill(null, 0, n);
  }
  function fillCover(e: Vector3) {
    let n = 0;
    if (e.y < COVER) for (const [c, t] of world) {
      if (away(c, e.x, e.z) > COVER) continue;
      t.lawn ??= new Lawn(c); const a = t.lawn.items;
      for (let o = 0; o < a.length && n < MAXC; o += 5) {
        if ((a[o] - e.x) ** 2 + (a[o + 1] - e.z) ** 2 > (COVER + 5) ** 2) continue;
        place(cover.b, n++, cover.ids[a[o + 4]], a[o], 0.14, a[o + 1], a[o + 2], a[o + 3]);
      }
    }
    for (let i = n; i < usedCover; i++) cover.b.setVisibleAt(i, false); usedCover = n;
  }
  function fillGrass(e: Vector3) {
    if (!grass) return; let n = 0; const step = 0.44, r = GRASS + 1;
    if (e.y < GRASS) {
      const lawns = [...world].filter(([c, t]) => away(c, e.x, e.z) < r && t.lawn?.any);
      if (lawns.length) for (let j = Math.floor((e.z - r) / step); j <= (e.z + r) / step && n < MAXG; j++) for (let i = Math.floor((e.x - r) / step); i <= (e.x + r) / step && n < MAXG; i++) {
        const h = hash(i, j), x = (i + h) * step, z = (j + hash(j, i)) * step; if ((x - e.x) ** 2 + (z - e.z) ** 2 > r * r) continue;
        for (const [c, t] of lawns) if (Math.abs(x - c.x) <= 256 && Math.abs(z - c.z) <= 256) { if (t.lawn!.has(x, z)) grass.setMatrixAt(n++, m.compose(p.set(x, 0.15, z), q.setFromAxisAngle(UP, h * 40), s.setScalar(0.0007 + h * 0.0008))); break; }
      }
    }
    grass.count = n;
    // A zero length tells WebGL2 bufferSubData to upload the entire remainder.
    if (n) { grass.instanceMatrix.clearUpdateRanges(); grass.instanceMatrix.addUpdateRange(0, n * 16); grass.instanceMatrix.needsUpdate = true; }
  }
  const flat = (a: Vector3, b: Vector3) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y) * 0.8, Math.abs(a.z - b.z));
  return {
    name: "flora",
    update() {
      const e = g.camera.position; floraUniforms.uEye.value.set(e.x, e.y, e.z, LIGHT);
      if (dirty || flat(e, farEye) > 60) { farEye.copy(e); fillFar(e); }
      const moved = dirty || flat(e, eye) > 3;
      if (moved || crowded) { eye.copy(e); fillNear(e); dirty = false; }
      groundUniforms.uNear.value.set(e.x, e.y, e.z, floraUniforms.uLod.value.x + shadeOffset);
      if (moved) return;
      if (flat(e, coverEye) > 5) { coverEye.copy(e); fillCover(e); }
      else if (grass && flat(e, grassEye) > 2) { grassEye.copy(e); fillGrass(e); }
    },
  };
}
