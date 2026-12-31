import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { JOINT, JOINTS, solve, type Body } from "../../life/people";

interface Figure {
  inside:number; base:number; separation:number; feet:{x:number;z:number;lift:number;yaw:number}[];
  hip:number; travel:number; dip:number; sway:number; side:number; forward:number;
  turn:number; spot:number; finish:number; bounce:number;
}

/** The animation pack uses model-space rotations. Aim each segment from
 * its own bind axis so that the three sets of limb lengths stay intact. */
export function danceRig(body: Body, parent: number[], size: number, pose: Float32Array,
  row: Float32Array, at: Float32Array<ArrayBuffer>) {
  const bind = Array.from({length:JOINTS},(_,j) => new Vector3().fromArray(body.joints,3*j));
  const axis = bind.map((p,j) => new Vector3().subVectors(bind[j+1] ?? p,p).normalize());
  const length = bind.map((p,j) => p.distanceTo(bind[j+1] ?? p));
  const e = new Euler(0,0,0,"YXZ"), q = new Quaternion(), spin = new Quaternion();
  const up = new Vector3(0,1,0), aim = new Vector3(), pole = new Vector3(), joint = new Vector3();
  const target = new Vector3(), ankle = [new Vector3(),new Vector3()];
  const palm = [1,-1].map(sign => {
    const fingers = new Vector3(.26*sign,-.69,.68).normalize();
    const normal = new Vector3(-.49*sign,.51,.71).cross(fingers).normalize().multiplyScalar(-sign);
    const thumb = new Vector3().crossVectors(fingers,normal);
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(thumb,fingers,normal)).invert();
  });
  // Bind-space finger lengths and palm curvature differ across the three
  // meshes. Bring the fleshy pads together, not the wrist joints. The
  // shorter hand rises a little higher so the two thumbs clear each other.
  const mom = body.id==="dona", short = body.id==="estudiante";
  const pad = mom ? .020 : short ? .0148 : .0173;
  const fan = mom ? .054 : short ? .092 : .026;
  // Ankle to sole measured on each weighted shoe at its flat pitch.
  const flat = body.woman ? -.14 : -.067;
  const heel = body.id==="dona" ? .0575 : body.woman ? .064 : .0795;
  const root = JOINTS*4;
  function tilt(j: number, x: number, y: number, z: number) {
    q.setFromEuler(e.set(x,y,z)).toArray(pose,j*4);
  }
  function point(j: number, dir: Vector3) {
    q.setFromUnitVectors(axis[j],dir.normalize()).toArray(pose,j*4);
  }
  function bend(j: number, goal: Vector3) {
    aim.copy(goal).sub(joint.fromArray(at,j*3));
    const a = length[j], b = length[j+1];
    const d = Math.min(a+b-.0004,Math.max(Math.abs(a-b)+.001,aim.length()));
    const along = (d*d+a*a-b*b)/(2*d);
    aim.normalize();
    pole.addScaledVector(aim,-pole.dot(aim)).setLength(Math.sqrt(Math.max(0,a*a-along*along)));
    pole.addScaledVector(aim,along);
    aim.multiplyScalar(d).sub(pole);
    point(j,pole);
    point(j+1,aim);
  }
  return (s: Figure) => {
    const {inside,finish,turn,forward,side,sway,bounce} = s;
    const roll = -.094*side-.042*sway-.082*inside*finish;
    const twist = .096*sway+.17*side+.13*inside*forward;
    tilt(JOINT.pelvis,.014,twist,roll*.62);
    const x = s.hip/size, z = s.travel/size;
    let height = Infinity;
    for (let i=0; i<2; i++) {
      const foot = s.feet[i], j = i ? JOINT.thighR : JOINT.thighL;
      const end = ankle[i].set(foot.x/size,heel+(.005+foot.lift)/size,foot.z/size);
      joint.subVectors(bind[j],bind[0]).applyQuaternion(q);
      const dx = end.x-x-joint.x, dz = end.z-z-joint.z;
      const leg = length[j]+length[j+1]-.005;
      height = Math.min(height,end.y-joint.y+Math.sqrt(Math.max(0,leg*leg-dx*dx-dz*dz)));
    }
    pose[root] = x/body.hip;
    pose[root+1] = (height-s.dip/size-bind[0].y)/body.hip;
    pose[root+2] = (z-bind[0].z)/body.hip;
    // Hips lead, ribs counter-rotate and eyes find the camera again
    // ahead of the shoulders. The last accent settles into a high five.
    const nod = .029*bounce-.072*finish;
    tilt(JOINT.spine1,.015,twist*.34,roll);
    tilt(JOINT.spine2,.052*forward,-twist*.28,roll);
    tilt(JOINT.spine3,-.018+.081*forward,-twist*.65-.16*inside*finish,roll*.64);
    tilt(JOINT.neck,-.042+nod,.12*inside-.32*inside*finish,roll*.7);
    tilt(JOINT.head,.026+nod*.68+(mom ? .008 : .039)*finish,
      .23*inside*(1-turn)-.565*inside*finish+s.spot,roll*.45-(mom ? .126 : .084)*inside*finish);
    for (let i=0; i<2; i++) {
      const sign = i ? -1 : 1, arm = i ? JOINT.armR : JOINT.armL;
      const lift = sign===inside ? finish : turn;
      point(arm-1,aim.set(sign,-.14+.29*lift,.06+.21*lift));
    }
    solve(body,parent,pose,row,0,at);
    for (let i=0; i<2; i++) {
      const sign = i ? -1 : 1, leg = i ? JOINT.thighR : JOINT.thighL;
      const foot = s.feet[i], pitch = flat+.97*foot.lift;
      pole.set(Math.sin(foot.yaw*.78),0,Math.cos(foot.yaw*.78));
      bend(leg,ankle[i]);
      tilt(leg+2,pitch,foot.yaw,0);
      tilt(leg+3,pitch,foot.yaw,0);

      const arm = i ? JOINT.armR : JOINT.armL, inner = inside===sign;
      const open = Math.max(0,side*sign);
      const lift = inner ? finish : turn;
      const hand = inner ? .055 : 0;
      target.set(
        x+sign*(inner ? .221+.082*open-.047*turn : .276+.281*open+.074*turn+.207*finish),
        1.006+hand+.152*open+.043*sign*sway+.026*bounce+.074*forward,
        z+.262+hand+.052*sign*sway+(inner ? -.031*open-.019*forward-.064*turn : -.112*open-.15*forward)
      );
      if (inner) {
        joint.set(inside*(s.separation-pad),short ? 1.548 : 1.53,.155)
          .applyAxisAngle(up,-s.base).divideScalar(size);
        target.lerp(joint,finish*finish);
      } else {
        target.lerp(joint.set(x+sign*.293,1.665,z+.113),turn);
      }
      // Swing the elbows out toward their respective shoulders. The
      // forearms form a V with daylight below the joined hands.
      const openElbow = inner ? finish : 0;
      pole.set(sign*(.59-1.45*openElbow),-1,-.66+1.23*openElbow);
      bend(arm,target);
      // A relaxed continuation of the forearm, opening to a vertical
      // palm at the accent. Distribute its twist back along the sleeve.
      // Turn the shared contact plane slightly toward the camera so
      // one thumb and the opposing fingers read separately in print.
      spin.setFromAxisAngle(up,inner ? sign*Math.PI/2-s.base-.48 : -sign*.31).multiply(palm[i]);
      if (inner) spin.premultiply(q.setFromAxisAngle(aim.set(-Math.sin(s.base),0,Math.cos(s.base)),sign*fan));
      q.fromArray(pose,(arm+1)*4);
      aim.copy(axis[arm+1]).applyQuaternion(q);
      q.slerp(spin,lift).toArray(pose,(arm+2)*4);
      joint.copy(axis[arm+1]).applyQuaternion(spin);
      spin.premultiply(q.setFromUnitVectors(joint,aim));
      q.fromArray(pose,(arm+1)*4).slerp(spin,lift*.81).toArray(pose,(arm+1)*4);
    }
    solve(body,parent,pose,row,0,at);
    return .62+.38*finish+.19*turn+.06*sway*inside;
  };
}
