// Rain uses the existing weather emitter. Keep a reference only while it is
// in the scene so changing or clearing weather needs no new input handler.
import { Mesh, ShaderMaterial, type Scene, type WebGLProgramParametersWithUniforms } from "three";

export const wetness = { value: 0 };

export function trackRain(scene: Scene) {
  let emitter: ShaderMaterial | undefined;
  scene.addEventListener("childadded", ({ child }) => {
    if (child.name === "CDMX weather" && child instanceof Mesh && child.material instanceof ShaderMaterial)
      emitter = child.material;
  });
  scene.addEventListener("childremoved", ({ child }) => {
    if (child instanceof Mesh && child.material === emitter) emitter = undefined;
  });
  return (dt: number) => {
    const raining = emitter?.uniforms.rain?.value;
    const t = Math.exp(-dt * (raining ? 1.1 : .065));
    wetness.value = raining ? 1 - (1 - wetness.value) * t : wetness.value * t;
    if (wetness.value < .001) wetness.value = 0;
  };
}

// Ground material only. Reuse the road shader's world-space grain and the
// gutter mask. The other surfaces (grass, water, tree beds) stay untouched.
export function wetPavement(s: WebGLProgramParametersWithUniforms) {
  s.uniforms.uWetness = wetness;
  s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uWetness;")
    .replace("#include <lights_physical_fragment>", /* glsl */ `
      // White spill on the main avenues, warmer light off the boulevards.
      // Modulate by the paving albedo so paint, cobbles and tarmac stay distinct.
      if (uNight > .2 && m != 5) {
        vec3 spill = mix(vec3(.72, .87, 1.), vec3(1., .46, .16), smoothstep(.25, .75, city4.a));
        float pools = city4.r * (1. - smoothstep(48., 116., far));
        totalEmissiveRadiance += diffuseColor.rgb * spill * pools * smoothstep(.2, .88, uNight) * 1.08;
      }
      float film = 0.;
      if (uWetness > 0.) {
        bool road = m == 0 || m == 255 || m == 17 || (m >= 9 && m <= 14);
        float surface = road ? 1. : (m == 1 || m == 6 || m == 20) ? .55 : 0.;
        float basin = n1.g * .42 + n2.r * .40 + n3.b * .18 + .13 * (wetK - 1.);
        film = surface * uWetness * (.19 + .81 * smoothstep(.4, .65, basin));
        diffuseColor.rgb *= 1. - .48 * film;
        roughnessFactor = mix(roughnessFactor, .19, film);
        normal = normalize(mix(normal, viewMatrix[1].xyz, .78 * film));
      }
      #include <lights_physical_fragment>`)
    .replace("#include <opaque_fragment>", /* glsl */ `
      #include <opaque_fragment>
      #ifndef TONE_MAPPING
        // HDR alpha above one marks reflective pixels for the final pass.
        gl_FragColor.a += film;
      #endif`);
}

// Trace in projected space. Inverse depth varies linearly between a surface
// and the reflected vanishing point. Reject foreground occluders and fade
// at the screen edges, leaving the environment probe visible on misses.
export const REFLECTION = /* glsl */ `
  uniform vec3 uViewUp;
  uniform float uWetness;
  vec3 reflectedStreet(vec3 color, float z, float film) {
    vec3 incident = normalize(vec3((vUv * 2. - 1.) * uLens.zw, -1.));
    float facing = -dot(incident, uViewUp);
    vec3 ray = reflect(incident, uViewUp);
    if (ray.z > -.18 || facing < .02) return color;
    vec2 span = .5 + .5 * ray.xy / (-ray.z * uLens.zw) - vUv;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
    span += vec2(jitter * .002, (film - .5) * .052 + jitter * .006);
    float t = .08;
    for (int i = 0; i < 10; i++, t += .096) {
      vec2 at = vUv + t * span;
      if (any(greaterThan(abs(at - .5), vec2(.5)))) break;
      float d = zAt(at);
      if (d <= z || d * (1. - t) > z) continue;
      float hit = 1. - z / d;
      if (hit < t - .145) break;
      vec2 uv = vUv + hit * span;
      float edge = 1. - smoothstep(.44, .5, max(abs(uv.x - .5), abs(uv.y - .5)));
      float valid = 1. - smoothstep(.045, .22, abs(zAt(uv) / d - 1.));
      vec2 streak = vec2(0., .004 * (.4 + hit));
      vec3 light = .5 * texture2D(uMap, uv).rgb
                 + .25 * (texture2D(uMap, uv + streak).rgb + texture2D(uMap, uv - streak).rgb);
      light = min(light, vec3(3.5));
      float fresnel = .065 + .68 * pow(1. - facing, 4.);
      return mix(color, light, film * fresnel * edge * valid * (1. - smoothstep(36., 74., z)));
    }
    return color;
  }
`;
