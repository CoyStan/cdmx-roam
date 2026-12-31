// Pure geometry preparation, shared with the single-threaded fallback.
import { getFlatGraph, type NearestHit } from "../core/graph";
import { GROUND, type Chunk, type Edge, type Graph } from "../core/types";
import { COVER } from "./ground-shader";
import { crossingPaint } from "./roma-crossings";

const ZOCALO = 0.132;
const HALF_PI = Math.PI / 2;

export function laneIndex(graph: Graph) {
  // Lanes belong to the chunk that holds their middle.
  const lanes = new Map<string, Edge[]>(), o = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const e of graph.edges) {
    if (e.cls > 6 || e.length < 12 || e.fwd + e.back < 1) continue;
    graph.at(e, e.length / 2, o);
    const k = Math.floor(o.x / 512) + "," + Math.floor(o.z / 512);
    let list = lanes.get(k);
    if (!list) lanes.set(k, (list = []));
    list.push(e);
  }
  return lanes;
}

const hitScratch: NearestHit = { edgeId: -1, distance: 0, along: 0, x: 0, z: 0, dx: 0, dz: 0 };

/** Chunk arrays to the vertex format of the shader, with street coordinates on the sidewalks and worn lanes added. */
export function groundMesh(c: Chunk, graph: Graph, lanes: Edge[]) {
  const d = c.data, gp = d.gp, gy = d.gy, gm = d.gm, gu = d.gu, gv = d.gv, gn = d.gn, gi = d.gi;
  const n = gm.length, giLen = gi.length;
  const flatGraph = getFlatGraph(graph);
  const cx = c.x, cz = c.z;

  // Pre-count buckets and wear indices so we write directly into one final Uint32Array.
  let nFlat = 0, nKerb = 0, nPaint = 0;
  for (let t = 0; t < giLen; t += 3) {
    const m = gm[gi[t]];
    if (m >= GROUND.WHITE && m <= COVER.STOPLINE) nPaint += 3;
    else if (m === GROUND.KERB || m === GROUND.KERBSIDE) nKerb += 3;
    else nFlat += 3;
  }
  let nWear = 0, wearVerts = 0;
  for (let li = 0; li < lanes.length; li++) {
    const m = lanes[li].pts.length >> 1;
    wearVerts += m * 2;
    if (m > 1) nWear += (m - 1) * 6;
  }

  let cap = n + wearVerts + (giLen >> 2) + 1024;
  let pos = new Int16Array(cap * 4), uvw = new Int16Array(cap * 4), aux = new Uint8Array(cap * 4);
  let count = n;
  const grow = (k: number) => {
    cap = Math.ceil(cap * 1.4) + k;
    const p = new Int16Array(cap * 4), u = new Int16Array(cap * 4), a = new Uint8Array(cap * 4);
    p.set(pos); u.set(uvw); a.set(aux);
    pos = p; uvw = u; aux = a;
  };

  for (let i = 0; i < n; i++) {
    const q = i * 4, m = gm[i], i2 = i * 2;
    pos[q] = gp[i2]; pos[q + 1] = gy[i] * 2; pos[q + 2] = gp[i2 + 1];
    aux[q] = m;
    if (m === GROUND.KERBSIDE) { aux[q + 1] = 128 + gn[i2]; aux[q + 2] = 128 + gn[i2 + 1]; }
    else aux[q + 2] = gv[i];
    const uVal = gu[i];
    uvw[q] = uVal < 32767 ? uVal : 32767;
    if (m === COVER.SPORTS) uvw[q + 1] = Math.round(gv[i] * 50 / 255);
  }

  // Baked paint strips store one complete side (v = 0), then the opposite side.
  for (let i = 0; i < n; i++) {
    const m = gm[i];
    if ((m === GROUND.YELLOW || m === GROUND.ZEBRA) && gv[i] === 0) {
      let k = i;
      while (k < n && gm[k] === m && gv[k] === 0) k++;
      const len = k - i;
      const dx = gp[k * 2] - gp[i * 2], dz = gp[k * 2 + 1] - gp[i * 2 + 1];
      const lim = k + len < n ? k + len : n;
      if (m === GROUND.ZEBRA) {
        // The opaque strip includes the asphalt between bars. Lift it above
        // coplanar lane paint even when the strips belong to different chunks.
        // Use separate 5 mm steps for the two crossing directions at junctions.
        const lift = Math.abs(dx) < Math.abs(dz) ? 2 : 1;
        for (let q = i; q < lim; q++) pos[q * 4 + 1] += lift;
      } else {
        // Thin yellow lines are solid, wide ones are double.
        const thin = dx * dx + dz * dz < 196 ? 1 : 0;
        for (let q = i; q < lim; q++) aux[q * 4 + 1] = thin;
      }
      i = k + len - 1;
    }
  }

  const crossings = crossingPaint(c, graph);
  const index = new Uint32Array(nFlat + nKerb + nWear + nPaint + 6 * crossings.length);
  let flatOff = 0, kerbOff = nFlat, wearOff = nFlat + nKerb, paintOff = nFlat + nKerb + nWear;

  // Per-vertex zero-string split tracking: most sidewalk/plaza vertices only ever see 1 key.
  const vState = new Uint8Array(n); // 0 = unused, 1 = 1 key (vKey0), 2 = overflow chain at extraHead[v]
  const vKey0 = new Uint32Array(n);
  const extraHead = new Int32Array(n);
  let extraCap = Math.max(1024, n >> 2);
  let extraKey = new Uint32Array(extraCap);
  let extraVal = new Uint32Array(extraCap);
  let extraNext = new Int32Array(extraCap);
  let extraCount = 0;

  const streetFilter = (e: Edge) => e.cls < 7;
  const majorFilter = (e: Edge) => e.cls < 4 && e.length > 40;

  for (let t = 0; t < giLen; t += 3) {
    const v0 = gi[t], v1 = gi[t + 1], v2 = gi[t + 2];
    const m = gm[v0];
    if (m >= GROUND.WHITE && m <= COVER.STOPLINE) {
      index[paintOff++] = v0; index[paintOff++] = v1; index[paintOff++] = v2;
      continue;
    }
    if (m === GROUND.KERB || m === GROUND.KERBSIDE) {
      index[kerbOff++] = v0; index[kerbOff++] = v1; index[kerbOff++] = v2;
      continue;
    }
    if (m !== GROUND.SIDEWALK && m !== GROUND.PLAZA) {
      index[flatOff++] = v0; index[flatOff++] = v1; index[flatOff++] = v2;
      continue;
    }

    const mx = (gp[v0 * 2] + gp[v1 * 2] + gp[v2 * 2]) / 150;
    const mz = (gp[v0 * 2 + 1] + gp[v1 * 2 + 1] + gp[v2 * 2 + 1]) / 150;
    const wx = cx + mx, wz = cz + mz;
    const plaza = m === GROUND.PLAZA;

    let hasS = false;
    let sEdgeId = 0, sDx = 1, sDz = 0, sX = 0, sZ = 0, sAlong = 0, sHalf = 0;
    if (flatGraph) {
      if (plaza) {
        hasS = flatGraph.nearestInto(wx, wz, 130, 3, hitScratch) || flatGraph.nearestInto(wx, wz, 90, 1, hitScratch);
      } else {
        hasS = flatGraph.nearestInto(wx, wz, 26, 1, hitScratch);
      }
      if (hasS) {
        sEdgeId = hitScratch.edgeId;
        sDx = hitScratch.dx; sDz = hitScratch.dz;
        sX = hitScratch.x; sZ = hitScratch.z;
        sAlong = hitScratch.along;
        sHalf = flatGraph.edgeHalf[sEdgeId];
      }
    } else {
      const s = plaza
        ? graph.nearest(wx, wz, 130, majorFilter) ?? graph.nearest(wx, wz, 90, streetFilter)
        : graph.nearest(wx, wz, 26, streetFilter);
      if (s) {
        hasS = true; sEdgeId = s.edge.id; sDx = s.dx; sDz = s.dz;
        sX = s.x; sZ = s.z; sAlong = s.along; sHalf = s.edge.half;
      }
    }

    let k32 = 0, ux = 1, uz = 0, ox = 0, oz = 0, along = 0, half = 0, side = 1;
    if (hasS && !plaza) {
      ux = sDx; uz = sDz; ox = sX - cx; oz = sZ - cz; along = sAlong; half = sHalf;
      side = (mx - ox) * -uz + (mz - oz) * ux < 0 ? -1 : 1;
      const ang = Math.round(Math.atan2(uz, ux) * 200) + 640;
      k32 = 256 + ((sEdgeId << 12) | (ang << 1) | (side > 0 ? 1 : 0));
    } else if (hasS) {
      const zdx = wx - 3627, zdz = wz + 626;
      const a = zdx * zdx + zdz * zdz < 28900
        ? ZOCALO
        : Math.round((((Math.atan2(sDz, sDx) % HALF_PI) + HALF_PI) % HALF_PI) / 0.105) * 0.105;
      ux = Math.cos(a); uz = Math.sin(a);
      along = (cx * ux + cz * uz) % 240;
      half = (cx * uz - cz * ux) % 240;
      k32 = 1 + Math.round(a * 100);
    }

    const uvw3 = hasS ? 1 : 0;
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? v0 : k === 1 ? v1 : v2;
      const st = vState[v];
      let w: number;
      if (st === 0) {
        vState[v] = 1;
        vKey0[v] = k32;
        w = v;
        const x = gp[v * 2] / 50 - ox, z = gp[v * 2 + 1] / 50 - oz, q = w * 4;
        const U = (along + x * ux + z * uz) * 50;
        const V = (side * (-x * uz + z * ux) - half) * 50;
        uvw[q] = U < -32767 ? -32767 : U > 32767 ? 32767 : U;
        uvw[q + 1] = V < -32767 ? -32767 : V > 32767 ? 32767 : V;
        uvw[q + 3] = uvw3;
      } else if (vKey0[v] === k32) {
        w = v;
      } else {
        w = -1;
        if (st === 2) {
          for (let cur = extraHead[v]; cur >= 0; cur = extraNext[cur]) {
            if (extraKey[cur] === k32) { w = extraVal[cur]; break; }
          }
        }
        if (w < 0) {
          if (count + 1 > cap) grow(1);
          w = count++;
          const v4 = v * 4, w4 = w * 4;
          pos[w4] = pos[v4]; pos[w4 + 1] = pos[v4 + 1]; pos[w4 + 2] = pos[v4 + 2]; pos[w4 + 3] = pos[v4 + 3];
          aux[w4] = aux[v4]; aux[w4 + 1] = aux[v4 + 1]; aux[w4 + 2] = aux[v4 + 2]; aux[w4 + 3] = aux[v4 + 3];
          const x = gp[v * 2] / 50 - ox, z = gp[v * 2 + 1] / 50 - oz;
          const U = (along + x * ux + z * uz) * 50;
          const V = (side * (-x * uz + z * ux) - half) * 50;
          uvw[w4] = U < -32767 ? -32767 : U > 32767 ? 32767 : U;
          uvw[w4 + 1] = V < -32767 ? -32767 : V > 32767 ? 32767 : V;
          uvw[w4 + 3] = uvw3;
          if (extraCount === extraCap) {
            extraCap *= 2;
            const nk = new Uint32Array(extraCap); nk.set(extraKey); extraKey = nk;
            const nv = new Uint32Array(extraCap); nv.set(extraVal); extraVal = nv;
            const nn = new Int32Array(extraCap); nn.set(extraNext); extraNext = nn;
          }
          const idx = extraCount++;
          extraKey[idx] = k32;
          extraVal[idx] = w;
          extraNext[idx] = st === 2 ? extraHead[v] : -1;
          extraHead[v] = idx;
          vState[v] = 2;
        }
      }
      index[flatOff++] = w;
    }
  }

  // Worn lanes from the road graph.
  for (let li = 0; li < lanes.length; li++) {
    const e = lanes[li], p = e.pts, m = p.length >> 1;
    const lift = 1 + (e.id % 3), total = e.length, seed = (e.id * 7919) % 16;
    const tope = e.cls === 4 && total > 70 && seed % 4 === 1 ? 8 : 0;
    const uvw3 = e.cls + tope;
    const aux1 = Math.min(255, e.lane * 50);
    const aux2 = Math.min(15, e.fwd + e.back) + 16 * seed;
    const aux3 = Math.min(255, e.half * 10);
    const halfOff = e.half - 0.04;
    let u = 0;
    if (count + m * 2 > cap) grow(m * 2);
    for (let i = 0; i < m; i++) {
      const a = i > 0 ? i - 1 : 0, b = i + 1 < m ? i + 1 : m - 1;
      const px = p[i * 2], pz = p[i * 2 + 1];
      let ax = px - p[a * 2], az = pz - p[a * 2 + 1];
      let bx = p[b * 2] - px, bz = p[b * 2 + 1] - pz;
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la < 1e-3) { const ilb = lb || 1; ax = bx / ilb; az = bz / ilb; } else { ax /= la; az /= la; }
      if (lb < 1e-3) { bx = ax; bz = az; } else { bx /= lb; bz /= lb; }
      const tx = (ax + bx) * 0.5, tz = (az + bz) * 0.5;
      const tl = Math.max(0.5, tx * tx + tz * tz);
      const nx = -tz / tl, nz = tx / tl;
      u += la;
      const u50 = u * 50 < 32767 ? u * 50 : 32767;
      const rem50 = (total - u) * 50 < 32767 ? (total - u) * 50 : 32767;

      // s = -1
      let w = -halfOff, q = count * 4;
      let gx = (px + nx * w - cx) * 50, gz = (pz + nz * w - cz) * 50;
      pos[q] = gx < -32767 ? -32767 : gx > 32767 ? 32767 : gx;
      pos[q + 1] = lift;
      pos[q + 2] = gz < -32767 ? -32767 : gz > 32767 ? 32767 : gz;
      uvw[q] = u50; uvw[q + 1] = w * 50; uvw[q + 2] = rem50; uvw[q + 3] = uvw3;
      aux[q] = COVER.LANE; aux[q + 1] = aux1; aux[q + 2] = aux2; aux[q + 3] = aux3;
      count++;

      // s = +1
      w = halfOff; q = count * 4;
      gx = (px + nx * w - cx) * 50; gz = (pz + nz * w - cz) * 50;
      pos[q] = gx < -32767 ? -32767 : gx > 32767 ? 32767 : gx;
      pos[q + 1] = lift;
      pos[q + 2] = gz < -32767 ? -32767 : gz > 32767 ? 32767 : gz;
      uvw[q] = u50; uvw[q + 1] = w * 50; uvw[q + 2] = rem50; uvw[q + 3] = uvw3;
      aux[q] = COVER.LANE; aux[q + 1] = aux1; aux[q + 2] = aux2; aux[q + 3] = aux3;
      count++;

      if (i) {
        const k = count - 4;
        index[wearOff++] = k; index[wearOff++] = k + 2; index[wearOff++] = k + 1;
        index[wearOff++] = k + 1; index[wearOff++] = k + 2; index[wearOff++] = k + 3;
      }
    }
  }

  if (count + 4 * crossings.length > cap) grow(4 * crossings.length);
  for (const band of crossings) {
    const base = count;
    for (let i = 0; i < 4; i++) {
      const q = count++ * 4;
      const f = ((i >> 1) - .5) * band.depth, r = (i & 1) ? band.half : -band.half;
      pos[q] = Math.round((band.x - band.dz*r + band.dx*f - cx)*50);
      pos[q+1] = Math.abs(band.dx) > Math.abs(band.dz) ? 5 : 6;
      pos[q+2] = Math.round((band.z + band.dx*r + band.dz*f - cz)*50);
      uvw[q] = Math.round((r + .5) * 50);
      aux[q] = band.surface;
    }
    index[paintOff++] = base; index[paintOff++] = base + 1; index[paintOff++] = base + 2;
    index[paintOff++] = base + 2; index[paintOff++] = base + 1; index[paintOff++] = base + 3;
  }
  return {
    pos: pos.slice(0, count * 4),
    uvw: uvw.slice(0, count * 4),
    aux: aux.slice(0, count * 4),
    index,
    parts: [nFlat, nFlat + nKerb, index.length],
  };
}
