import type { LivePose } from "../../life/people";
import type { DanceMove } from "./dancers";
import { danceRig } from "./dancers-rig";

export const separation = .51;
const ease = (t: number) => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
const foot = () => ({x:0,z:0,lift:0,yaw:0});

/** left/right are screen directions. Positive local X is the dancer's
 * left hand, which is the inside hand for the player on camera left. */
export function createStep(inside: 1|-1) {
  const base = inside*.46, feet = [foot(),foot()];
  const step = {
    inside, base, feet, separation, heading:base, hip:0, travel:0, dip:0, sway:0,
    side:0, forward:0, turn:0, spot:0, finish:0, bounce:0,
  };
  let rig: ReturnType<typeof danceRig> | undefined, hold = 0;
  const draw: LivePose = (body,parent,size,pose,row,at) => {
    rig ??= danceRig(body,parent,size,pose,row,at);
    return rig(step);
  };
  function update(dt: number, beat: number, move: DanceMove, phase: number, calm: boolean) {
    const posing = move==="pose";
    hold = posing ? Math.min(1,Math.max(hold+dt*1.8,phase*2)) : Math.max(0,hold-dt*3);
    const finish = step.finish = ease(hold);
    const effort = (1-finish)*(calm ? .28 : 1);
    // The teacher anticipates the hit, her student follows a fraction
    // later. Both arcs arrive home before the next call.
    const p = phase + (inside<0 ? .024 : -.018)*Math.sin(Math.PI*phase);
    const direction = move==="left" ? -1 : move==="right" ? 1 : 0;
    const forward = move==="forward", turn = move==="turn";
    const lead = forward ? -inside : direction;
    const out = ease(p/.27), back = ease((p-.59)/.31);
    const open = (out-back)*effort;
    // Shift off the moving foot first, then over its new mark. The arm
    // trails the change of weight and comes to rest after the foot.
    const weight = (ease((p-.125)/.26)-ease((p-.43)/.23))*effort;
    const wind = (ease(p/.1)-ease((p-.1)/.14)+ease((p-.51)/.16)-ease((p-.71)/.25))*effort;
    const reach = (ease((p-.105)/.29)-ease((p-.55)/.41))*effort;
    step.side = direction*reach;
    step.forward = forward ? reach : 0;
    step.turn = turn ? (ease(p/.27)-ease((p-.66)/.33))*effort : 0;
    const rhythm = calm ? 0 : Math.PI*(beat+(inside<0 ? .055 : -.045));
    step.bounce = calm ? 0 : Math.sin(rhythm*2-.32)*(1-finish);
    step.sway = calm ? 0 : Math.sin(rhythm-.7)*effort;
    step.hip = inside*.052*finish + .037*step.sway + lead*((forward ? .068 : .167)*weight-.052*wind);
    step.travel = forward ? .165*weight-.032*wind : .022*weight;
    step.dip = .009*(1-step.bounce)*(1-finish)+.009*weight;

    // Six sixth-turns plus the closing step. At any instant only one
    // shoe swings. Subtract the actor's yaw so the supporting sole stays
    // fixed in the world, including its toe direction.
    const count = turn && !calm ? 7*(p-.035)/.93 : 0;
    let spin = 0;
    for (let i=0; i<2; i++) {
      const shoe = feet[i], side = i ? -1 : 1;
      const start = side===inside ? 0 : 1;
      const k = Math.min(6-start,Math.max(start,start+2*Math.floor((count-start)/2)));
      const swing = ease(count-k);
      const a = Math.max(0,k-1), b = Math.min(6,k+1);
      shoe.yaw = -inside*(a+(b-a)*swing)*Math.PI/3;
      spin += shoe.yaw*.5;
      const swingHeight = Math.sin(Math.PI*swing);
      shoe.lift = side===lead ? .072*(Math.sin(Math.PI*out)+Math.sin(Math.PI*back))*effort : .061*swingHeight;
      if (turn) step.hip -= .044*side*swingHeight;
    }
    step.heading = base+spin;
    step.spot = turn && !calm ? .47*inside*Math.sin(spin*inside) : 0;
    for (let i=0; i<2; i++) {
      const shoe = feet[i], side = i ? -1 : 1;
      const angle = shoe.yaw-spin;
      const width = .132 + (side===lead ? (forward ? .033 : .256)*open : 0);
      shoe.x = side*width*Math.cos(angle);
      shoe.z = -side*width*Math.sin(angle) + (side===lead ? (forward ? .319 : .045)*open : 0);
      shoe.yaw = angle+side*.132;
    }
  }
  update(0,0,"rest",0,false);
  return {update,draw,get heading() { return step.heading; }};
}
