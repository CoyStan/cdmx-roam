import type { Place } from "../../core/types";
import type { Act } from "../monday/save";
import { line } from "../portfolio/copy";
import { locations } from "../portfolio/locations";
import type { BlueAct, Booking } from "./save";
import type { FamilyAct } from "../visita/save";
import type { PieAct } from "../pie/save";
import type { AguasAct } from "../aguas/save";
import type { Leg } from "../mono/save";

export type Visit = Act | BlueAct | FamilyAct | PieAct | AguasAct | Leg | "doble" | "cine" | "cafe";
export const blueNames = {
  parcel:line("Medio mazapán","Half a mazapán"),
  press:line("El ojo chueco","The crooked eye"),
  last:line("La última del rollo","The last frame"),
  theatre:line("Tercera llamada","Places, please"),
};
export const sites: Record<BlueAct,Place> = {
  parcel:{...locations.studio,id:"story-foto-azul-casa",es:"Mi cuarto",en:"My room",sub:"Foto Roma"},
  press:{id:"story-foto-azul-tinta",x:3530.4,z:-1141.61,heading:1.57,sub:"Santo Domingo",
    es:"Portal de los Evangelistas",en:"Portal de los Evangelistas"},
  last:{id:"story-foto-azul-rollo",x:3558,z:-1132.01,heading:-1.57,sub:"Santo Domingo",
    es:"Fuente de la Corregidora",en:"Corregidora Fountain"},
  theatre:{id:"story-foto-azul-teatro",x:3175.6,z:-1056.9,heading:1.57,sub:"Donceles",
    es:"Teatro de la Ciudad Esperanza Iris",en:"Teatro de la Ciudad Esperanza Iris"},
};
export const blueGoal = {
  parcel:line("Abrir el paquete","Open the parcel"),
  press:line("Saludar a Chelo","Meet Chelo"),
  last:line("Sacar la cámara","Take out the camera"),
  theatre:line("Buscar a Beba","Find Beba"),
};
export function invitation(id:BlueAct,b:Booking) {
  switch (id) {
    case "parcel": return line("Dejé el moño flojito. Fíjate bien en la tapa.",
      "I tied the bow loose. Take a good look under the lid.");
    case "press": return line("Chelo te cortó las tarjetas en los portales de Santo Domingo. Ve a presumirle la cámara.",
      "Chelo cut those cards for you under the arches in Santo Domingo. Go show her your camera.");
    case "last": return b.shot ?
      line("La del rollo azul ya salió. Te hice unas copias.","Your last shot came out. I made you some prints.") :
      line("Me ibas a enseñar cómo le quitabas la carta sin mojarte.",
        "You were going to show me how to take that letter off her hands without getting wet.");
    case "theatre": return b.reserved ?
      line("¿Otra función? Hoy te enseño los dos trucos.","One more show? I’ll teach you both tricks this time.") :
      b.shot==="hand" ? line("¿Tú le sacaste la carta a la estatua? A ver si me ayudas con esta manga.",
        "You got that letter off the statue? Give me a hand with this sleeve.") :
      line("¿Tú hiciste volar la carta? Se me atoró la golondrina.",
        "You made that letter fly? My swallow’s stuck.");
  }
}
