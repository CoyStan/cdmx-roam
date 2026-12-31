import { el } from "../../ui/dom";
import { assist, go, later, type Desk } from "../azul/scene";
import type { Choice } from "../monday/panel";
import type { Bill } from "./bill";
import type { Focus } from "./focus";
import type { Ride } from "./ride";
import { filmName } from "./info";
import { drawFilm } from "./film";
import "./view.css";

export type Beat="ride"|"walk"|"aisle"|"meet"|"focus"|"watch"|"crowd"|"tickets"|"poster";
export const cuts={ticket:.174,wink:.731,camera:.867};

export function cinemaControls(ctx:Desk,film:HTMLCanvasElement,focus:Focus,bill:Bill) {
  const {g,text:t,ui}=ctx;
  const strip=el("fc-strip","figure",film);
  const dial=el("fc-wheel","input");
  const finder=el("fc-finder","div",el("","span","−"),dial,el("","span","+"));
  dial.type="range";dial.min="0";dial.max="100";dial.step="1";
  dial.oninput=()=>{if (!g.paused) focus.turn(+dial.value/100);};
  dial.onkeydown=e=>{
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || g.paused) return;
    if (["KeyE","KeyR","KeyD","KeyA","Enter"].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat || e.code==="KeyD" || e.code==="KeyA") ui.key(e.code==="Enter"?"KeyE":e.code);
    }
  };
  ui.root.append(strip,finder);
  let comment="",lastCue="",ready=false;
  function updateFocus(force=false) {
    const close=focus.ready;
    const value=String(Math.round(focus.value*100));
    if (dial.value!==value) dial.value=value;
    if (force || ready!==close) {
      ready=close;
      finder.classList.toggle("focused",ready);
      ui.primary(t("¡Corre película!","Roll film"),ready);
    }
    const hint=ready?t("Ahí. No lo muevas.","There. Hold it."):
      focus.aligned?t("Quieto…","Steady…"):
      focus.error>0?t("Gira a la izquierda.","Turn left."):t("Gira a la derecha.","Turn right.");
    if (force || hint!==comment) {
      dial.setAttribute("aria-valuetext",hint);
      ui.line(hint);comment=hint;
    }
  }
  function rideView(ride:Ride,force=false) {
    const cue=ride.cue;
    if (!force && cue===lastCue) return;
    lastCue=cue;
    const finger=document.querySelector("#ui")!.classList.contains("fingers");
    const gas=finger?t("Acelera","Gas"):t("W para acelerar","W to accelerate");
    const brake=finger?t("¡Frena!","Brake!"):t("¡Frena con S!","Brake with S!");
    const line={
      start:t("Conecté la moto al cel. Tú marcas el ritmo de la película.","I hooked the bike up to my phone. You set the pace of the film."),
      gas:t("¡Van a llegar tarde!","They’re running late!"),
      hush:t("Suelta el acelerador. Que no las oigan.","Let go of the gas. Tiptoe past him."),
      again:t("¡Ya las vio! Acelera.","He’s seen them! Hit the gas."),
      brake:t("¡Frena cuando guiñe el ojo!","Brake when he winks!"),
      park:ride.clean?t("¡Qué buen corte!","You nailed the cut!") : t("¡Llegamos al cine!","We made it!"),
      lost:t("De aquí no se ve la marquesina.","We’ve lost the marquee."),
    }[cue];
    const recovery:Choice={action:"back",key:"R",strong:true,label:t("Volver a la marca","Back to the mark")};
    ui.root.dataset.cue=cue;
    ui.draw({stage:"fc-ride",tag:"Beto",text:line,walking:true,
      note:cue==="start" || cue==="gas"?gas:cue==="brake"?brake:"",
      buttons:cue==="park"?[go(t("Bajar","Get off"))]:cue==="lost"?[recovery]:[]});
  }
  const again=():Choice=>({action:"back",key:"R",label:t("Volver a ver","Watch again")});
  function draw(beat:Beat,ride:Ride,temporary:boolean) {
    strip.hidden=beat!=="ride";
    finder.hidden=beat!=="focus";
    delete ui.root.dataset.cue;
    const stage="fc-"+beat;
    const title=filmName[g.lang];
    const gift=bill.gift;
    switch (beat) {
      case "ride":rideView(ride,true);break;
      case "walk":
        ui.draw({stage,tag:"Inés",text:t("¡Acá, junto al proyector!","Over here, by the projector!"),
          walking:true,buttons:[go(t("Ir con Inés","Join Inés"))]});
        break;
      case "aisle":
        ui.draw({stage,tag:"San Rafael",buttons:[]});break;
      case "meet":
        ui.draw({stage,tag:"Tere",caption:t("Frente al Cine Ópera","Outside Cine Ópera"),
          text:gift?t("Tu mamá sí trajo los dos boletos. ¿Le damos la sorpresa?",
            "Your mom brought both tickets, just like she promised. Ready to surprise her?"):
            t("Maru, siéntate. Y no me vayas a contar el final.",
            "Sit down, Maru. And don’t spoil the ending."),
          buttons:[go(t("Encender el proyector","Start the projector")),later(ctx)]});
        break;
      case "focus":
        dial.setAttribute("aria-label",t("Enfoque del proyector","Projector focus"));
        ui.draw({stage,tag:t("Junta las dos mitades","Line up the two halves"),
          buttons:[
            {action:"left",label:"←",key:"A",aria:t("Girar a la izquierda","Turn left")},
            go(t("¡Corre película!","Roll film")),
            {action:"right",label:"→",key:"D",aria:t("Girar a la derecha","Turn right")},
            assist(t("Ayuda","Help"))]});
        updateFocus(true);
        break;
      case "watch":
        ui.draw({stage,tag:title,buttons:[go(t("Saltar","Skip"))]});break;
      case "crowd":
        ui.draw({stage,tag:t("Mamá","Mom"),text:t("Mira… hasta el pasito de mi mamá le sacaste.","That little step. That’s exactly how my mom walked."),
          buttons:[go(t("Ir a la taquilla","Go to the box office")),again()]});
        ui.primary(t("Ir a la taquilla","Go to the box office"),false);break;
      case "tickets": {
        const image=(value:Bill["cut"],key:Choice["key"],label:string):Choice=>
          ({action:"wall",value,key,label,selected:value===bill.cut});
        ui.draw({stage,tag:"Tere",text:t("Nomás son dos boletos. Los demás entran con el reparto.",
          "Only two tickets. Everyone else gets in with the cast."),
          note:t("Elige la imagen para el cartel.","Pick a still for the poster."),
          choices:[image("ticket","A",t("El boleto","Ticket")),image("wink","W",t("El guiño","Wink")),
            image("camera","D",t("La cámara","Camera"))],
          buttons:[go(t("Colgar el cartel","Hang the poster")),again()]});
        for (const button of ui.root.querySelectorAll<HTMLElement>('button[data-mo="wall"]')) {
          const still=document.createElement("canvas");
          still.width=224;still.height=126;still.setAttribute("aria-hidden","true");
          drawFilm(still.getContext("2d",{alpha:false})!,cuts[button.dataset.value as Bill["cut"]],bill.style);
          button.prepend(still);
        }
        break;
      }
      case "poster":
        ui.draw({stage,tag:t("Mamá","Mom"),caption:bill.clean?t("Toma perfecta","Perfect take"):title,
          text:t("Aguanta, le voy a tomar una foto a tu nombre.",
            "Wait. I want a picture of your name in the credits."),
          note:temporary?t("Guarda una copia antes de salir.","Save a copy before you leave."):undefined,
          buttons:[go(t("Guardar programa","Save programme")),again(),
            {action:"close",key:"Q",label:t("Paseo libre","Free roam")}]});break;
    }
  }
  return {draw,rideView,updateFocus,dispose(){
    strip.remove();finder.remove();delete ui.root.dataset.cue;
  }};
}
