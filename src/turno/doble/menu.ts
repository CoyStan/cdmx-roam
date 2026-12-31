import type { Lang } from "../../core/types";
import { el } from "../../ui/dom";
import { button, thumbnail } from "../portfolio/journal";
import { doubleName, meetNico } from "./info";
import { flushAlbums, keepsake } from "./save";
import "./menu.css";

// A real printed invitation, addressed to the one person Nico forgot to
// put in the frame. Keep it independent of the Foto Roma job prerequisites.
export function drawAlbum(panel:HTMLElement,lang:Lang,close:()=>void,begin:(jump:boolean)=>void,
    run?:{jump?():void;leave():void}) {
  const en=lang==="en", t=(es:string,english:string)=>en?english:es;
  const x=button("db-close","×",close);
  x.setAttribute("aria-label",t("Cerrar","Close"));
  const icon=el("db-perf","div");
  icon.setAttribute("aria-hidden","true");
  // A two-ink postage stamp of the monument, with a cancelled corner.
  icon.innerHTML='<svg viewBox="0 0 156 116" fill="none"><path fill="#d8773d" d="M86 8h63v99H86z"/><path fill="#fce2a7" d="M91 13h53v45H91z"/>'+
    '<g fill="currentColor"><path d="M91 100V57h7v-6h2c0-14 5-19 15-21v-4h5v4q15 4 15 21h2v6h7v43h-13V79a13.5 13.5 0 1 0-27 0v21z"/>'+
    '<path d="M94 90h47v6H94zM105 92l3-5 3 5m10 0 3-5 3 5"/></g><path stroke="#fce2a7" stroke-width="2" d="M96 57h44m-40-6h35M118 31v19m-6-17-2 17m14-17 2 17"/>'+
    '<g stroke="currentColor" stroke-width="1.8" transform="rotate(-13 64 75)"><circle cx="46" cy="65" r="36"/><circle cx="46" cy="65" r="31"/>'+
    '<path d="M22 57h48m-48 17h48M81 53c16-15 24 11 45-1M82 61c16-15 24 11 45-1M82 69c16-15 24 11 45-1M82 77c16-15 24 11 45-1"/>'+
    '</g><text x="22" y="70" font-family="Archivo,Arial" font-size="15" font-weight="850" fill="currentColor" transform="rotate(-13 46 65)">CDMX</text></svg>';
  const letter=el("db-letter","article",icon,x,el("","small",t("Una postal de Nico","A postcard from Nico")),
    el("","h2",doubleName[lang]),el("","p",t(
      "Ya junté a todos. Mi abuela dice que tú también tienes que salir. Te apartó dos lugares.",
      "Everybody’s here. Grandma says you have to be in the picture, too. She saved you two spots.")),
    el("","address","Plaza de la República · Tabacalera"));
  const actions=el("db-replies","div");
  const state=el("mo-progress","small");
  state.setAttribute("role","status");
  function option(action:string,label:string,go:()=>void,primary=false) {
    const b=button(primary?"db-action first":"db-action",label,go);
    b.dataset.monday=action;
    actions.append(b);
  }
  if (run) {
    option("close",t("Continuar","Resume"),close,true);
    if (run.jump) option("jump",t("Ir al lugar","Go to location"),run.jump);
    option("leave",t("Paseo libre","Free roam"),run.leave);
  } else {
    const temporary=flushAlbums();
    const sprint=keepsake("sprint",true), sketch=keepsake("sketch",true);
    option("jump",sprint||sketch?t("Otra toma","Another take"):meetNico[lang],()=>begin(true),true);
    option("gps",t("Seguir el GPS","Follow GPS"),()=>begin(false));
    if (temporary) state.textContent=t("Guarda la foto antes de salir.","Save the photo before leaving.");
    for (const item of [sprint,sketch]) if (item) {
      const {jpeg,meta}=item;
      const what=meta.second ? t("Dos veces en la foto","Twice in one photo")+
        (meta.guided?"":t(" · Récord "," · Best ")+meta.seconds.toFixed(2)+" s") : t("El dibujo de Tere","Tere’s sketch");
      if (!jpeg) { letter.append(el("db-missing","p",what)); continue; }
      const print=button("db-action db-save",t("Guardar desplegable","Save foldout"),async()=>{
        print.disabled=true;
        try {
          const { printAlbum }=await import("./print");
          if (print.isConnected) await printAlbum(print,lang,item.printed??meta,jpeg);
        } catch {
          print.textContent=t("Reintentar","Retry");
          print.disabled=false;
        }
      });
      print.dataset.monday=meta.second?"sprint":"sketch";
      letter.append(el("db-negative","figure",thumbnail(jpeg,what),el("","figcaption",what,print)));
    }
  }
  letter.querySelector("address")!.after(actions,state);
  panel.replaceChildren(letter);
  panel.scrollTop=0;
  actions.querySelector<HTMLElement>(".first")?.focus({preventScroll:true});
}
