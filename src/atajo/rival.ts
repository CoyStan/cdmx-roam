import type { Game, Graph } from "../core/types";
import { clamp, wrap } from "../drive/body";
import type { Car, Fleet } from "../drive/fleet";
import { junction } from "../drive/route";
import { trafficReservations } from "../drive/traffic";
import { courses, REUNION, START } from "./course";
import { pace } from "./pace";

const road = courses.cut;
const cell = (x: number, z: number) => Math.floor(x/32)*8192 + Math.floor(z/32);
const strands = new Set(["Avenida Querétaro","Calle Córdoba","Calle Chiapas",
  "Avenida Cuauhtémoc","Calle Coahuila","Calle Orizaba"]);

// Index the two streets together once. Keep the outside lanes and all
// other blocks alive while the two cars have a clear line through Roma.
function corridor(graph: Graph) {
  type Mark = { x: number; z: number };
  const cells = new Map<number, Mark[]>(), lanes: Mark[] = [];
  const p = { ...START };
  function mark(x: number, z: number) {
    const q = { x, z };
    for (let i=-1; i<=1; i++) for (let j=-1; j<=1; j++) {
      const k = cell(x,z) + 8192*i+j;
      let bucket = cells.get(k);
      if (!bucket) cells.set(k, bucket = []);
      bucket.push(q);
    }
  }
  for (const line of [road, courses.avenue]) {
    const start = line === road ? 0 : line.forkS-10;
    const end = line === road ? road.end + 110 : line.reunionS;
    for (let s=start; s<end; s+=2) {
      line.at(s, 0, p);
      mark(p.x,p.z);
    }
    for (let s=start+10; s<end; s+=25) {
      line.at(s, 0, p);
      lanes.push({ x:p.x, z:p.z });
    }
  }
  function near(x: number, z: number, r: number) {
    const group = cells.get(cell(x,z));
    if (group) for (const q of group) {
      if ((q.x-x)**2 + (q.z-z)**2 < r*r) return true;
    }
    return false;
  }
  // Traffic makes one decision for a divided crossing. At Doctor Balmis
  // the representative node lies 16 m across Cuauhtémoc from our lane.
  // Find it from either half, then reserve only exits that follow the route.
  const crossings = new Map<number, Set<string>>();
  const nodes = graph.nodes, q = { x:0, z:0, dx:0, dz:0 };
  for (let n=0; n<graph.out.length; n++) {
    if (!near(nodes[n*2],nodes[n*2+1],8)) continue;
    const key = junction(n);
    let entries = crossings.get(key);
    if (!entries) crossings.set(key, entries = new Set());
    for (const id of graph.out[n]) {
      const edge = graph.edges[id];
      if (!strands.has(edge.name)) continue;
      const ahead = Math.min(14, edge.length);
      graph.at(edge,edge.a===n ? ahead : edge.length-ahead,q);
      if (near(q.x,q.z,5)) entries.add(edge.name);
    }
  }
  // Frontera merges so gradually that a car waiting at its stop line
  // projects into the racing lane. Queue it one junction before the merge.
  const merge = graph.nearest(REUNION.x,REUNION.z,60,e=>e.name==="Calle Frontera")?.edge;
  if (merge) {
    crossings.set(junction(merge.a), new Set([merge.name]));
    for (let s=0; s<merge.length; s+=2) {
      graph.at(merge,s,q);
      mark(q.x,q.z);
      if (s%16===8) lanes.push({ x:q.x, z:q.z });
    }
  }
  return { near, lanes, crossings };
}

export function createRival(g: Game, fleet: Fleet, clock: () => number) {
  if (fleet.pilot || trafficReservations.has(fleet)) return;
  const car = fleet.add("vocho", "ai", ["#ff7016", .27]);
  if (car) return stage(g, fleet, car, clock);
}

function stage(g: Game, fleet: Fleet, car: Car, clock: () => number) {
  const street = corridor(g.graph);
  const occupied = (x: number, z: number, parked: boolean) => street.near(x,z,parked ? 4.2 : 4.9);
  const sample = { s:0, speed:0, acceleration:0 };
  const p = { ...START }, ahead = { ...START };
  let lane = 2.27, passingLeft = false, last = 0;
  car.tag = "atajo-luz";
  car.lights = 1;
  car.dusk = -1;
  function approaching(x: number, z: number, heading: number, horizon: number) {
    const d = x*x+z*z;
    return d < 45*45 || (d < horizon*horizon && x*Math.sin(heading)+z*Math.cos(heading) > -8);
  }
  function giveWay(x: number, z: number, _from?: string, to?: string, key?: number) {
    const entries = key === undefined ? undefined : street.crossings.get(key);
    if (!entries && !street.near(x,z,8)) return false;
    if (to && entries?.has(to)) return true;
    // Braking into a corner must not briefly release the next crossing.
    // Leave room to accelerate out, then release traffic behind both cars.
    return approaching(x-g.focus.x,z-g.focus.z,g.heading,clamp(4*g.speed+90,150,255)) ||
      approaching(x-car.x,z-car.z,car.heading,160);
  }
  function pilot(dt: number) {
    const t = clock();
    const { s, speed, acceleration } = pace(t, sample);
    road.at(s, 0, p);
    const dx = g.focus.x-p.x, dz = g.focus.z-p.z;
    const along = dx*Math.sin(p.heading) + dz*Math.cos(p.heading);
    const side = dz*Math.sin(p.heading) - dx*Math.cos(p.heading);
    // Pick a side before overtaking. Commit while alongside, then move
    // back to the inside. Her clock is fixed even if you stop for a photo.
    if (along > 13 && along < 42 && Math.abs(side) < 5 && g.speed < speed) {
      if (side > .62) passingLeft = true;
      if (side < -.62) passingLeft = false;
    } else if (Math.abs(along) > 52 || along < -11 || Math.abs(side) > 10) passingLeft = false;
    // A full car width beside the racing line. Tuck the wheels inside
    // four measured kerbs. Never change sides in the player's blind spot.
    const apex = Math.min(Math.abs(s-158),Math.abs(s-373),Math.abs(s-644),
      Math.abs(s-755),Math.abs(s-1116),Math.abs(s-1473));
    let width = 1.84 + .47*clamp((apex-6)/14,0,1);
    // Leave the middle open as she signals right on Querétaro. Chiapas
    // is a left, so give the overtaking car the inside of the corner.
    // These offsets affect neither her clock nor her split.
    if (!passingLeft && s < 154) {
      width = 2.31 + .46 * clamp((s-68)/43,0,1) - .93 * clamp((s-144)/10,0,1);
    } else if (!passingLeft && s > 320 && s < 408) {
      width = 2.31 + .32 * clamp(Math.min((s-320)/28,(380-s)/13),0,1);
    }
    const target = passingLeft ? -width : width;
    const velocity = clamp((target-lane)*4, -4, 4);
    lane += velocity*dt;
    road.at(s, lane, car);
    road.at(s+2.5, lane, ahead);
    const yaw = wrap(ahead.heading-car.heading);
    car.heading = wrap(car.heading - Math.atan2(velocity, Math.max(9,speed)));
    car.speed = speed;
    car.spin = s/car.kind.radius;
    car.steer = clamp(yaw,-.56,.56);
    car.pitch = clamp(-acceleration*.0035,-.035,.039);
    car.roll = clamp(yaw*speed*speed*.0019,-.062,.062);
    car.vx = car.vz = car.spinRate = 0;
    car.brake = speed < .2 || acceleration < -2 ? 1 : 0;
    car.y = g.collider.floor(car.x, car.z, .15);
    car.left = car.right = 0;
    for (const turn of road.turns) {
      if (turn.s > s-5 && turn.s < s+70) {
        if (turn.direction === "right") car.right = 1;
        else car.left = 1;
        break;
      }
    }
    car.dirty = true;
    last = t;
  }
  function reset() {
    lane = 2.27; passingLeft = false;
    pilot(0);
    trafficReservations.set(fleet, { vehicle:car, atCut:true, clearOwnedLane:true, lanes:street.lanes, occupied, giveWay });
    // The grid/retry is the only cut. Recycle conflicting traffic before
    // publishing the new view. Keep the player's own parked vehicles.
    for (const c of fleet.cars) {
      if (c === car || c.own || c.ghost || c.tag === "post" || c.tag === "atajo-market") continue;
      if (occupied(c.x,c.z,c.state === "parked")) fleet.traffic?.clear(c.x,c.z,.05);
    }
  }
  fleet.pilot = pilot;
  reset();
  return {
    car, reset,
    update(dt:number) { if (!fleet.traffic && last !== clock()) pilot(dt); },
    dispose() {
      if (fleet.pilot === pilot) fleet.pilot = undefined;
      if (trafficReservations.get(fleet)?.vehicle === car) trafficReservations.delete(fleet);
      fleet.remove(car);
    },
  };
}
