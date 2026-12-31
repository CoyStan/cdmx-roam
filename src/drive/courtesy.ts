// A short horn tap can ask the driver beside the player's lane to lift.
// The car directly ahead keeps its pace. Neither car changes its path.
import type { Game } from "../core/types";
import type { Driver } from "./traffic";

const duration = 4.5;
const probe = { x: 0, z: 0, dx: 0, dz: 0 };

function cruising(d: Driver) {
  const c = d.car, k = c.kind;
  return c.state === "ai" && !d.bus && !k.bar && !k.spec.motorcycle && k.id !== "ecobici" && k.length < 5.3 &&
    d.hurt <= 0 && !d.offX && !d.offZ && !d.pull && !d.yieldFor && !d.red && !d.holds.length && !!d.path[0]?.edge;
}

function straight(d: Driver) {
  const p = d.path[0], end = d.s + duration * Math.max(p.limit, d.v) + 14;
  if (d.s < d.car.kind.front - d.car.kind.tail || end >= p.len) return false;
  const x = Math.sin(d.car.heading), z = Math.cos(d.car.heading);
  for (let s = d.s; s < end + 6; s += 6) {
    p.at(Math.min(s, end), probe);
    if (probe.dx * x + probe.dz * z < .995) return false;
  }
  return true;
}

export function createCourtesy(g: Game, drivers: readonly Driver[]) {
  let inside: Driver | undefined, yielding: Driver | undefined;
  let age = 0, target = 0, cooldown = 0;
  let pending: Driver | undefined, patience = 0;

  function aligned(d: Driver, starting: boolean) {
    const c = d.car, x = g.focus.x - c.x, z = g.focus.z - c.z;
    const dx = Math.sin(c.heading), dz = Math.cos(c.heading);
    const behind = -x * dx - z * dz, side = z * dx - x * dz;
    return behind > (starting ? 9 : 4) && behind < 19 && side > -1.1 && side < (starting ? .65 : .8) &&
      Math.cos(g.heading - c.heading) > .993 && g.speed >= 4 && g.speed < d.v + 6;
  }

  function clear(a: Driver, b: Driver) {
    const c = b.car, dx = Math.sin(c.heading), dz = Math.cos(c.heading);
    // Don't slow a car with somebody close on its tail, even on a different link.
    for (const o of drivers) {
      if (o === b) continue;
      const x = o.car.x - c.x, z = o.car.z - c.z, behind = -x * dx - z * dz;
      if (behind >= 0 && behind < 6 + 2 * o.v && Math.abs(z * dx - x * dz) < 2.2) return false;
    }
    if (g.walkers) for (const w of g.walkers) if (w.on) {
      const x = w.x - c.x, z = w.z - c.z, ahead = x * dx + z * dz;
      if (ahead > -3 && ahead < 36 && Math.abs(z * dx - x * dz + 1.5) < 3.5) return false;
    }
    return !g.crossing?.length && a.car.brake < .6;
  }

  function cancel() { inside = yielding = undefined; }
  function reset() { cancel(); pending = undefined; }

  return {
    reset,
    get yielding() { return yielding; },
    update(dt: number, request: boolean, enabled: boolean) {
      cooldown = Math.max(0, cooldown - dt);
      if (!enabled) { reset(); return; }
      if (inside && yielding) {
        age += dt;
        if (age >= duration || !drivers.includes(inside) || !drivers.includes(yielding) ||
            !cruising(inside) || !cruising(yielding) || !aligned(inside, false) ||
            inside.s - yielding.s >= 13 || !clear(inside, yielding)) cancel();
        return;
      }
      if (pending && (request || (patience -= dt) <= 0 || !drivers.includes(pending) || !aligned(pending,true))) pending = undefined;
      if ((!request && !pending) || cooldown) return;
      for (const a of drivers) {
        if (pending && pending !== a) continue;
        // A tap as the two cars leave a junction used to disappear in
        // the time between the front and rear axles clearing the crossing.
        // Keep it only for this leader. Recheck both lanes before acting.
        if (request && a.holds.length && !a.red && a.v >= 5.8 && aligned(a,true)) {
          pending = a;
          patience = 1.1;
        }
        const p = a.path[0], e = p?.edge;
        if (!e || p.lane !== 0 || (p.dir > 0 ? e.fwd : e.back) !== 2 || e.lane < 2.9 ||
            a.v < 5.8 || !cruising(a) || !aligned(a, true) || !straight(a)) continue;
        for (const b of drivers) {
          const q = b.path[0];
          if (q?.edge !== e || q.dir !== p.dir || q.lane !== 1 || b.s - a.s > 2.1 || a.s - b.s > 4 ||
              b.v < 5.8 || b.car.brake >= .6 || !cruising(b) || !straight(b) || !clear(a, b)) continue;
          pending = undefined;
          inside = a; yielding = b; age = 0; cooldown = 8;
          target = Math.max(3.2, b.v - 3.7);
          return;
        }
      }
    },
    limit(d: Driver, gap: number, stop: number, person: boolean, turn: number) {
      if (person || gap < 9 || stop < 80 || Math.abs(turn) > .5) { cancel(); return Infinity; }
      return Math.max(-1.45, 1.5 * (target - d.v));
    },
    blink(d: Driver) { return d === yielding && age < .69; },
  };
}
