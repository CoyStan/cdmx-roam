import type { LivePose } from "../../life/people";
import { reachRig } from "./reach-rig";
import { spots, tarp } from "./site";

export type Mode = "hello"|"pull"|"lock"|"walk"|"choose"|"bye";
export const ease = (x:number) => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
const foot = () => ({lift:0,z:0});

export function puller(inside: 1|-1) {
  const state = {
    inside, x:0,z:0,heading:0,feet:[foot(),foot()], handX:0, handZ:0, handY:0,
    grip:0, click:0, wave:0, swing:0, beckon:0, lean:0, tilt:0, focus:0, laugh:0,
  };
  let pose:ReturnType<typeof reachRig>|undefined;
  const draw:LivePose = (body,parent,size,rotations,row,at) => {
    pose ??= reachRig(body,parent,size,rotations,row,at);
    return pose(state);
  };
  let last:Mode|undefined, elapsed=0, time=0, startGrip=0, startHeading=0;
  let greeting=0, gaze=0, expression=0;
  function update(dt:number, table:number, run:number, sway:number, level:number, mode:Mode, calm:boolean) {
    const walking=mode==="walk", final=table===spots.length-1, choosing=mode==="choose"||mode==="bye";
    if (mode!==last) {
      elapsed=0;
      startGrip=state.grip;
      startHeading=last===undefined ? 1.01*inside : state.heading;
      greeting=last===undefined && inside===-1 ? 1 : state.beckon;
      gaze=state.focus;
      expression=last===undefined ? .86 : state.laugh;
      last=mode;
    }
    elapsed+=dt; time+=dt;
    const t=Math.min(1,Math.max(0,run)), s=mode==="hello" ? 0 : mode==="lock" ? 1 : t;
    const age=calm ? 1 : elapsed;
    const begin=spots[table]-tarp.reach, end=spots[table]+tarp.reach;
    const next=final ? 14.44 : spots[table+1]-tarp.reach-.077;
    const length=walking ? next-end+.077 : 2*tarp.reach;
    const distance=length*s;
    const finish=choosing ? 1 : walking && final ? ease(s) : 0;
    state.x=-inside*(1.176+.104*finish);
    state.z=choosing ? 14.44 : (walking ? end : begin)+distance-.077;
    const facing=mode==="hello" ? 1.01 : mode==="bye" ? .76 : .135+.39*finish;
    const settle=ease(age/.32);
    state.heading=startHeading+(inside*facing-startHeading)*settle;
    if (walking) { level=tarp.height; sway=0; }
    state.handX=-inside*tarp.half+sway-state.x;
    state.handY=level;
    state.handZ=.077;
    state.grip=mode==="pull" ? startGrip+(1-startGrip)*ease(age/.255)
      : mode==="lock" ? 1-ease((age-.16)/.31) : walking&&!final ? ease((s-.79)/.21) : 0;
    state.click=mode==="lock" && !calm ? Math.sin(Math.PI*ease(age/.18)) : 0;
    const beat=calm ? 0 : Math.sin(9.4*time);
    state.wave=mode==="bye" ? ease(age/.31)*(inside===1 ? .65 : 1) : 0;
    state.beckon=mode==="hello" && inside===-1 ? 1 : greeting*(1-settle);
    state.swing=beat*(state.wave+state.beckon);
    const watching=mode==="pull" || mode==="lock" ? 1 : mode==="choose" ? .75 : 0;
    state.focus=gaze+(watching-gaze)*settle;
    state.laugh=expression+((mode==="hello" || mode==="bye" ? .86 : .29)-expression)*settle;

    // In world space the shoe stays on its last landing between steps.
    // Each interval closes both feet at the mark before the next gesture.
    const count=walking ? (final ? 2 : 3) : 9;
    // The opening and closing strides are half-steps. At double support
    // the hip passes halfway between the two contacts.
    const p=choosing ? .5 : count*s+.5;
    let swayStep=0;
    for (let i=0;i<2;i++) {
      const foot=state.feet[i], start=inside>0 ? i : 1-i;
      const k=Math.max(start,Math.min(count-((count-start)%2),start+2*Math.floor((p-start)/2)));
      const swing=ease(k===0 ? 2*p-1 : k===count ? (p-k)*2 : p-k);
      const a=Math.max(0,k-1), b=Math.min(count,k+1);
      foot.z=choosing ? 0 : (a+(b-a)*swing)*length/count-distance;
      foot.lift=.086*Math.sin(swing*Math.PI);
      swayStep+=(i ? 1 : -1)*foot.lift;
    }
    state.lean=.48*sway*state.grip+.276*swayStep;
    state.tilt=calm ? 0 : .006*Math.sin(3.21*time);
  }
  update(0,0,0,0,tarp.height,"hello",false);
  return {update,state,draw};
}
