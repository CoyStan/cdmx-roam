// The player's normal skin and bind skeleton follow the scooter. Poses in
// this rig are model-space turns, not relative rotations of a bone hierarchy.
import { Euler, Quaternion, Vector3, type BufferGeometry, type DataTexture, type Mesh, type MeshStandardMaterial } from "three";
import { reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import { motoRiders, type Car } from "../drive/fleet";
import { createHandoff } from "./handoff";
import { MOTO } from "./moto";
import { JOINT, JOINTS, newPose, solve, type Body } from "./people";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
const ramp = (v: number) => { v = clamp(v, 0, 1); return v*v*(3 - 2*v); };
const ROOT = JOINTS * 4;
const PIVOT = MOTO.pitchPivot;

export function createRider(
  g: Game, body: Body, parent: number[], mesh: Mesh<BufferGeometry, MeshStandardMaterial>,
  bones: DataTexture, self: DataTexture, pose: Float32Array, at: Float32Array<ArrayBuffer>,
) {
  const row = bones.image.data as Float32Array;
  const size = body.scale, small = body.woman;
  const bind = Array.from({ length: JOINTS }, (_, i) => new Vector3().fromArray(body.joints, i*3));
  const links = bind.map((p, j) => (bind[j+1] ?? p).clone().sub(p));
  const lengths = links.map(v => v.length());
  for (const link of links) link.normalize();
  const angles = new Euler(0, 0, 0, "YXZ"), rot = new Quaternion(), turn = new Quaternion();
  const axis = new Vector3(), pole = new Vector3(), upper = new Vector3(), lower = new Vector3();
  const ground = new Vector3(), origin = new Vector3(), from = new Vector3(), facing = new Quaternion();
  const previous = newPose(), startScale = new Vector3();
  let mounted = false, transition = 0, walking = false, time = 0, planted = 1, thrust = 0;
  let lastSpeed = 0, extension = 0;
  let crossingLeg: number = JOINT.thighR;
  let offer: ReturnType<typeof createHandoff> | undefined;
  // Keep the ankle height consistent with the actual sole on each avatar.
  const shoeAngle = small ? -.14 : -.057;
  const { position, aKind } = mesh.geometry.attributes;
  const ankle = bind[JOINT.footL];
  let heel = 0;
  for (let i = 0; i < position.count; i++) if (aKind.getX(i) === 4) {
    const dy = ankle.y - position.getY(i), dz = position.getZ(i) - ankle.z;
    heel = Math.max(heel, size * (dy*Math.cos(shoeAngle) + dz*Math.sin(shoeAngle)));
  }

  function set(j: number, pitch: number, yaw = 0, roll = 0) {
    rot.setFromEuler(angles.set(pitch, yaw, roll)).toArray(pose, 4*j);
  }
  // Keep the elbow/knee in a stable plane as the rider twists. Clamping
  // reach is important at maximum steering and when putting a foot down.
  function reach(j: number, x: number, y: number, z: number, px: number, py: number, pz: number) {
    axis.set(x/size - at[j*3], y/size - at[j*3+1], z/size - at[j*3+2]);
    const a = lengths[j], b = lengths[j+1];
    const d = clamp(axis.length(), Math.abs(a-b) + .0001, a+b - .0001);
    axis.normalize();
    pole.set(px, py, pz);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (d*d + a*a - b*b)/(2*d);
    upper.copy(axis).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a*a - along*along)));
    lower.copy(axis).multiplyScalar(d).sub(upper);
    rot.setFromUnitVectors(links[j], upper.normalize()).toArray(pose, 4*j);
    rot.setFromUnitVectors(links[j+1], lower.normalize()).toArray(pose, 4*(j+1));
  }

  function equipment(riding: boolean) {
    // Bit 2 selects the helmet. Bit 3 hides only the head in first person,
    // retaining the helmet in the sun's depth pass and the hands in view.
    const flags = riding ? g.firstPerson && !g.photo ? 12 : 4 : 0;
    const texels = self.image.data as Float32Array;
    if (texels[7] !== flags) { texels[7] = flags; self.needsUpdate = true; }
    mesh.geometry.userData.riding = riding;
    mesh.geometry.userData.offering = false;
    mesh.geometry.userData.mounting = transition > 0;
  }
  function mode() {
    const ride = g.mode === "drive" && g.vehicle === "moto";
    const blend = (ride && walking || mounted && g.mode === "walk") && !g.firstPerson &&
      !reducedMotion() && mesh.position.distanceToSquared(g.focus) < 2.4 ** 2;
    transition = blend ? 1 : 0;
    if (blend) {
      from.copy(mesh.position);
      facing.copy(mesh.quaternion);
      startScale.copy(mesh.scale);
      previous.set(pose);
      const x = Math.cos(g.heading)*(from.x-g.focus.x) - Math.sin(g.heading)*(from.z-g.focus.z);
      crossingLeg = (ride ? x : -x) < 0 ? JOINT.thighL : JOINT.thighR;
    }
    if (ride) {
      planted = g.speed < .7 ? 1 : 0;
      lastSpeed = g.speed;
      thrust = extension = 0;
    }
    mounted = ride;
    walking = false;
    equipment(ride);
  }
  function cancel() { transition = 0; mesh.geometry.userData.mounting = false; }
  function transfer(dt: number) {
    if (!transition) return;
    transition = Math.max(0, transition - dt * (mounted ? 2.6 : 2.2));
    // Never drag the player behind a departing vehicle. A twist of the
    // throttle, a changed view, or a long step immediately finishes entry.
    if (g.firstPerson || g.speed > 3 || mesh.position.distanceToSquared(from) > 6) transition = 0;
    if (!transition) return cancel();
    const w = ramp(transition), step = Math.sin(w*Math.PI);
    mesh.position.lerp(from, w);
    mesh.position.y += .059*step;
    mesh.quaternion.slerp(facing, w);
    mesh.scale.lerp(startScale, w);
    for (let i = 0; i < ROOT; i += 4) {
      rot.fromArray(pose, i).slerp(turn.fromArray(previous, i), w).toArray(pose, i);
    }
    for (let i = ROOT; i < ROOT+3; i++) pose[i] += (previous[i]-pose[i])*w;
    solve(body, parent, pose, row, 0, at);
    // Step through the scooter's open frame. Lift the far knee before
    // passing the seat edge, leaving the other leg to support the rider.
    const foot = (crossingLeg + 2)*3, sign = crossingLeg === JOINT.thighL ? 1 : -1;
    reach(crossingLeg, at[foot]*size, at[foot+1]*size + .195*step, at[foot+2]*size + .104*step, sign*.24, 0, 1);
    solve(body, parent, pose, row, 0, at);
  }
  function walk(dt: number) {
    walking = g.mode === "walk";
    mesh.geometry.userData.offering = walking && !!g.handoff;
    if (walking && g.handoff) {
      cancel();
      offer ??= createHandoff(g, body, mesh, pose, at, row, reach);
      offer(g.handoff.time);
    } else if (walking) transfer(dt);
  }

  function ride(car: Car, dt: number) {
    if (!mounted) return;
    // A frozen photo still needs the helmet if entered from first person.
    if (g.photo && dt === 0) { equipment(true); return; }
    // Same order and pivots as carPlace in fleet.ts: pitch the frame on
    // its suspension, bank around the tyre patches, turn into the street.
    const s = Math.sin(car.heading), c = Math.cos(car.heading), bank = PIVOT*Math.sin(car.roll);
    mesh.rotation.set(car.pitch, car.heading, car.roll, "YZX");
    mesh.position.set(car.x - c*bank, car.y + car.heave + PIVOT*Math.cos(car.roll), car.z + s*bank)
      .add(origin.set(0, -PIVOT, 0).applyQuaternion(mesh.quaternion));
    mesh.scale.setScalar(size);
    mesh.visible = mesh.material.colorWrite = mesh.material.depthWrite = true;
    equipment(true);
    time += dt;
    const speed = Math.abs(car.speed), calm = reducedMotion();
    // Follow actual acceleration. The courier guide can slow the bike
    // even while gas is held, and the brake wins a two-pedal overlap.
    const load = clamp((speed-lastSpeed) / Math.max(.001, 12*dt), -1, 1);
    lastSpeed = speed;
    thrust += (load - thrust) * (1 - Math.exp(-9*dt));
    // Begin the leg sweep about 60 ms earlier in a hard stop. Gentle
    // coasting and lifting the foot on launch keep their normal timing.
    const stop = car.brake * ramp(-thrust);
    const plant = 1 - ramp((speed-.12-.9*stop)/1.9);
    planted += (plant - planted) * (1 - Math.exp(-(14+6*stop)*dt));
    const steer = clamp(car.steer * MOTO.steeringRatio, -MOTO.handleLimit, MOTO.handleLimit);
    const breath = calm ? 0 : .006 * Math.sin(2.75*time);
    // Keep the outside shoulder forward through a quick reversal. The
    // shorter rider needs the full reach when balancing on the left foot.
    if (small) {
      const need = ramp(Math.abs(steer)/MOTO.handleLimit);
      extension += (need-extension) * (1 - Math.exp(-(need > extension ? 28 : 9)*dt));
      extension = Math.max(extension, planted*need);
    }
    // Leave the elbows a little flex at maximum bank under braking.
    const brace = thrust < 0 ? thrust*ramp(speed/5.5) : car.speed < 0 ? 0 : thrust;
    const lean = Math.max(.25, (small ? .325 + .19*extension : .275)
      + .1*ramp(speed/22) + .055*brace + breath);
    const twist = steer*.72, left = .047*planted;
    pose[ROOT] = left / (body.hip*size);
    pose[ROOT+1] = ((small ? .9 - .044*planted : .91 - .045*planted)/size - bind[0].y) / body.hip;
    pose[ROOT+2] = (-.126/size - bind[0].z) / body.hip;
    set(JOINT.pelvis, .065, .15*twist, (small ? -.196 : -.068)*planted);
    set(JOINT.spine1, lean*.72, twist*.25);
    set(JOINT.spine2, lean*.91, twist*.55);
    set(JOINT.spine3, lean, twist, -.064*planted + car.roll*.13);
    set(JOINT.armL-1, lean, twist-.16);
    set(JOINT.armR-1, lean, twist+.16);
    const look = clamp(steer*.66 - car.roll*.61, -.48, .48);
    set(JOINT.neck, -.03, look*.62, -car.roll*.32);
    set(JOINT.head, .07 - car.pitch*.46 + breath, look, -car.roll*.54);
    solve(body, parent, pose, row, 0, at);

    const cs = Math.cos(steer), sn = Math.sin(steer);
    for (let side = 0; side < 2; side++) {
      const sign = side ? -1 : 1, arm = side ? JOINT.armR : JOINT.armL, hip = side ? JOINT.thighR : JOINT.thighL;
      // Aim the palm a knuckle's length past the wrist, turning the grip
      // and the hand around the fork together.
      const x = sign*(MOTO.gripX - .012), z = MOTO.gripZ - MOTO.barZ - (small ? .054 : .064);
      reach(arm, cs*x+sn*z, MOTO.gripY+.031, MOTO.barZ+cs*z-sn*x, sign*.72, -1, -.37);
      axis.set(.26*sign,-.69,.68).normalize();
      pole.set(.16*sign,-.09,1).normalize();
      rot.setFromUnitVectors(axis, pole);
      rot.premultiply(turn.setFromEuler(angles.set(0,steer,0))).toArray(pose, 4*(arm+2));

      // The left foot sweeps outward before lowering to the local ground.
      const drop = side ? 0 : planted;
      const px = sign*(.136 + drop*.188 + .045*Math.sin(drop*Math.PI)), pz = .041 - drop*.145;
      let floor = MOTO.footboard;
      if (drop > .001) {
        ground.set(px, heel, pz).applyQuaternion(mesh.quaternion).add(mesh.position);
        const height = g.collider.floor(ground.x, ground.z, car.y, true);
        const delta = clamp(height - ground.y + heel, -.18, .18);
        floor += drop*(delta - floor);
      }
      const cushion = (small ? .01 : .005) * (1 - drop) + (small ? .006 : .004)*drop;
      reach(hip, px, floor+heel+cushion, pz, sign*(.2 + .41*drop), 0, 1);
      set(hip+2, shoeAngle, sign*(.035 + .16*drop));
      set(hip+3, shoeAngle, sign*(.035 + .16*drop));
    }
    solve(body, parent, pose, row, 0, at);
    transfer(dt);
    bones.needsUpdate = true;
  }
  motoRiders.set(g, ride);
  return { mode, cancel, walk };
}
