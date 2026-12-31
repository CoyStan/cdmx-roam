import type { Game } from "../../core/types";
import type { Fleet } from "../../drive/fleet";
import { trafficReservations } from "../../drive/traffic";
import { along, lane, offset } from "./ride";
import { stagePoint, stageYaw } from "./stage-points";

// A street screening closes one lane, like the film unit on Orizaba.
// Committed cars are redirected only at the initial camera cut. The
// adjacent lane stays open, and the player keeps their own parked cars.
export function clearRun(fleet?:Fleet) {
  if (!fleet || trafficReservations.has(fleet)) return;
  const bike=[...fleet.cars].find(car=>car.state==="player");
  if (!bike) return;
  const lanes=[lane(1),lane(31),lane(66),lane(81)];
  const occupied=(x:number,z:number,parked:boolean)=>{
    const at=along(x,z), lateral=offset(x,z);
    if (at< -5 || at>88) return false;
    return Math.abs(lateral)<1.76 || parked && lateral<0 && lateral> -6.6 && at>60;
  };
  const section={vehicle:bike,atCut:true,lanes,occupied,
    giveWay:(x:number,z:number)=>along(x,z)<0 && along(x,z)> -22 && Math.abs(offset(x,z))<4.7};
  trafficReservations.set(fleet,section);
  for (const car of fleet.cars) {
    if (car===bike || car.own || car.ghost || car.tag==="post") continue;
    if (occupied(car.x,car.z,car.state==="parked")) fleet.traffic?.clear(car.x,car.z,.05);
  }
  return ()=>{if (trafficReservations.get(fleet)===section) trafficReservations.delete(fleet);};
}

export const aisle=stagePoint(.87,0,6.02);
export const booth={...aisle,heading:stageYaw+Math.PI};
export const center=stagePoint(1.6,0,3.25);
export const space={x:center.x,z:center.z,radiusSq:40};
export function walkToBooth(g:Game) {
  const {x,z}=g.focus,dx=aisle.x-x,dz=aisle.z-z;
  const dist=Math.hypot(dx,dz);
  const mark={x,z,heading:Math.atan2(dx,dz),speed:0};
  const seconds=Math.max(.7,dist/2.85);
  // For a shortcut from the next block, cut rather than crossing traffic.
  const possible=dist>.32 && dist<9 && g.collider.sweep(x,z,aisle.x,aisle.z,.8)>=.99;
  return (time:number)=>{
    if (!possible || time>=seconds) {g.markRun=undefined;return true;}
    const t=time/seconds;
    mark.speed=6*t*(1-t)*dist/seconds;
    const u=t*t*(3-2*t);
    mark.x=x+dx*u;mark.z=z+dz*u;g.markRun=mark;
    return false;
  };
}
