import type { Game, Place } from "../../core/types";
import { createWalk, type WalkOptions as PanOptions } from "../walk";

export type { PanOptions };

// Share this single point with the map without loading the game, artwork or CSS.
export const PAN_START: Place = {
  id: "pan-dulce", es: "Reparto de pan dulce", en: "Pan dulce delivery",
  sub: "Colima · Roma Norte", x: 1107, z: 707.5, heading: -1.342,
};

export function createPan(g: Game, options: PanOptions = {}) {
  return createWalk(g, options, {
    startInfo: PAN_START, menuClass: "pan-menu",
    label: { es: "Pan dulce", en: "Pan dulce" },
    leave: { es: "Dejar el reparto", en: "Leave delivery" },
    load: async () => (await import("./run")).openPan,
  });
}
