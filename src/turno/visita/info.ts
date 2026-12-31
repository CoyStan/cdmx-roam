import type { Place } from "../../core/types";
import { line } from "../portfolio/copy";
import { sent } from "../meta/save";
import { locations } from "../portfolio/locations";
import type { FamilyAct, PrintId, VisitBook } from "./save";
import { sprint } from "../../v2/missions/rides";

export const familyNames = {
  bus:line("La de los limones","The one with lemons"),
  cab:line("Por la ventanilla","Out the window"),
  friend:line("Te presento a mi mamá","Meet my mom"),
  family:line("¿Y tú dónde sales?","Where are you in it?"),
  fridge:line("Una para el refri","One for the fridge"),
  finish:line("Para Nico","For Nico"),
};
export const familyGoal = {
  bus:line("Recibir a mamá","Meet Mom"),
  cab:line("Subir al taxi","Get in the taxi"),
  friend:line("Presentar a mamá","Introduce Mom"),
  family:line("Poner el tripié","Set up the tripod"),
  fridge:line("Ver mis imanes","See my magnets"),
  finish:line("Encontrar a Luz","Meet Luz"),
};
export const stops = {
  vera:{x:925.84,z:1331.14,heading:-2.9159,es:"Fonda de Orizaba",en:"Orizaba café"},
  lola:{x:-34.45,z:40.33,heading:.8647,es:"El Ángel",en:"The Angel"},
  tere:{x:2771.09,z:-804.46,heading:1.4107,es:"Bellas Artes",en:"Bellas Artes"},
};
export const pickup = {x:1492.08,z:-849.32,heading:-.1605};
const bus:Place={x:1487.83,z:-854.06,heading:2.9811,id:"story-foto-visita-lafragua",
  es:"Parada de Lafragua",en:"Lafragua bus stop",sub:"Tabacalera"};
const fridge:Place={...locations.studio,id:"story-foto-visita-roma",es:"Mi cuarto",en:"My room",sub:"Foto Roma"};
const end=sprint.stops[sprint.stops.length-1];
const finish:Place={x:end.x,z:end.z,heading:Math.atan2(-end.x,-end.z),id:"story-foto-meta",
  es:"El Ángel",en:"The Angel",sub:"Reforma"};
export function familySite(act:FamilyAct,id:PrintId):Place {
  if (act==="bus" || act==="cab") return bus;
  if (act==="fridge") return fridge;
  if (act==="finish") return finish;
  return {...locations[id],es:stops[id].es,en:stops[id].en};
}
export function hello(act:FamilyAct,id:PrintId,v:VisitBook) {
  switch (act) {
    case "finish": return sent() ?
      line("Nico ya tiene la foto. ¡Hasta vio a tu mamá en el espejo! ¿Nos tomamos otra?",
        "Nico got the picture. He even spotted your mom in the mirror! Want to take another?") :
      line("Le prometí a Nico una foto de los dos en la meta. Y tu mamá dice que nos la toma ella.",
        "I promised Nico a photo of us at the finish line. Your mom’s offered to take it.");
    case "bus": return !v.count ?
      line("Mira por la ventana. Bueno, desde tu casa no se ve. ¡Ya llegué! Estoy en Lafragua.",
        "Look out your window. Oh, you can’t see me from there. I’m here! I’m on Lafragua.") :
      v.count===3 ? line("Esta vez sí traje maleta. Es broma. ¿A quién vamos a saludar primero?",
        "I brought a suitcase this time. Kidding. Who should we go see first?") :
      line("Esta vez sí traje maleta. Es broma. ¿Quién de tus fotos nos falta?",
        "I brought a suitcase this time. Kidding. Who haven’t I met yet?");
    case "cab": return line("Nico nos prestó el taxi. Yo voy de copiloto, a ver cómo sales manejando.",
      "Nico lent us the cab. I call shotgun. Let’s see how you do behind the wheel.");
    case "friend": return {
      vera:line("Quiero probar ese atole. El que quema hasta en las fotos.","I want to try that atole. The one that’s hot even in photos."),
      lola:line("Me dijeron que hay que saludar primero al ajolote.","I hear I have to say hello to the axolotl first."),
      tere:line("A ver si Tere se acuerda de en qué cine pasaban las funciones dobles.",
        "I wonder if Tere remembers which theater did double features."),
    }[id];
    case "family": return line("De ti ya tengo una. Ahora quiero una de los dos. Hasta nos traje un peine.",
      "I have one of you. Now I want one of us. I even brought a comb.");
    case "fridge": return v.count===3 ?
      line("Con tanta foto, ¿ahora dónde pego la lista del súper?",
        "With all those photos, where am I supposed to stick my grocery list?") :
      line("¿Viste? Tu primer refri. Éste sí me cupo en la bolsa.",
        "See? Your first fridge. This one fit in my bag.");
  }
}
