// Pigeons of the plazas. They peck and stroll, and burst into flight when the
// player walks into the flock.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { dress } from "../core/env";
import type { Game } from "../core/types";
import { Kit } from "./furniture-models";

/** x, z, radius. */
const HOMES: [number, number, number][] = [[3606, -604, 13], [3650, -655, 12], [3585, -668, 10], [2771, -852, 12], [2560, -905, 9], [2420, -915, 9], [2473, -915, 8], [1372, -905, 12], [-168, 1650, 9], [760, 690, 8], [60, 36, 8]];
type Bird = { x: number; y: number; z: number; rot: number; wait: number; walk: number; fly: number; time: number; sx: number; sz: number; ex: number; ez: number; side: number; high: number; shy: number; pitch: number };

// Away from a plaza a short street scene can use the same pigeons.
// Furniture owns the mesh and can always reclaim it on a fast trip.
export const streetBirds = new WeakMap<Game, {
  begin(tones: readonly number[]): boolean;
  put(i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, size: number, wings: number): void;
  submit(): void;
  release(): void;
}>();

function pigeon() {
  const k = new Kit(), body = (z0: number, y0: number, r0: number, z1: number, y1: number, r1: number, hex: number) => k.pipe([[0, y0, z0], [0, (y0 + y1) / 2, (z0 + z1) / 2], [0, y1, z1]], r0, r1, 6, hex);
  body(-0.12, 0.12, 0.03, 0.0, 0.135, 0.075, 0x8b93a0); body(0.0, 0.135, 0.075, 0.1, 0.16, 0.05, 0x7d8796); body(0.09, 0.155, 0.052, 0.135, 0.225, 0.032, 0x3f6b5c); k.ball(0, 0.245, 0.15, 0.036, 6, 5, 0x5f6b7c).box(0, 0.24, 0.195, 0.014, 0.014, 0.03, 0x2b2b2b).box(0, 0.118, -0.18, 0.075, 0.012, 0.14, 0x4b525e).box(0.03, 0.04, 0.02, 0.012, 0.08, 0.012, 0xc4573f).box(-0.03, 0.04, 0.02, 0.012, 0.08, 0.012, 0xc4573f);
  const solid = k.pos.length / 3;
  for (const s of [-1, 1]) for (const [x, z, w, d] of [[0.13, 0, 0.18, 0.17], [0.28, -0.03, 0.13, 0.12]]) k.box(s * x, 0.17, z, w, 0.012, d, x > 0.2 ? 0x555d69 : 0xaab0ba);
  const n = k.pos.length / 3, g = new BufferGeometry(), c = new Float32Array(n * 3), w = new Float32Array(n), nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { w[i] = i >= solid ? 1 : 0; for (let q = 0; q < 3; q++) { c[i * 3 + q] = (k.tone[i * 4 + q] / 255) ** 2; nor[i * 3 + q] = k.nor[i * 3 + q] / 127; } }
  g.setAttribute("position", new BufferAttribute(new Float32Array(k.pos), 3)); g.setAttribute("normal", new BufferAttribute(nor, 3)); g.setAttribute("color", new BufferAttribute(c, 3)); g.setAttribute("wing", new BufferAttribute(w, 1)); g.setIndex(k.idx); return g;
}

export function createBirds(g: Game, count: number) {
  const geo = pigeon(), fly = new InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(DynamicDrawUsage); geo.setAttribute("aFly", fly);
  const flap = `if (wing > .5) { float a = sin(uTime * 26. + aFly.y) * 1.05 + .15, s = abs(position.x), up = aFly.x; transformed = mix(vec3(sign(position.x) * (.052 + s * .06), .15 - s * .07, position.z * .8 - s * .34), vec3(sign(position.x) * s * cos(a), .17 + s * sin(a), position.z), up); }`;
  const mat = dress(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: DoubleSide }), "pigeon", (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime; attribute float wing; attribute vec2 aFly;").replace("#include <begin_vertex>", "#include <begin_vertex>\n" + flap); });
  const mesh = new InstancedMesh(geo, mat, count); mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.castShadow = g.quality.tier !== "low"; mesh.frustumCulled = false; mesh.visible = false;
  const tint = new Color(); for (let i = 0; i < count; i++) { const q = Math.random(); mesh.setColorAt(i, q < 0.12 ? tint.setRGB(1.9, 1.85, 1.8) : q < 0.25 ? tint.setRGB(1.05, 0.8, 0.62) : tint.setScalar(0.6 + Math.random() * 0.6)); fly.array[i * 2 + 1] = Math.random() * 6.28; }
  const birds: Bird[] = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, rot: 0, wait: 0, walk: 0, fly: 0, time: 0, sx: 0, sz: 0, ex: 0, ez: 0, side: 0, high: 0, shy: 0, pitch: 0 }));
  const m = new Matrix4(), q = new Quaternion(), e = new Euler(0, 0, 0, "YXZ"), v = new Vector3(), one = new Vector3(1, 1, 1); let home = -1, clock = 0;
  const colors = mesh.instanceColor!;
  let borrowed = false;
  const original = colors.array.slice();
  function release() {
    if (!borrowed) return;
    for (let i = 0; i < mesh.count; i++) fly.array[i * 2] = 0;
    colors.array.set(original); colors.needsUpdate = true;
    mesh.count = count; mesh.visible = borrowed = false;
  }
  function submit() { mesh.instanceMatrix.needsUpdate = fly.needsUpdate = true; }
  streetBirds.set(g, {
    begin(tones) {
      if (home >= 0 || tones.length > count) return false;
      if (!borrowed) {
        mesh.count = tones.length;
        for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, tint.setScalar(tones[i]));
        colors.needsUpdate = true;
        mesh.visible = borrowed = true;
      }
      return true;
    },
    put(i, x, y, z, yaw, pitch, roll, size, wings) {
      m.compose(v.set(x, y, z), q.setFromEuler(e.set(pitch, yaw, roll)), one);
      mesh.setMatrixAt(i, m.scale(v.setScalar(size)));
      fly.array[i * 2] = wings;
    },
    submit, release,
  });
  const spot = (h: (typeof HOMES)[number], b: Bird) => { const a = Math.random() * 6.283, r = h[2] * Math.sqrt(Math.random()); b.ex = h[0] + Math.cos(a) * r; b.ez = h[1] + Math.sin(a) * r; };
  function settle(i: number) { home = i; for (const b of birds) { spot(HOMES[i], b); b.x = b.ex; b.z = b.ez; b.y = g.collider.floor(b.x, b.z, 0.3); b.fly = 0; b.rot = Math.random() * 6.28; b.wait = Math.random() * 3; b.walk = 0; b.shy = 0; } }
  function scare(b: Bird) {
    const h = HOMES[home]; for (let t = 0; t < 6; t++) { spot(h, b); if (Math.hypot(b.ex - g.focus.x, b.ez - g.focus.z) > 9) break; }
    b.fly = 1; b.time = 0; b.sx = b.x; b.sz = b.z; b.side = (Math.random() - 0.5) * 22; b.high = 3 + Math.random() * 6; b.shy = 0;
  }
  return { mesh, update(dt: number) {
    if ((clock -= dt) < 0) { clock = 0.5; let best = -1, d = 130; HOMES.forEach((h, i) => { const q2 = Math.hypot(h[0] - g.focus.x, h[1] - g.focus.z) + (i === home ? -12 : 0); if (q2 < d) { d = q2; best = i; } }); if (best !== home) { if (best >= 0) { release(); settle(best); } else home = -1; } mesh.visible = borrowed || home >= 0; }
    if (home < 0) return;
    const fx = g.focus.x, fz = g.focus.z, scareR = 3.2 + Math.min(9, g.speed * 1.1), data = fly.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const b = birds[i];
      if (b.fly) {
        const l = Math.hypot(b.ex - b.sx, b.ez - b.sz) || 1, life = 2.2 + l / 9; b.time += dt / life; const t = Math.min(1, b.time), s = t * t * (3 - 2 * t), arc = Math.sin(Math.PI * t), px = b.x, pz = b.z;
        b.x = b.sx + (b.ex - b.sx) * s - ((b.ez - b.sz) / l) * arc * b.side; b.z = b.sz + (b.ez - b.sz) * s + ((b.ex - b.sx) / l) * arc * b.side; b.y = 0.15 + b.high * Math.pow(arc, 0.75); b.rot = Math.atan2(b.x - px, b.z - pz); b.pitch = -0.35 * (1 - t) + 0.25 * t;
        if (t >= 1) { b.fly = 0; b.y = g.collider.floor(b.x, b.z, 0.3); b.wait = 1 + Math.random() * 2; b.pitch = 0; }
      } else {
        const d = Math.hypot(b.x - fx, b.z - fz); if (d < scareR || (b.shy > 0 && (b.shy -= dt) <= 0)) { scare(b); for (const o of birds) if (!o.fly && !o.shy && Math.hypot(o.x - b.x, o.z - b.z) < 2.6) o.shy = 0.05 + Math.random() * 0.4; }
        if (b.walk > 0) { b.walk -= dt; b.x += Math.sin(b.rot) * 0.42 * dt; b.z += Math.cos(b.rot) * 0.42 * dt; b.pitch = 0.05; }
        else if ((b.wait -= dt) < 0) { b.wait = 0.6 + Math.random() * 3; if (Math.random() < 0.6) { b.walk = 0.5 + Math.random() * 2; b.rot += (Math.random() - 0.5) * 2.4; const h = HOMES[home]; if (Math.hypot(b.x - h[0], b.z - h[1]) > h[2]) b.rot = Math.atan2(h[0] - b.x, h[1] - b.z); } }
        else b.pitch = Math.sin(b.wait * 7 + i) > 0.35 ? 0.75 : 0.02;
      }
      data[i * 2] += ((b.fly ? 1 : 0) - data[i * 2]) * Math.min(1, dt * 9); mesh.setMatrixAt(i, m.compose(v.set(b.x, b.y, b.z), q.setFromEuler(e.set(b.pitch, b.rot, 0)), one));
    }
    submit();
  } };
}
