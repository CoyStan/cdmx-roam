// Light shared by every shader. All the materials of the game pass through
// `dress`, which adds these uniforms and the aerial haze of the valley.
import { Color, Vector3, type Material, type WebGLProgramParametersWithUniforms } from "three";

import { scans, SCAN_PARS } from "./orizaba";
import { orangeJacket, pickQuality } from "./config";
import { wetPavement } from "../sky/wet";

// Low quality keeps the original storefronts and skips the texture atlases.
export const detailedStreets = typeof matchMedia !== "undefined" && pickQuality().tier !== "low";
export const denim = { value: orangeJacket ? 0 : 1 };
export const env = {
  uTime: { value: 0 },
  uNight: { value: 0 }, // 0 day, 1 night. Dusk sits near 0.16.
  uSunDir: { value: new Vector3(0.4, 0.5, 0.3).normalize() }, // Towards the sun (or the moon).
  uSunColor: { value: new Color(1, 0.9, 0.75) }, // Linear, with intensity.
  uHazeFar: { value: new Color(0.62, 0.7, 0.8) }, // Haze away from the sun, linear HDR.
  uHazeSun: { value: new Color(1, 0.78, 0.5) }, // Haze looking at the sun.
  uHazeAmount: { value: 1 / 3800 }, // Extinction per metre at ground level.
  uHazeHeight: { value: 420 }, // Metres where the haze thins by e.
};
export type Env = typeof env;

export const HAZE_PARS = /* glsl */ `
uniform float uTime, uNight, uHazeAmount, uHazeHeight;
uniform vec3 uSunDir, uSunColor, uHazeFar, uHazeSun;
// ray: from the camera to the point, in world axes.
vec3 aerial(vec3 color, vec3 ray, float camY){
  float d = length(ray); vec3 v = ray / max(d, 1e-3);
  float k = v.y / uHazeHeight * d;
  float depth = uHazeAmount * d * exp(-max(camY, 0.) / uHazeHeight) * (abs(k) > 1e-3 ? (1. - exp(-k)) / k : 1.);
  // Keep the near side of the street clear. Ease into the valley air beyond
  // the first intersection, including when the weather thickens the haze.
  depth *= smoothstep(10., 100., d);
  float f = 1. - exp(-depth * (1. + .45 * depth));
  float toSun = pow(max(dot(normalize(vec3(v.x, 0.06, v.z)), normalize(vec3(uSunDir.x, 0.06, uSunDir.z))) * .5 + .5, 0.), 5.);
  return mix(color, mix(uHazeFar, uHazeSun, toSun * .85), clamp(f, 0., 1.));
}`;

const STREET_PARS = /* glsl */ `
#define STREET_WEAR
${detailedStreets ? "#define STREET_DETAIL" : ""}
`;

type Shader = WebGLProgramParametersWithUniforms;
/** Adds the haze and the shared uniforms to a built-in material. `key` must be unique per variant of `edit`. */
export function dress<M extends Material>(material: M, key = "plain", edit?: (s: Shader) => void): M {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, env);

    edit?.(s);
    // Lift flowers in sunlight and let the street light map pick out nearby
    // leaves. Use the same response for modelled and distant crowns.
    if (key === "plant0" || key === "far-trees") {
      s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_begin>", `
        float blossom = smoothstep(.008, .072, min(diffuseColor.b, diffuseColor.r) - diffuseColor.g);
        diffuseColor.rgb *= 1. + leafy * (.105 + .72 * blossom) * (1. - uNight);
        {
          vec3 foliage = mix(vec3(.86,.75,.79), vec3(.78,.88,.8), blossom);
          vec3 leaf = diffuseColor.rgb * foliage;
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(leaf, vec3(dot(leaf,vec3(.21,.72,.07))), .19+.13*blossom), leafy);
        }
        totalEmissiveRadiance *= 1. + 2.4 * leafy;
        float litPetals = blossom * clamp(vLamp * uNight, 0., 1.);
        float petalGray = dot(totalEmissiveRadiance, vec3(.213, .715, .072));
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(petalGray) * .79, litPetals * .48);
        #include <lights_fragment_begin>`);
    }
    // Soft, fixed pools on rough stone only. Glass and metal keep their own light.
    if (key === "hero" || key === "reforma-corridor") {
      s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_begin>", `
        vec3 stoneAt = cameraPosition + vRay;
        float stone = smoothstep(.55, .78, roughnessFactor) * (1. - metalnessFactor);
        float wash = sin(dot(stoneAt.xz, vec2(.37, .23))) * cos(dot(stoneAt.xz, vec2(-.16, .31)));
        totalEmissiveRadiance *= 1. - stone * uNight * (.19 + .18 * wash);
        #include <lights_fragment_begin>`);
    }
    if (key === "ground0" || key === "ground1") wetPavement(s);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRay;")
      .replace("#include <fog_vertex>", "vRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;");
    // Reuse cached programs for the sky, furniture and landmarks. Only
    // materials that sample the atlases need their declarations.
    const street = /STREET_WEAR|STREET_DETAIL/.test(s.fragmentShader);
    const mapped = detailedStreets && /scanned\(|uOpenings/.test(s.fragmentShader);
    if (mapped) Object.assign(s.uniforms, scans);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRay;\n" + HAZE_PARS + (street ? STREET_PARS : "") + (mapped ? SCAN_PARS : ""))
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.rgb = aerial(gl_FragColor.rgb, vRay, cameraPosition.y);")
      .replace("#include <fog_fragment>", "").replace("#include <fog_pars_fragment>", "");
  };
  material.customProgramCacheKey = () => "cdmx-" + key;
  return material;
}
