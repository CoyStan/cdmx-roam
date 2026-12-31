// Can a player on foot always get back to a street?
//
//   node --max-old-space-size=8000 scripts/check-traps.mjs [--sites id,id] [--json out.json] [--streets] [--verbose]
//
// Every landmark is flooded on a 0.4 m grid with the game's own collider and
// the walker's own steps, jumps and falls, in each collision skin it can show
// while it streams (see headless-world.mjs). A place is a trap when a player
// can get there (from a street, from a fast travel arrival, or because the
// skin changed under their feet) and no walk, jump or fall leads back to a
// street. `--streets` also walks a sample of every street in the graph.
// Exit code 1 when a trap is found.
import { writeFileSync } from "node:fs";
import { loadCity, SKINS } from "./headless-world.mjs";

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i < 0 ? d : argv[i + 1]; };
const flag = (k) => argv.includes("--" + k);
const only = opt("sites", "").split(",").filter(Boolean), verbose = flag("verbose");
const t0 = Date.now(), log = (...m) => console.error(((Date.now() - t0) / 1000).toFixed(1).padStart(7), ...m);

const R = 0.32, H = 0.4, MARGIN = 16;
const JUMP = 4.6, RISE = 18, FALL = 26, RUN = 7.2, JOG = 3.8, WALK = 1.5, DT = 1 / 60;

const city = await loadCity({ log, root: opt("root", process.cwd()) });
const { world, graph, limits, sites, heroes, entries, boxes, config } = city;

// ---- the walker, positions only (src/life/player.ts)
const spot = { x: 0, z: 0 };
/** Ballistic flight until the feet touch a floor. Mutates p. */
function fly(p, vx, vz, vy, ascent) {
  for (let n = 0; n < 600; n++) {
    spot.x = p.x + vx * DT; spot.z = p.z + vz * DT;
    world.resolve(spot, R, p.y);
    p.x = spot.x; p.z = spot.z;
    const rise = Math.max(0, Math.min(vy / ascent, DT));
    p.y += (vy - .5 * ascent * rise) * rise; vy -= ascent * rise;
    const fall = DT - rise;
    p.y += (vy - .5 * FALL * fall) * fall; vy -= FALL * fall;
    const y = world.floor(p.x, p.z, p.y + .1, true);
    if (p.y < y && vy >= 0) {
      const apex = p.y + vy * vy / (2 * ascent);
      p.y = y; vy = Math.sqrt(2 * ascent * Math.max(0, apex - y));
    }
    if (p.y <= y && vy <= 0) { p.y = y; return true; }
  }
  return false;
}
/** Walk straight for `length` metres. Returns 1 after a fall, else 0. */
function walk(p, dx, dz, length, speed) {
  const parts = Math.max(1, Math.ceil(length / 0.16)), s = length / parts;
  for (let n = 0; n < parts; n++) {
    spot.x = p.x + dx * s; spot.z = p.z + dz * s;
    world.resolve(spot, R, p.y);
    const y = world.floor(spot.x, spot.z, p.y, true);
    p.x = spot.x; p.z = spot.z;
    if (y < p.y - .7) { fly(p, dx * speed, dz * speed, 0, RISE); return 1; }
    p.y = y;
  }
  return 0;
}
const free = (x, z, y, r = R) => { spot.x = x; spot.z = z; return !world.resolve(spot, r, y) || Math.hypot(spot.x - x, spot.z - z) < 1e-3; };

// ---- streets
const publicStreet = (e) => e.cls <= 5 && e.fwd + e.back > 0;
function onStreet(x, z) {
  if (!world.onRoad(x, z)) return false;
  const near = graph.nearest(x, z, 30, publicStreet);
  return !!near && near.distance <= near.edge.half + 1;
}

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1], [Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, -Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2]];
const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];

/** One window of the city in one skin. */
function flood(win, seeds) {
  const { x0, z0, W, D } = win;
  const slots = new Int32Array(W * D * 2).fill(-1);
  const nx = [], nz = [], ny = [], cell = [], origin = [], safe = [];
  const from = [], to = [], queue = [];
  const loose = new Map();
  const centre = (c) => ({ x: x0 + (c % W + .5) * H, z: z0 + (Math.floor(c / W) + .5) * H });
  const cellOf = (x, z) => {
    const i = Math.floor((x - x0) / H), j = Math.floor((z - z0) / H);
    return i < 0 || j < 0 || i >= W || j >= D ? -1 : j * W + i;
  };
  function add(x, z, y, c, why) {
    const id = nx.length;
    nx.push(x); nz.push(z); ny.push(y); cell.push(c); origin.push(why);
    const i = c % W, j = Math.floor(c / W), border = c < 0 || i < 2 || j < 2 || i >= W - 2 || j >= D - 2;
    safe.push(border || (c >= 0 && onStreet(x, z)) ? 1 : 0);
    queue.push(id);
    return id;
  }
  function grid(c, y, why) {
    for (let k = 0; k < 2; k++) {
      const id = slots[c * 2 + k];
      if (id < 0) { const { x, z } = centre(c); return slots[c * 2 + k] = add(x, z, y, c, why); }
      if (Math.abs(ny[id] - y) < .5) return id;
    }
    return slots[c * 2]; // A third level over one cell: fold it into the first.
  }
  const p = { x: 0, y: 0, z: 0 };
  /** Where a free flight or a blocked walk came to rest: a grid node when one is in reach. */
  function settle(why) {
    const c = cellOf(p.x, p.z);
    if (c < 0) return -2; // Left the window: outside is safe.
    const i = c % W, j = Math.floor(c / W), sx = p.x, sy = p.y, sz = p.z;
    const order = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
      .map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < W && b < D)
      .map(([a, b]) => { const q = centre(b * W + a); return [b * W + a, q.x, q.z, Math.hypot(q.x - sx, q.z - sz)]; })
      .sort((a, b) => a[3] - b[3]);
    for (const [c2, qx, qz, d] of order) {
      if (d > .62) break;
      p.x = sx; p.y = sy; p.z = sz;
      if (d > 1e-6 && walk(p, (qx - sx) / d, (qz - sz) / d, d, JOG)) continue;
      if (Math.hypot(p.x - qx, p.z - qz) < .08 && free(qx, qz, p.y)) return grid(c2, p.y, why);
    }
    // A crevice between cells. Keep the exact spot.
    const key = Math.round(sx * 20) + "," + Math.round(sz * 20) + "," + Math.round(sy * 2);
    let id = loose.get(key);
    if (id === undefined) { if (loose.size > 4000) return -1; loose.set(key, id = add(sx, sz, sy, -1, why)); safe[id] = 0; }
    return id;
  }
  const link = (a, b) => { if (b === -2) { safe[a] = 1; return; } if (b >= 0 && b !== a) { from.push(a); to.push(b); } };
  function jumps(id, k, x, z, y) {
    const [dx, dz] = DIRS[k];
    for (const speed of [RUN, JOG, WALK]) {
      p.x = x; p.y = y; p.z = z;
      if (!fly(p, dx * speed, dz * speed, JUMP, RISE)) continue;
      link(id, settle("jump"));
    }
  }
  function expand(id) {
    const x = nx[id], z = nz[id], y = ny[id], c = cell[id];
    if (c < 0) { // Off the grid: feel the way out in sixteen directions.
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        p.x = x; p.y = y; p.z = z;
        walk(p, Math.cos(a), Math.sin(a), .3, JOG);
        if (Math.hypot(p.x - x, p.z - z) > .05) link(id, settle("walk"));
      }
      for (let k = 0; k < 8; k++) jumps(id, k, x, z, y);
      return;
    }
    const i = c % W, j = Math.floor(c / W);
    const open = free(x, z, y, R + .62), wall = !open && !free(x, z, y, 3.9);
    const low = y + .35, high = y + 1.3;
    for (let k = 0; k < 8; k++) {
      const a = i + STEP[k][0], b = j + STEP[k][1];
      if (a < 0 || b < 0 || a >= W || b >= D) continue;
      const c2 = b * W + a, q = centre(c2), length = k < 4 ? H : H * Math.SQRT2;
      let fell = 0;
      if (open && Math.abs(world.floor(q.x, q.z, y, true) - y) < .05) link(id, grid(c2, world.floor(q.x, q.z, y, true), origin[id]));
      else {
        p.x = x; p.y = y; p.z = z;
        fell = walk(p, DIRS[k][0], DIRS[k][1], length, JOG);
        if (fell) {
          link(id, settle("fall"));
          for (const speed of [RUN, WALK]) { // The same ledge at a sprint and at a stroll.
            p.x = x; p.y = y; p.z = z;
            walk(p, DIRS[k][0], DIRS[k][1], length, speed);
            link(id, settle("fall"));
          }
        } else if (Math.hypot(p.x - q.x, p.z - q.z) < .08 && free(q.x, q.z, p.y)) link(id, grid(c2, p.y, origin[id]));
        else if (Math.hypot(p.x - x, p.z - z) > .3) link(id, settle(origin[id])); // Slid along a wall.
      }
      // A jump only matters where something low stands in the way.
      if (fell || (wall && world.sweep(x, z, x + DIRS[k][0] * 3.7, z + DIRS[k][1] * 3.7, low) < 1 &&
          world.sweep(x, z, x + DIRS[k][0] * 3.7, z + DIRS[k][1] * 3.7, high) > world.sweep(x, z, x + DIRS[k][0] * 3.7, z + DIRS[k][1] * 3.7, low)))
        jumps(id, k, x, z, y);
    }
  }
  function seed(x, z, why) {
    // The walker's own drop-in: resolve at the floor, then stand on it.
    spot.x = x; spot.z = z;
    world.resolve(spot, R, world.floor(x, z, .15));
    p.x = spot.x; p.z = spot.z; p.y = world.floor(spot.x, spot.z, .15);
    return settle(why);
  }
  function run() { for (let at = 0; at < queue.length; at++) expand(queue[at]); queue.length = 0; }
  /** Nodes that cannot get back to a street or out of the window. */
  function trapped() {
    const n = nx.length, heads = new Int32Array(n + 1);
    for (const b of to) heads[b + 1]++;
    for (let i = 0; i < n; i++) heads[i + 1] += heads[i];
    const back = new Int32Array(to.length), fill = heads.slice();
    for (let e = 0; e < to.length; e++) back[fill[to[e]]++] = from[e];
    const ok = new Uint8Array(n), stack = [];
    for (let i = 0; i < n; i++) if (safe[i]) { ok[i] = 1; stack.push(i); }
    while (stack.length) {
      const b = stack.pop();
      for (let e = heads[b]; e < heads[b + 1]; e++) { const a = back[e]; if (!ok[a]) { ok[a] = 1; stack.push(a); } }
    }
    const list = [];
    for (let i = 0; i < n; i++) if (!ok[i]) list.push(i);
    return list;
  }
  // Seeds: every street cell of the window, then the given points.
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const c = j * W + i, { x, z } = centre(c);
    if (!onStreet(x, z)) continue;
    const y = world.floor(x, z, .15);
    if (free(x, z, y)) grid(c, y, "street");
  }
  run();
  for (const s of seeds) { seed(s.x, s.z, s.why); }
  run();
  return {
    nx, nz, ny, cell, origin, from, to, trapped, run, seed,
    has(x, z) { const c = cellOf(x, z); return c >= 0 && (slots[c * 2] >= 0 || slots[c * 2 + 1] >= 0); },
    size: () => nx.length,
  };
}

/** Group trapped nodes that touch each other. */
function groups(f, list) {
  const index = new Map(list.map((id, k) => [id, k])), parent = list.map((_, k) => k);
  const find = (k) => { while (parent[k] !== k) k = parent[k] = parent[parent[k]]; return k; };
  for (let e = 0; e < f.from.length; e++) {
    const a = index.get(f.from[e]), b = index.get(f.to[e]);
    if (a !== undefined && b !== undefined) parent[find(a)] = find(b);
  }
  const sets = new Map();
  list.forEach((id, k) => { const r = find(k); (sets.get(r) ?? sets.set(r, []).get(r)).push(id); });
  return [...sets.values()].map((ids) => {
    let x = 0, z = 0; const why = new Set();
    for (const id of ids) { x += f.nx[id]; z += f.nz[id]; why.add(f.origin[id]); }
    const first = ids[0];
    return { x: +(x / ids.length).toFixed(2), z: +(z / ids.length).toFixed(2), at: [+f.nx[first].toFixed(2), +f.nz[first].toFixed(2), +f.ny[first].toFixed(2)],
      area: +(ids.length * H * H).toFixed(1), reached: [...why].sort() };
  });
}

// One pixel per cell: street-connected ground in grey, streets lighter, traps in
// red, arrivals in green, anything a player cannot stand on in black.
const maps = opt("map", "");
async function picture(file, win, f, stuck, points) {
  const { default: sharp } = await import("sharp");
  const { W, D, x0, z0 } = win, px = Buffer.alloc(W * D * 3);
  const paint = (x, z, r, g, b, size = 0) => {
    const i = Math.floor((x - x0) / H), j = Math.floor((z - z0) / H);
    for (let a = i - size; a <= i + size; a++) for (let c = j - size; c <= j + size; c++) {
      if (a < 0 || c < 0 || a >= W || c >= D) continue;
      px[(c * W + a) * 3] = r; px[(c * W + a) * 3 + 1] = g; px[(c * W + a) * 3 + 2] = b;
    }
  };
  for (let id = 0; id < f.size(); id++) {
    const y = f.ny[id], road = world.onRoad(f.nx[id], f.nz[id]), k = Math.min(60, Math.round(y * 25));
    paint(f.nx[id], f.nz[id], (road ? 150 : 95) + k, (road ? 150 : 95) + k, road ? 165 : 95);
  }
  for (const id of stuck) paint(f.nx[id], f.nz[id], 230, 40, 40);
  for (const p of points) paint(p.x, p.z, 40, 230, 80, 2);
  await sharp(px, { raw: { width: W, height: D, channels: 3 } }).png().toFile(file);
}

// ---- every fast travel arrival and scripted drop-in
const teleports = [];
for (const s of sites) teleports.push({ ...(s.approach_point ?? s), why: "arrival:" + s.id });
for (const p of config.PLACES) teleports.push({ x: p.x, z: p.z, why: "place:" + p.id });
for (const [id, p] of config.LANDMARK_ENTRANCES) teleports.push({ x: p.x, z: p.z, why: "entrance:" + id });

const report = { commit: opt("commit", ""), arrivals: sites.length, sites: 0, skins: SKINS, traps: [], unreachableEntrances: [], streets: null, seconds: 0 };
const chosen = flag("arrivals-only") ? [] : sites.filter((s) => !only.length || only.includes(s.id));
let cells = 0;
for (const s of chosen) {
  const e = entries.get(s.id), h = heroes.find((h) => h.id === s.id), box = boxes.get(s.id);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  const grow = (x, z) => { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, z); bottom = Math.max(bottom, z); };
  if (box) { grow(box.min.x, box.min.z); grow(box.max.x, box.max.z); }
  if (h) { grow(h.field.x, h.field.z); grow(h.field.x + h.field.w, h.field.z + h.field.h); }
  for (const polygon of e?.contours ?? []) for (const ring of polygon) for (let i = 0; i < ring.length; i += 2) grow(ring[i], ring[i + 1]);
  if (left === Infinity) continue;
  const margin = h?.hill ? 30 : MARGIN;
  const win = { x0: left - margin, z0: top - margin, W: Math.ceil((right - left + margin * 2) / H), D: Math.ceil((bottom - top + margin * 2) / H) };
  const inWindow = (p) => p.x > win.x0 + 1 && p.z > win.z0 + 1 && p.x < win.x0 + win.W * H - 1 && p.z < win.z0 + win.D * H - 1;
  const local = teleports.filter(inWindow);
  const floods = {};
  for (const skin of SKINS) {
    city.skins(skin);
    floods[skin] = flood(win, local);
  }
  // A skin can change under the player's feet. Carry every reachable spot
  // of the other skins over, then ask again.
  for (const skin of SKINS) {
    city.skins(skin);
    const f = floods[skin];
    for (const other of SKINS) {
      if (other === skin) continue;
      const o = floods[other];
      for (let id = 0, n = o.size(); id < n; id++) if (!f.has(o.nx[id], o.nz[id])) f.seed(o.nx[id], o.nz[id], "switch:" + other);
    }
    f.run();
    cells += f.size();
    const stuck = f.trapped(), found = groups(f, stuck);
    for (const g of found) report.traps.push({ site: s.id, skin, ...g });
    if (maps) await picture(maps + "/" + s.id + "-" + skin + ".png", win, f, stuck, local);
    if (verbose || found.length) log(s.id, skin, f.size(), "nodes", found.length ? "TRAPS " + JSON.stringify(found.slice(0, 6)) : "");
  }
  report.sites++;
}
city.skins("sharp");

// ---- the arrivals themselves: best-first towards a street, anywhere on the map
function reaches(start, minDistance = 0) {
  const seen = new Map(), heap = [], p = { x: 0, y: 0, z: 0 };
  const push = (x, z, y) => {
    const k = Math.round(x / H) + "," + Math.round(z / H);
    if (seen.has(k)) return;
    seen.set(k, 1);
    const near = graph.nearest(x, z, 90, publicStreet) ?? graph.nearest(x, z, 400, publicStreet);
    heap.push([near ? near.distance : 400, x, z, y]);
  };
  spot.x = start.x; spot.z = start.z;
  world.resolve(spot, R, world.floor(start.x, start.z, .15));
  push(spot.x, spot.z, world.floor(spot.x, spot.z, .15));
  for (let n = 0; n < 60000 && heap.length; n++) {
    let best = 0;
    for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[best][0]) best = i;
    const [, x, z, y] = heap.splice(best, 1)[0];
    if (Math.hypot(x-start.x,z-start.z) >= minDistance && onStreet(x, z)) return true;
    for (let k = 0; k < 8; k++) {
      p.x = x; p.y = y; p.z = z;
      walk(p, DIRS[k][0], DIRS[k][1], k < 4 ? H : H * Math.SQRT2, JOG);
      if (Math.hypot(p.x - x, p.z - z) > H * .6) push(p.x, p.z, p.y);
      p.x = x; p.y = y; p.z = z;
      if (fly(p, DIRS[k][0] * RUN, DIRS[k][1] * RUN, JUMP, RISE) && Math.hypot(p.x - x, p.z - z) > 1) push(p.x, p.z, p.y);
    }
  }
  return false;
}
if (!only.length) {
  for (const skin of SKINS) {
    city.skins(skin);
    for (const t of teleports) {
      if (verbose) log(skin, t.why);
      if (reaches(t)) continue;
      const row = { point: t.why, skin, x: t.x, z: t.z };
      if (t.why.startsWith("entrance:")) report.unreachableEntrances.push(row);
      else report.traps.push({ site: t.why, skin, x: t.x, z: t.z, at: [t.x, t.z, 0], area: 0, reached: [t.why] });
      log("no street from", JSON.stringify(row));
    }
  }
  city.skins("sharp");
}

// ---- a sample of every street: stand on it, walk along it
if (flag("streets") || flag("street-sample")) {
  let samples = 0, blocked = [];
  const p = { x: 0, y: 0, z: 0 };
  for (const e of graph.edges) {
    if (e.cls > 6 || !(e.fwd + e.back) || (flag("street-sample") && e.id % 29)) continue;
    for (let i = 0; i + 3 < e.pts.length; i += 2) {
      const ax = e.pts[i], az = e.pts[i + 1], bx = e.pts[i + 2], bz = e.pts[i + 3], d = Math.hypot(bx - ax, bz - az);
      if (d < .5 || !limits.contains(ax, az, 12) || !limits.contains(bx, bz, 12)) continue;
      samples++;
      p.x = ax; p.z = az; p.y = world.floor(ax, az, .15);
      spot.x = ax; spot.z = az; world.resolve(spot, R, p.y); p.x = spot.x; p.z = spot.z;
      walk(p, (bx - ax) / d, (bz - az) / d, d, JOG);
      if (Math.hypot(p.x - bx, p.z - bz) > Math.max(2.5, d * .25)) blocked.push({ edge: e.id, name: e.name, cls: e.cls, from: [+ax.toFixed(1), +az.toFixed(1)], to: [+bx.toFixed(1), +bz.toFixed(1)], stopped: [+p.x.toFixed(1), +p.z.toFixed(1)] });
    }
  }
  // A bollard or bend can block the chord. Look for a way around it
  // starting at the obstruction, not just the nearest centreline.
  for (const row of blocked) {
    const [x,z] = row.stopped;
    row.escape = reaches({x,z}, 10);
    if (!row.escape && city.walkSpawn) {
      const corrected = city.walkSpawn(city.game,row.from[0],row.from[1],limits);
      if (corrected.x !== row.from[0] || corrected.z !== row.from[1]) {
        row.spawn = corrected;
        row.escapeAfterSpawn = reaches(corrected,10);
      }
    }
    if (!row.escape && !row.escapeAfterSpawn) report.traps.push({site:"street:"+row.edge,skin:"sharp",x,z});
  }
  report.streets = { samples, blocked: blocked.length, list: blocked.slice(0, 400) };
  log("streets", samples, "segments,", blocked.length, "blocked");
}

report.seconds = Math.round((Date.now() - t0) / 1000);
report.nodes = cells;
const out = opt("json", "");
if (out) writeFileSync(out, JSON.stringify(report, null, 1));
const bySite = new Map();
for (const t of report.traps) bySite.set(t.site, (bySite.get(t.site) ?? 0) + 1);
console.log(JSON.stringify({ sites: report.sites, nodes: cells, traps: report.traps.length, places: bySite.size, unreachableEntrances: report.unreachableEntrances.length, streets: report.streets && { samples: report.streets.samples, blocked: report.streets.blocked }, seconds: report.seconds }));
for (const [site, n] of bySite) console.log("TRAP", site, n);
process.exit(report.traps.length || report.unreachableEntrances.length ? 1 : 0);
