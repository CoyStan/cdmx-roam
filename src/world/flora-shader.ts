// Leaves and bark. The near models and the far cards share the same light, so the
// crossfade between them cannot be seen.
import { DoubleSide, MeshDepthMaterial, MeshLambertMaterial, Texture, Vector4 } from "three";
import { dress, env } from "../core/env";
import { CITY_PARS, cityUniforms } from "./ground-map";

export const floraUniforms = {
  uEye: { value: new Vector4(0, 0, 0, 0) }, // Camera; w: distance where the light model starts.
  uLod: { value: new Vector4(80, 60, 900, 0) }, // x: end of the models, y: end of the low plants, z: end of the far cards.
  uTreeBand: { value: 14 },
  uLeaves: { value: null as Texture | null }, uFarColor: { value: null as Texture | null }, uFarNormal: { value: null as Texture | null },
};

const SHARED = /* glsl */ `
uniform vec4 uEye, uLod;
uniform float uTreeBand;
float grainPx(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float seedOf(vec2 p){ return fract(sin(dot(floor(p * 4. + .5), vec2(12.9898, 78.233))) * 43758.5453); }
vec3 vary(vec3 c, float h){ return c * mix(vec3(.73, .86, 1.03), vec3(1.26, 1.11, .84), h); }
`;
// Wrapped light, plus the sun that crosses the leaves when they are against the light.
const LEAF_LIGHT = /* glsl */ `
#include <lights_lambert_pars_fragment>
float leafy; 
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight){
  float nl = dot(geometryNormal, directLight.direction), wrap = clamp((nl + .42) / 1.42, 0., 1.), lit = mix(clamp(nl, 0., 1.), wrap, leafy);
  float through = (.54 * pow(clamp(-dot(geometryViewDir, directLight.direction), 0., 1.), 4.) + .22 * clamp(.35 - nl, 0., 1.)) * leafy;
  vec3 c = material.diffuseColor, glowing = c * vec3(1.13, 1.08, .92);
  reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * (c * lit + glowing * through);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
const LAMPLIGHT = "totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .64, .32) * vLamp * uNight * .54;";

// Keep the outer edge at the actual model cutoff, including when the
// visible count is capped. Colour, shadow depth and cards share the band.
const TREE_FADE = /* glsl */ `
  vFade = smoothstep(uLod.x - uTreeBand, uLod.x, gone);`;

/** Vertex code of the models. MODE 0: trees, 1: low plants in a batch, 2: grass tufts, instanced. */
const DEFORM = (mode: number) => /* glsl */ `
  vec3 plant = position * .001, arm = off.xyz * .001; float layer = tint.w;
  mat4 place = modelMatrix * ${mode === 2 ? "instanceMatrix" : "batchingMatrix"}; vec3 root = place[3].xyz; float gone = distance(root, uEye.xyz);
  ${mode === 0 ? `plant += arm * smoothstep(uEye.w - 14., uEye.w, gone);
  // The collar follows the raised forks proportionally. Keep the foot fixed
  // and the measured top unchanged even on the shortest (3 m) trees.
  float scaleY = place[1].y * 1000., h = plant.y * scaleY;
  plant.y = max(h, (2.14 + .24 * h) * off.w * .001) / max(.01, scaleY);
  ${TREE_FADE}`
  : `plant *= 1. - smoothstep(${mode === 2 ? "uLod.w * .7, uLod.w" : "uLod.y * .75, uLod.y"}, gone); vFade = 0.;`}
  float hy = plant.y * ${mode === 0 ? ".12" : "1.4"}, k = min(hy, 1.5), tt = uTime, gust = .6 + .4 * sin(tt * .37 + root.x * .021 + root.z * .017);
  plant += vec3(sin(tt * 1.1 + root.x * .35 + root.z * .2), 0., cos(tt * .9 + root.z * .4)) * ${mode === 0 ? ".052" : ".03"} * k * k * gust;
  if (layer < 3.5 || layer > 4.5) plant += vec3(sin(tt * 2.7 + leaf.w * .3 + plant.y), sin(tt * 2.1 + leaf.w * .21) * .7, cos(tt * 2.4 + leaf.w * .17 + plant.x)) * ${mode === 0 ? ".028" : ".012"} * gust * ${mode === 0 ? "1." : "k"};
`;
const VERTEX_PARS = /* glsl */ `
attribute vec4 off, tint, leaf; varying vec4 vLeaf; varying vec3 vTint; varying float vLayer, vFade, vLamp;
${SHARED}
`;
const cardSample = (bark: boolean) => /* glsl */ `
vec4 card = vec4(.77, 1., 0., 0.); ${bark ? "" : "if (vLayer < 3.5)"} card = texture2D(uLeaves, vec2(vLeaf.x, (clamp(vLeaf.y, .004, .996) + 4. - floor(vLayer + .5)) * .2), -.55);
if (vLayer < 3.5 && card.g < .42) discard;
`;

export function plantMaterial(mode: number) {
  const m = dress(new MeshLambertMaterial({ side: DoubleSide }), "plant" + mode, (s) => {
    Object.assign(s.uniforms, floraUniforms, cityUniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;\n" + VERTEX_PARS + CITY_PARS)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normal / 127.;")
      .replace("#include <begin_vertex>", `${DEFORM(mode)}
        vec3 transformed = plant * 1000.; vLeaf = vec4(leaf.xyz / 255., leaf.w); vLayer = layer; vTint = vary(tint.rgb * tint.rgb / 65025., seedOf(root.xz)); vLamp = cityAt(root.xz).r * mix(1.2, .5, clamp(plant.y * .1, 0., 1.));`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        uniform sampler2D uLeaves; varying vec4 vLeaf; varying vec3 vTint; varying float vLayer, vFade, vLamp; ${SHARED}`)
      .replace("#include <map_fragment>", `
        float px = grainPx(gl_FragCoord.xy);
        #ifdef STREET_DETAIL
        vec3 world = cameraPosition+vRay;
        // Clip whole silhouettes near the lens, never stipple them.
        if (length(vViewPosition)<10.) px = .5;
        #endif
        if (px < vFade) discard;
        ${mode === 0 ? "if (vLayer < 3.5 && px > min(smoothstep(.7, 2.6, length(vViewPosition)), max(smoothstep(1.4, 3.2, length(vViewPosition.xy)), smoothstep(6.5, 9., vViewPosition.z)))) discard; // No leaves on the lens nor between it and the player." : ""}
        ${cardSample(mode === 0)}
        vec3 pc = vTint * card.r * 1.755; pc = mix(pc, vTint * vec3(.35, .3, .22), card.b * .78);
        diffuseColor.rgb = pc * mix(.20, 1., vLeaf.z);
        #ifdef STREET_DETAIL
        vec3 bark = vec3(.5);
        if (vLayer>3.5 && vLayer<4.5) {
          // Blend the two vertical projections around the trunk so the
          // grain never stretches into bands on a diagonal face.
          vec3 n = transpose(mat3(viewMatrix))*normalize(vNormal), side;
          float weight = smoothstep(.25,.75,n.x*n.x/max(dot(n.xz,n.xz),.001));
          vec3 wood = scanned(7.,vec2(world.x,-world.y)*.64,bark);
          vec3 along = scanned(7.,vec2(world.z,-world.y)*.64,side);
          wood = mix(wood,along,weight);
          bark = mix(bark,side,weight);
          diffuseColor.rgb = mix(diffuseColor.rgb,wood*(.52+.71*vLeaf.z)*(.65+.56*bark.b),uScans);
        } else {
          float cluster = .5+.5*sin(world.x*5.+world.y*4.)*cos(world.z*4.-world.y*2.);
          float backlit = pow(max(dot(normalize(vRay),uSunDir),0.),3.);
          // Keep the purple of a flower cluster and let light through
          // the thinner tips of the surrounding leaves.
          float flower = smoothstep(.008,.065,min(pc.r,pc.b)-pc.g);
          vec3 lit = mix(vec3(.64,.7,.56),vec3(1.33,1.23,.87),cluster);
          lit = mix(lit,vec3(1.16,1.01,1.21),flower);
          diffuseColor.rgb *= lit*(1.+1.48*backlit*card.r);
        }
        #endif`)
      .replace("#include <normal_fragment_begin>", "float faceDirection = gl_FrontFacing ? 1. : -1.; vec3 normal = normalize(vNormal); leafy = vLayer > 3.5 && vLayer < 4.5 ? 0. : 1.; if (leafy < .5) normal *= faceDirection;\n#ifdef STREET_DETAIL\nnormal = normalize(normal + mat3(viewMatrix)*vec3(bark.r-.5,bark.g-.5,bark.r-.5)*uScans);\n#endif\n vec3 nonPerturbedNormal = normal;")
      .replace("#include <lights_lambert_pars_fragment>", LEAF_LIGHT)
      .replace("#include <emissivemap_fragment>", LAMPLIGHT);
  });
  return m;
}
export function plantDepth() {
  const m = new MeshDepthMaterial({ side: DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, floraUniforms, { uTime: env.uTime });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;\n" + VERTEX_PARS)
      .replace("#include <begin_vertex>", `${DEFORM(0)} vec3 transformed = plant * 1000.; vLeaf = vec4(leaf.xyz / 255., leaf.w); vLayer = layer; vTint = vec3(0.); vLamp = 0.;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D uLeaves; varying vec4 vLeaf; varying float vLayer, vFade; ${SHARED}`)
      .replace("#include <map_fragment>", `if (grainPx(gl_FragCoord.xy) < vFade) discard; ${cardSample(false)}`);
  };
  m.customProgramCacheKey = () => "cdmx-plant-depth";
  return m;
}

/** Cards that face the camera and pick the baked view closest to it: four turns, three heights. */
export function farMaterial(models: { radius: number; top: number }[]) {
  const list = (k: "radius" | "top") => models.map((m) => m[k].toFixed(2)).join(", "), n = models.length;
  return dress(new MeshLambertMaterial(), "far-trees", (s) => {
    Object.assign(s.uniforms, floraUniforms, cityUniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tree; varying vec2 vQuad; varying vec4 vView; varying float vFade, vLamp, vSeed; varying vec3 vR, vU, vD; ${SHARED} ${CITY_PARS}
      const float RADIUS[${n}] = float[${n}](${list("radius")}); const float TOP[${n}] = float[${n}](${list("top")});`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0., 1., 0.);")
      .replace("#include <begin_vertex>", `
        int kind = int(tree.z); float turn = fract(tree.z) * 6.2831853, size = mod(tree.w, 256.) / 100., base = floor(tree.w / 256.) / 100.;
        vec3 root = vec3(tree.x, base, tree.y); float gone = distance(root, uEye.xyz), R = RADIUS[kind] * size; vec3 mid = root + vec3(0., TOP[kind] * .5 * size, 0.), D = normalize(uEye.xyz - mid);
        vec3 Rr = normalize(vec3(D.z, 0., -D.x) + vec3(1e-5, 0., 0.)), Uu = cross(D, Rr);
        ${TREE_FADE}
        float near0 = step(.001, vFade) * (1. - smoothstep(uLod.z * .86, uLod.z, distance(root.xz, uEye.xz)));
        vec3 transformed = mid + (Rr * position.x + Uu * position.y) * R * near0; vQuad = position.xy; vSeed = seedOf(root.xz);
        vView = vec4(float(kind), (atan(D.x, D.z) - turn) / 1.57079633, degrees(asin(clamp(D.y, -1., 1.))), 0.); vR = Rr; vU = Uu; vD = D; vLamp = cityAt(root.xz).r * mix(1.2, .5, clamp((transformed.y - base) * .1, 0., 1.));`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform sampler2D uFarColor, uFarNormal; varying vec2 vQuad; varying vec4 vView; varying float vFade, vLamp, vSeed; varying vec3 vR, vU, vD; vec3 farN; ${SHARED}`)
      .replace("#include <map_fragment>", `
        float px = grainPx(gl_FragCoord.xy); if (px >= vFade) discard; px = fract(px * 7.31 + .5) - .5;
        float kind = floor(vView.x + .5), col = mod(floor(vView.y + .5 + px * .22), 4.), row = kind; vec2 q = vQuad; vec2 cs = vec2(1., 0.);
        if (vView.z > 64. + px * 12.) { float a = vView.y * 1.57079633; cs = vec2(cos(a), sin(a)); q = vec2(cs.x * q.x - cs.y * q.y, cs.y * q.x + cs.x * q.y); col = 8.; }
        else if (vView.z > 23. + px * 12.) col += 4.;
        vec2 at = clamp(q * .5 + .5, .01, .99); float tile = 9. * row + col;
        const vec2 grid = vec2(12., ${Math.ceil(n * 9 / 12)}.);
        vec2 fuv = (vec2(mod(tile, grid.x), grid.y - 1. - floor(tile / grid.x)) + at) / grid;
        vec2 gx = dFdx(vQuad) * .5 / grid, gy = dFdy(vQuad) * .5 / grid; vec3 nm = textureGrad(uFarNormal, fuv, gx * .7, gy * .7).xyz;
        if (max(abs(q.x), abs(q.y)) > 1. || nm.z < .38) discard;
        vec3 fc = textureGrad(uFarColor, fuv, gx * .7, gy * .7).rgb; diffuseColor.rgb = vary(fc * fc, vSeed);
        nm.xy = nm.xy * 2. - 1.; nm.xy = vec2(cs.x * nm.x + cs.y * nm.y, -cs.y * nm.x + cs.x * nm.y);
        farN = normalize(vR * nm.x + vU * nm.y + vD * sqrt(max(.04, 1. - dot(nm.xy, nm.xy))));`)
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(farN, 0.)).xyz); leafy = 1.; vec3 nonPerturbedNormal = normal;")
      .replace("#include <lights_lambert_pars_fragment>", LEAF_LIGHT)
      .replace("#include <emissivemap_fragment>", LAMPLIGHT);
  });
}
