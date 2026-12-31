import type { Game } from "../core/types";
import { Crowd } from "./crowd";
import { Clips } from "./people";

const crowds = new WeakMap<Game, Promise<Crowd>>();

export function walkerCount(g: Game) {
  return Math.min(g.quality.mobile ? 40 : 128, g.quality.pedestrians);
}

// Story actors follow the roaming walkers and desktop stalls. Lola and
// Tere share one portrait slot. Mamá can join another guest on camera.
// The six simultaneous Doble turno guests need independent instances, but
// can read the same clips, body geometry and wardrobe maps as the walkers.
const reserved = {
  cook: 0, luz: 1, portrait: 2, mom: 3,
  groupLuz: 4, groupLola: 5, groupTere: 6, groupNico: 7, groupVera: 8, groupBeto: 9,
} as const;
export function turnoSlot(g: Game, role: keyof typeof reserved) {
  const stalls = g.quality.mobile || g.quality.tier === "low" ? 0 : 2;
  return walkerCount(g) + stalls + reserved[role];
}

export function cityCrowd(g: Game) {
  let crowd = crowds.get(g);
  if (!crowd) {
    crowd = Clips.load().then(clips => Crowd.make(g.scene, turnoSlot(g, "groupBeto") + 1, clips, g.quality.mobile));
    crowds.set(g, crowd);
    crowd.catch(() => { if (crowds.get(g) === crowd) crowds.delete(g); });
  }
  return crowd;
}
