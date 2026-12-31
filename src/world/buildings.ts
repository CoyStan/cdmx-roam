// Every building of the city in two batches: walls and roofs for the whole
// loaded area, and the small things that stick out for the blocks around the player.
import { BatchedMesh, BufferGeometry, Matrix4, type Material } from "three";
import type { Chunk, Game, System } from "../core/types";
import { detailMaterial, loadFacades, wallMaterial } from "./facade-material";
import { meshBlock } from "./facade-mesh";
import { meshDetail } from "./facade-detail";
import { createRooftops } from "./rooftops";
import { Styles } from "./facade-style";

export interface Slot { geo: number; inst: number; verts: number; index: number }
/** BatchedMesh that reuses the space of removed blocks. */
export class Pool {
  readonly mesh: BatchedMesh; private free: Slot[] = []; private m = new Matrix4();
  constructor(private maxV: number, private maxI: number, count: number, material: Material, private slack: number) {
    this.mesh = new BatchedMesh(count, maxV, maxI, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  reclaim() {
    if (!this.free.length) return;
    for (const f of this.free) this.mesh.deleteGeometry(f.geo);
    this.free.length = 0;
    this.mesh.optimize();
  }
  add(g: BufferGeometry, x: number, z: number): Slot {
    const v = g.attributes.position.count, i = g.index!.count; let best = -1;
    for (let q = 0; q < this.free.length; q++) { const f = this.free[q]; if (f.verts >= v && f.index >= i && (best < 0 || f.verts < this.free[best].verts)) best = q; }
    let s: Slot;
    if (best >= 0) { s = this.free.splice(best, 1)[0]; this.mesh.setGeometryAt(s.geo, g); }
    else {
      const rv = Math.ceil(v * this.slack), ri = Math.ceil((i * this.slack) / 3) * 3;
      if (this.free.length && (this.mesh.unusedVertexCount < rv || this.mesh.unusedIndexCount < ri || this.mesh.instanceCount >= this.mesh.maxInstanceCount)) this.reclaim();
      if (this.mesh.unusedVertexCount < rv || this.mesh.unusedIndexCount < ri) {
        this.maxV = Math.ceil(Math.max(this.maxV * 1.4, this.maxV - this.mesh.unusedVertexCount + rv));
        this.maxI = Math.ceil(Math.max(this.maxI * 1.4, this.maxI - this.mesh.unusedIndexCount + ri));
        this.mesh.setGeometrySize(this.maxV, this.maxI);
      }
      if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) this.mesh.setInstanceCount(Math.ceil(this.mesh.maxInstanceCount * 1.4));
      const geo = this.mesh.addGeometry(g, rv, ri); s = { geo, inst: this.mesh.addInstance(geo), verts: rv, index: ri };
    }
    this.mesh.setMatrixAt(s.inst, this.m.makeScale(0.02, 0.02, 0.02).setPosition(x, 0, z)); this.mesh.setVisibleAt(s.inst, true);
    return s;
  }
  remove(s: Slot) { this.mesh.setVisibleAt(s.inst, false); this.free.push(s); }
}
interface Block { c: Chunk; x: number; z: number; own: number[]; detail: Slot | null; roof: number[]; empty: boolean }

// Both meshers hand off temporary XYZW views. Only XYZ is read (also by
// shadow passes). Pack in place before BatchedMesh copies the block, so the
// batch saves three bytes per vertex without changing any slot or draw range.
function packXYZ(a: BufferGeometry["attributes"][string]) {
  if (a.itemSize !== 4 || !("isBufferAttribute" in a)) return;
  const data = a.array;
  for (let readIndex = 4, writeIndex = 3; readIndex < data.length; readIndex += 4, writeIndex += 3) {
    data[writeIndex] = data[readIndex];
    data[writeIndex + 1] = data[readIndex + 1];
    data[writeIndex + 2] = data[readIndex + 2];
  }
  a.array = data.subarray(0, a.count * 3);
  a.itemSize = 3;
}

export async function createBuildings(g: Game): Promise<System> {
  const f = await loadFacades(g.renderer, g.quality), styles = new Styles(f.layers), tier = g.quality.tier, mobile = g.quality.mobile;
  const big = mobile ? { low: 0.3, medium: 0.36, high: 0.48 }[tier] : { low: 0.3, medium: 0.55, high: 1 }[tier];
  const near4 = mobile
    ? { low: [180_000, 380_000], medium: [260_000, 560_000], high: [420_000, 920_000] }[tier]
    : { low: [180_000, 380_000], medium: [500_000, 1_100_000], high: [1_000_000, 2_250_000] }[tier];
  const walls = new Pool(Math.round(1_270_000 * big), Math.round(2_000_000 * big), mobile ? 360 : 640, wallMaterial(f, g.quality), 1.04), near = new Pool(near4[0], near4[1], mobile ? 160 : 220, detailMaterial(f), 1.12);
  near.mesh.sortObjects = false; walls.mesh.name = "buildings"; near.mesh.name = "building details"; g.scene.add(walls.mesh, near.mesh);
  const roofs = createRooftops(g);
  const reach = { low: 150, medium: 260, high: 330 }[tier], CELL = 128;
  let lx = 1e9, lz = 1e9, pending = true;
  const firsts = new Map<Chunk, Uint32Array>(), slots = new Map<Chunk, Slot[]>(), blocks = new Map<Chunk, Block[]>();
  // During the boot everything is built at once, later a quarter of a chunk at a time.
  const queue: { c: Chunk; own: number[] }[] = []; let running = false;
  const add = (pool: Pool, q: BufferGeometry, c: Chunk) => {
    if (mobile) { packXYZ(q.attributes.position); packXYZ(q.attributes.normal); }
    const s = pool.add(q, c.x, c.z);
    q.dispose();
    return s;
  };
  const raise = (c: Chunk, own: number[]) => { const q = meshBlock(c.data, own, firsts.get(c)!, styles); if (q) slots.get(c)!.push(add(walls, q, c)); };
  g.chunks.onAdd.push((c) => {
    const d = c.data, count = d.bn.length, first = new Uint32Array(count), quarter: number[][] = [[], [], [], []], fine = new Map<number, number[]>();
    for (let b = 0, o = 0; b < count; o += d.bn[b++]) {
      first[b] = o; let x = 0, z = 0; for (let i = 0; i < d.bn[b]; i++) { x += d.bv[(o + i) * 2]; z += d.bv[(o + i) * 2 + 1]; } x /= d.bn[b] * 50; z /= d.bn[b] * 50;
      quarter[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)].push(b); const key = Math.max(0, Math.min(3, Math.floor((x + 256) / CELL))) + 4 * Math.max(0, Math.min(3, Math.floor((z + 256) / CELL))); (fine.get(key) ?? fine.set(key, []).get(key)!).push(b);
    }
    pending = true; firsts.set(c, first); slots.set(c, []); for (const own of quarter) if (own.length) { if (running) queue.push({ c, own }); else raise(c, own); }
    blocks.set(c, [...fine].map(([key, own]) => ({ c, x: c.x - 256 + ((key % 4) + 0.5) * CELL, z: c.z - 256 + (Math.floor(key / 4) + 0.5) * CELL, own, detail: null, roof: [], empty: false })));
  });
  g.chunks.onRemove.push((c) => {
    for (const s of slots.get(c) ?? []) walls.remove(s);
    for (const b of blocks.get(c) ?? []) { if (b.detail) near.remove(b.detail); roofs.clear(b.roof); }
    for (let i = queue.length; i--; ) if (queue[i].c === c) queue.splice(i, 1);
    slots.delete(c); blocks.delete(c); firsts.delete(c);
  });
  if (mobile) {
    g.on?.("teleport", () => {
      queueMicrotask(() => {
        walls.reclaim();
        near.reclaim();
      });
    });
  }
  const away = (b: Block, x: number, z: number) => Math.hypot(Math.max(0, Math.abs(b.x - x) - CELL / 2), Math.max(0, Math.abs(b.z - z) - CELL / 2));
  return {
    name: "buildings",
    update() {
      running = true;
      if (queue.length) { const t = performance.now(); do { const q = queue.shift()!; raise(q.c, q.own); } while (queue.length && performance.now() - t < 3); }
      // The camera, not the player, decides: the title crane flies far from the focus.
      const p = g.camera.position, x = p.x, z = p.z, low = Math.max(0, p.y - 120);
      if (!pending && Math.hypot(x - lx, z - lz) < 6) return;
      lx = x; lz = z; pending = false; let budget = 2;
      for (const l of blocks.values()) for (const b of l) if (b.detail && away(b, x, z) + low > reach + 50) { near.remove(b.detail); roofs.clear(b.roof); b.detail = null; }
      while (budget--) {
        let best: Block | null = null, r = reach; for (const l of blocks.values()) for (const b of l) if (!b.detail && !b.empty) { const a = away(b, x, z) + low; if (a < r) { r = a; best = b; } }
        if (!best) break;
        const q = meshDetail(best.c.data, best.own, firsts.get(best.c)!, styles, tier, roofs.place(best.roof, best.c.x, best.c.z)); if (q) best.detail = add(near, q, best.c); else best.empty = true; pending = true;
      }
    },
  };
}
