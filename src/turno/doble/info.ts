import type { Place } from "../../core/types";
import { line } from "../portfolio/copy";
import { azimuth, spot } from "./marks";

export const plaza:Place={
  ...spot(-7),heading:azimuth,id:"story-foto-doble",onFoot:true,
  es:"Plaza de la República",en:"Plaza de la República",sub:"Tabacalera",
};
export const doubleName=line("Doble turno","Double shift");
export const meetNico=line("Ir con Nico","Meet Nico");
