import { Mesh, Vector3 } from "three";
import { reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import type { Pose } from "../drive/place";
import { cityCrowd, turnoSlot } from "../life/city-crowd";
import { Contacts } from "../life/crowd";
import { courierPalm } from "../life/handoff";
import { JOINT, linear } from "../life/people";
import { contactShadows } from "../v2/scenes/shadows";
import { furnitureMaterial } from "../world/furniture-material";
import { Kit } from "../world/furniture-models";
import { createLuzSmile } from "./luz-smile";
import { customerSpace, DROP_OFF, LUZ_STAND, luzStandAt } from "./route";

type Stage = "waiting" | "arrived" | "handoff" | "paid" | "photo" | "roam";
const hand = JOINT.foreL + 1;

// A folded takeaway bag with the fonda's red, cream and jade printing.
// The pivot is the pinch at the top of both paper handles.
function breakfast() {
  const kit = new Kit();
  kit.box(0, -.213, 0, .244, .205, .154, 0xf0d09c)
    .box(0, -.113, 0, .247, .024, .160, 0xb77a46)
    .box(0, -.28, 0, .245, .044, .155, 0x155450)
    .disc(0, -.196, .078, .052, 14, 0x94202a, 0)
    .disc(0, -.196, .079, .036, 12, 0xffe9c6, 0)
    .disc(.009, -.191, .080, .019, 10, 0xffa814, 0);
  for (const s of [-1, 1]) {
    kit.pipe([[-.068,-.117,.068*s], [-.053,-.022,.032*s], [-.029,0,.024*s],
      [.029,0,.024*s], [.053,-.022,.032*s], [.068,-.117,.068*s]], .006, .006, 5, 0xb87640);
  }
  const bag = new Mesh(kit.geometry(), furnitureMaterial());
  bag.name = "Luz · chilaquiles";
  bag.receiveShadow = true;
  return bag;
}

export function createCustomer(g: Game, prepareProp?: (mesh: Mesh) => void) {
  const slot = turnoSlot(g, "luz"), palm = new Vector3();
  const shoe = new Vector3(), sole = new Vector3();
  const space = { x: 0, z: 0, r: .38 };
  function reserve(p: Pose, heading: number, pair: boolean) {
    const extra = pair ? .485 : 0;
    space.x = p.x + Math.sin(heading)*extra;
    space.z = p.z + Math.cos(heading)*extra;
    space.r = .38 + extra;
    customerSpace.set(g, space);
  }
  reserve(LUZ_STAND, DROP_OFF.heading, true);
  // Use only Luz's footprint for the player. The courier must be able to
  // take the second spot even while it is reserved for passing walkers.
  let contact: Game["collider"]["dynamic"][number] | undefined;
  function clearContact() {
    if (contact?.owner !== space) return;
    const list = g.collider.dynamic, i = list.indexOf(contact);
    if (i >= 0) list.splice(i, 1);
  }
  let crowd: Awaited<ReturnType<typeof cityCrowd>> | undefined;
  let shade: ReturnType<typeof contactShadows> | undefined;
  let shadowAngle = NaN;
  let bag: ReturnType<typeof breakfast> | undefined;
  let smile: ReturnType<typeof createLuzSmile> | undefined;
  let spot: Pose | undefined, heading = 0, age = 0, stage: Stage = "waiting";
  let disposed = false, who = -1, lastWave = 0;
  cityCrowd(g).then(actors => {
    if (disposed) return;
    who = actors.bodies.findIndex(b => b.id === "estudiante");
    if (who < 0) return;
    crowd = actors;
    actors.dress(slot, who, linear(0xecab03), linear(0x344463), linear(0x94202a), 0, .43, .953);
    palm.fromArray(actors.bodies[who].joints, hand*3);
    palm.x += .01;
    palm.y -= .049;
    palm.z += .049;
  }, () => { /* The delivery still works without the optional crowd pack. */ });

  function hide() {
    clearContact();
    crowd?.mesh.setVisibleAt(slot, false);
    if (bag) bag.visible = false;
    if (smile) smile.mesh.visible = false;
    if (shade) shade.mesh.visible = false;
  }
  function update(dt: number, car: Readonly<Pose>, next: Stage) {
    if (disposed || !crowd) return;
    if (stage !== next) {
      // Opening the finder continues the pose. When the camera goes away,
      // let the current beat play out into the normal street greeting.
      if (next === "roam") age = lastWave / crowd.clip(who, "wave").fps;
      else if (stage !== "paid" || next !== "photo") age = 0;
      stage = next;
      // The player has already drawn this tick's pose on the handoff mark.
      // Clear that last frame on the cut. portraitSpace takes over from
      // the next player update and normal walking restores both together.
      if (stage === "paid" && g.portraitSpace && g.mode === "walk") {
        const courier = g.scene.getObjectByName("player");
        if (courier?.visible) {
          courier.visible = false;
          Contacts.of(g.scene).set(0, 0, -50, 0, 0);
        }
      }
      if (smile && stage !== "paid" && stage !== "photo") {
        smile.dispose();
        smile = undefined;
      }
      if (stage === "waiting") { spot = undefined; shadowAngle = NaN; hide(); reserve(LUZ_STAND, DROP_OFF.heading, true); }
      if (stage === "roam" && spot) reserve(spot, car.heading, false);
    }
    if (stage === "waiting") return;
    const roaming = stage === "roam";
    const posing = stage === "paid" || stage === "photo", paid = posing || roaming;
    const calm = reducedMotion();
    const target = posing ? g.camera.position : g.focus;
    if (!spot) {
      spot = luzStandAt(car);
      reserve(spot, car.heading, !roaming);
      heading = Math.atan2(target.x - spot.x, target.z - spot.z);
    }
    const { x, z } = spot;
    const dx = g.camera.position.x - x, dz = g.camera.position.z - z, d2 = dx*dx + dz*dz;
    if (d2 > (roaming ? 115*115 : 62*62) || d2 < .68*.68) { hide(); return; }
    if (d2 < 18*18) {
      if (contact?.owner !== space) contact = { x, z, r: .34, owner: space };
      if (!g.collider.dynamic.includes(contact)) g.collider.dynamic.push(contact);
    } else clearContact();
    const y = g.collider.floor(x, z, .35);
    const facing = roaming && d2 > 13*13 ? spot.heading : Math.atan2(target.x-x, target.z-z);
    const exchange = stage === "handoff" && g.handoff;
    if (exchange) heading = car.heading;
    // The standing take already turns her head .23 radians. Set her
    // shoulders on the cut so she looks into the lens with planted feet.
    else if (posing) heading = facing - .205;
    else heading += Math.atan2(Math.sin(facing-heading), Math.cos(facing-heading)) * (1 - Math.exp(-8*dt));
    age = exchange ? exchange.time : age + dt;
    if (stage === "handoff") {
      // Ease out of a greeting even if the rider pulled up immediately.
      const take = age < .5 ? age : .5 + Math.max(0, age-.82);
      crowd.pose(slot, "receive", take * crowd.clip(who, "receive").fps,
        "wave", lastWave, Math.max(0, 1 - age * 4));
    } else if (posing) {
      // Keep the free hand clear of her face at any shutter time. Ease
      // into two quick wrist beats, then settle into a quieter greeting.
      const lift = calm ? 1 : 1 - Math.max(0, 1 - age/.43)**3;
      const wave = calm ? 0 : (.022 + .054*Math.exp(-age*.66))*Math.sin(age*6.8);
      lastWave = crowd.clip(who, "wave").n * lift * (.375 + wave);
      crowd.pose(slot, "wave", lastWave, "idle", 0, 0);
    } else {
      const wave = crowd.clip(who, "wave"), repeat = roaming ? Infinity : 7.4, t = age % repeat;
      lastWave = Math.min(wave.n, t*wave.fps);
      const rest = Math.min(1, Math.max(0, (t - wave.n / wave.fps)*2), (repeat-t)*2);
      crowd.pose(slot, "wave", lastWave, "idle", age * crowd.clip(who, "idle").fps, rest * (paid ? .17 : 1));
    }
    crowd.place(slot, x, y, z, heading, crowd.bodies[who].scale, d2 < 15*15 ? 0 : d2 < 30*30 ? 1 : 2, true);
    if (posing) {
      if (!smile) {
        smile = createLuzSmile("Luz · Primer turno");
        prepareProp?.(smile.mesh);
        g.scene.add(smile.mesh);
      }
      // Warm into the smile as her hand comes up. The same expression
      // returns at the finish of the race she invites you to tonight.
      const joy = calm ? .92 : .91 - .54*Math.exp(-age*7) + .045*Math.sin(age*1.83);
      smile.update(crowd, slot, joy);
    }
    crowd.flush();
    if (!shade) {
      shade = contactShadows();
      g.scene.add(shade.mesh);
    }
    const angle = posing ? heading : spot.heading;
    if (shadowAngle !== angle) {
      shadowAngle = angle;
      shade.begin();
      shade.put(x, y, z, angle, .81, .58);
      // The soles are planted throughout the wave. Anchor each shoe once
      // in the existing instanced shadow pass, also on low graphics.
      if (posing) for (const foot of [JOINT.footL, JOINT.footR]) {
        shoe.fromArray(crowd.bodies[who].joints, foot*3);
        shoe.z += .044;
        crowd.attachment(slot, foot, shoe, sole);
        shade.put(sole.x, y, sole.z, heading, .16, .33);
      }
    }
    shade.mesh.visible = d2 < 33*33;
    const courier = exchange && courierPalm(g);
    const holding = paid || (stage === "handoff" && (!!courier || age >= .42));
    if (holding && !bag) {
      bag = breakfast();
      prepareProp?.(bag);
      g.scene.add(bag);
    }
    if (bag) bag.visible = holding;
    if (bag && holding) {
      crowd.attachment(slot, hand, palm, bag.position);
      // The handles are 48 mm apart. Both hands stay planted while the
      // weight transfers. Neither actor's world-space anchor is mutated.
      const t = courier ? Math.max(0, Math.min(1, (.82-age)/.32)) : 0;
      const weight = t*t*(3-2*t);
      if (courier) bag.position.lerp(courier, weight);
      const offset = .024*(1-2*weight);
      // Present the fonda's stamp to the camera. Pinch the paper loop a
      // little left of centre to carry the box clear of her knee.
      const yaw = exchange ? heading + Math.PI/2 : posing ? facing : heading - .17;
      const grip = posing ? .024 : 0;
      bag.position.x += Math.sin(yaw)*offset + Math.cos(yaw)*grip;
      bag.position.z += Math.cos(yaw)*offset - Math.sin(yaw)*grip;
      const sway = calm ? 0 : stage === "handoff" ? .09*Math.sin((age-.66)*9) : .025*Math.sin(age*3);
      bag.rotation.set(sway, yaw, posing ? .055 : .042, "YXZ");
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    hide();
    if (customerSpace.get(g) === space) customerSpace.delete(g);
    smile?.dispose();
    shade?.mesh.dispose();
    for (const mesh of [bag, shade?.mesh]) {
      if (!mesh) continue;
      g.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  return { update, dispose };
}
