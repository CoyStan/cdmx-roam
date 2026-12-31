import { Vector3 } from "three";
import type { Car } from "../../drive/fleet";
import type { Desk, Scene } from "../azul/scene";
import { lens } from "../azul/scene";
import { available, savedCrate, type AguasAct } from "./save";
import "./scene.css";

export async function prepareAguas(ctx:Desk,act:AguasAct):Promise<()=>Scene> {
  if (!available(act)) throw Error("No books yet");
  if (act==="books") {
    const {help}=await import("./hands");
    return ()=>help(ctx);
  }
  const picked=savedCrate()!;
  const {returnVisit}=await import("./reading");
  return ()=>returnVisit(ctx,picked);
}

export function reserve(ctx:Desk,centre:{x:number,z:number},distance=9) {
  const fleet=ctx.host.fleet, prior=fleet?.omitFromShot;
  const blocked=(car:Car)=>(car.x-centre.x)**2+(car.z-centre.z)**2 < (distance+car.kind.length*.5)**2 || !!prior?.(car);
  if (fleet) fleet.omitFromShot=blocked;
  return ()=>{if (fleet?.omitFromShot===blocked) fleet.omitFromShot=prior;};
}

export function lookAt(ctx:Desk,frame:{x:number,y:number,z:number,heading:number}) {
  const {g}=ctx, {x,y,z,heading}=frame;
  const s=Math.sin(heading), c=Math.cos(heading);
  const point=new Vector3();
  return (u:number,v:number,w:number,tx:number,ty:number,tz:number,fov:number)=>{
    g.camera.position.set(x+u*c+w*s,y+v,z+w*c-u*s);
    point.set(x+tx*c+tz*s,y+ty,z+tz*c-tx*s);
    g.camera.lookAt(point); lens(g,fov);
  };
}
