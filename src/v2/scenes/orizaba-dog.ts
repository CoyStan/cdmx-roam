import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";

// The west pavement from Querétaro to Zacatecas in c_1_2. Travel north
// in metres from the corner. Positive lateral offsets face the shops.
const x0 = 903.18, z0 = 1311, heading = -2.9082, end = 77;
const s = Math.sin(heading), c = Math.cos(heading);
const along = (x: number, z: number) => (x-x0)*s + (z-z0)*c;
const across = (x: number, z: number) => (x-x0)*c - (z-z0)*s;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b,v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const approach = (v: number, target: number, step: number) => v + clamp(target-v,-step,step);
export type Runner = {
  x: number; z: number; a: number; speed: number; phase: number; stride: number; time: number;
  alert: number; look: number; spring: number; bow: number; sniff: number; calm: boolean;
};

export function orizabaDog(g: Game) {
  const pose: Runner = {
    x: x0-c, z: z0+s, a: 0, speed: 0, phase: 0, stride: 0, time: 0, alert: 0, look: 0,
    spring: 0, bow: 0, sniff: 0, calm: false,
  };
  let pos = 0, side = -1, angle = heading + Math.PI, v = 0, previous = NaN;
  let go = 1, play = 0, rest = 0, hop = 0, airborne = false, out = false;
  let inside = Infinity, middle = Infinity, outside = Infinity, edge = 0, low = 0, high = 1;
  function clear() {
    pos = v = play = rest = hop = pose.phase = pose.time = pose.look = pose.alert = 0;
    angle = heading + Math.PI;
    pose.x = x0-c;
    pose.z = z0+s;
    previous = NaN;
    go = 1;
    side = -1;
    airborne = out = false;
  }

  // Look ahead in both strips. A pair of neighbours walking abreast
  // will make the dog wait for a gap.
  function obstacle(x: number, z: number, radius: number, sign: number) {
    const d = sign * (along(x,z) - pos);
    if (d < -radius || d > 6 + radius) return;
    const u = across(x,z), r2 = radius*radius;
    if (Math.abs(u-1) < radius) inside = Math.min(inside,d-Math.sqrt(r2-(u-1)**2));
    if (Math.abs(u) < radius) middle = Math.min(middle,d-Math.sqrt(r2-u*u));
    if (Math.abs(u-edge) < radius) outside = Math.min(outside,d-Math.sqrt(r2-(u-edge)**2));
    // Finish passing on the chosen side. The pavement opening up past
    // the tree is no reason to cut back across somebody's feet.
    if (d < 2.6) {
      if (side>u && u+radius<=1) low = Math.max(low,Math.min(1,u+radius+.2));
      if (side<u && u-radius>=edge) high = Math.min(high,Math.max(edge,u-radius-.2));
    }
  }

  function update(dt: number) {
    const p = g.focus;
    if (g.mode !== "walk" || p.x < 840 || p.x > 945 || p.z < 1195 || p.z > 1352 ||
        !g.chunks.list.has("1,2")) {
      if (Number.isFinite(previous)) clear();
      return;
    }
    if (g.handoff || g.missionDrive || g.selfPortrait || g.portraitSpace || g.audienceSpace ||
        (!g.photo && g.canRecover?.() === false)) return;
    if (g.paused || g.photo) return Number.isFinite(previous) && !out ? pose : undefined;
    const u = across(p.x,p.z), t = along(p.x,p.z);
    // A map-pin arrival can be right on this doorstep. Start clear of
    // the arrival, without leaving a permanent hole along the run.
    if (!Number.isFinite(previous) && t*t+(u-side)**2 < 1.6**2) pos = t+2.2;
    const gap = t-pos;
    const visible = gap*gap + (u-side)**2 < (out ? 33 : 37)**2;
    if (!visible && pos === 0) {
      previous = NaN;
      out = true;
      return;
    }
    out = !visible;
    const speed = Number.isFinite(previous) && dt > 0 ? clamp((t-previous)/dt,-9,9) : 0;
    previous = t;
    const calm = reducedMotion();
    // A reversal at full tilt briefly puts the runner behind the player.
    // Give it enough room to brake, turn and overtake on the return leg.
    const near = Math.abs(gap) < (play ? 17 : 11) && u > -2.25 && u < 2.3 && p.y < 1.5;
    const moving = near && Math.abs(speed) > .75 && t > -10 && t < end+3;
    pose.time += dt;
    play = Math.max(0,play-dt);
    if (moving && (play || Math.abs(gap) < 1.5 || gap*speed < 0 && Math.abs(gap) < 3.5+.54*Math.abs(speed))) {
      go = Math.sign(speed);
      play = 3.4;
    }
    const racing = !!play && moving;
    const forward = racing ? go : -1;
    // Start turning as the walker crosses Querétaro. Keep a short lead
    // in the chase view, slow on release and wait for a return sprint.
    // In first person keep the paws below the horizon and inside the
    // narrower horizontal field of view on a phone held upright.
    const lead = g.firstPerson ? clamp(2/g.camera.aspect,3.8,4.8) : 1.85 + Math.abs(speed)*.16;
    let goal = racing ? clamp(Math.abs(speed) + (lead + gap*go)*2.8,0,12.4) : play ? 0 : 4;
    const room = forward > 0 ? end-pos : pos;
    goal = Math.min(goal,Math.sqrt(35*room));

    // Run on the open side of the over-shoulder camera. Ease around the
    // planter, first lamp, jacaranda, two bins and tree in that order.
    // Each line leaves at least a body width around the fixture.
    edge = Math.max(-1, -.26-.21*Math.max(0,Math.abs(pos-5.25)-1.1),
      -.68-.19*Math.abs(pos-14.48), -.13-.21*Math.max(0,Math.abs(pos-21.6)-.75),
      -.59-.18*Math.abs(pos-34.25), -.8-.18*Math.abs(pos-48.75),
      -.54-.18*Math.abs(pos-64.1), -.82-.18*Math.abs(pos-77));
    inside = middle = outside = Infinity;
    low = edge;
    high = 1;
    if (visible) {
      // Even at the tree there is room to pass one person on either
      // side. A larger exclusion radius can strand the dog behind them.
      if (Math.abs(gap) < 6) obstacle(p.x,p.z,.55,forward);
      const walkers = g.walkers;
      if (walkers) for (let i=0; i<walkers.length; i++) {
        const w: {on:boolean; x:number; z:number; pet?:{x:number;z:number}} = walkers[i];
        if (!w.on || Math.abs(w.z-pose.z)>10) continue;
        obstacle(w.x,w.z,.55,forward);
        if (w.pet) obstacle(w.pet.x,w.pet.z,.79,forward);
      }
      for (const d of g.collider.dynamic) {
        if (Math.abs(d.z-pose.z)<10) obstacle(d.x,d.z,d.r+.58,forward);
      }
      const space = Math.max(inside,middle,outside);
      if (space < 5) goal = Math.min(goal,Math.sqrt(38*Math.max(0,space-.63)));
    }
    const lookAhead = goal > 0 ? 4.7 : 1.2;
    let lane = edge;
    if (outside < lookAhead && Math.max(inside,middle)>outside)
      lane = middle >= lookAhead || middle >= inside ? 0 : 1;
    if (low<=high) lane = clamp(lane,low,high);
    const lateral = approach(side,lane,dt*4.15) - side;
    side += lateral;

    const target = goal * forward;
    const steer = Math.atan2(lateral*forward,Math.max(5,Math.abs(v))*dt);
    const turn = goal > .1 || racing ? heading + (forward < 0 ? Math.PI : 0) + steer :
      near ? Math.atan2(p.x-pose.x,p.z-pose.z) : heading + Math.PI;
    const before = angle;
    const delta = wrap(turn-angle);
    if (Math.abs(v) < .85 || Math.abs(delta) < 1.3) angle += clamp(delta,-10*dt,10*dt);
    const aligned = Math.abs(wrap(turn-angle)) < .6;
    const next = approach(v,aligned ? target : 0,(target*v > 0 && goal > Math.abs(v) ? 18 : 24)*dt);
    const old = pos;
    pos = clamp(pos+(v+next)*dt*.5,0,end);
    v = pos===0 || pos===end ? 0 : next;
    const metres = Math.hypot(pos-old,lateral) + .19*Math.abs(angle-before);
    pose.speed = dt ? metres/dt : 0;
    pose.stride = .56 + .217*pose.speed;
    pose.phase += metres / pose.stride;
    pose.x = x0 + s*pos + c*side;
    pose.z = z0 + c*pos - s*side;
    pose.a = angle;
    pose.calm = calm;
    if (!visible) return;

    // Echo the actual jump once, including stick/touch input. A short
    // crouch and a longer settle bookend the ballistic part of the leap.
    const up = p.y > .27;
    if (!calm && near && !airborne && up && !hop) hop = .65;
    airborne = up;
    hop = Math.max(0,hop-dt);
    const flight = clamp((.55-hop)/.4,0,1);
    pose.spring = calm ? 0 : 1.18*flight*(1-flight);
    rest = pose.speed < .25 ? rest+dt : 0;
    const bow = play && near ? Math.sin(Math.PI*clamp((rest-.1)/.8,0,1)) : 0;
    const load = hop > .55 ? (.65-hop)*10 : hop > .45 ? (hop-.45)*10 :
      hop < .21 ? Math.sin(Math.PI*hop/.21) : 0;
    pose.bow = calm ? 0 : Math.max(bow,load*.63);
    pose.alert += ((near ? 1 : 0)-pose.alert)*Math.min(1,dt*6);
    pose.sniff = Math.max(0,Math.sin(pose.time*1.35))**2 * (1-pose.alert) * clamp(rest-.4,0,1);
    const gaze = wrap(Math.atan2(p.x-pose.x,p.z-pose.z)-angle);
    pose.look += (pose.alert*clamp(gaze,-1.12,1.12)*(racing ? .24 : 1)-pose.look)*Math.min(1,dt*8);
    if (g.arrivals?.reserved(pose.x,pose.z,.7)) return;
    return pose;
  }
  return { update, clear };
}
