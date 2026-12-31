import type { Game, Graph } from "../core/types";
import type { WorldIndex } from "./chunks";

type Point = { x: number; z: number };
type Box = { left: number; right: number; top: number; bottom: number };
type Side = { x: number; z: number; nx: number; nz: number; half: number };
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const inset = 10; // Room for the third-person camera and a vehicle exit.

/** The union of clipped, baked tiles. Shared sides are never barriers. */
export class CityLimits {
  readonly sides: Side[] = [];
  version = 0;
  private tiles = new Map<string, Box>();
  private notice?: HTMLElement;
  private last = -Infinity;
  private turning = 0;

  constructor(private index: Pick<WorldIndex, "size" | "bounds" | "chunks">, private game: Game) {
    const { size: s, bounds: [w, n, e, b], chunks } = index;
    for (const [i, j] of chunks) {
      const left = Math.max(w, i * s), top = Math.max(n, j * s);
      const right = Math.min(e, (i + 1) * s), bottom = Math.min(b, (j + 1) * s);
      if (left < right && top < bottom) this.tiles.set(i + "," + j, { left, top, right, bottom });
    }
    this.rebuild();
  }

  hasTile(key: string) { return this.tiles.has(key); }

  exclude(i: number, j: number) {
    if (this.tiles.delete(i + "," + j)) this.rebuild();
  }

  private rebuild() {
    this.version++;
    this.sides.length = 0;
    for (const [k, box] of this.tiles) {
      const [i, j] = k.split(",").map(Number);
      const { left, top, right, bottom } = box;
      const x = (left + right) / 2, z = (top + bottom) / 2;
      for (const d of [-1, 1]) {
        if (!this.tiles.has((i + d) + "," + j))
          this.sides.push({ x: d < 0 ? left : right, z, nx: -d, nz: 0, half: (bottom - top) / 2 });
        if (!this.tiles.has(i + "," + (j + d)))
          this.sides.push({ x, z: d < 0 ? top : bottom, nx: 0, nz: -d, half: (right - left) / 2 });
      }
    }
  }

  contains(x: number, z: number, r = 0, loaded = false) {
    const { size: s, bounds: [w, n, e, b] } = this.index;
    if (!(x - r >= w && x + r < e && z - r >= n && z + r < b)) return false;
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++)
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) {
        const k = i + "," + j;
        if (!this.tiles.has(k) || (loaded && !this.game.chunks.list.has(k))) return false;
      }
    return true;
  }

  /** Final guard, including post-contact displacement. Never snap across a
   * streaming gap when there is a last valid position on this side. */
  constrain(p: Point, r: number, previous?: Point): boolean {
    if (this.contains(p.x, p.z, r, !!previous)) return false;
    if (previous && this.contains(previous.x, previous.z, r, true)) {
      p.x = previous.x; p.z = previous.z;
      return true;
    }
    let best = Infinity, x = 0, z = 0;
    const px = Number.isFinite(p.x) ? p.x : 0, pz = Number.isFinite(p.z) ? p.z : 0;
    for (const [k, box] of this.tiles) {
      if (previous && !this.game.chunks.list.has(k)) continue;
      const a = clamp(px, box.left + r + .001, box.right - r - .001);
      const b = clamp(pz, box.top + r + .001, box.bottom - r - .001);
      const d = (a - px) ** 2 + (b - pz) ** 2;
      if (d < best && this.contains(a, b, r, !!previous)) { best = d; x = a; z = b; }
    }
    if (best === Infinity && previous) return this.constrain(p, r);
    if (best === Infinity) throw new Error("No playable city tile");
    p.x = x; p.z = z;
    return true;
  }

  /** Nearest point on a street, including cut-off dead ends. Clip the
   * segment before projecting so a road leaving the map is still usable. */
  street(p: Point, graph: Graph = this.game.graph, loaded = false) {
    const x = Number.isFinite(p.x) ? p.x : 0, z = Number.isFinite(p.z) ? p.z : 0;
    let best = Infinity, result = { x, z, heading: 0 };
    const pad = inset + 8, s = this.index.size;
    for (const e of graph.edges) {
      if (e.cls > 6 || !(e.fwd + e.back)) continue;
      for (let i = 0; i + 3 < e.pts.length; i += 2) {
        const ax = e.pts[i], az = e.pts[i + 1], bx = e.pts[i + 2], bz = e.pts[i + 3];
        const dx = bx - ax, dz = bz - az, length = dx * dx + dz * dz;
        if (!length) continue;
        const t = ((x - ax) * dx + (z - az) * dz) / length;
        const test = (u: number) => {
          const a = ax + u * dx, b = az + u * dz, d = (x - a) ** 2 + (z - b) ** 2;
          if (d >= best) return true;
          if (!this.contains(a, b, pad, loaded)) return false;
          best = d; result = { x: a, z: b, heading: Math.atan2(dx, dz) };
          return true;
        };
        if (test(clamp(t, 0, 1))) continue;
        // Only projections in the border strip need clipping. Intersect
        // with the inward-offset exposed sides, including reentrant corners.
        for (const side of this.sides) {
          const { nx, nz, half } = side, den = dx * nx + dz * nz;
          if (!den) continue;
          const u = (pad + .001 - (ax - side.x) * nx - (az - side.z) * nz) / den;
          if (u < 0 || u > 1) continue;
          if (Math.abs((ax + u * dx - side.x) * nz + (az + u * dz - side.z) * nx) <= half + pad + .01) test(u);
        }
        if (loaded) {
          // A failed download may leave only a small resident island.
          for (let u = 0; u <= 1; u += Math.min(1, s / 32 / Math.sqrt(length))) test(u);
        }
      }
    }
    if (best === Infinity) this.constrain(result, inset, loaded ? result : undefined);
    return result;
  }

  warn() {
    const now = performance.now();
    if (now - this.last < 4500 || typeof document === "undefined") return;
    this.last = now;
    const node = this.notice ??= document.createElement("div");
    node.setAttribute("role", "status");
    node.className = "city-limit";
    node.style.cssText = "position:absolute;top:32%;left:50%;transform:translateX(-50%);width:max-content;max-width:92%;padding:9px 14px;border-radius:14px;background:#10141fea;color:white;text-align:center;pointer-events:none;z-index:6";
    node.textContent = this.game.lang === "es" ? "Calle cerrada por obras · Da la vuelta" : "Road closed for repairs · Turn around";
    document.getElementById("ui")?.append(node);
    setTimeout(() => node.remove(), 2400);
  }

  arrival<T extends Point>(p: T, radius = inset) {
    if (this.contains(p.x, p.z, radius)) return p;
    this.warn();
    return { ...p, ...this.street(p) };
  }

  // Alert drivers before the edge of the loaded map. The hard boundary
  // still prevents a fall, but only the player turns or slows the vehicle.
  warnDriver(p: Point, vx: number, vz: number) {
    const speed = Math.hypot(vx, vz);
    if (speed < .05 || this.contains(p.x, p.z, inset + 30 + speed * 1.45, true)) return;
    if (!this.contains(p.x + vx * 1.45, p.z + vz * 1.45, inset + 30, true)) this.warn();
  }

  // Return the yaw correction and velocity scale. Use a stable turn
  // direction for head-on approaches, even with continuous forward input.
  steer(p: Point, vx: number, vz: number, dt: number) {
    const speed = Math.hypot(vx, vz);
    if (speed < .05) return;
    const range = inset + 13;
    if (this.contains(p.x, p.z, range, true)) { this.turning = 0; return; }
    let closest = range, nx = 0, nz = 0;
    for (const side of this.sides) {
      const x = p.x - side.x, z = p.z - side.z;
      const dx = side.nx ? x : x - clamp(x, -side.half, side.half);
      const dz = side.nz ? z : z - clamp(z, -side.half, side.half);
      const d = Math.hypot(dx, dz);
      if (d >= closest || d < .001 || dx * vx + dz * vz > speed * d * .35) continue;
      closest = d; nx = dx / d; nz = dz / d;
    }
    if (closest === range) { this.turning = 0; return; }
    this.warn();
    const strength = clamp((range - closest) / (range - inset), 0, 1);
    const angle = Math.atan2(vz * nx - vx * nz, vx * nx + vz * nz);
    this.turning ||= Math.sign(angle) || 1;
    const yaw = this.turning * Math.min(Math.abs(angle), dt * 5 * (.25 + strength));
    return { yaw, scale: Math.exp(-dt * strength * 6) };
  }
}

const registry = new WeakMap<Game, CityLimits>();
export function installLimits(g: Game, index: WorldIndex) {
  const limits = new CityLimits(index, g);
  registry.set(g, limits);
  return limits;
}
export const cityLimits = (g: Game) => registry.get(g);

export function walkBoundary(g: Game, velocity: Point, dt: number) {
  const turn = cityLimits(g)?.steer(g.focus, velocity.x, velocity.z, dt);
  if (!turn) return 0;
  const { yaw, scale } = turn, c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
  const { x, z } = velocity;
  velocity.x = c * x + s * z; velocity.z = c * z - s * x;
  return yaw;
}
