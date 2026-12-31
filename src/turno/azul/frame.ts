import { reducedMotion } from "../../core/camera/boom";
import { clamp } from "../../drive/body";
import { capture } from "../camera";
import { blueTemporary, booking, expose, lastImage, leaveCards, type Way } from "./save";
import { assist, drag, go, later, move, trip, ways, type Desk, type Scene } from "./scene";
import { createTripod } from "./tripod";
import { invitation } from "./info";
import { proofImage } from "./proof";

type Phase = "aim" | "sleeve" | "copy" | "forty" | "ring";

export function lastFrame(ctx:Desk):Scene {
  const {g,sound,ui,text,begin}=ctx;
  const old=booking(), rig=createTripod(ctx);
  let shot:Way|undefined=old.shot,way:Way=shot??"air";
  let phase:Phase=shot?(old.sent?"copy":"sleeve"):"aim";
  let rail=shot?0:-.8,to=rail,pending=false,ready=false;
  let language="",last="",front=true,back:string|undefined,picture:string|undefined;
  const flush=()=>blueTemporary()?text("Guardado en esta sesión","Saved for this session"):"";
  const aim=()=>ready && rail===0 && to===0;
  function slide(value:number) {
    if (pending) return;
    to=Math.abs(value)<.098 ? 0 : clamp(value,-1,1);
    status();
  }
  function status() {
    if (phase!=="aim") return;
    const key=!ready?"wait":aim()?"on":to===0?"moving":to<0?"right":"left";
    if (key===last) return;
    last=key;
    const say=key==="wait" ? text("Preparando el encuadre…","Getting in position…") :
      key==="on" ? text("¡Ahí!","Right there!") :
      key==="moving" ? "" : key==="right" ? text("Mueve a la derecha  →","Move right  →") :
      text("←  Mueve a la izquierda","←  Move left");
    ui.status(say);
    ui.primary(shot?text("Ensayar","Rehearse"):text("Tomar la última","Use last frame"),aim());
  }
  function draw() {
    language=g.lang;
    const stage=phase;
    if (stage==="aim") {
      ui.draw({stage,tag:shot?text("Ensayo sin rollo","Practice · No film"):text("La última del rollo","The last frame"),
        caption:shot?"Chelo · Santo Domingo":text("Una sola toma para tus tarjetas","One shot for your cards"),
        text:text("Chelo · ¿Le ponemos alas o me la pasa a mí? Mueve el tripié hasta que coincidan.",
          "Chelo · Give it wings, or have her pass it to me? Slide the tripod to line them up."),
        choices:[...ways(ctx,way),assist(text("Alinear","Line up"))],
        buttons:[move(ctx,"left"),go(""),move(ctx,"right"),later(ctx)]});
      last=""; status();
    }
    if (stage==="sleeve") ui.draw({stage,tag:text("Revelado en Foto Roma","Developed at Foto Roma"),
      caption:text("Rollo azul · 01","Blue roll · 01"),
      text:text("Luz · Chelo ya mandó hacer copias.","Luz · Chelo already ordered prints."),
      status:flush(),buttons:[go(text("Sacar la copia","Take out print")),later(ctx)]});
    if (stage==="copy") {
      const face=front ? picture??=proofImage(true) : back??=proofImage(false);
      ui.draw({stage,tag:front?shot==="hand"?text("En propia mano","By hand"):text("Por aire","By air"):
        text("Informes con mi mamá","Ask my mom"),
        caption:"Chelo · Santo Domingo",picture:face,
        text:front ? text("Aquí está el otro medio mazapán. Éste sí es de hoy.",
          "Here’s the other half of your candy. This one’s fresh.") :
          text("Ya cambió la dirección. ¿Y la representante?",
            "New address. Still with the same agent?"),
        status:!lastImage(shot) ? text("Sin negativo. Chelo te guardó una prueba en tinta.","No negative. Chelo saved you an ink proof.") : flush(),
        choices:old.sent ? [{action:"back",key:"R",label:text("Probar el otro truco","Try the other trick")}] : [],
        buttons:[go(text("¿Te dejo diez?","Can I leave you ten?")),
          {action:"extra",key:"B",label:text("Voltear","Flip")},later(ctx)]});
    }
    if (stage==="forty") ui.draw({stage,tag:"Chelo",caption:"Imprenta · Santo Domingo",
      text:text("Cuarenta, por favor.","Forty, please."),picture:back??=proofImage(false),
      buttons:[go(text("Dejar las tarjetas","Leave the cards")),{action:"card",label:text("Imprimir","Print")},later(ctx)]});
    if (stage==="ring") ui.draw({stage,tag:text("Mensaje de Beba","Message from Beba"),caption:"Donceles",
      text:invitation("theatre",booking())[g.lang],picture:picture??=proofImage(true),status:flush(),
      buttons:[go(text("Ir a la función","Join the show")),trip(ctx),later(ctx)]});
  }
  function show(next:Phase) { phase=next; draw(); }
  const off=drag(ctx,dx=>{ if (phase==="aim") slide(to+dx*3.1); });
  draw();
  return {
    act(key,value) {
      if (pending) return;
      if (phase==="aim") {
        if (key==="way" && (value==="air" || value==="hand")) {
          way=value;
          ui.selected(value);
        }
        if (key==="left" || key==="right") slide(to+(key==="left"?-.2:.2));
        if (key==="nudge") slide(0);
        if (key==="go" && aim()) {
          if (shot) {
            way=shot; front=true; show("copy");
            ui.status(text("Tu primera foto sigue en la tarjeta.","Your first shot stays on the card."));
          } else pending=true;
        }
      } else if (phase==="sleeve" && key==="go") {
        sound.prop("paquete",1.2); show("copy");
      } else if (phase==="copy") {
        if (key==="go") show("forty");
        else if (key==="extra") { front=!front; draw(); }
        else if (key==="back" && old.sent) {
          way=shot==="air"?"hand":"air"; rail=to=.8; show("aim");
        }
      } else if (phase==="forty" && key==="go") {
        leaveCards(); sound.message(); show("ring");
      } else if (phase==="ring" && (key==="go" || key==="extra")) begin("theatre",key==="go");
    },
    update(dt) {
      if (language!==g.lang) draw();
      rail=reducedMotion() || Math.abs(rail-to)<.008 ? to : rail+(to-rail)*(1-Math.exp(-16*dt));
      ready=rig.update(dt,way,rail);
      status();
    },
    afterRender() {
      if (!pending) return;
      pending=false;
      const jpeg=capture(g);
      expose(way,jpeg);
      shot=booking().shot;
      if (!shot) return ctx.end();
      way=shot;
      sound.click();
      show("sleeve");
    },
    dispose() { off(); rig.dispose(); },
  };
}
