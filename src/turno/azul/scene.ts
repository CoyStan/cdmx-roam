import type { Game } from "../../core/types";
import type { PortfolioHost } from "../portfolio/bridge";
import type { createShiftSound } from "../sound";
import type { Action, Choice, createMondayPanel } from "../monday/panel";
import type { Visit } from "./info";
import type { BlueAct, Way } from "./save";
import "./scene.css";

export interface Desk {
  g:Game;
  host:PortfolioHost;
  ui:ReturnType<typeof createMondayPanel>;
  sound:ReturnType<typeof createShiftSound>;
  begin:(id:Visit,jump:boolean)=>void;
  stepOff?:()=>void;
  end:()=>void;
  text:(es:string,en:string)=>string;
}
export interface Scene {
  act:(key:Action,value?:string)=>void;
  update:(dt:number)=>void;
  dispose:()=>void;
  afterRender?:()=>void;
  driving?:()=>boolean;
  hotkey?:(key:string)=>boolean;
  skipRide?:()=>void;
}
export async function prepare(ctx:Desk,id:BlueAct):Promise<()=>Scene> {
  if (id==="parcel") {
    const [{ ensureRoof },{ openParcel }]=await Promise.all([import("../monday/roof"),import("./unwrap")]);
    const room=await ensureRoof(ctx.g);
    return ()=>openParcel(ctx,room.root);
  }
  if (id==="press") {
    const { twoInks }=await import("./inks");
    return ()=>twoInks(ctx);
  }
  if (id==="last") {
    const { lastFrame }=await import("./frame");
    return ()=>lastFrame(ctx);
  }
  const { play }=await import("./show");
  return ()=>play(ctx);
}
export function lens(g:Game,fov:number) {
  if (Math.abs(g.camera.fov-fov)>.001) {
    g.camera.fov=fov;
    g.camera.updateProjectionMatrix();
  }
  g.camera.updateMatrixWorld();
}

export const go=(label:string):Choice=>({action:"go",key:"E",label,strong:true});
export const later=(c:Desk):Choice=>({action:"close",key:"Q",label:c.text("Después","Later")});
export const trip=(c:Desk):Choice=>({action:"extra",key:"B",label:c.text("Seguir el GPS","Follow GPS")});
export const assist=(label:string):Choice=>({action:"nudge",key:"R",label});
export function move(c:Desk,d:"left"|"right"|"up"|"down"):Choice {
  const hints={
    left:c.text("Mover a la izquierda","Move left"),right:c.text("Mover a la derecha","Move right"),
    up:c.text("Subir","Move up"),down:c.text("Bajar","Move down"),
  };
  return {action:d,aria:hints[d],label:{left:"←",right:"→",up:"↑",down:"↓"}[d],
    key:({left:"A",right:"D",up:"W",down:"S"} as const)[d]};
}
export function ways(c:Desk,current:Way):Choice[] {
  return [
    {action:"way",key:"Z",label:c.text("Por aire","By air"),value:"air",selected:current==="air"},
    {action:"way",key:"B",label:c.text("En propia mano","By hand"),value:"hand",selected:current==="hand"},
  ];
}

// Settle one captured drag at a time. The street look controller must
// never inherit a pointer half-way through using a prop.
export function drag(c:Desk,move:(dx:number,dy:number)=>void,release?:()=>void) {
  const canvas = c.g.renderer.domElement;
  let pointer=-1, x=0,y=0;
  function action(e:PointerEvent) {
    if (c.g.paused) { pointer=-1; return; }
    e.stopImmediatePropagation();
    if (e.type==="pointerdown" && pointer<0) {
      pointer=e.pointerId;
      x=e.clientX; y=e.clientY;
      canvas.setPointerCapture(pointer);
    } else if (e.pointerId===pointer) {
      if (e.type==="pointermove") {
        const unit=Math.min(innerWidth,innerHeight);
        move((e.clientX-x)/unit,(y-e.clientY)/unit);
        x=e.clientX; y=e.clientY;
      } else {
        pointer=-1;
        if (e.type==="pointerup") release?.();
      }
    }
  }
  const events=["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"] as const;
  for (const event of events) canvas.addEventListener(event,action,true);
  return ()=>{
    for (const event of events) canvas.removeEventListener(event,action,true);
    if (pointer>=0 && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
  };
}
