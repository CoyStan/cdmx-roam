import type { Navigator } from "../../core/navigation";
import { reserveTaxiParking } from "../../drive/traffic";
import type { Desk, Scene } from "../azul/scene";
import { line } from "../portfolio/copy";
import { driveTaxi } from "./driver";
import { departure } from "./launch";
import { pickup, stops } from "./info";
import { arriveAt, keepWindow, type PrintId, windowImage } from "./save";
import { cabStory } from "./stories";
import { passengerView } from "./window";

const kept=line("¡Ésa! Si tomo otra, la cambio.","Got it! The next shot will replace this one.");
const error=line("Salió tapada. ¿Otra?","My finger was in the way. Another one?");

export function createCab(ctx:Desk,id:PrintId,nav:Navigator,open:()=>void):Scene {
  const {g,host,sound}=ctx, fleet=host.fleet;
  const last=windowImage(id), story=cabStory(id,!!last);
  let camera:ReturnType<typeof passengerView>|undefined;
  function arrive() {
    arriveAt(id);
    ctx.begin("friend",true);
  }
  return driveTaxi(ctx,nav,open,arrive,{
    id,pickup,goal:stops[id],place:stops[id],speaker:line("Mamá","Mom"),story,
    ready:line("Acelera. Hoy vamos sin prisa.","Accelerate. No rush today."),
    arrived:line("Llegamos. ¿Me presentas?","Here we are. Introduce me?"),
    restart:line("Frena tantito, se me fue la bolsa.","Stop a second. My bag fell over."),
    assistKey:"cdmx-visita-guia",
    reserve() {
      const release=id==="vera" && fleet ? reserveTaxiParking(fleet,[
        {x:724,z:722,radius:11},{x:852,z:1178,radius:17},
      ]) : undefined;
      const start=departure(g,fleet);
      return {
        update(dt) { start?.update(dt); },
        release() { release?.(); start?.release(); },
      };
    },
    photo:{
      last,
      take(note) {
        try {
          camera??=passengerView(g);
          const frame=camera.expose();
          if (frame && keepWindow(id,frame)) {
            sound.click();
            return {image:frame,reply:story.tookPhoto(note)?{message:kept,seconds:3}:undefined};
          }
        } catch { /* Let Mom try another frame. */ }
        return {reply:{message:error}};
      },
      dispose() { camera?.dispose(); },
    },
  });
}
