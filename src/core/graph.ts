import { readPack } from "./pack";
import type { Edge, Graph } from "./types";

const CELL = 32;
const INV_CELL = 1 / CELL;

export interface NearestHit {
  edgeId: number;
  distance: number;
  along: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** Flat typed-array spatial index over the road graph for zero-allocation queries and WASM transfer. */
export interface FlatGraph {
  cellSize: number;
  minI: number;
  minJ: number;
  gridW: number;
  gridH: number;
  cellOff: Uint32Array;
  cellEdges: Uint32Array;
  pts: Float32Array;
  edgePtOff: Uint32Array;
  edgeSegOff: Uint32Array;
  segLen: Float64Array;
  segAlong: Float64Array;
  edgeCls: Uint8Array;
  edgeFlags: Uint8Array; // bit 0: cls < 7 (street), bit 1: cls < 4 && length > 40 (major)
  edgeHalf: Float32Array;
  edgeLen: Float32Array;
  edgeMinX: Float32Array;
  edgeMaxX: Float32Array;
  edgeMinZ: Float32Array;
  edgeMaxZ: Float32Array;
  visited: Uint32Array;
  stamp: number;
  nearestInto(x: number, z: number, reach: number, flagMask: number, out: NearestHit): boolean;
}

const flatMap = new WeakMap<Graph, FlatGraph>();
export function getFlatGraph(graph: Graph): FlatGraph | undefined {
  return flatMap.get(graph);
}

export function buildGraph(meta: any, r: Record<"node" | "a" | "b" | "cls" | "fwd" | "back" | "hw" | "lw" | "name" | "flag" | "off" | "pts", any>): Graph {
  const edgeCount = r.a.length as number;
  const pts = r.pts as Float32Array;
  const off = r.off as Uint32Array;
  const edges: Edge[] = new Array(edgeCount);
  const out: number[][] = Array.from({ length: r.node.length / 2 }, () => []);

  // Pass 1: compute edge lengths, segment lengths, AABBs, and global cell bounds.
  const edgeCls = new Uint8Array(edgeCount);
  const edgeFlags = new Uint8Array(edgeCount);
  const edgeHalf = new Float32Array(edgeCount);
  const edgeLen = new Float32Array(edgeCount);
  const edgeMinX = new Float32Array(edgeCount);
  const edgeMaxX = new Float32Array(edgeCount);
  const edgeMinZ = new Float32Array(edgeCount);
  const edgeMaxZ = new Float32Array(edgeCount);
  const edgeSegOff = new Uint32Array(edgeCount + 1);

  let totalSegs = 0;
  for (let id = 0; id < edgeCount; id++) {
    edgeSegOff[id] = totalSegs;
    const nPts = off[id + 1] - off[id];
    if (nPts > 1) totalSegs += nPts - 1;
  }
  edgeSegOff[edgeCount] = totalSegs;
  const segLen = new Float64Array(totalSegs);
  const segAlong = new Float64Array(totalSegs);

  let minI = 1e9, maxI = -1e9, minJ = 1e9, maxJ = -1e9;
  for (let id = 0; id < edgeCount; id++) {
    const p0 = off[id] * 2, p1 = off[id + 1] * 2;
    const ep = pts.subarray(p0, p1);
    let length = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    let sIdx = edgeSegOff[id];
    for (let i = p0; i < p1; i += 2) {
      const px = pts[i], pz = pts[i + 1];
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (pz < z0) z0 = pz;
      if (pz > z1) z1 = pz;
    }
    for (let i = p0; i + 3 < p1; i += 2) {
      const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1];
      const l = Math.hypot(dx, dz);
      segAlong[sIdx] = length;
      segLen[sIdx] = l;
      sIdx++;
      length += l;
    }
    if (x0 <= x1) {
      const ci0 = Math.floor(x0 * INV_CELL), ci1 = Math.floor(x1 * INV_CELL);
      const cj0 = Math.floor(z0 * INV_CELL), cj1 = Math.floor(z1 * INV_CELL);
      if (ci0 < minI) minI = ci0;
      if (ci1 > maxI) maxI = ci1;
      if (cj0 < minJ) minJ = cj0;
      if (cj1 > maxJ) maxJ = cj1;
    }
    const cls = r.cls[id], half = r.hw[id] / 20, lane = r.lw[id] / 50;
    edgeCls[id] = cls;
    edgeFlags[id] = (cls < 7 ? 1 : 0) | (cls < 4 && length > 40 ? 2 : 0);
    edgeHalf[id] = half;
    edgeLen[id] = length;
    edgeMinX[id] = x0; edgeMaxX[id] = x1; edgeMinZ[id] = z0; edgeMaxZ[id] = z1;
    edges[id] = {
      id, a: r.a[id], b: r.b[id], cls, fwd: r.fwd[id], back: r.back[id],
      half, lane, name: meta.names[r.name[id]], walk: r.flag[id], pts: ep, length,
    };
    out[r.a[id]].push(id);
    if (r.back[id]) out[r.b[id]].push(id);
  }

  if (minI > maxI) { minI = maxI = minJ = maxJ = 0; }
  const gridW = maxI - minI + 1, gridH = maxJ - minJ + 1;
  const gridCells = gridW * gridH;
  const cellOff = new Uint32Array(gridCells + 1);
  const cellStamp = new Uint32Array(gridCells);

  // Pass 2: collect unique (cell, edge) pairs using a flat stamp array (zero Set allocations).
  let refCap = edgeCount * 6;
  let refCell = new Uint32Array(refCap);
  let refEdge = new Uint32Array(refCap);
  let refCount = 0;
  let cStamp = 0;

  for (let id = 0; id < edgeCount; id++) {
    const p0 = off[id] * 2, p1 = off[id + 1] * 2;
    let sIdx = edgeSegOff[id];
    cStamp++;
    for (let i = p0; i + 3 < p1; i += 2) {
      const ax = pts[i], az = pts[i + 1], dx = pts[i + 2] - ax, dz = pts[i + 3] - az;
      const l = segLen[sIdx++];
      const n = Math.ceil(l / 12);
      if (n <= 0) continue;
      const invN = 1 / n;
      for (let s = 0; s <= n; s++) {
        const ci = Math.floor((ax + dx * s * invN) * INV_CELL) - minI;
        const cj = Math.floor((az + dz * s * invN) * INV_CELL) - minJ;
        if (ci < 0 || ci >= gridW || cj < 0 || cj >= gridH) continue;
        const cellIdx = ci * gridH + cj;
        if (cellStamp[cellIdx] !== cStamp) {
          cellStamp[cellIdx] = cStamp;
          cellOff[cellIdx + 1]++;
          if (refCount === refCap) {
            refCap = refCap * 2;
            const nc = new Uint32Array(refCap); nc.set(refCell); refCell = nc;
            const ne = new Uint32Array(refCap); ne.set(refEdge); refEdge = ne;
          }
          refCell[refCount] = cellIdx;
          refEdge[refCount] = id;
          refCount++;
        }
      }
    }
  }

  for (let c = 1; c <= gridCells; c++) cellOff[c] += cellOff[c - 1];
  const cellEdges = new Uint32Array(refCount);
  const cursor = cellOff.slice(0, gridCells);
  for (let k = 0; k < refCount; k++) {
    const c = refCell[k];
    cellEdges[cursor[c]++] = refEdge[k];
  }

  const visited = new Uint32Array(edgeCount);
  const flat: FlatGraph = {
    cellSize: CELL, minI, minJ, gridW, gridH, cellOff, cellEdges,
    pts, edgePtOff: off, edgeSegOff, segLen, segAlong,
    edgeCls, edgeFlags, edgeHalf, edgeLen, edgeMinX, edgeMaxX, edgeMinZ, edgeMaxZ,
    visited, stamp: 0,
    nearestInto(x, z, reach, flagMask, hit) {
      let i0 = Math.floor((x - reach) * INV_CELL) - minI;
      let i1 = Math.floor((x + reach) * INV_CELL) - minI;
      let j0 = Math.floor((z - reach) * INV_CELL) - minJ;
      let j1 = Math.floor((z + reach) * INV_CELL) - minJ;
      if (i1 < 0 || i0 >= gridW || j1 < 0 || j0 >= gridH) return false;
      if (i0 < 0) i0 = 0;
      if (i1 >= gridW) i1 = gridW - 1;
      if (j0 < 0) j0 = 0;
      if (j1 >= gridH) j1 = gridH - 1;

      let stamp = ++flat.stamp;
      if (stamp === 0xffffffff) { visited.fill(0); stamp = flat.stamp = 1; }

      let d2 = reach * reach;
      let maxD = reach;
      let bestId = -1, bestAlong = 0, bestX = 0, bestZ = 0, bestDx = 0, bestDz = 0;

      for (let i = i0; i <= i1; i++) {
        const colBase = i * gridH;
        for (let j = j0; j <= j1; j++) {
          const cellIdx = colBase + j;
          const end = cellOff[cellIdx + 1];
          for (let p = cellOff[cellIdx]; p < end; p++) {
            const id = cellEdges[p];
            if (visited[id] === stamp) continue;
            visited[id] = stamp;
            if (flagMask && (edgeFlags[id] & flagMask) !== flagMask) continue;
            if (x < edgeMinX[id] - maxD || x > edgeMaxX[id] + maxD || z < edgeMinZ[id] - maxD || z > edgeMaxZ[id] + maxD) continue;
            const pt0 = off[id] * 2, pt1 = off[id + 1] * 2;
            let sIdx = edgeSegOff[id];
            for (let k = pt0; k + 3 < pt1; k += 2, sIdx++) {
              const ax = pts[k], az = pts[k + 1], dx = pts[k + 2] - ax, dz = pts[k + 3] - az;
              const l = segLen[sIdx] || 1e-6;
              let t = ((x - ax) * dx + (z - az) * dz) / (l * l);
              if (t < 0) t = 0; else if (t > 1) t = 1;
              const px = ax + dx * t, pz = az + dz * t;
              const qx = x - px, qz = z - pz;
              const q = qx * qx + qz * qz;
              if (q < d2) {
                d2 = q;
                maxD = Math.sqrt(q);
                bestId = id;
                bestAlong = segAlong[sIdx] + l * t;
                bestX = px; bestZ = pz;
                bestDx = dx / l; bestDz = dz / l;
              }
            }
          }
        }
      }
      if (bestId < 0) return false;
      hit.edgeId = bestId;
      hit.distance = maxD;
      hit.along = bestAlong;
      hit.x = bestX; hit.z = bestZ;
      hit.dx = bestDx; hit.dz = bestDz;
      return true;
    },
  };

  const graph: Graph = {
    nodes: r.node, edges, out, metrobus: meta.metrobus,
    around(x, z, reach) {
      let i0 = Math.floor((x - reach) * INV_CELL) - minI;
      let i1 = Math.floor((x + reach) * INV_CELL) - minI;
      let j0 = Math.floor((z - reach) * INV_CELL) - minJ;
      let j1 = Math.floor((z + reach) * INV_CELL) - minJ;
      if (i1 < 0 || i0 >= gridW || j1 < 0 || j0 >= gridH) return [];
      if (i0 < 0) i0 = 0; if (i1 >= gridW) i1 = gridW - 1;
      if (j0 < 0) j0 = 0; if (j1 >= gridH) j1 = gridH - 1;
      let stamp = ++flat.stamp;
      if (stamp === 0xffffffff) { visited.fill(0); stamp = flat.stamp = 1; }
      const res: Edge[] = [];
      for (let i = i0; i <= i1; i++) {
        const colBase = i * gridH;
        for (let j = j0; j <= j1; j++) {
          const cellIdx = colBase + j;
          const end = cellOff[cellIdx + 1];
          for (let p = cellOff[cellIdx]; p < end; p++) {
            const id = cellEdges[p];
            if (visited[id] !== stamp) { visited[id] = stamp; res.push(edges[id]); }
          }
        }
      }
      return res;
    },
    nearest(x, z, reach = 40, accept) {
      let i0 = Math.floor((x - reach) * INV_CELL) - minI;
      let i1 = Math.floor((x + reach) * INV_CELL) - minI;
      let j0 = Math.floor((z - reach) * INV_CELL) - minJ;
      let j1 = Math.floor((z + reach) * INV_CELL) - minJ;
      if (i1 < 0 || i0 >= gridW || j1 < 0 || j0 >= gridH) return null;
      if (i0 < 0) i0 = 0; if (i1 >= gridW) i1 = gridW - 1;
      if (j0 < 0) j0 = 0; if (j1 >= gridH) j1 = gridH - 1;
      let stamp = ++flat.stamp;
      if (stamp === 0xffffffff) { visited.fill(0); stamp = flat.stamp = 1; }
      let d2 = reach * reach, maxD = reach;
      let bestId = -1, bestAlong = 0, bestX = 0, bestZ = 0, bestDx = 0, bestDz = 0;
      for (let i = i0; i <= i1; i++) {
        const colBase = i * gridH;
        for (let j = j0; j <= j1; j++) {
          const cellIdx = colBase + j;
          const end = cellOff[cellIdx + 1];
          for (let p = cellOff[cellIdx]; p < end; p++) {
            const id = cellEdges[p];
            if (visited[id] === stamp) continue;
            visited[id] = stamp;
            if (x < edgeMinX[id] - maxD || x > edgeMaxX[id] + maxD || z < edgeMinZ[id] - maxD || z > edgeMaxZ[id] + maxD) continue;
            const e = edges[id];
            if (accept && !accept(e)) continue;
            const pt0 = off[id] * 2, pt1 = off[id + 1] * 2;
            let sIdx = edgeSegOff[id];
            for (let k = pt0; k + 3 < pt1; k += 2, sIdx++) {
              const ax = pts[k], az = pts[k + 1], dx = pts[k + 2] - ax, dz = pts[k + 3] - az;
              const l = segLen[sIdx] || 1e-6;
              let t = ((x - ax) * dx + (z - az) * dz) / (l * l);
              if (t < 0) t = 0; else if (t > 1) t = 1;
              const px = ax + dx * t, pz = az + dz * t;
              const qx = x - px, qz = z - pz;
              const q = qx * qx + qz * qz;
              if (q < d2) {
                d2 = q; maxD = Math.sqrt(q); bestId = id;
                bestAlong = segAlong[sIdx] + l * t;
                bestX = px; bestZ = pz; bestDx = dx / l; bestDz = dz / l;
              }
            }
          }
        }
      }
      return bestId < 0 ? null : { edge: edges[bestId], distance: maxD, along: bestAlong, x: bestX, z: bestZ, dx: bestDx, dz: bestDz };
    },
    at(e, s, o) {
      const p = e.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz) || 1e-6;
        if (s <= l || i + 5 >= p.length) { o.dx = dx / l; o.dz = dz / l; o.x = p[i] + o.dx * s; o.z = p[i + 1] + o.dz * s; return; }
        s -= l;
      }
    },
  };
  flatMap.set(graph, flat);
  return graph;
}

// As the car clears a divided crossing, the perpendicular carriageway can
// briefly be nearer than the street we're actually following.
export function streetAt(graph: Graph, x: number, z: number, previous: string, heading?: number): string {
  const near = graph.nearest(x, z, 60, e => !!e.name);
  if (!near) return "";
  if (heading !== undefined && previous && near.edge.name !== previous) {
    const dx = Math.sin(heading), dz = Math.cos(heading);
    if (Math.abs(near.dx * dx + near.dz * dz) < .66) {
      const along = graph.nearest(x, z, 16, e => e.name === previous);
      if (along && along.distance <= along.edge.half + 1.6 && Math.abs(along.dx * dx + along.dz * dz) > .78) return previous;
    }
  }
  return near.edge.name;
}

export async function loadGraph(): Promise<Graph> {
  const { meta, arrays: r } = await readPack<Record<"node" | "a" | "b" | "cls" | "fwd" | "back" | "hw" | "lw" | "name" | "flag" | "off" | "pts", any>>("world/graph.bin");
  return buildGraph(meta, r);
}
