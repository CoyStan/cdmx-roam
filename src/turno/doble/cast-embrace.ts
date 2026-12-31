import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { Crowd } from "../../life/crowd";
import { JOINT, JOINTS, newPose, solve } from "../../life/people";
import { standing } from "../../life/stand";

type Actor = { slot:number; who:number };

/** Keep Tere's free arm around Nico while he shows his postcard. Use one
 * existing spare row and leave both on ordinary clips if it is occupied. */
export function embrace(crowd:Crowd, canvas:HTMLCanvasElement, tere:Actor, nico:Actor) {
  const live=crowd.livePose(tere.slot,canvas);
  if (!live) return;
  const {write,dispose}=live;
  const body=crowd.bodies[tere.who], relax=standing(body);
  const bind=Array.from({length:JOINTS},(_,j)=>new Vector3().fromArray(body.joints,3*j));
  const s=JOINT.armL, f=JOINT.foreL, hand=f+1;
  const upper=bind[s].distanceTo(bind[f]), lower=bind[f].distanceTo(bind[hand]);
  const near=new Vector3().fromArray(crowd.bodies[nico.who].joints,JOINT.armR*3);
  const seed=new Float32Array(JOINTS*12), row=seed.slice(), idle=newPose();
  crowd.clips.sample("f-idle",0,idle);
  solve(body,crowd.clips.parent,idle,seed);
  const matrix=new Matrix4(), q=new Quaternion(), angles=new Euler(0,0,0,"YXZ");
  const shoulder=new Vector3(), elbow=new Vector3(), wrist=new Vector3(), head=new Vector3();
  const axis=new Vector3(), pole=new Vector3(), from=new Vector3(), to=new Vector3();
  function read(j:number,point:Vector3) {
    const i=12*j;
    matrix.set(row[i],row[i+1],row[i+2],row[i+3],row[i+4],row[i+5],row[i+6],row[i+7],
      row[i+8],row[i+9],row[i+10],row[i+11],0,0,0,1);
    point.copy(bind[j]).applyMatrix4(matrix);
  }
  function set(j:number,p:Vector3) {
    matrix.makeRotationFromQuaternion(q).setPosition(from.copy(bind[j]).applyQuaternion(q).negate().add(p));
    const m=matrix.elements;
    for (let k=0;k<12;k++) row[12*j+k]=m[(k%4)*4+(k>>2)];
  }
  function aim(j:number,start:Vector3,end:Vector3) {
    q.setFromUnitVectors(from.subVectors(bind[j+1],bind[j]).normalize(),to.subVectors(end,start).normalize());
    set(j,start);
  }
  function update(t:number,laugh:number) {
    row.set(seed);
    relax(row,1,.031+.007*Math.sin(t*1.9),"laugh",laugh);
    read(JOINT.head,head);
    q.setFromEuler(angles.set(.034+.032*Math.sin(3.9*t)-.038*laugh,
      -.16+.13*Math.sin(1.45*t),-.065-.135*laugh));
    set(JOINT.head,head);
    // Solve in Tere's frame after the two planted stances and Nico's
    // breathing have been applied. His sleeve moves under her wrist.
    read(s,shoulder);
    crowd.attachment(nico.slot,JOINT.armR,near,wrist);
    crowd.mesh.getMatrixAt(tere.slot,matrix);
    wrist.applyMatrix4(matrix.invert());
    wrist.x-=.051; wrist.y+=.086; wrist.z+=.036;
    axis.subVectors(wrist,shoulder);
    const length=Math.min(upper+lower-.001,Math.max(Math.abs(upper-lower)+.001,axis.length()));
    const along=(upper*upper-lower*lower+length*length)/(2*length);
    axis.normalize();
    pole.set(.12,-.32,-1);
    pole.addScaledVector(axis,-axis.dot(pole)).setLength(Math.sqrt(Math.max(0,upper*upper-along*along)));
    elbow.copy(shoulder).addScaledVector(axis,along).add(pole);
    wrist.copy(shoulder).addScaledVector(axis,length);
    aim(s,shoulder,elbow); aim(f,elbow,wrist);
    q.setFromUnitVectors(from.set(.019,-.086,.133).normalize(),to.set(-.26,-.61,.75).normalize());
    set(hand,wrist);
    write(row);
  }
  return {update,dispose};
}
