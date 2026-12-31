import { BatchedMesh, DataTexture, FloatType, Matrix4, NearestFilter, RGBAFormat, Vector2 } from "three";
import { cityCrowd, walkerCount } from "../../life/city-crowd";
import type { Role } from "../../life/crowd";
import type { Game } from "../../core/types";
import { Clips, JOINTS, linear, loadBodies, newPose, peopleMaterials, sheet, solve, type Body } from "../../life/people";

export async function stallActors(g: Game, small: boolean) {
  const tops = [0x33636a, 0xdb823b, 0x259393, 0xb32950, 0x39619b].map((c) => linear(c));
  const pants = linear(0x29334d),
    bag = linear(0x9d5731);
  const names = ["dona", "don", "taquero", "estudiante", "chavo"];
  if (!small) {
    // Use exactly the same LOD, wardrobe and clip times in the crowd atlas.
    // The crowd mesh already participates in both color and shadow passes.
    const crowd = await cityCrowd(g), first = walkerCount(g);
    const ids = names.map(name => crowd.bodies.findIndex(body => body.id === name));
    const dressed = [-1, -1];
    return {
      clear() {
        crowd.mesh.setVisibleAt(first, false);
        crowd.mesh.setVisibleAt(first + 1, false);
      },
      show(k: number, index: number, x: number, z: number, a: number, role: Role, time: number, reaction: number, elapsed: number) {
        const slot = first + k, who = ids[index], flags = role === "photo" ? 1 : 0;
        if (dressed[k] !== who) {
          crowd.dress(slot, who, tops[index], pants, bag, flags);
          dressed[k] = who;
        } else crowd.flags(slot, flags);
        crowd.pose(slot, role, time * crowd.clip(who, role).fps, "talk", elapsed * crowd.clip(who, "talk").fps, reaction);
        crowd.place(slot, x, g.collider.floor(x, z, 0.3), z, a, crowd.bodies[who].scale, 1,
          Math.hypot(x - g.camera.position.x, z - g.camera.position.z) > 1.1);
        crowd.flush();
      },
    };
  }
  // Mobile and low draw just the vendor without a shadow pass. Keep this
  // separate from the shadow-casting pedestrian mesh.
  const [{ meta, geometry }, clips, map, mask] = await Promise.all([
    loadBodies("crowd"),
    Clips.load(),
    sheet("crowd", true, 4, g.quality.mobile),
    sheet("crowd_m", false, 4, g.quality.mobile),
  ]);
  const count = 1,
    stride = JOINTS * 3;
  function data(width: number) {
    const t = new DataTexture(new Float32Array(width * 4), width, 1, RGBAFormat, FloatType);
    t.minFilter = t.magFilter = NearestFilter;
    return t;
  }
  const bones = data(stride * count),
    self = data(4 * count);
  const { material, depth } = peopleMaterials(
    { bones: { value: bones }, size: { value: new Vector2(stride * count, 1) }, self: { value: self }, mask: { value: mask } },
    false,
    map,
  );
  const bodies = (meta.people as Body[]).filter((b) => ["don", "dona", "estudiante", "taquero", "chavo"].includes(b.id));
  const lod = bodies.map((b) => b.lods[2]);
  const mesh = new BatchedMesh(
    count,
    lod.reduce((a, b) => a + b[1], 0),
    lod.reduce((a, b) => a + b[3], 0),
    material,
  );
  const models = lod.map((l) => {
    const geo = geometry(l),
      id = mesh.addGeometry(geo);
    geo.dispose();
    return id;
  });
  for (let k = 0; k < count; k++) mesh.addInstance(0);
  mesh.frustumCulled = mesh.perObjectFrustumCulled = mesh.sortObjects = mesh.visible = false;
  mesh.castShadow = false;
  mesh.customDepthMaterial = depth;
  mesh.receiveShadow = true;
  mesh.name = "Calle · puesto";
  g.scene.add(mesh);
  const pose = newPose(),
    mat = new Matrix4();
  return {
    clear() { mesh.visible = false; },
    show(k: number, index: number, x: number, z: number, a: number, role: string, time: number, reaction: number, elapsed: number) {
      if (k >= count) return;
      const which = bodies.findIndex((b) => b.id === names[index]),
        body = bodies[which];
      const prefix = body.woman ? "f-" : "";
      const key = role === "cook" ? role : prefix + role,
        talk = prefix + "talk";
      clips.sample(key, time * clips.list[key].fps, pose);
      if (reaction > 0) clips.sample(talk, elapsed * clips.list[talk].fps, pose, reaction);
      solve(body, clips.parent, pose, bones.image.data as Float32Array, k * stride * 4);
      (self.image.data as Float32Array).set(
        [0, 0, 0, k * stride, ...tops[index], role === "photo" ? 1 : 0, ...pants, 1, ...bag, 1],
        k * 16,
      );
      self.needsUpdate = bones.needsUpdate = true;
      mesh.setGeometryIdAt(k, models[which]);
      mat.makeRotationY(a).multiplyScalar(body.scale);
      mat.elements[15] = 1;
      mesh.setMatrixAt(k, mat.setPosition(x, g.collider.floor(x, z, 0.3), z));
      mesh.setVisibleAt(k, Math.hypot(x - g.camera.position.x, z - g.camera.position.z) > 1.1);
      mesh.visible = true;
    },
  };
}
