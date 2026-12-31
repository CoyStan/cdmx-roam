// All opaque street pieces, from a post card to a whole shop bay, share one
// atlas and one instanced multi-draw. A tile can be replaced without rebuilding.
import { loadStreetAtlas } from "../../core/orizaba";
import {
  Float32BufferAttribute,
  Matrix4,
  MeshStandardMaterial,
  SRGBColorSpace,
  type BufferGeometry,
} from "three";
import { dress } from "../../core/env";
import { CAT, Kit } from "../../world/furniture-models";
import { SceneryBatch } from "../../world/scenery-batch";

export const iron = 0x293337,
  cream = 0xf6e4be,
  oak = 0x935331,
  brass = 0xd9a741;
export type Tile = [number, number, number, number];
export const label = (i: number): Tile => [(i % 4) * 512 + 3, 1539 + 112 * Math.floor(i / 4), 506, 106];
export const postcard = (i: number): Tile => [i * 248 + 3, 1875, 242, 170];
export const shutter: Tile = [1000, 1874, 520, 171];
export const PRINT = 13,
  ROOM = 14,
  LAMP = 15;

export class Piece extends Kit {
  private uv: number[] = [];
  // Tiles use top-left pixel coordinates. All models face +Z.
  panel(x: number, y: number, z: number, w: number, h: number, tile: Tile, kind = PRINT, tint = 0xffffff) {
    const [u, v, du, dv] = tile,
      i = this.pos.length / 3;
    for (const [a, b] of [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ]) {
      this.uv[(this.pos.length / 3) * 2] = (u + a * du) / 2048;
      this.uv[(this.pos.length / 3) * 2 + 1] = (v + b * dv) / 2048;
      this.pos.push(x + w * (a - 0.5), y + h * (0.5 - b), z);
      this.nor.push(0, 0, 127);
      this.tone.push(tint >> 16, (tint >> 8) & 255, tint & 255, kind);
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  override geometry() {
    const g = super.geometry(),
      coords = new Float32Array((this.pos.length / 3) * 2);
    for (let i = 0; i < coords.length; i++) coords[i] = this.uv[i] ?? (i % 2 ? 0.96 : 0.91);
    g.setAttribute("uv", new Float32BufferAttribute(coords, 2));
    return g;
  }
}

export async function streetBatch(models: Map<string, Piece>, small: boolean) {
  const map = await loadStreetAtlas("facades/calle-" + (small ? 1024 : 2048) + ".webp");
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = small ? 2 : 8;
  const mat = dress(new MeshStandardMaterial({ map, roughness: 0.82 }), "street-art", (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      attribute vec4 tone; varying vec3 vPaint; flat varying float vFinish;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vPaint=tone.rgb*tone.rgb; vFinish=floor(tone.a*255.+.5);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
      varying vec3 vPaint; flat varying float vFinish;`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        diffuseColor.rgb *= vPaint;
        #ifdef STREET_WEAR
        vec3 wall = cameraPosition + vRay;
        float wear = (1.-smoothstep(27.,50.,length(vRay)));
        float glass = 0.;
        #ifdef STREET_DETAIL
        vec3 relief = vec3(.5);
        float detail = wear*uScans*step(16.,vFinish);
        if (detail>0.) {
          vec2 uv = vec2(dot(wall.xz,vec2(.232,.973)),-wall.y);
          vec3 finish = scanned(vFinish==16. ? 6. : 5.,uv*(vFinish==16. ? .83 : .32),relief);
          diffuseColor.rgb = mix(diffuseColor.rgb,finish,detail);
        }
        #endif
        if (wear > 0.) {
          float run = dot(wall.xz,vec2(.232,.973));
          float grain = fract(52.982*fract(dot(floor(vec2(run,wall.y)*vec2(72.,43.)),vec2(.0671,.00584))));
          float base = 1.-smoothstep(.17,.64+.15*sin(run*12.),wall.y);
          diffuseColor.rgb *= 1.-wear*(.12*grain+.42*base+.09*sin(run*21.+.2*wall.y));
          if (vFinish == ${ROOM}. && wall.y < 2.85) {
            // A reflected row of real atlas bays moves across the pane
            // with the eye. Project onto a plane across the carriageway.
            vec3 n = normalize(transpose(mat3(viewMatrix))*vNormal);
            vec3 ray = normalize(vRay);
            vec3 mirrorRay = reflect(ray,n);
            float cosine = max(.22,abs(dot(n,ray)));
            vec3 across = wall + mirrorRay*(13./cosine);
            float u = dot(across.xz,vec2(.232,.973))/5.6;
            vec2 st = vec2(fract(u),clamp(1.-across.y/3.8,0.,1.));
            vec2 tile = vec2(mod(floor(u),4.),1.);
            vec3 shops = textureLod(map,(tile+vec2(.014,.012)+st*vec2(.97,.589))*.25,1.7).rgb;
            float sky = smoothstep(3.3,8.,across.y);
            vec3 reflected = mix(shops,vec3(.29,.385,.48),sky);
            reflected = mix(vec3(.065,.055,.045),reflected,smoothstep(-.5,.3,across.y));
            glass = wear;
            float reflection = .29+.65*pow(1.-cosine,2.);
            diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.52,.61,.63)+reflected*reflection*(1.-uNight*.8),glass);
          }
        }
        #endif`,
      )
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = vFinish == ${CAT.METAL}. ? .38 : .81;
        #ifdef STREET_WEAR
          roughnessFactor = mix(roughnessFactor,.21,glass);
        #endif
        #ifdef STREET_DETAIL
          roughnessFactor = mix(roughnessFactor,relief.b,detail);
        #endif`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        #ifdef STREET_DETAIL
          normal = normalize(normal+mat3(viewMatrix)*vec3(.232*(relief.r-.5),relief.g-.5,.973*(relief.r-.5))*detail);
        #endif`)
      .replace(
        "#include <emissivemap_fragment>",
        `
        float lit = smoothstep(.08,.78,uNight);
        float glow = vFinish == ${LAMP}. ? .5+lit*3. :
                     vFinish == ${ROOM}. ? .17+lit*1.1 :
                     vFinish == ${PRINT}. ? .05+lit*.34 : 0.;
        #ifdef STREET_DETAIL
          if (vFinish==${PRINT}.) glow += wear*(wall.y<2.45 ? .26+.35*lit : .085);
        #endif
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.8,.59) * glow;`,
      );
  });
  const pieces = new Map<string, BufferGeometry>(),
    ids = new Map<string, number>();
  let vertices = 0,
    indices = 0;
  for (const [name, p] of models) {
    const geo = p.geometry();
    vertices += geo.getAttribute("position").count;
    indices += geo.index!.count;
    pieces.set(name, geo);
  }
  models.clear();
  const max = small ? 300 : 720;
  const mesh = new SceneryBatch(max, vertices, indices, mat);
  mesh.name = "Calle · comercios y puestos";
  mesh.frustumCulled = mesh.sortObjects = mesh.visible = false;
  mesh.receiveShadow = true;
  mesh.castShadow = !small;
  for (const [name, geo] of pieces) {
    ids.set(name, mesh.addGeometry(geo));
    geo.dispose();
  }
  pieces.clear();
  const m = new Matrix4();
  let used = 0,
    previous = 0;
  return {
    mesh,
    get count() {
      return used;
    },
    begin(start = 0) {
      used = start;
    },
    put(id: string, x: number, y: number, z: number, rot: number, w = 1, h = 1, d = 1, pitch = 0, roll = 0) {
      const geo = ids.get(id);
      if (geo === undefined || used >= max) return false;
      m.makeRotationY(rot);
      if (pitch) m.multiply(turn.makeRotationX(pitch));
      if (roll) m.multiply(turn.makeRotationZ(roll));
      m.multiply(turn.makeScale(w, h, d)).setPosition(x, y, z);
      if (used === mesh.instanceCount) mesh.addInstance(geo);
      else {
        if (mesh.getGeometryIdAt(used) !== geo) mesh.setGeometryIdAt(used, geo);
        mesh.setVisibleAt(used, true);
      }
      mesh.setMatrixAt(used++, m);
      return true;
    },
    end() {
      for (let i = used; i < previous; i++) mesh.setVisibleAt(i, false);
      previous = used;
      mesh.visible = used > 0;
    },
  };
}
const turn = new Matrix4();
export type Batch = Awaited<ReturnType<typeof streetBatch>>;
