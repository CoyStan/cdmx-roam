import type { Car, PaintTone } from "../../drive/fleet";
import type { SelfPortrait } from "../../life/self-portrait";
import { sprint } from "../../v2/missions/rides";
import { lens, type Desk } from "../azul/scene";
import { finishLuz } from "./cast-luz";

const end = sprint.stops[sprint.stops.length-1];
export const finishMark = {x:end.x,z:end.z,heading:Math.atan2(end.x,end.z)};
const {x,z,heading} = finishMark, c = Math.cos(heading), s = Math.sin(heading);

/** Right in the photograph, then forward toward the photographer. */
export function atFinish(right: number, forward: number) {
  return {x:x+c*right+s*forward,z:z-s*right+c*forward};
}

function cars({g,host}: Desk) {
  const {fleet} = host, previous = fleet?.omitFromShot;
  function park(id: string, side: number, paint: PaintTone) {
    if (!fleet?.kinds[id]) return;
    const car = fleet.add(id,"parked",paint);
    if (!car) return;
    const mark = atFinish(side*1.69,-2.79);
    car.x = mark.x;
    car.z = mark.z;
    car.y = g.collider.floor(car.x,car.z,.15);
    car.heading = heading-.32*side;
    car.tag = "foto-roma";
    car.ghost = true;
    return car;
  }
  // Luz's original orange paint from Orizaba. The other car is the
  // green and ivory Vocho Clásico the player drives out of the Zócalo.
  const luz = park("vocho",1,["#ff7016",.27]);
  const player = park("vocho_clasico",-1,["#399657",.18]);
  function omit(car: Car) {
    if (car===luz || car===player) return false;
    const dx = car.x-x, dz = car.z-z;
    // Keep the reverse angle behind the photographer available.
    return (dx*s+dz*c<9 && dx*dx+dz*dz<(12+car.kind.length/2)**2) || !!previous?.(car);
  }
  if (fleet) fleet.omitFromShot = omit;
  return () => {
    if (fleet?.omitFromShot===omit) fleet.omitFromShot = previous;
    if (luz) fleet?.remove(luz);
    if (player) fleet?.remove(player);
  };
}

/** Frame the column between the drivers. No change to player position,
 * time of day or the vehicle parked at the arrival point. */
export function createFinishCast(ctx: Desk) {
  const {g,host} = ctx, {camera} = g;
  const fov = camera.fov, first = g.firstPerson, prior = g.selfPortrait, space = g.portraitSpace;
  const player: SelfPortrait = {...atFinish(-.36,0),heading:heading+.134,time:0,wave:false};
  const spot = atFinish(.39,0), eye = atFinish(0,2.55);
  const zone = {x,z,radiusSq:110};
  const clearCars = cars(ctx), luz = finishLuz(ctx);
  let dead = false, age = 0;
  g.firstPerson = false;
  g.selfPortrait = player;
  g.portraitSpace = zone;
  host.clear();
  host.cancelGlide();
  g.releasePointer?.();

  function update(dt: number, joy: number) {
    if (dead) return;
    const cue = Math.min(1,Math.max(0,joy));
    age += dt;
    player.time = age;
    player.wave = cue>.055;
    const floor = g.collider.floor(spot.x,spot.z,.15,true);
    luz.update(dt,cue,spot.x,floor,spot.z,heading-.149);
    // The camera sits just below eye level. Preserve both raised hands
    // on a phone while keeping the skyline clear for Nico's mirror.
    camera.position.set(eye.x,floor+1.235,eye.z);
    camera.lookAt(x,floor+1.515,z);
    lens(g,Math.min(102,Math.max(43,360/Math.PI*Math.atan(.468/camera.aspect))));
  }

  return {
    update,
    ready: () => !dead && luz.ready() && age>0 && g.mode==="walk",
    dispose() {
      if (dead) return;
      dead = true;
      clearCars();
      luz.dispose();
      if (g.selfPortrait===player) g.selfPortrait = prior;
      if (g.portraitSpace===zone) g.portraitSpace = space;
      g.firstPerson = first;
      lens(g,fov);
      host.clear();
      host.cancelGlide();
    },
  };
}
