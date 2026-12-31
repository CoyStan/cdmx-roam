// The rest of the drivers. They follow the lanes of the street graph, keep their
// distance, stop at red lights and take turns at the junctions.
import { inLoadingBay } from "../world/orizaba";
import { curbStop, type Pickup } from "./stops";
import { createNeveria, scoopPaint } from "./neveria";
import { createRaceParking } from "./parking";
import { createCourtesy } from "./courtesy";
import * as Furniture from "../world/furniture";
import { prefs } from "../ui/state";
import { env, detailedStreets } from "../core/env";
import { PROP, type Chunk, type Edge, type Game, type System } from "../core/types";
import type { Car, Fleet, PaintTone } from "./fleet";
import { pickTone } from "./fleet";
import { clamp, wrap } from "./body";
import { laneOffset } from "./place";
import { busLane, degree, follow, index, junction, lanePiece, type Piece } from "./route";

export type Driver = {
  car: Car; path: Piece[]; s: number; // The front axle runs along the path, the body trails behind it.
  v: number; pace: number; wait: number; halt: number; bus: boolean; offX: number; offZ: number; hurt: number; horn: number; go: boolean; asked: number; id: number; red: boolean;
  blocked: number; yieldFor: number; pull: number;
  pickup?: Pickup; nextPickup?: number;
  hx: number; hz: number; blocker: Car | null; holds: Hold[]; claim?: Hold;
};
const pt = { x: 0, z: 0, dx: 0, dz: 0 }, q2 = { x: 0, z: 0, dx: 0, dz: 0 };
// Entry is revocable until the front axle moves onto the first curve.
// A divided road can have several curves within the same junction.
type Hold = {
  d: Driver; k: number; shapes: Float32Array[];
  entry: Piece | null; exit: Piece; rearLeft: number;
  // Metres until the rear clears each interior curve in a compound turn.
  clearAt?: number[];
};
type Signal = (x: number, z: number, rot: number, time: number) => string;

/** A scripted encounter reserves lanes during its launch cut. After that,
 * new arrivals use the open lanes and drivers remain on their own paths. */
type Reservation = {
  vehicle: Car;
  atCut?: boolean;
  clearOwnedLane?: boolean;
  lanes: readonly { x: number; z: number }[];
  occupied(x: number, z: number, parked: boolean): boolean;
  giveWay(x: number, z: number, from?: string, to?: string, junction?: number): boolean;
};
export const trafficReservations = new WeakMap<Fleet, Reservation>();

// Temporary curb clearance at tight taxi turns. Only affects future ambient
// parking. Drivers, cars already in view and the player's garage stay intact.
type TaxiZone = { x: number; z: number; radius: number };
const taxiZones = new WeakMap<Fleet, Set<TaxiZone[]>>();
export function reserveTaxiParking(fleet: Fleet, zones: readonly TaxiZone[]) {
  let held = taxiZones.get(fleet);
  if (!held) taxiZones.set(fleet, held = new Set());
  const ticket = [...zones];
  held.add(ticket);
  return () => {
    if (held.delete(ticket) && !held.size) taxiZones.delete(fleet);
  };
}

export function playerSiren(g: Game) {
  return g.mode === "drive" && prefs.siren && (g.vehicle === "patrulla_ssc" || g.vehicle === "bomberos" || g.vehicle === "ambulancia");
}

export async function createTraffic(g: Game, fleet: Fleet, busy = () => false): Promise<System> {
  index(g);
  let reservation: Reservation | undefined;
  const noCars: readonly Car[] = [];
  const drivers: Driver[] = [], cells = new Map<number, Car[]>(), pool: Car[][] = [], CELL = 14, key = (x: number, z: number) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL), inside = new Map<number, Hold[]>(), claims = new Map<number, Hold>();
  let clock = 0, serial = 0, pulse = 0, cursor = 0;
  const parked = new Map<string, Car>(), taken = new Set<string>(), high = g.quality.tier === "high", PARK = { low: 24, medium: 60, high: 110 }[g.quality.tier], PARK_R = { low: 90, medium: 130, high: 175 }[g.quality.tier];

  const neveria = createNeveria(g, parked);
  const courtesy = createCourtesy(g, drivers);
  const parking = createRaceParking(g, fleet);
  let greeting = false;
  g.on("horn", held => { if (held && g.mode === "drive" && !busy()) greeting = true; });
  g.on("sheet", () => { greeting = false; courtesy.reset(); });

  const mix = (e: Edge, r: number, r2: number): [string, PaintTone | undefined] => {
    const wide = e.cls <= 3;
    // Peseros share the wider local corridors. Keep motorbikes and
    // bicycles on slower streets where they can keep pace.
    if (wide && e.cls > 0 && e.length > 37 && e.lane >= 2.65 &&
        r >= .55 && r < .62 && fleet.kinds.pesero) return ["pesero", undefined];
    if (r >= .4 && r < .55 && e.cls >= 3) {
      if (r2 < .38 && fleet.kinds.moto) return ["moto", undefined];
      if (!wide && r2 >= .38 && r2 < .64 && fleet.kinds.ecobici) return ["ecobici", undefined];
    }
    if (r < 0.2) return ["taxi_rosa", undefined]; if (r < 0.4) return ["sedan", undefined]; if (r < 0.55) return ["hatch", undefined]; if (r < 0.75) return ["suv", undefined]; if (r < 0.82) return ["berlina", undefined];
    if (r < 0.865) return [r2 < 0.4 ? "vocho_clasico" : "vocho", undefined]; if (r < 0.905) return ["camioneta", ["#e4e3dd", 0]]; if (r < 0.955) return wide ? ["pesero", undefined] : ["suv", undefined]; if (r < 0.98) return ["patrulla_ssc", undefined];
    return ["deportivo", undefined];
  };
  let viewLength = 1, viewCos = 0;
  function visible(x: number, z: number) {
    const c = g.camera, e = c.matrixWorld.elements, dx = x - c.position.x, dz = z - c.position.z, d = Math.hypot(dx, dz);
    return -(dx * e[8] + dz * e[10]) / (d || 1) / viewLength > viewCos ? d : 1e9;
  }
  const crowd = (x: number, z: number, r: number, self?: Car) => { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const c of cells.get(i * 8192 + j) ?? noCars) if (c !== self && c.reach(x, z) < r) return true; return Math.hypot(g.focus.x - x, g.focus.z - z) < r + 2; };
  function drop(d: Driver) { leaveNode(d); const i = drivers.indexOf(d); if (i >= 0) { drivers[i] = drivers[drivers.length - 1]; drivers.pop(); } }
  function release(h: Hold) { const l = inside.get(h.k), i = l?.indexOf(h) ?? -1; if (l && i >= 0) { l.splice(i, 1); if (!l.length) inside.delete(h.k); } }
  function withdraw(d: Driver) {
    if (d.claim) { claims.delete(d.claim.k); d.claim = undefined; }
    d.asked = 0;
  }
  function leaveNode(d: Driver) { for (const h of d.holds) release(h); d.holds.length = 0; withdraw(d); }
  function pose(d: Driver) {
    const c = d.car, k = c.kind, wb = k.front - k.rear; c.x = d.hx - Math.sin(c.heading) * k.front; c.z = d.hz - Math.cos(c.heading) * k.front; void wb;
  }

  // Some arrival vehicles stand in a live lane. Plan around a fixed
  // obstruction before entering the road, without moving any parked car.
  const closed = new Set<number>();
  const laneKey = (e: Edge, dir: number, lane: number) => e.id * 16 + (dir > 0 ? lane : lane + 8);
  function avoid(x: number, z: number, car?: Car) {
    const n = g.graph.nearest(x, z, 12, e => e.cls <= 5);
    if (!n) return;
    const e = n.edge;
    for (const dir of [1, -1]) for (let i = 0; i < (dir > 0 ? e.fwd : e.back); i++) {
      const offset = laneOffset(e, dir, i), px = n.x - n.dz * offset, pz = n.z + n.dx * offset;
      if (car ? car.reach(px, pz) < 1.4 : Math.hypot(x - px, z - pz) < 2) closed.add(laneKey(e, dir, i));
    }
  }
  const pinch = (e: Edge) => !e.back && e.fwd === 3 && e.lane < 2.35;
  // Merge before a short connector so that the trailer has straightened
  // before the lane narrows and the queue waits back at the stop line.
  const narrow = (e: Edge) => pinch(e) || (!e.back && e.fwd === 3 && e.length < 17 &&
    g.graph.out[e.b].some(id => pinch(g.graph.edges[id])));
  function openLane(e: Edge, dir: number, lane: number) {
    const count = dir > 0 ? e.fwd : e.back;
    // On one-way streets the bake can compress three indicated lanes
    // into less than two car widths. Funnel traffic down the middle.
    if (narrow(e)) return lanePiece(e, dir, 1);
    for (let i = 0; i < count; i++) {
      if (lane >= i && !closed.has(laneKey(e, dir, lane - i))) return lanePiece(e, dir, lane - i);
      if (lane + i < count && !closed.has(laneKey(e, dir, lane + i))) return lanePiece(e, dir, lane + i);
    }
    return lanePiece(e, dir, lane);
  }

  // The title and free roam can have a live queue on a newly reserved
  // lane. At the cut only, replan uncommitted approaches at the preceding
  // junction. A car already on the lane or committed to its crossing has
  // no legal way to change lanes, so recycle just that driver.
  function prepareApproaches(route: Reservation) {
    const nodes = g.graph.nodes;
    let removed = false;
    for (let i = drivers.length - 1; i >= 0; --i) {
      const d = drivers[i];
      // A driver already between the two halves of a divided junction
      // has passed the stop line. giveWay cannot stop that car mid-turn.
      const crossing = d.holds.some(h => !h.entry && route.giveWay(
        nodes[h.k*2], nodes[h.k*2+1], h.exit.from?.name, h.exit.to?.name, h.k));
      const j = crossing ? 0 : d.path.findIndex(p => p.edge && closed.has(laneKey(p.edge, p.dir, p.lane)));
      if (j < 0) continue;
      if (j > 1 && !d.holds.length) {
        withdraw(d);
        d.path.length = j - 1; // Also discard the curve into the new lane.
      } else {
        drop(d);
        fleet.remove(d.car);
        removed = true;
      }
    }
    if (removed) hash();
  }

  function busPath(e: Edge, dir: number, lane: number) {
    // A long wheelbase cuts into the inside of a turn. Give the parked
    // vehicles an extra lane of clearance when approaching a junction.
    return openLane(e, dir, lane > 1 && closed.has(laneKey(e, dir, lane)) ? lane - 2 : lane);
  }

  // The fleet hides vehicles beyond this band. Feed the visible approach
  // from just outside it, or from behind cover on shorter streets.
  const drawRange = { low: 190, medium: 260, high: 340 }[g.quality.tier];
  const hidden = (x: number, z: number) => visible(x, z) > drawRange ||
    g.collider.sweep(g.camera.position.x, g.camera.position.z, x, z, 6) < 0.96;
  const mainRoad = (e: Edge) => e.cls <= 2 && e.length > 35 && !!e.name && e.fwd + e.back >= 2;
  const street = (e: Edge) => e.cls <= 5 && e.length > 22 && !(e.walk & 8);
  let avenue: ReturnType<Game["graph"]["nearest"]> = null;
  let anchorX = Infinity, anchorZ = Infinity, side = 1, busSide = 1;
  const sameRoad = (e: Edge) => e.name === avenue!.edge.name && e.cls <= 2 && e.length > 22;
  function driver(car: Car, piece: Piece, s: number, bus: boolean): Driver {
    return { car, path:[piece], s, bus, v:piece.limit*.7, pace:.85 + Math.random()*.3,
      wait:0, halt:0, offX:0, offZ:0, hurt:0, horn:0, blocked:0, yieldFor:0, pull:0,
      go:false, asked:0, id:serial++, red:false, hx:pt.x, hz:pt.z, blocker:null, holds:[] };
  }

  // A patrol turning off its lights can merge into the ordinary traffic
  // queue. Project the front axle, preserving its exact pose and speed.
  function rejoin(c: Car) {
    const x = c.x + Math.sin(c.heading)*c.kind.front;
    const z = c.z + Math.cos(c.heading)*c.kind.front;
    const hit = g.graph.nearest(x, z, 12, street);
    if (!hit) return false;
    const edge = hit.edge, dir = hit.dx*Math.sin(c.heading) + hit.dz*Math.cos(c.heading) > 0 ? 1 : -1;
    const count = dir > 0 ? edge.fwd : edge.back;
    for (let lane = 0; lane < count; lane++) {
      const p = lanePiece(edge, dir, lane);
      let s = Math.min(p.len, dir > 0 ? hit.along : edge.length-hit.along);
      for (let i = 0; i < 3; i++) {
        p.at(s, pt);
        s = clamp(s + (x-pt.x)*pt.dx + (z-pt.z)*pt.dz, 0, p.len);
      }
      if (s < 1 || s > p.len-2) continue;
      p.at(s,pt);
      if (Math.hypot(pt.x-x,pt.z-z) > 1.2 || Math.cos(c.heading-Math.atan2(pt.dx,pt.dz)) < .92) continue;
      const d = driver(c,p,s,false);
      d.offX = x-pt.x; d.offZ = z-pt.z;
      d.hx = x; d.hz = z; d.v = c.speed;
      c.tag = ""; c.ai = d;
      drivers.push(d);
      return true;
    }
    return false;
  }

  function spawn(first: boolean, openRace: boolean) {
    const f = g.focus;
    if (Math.hypot(f.x - anchorX, f.z - anchorZ) > 40) {
      anchorX = f.x; anchorZ = f.z;
      avenue = g.graph.nearest(f.x, f.z, 80, mainRoad);
      // On arrival, start with the approach ahead of the player. Alternate
      // thereafter, even if the player turns the camera around.
      if (first && avenue && avenue.dx * Math.sin(g.heading) + avenue.dz * Math.cos(g.heading) > 0) busSide = -1;
    }
    const transit = !!avenue && busLane(avenue.edge, 1) >= 0;
    const buses = transit ? drivers.reduce((a, d) => a + (d.bus ? 1 : 0), 0) : 0;
    const wantBus = transit && buses < (high ? 7 : 4) && (first && drivers.length < 2 || Math.random() < (buses < 2 ? 0.5 : 0.2));
    // One block in either direction is enough for a small convoy. When
    // an avenue backs up, send arrivals down its side streets instead.
    const crowded = avenue && drivers.reduce((n,d) => n + Number(
      d.halt > 1 && d.path[0].edge?.name === avenue!.edge.name), 0) >= 5;
    const feed = avenue && (wantBus || !crowded && Math.random() < .31);
    const moving = !first && g.mode === "drive" && g.speed > 5;
    // A staged departure has its own clear lane. On an ordinary delivery
    // distribute arrivals across the neighborhood instead of putting the
    // first convoy directly on the courier's narrow street.
    const staged = !!(reservation || fleet.pilot);
    const lo = first ? 14 : openRace ? 90 : 68;
    // Bias the next few blocks, even off the big avenues. Replacements
    // still need the entire vehicle hidden by distance or solid geometry.
    const approach = moving && !openRace && !wantBus && !crowded && Math.random() < .64;
    for (let t = 0; t < 14; t++) {
      // Alternate approaches. The graph, never the camera, sets the legal
      // direction. A divided avenue has a separate edge for each side.
      const bus = wantBus && t < 10;
      let n, dir;
      // A few local cars before filling the network. Keep the same legal
      // lanes, spacing and intersection checks as all other arrivals.
      if (first && !bus && (!g.missionDrive || staged) && drivers.length < (openRace ? 5 : 9) && t < 5) {
        const r = (t % 2 ? -1 : 1) * (17 + Math.random() * (drivers.length < 4 ? 19 : 48));
        n = g.graph.nearest(f.x+Math.sin(g.heading)*r,f.z+Math.cos(g.heading)*r,14,street);
        if (!n) continue;
        dir = Math.random()*(n.edge.fwd+n.edge.back) < n.edge.fwd ? 1 : -1;
      } else if (approach && t < 6) {
        const a = g.heading + (Math.random() - .5) * (t < 2 ? .11 : 1.35);
        const r = t < 2 ? drawRange + 15 + Math.random()*19 : 98 + Math.random()*105;
        n = g.graph.nearest(f.x + Math.sin(a)*r, f.z + Math.cos(a)*r, 30, street);
        if (!n) continue;
        dir = Math.random()*(n.edge.fwd+n.edge.back) < n.edge.fwd ? 1 : -1;
      } else if (feed && avenue && t < 10) {
        const sign = (bus ? busSide : side) * (t < 6 ? 1 : -1);
        const r = first ? 32 + Math.random() * (bus ? 100 : 138) :
          t % 2 ? drawRange + 12 + Math.random() * 20 : 105 + Math.random() * 84;
        const { x, z, dx, dz } = avenue;
        n = g.graph.nearest(x - sign * (dx * r + dz * 9), z - sign * (dz * r - dx * 9), 64, sameRoad);
        if (!n) continue;
        dir = (dx * n.dx + dz * n.dz) * sign > 0 ? 1 : -1;
        if (!(dir > 0 ? n.edge.fwd : n.edge.back)) continue;
      } else {
        const a = Math.random() * Math.PI * 2, r = lo + Math.random() * ((first ? 178 : 215) - lo);
        n = g.graph.nearest(f.x + Math.sin(a) * r, f.z + Math.cos(a) * r, 38, street);
        if (!n || Math.random() > [0.7, 1, 0.85, 0.7, 0.42, 0.12][n.edge.cls]) continue;
        dir = Math.random() * (n.edge.fwd + n.edge.back) < n.edge.fwd ? 1 : -1;
      }
      const e = n.edge, m = dir > 0 ? e.fwd : e.back;
      if (!bus && crowded && e.name === avenue!.edge.name && t < 10) continue;
      const lane = bus ? busLane(e, dir) : Math.floor(Math.random() * m);
      if (!m || lane < 0 || (e.lane < (bus ? 2.65 : 2.2) && !narrow(e))) continue;
      // Give one nearby pesero a curb lane on a through street when
      // the neighborhood first comes into view. Respect one-ways, the
      // existing lane reservations and the same spawn checks as cars.
      const local = first && !bus && g.mode !== "drive" && !reservation && !g.missionDrive &&
        drivers.length < 20 && fleet.kinds.pesero && e.cls >= 1 && e.cls <= 4 &&
        e.lane >= 2.65 && e.length >= 66 && (e.walk & (dir > 0 ? 1 : 2)) &&
        !drivers.some(d => d.car.kind.id === "pesero");
      const [id, tone] = bus ? ["metrobus", undefined] : local ? ["pesero", undefined] :
        mix(e, Math.random(), Math.random());
      const curb = id === "pesero" && !g.missionDrive && !reservation;
      const piece = (bus ? busPath : openLane)(e, dir, curb ? m - 1 : lane);
      const k = fleet.kinds[id], rear = k.front - k.tail + (bus ? hitch + pin - fleet.kinds.remolque.tail : 0);
      if (piece.len < rear + 6) continue;
      const reserve = local && piece.len >= rear+46 ? 46 : 4;
      const s = clamp(dir > 0 ? n.along : e.length - n.along, rear, piece.len - reserve);
      piece.at(s, pt);
      if (reservation?.occupied(pt.x, pt.z, false)) continue;
      const away = Math.hypot(pt.x - f.x, pt.z - f.z);
      if (away < lo || away > drawRange + 45 || (away > (moving ? 150 : 200) && visible(pt.x, pt.z) > 1e8)) continue;
      if (!first && (!hidden(pt.x, pt.z) || !hidden(pt.x - pt.dx * rear, pt.z - pt.dz * rear))) continue;
      if (crowd(pt.x, pt.z, bus ? 18 : first ? 6 + k.length * 0.6 : 10 + k.length)) continue;
      // Fill empty approaches before stacking more cars on the same
      // short block. Count a plaza split into many graph edges as one
      // street, but keep the capacity of a multi-lane avenue.
      if ((!first || (m === 1 && !staged)) && !bus && e.cls >= 3) {
        let space = 2 * m;
        for (const other of drivers) {
          const road = other.path[0].edge;
          if (!road || road !== e && (!e.name || road.name !== e.name)) continue;
          if (Math.abs(other.hx-pt.x)>80 || Math.abs(other.hz-pt.z)>80) continue;
          if (--space === 0) break;
        }
        if (!space) continue;
      }
      // Leave breathing room between articulated buses travelling together.
      if (bus && drivers.some(d => d.bus && Math.hypot(d.hx - pt.x, d.hz - pt.z) < 85 &&
          Math.sin(d.car.heading) * pt.dx + Math.cos(d.car.heading) * pt.dz > 0.5)) continue;
      if (near.some(w => Math.hypot(w.x - pt.x, w.z - pt.z) < rear + 2)) continue;
      // A short two-way connector can allow entry but have no onward
      // service in that direction. Keep it available to ordinary traffic.
      if (bus && piece.len - s < 80 && !follow(g, piece, 0, true, busPath)) continue;
      const c = fleet.add(id, "ai", tone as PaintTone | undefined); if (!c) return false;
      const d = driver(c, piece, s, bus);
      if (id === "ecobici") d.v = Math.min(d.v, 5.8);
      if (Math.random() < 0.045 && !bus) c.gloss = Math.min(1, c.gloss + 0.2);
      c.heading = Math.atan2(pt.dx, pt.dz); pose(d); c.ai = d; c.flash = 0; c.y = Math.abs(c.x) < 1e5 ? g.collider.floor(c.x, c.z, 0.1) : 0;
      if (bus) {
        const t = fleet.add("remolque", "ai");
        if (!t) { fleet.remove(c); return false; }
        t.ghost = true; c.trailer = t; t.heading = c.heading; haul(c, t);
        addToCell(t, 0); busSide *= -1;
      } else if (feed) side *= -1;
      drivers.push(d); (cells.get(key(c.x, c.z)) ?? cells.set(key(c.x, c.z), []).get(key(c.x, c.z))!).push(c); return true;
    }
    return false;
  }
  /** The rear body hangs from the hitch behind the front one. */
  const hitch = 0.55, pin = 1.3;
  function haul(c: Car, t: Car) {
    const s = Math.sin(c.heading), k = Math.cos(c.heading), hx = c.x + s * (c.kind.tail - hitch), hz = c.z + k * (c.kind.tail - hitch), wb = pin - t.kind.rear;
    const rx = t.x + Math.sin(t.heading) * t.kind.rear, rz = t.z + Math.cos(t.heading) * t.kind.rear; if (Math.hypot(rx - hx, rz - hz) < 14 && (t.x || t.z)) t.heading = Math.atan2(hx - rx, hz - rz); else t.heading = c.heading;
    if (Math.abs(wrap(t.heading - c.heading)) > 0.75) t.heading = c.heading - 0.75 * Math.sign(wrap(c.heading - t.heading));
    t.x = hx - Math.sin(t.heading) * pin; t.z = hz - Math.cos(t.heading) * pin; t.y = c.y; t.spin = c.spin; t.speed = c.speed; t.brake = c.brake; t.dirty = true; void wb;
  }
  const signal = (Furniture as unknown as { signalPhase?: Signal }).signalPhase, posts = new Map<string, { x: number; z: number }[]>(), known = new Map<number, { x: number; z: number } | null>();
  const learn = (c: Chunk) => { const d = c.data, l: { x: number; z: number }[] = []; for (let i = 0; i < d.pk.length; i++) if (d.pk[i] === PROP.SIGNAL) l.push({ x: c.x + d.pp[i * 2] / 50, z: c.z + d.pp[i * 2 + 1] / 50 }); posts.set(c.cx + "," + c.cz, l); known.clear(); };
  for (const c of g.chunks.list.values()) learn(c); g.chunks.onAdd.push(learn); g.chunks.onRemove.push((c) => { posts.delete(c.cx + "," + c.cz); });
  /** 0 red, 1 amber, 2 green. Missing means this junction has no lamp. */
  function light(a: Piece): number | undefined {
    if (!signal || !a.edge) return; const e = a.edge, n = a.dir > 0 ? e.b : e.a, k = junction(n); let at = known.get(k);
    if (at === undefined) { at = null; const x = g.graph.nodes[n * 2], z = g.graph.nodes[n * 2 + 1]; let d = 21; for (const l of posts.values()) for (const p of l) { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; at = p; } } known.set(k, at); }
    if (!at) return; a.at(a.len, q2); const v = signal(at.x, at.z, Math.atan2(q2.dx, q2.dz), env.uTime.value); return v === "red" ? 0 : v === "yellow" ? 1 : 2;
  }
  /** Reserve intersecting paths until the rear wheels have cleared. */
  const crossing = (a: Hold, b: Hold) => {
    const p0 = a.shapes[0], q0 = b.shapes[0];
    if (Math.hypot(p0[0] - q0[0], p0[1] - q0[1]) < 1) {
      // Cars from one lane can follow each other. On a divided boulevard
      // a turning lead car may double back *across* that lane. Wait at
      // the line until it has emerged on the other side of the median.
      if (a.shapes.length === 1 && b.shapes.length === 1) return false;
      const p = a.shapes[a.shapes.length-1], q = b.shapes[b.shapes.length-1];
      return Math.hypot(p[p.length-2] - q[q.length-2], p[p.length-1] - q[q.length-1]) > 1;
    }
    for (const p of a.shapes) for (const q of b.shapes) for (let i = 0; i < p.length; i += 4) for (let j = 0; j < q.length; j += 4) if ((p[i] - q[j]) ** 2 + (p[i + 1] - q[j + 1]) ** 2 < 5) return true;
    return false;
  };

  let nextHorn = 0, siren = false, source: {x:number; z:number} = g.focus;
  let sirenSpeed = 0, hx = 0, hz = 0;
  // Predict closest approach from relative velocity. A parallel street, a car
  // pulling away or an emergency vehicle already past us should have no effect.
  function approaching(d: Driver) {
    const c = d.car, x = c.x - source.x, z = c.z - source.z;
    if (x * x + z * z > 55 * 55 || x * hx + z * hz <= 0) return false;
    const vx = sirenSpeed * hx - d.v * Math.sin(c.heading), vz = sirenSpeed * hz - d.v * Math.cos(c.heading);
    const closing = x * vx + z * vz, speed2 = vx * vx + vz * vz;
    if (speed2 < 1 || closing <= 0 || closing > 5 * speed2) return false;
    const t = closing / speed2;
    return (x - t * vx) ** 2 + (z - t * vz) ** 2 < 4.8 ** 2;
  }

  const probe = { x: 0, z: 0 };
  // Stay inside the lane (or its outside shoulder) and return before a
  // junction. Check the body and a second of runout for kerbs, walls and cars.
  function pullRoom(d: Driver, p: Piece) {
    const e = p.edge, c = d.car, k = c.kind;
    if (!e || d.bus || d.hurt > 0 || d.offX || d.offZ || d.s < k.length || p.len - d.s < 3 + d.v) return 0;
    if (Math.abs(pt.dx * hx + pt.dz * hz) < 0.8) return 0;
    const right = (source.x - pt.x) * -pt.dz + (source.z - pt.z) * pt.dx;
    // Leave space for the emergency vehicle throughout the pass.
    if (right > 0.5) return 0;
    const outside = p.lane === (p.dir > 0 ? e.fwd : e.back) - 1;
    const kerb = e.half - p.dir * laneOffset(e, p.dir, p.lane), half = k.width / 2;
    const room = Math.min(0.85, (outside ? kerb : Math.min(kerb, e.lane / 2)) - half - 0.3);
    if (room < 0.1) return 0;
    // The straight clearance strip is only valid away from bends.
    p.at(d.s + d.v + 2, q2);
    if (pt.dx * q2.dx + pt.dz * q2.dz < 0.998 || Math.abs((q2.x - pt.x) * pt.dz - (q2.z - pt.z) * pt.dx) > 0.15) return 0;
    const length = k.length + d.v, steps = Math.ceil(length / 1.2), outer = half + 0.15;
    for (let i = 0; i <= steps; i++) {
      const along = k.tail - k.front + length * i / steps;
      const x = pt.x + pt.dx * along - pt.dz * room, z = pt.z + pt.dz * along + pt.dx * room;
      if (g.collider.floor(x - pt.dz * outer, z + pt.dx * outer, 0.1) > 0.05) return 0;
      probe.x = x; probe.z = z;
      if (g.collider.resolve(probe, half + 0.2, c.y)) return 0;
      for (const w of near) if (Math.abs(w.x - x) < half + 0.55 && Math.abs(w.z - z) < half + 0.55) return 0;
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (let u = -1; u <= 1; u++) for (let w = -1; w <= 1; w++) {
        const cars = cells.get((cx + u) * 8192 + cz + w);
        if (cars) for (const o of cars) if (o !== c && o !== source && (source !== g.focus || o.state !== "player") && o.reach(x, z) < half + 0.25) return 0;
      }
    }
    return room;
  }

  function rearDistance(c: Car) {
    return c.kind.front - c.kind.tail + (c.trailer ? hitch + pin - c.trailer.kind.tail : 0);
  }

  // Three short links around a plaza can fill each other in a circle.
  // Count actual vehicle lengths, including trailers and other cars
  // already committed to the same outgoing lane, before allowing entry.
  const loads = new Map<number, number>();
  function countQueue() {
    loads.clear();
    for (const d of drivers) {
      const p = d.path[0];
      if (!p.edge || p.len > 36) continue;
      const id = laneKey(p.edge,p.dir,p.lane);
      loads.set(id, (loads.get(id) ?? 0) + rearDistance(d.car) + 3.5);
    }
  }
  function exitBlocked(c: Car, next: Piece, junctionId: number) {
    if (next.edge && next.len <= 36) {
      const lane = laneKey(next.edge,next.dir,next.lane);
      let occupied = loads.get(lane) ?? 0;
      const holds = inside.get(junctionId);
      if (holds) for (const h of holds) {
        if (h.d.car === c || h.rearLeft < Infinity) continue;
        const laneOut = h.d.path[h.d.path.indexOf(h.exit)+1];
        if (laneOut?.edge && laneKey(laneOut.edge,laneOut.dir,laneOut.lane) === lane)
          occupied += rearDistance(h.d.car) + 3.5;
      }
      if (occupied > 0 && occupied + rearDistance(c) + 1.5 > next.len) return true;
    }
    // A queue beyond the tractor can still leave the trailer across traffic.
    const need = Math.min(next.len, rearDistance(c) + c.kind.nose - c.kind.front + 2);
    for (let s = need; s > 0; s -= 3) {
      next.at(s, q2);
      const way = Math.atan2(q2.dx, q2.dz), cx = Math.floor(q2.x / CELL), cz = Math.floor(q2.z / CELL);
      for (let u = -1; u <= 1; u++) for (let w = -1; w <= 1; w++) {
        for (const o of cells.get((cx + u) * 8192 + cz + w) ?? noCars) {
          if (o !== c && o !== c.trailer && o.state === "ai" && o.speed < 1.5 &&
              o.reach(q2.x, q2.z) < 1 && Math.cos(o.heading - way) > 0.4) return true;
        }
      }
    }
    return false;
  }

  // On a green light, a stopped driver yields to a car already entering
  // across their lane. Use the moving car's swept path regardless of what
  // the player is doing with the steering wheel or which trip is active.
  function passingThrough(d: Driver, piece: Piece) {
    if (g.mode !== "drive" || g.speed < 1.5 || d.v > 3.5 || !piece.shape ||
        Math.abs(d.hx-g.focus.x) > 48 || Math.abs(d.hz-g.focus.z) > 48 ||
        Math.abs(Math.cos(g.heading-d.car.heading)) > .87) return false;
    const x = Math.sin(g.heading), z = Math.cos(g.heading);
    const reach = Math.min(32, 4 + g.speed*3);
    for (let i = 0; i < piece.shape.length; i += 2) {
      const dx = piece.shape[i]-g.focus.x, dz = piece.shape[i+1]-g.focus.z;
      const along = dx*x + dz*z;
      if (along > -3 && along < reach && Math.abs(dx*z-dz*x) < 2.3) return true;
    }
    return false;
  }

  // Drivers consider the same nine buckets at successive points along a
  // lane. No car moves until all drivers have finished their look-ahead.
  const candidates: Car[] = [], extents: number[] = [], pedestrians: typeof near = [];
  // Reject only if the closest point in the entire cell fails an axis
  // bound. Keep the exact per-probe tests and the original order for ties.
  function outside(o: { x: number; z: number }, left: number, top: number, margin: number) {
    return left - o.x > margin || o.x - (left + CELL) > margin ||
      top - o.z > margin || o.z - (top + CELL) > margin;
  }
  function extend(d: Driver) {
    const end = d.path[d.path.length - 1];
    if (!end.edge) return 0;
    const next = follow(g, end, Math.random(), d.bus, d.bus ? busPath : openLane);
    if (!next) return 0;
    d.path.push(...next);
    return next[0].len + next[1].len;
  }
  // On a clear block the inside lane gradually pulls ahead of the kerb
  // lane. Keep each driver's variation within the original .85–1.15 range.
  // Short links and junction curves keep their own approach speeds.
  function lanePace(p: Piece, pace: number, ambient: boolean) {
    const e = p.edge;
    if (!ambient || !e || e.length < 40 || e.lane < 2.35) return pace;
    const count = p.dir > 0 ? e.fwd : e.back;
    if (count < 2) return pace;
    return 1 + (pace - 1) / 3 + .1 * (1 - 2 * p.lane / (count - 1));
  }
  function think(d: Driver, dt: number, freeRoam: boolean, cruising: boolean) {
    const c = d.car, k = c.kind, cur = d.path[0];
    if (!siren) d.yieldFor = 0;
    else d.yieldFor = sirenSpeed > 1 && approaching(d) ? 0.7 : Math.max(0, d.yieldFor - dt);
    // Enough path ahead for the braking distance.
    let have = -d.s; for (const p of d.path) have += p.len;
    while (have < 26 + d.v * 3.2) {
      const added = extend(d);
      if (!added) break;
      have += added;
    }
    let denied = d.path.length, waiting: Hold | undefined, claimAfter = 5;
    const ambient = freeRoam && !d.bus && !k.bar && k.id !== "pesero" && k.id !== "ecobici";
    let aim = Math.min(cur.limit, k.id === "ecobici" ? 6.4 : 40) * lanePace(cur,d.pace,ambient), gap = 1e3, lead = 0, turn = cur.turn, at = -d.s, stop = 1e3; d.red = false;
    if (g.focus && c.kind.bar) aim *= 1.08;
    for (let i = 0; i < d.path.length; i++) {
      const p = d.path[i], start = at; at += p.len; if (start > 60) break;
      if (i) aim = Math.min(aim, Math.sqrt((p.limit * lanePace(p,d.pace,ambient)) ** 2 + 2 * 1.9 * Math.max(0, start - 1)));
      if (p.edge || i === 0) continue;
      if (Math.abs(p.turn) > 0.5 && start < 32) turn = p.turn;
      if (start >= 22 + d.v * 1.6) continue;
      // A lane drop also needs a reservation, even with just two edges
      // meeting. Do not give it the light from a nearby intersection.
      const intersection = degree(p.node) > 2;
      if (!intersection && !(p.to && narrow(p.to) && p.from && !narrow(p.from))) continue;
      const K = junction(p.node), held = d.holds.find(h => h.k === K && h.shapes.includes(p.shape!));
      // Only the first curve has an approach signal. Do not strand a vehicle
      // between the two halves of a divided avenue when the phase changes.
      if (held && held.entry !== p) continue;
      // Stop a bumper's length before the line. At a diagonal crossing
      // a car waiting on red must leave enough room for the turning queue.
      const room = Math.max(0, start - (intersection ? k.nose-k.front+.8 : 3.5)), hard = (d.v * d.v) / (2 * 3.2), l = intersection ? light(d.path[i - 1]) : 2;
      // Apply a scripted right of way at the normal stop line, before
      // committing to either carriageway of a divided crossing.
      if (l === 0 || (l === 1 && hard <= room) ||
          reservation?.giveWay(g.graph.nodes[K*2], g.graph.nodes[K*2 + 1], p.from?.name, p.to?.name, K)) {
        d.red = true; stop = room; denied = i; break;
      }
      if (!held && start > 6 + d.v * 1.7) continue;
      if (hard <= room && passingThrough(d, p)) { stop = room; denied = i; break; }
      // On divided streets the braking horizon can end on a one-metre
      // connector. Reserve the whole crossing before entry, or the lead
      // driver can end up waiting for a second hold against its own queue.
      let j = i + 2;
      for (;; j += 2) {
        if (j === d.path.length && j < i + 16) { // Bound speculative turns even on a loop.
          const last = d.path[j - 1], e = last.edge;
          if (e && junction(last.dir > 0 ? e.b : e.a) === K) extend(d);
        }
        if (!d.path[j]?.shape || junction(d.path[j].node) !== K) break;
      }
      // Keep checking the exit until entry. A full street cannot claim priority.
      if (d.path[j - 1] && exitBlocked(c, d.path[j - 1], K)) { stop = room; denied = i; break; }
      if (held) continue;
      const mine: Hold = { d, k: K, shapes: [], entry: p, exit: d.path[j - 2], rearLeft: Infinity };
      for (let u = i; u < j; u += 2) mine.shapes.push(d.path[u].shape!);
      const list = inside.get(K), claim = claims.get(K);
      if (list?.some(o => o.d !== d && crossing(mine, o)) || (claim && claim.d !== d && crossing(mine, claim))) {
        // On streets without lights, a stream of drivers can reserve the
        // next two crossings before the first car has even reached the
        // corner. Let a waiting driver ask for the next gap sooner. Every
        // existing hold still has to clear before the driver can pull out.
        if (cruising && ambient && l === undefined && Math.abs(c.x-g.focus.x)<80 && Math.abs(c.z-g.focus.z)<80)
          claimAfter = 1.15;
        waiting = mine; stop = room; denied = i; break;
      }
      if (mine.shapes.length > 1) {
        const lengths: number[] = [];
        mine.clearAt = lengths;
        let left = start + rearDistance(c);
        for (let u=i; u<j-2; u+=2) {
          left += d.path[u].len;
          lengths.push(left);
          left += d.path[u+1].len;
        }
      }
      (list ?? inside.set(K, []).get(K)!).push(mine); d.holds.push(mine);
    }
    if (d.path.length && at < 30 && !d.path[d.path.length - 1].edge) stop = Math.min(stop, at);
    if (!g.graph.out.length) stop = 0;
    // Looks along the path for anything in the way.
    const reach = Math.min(46, 7 + d.v * 1.9 + (d.v * d.v) / 5.5), half = k.width / 2, front = k.nose - k.front; let i = 0, base = -d.s, blocker: Car | null = null, person = false;
    // Cover both the normal path and the shifted body while pulling over.
    const extra = d.pull / 2, parkedSide = half - 0.12 + extra, movingSide = half + 0.22 + extra;
    const playerSide = half + 0.75 + extra, walkerSide = half + 0.55 + extra;
    let checkPlayer = false;
    let previousCell = NaN;
    for (let s = 1.2; s < reach && gap > 999; s += s < 9 ? 1.5 : 2.6) {
      while (i < d.path.length - 1 && s > base + d.path[i].len) base += d.path[i++].len;
      const p = d.path[i]; if (s - base > p.len + 0.5) break; p.at(s - base, pt); const x = pt.x + d.offX * 0.6 - pt.dz * extra, z = pt.z + d.offZ * 0.6 + pt.dx * extra;
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), cell = cx * 8192 + cz;
      if (cell !== previousCell) {
        previousCell = cell;
        const left = cx * CELL, top = cz * CELL;
        checkPlayer = g.mode === "walk" && !outside(g.focus, left, top, playerSide);
        pedestrians.length = 0;
        for (const w of near) if (!outside(w, left, top, walkerSide)) pedestrians.push(w);
        candidates.length = 0;
        for (let u = -1; u <= 1; u++) for (let w = -1; w <= 1; w++) {
          const cars = cells.get(cell + u * 8192 + w);
          if (cars) for (const o of cars) if (o !== c && o !== c.trailer) {
            const side = o.state === "parked" ? parkedSide : movingSide;
            const extent = Math.max(Math.abs(o.kind.nose), Math.abs(o.kind.tail)) + o.kind.width / 2 + side;
            if (outside(o, left, top, extent)) continue;
            extents[candidates.length] = extent;
            candidates.push(o);
          }
        }
      }
      for (let j = 0; j < candidates.length; j++) {
        const o = candidates[j], extent = extents[j];
        const dx = Math.abs(o.x - x), dz = Math.abs(o.z - z);
        if (dx + dz > 20 || dx > extent || dz > extent) continue;
        if (o.reach(x, z) > (o.state === "parked" ? parkedSide : movingSide)) continue;
        const facing = Math.sin(o.heading) * pt.dx + Math.cos(o.heading) * pt.dz, od = o.ai as Driver | null;
        if (od && d.halt > 3 && od.halt > 2 && facing < 0.5 && d.id > od.id && s > 2.6) continue; // Breaks a tie at a crossing.
        const v = facing > 0.3 ? Math.max(0, o.speed * facing) : 0; if (s - front < gap) { gap = s - front; lead = v; blocker = o; }
      }
      if (checkPlayer && Math.hypot(g.focus.x - x, g.focus.z - z) < playerSide) { gap = Math.min(gap, s - front); lead = 0; person = true; }
      for (const w of pedestrians) if (Math.abs(w.x - x) < walkerSide && Math.abs(w.z - z) < walkerSide) { gap = Math.min(gap, s - front); lead = 0; person = true; break; }
    }
    // Give real stops and obstacles priority over a hail. Only autonomous
    // public transport can respond, never a bus being driven by the player.
    if (freeRoam && (d.bus || k.id === "pesero") && g.walkers) {
      const pickup = curbStop(d,g.walkers,clock,dt);
      if (pickup < Infinity) stop = Math.min(stop,pickup+front-.2);
    } else d.pickup = undefined;
    // Intelligent driver model with a time gap, plus the stop line.
    // Keep a whole short city block moving on one green. Leave extra room
    // for crossing pedestrians, long vehicles and mission convoys.
    const brisk = (cruising && ambient || g.missionDrive?.kind === "taxi" && !k.bar && k.id !== "ecobici") &&
      !waiting && !person && k.length < 5.3;
    const accel = d.bus ? 1.2 : brisk ? 3.05 : 2.1, brakes = 3;
    const free = 1 - Math.pow(d.v / Math.max(aim, 0.3), 4);
    let a = accel * free;
    const follow2 = (space: number, v: number, min: number) => {
      const headway = brisk ? .96 : 1.15;
      const want = min + Math.max(0, d.v * headway + (d.v * (d.v - v)) / (2 * Math.sqrt(accel * brakes)));
      return accel * (free - (want / Math.max(space, 0.25)) ** 2);
    };
    if (gap < 999) a = Math.min(a, follow2(gap, lead, person ? 2.6 : brisk ? 1.65 : 1.9));
    if (stop < 999) a = Math.min(a, follow2(stop - front + 1.2, 0, 1));
    if (ambient && courtesy.yielding === d) a = Math.min(a, courtesy.limit(d, gap, stop, person, turn));
    // Only add braking. The stop line, pedestrians and closer leaders still win.
    if (d.yieldFor > 0 && cur.edge) a = Math.min(a, Math.max(-3.2, (1.6 - d.v) * 1.5));
    if (d.hurt > 0) { d.hurt -= dt; a = -6; }
    a = clamp(a, -8.5, accel); d.v = Math.max(0, d.v + a * dt); if (d.v < 0.25 && a < 0.1) d.v = 0;
    // Also enforce the stop line on a short approach or a large frame step.
    if (d.v * dt > stop || (person && gap < 0.9 + d.v * dt)) d.v = 0;
    // A stopped car behind an obstacle has no right of way. Release any
    // reservations beyond a newly denied approach, even if still moving.
    for (let n = d.holds.length - 1; n >= 0; n--) {
      const h = d.holds[n];
      if (h.entry && (d.v === 0 || d.pickup || d.path.indexOf(h.entry) >= denied)) {
        release(h); d.holds.splice(n, 1);
      }
    }
    // Passing cross traffic is what the queue is waiting for. It must not
    // reset the queue timer each time another car drives through.
    const passing = waiting && blocker && inside.get(waiting.k)?.some(h => h.d.car === blocker || h.d.car.trailer === blocker);
    if (!waiting || person || d.hurt > 0 || (blocker && !passing) || d.v >= 0.3) withdraw(d);
    else {
      if (d.claim && d.claim.k !== waiting.k) withdraw(d);
      d.asked += dt;
      if (d.asked > claimAfter && !claims.has(waiting.k)) { d.claim = waiting; claims.set(waiting.k, waiting); }
    }
    d.halt = d.v < 0.3 ? d.halt + dt : 0; d.wait = d.v < 0.3 && !d.red ? d.wait + dt : Math.max(0, d.wait - dt * 3);
    c.brake += ((a < -0.7 || d.v < 0.2 ? 1 : 0) - c.brake) * Math.min(1, dt * 12);
    const signalOn = Math.abs(turn) > 0.5; c.right = d.hurt > 0 || (signalOn && turn > 0) ? 1 : 0; c.left = d.hurt > 0 || (signalOn && turn < 0) ? 1 : 0;
    if (!signalOn && (d.pickup || courtesy.blink(d))) c.left = c.right = 1;
    d.horn = Math.max(0, d.horn - dt);
    const blocked = blocker?.state === "player" && g.mode === "drive" && !siren && !person && !d.red &&
      stop > gap + 2 && gap < 5 && g.speed < 1.5 && d.v < 1.5 && d.hurt <= 0;
    d.blocked = blocked ? (d.blocker === blocker ? d.blocked : 0) + dt : 0;
    if (d.blocked >= 1.8 && d.horn === 0 && clock >= nextHorn) {
      g.playNpcHorn?.(Math.hypot(c.x - g.focus.x, c.z - g.focus.z), d.bus ? 0.78 : 0.93 + (d.id % 8) * 0.02, c.x, c.z);
      d.horn = 6 + Math.random() * 4; nextHorn = clock + 1.5;
    }
    d.blocker = blocker;
  }
  function move(d: Driver, dt: number) {
    const c = d.car, k = c.kind, travel = d.v * dt;
    d.s += travel;
    for (const h of d.holds) {
      h.rearLeft -= travel;
      // A queue at the far end of a large junction must not reserve
      // lanes already clear behind the last axle (including trailers).
      if (h.clearAt && travel) {
        for (let i=0; i<h.clearAt.length; ++i) h.clearAt[i] -= travel;
        while (h.clearAt.length && h.clearAt[0] <= 0) {
          h.clearAt.shift(); h.shapes.shift();
        }
        if (!h.clearAt.length) h.clearAt = undefined;
      }
    }
    while (d.path.length > 1 && d.s >= d.path[0].len) {
      const prev = d.path.shift()!; d.s -= prev.len;
      for (const h of d.holds) {
        if (h.entry === d.path[0]) h.entry = null;
        if (h.exit === prev) {
          // Count from the front axle through the hitch and trailer, across
          // as many short outgoing lanes and curves as necessary.
          h.rearLeft = rearDistance(c) - d.s;
        }
      }
    }
    if (d.s > d.path[0].len) {
      // At a dead end only count the distance actually travelled.
      for (const h of d.holds) h.rearLeft += d.s - d.path[0].len;
      d.s = d.path[0].len; d.v = 0; d.wait += dt * 4;
    }
    for (let i = d.holds.length - 1; i >= 0; i--) {
      const h = d.holds[i];
      if (h.rearLeft <= 0) { release(h); d.holds.splice(i, 1); }
    }
    d.path[0].at(d.s, pt);
    if (d.yieldFor > 0 || d.pull > 0) {
      const target = d.yieldFor > 0 && d.v > 0.3 ? pullRoom(d, d.path[0]) : 0;
      d.pull += clamp(target - d.pull, -1.1 * dt, Math.min(0.8, d.v * 0.15) * dt);
      pt.x -= pt.dz * d.pull; pt.z += pt.dx * d.pull;
    }
    // A knock moves the car off its line. It comes back to it while driving.
    if (c.vx || c.vz || c.spinRate) {
      if (Math.hypot(c.vx, c.vz) > 0.8 && d.hurt <= 0) { d.hurt = 2.5 + Math.random() * 2.5; }
      const ox = d.offX, oz = d.offZ; d.offX += c.vx * dt; d.offZ += c.vz * dt; const h = { x: pt.x + d.offX, z: pt.z + d.offZ }; if (g.collider.resolve(h, k.width / 2, c.y)) { d.offX = h.x - pt.x; d.offZ = h.z - pt.z; c.vx *= 0.4; c.vz *= 0.4; } void ox; void oz;
      c.heading += c.spinRate * dt; const f = Math.exp(-3 * dt); c.vx *= f; c.vz *= f; c.spinRate *= Math.exp(-3.6 * dt); if (Math.hypot(c.vx, c.vz) < 0.06) c.vx = c.vz = c.spinRate = 0;
    } else if (d.offX || d.offZ) { const f = Math.exp(-dt * d.v * 0.16); d.offX *= f; d.offZ *= f; if (Math.abs(d.offX) + Math.abs(d.offZ) < 0.02) d.offX = d.offZ = 0; }
    const wb = k.front - k.rear, rx = c.x + Math.sin(c.heading) * k.rear, rz = c.z + Math.cos(c.heading) * k.rear, nx = pt.x + d.offX, nz = pt.z + d.offZ, before = c.heading;
    d.hx = nx; d.hz = nz; if (d.hurt <= 0 || d.v > 0.2) c.heading = Math.atan2(nx - rx, nz - rz);
    c.x = nx - Math.sin(c.heading) * k.front; c.z = nz - Math.cos(c.heading) * k.front; c.speed = d.v; c.spin = (c.spin + (d.v * dt) / k.radius) % 62831.853;
    const yaw = wrap(c.heading - before) / Math.max(dt, 1e-3), lane = Math.atan2(pt.dx, pt.dz); c.steer += (clamp(wrap(lane - c.heading), -0.6, 0.6) - c.steer) * Math.min(1, dt * 8); void wb;
    const lean = clamp(yaw * d.v, -4, 4) * k.spec.suspension.roll, dive = c.brake * Math.min(1, d.v / 5) * k.spec.suspension.pitch * 4; c.roll += (lean - c.roll) * Math.min(1, dt * 5); c.pitch += (dive - c.pitch) * Math.min(1, dt * 6);
    if (c.near < 170) { const y = g.collider.floor(c.x, c.z, c.y + 0.1); c.y += (y - c.y) * Math.min(1, dt * 7); }
    if (c.trailer) haul(c, c.trailer);
  }

  // Only people on the asphalt need to stop approaching traffic.
  const near: { x: number; z: number }[] = [];

  // Some baked kerb spots end inside the outer lane of a crossing street.
  // Use the same conservative angle bound as route.trim for skewed streets.
  function onCorner(x: number, z: number, length: number) {
    const nodes = g.graph.nodes;
    for (const e of g.graph.around(x, z, 20)) {
      for (const n of [e.a, e.b]) {
        if (degree(n) > 2 && Math.hypot(x - nodes[2 * n], z - nodes[2 * n + 1]) < (e.half + 2.6) / 0.6 + e.lane + length / 2) return true;
      }
    }
    return false;
  }

  const enamel: PaintTone[] = [
    ["#294864",.72], ["#8b2523",.53], ["#adb3b7",.87], ["#475866",.74],
    ["#285652",.64], ["#dfdbcf",.23], ["#232934",.46], ["#988b7c",.76],
  ];
  function park() {
    const f = g.focus, want: { k: string; x: number; z: number; r: number; seed: number; d: number }[] = [];
    for (const ch of g.chunks.list.values()) {
      if (Math.abs(ch.x - f.x) > 256 + PARK_R || Math.abs(ch.z - f.z) > 256 + PARK_R) continue; const { cp, cr, cs } = ch.data;
      for (let i = 0; i < cs.length; i++) { const x = ch.x + cp[i * 2] / 50, z = ch.z + cp[i * 2 + 1] / 50, d = Math.hypot(x - f.x, z - f.z); if (d < PARK_R && !inLoadingBay(x, z)) want.push({ k: ch.cx + "," + ch.cz + "," + i, x, z, r: (cr[i] / 65536) * Math.PI * 2, seed: cs[i], d }); }
    }
    want.sort((a, b) => a.d - b.d); want.length = Math.min(want.length, PARK); const keep = new Set(want.map((w) => w.k));
    for (const [k, c] of parked) { if (c.state !== "parked" || c.own) { parked.delete(k); taken.add(k); } else if (!keep.has(k) && Math.hypot(c.x - f.x, c.z - f.z) > Math.min(PARK_R, (want[want.length - 1]?.d ?? 0) + 12)) { fleet.remove(c); parked.delete(k); } }
    const holds = taxiZones.get(fleet);
    spots: for (const w of want) {
      if (reservation?.occupied(w.x, w.z, true)) continue;
      if (holds) for (const zones of holds) for (const p of zones)
        if ((w.x-p.x)**2 + (w.z-p.z)**2 < p.radius**2) continue spots;
      if (parked.has(w.k) || taken.has(w.k) || crowd(w.x, w.z, 2.3)) continue; const r = ((w.seed * 7919 + 13) % 256) / 256, r2 = ((w.seed * 104729 + 71) % 251) / 251;
      let id = r < 0.3 ? "sedan" : r < 0.54 ? "hatch" : r < 0.76 ? "suv" : r < 0.84 ? "berlina" : r < 0.92 ? "vocho" : r < 0.95 ? "taxi_rosa" : r < 0.97 ? "camioneta" : r < 0.985 ? "deportivo" : "vocho_clasico";
      // A delivery van's mirrors take up 3 m. At tight single-lane
      // kerbs like Orizaba they almost meet a centred driver's mirrors.
      // Keep the gap usable without changing the number of parked cars.
      const flavour = scoopPaint(w.k);
      const road = g.graph.nearest(w.x,w.z,10,e=>e.cls<=5);
      if (road && road.edge.fwd + road.edge.back === 1) {
        if (id === "camioneta" && road.edge.half < 3.95) id = "hatch";
        // A bend can be inside a single graph edge, with no junction at
        // either end. Leave one car length around the sharp bends on
        // narrow streets so a driver can turn between the parked cars.
        // Authored pickups already reserve their own turning space.
        if (road.edge.pts.length > 4 && !flavour && !holds) {
          for (let shift = -4.8; shift <= 4.8; shift += 9.6) {
            g.graph.at(road.edge,clamp(road.along+shift,0,road.edge.length),q2);
            if (q2.dx*road.dx + q2.dz*road.dz < .85) {
              taken.add(w.k);
              continue spots;
            }
          }
        }
      }
      if (flavour) id = "vocho";
      if (onCorner(w.x, w.z, fleet.kinds[id].length)) { taken.add(w.k); continue; }
      const tone: PaintTone = flavour ?? (detailedStreets && id !== "taxi_rosa" && id !== "vocho_clasico"
        ? enamel[(w.seed + Math.floor(w.z*1.13) + Math.floor(w.x*.73)) & 7]
        : id === "camioneta" ? ["#e4e3dd", 0] : pickTone(r2, id === "vocho"));
      const c = fleet.add(id, "parked", tone); if (!c) return;
      c.x = w.x; c.z = w.z; c.heading = w.r; c.y = g.collider.floor(w.x, w.z, 0.2); c.steer = (r2 - 0.5) * 0.3; c.tag = "kerb"; parked.set(w.k, c);
    }
  }
  function addToCell(c: Car, offset: number) {
    const k = key(c.x + Math.sin(c.heading) * offset, c.z + Math.cos(c.heading) * offset);
    let l = cells.get(k); if (!l) cells.set(k, (l = pool.pop() ?? []));
    l.push(c);
  }
  function hash() {
    for (const l of cells.values()) { l.length = 0; pool.push(l); } cells.clear();
    for (const c of fleet.cars) {
      if (c.stored) continue;
      if (c.state === "player" && source === g.focus) sirenSpeed = c.speed;
      if (c.kind.length > 8) { addToCell(c, c.kind.nose - 2); addToCell(c, c.kind.tail + 2); }
      else addToCell(c, 0);
    }
  }

  fleet.traffic = {
    clear(x, z, r, except) {
      const active = trafficReservations.get(fleet), reserved = active?.vehicle;
      if (except?.state === "player" && active?.clearOwnedLane) parking.hold(active.occupied);
      for (const c of [...fleet.cars]) {
        if (c === except || c === reserved || c.state === "player" || c.ghost || c.tag === "atajo-market") continue;
        if (c.reach(x, z) >= r && !(c.trailer && c.trailer.reach(x, z) < r)) continue;
        if (c.state === "parked" && c.own && (c.stored || active?.clearOwnedLane || c.reach(x, z) > 3)) continue;
        if (c.ai) drop(c.ai as Driver);
        fleet.remove(c);
      }
    },
  };
  g.on("teleport", () => { filled = greeting = false; courtesy.reset(); });
  let filled = false, lastX = 1e9, lastZ = 1e9, seenMode = g.mode;
  return {
    name: "traffic",
    update(dt) {
      clock += dt; const f = g.focus;
      const camera = g.camera, e = camera.matrixWorld.elements;
      viewLength = Math.hypot(e[8], e[10]) || 1;
      viewCos = Math.cos(Math.min(1.35, ((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect) + 0.25));
      const manual = playerSiren(g), patrol = manual ? undefined : g.pursuit?.unit;
      siren = manual || !!patrol;
      source = patrol ?? g.focus;
      sirenSpeed = patrol?.speed ?? 0;
      if (siren) {
        const h = patrol?.heading ?? g.heading;
        hx = Math.sin(h); hz = Math.cos(h);
      }
      const current = trafficReservations.get(fleet);
      if (current !== reservation && current?.clearOwnedLane) parking.hold(current.occupied);
      if (!current?.clearOwnedLane && parking.pending && (current !== reservation || Math.floor(clock*2) !== cursor)) parking.release(current?.occupied);
      hash();
      if (Math.hypot(f.x - lastX, f.z - lastZ) > 330 || seenMode !== g.mode && seenMode === "title") { filled = false; }
      seenMode = g.mode; lastX = f.x; lastZ = f.z;
      for (let i = drivers.length - 1; i >= 0; i--) {
        const d = drivers[i], c = d.car;
        // A player or an active patrol can take over a traffic vehicle.
        if (c.state !== "ai" || d !== c.ai) { drop(d); continue; }
        const far = Math.hypot(c.x - f.x, c.z - f.z);
        // Closer traffic can't be recycled before the shortest wait expires.
        const behind = g.mode === "drive" && g.speed > 5 ? 150 : 200;
        const see = far > behind || d.wait > 9 ? visible(c.x, c.z) : 0, stuck = d.wait > (see > 1e8 ? 9 : far > 70 ? 16 : 34);
        const recycle = stuck && (see > 1e8 || (Math.floor(clock * 2) !== cursor && hidden(c.x, c.z)));
        if (far > drawRange + 50 || (far > behind && see > 1e8) || recycle || (!filled && far > 240)) { drop(d); fleet.remove(c); }
      }
      if (!filled || Math.floor(clock * 2) !== cursor || current !== reservation) {
        closed.clear();
        const entering = current !== reservation;
        reservation = current;
        if (reservation) for (const p of reservation.lanes) avoid(p.x, p.z);
        if (entering && reservation?.atCut) prepareApproaches(reservation);
        for (const c of fleet.cars) if (c.tag === "post" && c.state === "parked") avoid(c.x, c.z, c);
        if (g.mode === "walk" && g.speed < 0.3) avoid(f.x, f.z);
      }
      near.length = 0; for (const w of g.walkers ?? []) { if (w.on && Math.abs(w.x - f.x) < 90 && Math.abs(w.z - f.z) < 90 && g.collider.floor(w.x, w.z, 0.1) < 0.05) near.push(w); }
      if (g.crossing) for (const point of g.crossing) near.push(point);
      // The night race shares live streets without a reserved lane. At
      // daytime density a single queue on Tacuba can cost both racers
      // a minute. Ease arrivals to the previous race density and keep
      // cars already on the road. The full pool refills after the finish.
      const openRace = !!fleet.pilot && !reservation;
      const capacity = openRace ? Math.ceil(g.quality.traffic * .6) : g.quality.traffic;
      if (!filled) {
        filled = true; anchorX = Infinity; side = busSide = 1;
        hash();
        // Some plazas have very few legal approaches. Bound the search.
        for (let attempts = 0; attempts < capacity * 2 && drivers.length < capacity; attempts++) spawn(true, openRace);
        park();
      } else if ((pulse -= dt) < 0 && drivers.length < capacity) {
        const fast = !openRace && g.mode === "drive" && g.speed > 14;
        pulse = fast ? .045 : .08;
        const count = fast && drivers.length < capacity - 3 ? 3 : 1;
        for (let i = 0; i < count; ++i) if (!spawn(false, openRace)) break;
      }
      if (Math.floor(clock * 2) !== cursor) { cursor = Math.floor(clock * 2); park(); }
      const freeRoam = !siren && !reservation && !fleet.pilot && !g.missionDrive && !busy();
      const cruising = freeRoam && g.mode === "drive";
      const answered = neveria(dt, clock, cruising, greeting);
      courtesy.update(dt, greeting && !answered, cruising && !answered);
      greeting = false;
      countQueue();
      for (const d of drivers) think(d, dt, freeRoam, cruising); for (const d of drivers) move(d, dt);
      fleet.pilot?.(dt);
      fleet.patrol?.update(dt, rejoin);
      // Discs for whoever may bump into a car.
      const list = g.collider.dynamic; let n = 0;
      for (const c of fleet.cars) { if (c.stored || Math.abs(c.x - f.x) > 62 || Math.abs(c.z - f.z) > 62) continue; const s = Math.sin(c.heading), k = Math.cos(c.heading); for (const o of c.kind.discs) { const e = list[n] ?? (list[n] = { x: 0, z: 0, r: 0, owner: null }); e.x = c.x + s * o.z; e.z = c.z + k * o.z; e.r = o.r; e.owner = c; n++; } }
      list.length = n; fleet.commit(dt); fleet.quads.end();
    },
  };
}
