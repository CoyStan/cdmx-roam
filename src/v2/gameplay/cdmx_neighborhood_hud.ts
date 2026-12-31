// Install after the camera systems: systems.push(createNeighborhoodHud({ chunks })).
import region from "../../../scripts/region.json" with { type: "json" };
import type { Lang } from "../../core/types";
import type { RoamFrame } from "./roam_activities";

export interface NeighborhoodHudContext {
  /** Use the live 32 m grid when available. Roam also samples it into state.place. */
  chunks?: { colonia(x: number, z: number): string };
  root?: HTMLElement;
  game?: { lang: Lang };
}

export type NeighborhoodState = Pick<RoamFrame, "focus" | "camera" | "mode" | "paused" | "photo" | "lang" | "place">;
export interface Colonia {
  readonly name: string;
  readonly alcaldia: string;
}

export interface NeighborhoodHud {
  readonly name: string;
  update(dt: number, state: NeighborhoodState): void;
  getCurrentColonia(): Colonia | null;
  setVisible(visible: boolean): void;
  setLanguage(lang: Lang): void;
  dispose(): void;
}

// Multiple baked names can belong to one visitor-facing district. Share the
// same object for all of them so an internal grid boundary never fires a toast.
const districts = new Map<string, Colonia>();
function district(name: string, alcaldia: string, ...aliases: string[]) {
  const entry = Object.freeze({ name, alcaldia });
  for (const key of [name, ...aliases]) districts.set(key, entry);
  return entry;
}
district("Centro Histórico", "Cuauhtémoc", "Centro");
const reforma = district("Paseo de la Reforma", "Cuauhtémoc");
district("Bosque de Chapultepec", "Miguel Hidalgo");
district("Polanco", "Miguel Hidalgo", "Chapultepec Morales", "Chapultepec Polanco", "Polanco Reforma",
  "Los Morales", "Morales Sección Alameda", "Morales Sección Palmas", "Bosques de Chapultepec");
district("Nuevo Polanco", "Miguel Hidalgo", "Granada", "Ampliación Granada");
district("Roma Norte", "Cuauhtémoc");
district("Roma Sur", "Cuauhtémoc");
district("Condesa", "Cuauhtémoc");
district("Hipódromo", "Cuauhtémoc", "Hipódromo Condesa");
district("Zona Rosa · Juárez", "Cuauhtémoc", "Juárez");
district("Tabacalera", "Cuauhtémoc");
district("Santa María la Ribera", "Cuauhtémoc");
district("Nápoles · WTC", "Benito Juárez", "Nápoles");
district("Del Valle", "Benito Juárez", "Tlacoquemecatl del Valle");
district("Narvarte", "Benito Juárez", "Piedad Narvarte", "Vertiz Narvarte");
district("Coyoacán Centro", "Coyoacán", "Villa Coyoacán");
district("San Ángel", "Álvaro Obregón", "San Ángel Inn");
district("Ciudad Universitaria (UNAM)", "Coyoacán", "Ciudad Universitaria");

const [lon0, lat0] = region.origin, [east, south] = region.metres_per_degree;
const [westLon, southLat, eastLon, northLat] = region.bbox;
const { first_column, end_column, from_row } = region.south_corridor;
const size = region.chunk_m;

function locate(x: number, z: number, gridName: string): Colonia | null {
  // Inverse of core/region.project. The grid clamps out-of-range samples.
  const lat = lat0 - z / south, lon = lon0 + x / east;
  if (lat < southLat || lat > northLat || lon < westLon || lon > eastLon) return null;
  if (z >= from_row * size && (x < first_column * size || x >= end_column * size)) return null;
  // The Ángel, Diana and Cuauhtémoc roundabouts lie along z = -x/2.
  // Cover both carriageways and sidewalks from the Estela to El Caballito.
  if (x >= -870 && x <= 1940 && Math.abs(z + .5 * x) <= 75) return reforma;
  return districts.get(gridName) ?? null;
}

const directions = {
  es: ["N", "NE", "E", "SE", "S", "SO", "O", "NO"],
  en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"],
};
const turn = 2 * Math.PI;

// Project camera-local -Z onto the ground. North is -Z, east is +X.
// Keep the last bearing while looking straight up or down.
function bearing(q: NeighborhoodState["camera"]["quaternion"], previous: number) {
  const east = -2 * (q.x * q.z + q.w * q.y), north = 1 - 2 * (q.x * q.x + q.y * q.y);
  return east * east + north * north < 1e-10 ? previous : Math.atan2(east, north) / turn;
}

export function createNeighborhoodHud(context: NeighborhoodHudContext = {}): NeighborhoodHud {
  const parent = context.root ?? (typeof document === "undefined" ? null :
    document.querySelector<HTMLElement>("#ui .hud") ?? document.getElementById("ui"));
  // The radar already shows nearby places. Keep only the camera heading
  // next to the street name, leaving the skyline clear even on small screens.
  const slot = parent?.querySelector(".badge .city") ?? parent;
  const heading = slot?.ownerDocument.createElement("span");
  if (heading && slot) {
    heading.className = "cdmx-heading";
    heading.hidden = true;
    slot.append(heading);
  }
  let lang = context.game?.lang ?? "es", frameLang = context.game?.lang;
  let enabled = true, playing = false, disposed = false, yaw = 0;
  let label = "", visible = false;
  let current: Colonia | null = null;
  function sync() {
    if (!heading) return;
    const next = directions[lang][Math.round(yaw * 8) & 7];
    if (label !== next) {
      label = next;
      heading.textContent = next;
    }
    if (visible !== (enabled && playing)) {
      visible = enabled && playing;
      heading.hidden = !visible;
    }
  }
  return {
    name: "cdmx-neighborhood-hud",
    getCurrentColonia: () => current,
    setLanguage(next) { lang = next; sync(); },
    setVisible(visible) { enabled = visible; sync(); },
    update(_dt, state) {
      if (disposed) return;
      if (frameLang !== state.lang) {
        if (frameLang !== undefined || !context.game) lang = state.lang;
        frameLang = state.lang;
      }
      playing = state.mode !== "title" && !state.paused && !state.photo;
      if (state.mode === "title") current = null;
      else if (!state.paused) {
        const { x, z } = state.focus;
        current = locate(x, z, context.chunks?.colonia(x, z) ?? state.place.colonia);
        yaw = bearing(state.camera.quaternion, yaw);
      }
      sync();
    },
    dispose() { disposed = true; current = null; heading?.remove(); },
  };
}
