// Streets, sidewalks, parks and squares. One batched draw for the whole city:
// each chunk is one geometry and a single shader paints every material from the
// world position, so nothing repeats and nothing shows seams.
import { BatchedMesh, BufferAttribute, BufferGeometry, type DataArrayTexture, Matrix4, MeshStandardMaterial, Vector4 } from "three";
import { dress } from "../core/env";
import { edgeHaze } from "./edge-haze";
import { streetLayers } from "./ground-layers";
import { GROUND, type Chunk, type Game, type System } from "../core/types";
import { CITY_PARS, cityMap, cityUniforms } from "./ground-map";
import { COVER, GROUND_FRAGMENT, GROUND_NORMAL, GROUND_PARS, GROUND_VERTEX_PARS } from "./ground-shader";
import { groundMesh, laneIndex } from "./ground-mesh";

const YUNIT = 0.005;
export const groundUniforms = { uAlbedo: { value: null as DataArrayTexture | null }, uDetail: { value: null as DataArrayTexture | null }, uNear: { value: new Vector4(0, 0, 0, 0) } }; // uNear: eye and reach of the trees that cast a real shadow;

function material(high: boolean) {
  const m = dress(new MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1 }), "ground" + +high, (s) => {
    Object.assign(s.uniforms, cityUniforms, groundUniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + GROUND_VERTEX_PARS)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = aux.x > 7.5 && aux.x < 8.5 ? normalize(vec3(aux.y - 128., 0., aux.z - 128.)) : vec3(0., 1., 0.);")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vAux = aux; vUvw = gUv; vUvw.xyz *= .02; vWn = objectNormal; vAt = (modelMatrix * batchingMatrix * vec4(position, 1.)).xyz;
        // Paint is pulled towards the camera, so it never fights with the asphalt.
        float pull = aux.x == ${COVER.LANE}. ? .0009 : aux.x >= ${GROUND.WHITE}. && aux.x <= ${COVER.STOPLINE}. ? .0018 : 0.;
        if (pull > 0.) { float d = -mvPosition.z; vec4 q = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + pull * d + pull * 3e-4 * d * d, 1.); gl_Position.z = q.z / q.w * gl_Position.w; }`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + (high ? "#define GROUND_HIGH\n" : "") + CITY_PARS + GROUND_PARS)
      .replace("#include <color_fragment>", GROUND_FRAGMENT)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = gMetal;")
      .replace("#include <normal_fragment_maps>", GROUND_NORMAL)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += gGlow;");
  });
  return m;
}

export async function createGround(g: Game): Promise<System> {
  const haze = edgeHaze(g);
  const high = g.quality.tier === "high", mobile = g.quality.mobile;
  const [{ albedo, detail, restore }] = await Promise.all([
    streetLayers(g.renderer, mobile, high),
    cityMap(g),
  ]);
  groundUniforms.uAlbedo.value = albedo; groundUniforms.uDetail.value = detail;
  const [mv, mi] = mobile
    ? (high ? [620_000, 1_400_000] : g.quality.tier === "medium" ? [460_000, 1_050_000] : [340_000, 780_000])
    : (high ? [1_750_000, 3_900_000] : g.quality.tier === "medium" ? [950_000, 2_150_000] : [560_000, 1_300_000]);
  const batch = new BatchedMesh(mobile ? 64 : 150, mv, mi, material(high)); batch.sortObjects = false; batch.frustumCulled = false; batch.receiveShadow = true; batch.name = "ground"; g.scene.add(batch);
  let lanes: ReturnType<typeof laneIndex> | undefined;
  const slots = new Map<Chunk, { id: number; parts: number[] }>(), m = new Matrix4(); let grownV = mv, grownI = mi;
  const add = (c: Chunk) => {
    const { pos, uvw, aux, index, parts } = c.terrain?.mesh ??
      groundMesh(c, g.graph, (lanes ??= laneIndex(g.graph)).get(c.cx + "," + c.cz) ?? []);
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 4));
    geo.setAttribute("gUv", new BufferAttribute(uvw, 4));
    geo.setAttribute("aux", new BufferAttribute(aux, 4));
    geo.setIndex(new BufferAttribute(index, 1));
    const nv = pos.length / 4, ni = index.length;
    if (batch.unusedVertexCount < nv || batch.unusedIndexCount < ni) batch.optimize();
    if (batch.unusedVertexCount < nv || batch.unusedIndexCount < ni) batch.setGeometrySize((grownV = Math.ceil(grownV * 1.25) + nv), (grownI = Math.ceil(grownI * 1.25) + ni));
    const id = batch.addGeometry(geo), at = batch.addInstance(id); batch.setMatrixAt(at, m.makeScale(0.02, YUNIT, 0.02).setPosition(c.x, 0, c.z)); slots.set(c, { id, parts }); geo.dispose();
  };
  for (const c of g.chunks.list.values()) add(c);
  g.chunks.onAdd.push(add);
  g.chunks.onRemove.push((c) => { const s = slots.get(c); if (s) { batch.deleteGeometry(s.id); slots.delete(c); } });
  const paintFar = high ? 700 : g.quality.tier === "medium" ? 520 : 340, kerbFar = paintFar * 1.7, info = (batch as unknown as { _geometryInfo: { count: number }[] })._geometryInfo; let clock = 0;
  return {
    name: "ground",
    restore,
    update(dt) {
      haze?.();
      if ((clock -= dt) > 0) return; clock = 0.3;
      const p = g.camera.position;
      for (const [c, s] of slots) { // Far chunks drop the paint first and the kerbs later.
        const d = Math.hypot(Math.max(Math.abs(c.x - p.x) - 256, 0), Math.max(Math.abs(c.z - p.z) - 256, 0), p.y);
        info[s.id].count = s.parts[d < paintFar ? 2 : d < kerbFar ? 1 : 0];
      }
    },
  };
}
