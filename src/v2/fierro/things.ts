// The old things and the pile. Seven low, hand-built shapes drawn as seven
// instanced meshes: the ones waiting on the sidewalk, the ones in flight and
// the ones already on the truck share the same instances.
import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type Scene } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress } from "../../core/env";
import { BED } from "./truck";
import { KINDS } from "./shared/rules.mjs";

type Size = { w: number; h: number; d: number; flat?: boolean }; // Resting box on the truck. flat: lies down in the pile.
const SIZES: Size[] = [
  { w: .52, h: .31, d: .4 }, // microondas
  { w: .6, h: .88, d: .6 }, // tambo
  { w: 1.36, h: .24, d: 1.9, flat: true }, // colchón
  { w: 1.4, h: .2, d: 1.94, flat: true }, // base de cama
  { w: .76, h: .92, d: .62 }, // estufa
  { w: .64, h: .94, d: .62 }, // lavadora
  { w: .74, h: 1.7, d: .68 }, // refri
];
const TINTS = [0xffffff, 0xf3ead2, 0xd8ecd9, 0xe8d2c4, 0xcfdfe9, 0xf6e7a6];

function tinted(geo: BufferGeometry, hex: number) {
  const c = new Color(hex), n = geo.getAttribute("position").count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute("color", new BufferAttribute(a, 3)); geo.deleteAttribute("uv");
  return geo;
}
const box = (hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const g = new BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); return tinted(g.translate(x, y, z), hex); };
const tube = (hex: number, r: number, h: number, x = 0, y = 0, z = 0, axis: "x" | "y" | "z" = "y", sides = 12) => { const g = new CylinderGeometry(r, r, h, sides); if (axis === "x") g.rotateZ(Math.PI / 2); if (axis === "z") g.rotateX(Math.PI / 2); return tinted(g.translate(x, y, z), hex); };

// Every shape stands on y = 0, centred, with its front towards +Z.
function shapes(): BufferGeometry[] {
  const white = 0xe9e6dc, dark = 0x23262d, steel = 0x8b939b, rust = 0x8a4a28, gold = 0xc9a24a;
  const micro = [box(white, .52, .3, .4, 0, .16), box(dark, .33, .21, .02, -.07, .16, .2), box(0x9fa7ad, .12, .24, .02, .18, .16, .2), box(dark, .04, .04, .03, .18, .09, .21), box(dark, .5, .02, .38, 0, .005)];
  const drum = [tube(0x2f5f9a, .29, .86, 0, .44), tube(0x274f80, .3, .04, 0, .3), tube(0x274f80, .3, .04, 0, .6), tube(0x23476f, .3, .03, 0, .875), tube(rust, .296, .16, 0, .09), tube(dark, .05, .03, .14, .885)];
  const mattress = [box(0xe7e1d0, 1.36, .22, 1.9, 0, .12)];
  for (let i = 0; i < 6; i++) mattress.push(box(i % 2 ? 0x7fa3b8 : 0xc98f8f, .08, .225, 1.9, -.55 + i * .22, .12));
  mattress.push(box(0xb9ae93, 1.37, .03, 1.91, 0, .12), box(0x8c7a5a, .34, .01, .42, .28, .236, .4)); // Piping and a stain nobody mentions.
  const frame = [box(0x6f5236, 1.4, .09, .07, 0, .1, .93), box(0x6f5236, 1.4, .09, .07, 0, .1, -.93), box(0x6f5236, .07, .09, 1.94, .66, .1), box(0x6f5236, .07, .09, 1.94, -.66, .1)];
  for (let i = 0; i < 7; i++) frame.push(box(i === 3 ? 0xa98a5c : 0x8a6a45, 1.3, .03, .11, 0, .16, -.78 + i * .26));
  for (const [x, z] of [[.62, .9], [-.62, .9], [.62, -.9], [-.62, -.9]]) frame.push(box(0x5a4129, .08, .14, .08, x, .03, z));
  const stove = [box(white, .76, .86, .6, 0, .45), box(dark, .74, .03, .58, 0, .895), box(dark, .5, .3, .02, 0, .36, .305), box(steel, .56, .03, .04, 0, .58, .32), box(0xcfc9b8, .76, .1, .05, 0, .8, .31), box(rust, .2, .22, .01, -.26, .2, .306)];
  for (const [x, z] of [[.2, .14], [-.2, .14], [.2, -.14], [-.2, -.14]]) stove.push(tube(0x3a3d44, .1, .03, x, .92, z));
  for (let i = 0; i < 5; i++) stove.push(tube(i === 2 ? rust : dark, .03, .04, -.28 + i * .14, .8, .345, "z", 8));
  const washer = [box(white, .64, .86, .62, 0, .45), box(0xcfd6da, .64, .12, .16, 0, .93, -.22), tube(0xaab4ba, .22, .03, 0, .89, .06), tube(steel, .03, .05, .2, .96, -.14, "z", 8), tube(0x3c78b4, .03, .05, -.2, .96, -.14, "z", 8), box(dark, .6, .04, .58, 0, .02), box(rust, .18, .16, .01, .2, .16, .312)];
  const fridge = [box(white, .74, 1.68, .64, 0, .86), box(0xd9d5c9, .7, .5, .04, 0, 1.42, .34), box(0xd9d5c9, .7, 1.08, .04, 0, .6, .34), box(steel, .03, .3, .05, .3, 1.36, .38), box(steel, .03, .46, .05, .3, .86, .38), box(dark, .7, .03, .62, 0, .015), box(gold, .09, .07, .012, -.16, 1.5, .366), box(rust, .26, .2, .01, -.18, .22, .362), box(dark, .5, .5, .03, 0, .5, -.335)];
  return [micro, drum, mattress, frame, stove, washer, fridge].map((parts) => { const g = mergeGeometries(parts)!; for (const p of parts) p.dispose(); return g; });
}

export type Thing = { kind: number; slot: number; tint: number };
const CAP = 80;

export function createThings(scene: Scene) {
  const material = dress(new MeshStandardMaterial({ vertexColors: true, roughness: .74, metalness: .08 }), "fierro-thing");
  const meshes = shapes().map((geo, k) => {
    const m = new InstancedMesh(geo, material, CAP); m.name = "Fierro viejo · " + KINDS[k].id;
    m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  });
  const used = meshes.map(() => 0), color = new Color();
  return {
    sizes: SIZES,
    add(kind: number, seed: number): Thing {
      const slot = used[kind]++; meshes[kind].count = used[kind];
      const tint = kind === 1 ? [0xffffff, 0xd9c9a0, 0xc4d6c1][seed % 3] : TINTS[seed % TINTS.length];
      meshes[kind].setColorAt(slot, color.setHex(tint)); meshes[kind].instanceColor!.needsUpdate = true;
      return { kind, slot, tint };
    },
    place(t: Thing, m: Matrix4) { meshes[t.kind].setMatrixAt(t.slot, m); meshes[t.kind].instanceMatrix.needsUpdate = true; },
    dispose() { for (const m of meshes) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } material.dispose(); },
  };
}

type Placed = { thing: Thing; x: number; y: number; z: number; yaw: number; tip: number; lean: number; phase: number };
const CELL = .1, MARGIN = .9; // The pile may overhang the bed by up to 90 cm once it clears the rails.
const NX = Math.round((BED.half * 2 + MARGIN * 2) / CELL), NZ = Math.round((BED.front - BED.back + MARGIN * 2) / CELL);

/** Stacks boxes on a height map of the bed. Above the rails the load spreads and overhangs. */
export function createPile(things: ReturnType<typeof createThings>, random: () => number) {
  const heights = new Float32Array(NX * NZ), placed: Placed[] = [];
  const m = new Matrix4(), q = new Quaternion(), tilt = new Quaternion(), p = new Vector3(), one = new Vector3(1, 1, 1), up = new Vector3(0, 1, 0), ax = new Vector3(1, 0, 0), az = new Vector3(0, 0, 1);
  let swayX = 0, swayZ = 0, vx = 0, vz = 0, top = 0, kg = 0;
  const x0 = -BED.half - MARGIN, z0 = BED.back - MARGIN;
  function rest(x: number, z: number, w: number, d: number) {
    let h = 0;
    for (let j = Math.max(0, Math.floor((z - d / 2 - z0) / CELL)); j <= Math.min(NZ - 1, Math.floor((z + d / 2 - z0) / CELL)); j++)
      for (let i = Math.max(0, Math.floor((x - w / 2 - x0) / CELL)); i <= Math.min(NX - 1, Math.floor((x + w / 2 - x0) / CELL)); i++) h = Math.max(h, heights[j * NX + i]);
    return h;
  }
  function slot(kind: number) {
    const s = things.sizes[kind]; let best: { x: number; y: number; z: number; w: number; d: number; turned: boolean } | undefined, cost = Infinity;
    for (let n = 0; n < 60; n++) {
      // Long things ride lengthwise; boxes may turn a quarter.
      const turned = !s.flat && random() < .4, w = turned ? s.d : s.w, d = turned ? s.w : s.d;
      const x = (random() * 2 - 1) * (BED.half + MARGIN - w / 2), z = BED.back - MARGIN + d / 2 + random() * (BED.front - BED.back + MARGIN * 2 - d);
      const y = rest(x, z, w, d), railTop = BED.rail - BED.floor;
      // Inside the stakes until the load clears them, then a growing overhang.
      const over = y >= railTop ? Math.min(MARGIN, .18 + (y - railTop) * .3) : -.03;
      if (Math.abs(x) + w / 2 > BED.half + over) continue;
      if (z - d / 2 < BED.back - (y >= .25 ? Math.min(MARGIN, .25 + y * .25) : .1) || z + d / 2 > BED.front + (y >= railTop + .2 ? Math.min(.8, over) : -.02)) continue;
      const c = y + (Math.abs(x) * .25 + Math.abs(z - (BED.back + BED.front) / 2) * .12) + random() * .05;
      if (c < cost) { cost = c; best = { x, y, z, w, d, turned }; }
    }
    return best ?? { x: 0, y: rest(0, -1.5, s.w, s.d), z: -1.5, w: s.w, d: s.d, turned: false };
  }
  return {
    get count() { return placed.length; },
    get kg() { return kg; },
    get top() { return top; },
    /** Reserves the spot now, so two things in flight never claim the same place. */
    reserve(thing: Thing) {
      const s = things.sizes[thing.kind], at = slot(thing.kind);
      for (let j = Math.max(0, Math.floor((at.z - at.d / 2 - z0) / CELL)); j <= Math.min(NZ - 1, Math.floor((at.z + at.d / 2 - z0) / CELL)); j++)
        for (let i = Math.max(0, Math.floor((at.x - at.w / 2 - x0) / CELL)); i <= Math.min(NX - 1, Math.floor((at.x + at.w / 2 - x0) / CELL)); i++) heights[j * NX + i] = at.y + s.h;
      top = Math.max(top, at.y + s.h); kg += KINDS[thing.kind].kg;
      const item: Placed = { thing, x: at.x, y: at.y, z: at.z, yaw: (at.turned ? Math.PI / 2 : 0) + (random() - .5) * .34 + (random() < .5 ? Math.PI : 0), tip: (random() - .5) * .12, lean: (random() - .5) * .1, phase: random() * 6.28 };
      return item;
    },
    land(item: Placed) { placed.push(item); vz -= .5; },
    /** Local pose of a reserved thing, for the flight. */
    local(item: Placed, out: Matrix4) {
      q.setFromAxisAngle(up, item.yaw); tilt.setFromAxisAngle(ax, item.tip); q.multiply(tilt); tilt.setFromAxisAngle(az, item.lean); q.multiply(tilt);
      return out.compose(p.set(item.x, BED.floor + item.y, item.z), q, one);
    },
    /** lateral and forward are accelerations in m/s² felt by the load. */
    update(dt: number, truck: Matrix4, lateral: number, forward: number, speed: number, clock: number) {
      // Two soft springs. The taller the pile, the lazier and wider the sway.
      const lazy = 1 + top * .22, w2 = (5.2 / lazy) ** 2, damp = 2 * .16 * (5.2 / lazy);
      vx += (-w2 * swayX - damp * vx + lateral * .016) * dt; swayX += vx * dt;
      vz += (-w2 * swayZ - damp * vz - forward * .012) * dt; swayZ += vz * dt;
      swayX = Math.max(-.2, Math.min(.2, swayX)); swayZ = Math.max(-.17, Math.min(.17, swayZ));
      const rattle = Math.min(1, speed / 9) * .011;
      for (const item of placed) {
        const lift = item.y + things.sizes[item.thing.kind].h * .5, k = Math.pow(lift, 1.25);
        const jx = Math.sin(clock * 9.1 + item.phase) * rattle * (.4 + lift * .5), jz = Math.cos(clock * 7.3 + item.phase * 1.7) * rattle * (.4 + lift * .5);
        q.setFromAxisAngle(up, item.yaw);
        tilt.setFromAxisAngle(ax, item.tip + (swayZ + jz) * (.5 + lift * .34)); q.premultiply(tilt);
        tilt.setFromAxisAngle(az, item.lean - (swayX + jx) * (.5 + lift * .34)); q.premultiply(tilt);
        m.compose(p.set(item.x + swayX * k * 1.1, BED.floor + item.y, item.z + swayZ * k * 1.1), q, one).premultiply(truck);
        things.place(item.thing, m);
      }
    },
    /** Order and tint of the pile, for the end screen. */
    list: () => placed.map((item) => ({ kind: item.thing.kind, tint: item.thing.tint, x: item.x, y: item.y, z: item.z, yaw: item.yaw })),
  };
}
