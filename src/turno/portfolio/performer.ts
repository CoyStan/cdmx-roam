import { Euler, Matrix4, Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import type { Crowd } from "../../life/crowd";
import { JOINT, JOINTS, linear, newPose, solve } from "../../life/people";
import { standing } from "../../life/stand";
import { LAUGH } from "../../life/wardrobe";
import { contactShadows } from "../../v2/scenes/shadows";

const wrist = JOINT.foreL + 1; // The hand on the viewer's right.
const current = new WeakMap<Game, () => void>();

// Only the solo Foto Roma portraits borrow a live row. In group scenes
// that row belongs to Mamá. The street poses remain the fallback too.
function portraitPose(crowd: Crowd, slot: number, who: number, canvas: HTMLCanvasElement, lola: boolean) {
  const live = crowd.livePose(slot,canvas);
  if (!live) return;
  const body = crowd.bodies[who], relax = standing(body);
  const idle = newPose(), base = new Float32Array(JOINTS*12), row = base.slice();
  const at = new Float32Array(JOINTS*3);
  crowd.clips.sample(body.woman ? "f-idle" : "idle",0,idle);
  solve(body,crowd.clips.parent,idle,base,0,at);
  // Match the shoe correction baked into the crowd's first idle frame.
  const heel = JOINT.footL;
  crowd.pose(slot,"idle",0,"idle",0,0);
  crowd.place(slot,0,0,0,0,1,0,true);
  const foot = new Vector3().fromArray(body.joints,heel*3);
  const lift = crowd.attachment(slot,heel,foot,new Vector3()).y - at[heel*3+1];
  crowd.mesh.setVisibleAt(slot,false);
  for (let i=7; i<base.length; i+=12) base[i] += lift;
  const angles = new Euler(0,0,0,"YXZ"), turn = new Matrix4();
  const head = new Vector3().fromArray(body.joints,JOINT.head*3);
  function look(pitch:number,yaw:number,roll:number) {
    // Rotate around the posed head joint, keeping it seated on the neck.
    const m=turn.makeRotationFromEuler(angles.set(pitch,yaw,roll)).elements;
    for (let i=0; i<3; i++) {
      const k=12*JOINT.head+4*i;
      row[k+3]+=(row[k]-m[i])*head.x+(row[k+1]-m[i+4])*head.y+(row[k+2]-m[i+8])*head.z;
      row[k]=m[i]; row[k+1]=m[i+4]; row[k+2]=m[i+8];
    }
  }
  const update = (t:number,phase:number,settle:number) => {
    const breath=.009*Math.sin(2.24*t);
    row.set(base);
    if (lola) {
      // The ribbon hand drops and her weight shifts onto the near foot.
      relax(row,1,breath+.031*settle,"receive",phase);
      look(-.16+.19*settle+breath,.23-.12*settle,-.045-.158*settle);
    } else {
      // A laugh has its own head and shoulder motion in the gesture.
      relax(row,1,.012*phase+breath-.02*Math.max(0,settle),"laugh",phase);
      if (settle>=0) look(.12-.185*settle+breath,.29*(1-settle),.055*settle);
    }
    live.write(row);
  };
  return { update, dispose:live.dispose };
}

/** The pose and the tether use the same fractional frames in the shared
 * crowd atlas. The photographer owns the mark, heading and shutter cue. */
export function createPerformer(g: Game, role: "lola" | "tere") {
  current.get(g)?.();
  const slot = turnoSlot(g, "portrait"), lola = role === "lola";
  const palm = new Vector3(), hand = new Vector3(), eyes = new Vector3(), face = new Vector3();
  let live: ReturnType<typeof portraitPose> | null;
  let crowd: Awaited<ReturnType<typeof cityCrowd>> | undefined;
  let shadow: ReturnType<typeof contactShadows> | undefined;
  let disposed = false, who = -1, size = 1;
  let lastX = NaN, lastY = NaN, lastZ = NaN, lastHeading = NaN;
  current.set(g, dispose);
  cityCrowd(g).then(actors => {
    if (disposed) return;
    who = actors.bodies.findIndex(body => body.id === (lola ? "turista" : "dona"));
    if (who < 0) return;
    const body = actors.bodies[who];
    // A bright teal stripe against Pétalo's pink. Tere dresses for the
    // occasion in cream and indigo, with silver in her hair.
    if (lola) actors.dress(slot, who, linear(0x079f9c), linear(0x345484), linear(0xffb933), 0, .66, .999);
    else actors.dress(slot, who, linear(0xffecd4), linear(0x32325f), [0,0,0], LAUGH, 1.302, 1.04);
    size = body.scale * (lola ? .94 : .994);
    palm.fromArray(body.joints, wrist * 3);
    palm.x += .011;
    palm.y -= lola ? .060 : .054;
    palm.z += lola ? .066 : .058;
    eyes.fromArray(body.joints,JOINT.head*3);
    eyes.y += .05;
    eyes.z += .085;
    crowd = actors;
  }, () => { /* Keep controls and the shutter available if the crowd pack fails. */ });

  function update(x: number, y: number, z: number, heading: number, age: number, expression: number,
    portrait?: number) {
    if (disposed) return;
    if (!crowd) {
      // Keep the string on the same side while the slot is resolving.
      const s = Math.sin(heading), c = Math.cos(heading);
      hand.set(x + .20*c + .44*s, y + 1.16, z - .20*s + .44*c);
      face.set(x,y+(lola ? 1.57 : 1.48),z);
      return;
    }
    const calm = reducedMotion(), t = calm ? 0 : age;
    const cue = Math.max(0, Math.min(1, expression));
    const idle = t * crowd.clip(who, "idle").fps * .67;
    if (portrait !== undefined && live === undefined)
      live = portraitPose(crowd,slot,who,g.renderer.domElement,lola) ?? null;
    if (lola) {
      // Brace her elbow against the pull of the balloon. Keep the left
      // palm forward even at rest and let her weight follow the gust.
      const reach = .415 + .14*cue + .027*Math.sin(t*2.1) - .18*(portrait ?? 0);
      if (live) live.update(t,reach,portrait ?? 0);
      else crowd.pose(slot, "receive", reach*crowd.clip(who,"receive").n,
        "idle", idle, .19 - .12*cue);
    } else {
      // Her smile starts as the hand comes up. The last two keys move
      // the shoulders and head with each breath while the hand settles.
      const pulse = calm ? .5 : .5 + .5*Math.sin(t*11 + .8*Math.sin(t*3));
      const reach = cue*.84 + Math.max(0, 4*cue-3)*.16*pulse;
      if (live) live.update(t,reach,portrait ?? 0);
      else crowd.pose(slot, "laugh", reach*crowd.clip(who,"laugh").n,
        "idle", idle, Math.max(0, 1-4.5*cue)**2);
      // The unencumbered portrait slot has no bag. Use its spare red
      // channel for the facial expression in both colour and depth.
      crowd.self[slot*16+12] = Math.min(1, cue*1.36)*(.88+.12*pulse);
    }
    crowd.place(slot, x, y, z, heading, size, 0, true, lola ? 1.02 : 1);
    crowd.attachment(slot, wrist, palm, hand);
    if (portrait !== undefined) crowd.attachment(slot,JOINT.head,eyes,face);
    crowd.flush();
    if (!shadow) {
      shadow = contactShadows();
      g.scene.add(shadow.mesh);
    }
    if (x !== lastX || y !== lastY || z !== lastZ || heading !== lastHeading) {
      shadow.begin();
      shadow.put(x, y, z, heading, .77, .53);
      lastX = x; lastY = y; lastZ = z; lastHeading = heading;
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    current.delete(g);
    live?.dispose();
    crowd?.mesh.setVisibleAt(slot, false);
    if (shadow) {
      shadow.mesh.removeFromParent();
      shadow.mesh.dispose();
      shadow.mesh.geometry.dispose();
      shadow.mesh.material.dispose();
    }
  }
  return { update, hand, face, dispose };
}
