import type { Game } from "../../core/types";
import type { Fleet } from "../../drive/fleet";
import { trafficReservations } from "../../drive/traffic";

// Lafragua enters Reforma at a narrow split junction. Reserve a single
// approach lane at the cut and let through traffic use its own lights.
// Never hold the crossing while someone reads a message at the bus stop.
export function departure(g:Game,fleet?:Fleet) {
  if (!fleet) return;
  const cab=Array.from(fleet.cars).find(c=>c.state==="player");
  if (!cab || trafficReservations.has(fleet)) return;
  const lanes=[{x:1483.83,z:-798.80},{x:1484.61,z:-745.77},{x:1499.43,z:-742.18}];
  let hold=0, released=false;
  const occupied=(x:number,z:number,parked:boolean)=>{
    if (parked || z< -856 || z> -727 || x<1452 || x>1520) return false;
    return Math.abs(x-(1492.08-.162*(z+849.32)))<1.4 ||
      (x-1486)**2+(z+747)**2<16*16;
  };
  const order={
    vehicle:cab,lanes,atCut:true,occupied,
    giveWay(x:number,z:number,from?:string) {
      return hold>0 && !!from?.includes("Reforma") && (x-1486)**2+(z+747)**2<28*28;
    },
  };
  trafficReservations.set(fleet,order);
  function release() {
    released=true;
    if (trafficReservations.get(fleet!)===order) trafficReservations.delete(fleet!);
  }
  return {
    update(dt:number) {
      if (released) return;
      const f=g.focus;
      if (Math.abs(f.x-1486)>39 || f.z> -730 || f.z< -888) return release();
      if (hold===0 && f.z> -806 && g.speed>2) hold=10;
      if (hold>0) {
        hold-=dt;
        if (hold<=0) release();
      }
    },
    release,
  };
}
