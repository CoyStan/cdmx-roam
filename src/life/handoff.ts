// A real hand-to-hand exchange, with both actors on the same pavement.
// Local +X is the player's left. The two handles are 4.8 cm apart.
import { Matrix4, Quaternion, Vector3, type Object3D } from "three";
import type { Game } from "../core/types";
import { JOINT, type Body } from "./people";
import { standing } from "./stand";

const palms = new WeakMap<NonNullable<Game["handoff"]>, Vector3>();
/** World-space paper handle. Read after the walk update, before rendering. */
export const courierPalm = (g: Game) => g.mode === "walk" && g.handoff ? palms.get(g.handoff) : undefined;

const ease = (x: number) => { x = Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
type Reach = (joint: number, x: number, y: number, z: number, px: number, py: number, pz: number) => void;
export function createHandoff(
  g: Game, body: Body, mesh: Object3D, pose: Float32Array, at: Float32Array, row: Float32Array, reach: Reach,
) {
  const stand = standing(body), arm = JOINT.armR, clavicle = arm-1, hand = arm+2;
  const bind = Array.from({ length: JOINT.head+1 }, (_, j) => new Vector3().fromArray(body.joints,j*3));
  const links = bind.map((point,j) => (bind[j+1] ?? point).clone().sub(point));
  const shoulder = links[clavicle].clone().normalize();
  const anchor = new Vector3(-.010,-.049,.049), palm = new Vector3();
  const mat = new Matrix4(), q = new Quaternion(), rest = new Quaternion(), up = new Vector3(1,0,0);
  const joint = new Vector3(), target = new Vector3(), toward = new Vector3(), delta = new Vector3();
  function read(j: number) {
    const i = j*12;
    mat.set(row[i],row[i+1],row[i+2],row[i+3],row[i+4],row[i+5],row[i+6],row[i+7],
      row[i+8],row[i+9],row[i+10],row[i+11],0,0,0,1);
    rest.setFromRotationMatrix(mat).normalize();
  }
  function write(j: number) {
    mat.makeRotationFromQuaternion(q).setPosition(delta.copy(bind[j]).applyQuaternion(q).negate().add(joint));
    for (let k=0; k<12; k++) row[j*12+k] = mat.elements[(k%4)*4 + (k>>2)];
    if (j < hand) joint.add(delta.copy(links[j]).applyQuaternion(q));
  }
  return (time: number) => {
    const extend = ease(time/.5), release = ease((time-.82)/.41);
    const offer = extend*(1-release);
    stand(row, 1, -.017*offer);
    // Lead with the shoulder and look down at the handles briefly.
    read(JOINT.head);
    joint.copy(bind[JOINT.head]).applyMatrix4(mat);
    q.setFromAxisAngle(up, .149*Math.sin(offer*2)).multiply(rest);
    write(JOINT.head);
    read(clavicle);
    joint.copy(bind[clavicle]).applyMatrix4(mat);
    q.setFromUnitVectors(shoulder, toward.set(-.91,-.12,.394).normalize()).slerp(rest,1-offer);
    write(clavicle);
    joint.toArray(at,3*arm);
    // The bag starts clear of the thigh, then rises in an arc toward Luz.
    // Leave the palm in place from .50 to .82 while she takes the weight.
    toward.set(.17,-.49 + .40*extend,1).normalize();
    target.set(-.288+.118*extend, .85 + .275*extend + .047*Math.sin(extend*Math.PI), .222+.256*extend)
      .addScaledVector(toward, -anchor.length()*body.scale);
    reach(arm, target.x,target.y,target.z, -.62,-1,-.11);
    q.setFromUnitVectors(delta.copy(anchor).normalize(), toward).toArray(pose,4*hand);
    for (let j=arm; j<=hand; j++) {
      read(j);
      q.fromArray(pose,4*j).slerp(rest,release);
      write(j);
    }
    palm.copy(anchor).applyQuaternion(q).add(joint).multiplyScalar(body.scale)
      .applyQuaternion(mesh.quaternion).add(mesh.position);
    if (g.handoff) palms.set(g.handoff,palm);
  };
}
