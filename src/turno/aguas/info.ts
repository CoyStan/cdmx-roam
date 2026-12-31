import type { Place } from "../../core/types";
import { line } from "../portfolio/copy";
import { rewardSites } from "./result-sites";
import { type AguasAct, available, savedCrate } from "./save";
const fair:Place={
  id:"story-foto-aguas",x:801.405,z:953.01,heading:1.77642465,onFoot:true,
  es:"El puesto de Memo",en:"Memo’s book fair",sub:"Álvaro Obregón · Roma Norte",
};
export function aguasSite(id:AguasAct) {
  return id==="books"?fair:rewardSites[savedCrate()??"blue"];
}
export const aguasNames={
  books:line("¡Aguas, Memo!","Grab that corner!"),
  sunday:line("La otra esquina","The other corner"),
};
export const aguasGoal={
  books:line("Ayudar a Memo","Help Memo"),
  sunday:line("Volver con Memo","Visit Memo"),
};
export function aguasLetter(id:AguasAct) {
  const saved=savedCrate();
  if (id==="sunday") return saved==="blue"?
    line("Ya quedó lo del techo. Ven a ver qué le dibujaron por dentro.",
      "The new roof’s up. Come see what the kids put under it."):
    line("Beto dice que a la lectura del domingo le falta una persona. Con cámara.",
      "Beto says we’re one person short for Sunday’s reading. Someone with a camera.");
  if (saved && !available("sunday")) return line(
    "Cuando veas a Vera, tómale una foto y dile que ya está seca la caja. Puedes practicar conmigo en lo que llegas.",
    "Take Vera’s picture and tell her the crate is dry. Want to practice while you’re here?");
  if (saved) return line("A ver si ahora te sale sin que se te atore la lona. La caja ya está a salvo.",
    "Let’s try that without a single snag. The crate you saved is safe.");
  return line("¿Vienes de Casa Lamm? ¡Agárrame una esquina de la lona, que ya va a caer el agua!",
    "Coming from Casa Lamm? Grab a corner of this tarp. It’s about to pour!");
}
