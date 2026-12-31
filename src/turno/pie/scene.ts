import type { Desk, Scene } from "../azul/scene";
import { lens } from "../azul/scene";
import { canPlay, type PieAct } from "./save";
import "./pie.css";

type Frame={x:number,y:number,z:number,heading:number};
export function shot(ctx:Desk,frame:Frame) {
  const {g}=ctx, {x,y,z,heading}=frame, c=Math.cos(heading), s=Math.sin(heading);
  return (u:number,v:number,w:number,tx:number,ty:number,tz:number,fov:number)=>{
    g.camera.position.set(x+u*c+w*s,y+v,z+w*c-u*s);
    g.camera.lookAt(x+tx*c+tz*s,y+ty,z+tz*c-tx*s);
    lens(g,fov);
  };
}
export function matinee({g}:Desk) {
  const before=g.time;
  if (before!=="dia") {g.time="dia"; g.emit("time","dia");}
  return ()=>{
    if (before!=="dia" && g.time==="dia") {g.time=before; g.emit("time",before);}
  };
}
export async function preparePie(ctx:Desk,id:PieAct):Promise<()=>Scene> {
  if (!canPlay(id)) throw Error("Locked byline");
  switch (id) {
    case "market": {
      const {search,loadRoll}=await import("./market");
      const roll=await loadRoll();
      return ()=>search(ctx,roll);
    }
    case "baile": {
      const {salsa}=await import("./baile");
      return ()=>salsa(ctx);
    }
    case "issue": {
      const {proof}=await import("./proof");
      return ()=>proof(ctx);
    }
    case "window": {
      const {stand}=await import("./stand");
      return ()=>stand(ctx);
    }
  }
}
