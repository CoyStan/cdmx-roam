import type { Game } from "../../core/types";
import { clamp } from "../../drive/body";
import { fleetFor, type Car } from "../../drive/fleet";
import type { Pose } from "../../drive/place";
import { trafficReservations } from "../../drive/traffic";

// Edge 13363, westbound lane 1. At the shutter mark the centre of the
// Vocho falls on the line from the camellón to La de Siempre's lettering.
const mark: Pose = {x:37.6616,z:1116.4741,heading:-1.3577538};
const dx = Math.sin(mark.heading), dz = Math.cos(mark.heading);
export const SWEEP_AT = 3.2;
const tail = 2.05, end = SWEEP_AT + tail, speed = 7.5;
const radius = 22.7;

// Integrate the throttle analytically. Luz picks up speed to the shutter
// mark, then lifts and brakes into the right bend before Valladolid. The
// same clock drives the viewfinder prediction, body and tyre rotation.
function distance(t: number) {
  const u = t < 0 ? t / SWEEP_AT : t / tail;
  return t * (speed - (t < 0 ? 1.8 : 3.2) * u * u / 3);
}
const start = distance(-SWEEP_AT);

function place(s: number, pose: Pose) {
  // Round the last two graph vertices with a tangent arc, rather than
  // snapping the front axle to each new heading as it crosses a vertex.
  const bend = Math.max(0, s - 1) / radius;
  const forward = Math.min(s, 1) + radius * Math.sin(bend);
  const right = radius * (1 - Math.cos(bend));
  pose.x = mark.x + dx*forward - dz*right;
  pose.z = mark.z + dz*forward + dx*right;
  pose.heading = mark.heading - bend;
  return pose;
}

export function passAt(seconds: number): Pose {
  return place(distance(clamp(seconds,0,end) - SWEEP_AT), {...mark});
}

// Only this carriageway and its kerbs cross the photograph. Cars farther
// down the avenue and buses behind the photographer keep moving normally.
function inShot(x: number, z: number) {
  const along = (x-mark.x)*dx + (z-mark.z)*dz;
  const side = (z-mark.z)*dx - (x-mark.x)*dz;
  return along > -36 && along < 24 && side > -12 && side < 8;
}

export function createPass(g: Game, fleet = fleetFor(g)) {
  if (!fleet || fleet.pilot || trafficReservations.has(fleet)) return null;
  const car = fleet.add("vocho","ai",["#ff7016",.27]);
  if (!car) return null;
  // The same tag requests Luz's close-up LOD and keeps the car out of
  // the vehicle picker. The live seat, contact shadows and wheel contact
  // are drawn by the normal fleet batch.
  car.tag = "turno-luz";
  // Out of the chase the headlights follow the street lighting. At
  // twelve metres a daytime beam would blow out half the front fender.
  car.dusk = .22;
  car.lights = g.time==="noche" ? 1 : 0;
  const vehicle = car;
  const previous = fleet.omitFromShot, crowd = g.portraitSpace;
  const space = g.portraitSpace = {x:40,z:1119,radiusSq:14*14};
  const reservation = {
    vehicle, atCut:true, lanes:[mark], occupied:inShot,
    // Keep the mouth of Valladolid clear through the turn out of frame.
    giveWay:(x:number,z:number)=>Math.hypot(x-20.88,z-1115.98)<5,
  };
  trafficReservations.set(fleet,reservation);
  let elapsed = 0, disposed = false, exposing = false;
  const mask = (other: Car) => other === vehicle ? elapsed === 0 || elapsed >= end :
    inShot(other.x,other.z) || !!previous?.(other);
  fleet.omitFromShot = mask;

  function pose() {
    const t = elapsed - SWEEP_AT, duration = t < 0 ? SWEEP_AT : tail;
    const u = t/duration, change = t < 0 ? 1.8 : 3.2;
    const s = distance(t), v = speed - change*u*u;
    const turn = clamp(s/2,0,1);
    const spec = vehicle.kind.spec;
    place(s,vehicle);
    vehicle.y = g.collider.floor(vehicle.x,vehicle.z,.15);
    vehicle.speed = v;
    vehicle.spin = (s-start) / vehicle.kind.radius;
    vehicle.steer = -Math.atan(spec.wheelbase/radius)*turn;
    vehicle.roll = v*v/radius*spec.suspension.roll*turn;
    vehicle.pitch = 2*change*u/duration*spec.suspension.pitch;
    vehicle.brake = clamp((u-.15)*4,0,1);
    vehicle.vx = vehicle.vz = vehicle.spinRate = 0;
  }
  function move(dt: number) {
    if (disposed || elapsed >= end || g.paused || g.photo || dt <= 0) return;
    // Resolve a 1/20 s photograph over about a fifth of a second. More
    // intermediate positions keep letters from appearing four times.
    // Only the car and the lens slow, and only after the player's input.
    elapsed = Math.min(end,elapsed+(exposing ? dt*.24 : dt));
    pose();
  }
  pose();
  fleet.pilot = move;
  return {
    get time() { return elapsed; },
    get done() { return elapsed >= end; },
    locate(): Readonly<Pose> { return vehicle; },
    expose() { exposing=true; },
    // With traffic active the pilot already advanced just before the
    // batch was drawn. Do not integrate the same frame a second time.
    update(dt: number) { if (!fleet.traffic) move(dt); },
    restart() {
      if (disposed) return;
      elapsed = 0;
      exposing = false;
      pose();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (fleet.pilot === move) fleet.pilot = undefined;
      if (trafficReservations.get(fleet) === reservation) trafficReservations.delete(fleet);
      if (fleet.omitFromShot === mask) fleet.omitFromShot = previous;
      if (g.portraitSpace === space) g.portraitSpace = crowd;
      fleet.remove(vehicle);
      const discs = g.collider.dynamic;
      for (let i=discs.length-1; i>=0; --i) if (discs[i].owner === vehicle) discs.splice(i,1);
    },
  };
}
