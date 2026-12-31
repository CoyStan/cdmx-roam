import { corridor, NW, SE } from "./region";
import type { Edge as FullEdge, Graph } from "./types";

export type RoadEdge = Pick<FullEdge, "id" | "a" | "b" | "fwd" | "back" | "cls" | "walk" | "length" | "pts">;
type Edge = RoadEdge;
type Roads = Pick<Graph, "nodes"> & { edges: Edge[] };

export type Point = Readonly<{ x: number; z: number }>;
export type Destination = Point & Readonly<{ id?: string; name: string }>;
export type RoutePoint = Point & Readonly<{ distanceM: number }>;
export type RoadRoute = Readonly<{
  /** Ordered street geometry, including both projected endpoints. */
  points: readonly RoutePoint[];
  distanceM: number;
  /** Off-road connection to the street. Never counted as a drivable segment. */
  walkingStart?: Readonly<{ from: Point; to: Point; distanceM: number }>;
}>;
type Snap = Point & { edge: Edge; along: number; distance: number };
const CELL = 64;
const cell = (i: number, j: number) => (i + 512) * 1024 + j + 512;

function inside(x: number, z: number) {
  return x >= NW.x && x <= SE.x && z >= NW.z && z <= SE.z &&
    (z < corridor.join || (x >= corridor.west && x < corridor.east));
}

function insideSegment(x: number, z: number, bx: number, bz: number) {
  if ((z < corridor.join) === (bz < corridor.join)) return true;
  const t = (corridor.join - z) / (bz - z);
  return inside(x + t * (bx - x), corridor.join);
}

function drivable(e: Edge) {
  if (e.cls > 5 || !(e.length > 0) || !(e.fwd || e.back)) return false;
  const p = e.pts;
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i], z = p[i + 1];
    if (!inside(x, z)) return false;
    // The union of the two rectangles is concave. A chord can cut a corner.
    if (i && !insideSegment(x, z, p[i - 2], p[i - 1])) return false;
  }
  return true;
}

// The two low walk bits describe usable sidewalks. A one-way lane does
// not constrain a walker on either sidewalk. Keep motorway links directed.
function allowed(e: Edge, forward: boolean, walking: boolean) {
  return (forward ? e.fwd : e.back) || (walking && e.cls > 0 && (e.walk & 3));
}

const DRIVE = 1, WALK = 2, WALK_IN = 4;

// Each settled node relaxes each outgoing arc at most once. Better offers
// leave stale entries in the heap, discarded on pop without a decrease-key map.
class MinHeap {
  private ids: Int32Array;
  private priorities: Float64Array;
  size = 0;
  constructor(capacity: number) {
    this.ids = new Int32Array(capacity);
    this.priorities = new Float64Array(capacity);
  }
  get min() { return this.priorities[0]; }
  push(id: number, priority: number) {
    const { ids, priorities } = this;
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (priorities[parent] <= priority) break;
      ids[i] = ids[parent]; priorities[i] = priorities[parent];
      i = parent;
    }
    ids[i] = id; priorities[i] = priority;
  }
  pop() {
    const { ids, priorities } = this, first = ids[0], end = --this.size;
    let i = 0;
    while (2 * i + 1 < end) {
      let child = 2 * i + 1;
      if (child + 1 < end && priorities[child + 1] < priorities[child]) child++;
      if (priorities[child] >= priorities[end]) break;
      ids[i] = ids[child]; priorities[i] = priorities[child];
      i = child;
    }
    ids[i] = ids[end]; priorities[i] = priorities[end];
    return first;
  }
}

// Clip only the first and last legs. Interior vertices retain the exact
// orientation and curvature of the baked road, including in reverse.
type Path = { firstEnd: number; via: Edge[]; lastStart: number };
function geometry(start: Snap, end: Snap, path?: Path): RoadRoute {
  const points: RoutePoint[] = [];
  let distanceM = 0;
  function add(x: number, z: number) {
    const last = points.at(-1);
    if (last) {
      const d = Math.hypot(x - last.x, z - last.z);
      if (d < 1e-7) return;
      distanceM += d;
    }
    points.push(Object.freeze({ x, z, distanceM }));
  }
  function leg(e: Edge, from: number, to: number) {
    const p = e.pts, last = p.length - 2;
    const forward = from < to, step = forward ? 2 : -2;
    const low = Math.min(from, to), high = Math.max(from, to);
    let s = forward ? 0 : e.length;
    for (let i = forward ? 0 : last; i >= 0 && i <= last; i += step) {
      if (low > 0 || high < e.length) {
        if (i === 0) s = 0;
        else if (i === last) s = e.length;
        else s += (forward ? 1 : -1) * Math.hypot(p[i] - p[i - step], p[i + 1] - p[i + 1 - step]);
        if (s < low || s > high) continue;
      }
      add(p[i], p[i + 1]);
    }
  }
  add(start.x, start.z);
  if (!path) leg(start.edge, start.along, end.along);
  else {
    leg(start.edge, start.along, path.firstEnd);
    let node = path.firstEnd === 0 ? start.edge.a : start.edge.b;
    for (let i = path.via.length - 1; i >= 0; i--) {
      const e = path.via[i], forward = e.a === node;
      leg(e, forward ? 0 : e.length, forward ? e.length : 0);
      node = forward ? e.b : e.a;
    }
    leg(end.edge, path.lastStart, end.along);
  }
  add(end.x, end.z);
  return Object.freeze({ points: Object.freeze(points), distanceM });
}

/** Reuse one router per graph. Searches share scratch storage, results do not. */
export class RoadRouter {
  private readonly graph: Roads;
  private readonly cells = new Map<number, Edge[]>();
  private readonly access: Uint8Array;
  private readonly offsets: Int32Array;
  private readonly arcs: Int32Array;
  private readonly neighbors: Int32Array;
  private readonly lengths: Float64Array;
  private readonly central: Uint8Array;
  private readonly cost: Float64Array;
  private readonly parent: Int32Array;
  private readonly closed: Uint8Array;
  private readonly heap: MinHeap;

  constructor(graph: Roads) {
    this.graph = graph;
    const n = graph.nodes.length / 2;
    const out: number[][] = Array.from({ length: n }, () => []);
    for (const e of graph.edges) {
      if (!drivable(e)) continue;
      out[e.a].push(e.id);
      out[e.b].push(e.id);
      // Index whole segments, including long ones crossing a cell without a vertex.
      const p = e.pts;
      for (let k = 2; k < p.length; k += 2) {
        const x0 = Math.floor(p[k - 2] / CELL), x1 = Math.floor(p[k] / CELL);
        const z0 = Math.floor(p[k - 1] / CELL), z1 = Math.floor(p[k + 1] / CELL);
        for (let i = Math.min(x0, x1); i <= Math.max(x0, x1); i++) {
          for (let j = Math.min(z0, z1); j <= Math.max(z0, z1); j++) {
            const key = cell(i, j), list = this.cells.get(key);
            if (!list) this.cells.set(key, [e]);
            else if (list.at(-1) !== e) list.push(e);
          }
        }
      }
    }
    this.cost = new Float64Array(n);
    this.parent = new Int32Array(n);
    this.closed = new Uint8Array(n);
    this.offsets = new Int32Array(n + 1);
    const arcs: number[] = [];
    for (let i = 0; i < n; i++) {
      for (const id of out[i]) arcs.push(id);
      this.offsets[i + 1] = arcs.length;
    }
    this.arcs = Int32Array.from(arcs);
    // Share one adjacency index across both modes and the reverse flood.
    this.access = new Uint8Array(arcs.length);
    this.neighbors = new Int32Array(arcs.length);
    this.lengths = new Float64Array(arcs.length);
    for (let i = 0; i < n; i++) {
      for (let j = this.offsets[i]; j < this.offsets[i + 1]; j++) {
        const e = graph.edges[arcs[j]];
        const forward = i === e.a;
        this.access[j] = (allowed(e, forward, false) ? DRIVE : 0) |
          (allowed(e, forward, true) ? WALK : 0) | (allowed(e, !forward, true) ? WALK_IN : 0);
        this.neighbors[j] = forward ? e.b : e.a;
        this.lengths[j] = e.length;
      }
    }
    this.heap = new MinHeap(arcs.length + 2);

    // Any trip starting on a road reachable from the Ángel stays within
    // this set. Exclude incoming-only feeders when snapping those trips.
    this.central = new Uint8Array(n);
    const origin = this.snap({ x: 0, z: 0 });
    if (origin) {
      const queue = [origin.edge.fwd ? origin.edge.b : origin.edge.a];
      this.central[queue[0]] = 1;
      for (const node of queue) {
        for (let i = this.offsets[node]; i < this.offsets[node + 1]; i++) {
          if (!(this.access[i] & DRIVE)) continue;
          const next = this.neighbors[i];
          if (!this.central[next]) { this.central[next] = 1; queue.push(next); }
        }
      }
    }
  }

  snap(p: Point, reachable?: Uint8Array, reverse = false, walking = false): Snap | null {
    if (!inside(p.x, p.z)) return null;
    const seen = new Set<number>();
    let best: Snap | null = null;
    // A walk to an alternate starting street is capped at 240 m. Ordinary
    // destination snaps retain the larger radius for deep park interiors.
    for (const radius of [48, 144, 240, 600]) {
      if (reverse && radius > 240) break;
      for (let i = Math.floor((p.x - radius) / CELL); i <= (p.x + radius) / CELL; i++) {
        for (let j = Math.floor((p.z - radius) / CELL); j <= (p.z + radius) / CELL; j++) {
          const list = this.cells.get(cell(i, j));
          if (!list) continue;
          for (const e of list) {
            if (seen.has(e.id)) continue;
            seen.add(e.id);
            if (reachable && !(allowed(e, true, walking) && reachable[reverse ? e.b : e.a]) &&
                !(allowed(e, false, walking) && reachable[reverse ? e.a : e.b])) continue;
            const pts = e.pts;
            let along = 0;
            for (let k = 2; k < pts.length; k += 2) {
              const ax = pts[k - 2], az = pts[k - 1], dx = pts[k] - ax, dz = pts[k + 1] - az;
              const l = Math.hypot(dx, dz);
              if (!l) continue;
              const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (l * l)));
              const x = ax + t * dx, z = az + t * dz;
              const distance = Math.hypot(x - p.x, z - p.z);
              if ((!best || distance < best.distance) && insideSegment(p.x, p.z, x, z))
                best = { x, z, edge: e, along: along + t * l, distance };
              along += l;
            }
          }
        }
      }
      if (best && best.distance <= radius) return best;
    }
    return null;
  }

  route(from: Point, to: Point, walking = true, start = this.snap(from)): RoadRoute | null {
    if (!start) return null;
    const a = start.edge;
    const end = this.snap(to, !walking && this.central[a.a] && this.central[a.b] ? this.central : undefined);
    if (!end) return null;
    // Already off the street and closer to the pin than any indexed road
    // (e.g. on the castle ramp). Start at the final approach. A single
    // projected point leaves the radar free of fictitious cross-park legs.
    if (walking && start.distance > 35 && Math.hypot(to.x - from.x, to.z - from.z) < end.distance &&
        insideSegment(from.x, from.z, to.x, to.z)) return geometry(end, end);
    const route = this.search(start, end, to, walking);
    if (route || !walking) return route;

    // A sink can be reached from the centre but cannot get back. Flood
    // backwards from legal entrances to this destination, then choose the
    // closest street from which a directed trip can actually start.
    const reachable = new Uint8Array(this.closed.length);
    const queue: number[] = [];
    const visit = (node: number) => {
      if (!reachable[node]) { reachable[node] = 1; queue.push(node); }
    };
    if (allowed(end.edge, true, true) || end.along === 0) visit(end.edge.a);
    if (allowed(end.edge, false, true) || end.along === end.edge.length) visit(end.edge.b);
    for (const node of queue) {
      for (let i = this.offsets[node]; i < this.offsets[node + 1]; i++)
        if (this.access[i] & WALK_IN) visit(this.neighbors[i]);
    }
    const other = this.snap(from, reachable, true, true);
    if (!other) return null;
    const path = this.search(other, end, to, true);
    if (!path) return null;
    const walkingStart = { from: { x: from.x, z: from.z }, to: path.points[0], distanceM: other.distance };
    return Object.freeze({ ...path, walkingStart: Object.freeze(walkingStart) });
  }

  /** Directed A* with virtual source/sink on the two snapped edges. */
  private search(start: Snap, end: Snap, to: Point, walking: boolean): RoadRoute | null {
    const a = start.edge;
    const b = end.edge;
    const delta = end.along - start.along;
    const direct = a === b && (delta === 0 || allowed(a, delta > 0, walking)) ? Math.abs(delta) : Infinity;
    // On a long, curved edge the route through the endpoints can be shorter.
    if (direct <= a.length / 2) return geometry(start, end);

    const { graph, heap, cost, closed, parent, arcs, offsets, neighbors, lengths, access } = this;
    const mode = walking ? WALK : DRIVE;
    const { nodes, edges } = graph;
    heap.size = 0; cost.fill(Infinity); closed.fill(0);
    const { x, z } = end;
    function offer(node: number, g: number, edge: number) {
      if (g >= cost[node]) return;
      cost[node] = g; parent[node] = edge;
      const dx = nodes[node * 2] - x, dz = nodes[node * 2 + 1] - z;
      heap.push(node, g + Math.sqrt(dx * dx + dz * dz));
    }
    // A zero-length partial leg at a junction needs no lane in that direction.
    if (allowed(a, false, walking) || start.along === 0) offer(a.a, start.along, -1);
    if (allowed(a, true, walking) || start.along === a.length) offer(a.b, a.length - start.along, -1);
    let best = direct, goal = -1, lastStart = 0;
    function finish(hit: Snap) {
      const { edge, along } = hit;
      if ((allowed(edge, true, walking) || along === 0) && cost[edge.a] + along < best) {
        best = cost[edge.a] + along; goal = edge.a; lastStart = 0;
      }
      if ((allowed(edge, false, walking) || along === edge.length) && cost[edge.b] + edge.length - along < best) {
        best = cost[edge.b] + edge.length - along; goal = edge.b; lastStart = edge.length;
      }
    }
    while (heap.size && heap.min < best) {
      const node = heap.pop();
      if (closed[node]) continue;
      closed[node] = 1;
      if (node === b.a || node === b.b) finish(end);
      for (let i = offsets[node]; i < offsets[node + 1]; i++) {
        if (!(access[i] & mode)) continue;
        const next = neighbors[i];
        if (!closed[next]) offer(next, cost[node] + lengths[i], arcs[i]);
      }
    }
    if (goal === -1 && direct < Infinity) return geometry(start, end);
    // Exhaustion gives exact distances to all reachable nodes. Reuse them
    // to reach the nearest accessible street without a second search.
    let target = end;
    if (goal === -1) {
      const fallback = this.snap(to, closed, false, walking);
      if (!fallback) return null;
      target = fallback;
      finish(target);
    }
    if (goal === -1) return null;
    const via: Edge[] = [];
    while (parent[goal] !== -1) {
      const e = edges[parent[goal]];
      via.push(e);
      goal = e.a === goal ? e.b : e.a;
    }
    const firstEnd = goal === a.a && cost[goal] === start.along && (allowed(a, false, walking) || !start.along) ? 0 : a.length;
    return geometry(start, target, { firstEnd, via, lastStart });
  }
}
