import { clamp } from "../../drive/body";
import { assist, drag, go, move, type Desk, type Scene } from "../azul/scene";
import type { Action, Choice } from "../monday/panel";
import { readWallet } from "../portfolio/wallet";
import { give, visitTemporary, type PrintId } from "./save";
import { createFriendFrame } from "./friend-frame";
import { createHandwork } from "./friend-art";
import "./friend-ui.css";

type Phase = "pour" | "whisk" | "knot" | "print" | "gift" | "thanks";
type Gift = 0 | 1;
const knot = ["left","up","right"] as const;
const arrows = ["←","↑","→"];

/** The task belongs to the player. Only the keepsake, once confirmed, is
 * written to the trip. Walking away never overwrites an earlier visit. */
export function createFriend(ctx:Desk,id:PrintId):Scene {
  const { g, ui, text, sound, host } = ctx;
  const wedding = id==="tere" && host.completed().has("taxi");
  const enlarged = id==="tere" && readWallet().rides.film?.bonus===true;
  const frame = createFriendFrame(ctx,id);
  const art = createHandwork(ui.root,id);
  let phase:Phase = id==="vera" ? "pour" : id==="lola" ? "knot" : "print";
  let locale="", gift:Gift=0, step=0, stroke=0, level=.18, loupe=152, dead=false;
  const free = ():Choice => ({action:"close",key:"Q",label:phase==="thanks" ? text("Paseo libre","Free roam") : text("Salir","Leave")});
  const help = () => assist(text("Ayuda","Help"));
  // A partial drag can fall between keyboard steps. Keep the target at
  // least half a step wide in either direction so one tap can settle it.
  const aligned = () => Math.abs(level-.78)<=.076;
  const ready = () => phase==="pour" ? aligned() : step===(phase==="print" ? 2 : 3);
  const giftName = (i:Gift) => ({
    vera:[text("Receta de Vera","Vera’s recipe"),text("Jarrito de barro","Clay mug")],
    lola:[text("Moño de Pétalo","Petal’s bow"),text("Ajolotito","Tiny axolotl")],
    tere:[text("Dos manchitas","Two little blurs"),text("Boleto de cine","Movie ticket")],
  })[id][i];

  function showGift() {
    ui.selected(String(gift));
    ui.hint({
      vera:[text("Mamá le da su receta de conchas a cambio. La buena.","Mom trades her concha recipe for it. The good one."),
        text("Con una flor pintada a mano por don Beto.","Beto painted the flower by hand.")],
      lola:[text("Para su bolsa de limones.","To tie around her bag of lemons."),
        text("Un Pétalo de bolsillo para sus llaves.","A pocket-sized Petal for her keys.")],
      tere:[text("Una copia de la foto, con la fecha al reverso.","A copy of the photo, dated on the back."),
        text("El otro boleto de esa tarde. Función doble, fila 7.","The other ticket from that afternoon. Double feature, row 7.")],
    }[id][gift]);
    frame.hold(gift);
  }
  function draw() {
    locale=g.lang;
    const stage="friend";
    ui.root.dataset.friend=phase;
    art.hidden(phase==="gift" || phase==="thanks");
    if (phase==="thanks") {
      ui.draw({stage,tag:text("Mamá","Mom"),caption:giftName(gift),
        text:{
          vera:[text("El domingo hacemos atole por teléfono. Tú en tu cocina y yo en la mía.",
            "Let’s make atole over the phone on Sunday. You in your kitchen, me in mine."),
            text("Éste se queda en tu casa. Así ya tengo mi taza para cuando vuelva.",
              "This one stays at your place. Now I’ve got my own mug for next time.")],
          lola:[text("¿Te acuerdas del globo de corazón que se nos fue? Nos faltaba este nudo.",
            "Remember the red heart balloon that got away? We needed this knot."),
            text("Ahora sí, si pierdo las llaves, tú me haces los volantes. «Se busca ajolote».",
              "If I lose my keys, you can make me a poster. ‘Missing axolotl.’")],
          tere:[text("Le pedí otra copia. Una para mi refri y otra para el tuyo.",
            "I asked for another copy. One for my fridge and one for yours."),
            text("Mi tío Memo nos dejaba entrar al cine de gorra. Mañana te invito yo. Con dos boletos, te lo juro.",
              "My uncle Memo used to sneak us into the movies. My treat tomorrow. Two tickets, I promise.")],
        }[id][gift],
        status:visitTemporary()?text("Guardado en esta sesión","Saved for this session"):"",
        buttons:[go(text("Una foto con mamá","Photo with Mom")),free()]});
      return;
    }
    if (phase==="gift") {
      const option = (i:Gift):Choice => ({key:i ? "D" : "A",action:"way",value:String(i),label:giftName(i),selected:i===gift});
      ui.draw({stage,tag:text("Para mamá","For Mom"),
        text:{
          vera:text("Don Beto · Le aparté un bolillo. Y Vera dice que escoja un recuerdito.",
            "Beto · I saved you a roll. Vera says you get to pick a keepsake, too."),
          lola:text("Lola · ¡Le salió al primer intento! A mí doña Tere me puso a practicar con veinte globos.",
            "Lola · First try! Tere made me practice on twenty balloons."),
          tere:text("Tere · Escoja un recuerdo. Con una condición. Ahora les toca salir en la foto.",
            "Tere · Pick one to keep. On one condition. You two get in a picture together."),
        }[id],choices:[option(0),option(1)],buttons:[go(text("Guardar","Keep")),free()]});
      showGift();
      return;
    }
    const done = ready() && phase!=="pour";
    const tag = (done && id!=="tere" ? text("Mamá","Mom") : {vera:"Vera",lola:"Lola",tere:"Tere"}[id])
      +" · "+{vera:"Fonda La Roma",lola:text("El Ángel","The Angel"),tere:"Bellas Artes"}[id];
    const directions = phase==="pour" ? [move(ctx,"up"),move(ctx,"down")] :
      phase==="knot" ? knot.map(dir=>move(ctx,dir)) : [move(ctx,"left"),move(ctx,"right")];
    ui.draw({stage,tag,buttons:done ? [go(doneLabel()),free()] :
      [...directions,...phase==="pour" ? [go(doneLabel())] : [],help(),free()]});
    feedback();
  }
  function doneLabel() {
    return {
      pour:text("Canela","Cinnamon"),whisk:text("Servir","Serve"),
      knot:text("Probar el nudo","Test the knot"),print:text("Devolver la lupa","Hand back the lens"),
      gift:"",thanks:"",
    }[phase];
  }
  function feedback() {
    if (phase==="pour") {
      ui.line(text("El primero es de don Beto. Hoy el de guayaba se lo hacemos a tu mamá.",
        "Beto gets the first cup. Let’s make your mom a guava one."));
      ui.hint(aligned() ? text("¡A la rayita! Ponle canela.","Right on the line! Add cinnamon.") :
        level>.78 ? text("↓ Bájale tantito.","↓ A little less.") :
        text("↑ Arrastra hacia arriba hasta la raya.","↑ Drag up to the line."));
      ui.primary(doneLabel(),aligned());
      art.pour(level,aligned());
    } else if (phase==="whisk") {
      ui.line(ready() ? text("¿Y si me quedo a trabajar aquí?","Think you could use an extra pair of hands?") :
        text("Tu mamá dice que le gusta con espumita. ¡A darle al molinillo!",
          "Your mom likes it frothy. Get that whisk going!"));
      ui.hint(ready() ? text("¡Hasta bigote me va a quedar!","That’ll give me a foam mustache!") :
        (step===1 ? "→ " : "← ")+text("Frota de lado a lado","Rub side to side")+" · "+(step+1)+"/3");
      art.whisk(step,stroke);
    } else if (phase==="knot") {
      ui.line(ready() ? text("¡Míralo! Ya hasta se dejó peinar.","Look! He even let me comb his hair.") :
        text("Doña Tere me enseñó este nudo. Sujéteme a Pétalo, que se nos va.",
          "Tere taught me this knot. Hold on to Petal before he flies off."));
      ui.hint(ready() ? text("¡Ya quedó el moño!","That bow will hold!") :
        arrows[step]+" "+[text("Jala a la izquierda","Pull left"),text("Sube el lazo","Lift the loop"),
          text("Aprieta hacia la derecha","Pull right to tighten")][step]+" · "+(step+1)+"/3");
      art.tie(step,stroke);
    } else if (phase==="print") {
      if (step===0) {
        ui.line(enlarged ? text("¿Te acuerdas del negativo que llevaste a Foto Roma? Fíjate en la corbata de mi marido.",
          "Remember the film you took to Foto Roma? Look at my husband’s tie.") :
          text("Las dos manchitas somos mi marido y yo. ¿Ve lo que trae en la corbata?",
            "Those two blurs are my husband and me. See what’s tucked in his tie?"));
        ui.hint(text("← Lleva la lupa a la corbata · 1/2","← Slide the lens to his tie · 1/2"));
      } else if (step===1) {
        ui.line(wedding ? text("¡El boleto de nuestra primera cita! Se lo puso el día de la boda.",
          "A ticket from our first date! He wore it on our wedding day.") :
          text("¡Un boleto de cine! Se guardó el de nuestra primera cita.",
            "A movie ticket! He kept his stub from our first date."));
        ui.hint(enlarged ? text("→ Enséñale el espejo a mamá · 2/2","→ Show Mom the mirror · 2/2") :
          text("→ Busca el espejo del taxi · 2/2","→ Find the cab mirror · 2/2"));
      } else {
        ui.line(enlarged ? text("¿La reconoces? Mi mamá en el espejo. Guardé esta copia para presentársela a la tuya.",
          "Recognize her? My mom in the mirror. I kept this print so I could introduce her to yours.") :
          text("¡Mi mamá en el espejo! Siempre detrás de la cámara. Esa vez sí salió.",
            "My mother in the mirror! Always behind the camera. This time she made it in."));
        ui.hint(enlarged ? text("Mamá · Mucho gusto, señora.","Mom · A pleasure to meet you, ma’am.") :
          text("Mamá · Que nos tomen una así.","Mom · Let’s get one like that."));
      }
      art.scan(loupe,step,enlarged);
    }
  }

  function progress() {
    ++step;
    stroke=0;
    if (ready()) {
      if (phase==="whisk") sound.prop("barro");
      else if (phase==="knot") sound.prop("globo");
      else sound.message();
      draw();
    }
    else {
      if (phase==="print") sound.prop("paquete",1.48);
      feedback();
    }
  }
  function input(dx:number,dy:number) {
    if (phase==="pour") {
      level=clamp(level+dy*.15,.03,1);
      feedback();
    } else if (phase==="print" && !ready()) {
      // Snap when the lens crosses a clue, even during a fast flick.
      loupe=clamp(loupe+dx*20,51,249);
      if ((!step && loupe<=88) || (step && loupe>=212)) {
        loupe=step ? 222 : 78;
        progress();
      } else art.scan(loupe,step,enlarged);
    } else if ((phase==="whisk" || phase==="knot") && !ready()) {
      const distance = phase==="whisk" ? (step===1 ? dx : -dx) :
        step===0 ? -dx : step===1 ? dy : dx;
      stroke=clamp(stroke+distance,0,1);
      if (stroke===1) progress();
      else if (phase==="knot") art.tie(step,stroke);
      else art.whisk(step,stroke);
    }
  }
  const off=drag(ctx,(dx,dy)=>{
    if (phase==="print") input(dx*29,dy);
    else if (phase==="pour") input(dx,dy*21);
    else input(dx*10,dy*10);
  });
  draw();
  return {
    act(key:Action,value?:string) {
      if (dead || g.paused) return;
      if (key==="close") return ctx.end();
      if (phase==="thanks") {
        if (key==="go") ctx.begin("family",true);
      } else if (phase==="gift") {
        if (key==="way" && (value==="0" || value==="1")) {
          gift=value==="1" ? 1 : 0;
          showGift();
        } else if (key==="go") {
          if (!give(id,gift)) {
            ui.status(text("Vuelve al taxi con mamá para retomar la visita.","Return to the taxi with Mom to resume the visit."));
            return;
          }
          phase="thanks";
          sound.prop(id==="lola" && gift===1 ? "llave" : "paquete",1.19);
          draw();
        }
      } else if (key==="go" && ready()) {
        phase=phase==="pour" ? "whisk" : "gift";
        step=stroke=0;
        draw();
      } else if (key==="nudge") {
        if (phase==="pour") { level=.78; feedback(); }
        else if (phase==="print") input(step?10:-10,0);
        else if (!ready()) { step=2; progress(); }
      } else if (key==="left" || key==="right") input(key==="left" ? -1 : 1,0);
      else if (key==="up" || key==="down") input(0,key==="up" ? 1 : -1);
    },
    update(dt) {
      if (dead || g.paused) return;
      if (g.lang!==locale) draw();
      frame.update(dt,phase==="gift" || phase==="thanks",phase==="thanks" || ready());
    },
    dispose() {
      if (dead) return;
      dead=true;
      off(); art.dispose(); frame.dispose();
      delete ui.root.dataset.friend;
    },
  };
}
