import { Matrix4, Quaternion, Vector3, type Mesh } from "three";
import { JOINT, JOINTS, solve, type Body, type playerLegs } from "./people";

export type MarkRun={x:number;z:number;heading:number;speed:number};
declare module "../core/types" {
  interface Game {
    /** Authored path in world metres. The caller advances the mark. */
    markRun?:MarkRun;
    /** Reused chest frame in world metres, +Z out. Returning true removes
     * the normal silver camera while the caller supplies its own. */
    markChest?:(matrix:Matrix4)=>boolean|void;
  }
}

/** Only constructed for a scripted run. Keep changes local to the skinned
 * figure so neither the physical player nor the scene camera has to follow. */
export function createMarkRun(body:Body,parent:number[],mesh:Mesh,pose:Float32Array,
  row:Float32Array,at:Float32Array<ArrayBuffer>,legs:ReturnType<typeof playerLegs>) {
  const {aKind,aJoint}=mesh.geometry.attributes, torso=JOINT.spine3;
  const camera:number[]=[];
  for (let i=0;i<aKind.count;i++) {
    if (aKind.getX(i)===11 && aJoint.getX(i)===JOINT.spine2) camera.push(i);
  }
  let hidden=false;
  function replace(on:boolean) {
    if (hidden===on) return;
    hidden=on;
    // Camera hardware is separate from the rolled collar. Fold only those
    // vertices with the unused phone mask in both colour and depth passes.
    for (const i of camera) aKind.setX(i,on ? 7 : 11);
    aKind.needsUpdate=true;
  }
  const world=new Matrix4(), q=new Quaternion(), r=new Quaternion();
  const point=new Vector3(), anchor=new Vector3(0,body.joints[3*JOINT.neck+1]-.15/body.scale,.163);
  anchor.sub(point.fromArray(body.joints,3*torso));
  function chest(callback?: (matrix:Matrix4)=>boolean|void) {
    if (!callback) return replace(false);
    q.fromArray(pose,4*torso);
    point.copy(anchor).applyQuaternion(q);
    point.x+=at[3*torso]; point.y+=at[3*torso+1]; point.z+=at[3*torso+2];
    point.multiplyScalar(body.scale).applyQuaternion(mesh.quaternion).add(mesh.position);
    world.makeRotationFromQuaternion(q.premultiply(mesh.quaternion)).setPosition(point);
    replace(callback(world)===true);
  }

  const before=pose.slice();
  let age=1;
  function capture() { before.set(pose); age=0; }
  function blend(dt:number) {
    if (age>=1) return;
    age=Math.min(1,age+dt/.18);
    const f=(1-age)**2*(1+2*age);
    for (let i=0;i<JOINTS*4;i+=4) q.fromArray(pose,i).slerp(r.fromArray(before,i),f).toArray(pose,i);
    for (let i=JOINTS*4;i<pose.length;i++) pose[i]+=(before[i]-pose[i])*f;
    solve(body,parent,pose,row,0,at);
    const lift=.008/body.scale-Math.min(legs.sole(0),legs.sole(1));
    if (lift>0) {
      pose[JOINTS*4+1]+=lift/body.hip;
      solve(body,parent,pose,row,0,at);
    }
  }
  return {position:new Vector3(),capture,blend,chest,dispose:()=>replace(false)};
}
