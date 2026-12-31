import { capture } from "../camera";
import { go, type Desk, type Scene } from "../azul/scene";
import type { Choice } from "../monday/panel";
import { familyCamera } from "./family-camera";
import { stops } from "./info";
import { keepFamily, rememberPose, visit, visitTemporary, type Pose, type PrintId } from "./save";
import "./family-photo.css";

type Phase = "family" | "family-timer" | "family-print";

export function createFamily(ctx: Desk, id: PrintId): Scene {
  const {g,ui,text,sound} = ctx, rig = familyCamera(ctx,id);
  let pose: Pose = visit().trips[id].pose ?? "hug";
  let stage: Phase = "family", locale = "", time = 0, count = 0;
  let ready = false, retry = false, pending = false, dead = false;
  let picture: string | undefined;

  function draw() {
    locale = g.lang;
    const leave: Choice = {action:"close",key:"Q",label:text("Paseo libre","Free roam")};
    const back: Choice = {action:"back",key:"R",label:text("Otra toma","Retake")};
    const place = stops[id][g.lang];
    if (stage==="family-print") {
      ui.draw({stage,tag:text("¿Y tú dónde sales, ma?","Where are you in it, Mom?"),
        caption:place,picture,
        text:text("Mamá · Aquí, contigo. Ésta sí va en el refri.",
          "Mom · Right here, with you. This one’s going on the fridge."),
        status:visitTemporary() ? text("Guardada por esta sesión","Saved for this session") : "",
        buttons:[go(text("Ver mis imanes","See my magnets")),back,leave]});
      return;
    }
    if (stage==="family-timer") {
      ui.draw({stage,tag:text("¡Mira aquí!","Look here!"),status:String(count),
        buttons:[{...back,label:text("Cancelar","Cancel")},leave]});
      return;
    }
    const line = id==="vera"
      ? text("Don Beto, apárteme el bolillo. ¡No quiero salir masticando!",
        "Beto, save me that roll. Don’t catch me chewing!")
      : id==="lola" ? text("Lola dice que hay que decir «ajolote» en vez de «whisky».",
        "Lola says to say “axolotl” instead of “cheese.”")
      : text("Tere, si salimos borrosos, me mandas la del taxi.",
        "Tere, if we come out blurry, send me the one of the cab.");
    const waiting = !ready && time<9;
    ui.draw({stage,tag:place,caption:text("Mamá · Autodisparador","Mom · Self-timer"),text:line,
      status:retry ? text("No se guardó la foto. Vuelve a intentarlo.","Couldn’t save the photo. Try again.")
        : !ready && !waiting ? text("No se pudo preparar la foto.","Couldn’t set up the shot.") : "",
      choices:[
        {action:"way",key:"Z",value:"hug",label:text("Un abrazo","Hug"),selected:pose==="hug"},
        {action:"way",key:"B",value:"wave",label:text("Saludar","Wave"),selected:pose==="wave"},
      ],
      buttons:[go(ready ? text("Foto en 3 s","Photo in 3 s") : text("Reintentar","Retry")),
        ...retry || !ready && !waiting?[{action:"extra" as const,key:"R" as const,label:text("Sin foto","Skip photo")}]:[],leave]});
    if (waiting) ui.primary(text("Preparando…","Getting ready…"),false);
  }

  function setup() {
    stage = "family";
    time = 0;
    pending = false;
    draw();
  }
  draw();
  return {
    act(key,value) {
      if (dead || pending || g.paused) return;
      if (key==="back" && stage!=="family") return setup();
      if (stage==="family-print" && key==="go") return ctx.begin("fridge",true);
      if (stage!=="family") return;
      if (key==="extra" && (retry || !ready && time>=9) && rememberPose(id,pose)) return ctx.begin("fridge",true);
      if (key==="way" && (value==="hug" || value==="wave")) {
        pose = value;
        ui.selected(value);
      } else if (key==="go" && ready) {
        stage = "family-timer";
        time = 0;
        count = 3;
        draw();
      } else if (key==="go" && time>=9) ctx.begin("family",true);
    },
    update(dt) {
      if (dead || g.paused) return;
      const previous = time;
      time += dt;
      const timing = stage==="family-timer";
      rig.update(dt,pose,timing ? time : -1);
      if (locale!==g.lang || !ready && (rig.ready() || previous<9 && time>=9)) {
        ready = rig.ready();
        draw();
      }
      if (!timing) return;
      const remaining = Math.max(1,Math.ceil(3-time));
      if (remaining!==count) ui.status(String(count=remaining));
      if (time>=3) pending = true;
    },
    afterRender() {
      if (dead || !pending || g.paused) return;
      pending = false;
      const jpeg = capture(g);
      retry = !jpeg || !keepFamily(id,jpeg,pose);
      if (retry) return setup();
      picture = jpeg;
      sound.click();
      stage = "family-print";
      draw();
    },
    dispose() {
      if (dead) return;
      dead = true;
      rig.dispose();
    },
  };
}
