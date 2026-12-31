import type { Mesh } from "three";
import type { Game } from "../core/types";
import type { Fleet } from "../drive/fleet";
import { courses } from "./course";
import { createProduce } from "./produce";

// The van and the heaped fruit beside it are two different surfaces.
// The boxes give way. The van will stop you, just like a wall.
export function createMarket(g: Game, fleet: Fleet, prepare?: (mesh: Mesh) => void) {
  const fruit = createProduce(g, prepare);
  function van(s: number, lane: number, paint: string) {
    const car = fleet.add("camioneta", "parked", [paint, .18]);
    if (!car) return;
    courses.avenue.at(s,lane,car);
    car.heading = 1.772175; // True tangent of Querétaro between Córdoba and Mérida.
    car.tag = "atajo-market";
    car.y = g.collider.floor(car.x,car.z,.15);
    car.dirty = true;
    return car;
  }
  const oranges = van(321,-3.35,"#ea6924");
  const limes = van(376,3.25,"#6ca825");
  return {
    update: fruit.update, step: fruit.step, reset: fruit.reset,
    dispose() {
      fruit.dispose();
      if (oranges) fleet.remove(oranges);
      if (limes) fleet.remove(limes);
    },
  };
}

// Paint and navigation use the same path as the actual clean line.
export function aisle(s: number) {
  const ease = (from:number,to:number) => {
    const t = Math.max(0,Math.min(1,(s-from)/(to-from)));
    return t*t*(3-2*t);
  };
  return -1.58 + 4.53*ease(196,295) - 5.9*ease(331,361) + 2.95*ease(386,441);
}
