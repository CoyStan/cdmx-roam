import { type BufferGeometry, Mesh, Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import { JOINT, linear } from "../../life/people";
import { BEBA } from "../../life/wardrobe";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { apron } from "./apron";
import { bluePin, brassKey, canvasRoll } from "./guest-props";
import { createClips, createScarf } from "../azul/chelo";

type Pose = "idle" | "wave" | "carry" | "pin" | "key" | "offer";
type Motion = "happy" | "jog" | "idle" | "receive" | "wave";
type Prop = Mesh<BufferGeometry,ReturnType<typeof furnitureMaterial>>;
type Crowd = Awaited<ReturnType<typeof cityCrowd>>;
const guest = new WeakMap<Game, () => void>();
const wrist = JOINT.foreL+1;
const unit = (n: number) => Math.min(1, Math.max(0,n));
const smooth = (n: number) => n*n*(3-2*n);

// Keep the natural contact spacing within each clip. Start the walk and
// catch-up jog on the same foot and drive both by distance travelled.
function gait(crowd: Crowd, who: number, role: "happy" | "jog") {
  const clip = crowd.clip(who,role);
  const start = clip.steps?.[0] ?? 0;
  return {
    stride: crowd.pace(who,role,crowd.bodies[who].scale)*clip.n/clip.fps,
    frame: (phase: number) => ((phase+start)%1)*clip.n,
  };
}

export function createGuest(g: Game, role: "ines" | "luz" | "chelo" | "beba", prepareProp?: (mesh: Mesh) => void) {
  guest.get(g)?.();
  const slot = turnoSlot(g,"portrait"), ines = role === "ines";
  const hand = new Vector3(), key = new Vector3(), palm = new Vector3(), hips = new Vector3(), centre = new Vector3();
  const feet = [new Vector3(),new Vector3()], foot = new Vector3();
  const shade = contactShadows();
  const accessories = new Map<Pose,Prop>();
  let who = -1, crowd: Crowd | undefined, dead = false;
  let walk: ReturnType<typeof gait>, jog: ReturnType<typeof gait>, workwear: ReturnType<typeof apron> | undefined;
  let pose: Pose | undefined, time = 0, age = 0, phase = 0, travel = 0, run = 0, speed = 0;
  let source: Motion | undefined, sourceFrame = 0, last: Motion = "idle", lastFrame = 0;
  let oldX = NaN, oldZ = NaN;
  let shown: Prop | undefined;
  guest.set(g,dispose);
  g.scene.add(shade.mesh);

  function prop(kind: Pose): Prop {
    const kit = kind === "key" ? brassKey() : kind === "pin" ? bluePin() : canvasRoll();
    const mesh = new Mesh(kit.geometry(),furnitureMaterial());
    mesh.name = kind === "key" ? "Luz · llave de la azotea" : kind === "pin" ? "Inés · pinza azul" : "Inés · muestra";
    if (kind === "pin") mesh.scale.setScalar(1.5);
    mesh.visible = false;
    mesh.receiveShadow = true;
    prepareProp?.(mesh);
    g.scene.add(mesh);
    accessories.set(kind,mesh);
    return mesh;
  }
  cityCrowd(g).then(actors => {
    if (dead) return;
    const bodyId={ines:"corredora",luz:"estudiante",chelo:"dona",beba:"ejecutiva"}[role];
    who = actors.bodies.findIndex(body => body.id === bodyId);
    if (who < 0) return;
    const b = actors.bodies[who];
    if (ines) {
      actors.dress(slot,who,linear(0xffeccd),linear(0x263448),linear(0x2c53a1),0,.56,.96);
      workwear = apron(g,actors,slot,prepareProp);
    } else if (role==="chelo") {
      actors.dress(slot,who,linear(0xa32750),linear(0x2c3346),linear(0xec8222),0,.63,.931);
      workwear=createScarf(g,actors,slot,prepareProp);
    } else if (role==="beba") {
      actors.dress(slot,who,linear(0xffb739),linear(0x7c1739),linear(0xdc202c),BEBA,.418,.966);
      workwear=createClips(g,actors,slot,prepareProp);
    } else {
      // Same clothes, scale and hair as the woman at Casa Lamm.
      actors.dress(slot,who,linear(0xecab03),linear(0x344463),linear(0x94202a),0,.43,.953);
    }
    palm.fromArray(b.joints,wrist*3).add(new Vector3(.01,-.049,.049));
    hips.fromArray(b.joints);
    for (let i = 0; i < 2; i++) feet[i].fromArray(b.joints,(JOINT.footL+4*i)*3);
    walk = gait(actors,who,"happy");
    jog = gait(actors,who,"jog");
    crowd = actors;
  },() => { /* A failed crowd pack must leave the encounter playable. */ });

  function animate(actors: Crowd, a: Motion, frame: number, b: Motion, other: number, mix: number) {
    // The atlas can blend two tracks. If the player interrupts a greeting,
    // finish lowering that hand as the other one picks up the roll.
    const entering = source !== undefined && age < .19;
    const useSecond = mix > .5 && !(entering && b === "idle" && (a === "happy" || a === "jog"));
    last = useSecond ? b : a;
    lastFrame = useSecond ? other : frame;
    if (entering && source) actors.pose(slot,last,lastFrame,source,sourceFrame,1-smooth(age/.19));
    else actors.pose(slot,a,frame,b,other,mix);
  }

  function update(dt: number, x: number, y: number, z: number, heading: number, next: Pose, rate?: number) {
    if (dead || !crowd) return;
    const calm = reducedMotion();
    const moved = dt > 0 && Number.isFinite(oldX) ? Math.hypot(x-oldX,z-oldZ)/dt : 0;
    oldX = x; oldZ = z;
    const v = Math.max(0,Math.min(8.8,rate ?? moved));
    time += dt;
    if (pose !== next) {
      if (shown) shown.visible = false;
      source = calm || !pose ? undefined : last;
      sourceFrame = lastFrame;
      pose = next;
      shown = next === "carry" || next === "key" || next === "pin" ? accessories.get(next) ?? prop(next) : undefined;
      age = 0;
    }
    age += dt;
    const idle = (calm ? 0 : time) * crowd.clip(who,"idle").fps;
    const active = next === "carry" && v > .025;
    speed += ((active ? v : 0) - speed)*(1-Math.exp(-14*dt));
    travel = next === "carry" ? unit(travel + (active ? 1 : -1)*dt*7.5) : 0;
    if (active) {
      const target = smooth(unit((speed-2.8)/.85));
      run += Math.max(-dt*4.5,Math.min(dt*4.5,target-run));
      phase = (phase + v*dt/(walk.stride + (jog.stride-walk.stride)*run)) % 1;
    } else if (!travel) run = 0;
    if (travel > 0) {
      if (travel < 1) {
        const fast = run > .5;
        animate(crowd,fast ? "jog" : "happy",(fast ? jog : walk).frame(phase),"idle",idle,1-smooth(travel));
      } else animate(crowd,"happy",walk.frame(phase),"jog",jog.frame(phase),run);
    } else if (next === "key" || next === "pin" || next==="offer") {
      const t = calm ? 1 : smooth(unit(age/.56));
      animate(crowd,"receive",crowd.clip(who,"receive").n*.5*t,"idle",idle,0);
    } else if (next === "wave") {
      const wave = crowd.clip(who,"wave"), t = calm ? .72 : age % 5.8;
      const rest = Math.min(unit((t-wave.n/wave.fps)*2),unit((5.8-t)*2));
      animate(crowd,"wave",Math.min(wave.n,t*wave.fps),"idle",idle,rest);
    } else animate(crowd,"idle",idle,"idle",idle,0);

    const dx = g.camera.position.x-x, dz = g.camera.position.z-z;
    const d2 = dx*dx+dz*dz, visible = d2 < 92*92 && d2 > .33*.33;
    crowd.place(slot,x,y,z,heading,crowd.bodies[who].scale,d2 < 15*15 ? 0 : d2 < 31*31 ? 1 : 2,visible);
    crowd.flush();
    shade.begin();
    if (visible && d2 < 33*33) {
      shade.put(x,y,z,heading,.73,.53);
      for (let i = 0; i < 2; i++) {
        crowd.attachment(slot,JOINT.footL+4*i,feet[i],foot);
        const weight = unit((.23+y-foot.y)*6.5);
        if (weight > .1) shade.put(foot.x,y,foot.z,heading,.24*weight,.35*weight);
      }
    }
    workwear?.update(x,y,z,visible && d2 < 44*44);
    if (shown) shown.visible = visible && d2 < 45*45;
    if (!visible) return;
    crowd.attachment(slot,wrist,palm,hand);
    if (!shown) return;
    shown.position.copy(hand);
    if (next === "carry") {
      // The tube hangs outside the leg, turning with the hand on each
      // forward swing. At a jog the elbow brings it across her torso.
      crowd.attachment(slot,JOINT.pelvis,hips,centre);
      const side = Math.atan2(hand.x-centre.x,hand.z-centre.z)-Math.PI/2;
      const swing = Math.atan2(Math.sin(side-heading),Math.cos(side-heading));
      const sway = calm ? 0 : Math.sin(phase*2*Math.PI)*.07*travel;
      shown.rotation.set(sway,heading+swing*(.16+.84*run),.035,"YXZ");
    } else if (next === "key") {
      const sway = calm ? 0 : Math.sin(age*11)*(.19*Math.exp(-age*1.9)+.025);
      shown.rotation.set(.03,heading+.08,sway,"YXZ");
      key.set(0,-.104,0).applyQuaternion(shown.quaternion).add(hand);
    } else {
      // Present the blue jaws broadside so even a narrow screen sees the clip.
      shown.rotation.set(-.68,heading+.94,-.03,"YXZ");
    }
  }

  function dispose() {
    if (dead) return;
    dead = true;
    guest.delete(g);
    crowd?.mesh.setVisibleAt(slot,false);
    shade.mesh.removeFromParent();
    shade.mesh.dispose();
    shade.mesh.material.dispose(); shade.mesh.geometry.dispose();
    workwear?.dispose();
    for (const mesh of accessories.values()) {
      mesh.removeFromParent();
      mesh.material.dispose(); mesh.geometry.dispose();
    }
    accessories.clear();
  }
  return { update, dispose, hand, key, ready:()=>!!crowd };
}
