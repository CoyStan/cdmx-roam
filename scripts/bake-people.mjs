// Bakes the rigged people into public/people/.
//   clips.bin     rotations of 22 joints per frame, shared by everybody
//   crowd.bin     eleven light bodies with three levels of detail each
//   crowd.webp    their atlas, crowd_m.webp its mask (r: hair cutout, g: tint)
//   <who>.bin, <who>.webp, <who>_m.webp, <who>_n.webp   the playable characters
// A joint stores its turn from the bind pose in model axes, so one set of clips
// fits every skeleton: v' = D (v - p) + P, with p the bind position of the joint.
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptSimplifier as Simp } from "meshoptimizer";
import sharp from "sharp";
import { Matrix4, Quaternion, Vector3 } from "three";

import { sourceDir } from "./source-paths.mjs";
const SRC = sourceDir("CDMX_HUMANS", "art/humans");
const OUT = sourceDir("CDMX_PEOPLE_OUT", "public/people"); mkdirSync(OUT, { recursive: true });
sharp.concurrency(2); await Simp.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), Q = () => new Quaternion();

const JOINTS = ["pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "neck_01", "head", "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"];
const PARENT = [-1, 0, 1, 2, 3, 4, 5, 6, 3, 8, 9, 10, 3, 12, 0, 14, 15, 16, 0, 18, 19, 20], N = JOINTS.length, J = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
// What a vertex is. The shader picks tint, roughness and sheen from it.
const KIND = { skin: 0, top: 1, bottom: 2, hair: 3, shoes: 4, eye: 5, cloth: 6, phone: 7, pack: 8, hat: 9 };
const WHO = ["agente", "chavo", "corredora", "don", "dona", "ejecutiva", "estudiante", "oficinista", "policia", "taquero", "turista"];
const SCALE = { estudiante: 1.05, don: 1.03, taquero: 1.02, turista: 0.95, agente: 0.97 };
const WOMEN = new Set(["ejecutiva", "estudiante", "turista", "dona", "corredora"]);
const SUIT = new Set(["agente", "oficinista"]), PACK = new Set(["chavo", "estudiante", "turista"]);

function pack(name, meta, arrays) {
  const head = { meta, arrays: {} }, blobs = []; let at = 0;
  for (const [k, a] of Object.entries(arrays)) {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc((4 - (b.length % 4)) % 4);
    head.arrays[k] = [a.constructor.name.replace("Array", "").toLowerCase(), at, a.length]; blobs.push(b, pad); at += b.length + pad.length;
  }
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, " ")]);
  const n = Buffer.alloc(4); n.writeUInt32LE(h.length);
  const z = gzipSync(Buffer.concat([n, h, ...blobs]), { level: 9 }); writeFileSync(OUT + name, z); console.log(name, (z.length / 1024).toFixed(0) + " KB");
}

// ---------------------------------------------------------------- skeleton
async function rig(who) {
  const root = (await io.read(`${SRC}${who}.glb`)).getRoot(), skin = root.listSkins()[0], js = skin.listJoints(), ib = skin.getInverseBindMatrices();
  const parent = js.map((j) => js.findIndex((k) => k.listChildren().includes(j))), names = js.map((j) => j.getName());
  const inv = js.map((_, i) => new Matrix4().fromArray(ib.getElement(i, []))), bind = inv.map((m) => { const q = Q(), p = V(); m.clone().invert().decompose(p, q, V()); return { p, q }; });
  const clips = {};
  for (const a of root.listAnimations()) clips[a.getName()] = a.listChannels().map((c) => { const s = c.getSampler(); return [js.indexOf(c.getTargetNode()), c.getTargetPath(), s.getInput().getArray(), s.getOutput().getArray()]; });
  return { who, root, names, parent, inv, bind, clips, rest: js.map((j) => ({ t: j.getTranslation(), r: j.getRotation() })) };
}
const length = (r, clip) => Math.max(...r.clips[clip].map((c) => c[2][c[2].length - 1]));
/** Global matrices of the source skeleton. */
function pose(r, clip, t) {
  const L = r.rest.map((q) => ({ t: V(...q.t), r: new Quaternion(...q.r) }));
  for (const [j, path, I, O] of r.clips[clip]) {
    let k = 0; while (k < I.length - 2 && I[k + 1] <= t) k++;
    const f = Math.min(1, Math.max(0, (t - I[k]) / (I[k + 1] - I[k] || 1))), n = Math.min(k + 1, I.length - 1);
    if (path === "rotation") L[j].r.fromArray(O, k * 4).slerp(Q().fromArray(O, n * 4), f); else L[j].t.fromArray(O, k * 3).lerp(V().fromArray(O, n * 3), f);
  }
  const M = [], get = (j) => (M[j] ??= r.parent[j] >= 0 ? new Matrix4().multiplyMatrices(get(r.parent[j]), new Matrix4().compose(L[j].t, L[j].r, V(1, 1, 1))) : new Matrix4().compose(L[j].t, L[j].r, V(1, 1, 1)));
  r.names.forEach((_, j) => get(j)); return M;
}
const index = (r) => JOINTS.map((n) => r.names.indexOf(n));
/** The pose as turns from the bind pose, plus the travel of the hip in hip heights. */
function deltas(r, clip, t) {
  const M = pose(r, clip, t), id = index(r), D = id.map((j) => { const q = Q(); M[j].decompose(V(), q, V()); return q.multiply(r.bind[j].q.clone().invert()).normalize(); });
  const p = r.bind[id[0]].p; return { D, h: V().setFromMatrixPosition(M[id[0]]).sub(p).divideScalar(p.y) };
}
function points(r, f) {
  const id = index(r), p = id.map((j) => r.bind[j].p), P = [p[0].clone().addScaledVector(f.h, p[0].y)];
  for (let j = 1; j < N; j++) P[j] = p[j].clone().sub(p[PARENT[j]]).applyQuaternion(f.D[PARENT[j]]).add(P[PARENT[j]]);
  return P;
}
/** Two bone reach: puts a hand at `goal`, elbow towards `pole`. `palm` turns the hand further. */
function reach(r, f, side, goal, pole, palm) {
  const a = J["upperarm_" + side], b = J["lowerarm_" + side], c = J["hand_" + side], P = points(r, f), S = P[a], l1 = P[a].distanceTo(P[b]), l2 = P[b].distanceTo(P[c]);
  const to = goal.clone().sub(S), d = Math.min(to.length(), (l1 + l2) * 0.995); to.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), out = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
  const E = S.clone().addScaledVector(to, x).addScaledVector(out, y), H = S.clone().addScaledVector(to, d);
  const q1 = Q().setFromUnitVectors(P[b].clone().sub(S).normalize(), E.clone().sub(S).normalize()), q2 = Q().setFromUnitVectors(P[c].clone().sub(P[b]).normalize(), H.clone().sub(E).normalize());
  f.D[a].premultiply(q1); f.D[b].premultiply(q2); f.D[c].premultiply(palm ?? q2);
}
/** Standing people keep both soles on one spot: the trunk faces forward and the legs follow the hip. */
function plant(r, frames) {
  const id = index(r), p = id.map((j) => r.bind[j].p), mean = V(); let yaw = 0, y0 = 0;
  for (const f of frames) { const d = V(0, 0, 1).applyQuaternion(f.D[0]); yaw += Math.atan2(d.x, d.z) / frames.length; mean.addScaledVector(f.h, 1 / frames.length); y0 += f.h.y / frames.length; }
  const turn = Q().setFromAxisAngle(V(0, 1, 0), -yaw);
  frames.forEach((f, i) => {
    const k = (i / (frames.length - 1)) * Math.PI * 2; for (let j = 0; j < 14; j++) f.D[j].premultiply(turn);
    f.h.set((f.h.x - mean.x) * 0.5 + Math.sin(k) * 0.008, -0.012 + (f.h.y - y0) * 0.35, (f.h.z - mean.z) * 0.4); f.D[0].slerp(Q(), 0.4);
    [["l", 1, 0.035], ["r", -1, -0.025]].forEach(([s, sx, z]) => {
      const a = J["thigh_" + s], b = J["calf_" + s], c = J["foot_" + s], e = J["ball_" + s], P = points(r, f), H = P[a], goal = V(sx * 0.098, p[c].y, p[c].z + z), l1 = p[a].distanceTo(p[b]), l2 = p[b].distanceTo(p[c]), to = goal.clone().sub(H), d = Math.min(to.length(), (l1 + l2) * 0.9985); to.normalize();
      const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), pole = V(sx * 0.22, 0, 1), out = pole.addScaledVector(to, -pole.dot(to)).normalize(), K = H.clone().addScaledVector(to, x).addScaledVector(out, y), A = H.clone().addScaledVector(to, d);
      f.D[a] = Q().setFromUnitVectors(p[b].clone().sub(p[a]).normalize(), K.clone().sub(H).normalize()); f.D[b] = Q().setFromUnitVectors(p[c].clone().sub(p[b]).normalize(), A.clone().sub(K).normalize());
      const dir = p[e].clone().sub(p[c]), now = Math.atan2(dir.x, dir.z); f.D[c] = Q().setFromAxisAngle(V(0, 1, 0), sx * 0.2 - now); f.D[e] = f.D[c].clone();
    });
  });
}
const rigs = {}; for (const w of WHO) rigs[w] = await rig(w);

// ---------------------------------------------------------------- clips
const MAN = rigs.chavo, WOMAN = rigs.estudiante, rows = [], clips = {};
function store(name, frames, fps, extra = {}) { clips[name] = { at: rows.length, n: frames.length - 1, fps: +fps.toFixed(3), ...extra }; rows.push(...frames); }
function gait(r, frames, fps) { // Natural speed in hip heights per second, and when each foot lands.
  const v = [], steps = [], hip = r.bind[index(r)[0]].p.y, P = frames.map((f) => points(r, f)), low = [J.ball_l, J.ball_r].map((b) => Math.min(...P.map((p) => p[b].y)));
  [J.ball_l, J.ball_r].forEach((b, s) => {
    const down = P.map((p) => p[b].y < low[s] + 0.022);
    for (let i = 0; i + 1 < P.length; i++) { const w = (P[i][b].z - P[i + 1][b].z) * fps; if (down[i] && down[i + 1] && w > 0.2) v.push(w); if (!down[i] && down[i + 1] && !steps[s]) steps[s] = (i + 1) / (P.length - 1); }
  });
  v.sort((a, b) => a - b); return { speed: +(v[v.length >> 1] / hip).toFixed(3), steps: steps.map((s) => +(s ?? 0).toFixed(3)) };
}
function record(name, r, clip, rate, opt = {}) {
  const t0 = opt.from ?? 0, len = (opt.to ?? length(r, clip)) - t0, n = Math.max(1, Math.round(len * rate)), frames = [];
  for (let i = 0; i <= n; i++) frames.push(deltas(r, clip, t0 + (len * i) / n));
  if (opt.loop !== false) { // Close the loop: spread the leftover over the last quarter.
    const a = frames[0], z = frames[n], gap = a.D.map((q, j) => q.clone().multiply(z.D[j].clone().invert())), hg = a.h.clone().sub(z.h), m = Math.ceil(n / 4);
    for (let i = n - m; i <= n; i++) { const k = (i - n + m) / m, s = k * k * (3 - 2 * k); frames[i].D = frames[i].D.map((q, j) => Q().slerp(gap[j].w < 0 ? new Quaternion(-gap[j].x, -gap[j].y, -gap[j].z, -gap[j].w) : gap[j], s).multiply(q)); frames[i].h.addScaledVector(hg, s); }
  }
  if (opt.stand) plant(r, frames); opt.edit?.(frames, r); store(name, frames, n / len, { ...(opt.gait ? gait(r, frames, n / len) : {}), ...(opt.loop === false ? { once: 1 } : {}) }); return frames;
}
for (const [s, r] of [["", MAN], ["f-", WOMAN]]) {
  record(s + "walk", r, s ? "walk-female" : "walk-relaxed", 20, { gait: 1 });
  record(s + "stroll", r, s ? "walk-relaxed" : "walk", 20, { gait: 1 });
  record(s + "happy", r, "walk-happy", 24, { gait: 1 });
  record(s + "texting", r, "texting-walk", 20, { gait: 1 });
  record(s + "jog", r, "jog", 24, { gait: 1 });
  record(s + "idle", r, "idle-subtle", 10, { stand: 1 }); record(s + "wait", r, "idle-a", 10, { stand: 1 });
  record(s + "talk", r, "idle-talking", 12, { stand: 1 }); record(s + "listen", r, "idle-listening", 12, { stand: 1 }); record(s + "call", r, "idle-talkingphone", 12, { stand: 1 }); record(s + "arms", r, "idle-foldarms", 10, { stand: 1 }); record(s + "sit", r, "sitting-idle", 10);
  const head = points(r, deltas(r, "idle-subtle", 0))[J.head], turn = (f, j, axis, a) => f.D[j].premultiply(Q().setFromAxisAngle(axis, a));
  // Hands are placed for the pose instead of coming from a recording.
  record(s + "photo", r, "idle-subtle", 10, { stand: 1, edit: (fs) => fs.forEach((f, i) => { const k = (i / (fs.length - 1)) * Math.PI * 2, dy = Math.sin(k) * 0.008; for (const [q, x] of [["l", 1], ["r", -1]]) reach(r, f, q, V(x * 0.075, head.y + 0.055 + dy, 0.36), V(x * 0.7, -1, 0.1), Q().setFromAxisAngle(V(1, 0, 0), -1.75).multiply(Q().setFromAxisAngle(V(0, 1, 0), -x * 0.35))); }) });
  record(s + "look", r, "idle-subtle", 10, { stand: 1, edit: (fs) => fs.forEach((f, i) => { const k = (i / (fs.length - 1)) * Math.PI * 2; reach(r, f, "r", V(-0.07, head.y - 0.3 + Math.sin(k) * 0.006, 0.3), V(-0.6, -1, -0.1), Q().setFromAxisAngle(V(1, 0, 0), -1.35)); turn(f, J.head, V(1, 0, 0), 0.32); turn(f, J.neck_01, V(1, 0, 0), 0.14); }) });
  record(s + "eat", r, "idle-subtle", 12, { stand: 1, edit: (fs) => fs.forEach((f, i) => { const k = i / (fs.length - 1), u = Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 0.25) / 0.45))) ** 0.6 || 0, g = V(-0.1, head.y - 0.36, 0.27).lerp(V(-0.03, head.y - 0.035, 0.17), u); reach(r, f, "r", g, V(-0.8, -1, 0), Q().setFromAxisAngle(V(0, 0, 1), 0.9).multiply(Q().setFromAxisAngle(V(1, 0, 0), -1.7))); reach(r, f, "l", V(0.11, head.y - 0.42, 0.26), V(0.8, -1, 0), Q().setFromAxisAngle(V(1, 0, 0), -1.5)); turn(f, J.head, V(1, 0, 0), 0.12 + 0.12 * u); }) });
}
record("cook", MAN, "idle-subtle", 15, { stand: 1, edit: (fs) => fs.forEach((f, i) => {
  const k = (i / (fs.length - 1)) * Math.PI * 2, chop = Math.abs(Math.sin(k * 5)) * 0.07, y = points(MAN, f)[J.spine_01].y, tilt = Q().setFromAxisAngle(V(1, 0, 0), 0.14);
  for (const j of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) f.D[j].premultiply(tilt); f.D[J.head].premultiply(Q().setFromAxisAngle(V(1, 0, 0), 0.3)); f.D[J.neck_01].premultiply(Q().setFromAxisAngle(V(1, 0, 0), 0.15));
  reach(MAN, f, "r", V(-0.13 + Math.sin(k) * 0.05, y + 0.07 + chop, 0.4), V(-1, -0.6, -0.2), Q().setFromAxisAngle(V(1, 0, 0), -1.15)); reach(MAN, f, "l", V(0.15 + Math.sin(k) * 0.03, y + 0.06, 0.41), V(1, -0.6, -0.2), Q().setFromAxisAngle(V(1, 0, 0), -1.25));
}) });
record("sprint", MAN, "sprint", 30, { gait: 1 }); record("f-run", WOMAN, "run-female", 30, { gait: 1 });
record("air", MAN, "jump-air", 10); record("jump", MAN, "jump-start", 30, { loop: false }); record("land", MAN, "jump-land", 30, { loop: false });
record("greet", MAN, "greeting", 15, { loop: false }); record("dance", MAN, "dance-simple", 20);
{
  const q = new Int16Array(rows.length * N * 4), h = new Int16Array(rows.length * 3); let last = null;
  rows.forEach((f, i) => { f.D.forEach((d, j) => { const s = last && last.D[j].dot(d) < 0 ? -1 : 1; if (s < 0) d.set(-d.x, -d.y, -d.z, -d.w); [d.x, d.y, d.z, d.w].forEach((v, c) => (q[(i * N + j) * 4 + c] = Math.round(v * 32767))); }); f.h.toArray().forEach((v, c) => (h[i * 3 + c] = Math.round(v * 16384))); last = f; });
  pack("clips.bin", { joints: JOINTS, parent: PARENT, clips }, { q, h });
  for (const [k, c] of Object.entries(clips)) if (c.speed) console.log(" ", k, c.n, "frames, natural", (c.speed * 0.88).toFixed(2), "m/s, steps", c.steps.join(" "));
}

// ---------------------------------------------------------------- textures
const raw = async (file) => { const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
/** Spreads the colour of the strands under the transparent pixels. */
function bleed(t) {
  let m = Uint8Array.from({ length: t.w * t.h }, (_, i) => (t.data[i * 4 + 3] > 60 ? 1 : 0));
  for (let pass = 0; pass < 14; pass++) {
    const next = m.slice();
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) {
      const i = y * t.w + x; if (m[i]) continue; let r = 0, g = 0, b = 0, n = 0;
      for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = x + u, Y = y + v, k = Y * t.w + X; if (X < 0 || Y < 0 || X >= t.w || Y >= t.h || !m[k]) continue; r += t.data[k * 4]; g += t.data[k * 4 + 1]; b += t.data[k * 4 + 2]; n++; }
      if (n) { t.data[i * 4] = r / n; t.data[i * 4 + 1] = g / n; t.data[i * 4 + 2] = b / n; next[i] = 1; }
    }
    m = next;
  }
  const mean = [0, 0, 0]; let n = 0; for (let i = 0; i < m.length; i++) if (t.data[i * 4 + 3] > 128) { n++; for (let c = 0; c < 3; c++) mean[c] += t.data[i * 4 + c]; }
  for (let i = 0; i < m.length; i++) if (!m[i]) for (let c = 0; c < 3; c++) t.data[i * 4 + c] = mean[c] / n;
  return mean.map((v) => v / n);
}
function triangle(a, b, c, w, h, put) { // Barycentric fill in pixels.
  const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-9) return;
  for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
    const u = ((b[1] - c[1]) * (x + 0.5 - c[0]) + (c[0] - b[0]) * (y + 0.5 - c[1])) / den, v = ((c[1] - a[1]) * (x + 0.5 - c[0]) + (a[0] - c[0]) * (y + 0.5 - c[1])) / den;
    if (u >= -0.01 && v >= -0.01 && u + v <= 1.01) put(x, y, u, v, 1 - u - v);
  }
}
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;

// ---------------------------------------------------------------- bodies
function read(r, fine) {
  const { root, names, inv } = r, map = names.map((n) => { let i = names.indexOf(n); while (!(names[i] in J)) i = Math.max(0, r.parent[i] < 0 ? names.indexOf("pelvis") : r.parent[i]); return J[names[i]]; });
  const M = pose(r, "idle-subtle", 0.5), S = M.map((m, j) => m.clone().multiply(inv[j])), curl = names.map((n, j) => (/^(index|middle|pinky|ring|thumb)/.test(n) ? S[names.indexOf("hand_" + n.slice(-1))].clone().invert().multiply(S[j]) : null));
  // The take has one open hand. Mirror the relaxed fingers, then add
  // a small amount of curl about each first knuckle. Wrists and thumbs
  // retain their original transforms throughout every clip.
  if (fine) {
    const mirror = new Matrix4().makeScale(-1, 1, 1);
    for (const [digit, amount] of Object.entries({ index: .12, middle: .19, ring: .24, pinky: .28 })) {
      const root = names.indexOf(digit + "_01_l");
      const pivot = r.bind[root].p.clone().applyMatrix4(curl[root]);
      const flex = Q().slerp(Q().setFromRotationMatrix(curl[root]), amount);
      const extra = new Matrix4().makeRotationFromQuaternion(flex);
      extra.setPosition(pivot.clone().sub(pivot.applyQuaternion(flex)));
      for (const part of ["01", "02", "03"]) {
        const left = curl[names.indexOf(digit + "_" + part + "_l")].premultiply(extra);
        curl[names.indexOf(digit + "_" + part + "_r")] = mirror.clone().multiply(left).multiply(mirror);
      }
    }
  }
  const parts = {};
  for (const node of root.listNodes()) for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const g = (s) => p.getAttribute(s), n = g("POSITION").getCount(), o = { n, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), jn: new Uint8Array(n * 4), wt: new Float32Array(n * 4), ix: Uint32Array.from(p.getIndices().getArray()) };
    for (let i = 0; i < n; i++) {
      const v = V().fromArray(g("POSITION").getElement(i, [])), m = V().fromArray(g("NORMAL").getElement(i, [])), js = g("JOINTS_0").getElement(i, []), ws = g("WEIGHTS_0").getElement(i, []), sum = ws.reduce((a, b) => a + b, 0) || 1, w = new Map(), dv = V(), dm = V();
      js.forEach((j, c) => { const k = ws[c] / sum; if (k <= 0) return; w.set(map[j], (w.get(map[j]) ?? 0) + k); if (curl[j]) { dv.addScaledVector(v.clone().applyMatrix4(curl[j]).sub(v), k); dm.addScaledVector(m.clone().transformDirection(curl[j]).sub(m), k); } });
      v.add(dv).toArray(o.pos, i * 3); m.add(dm).normalize().toArray(o.nor, i * 3); o.uv.set(g("TEXCOORD_0").getElement(i, []), i * 2);
      [...w].sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([j, k], c) => { o.jn[i * 4 + c] = j; o.wt[i * 4 + c] = k; });
    }
    parts[p.getMaterial().getName()] = o;
  }
  return parts;
}
/** A piece keeps the vertices of its source and lists the triangles it owns. */
const piece = (src, ix, kind, cell) => ({ src, ix: Uint32Array.from(ix), kind, cell });
function islands(o) {
  const up = Int32Array.from({ length: o.n }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < o.ix.length; t += 3) { up[find(o.ix[t])] = find(o.ix[t + 1]); up[find(o.ix[t + 1])] = find(o.ix[t + 2]); }
  const y = new Map(); for (let i = 0; i < o.n; i++) { const k = find(i), e = y.get(k) ?? y.set(k, [0, 0]).get(k); e[0] += o.pos[i * 3 + 1]; e[1]++; }
  return (i) => { const e = y.get(find(i)); return e[0] / e[1]; };
}
/** Pulls the vertices of `o` under a covering layer, so nothing pokes through once the meshes are light. */
function tuck(o, cover, reach, depth, back = 0) {
  const n = cover.ix.length / 3, box = new Float32Array(n * 6), e1 = V(), e2 = V(), p = V(), q = V(), s = V(), A = V(), B = V(), C = V(), P = V(), D = V(), move = new Float32Array(o.n * 3);
  for (let t = 0; t < n; t++) for (let c = 0; c < 3; c++) { const v = [0, 1, 2].map((k) => cover.pos[cover.ix[t * 3 + k] * 3 + c]); box[t * 6 + c] = Math.min(...v) - reach; box[t * 6 + 3 + c] = Math.max(...v) + reach; }
  for (let i = 0; i < o.n; i++) {
    P.fromArray(o.pos, i * 3); D.fromArray(o.nor, i * 3); let best = 1e9;
    for (let t = 0; t < n; t++) {
      const k = t * 6; if (P.x < box[k] || P.y < box[k + 1] || P.z < box[k + 2] || P.x > box[k + 3] || P.y > box[k + 4] || P.z > box[k + 5]) continue;
      A.fromArray(cover.pos, cover.ix[t * 3] * 3); B.fromArray(cover.pos, cover.ix[t * 3 + 1] * 3); C.fromArray(cover.pos, cover.ix[t * 3 + 2] * 3); e1.subVectors(B, A); e2.subVectors(C, A); p.crossVectors(D, e2); const d = e1.dot(p); if (Math.abs(d) < 1e-10) continue;
      s.subVectors(P, A); const u = s.dot(p) / d; if (u < 0 || u > 1) continue; q.crossVectors(s, e1); const v = D.dot(q) / d; if (v < 0 || u + v > 1) continue; const l = e2.dot(q) / d; if (l > -back && l < reach && l < best) best = l;
    }
    if (best < 1e9) D.multiplyScalar(-Math.max(0, depth - best)).toArray(move, i * 3);
  }
  for (let i = 0; i < o.n * 3; i++) o.pos[i] += move[i];
}
/** The part of the head that shows: without the inside of the mouth and of the ears. */
function outer(p) {
  const s = p.src, inside = new Map(), e1 = V(), e2 = V(), q = V(), h = V(), w = V(), A = V(), B = V(), C = V(), P = V(), D = V();
  const test = (i) => { P.fromArray(s.pos, i * 3); D.fromArray(s.nor, i * 3); P.addScaledVector(D, 0.0008); for (let t = 0; t < p.ix.length; t += 3) { if (p.ix[t] === i || p.ix[t + 1] === i || p.ix[t + 2] === i) continue; A.fromArray(s.pos, p.ix[t] * 3); B.fromArray(s.pos, p.ix[t + 1] * 3); C.fromArray(s.pos, p.ix[t + 2] * 3); e1.subVectors(B, A); e2.subVectors(C, A); h.crossVectors(D, e2); const d = e1.dot(h); if (Math.abs(d) < 1e-11) continue; w.subVectors(P, A); const u = w.dot(h) / d; if (u < 0 || u > 1) continue; q.crossVectors(w, e1); const v = D.dot(q) / d; if (v < 0 || u + v > 1) continue; const l = e2.dot(q) / d; if (l > 0 && l < 0.09) return true; } return false; };
  const ix = []; for (let t = 0; t < p.ix.length; t += 3) { let n = 0; for (let c = 0; c < 3; c++) { const i = p.ix[t + c]; if (!inside.has(i)) inside.set(i, test(i)); if (inside.get(i)) n++; } if (n < 2) ix.push(p.ix[t], p.ix[t + 1], p.ix[t + 2]); }
  return { ...p, ix: Uint32Array.from(ix) };
}
/** Farthest cloth hit along a ray, with the joints of the closest corner. */
function shell(parts, from, dir) {
  let best = null; const e1 = V(), e2 = V(), p = V(), q = V(), s = V(), A = V(), B = V(), C = V();
  for (const o of parts) for (let t = 0; t < o.ix.length; t += 3) {
    A.fromArray(o.pos, o.ix[t] * 3); B.fromArray(o.pos, o.ix[t + 1] * 3); C.fromArray(o.pos, o.ix[t + 2] * 3); e1.subVectors(B, A); e2.subVectors(C, A); p.crossVectors(dir, e2); const d = e1.dot(p); if (Math.abs(d) < 1e-10) continue;
    s.subVectors(from, A); const u = s.dot(p) / d; if (u < 0 || u > 1) continue; q.crossVectors(s, e1); const v = dir.dot(q) / d; if (v < 0 || u + v > 1) continue;
    const l = e2.dot(q) / d; if (l > 0 && l < 0.4 && (!best || l > best.l)) best = { l, o, t, bary: [1-u-v,u,v], i: o.ix[t + (u > 0.5 ? 1 : v > 0.5 ? 2 : 0)] };
  }
  return best;
}
function backpack(r, cloth, fine) {
  const o = { pos: [], nor: [], uv: [], jn: [], wt: [], ix: [] }, id = index(r), P = (n) => r.bind[id[J[n]]].p, chest = P("spine_03"), neck = P("neck_01");
  const top = neck.y - 0.051, H = 0.387, mid = V(0, top - H / 2, 0), back = shell([cloth], V(0, mid.y + 0.06, chest.z), V(0, 0, -1)), z0 = chest.z - (back?.l ?? 0.1) + 0.009, D = 0.128, W = 0.29;
  const a = fine ? 28 : 12, b = fine ? 16 : 8, sgn = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i <= b; i++) for (let k = 0; k <= a; k++) { // Superellipsoid, fuller at the bottom.
    const v = (i / b - 0.5) * Math.PI, u = (k / a) * Math.PI * 2 + Math.PI / 2, cy = sgn(Math.sin(v), 0.45), cv = Math.max(0, Math.cos(v)) ** 0.55, x = cv * sgn(Math.cos(u), 0.62), zz = cv * sgn(Math.sin(u), 0.62), taper = 1 - 0.16 * Math.max(0, cy), sag = 1 + 0.12 * Math.max(0, -cy - 0.1);
    o.pos.push((W / 2) * x * taper, mid.y + (H / 2) * cy, z0 - D / 2 + (D / 2) * zz * (zz < 0 ? sag * taper : 1)); o.nor.push(0, 0, 0); o.uv.push(0.36 + 0.34 * x * taper * (zz < 0 ? 1 : 0.94), 0.5 - 0.48 * cy); o.jn.push(J.spine_03, J.spine_02, 0, 0); o.wt.push(0.8, 0.2, 0, 0);
  }
  for (let i = 0; i < b; i++) for (let k = 0; k < a; k++) { const q = i * (a + 1) + k; o.ix.push(q, q + a + 1, q + 1, q + 1, q + a + 1, q + a + 2); }
  // Each edge of the webbing follows the shirt independently. Sample
  // barycentric joint weights, so it stays with the shirt in a shoulder turn.
  const woman = WOMEN.has(r.who);
  for (const side of [1,-1]) {
    const n = fine ? 34 : 12, columns = fine ? 5 : 2, sx = woman ? .089 : .103;
    const start = o.pos.length / 3;
    for (let k=0;k<=n;k++) {
      const t = k/n, angle = 2.84 - 3.53*t, d = V(0,Math.sin(angle),Math.cos(angle));
      const wrap = sat((t - .77) / .23);
      for (let j=0;j<columns;j++) {
        const u = 2*j/(columns-1)-1, c = V(side*(sx + .011*Math.cos(t*6) + .019*u),neck.y-.16,.023);
        const ray = d.clone();
        if (wrap > 0) {
          const az = .74 + 1.59*wrap + .14*u*(1-wrap);
          c.x = 0;
          c.y -= wrap*(.173 - .015*u);
          ray.set(side*Math.sin(az),.11*(1-wrap),Math.cos(az)).normalize();
        }
        const hit = shell([cloth],c,ray);
        const p = c.addScaledVector(ray,(hit?.l ?? .08) + .005 + .004*(1-u*u));
        if (t < .13) p.lerp(V(side*(.082+.018*u),top-.066,z0-.037),1-t/.13);
        if (t > .925) p.lerp(V(side*.126,mid.y-.12+.016*u,z0-.054),(t-.925)/.075);
        o.pos.push(...p.toArray()); o.nor.push(...ray.toArray()); o.uv.push(.885+.099*u,t);
        const weights = new Map();
        if (hit && k && k<n) {
          hit.bary.forEach((f,l) => {
            for (let m=0;m<4;m++) {
              const e = cloth.ix[hit.t+l]*4+m, joint = cloth.jn[e];
              weights.set(joint,(weights.get(joint) ?? 0) + f*cloth.wt[e]);
            }
          });
        } else { weights.set(3,.8); weights.set(2,.2); }
        const js = [...weights].sort((a,b)=>b[1]-a[1]).slice(0,4), sum = js.reduce((s,v)=>s+v[1],0);
        for (let m=0;m<4;m++) { o.jn.push(js[m]?.[0] ?? 0); o.wt.push((js[m]?.[1] ?? 0)/sum); }
        if (j && k) {
          const q = start+k*columns+j, l = q-columns;
          o.ix.push(...(side > 0 ? [l-1,q-1,l,l,q-1,q] : [l-1,l,q-1,l,q,q-1]));
        }
      }
    }
  }
  if (fine) {
    const add = (p,n,u,v) => {
      o.pos.push(...p.toArray()); o.nor.push(...n.toArray()); o.uv.push(u,v);
      o.jn.push(3,2,0,0); o.wt.push(.8,.2,0,0);
    };
    // A pleated bellows pocket. Three rounded rims turn into the main sack.
    const start = o.pos.length/3, N = 40;
    add(V(0,mid.y-.068,z0-D-.042),V(0,0,-1),.36,.665);
    for (const [row,[r,d]] of [[.78,.038],[.95,.034],[1,.027],[1.025,.019],[1,-.045]].entries()) {
      for (let j=0;j<N;j++) {
        const t = 2*Math.PI*j/N, x = sgn(Math.cos(t),.29), y = sgn(Math.sin(t),.29);
        const normal = V(x**7,y**7,[ -5,-2,-.66,-.19,0 ][row]).normalize();
        add(V(.114*x*r,mid.y-.068+.092*y*r,z0-D-d-.007*y*y),normal,.36+.223*x*r,.665-.198*y*r);
        const q = start+1+row*N+j, l = start+1+row*N+(j+1)%N;
        if (row === 0) o.ix.push(start,l,q);
        else o.ix.push(q-N,l-N,q,q,l-N,l);
      }
    }
    // Top grab loop
    for (let k=0;k<=12;k++) {
      const t = Math.PI*k/12, n = V(Math.cos(t),Math.sin(t),0);
      for (const side of [-1,1]) add(V(.044*n.x,top-.019+.051*n.y,z0-.049+.009*side),n,.885+.099*side,k/12);
      const q = o.pos.length/3-2;
      if (k) o.ix.push(q-2,q,q-1,q-1,q,q+1);
    }
  }
  const nor = o.nor.map(() => 0); // Smooth normals for the bag, the straps keep theirs.
  for (let t = 0; t < o.ix.length; t += 3) { const [x, y, z] = [0, 1, 2].map((c) => V().fromArray(o.pos, o.ix[t + c] * 3)), m = y.sub(x).cross(z.sub(x)); for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) nor[o.ix[t + c] * 3 + q] += m.getComponent(q); }
  const bag = (a + 1) * (b + 1);
  for (let i = 0; i < bag; i++) { const k = i % (a + 1) === a ? i - a : i, e = V().fromArray(nor, k * 3); if (i % (a + 1) === 0 || i % (a + 1) === a) e.add(V().fromArray(nor, (i - (i % (a + 1)) + (i % (a + 1) === 0 ? a : 0)) * 3)); const out = V().fromArray(o.pos, i * 3).sub(V(0, mid.y, z0 - D / 2)); if (e.lengthSq() < 1e-14) e.copy(out); e.normalize(); if (e.dot(out) < 0) e.negate(); e.toArray(o.nor, i * 3); }
  return { n: o.pos.length / 3, pos: Float32Array.from(o.pos), nor: Float32Array.from(o.nor), uv: Float32Array.from(o.uv), jn: Uint8Array.from(o.jn), wt: Float32Array.from(o.wt), ix: Uint32Array.from(o.ix) };
}
/** A phone in the right palm. */
function phone(r) {
  const id = index(r), h = r.bind[id[J.hand_r]].p, e = r.bind[id[J.lowerarm_r]].p, along = h.clone().sub(e).normalize(), side = V(0, 0, 1).cross(along).normalize(), front = along.clone().cross(side), c = h.clone().addScaledVector(along, 0.105).addScaledVector(side, -0.028).addScaledVector(front, 0.012);
  const o = { pos: [], nor: [], uv: [], jn: [], wt: [], ix: [] }, half = [[along, 0.069], [front, 0.034], [side, 0.0045]];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const [n, l] = half[a], [u, lu] = half[(a + 1) % 3], [v, lv] = half[(a + 2) % 3], q = o.pos.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.clone().addScaledVector(n, s * l).addScaledVector(u, x * lu).addScaledVector(v, y * lv).toArray(o.pos, o.pos.length); n.clone().multiplyScalar(s).toArray(o.nor, o.nor.length); o.uv.push(a === 2 && s < 0 ? 0.75 : 0.25, 0.5); o.jn.push(J.hand_r, 0, 0, 0); o.wt.push(1, 0, 0, 0); } o.ix.push(...(s > 0 ? [q, q + 1, q + 2, q, q + 2, q + 3] : [q, q + 2, q + 1, q, q + 3, q + 2])); }
  return { n: o.pos.length / 3, pos: Float32Array.from(o.pos), nor: Float32Array.from(o.nor), uv: Float32Array.from(o.uv), jn: Uint8Array.from(o.jn), wt: Float32Array.from(o.wt), ix: Uint32Array.from(o.ix) };
}
function simplify(p, target, soft) {
  if (!target) return new Uint32Array(); if (p.ix.length / 3 <= target) return p.ix;
  const s = p.src;
  if (soft) { const a = Simp.simplify(p.ix, s.pos, 3, target * 3, 0.5, ["Prune", "Permissive"])[0]; if (a.length <= target * 3.6) return a; return Simp.simplifySloppy(p.ix, s.pos, 3, null, target * 3, 1)[0]; }
  const at = new Float32Array(s.n * 5); for (let i = 0; i < s.n; i++) { at.set(s.nor.subarray(i * 3, i * 3 + 3), i * 5); at[i * 5 + 3] = s.uv[i * 2]; at[i * 5 + 4] = s.uv[i * 2 + 1]; }
  const f = p.kind === KIND.hair ? ["Prune"] : p.lock ? ["LockBorder"] : [];
  let out = Simp.simplifyWithAttributes(p.ix, s.pos, 3, at, 5, [0.25, 0.25, 0.25, 0.4, 0.4], null, target * 3, 0.2, f)[0];
  if (out.length > target * 3.9) out = Simp.simplifyWithAttributes(p.ix, s.pos, 3, at, 5, [0.1, 0.1, 0.1, 0.1, 0.1], null, target * 3, 0.5, p.lock ? ["Permissive"] : ["Prune"])[0];
  return out;
}

const sat = x => Math.max(0, Math.min(1, x));
const byte = x => Math.round(255 * sat(x / 255));
const bell = x => Math.exp(-x * x);
function noise(x, y) {
  let a = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  a = Math.imul(a ^ (a >>> 16), 2246822519);
  return ((a ^ (a >>> 13)) >>> 0) / 4294967296 - .5;
}

// Relief in metres. The ridges die out away from the tension points;
// sample the same field on the mesh and on the UV sheet.
function folds(x, y, z, top, hip) {
  const side = Math.abs(x), t = y / hip, a = side + .014 * Math.sin(21 * y + x * 5);
  const ridge = d => bell(d) - .68 * bell(d - 1.36);
  if (top) {
    const seam = bell((a - .14) / .08);
    const waist = t - 1.09 + .036 * Math.sin(x * 19 + z * 12);
    const shoulder = t - 1.41 - .46 * side + .08 * Math.sin(z * 12);
    return .0038 * (ridge(waist * 50) + .76 * ridge((waist + .067 - x * .32) * 69)) * (.43 + seam)
      + .0043 * seam * (ridge(shoulder * 52) + .7 * ridge((t - 1.27 - side * .71 + z * .41) * 44))
      + .0023 * Math.sin(64 * a + 3 * t + Math.sin(17 * z + 9 * y)) * bell((t - 1.23) / .28)
      + .0021 * ridge((t - 1.69 + side * 1.2 - z * .6) * 59) * sat((side - .13) * 22);
  }
  const dx = side - (.19 - .09 * t), k = t - .51 + .44 * dx + .22 * z, ankle = t - .17 + .21 * Math.sin(x * 12) * z;
  return .0048 * (ridge(49 * k) + .85 * ridge(57 * (k + .064 - dx * .73)) + .58 * ridge(62 * (k - .067 + .24 * z)))
    + .0051 * (ridge(51 * (ankle + .4 * dx)) + .8 * ridge(68 * (ankle + .047 - dx * .17)))
    + .0036 * (ridge(51 * (t - .82 - dx * .32)) + .74 * ridge(56 * (t - .87 + .31 * dx))) * sat(z * 14)
    + .0018 * Math.sin(a * 83 + 14 * z + 7 * y);
}

// Printed valley sunset and embroidered flowers, in garment coordinates.
function print(who, x, y, z) {
  if (z < .069) return;
  if (who === "chavo") {
    const u = x / .084, v = (y - 1.2) / .084;
    if (u * u + v * v > 1) return;
    if (v < .28 - Math.abs(u + .25) * .92 || v < .12 - Math.abs(u - .42) * .85)
      return v < -.31 - Math.abs(u - .13) * .43 ? [26,53,66] : v > .12 ? [255,231,175] : [36,100,105];
    if (bell((u - .33) * 4) * bell((v - .44) * 4) > .36) return [255,231,170];
    if (Math.cos(v * 26) > -.58) return [255,161 + 33 * v,66];
  } else if (who === "estudiante") {
    for (let i = -2; i <= 2; i++) {
      const u = (x - i * .032) / .021, v = (y - 1.125 - i * i * .006) / .021, d = Math.hypot(u,v);
      if (d < .21) return [224,138,35];
      if (d < .62 + .25 * Math.cos(6 * Math.atan2(v,u) + i)) return i % 2 ? [18,114,111] : [176,35,78];
      if (Math.hypot((u - v) * .6, (v + u + 1.15) * 2.1) < .56) return [32,95,65];
    }
  }
}
function tailor(C, ix, top, hip, who, fine, cloth, mask, own, relief) {
  const { w, h, data } = cloth, dist = own.map(v => v * 16);
  // Distance from the cut edges of each UV island, in source texels.
  for (let i = w; i < dist.length; i++) dist[i] = Math.min(dist[i], 1 + Math.min(dist[i-1], dist[i-w]));
  for (let i = dist.length - w - 1; i >= 0; i--) dist[i] = Math.min(dist[i], 1 + Math.min(dist[i+1], dist[i+w]));
  const done = new Uint8Array(own.length);
  for (let t = 0; t < ix.length; t += 3) {
    const [a,b,c] = ix.slice(t,t+3);
    triangle(...[a,b,c].map(i => [C.uv[i*2]*w, C.uv[i*2+1]*h]), w,h, (u,v,A,B,D) => {
      const i = u + v*w;
      if (done[i]) return;
      done[i] = 1;
      const pos = k => C.pos[3*a+k]*A + C.pos[3*b+k]*B + C.pos[3*c+k]*D;
      const x = pos(0), y = pos(1), z = pos(2), d = dist[i], ink = fine && top && print(who,x,y,z);
      const fold = folds(x,y,z,top,hip), seam = bell((d-5)/1.25), hem = bell((d-3)/2.8);
      const thread = seam * (Math.sin((u+v)*1.1) > -.34 ? 1 : 0);
      const weave = noise(u,v) * .16 + Math.cos(2.1*u + 1.64*v) * .028;
      const tone = 1 + weave + Math.max(-.34, Math.min(.19, 43*fold)) - .24*seam - .18*bell(d/1.8) + .09*hem;
      relief[i] = fold * .72 + hem * .0019 - seam * .001 + thread * .00065 + weave * .0017;
      if (ink) mask[i] = 0;
      for (let k = 0; k < 3; k++) {
        const o = 4*i+k;
        data[o] = byte((ink ? ink[k] : data[o]) * tone + thread * (top ? 31 : 44 - 12*k));
      }
    });
  }
}

// Give the cut edges of sleeves, waistband and cuffs an inward return.
// Ignore UV splits, whose two sides share the same position.
function hemmed(C, ix, top) {
  const edges = new Map(), keys = [];
  for (let i=0;i<C.n;i++) keys.push(C.pos.slice(3*i,3*i+3).join());
  for (let t=0;t<ix.length;t+=3) for (let j=0;j<3;j++) {
    const a = ix[t+j], b = ix[t+(j+1)%3], key = [keys[a],keys[b]].sort().join('/');
    if (edges.has(key)) edges.delete(key); else edges.set(key,[a,b]);
  }
  const o = {pos:[],nor:[],uv:[],jn:[],wt:[],ix:[]};
  for (const [a,b] of edges.values()) {
    const q = o.pos.length/3;
    for (const depth of [0,.005]) for (const i of [a,b]) {
      const n = V().fromArray(C.nor,3*i);
      const p = V().fromArray(C.pos,3*i).addScaledVector(n,-depth);
      o.pos.push(...p.toArray()); o.nor.push(...n.toArray()); o.uv.push(...C.uv.slice(2*i,2*i+2));
      o.jn.push(...C.jn.slice(4*i,4*i+4)); o.wt.push(...C.wt.slice(4*i,4*i+4));
    }
    o.ix.push(q,q+2,q+1,q+2,q+3,q+1);
  }
  o.n = o.pos.length/3;
  return piece(o,o.ix,top ? KIND.top : KIND.bottom,"cloth");
}

// Keep the original face topology, including both rings of each eyelid.
// These landmarks are in bind metres on the two shipped MakeHuman meshes.
const face = {
  chavo: { eye: 1.5464, front: .1395, mouth: 1.475, centre: .030 },
  estudiante: { eye: 1.445, front: .1232, mouth: 1.381, centre: .0289 },
};
function groom(who, skin, hair, fine) {
  const {eye, front, mouth} = face[who], long = who === "estudiante";
  for (let i=0;i<skin.n;i++) {
    const p = V().fromArray(skin.pos,3*i), x = Math.abs(p.x);
    if (p.z < front-.039 || p.y < mouth-.04) continue;
    const corner = bell((x-.023)/.014) * bell((p.y-mouth)/.017);
    p.y += (fine ? .0054 : .0032)*corner + .0027*bell((x-.02)/.017)*bell((p.y-eye-.014)/.006);
    p.x += Math.sign(p.x)*corner*.0017;
    p.z += .0018*bell((x-.037)/.016)*bell((p.y-eye+.026)/.019);
    p.toArray(skin.pos,3*i);
  }
  for (let i=0;i<hair.n;i++) {
    const p = V().fromArray(hair.pos,3*i), n = V().fromArray(hair.nor,3*i);
    if (long) {
      // A shoulder cut leaves the backpack free. Keep the ends on the
      // neck, with an irregular hem, instead of dragging on the spine.
      const lower = sat((1.405-p.y)/.24);
      if (fine) {
        // Bend the outer layers in toward the neck and thin out the
        // underside. Leave space above the straps and grab loop.
        const fall = sat((1.405-p.y)/.54);
        const taper = fall*fall*(3-2*fall);
        if (p.y < 1.405) p.y = 1.405 - .104*fall + lower*.004*Math.sin(133*p.x+52*p.z);
        p.x *= 1 - .27*lower - .085*taper;
        p.z += (-.048-p.z)*(.70*lower+.09*taper)*sat(-p.z/.046);
      } else {
        if (p.y<1.405) p.y = 1.405+(p.y-1.405)*.218 + lower*.009*Math.sin(113*p.x+24*p.z);
        p.x += lower*(.004*Math.sin(92*p.y + p.x*46)-.18*p.x);
        p.z += lower*.014;
      }
      hair.jn.set([13,12,0,0],4*i); hair.wt.set([1-.67*lower,.67*lower,0,0],4*i);
    }
    const crown = sat((p.y-eye+.015)*11);
    const wave = .0034*Math.sin(143*p.x+51*p.y+29*p.z) + .0023*Math.cos(138*p.z-63*p.x+24*p.y);
    p.addScaledVector(n,(long ? .002 : .005) + crown*(wave + (long ? .002 : .007)));
    if (!long) {
      p.y += .012*crown*bell((p.x+.032)/.041);
      p.x -= crown*.012;
    }
    p.toArray(hair.pos,3*i);
  }
}

// Short tapered locks start inside the existing hair and lift off at the
// part, temples and fringe. Share the head rig and the single skin draw.
function locks(who, hair, tex) {
  const o = {pos:[],nor:[],uv:[],jn:[],wt:[],ix:[]}, long = who === "estudiante";
  for (let i=0;i<hair.n;i++) {
    const p = V().fromArray(hair.pos,3*i), n = V().fromArray(hair.nor,3*i);
    const high = p.y-face[who].eye, fringe = p.z>face[who].front-.037 && high<.07;
    const u = Math.floor(hair.uv[i*2]*tex.w), v = Math.floor(hair.uv[i*2+1]*tex.h);
    if (tex.data[(v*tex.w+u)*4+3] < 204 || (!long && high < .018 && p.z>.018)) continue;
    if (high < (long ? -.072 : -.04) || noise(i,1) > (fringe ? .23 : long ? -.20 : -.12)) continue;
    const dir = long ? V(Math.sign(p.x)*.59,-1,-.21) : V(-.76,-.8,-.4);
    if (n.y>.52) dir.set(long ? Math.sign(p.x) : -.88,-.31,fringe ? .51 : -.66);
    dir.addScaledVector(n,-n.dot(dir)).normalize();
    const across = n.clone().cross(dir).normalize();
    const len = (.016+.013*noise(i,3))*(long ? 1.75 : 1), width = .00082+.0011*noise(i,4);
    for (let k=0;k<=4;k++) {
      const t=k/4, lift = -.0018 + .0048*Math.sin(t*2.4) + t*.004*noise(i,5);
      for (const s of [-1,1]) {
        const u = s*width*(1-t*.98);
        const v = p.clone().addScaledVector(n,lift).addScaledVector(dir,len*t).addScaledVector(across,u+.004*t*t);
        if (fringe && Math.abs(v.x)<.054 && v.y<face[who].eye+.013) v.y = face[who].eye+.013;
        o.pos.push(...v.toArray()); o.nor.push(...n.clone().addScaledVector(across,s*.33).normalize().toArray());
        o.uv.push(...hair.uv.slice(i*2,i*2+2)); o.jn.push(...hair.jn.slice(i*4,i*4+4)); o.wt.push(...hair.wt.slice(i*4,i*4+4));
      }
      const q = o.pos.length/3-2;
      if (k) o.ix.push(q-2,q,q-1,q-1,q,q+1);
    }
  }
  o.n = o.pos.length/3;
  return piece(o,o.ix,10,"hair");
}

// Project the assembled figure onto a set of depth maps. The fraction of
// blocked sky gives stable short-range shading under hair, at cuffs and
// between fingers even when the screen-space pass is off.
function shade(out, fine) {
  const count=out.kd.length, size=1024, samples=fine ? 48 : 16;
  const depth=new Float32Array(size*size), blocked=new Float32Array(count), total=new Float32Array(count);
  const points=Array.from({length:count},(_,i)=>V().fromArray(out.pos,i*3).divideScalar(8192).sub(V(0,.85,0)));
  const normals=Array.from({length:count},(_,i)=>V().fromArray(out.nor,i*3).normalize());
  for (let k=0;k<samples;k++) {
    const y = 2*(k+.5)/samples-1, r = Math.sqrt(1-y*y), t = k*2.399963;
    const d=V(r*Math.cos(t),y,r*Math.sin(t)), a=d.clone().cross(V(0,1,0)).normalize(), b=d.clone().cross(a);
    const proj=points.map(p=>[512+512*p.dot(a),512+512*p.dot(b),p.dot(d)]);
    depth.fill(-1);
    for (let j=0;j<out.ix.length;j+=3) {
      const i=out.ix[j];
      if (out.kd[i]===7 || out.kd[i]===10 || (!fine && out.kd[i]===8)) continue;
      const A=proj[i],B=proj[out.ix[j+1]],C=proj[out.ix[j+2]];
      triangle(A,B,C,size,size,(x,y,u,v,w)=>{
        const q=y*size+x;
        depth[q]=Math.max(depth[q],A[2]*u+B[2]*v+C[2]*w);
      });
    }
    for (let i=0;i<count;i++) {
      const dot=normals[i].dot(d);
      if (dot<=.08) continue;
      const [x,y,z]=proj[i], gap=depth[Math.floor(y)*size+Math.floor(x)]-z;
      total[i]+=dot;
      if (gap>.0017/dot) blocked[i]+=dot*sat((.19-gap)*8);
    }
  }
  const raw=blocked.map((v,i)=>v/(total[i]||1)), mean=new Float32Array(count), weight=new Float32Array(count);
  for (let i=0;i<out.ix.length;i++) {
    const j=out.ix[i], k=out.ix[i%3===2 ? i-2 : i+1];
    mean[j]+=raw[k]; weight[j]++;
  }
  out.ao=Array.from(raw,(v,i)=>byte(255*(1-.32*v-.30*mean[i]/(weight[i]||1))));
}

/** Cells [x, y, w, h] in pixels of one person. */
const CROWD = { size: [512, 682], head: [0, 0, 232, 344], hair: [232, 0, 280, 280], eye: [232, 280, 64, 64], hat: [296, 280, 140, 64], swatch: [436, 280, 76, 64], cloth: [0, 344, 338, 338], shoes: [338, 344, 174, 126], body: [338, 470, 174, 84], hands: [338, 554, 174, 48], pack: [338, 602, 174, 80] };
const SOLO = { size: [2048, 1024], head: [0, 0, 500, 740], cloth: [500, 0, 760, 760], hair: [1260, 0, 600, 600], shoes: [1260, 600, 320, 260], pack: [1580, 600, 468, 424], body: [0, 740, 420, 284], hands: [420, 760, 480, 200], eye: [1860, 0, 128, 128], hat: [1860, 128, 64, 64], swatch: [1860, 200, 152, 64] };
const SWATCH = ["skin", "top", "bottom", "hair", "shoes", "phone", "screen", "cloth"];
function packSvg(who) {
  const pink = who === "estudiante", dark = pink ? "#442840" : "#193641", tape = pink ? "#eba04f" : "#e28542";
  const patch = pink ? '<path d="M0 -20 Q9 -25 8 -9 Q28 -14 18 1 Q25 17 7 11 Q0 28 -7 11 Q-25 17 -18 1 Q-28 -14 -8 -9 Q-9 -25 0 -20Z" fill="#f3c477"/><circle r="7" fill="#a13553"/>'
    : '<path d="M-35 14 L-12 -17 1 2 11 -10 36 14Z" fill="#ffdea2"/><circle cx="21" cy="-14" r="7" fill="#f4a34e"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="640">
  <defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#cacaca"/><stop offset="1" stop-color="#919191"/></linearGradient></defs>
  <rect width="720" height="640" fill="url(#g)"/>
  <path fill="${dark}" d="M0 0 H530 V110 Q260 -16 0 110 Z M0 515 Q255 586 530 515 V640 H0 Z"/>
  <path d="M20 114 Q260 -5 510 114" stroke="${tape}" stroke-width="10" fill="none"/>
  <path d="M0 194 Q256 51 520 194" stroke="${dark}" stroke-width="24" fill="none"/>
  <path d="M0 194 Q256 51 520 194" stroke="#d7b682" stroke-width="5" stroke-dasharray="5 4" fill="none"/>
  <path d="M156 134 L146 196" stroke="${dark}" stroke-width="18"/><path d="M156 134 L146 196" stroke="${tape}" stroke-width="9"/>
  <rect x="89" y="288" width="341" height="286" rx="34" fill="#bcbcbc" stroke="${dark}" stroke-width="14"/>
  <rect x="109" y="302" width="300" height="248" rx="26" stroke="#646464" stroke-width="3" stroke-dasharray="7 5" fill="none"/>
  <path d="M80 350 H440" stroke="${dark}" stroke-width="25"/><path d="M80 350 H440" stroke="#c1ac95" stroke-width="5" stroke-dasharray="6 4"/>
  <rect x="354" y="345" width="16" height="56" rx="6" fill="${tape}" stroke="${dark}" stroke-width="5"/>
  <g transform="translate(259 442)"><rect x="-54" y="-37" width="108" height="74" rx="9" fill="${dark}" stroke="#e2b27b" stroke-width="4"/>${patch}</g>
  <path d="M100 516 H415" stroke="${dark}" stroke-width="17"/><path d="M100 516 H415" stroke="${tape}" stroke-width="7" stroke-dasharray="12 5"/>
  <rect x="550" width="170" height="640" fill="${dark}"/><rect x="580" width="114" height="640" fill="#969696"/>
  <path d="M588 0 V640 M686 0 V640" stroke="#e2c49b" stroke-width="4" stroke-dasharray="9 7"/>
  <rect x="554" y="421" width="166" height="38" rx="6" fill="${dark}"/><path d="M581 437 H694" stroke="${tape}" stroke-width="9"/>
  </svg>`;
}

async function body(who, layout, targets, scale, fine) {
  const r = rigs[who], parts = read(r, fine), T = `${SRC}tex/${who}_`, skin = await raw(T + "skin.jpg"), cloth = await raw(T + "cloth.png"), hair = await raw(T + "hair.png"), shoes = await raw(T + "shoes.jpg"), eye = await raw(SRC + "tex/eye.png"), hat = parts.hat && (await raw(T + "hat.png")), brow = await raw(T + "brow.png");
  const S = parts.skin;
  // Brows are painted on the face: every brow corner lands on the closest skin.
  const headIx = [], handIx = [], restIx = [];
  for (let t = 0; t < S.ix.length; t += 3) { const u = (S.uv[S.ix[t] * 2] + S.uv[S.ix[t + 1] * 2] + S.uv[S.ix[t + 2] * 2]) / 3, v = (S.uv[S.ix[t] * 2 + 1] + S.uv[S.ix[t + 1] * 2 + 1] + S.uv[S.ix[t + 2] * 2 + 1]) / 3, k = [S.ix[t], S.ix[t + 1], S.ix[t + 2]]; if (u > 0.6 && v > 0.15 && v < 0.75) headIx.push(...k); else if (v > 0.88 && u < 0.76) handIx.push(...k); else restIx.push(...k); }
  if (parts.brow) {
    const b = parts.brow, at = Array.from({ length: b.n }, (_, i) => { let best = null, d = 1e9; const p = V().fromArray(b.pos, i * 3), q = V(), e = V(); for (let t = 0; t < headIx.length; t++) { q.fromArray(S.pos, headIx[t] * 3); const l = q.distanceToSquared(p); if (l < d) { d = l; best = t - (t % 3); } } // Then the exact spot on the triangles around that corner.
      let uv = null, bd = 1e9; const c0 = headIx.slice(best, best + 3), centre = V().fromArray(S.pos, c0[0] * 3);
      for (let t = 0; t < headIx.length; t += 3) { const A = V().fromArray(S.pos, headIx[t] * 3); if (A.distanceTo(centre) > 0.04) continue; const B = V().fromArray(S.pos, headIx[t + 1] * 3), C = V().fromArray(S.pos, headIx[t + 2] * 3), e1 = B.clone().sub(A), e2 = C.clone().sub(A), w = p.clone().sub(A), a = e1.dot(e1), bb = e1.dot(e2), c = e2.dot(e2), f = w.dot(e1), g = w.dot(e2), den = a * c - bb * bb || 1e-12; let u = (c * f - bb * g) / den, v = (a * g - bb * f) / den; u = Math.max(0, Math.min(1, u)); v = Math.max(0, Math.min(1 - u, v)); e.copy(A).addScaledVector(e1, u).addScaledVector(e2, v); const l = e.distanceTo(p); if (l < bd) { bd = l; uv = [0, 1].map((k) => S.uv[headIx[t] * 2 + k] * (1 - u - v) + S.uv[headIx[t + 1] * 2 + k] * u + S.uv[headIx[t + 2] * 2 + k] * v); } }
      return uv; });
    for (let t = 0; t < b.ix.length; t += 3) { const k = [b.ix[t], b.ix[t + 1], b.ix[t + 2]], p = k.map((i) => [at[i][0] * skin.w, at[i][1] * skin.h]); triangle(...p, skin.w, skin.h, (x, y, u, v, w) => { const s = [0, 1].map((c) => b.uv[k[0] * 2 + c] * u + b.uv[k[1] * 2 + c] * v + b.uv[k[2] * 2 + c] * w), i = (Math.min(brow.h - 1, Math.floor(s[1] * brow.h)) * brow.w + Math.min(brow.w - 1, Math.floor(s[0] * brow.w))) * 4, a = (brow.data[i + 3] / 255) * 0.8, o = (y * skin.w + x) * 4; for (let c = 0; c < 3; c++) skin.data[o + c] = skin.data[o + c] * (1 - a) + (brow.data[i + c] * 0.6 + 14) * a; }); }
  }
  if (parts.hat) { tuck(parts.hair, parts.hat, 0.05, 0.022, 0.03); tuck(S, parts.hat, 0.05, 0.03, 0.01); }
  if (face[who]) groom(who, S, parts.hair, fine);
  tuck(S, parts.hair, .04, face[who] ? .003 : .009, .004);
  tuck(S, parts.cloth, 0.035, 0.02, 0.006); tuck(S, parts.shoes, 0.03, 0.012); tuck(parts.shoes, parts.cloth, 0.04, 0.016, 0.006);
  for (let i = 0; i < skin.data.length; i += 4) { const y = skin.data[i] * 0.3 + skin.data[i + 1] * 0.59 + skin.data[i + 2] * 0.11; for (let c = 0; c < 3; c++) skin.data[i + c] = Math.min(255, (skin.data[i + c] * 0.84 + y * 0.16) * 1.05); }
  // Clothes: shirt or trousers per island, and a neutral version that takes a tint.
  const C = parts.cloth, high = islands(C), hip = r.bind[index(r)[0]].p.y, topIx = [], lowIx = []; for (let t = 0; t < C.ix.length; t += 3) (high(C.ix[t]) > hip + 0.03 ? topIx : lowIx).push(C.ix[t], C.ix[t + 1], C.ix[t + 2]);
  const relief = new Float32Array(cloth.w * cloth.h), mask = new Uint8Array(cloth.w * cloth.h), colors = {};
  for (const [name, ix, neutral] of [["top", topIx, true], ["bottom", lowIx, SUIT.has(who) || who === "ejecutiva"]]) {
    const own = new Uint8Array(cloth.w * cloth.h), ch = [[], [], []];
    for (let t = 0; t < ix.length; t += 3) triangle(...[0, 1, 2].map((c) => [C.uv[ix[t + c] * 2] * cloth.w, C.uv[ix[t + c] * 2 + 1] * cloth.h]), cloth.w, cloth.h, (x, y) => { own[y * cloth.w + x] = 1; });
    for (let i = 0; i < own.length; i += 7) if (own[i]) for (let c = 0; c < 3; c++) ch[c].push(cloth.data[i * 4 + c]);
    const ref = ch.map(median), rl = ref.map(lin), L = 0.2126 * rl[0] + 0.7152 * rl[1] + 0.0722 * rl[2]; colors[name] = ref;
    for (let i = 0; i < own.length; i++) { if (!own[i]) continue; if (!neutral) { mask[i] = 255; continue; }
      const c = [0, 1, 2].map((k) => cloth.data[i * 4 + k]), far = Math.hypot(c[0] - ref[0], c[1] - ref[1], c[2] - ref[2]), m = name === "bottom" ? 1 : 1 - Math.min(1, Math.max(0, (far - 55) / 45)), l = c.map(lin), y = (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]) / Math.max(L, 0.004), g = srgb(Math.min(1, 0.5 * Math.min(1.7, Math.max(0.25, y ** (L < 0.03 ? 0.35 : 0.9)))));
      mask[i] = m * 255; for (let k = 0; k < 3; k++) cloth.data[i * 4 + k] = c[k] * (1 - m) + g * m; }
    tailor(C, ix, name === "top", hip, who, fine, cloth, mask, own, relief);
  }
  const owned = new Uint8Array(cloth.w * cloth.h); // Grow the borders, so mip levels stay clean.
  for (const ix of [topIx, lowIx]) for (let t = 0; t < ix.length; t += 3) triangle(...[0, 1, 2].map((c) => [C.uv[ix[t + c] * 2] * cloth.w, C.uv[ix[t + c] * 2 + 1] * cloth.h]), cloth.w, cloth.h, (x, y) => { // Paint of the neighbours that leaked into the trousers does not count.
    const i = y * cloth.w + x, d = cloth.data, b = colors.bottom; if (ix === lowIx && !SUIT.has(who) && who !== "ejecutiva" && (d[i * 4] - d[i * 4 + 1] > 70 || (b[2] > 75 && d[i * 4 + 2] < b[2] * 0.7))) return; owned[i] = 1; });
  { const w = cloth.w, todo = new Int32Array(w * cloth.h); let end = 0; for (let i = 0; i < owned.length; i++) if (owned[i]) todo[end++] = i;
    for (let at = 0; at < end; at++) { const i = todo[at], x = i % w; for (const k of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (k < 0 || k >= owned.length || owned[k]) continue; owned[k] = 1; for (let c = 0; c < 3; c++) cloth.data[k * 4 + c] = cloth.data[i * 4 + c]; mask[k] = mask[i]; relief[k] = relief[i]; todo[end++] = k; } } }
  if (fine) {
    // Follow the fall of the long UV strips. The short cut has two
    // islands with their own grain already in the source.
    for (let y=0;y<hair.h;y++) for (let x=0;x<hair.w;x++) {
      const i=4*(y*hair.w+x), u=x+5*Math.sin(.023*y+.037*x)+2*Math.cos(.04*y);
      const strand=noise(Math.floor(u*.54),3)*.53 + noise(Math.floor(u*.14),4)*.4;
      // Stagger the tips on both UV islands of the shoulder cut. A
      // shared cutout mask also gives the reduced mesh the same edge.
      if (who === "estudiante") {
        const section = x / hair.w < .62 ? .985 : .71;
        const end = section - .08 + .024*Math.sin(.068*u) + .018*Math.cos(.157*u) + .035*noise(u>>2,9);
        hair.data[i+3] *= sat(.5 + (end - y/hair.h)*65);
      }
      const gain=who==="estudiante" ? 1.29+strand : 1.16 + .28*noise(x>>1,y>>1);
      for (let k=0;k<3;k++) hair.data[i+k]=byte(gain*hair.data[i+k]+3);
    }
  }
  colors.hair = bleed(hair); colors.skin = [0, 1, 2].map((c) => median(Array.from({ length: 400 }, (_, i) => skin.data[(Math.floor(skin.h * 0.1) * skin.w + Math.floor(skin.w * (0.3 + i * 0.0005))) * 4 + c]))); colors.shoes = [0, 1, 2].map((c) => { let s = 0, n = 0; for (let i = 0; i < shoes.w * shoes.h; i += 11) if (shoes.data[i * 4] + shoes.data[i * 4 + 1] > 30) { s += shoes.data[i * 4 + c]; n++; } return s / Math.max(1, n); });
  // The pieces.
  const lock = (p) => ({ ...p, lock: true }), P = { head: lock(piece(S, headIx, KIND.skin, "head")), hands: lock(piece(S, handIx, KIND.skin, "hands")), body: lock(piece(S, restIx, KIND.skin, "body")), top: piece(C, topIx, KIND.top, "cloth"), bottom: piece(C, lowIx, KIND.bottom, "cloth"), hair: piece(parts.hair, parts.hair.ix, KIND.hair, "hair"), shoes: piece(parts.shoes, parts.shoes.ix, KIND.shoes, "shoes"), eye: piece(parts.eye, parts.eye.ix, KIND.eye, "eye") };
  {
    for (let i=0;i<C.n;i++) {
      const p = V().fromArray(C.pos,3*i), top = high(i) > hip + .03;
      p.addScaledVector(V().fromArray(C.nor,3*i), .002 + .005*sat((Math.abs(p.x)-.14)*20)*Number(top) + folds(p.x,p.y,p.z,top,hip)).toArray(C.pos,3*i);
    }
  }
  if (fine) {
    P.locks = locks(who,parts.hair,hair);
    P.sleeves = hemmed(C,topIx,true);
    P.cuffs = hemmed(C,lowIx,false);
  }
  if (hat) P.hat = piece(parts.hat, parts.hat.ix, KIND.hat, "hat");
  const ph = phone(r); P.phone = piece(ph, ph.ix, KIND.phone, "phone"); if (PACK.has(who)) { const b = backpack(r, C, fine); P.pack = piece(b, b.ix, KIND.pack, "pack"); }
  // The sheet.
  const [W, H] = layout.size, rgb = Buffer.alloc(W * H * 3, 128), msk = Buffer.alloc(W * H * 3), nrm = Buffer.alloc(W * H * 3); for (let i = 0; i < W * H; i++) { nrm[i * 3] = nrm[i * 3 + 1] = 128; nrm[i * 3 + 2] = 255; }
  const box = {}, pad = 4 * scale;
  const blit = async (cell, image, area, put) => {
    const [x, y, w, h] = layout[cell], iw = w - 2 * pad, ih = h - 2 * pad, l = Math.max(0, Math.floor(area[0] * image.w)), t = Math.max(0, Math.floor(area[1] * image.h)), cw = Math.max(1, Math.min(image.w - l, Math.ceil((area[2] - area[0]) * image.w))), ch = Math.max(1, Math.min(image.h - t, Math.ceil((area[3] - area[1]) * image.h)));
    const d = await sharp(image.data, { raw: { width: image.w, height: image.h, channels: image.c ?? 4 } }).extract({ left: l, top: t, width: cw, height: ch }).resize(iw, ih, { fit: "fill" }).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: "copy" }).raw().toBuffer(), c = image.c ?? 4;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(((y + j) * W + x + i) * 3, d, (j * w + i) * c);
    return [(x + pad) / W, (y + pad) / H, iw / W, ih / H, l / image.w, t / image.h, cw / image.w, ch / image.h];
  };
  const area = (p) => { let a = [1, 1, 0, 0]; for (const i of p.ix) { const u = p.src.uv[i * 2], v = p.src.uv[i * 2 + 1]; a = [Math.min(a[0], u), Math.min(a[1], v), Math.max(a[2], u), Math.max(a[3], v)]; } return a; };
  const color = (o, d, i) => { rgb[o] = d[i]; rgb[o + 1] = d[i + 1]; rgb[o + 2] = d[i + 2]; };
  for (const k of ["head", "hands", "body"]) if (P[k].ix.length) box[k] = await blit(k, skin, area(P[k]), color);
  box.shoes = await blit("shoes", shoes, area(P.shoes), color); box.eye = await blit("eye", eye, area(P.eye), color); if (hat) box.hat = await blit("hat", hat, area(P.hat), color);
  box.hair = await blit("hair", hair, area(P.hair), (o, d, i) => { color(o, d, i); msk[o] = d[i + 3]; });
  const all = { ix: C.ix, src: C }; box.cloth = await blit("cloth", cloth, area(all), color); { const m4 = Buffer.alloc(mask.length * 4, 255); mask.forEach((v, i) => { m4[i * 4] = m4[i * 4 + 1] = m4[i * 4 + 2] = v; }); await blit("cloth", { data: m4, w: cloth.w, h: cloth.h }, area(all), (o, d, i) => { msk[o + 1] = d[i]; }); }
  if (P.pack) { const pk = await raw(Buffer.from(packSvg(who))); box.pack = await blit("pack", pk, [0, 0, 1, 1], (o, d, i) => { const m = Math.abs(d[i] - d[i + 2]) < 14 ? 1 : 0; for (let c = 0; c < 3; c++) rgb[o + c] = byte(d[i + c] * (1 + .21*noise(o/3%W, Math.floor(o/3/W)))); msk[o + 1] = m * 255; }); }
  let bump = false;
  if (fine) {
    const w = cloth.w, n = await sharp(`${SRC}tex/${who}_clothn.jpg`).resize(w, cloth.h).ensureAlpha().raw().toBuffer();
    for (let i = w; i < relief.length-w; i++) {
      const dx = (relief[i+1] - relief[i-1]) * 285, dy = (relief[i+w] - relief[i-w]) * 285;
      const q = V((n[4*i]-128)/128 - dx, (n[4*i+1]-128)/128 - dy, 1).normalize();
      for (let j = 0; j < 3; j++) n[4*i+j] = byte(128 + 127*q.getComponent(j));
    }
    await blit("cloth", { data: n, w: cloth.w, h: cloth.h }, area(all), (o, d, i) => { nrm[o] = d[i]; nrm[o + 1] = d[i + 1]; nrm[o + 2] = d[i + 2]; }); bump = true;
  }
  const sw = {}; { const [x, y, w, h] = layout.swatch, c = { ...colors, phone: [22, 23, 26], screen: [120, 140, 165], cloth: [200, 200, 200] }, cw = w / 4, ch = h / 2;
    SWATCH.forEach((n, k) => { const cx = x + (k % 4) * cw, cy = y + (k >> 2) * ch, tint = n === "top" || (n === "bottom" && (SUIT.has(who) || who === "ejecutiva")); for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const o = ((cy + j) * W + cx + i) * 3; for (let q = 0; q < 3; q++) rgb[o + q] = tint ? 188 : c[n][q]; msk[o + 1] = n === "top" || n === "bottom" ? 255 : 0; msk[o] = 255; } sw[n] = [(cx + cw / 2) / W, (cy + ch / 2) / H]; }); }
  // Levels of detail.
  const shown = targets.some((t) => t.far) ? outer(P.head) : P.head;
  const levels = targets.map((goal, level) => {
    const out = { lite: [], pos: [], nor: [], uv: [], jn: [], wt: [], kd: [], ix: [] };
    for (const [name, p] of Object.entries(P)) {
      const far = goal.far, ix = name === "phone" || name === "pack" || name === "locks" || name === "sleeves" || name === "cuffs" ? (far ? [] : p.ix) : simplify(far && name === "head" ? shown : p, goal[name] ?? 0, far && name !== "hair"), seen = new Map(), b = box[p.cell], s = p.src;
      for (const i of ix) {
        let k = seen.get(i);
        if (k === undefined) {
          k = out.kd.length; seen.set(i, k); for (let c = 0; c < 3; c++) { out.pos.push(Math.round(s.pos[i * 3 + c] * 8192)); out.nor.push(Math.round(s.nor[i * 3 + c] * 127)); }
          const flat = far && name !== "hair"; let uv = name === "phone" ? sw[s.uv[i * 2] > 0.5 ? "screen" : "phone"] : flat ? sw[p.kind === KIND.skin ? "skin" : name === "hat" ? "cloth" : name] : [b[0] + (b[2] * (s.uv[i * 2] - b[4])) / b[6], b[1] + (b[3] * (s.uv[i * 2 + 1] - b[5])) / b[7]];
          out.uv.push(...uv.map((v) => v)); out.kd.push(p.kind);
          let left = 255; const w = [0, 1, 2, 3].map((c) => Math.round(s.wt[i * 4 + c] * 255)); w[0] = left - w[1] - w[2] - w[3]; for (let c = 0; c < 4; c++) { out.jn.push(s.jn[i * 4 + c]); out.wt.push(w[c]); }
        }
        out.ix.push(k);
      }
      if (fine && !["locks","sleeves","cuffs"].includes(name)) {
        const target = {head:1250, hands:490, top:620, bottom:460, hair:990, body:390}[name];
        const cheap = target ? simplify({...p,ix},target,false) : ix;
        for (const i of cheap) out.lite.push(seen.get(i));
      }
    }
    if (!level) shade(out,fine); else out.ao = out.kd.map(()=>255);
    return out;
  });
  console.log(who, levels.map((l) => l.ix.length / 3 + " tris " + l.kd.length + " verts").join(" | "), "top", colors.top.join(), "bottom", colors.bottom.join());
  return { levels, rgb, msk, nrm, bump, W, H, colors, joints: index(r).flatMap((j) => r.bind[j].p.toArray().map((v) => +v.toFixed(4))), hip };
}
const join = (list, offsets) => { // Everything in one set of arrays. `offsets` moves the uv into the shared sheet.
  const o = { ao: [], pos: [], nor: [], uv: [], jn: [], wt: [], kd: [], ix: [] }, ranges = [];
  list.forEach((l, k) => { const f = offsets(k); ranges.push([o.kd.length, l.kd.length, o.ix.length, l.ix.length]); for (const n of ["pos", "nor", "jn", "wt", "kd", "ix", "ao"]) for (const v of l[n]) o[n].push(v); l.uv.forEach((v, i) => o.uv.push(Math.round(Math.min(1, Math.max(0, f[i % 2] + v * f[2 + (i % 2)])) * 65535))); });
  return { ranges, arrays: { ao: Uint8Array.from(o.ao), pos: Int16Array.from(o.pos), nor: Int8Array.from(o.nor), uv: Uint16Array.from(o.uv), jn: Uint8Array.from(o.jn), wt: Uint8Array.from(o.wt), kd: Uint8Array.from(o.kd), ix: Uint16Array.from(o.ix) } };
};
const only = process.argv[2];
if (!only || only === "crowd") {
  const G = [{ head: 980, hands: 300, body: 300, top: 460, bottom: 300, hair: 500, shoes: 200, eye: 92, hat: 140 }, { head: 500, hands: 130, body: 150, top: 300, bottom: 200, hair: 280, shoes: 110, eye: 24, hat: 80 }, { far: true, head: 64, hands: 20, body: 44, top: 100, bottom: 84, hair: 90, shoes: 44, hat: 24 }];
  const people = [], list = [], [cw, ch] = CROWD.size, W = cw * 4, H = ch * 3, rgb = Buffer.alloc(W * H * 3), msk = Buffer.alloc(W * H * 3);
  for (const who of WHO) { const b = await body(who, CROWD, G, 1, false), k = people.length, x = (k % 4) * cw, y = Math.floor(k / 4) * ch; for (let j = 0; j < ch; j++) { b.rgb.copy(rgb, ((y + j) * W + x) * 3, j * cw * 3, (j + 1) * cw * 3); b.msk.copy(msk, ((y + j) * W + x) * 3, j * cw * 3, (j + 1) * cw * 3); } people.push({ id: who, woman: WOMEN.has(who), scale: SCALE[who] ?? 1, hip: +b.hip.toFixed(4), joints: b.joints, top: b.colors.top, bottom: b.colors.bottom, pack: PACK.has(who) }); list.push(...b.levels); }
  const { ranges, arrays } = join(list, (i) => { const k = Math.floor(i / G.length); return [(k % 4) / 4, Math.floor(k / 4) / 3, 1 / 4, 1 / 3]; });
  people.forEach((p, k) => (p.lods = ranges.slice(k * G.length, (k + 1) * G.length)));
  pack("crowd.bin", { people }, arrays);
  await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).resize(2048, 2048, { fit: "fill" }).webp({ quality: 90, effort: 6, smartSubsample: true }).toFile(OUT + "crowd.webp"); await sharp(msk, { raw: { width: W, height: H, channels: 3 } }).resize(1024, 1024, { fit: "fill" }).webp({ quality: 80, effort: 6 }).toFile(OUT + "crowd_m.webp");
}
for (const who of ["chavo", "estudiante"]) if (!only || only === "players" || only === who) {
  const b = await body(who, SOLO, [{ head: 9000, hands: 4000, body: 1600, top: 2000, bottom: 1600, hair: 3000, shoes: 900, eye: 172 }], 2, true), { ranges, arrays } = join(b.levels, () => [0, 0, 1, 1]);
  arrays.lite = Uint16Array.from(b.levels[0].lite);
  pack(who + ".bin", { id: who, woman: WOMEN.has(who), scale: SCALE[who] ?? 1, hip: +b.hip.toFixed(4), joints: b.joints, top: b.colors.top, bottom: b.colors.bottom, bump: b.bump, lods: ranges }, arrays);
  const raw3 = { raw: { width: b.W, height: b.H, channels: 3 } }; await sharp(b.rgb, raw3).webp({ quality: 93, effort: 6, smartSubsample: true }).toFile(OUT + who + ".webp"); await sharp(b.msk, raw3).resize(1024, 512).webp({ quality: 82, effort: 6 }).toFile(OUT + who + "_m.webp"); await sharp(b.nrm, raw3).webp({ quality: 93, effort: 6, smartSubsample: true }).toFile(OUT + who + "_n.webp");
}
