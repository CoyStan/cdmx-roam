import type { Mesh } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import type { SelfPortrait } from "../../life/self-portrait";
import { createMemo } from "./memo";
import { puller, type Mode } from "./reach";
import { atStreet, spots, street } from "./site";

const current=new WeakMap<Game,()=>void>();

export function createHelpers(g:Game,prepareProp?:(mesh:Mesh)=>void) {
  current.get(g)?.();
  current.set(g,dispose);
  const old=g.selfPortrait, space=g.portraitSpace, first=g.firstPerson;
  const player=puller(1), seller=puller(-1), slot=turnoSlot(g,"portrait");
  const center=atStreet(0,spots[1]);
  const zone={x:center.x,z:center.z,radiusSq:115};
  const point=atStreet(player.state.x,player.state.z);
  const mark:SelfPortrait={x:point.x,z:point.z,heading:street.heading+player.state.heading,
    time:0,wave:false,perform:player.draw};
  let memo:ReturnType<typeof createMemo>, dead=false;
  g.selfPortrait=mark;
  g.portraitSpace=zone;
  g.firstPerson=false;
  cityCrowd(g).then(crowd=>{
    if (!dead) memo=createMemo(g,crowd,slot,prepareProp);
  },()=>{ /* Allow the scene's recovery controls if the pack is missing. */ });
  const c=Math.cos(street.heading), s=Math.sin(street.heading);
  function update(dt:number, table:number, run:number, sway:number, level:number, mode:Mode) {
    if (dead) return;
    const calm=reducedMotion();
    player.update(dt,table,run,sway,level,mode,calm);
    seller.update(dt,table,run,sway,level,mode,calm);
    const a=player.state, b=seller.state;
    mark.x=street.x+c*a.x+s*a.z;
    mark.z=street.z-s*a.x+c*a.z;
    mark.heading=street.heading+a.heading;
    mark.time+=dt;
    memo?.place(street.x+c*b.x+s*b.z,street.z-s*b.x+c*b.z,street.y,street.heading+b.heading,seller.draw);
  }
  function dispose() {
    if (dead) return;
    dead=true;
    current.delete(g);
    memo?.dispose();
    if (g.selfPortrait===mark) g.selfPortrait=old;
    if (g.portraitSpace===zone) g.portraitSpace=space;
    g.firstPerson=first;
  }
  return {update,ready:()=>!dead && !!memo && g.mode==="walk",dispose};
}
