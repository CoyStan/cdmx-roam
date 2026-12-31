import { Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Car } from "../../drive/fleet";
import type { SelfPortrait } from "../../life/self-portrait";
import { lens, type Desk } from "../azul/scene";
import { FONDA, fromCart } from "../fonda-site";
import { createMom } from "./mom";
import type { Pose, PrintId } from "./save";

function location(id: PrintId) {
  if (id==="vera") return { ...fromCart(-.92,1.58), heading:FONDA.heading, height:1.52, fov:32 };
  if (id==="tere") return { x:2770.12, z:-801.85, heading:.105, height:1.41, fov:34 };
  // Shoot up Reforma toward the Ángel, just off the axis of the column.
  const x = -54.02, z = 47.81, heading = Math.atan2(x,z);
  return { x:x-4.25*Math.sin(heading)-.59*Math.cos(heading),
    z:z-4.25*Math.cos(heading)+.59*Math.sin(heading), heading, height:.88, fov:41 };
}

/** The family stays on the street. These marks only affect the portrait
 * rig, leaving the player's own position, outfit and walk cycle intact. */
export function familyCamera(ctx: Desk, id: PrintId) {
  const {g,host} = ctx, {camera} = g, {fleet} = host;
  const previous = fleet?.omitFromShot, first = g.firstPerson, fov = camera.fov;
  const space = g.portraitSpace, portrait = g.selfPortrait;
  const mom = createMom(g,host.prepareProp);
  const { x,z,heading,height,fov:degrees } = location(id);
  const c = Math.cos(heading), s = Math.sin(heading);
  const mark: SelfPortrait = {x,z,heading,wave:false,time:0};
  const zone = g.portraitSpace = { x,z,radiusSq:64,steam:0,wave:0 };
  const wrist = new Vector3();
  let taxi: Car | undefined;
  if (id==="tere" && fleet?.kinds.taxi_rosa) {
    const cab = fleet.add("taxi_rosa","parked");
    if (cab) {
      taxi = cab;
      cab.x = 2772.73;
      cab.z = -804.98;
      cab.y = g.collider.floor(cab.x,cab.z,.1);
      cab.heading = 1.414;
      cab.ghost = true;
      cab.tag = "foto-roma";
    }
  }
  function mask(car: Car) {
    if (car===taxi) return false;
    return (car.x-x)**2+(car.z-z)**2 < (8+car.kind.length/2)**2 || !!previous?.(car);
  }
  if (fleet) fleet.omitFromShot = mask;
  g.firstPerson = false;
  g.selfPortrait = mark;
  let last: Pose | undefined, age = 0;
  function update(dt: number, pose: Pose, timer: number) {
    const wave = pose==="wave", calm = reducedMotion();
    if (pose!==last) { age = 0; last = pose; }
    age += dt;
    // Separate the marks for the second setup so both right hands can
    // come up without covering the other person's face.
    const playerX = wave ? -.26 : -.235, momX = wave ? .50 : .175, forward = wave ? 0 : .18;
    mark.x = x+playerX*c;
    mark.z = z-playerX*s;
    mark.wave = wave;
    mark.time = age;
    const mx = x+momX*c+forward*s, mz = z-momX*s+forward*c;
    const floor = g.collider.floor(mark.x,mark.z,.15,true);
    const my = g.collider.floor(mx,mz,.15,true);
    mark.hug = wave ? undefined : wrist.set(momX-playerX+.21,1.35+my-floor,forward-.018);
    const greeting = timer>=0 ? timer>=2.16 : age<1.78;
    mom.update(dt,mx,my,mz,heading-(wave ? .26 : .14),
      wave && greeting ? "wave" : timer>=1.92 ? "picture" : "pose");
    if (id==="vera") {
      zone.steam = calm ? .65 : .58+.23*Math.sin(age*1.7);
      zone.wave = wave && greeting ? 1 : 0;
    }
    // A tall phone needs more lateral room for the hands. Limit lens
    // distortion by moving back along the same axis past a 76° field.
    const half = wave ? 1.08 : .672;
    const distance = Math.max(2.40,half/(camera.aspect*Math.tan(38*Math.PI/180)));
    const y = (floor+my)/2, aim = id==="lola" ? 1.41 : 1.36;
    const eye = aim+(height-aim)*distance/2.4;
    camera.position.set(x+distance*s,y+eye,z+distance*c);
    camera.lookAt(x,y+aim,z);
    lens(g,Math.max(degrees,360/Math.PI*Math.atan(half/(camera.aspect*distance))));
  }
  return {
    ready: mom.ready, update,
    dispose() {
      if (fleet?.omitFromShot===mask) fleet.omitFromShot = previous;
      if (taxi) fleet?.remove(taxi);
      mom.dispose();
      if (g.selfPortrait===mark) g.selfPortrait = portrait;
      if (g.portraitSpace===zone) g.portraitSpace = space;
      g.firstPerson = first;
      lens(g,fov);
    },
  };
}
