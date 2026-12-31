import type { Game } from "../../core/types";
import { lens } from "../azul/scene";
import { finishAt, type Dash } from "./dash";
import { spot } from "./marks";

type Beat="hello"|"pose"|"dash"|"finish"|"print";
const center=spot(0);
export function shotList(g:Game) {
  const {camera}=g;
  const ground=g.collider.floor(center.x,center.z,.15,true);
  function point(u:number,v:number,y:number,focus:number,depth:number,h:number,fov:number) {
    const eye=spot(u,v), to=spot(focus,depth);
    camera.position.set(eye.x,ground+y,eye.z);
    camera.lookAt(to.x,ground+h,to.z);
    lens(g,fov);
  }
  return function setCamera(beat:Beat,time:number,calm:boolean,dash:Dash,u:number) {
    const phone=camera.aspect<1, tight=innerHeight<455;
    const pad=Math.min(1.6,Math.max(0,.58/camera.aspect-1)*1.65);
    switch (beat) {
      case "hello": {
        // The actual winding key is the size of a thumbnail. A cut gives it
        // its moment before Tere and Nico explain the second empty mark.
        if (!calm && time<1.34) {
          const t=Math.min(1,time/1.34);
          point(.52+.22*t,-10.88+.18*t,1.52,0,-11.7,1.345,phone?61:36);
          return;
        }
        const ease=calm?0:Math.exp(-.64*(time-1.34));
        if (phone) point(-.88,-2.78-1.1*pad-.14*ease,1.14,-.02,0,.99,53);
        else point(-.69,-2.43-.12*ease,1.17,tight?-.48:-.105,0,tight?1.11:.94,tight?51:43);
        return;
      }
      case "pose":
        point(-6.48,-(phone?4.14+1.8*pad:3.2),1.27,phone?-6.85:-6.77,0,1.02,phone?58:tight?49:43);
        return;
      case "dash": {
        // A dolly parallel to the back row. At reduced motion the camera
        // holds on the whole plaza, or cuts only at the two ends on phones.
        const bias=Math.sin(dash.metres/finishAt*Math.PI);
        if (calm && !phone) {
          point(0,-7,Math.max(9.3,14.3/camera.aspect-.5),0,1.03,.74,57);
        } else if (calm) {
          const center=dash.metres<5.6?-4.6:dash.metres>finishAt-5.6?4.6:0;
          point(center,-6.3,13+pad,center,1,.78,72);
        } else {
          const left=phone?.62:1.2, target=u+left*bias;
          point(target-.48,-(phone?3.45+pad:3.29),phone?6.98+pad:5.53,
            target,1.44+.63*bias,.76,phone?67:tight?56:51);
        }
        return;
      }
      case "finish":
        if (!dash.posed) point(-.58,-2.05-pad,1.39,phone?-.16:-.42,0,1.35,phone?48:tight?46:34);
        else point(6.26,-(phone?4.11+1.8*pad:2.95),1.25,phone?6.29:6.49,0,1.02,phone?55:tight?48:43);
        return;
      case "print":
        point(0,-8.76,1.68,0,0,1.96,phone?62:52);
    }
  };
}
