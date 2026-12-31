import type { Lang } from "../../core/types";
import { el } from "../../ui/dom";
import { button } from "../portfolio/journal";
import { cineName } from "./info";
import { reprint, unsaved } from "./save";
import "./menu.css";

export function drawTicket(panel:HTMLElement,lang:Lang,close:()=>void,begin:(jump:boolean)=>void,
    run?:{jump?():void;leave():void}) {
  const text=(es:string,en:string)=>lang==="es"?es:en;
  const x=button("fc-close","×",close);
  x.setAttribute("aria-label",text("Cerrar","Close"));
  const bill=reprint(lang);
  const options=el("fc-orders","nav"), status=el("mo-progress","small");
  status.setAttribute("role","status");
  const ticket=el("fc-ticket","article",
    el("fc-stub","div",el("","b",text("Fila","Row")),el("","strong","07"),el("","b",text("Lugares","Seats")),el("","strong","04"),el("","strong","05")),
    el("fc-ink","div",x,el("","small",text("Frente al Cine Ópera","Outside Cine Ópera")),
      el("","h2",cineName[lang]),
      el("","p",bill?text("Otra vez, por favor. Maru le tomó foto a su dedo.","One more time, please. Maru got a picture of her thumb."):
        text("Tu mamá me contó cómo se colaba al cine con tu abuela. No le digas lo que vamos a proyectar.",
          "Your mom told me how she and your grandma snuck into the movies. Don’t tell her what we’re showing.")),
      el("","cite","Tere"),el("","address","Serapio Rendón, San Rafael"),options,status));
  const add=(id:string,label:string,fn:()=>void)=>{
    const item=button(options.childElementCount?"fc-order":"fc-order first",label,fn);
    item.dataset.monday=id;
    options.append(item);
    return item;
  };
  if (run) {
    add("close",text("Continuar","Resume"),close);
    if (run.jump) add("jump",text("Ir a San Rafael","Go to San Rafael"),run.jump);
    add("leave",text("Paseo libre","Free roam"),run.leave);
  } else {
    add("jump",bill?text("Otra función","Play again"):text("Ir al cine","Go to the cinema"),()=>begin(true));
    add("gps",text("Seguir el GPS","Follow GPS"),()=>begin(false));
    if (bill) {
      const save=add("programme",text("Guardar programa","Save programme"),async()=>{
        save.disabled=true;
        try {
          const {printProgramme}=await import("./print");
          if (save.isConnected) printProgramme(save,bill);
        } catch {
          save.textContent=text("Reintentar","Retry");
          save.disabled=false;
        }
      });
      if (unsaved()) status.textContent=text("Guarda el programa antes de salir.","Save the programme before you leave.");
    }
  }
  panel.replaceChildren(ticket);
  panel.scrollTop=0;
  options.querySelector<HTMLElement>(".first")?.focus({preventScroll:true});
}
