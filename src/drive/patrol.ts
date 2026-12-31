// An ambient response to taking an occupied vehicle or repeatedly hitting
// traffic. No mission lock, save data, fines, forced stops or player inputs.
import type { Game } from "../core/types";
import { clamp, wrap } from "./body";
import type { Car, Fleet } from "./fleet";
import { lanePose } from "./place";

type Point = { x: number; z: number };
export type Pursuit = {
  phase: "chase" | "search" | "stopped" | "escaped";
  unit?: Car;
  progress: number;
};
declare module "../core/types" {
  interface Game {
    pursuit?: Pursuit;
  }
}

const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.z-b.z);
const SAMPLES = 128;

export function createPatrol(g: Game, fleet: Fleet, busy: () => boolean) {
  // Follow the corners the driver actually took. A ring covers over 250 m,
  // beyond sighting distance. Clear space and braking still govern motion.
  const trail = Array.from({length:SAMPLES}, () => ({x:0,z:0}));
  let first = 0, last = 0;
  const probe = {x:0, z:0};
  let timer = 0, quiet = 0, age = 0, stopped = 0, unseen = 0, blocked = 0;
  let impact: Car | undefined, retired: Car | undefined;
  const unavailable = () => busy() || !!g.missionDrive || !!fleet.pilot || g.mode === "title";
  const clear = (a: Point, b: Point) => g.collider.sweep(a.x,a.z,b.x,b.z,1.45) > .99;

  // A dispatched vehicle can appear only outside the camera frustum. The
  // same restriction applies when recycling one after the siren goes quiet.
  const mirrors = () => g.firstPerson && g.vehicle === "moto" && g.quality.post && !g.quality.reuseShadows;
  function behind(p: Point) {
    if (mirrors() && distance(p, g.focus) < 94) return false;
    const camera = g.camera, e = camera.matrixWorld.elements;
    const x=p.x-camera.position.x, z=p.z-camera.position.z;
    return x*e[8]+z*e[10] > 5;
  }

  function reset() {
    if (retired) fleet.remove(retired);
    if (g.pursuit?.unit) fleet.remove(g.pursuit.unit);
    retired = impact = g.pursuit = undefined;
    quiet = timer = 0;
  }
  g.on("teleport",reset);

  function report(car: Car, taken = false) {
    if (quiet > 0 || g.pursuit || g.mode !== "drive" || unavailable() ||
        car.ghost || car.stored || car.kind.id === "ecobici" || car.tag === "patrol" ||
        !fleet.kinds.patrulla_ssc) return;
    if (!taken && car.kind.id !== "patrulla_ssc") {
      if (!impact) { impact = car; timer = 10; return; }
      if (impact === car) return;
    }
    if (retired) {
      if (!behind(retired)) return;
      fleet.remove(retired);
      retired = undefined;
    }
    impact = undefined;
    first = last = 0;
    trail[0].x = g.focus.x; trail[0].z = g.focus.z;
    timer = .25;
    age = stopped = unseen = blocked = 0;
    g.pursuit = { phase:"chase", progress:0 };
  }

  // Prefer a patrol already following traffic. Otherwise look for a real
  // open lane behind the driver, never clearing other cars to make space.
  function dispatch(): Car | undefined {
    const here = g.focus, sx = Math.sin(g.heading), sz = Math.cos(g.heading);
    for (const c of fleet.cars) {
      if (c.kind.id !== "patrulla_ssc" || !c.ai || c.state !== "ai" || c.tag || c.stored) continue;
      const d = distance(c,here), dx = here.x-c.x, dz = here.z-c.z;
      if (d < 15 || d > 76 || dx*sx+dz*sz < d*.62 || dx*Math.sin(c.heading)+dz*Math.cos(c.heading) < d*.84 ||
          !clear(c,here)) continue;
      c.ai = null; // traffic releases the lane and any junction claim next tick
      c.tag = "patrol";
      c.left = c.right = 0;
      return c;
    }
    const kind = fleet.kinds.patrulla_ssc;
    // Try more than one point on a curve. A stopped queue can occupy
    // every lane at the first sample. Do not spawn inside the mirror.
    const start = mirrors() ? 97 : 29 + Math.min(22, g.speed*.8);
    const open = (x: number, z: number, h: number) => {
      probe.x=x; probe.z=z;
      const dx = here.x-x, dz = here.z-z, d = Math.hypot(dx,dz);
      if (d < 19 || d > 104 || dx*sx+dz*sz < d*.56 || !behind(probe) ||
          dx*Math.sin(h)+dz*Math.cos(h) < d*.76 || !g.collider.onRoad(x,z) ||
          !clear(probe,here)) return Infinity;
      for (const o of fleet.cars) if (!o.stored && o.reach(x,z) < 3.7) return Infinity;
      for (const p of g.walkers ?? []) if (p.on && distance(p,probe) < 3.6) return Infinity;
      for (const disc of kind.discs) {
        probe.x=x+Math.sin(h)*disc.z; probe.z=z+Math.cos(h)*disc.z;
        if (g.collider.resolve(probe,disc.r,.1,.45)) return Infinity;
      }
      return 0;
    };
    let at = null;
    for (let d = start; !at && d <= Math.min(98, start+36); d += 17) {
      at = lanePose(g, here.x-sx*d, here.z-sz*d, 25, g.heading, kind.discs, open);
    }
    if (!at) return;
    const unit = fleet.add("patrulla_ssc","ai");
    if (!unit) return;
    Object.assign(unit,at);
    unit.y = g.collider.floor(at.x,at.z,.15);
    unit.speed = clamp(g.speed*.8,7,24);
    unit.tag = "patrol";
    return unit;
  }

  function follow(c: Car, dt: number) {
    const f = g.focus;
    if (distance(f,trail[last])>2) {
      last = (last+1)%SAMPLES;
      if (first === last) first = (first+1)%SAMPLES;
      trail[last].x=f.x; trail[last].z=f.z;
    }
    const look = 5 + c.speed*.34;
    while (first !== last && distance(c,trail[first]) < look) first=(first+1)%SAMPLES;
    const point = trail[first], bearing = Math.atan2(point.x-c.x,point.z-c.z);
    const turn = wrap(bearing-c.heading), spec = c.kind.spec;
    const range = distance(f,c), direct = clear(c,f);
    const hx = Math.sin(c.heading), hz = Math.cos(c.heading);
    const v = c.speed;
    let target = Math.min(43, Math.max(12, g.speed+6), Math.sqrt(80/Math.max(.01,Math.abs(turn))));
    if (direct) target = Math.min(target, Math.sqrt(Math.max(0,range-7)*22 + Math.max(0,g.speed)**2));
    // Look a braking distance ahead. A queue or a pedestrian can shake
    // the unit off. The patrol can't drive through traffic to stay close.
    const reach = 7 + v*.4 + v*v/26;
    let roomAhead = Infinity;
    for (const o of fleet.cars) {
      if (o===c || o.stored) continue;
      const dx=o.x-c.x, dz=o.z-c.z, along=dx*hx+dz*hz;
      if (along < 0 || along > reach+o.kind.length) continue;
      const side=Math.abs(dz*hx-dx*hz);
      if (side > o.kind.length+1) continue;
      const a=o.heading-c.heading, front=Math.cos(a);
      const halfWidth=(o.kind.width*Math.abs(front)+o.kind.length*Math.abs(Math.sin(a)))/2;
      if (side>halfWidth+1.02) continue;
      const halfLength = (o.kind.length*Math.abs(front) + o.kind.width*Math.abs(Math.sin(a)))/2;
      const room = along-c.kind.nose-halfLength;
      roomAhead = Math.min(roomAhead, room-.35);
      const lead=Math.max(0,o.speed*front);
      target=Math.min(target, room < 1.6 ? 0 : Math.sqrt(lead*lead+(room-1.6)*24));
    }
    for (const p of g.walkers ?? []) {
      if (!p.on) continue;
      const dx=p.x-c.x, dz=p.z-c.z, along=dx*hx+dz*hz;
      if (along<0 || along>reach || Math.abs(dz*hx-dx*hz)>1.6) continue;
      roomAhead = Math.min(roomAhead, along-c.kind.nose-1);
      target=Math.min(target,Math.sqrt(24*Math.max(0,along-4)));
    }

    const yaw=clamp(turn,-dt*Math.min(v*.22,14/Math.max(5,v)),dt*Math.min(v*.22,14/Math.max(5,v)));
    const heading=wrap(c.heading+yaw), s=Math.sin(heading), k=Math.cos(heading);
    let speed = Math.max(0,v+clamp(target-v,-spec.brake*dt,spec.accel*dt));
    // A sudden cut-in may leave less room than the braking distance.
    speed = Math.min(speed, Math.max(0, roomAhead)/dt);
    // Limit each sweep to under one metre, also at low frame rates.
    const steps=Math.max(1,Math.ceil(speed*dt));
    for (let i=0;i<steps;i++) {
      const x=c.x+s*speed*dt/steps, z=c.z+k*speed*dt/steps;
      let valid=g.collider.onRoad(x,z);
      if (valid) for (const disc of c.kind.discs) {
        probe.x=x+s*disc.z; probe.z=z+k*disc.z;
        if (g.collider.resolve(probe,disc.r,c.y,.45)) {valid=false; break;}
      }
      if (!valid) {speed=0; break;}
      c.x=x; c.z=z; c.heading=heading;
      c.spin+=speed*dt/steps/spec.wheelRadius;
    }
    c.y=g.collider.floor(c.x,c.z,c.y);
    c.vx=c.vz=c.spinRate=0;
    c.steer=-clamp(turn,-.5,.5);
    c.brake=speed<v-.02 || speed<.5 ? 1 : 0;
    c.speed=speed;
    c.flash=1;
    c.dirty=true;
    blocked = speed < 1 && (range > 23 || !direct) ? blocked+dt : 0;
    return direct && range<105 && blocked<2.5;
  }

  function finish(state: Pursuit, phase: "stopped"|"escaped") {
    state.phase=phase; state.progress=1;
    retired=state.unit; state.unit=undefined;
    if (retired) {
      retired.flash=0; retired.brake=1; retired.dirty=true;
    }
    timer=2.25; quiet=12;
  }

  function update(dt: number, rejoin?: (c: Car) => boolean) {
    if (dt<=0 || g.paused || g.photo) return;
    if (timer>0) timer-=dt;
    if (quiet>0) quiet-=dt;
    if (retired) {
      const far = distance(retired, g.focus);
      if (!fleet.cars.has(retired) || far > 210 || (far > 20 && behind(retired))) {
        fleet.remove(retired); retired=undefined;
      } else if (retired.brake > 0 && rejoin?.(retired)) {
        retired=undefined;
      } else {
        // No lane at this angle. Park with hazards until out of view.
        retired.speed = retired.brake = 0;
        retired.left = retired.right = 1;
      }
    }
    const p=g.pursuit;
    if (!p && !impact) return;
    if (unavailable()) { reset(); return; }
    if (!p) { if (timer<=0) impact=undefined; return; }
    if (p.phase==="stopped" || p.phase==="escaped") {
      if (timer<=0) g.pursuit=undefined;
      return;
    }
    age+=dt;
    if (!p.unit && timer<=0 && age<=3.5) {
      timer=.4; p.unit=dispatch();
      if (p.unit) {
        // The driver can cover a whole block while the unit is looking for
        // a lane. Start at the current position, not a stale dispatch point.
        first=last;
        trail[last].x=g.focus.x; trail[last].z=g.focus.z;
      }
    }
    if (p.unit && !fleet.cars.has(p.unit)) { reset(); return; }
    const seen=p.unit ? follow(p.unit,dt) : age<3.5;
    unseen=seen ? 0 : unseen+dt;
    const pullingOver = g.speed<1.1 && (g.mode==="walk" || g.input.gas<.05 && g.input.y<.05);
    stopped = pullingOver && seen ? stopped+dt : 0;
    p.phase=unseen>.8 ? "search" : "chase";
    p.progress=unseen>0 ? unseen/5.5 : stopped/3;
    if (unseen>=5.5) finish(p,"escaped");
    else if (stopped>=3) finish(p,"stopped");
  }

  return {update,report,reset};
}
