import { type BufferGeometry, Matrix4, Mesh, Uint16BufferAttribute, Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import type { Crowd, Role } from "../../life/crowd";
import { JOINT, JOINTS, linear, newPose, type LivePose } from "../../life/people";
import { MOM } from "../../life/wardrobe";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { momHead } from "./mom-head";
import { momRebozo } from "./mom-rebozo";

type Pose = "idle" | "wave" | "laugh" | "offer" | "pose" | "listen" | "picture" | "walk" | "steps";
const current = new WeakMap<Game, () => void>();
const wrist = JOINT.foreR+1;
const smile = {idle:.35,wave:.84,laugh:1,offer:.51,pose:.69,listen:.29,picture:.88,walk:.34,steps:.24};
const smooth = (t: number) => t>=1 ? 1 : t*t*(3-2*t);

function wardrobe(g: Game, crowd: Crowd, slot: number, prepareProp?: (mesh: Mesh) => void) {
  function prop(name: string, geometry: BufferGeometry) {
    // These accessories fit in 16-bit indices, unlike the city batch.
    if (geometry.index) geometry.setIndex(new Uint16BufferAttribute(geometry.index.array,1));
    const mesh = new Mesh(geometry,furnitureMaterial());
    mesh.name = name;
    mesh.visible = false;
    mesh.receiveShadow = true;
    mesh.castShadow = !g.quality.mobile && g.quality.tier!=="low";
    prepareProp?.(mesh);
    g.scene.add(mesh);
    return mesh;
  }
  const cloth = momRebozo();
  const head = prop("Mamá · chongo y lentes de carey",momHead());
  const shawl = prop("Mamá · rebozo de algodón",cloth.geometry);
  head.matrixAutoUpdate = false;
  const hip = new Matrix4(), chest = new Matrix4();
  const p = new Vector3(), origin = new Vector3(), u = new Vector3(), v = new Vector3(), w = new Vector3();
  function basis(joint: number, matrix: Matrix4) {
    crowd.attachment(slot,joint,p.set(0,0,0),origin);
    crowd.attachment(slot,joint,p.set(1,0,0),u).sub(origin);
    crowd.attachment(slot,joint,p.set(0,1,0),v).sub(origin);
    crowd.attachment(slot,joint,p.set(0,0,1),w).sub(origin);
    if (joint!==JOINT.head) origin.sub(shawl.position);
    matrix.makeBasis(u,v,w).setPosition(origin);
  }
  return {
    update(x: number, y: number, z: number, reach: number) {
      head.visible = shawl.visible = true;
      basis(JOINT.head,head.matrix);
      head.matrixWorldNeedsUpdate = true;
      shawl.position.set(x,y,z);
      basis(JOINT.pelvis,hip);
      basis(JOINT.spine3,chest);
      cloth.drape(hip,chest,reach);
    },
    dispose() {
      for (const mesh of [head,shawl]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

/** Her scene owns the mark and eyeline. The right palm is exposed for
 * the handoff even while the arm is coming up or returning to her side. */
export function createMom(g: Game, prepareProp?: (mesh: Mesh) => void) {
  current.get(g)?.();
  const slot = turnoSlot(g,"mom"), palm = new Vector3(), hand = new Vector3();
  let crowd: Crowd | undefined, clothes: ReturnType<typeof wardrobe> | undefined;
  let shade: ReturnType<typeof contactShadows> | undefined;
  let live: ReturnType<typeof liveRig> | undefined;
  let dead = false, who = -1, size = 1, age = 0, time = 0, expression = 0;
  let lastX = NaN, lastY = NaN, lastZ = NaN, lastHeading = NaN;
  let stride = 1, step = 0, leavingSteps = false;
  let pose: Pose | undefined, last: Role = "wait", lastFrame = 0, from: Role = "wait", fromFrame = 0;
  current.set(g,dispose);
  cityCrowd(g).then(actors => {
    if (dead) return;
    who = actors.bodies.findIndex(body => body.id==="dona");
    if (who<0) return;
    const body = actors.bodies[who];
    actors.dress(slot,who,linear(0xe45a30),linear(0x176165),[0,0,0],MOM,1,1.025);
    size = body.scale*1.018;
    const walk = actors.clip(who,"walk");
    stride = actors.pace(who,"walk",size)*walk.n/walk.fps;
    palm.fromArray(body.joints,wrist*3).add(new Vector3(-.015,-.05,.052));
    clothes = wardrobe(g,actors,slot,prepareProp);
    shade = contactShadows();
    g.scene.add(shade.mesh);
    crowd = actors;
  },() => { /* Keep the scene playable if the crowd pack fails. */ });

  function liveRig(actors: Crowd) {
    const writer = actors.livePose(slot,g.renderer.domElement);
    if (!writer) return null;
    const rotations = newPose(), joints = new Float32Array(JOINTS*3), row = new Float32Array(JOINTS*12);
    return {
      perform(draw: LivePose) {
        expression = draw(actors.bodies[who],actors.clips.parent,size,rotations,row,joints);
        writer.write(row);
      },
      dispose: writer.dispose,
    };
  }

  function update(dt: number, x: number, y: number, z: number, heading: number, next: Pose, draw?: LivePose) {
    if (dead || !crowd || !clothes || !shade) return;
    if (draw) {
      if (live===undefined) live = liveRig(crowd);
      if (live) {
        live.perform(draw);
        show(crowd,clothes,shade,x,y,z,heading,0,true);
        return;
      }
    }
    const calm = reducedMotion();
    if (next!==pose) {
      leavingSteps = pose==="steps" && next==="walk";
      if (next==="steps") step = 0;
      from = last;
      fromFrame = lastFrame;
      if (!pose) expression = smile[next];
      age = 0;
      pose = next;
    }
    age += dt;
    time += dt;
    const t = calm ? 0 : time, pulse = .5+.5*Math.sin(t*10+.7*Math.sin(t*3));
    const greet = calm ? .79 : age;
    // Wait faces the lens with both shoulders relaxed. The idle clip
    // turns her gaze slightly towards her companion while listening.
    if (next==="walk" || next==="steps") {
      const distance = Math.hypot(x-lastX,z-lastZ);
      const walk = crowd.clip(who,"walk");
      step = (step + (distance<.8 ? distance : 1.2*dt)/(next==="steps" ? .552 : stride))%1;
      last = "walk";
      lastFrame = ((step+(walk.steps?.[0] ?? 0))%1)*walk.n;
    } else if (next==="wave" && greet<1.75) {
      last = "wave";
      lastFrame = greet*crowd.clip(who,last).fps;
    } else if (next==="laugh") {
      last = "laugh";
      lastFrame = crowd.clip(who,last).n*smooth(greet/.54)*(.84+.16*pulse);
    } else {
      // The look clip reaches forward with her right hand. Its phone
      // stays folded, leaving the fingers free to accept a ticket.
      last = next==="offer" ? "look" : next==="listen" ? "idle" : "wait";
      lastFrame = t*crowd.clip(who,last).fps*(next==="picture" ? .26 : .68);
    }
    let fade = calm ? 0 : 1-smooth(age/(next==="offer" ? .38 : .24));
    if (next==="steps" || leavingSteps) {
      // One tread per footfall. Recover a full stride on the pavement
      // without restarting the gait or skipping the next contact.
      from = "wait";
      fromFrame = 0;
      const short = .552/stride;
      fade = next==="steps" ? 1-short*smooth(age/.12) : (1-short)*fade;
    }
    if (next==="wave" && greet>=1.75) {
      from = "wave";
      fromFrame = crowd.clip(who,from).n;
      fade = 1-smooth((greet-1.75)/.31);
    }
    crowd.pose(slot,last,lastFrame,from,fromFrame,fade);
    const target = smile[next]*(next==="laugh" ? .86+.14*pulse : 1);
    expression += (target-expression)*(calm ? 1 : 1-Math.exp(-10*dt));
    show(crowd,clothes,shade,x,y,z,heading,(last==="look" ? 1-fade : 0)+(from==="look" ? fade : 0),next!=="steps");
  }

  function show(crowd: Crowd, clothes: ReturnType<typeof wardrobe>, shade: ReturnType<typeof contactShadows>,
    x: number, y: number, z: number, heading: number, reach: number, shadow: boolean) {
    crowd.self[slot*16+12] = expression;
    crowd.place(slot,x,y,z,heading,size,0,true);
    crowd.attachment(slot,wrist,palm,hand);
    crowd.flush();
    clothes.update(x,y,z,reach);
    if (lastX!==x || lastY!==y || lastZ!==z || lastHeading!==heading) {
      shade.begin();
      shade.put(x,y,z,heading,.76,.54);
      lastX=x; lastY=y; lastZ=z; lastHeading=heading;
    }
    shade.mesh.visible = shadow;
  }

  function dispose() {
    if (dead) return;
    dead = true;
    current.delete(g);
    crowd?.mesh.setVisibleAt(slot,false);
    live?.dispose();
    clothes?.dispose();
    if (shade) {
      shade.mesh.removeFromParent();
      shade.mesh.dispose();
      shade.mesh.geometry.dispose();
      shade.mesh.material.dispose();
    }
  }
  return { update, ready: () => !dead && !!crowd, hand, dispose };
}
