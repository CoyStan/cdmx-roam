// The neighbours who wave from the sidewalk beside their old thing. They use
// the bodies, clips and textures the city crowd already downloaded.
import { BatchedMesh, DataTexture, FloatType, Matrix4, NearestFilter, RGBAFormat, Vector2 } from "three";
import type { Game } from "../../core/types";
import { Clips, JOINTS, linear, loadBodies, newPose, peopleMaterials, sheet, solve, type Body } from "../../life/people";

const CAST = ["dona", "don", "chavo", "estudiante", "oficinista", "ejecutiva", "taquero"];
const TOPS = [0xb32950, 0x33636a, 0xdb823b, 0x39619b, 0x6f8f3a, 0x8d5aa8, 0xd9c7a2, 0x2f4858].map((c) => linear(c));
const PANTS = [0x29334d, 0x4a3f38, 0x55606e, 0x2f3b33].map((c) => linear(c));

export type Owner = { slot: number; x: number; z: number; facing: number; body: number; top: number; pants: number; born: number; thanked: number };

export async function createOwners(g: Game, count: number) {
  const mobile = g.quality.mobile || g.quality.tier === "low";
  const [{ meta, geometry }, clips, map, mask] = await Promise.all([loadBodies("crowd"), Clips.load(), sheet("crowd", true, 4, g.quality.mobile), sheet("crowd_m", false, 4, g.quality.mobile)]);
  const stride = JOINTS * 3;
  const data = (width: number) => { const t = new DataTexture(new Float32Array(width * 4), width, 1, RGBAFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; return t; };
  const bones = data(stride * count), self = data(4 * count);
  const { material, depth } = peopleMaterials({ bones: { value: bones }, size: { value: new Vector2(stride * count, 1) }, self: { value: self }, mask: { value: mask } }, false, map);
  const bodies = CAST.map((id) => (meta.people as Body[]).find((b) => b.id === id)).filter((b): b is Body => !!b);
  const lods = bodies.map((b) => b.lods[mobile ? 2 : 1]);
  const mesh = new BatchedMesh(count, lods.reduce((a, l) => a + l[1], 0), lods.reduce((a, l) => a + l[3], 0), material);
  const models = lods.map((l) => { const geo = geometry(l), id = mesh.addGeometry(geo); geo.dispose(); return id; });
  for (let k = 0; k < count; k++) { mesh.addInstance(0); mesh.setVisibleAt(k, false); }
  mesh.frustumCulled = mesh.perObjectFrustumCulled = mesh.sortObjects = false;
  mesh.castShadow = !mobile; mesh.customDepthMaterial = depth; mesh.receiveShadow = true; mesh.name = "Fierro viejo · vecinos";
  g.scene.add(mesh);
  const pose = newPose(), mat = new Matrix4(), free = Array.from({ length: count }, (_, k) => count - 1 - k);
  const greet = clips.list.greet ? "greet" : "talk", greetSeconds = clips.seconds(greet);
  return {
    bodies: bodies.length,
    add(x: number, z: number, facing: number, seed: number, clock: number): Owner | null {
      const slot = free.pop(); if (slot === undefined) return null;
      return { slot, x, z, facing, body: seed % bodies.length, top: (seed >> 3) % TOPS.length, pants: (seed >> 6) % PANTS.length, born: clock - (seed % 40) / 10, thanked: -1 };
    },
    remove(o: Owner) { mesh.setVisibleAt(o.slot, false); free.push(o.slot); },
    hide(o: Owner) { mesh.setVisibleAt(o.slot, false); },
    who: (o: Owner) => ({ id: bodies[o.body].id, woman: !!bodies[o.body].woman }),
    /** Call once per frame per neighbour. `look` turns them towards the truck when it is close. */
    show(o: Owner, clock: number, look: number) {
      const body = bodies[o.body], prefix = body.woman ? "f-" : "";
      if (o.thanked >= 0) {
        const key = prefix + "happy"; clips.sample(key, (clock - o.thanked) * clips.list[key].fps, pose);
      } else {
        // The wave is a single take: repeat it with a breath of waiting in between.
        const t = (clock - o.born) % (greetSeconds + 1.1), wait = prefix + "wait";
        if (t < greetSeconds) clips.sample(greet, t * clips.list[greet].fps, pose);
        else clips.sample(wait, clock * clips.list[wait].fps, pose);
      }
      solve(body, clips.parent, pose, bones.image.data as Float32Array, o.slot * stride * 4);
      (self.image.data as Float32Array).set([0, 0, 0, o.slot * stride, ...TOPS[o.top], 0, ...PANTS[o.pants], 1, ...TOPS[(o.top + 3) % TOPS.length], 1], o.slot * 16);
      self.needsUpdate = bones.needsUpdate = true;
      mesh.setGeometryIdAt(o.slot, models[o.body]);
      mat.makeRotationY(look).multiplyScalar(body.scale); mat.elements[15] = 1;
      mesh.setMatrixAt(o.slot, mat.setPosition(o.x, g.collider.floor(o.x, o.z, .3), o.z));
      mesh.setVisibleAt(o.slot, Math.hypot(o.x - g.camera.position.x, o.z - g.camera.position.z) > 1.1);
    },
    dispose() { mesh.removeFromParent(); mesh.dispose(); material.dispose(); depth.dispose(); bones.dispose(); self.dispose(); },
  };
}
