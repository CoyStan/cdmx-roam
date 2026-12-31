import type { Game } from "../core/types";
import type { Car, Fleet } from "./fleet";

type Lane = (x: number, z: number, parked: boolean) => boolean;

// The player can start the race in the middle of either route. Keep the
// previous vehicle in its garage slot, out of the street for all retries.
// A long vehicle may obstruct the track with only one end.
export function createRaceParking(g: Game, fleet: Fleet) {
  const waiting = new Set<Car>();
  function conflict(c: Car, lane: Lane) {
    const dx = Math.sin(c.heading), dz = Math.cos(c.heading);
    return c.kind.discs.some(d => lane(c.x+d.z*dx, c.z+d.z*dz, true));
  }
  function clear(c: Car) {
    // Never reappear beneath the player or directly in their path.
    const approach = (c.x-g.focus.x)*Math.sin(g.heading) + (c.z-g.focus.z)*Math.cos(g.heading);
    if (c.reach(g.focus.x,g.focus.z) < 2 + (approach > 0 ? Math.min(100,g.speed*2) : 0)) return false;
    const dx = Math.sin(c.heading), dz = Math.cos(c.heading);
    for (const other of fleet.cars) {
      if (other === c || other.stored || Math.abs(other.y-c.y)>2 ||
          Math.abs(other.x-c.x)>25 || Math.abs(other.z-c.z)>25) continue;
      for (const d of c.kind.discs) {
        if (other.reach(c.x+d.z*dx, c.z+d.z*dz) < d.r+.6) return false;
      }
    }
    for (const w of g.walkers ?? []) if (w.on && c.reach(w.x,w.z)<.65) return false;
    return true;
  }
  return {
    get pending() { return waiting.size > 0; },
    hold(lane: Lane) {
      for (const c of fleet.cars) {
        if (!c.own || c.state !== "parked" || c.stored || !conflict(c,lane)) continue;
        c.vx = c.vz = c.spinRate = 0;
        c.stored = true;
        waiting.add(c);
      }
    },
    release(reserved?: Lane) {
      for (const c of waiting) {
        if (fleet.cars.has(c) && c.stored && c.state === "parked" && ((reserved && conflict(c,reserved)) || !clear(c))) continue;
        c.stored = false;
        c.dirty = true;
        waiting.delete(c);
      }
    },
  };
}
