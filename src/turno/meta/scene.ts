import { reducedMotion } from "../../core/camera/boom";
import { capture } from "../camera";
import { readPhoto } from "../save";
import { drag, go, later, move, type Desk, type Scene } from "../azul/scene";
import type { Choice } from "../monday/panel";
import { download } from "../portfolio/journal";
import { createMom } from "../visita/mom";
import { finishAvailable } from "../visita/save";
import { atFinish, createFinishCast, finishMark } from "./cast";
import { createFinishMirror } from "./mirror";
import { finishImage, flushFinish, isFinishPrint, sendFinish } from "./save";
import "./scene.css";

type Stage="mirror"|"proof"|"nico";
const spot=atFinish(.5,5.5), face=finishMark.heading+Math.atan2(.5,1.5)+Math.PI;

/** Give the photographer a place in the picture. The main photograph and
 * the reflection are both drawn from this street, on this visit. */
export function createFinish(ctx:Desk):Scene {
  const {g,host,ui,sound,text}=ctx;
  if (!finishAvailable(host.completed())) throw new Error("Finish portrait unavailable");
  const before=g.time, calm=reducedMotion();
  let image=finishImage(), stage:Stage=image?"nico":"mirror";
  let age=0, pose=0, yaw=.5, ready=false, timeout=false, retry=false;
  let pending=false, dead=false, locale="", held=0;
  let mirror:ReturnType<typeof createFinishMirror>|undefined;
  const cast=createFinishCast(ctx), mom=createMom(g,host.prepareProp);
  if (g.time!=="noche") {g.time="noche"; g.emit("time","noche");}

  const aligned=()=>Math.abs(yaw)<.106;
  function guide() {
    const ok=aligned();
    ui.primary(timeout ? text("Reintentar","Retry") : !ready ? text("Preparando…","Getting ready…") :
      pending ? text("¡Ahí va!","Here goes!") : text("Tomar foto","Take photo"),timeout || ready && ok && !pending);
    ui.hint(timeout ? text("No se pudo preparar la foto.","Couldn’t set up the shot.") :
      retry ? text("Se veló. ¿Otra?","That one didn’t take. Again?") :
      pending ? "" : ok ? text("¡Ahí estás, ma!","There you are, Mom!") :
      yaw>0 ? text("Mueve el espejo a la derecha →","Move the mirror right →") :
        text("← Mueve el espejo a la izquierda","← Move the mirror left"));
  }
  function draw() {
    locale=g.lang;
    const retake:Choice={action:"back",key:"R",label:text("Otra toma","Retake")};
    if (stage==="mirror") {
      mirror??=createFinishMirror(ctx);
      ui.draw({stage,tag:text("¿Y tú dónde sales, ma?","Where are you in it, Mom?"),
        text:text("En el espejo, fíjate bien.","In the mirror. Look closely."),
        choices:[move(ctx,"left"),{action:"nudge",key:"R",label:text("Centrar a mamá","Center Mom")},move(ctx,"right")],
        buttons:[go(""),later(ctx)]});
      guide();
      return;
    }
    mirror?.dispose(); mirror=undefined;
    if (stage==="proof") {
      ui.draw({stage,tag:"Luz Tapia",caption:text("El Ángel · Meta","The Angel · Finish line"),picture:image,
        text:text("Ni se te ocurra recortar la cubeta. Es la prueba de que sí lavamos los coches.",
          "Don’t you dare crop out the bucket. That’s proof we washed the cars."),
        buttons:[go(text("Mandar a Nico","Send to Nico")),retake,later(ctx)]});
      return;
    }
    ui.draw({stage,tag:"Nico",caption:text("Foto recibida","Photo received"),picture:image,
      text:text("Conté tres. Tu mamá también sale. Mi abuela dice que por fin alguien se acordó de la fotógrafa.",
        "I counted three. Your mom’s in it too. Grandma says somebody finally remembered the photographer."),
      status:flushFinish()?text("Guardada por esta sesión","Saved for this session"):"",
      choices:[{action:"extra",key:"B",label:text("Descargar la lámina","Download print")}],
      buttons:[go(text("Salir a la ciudad","Back to the city")),retake]});
  }
  function turn(by:number) {
    if (dead || g.paused || stage!=="mirror" || pending || !Number.isFinite(by)) return;
    const before=aligned();
    yaw=Math.min(.58,Math.max(-.58,yaw-by));
    if (Math.abs(yaw)<.004) yaw=0;
    if (!before && aligned()) sound.prop("llave",1.38);
    retry=false;
    guide();
  }
  const release=drag(ctx,dx=>{ if (dx) turn(dx*1.42); });
  async function print() {
    const button=ui.root.querySelector<HTMLButtonElement>("[data-mo=extra]");
    if (!button || button.disabled || !image) return;
    button.disabled=true;
    ui.status(text("Imprimiendo…","Printing…"));
    try {
      const {finishEdition}=await import("./edition");
      if (!button.isConnected) return;
      const jpeg=await finishEdition(g.lang,image,readPhoto());
      if (dead || !button.isConnected) return;
      const link=download(jpeg,"Nico",text("Descargar lámina","Download print"));
      button.replaceWith(link);
      link.click();
      link.focus({preventScroll:true});
      ui.status(flushFinish()?text("Guardada por esta sesión","Saved for this session"):"");
    } catch {
      if (button.isConnected) {
        button.disabled=false; ui.status(text("Intenta imprimir de nuevo.","Try printing again."));
      }
    }
  }
  draw();
  return {
    act(key) {
      if (dead || g.paused) return;
      if (key==="back" && stage!=="mirror") {
        stage="mirror"; yaw=.5; pose=0; image=undefined; age=0;
        pending=ready=retry=timeout=false;
        return draw();
      }
      if (stage==="mirror") {
        if (key==="left") turn(-.1);
        if (key==="right") turn(.1);
        if (key==="nudge") turn(yaw);
        if (key!=="go" || pending) return;
        if (timeout) return ctx.begin("finish",true);
        if (ready && aligned()) {pending=true; held=0; guide();}
      } else if (stage==="proof" && key==="go" && image && sendFinish(image)) {
        sound.message();
        stage="nico"; draw();
      } else if (stage==="nico") {
        if (key==="go") return ctx.end();
        if (key==="extra") {
          const link=ui.root.querySelector<HTMLAnchorElement>(".mo-choices a[download]");
          if (link) link.click(); else void print();
        }
      }
    },
    update(dt) {
      if (dead || g.paused) return;
      age+=dt;
      const joy=stage!=="mirror" || aligned();
      pose+=((joy?1:0)-pose)*(calm?1:1-Math.exp(-dt*6));
      cast.update(dt,pose);
      if (stage==="mirror") {
        mom.update(dt,spot.x,g.collider.floor(spot.x,spot.z,.15,true),spot.z,face,joy?"pose":"idle");
        mirror?.update(dt,yaw);
        const can=age>.42 && cast.ready() && mom.ready();
        if (!can && pending) {pending=false;held=0;}
        if (ready!==can || !ready && !timeout && age>9) {
          ready=can; timeout=!can && age>9; guide();
        }
        if (pending) held+=dt;
      }
      if (locale!==g.lang) draw();
    },
    afterRender() {
      if (!pending || !ready || dead || g.paused || held<(calm?.03:.49)) return;
      pending=false;
      image=capture(g);
      if (!isFinishPrint(image)) {retry=true; guide(); return;}
      sound.click();
      stage="proof";
      draw();
    },
    dispose() {
      dead=true;
      release(); mirror?.dispose(); mom.dispose(); cast.dispose();
      if (before!=="noche" && g.time==="noche") {g.time=before;g.emit("time",before);}
    },
  };
}
