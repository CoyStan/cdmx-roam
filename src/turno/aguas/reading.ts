import { reducedMotion } from "../../core/camera/boom";
import type { SelfPortrait } from "../../life/self-portrait";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import { go, lens, type Desk, type Scene } from "../azul/scene";
import type { Choice } from "../monday/panel";
import { download } from "../portfolio/journal";
import { aguasNames } from "./info";
import { createMemo } from "./memo";
import { drawCorner } from "./rainbow";
import { puller } from "./reach";
import { rewardActor, rewardFrame, rewardMemo, rewardShots } from "./result-sites";
import { acceptComic, comic, suspended, type Crate } from "./save";
import { lookAt, reserve } from "./scene";

type Page="sunday"|"inside"|"last-page"|"drawing";
function panel(blue:boolean,wide:number) {
  const page=document.createElement("canvas");
  page.width=page.height=wide;
  try {
    drawCorner(page.getContext("2d")!,0,0,wide,wide,blue);
    return page.toDataURL("image/jpeg",.94);
  } finally { page.width=page.height=0; }
}

export function returnVisit(ctx:Desk,picked:Crate):Scene {
  const {g,ui,host,sound,text,begin}=ctx;
  const who=rewardActor[picked], other=rewardMemo[picked], blue=picked==="blue";
  const target=rewardFrame[picked], shots=rewardShots[picked];
  const unblock=reserve(ctx,target), angle=lookAt(ctx,target);
  const prior=g.selfPortrait, wasFirst=g.firstPerson, guest=puller(-1);
  const mark:SelfPortrait={x:who.x,z:who.z,heading:who.heading,time:0,wave:false};
  let memo:ReturnType<typeof createMemo>, age=0, stage:Page="sunday", dead=false, lang="";
  let cover:string|undefined;
  const again=comic();
  g.firstPerson=false; g.selfPortrait=mark;
  cityCrowd(g).then(crowd=>{
    if (!dead) memo=createMemo(g,crowd,turnoSlot(g,"portrait"),host.prepareProp);
  },()=>{});
  const tag=()=>aguasNames.sunday[g.lang];
  function draw() {
    lang=g.lang;
    const leave:Choice={action:"close",key:"Q",label:text("Salir","Leave")};
    if (stage==="sunday") {
      ui.draw({stage,tag:tag(),caption:blue?"Córdoba · Durango":"Fonda La Roma",
        text:blue?text("Memo · ¡Mira el techote! Los dibujos quedaron hechos sopa. Pero el sábado vinieron los niños con lápices.",
          "Memo · Look at that roof! Their drawings were soaked, but the kids came back Saturday with pencils."):
          text("Memo · Se cayó la venta de los libros. Beto remendó el toldo. ¡Mira lo que colgaron los niños!",
            "Memo · The book sale fell through. Beto patched my awning. Look what the kids put up!"),
        buttons:[go(blue?text("Mirar arriba","Look up"):text("Acercarme","Look closer")),leave]});
    } else if (stage==="inside") {
      ui.draw({stage,tag:"Memo",text:blue?
        text("Volvieron a dibujar todo de memoria. Nomás cambiaron el final.",
          "They drew the whole thing again from memory. Just changed the ending."):
        text("Salvamos hasta la última hoja. Era blanca. Ya no.",
          "We saved every page, right down to the last one. It used to be blank."),
        buttons:[go(text("¿Qué le pusieron?","What’s on it?")),leave]});
    } else if (stage==="last-page") {
      ui.draw({stage,tag:"Memo",
        text:text("Te dibujaron a ti. Dicen que cualquiera agarra una esquina. La cosa es no soltarla.",
          "It’s you. They said anyone can grab a corner. The trick is holding on."),
        buttons:[go(again?text("Ver mi ejemplar","Open my copy"):text("Recibir la historieta","Take the comic")),leave]});
    } else {
      ui.draw({stage,tag:tag(),caption:blue?text("A lápiz · Córdoba","Pencil · Córdoba"):text("A todo color · Orizaba","In color · Orizaba"),
        picture:cover??=panel(blue,768),
        text:text("Memo · Te guardé el primero. El segundo cuesta una concha.",
          "Memo · I saved you the first one. The second will cost you a sweet roll."),
        status:suspended()?text("Guardado en esta sesión","Saved for this session"):"",
        buttons:[go(text("Guardar dibujo","Save drawing")),
          {action:"back",key:"R",label:text("Volver a la feria","Back to the fair")},leave]});
    }
  }
  function show(next:Page) { stage=next;age=0;draw(); }
  draw();
  return {
    act(key) {
      if (dead || g.paused) return;
      if (stage==="drawing" && key==="back") return begin("books",true);
      if (key!=="go") return;
      if (stage==="sunday") show("inside");
      else if (stage==="inside") show("last-page");
      else if (stage==="last-page") {
        if (!acceptComic(picked)) return;
        sound.message();show("drawing");
      } else {
        const b=ui.root.querySelector<HTMLButtonElement>("button[data-mo=go]");
        if (!b) return ui.root.querySelector<HTMLAnchorElement>("a[download]")?.click();
        try {
          const link=download(panel(blue,1536),"La-otra-esquina",text("Descargar","Download"));
          link.className=b.className; b.replaceWith(link);link.click();link.focus({preventScroll:true});
        } catch { ui.primary(text("Reintentar","Try again")); }
      }
    },
    update(dt) {
      age+=dt;mark.time+=dt;
      if (lang!==g.lang) draw();
      guest.update(dt,2,1,0,1.14,age<1.4 && stage==="sunday"?"bye":"choose",reducedMotion());
      memo?.place(other.x,other.z,other.y,other.heading,guest.draw);
      if (stage==="inside" && blue) angle(1.15,1.53,.79,1.2,2.62,-.13,67);
      else if (stage==="inside") angle(2.9,1.65,2.1,2.93,1.46,.25,g.camera.aspect<1?61:42);
      else {
        const {eye,target,fov}=stage==="sunday"?shots.wide:shots.medium;
        g.camera.position.copy(eye);
        g.camera.lookAt(target.x,target.y,target.z);
        lens(g,fov(g.camera.aspect));
      }
    },
    dispose() {
      dead=true;memo?.dispose();unblock();
      if (g.selfPortrait===mark) g.selfPortrait=prior;
      g.firstPerson=wasFirst;
    },
  };
}
