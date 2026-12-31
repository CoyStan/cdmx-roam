import { reducedMotion } from "../../core/camera/boom";
import type { Car } from "../../drive/fleet";
import type { SelfPortrait } from "../../life/self-portrait";
import type { Desk } from "../azul/scene";
import { createMom } from "../visita/mom";
import { createStep, separation } from "./dancers-step";

export type DanceMove = "rest" | "left" | "right" | "forward" | "turn" | "pose";

// Centre of the level apron, in front of the central sun in the Foro.
const x = -190.22, z = 1684.13;

export function createDancers({g,host}: Desk) {
  const first = g.firstPerson, prior = g.selfPortrait, space = g.portraitSpace;
  const {fleet} = host, oldMask = fleet?.omitFromShot;
  const zone = {x,z,radiusSq:100};
  const student = createStep(1), teacher = createStep(-1);
  const mom = createMom(g,host.prepareProp);
  const player: SelfPortrait = {x:x-separation,z,heading:student.heading,time:0,wave:false,perform:student.draw};
  let dead = false;

  function mask(car: Car) {
    return (car.x-x)**2+(car.z-z)**2 < (9+car.kind.length/2)**2 || !!oldMask?.(car);
  }
  if (fleet) fleet.omitFromShot = mask;
  g.firstPerson = false;
  g.portraitSpace = zone;
  g.selfPortrait = player;
  host.clear();
  host.cancelGlide();
  g.releasePointer?.();

  // beat is the continuous music clock. Each cue owns its complete travel
  // out and back, even when the same step is called twice in succession.
  function update(dt: number, beat: number, move: DanceMove, phase: number, pupil=move, pupilPhase=phase) {
    if (dead) return;
    const calm = reducedMotion();
    student.update(dt,beat,pupil,pupilPhase,calm);
    teacher.update(dt,beat,move,phase,calm);
    player.heading = student.heading;
    player.time += dt;
    const mx = x+separation;
    mom.update(dt,mx,g.collider.floor(mx,z,.15,true),z,teacher.heading,
      move==="pose" ? "picture" : "pose",teacher.draw);
  }
  return {
    update,
    ready: () => !dead && mom.ready() && g.mode==="walk",
    dispose() {
      if (dead) return;
      dead = true;
      mom.dispose();
      if (fleet?.omitFromShot===mask) fleet.omitFromShot = oldMask;
      if (g.selfPortrait===player) g.selfPortrait = prior;
      if (g.portraitSpace===zone) g.portraitSpace = space;
      g.firstPerson = first;
    }
  };
}
