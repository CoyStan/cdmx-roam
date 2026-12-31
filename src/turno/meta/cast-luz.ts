import { Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import type { Crowd } from "../../life/crowd";
import { JOINT, linear } from "../../life/people";
import { contactShadows } from "../../v2/scenes/shadows";
import type { Desk } from "../azul/scene";
import { createLuzSmile } from "../luz-smile";
import { washKit } from "./cast-bucket";

export function finishLuz({g,host}: Desk) {
  const slot = turnoSlot(g,"portrait"), left = JOINT.foreL+1, right = JOINT.foreR+1;
  const grip = new Vector3(), sponge = new Vector3(), palm = new Vector3(), fist = new Vector3();
  const shade = contactShadows(), kit = washKit(), smile = createLuzSmile("Luz · Sonrisa de llegada");
  host.prepareProp?.(kit.mesh);
  host.prepareProp?.(smile.mesh);
  g.scene.add(kit.mesh,smile.mesh,shade.mesh);
  let crowd: Crowd | undefined, who = -1, time = 0, dead = false;
  cityCrowd(g).then(actors=>{
    if (dead) return;
    who = actors.bodies.findIndex(body=>body.id==="estudiante");
    if (who<0) return;
    const body = actors.bodies[who];
    // Same outfit and proportions as the handoff at Casa Lamm.
    actors.dress(slot,who,linear(0xecab03),linear(0x344463),linear(0x94202a),0,.43,.953);
    palm.fromArray(body.joints,3*left).add(new Vector3(.01,-.049,.049));
    fist.fromArray(body.joints,3*right).add(new Vector3(-.01,-.049,.049));
    crowd = actors;
  },()=>{ /* The scene can offer another try if the cast pack is unavailable. */ });
  return {
    ready: () => !!crowd && !dead,
    update(dt: number, joy: number, x: number, y: number, z: number, heading: number) {
      if (!crowd || dead) return;
      time += dt;
      const t = reducedMotion() ? .51 : time, pulse = .5+.5*Math.sin(10*t);
      // Let the elbow bring the sponge up as the bucket tips under it.
      // Retain enough of the two-handed pose to support the wire handle.
      const frame = 14+9*joy+2.5*Math.sin(t*2);
      crowd.pose(slot,"talk",frame,"laugh",(.83+.17*pulse)*crowd.clip(who,"laugh").n,.22*joy);
      crowd.place(slot,x,y,z,heading,crowd.bodies[who].scale,0,true);
      crowd.attachment(slot,left,palm,grip);
      crowd.attachment(slot,right,fist,sponge);
      kit.update(grip,sponge,heading,t,joy);
      smile.update(crowd,slot,joy*(.92+.08*pulse));
      crowd.flush();
      if (!shade.mesh.visible) {
        shade.begin();
        shade.put(x,y,z,heading,.78,.56);
      }
    },
    dispose() {
      dead = true;
      crowd?.mesh.setVisibleAt(slot,false);
      kit.dispose();
      smile.dispose();
      shade.mesh.removeFromParent();
      shade.mesh.dispose();
      shade.mesh.geometry.dispose();
      shade.mesh.material.dispose();
    },
  };
}
