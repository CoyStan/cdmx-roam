import type { Game } from "../../core/types";
import { lens } from "../azul/scene";
import { stagePoint as p, stagePoster, stageScreen } from "./stage-points";

type Point={x:number;y:number;z:number};
export function projectionBooth(g:Game) {
  const cam=g.camera;
  function aim(at:Point,toward:Point,degrees:number) {
    cam.position.set(at.x,at.y,at.z);
    cam.lookAt(toward.x,toward.y,toward.z);
    lens(g,degrees);
  }
  const fov=(v:number,h:number)=>2*Math.atan(Math.max(v,h/cam.aspect))*180/Math.PI;
  const audience=p(-1.07,1.31,.26),crowd=p(-.21,1.29,3.35);
  const centre=p(0,1.4,.29),pair=p(0,1.12,3.35);
  const reel=p(0,2.006,6.41),look=p(0,2.54,0),seats=p(0,2.77,3.15);
  const stand=p(5.3,1.43,4.65),buyers=p(4.95,1.29,2.18),kiosk=p(5.1,2.41,3.7);
  const step=p(2.42,2.8,14.05),arrive=p(0,1.5,5.01);
  const towards={...stageScreen},moving={...step};
  return {
    meet() {
      if (cam.aspect<1) aim(centre,pair,fov(.528,.27));
      else aim(audience,crowd,fov(.371,.66));
    },
    walk(x:number,z:number) {
      moving.x=step.x+(x-step.x)*.15;moving.z=step.z+(z-step.z)*.15;
      moving.y=step.y;
      aim(moving,arrive,fov(.48,.536));
    },
    focus() {aim(reel,look,fov(.406,.513));},
    watch(time:number,reduced:boolean) {
      // A quiet push, with the frame fully visible even in portrait.
      const u=Math.min(1,time/5);
      const t=reduced?1:u*u*(3-2*u);
      moving.x=reel.x+(seats.x-reel.x)*t;
      moving.y=reel.y+(seats.y-reel.y)*t;
      moving.z=reel.z+(seats.z-reel.z)*t;
      towards.y=look.y+(stageScreen.y-look.y)*t;
      const projected=1/(6.41+(3.15-6.41)*t);
      aim(moving,towards,fov((2.38-.5*t)*projected,2.98*projected));
    },
    tickets() {aim(stand,buyers,fov(.34,.31));},
    poster() {aim(kiosk,stagePoster,fov(.37,.22));},
  };
}
