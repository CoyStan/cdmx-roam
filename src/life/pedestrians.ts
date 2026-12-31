// The people of the city. Walkers chase a point that runs along the sidewalks of
// the road graph, others wander over plazas and paths, and some stand: couples
// talking, tourists with a phone, taqueros with their customers.
import { HAIL_INTERVAL, HAIL_WAIT } from "../drive/stops";
import { Vector3 } from "three";
import { env, detailedStreets } from "../core/env";
import { signalPhase } from "../world/furniture";
import { asset } from "../core/asset";
import type { Chunk, Edge, Game, System, Walker } from "../core/types";
import type { Hero, PropSet } from "../world/landmarks";
import type { Fleet } from "../drive/fleet";
import { wetness } from "../sky/wet";
import { inCentro } from "../world/furniture-place";
import { Footpaths, type Fixture } from "./footpaths";
import { playerSiren, type Driver } from "../drive/traffic";
import { prefs } from "../ui/state";
import { cityCrowd, walkerCount } from "./city-crowd";
import { Contacts, type Role } from "./crowd";
import { carry } from "../v2/scenes/errands";
import { sample, totalMetres } from "../turno/course";
import { linear } from "./people";

type Kind = "walk" | "roam" | "stand";
type Person = Walker & {
  chore?: "bag" | "dog" | "sweep"; pet?: {x:number;z:number;angle:number;stride:number};
  kind: Kind; who: number; size: number; y: number; heading: number; seen: number; // seen: heading the feet aim at.
  gait: Role; rate: number; pace: number; speed: number; still: Role; role: Role; from: Role; frame: number; old: number; mix: number;
  edge: Edge | null; sense: number; own: number; lat: number; s: number; route: number[]; // carrot
  shelter?: Fixture; signal?: Fixture; startle: number; alertCooldown: number;
  cx: number; cz: number; stay: number; stuck: number; dodge: number; dx: number; dz: number; vx: number; vz: number; prop?: Fixture; width: number; tint: number[]; pause: number; detour: number; side: number; look: number; lastX: number; lastZ: number; hop: number; flags: number;
};
const TOPS = [0xf4efe4, 0xe8e2d2, 0xd6336c, 0xe07a1f, 0xe2b23a, 0x1f8a83, 0x2f5fa8, 0x22304f, 0x9d2b34, 0x5d7f52, 0xb9cfe0, 0x3a3a3d, 0xc8553d, 0x7a4f8a, 0xf2c6c0, 0x8c9aa3, 0x2e6e4e, 0xcfa77a].map((c) => linear(c));
const SUITS = [0x2a3145, 0x3a3d44, 0x4b4238, 0x20242c, 0x59606b, 0x7b6a55, 0x234044, 0x665354, 0x424369, 0x816d62, 0x344c66, 0x525845, 0x706e79, 0x4f3848, 0x986f56, 0x647a86].map((c) => linear(c)), SKIRTS = [0x2c2e33, 0x3b2a2e, 0x4a4238, 0x1f2a44, 0x6b2b36].map((c) => linear(c)), BAGS = [0xc0392b, 0x1f6f78, 0xe0912f, 0x2c3e60, 0x3b3b3f, 0xd6336c].map((c) => linear(c));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export async function createPedestrians(g: Game, fleet?: Fleet, catalog?: { heroes: Hero[]; props: PropSet[] }): Promise<System> {
  // Traffic and pavement density should be independent. Draw a single
  // city seed for the moving view and leave the walking sequence alone.
  let driveSeed: number | undefined;
  function random() {
    if (g.mode !== "drive") return Math.random();
    driveSeed ??= Math.floor(Math.random() * 2**32);
    driveSeed = (Math.imul(driveSeed,1664525) + 1013904223) >>> 0;
    return driveSeed / 2**32;
  }
  const pick = <T,>(a: readonly T[]) => a[(random() * a.length) | 0], between = (a: number, b: number) => a + random() * (b - a);
  const N = walkerCount(g), crowd = await cityCrowd(g), contact = Contacts.of(g.scene), ids = crowd.bodies.map((b) => b.id), W = (n: string) => ids.indexOf(n);
  const marks = catalog ?? await fetch(asset("landmarks/landmarks.json")).then(r => r.json()).catch(() => ({}));
  const heroes: { x: number; z: number; height: number; radius: number }[] = marks.heroes ?? [];
  const paths = new Footpaths(g, marks.props ?? [], fleet);
  const list: Person[] = Array.from({ length: N }, () => ({ on: false, kind: "walk", who: 0, size: 1, x: 0, y: 0, z: 0, heading: 0, seen: 0, gait: "walk", rate: 1, pace: 1, speed: 0, still: "idle", role: "idle", from: "idle", frame: 0, old: 0, mix: 0, edge: null, sense: 1, own: 1, lat: 3, s: 0, route: [], cx: 0, cz: 0, stay: 0, stuck: 0, dodge: 0, startle: 0, alertCooldown: 0, dx: 0, dz: 0, vx: 0, vz: 0, width: 1, tint: [], pause: 0, detour: 0, side: 1, look: 0, lastX: 0, lastZ: 0, hop: 0, flags: 0 }));
  g.walkers = list;
  carry(g,crowd,list);
  const usable = (e: Edge) => e.cls !== 0 && e.cls !== 7 && (e.walk & 3) !== 0 && e.length > 6;
  // Walkers can go against traffic. Index both ends, but compute the angle
  // only when a walker reaches that corner. Prepend backwards to preserve
  // the original ordering of equal-angle choices, including loops.
  const edges = g.graph.edges;
  const firstEnd = new Int32Array((g.graph.nodes?.length ?? 0) / 2).fill(-1);
  const nextEnd = new Int32Array(edges.length * 2);
  for (let i = edges.length - 1; i >= 0; i--) {
    const e = edges[i];
    if (e.cls === 0 || e.cls === 7) continue;
    nextEnd[2*i+1] = firstEnd[e.b]; firstEnd[e.b] = 2*i+1;
    nextEnd[2*i] = firstEnd[e.a]; firstEnd[e.a] = 2*i;
  }
  function exits(node: number) {
    const result = [];
    for (let i = firstEnd[node]; i >= 0; i = nextEnd[i]) {
      const e = edges[i >> 1], p = e.pts, n = p.length;
      const angle = i & 1 ? Math.atan2(p[n-4]-p[n-2],p[n-3]-p[n-1]) : Math.atan2(p[2]-p[0],p[3]-p[1]);
      result.push({ e, sense: i & 1 ? -1 : 1, angle });
    }
    return result;
  }
  const point = { x: 0, z: 0, dx: 0, dz: 0 }, spot = { x: 0, z: 0 }, TAU = Math.PI * 2;
  /** Sidewalk position at `s` for somebody whose own side is `own` when travelling with `sense`. */
  const along = (e: Edge, s: number, side: number, lat: number) => { g.graph.at(e, Math.max(0, Math.min(e.length, s)), point); spot.x = point.x - point.dz * side * lat; spot.z = point.z + point.dx * side * lat; return spot; };
  const open = (e: Edge, side: number) => (e.walk & (side > 0 ? 1 : 2)) !== 0;
  const pave = (x: number, z: number) => { const y = g.collider.floor(x, z, 0.5); return y > 0.1 && y < 0.32; };
  const probe = { x: 0, z: 0 };
  const clear = (x: number, z: number, r = .35, seat?: Fixture) => {
    if (paths.blocked(x, z, r, seat) || paths.vehicle(x, z, r)) return false;
    probe.x = x; probe.z = z;
    return !g.collider.resolve(probe, r, .15);
  };

  // ---- open ground: plazas and paths of the loaded chunks, as triangles.
  type Ground = { tri: Float32Array; sum: Float32Array; area: number; x: number; z: number; };
  const grounds = new Map<Chunk, Ground>();
  function scan(c: Chunk) {
    const d = c.data, tri: number[] = [], sum: number[] = []; let area = 0;
    for (let t = 0; t < d.gi.length; t += 3) {
      const a = d.gi[t], b = d.gi[t + 1], e = d.gi[t + 2], m = d.gm[a]; if (m !== 6 && m !== 4) continue;
      const ax = c.x + d.gp[a*2]/50, az = c.z + d.gp[a*2+1]/50;
      const bx = c.x + d.gp[b*2]/50, bz = c.z + d.gp[b*2+1]/50;
      const ex = c.x + d.gp[e*2]/50, ez = c.z + d.gp[e*2+1]/50;
      const s = Math.abs((bx-ax)*(ez-az) - (ex-ax)*(bz-az)) / 2;
      if (s < .5) continue;
      tri.push(ax, az, bx, bz, ex, ez); area += s * (m === 4 ? 1.6 : 1); sum.push(area);
    }
    grounds.set(c, { tri: Float32Array.from(tri), sum: Float32Array.from(sum), area, x: c.x, z: c.z });
  }
  const choices: Ground[] = [];
  g.chunks.onRemove.push(c => { grounds.delete(c); choices.length = 0; });
  function nearby() {
    for (const c of g.chunks.list.values()) if (!grounds.has(c) && Math.max(Math.abs(c.x - g.focus.x), Math.abs(c.z - g.focus.z)) < 405) scan(c);
  }
  /** A free point of a plaza within [near, reach] of a place. */
  function plaza(x: number, z: number, near: number, reach: number, tries = 14): [number, number] | null {
    // Every retry samples the same chunks, in the same weighted order.
    choices.length = 0;
    let total = 0;
    for (const p of grounds.values()) if (p.area && Math.abs(p.x - x) < 256 + reach && Math.abs(p.z - z) < 256 + reach) {
      choices.push(p); total += p.area;
    }
    if (total < 60) return null;
    for (let n = 0; n < tries * 6; n++) {
      let k = random() * total;
      for (const p of choices) {
        if (k > p.area) { k -= p.area; continue; }
        let a = 0, b = p.sum.length - 1; while (a < b) { const m = (a + b) >> 1; if (p.sum[m] < k) a = m + 1; else b = m; }
        let u = random(), v = random();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const t = p.tri, i = a * 6;
        const px = t[i] + (t[i + 2] - t[i]) * u + (t[i + 4] - t[i]) * v;
        if (Math.abs(px - x) >= reach) break;
        const pz = t[i + 1] + (t[i + 3] - t[i + 1]) * u + (t[i + 5] - t[i + 1]) * v;
        if (Math.abs(pz - z) >= reach) break;
        const d = Math.hypot(px - x, pz - z);
        if (d > near && d < reach && pave(px, pz) && clear(px, pz, 0.6)) return [px, pz]; break;
      }
    }
    return null;
  }
  const direct = (ax: number, az: number, bx: number, bz: number) => { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 1.5); for (let i = 1; i < n; i++) if (!pave(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false; return g.collider.sweep(ax, az, bx, bz, 1) >= 1; };

  // ---- who, and in which clothes
  function outfit(p: Person, i: number, who: number, flags = 0) {
    // Prefer a different silhouette in the same group. Keep the nearest
    // repeated body as far away as possible in denser crowds.
    if (!p.prop || p.role !== "cook") {
      let best = -1;
      for (let n = 0; n < ids.length; n++) {
        const candidate = (who + n) % ids.length;
        if (n && !others.includes(candidate)) continue;
        let distance = 18 ** 2;
        for (const q of list) if (p !== q && q.on && q.who === candidate)
          distance = Math.min(distance, (p.x-q.x)**2 + (p.z-q.z)**2);
        if (distance > best) { best = distance; p.who = candidate; }
        if (distance >= 18 ** 2) break;
      }
      who = p.who;
    }
    const id = ids[who], suit = id === "agente" || id === "oficinista", b = crowd.bodies[who];
    const palette = suit ? SUITS : TOPS;
    // Give the same body a different shirt even when two routes converge.
    const offset = Math.floor(random()*palette.length);
    let top = palette[offset], score = -1;
    for (let j = 0; j < palette.length; j++) {
      const color = palette[(offset+j)%palette.length];
      let distance = Infinity;
      for (const q of list) if (q !== p && q.on && q.tint === color) {
        const d = (p.x-q.x)**2 + (p.z-q.z)**2;
        distance = Math.min(distance, q.who === who ? d : d+70000);
      }
      if (distance > score) { score = distance; top = color; }
      if (distance > 70100) break;
    }
    if (id === "policia") top = linear(0x18233f);
    const k = between(.28, .76);
    const low = suit ? top : id === "ejecutiva" ? pick(SKIRTS) : id === "policia" ? [.4, .42, .5] :
      [k * between(.78, 1.26), k * between(.9, 1.1), k * between(.73, 1.15)];
    p.who = who; p.tint = top; p.size = b.scale * between(.93, 1.065); p.width = between(.9, 1.14);
    if (b.pack && random() < .58) flags |= 2;
    p.flags = flags;
    crowd.dress(i, who, top, low, pick(BAGS), flags, between(.55, id === "don" || id === "dona" ? 1.6 : 2.3), between(.8, 1.16));
  }
  function gait(p: Person) {
    p.flags &= ~1; const r = random(), id = ids[p.who]; p.gait = id === "corredora" ? "jog" : r < 0.42 ? "walk" : r < 0.66 ? "stroll" : r < 0.9 ? "happy" : "texting"; if (id === "don" || id === "dona") p.gait = r < 0.6 ? "stroll" : "walk";
    p.rate = p.gait === "jog" ? between(0.62, 0.72) : p.gait === "happy" ? between(0.92, 1.12) : p.gait === "texting" ? between(1, 1.15) : between(1.06, 1.55); p.pace = crowd.pace(p.who, p.gait, p.size) * p.rate; if (p.gait === "texting") p.flags |= 1; crowd.flags(list.indexOf(p), p.flags);
  }
  const act = (p: Person, r: Role) => { if (p.role === r) return; p.from = p.role; p.old = p.frame; p.role = r; p.mix = 1; if (r !== p.gait) p.frame = random() * 40; };
  const others = ids.map((_, i) => i).filter((i) => !["policia", "corredora"].includes(ids[i]));
  const casting = () => random() < .06 ? W("corredora") : pick(others);

  // ---- sidewalks
  function enter(p: Person, e: Edge, sense: number, own: number, s: number, offset?: number) {
    const side = own * sense; p.edge = e; p.sense = sense; p.own = own; p.lat = e.half + between(1.35, 2.6);
    p.s = s;
    // Spawn points already have a tested offset. Keep the random draw
    // above in sequence, but don't probe a lane we won't use.
    if (offset !== undefined) { p.lat = offset; return; }
    for (let k = 1; k < 4; k++) { const q = along(e, (e.length * k) / 4, side, p.lat); if (!clear(q.x, q.z, 0.3)) { p.lat = Math.max(e.half + 0.75, p.lat - 0.9); break; } }
  }
  /** Distance from a corner where the pavements of two streets meet. `t` is the angle between them. */
  const cut = (own: number, next: number, t: number) => { const s = Math.sin(t); return s > 0.12 ? Math.min(16, Math.max(0, (next + own * Math.cos(t)) / s)) : t < Math.PI ? 9 : 0; };
  function corner(p: Person) {
    const e = p.edge!, node = p.sense > 0 ? e.b : e.a, leave = exits(node), back = leave.find((o) => o.e === e && o.sense === -p.sense), h0 = back?.angle ?? 0;
    const ring = leave.filter((o) => o !== back).map((o) => ({ o, t: (((o.angle - h0) * p.own) % TAU + TAU) % TAU })).sort((a, b) => a.t - b.t), old = { e, lat: p.lat, side: p.own * p.sense, sense: p.sense, s: p.s };
    const first = ring[0], choice = ring.length > 1 && random() < 0.42 ? 1 : 0; let go = ring[choice]; if (!go || !usable(go.o.e) || !open(go.o.e, p.own * go.o.sense)) go = ring[1 - choice];
    if (!first || !go || !usable(go.o.e) || !open(go.o.e, p.own * go.o.sense) || go.o.e.length < 7) { p.sense *= -1; p.own *= -1; return; } // Back the same way.
    const near = first.o.e.half + 2, c1 = Math.min(e.length * 0.45, cut(old.lat, near, first.t)), a = along(old.e, p.sense > 0 ? e.length - c1 : c1, old.side, old.lat), ax = a.x, az = a.z;
    enter(p, go.o.e, go.o.sense, p.own, 0); const c2 = Math.min(go.o.e.length * 0.45, go === first ? cut(p.lat, old.lat, first.t) : cut(p.lat, near, go.t - first.t)); p.s = go.o.sense > 0 ? c2 : go.o.e.length - c2;
    const b = along(p.edge!, p.s, p.own * p.sense, p.lat);
    // A graph offset can land in another carriageway on divided avenues.
    // Only commit to a crossing with a usable landing on the other side.
    if (!pave(b.x,b.z) || !clear(b.x,b.z,.36)) {
      p.edge = e; p.sense = -old.sense; p.own = old.side * p.sense;
      p.s = old.s; p.lat = old.lat;
      return;
    }
    p.route = [ax, az, b.x, b.z];
  }
  // Choose one pose for the whole stop, even when the light is rechecked.
  function rest(p: Person, duration: number) {
    p.still = p.gait === "texting" ? "look" : pick(["idle", "wait", "arms"] as const);
    p.pause = duration; p.detour = 0;
  }
  function carrot(p: Person, step: number) {
    if (p.shelter) {
      if (Math.hypot(p.cx-p.x,p.cz-p.z) < .19) {
        p.prop = p.shelter; p.shelter = undefined; p.kind = "stand";
        p.seen = p.prop.rot + between(-.5,.5); p.still = pick(["arms","idle","wait"] as const);
        p.stay = between(16,45); p.flags &= ~1; crowd.flags(list.indexOf(p),p.flags);
      }
      return;
    }
    // Keep a stride in view. Chasing a target only a few centimetres ahead
    // pulls a sidestepping walker straight back into the same obstacle.
    const gap = Math.hypot(p.cx - p.x, p.cz - p.z);
    if (gap > 1.8) return;
    if (gap < 1.2) step *= 1.6;
    if (p.route.length) {
      const dx = p.route[0] - p.cx, dz = p.route[1] - p.cz, d = Math.hypot(dx, dz);
      if (d > step) { p.cx += dx / d * step; p.cz += dz / d * step; return; }
      p.cx = p.route[0]; p.cz = p.route[1];
      if ((p.kind === "roam" || p.hop) && gap > .35) return;
      p.route.splice(0, 2);
      if (!p.route.length && p.kind === "roam") {
        if (p.gait !== "jog" && random() < .35) rest(p, between(1.8,4.8));
        else roam(p);
      }
      return;
    }
    if (p.kind === "roam") return roam(p);
    const e = p.edge; if (!e) { p.kind = "stand"; p.still = "wait"; p.stay = 5; return; } p.s += step * p.sense; const left = p.sense > 0 ? e.length - p.s : p.s;
    if (left < Math.min(e.length * 0.45, 7)) { corner(p); return; }
    const q = along(e, p.s, p.own * p.sense, p.lat), dx = q.x - p.cx, dz = q.z - p.cz, d = Math.hypot(dx, dz), m = step * 1.6; p.cx += d > m ? (dx / d) * m : dx; p.cz += d > m ? (dz / d) * m : dz;
  }
  function roam(p: Person) {
    for (let n = 0; n < 5; n++) { const q = plaza(p.x, p.z, 8, 42, 3); if (q && direct(p.x, p.z, q[0], q[1])) { p.route = [q[0], q[1]]; return; } }
    p.kind = "stand"; p.still = pick(["idle", "wait", "look", "arms"] as const); p.stay = between(8, 25); p.flags = p.still === "look" ? p.flags | 1 : p.flags & ~1; crowd.flags(list.indexOf(p), p.flags); act(p, p.still);
  }

  function clearExit(p: Person, dx: number, dz: number, length: number) {
    // The strip between the counter and the kerb can be narrower than a
    // stride. Check the whole line, including the exact landing point.
    const steps = Math.ceil(length / .1);
    for (let i = 0; i <= steps; i++) {
      const d = length * (i / steps), x = p.x + dx*d, z = p.z + dz*d;
      if (!pave(x, z) || !clear(x, z, .36)) return false;
    }
    return true;
  }

  type Street = NonNullable<ReturnType<Game["graph"]["nearest"]>>;
  function leaveCounter(p: Person, stand: Fixture, road: Street) {
    const dx = Math.cos(stand.rot), dz = -Math.sin(stand.rot);
    const offset = (p.x - stand.x)*dx + (p.z - stand.z)*dz;
    const end = 2.3 * stand.scale;
    if (Math.abs(offset) >= end) return;
    const left = clearExit(p, -dx, -dz, end + offset);
    const right = clearExit(p, dx, dz, end - offset);
    if (!left && !right) return;

    const side = left && (!right || offset < 0) ? -1 : 1;
    p.dx = side*dx; p.dz = side*dz;
    p.detour = (end - side*offset) / p.pace;
    // Continue away from the stand on the same pavement. With just one
    // way out, use the kerb offset from enter() so the moving target
    // doesn't get stuck inside the counter while the guest walks past it.
    if ((p.dx*road.dx + p.dz*road.dz) * p.sense < 0) {
      p.sense *= -1; p.own *= -1;
    }
    if (!left || !right) p.lat = road.edge.half + .75;
  }

  function leaveStand(p: Person) {
    // A driver gestures once, even if the pavement is blocked on the first try.
    if (p.still === "wave") p.still = "arms";
    const counter = p.prop?.kind === "puesto_tacos_lona" ? p.prop : undefined;
    const road = g.graph.nearest(p.x, p.z, 14, usable);
    const side = road && (p.z - road.z)*road.dx - (p.x - road.x)*road.dz > 0 ? 1 : -1;
    if (road ? !open(road.edge, side) : !plaza(p.x, p.z, 8, 40, 2)) {
      // Remember the counter for the retry. A previous edge isn't a route out.
      p.prop = counter; p.stay = 20;
      return;
    }
    p.hail = undefined;
    p.prop = undefined; p.stay = 1e9; p.chore=undefined;
    p.kind = road ? "walk" : "roam"; p.cx = p.x; p.cz = p.z;
    gait(p);
    if (!road) return roam(p);
    const sense = random() < .5 ? 1 : -1;
    enter(p, road.edge, sense, side*sense, road.along);
    if (counter) leaveCounter(p, counter, road);
  }

  // ---- arrivals
  const eye = new Vector3(), ahead = new Vector3();
  let hidden = true; // False while filling an empty street: nobody has looked yet.
  function unseen(x: number, z: number) { if (!hidden) return true; const dx = x - eye.x, dz = z - eye.z; return dx * ahead.x + dz * ahead.z < -1; }
  function reset(p: Person, i: number, x: number, z: number, h: number) {
    p.hail = p.chore = p.pet = undefined;
    p.on = true; p.x = p.cx = p.lastX = x; p.z = p.cz = p.lastZ = z;
    p.y = g.collider.floor(x,z,.4); p.heading = p.seen = h;
    p.route.length = 0; p.edge = null; p.prop = p.shelter = p.signal = undefined;
    p.pause = p.look = p.detour = 0; p.side = i % 2 ? 1 : -1;
    p.stuck = p.dodge = p.startle = p.alertCooldown = p.mix = p.hop = 0;
    p.speed = p.vx = p.vz = p.stay = 0; p.frame = random() * 40; p.still = "wait";
  }
  let target = N;
  function density() {
    const { x, z } = g.focus, core = inCentro(x, z);
    const avenue = Math.abs(z + x * .5) < 170 && Math.abs(x) < 2200;
    const roma = x > 60 && x < 1500 && z > 480 && z < 1900;
    const day = core ? 1 : avenue ? .96 : roma ? .92 : .74;
    const night = core ? .64 : avenue ? .58 : roma ? .62 : .35;
    return Math.round(N * (g.time === "noche" ? night : g.time === "dia" ? day : day * .91));
  }
  const cameraGap = (x: number, z: number) => {
    const dx = g.focus.x - eye.x, dz = g.focus.z - eye.z, d = dx*dx + dz*dz;
    const t = d > .01 && d < 100 ? Math.max(0, Math.min(1, ((x-eye.x)*dx + (z-eye.z)*dz)/d)) : 0;
    return (x-eye.x-t*dx)**2 + (z-eye.z-t*dz)**2;
  };
  const room = (x: number, z: number, r: number) => {
    if (Math.hypot(x-g.focus.x, z-g.focus.z) < 4.7 || cameraGap(x,z) < 6.25) return false;
    for (const q of list) if (q.on && (q.x-x)**2 + (q.z-z)**2 < r*r) return false;
    return true;
  };
  const idle: number[] = [];
  const free = () => idle.length ? idle.pop()! : -1;
  function stand(x: number, z: number, h: number, role: Role, who: number, flags = 0, stay = 1e9, prop?: Fixture) {
    if (!unseen(x,z) && (g.mode !== "drive" || (x-eye.x)**2+(z-eye.z)**2 < 108**2)) return -1;
    if (g.arrivals?.reserved(x,z,.5) || !room(x,z,.73) || !pave(x,z) || !clear(x,z,.36,role === "sit" ? prop : undefined)) return -1;
    const i = free(); if (i < 0) return -1;
    const p = list[i]; reset(p, i, x, z, h); p.kind = "stand"; p.still = p.role = p.from = role;
    p.prop = prop; p.stay = stay; outfit(p, i, who, flags);
    const platform = prop?.kind === "metrobus" || prop?.kind === "parabus_reforma";
    if ((platform || !prop) && (role === "wait" || role === "arms"))
      p.hail = {bearing:h, age:HAIL_INTERVAL, platform};
    return i;
  }
  const radius2 = (p: {x: number; z: number}) => (p.x-g.focus.x)**2 + (p.z-g.focus.z)**2;
  // Keep a few of the ordinary waiters on the same side of a clear
  // stretch as a passing pesero. Test the baked sidewalk itself. A route
  // with no pavement, or a parked car against the curb, is unsuitable.
  function waitForPesero() {
    if (!fleet || g.missionDrive || fleet.pilot) return;
    let left = Math.ceil(target / 45);
    for (const car of fleet.cars) {
      if (!left || !idle.length) break;
      if (car.kind.id !== "pesero" || car.state !== "ai" || !car.ai) continue;
      const d = car.ai as Driver, path = d.path[0], e = path.edge;
      if (!e || !open(e,path.dir) || d.pickup || d.v < 2 || radius2(car)>130**2) continue;
      const min = Math.max(14, 5 + d.v*d.v/6), max = Math.min(39,path.len-d.s-10);
      for (let gap = min; gap <= max; gap += 2.5) {
        path.at(d.s+gap,point);
        if (radius2(point)>94**2) continue;
        let found = false;
        for (let side = 2; side < 5.6; side += .5) {
          const x = point.x-point.dz*side, z = point.z+point.dx*side;
          if (!pave(x,z)) continue;
          if (paths.vehicle(x+point.dz*1.5,z-point.dx*1.5,.75)) break;
          if (stand(x,z,Math.atan2(point.dz,-point.dx),"wait",pick(others),0,between(22,40)) >= 0) {
            found=true; left--; break;
          }
        }
        if (found) break;
      }
    }
  }
  function gather() {
    let assigned = 0;
    for (const p of list) if (p.on && p.prop) assigned++;
    // Keep regular customers in their established order. A distant
    // queue must never use the last places reserved for a nearby stall.
    for (const s of paths.fixtures) {
      if (!idle.length) break;
      if (assigned >= target*.32 && radius2(s)>625) continue;
      if (Math.abs(s.x - g.focus.x) > 85 || Math.abs(s.z - g.focus.z) > 85) continue;
      const d = Math.hypot(s.x - g.focus.x, s.z - g.focus.z);
      if (d > 85 || (d < 26 && closeCount() >= goal) || !unseen(s.x,s.z) || list.some(p => p.on && p.prop === s)) continue;
      const bench = s.kind === "banca_alameda", bus = s.kind === "parabus_reforma" || s.kind === "metrobus";
      const put = (f: number, r: number, role: Role, turn: number, stay = 1e9) => {
        const x = s.x + (Math.sin(s.rot)*f + Math.cos(s.rot)*r)*s.scale;
        const z = s.z + (Math.cos(s.rot)*f - Math.sin(s.rot)*r)*s.scale;
        const i = stand(x,z,wrap(s.rot+turn),role,role === "cook" ? W("taquero") : pick(others),role === "look" ? 1 : 0,stay,s);
        if (i >= 0) assigned++;
      };
      if (bench) {
        if (wetness.value > .4 || d > (g.quality.tier === "low" ? 55 : 80) || random() > .56) continue;
        put(.24,-.39,"sit",0);
        if (random() < .4) put(.24,.39,"sit",0);
      } else if (bus) {
        for (let k = -1; k <= 1; k++) if (!k || random() < .82)
          put(s.kind === "metrobus" ? .54 : 1.02,k * 1.02,pick(["look","wait","arms"] as const),between(-.8,.8),between(24,70));
      } else {
        const cook = s.kind === "puesto_tacos_lona" || s.kind === "tacos";
        if (cook) put(s.kind === "tacos" ? -1.4 : -1.04,0,"cook",0);
        const front = s.kind === "puesto_tacos_lona" ? 1.64 : cook || s.kind.includes("tamales") ? 1.22 : 1.68;
        put(front,-.44,"wait",Math.PI-.18,between(9,23));
        if (random() < .7) put(front,.46,cook ? "eat" : "look",Math.PI+.22,between(14,38));
      }
    }
  }
  function arrive(roads: Edge[], metres: number, plazas: number): boolean {
    const f = g.focus, R = hidden ? 76 : 95;
    if (random() < plazas) {
      const q = plaza(f.x, f.z, 27, R, 5); if (!q || !unseen(q[0], q[1]) || !room(q[0], q[1], 1.6)) return false;
      if (random() < .52) {
        const i = free(); if (i < 0) return false;
        const p = list[i]; reset(p,i,q[0],q[1],between(-3,3)); outfit(p,i,casting());
        p.kind = "roam"; gait(p); p.role = p.from = p.gait; p.speed = p.pace; roam(p);
        if (p.route.length) p.heading = p.seen = Math.atan2(p.route[0]-p.x,p.route[1]-p.z);
        return true;
      }
      return pose(q[0], q[1]);
    }
    if (!metres) return false;
    let k = random() * metres, e = roads[0]; for (const o of roads) { k -= o.length; if (k <= 0) { e = o; break; } }
    const s = between(3, e.length - 3), side = open(e, 1) && open(e, -1) ? (random() < 0.5 ? 1 : -1) : open(e, 1) ? 1 : -1, sense = random() < 0.5 ? 1 : -1, lat = e.half + between(1.4, 2.6), q = along(e, s, side, lat), x = q.x, z = q.z, d = Math.hypot(x - f.x, z - f.z);
    if (d > R || d < 27 || !unseen(x, z) || !room(x, z, 1.1) || !pave(x, z) || !clear(x, z, .36)) return false;
    if (random() < 0.13) return pose(x, z);
    const i = free(); if (i < 0) return false; const p = list[i], h = Math.atan2(point.dx * sense, point.dz * sense); reset(p, i, x, z, h); outfit(p, i, casting()); p.kind = "walk"; gait(p); p.role = p.from = p.gait; p.speed = p.pace; enter(p, e, sense, side * sense, s, lat);
    if (p.gait !== "jog" && random() < 0.24) { const j = free(); if (j >= 0) { const b = list[j], t = lat + (lat > e.half + 2 ? -0.72 : 0.72), r = along(e, s + 0.12, side, t), bx = r.x, bz = r.z; if (unseen(bx,bz) && room(bx,bz,.7) && pave(bx,bz) && clear(bx, bz, .36)) { reset(b, j, bx, bz, h); outfit(b, j, pick(others)); b.kind = "walk"; const same = crowd.pace(b.who, "walk", b.size); b.gait = b.role = b.from = "walk"; b.rate = p.pace / same; b.pace = p.pace; b.speed = p.pace; enter(b, e, sense, side * sense, s + 0.12, t); } else idle.push(j); } }
    return true;
  }
  function pose(x: number, z: number) { // Somebody, or a couple, standing.
    const r = random(), h = between(-3.1, 3.1);
    if (r < 0.46) { // Talking.
      if (idle.length < 2) return false; const R = .61; const dx = Math.sin(h)*R, dz = Math.cos(h)*R;
      const a = stand(x+dx,z+dz,wrap(h+Math.PI),"talk",pick(others));
      if (a < 0) return false;
      if (stand(x-dx,z-dz,h,"listen",pick(others)) < 0) { list[a].on = false; idle.push(a); return false; }
      return true;
    }
    if (r < 0.66) { let best = null, d = 170; for (const o of heroes) { const q = Math.hypot(o.x - x, o.z - z); if (q < d && q > o.radius * 0.9 && o.height > 9) { d = q; best = o; } } if (best) return stand(x, z, Math.atan2(best.x - x, best.z - z), "photo", random() < 0.6 ? W("turista") : pick(others), 1) >= 0; }
    return r < 0.82 ? stand(x, z, h, "look", pick(others), 1, between(20, 70)) >= 0 : r < 0.92 ? stand(x, z, h, "call", pick(others), 1, between(25, 80)) >= 0 : stand(x, z, h, random() < 0.5 ? "arms" : "wait", random() < 0.3 ? W("policia") : pick(others), 0, between(20, 60)) >= 0;
  }
  // Use clear standing places under a real roof. Only recruit people
  // already on the same stretch of pavement and with a direct route.
  function seekCover() {
    for (const s of paths.fixtures) {
      if (s.kind !== "metrobus" && s.kind !== "parabus_reforma") continue;
      if (Math.abs(s.x-g.focus.x) > 110 || Math.abs(s.z-g.focus.z) > 110) continue;
      const f = s.kind === "metrobus" ? .54 : 1.02;
      for (const r of [-1.35,0,1.35]) {
        const x = s.x + (Math.sin(s.rot)*f+Math.cos(s.rot)*r)*s.scale;
        const z = s.z + (Math.cos(s.rot)*f-Math.sin(s.rot)*r)*s.scale;
        if (!room(x,z,.85) || !clear(x,z,.37) || !pave(x,z) ||
            list.some(p => p.on && p.shelter && (p.cx-x)**2+(p.cz-z)**2 < 1)) continue;
        for (const p of list) {
          if (!p.on || p.prop || p.shelter || p.kind === "stand" || p.hop) continue;
          const d = (p.x-x)**2 + (p.z-z)**2;
          if (d > 225 || !direct(p.x,p.z,x,z)) continue;
          p.cx = x; p.cz = z; p.shelter = s; p.route.length = 0;
          return;
        }
      }
    }
  }
  const closeCount = () => {
    let count = 0;
    for (const p of list) if (p.on && radius2(p) <= 625) count++;
    return count;
  };
  let goal = 0;
  function startWalker(e: Edge, s: number, side: number, lat: number, x: number, z: number) {
    g.graph.at(e,s,point);
    const sense = random()<.5 ? -1 : 1, i=free(), p=list[i];
    reset(p,i,x,z,Math.atan2(point.dx*sense,point.dz*sense));
    outfit(p,i,casting()); p.kind="walk"; gait(p);
    p.role=p.from=p.gait; p.speed=p.pace;
    enter(p,e,sense,side*sense,s,lat);
    return p;
  }
  // Project onto each nearby street first. Sampling a whole edge by length
  // almost never lands on the visible part of a long block.
  function sidewalks(initial: boolean) {
    const f = g.focus, sx = initial ? Math.sin(g.heading) : ahead.x, sz = initial ? Math.cos(g.heading) : ahead.z;
    const cone = Math.tan(g.camera.fov * Math.PI/360) * g.camera.aspect;
    const candidates = [];
    for (const e of g.graph.around(f.x,f.z,30)) {
      if (!usable(e) || e.cls < 2 || e.walk & 8) continue;
      const near = g.graph.nearest(f.x,f.z,26, road => road === e);
      if (!near) continue;
      for (const side of [1,-1]) {
        if (!open(e,side)) continue;
        for (let s = Math.max(3,near.along-24)+random()*2; s < Math.min(e.length-3,near.along+24); s+=2.35) {
          const lat = e.half + between(.94,2.15), {x,z} = along(e,s,side,lat);
          const dx=x-f.x, dz=z-f.z, d2=dx*dx+dz*dz;
          if (d2<32 || d2>550 || !unseen(x,z)) continue;
          const depth = dx*sx+dz*sz, across = Math.abs(dx*sz-dz*sx);
          const view = depth>0 && across < (depth+3)*cone;
          candidates.push({x,z,e,s,side,lat,score:(view ? 0 : depth>0 ? 650 : 1300)+d2+random()*130});
        }
      }
    }
    let remaining = goal-closeCount();
    let chores = initial && g.time !== "noche" && g.mode !== "drive" ? 3 : 0;
    for (const c of candidates.sort((a,b)=>a.score-b.score)) {
      if (!idle.length || remaining<=0) break;
      const {x,z,e,s,side,lat}=c;
      if (!pave(x,z) || !room(x,z,1.85) || !clear(x,z,.56) || g.arrivals?.reserved(x,z,.5)) continue;
      if (initial && g.collider.sweep(f.x,f.z,x,z,1.4)<.98) continue;
      if (remaining>1 && random()<.24 && pose(x,z)) { remaining=goal-closeCount(); continue; }
      const p = startWalker(e,s,side,lat,x,z), sense = p.sense;
      if (chores && p.gait !== "texting" && p.gait !== "jog") {
        const dx=point.dx*sense, dz=point.dz*sense;
        const bx=x-dx, bz=z-dz;
        if (chores===3 && pave(bx,bz) && clear(bx,bz,.36) && room(bx,bz,.86)) {
          p.chore="dog"; p.pet={x:bx,z:bz,angle:p.heading,stride:0};
          chores--;
        } else if (chores===2) {
          p.chore="bag"; chores--;
        } else if (chores===1 && clear(x+dx*.6,z+dz*.6,.62) && pave(x+dx*.6,z+dz*.6)) {
          p.chore="sweep"; p.kind="stand"; p.still=p.from=p.role="cook";
          p.stay=38; p.speed=0; chores--;
        }
      }
      remaining--;
    }
  }

  // On arrival the visible side of a plaza may be across a wide
  // roundabout, beyond the near-side pavement pass. Sample the paving
  // itself, including paths which don't have an edge on the road graph.
  function footfall() {
    const f = g.focus, sx = Math.sin(g.heading), sz = Math.cos(g.heading);
    const width = Math.min(1.2, Math.tan(g.camera.fov*Math.PI/360)*g.camera.aspect);
    const limit = Math.min(idle.length, Math.round(Math.sqrt(target)*1.2));
    const cutoff = idle.length-limit;
    for (let i = 0; i < limit*9 && idle.length > cutoff; ++i) {
      const forward = between(11,42), side = between(-.95,.95) * (forward+2) * width;
      const x = f.x+sx*forward-sz*side, z = f.z+sz*forward+sx*side;
      if ((x-f.x)**2 + (z-f.z)**2 > 45**2 || !pave(x,z) || !clear(x,z,.54) ||
          !room(x,z,2) || g.arrivals?.reserved(x,z,.5) || g.collider.sweep(f.x,f.z,x,z,1.45)<.99) continue;
      const street = g.graph.nearest(x,z,16,usable);
      if (street) {
        const { edge:e, dx, dz, along } = street;
        const across = (z-street.z)*dx - (x-street.x)*dz;
        const flank = across>0 ? 1 : -1, lat = Math.abs(across);
        if (open(e,flank) && lat>e.half+.5 && lat<e.half+3.3 && along>3 && along<e.length-3) {
          if (random()<.14) stand(x,z,Math.atan2(dz*flank,-dx*flank),"wait",pick(others),0,between(14,49));
          else startWalker(e,along,flank,lat,x,z);
          continue;
        }
      }
      if (random()<.45 && pose(x,z)) continue;
      // Start a crossing of a paved square on a clear, continuous path.
      const h = between(-Math.PI,Math.PI), d = between(5,14);
      const tx = x+Math.sin(h)*d, tz = z+Math.cos(h)*d;
      if (!pave(tx,tz) || !clear(tx,tz) || !direct(x,z,tx,tz)) continue;
      const id = free(), p = list[id];
      reset(p,id,x,z,h); outfit(p,id,casting());
      p.kind = "roam"; gait(p); p.role = p.from = p.gait; p.speed = p.pace;
      p.route.push(tx,tz);
    }
  }

  // A driver can leave an entire block behind in seconds. Keep some of
  // the same crowd budget on the approaching pavements. After the cut,
  // admit a walker only beyond the far edge of the crowd shader's fade.
  const lookout = { x: 0, z: 0, heading: 0 };
  let placedX = Infinity, placedZ = Infinity;
  const sidewalk = (e: Edge) => usable(e) && !(e.walk & 8) && e.length > 13;
  function approaching(distance: number, initial: boolean, offset = 0) {
    const f = g.focus, at = g.missionDrive?.metres;
    if (at === undefined) {
      const angle = g.heading + offset;
      lookout.x = f.x + Math.sin(angle) * distance;
      lookout.z = f.z + Math.cos(angle) * distance;
    } else {
      // The bend shortens the straight-line distance. Look farther down
      // the next street so the crowd is in place before the camera turns.
      let s = at + distance;
      sample(s, lookout);
      if (!initial && s < totalMetres) {
        const short = distance - Math.hypot(lookout.x-f.x, lookout.z-f.z);
        if (short > 3) { s += short * 1.3; sample(s, lookout); }
      }
      if (s > totalMetres) {
        lookout.x += Math.sin(lookout.heading) * (s-totalMetres);
        lookout.z += Math.cos(lookout.heading) * (s-totalMetres);
      }
    }
    const road = g.graph.nearest(lookout.x, lookout.z, 12, sidewalk);
    if (!road) return false;
    const e = road.edge, first = random() < .5 ? -1 : 1;
    for (let k = 0; k < 6; k++) {
      const side = k % 2 ? -first : first;
      if (!open(e,side)) continue;
      const s = road.along + (k < 2 ? 0 : (k < 4 ? 4 : -4));
      if (s < 6 || s > e.length-6) continue;
      const lat = e.half + between(.95,2.12), { x, z } = along(e,s,side,lat);
      if (!initial && ((x-eye.x)**2 + (z-eye.z)**2 < 108**2 || radius2(spot) > 122**2)) continue;
      if (!pave(x,z) || !pave(x+point.dx,z+point.dz) || !pave(x-point.dx,z-point.dz) ||
          !room(x,z,3.1) || !clear(x,z,.48) || g.arrivals?.reserved(x,z,.5)) continue;
      if (random() < .27 && pose(x,z)) return true;
      startWalker(e,s,side,lat,x,z);
      return true;
    }
    return false;
  }

  function replenish(initial: boolean) {
    target = density();
    const f = g.focus, spacing = Math.max(4.5, 110 / Math.max(3, target * .42));
    const advanced = Math.hypot(f.x-placedX,f.z-placedZ);
    const driving = g.mode === "drive" && (initial || g.speed > 1 && advanced >= spacing);
    // Feed both sidewalks as a car moves through the city. A sprint can
    // pass several sampling intervals between crowd updates. Only reuse
    // slots behind the camera, never people the player can still see.
    const batch = driving && !initial ? Math.min(g.quality.mobile ? 3 : 5,
      1 + Math.floor(advanced / spacing)) : 0;
    let recycle = batch;
    if (!initial && g.mode === "walk" && g.speed >= .5 && closeCount() < goal) recycle = 2;
    let active = 0; idle.length = 0;
    for (let i = 0; i < N; i++) {
      const p = list[i];
      if (recycle && p.on && !p.prop && radius2(p)>50**2 && unseen(p.x,p.z)) {
        p.on = false; recycle--;
      }
      if (initial || (active >= target && unseen(p.x,p.z))) p.on = false;
      if (p.on) active++; else idle.push(i);
    }
    if (active >= target) return;
    idle.length = target - active;
    hidden = !initial;
    goal = Math.min(target, Math.round(Math.sqrt(N) * (g.quality.mobile ? 1.48 : 1.57)));
    if (g.time === "noche") goal = Math.ceil(goal*.66);
    if (driving) {
      if (initial) {
        for (let d = 24; d <= 118 && idle.length; d += spacing) approaching(d,true);
      } else {
        // Fan out a few samples to the next intersections, before a turn.
        for (let i = 0; i < batch && idle.length; i++) {
          const angle = i < 2 ? 0 : (i % 2 ? 1 : -1) * (.14 + random() * .37);
          approaching(i % 2 ? 118 : 112,false,angle);
        }
      }
      placedX = f.x; placedZ = f.z;
    }
    if (initial) waitForPesero();
    gather();
    if (idle.length && closeCount()<goal) sidewalks(initial);
    if (initial && idle.length && g.mode !== "drive") footfall();
    if (idle.length) {
      // The focus and loaded paving stay fixed during this batch of attempts.
      const f = g.focus, roads = g.graph.around(f.x, f.z, 105).filter(usable);
      let metres = 0, area = 0;
      for (const e of roads) metres += e.length;
      for (const q of grounds.values()) if (Math.abs(q.x - f.x) < 340 && Math.abs(q.z - f.z) < 340) area += q.area;
      const plazas = Math.min(.62, area / (area + metres * 5 + 1));
      const tries = initial ? target*8 : Math.min(18, 5 + (Math.abs(g.speed) | 0));
      for (let n = 0; n < tries && idle.length; n++) arrive(roads, metres, plazas);
    }
    hidden = true;
  }
  // Step along the street normal, even when the player honks across a corner.
  // People attached to a bench or stall stay put.
  function startle(p: Person) {
    p.alertCooldown = between(4,8);
    if (random() < .55) { p.look = between(.45,1.1); return; }
    let e = p.edge;
    if (e && !p.route.length) g.graph.at(e, p.s, point);
    else {
      const street = g.graph.nearest(p.x, p.z, 16, usable);
      if (!street) return;
      e = street.edge;
      point.x = street.x; point.z = street.z; point.dx = street.dx; point.dz = street.dz;
    }
    const offset = (p.z - point.z) * point.dx - (p.x - point.x) * point.dz;
    const side = offset === 0 ? p.own * p.sense : Math.sign(offset);
    if (!open(e, side) || Math.abs(offset) > e.half + 3) return;
    const dx = -point.dz * side, dz = point.dx * side;
    const x = p.x + dx, z = p.z + dz;
    if (!clear(x, z) || (pave(p.x, p.z) && !pave(x, z))) return;
    p.startle = between(.38,.7); p.dx = dx; p.dz = dz;
  }

  // Look for a shallow, walkable line around a trunk or a stall. Hold it
  // for a stride so we pass the obstruction before aiming back at the path.
  function steer(p: Person, tx: number, tz: number) {
    const length = Math.min(2.1, 1.35 + p.speed * .3);
    const x = p.x + tx*length, z = p.z + tz*length;
    const camera = g.mode === "walk" && (p.x-eye.x)**2 + (p.z-eye.z)**2 < 100;
    if (clear(x,z,.45) && clear((x+p.x)*.5,(z+p.z)*.5,.42) && (p.hop || pave(x,z)) &&
        (!camera || cameraGap(x,z) > 3.24)) return;
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? -p.side : p.side;
      const f = i < 2 ? .866 : i < 4 ? .5 : 0, r = side * (i < 2 ? .5 : i < 4 ? .866 : 1);
      const dx = tx*f - tz*r, dz = tz*f + tx*r;
      const ax = p.x+dx*length, az = p.z+dz*length;
      if (!clear(ax,az,.4) || !clear((p.x+ax)*.5,(p.z+az)*.5,.39)) continue;
      if ((!p.hop && !pave(ax,az)) || (camera && cameraGap(ax,az) < 3.24)) continue;
      p.side = side; p.dx = dx; p.dz = dz; p.detour = 1.05 / p.pace;
      return;
    }
  }

  // A walker circling a blocked target can have normal foot speed but make
  // no headway. Find a way out from their actual location, keeping the slot.
  function progress(p: Person, dt: number) {
    if (p.kind === "stand" || p.pause || p.look || p.dodge > 0 || p.startle > 0 ||
        (p.x-p.lastX)**2 + (p.z-p.lastZ)**2 > 1.4**2) {
      p.lastX = p.x; p.lastZ = p.z; p.stuck = 0;
      return;
    }
    p.stuck += dt;
    if (p.stuck < 2.65 || p.y <= .1) return;
    // Stop to look around before reversing, instead of pacing against the obstacle.
    rest(p, 1.2);
    p.stuck = p.hop = p.detour = 0; p.shelter = undefined; p.route.length = 0;
    p.cx = p.lastX = p.x; p.cz = p.lastZ = p.z;
    const road = p.kind === "walk" && g.graph.nearest(p.x,p.z,16,e => e === p.edge);
    if (road && road.distance > road.edge.half && road.distance < road.edge.half + 5) {
      const side = (p.z-road.z)*road.dx - (p.x-road.x)*road.dz > 0 ? 1 : -1;
      const lat = Math.max(road.edge.half+.85,road.distance);
      const back = along(road.edge, road.along - p.sense*1.6, side, lat);
      if (open(road.edge,side) && pave(back.x,back.z) && clear(back.x,back.z,.36)) {
        p.sense *= -1; p.own = p.sense*side; p.s = road.along; p.lat = lat;
        return;
      }
    }
    p.kind = "roam"; p.edge = null; roam(p);
  }

  function canStep(p: Person, x: number, z: number, ground: boolean) {
    if (!clear(x,z,.34,p.role === "sit" ? p.prop : undefined)) return false;
    if (!ground) return true;
    const y = g.collider.floor(x,z,p.y);
    if (p.kind !== "stand" && (Math.abs(y-p.y) > .35 || (y <= .1 && (!p.hop || p.pause)))) return false;
    if (p.hop && p.y <= .1 && y > .1) p.hop = 0;
    p.y = y;
    return true;
  }

  // When the player takes a stopped car, its driver steps out on the
  // boarding side, calls after it, then joins the ordinary foot traffic.
  // Reuse a crowd slot and only show an exit onto connected pavement.
  g.on("take", (from: { x:number; z:number }) => {
    const car = g.focus;
    for (const p of list) {
      if (p.on && !p.prop && !p.hop && radius2(p)<12**2 && !p.startle) p.look=between(.65,1.5);
    }
    const dx=from.x-car.x, dz=from.z-car.z;
    const side = dx*Math.cos(g.heading)-dz*Math.sin(g.heading) > 0 ? 1 : -1;
    const sx=side*Math.cos(g.heading), sz=-side*Math.sin(g.heading);
    let i=list.findIndex(p=>!p.on);
    if (i<0) i=list.findIndex(p=>!p.prop && radius2(p)>55**2 &&
      (p.x-eye.x)*ahead.x+(p.z-eye.z)*ahead.z<0);
    if (i<0) return;
    for (let step=0; step<=5; step+=.5) {
      const x=from.x+sx*step, z=from.z+sz*step;
      if (step && paths.vehicle(x,z,.32)) break;
      if (!pave(x,z) || !clear(x,z,.4) || g.arrivals?.reserved(x,z,.5) ||
          g.collider.sweep(from.x,from.z,x,z,1.4)<.99 ||
          list.some(p=>p.on && (p.x-x)**2+(p.z-z)**2<.82**2)) continue;
      const p=list[i];
      reset(p,i,x,z,Math.atan2(car.x-x,car.z-z));
      outfit(p,i,pick(others));
      p.kind="stand"; p.still="wave"; p.role=p.from="arms";
      p.stay=p.look=p.alertCooldown=2.2;
      break;
    }
  });

  let held = false, arrival = true, inShift = false;
  g.on("teleport", () => { arrival = true; });
  let lastX = 1e9, lastZ = 1e9, clock = 0, turn = 0;
  const cellSize = 3, cells = new Map<number, number>(), next = new Int16Array(N);

  return {
    name: "pedestrians",
    update(dt) {
      if (dt <= 0) return; const f = g.focus, cam = g.camera; paths.traffic();
      if (g.mode === "title") { eye.set(f.x, 0, f.z); ahead.set(Math.sin(g.heading), 0, Math.cos(g.heading)); } else { eye.copy(cam.position); cam.getWorldDirection(ahead); ahead.y = 0; ahead.normalize(); }
      const travelX = f.x - lastX, travelZ = f.z - lastZ;
      // Orizaba's walking title is on the other carriageway. The initial
      // cut to the bike is close enough that distance alone misses it.
      const stride = Math.hypot(travelX, travelZ), jump = arrival || stride > 90 || (g.missionDrive?.kind === "turno" && !inShift);
      inShift = g.missionDrive?.kind === "turno";
      if (jump || (clock -= dt) < 0) {
        clock = .25; arrival = false;
        if (paths.sync()) {
          nearby();
          for (const p of list) if (p.on && p.prop) {
            const old = p.prop;
            p.prop = paths.fixtures.find(s => s.kind === old.kind && s.x === old.x && s.z === old.z);
            if (!p.prop) p.on = false;
          }
        }
        replenish(jump);
        if (wetness.value > .55) seekCover();
      }
      lastX = f.x; lastZ = f.z;
      if (turn++ % 4 === 0 || jump) {
        cells.clear();
        // Prepend in reverse so each cell still yields ascending slot IDs.
        // Passing corrections depend on the order of the previous ones.
        for (let i = N - 1; i >= 0; i--) {
          const p = list[i]; if (!p.on) continue;
          const key = Math.floor(p.x / cellSize)*65536 + Math.floor(p.z / cellSize);
          next[i] = cells.get(key) ?? -1;
          cells.set(key, i);
        }
      }
      const drive = g.mode === "drive", hx = Math.sin(g.heading), hz = Math.cos(g.heading), low = g.quality.tier === "low"; contact.begin();
      const ease = 1 - Math.exp(-6 * dt), brake = 1 - Math.exp(-11 * dt);
      const speedEase = 1 - Math.exp(-8 * dt), turnEase = 1 - Math.exp(-12 * dt);
      const passing = g.mode === "walk" && !jump && stride > 1.8 * dt;
      const fx = passing ? travelX / stride : 0, fz = passing ? travelZ / stride : 0;
      const horn = drive && prefs.horn && !held, siren = playerSiren(g) && g.speed > 1;
      held = drive && prefs.horn;
      for (let i = 0; i < N; i++) {
        const p = list[i]; if (!p.on) { crowd.place(i, 0, 0, 0, 0, 1, 2, false); continue; }
        const rx = p.x - f.x, rz = p.z - f.z, away = Math.hypot(rx, rz), front = (p.x - eye.x) * ahead.x + (p.z - eye.z) * ahead.z > 0;
        if ((p.role === "sit" && away > (low ? 59 : g.quality.tier === "medium" ? 87 : 120)) || away > 125 || (away > 80 && !front && p.kind !== "stand")) { p.on = false; crowd.place(i, 0, 0, 0, 0, 1, 2, false); continue; }
        // The car of the player: out of the way.
        if (p.dodge > 0) p.dodge -= dt; else if (!p.prop && drive && g.speed > 2.5 && away < 34) { const lead = rx * hx + rz * hz, off = rx * -hz + rz * hx; if (lead > -1 && lead < 5 + g.speed * 1.15 && Math.abs(off) < 2.3) { const s = off >= 0 ? 1 : -1; p.dodge = between(.56,.86); p.dx = -hz * s; p.dz = hx * s; } }
        p.alertCooldown = Math.max(0, p.alertCooldown - dt);
        p.startle = p.dodge > 0 ? 0 : Math.max(0, p.startle - dt);
        const unit = g.pursuit?.unit;
        if (unit && !p.prop && !p.alertCooldown && (p.x-unit.x)**2+(p.z-unit.z)**2 < 11**2) startle(p);
        if (!p.prop && p.dodge <= 0 && p.alertCooldown === 0 && away < 14 &&
          (horn || (siren && rx * hx + rz * hz > 0 && rx * travelX + rz * travelZ > 0))) startle(p);
        // Predict the crossing before anyone has to stop in a running pose.
        // Latch the side of the pass until the step finishes.
        if (passing && !p.prop && !p.hop && !p.pause && away < 10 && !p.startle && !p.alertCooldown) {
          const along = rx * fx + rz * fz, side = rz * fx - rx * fz;
          const eta = along / Math.max(2, stride / dt - p.vx * fx - p.vz * fz);
          const crossing = side + (p.vz * fx - p.vx * fz) * eta;
          if (eta > 0 && eta < 1.25 && Math.abs(crossing) < 1.75 && Math.abs(side) < 2.5) {
            const sign = (Math.abs(side) < .25 ? crossing : side) < 0 ? -1 : 1;
            const dx = -fz * sign, dz = fx * sign;
            if (pave(p.x + dx, p.z + dz) && clear(p.x + dx, p.z + dz, .4)) {
              p.dx = dx; p.dz = dz; p.startle = .82; p.alertCooldown = 1.4;
            }
          }
        }
        const reacting = p.dodge > 0 || p.startle > 0;
        let want = 0, tx = 0, tz = 0;
        p.look = Math.max(0,p.look-dt);
        p.detour = Math.max(0,p.detour-dt);
        p.pause = Math.max(0,p.pause-dt);
        if (reacting) { p.detour = 0; want = p.dodge > 0 ? 2.65 : 1.38; tx = p.dx; tz = p.dz; act(p, p.dodge > 0 ? "jog" : "walk"); }
        else if (p.kind !== "stand") {
          if (!p.pause && !p.look) carrot(p, p.pace * dt);
          tx = p.cx - p.x; tz = p.cz - p.z;
          const d = Math.hypot(tx, tz);
          if (d > 1e-3) { tx /= d; tz /= d; }
          // Stop on the pavement before crossing. Check for passing cars
          // again as the wait expires. Reset the latch on the opposite kerb.
          if (p.kind === "walk" && p.route.length && !p.hop && !p.pause && p.y > .1 && !pave(p.x+tx*.9,p.z+tz*.9)) {
            p.hop = 1; p.signal = paths.signal(p.x,p.z); rest(p, between(1.2,4.6));
          }
          if (p.hop && !p.pause && p.y > .1) {
            if (!p.route.length) p.hop = 0;
            else {
              const signal = p.signal;
              const carsGo = signal && signalPhase(signal.x,signal.z,Math.atan2(tz,-tx),env.uTime.value) !== "red";
              if (carsGo || paths.vehicle(p.x+tx*2,p.z+tz*2,2.7)) p.pause = .48;
            }
          }
          if (!p.pause && !p.look && d > .03) {
            want = Math.min(p.pace, d * 3.4);
            if (!p.detour && (turn+i)%7 === 0 && !(p.route.length === 2 && d < .7)) steer(p,tx,tz);
            if (p.detour) { tx = p.dx; tz = p.dz; want = p.pace; }
          }
          // A slowed jog freezes with both knees flexed. Blend to an
          // upright walk before waiting, including on the way out of a dodge.
          const slowing = p.gait === "jog" && p.speed < (p.role === "jog" ? 1.45 : 1.85);
          act(p, (want > .2 && (p.speed > .12 || p.stuck < .5)) || p.speed > .32
            ? slowing ? "walk" : p.gait : p.pause ? p.still : "wait");
        }
        else {
          const call = p.hail;
          if (call && call.age < HAIL_INTERVAL) call.age += dt;
          if (call && call.age < 1.75) {
            if (p.role !== "wave") {act(p,"wave"); p.frame=0;}
          } else act(p,p.still);
          if ((p.stay -= dt) < 0 && (!call || call.age > HAIL_WAIT)) leaveStand(p);
        }
        // Keep strides locked to travelled distance. Give the ordinary
        // walk a smaller range of paces and soften abrupt changes of aim.
        const natural = detailedStreets && !p.hop && !reacting;
        if (natural && want > 0 && p.gait !== "jog")
          want = Math.min(want, 1.15 + .34 * (p.size-.9)/.24 + .09*Math.sin(i*7.1));
        // Predict where paths meet. A same-speed companion needs no passing
        // correction. Head-on pairs both keep right when exactly aligned.
        let sx = 0, sz = 0;
        if (away < 70 && want > 0) {
          const cx = Math.floor(p.x / cellSize), cz = Math.floor(p.z / cellSize);
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
            for (let j = cells.get((cx+a)*65536 + cz+b) ?? -1; j >= 0; j = next[j]) {
              const o = list[j];
              if (j === i || !o.on) continue;
              const ex = o.x-p.x, ez = o.z-p.z, q = ex*ex + ez*ez;
              if (q > 9 || q < 1e-6) continue;
              if (q < .75**2) {
                const d = Math.sqrt(q), push = (.75 - d) * 6 / d;
                sx -= ex*push; sz -= ez*push;
              }
              const ahead = ex*tx + ez*tz, closing = want - o.vx*tx - o.vz*tz;
              if (ahead <= 0 || closing < .1 || ahead > closing*1.25 + .55) continue;
              const lateral = ez*tx - ex*tz, eta = Math.max(0, (ahead-.55)/closing);
              const miss = lateral + (o.vz*tx - o.vx*tz)*eta;
              if (Math.abs(miss) >= .95) continue;
              const risk = (1 - Math.abs(miss)/.95) * (1 - eta/1.25);
              const pass = (miss > .06 ? -1 : 1) * risk * 1.6;
              sx -= tz*pass; sz += tx*pass;
              want *= 1 - risk*.8;
            }
        }
        if (g.mode === "walk" && away < 2.1) {
          const d = Math.max(away,.05), force = (2.1-d)*1.2;
          sx += rx/d*force; sz += rz/d*force;
        }
        // Move around the camera boom before close clipping is needed.
        // Allow time for lateral acceleration when crossing the edge of the view.
        if (g.mode === "walk" && away < 9 && !p.pause &&
            (cameraGap(p.x,p.z) < 3.24 || cameraGap(p.x + .45*p.vx, p.z + .45*p.vz) < 3.24)) {
          const side = (p.x-eye.x)*ahead.z - (p.z-eye.z)*ahead.x > 0 ? 1 : -1;
          sx += ahead.z*side*1.35; sz -= ahead.x*side*1.35;
        }
        const live = p.kind !== "stand" || reacting;
        let gx = want ? tx*want + sx : 0, gz = want ? tz*want + sz : 0;
        // On a U-turn, plant a foot and turn before setting off again.
        // Emergency steps out of the way of a car still take priority.
        const pivot = !reacting && want > 0 && gx*Math.sin(p.heading) + gz*Math.cos(p.heading) < 0;
        if (pivot) { p.seen = Math.atan2(gx,gz); gx = gz = 0; }
        const k = reacting || p.pause ? brake : ease;
        p.vx += (gx-p.vx)*k; p.vz += (gz-p.vz)*k;
        const ox = p.x, oz = p.z, x = ox+p.vx*dt, z = oz+p.vz*dt;
        // Test each accepted step, including the slide and the old position.
        // The last one can go stale after streaming or a vehicle arriving.
        const ground = live || (turn+i)%6 === 0;
        if (canStep(p,x,z,ground)) { p.x = x; p.z = z; }
        else if (live && x !== ox && canStep(p,x,oz,true)) { p.x = x; p.vz = 0; }
        else if (live && z !== oz && canStep(p,ox,z,true)) { p.z = z; p.vx = 0; }
        else if (live && clear(ox,oz,.34)) { p.vx = p.vz = 0; }
        else { p.on = false; crowd.place(i,0,0,0,0,1,2,false); continue; }
        // The dog follows the owner's path on a loose one-metre lead.
        if (p.pet) {
          const dog=p.pet, dx=p.x-dog.x, dz=p.z-dog.z, d=Math.hypot(dx,dz);
          if (d>.96) {
            const step=Math.min(d-.96,dt*3), x=dog.x+dx*step/d, z=dog.z+dz*step/d;
            if (clear(x,z,.23) && (p.hop || pave(x,z))) {
              dog.x=x; dog.z=z; dog.stride+=step*6;
              dog.angle+=wrap(Math.atan2(dx,dz)-dog.angle)*ease;
            } else if (d>1.6) {
              dog.x=ox; dog.z=oz;
            }
          }
        }
        const moved = Math.hypot(p.x - ox, p.z - oz) / dt;
        p.speed += (moved - p.speed) * speedEase;
        if (!pivot && live && moved > .12) p.seen = Math.atan2(p.vx, p.vz);
        const facing = p.hail && p.hail.age < 2.2 ? p.hail.bearing :
          p.look ? Math.atan2(-rx,-rz) : p.seen;
        const yaw = wrap(facing-p.heading) * (reacting ? turnEase : ease);
        const limit = (reacting ? 5 : natural ? 2.78 : 3.4)*dt;
        p.heading = wrap(p.heading + Math.max(-limit, Math.min(limit, yaw)));
        progress(p,dt);
        const c = crowd.clip(p.who,p.role);
        p.frame += dt * c.fps * (c.speed ? moved / (c.speed * crowd.bodies[p.who].hip * p.size) : 1);
        if (p.mix > 0) {
          const old = crowd.clip(p.who,p.from);
          p.old += dt * old.fps * (old.speed ? moved / (old.speed * crowd.bodies[p.who].hip * p.size) : 1);
        }
        if (p.mix > 0) p.mix = Math.max(0,p.mix-dt*(natural ? 3.65 : 4.8));
        const lens = away * (cam.fov/60);
        // Keep the two actors' silhouettes distinct during the short reverse
        // angle. Walkers continue on their paths behind the camera cut.
        const shot = g.portraitSpace ?? g.audienceSpace;
        const visible = away > (g.handoff ? 7 : .75) &&
          (!shot || (p.x-shot.x)**2 + (p.z-shot.z)**2 > shot.radiusSq) &&
          cameraGap(p.x,p.z) > .72 && (p.x-eye.x)**2 + (p.z-eye.z)**2 > 2.56;
        crowd.pose(i,p.role,p.frame,p.from,p.old,p.mix*p.mix*(3-2*p.mix));
        const width = detailedStreets ? .97 + (p.width-1.)*.76 : p.width;
        crowd.place(i,p.x,p.y,p.z,p.heading,p.size,lens < (low ? 6 : 15) ? 0 : lens < (low ? 26 : 45) ? 1 : 2,visible,width);
        if (visible && away < 45) contact.put(p.x,p.y,p.z,.85*p.size);
      }
      contact.end(); crowd.flush();
    },
  };
}
