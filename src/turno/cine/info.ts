import type { Place } from "../../core/types";
import { line } from "../portfolio/copy";
export const cineName=line("Función corrida","Keep it rolling");
export const filmName=line("Dos con uno","Two on one ticket");
export const cineGoal=line("Ver a Beto","Meet Beto");
export const motor={x:909.17,z:-1401.50,heading:2.8403};
export const cinema:Place={
  id:"story-foto-cine",es:"Serapio Rendón",en:"Serapio Rendón",sub:"San Rafael",
  ...motor,onFoot:true,
};
