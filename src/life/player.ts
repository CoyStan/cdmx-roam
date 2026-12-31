import { clearance, createBoom, reducedMotion } from "../core/camera/boom";
import { createSightline } from "../core/camera/visibility";
import { walkSpawn } from "../world/recovery";
import { cityLimits, walkBoundary } from "../world/city-limits";
// The walker: movement, the pose solved on the CPU and the camera behind.
import { DataTexture, Euler, FloatType, Mesh, NearestFilter, RGBAFormat, Quaternion, Vector2, Vector3, type Object3D } from "three";
import { avatar, PLACES } from "../core/config";
import type { Game, Place, System } from "../core/types";
import { jumpInput } from "../ui/state";
import { Contacts } from "./crowd";
import { equipPlayer } from "./player-kit";
import { createRider } from "./rider";
import { createSelfPortrait } from "./self-portrait";
import { createMarkRun, type MarkRun } from "./mark-run";
import { Clips, gaitPair, JOINT, JOINTS, linear, loadBodies, newPose, peopleMaterials, playerLegs, poseTexture, sheet, solve, type Body } from "./people";

const WALK = 1.5, LIGHT = 3.25, JOG = 3.8, RUN = 7.2, SPRINT = 8.4, RADIUS = 0.32, FOV = 60;
// 0.59 m at full impulse. Early release trims the height to about 0.51 m.
const JUMP = 4.6, RISE = 18, SHORT_RISE = 21, FALL = 26;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (k: number, dt: number) => 1 - Math.exp(-k * dt), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), smooth = (v: number, a: number, b: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RECOVERY = .34, LOAD = .012, BUFFER = .13, GRACE = .10;
const axisX = new Vector3(1, 0, 0);

// These approaches look up the hill or across a boulevard. The angle
// applies only to the initial view on foot, in radians above the horizon.
const arrivalPitch = new Map([
  ["torre_latinoamericana", .64], ["torre_mayor", .67],
  ["castillo_chapultepec", .03], ["torre_miyana_polanco", .74],
]);

export type VehicleCameraTransition = System & { cancel(): void; prepareOpaqueSightline(root: Object3D): void };

/** Optional system for the host to run after both player and driving camera updates. */
export function createVehicleCameraTransition(g: Game): VehicleCameraTransition {
  const sightline = createSightline(g);
  const camera = g.camera, position = new Vector3(), rotation = new Quaternion();
  let mode = g.mode, duration = 0.35, elapsed = duration, fov = camera.fov;
  g.on("mode", () => {
    if ((mode === "walk" && g.mode === "drive") || (mode === "drive" && g.mode === "walk")) {
      position.copy(camera.position);
      rotation.copy(camera.quaternion);
      fov = camera.fov;
      elapsed = 0;
    }
    mode = g.mode;
  });
  const cancel = () => { elapsed = duration; sightline.clear(); };
  g.on("teleport", cancel);
  g.on("view", cancel);
  return {
    name: "vehicleCameraTransition", cancel, prepareOpaqueSightline: sightline.prepareOpaque,
    update(dt) {
      if (g.firstPerson || g.photo) return cancel();
      // Cut straight to the live pose, even if motion was reduced mid-turn.
      // Keep the sightline active so parked cars can still clear the view.
      if (elapsed < duration && reducedMotion()) elapsed = duration;
      if (elapsed >= duration) return sightline.update();
      if (dt <= 0 || g.paused) return;
      // A wall can leave the car camera overhead. Measure the first live
      // walk pose once so that a steep exit eases down without a whip.
      if (elapsed === 0) duration = g.mode === "walk" ? clamp(rotation.angleTo(camera.quaternion) * 0.42, 0.35, 0.68) : 0.35;
      elapsed += duration > 0.35 ? Math.min(dt, 1 / 30) : dt;
      if (elapsed >= duration - 1e-9) { elapsed = duration; return sightline.update(); } // Leave the owner's exact final pose intact.
      const remaining = 1 - smooth(elapsed, 0, duration);
      camera.position.lerp(position, remaining);
      camera.quaternion.slerp(rotation, remaining);
      camera.fov += (fov - camera.fov) * remaining;
      // A chord between two clear camera poses can cut through a corner.
      // Recheck from the current owner on every blend, including reversals.
      const eye = camera.position, pivot = g.focus;
      const dx = eye.x - pivot.x, dz = eye.z - pivot.z;
      const free = clearance(g, eye, 1.5);
      if (free < 1) {
        eye.x = pivot.x + dx * free;
        eye.z = pivot.z + dz * free;
      }
      const floor = g.collider.floor(eye.x, eye.z, Math.max(eye.y, pivot.y) + 0.4);
      eye.y = Math.max(eye.y, floor + (g.mode === "drive" ? 0.35 : 0.26));
      camera.updateProjectionMatrix();
      sightline.update();
    },
  };
}

export async function createPlayer(g: Game, loadAssets: <T>(read: () => Promise<T>) => Promise<T>): Promise<System> {
  const who = avatar;
  const mobile = g.quality.mobile;
  // The vendor may already be reading the shared clip pack. Its request can
  // still fail after a different vendor asset has failed. Retry the inputs as
  // one boot step, before installing any mesh, camera or listeners.
  const [clips, { meta, geometry }, map, mask, bump] = await loadAssets(() => Promise.all([
    Clips.load(), loadBodies(who), sheet(who, true, 8, false),
    sheet(who + "_m", false, 4, mobile), sheet(who + "_n", false, 4, mobile),
  ]));
  const body = meta as Body, size = body.scale;
  const F = body.woman ? "f-" : "", bones = poseTexture(), row = bones.image.data as Float32Array, self = new DataTexture(new Float32Array(16), 4, 1, RGBAFormat, FloatType); self.minFilter = self.magFilter = NearestFilter; self.needsUpdate = true;
  { const d = self.image.data as Float32Array; d.set([0, 0, 0, 0, ...linear(0xe4572e), 0, 0.5, 0.5, 0.5, 1.15, 0, 0, 0, 1.04]); }
  const { material, depth } = peopleMaterials({ shirt: true, bones: { value: bones }, size: { value: new Vector2(JOINTS * 3, 1) }, self: { value: self }, mask: { value: mask } }, false, map, body.bump ? bump : undefined);
  const mesh = new Mesh(equipPlayer(geometry(body.lods[0]), body), material); mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = "player"; g.scene.add(mesh);
  const contact = Contacts.of(g.scene);

  // ---- state
  const pos = g.focus, vel = new Vector3(), travel = new Vector3(), spot = { x: 0, z: 0 }, pose = newPose(), at = new Float32Array(JOINTS * 3), head = new Vector3(), aim = new Vector3(), eye = new Vector3();
  const rider = createRider(g, body, clips.parent, mesh, bones, self, pose, at);
  const feet = [JOINT.thighL, JOINT.thighR].map(thigh => ({ thigh, locked: false, x: 0, z: 0, lastX: 0, lastZ: 0, floor: 0 }));
  let heading = g.heading, yaw = heading, pitch = 0.03, far = 3.9, vy = 0, ground = true, air = 0, seenY = 0, phase = 0, moving = 0, pace = 0, clock = 0, crouch = 0, lean = 0, tilt = 0, held = false, fresh = true, kick = 0, nodYaw = 0, slowWalk = false;
  let recovery = RECOVERY, jumping = false, timeToGround = 0, shoulder = 0, distance = far;
  let grazing = false, runMetres = 0, strideMetres = 0, stepY = 0, lead = 0;
  let queued = 0, load = 0, launchY = 0, launchRun = 0, leading = 0, impact = 0, ascent = RISE;
  const jump = jumpInput(g.input);
  let carrySprint = false;
  const placeCamera = createBoom(g), end = new Vector3();
  // Controls already expose analog input. Hold X for the same slow pace on a keyboard.
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", e => { if (e.code === "KeyX" && !e.repeat && !e.ctrlKey && !e.metaKey && !g.paused && g.mode === "walk" && !g.photo) slowWalk = true; });
    window.addEventListener("keyup", e => { if (e.code === "KeyX") slowWalk = false; });
    window.addEventListener("blur", () => { slowWalk = false; });
    // A modal can consume keyup, including releases inside a separate visit.
    g.on("pause", () => { slowWalk = false; });
    g.on("mode", () => { slowWalk = false; });
    g.on("photo", () => { slowWalk = false; });
  }
  function appear(x: number, z: number, h: number, y = .15) {
    grazing = false;
    runMetres = strideMetres = stepY = lead = 0;
    jump.runGrace = jump.x = jump.y = 0;
    carrySprint = false;
    queued = load = impact = timeToGround = 0;
    held = jumping = false;
    for (const foot of feet) foot.locked = false;
    pos.set(x, 0, z); spot.x = x; spot.z = z; g.collider.resolve(spot, RADIUS, g.collider.floor(x, z, y)); pos.x = spot.x; pos.z = spot.z; pos.y = g.collider.floor(pos.x, pos.z, y); seenY = pos.y;
    heading = yaw = g.heading = h; pitch = Math.hypot(x - PLACES[0].x, z - PLACES[0].z) < 1 ? .16 : .03; vel.set(0, 0, 0); vy = 0; ground = true; g.speed = 0; pace = moving = phase = air = crouch = lean = tilt = kick = nodYaw = 0; recovery = RECOVERY; fresh = true;
  }
  const start = walkSpawn(g,pos.x,pos.z);
  appear(start.x,start.z,heading);
  g.on("mode", (d) => { rider.mode(); if (g.mode === "walk" && d) appear(d.x, d.z, d.heading, d.y); mesh.visible = g.mode !== "drive"; });
  g.on("teleport", (p: Place) => {
    rider.cancel();
    if (g.mode !== "walk") return;
    const spawn = p.id === "map-pin" ? walkSpawn(g,p.x,p.z) : p;
    appear(spawn.x, spawn.z, p.heading);
    if (p.target) {
      yaw = Math.atan2(p.target.x - pos.x, p.target.z - pos.z);
      pitch = arrivalPitch.get(p.id) ?? clamp(Math.atan2(13, Math.hypot(p.target.x - pos.x, p.target.z - pos.z)), .09, .24);
    }
  });

  // ---- pose
  const quat = (j: number, x: number, y: number, z: number, a: number) => { // Premultiplies a joint by a turn about a model axis.
    const s = Math.sin(a / 2), w = Math.cos(a / 2), o = j * 4, X = x * s, Y = y * s, Z = z * s, px = pose[o], py = pose[o + 1], pz = pose[o + 2], pw = pose[o + 3];
    pose[o] = w * px + X * pw + Y * pz - Z * py; pose[o + 1] = w * py - X * pz + Y * pw + Z * px; pose[o + 2] = w * pz + X * py - Y * px + Z * pw; pose[o + 3] = w * pw - X * px - Y * py - Z * pz;
  };
  // The light run is the intermediate jog. The long "jog" take has
  // essentially the same stride as sprint, despite its much lower cadence.
  const walkJog = gaitPair(clips, body, F + "happy", "f-run");
  const jogSprint = gaitPair(clips, body, "f-run", "sprint");
  // The captures have very different torso offsets (the sprint looks almost
  // straight down). Keep their secondary motion around a shared, upright gait.
  // All rotations here are model-space, before idle, flight and look overlays.
  const angles = new Euler(0, 0, 0, "YXZ"), rotation = new Quaternion(), target = new Quaternion();
  const identity = new Quaternion(), direction = new Vector3(), desired = new Vector3();
  const rest = Array.from({ length: JOINTS - 1 }, (_, j) =>
    new Vector3().fromArray(body.joints, (j + 1) * 3).sub(new Vector3().fromArray(body.joints, j * 3)).normalize());
  function align(j: number, x: number, y: number, z: number, weight: number) {
    rotation.fromArray(pose, 4 * j);
    direction.copy(rest[j]).applyQuaternion(rotation);
    desired.set(x, y, z).normalize();
    target.setFromUnitVectors(direction, desired);
    target.slerp(identity, 1 - weight);
    rotation.premultiply(target).toArray(pose, 4 * j);
  }
  function stridePose(v: number, stride: number) {
    const jog = clamp((v - WALK) / (LIGHT - WALK), 0, 1), sprint = clamp((v - LIGHT) / (RUN - LIGHT), 0, 1);
    const cycle = phase * 2 * Math.PI, drive = Math.cos(cycle + 0.55);
    const pitch = (body.woman ? .055 : .018) + .115 * jog + .11 * sprint;
    const twist = (0.12 + 0.06 * jog + 0.08 * sprint) * drive;
    // Hips lead, chest winds in opposition, gaze follows only slightly.
    for (let j = 0; j <= JOINT.head; j++) {
      if (j > JOINT.spine3 && j < JOINT.neck) continue;
      const head = j >= JOINT.neck;
      const yaw = head ? 0 : twist * (j * 0.62 - 0.86) + lead * j / 3;
      const nod = head ? 0.05 - 0.07 * jog : pitch;
      target.setFromEuler(angles.set(nod, yaw, 0));
      rotation.fromArray(pose, j * 4).slerp(target, head ? 0.85 : j === 0 ? 0.55 : 0.76).toArray(pose, j * 4);
    }
    // The tighter running swing bends at the elbow. Let the wrist trail
    // the upper arm, retaining the original forearm twist and hand gesture.
    for (const arm of [JOINT.armL, JOINT.armR]) {
      const sign = arm === JOINT.armL ? 1 : -1;
      const pump = -sign * Math.cos(cycle + 0.42);
      const swing = -0.12 - 0.17 * jog - 0.11 * sprint + pump * (0.33 + 0.17 * jog + 0.26 * sprint);
      const fore = swing + 0.42 + 0.91 * jog + 0.08 * sprint + 0.12 * pump - 0.12 * sign * Math.sin(cycle);
      align(arm - 1, sign * 0.86, 0.05 + pitch * 0.6, -0.53 - sign * twist, 0.83);
      align(arm, sign * (0.22 - 0.05 * pump + Math.max(0, sign * lean) * .72), -Math.cos(swing), Math.sin(swing), 0.78);
      align(arm + 1, -sign * (0.1 + 0.13 * jog + 0.13 * pump), -Math.cos(fore), Math.sin(fore), 0.8);
      rotation.fromArray(pose, (arm + 2) * 4).premultiply(target).toArray(pose, (arm + 2) * 4);
    }
    // Keep a walking support arc up to a brisk 1.9 m/s.
    support = stepLegs(phase, stride / size, smooth(v, 1.9, LIGHT), sprint);
  }
  const legs = playerLegs(mesh.geometry, pose, at, row), stepLegs = legs.gait(body);
  let portrait: ReturnType<typeof createSelfPortrait> | undefined;
  let support = 0;
  function plant(dt: number, go: number, pos: Vector3) {
    const c = Math.cos(heading), s = Math.sin(heading);
    if (!ground) {
      for (const foot of feet) foot.locked = false;
      if (air > .065 && timeToGround > .045) return;
    }
    let changed = false;
    for (let side = 0; side < feet.length; side++) {
      const foot = feet[side], toe = (foot.thigh + 3) * 3;
      const x = pos.x + size * (c * at[toe] + s * at[toe + 2]);
      const z = pos.z + size * (c * at[toe + 2] - s * at[toe]);
      // The collision skin admits treads up to .62 m. When stepping down,
      // a heel may still be on the previous tread after the toe has left.
      let level = g.collider.floor(x, z, pos.y, true) - pos.y;
      if (ground && Math.abs(stepY) > .002) {
        const ax = pos.x + size * (c * at[toe - 3] + s * at[toe - 1]);
        const az = pos.z + size * (c * at[toe - 1] - s * at[toe - 3]);
        const heel = g.collider.floor(ax, az, pos.y, true) - pos.y;
        if (heel <= .62) level = Math.max(level, heel);
      }
      foot.floor = level >= -.7 && level <= .62 ? level : 0;
      const sole = legs.sole(side) * size - foot.floor;
      // Acquire a world-space anchor only as the shoe settles. A low but
      // fast swing shouldn't pull the knee backwards on the way in.
      const swing = (phase + side * 0.5) % 1;
      if (!ground || !go || sole >= 0.075 || (swing > support + .08 && swing < .985)) foot.locked = false;
      else if (!foot.locked && sole < 0.035 && (recovery === 0 || Math.hypot(x - foot.lastX, z - foot.lastZ) <= dt * Math.max(0.7, pace * 0.45))) {
        foot.locked = true;
        foot.x = x;
        foot.z = z;
      }
      foot.lastX = x;
      foot.lastZ = z;
      // Mesh origin sits 5 mm below the visual floor. Leave a little
      // extra room for the changing calf contribution after IK.
      const lift = Math.max(0, 0.01 - sole);
      let dx = 0, dz = 0;
      if (foot.locked) {
        // Limit the reach during sharp turns, then release through toe-off.
        const roll = swing > .98 ? 1 : 1 - smooth(swing, support, support + .08);
        const weight = smooth(go, .01, .22) * (1 - smooth(sole, 0.025, 0.075)) * roll;
        const k = 0.14 / Math.max(0.14, Math.hypot(foot.x - x, foot.z - z));
        dx = (foot.x - x) * k;
        dz = (foot.z - z) * k;
        foot.x = x + dx;
        foot.z = z + dz;
        dx *= weight;
        dz *= weight;
      }
      if (dx || dz || lift) {
        legs.shift(foot.thigh, (c * dx - s * dz) / size, lift / size, (s * dx + c * dz) / size);
        changed = true;
      }
    }
    if (!changed) return;
    solve(body, clips.parent, pose, row, 0, at);
    // A tight turn can rotate the calf-weighted heel below its pre-IK
    // clearance. Correct just the residual, preserving both toe anchors.
    const low = Math.min(legs.sole(0) * size - feet[0].floor, legs.sole(1) * size - feet[1].floor);
    if (low < .006) {
      pose[JOINTS * 4 + 1] += (.006 - low) / (size * body.hip);
      solve(body, clips.parent, pose, row, 0, at);
    }
  }
  // Build flight in model space. The leg that drove off the ground trails,
  // then the opposite foot takes the first step. At rest both legs work together.
  function airborne(weight: number) {
    const drive = jumping ? smooth(air, .015, .245) : 0;
    const reach = 1 - smooth(timeToGround, .04, .24);
    const carry = smooth(air, .19, .51);
    const balance = smooth(air, .27, .6) * Math.sin(air * 7);
    const run = launchRun, pitch = .065 + .16 * run + .08 * drive - .06 * reach;
    const swing = (jumping ? .68 + .32 * drive : .3) * (1 - .55 * carry);

    // A two-foot hop starts with the elbows behind the ribs. Fold the
    // forearms up on the rise, then let them drop before the feet land.
    const hop = jumping ? 1 - smooth(run, 0, .7) : 0;
    const lift = smooth(air, .055, .23) * smooth(timeToGround, .055, .225);

    function turn(j: number, angle: number) {
      rotation.fromArray(pose, j * 4).slerp(target.setFromAxisAngle(axisX, angle), weight).toArray(pose, j * 4);
    }
    function limb(j: number, spread: number, forward: number) {
      desired.set(spread, -Math.cos(forward), Math.sin(forward)).normalize();
      target.setFromUnitVectors(rest[j], desired);
      rotation.fromArray(pose, j * 4).slerp(target, weight).toArray(pose, j * 4);
    }
    for (let j = 0; j <= JOINT.spine3; j++) turn(j, pitch);
    turn(JOINT.neck, -.06);
    turn(JOINT.head, .025 + .08 * carry);
    const root = JOINTS * 4;
    pose[root + 1] += weight * (.014 - .026 * drive - pose[root + 1]);
    for (let side = 0; side < 2; side++) {
      const sign = side ? -1 : 1, lead = side === leading;
      const thigh = side ? JOINT.thighR : JOINT.thighL, arm = side ? JOINT.armR : JOINT.armL;
      const tuck = drive * (1 - .65 * reach) * (1 - .28 * carry);
      const bend = .16 + .53 * tuck;
      const swingThigh = lead ? .62 + .64 * tuck - .24 * reach : -.34 + .49 * tuck + .18 * reach;
      const swingCalf = lead ? -.24 - .25 * tuck + .43 * reach : -.71 - .74 * tuck + .28 * reach;
      limb(thigh, -.045 * sign, bend + (swingThigh - bend) * run);
      limb(thigh + 1, -.04 * sign, -bend + (swingCalf + bend) * run);
      const point = (.31 + .12 * tuck + run * (lead ? -.28 : .35)) * (1 - .78 * reach);
      turn(thigh + 2, point);
      turn(thigh + 3, point);
      const pump = run * (lead ? -1 : 1);
      let upper = ((.74 + sign * .07) * (1 - run) + .76 * pump - .24 * run) * swing - .25 * reach + sign * .14 * balance;
      let fore = upper + .62 + .62 * run + .14 * swing;
      let spread = .26 + .25 * carry;
      if (hop > 0) {
        const tucked = -.62 + (.64 + sign * .07) * lift;
        upper += (tucked - upper) * hop;
        fore += (tucked + .78 + .59 * lift - fore) * hop;
        spread += (.12 - spread) * hop;
      }
      align(arm - 1, sign, .09, -.42 - .16 * pump, weight);
      limb(arm, sign * spread, upper);
      limb(arm + 1, -sign * .09, fore);
      // Keep the wrist in line with the forearm as it swings through.
      rotation.fromArray(pose, (arm + 2) * 4).slerp(target, weight).toArray(pose, (arm + 2) * 4);
    }
  }
  function animate(dt: number, origin = pos) {
    clock += dt;
    const v = pace, go = smooth(moving, 0.05, 0.9);
    // Linear stride interpolation between anchors of increasing v / stride
    // keeps cadence strictly increasing throughout both blends.
    const pair = v < LIGHT ? walkJog : jogSprint;
    const w = clamp(v < LIGHT ? (v - WALK) / (LIGHT - WALK) : (v - LIGHT) / (RUN - LIGHT), 0, 1);
    // Shorten the last step and the small steps of a lightly held stick.
    // Actual ground travel advances the shoes, even when the pose is still
    // catching up after a start, a turn or a bump into a parked car.
    const before = phase;
    const stride = pair.stride(w) * (onPath ? 1 : .26 + .74 * Math.min(1, v / WALK));
    const rate = v / stride;
    phase += (onPath ? v * dt : strideMetres) / stride;
    // Align the hidden gait with the receiving foot. Let it progress
    // through the last few centimetres so touchdown flows into the run.
    if (!ground && air >= .115 && go) {
      phase = 1 + leading * .5 + .035 - rate * Math.min(.045, timeToGround);
    }
    const crossedContact = Math.floor(phase * 2) !== Math.floor(before * 2);
    phase %= 1;
    if (go > 0) { pair.sample(phase, w, pose); stridePose(v, stride); }
    if (go < 1) {
      const idle = (1 - go) * smooth(Math.sin(clock * 0.13), 0.2, 0.7);
      // Reserve the idle share before blending wait, so the gait keeps weight go.
      if (idle < 1) clips.sample(F + "wait", clock * clips.list[F + "wait"].fps, pose, 1 - go / (1 - idle));
      if (idle > 0) clips.sample(F + "idle", clock * clips.list[F + "idle"].fps, pose, idle);
    }
    if (ground && !load && recovery > 0.18 && crossedContact && v > 0.6) g.emit("step", clamp(v / RUN, 0.2, 1));

    // The impulse carries the body up. Legs reach before contact, then
    // absorb it by flexing under the hips while the shoes remain planted.
    if (recovery < RECOVERY) {
      const settle = smooth(recovery, 0, .068) * (1 - smooth(recovery, .068, .22 + .10 * impact));
      const flex = settle * impact * (1 - .52 * go);
      pose[JOINTS * 4 + 1] -= .105 * flex;
      for (let j = 1; j <= JOINT.spine3; j++) quat(j, 1, 0, 0, .21 * flex);
    }
    if (ground) {
      // Absorb the last step into bent knees as the upper body checks
      // forward motion. Planting below keeps the shoes on the pavement.
      const brace = onPath ? 0 : Math.max(0, -tilt) * .31 + Math.abs(lean) * .10;
      pose[JOINTS * 4 + 1] += (stepY - brace) / (size * body.hip);
      if (load > 0) pose[JOINTS * 4 + 1] -= .023 * (1 - load / LOAD);
    }
    if (!ground) airborne(smooth(air, 0, .115) * smooth(timeToGround, 0, .16));
    // Tilt into turns and speed changes, from the hip up, and turn the head to the view.
    for (const [j, k] of [[0, 0.35], [1, 0.6], [2, 0.85], [3, 1], [4, 1], [5, 0.9], [6, 0.8], [7, 0.8], [8, 1], [9, 0.9], [10, 0.8], [11, 0.8], [12, 0.7], [13, 0.4]] as const) { quat(j, 0, 0, 1, lean * k); quat(j, 1, 0, 0, tilt * k); }
    const look = wrap(yaw - heading);
    const want = g.mode === "walk" && Math.abs(look) < 1.9 ? clamp(look, -.9, .9) * (onPath ? 1 : 1 - .7 * smooth(v, WALK, RUN)) : 0;
    nodYaw += (want - nodYaw) * ease(5, dt);
    quat(JOINT.neck, 0, 1, 0, nodYaw * .35 + lead);
    quat(JOINT.head, 0, 1, 0, nodYaw * .75 + lead * 1.55);
    quat(JOINT.head, 1, 0, 0, clamp(-pitch, -.35, .35) * .5);
    solve(body, clips.parent, pose, row, 0, at);
    plant(dt, go, origin);
    bones.needsUpdate = true;
  }

  // ---- camera
  function lookInput() {
    const i = g.input; yaw = wrap(yaw - i.lookX); pitch = clamp(pitch - i.lookY, -1.25, 1.05); i.lookX = i.lookY = 0;
    if (i.zoom) { far = clamp(far * 1.13 ** i.zoom, 1.7, g.photo ? 18 : 9); i.zoom = 0; }
  }
  function shoot(dt: number) {
    const cam = g.camera, calm = reducedMotion();
    const run = calm ? 0 : smooth(g.speed, 2.2, RUN), cp = Math.cos(pitch), sp = Math.sin(pitch), fx = Math.sin(yaw), fz = Math.cos(yaw); kick += (run - kick) * ease(4, dt);
    const fov = (cam.aspect < 0.8 ? FOV + 8 : FOV) + kick * 5; if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (g.firstPerson) {
      const c = Math.cos(heading), s = Math.sin(heading), hx = at[JOINT.head * 3], hz = at[JOINT.head * 3 + 2]; void hx; void hz;
      cam.position.set(pos.x + (c * hx + s * hz) * 0.3 + fx * 0.08, seenY + at[JOINT.head * 3 + 1] * size * 0.55 + 1.58 * size * 0.45 + 0.05, pos.z + (-s * hx + c * hz) * 0.3 + fz * 0.08);
      if (calm) cam.position.set(pos.x, seenY + 1.6 * size, pos.z);
      cam.lookAt(aim.set(cam.position.x + fx * cp, cam.position.y + sp, cam.position.z + fz * cp)); fresh = true; return;
    }
    // Pivot at the neck, moved to the right so the view ahead stays open.
    const off = Math.min(clamp(far * .14, .28, .6), far * cam.aspect * .19); head.set(pos.x, seenY + 1.5 * size - crouch * 0.12, pos.z);
    const reset = fresh;
    if (fresh) {
      eye.copy(head);
      distance = far;
      shoulder = off;
      fresh = false;
    } else {
      // Let the camera trail forward motion a little more than strafing.
      const dx = head.x - eye.x, dz = head.z - eye.z;
      const forward = clamp((dx * fx + dz * fz) * Math.exp(-(calm ? 45 : 20) * dt), -0.24, 0.32);
      const lateral = clamp((dz * fx - dx * fz) * Math.exp(-(calm ? 45 : 32) * dt), -0.18, 0.18);
      eye.set(head.x - fx * forward + fz * lateral, eye.y + (head.y - eye.y) * ease(16, dt), head.z - fz * forward - fx * lateral);
    }
    const beside = g.collider.sweep(eye.x, eye.z, eye.x - fz * off * 1.5, eye.z + fx * off * 1.5, seenY + 1.5);
    const room = off * clamp(beside * 1.5 - 0.4, 0, 1);
    shoulder = Math.min(room, shoulder + (room - shoulder) * ease(7, dt));
    const px = eye.x - fz * shoulder, pz = eye.z + fx * shoulder;
    distance += (far * (1 + run * .13) - distance) * ease(5, dt);
    end.set(px - fx * cp * distance, eye.y + .12 - sp * distance, pz - fz * cp * distance);
    const reach = placeCamera(end, 1.3, dt, reset);
    // Retain the chosen bearing as the arm folds. Re-aim at the upper
    // torso when ground or a wall forces the camera above the desired eye.
    const close = 1 - smooth(reach * distance, .25, 2.6);
    aim.set(px, eye.y + .12, pz).lerp(head, close);
    aim.y -= close * .28;
    aim.x += fx * .45 * close;
    aim.z += fz * .45 * close;
    cam.lookAt(aim);
  }

  function walk(dt: number) {
    const i = g.input, tap = !i.x && !i.y;
    const side = tap ? jump.x : i.x, forward = tap ? jump.y : i.y;
    jump.x = jump.y = 0;
    const l = Math.hypot(side, forward), on = l > .06 && !g.photo;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), k = on ? Math.min(1, l) / l : 0;
    const dx = (fx * forward - fz * side) * k, dz = (fz * forward + fx * side) * k, amount = Math.hypot(dx, dz);
    const ox = vel.x, oz = vel.z, speed = Math.hypot(ox, oz);
    const reversing = ox * dx + oz * dz < -.55 * speed * amount;
    if (ground && reversing) runMetres = 0;

    // Two thumbs suffice. Carry a sprint through takeoff and flight only
    // while the stick is held, until landing or a deliberate reversal.
    if (reversing || !on) jump.runGrace = 0;
    if (jump.reset || !on || reversing || (ground && !load)) carrySprint = false;
    if (jump.runGrace > 0 && on && (jump.pressed || jumping)) carrySprint = true;
    const sprinting = i.run || jump.runGrace > 0 || carrySprint;
    jump.runGrace = Math.max(0, jump.runGrace - dt);

    // Start with a push, then build sprint speed over five actual metres.
    // Integrate the response at up to 1/120 s per step without adding
    // collision queries. Keep steering in flight and coast on release.
    const steps = Math.ceil(dt * 120), h = dt / steps;
    travel.set(0, 0, 0);
    for (let n = 0; n < steps; n++) {
      const top = sprinting ? RUN + (SPRINT - RUN) * smooth(runMetres + travel.length(), 0, 5) : slowWalk ? WALK : JOG;
      if (ground && on && speed < .05 && n === 0) vel.set(dx * top * .15, 0, dz * top * .15);
      const prior = vel.length();
      const alignment = prior && amount ? (vel.x * dx + vel.z * dz) / (prior * amount) : 1;
      const grip = ground ? on ? 17 + 6 * smooth(1 - alignment, .1, .9) : 21 : on ? 4.6 : .42;
      const retain = ground && on && !grazing ? .71 * smooth(alignment, -.62, .3) : 0;
      const a = ease(grip, h);
      vel.x += (dx * top - vel.x) * a;
      vel.z += (dz * top - vel.z) * a;
      // Preserve part of the lost speed on a cut. A reversal still
      // brakes through zero instead of spinning in a circle.
      if (retain > 0) {
        const next = vel.length();
        const straight = prior + (top * amount - prior) * a;
        if (next > .01) vel.multiplyScalar(1 + retain * (straight / next - 1));
      }
      if (!on && vel.lengthSq() < .05 ** 2) vel.set(0, 0, 0);
      travel.addScaledVector(vel, h);
    }
    const correction = walkBoundary(g, vel, dt);
    if (correction) {
      yaw = wrap(yaw + correction);
      heading = wrap(heading + correction);
      travel.copy(vel).multiplyScalar(dt);
    }
    // Remember a fresh press through touchdown. Walking off a ledge grants
    // one short grace window, never a second impulse during a jump.
    // An interruption also cancels a buffered landing or an unfinished
    // takeoff. A new press after resuming can arrive before this step.
    if (jump.reset) {
      queued = load = 0;
      jump.reset = false;
    }
    if ((jump.pressed || (i.jump && !held)) && !g.photo) queued = BUFFER;
    jump.pressed = false;
    held = i.jump;
    const edge = queued > 0 && !ground && !jumping && air <= GRACE;
    if (queued > 0 && ground && load === 0) {
      load = LOAD;
      queued = 0;
    }
    const landingIn = timeToGround;
    let flight = dt;
    if (load > 0 || edge) {
      flight = Math.max(0, dt - load);
      load = Math.max(0, load - dt);
      if (load === 0) {
        queued = 0;
        jumping = true;
        ground = false;
        vy = JUMP;
        ascent = RISE;
        air = 0;
        launchY = pos.y;
        launchRun = smooth(Math.max(pace, vel.length()), .12, 2.2);
        leading = legs.sole(0) < legs.sole(1) ? 1 : 0;
        g.emit("jump", .6);
      }
    }
    // Short steps, so a wall is never skipped.
    const parts = Math.max(1, Math.ceil(travel.length() / .16)), sx = pos.x, sy = pos.y, sz = pos.z;
    grazing = false;
    for (let n = 0; n < parts; n++) {
      const x = spot.x = pos.x + travel.x / parts, z = spot.z = pos.z + travel.z / parts;
      g.collider.resolve(spot, RADIUS, pos.y);
      if (pos.y < 1.2 + g.collider.floor(spot.x, spot.z, 0.2)) for (const c of g.collider.dynamic) { const ex = spot.x - c.x, ez = spot.z - c.z, r = c.r + RADIUS, q = ex * ex + ez * ez; if (q < r * r && q > 1e-6) { const e = Math.sqrt(q); spot.x = c.x + (ex / e) * r; spot.z = c.z + (ez / e) * r; } }
      cityLimits(g)?.constrain(spot, 10, pos);
      // Discard the component that pushes into the wall. Keep the rest
      // so the next stride is free to slide along it or turn away.
      const nx = spot.x - x, nz = spot.z - z, q = nx * nx + nz * nz;
      const normal = vel.x * nx + vel.z * nz;
      if (q > 1e-10 && normal < 0) {
        vel.x -= nx * normal / q;
        vel.z -= nz * normal / q;
        grazing = true;
      }
      const y = g.collider.floor(spot.x, spot.z, pos.y, true);
      if (ground) {
        if (y < pos.y - .7) {
          ground = jumping = false;
          vy = air = 0;
          launchRun = smooth(pace, .12, 2.2);
          leading = phase < .5 ? 1 : 0;
        } else pos.y = y;
      }
      pos.x = spot.x; pos.z = spot.z;
    }
    recovery = Math.min(RECOVERY, recovery + dt);
    if (!ground) {
      // Integrate the two halves separately, even if this frame straddles
      // the apex. Releasing early trims the ascent without a velocity cut.
      if (!held) ascent = SHORT_RISE;
      const rise = clamp(vy / ascent, 0, flight);
      pos.y += (vy - .5 * ascent * rise) * rise;
      vy -= ascent * rise;
      const fall = flight - rise;
      pos.y += (vy - .5 * FALL * fall) * fall;
      vy -= FALL * fall;
      air += flight;
      const y = g.collider.floor(pos.x, pos.z, pos.y + .1, true);
      // Anticipate a higher tread before crossing it, for the reaching
      // leg only. Grounding still uses the actual floor under the root.
      const high = Math.max(0, vy), down = Math.min(0, vy);
      const apex = pos.y + high * high / (2 * ascent);
      const ahead = g.collider.floor(pos.x + vel.x * .12, pos.z + vel.z * .12, pos.y + .1, true);
      const landingY = ahead <= apex ? Math.max(y, ahead) : y;
      timeToGround = high / ascent + (down + Math.sqrt(down * down + 2 * FALL * Math.max(0, apex - landingY))) / FALL;
      // A walkable step can enter the capsule while still rising. Use
      // only the height left in this arc when stepping onto it.
      if (pos.y < y && vy >= 0) {
        pos.y = y;
        vy = Math.sqrt(2 * ascent * Math.max(0, apex - y));
      }
      if (pos.y <= y && vy <= 0) {
        impact = clamp(-vy / 8, .2, 1);
        pos.y = y;
        ground = true;
        jumping = false;
        vy = air = recovery = 0;
        crouch = impact * .42;
        g.emit("land", impact);
      }
    }
    // A long frame can span both the end of the buffer and touchdown.
    // Count the time spent airborne, not the rest of the landing frame.
    queued = Math.max(0, queued - (ground && recovery === 0 ? Math.min(dt, landingIn) : dt));
    crouch *= 1 - ease(9, dt);
    // Follow the terrain and long falls, but let the character rise in
    // frame on a jump. First person continues to follow the head.
    const cameraY = !g.firstPerson && !ground && jumping ? pos.y - .57 * Math.max(0, pos.y - launchY) : pos.y;
    seenY += (cameraY - seenY) * (ground ? ease(16, dt) : 1);
    if (Math.abs(cameraY - seenY) > 1.2) seenY = cameraY;
    const mx = pos.x - sx, mz = pos.z - sz;
    strideMetres = Math.min(Math.hypot(mx, mz), SPRINT * dt);
    const real = strideMetres / dt;
    if (!sprinting || !on || (ground && real < .45)) runMetres = Math.max(0, runMetres - 32 * dt);
    else if (ground) runMetres = Math.min(5, runMetres + strideMetres);
    if (ground && recovery > 0 && Math.abs(pos.y - sy) <= .65) {
      // Let the hips follow a step over several frames while the physical
      // root, foot IK and contact shadow stay on the actual tread.
      const look = on && real > .35 ? .30 / Math.hypot(mx, mz) : 0;
      const ahead = look ? g.collider.floor(pos.x + mx * look, pos.z + mz * look, pos.y, true) - pos.y : 0;
      const target = Math.abs(ahead) <= .62 ? ahead * (ahead > 0 ? .38 : .61) : 0;
      stepY += sy - pos.y;
      stepY = clamp(stepY + (target - stepY) * ease(17, dt), -.38, .33);
    } else stepY = 0;
    let turn = 0;
    if (on) {
      const aim = Math.atan2(dx, dz);
      const face = grazing && real > .6 && mx * dx + mz * dz > 0 ? Math.atan2(mx, mz) : aim;
      turn = clamp(wrap(face - heading) * ease(ground ? 16 : 6, dt), -26 * dt, 26 * dt);
      heading = wrap(heading + turn);
    } else if (g.firstPerson) heading = wrap(heading + wrap(yaw - heading) * ease(8, dt));
    const push = ((vel.x - ox) * Math.sin(heading) + (vel.z - oz) * Math.cos(heading)) / dt;
    const effort = .24 + .76 * Math.min(1, Math.max(real, speed) / RUN);
    lead += (clamp(turn / dt * .023, -.27, .27) * effort - lead) * ease(18, dt);
    lean += (clamp(-turn / dt * .034 * effort, -.30, .30) - lean) * ease(13, dt);
    tilt += (clamp(push * .009, -.17, .17) - tilt) * ease(12, dt);
    pace += (real - pace) * ease(24, dt);
    moving += ((on && real > .18 ? 1 : clamp(real / 1.1, 0, 1)) - moving) * ease(on ? 21 : 14, dt);
    g.speed = real < .05 ? 0 : real;
    g.heading = heading;
  }

  let run: ReturnType<typeof createMarkRun> | undefined, onPath = false;
  function resetStride(h: number) {
    heading = yaw = h; pitch = .03; fresh = true; seenY = pos.y;
    vel.set(0,0,0); ground = true; recovery = RECOVERY; jumping = false;
    held = g.input.jump; jump.pressed = false;
    grazing = false;
    runMetres = strideMetres = stepY = lead = 0;
    jump.runGrace = jump.x = jump.y = 0;
    carrySprint = false;
    vy = queued = load = impact = timeToGround = moving = pace = phase = air = 0;
    crouch = lean = tilt = kick = nodYaw = 0;
    for (const foot of feet) foot.locked = false;
  }
  function followMark(dt: number, mark: MarkRun) {
    run ??= createMarkRun(body, clips.parent, mesh, pose, row, at, legs);
    if (!onPath) {
      if (mesh.geometry.userData.selfPortrait) {
        run.capture();
        portrait?.restore();
      }
      onPath = true;
      rider.cancel();
      resetStride(mark.heading);
    }
    // Use the supplied path velocity for cadence. Do not integrate the
    // player's sticks or move the free-roam focus behind the camera.
    const speed = clamp(mark.speed, 0, RUN), turn = wrap(mark.heading - heading);
    lean += (clamp(-turn/dt * .032 * speed/RUN, -.24, .24) - lean) * ease(9,dt);
    tilt += (clamp((speed-pace)/dt * .011, -.16, .16) - tilt) * ease(8,dt);
    heading = yaw = mark.heading;
    pace = speed;
    moving = clamp(speed/1.2,0,1);
    const floor = g.collider.floor(mark.x,mark.z,.15,true);
    animate(dt,run.position.set(mark.x,floor,mark.z));
    run.blend(dt);
    mesh.position.set(mark.x,floor-.005,mark.z);
    mesh.rotation.set(0,heading,0);
    mesh.scale.setScalar(size);
    mesh.visible = material.colorWrite = material.depthWrite = true;
    // The intentional smile also keeps the standing overlay from fighting
    // the push-off, and both shadow and colour on the same portrait LOD.
    mesh.geometry.userData.selfPortrait = .22;
    contact.set(0,mark.x,floor,mark.z,.95);
    run.chest(g.markChest);
  }
  return {
    name: "player",
    update(dt) {
      if (dt <= 0) return;
      if (g.markRun && g.portraitSpace && g.mode==="walk" && !g.selfPortrait && !g.handoff)
        return followMark(dt,g.markRun);
      if (onPath) {
        onPath = false;
        if (g.selfPortrait && !g.selfPortrait.perform) run?.capture();
        mesh.geometry.userData.selfPortrait = 0;
        resetStride(g.heading);
      }
      if (g.mode === "walk" && g.selfPortrait) {
        const mark = g.selfPortrait, floor = g.collider.floor(mark.x, mark.z, .15, true);
        portrait ??= createSelfPortrait(body, clips.parent, pose, at, row, legs);
        rider.cancel();
        mesh.geometry.userData.selfPortrait = portrait.update(g, mark, floor);
        mesh.position.set(mark.x, floor, mark.z);
        mesh.rotation.set(0, mark.heading, 0);
        mesh.scale.setScalar(size);
        mesh.visible = material.colorWrite = material.depthWrite = true;
        contact.set(0, mark.x, floor, mark.z, .95);
        if (g.markChest) run ??= createMarkRun(body, clips.parent, mesh, pose, row, at, legs);
        if (run) {
          if (!mark.perform) run.blend(dt);
          run.chest(g.markChest);
        }
        bones.needsUpdate = true;
        return;
      }
      if (run) { run.dispose(); run = undefined; }
      if (mesh.geometry.userData.selfPortrait) {
        portrait?.restore();
        mesh.geometry.userData.selfPortrait = 0;
      }
      if (g.portraitSpace && g.mode === "walk") {
        mesh.visible = false;
        contact.set(0, 0, -50, 0, 0);
        return;
      }
      if (g.mode === "drive") { mesh.visible = false; contact.set(0, 0, -50, 0, 0); return; }
      if (g.mode === "walk" && !g.handoff) { lookInput(); walk(dt); } else { pos.y = g.collider.floor(pos.x, pos.z, pos.y + 0.3, true); seenY = pos.y; moving = pace = strideMetres = stepY = lead = 0; }
      animate(dt);
      mesh.position.set(pos.x, pos.y - 0.005, pos.z); mesh.rotation.set(0,heading,0);
      mesh.scale.setScalar(size); mesh.visible = true;
      rider.walk(dt);
      contact.set(0, pos.x, g.collider.floor(pos.x, pos.z, pos.y, true), pos.z, ground ? 0.95 : Math.max(0.3, 0.95 - air));
      if (g.mode === "walk" && !g.handoff) shoot(dt);
      // Inside the body only its shadow is left.
      const hide = g.mode === "walk" && (g.firstPerson || g.camera.position.distanceTo(head.set(pos.x, seenY + 1.45, pos.z)) < 0.55); material.colorWrite = material.depthWrite = !hide;
    },
  };
}
