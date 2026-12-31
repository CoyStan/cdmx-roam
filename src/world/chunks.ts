// Streams the 512 m chunks around the focus, nearest first, a few at a time.
import { TileLoader } from "./tile-loader";
import type { Chunk, Game, Place } from "../core/types";
import { installLimits } from "./city-limits";
import { World } from "./collide";

export type WorldIndex = { size: number; bounds: [number, number, number, number]; chunks: [number, number][]; colonias: string[]; grid: { x: number; z: number; w: number; h: number; cell: number; data: number[] } };
export class Chunks {
  private tiles = new TileLoader();
  private loading = new Map<string, Promise<Chunk | undefined>>();
  private ready: Chunk[] = [];
  private grid: Uint16Array;
  private candidates: { key: string; cx: number; cz: number }[];
  private lastX = Infinity;
  private lastZ = Infinity;
  private clearance = 0;
  readonly limits;
  private trip = 0;
  private trim = false;
  private retryAt = new Map<string, number>();
  constructor(private g: Game, private index: WorldIndex) {
    this.candidates = index.chunks.map(([cx, cz]) => ({ key: cx + "," + cz, cx, cz }));
    this.limits = installLimits(g, index);
    if (g.collider instanceof World) g.collider.limits = this.limits;
    const start = this.limits.arrival({ x: g.focus.x, z: g.focus.z, heading: g.heading });
    g.focus.set(start.x, 0, start.z);
    g.heading = Number.isFinite(start.heading) ? start.heading : 0;
    this.grid = new Uint16Array(index.grid.w * index.grid.h);
    for (let i = 0, at = 0; i < index.grid.data.length; i += 2) { this.grid.fill(index.grid.data[i], at, at + index.grid.data[i + 1]); at += index.grid.data[i + 1]; }
    if (typeof window !== "undefined") window.addEventListener("online", () => { this.retryAt.clear(); this.clearance = 0; });
  }
  colonia(x: number, z: number) {
    const { x: x0, z: z0, w, h, cell } = this.index.grid, i = Math.max(0, Math.min(w - 1, Math.floor((x - x0) / cell))), j = Math.max(0, Math.min(h - 1, Math.floor((z - z0) / cell)));
    return this.index.colonias[this.grid[j * w + i]] ?? "";
  }
  private reach(cx: number, cz: number) {
    const s = this.index.size, f = this.g.focus, dx = Math.max(cx * s - f.x, 0, f.x - (cx + 1) * s), dz = Math.max(cz * s - f.z, 0, f.z - (cz + 1) * s);
    return Math.hypot(dx, dz);
  }
  private fetch(cx: number, cz: number) {
    const k = cx + "," + cz, s = this.index.size;
    this.retryAt.delete(k);
    const p = this.tiles.request(cx, cz, s).then(chunk => {
      this.ready.push(chunk);
      return chunk;
    }).catch(e => {
      console.warn("chunk", k, e);
      this.loading.delete(k);
      this.retryAt.set(k, performance.now() + 4000);
      return undefined;
    });
    this.loading.set(k, p);
    return p;
  }
  private build(c = this.ready.shift(), arrival = false) {
    if (!c) return;
    const k = c.cx + "," + c.cz;
    if (this.g.chunks.list.has(k)) return;
    c.distance = this.reach(c.cx, c.cz);
    // Requests from a previous fast-travel target can finish after the jump.
    if (!arrival && c.distance > this.g.quality.chunkRadius) { c.terrain = undefined; this.loading.delete(k); this.clearance = 0; return; }
    if (arrival && !this.loading.has(k)) this.loading.set(k, Promise.resolve(c));
    this.g.chunks.list.set(k, c);
    for (const f of this.g.chunks.onAdd) f(c);
    // The renderer copied the vertex data. Only collision retains its indices.
    c.terrain = undefined;
  }
  /** Publish the teleport only when the destination has collision and ground.
   * A later request invalidates a pending trip, including a jump back home. */
  travel(p: Place, deliver: (place: Place) => void, unavailable?: () => void) {
    const token = ++this.trip, target = this.limits.arrival(p);
    // A driver can snap to a lane up to 160 m from the tap. Load the
    // neighbouring tile too when that offset could cross a seam.
    const radius = this.g.mode === "drive" ? 180 : 16, s = this.index.size;
    const pending: Promise<Chunk | undefined>[] = [];
    for (let i = Math.floor((target.x - radius) / s); i <= Math.floor((target.x + radius) / s); i++)
      for (let j = Math.floor((target.z - radius) / s); j <= Math.floor((target.z + radius) / s); j++) {
        const k = i + "," + j;
        if (!this.limits.hasTile(k) || this.g.chunks.list.has(k)) continue;
        pending.push(this.loading.get(k) ?? this.fetch(i, j));
      }
    const publish = (place: Place) => {
      // The 180 m buffer prevents churn on a drive, but retains the old
      // neighbourhood after a jump to the opposite side of the city.
      if (Math.hypot(place.x-this.g.focus.x,place.z-this.g.focus.z)>330) this.trim = true;
      deliver(place);
    };
    if (!pending.length) return publish(target);
    void Promise.all(pending).then(chunks => {
      if (token !== this.trip) return;
      for (const c of chunks) {
        if (!c) continue;
        const at = this.ready.indexOf(c);
        if (at >= 0) this.ready.splice(at, 1);
        this.build(c, true);
      }
      // A mission needs its next, authorized jump to complete synchronously.
      if (unavailable && !this.limits.contains(target.x, target.z, radius, true)) return unavailable();
      if (this.limits.contains(target.x, target.z, 10, true)) publish(target);
      else {
        this.limits.warn();
        publish({ ...target, ...this.limits.street(target, this.g.graph, true) });
      }
    });
  }

  /** Drops chunks outside the retention radius (and enforces any mobile resident cap). */
  evict(tight = false) {
    const R = this.g.quality.chunkRadius;
    const margin = this.g.quality.mobile ? 90 : 180;
    const retain = tight || this.trim ? R : R + margin;
    this.trim = false;
    for (const c of this.g.chunks.list.values()) {
      c.distance = this.reach(c.cx, c.cz);
      if (c.distance > retain) {
        this.g.chunks.list.delete(c.cx + "," + c.cz);
        this.loading.delete(c.cx + "," + c.cz);
        this.clearance = 0;
        for (const fn of this.g.chunks.onRemove) fn(c);
      }
    }
    const cap = this.g.quality.maxChunks;
    if (cap && this.g.chunks.list.size > cap) {
      const resident = [...this.g.chunks.list.values()].sort((a, b) => b.distance - a.distance);
      for (const c of resident) {
        if (this.g.chunks.list.size <= cap || c.distance === 0) break;
        this.g.chunks.list.delete(c.cx + "," + c.cz);
        this.loading.delete(c.cx + "," + c.cz);
        this.clearance = 0;
        for (const fn of this.g.chunks.onRemove) fn(c);
      }
    }
  }
  /** Loads and builds everything within `radius` before returning. */
  async surround(radius: number, progress: (f: number) => void = () => {}) {
    if (this.trim) this.evict(true);
    const now = performance.now();
    const want = this.index.chunks.filter(([x, z]) => (this.retryAt.get(x + "," + z) ?? 0) <= now && this.reach(x, z) < radius && !this.g.chunks.list.has(x + "," + z)); let done = 0;
    await Promise.all(want.map(([x, z]) => (this.loading.get(x + "," + z) ?? this.fetch(x, z)).then(() => progress(++done / want.length))));
    while (this.ready.length) { this.build(); await new Promise((r) => setTimeout(r)); }
    const f = this.g.focus;
    if (this.g.mode === "title" && !this.limits.contains(f.x, f.z, 0, true)) {
      if (!this.g.chunks.list.size) throw new Error("No ground available at spawn");
      const safe = this.limits.street(f, this.g.graph, true);
      f.set(safe.x, 0, safe.z); this.g.heading = safe.heading;
    }
  }
  update() {
    const R = this.g.quality.chunkRadius, f = this.g.focus;
    if (this.g.mode !== "title" && (!this.limits.contains(f.x, f.z) || !Number.isFinite(f.y) || f.y < -1)) {
      this.limits.warn();
      const safe = this.limits.street(f);
      // During an asynchronous recovery keep a corrupt save off the void.
      // The normal travel event resets private walk/car velocities on arrival.
      const hold = this.limits.contains(safe.x, safe.z, 10, true) ? safe : this.limits.street(f, this.g.graph, true);
      f.set(hold.x, this.g.collider.floor(hold.x, hold.z, .15), hold.z);
      this.g.emit("teleport", { id: "city-limit", es: "", en: "", sub: "", ...safe });
    }
    this.evict();
    if (this.ready.length) {
      this.ready.sort((a, b) => this.reach(a.cx, a.cz) - this.reach(b.cx, b.cz));
      // Immediately drop queued chunks left behind after a cross-city teleport.
      while (this.ready.length && this.reach(this.ready[this.ready.length - 1].cx, this.ready[this.ready.length - 1].cz) > R) {
        const stale = this.ready.pop()!;
        const k = stale.cx + "," + stale.cz;
        stale.terrain = undefined;
        if (!this.g.chunks.list.has(k)) this.loading.delete(k);
        this.clearance = 0;
      }
      if (this.ready.length) this.build();
    }
    // A tile outside the last scan cannot enter the streaming circle until
    // the focus moves by at least its clearance. Include radius changes and retry timers too.
    const now = performance.now();
    // Expiry invalidates the scan once, even if we left the district.
    if (this.retryAt.size) for (const [key, at] of this.retryAt) if (at <= now) {
      this.retryAt.delete(key);
      this.clearance = 0;
    }
    if (Math.hypot(f.x - this.lastX, f.z - this.lastZ) + R < this.clearance) return;
    if (this.loading.size - this.g.chunks.list.size >= (this.g.quality.mobile ? 2 : 4)) return;
    let best: typeof this.candidates[number] | undefined, closest = Infinity;
    for (const tile of this.candidates) {
      if (this.loading.has(tile.key) || (this.retryAt.get(tile.key) ?? 0) > now) continue;
      const d = this.reach(tile.cx, tile.cz);
      if (d < closest) { closest = d; best = tile; }
    }
    const cap = this.g.quality.maxChunks;
    let maxAllowed = R;
    if (cap && this.g.chunks.list.size >= cap) {
      let farthest = 0;
      for (const c of this.g.chunks.list.values()) if (c.distance > farthest) farthest = c.distance;
      maxAllowed = Math.min(R, Math.max(0, farthest - 64));
    }
    if (best && closest < maxAllowed) this.fetch(best.cx, best.cz);
    else {
      this.lastX = f.x;
      this.lastZ = f.z;
      this.clearance = closest;
    }
  }
}
