import type { Lang } from "../../core/types";
import { el } from "../../ui/dom";
import { button } from "../portfolio/journal";
import { line } from "../portfolio/copy";
import { flushKnot, knot, knotFee, type Leg } from "./save";
import "./menu.css";

export const ribbonNames = {
  mono:line("El moñito","The little bow"),
  "mono-cab":line("Dos cuadras","Two blocks"),
  "mono-tie":line("El nudo de Tere","Tere’s knot"),
};

// A taxi dispatcher's slip. No interaction hides behind the illustration.
export function dispatchSlip(panel:HTMLElement,lang:Lang,leg:Leg,close:()=>void,begin:(jump:boolean)=>void,
  active?:{jump?():void;skip?():void;leave():void}) {
  const t=(es:string,en:string)=>lang==="es"?es:en;
  const stop=leg==="mono-tie", riding=leg==="mono-cab", returning=knot();
  const x=button("rm-close","×",close);
  x.setAttribute("aria-label",t("Cerrar","Close"));
  const title=el("","h2",ribbonNames[leg][lang]);
  const text=stop?t("¿Le haces otro moñito? A ver si te queda como el de Lola.",
    "Tie me another bow? Let’s see if you can do it like Lola."):
    riding?t("A Bellas Artes, por favor. Doña Tere jura que son dos cuadras.",
      "Bellas Artes, please. Tere swears it’s just two blocks."):
    returning?t("Doña Tere me prestó el taxi otra vez. ¿Vamos a devolvérselo?",
      "Tere lent me her cab again. Help me take it back?"):
      t("¿Te cuento por qué sigo vendiendo globos? Ayúdame a encontrar el taxi de doña Tere.",
        "Want to know why I still sell balloons? Help me find Tere’s cab.");
  const calls=el("rm-actions","nav"),status=el("mo-progress","small");
  status.setAttribute("role","status");
  if (!flushKnot()) status.textContent=t("El viaje se guarda sólo en esta pestaña.","Trip saved in this tab only.");
  const sketch=el("rm-sketch","div");
  sketch.setAttribute("aria-hidden","true");
  sketch.innerHTML='<svg viewBox="0 0 150 89" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">'+
    '<path d="M75 0v12m-49 6Q76 9 125 18q10 2 9 9l-3 24q-1 7-10 7H29q-9 0-10-7l-3-24q-1-7 10-9z" fill="#fffaf0"/>'+
    '<path d="M21 50q0-10 25-12l28-2 29-13 27 6v22H21" fill="#f48fab" stroke="none"/>'+
    '<path d="M28 52V41h7v-4h9v5h6V30h15v10h7v12M54 29v-5m4 5v-8m40 16 20-13M84 39l19-14M32 56l18-7M98 58l6 11"/>'+
    '<g fill="#cd4438" stroke-width="2"><path d="M104 69l-22-6q-5 14 3 17l19-8 23 6q5-15-1-16z"/><path d="M103 71 94 86l10-3 1-10 7 13 5-4-10-11z"/><circle cx="105" cy="70" r="4.5"/></g>'+
    '<path d="M87 69h.5m4 5h.5m4-5h.5m18 1h.5m6-4h.5m2 7h.5" stroke="#fffaf0" stroke-width="3" stroke-linecap="round"/></svg>';
  const slip=el("rm-slip","article",
    el("rm-stand","div",el("","strong","TAXI"),sketch,
      el("","span",returning?t("Pagado","Paid"):"$"+knotFee)),
    el("rm-fare","div",x,el("","strong",stop?"Tere Luna":"Lola"),title,
      el("","p",text),el("","address",stop?"Bellas Artes · Av. Juárez":"El Ángel   →   Bellas Artes"),calls,status));
  function add(id:string,label:string,fn:()=>void) {
    const b=button(calls.childElementCount?"rm-btn":"rm-btn first",label,fn);
    b.dataset.monday=id;
    calls.append(b);
  }
  if (active) {
    add("close",t("Continuar","Resume"),close);
    if (active.jump) add("jump",t("Ir al lugar","Go there now"),active.jump);
    if (active.skip) add("skip",t("Saltar el trayecto","Skip the drive"),active.skip);
    add("leave",t("Paseo libre","Free roam"),active.leave);
  } else {
    add("jump",stop?t("Ir con Tere","Meet Tere"):riding?t("Tomar el volante","Take the wheel"):t("Ir con Lola","Meet Lola"),()=>begin(true));
    add("gps",t("Seguir el GPS","Follow GPS"),()=>begin(false));
  }
  panel.replaceChildren(slip);
  panel.scrollTop=0;
  calls.querySelector<HTMLElement>(".first")?.focus({preventScroll:true});
}
