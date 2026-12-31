import type { Game } from "../core/types";
import type { Car, PaintTone } from "./fleet";

// Across from Nieves La Curva on Coahuila. Three ordinary kerb bays,
// in the order of the scoops on the wall. Each car can still be borrowed.
const flavours = [
  { key:"1,3,201", x:965.66, z:1648.96, paint:["#eb516b",.61], voice:1.09 },
  { key:"1,3,202", x:960.10, z:1650.22, paint:["#ffedbc",.53], voice:.92 },
  { key:"1,3,203", x:954.54, z:1651.48, paint:["#83c87d",.58], voice:1.19 },
] satisfies {key:string; x:number; z:number; paint:PaintTone; voice:number}[];

const paints = new Map(flavours.map(f => [f.key, f.paint]));
export function scoopPaint(key: string) {
  return paints.get(key);
}

export function createNeveria(g: Game, parked: ReadonlyMap<string, Car>) {
  // One wave of hazards as you turn the corner. A greeting gets
  // an audible reply, one car at a time, using the normal local horn mix.
  let age = -1, waveAgain = 0, answerAgain = 0, answer = false;
  const lit: (Car | undefined)[] = [];
  function present(f: typeof flavours[number]) {
    const car = parked.get(f.key);
    return car && car.state === "parked" && !car.own && car.kind.id === "vocho" &&
      !car.ghost && Math.hypot(car.x-f.x,car.z-f.z) < .36 ? car : undefined;
  }
  function clear(i: number) {
    const car = lit[i];
    if (car && car.state === "parked" && !car.own) {
      car.left = car.right = 0;
      car.dirty = true;
    }
    lit[i] = undefined;
  }
  function stop() {
    if (age < 0) return;
    for (let i=0; i<flavours.length; ++i) clear(i);
    age = -1;
  }
  return function update(dt: number, time: number, driving: boolean, greeting: boolean) {
    const {x,z} = g.focus;
    if (!driving || g.mode !== "drive" || g.photo || x < 936 || x > 982 ||
        Math.abs(z-1650+(x-960)*.226) > 11) {
      stop();
      return false;
    }
    const reply = greeting && time >= answerAgain && flavours.some(present);
    if (reply || age < 0 && time >= waveAgain && x > 968 && g.speed > 2 && Math.sin(g.heading) < -.65) {
      stop();
      age = 0;
      answer = reply;
      waveAgain = time + 25;
      if (reply) answerAgain = time + 12;
    }
    if (age < 0) return false;
    age += dt;
    for (let i=0; i<flavours.length; ++i) {
      const f = flavours[i];
      const t = age - (answer ? .22 + i*.31 : i*.19);
      const car = t >= 0 && t < .17 ? present(f) : undefined;
      if (!car) {
        if (lit[i]) clear(i);
        continue;
      }
      if (lit[i] === car) continue;
      lit[i] = car;
      car.left = car.right = 2; // Keep the lenses on through this whole .17 s note.
      car.dirty = true;
      if (answer) g.playNpcHorn?.(Math.hypot(car.x-x,car.z-z),f.voice,car.x,car.z);
    }
    if (age >= (answer ? 1.02 : .56)) stop();
    return reply;
  };
}
