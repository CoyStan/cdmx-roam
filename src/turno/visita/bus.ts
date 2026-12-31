import { go, type Desk, type Scene } from "../azul/scene";
import type { Choice } from "../monday/panel";
import { prints, readBook, readPrint } from "../portfolio/book";
import { jobs, line, type Line } from "../portfolio/copy";
import { bags, type Bag } from "./bus-luggage";
import { busStreet, type Shot } from "./bus-street";
import { stops } from "./info";
import { visit, type PrintId } from "./save";
import "./bus-panel.css";

// Her replies continue the message she sent about the print in the
// window. A later retake changes the thumbnail, never Mom's memory.
const memories:Record<PrintId,[Line,Line]>={
  vera:[
    line("Desde que vi ese vapor en la vitrina, se me antojó un atole. ¿Me presentas a Vera?",
      "I’ve wanted atole since I saw that steam in the shop window. Can I meet Vera?"),
    line("¿Sí me apartó mi bolillo don Beto? Anda, preséntame a Vera.",
      "Did Beto save me that roll? Come on, introduce me to Vera."),
  ],
  lola:[
    line("Le hice un huequito al ajolote en el refri. ¿Me presentas a Lola?",
      "I made room for that axolotl on the fridge. Can I meet Lola?"),
    line("¿Te acuerdas del globo que le encargué a Lola? Vine por él.",
      "Remember that balloon I asked Lola to save me? I came to get it."),
  ],
  tere:[
    line("Ya vi a doña Tere en grande. Ahora sí, ¿me la presentas en persona?",
      "I’ve seen Tere larger than life. Can I meet her in person now?"),
    line("Quedamos en reírnos como doña Tere. ¿Y si nos enseña ella?",
      "We said we’d laugh like Tere in that photo. Think she’d show us how?"),
  ],
};
const keys=["A","S","D"] as const;
const isBag=(id?:string):id is Bag=>bags.some(k=>k===id);
const isPrint=(id?:string):id is PrintId=>prints.some(k=>k===id);

export function createBus(ctx:Desk,choose:(id:PrintId)=>void):Scene {
  const {g,ui,sound,text}=ctx, canvas=g.renderer.domElement;
  const street=busStreet(ctx), book=readBook(), saved=visit();
  const lead=book.lead??"vera";
  const options=[lead,...prints.filter(id=>id!==lead)];
  let selected=options.find(id=>!saved.trips[id].pose)??lead, shot:Shot="arrival", locale="", wrong:Bag|undefined;
  let dead=false, leaving=false;
  function memory() {
    const previous=saved.trips[selected];
    if (previous.pose) {
      return {
        vera:[text("La receta me salió bien. A ver si Vera me da el visto bueno.",
          "The recipe worked! Let’s see if Vera approves."),
          text("Llevé mi jarrito para que me lo rellenen.","I brought my mug for a refill.")],
        lola:[text("¿Ves el moño? Ni se aflojó. Vamos a presumírselo a Lola.",
          "See that bow? Still tight. Let’s show Lola."),
          text("Mi ajolotito quiere ir a saludar a Pétalo.","My little axolotl wants to say hi to Petal.")],
        tere:[text("Le traje una foto a Tere. Atrás sí le puse la fecha.",
          "I brought Tere a photo. I even put the date on the back."),
          text("Le dije a Tere que la invitaba al cine. Esta vez yo pago.",
          "I asked Tere to the movies. My treat this time.")],
      }[selected][previous.gift??0];
    }
    if (selected===lead) return memories[lead][book.sitting?.pick??book.pages[lead]?.pick??0][g.lang];
    // Only the enlargement was in the window. She is seeing the other
    // pictures for the first time as the player leafs through them.
    if (selected==="vera") return text("¿Abren temprano? El café del camión sabía a puro termo.",
      "Are they open yet? The coffee on the bus tasted like the flask.");
    if (selected==="lola") return text("Mira nomás las branquias de ese ajolote. ¿Me llevas con Lola?",
      "Look at the gills on that axolotl! Can we go see Lola?");
    return text("¿Ella es la abuela de Nico? ¡Qué ganas de platicar con doña Tere!",
      "That’s Nico’s grandma? I’d love to have a chat with Tere!");
  }
  const name=(id:PrintId)=>id==="tere"?text("Doña Tere","Tere"):jobs[id].contact.split(" ")[0];
  const drive=()=>text("Ir con ","Visit ")+(selected==="tere"&&g.lang==="es"?"doña Tere":name(selected));
  const route=()=>text("Nico nos prestó el taxi de su mamá.","Nico lent us his mom’s cab.")+"  ·  "+stops[selected][g.lang];
  function clue() {
    if (wrong==="case") return text("¡Con esas ruedas ya habría llegado sola! La mía trae limones.",
      "With wheels it could’ve got here on its own! Mine has lemons.");
    if (wrong==="flowers") return text("La de flores es de mi compañera de asiento. Busca los limones.",
      "The flowers belong to the lady who sat next to me. Look for lemons.");
    return text("No traje maleta. Nomás la bolsa del mandado. La de los limones.",
      "No suitcase. Just my shopping bag. The one with lemons.");
  }
  function draw() {
    locale=g.lang;
    ui.root.dataset.bus=shot;
    const close:Choice={action:"close",key:"Q",label:text("Paseo libre","Free roam")};
    const mom=text("Mamá","Mom");
    if (shot==="arrival") {
      ui.draw({stage:shot,tag:mom+"  ·  Lafragua",
        text:saved.count?text("Me vine otra vez en el de anoche. ¿A quién más me vas a presentar?",
          "I took the overnight bus again. Who else do I get to meet?"):
          text("Me vine en el de anoche. ¿Sabes qué le faltaba a tu cuarto? Yo.",
            "I took the overnight bus. Know what your room was missing? Me."),
        buttons:[go(text("¿Y tu maleta?","Where’s your suitcase?")),close]});
    } else if (shot==="luggage") {
      const labels=[text("Maleta","Suitcase"),text("Bolsa verde","Green bag"),text("Bolsa azul","Blue bag")];
      const describe=[text("Maleta roja con ruedas","Red suitcase on wheels"),
        text("Bolsa verde de limones","Green bag with lemons"),text("Bolsa azul de flores","Blue bag with flowers")];
      ui.draw({stage:shot,tag:mom,text:clue(),
        choices:bags.map((value,i)=>({action:"way",key:keys[i],value,label:labels[i],aria:describe[i]})),
        buttons:[close]});
    } else {
      ui.draw({stage:"wall",tag:mom+"  ·  "+text("La vitrina","The shop window"),
        text:memory(),note:route(),
        choices:options.map((id,i)=>{
          const visited=!!saved.trips[id]?.pose;
          return {action:"design",value:id,key:keys[i],image:readPrint(id,book),selected:selected===id,
            label:name(id)+(visited?text(" · Repetir"," · Replay"):""),
            aria:jobs[id].contact+" · "+jobs[id].area+(visited?text(" · Repetir visita"," · Visit again"):"")};
        }),
        buttons:[go(drive()),close]});
    }
  }
  function set(next:Shot) {
    shot=next;
    draw();
    street.update(0,shot);
  }
  function take(id:Bag) {
    if (dead || leaving || g.paused || shot!=="luggage") return;
    sound.prop(id==="case"?"maleta":"paquete",id==="lemons"?1.2:.94);
    if (id!=="lemons") {
      wrong=id; street.wrong(id);
      ui.line(clue());
    } else set("prints");
  }

  // The objects and the three keyboard/screen-reader controls share the
  // same choices. Cancel drags, multitouch and releases over the HUD.
  let pointer=-1, pressed:Bag|undefined;
  function tap(e:PointerEvent) {
    if (dead || leaving || g.paused || shot!=="luggage") { pointer=-1; return; }
    if (e.type==="pointerdown") {
      if (!e.isPrimary || e.button!==0) { pointer=-1; return; }
      pressed=street.hit(e);
      if (!pressed) { pointer=-1; return; }
      pointer=e.pointerId;
      e.stopImmediatePropagation();
      canvas.setPointerCapture(pointer);
    } else if (e.pointerId===pointer) {
      pointer=-1;
      e.stopImmediatePropagation();
      if (e.type==="pointerup" && pressed && pressed===street.hit(e)) take(pressed);
    }
  }
  const events=["pointerdown","pointerup","pointercancel","lostpointercapture"] as const;
  for(const event of events) canvas.addEventListener(event,tap,true);
  set("arrival");
  return {
    act(key,value) {
      if (dead || leaving || g.paused) return;
      if (key==="close") { ctx.end(); return; }
      if (shot==="arrival" && key==="go") set("luggage");
      else if (shot==="luggage" && key==="way" && isBag(value)) take(value);
      else if (shot==="prints") {
        if (key==="design" && isPrint(value) && value!==selected) {
          selected=value; sound.prop("paquete",1.63);
          ui.selected(value); ui.line(memory()); ui.hint(route()); ui.primary(drive());
        } else if (key==="go") {
          leaving=true;
          choose(selected);
        }
      }
    },
    update(dt) {
      if (dead || g.paused) return;
      if (locale!==g.lang) draw();
      street.update(dt,shot);
    },
    dispose() {
      if (dead) return;
      dead=true;
      for (const event of events) canvas.removeEventListener(event,tap,true);
      if (pointer>=0 && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
      street.dispose(); delete ui.root.dataset.bus;
    },
  };
}
