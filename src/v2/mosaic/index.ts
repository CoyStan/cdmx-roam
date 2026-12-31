import type { Game, Place } from "../../core/types";
import { createWalk, type WalkOptions } from "../walk";

export const MOSAIC_START: Place = {
  id: "story-start-mosaico", es: "Mosaico de Coyoacán", en: "Coyoacán mosaic",
  sub: "Jardín Centenario · Coyoacán", x: 400, z: 8638, heading: 1.302,
};

export function createMosaic(g: Game, options: WalkOptions = {}) {
  return createWalk(g, options, {
    startInfo: MOSAIC_START, menuClass: "mosaic-menu",
    label: { es: "Mosaico", en: "Mosaic" },
    leave: { es: "Dejar el mosaico", en: "Leave mosaic walk" },
    load: async () => (await import("./run")).openMosaic,
  });
}
