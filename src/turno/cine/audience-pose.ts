import { Euler, Quaternion, Vector3 } from "three";
import type { Crowd } from "../../life/crowd";
import { JOINT as J, JOINTS, newPose, solve } from "../../life/people";

/** Maru sits on the cushion, rather than lifting her whole model to
 * make room for the ticket. Keep both soles planted and solve her arms
 * independently so that her off hand can rest on the rebozo. */
export function seatedMaru(crowd:Crowd,canvas:HTMLCanvasElement,slot:number,who:number,size:number) {
  const live=crowd.livePose(slot,canvas);
  if(!live) return;
  const body=crowd.bodies[who], bind=Array.from({length:JOINTS},(_,j)=>new Vector3().fromArray(body.joints,j*3));
  const pose=newPose(), row=new Float32Array(JOINTS*12), at=new Float32Array(JOINTS*3);
  const q=new Quaternion(),rot=new Quaternion(),angles=new Euler(0,0,0,"YXZ");
  const from=new Vector3(),target=new Vector3(),axis=new Vector3(),pole=new Vector3(),bone=new Vector3();
  const seed=newPose();
  crowd.clips.sample("f-sit",0,seed);
  const root=4*JOINTS;
  seed[root]=-bind[0].x/body.hip;
  seed[root+1]=(.564/size-bind[0].y)/body.hip;
  seed[root+2]=-bind[0].z/body.hip;
  function angle(j:number,pitch:number,yaw:number,roll=0) {
    q.setFromEuler(angles.set(pitch,yaw,roll)).toArray(pose,4*j);
  }
  function aim(j:number,d:Vector3) {
    // Preserve the source clip's axial rotation, particularly the sleeve
    // and elbow twist as the left arm comes up.
    rot.fromArray(seed,4*j);
    from.subVectors(bind[j+1],bind[j]).applyQuaternion(rot).normalize();
    q.setFromUnitVectors(from,d.normalize()).multiply(rot).toArray(pose,4*j);
  }
  function bend(j:number,x:number,y:number,z:number,px:number,py:number,pz:number) {
    const a=bind[j].distanceTo(bind[j+1]), b=bind[j+1].distanceTo(bind[j+2]);
    axis.set(x/size,y/size,z/size).sub(from.fromArray(at,3*j));
    const d=Math.min(a+b-.001,Math.max(Math.abs(a-b)+.001,axis.length()));
    const along=(a*a+d*d-b*b)/(2*d);
    axis.normalize();
    pole.set(px,py,pz);
    pole.addScaledVector(axis,-axis.dot(pole)).setLength(Math.sqrt(Math.max(0,a*a-along*along)));
    bone.copy(axis).multiplyScalar(along).add(pole);
    target.copy(axis).multiplyScalar(d).sub(bone);
    aim(j,bone); aim(j+1,target);
  }
  // Solve once for the two shoes. The cushion and feet do not move as
  // the shoulders rise, so the leg solution is shared by every frame.
  pose.set(seed);
  solve(body,crowd.clips.parent,pose,row,0,at);
  bend(J.thighL,.162,.071,.385,.035,0,1);
  bend(J.thighR,-.17,.071,.355,-.04,0,1);
  seed.set(pose);
  function update(t:number,turn:number,lift:number,joy:number) {
    pose.set(seed);
    const breath=.012*Math.sin(t*2.1), laugh=joy*Math.sin(10.4*t);
    angle(J.spine1,.023,.04*turn);
    angle(J.spine2,.055,.14*turn,-.04*turn);
    angle(J.spine3,.10-.10*lift+breath+.022*laugh,.27*turn,-.07*turn);
    angle(J.neck,-.115+.14*turn,.56*turn);
    angle(J.head,-.234+.31*turn+.018*laugh+breath,.09+.91*turn+.033*Math.sin(t*1.56),-.115*joy);
    solve(body,crowd.clips.parent,pose,row,0,at);
    bend(J.armR,-.184,.711,.218,-1,-.36,-.68);
    bend(J.armL,.172+.165*lift,.706+.276*lift+breath,.231+.036*lift,1,-.76,-.49);
    const hand=J.foreL+1;
    rot.fromArray(seed,hand*4);
    from.set(.019,-.086,.133).applyQuaternion(rot).normalize();
    target.set(.08-.31*lift,-.30+.87*lift,1).normalize();
    q.setFromUnitVectors(from,target).multiply(rot).toArray(pose,4*hand);
    solve(body,crowd.clips.parent,pose,row,0,at);
    live!.write(row);
  }
  return {update,dispose:live.dispose};
}
