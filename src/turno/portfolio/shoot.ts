import { Vector3 } from "three";
import type { Game } from "../../core/types";
import type { Car } from "../../drive/fleet";
import { reducedMotion } from "../../core/camera/boom";
import { clamp } from "../../drive/body";
import { fromCart } from "../fonda-site";
import { exhibit, type PrintId } from "./book";
import type { JobId, Pick } from "./copy";
import type { PortfolioHost } from "./bridge";
import { createPetalo } from "./balloon";
import { createPerformer } from "./performer";
import { rememberBow } from "../mono/after";
import { makeRibbon } from "../mono/ribbon";

const lerp = (a:number,b:number,t:number) => a+(b-a)*t;
const cycle = (time: number, length: number) => .5 - .5*Math.cos(2*Math.PI*time/length);
const ease = (t: number) => { const x=clamp(t,0,1); return x*x*(3-2*x); };
const cart = fromCart(-.13,-.21), pot = fromCart(-.348,.402);
const greeting = fromCart(-.29,-.21), palm = fromCart(-.57,.007);
const halfAngle = Math.PI/360;

export function createShoot(g: Game, host: PortfolioHost, id: JobId, lead: PrintId) {
  const { camera } = g, { fleet } = host;
  const first = g.firstPerson, oldFov = camera.fov;
  const target = new Vector3(), eye = new Vector3(), balloon = new Vector3();
  const performer = id === "lola" || id === "tere" ? createPerformer(g,id) : undefined;
  const petalo = id === "lola" ? createPetalo(g,host.prepareProp) : undefined;
  const bow = petalo && makeRibbon("coral",true);
  if (bow) {
    bow.root.scale.setScalar(.375);
    bow.root.visible=false;
    g.scene.add(bow.root);
  }
  const calm = reducedMotion();
  let shotAge = 0, pan = 0, tilt = 0, zoom = 0, framing = 0;
  let taxi: Car | undefined;
  const previous = fleet?.omitFromShot, previousSpace = g.portraitSpace;
  const projected = new Vector3(), focus = {x:.5,y:.5};
  let factor=1, framed=true, timed=false;
  const centre: NonNullable<Game["portraitSpace"]> = {
    vera: { x:927,z:1324.7,radiusSq:31 },
    lola: { x:-48.6,z:42.73,radiusSq:64 },
    tere: { x:2771,z:-801.5,radiusSq:65 },
    studio: { x:889,z:1218,radiusSq:44 },
  }[id];
  g.portraitSpace = centre;
  if (id === "studio") {
    exhibit(lead);
    g.selfPortrait = {x:890.18,z:1217.22,heading:.38,time:0,wave:true};
  }
  if (id === "tere" && fleet?.kinds.taxi_rosa) {
    const car = fleet.add("taxi_rosa","parked");
    if (car) {
      taxi = car;
      car.x = 2772.73; car.z = -804.98; car.y = g.collider.floor(car.x,car.z,.1);
      car.heading = 1.414; car.tag = "foto-roma"; car.ghost = true;
    }
  }
  const untie=taxi && rememberBow(g,taxi);
  // A close cut may cross a lane. Mask only the vehicles that could pass
  // through the lens. Keep the rest of the crossing live in the background.
  function betweenLensAndSubject(car: Car) {
    if (car === taxi) return false;
    const radius = Math.sqrt(centre.radiusSq)+car.kind.length/2;
    return (car.x-centre.x)**2+(car.z-centre.z)**2 < radius*radius || !!previous?.(car);
  }
  if (fleet) fleet.omitFromShot = betweenLensAndSubject;
  host.cancelGlide();
  host.clear();
  g.releasePointer?.();

  function lens(degrees: number, horizontal: number) {
    const aspect = camera.aspect;
    // Compose within the printed 4:5 area even on a very tall phone.
    // Zoom changes the focal length, not a fixed number of degrees.
    const halfWidth = Math.max(horizontal,Math.tan(degrees*halfAngle)*Math.max(.8,aspect));
    const base = clamp(Math.atan(halfWidth/aspect)/halfAngle,18,100);
    const fov = zoom ? clamp(Math.atan(Math.tan(base*halfAngle)*2**(-zoom/14))/halfAngle,14,112) : base;
    factor = zoom ? Math.tan(base*halfAngle)/Math.tan(fov*halfAngle) : 1;
    const ax = target.x-eye.x, az = target.z-eye.z;
    target.x -= az*pan;
    target.z += ax*pan;
    target.y += Math.hypot(ax,az)*tilt;
    camera.position.copy(eye);
    camera.lookAt(target);
    if (Math.abs(camera.fov - fov)>.002) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  // Only the bonus depends on the subject landing in the photograph.
  // The focus mark uses the full canvas, the test uses the actual print.
  function include(x:number,y:number,z:number,margin:number,primary=false) {
    const p = projected.set(x,y,z).project(camera);
    if (primary) {
      focus.x = clamp((1+p.x)*.5,0,1);
      focus.y = clamp((1-p.y)*.5,0,1);
    }
    const limit=1-2*margin;
    if (p.z < -1 || p.z > 1 || Math.abs(p.x)>limit ||
        Math.abs(p.y)>limit*Math.min(1,camera.aspect/.8)) framed=false;
  }

  function update(dt: number, pick: Pick, cue: number, timer=0) {
    shotAge += dt;
    const time = calm ? 0 : shotAge;
    framing = shotAge === dt || calm ? pick : lerp(framing,pick,1-Math.exp(-dt*8));
    framed = true;
    let quality = 1;
    if (id === "vera") {
      // He goes back to the cazuela, waits for the steam to clear, then waves.
      const puff = calm ? 1-pick : cycle(time,4.9);
      const hello = ease(1-puff);
      const a = fromCart(lerp(-1.08,.49,framing),lerp(2.12,2.51,framing));
      const floor = g.collider.floor(cart.x,cart.z,.3);
      eye.set(a.x,floor+lerp(1.59,1.49,framing),a.z);
      target.set(lerp(pot.x,greeting.x,framing),floor+lerp(1.29,1.42,framing),lerp(pot.z,greeting.z,framing));
      centre.steam = puff;
      centre.wave = hello;
      lens(lerp(33,29,framing),lerp(.31,.305,framing));
      if (pick) {
        include(cart.x,floor+1.6,cart.z,.12,true);
        // Centre of the waving hand's arc, leaving room for both beats.
        include(palm.x,floor+1.59,palm.z,.045);
      } else {
        include(pot.x,floor+1.27,pot.z,.07,true);
        include(pot.x,floor+1.12,pot.z,.045);
      }
      quality = pick ? hello : puff;
    } else if (id === "lola" && performer && petalo) {
      // From this low angle a gust puts the gills beside the gold wings.
      // From the other mark she reels him in and leans into the photograph.
      const cx = -54.02, cz = 47.81, f = 1/Math.hypot(cx,cz), dx = -cx*f, dz = -cz*f;
      const x = cx+dx*4.25+dz*.92, z = cz+dz*4.25-dx*.92;
      const floor = g.collider.floor(x,z,.3);
      // Turn off the axis of the balloon stand for the close portrait.
      const ux=dx*.95534-dz*.29552, uz=dz*.95534+dx*.29552;
      const tx=x-uz*.285, tz=z+ux*.285;
      const breeze = calm ? 1-pick : cycle(time,5.3);
      const gust=ease((breeze-.245)/.64), cheek=framing*(1-gust);
      eye.set(lerp(cx,tx-ux*3.1,framing),lerp(1.08,1.65,framing),lerp(cz,tz-uz*3.1,framing));
      performer.update(x,floor,z,Math.atan2(eye.x-x,eye.z-z),time,breeze,cheek);
      // Reel him in just before the cue. The nearest gill rests against
      // the moving cheek throughout the whole shutter window.
      const face=performer.face, gap=1.03-.46*breeze, side=.467+.105*gust;
      balloon.set(lerp(cx+dx*4.02-dz*gap,face.x-ux*.10-uz*side,framing),
        lerp(floor+2.43+.95*breeze,face.y+.012+.236*gust,framing),
        lerp(cz+dz*4.02+dx*gap,face.z-uz*.10+ux*side,framing));
      petalo.update(performer.hand,balloon,eye,time,cheek);
      if (bow) {
        bow.root.visible=true;
        bow.root.rotation.y=petalo.valve(bow.root.position);
        bow.pose(1,1,1,time,calm);
      }
      target.set(lerp(cx+dx*4.15-dz*.06,tx,framing),lerp(2.7,floor+1.39,framing),
        lerp(cz+dz*4.15+dx*.06,tz,framing));
      lens(lerp(40,24,framing),lerp(.315,.222,framing));
      if (pick) {
        include(face.x,face.y,face.z,.085,true);
      } else include(0,42,0,.045);
      include(balloon.x,balloon.y,balloon.z,.11,!pick);
      quality = pick ? 1-breeze : breeze;
    } else if (id === "tere" && performer) {
      // On Avenida Juárez, with the dome of Bellas Artes behind the taxi.
      const x = 2770.45, z = -801.85, floor = g.collider.floor(x,z,.3);
      const laughing = cue<0 ? 0 : calm ? 1 : ease((cue-.13)/.78)*ease((3.04-cue)/.85);
      const chin = calm ? 1 : cycle(time+.1,4.8);
      eye.set(lerp(2771.18,2770.78,framing),1.44,lerp(-798.03,-799.38,framing));
      target.set(lerp(2771.21,2770.62,framing),lerp(1.32,1.47,framing),z);
      performer.update(x,floor,z,Math.atan2(eye.x-x,eye.z-z),time,pick ? laughing : 0,pick ? -1 : chin);
      lens(lerp(42,26,framing),lerp(.412,.257,framing));
      const face=performer.face;
      include(face.x,face.y,face.z,.11,true);
      if (!pick && taxi) include(taxi.x,taxi.y+1.04,taxi.z,.055);
      quality = pick ? laughing : chin;
    } else if (id === "studio") {
      const mark = g.selfPortrait!;
      eye.set(890.77,1.64,1221.55);
      mark.time = shotAge;
      mark.wave = !pick;
      // The shutter's dt=0 frame holds the last beat of the timed wave.
      mark.countdown = timer>0 || (dt===0 && mark.countdown!==undefined) ? timer : undefined;
      mark.heading = Math.atan2(eye.x-mark.x,eye.z-mark.z);
      target.set(889.39,1.29,1216.58);
      lens(35,.338);
      include(mark.x,g.collider.floor(mark.x,mark.z,.15)+1.63,mark.z,.08,true);
    }
    timed=quality>=.78;
    return framed ? quality : 0;
  }
  return {
    update,
    feedback(): "frame"|"wait"|"ready" { return !framed ? "frame" : timed ? "ready" : "wait"; },
    focus: () => focus,
    factor: () => factor,
    move(dx: number, dy: number) {
      pan = clamp(pan + dx,-.16,.16);
      tilt = clamp(tilt + dy,-.14,.14);
    },
    zoom(by:number) { zoom = clamp(zoom+by,-8,8); },
    centre() { pan = tilt = zoom = 0; },
    dispose() {
      if (fleet?.omitFromShot === betweenLensAndSubject) fleet.omitFromShot = previous;
      untie?.();
      if (taxi) fleet?.remove(taxi);
      bow?.root.removeFromParent(); bow?.dispose();
      performer?.dispose(); petalo?.dispose();
      if (id === "studio") exhibit();
      if (g.portraitSpace===centre) g.portraitSpace=previousSpace;
      if (id === "studio") g.selfPortrait=undefined;
      g.firstPerson = first;
      camera.fov = oldFov; camera.updateProjectionMatrix();
      host.clear(); host.cancelGlide();
    },
  };
}
