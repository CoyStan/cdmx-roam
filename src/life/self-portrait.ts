import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import { JOINT, JOINTS, newPose, solve, type Body, type LivePose, type playerLegs } from "./people";

export interface SelfPortrait {
  x: number;
  z: number;
  /** Same convention as walking. Local +Z points at the lens. */
  heading: number;
  time: number;
  wave: boolean;
  /** Seconds left on Foto Roma's tripod. Other portraits have no timer. */
  countdown?: number;
  perform?: LivePose;
  /** Wrist target over a companion's shoulder, in metres relative to
   * the player's mark and facing the same way as the player. */
  hug?: Vector3;
}

declare module "../core/types" {
  interface Game { selfPortrait?: SelfPortrait }
}

const root = JOINTS * 4;
const ramp = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);

/** Use the walker's actual skin, weights and leg solver. Save the last
 * locomotion pose across the cut, including its pre-jump sole heights. */
export function createSelfPortrait(
  body: Body, parent: number[], pose: Float32Array, at: Float32Array<ArrayBuffer>,
  row: Float32Array, legs: ReturnType<typeof playerLegs>,
) {
  const size = body.scale, base = newPose(), priorPose = pose.slice(), priorAt = at.slice(), priorRow = row.slice();
  const bind = Array.from({length: JOINTS}, (_, j) => new Vector3().fromArray(body.joints, j*3));
  const direction = bind.map((p, j) => new Vector3().subVectors(bind[j+1] ?? p, p).normalize());
  const euler = new Euler(0, 0, 0, "YXZ"), q = new Quaternion(), turn = new Quaternion();
  const aim = new Vector3(), delta = new Vector3(), raised = new Quaternion();
  // The two meshes share the same palm frame in bind space. Turn the palm
  // toward the lens, fingers up, thumb inward, and roll the forearm with it.
  const fingers = new Vector3(-.26,-.69,.68).normalize();
  const normal = new Vector3(.49,.51,.71).cross(fingers).normalize();
  const thumb = new Vector3().crossVectors(fingers, normal);
  const upright = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(thumb, fingers, normal)).invert();
  const feet = [JOINT.thighL, JOINT.thighR].map((j,i) => {
    const sign = i ? -1 : 1;
    q.setFromEuler(euler.set(body.woman ? -.14 : -.057, sign*(i ? .21 : .09), 0));
    q.toArray(base, (j+2)*4);
    q.toArray(base, (j+3)*4);
    const length = bind[j].distanceTo(bind[j+1]) + bind[j+1].distanceTo(bind[j+2]) - .003;
    return { j, length, x: sign*.136/size, z: (i ? -.063 : .037)/size, heel: 0, y: 0 };
  });
  solve(body, parent, base, row, 0, at);
  for (let i=0; i<2; i++) feet[i].heel = bind[feet[i].j+2].y - legs.sole(i);
  row.set(priorRow);
  at.set(priorAt);
  let last = -1, lift = 0;

  function tilt(j: number, pitch: number, yaw: number, roll: number) {
    q.setFromEuler(euler.set(pitch, yaw, roll)).toArray(pose, j*4);
  }
  function point(j: number, x: number, y: number, z: number) {
    q.setFromUnitVectors(direction[j], aim.set(x,y,z).normalize()).toArray(pose,j*4);
  }

  const reach = new Vector3(), crook = new Vector3();
  const upper = bind[5].distanceTo(bind[6]), lower = bind[6].distanceTo(bind[7]);
  function embrace(wrist: Vector3) {
    // Solve the two lengths for either avatar. Keep the elbow behind
    // the other person's back and let the fingers curl over the sleeve.
    solve(body,parent,pose,row,0,at);
    reach.copy(wrist).divideScalar(size).sub(delta.fromArray(at,3*JOINT.armL));
    const distance = Math.max(Math.abs(upper-lower)+.001,Math.min(upper+lower-.001,reach.length()));
    const along = (upper*upper-lower*lower+distance*distance)/(2*distance);
    reach.normalize();
    crook.set(0,.18,-1);
    crook.addScaledVector(reach,-crook.dot(reach)).setLength(Math.sqrt(Math.max(0,upper*upper-along*along)));
    crook.addScaledVector(reach,along);
    point(JOINT.armL,crook.x,crook.y,crook.z);
    reach.multiplyScalar(distance).sub(crook);
    point(JOINT.foreL,reach.x,reach.y,reach.z);
    tilt(JOINT.foreL+1,-.12,.17,.02);
  }

  function update(g: Pick<Game, "collider">, shot: SelfPortrait, floor: number) {
    const calm = reducedMotion(), t = calm ? 2 : shot.time;
    if (last < 0) {
      priorPose.set(pose); priorAt.set(at); priorRow.set(row);
    }
    if (shot.perform) {
      last = t;
      return shot.perform(body,parent,size,pose,row,at);
    }
    if (calm || last < 0 || last > t) lift = shot.wave ? Math.min(1,t/.58) : 0;
    else lift = Math.max(0,Math.min(1,lift+(shot.wave ? 1 : -1)*(t-last)/.48));
    last = t;
    const remaining=shot.countdown;
    const timed=!calm && remaining !== undefined;
    const wait=timed ? ramp((3-remaining)/.69)*ramp((remaining-.38)/.72) : 0;
    const glance=shot.wave ? 0 : wait;
    const wave = ramp(lift)*(1-.77*wait), settle = ramp(t/.74);
    const breath = calm ? 0 : Math.sin(t * 2.08);
    // One visible greeting at the shutter, then a short rest between pairs.
    const beat = (Math.max(0,t-.48) % 3.07) / 3.07;
    const swing = calm ? 0 : wave*(timed ? ramp((1.03-remaining)/.4)*Math.cos(remaining*10.2) :
      Math.sin(beat*6*Math.PI)*ramp(beat*6)*(1-ramp((beat-.71)*5)));
    const c = Math.cos(shot.heading), s = Math.sin(shot.heading);
    const weight = .013 + .03*settle + .012*wave + breath*.003;
    pose.set(base);
    tilt(JOINT.pelvis, .017, .12, weight*.64);
    // Lower the hip only as far as the longer reach demands. Both soles
    // stay at their original marks while the body settles on the left leg.
    let height = Infinity;
    for (let i=0; i<2; i++) {
      const foot = feet[i];
      const y = g.collider.floor(shot.x+size*(c*foot.x+s*foot.z), shot.z+size*(c*foot.z-s*foot.x), floor, true);
      foot.y = foot.heel + (Math.max(-.15, Math.min(.15, y-floor))+.002)/size;
      delta.subVectors(bind[foot.j], bind[0]).applyQuaternion(q);
      const dx = foot.x-weight-delta.x, dz = foot.z-delta.z;
      height = Math.min(height, foot.y-delta.y+Math.sqrt(Math.max(0,foot.length**2-dx*dx-dz*dz)));
    }
    pose[root] = weight/body.hip;
    pose[root+1] = (height-bind[0].y)/body.hip;
    pose[root+2] = -bind[0].z/body.hip;
    tilt(JOINT.spine1, -.034, .145, .03);
    tilt(JOINT.spine2, -.028+.009*breath, .172, .045);
    // Glance back at the print in the window, then catch Mom's eye.
    tilt(JOINT.spine3, -.016+.013*breath, .18+.068*wave-.31*glance, shot.hug ? -.08 : .028-.061*wave);
    tilt(JOINT.neck, -.099, .08-.4*glance, .026);
    tilt(JOINT.head, .038+.103*(1-settle)+.006*breath, -.085*(1-settle)-.98*glance, shot.hug ? -.142 : .018+.056*wave+.012*swing);
    if (shot.hug) {
      point(JOINT.armL-1,1,.16,-.17);
      embrace(shot.hug);
    } else {
      // A quiet resting arm, wrist just outside the hip.
      point(JOINT.armL-1, 1,-.18,-.17);
      point(JOINT.armL, .32,-1,-.08);
      point(JOINT.foreL, -.16,-1,.51);
      q.toArray(pose, (JOINT.foreL+1)*4);
    }
    // The elbow leads the greeting. The wrist carries a second, looser beat.
    point(JOINT.armR-1, -1,-.17+.24*wave,.19);
    const elbow = .185 + 1.11*wave;
    point(JOINT.armR, -Math.sin(elbow), -Math.cos(elbow), -.16+.51*wave);
    const bend = .26 + 2.67*wave;
    point(JOINT.foreR, -.03-.126*wave+.19*swing,-Math.cos(bend),Math.sin(bend));
    raised.setFromEuler(euler.set(.09, .12, .11-.37*swing)).multiply(upright);
    turn.copy(q).slerp(raised, wave).toArray(pose,(JOINT.foreR+1)*4);
    delta.copy(direction[JOINT.foreR]).applyQuaternion(raised);
    raised.premultiply(turn.setFromUnitVectors(delta, aim));
    q.slerp(raised,wave).toArray(pose, JOINT.foreR*4);
    solve(body, parent, pose, row, 0, at);
    for (let i=0; i<2; i++) {
      const {j,x,y,z} = feet[i], p = (j+2)*3;
      legs.shift(j,x-at[p],y-at[p+1],z-at[p+2]);
    }
    solve(body, parent, pose, row, 0, at);
    return (shot.hug ? .78 : .52+.35*wave+(timed ? .11*ramp((.81-remaining)/.58) : 0))*(.4+.6*settle);
  }
  function restore() {
    pose.set(priorPose); at.set(priorAt); row.set(priorRow);
    last = -1;
  }
  return { update, restore };
}
