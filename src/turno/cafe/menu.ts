import type { Lang } from "../../core/types";
import { el } from "../../ui/dom";
import { button } from "../portfolio/journal";
import { keepMug, onHook } from "./save";
import "./menu.css";

// The counter's paper bag, with a little woodcut steaming above the order.
export function cafeNote(panel:HTMLElement,lang:Lang,close:()=>void,begin:(jump:boolean)=>void,
  run?:{jump?():void;leave():void}) {
  const t=(es:string,en:string)=>lang==="es"?es:en;
  const mug=onHook();
  const title=el("","h2","La de Siempre");
  const x=button("cf-close","×",close);
  x.setAttribute("aria-label",t("Cerrar","Close"));
  const seal=el("cf-seal","div");
  seal.setAttribute("aria-hidden","true");
  seal.innerHTML='<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">'+
    '<path d="M15 42Q17 70 26 73Q42 81 60 75Q74 66 72 41M72 47C96 27 98 65 70 62"/>'+
    '<ellipse cx="44" cy="41" rx="29" ry="5"/><path d="M44 30C55 22 36 19 50 6M32 31Q39 27 32 17M57 32Q52 26 60 19M9 76Q44 96 82 77M25 88Q44 94 66 88"/>'+
    '<path stroke="none" fill="currentColor" d="M29 61Q33 50 42 56Q50 47 57 57L44 70Z"/></svg>';
  const note=mug ? mug.hook==="window"?
    t("Te guardé tu taza junto a la ventana. ¿Lo de siempre?","Your mug’s still by the window. The usual?"):
    t("Tu taza está en la barra, con las de los que madrugan.","Your mug’s at the counter with the early birds’ cups.") :
    t("Con que vengas dos veces ya eres de la casa. Te aparté un gancho.","Twice makes you a regular here. I saved you a hook.");
  const actions=el("cf-call","nav"),status=el("mo-progress","small");
  status.setAttribute("role","status");
  if (!keepMug()) status.textContent=t("Tu dibujo se queda en esta pestaña.","Drawing saved in this tab only.");
  const paper=el("cf-paper","article",x,seal,title,el("","address","Álvaro Obregón · Valladolid"),
    el("","p",note,el("","b","Vera")),actions,status);
  function add(id:string,text:string,fn:()=>void) {
    const b=button(actions.childElementCount?"cf-order":"cf-order first",text,fn);
    b.dataset.monday=id;
    actions.append(b);
  }
  if (run) {
    add("close",t("Continuar","Resume"),close);
    if (run.jump) add("jump",t("Ir ahora","Go now"),run.jump);
    add("leave",t("Paseo libre","Free roam"),run.leave);
  } else {
    add("jump",t("Ir ahora","Go now"),()=>begin(true));
    add("gps",t("Marcar ruta","Set route"),()=>begin(false));
  }
  panel.replaceChildren(paper);
  panel.scrollTop=0;
  actions.querySelector<HTMLElement>(".first")?.focus({preventScroll:true});
}
