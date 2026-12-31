// Compact per-tile index into the very same triangles ground.ts draws.
// Query in integer pack units so a 2 cm kerb survives at a chunk seam.
import type { Chunk } from "../core/types";
import { SIZE } from "../core/region";

const CELL = 16 * 50, N = SIZE * 50 / CELL, HALF = SIZE * 25;
const INV_CELL = 1 / CELL;
const cell = (p: number) => {
  const v = p + HALF;
  if (v <= 0) return 0;
  const c = (v * INV_CELL) | 0;
  return c < N ? c : N - 1;
};

export function heightIndex(chunk: Chunk) {
  const { gi, gp, gm } = chunk.data;
  const giLen = gi.length, nTri = giLen / 3;
  const offsets = new Uint32Array(N * N + 1);
  // Pack (left, right, top, bottom) per triangle in pass 1 so pass 2 never reloads gp/gm.
  const bounds = new Uint32Array(nTri);
  for (let t = 0, ti = 0; t < giLen; t += 3, ti++) {
    const g0 = gi[t];
    const m = gm[g0];
    if (m >= 8 && m <= 14) continue;
    const a = g0 * 2, b = gi[t + 1] * 2, c = gi[t + 2] * 2;
    const ax = gp[a], bx = gp[b], cx = gp[c];
    const az = gp[a + 1], bz = gp[b + 1], cz = gp[c + 1];
    let minX = ax < bx ? ax : bx; if (cx < minX) minX = cx;
    let maxX = ax > bx ? ax : bx; if (cx > maxX) maxX = cx;
    let minZ = az < bz ? az : bz; if (cz < minZ) minZ = cz;
    let maxZ = az > bz ? az : bz; if (cz > maxZ) maxZ = cz;
    const left = cell(minX), right = cell(maxX), top = cell(minZ), bottom = cell(maxZ);
    bounds[ti] = 0x100000 | left | (right << 5) | (top << 10) | (bottom << 15);
    for (let j = top; j <= bottom; j++) {
      const row = j * N;
      for (let i = left; i <= right; i++) offsets[row + i]++;
    }
  }
  for (let i = 1; i < offsets.length; i++) offsets[i] += offsets[i - 1];
  const triangles = new Uint32Array(offsets[N * N]);
  for (let ti = 0, t = 0; ti < nTri; ti++, t += 3) {
    const b = bounds[ti];
    if (!b) continue;
    const left = b & 31, right = (b >> 5) & 31, top = (b >> 10) & 31, bottom = (b >> 15) & 31;
    for (let j = top; j <= bottom; j++) {
      const row = j * N;
      for (let i = left; i <= right; i++) triangles[--offsets[row + i]] = t;
    }
  }
  return { offsets, triangles };
}

export class GroundHeight {
  private offsets: Uint32Array;
  private triangles: Uint32Array;
  constructor(private chunk: Chunk) {
    const index = chunk.terrain?.heights ?? heightIndex(chunk);
    this.offsets = index.offsets;
    this.triangles = index.triangles;
  }

  at(x: number, z: number) {
    const { data: { gp, gi, gy } } = this.chunk;
    x = (x - this.chunk.x) * 50; z = (z - this.chunk.z) * 50;
    const k = cell(z) * N + cell(x);
    let top = -Infinity;
    const end = this.offsets[k + 1];
    for (let j = this.offsets[k]; j < end; j++) {
      const t = this.triangles[j], a = gi[t], b = gi[t + 1], c = gi[t + 2];
      // Only a level triangle is exactly bounded by its first height.
      // Slopes can extrapolate slightly at the accepted edge tolerance.
      if (top !== -Infinity) {
        const y = gy[a];
        if (y <= top && gy[b] === y && gy[c] === y) continue;
      }
      const ax = gp[a * 2], az = gp[a * 2 + 1], bx = gp[b * 2] - ax, bz = gp[b * 2 + 1] - az;
      const cx = gp[c * 2] - ax, cz = gp[c * 2 + 1] - az, det = bx * cz - bz * cx;
      if (!det) continue;
      const invDet = 1 / det;
      const u = ((x - ax) * cz - (z - az) * cx) * invDet;
      const v = (bx * (z - az) - bz * (x - ax)) * invDet;
      if (u >= -1e-8 && v >= -1e-8 && u + v <= 1.00000001) {
        const h = gy[a] + u * (gy[b] - gy[a]) + v * (gy[c] - gy[a]);
        if (h > top) top = h;
      }
    }
    return top === -Infinity ? undefined : top * .01;
  }
}

export const BIT = .5, ROAD_SIZE = SIZE / BIT;
export function roadMask(d: Chunk["data"]) {
  // Asphalt bitmap, filled from the ground triangles (zero allocations, byte-wide span fills).
  const map = new Uint8Array((ROAD_SIZE * ROAD_SIZE) >> 3);
  const gp = d.gp, gi = d.gi, gm = d.gm, giLen = gi.length;
  const maxIdx = ROAD_SIZE - 1;
  for (let t = 0; t < giLen; t += 3) {
    const a = gi[t];
    if (gm[a] !== 0) continue;
    const b = gi[t + 1], q = gi[t + 2];
    const x0 = (gp[a * 2] / 50 + 256) * 2, y0 = (gp[a * 2 + 1] / 50 + 256) * 2;
    const x1 = (gp[b * 2] / 50 + 256) * 2, y1 = (gp[b * 2 + 1] / 50 + 256) * 2;
    const x2 = (gp[q * 2] / 50 + 256) * 2, y2 = (gp[q * 2 + 1] / 50 + 256) * 2;

    let minY = y0 < y1 ? y0 : y1; if (y2 < minY) minY = y2;
    let maxY = y0 > y1 ? y0 : y1; if (y2 > maxY) maxY = y2;
    let yStart = Math.ceil(minY - 0.5); if (yStart < 0) yStart = 0;
    let yEnd = Math.floor(maxY - 0.5); if (yEnd > maxIdx) yEnd = maxIdx;
    if (yStart > yEnd) continue;

    const e0Lo = y0 < y1 ? y0 : y1, e0Hi = y0 > y1 ? y0 : y1, dy0 = y1 - y0, dx0 = x1 - x0;
    const e1Lo = y1 < y2 ? y1 : y2, e1Hi = y1 > y2 ? y1 : y2, dy1 = y2 - y1, dx1 = x2 - x1;
    const e2Lo = y2 < y0 ? y2 : y0, e2Hi = y2 > y0 ? y2 : y0, dy2 = y0 - y2, dx2 = x0 - x2;

    for (let y = yStart; y <= yEnd; y++) {
      let lo = 1e9, hi = -1e9;
      const cy = y + 0.5;
      if (dy0 !== 0 && cy >= e0Lo && cy <= e0Hi) {
        const x = x0 + ((cy - y0) / dy0) * dx0;
        if (x < lo) lo = x; if (x > hi) hi = x;
      }
      if (dy1 !== 0 && cy >= e1Lo && cy <= e1Hi) {
        const x = x1 + ((cy - y1) / dy1) * dx1;
        if (x < lo) lo = x; if (x > hi) hi = x;
      }
      if (dy2 !== 0 && cy >= e2Lo && cy <= e2Hi) {
        const x = x2 + ((cy - y2) / dy2) * dx2;
        if (x < lo) lo = x; if (x > hi) hi = x;
      }
      let xStart = Math.ceil(lo - 0.5); if (xStart < 0) xStart = 0;
      let xEnd = Math.floor(hi - 0.5); if (xEnd > maxIdx) xEnd = maxIdx;
      if (xStart > xEnd) continue;
      const rowBit = y * ROAD_SIZE;
      const sBit = rowBit + xStart, eBit = rowBit + xEnd;
      const b0 = sBit >> 3, b1 = eBit >> 3;
      if (b0 === b1) {
        map[b0] |= (0xff << (sBit & 7)) & (0xff >>> (7 - (eBit & 7)));
      } else {
        map[b0] |= (0xff << (sBit & 7)) & 0xff;
        for (let bi = b0 + 1; bi < b1; bi++) map[bi] = 0xff;
        map[b1] |= 0xff >>> (7 - (eBit & 7));
      }
    }
  }
  return map;
}
