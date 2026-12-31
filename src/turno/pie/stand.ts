import { go, later, type Desk, type Scene } from "../azul/scene";
import { createMom } from "../visita/mom";
import { refreshDisplay } from "./display";
import { exportIssue } from "./export";
import { rackFrame } from "./rack-site";
import { credit, firstCopy, hang, pieTemporary } from "./save";
import { matinee, shot } from "./scene";

export function stand(ctx:Desk):Scene {
  const {g,host,ui,text,begin,sound}=ctx;
  const ready=firstCopy(), camera=shot(ctx,rackFrame), restore=matinee(ctx);
  const mom=createMom(g,host.prepareProp);
  const signed=credit()!;
  let stage:"change"|"published"|"shelf"=ready?"published":"change";
  let choice:"mine"|"grandma"=ready??"mine", dead=false, age=0, lang="";
  function draw() {
    lang=g.lang;
    if (stage==="change") {
      ui.draw({stage,tag:text("El primer ejemplar","The first copy"),caption:"Maru Cruz · Foto Roma",
        text:text("Te compro la primera. Hasta traigo cambio. ¿A quién se la dedicamos?",
          "I’ll buy the first copy. I’ve got exact change. Who do we make it out to?"),
        choices:[
          {action:"way",key:"A",label:text("Para mí","To me"),value:"mine",selected:choice==="mine"},
          {action:"way",key:"D",label:text("Para la abuela","To Grandma"),value:"grandma",selected:choice==="grandma"},
        ],
        buttons:[go(text("Abrir el puesto","Open the stand")),later(ctx)]});
    } else if (stage==="published") {
      ui.draw({stage,tag:text("Ejemplar 01","Copy 01"),caption:"Banqueta   /   13",
        text:choice==="grandma"?text("«Para la primera que puso mi nombre en una revista. Tu hija, Maru.»",
          "“For the first person who put my name in a magazine. Your daughter, Maru.”"):
          text("«Para quien tomó doce fotos del cielo y todavía me prestó su cámara. Mamá.»",
            "“For the kid who took twelve pictures of the sky and still let me borrow the camera. Mom.”"),
        status:pieTemporary()?text("Guardado en esta sesión","Saved for this session"):"",
        buttons:[go(text("Ver la revista","See the issue")),{action:"close",key:"Q",label:text("Paseo libre","Free roam")}]});
    } else {
      ui.draw({stage,tag:"Banqueta  /  13",
        caption:signed.lead==="then"?"Maru Cruz  ·  "+signed.name:signed.name+"  ·  Maru Cruz",
        text:text("De venta en Foto Roma.","On sale at Foto Roma."),
        buttons:[go(text("Guardar revista","Save issue")),
          {action:"back",key:"R",label:text("Volver a bailar","Dance again")},
          {action:"close",key:"Q",label:text("Salir","Leave")}]});
    }
  }
  draw();
  return {
    act(key,value) {
      if (dead || g.paused) return;
      if (stage==="change") {
        if (key==="way" && (value==="mine" || value==="grandma")) { choice=value; ui.selected(value); }
        if (key==="go" && hang(choice)) {
          choice=firstCopy()??choice;
          sound.prop("prensa",1.2);
          refreshDisplay(g);
          stage="published"; age=0; draw();
        }
      } else if (stage==="published" && key==="go") { stage="shelf"; age=0; draw(); }
      else if (stage==="shelf") {
        if (key==="back") return begin("baile",true);
        if (key==="go") {
          const button=ui.root.querySelector<HTMLButtonElement>("button[data-mo=go]");
          if (button && !button.disabled) void exportIssue(button,g.lang);
          else ui.root.querySelector<HTMLAnchorElement>("a[data-monday=save]")?.click();
        }
      }
    },
    update(dt) {
      if (lang!==g.lang) draw();
      age+=dt;
      const a=g.camera.aspect, portrait=a<1;
      mom.update(dt,893.40363,.15,1215.86513,.72,stage==="change"?"offer":age<1.6?"laugh":"pose");
      if (stage==="shelf") {
        if (portrait) camera(.016,.10,Math.max(1.49,.7/a),0,0,0,65);
        else camera(-.135,.10,1.09,-.135,-.039,0,40);
      } else camera(-.56,.19,portrait?Math.max(4.22,2.11/a):3.3,-.49,-.14,.12,portrait?61:44);
    },
    dispose() {dead=true; mom.dispose();restore();},
  };
}
