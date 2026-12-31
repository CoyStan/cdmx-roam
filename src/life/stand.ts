import { DataUtils, Euler, Matrix4, Quaternion, Vector3, type DataTexture } from "three";
import type { Body, Clip, Clips } from "./people";

// Each display row keeps two extra calf transforms for shoe vertices. They
// retain the exact heel weights and foot contacts of the original animation.
const stride = 12, size = 22 * stride;
export const displayWidth = (22 + 2) * 3;
// The gestures share the planted idle stance. Receive and wave both
// return to rest, so the food can stay in hand through a wave.
export const gestures: Record<"wave" | "receive" | "laugh", Clip> = {
  wave: { at: 0, n: 14, fps: 8, once: 1 },
  receive: { at: 0, n: 6, fps: 6, once: 1 },
  // Scrub from composed to laughing and back on the photographer's cue.
  laugh: { at: 0, n: 8, fps: 14, once: 1 },
};
type Gesture = keyof typeof gestures;
export function copyCalves(row: Float32Array | Uint16Array, offset = 0) {
  row.copyWithin(offset + size, offset + 15 * stride, offset + 16 * stride);
  row.copyWithin(offset + size + stride, offset + 19 * stride, offset + 20 * stride);
}

/** Retarget a standing pose on the render copy only. All dimensions are
 * model metres. Keep a soft knee on the supporting side, then solve the
 * other leg to its original ankle while the pelvis shifts across. */
export function standing(body: Body) {
  const bind = Array.from({ length: 22 }, (_, j) => new Vector3().fromArray(body.joints, j * 3));
  const at = bind.map(p => p.clone()), rot = bind.map(() => new Quaternion());
  const mat = new Matrix4(), angles = new Euler(0, 0, 0, "YXZ");
  const a = new Vector3(), d = new Vector3(), pole = new Vector3(), spin = new Quaternion();
  function align(j: number, end: number) {
    a.subVectors(bind[end], bind[j]).normalize();
    d.subVectors(at[end], at[j]).normalize();
    rot[j].setFromUnitVectors(a, d);
  }
  function bone(j: number, end: number, x: number, y: number, z: number) {
    at[end].set(x, y, z).setLength(bind[j].distanceTo(bind[end])).add(at[j]);
    align(j, end);
  }
  function read(row: Float32Array, j: number) {
    const i = j * stride;
    mat.set(row[i], row[i + 1], row[i + 2], row[i + 3], row[i + 4], row[i + 5], row[i + 6], row[i + 7],
      row[i + 8], row[i + 9], row[i + 10], row[i + 11], 0, 0, 0, 1);
    at[j].copy(bind[j]).applyMatrix4(mat);
    rot[j].setFromRotationMatrix(mat).normalize();
  }
  function write(row: Float32Array, j: number, blend: number) {
    mat.makeRotationFromQuaternion(rot[j]);
    mat.setPosition(a.copy(bind[j]).applyQuaternion(rot[j]).negate().add(at[j]));
    const m = mat.elements;
    for (let k = 0; k < 12; k++) {
      const i = stride * j + k;
      row[i] += blend * (m[(k % 4) * 4 + (k >> 2)] - row[i]);
    }
  }
  return (row: Float32Array, blend: number, shift: number, action?: Gesture, phase = 0) => {
    if (!blend) return;
    for (const j of [12, 13, 16, 20]) read(row, j);
    const hip = at[0].lerpVectors(at[16], at[20], .5);
    hip.x += shift;
    hip.z += .016;
    hip.y = Infinity;
    rot[0].setFromAxisAngle(a.set(0, 0, 1), shift * .46);
    for (const j of [14, 18]) {
      const delta = at[j].subVectors(bind[j], bind[0]).applyQuaternion(rot[0]);
      const foot = at[j + 2], length = bind[j].distanceTo(bind[j + 1]) + bind[j + 1].distanceTo(bind[j + 2]) - .003;
      const dx = hip.x + delta.x - foot.x, dz = hip.z + delta.z - foot.z;
      hip.y = Math.min(hip.y, foot.y - delta.y + Math.sqrt(Math.max(0, length * length - dx * dx - dz * dz)));
    }
    // Intersect the thigh and shin reaches in a forward-facing knee plane.
    for (const j of [14, 18]) {
      const thigh = at[j].add(hip), foot = at[j + 2], upper = bind[j].distanceTo(bind[j + 1]), lower = bind[j + 1].distanceTo(bind[j + 2]);
      const length = d.subVectors(foot, thigh).length();
      d.normalize();
      const along = (upper * upper - lower * lower + length * length) / (2 * length);
      pole.set(j === 14 ? .17 : -.17, 0, 1);
      pole.addScaledVector(d, -pole.dot(d)).normalize();
      at[j + 1].copy(thigh).addScaledVector(d, along).addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - along * along)));
      align(j, j + 1);
      align(j + 1, j + 2);
    }
    // The hand arrives ahead of the laugh. Leave the final two keys
    // for the breath to lift the shoulders without pumping the elbow.
    const laugh = action === "laugh" ? phase : 0;
    const reach = Math.min(1, laugh / .75), breath = Math.max(0, 4*laugh-3);
    // Keep some counterbalance in the upper spine and retain camera yaw.
    for (let j = 1; j <= 3; j++) {
      at[j].subVectors(bind[j], bind[j - 1]).applyQuaternion(rot[j - 1]).add(at[j - 1]);
      rot[j].setFromEuler(angles.set(-.025 + .115*laugh - .061*breath, shift * .8 - .138*laugh, shift * .26 - .086*laugh));
    }
    for (const j of [4, 8, 12]) at[j].subVectors(bind[j], bind[3]).applyQuaternion(rot[3]).add(at[3]);
    angles.setFromQuaternion(rot[12], "YXZ");
    rot[12].setFromEuler(angles.set(-.12 + angles.x * .22, angles.y, angles.z * .25));
    at[13].subVectors(bind[13], bind[12]).applyQuaternion(rot[12]).add(at[12]);
    angles.setFromQuaternion(rot[13], "YXZ");
    rot[13].setFromEuler(angles.set(angles.x * .68 + .045, angles.y, angles.z * .4));
    if (action) {
      const beat = Math.sin(Math.PI * phase);
      if (action === "receive") { angles.x += .22*beat; angles.y += .08*beat; }
      else if (action === "laugh") {
        angles.x -= .086*laugh + .11*breath;
        angles.y *= 1-.8*reach;
        angles.z -= .193*laugh;
      } else { angles.x -= .045*beat; angles.z += .098*beat; }
      rot[13].setFromEuler(angles);
    }
    for (const j of [5, 9]) {
      const sign = j === 5 ? 1 : -1;
      bone(j - 1, j, sign, -.16 + (.16 - sign*.06)*laugh + .072*breath, -.075);
      if (action === "laugh" && j === 9) {
        // Swing the right wrist out first, then back toward her collar.
        // A straight interpolation would pull the fingers through her ribs.
        const bend = .24 + 2.21*reach, inward = 1.30*reach*reach;
        bone(j, j + 1, -.22 + .105*reach, -1, -.16 + .62*reach);
        bone(j + 1, j + 2, Math.sin(bend)*Math.sin(inward) - .025*(1-reach), -Math.cos(bend), Math.sin(bend)*Math.cos(inward));
      } else if (action && action !== "laugh" && j === 5) {
        // Reach from the elbow, palm forward. Keep the returning hand
        // outside the thigh so a hanging bag clears the leg.
        const take = action === "receive" ? Math.sin(Math.PI * phase) : 0;
        bone(j, j + 1, .22 - .16*take, -1 + .38*take, .14 + .62*take);
        bone(j + 1, j + 2, .19 - .26*take, -.92 + .83*take, .53 + .46*take);
      } else if (action === "wave") {
        // Bring the forearm up in front, clearing the face. Two wrist
        // beats are enough to read against a busy street.
        const up = Math.min(1, phase*4, (1-phase)*4);
        const swing = Math.sin((phase-.25)*Math.PI*7)*up;
        const elbow = .21 + 1.04*up, palm = .24 + 2.68*up;
        bone(j, j + 1, -Math.sin(elbow), -Math.cos(elbow), -.16 + .52*up);
        bone(j + 1, j + 2, -.025 - .16*up + .38*swing, -Math.cos(palm), Math.sin(palm));
      } else {
        bone(j, j + 1, sign * (body.woman ? .22 : .18), -1, -.16);
        bone(j + 1, j + 2, sign * .025, -1, .285 + sign * .042);
      }
      rot[j + 2].copy(rot[j + 1]).premultiply(spin.setFromAxisAngle(a.set(1, 0, 0), -.045));
      if (j === 9 && laugh) {
        // Let the fingertips settle across the chest, below the chin.
        d.set(-.019,-.086,.133).applyQuaternion(rot[j+2]).normalize();
        a.set(.89,.45,-.09).normalize();
        spin.setFromUnitVectors(d,a);
        rot[j+2].slerp(spin.multiply(rot[j+2]), reach);
      }
    }
    for (let j = 0; j < 20; j++) if (j !== 16 && j !== 17) write(row, j, blend);
  };
}

// Process the two free-standing takes once when building the display atlas.
// Conversation, work, walking, and the source/contact atlases stay intact.
export function dressStanding(texture: DataTexture, rows: Record<string, number>, clips: Clips, bodies: Body[], actions = false) {
  const image = texture.image, src = image.data as Uint16Array, width = displayWidth * bodies.length;
  const names = actions ? Object.keys(gestures) as Gesture[] : [];
  let height = image.height;
  for (const name of names) {
    rows[name] = height;
    height += gestures[name].n + 1;
  }
  const out = new Uint16Array(width * 4 * height), row = new Float32Array(displayWidth * 4);
  bodies.forEach((body, k) => {
    const relax = standing(body), phases = new Map<number, number>();
    for (const role of ["idle", "wait"]) {
      const name = (body.woman ? "f-" : "") + role, n = clips.list[name].n;
      for (let i = 0; i <= n; i++) phases.set(rows[name] + i, .026 * Math.sin(2 * Math.PI * (i % n) / n));
    }
    for (let y = 0; y < image.height; y++) {
      const from = y * image.width * 4 + k * size, to = (y * bodies.length + k) * row.length;
      out.set(src.subarray(from, from + size), to);
      copyCalves(out, to);
      const shift = phases.get(y);
      if (shift === undefined) continue;
      for (let i = 0; i < size; i++) row[i] = DataUtils.fromHalfFloat(src[from + i]);
      relax(row, 1, shift);
      for (let i = 0; i < size; i++) out[to + i] = DataUtils.toHalfFloat(row[i]);
    }
    const idle = body.woman ? "f-idle" : "idle";
    for (const name of names) {
      const n = gestures[name].n;
      for (let i = 0; i <= n; i++) {
        const phase = i / n, frame = Math.round(phase * clips.list[idle].n);
        const from = (rows[idle] + frame) * image.width * 4 + k * size;
        const to = ((rows[name] + i) * bodies.length + k) * row.length;
        out.set(src.subarray(from, from + size), to);
        copyCalves(out, to);
        for (let j = 0; j < size; j++) row[j] = DataUtils.fromHalfFloat(src[from + j]);
        relax(row, 1, name === "laugh" ? .012*phase : .021 * Math.sin(2 * Math.PI * phase), name, phase);
        for (let j = 0; j < size; j++) out[to + j] = DataUtils.toHalfFloat(row[j]);
      }
    }
  });
  image.width = width;
  image.height = height;
  image.data = out;
}
