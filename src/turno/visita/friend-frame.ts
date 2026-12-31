import { Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { rememberBow } from "../mono/after";
import type { Game } from "../../core/types";
import type { Car } from "../../drive/fleet";
import { hostAtFonda } from "../cafe/vera";
import { lens, type Desk } from "../azul/scene";
import { FONDA, fromCart } from "../fonda-site";
import { createPetalo } from "../portfolio/balloon";
import { createPerformer } from "../portfolio/performer";
import { keepsakes } from "./friend-gifts";
import { createMom } from "./mom";
import type { PrintId } from "./save";

export function createFriendFrame({g,host}:Desk,id:PrintId) {
  const {camera}=g, {fleet}=host;
  const previous=fleet?.omitFromShot, priorSpace=g.portraitSpace, fov=camera.fov;
  const space:NonNullable<Game["portraitSpace"]>={
    vera:{x:927,z:1324.7,radiusSq:31},
    lola:{x:-54,z:43,radiusSq:55},
    tere:{x:2771,z:-801.5,radiusSq:65},
  }[id];
  g.portraitSpace=space;
  const mom=createMom(g,host.prepareProp);
  const vera=id==="vera" ? hostAtFonda(g) : undefined;
  const guest=id==="vera" ? undefined : createPerformer(g,id);
  const petal=id==="lola" ? createPetalo(g,host.prepareProp) : undefined;
  const gifts=keepsakes(g,host,id);
  const eye=new Vector3(), focus=new Vector3(), balloon=new Vector3();
  const counter=fromCart(.135,.39), opposite=fromCart(.18,3.94);
  const visitor=fromCart(.86,1.29);
  const cx=-54.02,cz=47.81,f=-1/Math.hypot(cx,cz),dx=cx*f,dz=cz*f;
  let time=0,reach=0,smile=0;

  // The former portrait marks leave a clear line to the balloon, the
  // Ángel and the taxi. Keep nearby traffic running outside the shot.
  const taxi=id==="tere" && fleet?.kinds.taxi_rosa ? fleet.add("taxi_rosa","parked") : null;
  if (taxi) {
    taxi.x=2772.73; taxi.z=-804.98; taxi.heading=1.414;
    taxi.y=g.collider.floor(taxi.x,taxi.z,.1); taxi.tag="foto-roma"; taxi.ghost=true;
  }
  const untie=taxi ? rememberBow(g,taxi) : undefined;
  const radius=Math.sqrt(space.radiusSq);
  function omit(car:Car) {
    return car!==taxi && ((car.x-space.x)**2+(car.z-space.z)**2 < (radius+car.kind.length*.5)**2 || !!previous?.(car));
  }
  if (fleet) fleet.omitFromShot=omit;
  host.cancelGlide(); host.clear(); g.releasePointer?.();

  function update(dt:number,receiving:boolean,happy:boolean) {
    const calm=reducedMotion(),blend=calm ? 1 : 1-Math.exp(-dt*7);
    time+=dt;
    reach+=((receiving ? 1 : 0)-reach)*blend;
    smile+=((happy ? 1 : 0)-smile)*blend;
    const t=calm ? 0 : time, narrow=camera.aspect<.93;
    let x:number,z:number,vertical:number,horizontal:number;
    if (id==="vera") {
      const floor=g.collider.floor(FONDA.x,FONDA.z,.3);
      eye.set(opposite.x,floor+1.44,opposite.z);
      focus.set(counter.x,floor+(narrow ? 1.12 : 1.31),counter.z);
      space.steam=calm ? .8 : .67+.29*Math.sin(t*1.36);
      space.wave=calm ? 0 : smile;
      vera?.update(floor,t,reach);
      x=visitor.x; z=visitor.z;
      vertical=32; horizontal=.42;
    } else if (id==="lola") {
      const a=cx+dx*4.25+dz*.92,b=cz+dz*4.25-dx*.92;
      const floor=g.collider.floor(a,b,.3), breeze=.45+.22*Math.sin(t*1.61);
      eye.set(cx-dx*(narrow ? .95 : 0),1.36,cz-dz*(narrow ? .95 : 0));
      focus.set(cx+dx*4.15,floor+(narrow ? 1.21 : 1.49),cz+dz*4.15);
      guest!.update(a,floor,b,Math.atan2(eye.x-a,eye.z-b)+.32,t,breeze);
      balloon.set(cx+dx*3.97-dz*.025,floor+2.17+breeze*.27+smile*.17,cz+dz*3.97+dx*.025);
      petal!.update(guest!.hand,balloon,eye,t);
      x=cx+dx*4.05-dz*.90; z=cz+dz*4.05+dx*.90;
      vertical=42; horizontal=.32;
    } else {
      const a=2770.45,b=-801.85,floor=g.collider.floor(a,b,.3);
      eye.set(2771.36,1.52,-796.49);
      focus.set(2771.26,floor+(narrow ? 1.11 : 1.35),-801.85);
      guest!.update(a,floor,b,Math.atan2(eye.x-a,eye.z-b)+.29,t,smile);
      x=2772.04; z=-801.54;
      vertical=26; horizontal=.26;
    }
    // Ease in for the handoff. Keep the two faces above the work area,
    // including on narrow phones with the actions stacked at the bottom.
    camera.position.copy(eye);
    camera.lookAt(focus);
    lens(g,Math.min(91,Math.max(vertical-reach*1.8,360/Math.PI*Math.atan(horizontal/camera.aspect))));
    const front=Math.atan2(eye.x-x,eye.z-z);
    mom.update(dt,x,g.collider.floor(x,z,.3),z,front-.45+.27*reach,
      receiving ? "offer" : happy ? "laugh" : time<1.65 ? "wave" : "listen");
    gifts.update(mom.hand,front,mom.ready());
  }
  return {
    hold:gifts.hold,update,
    dispose() {
      if (fleet?.omitFromShot===omit) fleet.omitFromShot=previous;
      untie?.();
      if (taxi) fleet?.remove(taxi);
      if (g.portraitSpace===space) g.portraitSpace=priorSpace;
      vera?.dispose(); guest?.dispose(); petal?.dispose(); gifts.dispose(); mom.dispose();
      camera.fov=fov; camera.updateProjectionMatrix();
      host.clear(); host.cancelGlide();
    },
  };
}
