// Bodies, clips and the material shared by the player and the crowd. A pose is
// one row of a texture: 22 joints, three texels each, the rows of a 3x4 matrix.
import { BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, Quaternion, RGBAFormat, SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3, type IUniform } from "three";
import { MOM, wardrobeFragment, wardrobeVertex } from "./wardrobe";
import { portrait, portraitFragment, portraitVertex } from "./portrait";
import { wetness } from "../sky/wet";
import { dress, env, denim } from "../core/env";
import { asset } from "../core/asset";
import { readPack } from "../core/pack";

export const JOINTS = 22;
export const JOINT = { pelvis: 0, spine1: 1, spine2: 2, spine3: 3, armL: 5, foreL: 6, armR: 9, foreR: 10, neck: 12, head: 13, thighL: 14, calfL: 15, footL: 16, toeL: 17, thighR: 18, calfR: 19, footR: 20, toeR: 21 } as const;
export type Clip = { at: number; n: number; fps: number; speed?: number; steps?: [number, number]; once?: number };
export type Body = { id: string; woman: boolean; scale: number; hip: number; joints: number[]; top: number[]; bottom: number[]; pack?: boolean; bump?: boolean; lods: [number, number, number, number][] };
/** A scene may drive the original rig, returning its smile strength. */
export type LivePose = (body: Body, parent: number[], size: number, pose: Float32Array,
  row: Float32Array, at: Float32Array<ArrayBuffer>) => number;
type BodyArrays = { ao?: Uint8Array; lite?: Uint16Array; pos: Int16Array; nor: Int8Array; uv: Uint16Array; jn: Uint8Array; wt: Uint8Array; kd: Uint8Array; ix: Uint16Array };

// The vendor, player and walkers read the same immutable source packs.
// Geometry objects and pose buffers are still private to each consumer.
let sharing = false;
let clips: Promise<Clips> | undefined;
let crowd: ReturnType<typeof unpackBodies> | undefined;
export function shareBootPeople(on: boolean) {
  sharing = on;
  if (!on) { clips = undefined; crowd = undefined; }
}

export class Clips {
  constructor(readonly parent: number[], readonly list: Record<string, Clip>, private q: Int16Array, private h: Int16Array) {}
  static load() {
    if (!sharing) return Clips.unpack();
    return clips ??= Clips.unpack().catch(error => { clips = undefined; throw error; });
  }
  private static async unpack() { const { meta, arrays } = await readPack<{ q: Int16Array; h: Int16Array }>("people/clips.bin"); return new Clips(meta.parent, meta.clips, arrays.q, arrays.h); }
  seconds(name: string) { const c = this.list[name]; return c.n / c.fps; }
  /** Turns (22 quaternions) and hip travel at a frame, blended into `out` with weight w: out = mix(out, clip, w). */
  sample(name: string, frame: number, out: Float32Array, w = 1) {
    const c = this.list[name], f = c.once ? Math.min(c.n, Math.max(0, frame)) : ((frame % c.n) + c.n) % c.n, i = Math.min(c.n - 1, Math.floor(f)), k = f - i, a = (c.at + i) * JOINTS * 4, b = a + JOINTS * 4, q = this.q, h = this.h, S = 1 / 32767;
    for (let j = 0; j < JOINTS * 4; j += 4) {
      let x = (q[a + j] * (1 - k) + q[b + j] * k) * S, y = (q[a + j + 1] * (1 - k) + q[b + j + 1] * k) * S, z = (q[a + j + 2] * (1 - k) + q[b + j + 2] * k) * S, v = (q[a + j + 3] * (1 - k) + q[b + j + 3] * k) * S;
      if (w < 1) { const s = x * out[j] + y * out[j + 1] + z * out[j + 2] + v * out[j + 3] < 0 ? -w : w, o = 1 - w; x = x * s + out[j] * o; y = y * s + out[j + 1] * o; z = z * s + out[j + 2] * o; v = v * s + out[j + 3] * o; }
      const l = 1 / (Math.hypot(x, y, z, v) || 1); out[j] = x * l; out[j + 1] = y * l; out[j + 2] = z * l; out[j + 3] = v * l;
    }
    const t = JOINTS * 4, u = (c.at + i) * 3; for (let j = 0; j < 3; j++) out[t + j] = out[t + j] * (1 - w) + ((h[u + j] * (1 - k) + h[u + 3 + j] * k) / 16384) * w;
  }
}
export const newPose = () => { const p = new Float32Array(JOINTS * 4 + 3); for (let j = 0; j < JOINTS; j++) p[j * 4 + 3] = 1; return p; };

const P = new Float32Array(JOINTS * 3), q = new Quaternion(), v = new Vector3();
/** Writes the skinning matrices of a pose, 12 numbers per joint, and leaves the joint positions in `at`. */
export function solve(body: Body, parent: number[], pose: Float32Array, out: Float32Array, start = 0, at = P) {
  const r = body.joints, t = JOINTS * 4;
  for (let j = 0; j < JOINTS; j++) {
    const p = parent[j];
    if (p < 0) { at[0] = r[0] + pose[t] * body.hip; at[1] = r[1] + pose[t + 1] * body.hip; at[2] = r[2] + pose[t + 2] * body.hip; }
    else { v.set(r[j * 3] - r[p * 3], r[j * 3 + 1] - r[p * 3 + 1], r[j * 3 + 2] - r[p * 3 + 2]).applyQuaternion(q.set(pose[p * 4], pose[p * 4 + 1], pose[p * 4 + 2], pose[p * 4 + 3])); at[j * 3] = at[p * 3] + v.x; at[j * 3 + 1] = at[p * 3 + 1] + v.y; at[j * 3 + 2] = at[p * 3 + 2] + v.z; }
    const x = pose[j * 4], y = pose[j * 4 + 1], z = pose[j * 4 + 2], w = pose[j * 4 + 3], o = start + j * 12, bx = r[j * 3], by = r[j * 3 + 1], bz = r[j * 3 + 2];
    const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w), d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w), g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), i = 1 - 2 * (x * x + y * y);
    out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = at[j * 3] - a * bx - b * by - c * bz;
    out[o + 4] = d; out[o + 5] = e; out[o + 6] = f; out[o + 7] = at[j * 3 + 1] - d * bx - e * by - f * bz;
    out[o + 8] = g; out[o + 9] = h; out[o + 10] = i; out[o + 11] = at[j * 3 + 2] - g * bx - h * by - i * bz;
  }
}

function gait(clips: Clips, body: Body, name: string) {
  const c = clips.list[name], [left, right] = c.steps!;
  const split = (right - left + 1) % 1;
  return {
    // Tune the cadence at each speed, keeping the gait distance-driven.
    stride: c.speed! * body.hip * body.scale * clips.seconds(name) * (name === "sprint" ? 0.86 : name === "f-run" ? 0.9 : 1.065),
    sample(phase: number, pose: Float32Array, weight: number) {
      const frame = phase < 0.5 ? left + 2 * phase * split : left + split + (2 * phase - 1) * (1 - split);
      // The light run leads its marked contact by five percent of a cycle.
      clips.sample(name, (frame - (name === "f-run" ? 0.05 : 0)) * c.n, pose, weight);
    },
  };
}

/** Adjacent clips share two equal distance intervals, each starting on a footfall. */
export function gaitPair(clips: Clips, body: Body, from: string, to: string) {
  const a = gait(clips, body, from), b = gait(clips, body, to);
  const stride = (w: number) => a.stride + w * (b.stride - a.stride);
  function sample(phase: number, w: number, pose: Float32Array) {
    if (w < 1) a.sample(phase, pose, 1);
    if (w > 0) b.sample(phase, pose, w);
  }

  return { stride, sample };
}

/** Measure each sole on the blended pose using the same weighted
 * skin matrices as the shader, including the calf's influence on the heel. */
export function playerLegs(geometry: BufferGeometry, pose: Float32Array, at: Float32Array, row: Float32Array) {
  const { position, aKind, aJoint, aWeight } = geometry.attributes;
  // Cache the weighted bind positions and the Y row offsets once.
  const shoes: number[][] = [[], []];
  for (let i = 0; i < aKind.count; i++) {
    if (aKind.getX(i) !== 4) continue;
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const shoe = shoes[x > 0 ? 0 : 1], start = shoe.length;
    shoe.push(0);
    for (let k = 0; k < 4; k++) {
      const w = aWeight.getComponent(i, k);
      if (w) shoe.push(aJoint.getComponent(i, k) * 12 + 4, x * w, y * w, z * w, w);
    }
    shoe[start] = shoe.length;
  }
  function sole(side: number) {
    const shoe = shoes[side];
    let min = Infinity;
    for (let i = 0; i < shoe.length;) {
      const end = shoe[i++];
      let h = 0;
      for (; i < end; i += 5) {
        const o = shoe[i];
        h += shoe[i + 1] * row[o] + shoe[i + 2] * row[o + 1] + shoe[i + 3] * row[o + 2] + shoe[i + 4] * row[o + 3];
      }
      min = Math.min(min, h);
    }
    return min;
  }

  // Two-bone IK in model space. Keep the foot orientation (and hence the
  // ankle-to-toe vector), both segment lengths and the authored knee plane.
  const hip = new Vector3(), upper = new Vector3(), lower = new Vector3(), axis = new Vector3();
  const pole = new Vector3(), target = new Vector3(), delta = new Quaternion(), turn = new Quaternion();
  function aim(j: number, from: Vector3, to: Vector3) {
    delta.setFromUnitVectors(from.normalize(), to.normalize());
    turn.fromArray(pose, j * 4).premultiply(delta).normalize().toArray(pose, j * 4);
  }
  function shift(thigh: number, dx: number, dy: number, dz: number) {
    const i = thigh * 3;
    hip.fromArray(at, i);
    upper.fromArray(at, i + 3).sub(hip);
    lower.fromArray(at, i + 6).sub(hip).sub(upper);
    const a = upper.length(), b = lower.length();
    axis.addVectors(upper, lower).normalize();
    pole.copy(upper).addScaledVector(axis, -upper.dot(axis));
    // At full extension the bend direction is poorly defined.
    if (pole.lengthSq() < 0.0001) pole.set(0, 0, 1).applyQuaternion(turn.fromArray(pose, thigh * 4));
    axis.set(dx, dy, dz).add(upper).add(lower);
    const d = Math.min(a + b, Math.max(Math.abs(a - b) + 1e-5, axis.length()));
    axis.normalize();
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (d * d + a * a - b * b) / (2 * d);
    target.copy(axis).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    axis.multiplyScalar(d).sub(target);
    aim(thigh, upper, target);
    aim(thigh + 1, lower, axis);
  }
  // Retarget the lower body independently of the low, flexed source hips.
  // Sample the height of the shoe as it rolls from heel to toe in bind
  // space. Planting still checks the actual skinned sole after blending.
  function gait(body: Body) {
    const bind = Array.from({ length: JOINTS }, (_, j) => new Vector3().fromArray(body.joints, j * 3));
    const { pelvis, thighL, thighR, calfL, footL } = JOINT;
    const shin = bind[calfL].distanceTo(bind[footL]), thigh = bind[thighL].distanceTo(bind[calfL]), length = thigh + shin;
    const heel = new Float32Array(41);
    for (let i = 0; i < aKind.count; i++) {
      if (aKind.getX(i) !== 4 || position.getX(i) < 0) continue;
      const y = bind[footL].y - position.getY(i), z = position.getZ(i) - bind[footL].z;
      for (let k = 0; k < heel.length; k++) {
        const angle = (k - 8) / 25;
        heel[k] = Math.max(heel[k], y * Math.cos(angle) + z * Math.sin(angle));
      }
    }
    const ramp = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    const ankle = new Vector3(), knee = new Vector3(), xAxis = new Vector3(1, 0, 0);
    function align(j: number, from: Vector3, to: Vector3) {
      upper.subVectors(bind[j + 1], bind[j]).normalize();
      lower.subVectors(to, from).normalize();
      delta.setFromUnitVectors(upper, lower).toArray(pose, 4 * j);
    }
    return (phase: number, stride: number, run: number, sprint: number) => {
      // A walk vaults over the supporting leg. Running reverses the arc,
      // compressing at mid-stance and reaching its high point in flight.
      const span = Math.min(.55, length * (.98 - .13 * run + .04 * sprint) / stride);
      const mid = span * (.43 - .067 * run - .04 * sprint);
      const wave = Math.sin(2 * Math.PI * (phase - mid)) ** 2;
      const drop = Math.min(.066, (stride * mid) ** 2 / (2 * length));
      // Compensate for pelvic roll at the weight-bearing hip. Blend the
      // two offsets continuously so changing sides cannot pop the root.
      turn.fromArray(pose);
      const left = hip.subVectors(bind[thighL], bind[pelvis]).applyQuaternion(turn).y;
      const right = hip.subVectors(bind[thighR], bind[pelvis]).applyQuaternion(turn).y;
      const balance = .5 + .5 * Math.cos(2 * Math.PI * (phase - mid));
      const y = length + heel[8] + .009 - (right + (left - right) * balance)
        - length * (.003 + .028 * run) + wave * ((.048 + .022 * sprint) * run - drop * (1 - run));
      pose[JOINTS * 4 + 1] = (y - bind[pelvis].y) / body.hip;
      for (let side = 0; side < 2; side++) {
        const j = side ? JOINT.thighR : JOINT.thighL, sign = side ? -1 : 1;
        hip.subVectors(bind[j], bind[pelvis]).applyQuaternion(turn.fromArray(pose));
        hip.x += bind[pelvis].x + pose[JOINTS * 4] * body.hip;
        hip.y += y;
        hip.z += bind[pelvis].z + pose[JOINTS * 4 + 2] * body.hip;
        const t = (phase + side * .5) % 1, u = Math.max(0, (t - span) / (1 - span));
        const roll = ramp((t / span - .54) / .65) * (1 - ramp((u - .23) / .56));
        const strike = 1 - ramp(t / (.24 * span)) + ramp((u - .56) / .32);
        const pitch = (.76 + .23 * run) * roll - (.245 - .195 * sprint) * strike;
        turn.setFromAxisAngle(xAxis, pitch);
        turn.toArray(pose, (j + 2) * 4);
        turn.toArray(pose, (j + 3) * 4);
        const h = 8 + pitch * 25, k = Math.floor(h);
        const lift = Math.sin(Math.PI * u) ** 2 * (.05 + .18 * run + .083 * sprint) * (1.36 - .72 * u);
        // Toe travel cancels world travel during support. The swing has
        // the same velocity at either end, including across the loop seam.
        const follow = stride * (1 - span) * u * (1 - u) * (1 - 2 * u);
        const reach = .12 + .085 * run + .045 * sprint;
        const toe = stride * (mid - Math.min(t, span) + span * ramp(u)) - reach * Math.tanh(follow / reach);
        target.subVectors(bind[j + 3], bind[j + 2]);
        const toeOffset = target.z;
        const z = toe + toeOffset - target.applyQuaternion(turn).z;
        ankle.set(sign * (.075 - .022 * run), heel[k] + (heel[k + 1] - heel[k]) * (h - k) + .009 + lift, bind[pelvis].z + z);
        axis.subVectors(ankle, hip);
        // Soften the reach limit to avoid snapping into extension as
        // the foot comes forward. Keep the running knee folded in swing.
        const flex = .002 + run * (.068 * ramp(u / .23) * (1 - ramp((u - .63) / .34)));
        const limit = length - flex;
        const slack = limit - axis.length();
        const d = limit - .5 * (slack + Math.hypot(slack, .004));
        axis.normalize();
        pole.set(sign * .13, 0, 1);
        pole.addScaledVector(axis, -pole.dot(axis)).normalize();
        const along = (d * d + thigh * thigh - shin * shin) / (2 * d);
        knee.copy(hip).addScaledVector(axis, along).addScaledVector(pole, Math.sqrt(Math.max(0, thigh * thigh - along * along)));
        ankle.copy(hip).addScaledVector(axis, d);
        align(j, hip, knee);
        align(j + 1, knee, ankle);
      }
      return span;
    };
  }
  return { sole, shift, gait };
}

/** Allocate the layout only. crowdAtlas writes each corrected pose and its loop seam. */
export function allocateBoneAtlas(clips: Clips, bodies: Body[], names: (b: Body) => string[]) {
  const first = names(bodies[0]), rows: Record<string, number> = {}; let H = 0;
  first.forEach((_, i) => { const n = Math.max(...bodies.map((b) => clips.list[names(b)[i]].n)) + 1; for (const b of bodies) rows[names(b)[i]] = H; H += n; });
  const W = JOINTS * 3 * bodies.length, data = new Uint16Array(W * H * 4);
  const t = new DataTexture(data, W, H, RGBAFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return { texture: t, rows };
}
export function poseTexture() { const t = new DataTexture(new Float32Array(JOINTS * 12), JOINTS * 3, 1, RGBAFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; return t; }

const sheets = new Map<string, Promise<Texture>>();
export function sheet(name: string, color: boolean, aniso = 4, mobile = false): Promise<Texture> {
  const file = `people/${name}${mobile ? "_half" : ""}.webp`;
  const key = `${file}|${color ? 1 : 0}|${aniso}`;
  const cached = sheets.get(key);
  if (cached) return cached;
  const p = new TextureLoader().loadAsync(asset(file)).then((t) => {
    t.flipY = false; t.anisotropy = aniso; t.minFilter = LinearMipmapLinearFilter; if (color) t.colorSpace = SRGBColorSpace;
    return t;
  });
  p.catch(() => { sheets.delete(key); });
  sheets.set(key, p);
  return p;
}
export function loadBodies(file: string) {
  if (!sharing || file !== "crowd") return unpackBodies(file);
  return crowd ??= unpackBodies(file).catch(error => { crowd = undefined; throw error; });
}
async function unpackBodies(file: string) {
  const { meta, arrays: a } = await readPack<BodyArrays>(`people/${file}.bin`);
  const geometry = ([v0, vn, i0, ni]: number[]) => {
    const g = new BufferGeometry(), pos = new Float32Array(vn * 3); for (let i = 0; i < vn * 3; i++) pos[i] = a.pos[v0 * 3 + i] / 8192;
    g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("normal", new BufferAttribute(a.nor.slice(v0 * 3, (v0 + vn) * 3), 3, true)); g.setAttribute("uv", new BufferAttribute(a.uv.slice(v0 * 2, (v0 + vn) * 2), 2, true));
    g.setAttribute("aJoint", new BufferAttribute(a.jn.slice(v0 * 4, (v0 + vn) * 4), 4)); g.setAttribute("aWeight", new BufferAttribute(a.wt.slice(v0 * 4, (v0 + vn) * 4), 4, true)); g.setAttribute("aKind", new BufferAttribute(a.kd.slice(v0, v0 + vn), 1));
    g.setAttribute("aOcclusion", new BufferAttribute(a.ao?.slice(v0, v0 + vn) ?? new Uint8Array(vn).fill(255), 1, true));
    if (a.lite) {
      const indices = new Uint16Array(ni + a.lite.length);
      indices.set(a.ix.subarray(i0, i0 + ni));
      indices.set(a.lite, ni);
      g.setIndex(new BufferAttribute(indices, 1));
      g.userData = { full: ni, lite: a.lite.length, woman: meta.woman, body: meta };
      g.setDrawRange(0, ni);
    } else g.setIndex(new BufferAttribute(a.ix.slice(i0, i0 + ni), 1));
    return g;
  };
  return { meta, geometry };
}

/** Four texels per person: rowA rowB blend column | top tint, flags | bottom tint, hair | bag tint, skin. Flags: 1 phone, 2 bag, 4 riding, 8 helmet view. */
export const SELF = 16;
export type Look = { shirt?: boolean; bones: IUniform<Texture | null>; size: IUniform<Vector2>; self: IUniform<Texture | null>; mask: IUniform<Texture | null> };
const vertexPars = (crowd: boolean) => /* glsl */ `
attribute vec4 aJoint, aWeight; attribute float aKind, aOcclusion;
varying float vCavity;
${crowd ? "" : portraitVertex}
uniform highp sampler2D uBones, uSelf; uniform vec2 uBonesSize;
flat varying float vKind; flat varying vec4 vTintA, vTintB, vTintC;
vec4 self0, self1;
void self(int id){
  ivec2 at = ivec2((id % 32) * 4, id / 32);
  self0 = texelFetch(uSelf, at, 0); self1 = texelFetch(uSelf, at + ivec2(1, 0), 0);
  vTintA = self1; vTintB = texelFetch(uSelf, at + ivec2(2, 0), 0); vTintC = texelFetch(uSelf, at + ivec2(3, 0), 0); vKind = aKind; vCavity = aOcclusion;
}
mat4 joints(float row){
  vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  for (int i = 0; i < 4; i++) { float w = aWeight[i]; if (w <= 0.) continue; float j = aJoint[i];
    ${crowd ? "" : "#ifndef USE_BATCHING"}
    if (aKind == 4. || position.y < .18) { if (j == 15.) j = 22.; else if (j == 19.) j = 23.; }
    ${crowd ? "" : "#endif"}
    float x = j * 3. + self0.w;
    ${crowd ? "vec2 s = 1. / uBonesSize; float y = row * s.y; a += w * textureLod(uBones, vec2((x + .5) * s.x, y), 0.); b += w * textureLod(uBones, vec2((x + 1.5) * s.x, y), 0.); c += w * textureLod(uBones, vec2((x + 2.5) * s.x, y), 0.);"
    : "ivec2 k = ivec2(int(x + .5), 0); a += w * texelFetch(uBones, k, 0); b += w * texelFetch(uBones, k + ivec2(1, 0), 0); c += w * texelFetch(uBones, k + ivec2(2, 0), 0);"} }
  return transpose(mat4(a, b, c, vec4(0., 0., 0., 1.)));
}
mat4 body(){
  mat4 m = joints(self0.x); if (self0.z > .002) { mat4 n = joints(self0.y); m = m * (1. - self0.z) + n * self0.z; } return m;
}
${crowd ? wardrobeVertex : ""}
bool folded(){
  int f = int(self1.w + .5);
  ${crowd ? `if (f == ${MOM} && aKind == 3.) return true;` : ""}
  return (aKind > 6.5 && aKind < 7.5 && (f & 1) == 0) || (aKind > 7.5 && aKind < 8.5 && (f & 2) == 0);
}
`;
const whose = "\n#ifdef USE_BATCHING\n self(int(getIndirectIndex(gl_DrawID)));\n#else\n self(0);\n#endif\n mat4 pm = body();";
export function peopleMaterials(look: Look, crowd: boolean, map: Texture, bump?: Texture) {
  const player = crowd ? null : portrait();
  const protagonist = !crowd && look.shirt;
  const transform = `vec3 transformed = folded() ? vec3(0.) : (pm * vec4(${crowd ? "dressedPosition()" : "detailPosition(self1.w)"}, 1.)).xyz;`;
  const uniforms = { uDenim: look.shirt ? denim : { value: 0 }, ...player?.uniforms, uDamp: wetness, uBones: player?.display ?? look.bones, uBonesSize: look.size, uSelf: look.self, uMask: look.mask };
  const key = crowd ? "life-crowd" : protagonist ? "life-player" : "life-solo";
  const m = dress(new MeshStandardMaterial({ map, side: DoubleSide, roughness: 1, metalness: 0, ...(bump ? { normalMap: bump, normalScale: new Vector2(0.8, 0.8) } : {}) }), bump ? key+"-n" : key, (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + vertexPars(crowd))
      .replace("#include <beginnormal_vertex>", whose + "\nvec3 objectNormal = normalize(mat3(pm) * normal);")
      .replace("#include <begin_vertex>", transform);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      ${crowd ? wardrobeFragment : portraitFragment}
      varying float vCavity;
      uniform float uDamp, uDenim;
      uniform sampler2D uMask; flat varying float vKind; flat varying vec4 vTintA, vTintB, vTintC; float lifeRough, lifeSkin;`)
      .replace("#include <map_fragment>", `
        vec4 tx = texture2D(map, vMapUv); vec3 mk = texture2D(uMask, vMapUv).rgb; int kd = int(vKind + .5); lifeRough = .91; lifeSkin = 0.;
        ${crowd ? `
        float crowdRange2 = dot(vRay.xz, vRay.xz);
        if (crowdRange2 > 92.*92. && fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))))
            < smoothstep(92.*92., 105.*105., crowdRange2)) discard;` : ""}
        float spec = .43, glint = 0., thin = 0.;
        ${protagonist ? `
        if (vTintA.w >= 8. && (kd >= 12 || kd == 5 || (kd == 0 && vBind.y > uFace.x-.13))) discard;
        vec3 jacket = uDenim > .5 ? vec3(.062,.067,.076) : vTintA.rgb;
        ` : ""}
        if (kd == 3) { vec2 px = vMapUv * vec2(textureSize(uMask, 0)); float lod = .5 * log2(max(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))), 1.)); if (mk.r * (1. + lod * .3) < .42) discard; tx.rgb *= vTintB.w * 1.28; lifeRough = .76; spec = .21; }
        else if (kd == 10) { tx.rgb = vec3(.012,.006,.004) + .87*tx.rgb; lifeRough = .77; spec = .14; }
        ${protagonist ? `
        else if (kd == 1) {
          float grain = clamp(mix(1.,dot(tx.rgb,vec3(.46,1.34,.2)),mk.g),.5,1.45);
          tx.rgb = outerwear(jacket,grain);
          lifeRough = .84;
        }
        else if (kd == 2) tx.rgb *= vec3(.76,.7,.68);
        else if (kd >= 11) {
          tx.rgb = sRGBTransferEOTF(vec4(vMapUv,vCavity,1.)).rgb;
          lifeRough = kd == 12 ? .17 : kd == 14 ? .28 : kd == 13 ? .72 : .58;
          spec = kd == 12 ? .92 : kd == 14 ? 1. : .54;
          if (kd == 12) {
            // A cream pinstripe under the clear coat. End just behind
            // the ear pieces and soften it as it drops below one pixel.
            float band = vBind.y-uFace.x+.021-.11*abs(vBind.x);
            float aa = clamp(fwidth(band)*.62,.001,.022);
            float ink = (1.-smoothstep(.007-aa,.007+aa,abs(band)))
              * (1.-smoothstep(.004,.025,vBind.z)) * min(1.,.01/aa);
            tx.rgb = mix(tx.rgb,vec3(.98,.83,.55),ink);
          }
        }` : `
        else if (kd == 1) tx.rgb = mix(tx.rgb, tx.rgb * 2. * vTintA.rgb, mk.g);
        else if (kd == 2) tx.rgb = mix(tx.rgb, tx.rgb * 2. * vTintB.rgb, mk.g);`}
        else if (kd == 8) { tx.rgb = mix(tx.rgb, tx.rgb * 2. * vTintC.rgb, mk.g); lifeRough = .86; }
        else if (kd == 0) {
          tx.rgb *= vTintC.w; lifeSkin = 1.; lifeRough = .72; spec = .48;
          ${crowd ? "" : `
          vec3 d = vec3(abs(vBind.x), vBind.y-uFace.x, vBind.z-uFace.y);
          float ear = smoothstep(.062,.077,d.x) * (1.-smoothstep(.03,.066,abs(d.y+.02)));
          float nose = smoothstep(.007,.021,d.z) * (1.-smoothstep(.006,.019,abs(d.y+.035)));
          thin = max(ear,nose*.42);
          float blush = (1.-smoothstep(.006,.036,length(d.xy-vec2(.041,-.028)))) * smoothstep(-.039,-.014,d.z);
          tx.rgb *= vec3(1.09,1.015,.98) + (blush+thin)*vec3(.10,-.045,-.035);
          if (abs(vBind.x) > .32) tx.rgb = wrist(tx.rgb);
          `}
          ${protagonist ? `
          if (abs(vBind.x) > .183 && vBind.y > uFace.w*.96) {
            vec3 origin = uFace.w < .85 ? vec3(.409,.944,.158) : vec3(.466,1.013,.192);
            float cuff = dot(vec3(abs(vBind.x),vBind.yz)-origin,vec3(.51,-.49,.706));
            if (cuff < -.034) {
              lifeSkin = thin = 0.; lifeRough = .84; spec = .32;
              float crease = .98+.065*sin(cuff*92.)+.055*sin(cuff*171.);
              tx.rgb = jacket * (cuff > -.076 ? 1.17 : cuff > -.082 ? .54 : crease);
            }
          }` : ""}
        }
        else if (kd == 4) { lifeRough = .78; ${crowd ? "" : "tx.rgb = sneaker(tx.rgb);"} }
        else if (kd == 5) { lifeRough = .27; spec = .54; ${crowd ? "" : "tx.rgb = eyeColor(glint);"} }
        else if (kd == 7) lifeRough = .2;
        if (kd == 1 || kd == 2 || kd == 8 || kd == 3 || kd == 10) {
          float water = uDamp * (.54 + .42 * max(0.,dot(normalize(vNormal),viewMatrix[1].xyz)));
          tx.rgb *= 1.-.43*water;
          // A broad highlight across the whole crown reads as a hard shell.
          float gloss = (kd == 3 || kd == 10) ? water*.32 : water;
          lifeRough -= .31*gloss;
          spec += .32*gloss;
        }
        ${crowd ? "tx.rgb = wardrobe(tx.rgb,kd,mk.g,vTintA.w,vTintC.x);" : ""}
        #ifdef STREET_WEAR
        if (kd == 1 || kd == 2 || kd == 8) {
          float dye = dot(tx.rgb,vec3(.26,.61,.13));
          tx.rgb = mix(tx.rgb, vec3(dye)*vec3(.92,.9,.85), .28);
        }
        #endif
        #ifdef STREET_DETAIL
        float portraitLight = (1.-smoothstep(10.,24.,length(vRay)));
        if (lifeSkin > 0.) {
          // Warm skin in the penumbra and keep the existing brow, mouth
          // and ear occlusion instead of flattening them with fill light.
          float recess = 1.-smoothstep(.52,.98,vCavity);
          float rim = 1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
          tx.rgb *= mix(vec3(1.),vec3(1.085,1.,.934)*(1.-.28*recess)+vec3(.073,.034,.023)*rim,portraitLight);
          lifeRough -= .065*portraitLight;
          spec += .055*portraitLight;
          thin = max(thin,.36*rim*portraitLight);
        }
        if (kd == 5) {
          lifeRough -= .11*portraitLight;
          spec += .23*portraitLight;
        }
        if (kd == 3 || kd == 10) tx.rgb *= 1.-.17*portraitLight;
        #endif
        if (kd < 11) tx.rgb *= vCavity;
        diffuseColor *= vec4(tx.rgb, 1.);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = lifeRough;")
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n if (kd == 3 || kd == 10 || kd == 8) normal *= faceDirection;")
      .replace("#include <normal_fragment_maps>", protagonist ? "if(kd < 11){\n#include <normal_fragment_maps>\n}" : "#include <normal_fragment_maps>")
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
        material.specularColorBlended *= spec;
        material.specularColor *= spec;
        material.specularF90 *= spec;`)
      .replace("#include <emissivemap_fragment>", `if (kd == 7 && tx.b > .2) totalEmissiveRadiance += vec3(.5, .7, 1.) * (.12 + uNight * .9);
        ${protagonist ? `
        if (kd == 12) {
          // Give the curved enamel a skyline highlight under trees too.
          vec3 n = normalize(transpose(mat3(viewMatrix))*normal);
          vec3 r = reflect(normalize(vRay),n);
          vec3 reflected = cameraPosition+vRay+9.*r;
          float pane = smoothstep(.2,.32,abs(fract((reflected.x+reflected.z)*.14)-.5));
          float sky = smoothstep(.22,.53,r.y)*(.24+.76*smoothstep(-.29,.68,.65*r.x-.74*r.z));
          float glass = smoothstep(.04,.1,r.y)*(1.-smoothstep(.27,.4,r.y)) * (.24+.76*pane);
          float rim = pow(1.-abs(dot(n,normalize(vRay))),3.);
          totalEmissiveRadiance += (.09*tx.rgb + vec3(.14,.16,.19)*(sky+.65*glass) + .18*rim) * (1.-.89*uNight);
        }` : ""}
        ${crowd ? "" : `
        #ifdef STREET_DETAIL
        // Cool skylight on the folds and shoulder seam keeps the player
        // readable between pools of lamplight on the night drive.
        if (kd == 1 || kd == 2 || kd >= 11 || (kd == 0 && lifeSkin == 0.)) {
          float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance += tx.rgb * vec3(.72,.86,1.) * uNight * uNight *
            (.087 + .19 * edge * edge) * portraitLight;
        }
        #endif`}
        // Bounce from the shopfront by the lens. An oblique key keeps
        // cheeks and eyes readable on a night visit without adding a
        // scene light or illuminating the crowd across the street.
        float faceBounce = uNight*uNight*(1.-smoothstep(4.5,9.,dot(vRay,vRay)*.14));
        if (faceBounce > 0.) {
          float softbox = max(0.,dot(normal,vec3(-.53,.41,.74))*.79+.21);
          float cloth = lifeSkin > 0. ? .54 : .24;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.87,.75) *
            faceBounce*cloth*(.32+.68*softbox);
        }
        // Light that enters the skin comes out red past the edge of the shade.
        if (lifeSkin > 0.) {
          float nl = dot(normal, mat3(viewMatrix)*uSunDir);
          float wrap = smoothstep(-.45, .13, nl) * (1.-smoothstep(.1,.58,nl));
          totalEmissiveRadiance += diffuseColor.rgb * uSunColor * (vec3(.043,.021,.013)*wrap
            + vec3(.036,.014,.009)*thin*max(0.,-nl));
        }
        totalEmissiveRadiance += vec3(glint * (1.24-.97*uNight));`);
  });
  player?.bind(m, look.bones.value as DataTexture);
  const depth = new MeshDepthMaterial({ side: DoubleSide });
  depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, env, uniforms); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + vertexPars(crowd)).replace("#include <begin_vertex>", whose + "\n" + transform); };
  depth.customProgramCacheKey = () => "cdmx-life-depth-" + crowd;
  return { material: m, depth };
}
const paint = new Color();
export const linear = (hex: number | number[]) => { if (Array.isArray(hex)) paint.setRGB(hex[0] / 255, hex[1] / 255, hex[2] / 255, SRGBColorSpace); else paint.setHex(hex, SRGBColorSpace); return [paint.r, paint.g, paint.b] as [number, number, number]; };
