import type { Game } from "../../core/types";
import type { PortfolioHost } from "../portfolio/bridge";
import type { createShiftSound } from "../sound";
import { best } from "../../v2/mosaic/route";
import { clamp } from "../../drive/body";
import { line, type Line } from "../portfolio/copy";
import { readResidency, sendCover, temporaryResidency, type Design } from "./save";
import type { Action, Choice, createMondayPanel } from "./panel";
import { createTable } from "./table";

const designs = [line("Rosetón","Rose window"),line("Coyotes","Coyotes"),line("Quiosco","Bandstand")];
const defaults = [1,0,2] as const;
function captureCover(g: Game) {
  const source = g.renderer.domElement, c = document.createElement("canvas");
  const size = Math.floor(Math.min(source.width,source.height)*.72);
  if (!size) return;
  try {
    c.width = c.height = Math.min(size,640);
    c.getContext("2d")!.drawImage(source,(source.width-size)/2,(source.height-size)/2,size,size,0,0,c.width,c.height);
    const jpeg = c.toDataURL("image/jpeg",.86);
    if (jpeg.startsWith("data:image/jpeg;base64,/9j/") && jpeg.length<500000) return jpeg;
  } catch { /* Let the studio reprint the signed drawing from its design. */ }
  finally { c.width = c.height = 0; }
}

export function createCatalog(g: Game, host: PortfolioHost, ui: ReturnType<typeof createMondayPanel>,
  sound:ReturnType<typeof createShiftSound>, next:()=>void, leave:()=>void) {
  const table = createTable(g), canvas = g.renderer.domElement;
  const old = readResidency(), returning = !!best();
  const text = (es:string,en:string) => g.lang === "es" ? es : en;
  let design: Design = old.cover ?? 1, offset = 0, light = 0;
  let stage:"table"|"proof"|"sent" = "table", pending = false;
  let frame: string | undefined, amount = 0, locale = "", pointer = -1, startX = 0, base = 0;
  function draw() {
    locale = g.lang;
    const tag = text("La firma","The signature");
    const include = (label:Line, type:Design):Choice => ({label:label[g.lang], action:"design", value:String(type), selected:type === design});
    if (stage === "table") {
      ui.draw({stage,tag,caption:"Inés · Foto Roma",gauge:true,
        text:returning ?
          text("¿Te acuerdas de mis mosaicos? ¡El reflejo tapa mi firma!",
            "Remember my tiles? The glare’s right on my signature!") :
          text("Me tardé dos años en firmar mis piezas. ¡Y justo ahí pega el reflejo!",
            "Took me two years to start signing my work. Guess where the glare hits."),
        choices:defaults.map(type=>include(designs[type],type)),
        buttons:[
          {label:"←",key:"A",action:"left"},
          {label:text("Hacer la portada","Shoot cover"),key:"E",action:"go",strong:true},
          {label:"→",key:"D",action:"right"},
        ]});
      ui.quality(light);
    } else if (stage === "proof") {
      ui.draw({stage,tag:text("¿Va a imprenta?","Ready for print?"),caption:"Inés",
        text:frame ? text("¡Hasta se ve la huella que dejé con el pulgar!","You can even see my thumbprint!") :
          text("No se guardó la foto. Puedes mandar el diseño original.","Couldn’t save the shot. You can send the original art."),
        picture:frame,
        buttons:[
          {label:text("A imprenta","Send to print"),action:"go",strong:true,key:"E"},
          {label:text("Repetir","Retake"),action:"back",key:"Q"},
        ]});
    } else {
      ui.draw({stage:"cover",tag:amount ? text("Portada","Cover")+"   +$"+amount : text("Portada lista","Ready for print"),
        caption:"Inés · Coyoacán",picture:frame,
        text:text("Hoy pongo mi primera muestra en Coyoacán. ¿Me ayudas a tender las fotos?",
          "My first show opens in Coyoacán today. Help me hang the prints?"),
        status:temporaryResidency() ? text("Guardado en esta sesión","Saved for this session") : "",
        buttons:[
          {label:text("Ir con Inés","Go with Inés"),action:"next",strong:true,key:"E"},
          {label:text("Imprimir","Print cover"),action:"print"},
          {label:text("Paseo libre","Free roam"),action:"close",key:"Q"},
        ]});
    }
  }
  function advise() {
    if (!table.ready) return;
    ui.status(text("Arrastra el reflector o usa ← →.","Drag the reflector or use ← →."));
  }
  function slide(value:number) { offset = clamp(value,-1,1); }
  function pointerAction(e:PointerEvent) {
    if (e.pointerId === pointer && e.type !== "pointermove") pointer = -1;
    if (g.paused) return;
    e.stopImmediatePropagation();
    if (stage !== "table" || pending) return;
    if (e.type === "pointerdown" && pointer < 0) {
      pointer = e.pointerId; startX = e.clientX; base = offset;
      canvas.setPointerCapture(pointer);
    } else if (e.type === "pointermove" && pointer === e.pointerId)
      slide(base+(e.clientX-startX)/(Math.min(innerWidth,innerHeight)*.35));
  }
  const events = ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"] as const;
  for (const name of events) canvas.addEventListener(name,pointerAction,true);
  function act(key:Action, value?:string) {
    if (pending) return;
    if (key === "close") return leave();
    if (stage === "table") {
      if (key === "left" || key === "right") slide(offset+(key === "left"?-.3:.3));
      if (key === "design" && defaults.some(d=>d.toString() === value)) {
        design = Number(value) as Design;
        ui.selected(value!);
        light = 0;
        ui.quality(0);
      }
      if (key === "go" && light >= .8 && table.ready) pending = true;
    } else if (stage === "proof") {
      if (key === "back") { stage = "table"; frame = undefined; }
      else if (key === "go") {
        amount = sendCover(design,frame);
        stage = "sent";
        sound.message();
      }
      draw();
    } else if (stage === "sent" && key === "next") next();
  }
  let idle = 0, prompted = false;
  draw();
  return {
    act,
    update(dt:number) {
      if (locale !== g.lang) { draw(); prompted = false; }
      light = table.update(dt,offset,design);
      if (stage !== "table") return;
      ui.quality(light);
      if (light >= .8) {
        if (prompted) ui.status("");
        prompted = false; idle = 0;
      } else if ((idle += dt)>2.4 && !prompted && table.ready) {
        prompted = true;
        advise();
      }
    },
    afterRender() {
      if (!pending) return;
      frame = captureCover(g);
      pending = false;
      stage = "proof"; sound.click(); draw();
    },
    dispose() {
      for (const name of events) canvas.removeEventListener(name,pointerAction,true);
      if (pointer >= 0 && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
      table.dispose(); host.clear();
    },
  };
}
