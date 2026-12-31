// The endless city around the playable one: 15,000 boxes from the real footprints and a disc of roofs, streets and lights down to the horizon.
import { BoxGeometry, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Vector3, type Texture } from "three";
import { dress } from "../core/env";
import { readPack } from "../core/pack";
import type { Game } from "../core/types";

const HASH = `float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;

export async function createOutskirts(g: Game, noise: Texture) {
  const group = new Group(); group.name = "outskirts";
  const { arrays } = await readPack<{ box: Float32Array }>("world/far.bin"), b = arrays.box, most = { low: 5000, medium: 10000, high: 15000 }[g.quality.tier], n = Math.min(most, b.length / 6);
  // The file is sorted by prominence, so a short list keeps the skyline.
  const walls = dress(new MeshLambertMaterial(), "sky-far", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt, vFace; varying vec4 vBox;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 big = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vAt = position * big; vFace = normal; vBox = vec4(instanceMatrix[3].xz, big.y, abs(normal.x) > .5 ? big.z : big.x);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vAt, vFace; varying vec4 vBox; ${HASH} vec3 farGlow;`)
      .replace("#include <color_fragment>", `
        float r = hs(floor(vBox.xy)), r2 = hs(floor(vBox.yx) + 7.), y = vAt.y; farGlow = vec3(0.);
        vec3 c = r < .30 ? vec3(.50, .47, .42) : r < .52 ? vec3(.62, .60, .56) : r < .66 ? vec3(.44, .27, .18) : r < .78 ? vec3(.56, .44, .28) : r < .9 ? vec3(.34, .35, .36) : vec3(.50, .33, .27);
        c *= .72 + .5 * r2;
        if (vFace.y > .5) c = mix(vec3(.34, .31, .28), vec3(.30, .17, .12), step(.6, r2)) * (.8 + .4 * hs(floor(vAt.xz / 5.) + r));
        else {
          vec2 q = vec2((abs(vFace.x) > .5 ? vAt.z : vAt.x) / (2.6 + 1.6 * r2), y / 3.1), id = floor(q), f = fract(q); float w = fwidth(q.x) + fwidth(q.y), k = 1. - smoothstep(.35, 1.3, w);
          float win = smoothstep(.16, .24, f.x) * smoothstep(.84, .76, f.x) * smoothstep(.28, .36, f.y) * smoothstep(.86, .78, f.y); win = mix(.34, win, k);
          float top = step(y, vBox.z - .7); win *= top;
          c = mix(c, vec3(.09, .11, .14), win * .82) * mix(.55, 1., smoothstep(0., 9., y));
          float h = hs(id + floor(vBox.xy) * .37 + vFace.xz * 5.), on = mix(.30, step(.70, h), k);
          farGlow = mix(vec3(1., .60, .26), vec3(.86, .92, 1.), step(.86, h)) * win * on * (.6 + h) * 1.5 * uNight;
        }
        diffuseColor.rgb = c;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += farGlow;");
  });
  const boxes = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), walls, n); boxes.frustumCulled = false; boxes.name = "far";
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), p = new Vector3(), s = new Vector3();
  for (let i = 0; i < n; i++) { const o = i * 6; m.compose(p.set(b[o], -0.4, b[o + 1]), q.setFromAxisAngle(up, -b[o + 4]), s.set(b[o + 2], b[o + 5] + 0.4, b[o + 3])); boxes.setMatrixAt(i, m); }
  group.add(boxes);

  // Rings of a disc that walks with the camera. The pattern stays with the world.
  const rings = [0, 60]; while (rings[rings.length - 1] < 74000) rings.push(rings[rings.length - 1] * 1.45);
  const S = 72, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  rings.forEach((r, j) => { for (let i = 0; i < S; i++) { const a = (i / S) * Math.PI * 2; pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); nor.push(0, 1, 0); if (j) { const k = (i + 1) % S, u = (j - 1) * S, v = j * S; idx.push(u + i, v + i, v + k, u + i, v + k, u + k); } } });
  const geo = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)).setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)).setIndex(idx);
  const land = dress(new MeshLambertMaterial(), "sky-land", (sh) => {
    sh.uniforms.uNoise = { value: noise };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vLand;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLand = (modelMatrix * vec4(position, 1.)).xz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vLand; uniform sampler2D uNoise; ${HASH} vec3 landGlow;`)
      .replace("#include <color_fragment>", `
        vec2 w = vLand; float big = texture2D(uNoise, w / 9000.).r, mid2 = texture2D(uNoise, w / 1700.).a;
        float a = .16 + floor(texture2D(uNoise, floor(w / 1500.) * .137).r * 5.) * .21; vec2 p = mat2(cos(a), sin(a), -sin(a), cos(a)) * w;
        vec2 size = vec2(118., 64.), c2 = p / size, id = floor(c2), f = (fract(c2) - .5) * size, edge = size * .5 - abs(f); float px = max(fwidth(p.x), fwidth(p.y));
        float road = 1. - smoothstep(5.5 - px * .5, 5.5 + px * .5 + .01, min(edge.x, edge.y)); road = mix(road, .24, smoothstep(6., 26., px));
        vec2 lot = floor(p / vec2(11., 16.)); float h = hs(lot), h2 = hs(lot + 91.);
        vec3 roof = h < .34 ? vec3(.38, .35, .31) : h < .56 ? vec3(.50, .48, .44) : h < .74 ? vec3(.34, .17, .11) : h < .86 ? vec3(.27, .27, .27) : vec3(.42, .33, .23);
        roof = mix(roof * (.75 + .5 * h2), vec3(.37, .315, .265), smoothstep(5., 24., px));
        float park = smoothstep(.70, .76, hs(id + 3.) * .35 + mid2 * .62), tree = smoothstep(.50, .72, texture2D(uNoise, w / 46.).r + (mid2 - .5) * .5) * (.75 - .35 * smoothstep(8., 40., px));
        vec3 green = vec3(.055, .085, .034) * (.7 + .7 * texture2D(uNoise, w / 31.).a);
        vec3 c = mix(roof, vec3(.105, .105, .11), road); c = mix(c, green, clamp(max(park * .9, tree * .8), 0., 1.)); c *= .74 + .5 * big;
        diffuseColor.rgb = c;
        // Street lamps in rows, warm on the avenues, and some lit yards.
        vec2 l = vec2(mod(f.x + 200., 29.) - 14.5, edge.y - 3.), l2 = vec2(edge.x - 3., mod(f.y + 200., 29.) - 14.5);
        float dot1 = exp(-min(dot(l, l), dot(l2, l2)) / (7. + px * px * .35)), near2 = 1. - smoothstep(9., 34., px);
        float glow = mix(.075 + .12 * smoothstep(.45, .8, mid2), dot1 * (.55 + .8 * h2) + .035 * step(.7, h) * (1. - road), near2);
        landGlow = mix(vec3(1., .58, .24), vec3(.95, .88, .74), step(.72, hs(id * .5 + 17.))) * glow * (1. - park * .8) * uNight * 1.5;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += landGlow;");
  });
  const disc = new Mesh(geo, land); disc.frustumCulled = false; disc.position.y = -0.4; disc.renderOrder = 800; disc.name = "land"; group.add(disc);
  return { group, update() { disc.position.x = g.camera.position.x; disc.position.z = g.camera.position.z; } };
}
