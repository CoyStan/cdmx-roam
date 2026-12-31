// Pedestrians query this index after traffic has recycled the short-lived
// player collision list. Only index currently visible pavement detail.
import type { Game } from "../../core/types";
export type Contact = (x: number, z: number, r: number) => void;
const layouts = new WeakMap<Game, Map<number, number[]>>();
const key = (i: number, j: number) => i * 65536 + j;
export function refreshLayout(g: Game, solid: number[], scene: (add: Contact) => void) {
  const cells = new Map<number, number[]>();
  const insert: Contact = (x, z, r) => {
    const pad = r + 1;
    for (let i = Math.floor((x - pad) / 8); i <= Math.floor((x + pad) / 8); i++)
      for (let j = Math.floor((z - pad) / 8); j <= Math.floor((z + pad) / 8); j++) {
        const k = key(i, j);
        let list = cells.get(k);
        if (!list) cells.set(k, (list = []));
        list.push(x, z, r);
      }
  };
  for (let i = 0; i < solid.length; i += 3) insert(solid[i], solid[i + 1], solid[i + 2]);
  scene(insert);
  layouts.set(g, cells);
}
export function streetBlocked(g: Game, x: number, z: number, r: number) {
  if (g.bookFairBlocked?.(x, z, r) || g.sundayBlocked?.(x, z, r) || g.tireShopBlocked?.(x,z,r)) return true;
  if (g.mode !== "walk" && !(g.mode === "drive" && g.vehicle === "moto")) return false;
  const cell = layouts.get(g)?.get(key(Math.floor(x / 8), Math.floor(z / 8)));
  if (cell)
    for (let i = 0; i < cell.length; i += 3) if ((x - cell[i]) ** 2 + (z - cell[i + 1]) ** 2 < (r + cell[i + 2]) ** 2) return true;
  return false;
}
