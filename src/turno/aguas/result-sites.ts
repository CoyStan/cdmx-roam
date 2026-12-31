import type { Place } from "../../core/types";
import { FONDA } from "../fonda-site";

type Pick="blue"|"gold";
type Frame={x:number,y:number,z:number,heading:number};
// Keep this module independent of Three, the market and the bread run.
// Both origins are at pavement height. The audience is on local +Z.
export const rewardFrame:Record<Pick,Frame>={
  blue:{x:891,y:.15,z:627,heading:-1.34}, // Pan dulce · Córdoba
  gold:{...FONDA,y:.15},
};
function point(id:Pick,u:number,h:number,v:number) {
  const {x,y,z,heading}=rewardFrame[id],s=Math.sin(heading),c=Math.cos(heading);
  return {x:x+u*c+v*s,y:y+h,z:z-u*s+v*c};
}
function mark(id:Pick,x:number,z:number,turn:number):Frame {
  return {...point(id,x,0,z),heading:rewardFrame[id].heading+turn};
}
function landing(id:Pick,u:number,v:number) {
  const {x,z}=point(id,u,0,v);
  return {x,z,heading:rewardFrame[id].heading+Math.PI,onFoot:true};
}
export const rewardSites:Record<Pick,Place>={
  blue:{id:"story-foto-cordoba",es:"Libros de Memo",en:"Memo’s books",sub:"Córdoba · Durango",...landing("blue",1.14,1.16)},
  gold:{id:"story-foto-domingo",es:"Fonda La Roma",en:"Fonda La Roma",sub:"Orizaba · Querétaro",...landing("gold",2.44,2.22)},
};
export const rewardMemo={
  blue:mark("blue",.35,.05,-.36),
  gold:mark("gold",1.93,1.45,-.44),
};
export const rewardActor={
  blue:mark("blue",-.61,.67,1.88),
  gold:mark("gold",.85,1.95,1.96),
};
export const rewardPanel={
  blue:point("blue",1.36,1.46,-.14),
  gold:point("gold",2.93,1.46,.25),
};

// FOV is vertical, in degrees. Protect the key pair of faces on phones
// and a little pavement beneath the counter on wide desktop monitors.
function shot(id:Pick,x:number,y:number,z:number,u:number,h:number,v:number,vertical:number,span:number) {
  const ratio=span/(2*Math.hypot(x-u,y-h,z-v));
  return {eye:point(id,x,y,z),target:point(id,u,h,v),
    fov:(aspect:number)=>Math.max(vertical,360/Math.PI*Math.atan(ratio/Math.max(.39,aspect)))};
}
export const rewardShots={
  blue:{
    wide:shot("blue",.18,1.83,7.08,1.12,1.31,-.08,34,5.72),
    medium:shot("blue",-.46,1.65,4.71,.65,1.333,-.02,35,3.56),
  },
  gold:{
    wide:shot("gold",1.63,1.83,7.97,1.24,1.31,.36,34,6.64),
    medium:shot("gold",1.56,1.84,5.52,1.87,1.449,.85,35,3.53),
  },
};
