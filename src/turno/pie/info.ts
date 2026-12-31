import type { Place } from "../../core/types";
import { line } from "../portfolio/copy";
import { mercadoSite } from "./comonfort";
import { islasSite } from "./unam";
import type { PieAct } from "./save";

export const pieNames={
  market:line("Doce cielos","Twelve skies"),
  baile:line("Pasito de domingo","Sunday steps"),
  issue:line("Dos firmas","Two bylines"),
  window:line("El primer ejemplar","The first copy"),
};
export const pieGoal={
  market:line("Ver los negativos","Inspect negatives"),
  baile:line("Bailar con mamá","Dance with Mom"),
  issue:line("Editar con Inés","Edit with Inés"),
  window:line("Colgar la revista","Display the issue"),
};
export const pieNote={
  market:line("¡Encontré una foto de tu mamá en La Lagunilla! Vente antes de que levanten el puesto.",
    "I found one of your mom’s photos in La Lagunilla! Hurry, they’re packing up."),
  baile:line("¿Quieres ver dónde la tomé? Tráete la cámara y unos zapatos que resbalen tantito.",
    "Want to see where I took it? Bring your camera and shoes you can slide in."),
  issue:line("Me guardé dos páginas de Banqueta. Las armamos en la feria de Las Islas.",
    "I saved you two pages in Banqueta. Let’s lay them out at the fair on Las Islas."),
  window:line("Ya llegaron los ejemplares. Vino tu mamá con cambio de a peso.",
    "The copies just got here. Your mom came in with a pocketful of change."),
};
export const pieSite:Record<PieAct,Place>={
  market:mercadoSite,
  baile:{id:"story-foto-baile",es:"Foro Lindbergh",en:"Foro Lindbergh",sub:"Parque México",
    x:-190.22,z:1699.63,heading:Math.PI,onFoot:true},
  issue:islasSite,
  window:{id:"story-foto-revista",es:"Foto Roma",en:"Foto Roma",sub:"Orizaba",
    x:894.77656,z:1216.96403,heading:-2.91430778,onFoot:true},
};
