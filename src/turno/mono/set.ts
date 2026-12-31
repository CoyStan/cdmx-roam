import { Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Car } from "../../drive/fleet";
import type { Desk } from "../azul/scene";
import { createPerformer } from "../portfolio/performer";
import { createPetalo } from "../portfolio/balloon";
import { monoBay, monoCabs } from "./info";
import { adorn, atWindow } from "./prop";
import { makeRibbon } from "./ribbon";
import type { Knot } from "./save";

export type Beat = "lola"|"cabs"|"tere"|"choice"|"tie"|"done";
type Rig=ReturnType<typeof adorn>;

/** Two real taxi bodies and a pair of fabric clues. Only cars between
 * the lens and the cab are hidden. The buses behind the island keep going. */
export function streetSet(ctx:Desk,angel:boolean,correct:number) {
  const {g,host}=ctx,{fleet}=host,{camera}=g;
  if (!fleet?.kinds.taxi_rosa) throw Error("Taxi missing");
  const cars:Car[]=[], knots:Rig[]=[];
  const old=fleet.omitFromShot,first=g.firstPerson,previous=g.portraitSpace;
  const centre=angel?{x:-57,z:43,radiusSq:9**2}:{x:2771,z:-801.5,radiusSq:8**2};
  const hide=(car:Car)=>{
    if (cars.includes(car)) return false;
    const r=(angel?9:8)+.5*car.kind.length;
    return (car.x-centre.x)**2+(car.z-centre.z)**2<r*r || !!old?.(car);
  };
  let actor:ReturnType<typeof createPerformer>|undefined;
  let petalo:ReturnType<typeof createPetalo>|undefined;
  let sample:ReturnType<typeof makeRibbon>|undefined;
  let dead=false;
  function clearLola() {
    sample?.root.removeFromParent();
    sample?.dispose();sample=undefined;
    petalo?.dispose();petalo=undefined;
    actor?.dispose();actor=undefined;
  }
  function dispose() {
    if (dead) return;
    dead=true;
    clearLola();
    for(const mark of knots) mark.dispose();
    for(const car of cars) fleet!.remove(car);
    if (fleet!.omitFromShot===hide) fleet!.omitFromShot=old;
    g.firstPerson=first;
    if(g.portraitSpace===centre) g.portraitSpace=previous;
  }
  try {
    for(const spot of angel?monoCabs:[monoBay]) {
      const car=fleet.add("taxi_rosa","parked");
      if(!car) throw Error("Taxi parking unavailable");
      cars.push(car);
      Object.assign(car,spot,{y:g.collider.floor(spot.x,spot.z,.1),tag:"foto-roma",ghost:true});
      if (angel) knots.push(adorn(g,car,"mirror",cars.length-1===correct?"coral":"azul"));
    }
    if (!angel) {
      knots.push(adorn(g,cars[0],"mirror"),adorn(g,cars[0],"print"));
      knots[1].root.visible=false;
    }
    fleet.omitFromShot=hide;
    g.firstPerson=false;
    g.portraitSpace=centre;
    actor=createPerformer(g,angel?"lola":"tere");
    if(angel) {
      petalo=createPetalo(g,host.prepareProp);
      sample=makeRibbon("coral");
      sample.root.scale.setScalar(.375);
      g.scene.add(sample.root);
    }
    host.clear();host.cancelGlide();g.releasePointer?.();
  } catch(error) {dispose();throw error;}
  const eye=new Vector3(),aim=new Vector3(),ball=new Vector3(),subject=new Vector3();
  const v0=new Vector3(),p0=new Vector3(),v1=new Vector3(),p1=new Vector3();
  let degrees=49,initial=true,previousShot="",f0=49,age=0;
  let left=0,right=0,pull=0;
  function frame(v:number,h:number) {
    degrees=Math.max(v,Math.min(87,Math.atan(h/camera.aspect)*360/Math.PI));
  }
  function welcome(time:number,calm:boolean) {
    const x=-51.49,z=44.32,floor=g.collider.floor(x,z,.3);
    eye.set(-54.36,1.71,47.73);
    const phase=calm ? .5 : .5+.5*Math.sin(time*1.44);
    actor!.update(x,floor,z,Math.atan2(eye.x-x,eye.z-z),time,phase);
    ball.set(x+1.02,floor+2.31+.10*phase,z+.16);
    petalo!.update(actor!.hand,ball,eye,time);
    sample!.root.rotation.y=petalo!.valve(sample!.root.position);
    sample!.pose(1,1,1,time,calm);
    aim.set(x+.42,floor+1.75,z+.13);
    frame(34,.274);
  }
  function greet(time:number,closing:boolean,calm:boolean) {
    const x=2770.45,z=-801.85,floor=g.collider.floor(x,z,.3);
    eye.set(2771.36,1.54,-796.49);
    const chuckle=calm ? .32 : Math.min(1,Math.max(0,.5-.7*Math.cos(time*2.2)));
    actor!.update(x,floor,z,Math.atan2(eye.x-x,eye.z-z),time,chuckle);
    aim.set(2771.56,closing?1.43:1.7,z);
    frame(closing?37:48,.44);
  }
  function focus(beat:Beat,selected:number,choice:Knot) {
    if (angel) {
      const car=cars[selected],side=selected?-1:1;
      atWindow(car,eye,.615-side*.88,1.36,2.49);
      atWindow(car,aim,.615+side*.06,1.04,.992);
      frame(31,.29);
    } else {
      const print=choice==="print";
      const rig=knots[Number(print)],tying=beat==="tie";
      knots[0].root.visible=!print;knots[1].root.visible=print;
      // The lens stays outside the body. It approaches the eyelet for
      // the knot, then pulls back to include Lola’s whole photograph.
      const arm=tying ? (print ? .37 : .84) : (print ? .60 : 1.26);
      rig.root.updateMatrixWorld(true);
      if (tying) {
        rig.ribbon.root.getWorldPosition(subject);
        subject.y-=rig.width*.212;
      } else {
        subject.copy(rig.root.position);
        if (!print) subject.y-=.072;
      }
      const h=cars[0].heading;
      aim.copy(subject);
      eye.set(subject.x-arm*Math.cos(h),subject.y+.04*arm,subject.z+arm*Math.sin(h));
      frame(tying?(print?32:37):34,tying ? (print ? .233 : .297) : print ? .34 : .29);
    }
  }
  function update(dt:number,time:number,beat:Beat,selected:number,choice:Knot,l:number,r:number,tight:number) {
    const calm=reducedMotion(),cut=beat==="lola"||beat==="tere"||beat==="done";
    const key=beat==="cabs"?beat+selected:beat==="choice"?beat+choice:beat;
    if (key!==previousShot) {
      if (beat==="cabs" && actor) clearLola();
      previousShot=key;
      // Cut between the two taxis as the lens would otherwise travel
      // through the passenger doors. Dolly only for the close hand work.
      initial=beat!=="tie";
      p0.copy(camera.position);v0.copy(aim);f0=camera.fov;age=0;
    }
    age+=dt;
    if (beat==="lola") welcome(time,calm);
    else if (cut) greet(time,beat==="done",calm);
    else focus(beat,selected,choice);
    if (!angel) {
      knots[0].root.visible=choice==="mirror" && beat!=="tere";
      knots[1].root.visible=choice==="print" && beat!=="tere";
    }
    const speed=calm?1:1-Math.exp(-16*dt);
    left+=(l-left)*speed;right+=(r-right)*speed;pull+=(tight-pull)*speed;
    for (const mark of knots) if (mark.root.visible)
      mark.ribbon.pose(beat==="tie"?left:1,beat==="tie"?right:1,beat==="tie"?pull:1,time,calm);
    const a=calm||initial ? 1 : Math.min(1,age/.39);
    const ease=a*a*(3-2*a);
    camera.position.copy(p1.lerpVectors(p0,eye,ease));
    camera.lookAt(v1.lerpVectors(v0,aim,ease));
    const f=f0+(degrees-f0)*ease;
    if(Math.abs(f-camera.fov)>.003) {camera.fov=f;camera.updateProjectionMatrix();}
    camera.updateMatrixWorld();
  }
  return {update,dispose};
}
