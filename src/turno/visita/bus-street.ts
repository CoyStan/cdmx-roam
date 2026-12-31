import { Group, Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import type { Car } from "../../drive/fleet";
import { play } from "../../v2/audio/nodes";
import { contactShadows } from "../../v2/scenes/shadows";
import { lens, type Desk } from "../azul/scene";
import { bags, createLuggage, type Bag } from "./bus-luggage";
import { createCoach } from "./coach";
import { createMom } from "./mom";

export type Shot="arrival"|"luggage"|"prints";
const X=1491.99,Z=-861.49,H=-.1605;
const c=Math.cos(H),s=Math.sin(H);
const worldX=(x:number,z:number)=>X+x*c+z*s;
const worldZ=(x:number,z:number)=>Z-x*s+z*c;
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
function ease(t:number) { const p=clamp(t); return p*p*(3-2*p); }

// Compressed air, then the latch hitting its stop. This is a short local
// effect on the street mix, so the player's existing mute and volume apply.
function airDoor(g:Game) {
  const bus=g.soundBus?.();
  if (!bus) return;
  const sample=bus.context.createBuffer(1,12480,16000), wave=sample.getChannelData(0);
  let noise=0,low=0,seed=821;
  for(let j=0;j<wave.length;j++) {
    seed=Math.imul(1664525,seed)+1013904223|0;
    const t=j/16000;
    noise+=.73*(seed/2147483648-noise);
    low+=.24*(noise-low);
    const tap=Math.max(0,t-.632);
    wave[j]=clamp(40*t)*Math.exp(-4.7*t)*(noise-low)+
      clamp(490*tap)*Math.exp(-37*tap)*(.55*Math.sin(tap*693)+low);
  }
  return play(bus.local,sample,.34);
}

export function busStreet({g,host}:Desk) {
  const {camera}=g, {fleet}=host;
  const origin=g.collider.floor(X,Z,.2,true);
  const floor=(x:number,z:number)=>g.collider.floor(worldX(x,z),worldZ(x,z),.2,true)-origin;
  const curb=floor(-2.92,4);
  const oldSpace=g.portraitSpace, oldFov=camera.fov, oldMask=fleet?.omitFromShot;
  const coach=createCoach(g), luggage=createLuggage(g), mom=createMom(g,host.prepareProp);
  const street=new Group(), shadows=contactShadows();
  street.position.set(X,origin,Z);
  street.rotation.y=H;
  street.name="Lafragua · Camiones Lucero";
  street.add(coach.root,shadows.mesh,...luggage.models);
  g.scene.add(street);
  const zone=g.portraitSpace={x:worldX(-1.25,4),z:worldZ(-1.25,4),radiusSq:96};
  const taxi=fleet?.kinds.taxi_rosa ? fleet.add("taxi_rosa","parked") : undefined;
  if (taxi) {
    taxi.x=1489.79; taxi.z=-849.69;
    taxi.y=g.collider.floor(taxi.x,taxi.z,.2,true);
    taxi.heading=H; taxi.tag="foto-roma"; taxi.ghost=true;
  }
  // Hide traffic only along the occupied curb and the line of sight.
  // Neither the player's car nor the road simulation is changed.
  function mask(car:Car) {
    if (car===taxi) return false;
    if (oldMask?.(car)) return true;
    const dx=car.x-X,dz=car.z-Z,pad=car.kind.length*.5;
    const x=c*dx-s*dz,z=s*dx+c*dz;
    return x>-4.3-pad && x<1.32+pad && z>-5.4-pad && z<14.8+pad;
  }
  if (fleet) fleet.omitFromShot=mask;
  for (let i=0;i<3;i++) {
    const x=-3.53+.628*i,z=[5.42,5.31,5.4][i];
    luggage.models[i].position.set(x,floor(x,z),z);
  }
  function shade() {
    shadows.begin();
    shadows.put(0,0,0,0,2.95,12.5);
    for (const z of [-3.162,2.465]) for (const x of [-1.014,1.014]) shadows.put(x,0,z,0,.68,.92);
    for (const bag of luggage.models) if (bag.visible) {
      const {x,y,z}=bag.position;
      shadows.put(x,y,z,bag.rotation.y,.73,.47);
    }
  }
  shade();
  street.updateMatrixWorld(true);
  const aim=new Vector3();
  const stop=reducedMotion()?undefined:airDoor(g);
  let previous:Shot|undefined, elapsed=0, pulse=0, tilt=-1;
  function update(dt:number,shot:Shot) {
    const calm=reducedMotion(), tight=innerHeight<=540 && camera.aspect>1;
    if (previous!==shot) {
      previous=shot;
      elapsed=0;
      luggage.models[1].visible=shot!=="prints";
      shade();
    }
    elapsed+=dt;
    pulse=Math.max(0,pulse-dt);
    for (let i=0;i<3;i++) {
      const bag=luggage.models[i];
      bag.rotation.z=calm || tilt!==i ? 0 : Math.sin(pulse*21)*.13*pulse/.38;
    }
    const t=calm || shot!=="arrival" ? 5 : elapsed;
    coach.update(dt,ease((t-.052)/.655));
    // Centres of the four visible treads. Transfer weight at the actual
    // nosings, then step across the 34 cm gutter onto the raised pavement.
    const down=clamp((t-.49)/1.055), walk=clamp((t-1.545)/1.59);
    const brake=clamp((walk-.78)/.22);
    const x=-.304-.83*down-1.786*(walk+.22*brake*brake*(1-brake));
    const z=3.85+.15*ease((-x-1.67)/1.25);
    const y=.996+.008*(1-walk)-.224*(ease((-x-.381)/.112)+ease((-x-.639)/.118)+ease((-x-.931)/.112))
      -(.324-curb)*ease((-x-1.19)/.372);
    const headroom=camera.aspect<1 && innerHeight<710 ? .085 : 0;
    let fov:number, half:number;
    if (shot==="arrival") {
      const u=ease((t-.89)/2.45), r=ease((t-.44)/1.23);
      camera.position.set(-3.95+.29*u,1.39+.24*u,6.24-.61*r+.29*u);
      aim.set(-1.19-1.811*u,1.551+.034*r-.192*u+headroom,3.973);
      fov=52-13*u;
      half=.302-.051*u;
    } else if (shot==="luggage") {
      // Dolly out for narrow phones instead of using a fisheye lens.
      const d=Math.max(2.16,1.124/(camera.aspect*.812));
      camera.position.set(-2.906,.43+d*.369,5.35+d);
      aim.set(-2.906,tight ? .369 : .448,5.35);
      fov=tight?50:36;
      half=1.091/d;
    } else {
      // A reverse shot along the pavement reveals the waiting pink taxi.
      camera.position.set(-3.154,curb+1.424,2.349);
      aim.set(-2.92+Math.min(.179,camera.aspect*.081),curb+1.397+headroom,4);
      fov=tight?40:36;
      half=.214;
    }
    const face=Math.atan2(camera.position.x-x,camera.position.z-z);
    const yaw=-Math.PI*.5+(face+Math.PI*.5)*ease((-x-1.773)/1.147);
    const gesture=shot==="prints" ? elapsed<1.41?"laugh":"pose" : shot==="luggage" ?
      pulse>0?"laugh":"listen" : t<.49?"idle":down<1?"steps":walk<1?"walk":"wave";
    mom.update(dt,worldX(x,z),origin+y,worldZ(x,z),H+yaw,gesture);
    camera.position.applyMatrix4(street.matrixWorld);
    camera.lookAt(aim.applyMatrix4(street.matrixWorld));
    lens(g,Math.max(fov,Math.min(79,360/Math.PI*Math.atan(half/camera.aspect))));
  }
  return {
    update,hit:luggage.hit,
    wrong(which:Bag) { tilt=bags.indexOf(which); pulse=.38; },
    dispose() {
      stop?.();
      if (fleet?.omitFromShot===mask) fleet.omitFromShot=oldMask;
      if (taxi) fleet?.remove(taxi);
      if (g.portraitSpace===zone) g.portraitSpace=oldSpace;
      mom.dispose(); luggage.dispose(); coach.dispose();
      street.removeFromParent();
      shadows.mesh.dispose(); shadows.mesh.geometry.dispose(); shadows.mesh.material.dispose();
      lens(g,oldFov);
    },
  };
}
