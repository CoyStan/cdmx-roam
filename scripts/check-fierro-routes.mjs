// Checks the Fierro viejo route of 30 different days (or --days N from --from YYYY-MM-DD):
// every one of the 72 things must be a baked sidewalk spot, outside every building footprint,
// beside a street a car may use, reachable by road from the start respecting one-way streets,
// and with a way back out. Exits with 1 if a single thing fails.
//   node scripts/check-fierro-routes.mjs [--days 30] [--from 2026-12-26]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { buildRoute, mexicoDate, validRoute } from "../src/v2/fierro/shared/route.mjs";
import { ACTIVE, KINDS, PICK_RADIUS, ROUTE_ITEMS } from "../src/v2/fierro/shared/rules.mjs";
import { inBuilding } from "../src/v2/fierro/shared/validate.mjs";

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf("--" + k); return i < 0 ? d : a[i + 1]; };
const days = +opt("days", 30), from = Date.parse(opt("from", mexicoDate()) + "T12:00:00Z");
function readPack(file) {
  const raw = gunzipSync(readFileSync(file)), n = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + n).toString("utf8")), arrays = {};
  const types = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array };
  for (const [key, [type, at, count]] of Object.entries(head.arrays)) { const T = types[type], b = raw.subarray(4 + n + at, 4 + n + at + count * T.BYTES_PER_ELEMENT); arrays[key] = new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
  return { meta: head.meta, arrays };
}
const sp = readPack("public/fierro-viejo/puntos-v1.bin"), spots = { p: sp.arrays.p, h: sp.arrays.h }, edgeOf = sp.arrays.e;
const gp = readPack("server/fierro-viejo/data/edificios-v1.bin"), grid = { ...gp.meta, bits: gp.arrays.bits };
const g = readPack("public/world/graph.bin"), r = g.arrays, E = r.a.length, N = r.node.length / 2;
const index = new Map(); for (let i = 0; i < spots.h.length; i++) index.set(spots.p[i * 2] + "," + spots.p[i * 2 + 1], i);
const edges = [];
for (let id = 0; id < E; id++) {
  const pts = r.pts.subarray(r.off[id] * 2, r.off[id + 1] * 2); let length = 0;
  for (let i = 2; i < pts.length; i += 2) length += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
  edges.push({ id, a: r.a[id], b: r.b[id], cls: r.cls[id], fwd: r.fwd[id], back: r.back[id], half: r.hw[id] / 20, pts, length });
}
// Directed street graph for cars: classes 0..5, one-way streets respected.
const OUT = Array.from({ length: N }, () => []), into = Array.from({ length: N }, () => []), out = OUT;
for (const e of edges) if (e.cls <= 5) { out[e.a].push([e.b, e.length]); into[e.b].push(e.a); if (e.back) { out[e.b].push([e.a, e.length]); into[e.a].push(e.b); } }
function toEdge(e, x, z) { let best = Infinity; for (let i = 0; i + 2 < e.pts.length; i += 2) { const ax = e.pts[i], az = e.pts[i + 1], dx = e.pts[i + 2] - ax, dz = e.pts[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; }
const both = Array.from({ length: N }, () => []); for (const e of edges) if (e.cls <= 5) { both[e.a].push([e.b, e.length]); both[e.b].push([e.a, e.length]); }
function dijkstra(seeds, out = OUT) {
  const dist = new Float64Array(N).fill(Infinity), heap = [];
  const push = (d, n) => { heap.push([d, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, q = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (q < heap.length && heap[q][0] < heap[m][0]) m = q; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  for (const [n, d] of seeds) if (d < dist[n]) { dist[n] = d; push(d, n); }
  while (heap.length) { const [d, n] = pop(); if (d > dist[n]) continue; for (const [m, l] of out[n]) if (d + l < dist[m]) { dist[m] = d + l; push(d + l, m); } }
  return dist;
}
function canReach(targets) { // Nodes from which one of the targets can be reached.
  const seen = new Uint8Array(N), stack = [...targets]; for (const t of targets) seen[t] = 1;
  while (stack.length) { const v = stack.pop(); for (const u of into[v]) if (!seen[u]) { seen[u] = 1; stack.push(u); } }
  return seen;
}

let bad = 0, things = 0, fromCentre = 0; const report = [], pace = a.includes("--pace"), paceItems = [], pacePoints = [];
for (let d = 0; d < days; d++) {
  const day = new Date(from + d * 86400e3).toISOString().slice(0, 10), route = buildRoute(spots, day), problems = [];
  if (!validRoute(route) || route.items.length !== ROUTE_ITEMS) problems.push("route shape");
  // The start is in a lane of the street of the first spot.
  const sx = route.start.x / 2, sz = route.start.z / 2;
  let startEdge = null, startGap = Infinity;
  for (const e of edges) if (e.cls <= 5) { const q = toEdge(e, sx, sz); if (q < startGap) { startGap = q; startEdge = e; } }
  if (startGap > startEdge.half) problems.push(`start is ${startGap.toFixed(1)} m from the street`);
  if (inBuilding(grid, sx, sz)) problems.push("start inside a building");
  const seeds = []; if (startEdge.fwd) seeds.push([startEdge.b, 0]); if (startEdge.back) seeds.push([startEdge.a, 0]);
  const dist = dijkstra(seeds), back = canReach([startEdge.a, startEdge.b]), roads = [], keys = new Set();
  for (const [k, it] of route.items.entries()) {
    things++;
    const x = it.x / 2, z = it.z / 2, i = index.get(it.x + "," + it.z), where = `thing ${k} at ${x},${z}`;
    if (i === undefined) { problems.push(where + ": not a baked sidewalk spot"); continue; }
    if (keys.has(i)) problems.push(where + ": used twice"); keys.add(i);
    const e = edges[edgeOf[i]];
    if (e.cls > 5) problems.push(where + ": its street is not for cars");
    for (const [u, v] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) if (inBuilding(grid, x + u, z + v)) { problems.push(where + ": touches a building footprint"); break; }
    const gap = toEdge(e, x, z);
    if (gap > e.half + 2 || gap < e.half) problems.push(where + `: ${gap.toFixed(1)} m from the centre of a street ${e.half.toFixed(1)} m wide to each side`);
    // A truck in the lane beside the kerb is 1.6 m inside the asphalt.
    if (gap - (e.half - 1.6) > PICK_RADIUS - 2) problems.push(where + ": too far from the nearest lane");
    if (gap <= PICK_RADIUS - 1) fromCentre++;
    // Arrive along the street in a sense it allows, and be able to drive on afterwards.
    const arrive = Math.min(e.fwd ? dist[e.a] : Infinity, e.back ? dist[e.b] : Infinity, e === startEdge ? 0 : Infinity);
    const leave = (e.fwd && back[e.b]) || (e.back && back[e.a]);
    if (!Number.isFinite(arrive)) problems.push(where + ": no road from the start");
    else roads.push(arrive);
    if (!leave) problems.push(where + ": no road back");
  }
  // How a steady driver would do: always the nearest of the six by road, 34 km/h on average, three seconds a stop.
  let clock = 0, got = 0, points = 0, chain = -1, lastAt = -1e9, here = startEdge; const live = route.items.slice(0, ACTIVE).map((it, k) => k); let next = ACTIVE;
  while (pace && live.length) {
    // A player in a hurry does not mind a one-way street: distances here ignore the sense.
    const dd = dijkstra([[here.b, here.length / 2], [here.a, here.length / 2]], both); let pick = -1, road = Infinity;
    for (const k of live) { const it = route.items[k], e = edges[edgeOf[index.get(it.x + "," + it.z)]], v = e === here ? 25 : Math.min(dd[e.a], dd[e.b]) + e.length / 2; if (v < road) { road = v; pick = k; } }
    clock += road / 9.5 + 3; if (clock > 300 || pick < 0) break;
    chain = clock - lastAt <= 20 ? chain + 1 : 0; lastAt = clock; got++; points += Math.round(KINDS[route.items[pick].k].points * Math.min(3, 1 + chain * .5));
    here = edges[edgeOf[index.get(route.items[pick].x + "," + route.items[pick].z)]]; live.splice(live.indexOf(pick), 1); if (next < ROUTE_ITEMS) live.push(next++);
  }
  paceItems.push(got); pacePoints.push(points);
  const first = roads.slice(0, ACTIVE).map((v) => Math.round(v)), sorted = roads.slice().sort((p, q) => p - q);
  report.push(`${day}  start ${sx.toFixed(0)},${sz.toFixed(0)}  ${ROUTE_ITEMS - new Set(problems.map((p) => p.split(":")[0])).size}/${ROUTE_ITEMS} reachable  first six by road ${first.join(" ")} m  farthest ${Math.round(sorted.at(-1) ?? 0)} m${pace ? `  steady driver: ${got} things, ${points} points` : ""}${problems.length ? "\n    " + problems.slice(0, 6).join("\n    ") : ""}`);
  bad += problems.length;
}
console.log(report.join("\n"));
console.log(`${days} days, ${things} things, ${bad} problems. ${(fromCentre / things * 100).toFixed(0)}% can even be picked up from the middle of their street.`);
if (pace) { const mid = (l) => l.slice().sort((p, q) => p - q)[l.length >> 1]; console.log(`steady driver: ${Math.min(...paceItems)}-${Math.max(...paceItems)} things (median ${mid(paceItems)}), ${Math.min(...pacePoints)}-${Math.max(...pacePoints)} points (median ${mid(pacePoints)})`); }
process.exit(bad ? 1 : 0);
