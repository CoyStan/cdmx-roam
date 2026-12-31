import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { JOINT, JOINTS, solve, type Body } from "../../life/people";
import type { puller } from "./reach";

type State = ReturnType<typeof puller>["state"];

/** The character's root faces the aisle. All anchors are measured in
 * street metres and transformed back into that actor's model space. */
export function reachRig(body: Body, parent:number[], size:number, pose:Float32Array,
  row:Float32Array, at:Float32Array<ArrayBuffer>) {
  const bind=Array.from({length:JOINTS},(_,i)=>new Vector3().fromArray(body.joints,3*i));
  const dir=bind.map((v,i)=>new Vector3().subVectors(bind[i+1]??v,v).normalize());
  const lengths=bind.map((v,i)=>v.distanceTo(bind[i+1]??v));
  const q=new Quaternion(), turn=new Quaternion(), turnPalm=new Quaternion(), e=new Euler(0,0,0,"YXZ");
  const aim=new Vector3(), axis=new Vector3(), pole=new Vector3(), tmp=new Vector3();
  const hip=new Vector3(), goal=new Vector3(), up=new Vector3(0,1,0);
  const ankle=[new Vector3(),new Vector3()];
  const hands=[1,-1].map(sign=>{
    const fingers=new Vector3(sign*.26,-.69,.68).normalize();
    const normal=new Vector3(-sign*.49,.51,.71).cross(fingers).normalize().multiplyScalar(-sign);
    const thumb=new Vector3().crossVectors(fingers,normal);
    const wave=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(thumb,fingers,normal)).invert();
    return {fingers,wave};
  });
  const root=JOINTS*4, memo=body.id==="don", heel=memo ? .065 : body.woman ? .064 : .0795;
  function tilt(j:number, pitch:number, yaw:number, roll:number) {
    q.setFromEuler(e.set(pitch,yaw,roll)).toArray(pose,j*4);
  }
  function point(j:number,v:Vector3) {
    q.setFromUnitVectors(dir[j],v.normalize()).toArray(pose,j*4);
  }
  function reach(j:number,to:Vector3,palm=0) {
    const a=lengths[j], b=lengths[j+1]+palm;
    axis.copy(to).sub(tmp.fromArray(at,j*3));
    const d=Math.max(Math.abs(a-b)+.001,Math.min(a+b-.0002,axis.length()));
    const along=(a*a-b*b+d*d)/(2*d);
    axis.normalize();
    pole.addScaledVector(axis,-pole.dot(axis)).setLength(Math.sqrt(Math.max(0,a*a-along*along)));
    pole.addScaledVector(axis,along);
    axis.multiplyScalar(d).sub(pole);
    point(j,pole); point(j+1,axis);
  }
  return (s:State):number=>{
    const {inside,grip,feet,heading,focus}=s;
    const swing=(feet[0].z-feet[1].z)*.5;
    const high=Math.max(0,(s.handY-1.21)*1.96)*grip;
    const stretch=(inside*s.handX-.431)*grip;
    const roll=-inside*(.48*stretch+.10*high);
    const bent=(.05+.195*Math.max(0,1.39-s.handY))*grip;
    turn.setFromAxisAngle(up,-heading);
    hip.set(s.lean,0,.016*grip).applyQuaternion(turn).divideScalar(size);
    const toes=body.woman ? high*Math.max(0,stretch)*1.22 : 0;
    tilt(JOINT.pelvis,0,-.39*swing,roll*.31);
    let y=Infinity;
    for (let i=0; i<2; i++) {
      const side=i ? -1 : 1, j=i ? JOINT.thighR : JOINT.thighL;
      const f=feet[i];
      const p=ankle[i].set(side*.125,.005+f.lift,f.z).applyAxisAngle(up,-Math.min(.26,Math.max(-.26,heading))).divideScalar(size);
      p.y+=heel+toes*(.078+toes*.055);
      tmp.subVectors(bind[j],bind[0]).applyQuaternion(q);
      const dx=p.x-hip.x-tmp.x, dz=p.z-hip.z-tmp.z;
      y=Math.min(y,p.y-tmp.y+Math.sqrt(Math.max(0,(lengths[j]+lengths[j+1]-.003)**2-dx*dx-dz*dz)));
    }
    hip.y=y-.008*(1-high)-.076*(feet[0].lift+feet[1].lift);
    pose[root]=hip.x/body.hip; pose[root+1]=(hip.y-bind[0].y)/body.hip; pose[root+2]=(hip.z-bind[0].z)/body.hip;
    tilt(JOINT.spine1,bent*.31,.11*swing,roll*.81);
    tilt(JOINT.spine2,bent*.71,.23*swing,roll);
    tilt(JOINT.spine3,bent+s.tilt,inside*.098*grip+.36*swing,roll);
    tilt(JOINT.neck,.11*focus,.15*inside,roll*.56);
    tilt(JOINT.head,.032+focus*(.39-.43*high)+s.tilt,.25*inside+.24*inside*focus,.25*roll+.044*s.swing);
    for (let i=0;i<2;i++) {
      const side=i ? -1 : 1, inner=side===inside, j=i ? JOINT.armR : JOINT.armL;
      const lift=inner ? high+s.beckon*.43 : s.wave;
      point(j-1,aim.set(side,-.16+.88*lift,.18+.17*focus));
    }
    solve(body,parent,pose,row,0,at);
    for (let i=0; i<2; i++) {
      const side=i ? -1 : 1, inner=side===inside, j=i ? JOINT.armR : JOINT.armL;
      const leg=i ? JOINT.thighR : JOINT.thighL, yaw=side*.12-Math.min(.26,Math.max(-.26,heading));
      const pitch=(body.woman ? -.14 : -.067)+feet[i].lift+toes;
      pole.set(Math.sin(yaw),0,Math.cos(yaw));
      reach(leg,ankle[i]);
      tilt(leg+2,pitch,yaw,0); tilt(leg+3,pitch,yaw,0);

      const hold=inner ? grip : 0, lift=inner ? s.beckon : s.wave;
      goal.set(hip.x+side*(.261+.036*focus),hip.y+.044,hip.z+.157-side*.86*swing);
      if (lift>0) {
        tmp.set(hip.x+side*(.406+.061*s.swing),1.426+.068*s.swing,.206+.078*s.swing);
        goal.lerp(tmp,lift);
      }
      if (hold>0) {
        tmp.set(s.handX,s.handY-.016*s.click,s.handZ).applyQuaternion(turn).divideScalar(size);
        goal.lerp(tmp,hold);
      }
      // Include wrist-to-palm length in the lower segment. The brass
      // grommet follows the centre of the grip instead of the cuff.
      pole.set(side*.54,-1,-.77);
      reach(j,goal,.071*hold);
      if (hold>0) q.slerp(turnPalm.setFromUnitVectors(hands[i].fingers,axis),hold);
      if (lift>0) {
        turnPalm.setFromEuler(e.set(-.17+.34*s.swing,-side*.36,.36*s.swing)).multiply(hands[i].wave);
        q.slerp(turnPalm,lift);
      }
      q.toArray(pose,(j+2)*4);
    }
    solve(body,parent,pose,row,0,at);
    return s.laugh;
  };
}
