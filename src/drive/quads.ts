// Every flat light and mark of the vehicles in one instanced draw: contact
// shadows, tyre marks, headlight pools, lamp halos, smoke and sparks. The
// colour is premultiplied, so light adds and dirt covers in the same pass.
import { CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, DynamicDrawUsage } from "three";
import { env, HAZE_PARS } from "../core/env";

export const QUAD = { SHADOW: 0, BEAM: 1, HALO: 2, MARK: 3, SMOKE: 4, SPARK: 5, POOL: 6, PETAL: 7 } as const;
export class Quads {
  readonly mesh: Mesh;
  private n = 0;
  private a: Float32Array; private b: Float32Array; private c: Float32Array;
  private at: InstancedBufferAttribute[];
  private geometry: InstancedBufferGeometry;
  constructor(private cap: number) {
    const q = new PlaneGeometry(1, 1), g = (this.geometry = new InstancedBufferGeometry()); g.setIndex(q.getIndex()); g.setAttribute("position", q.getAttribute("position"));
    this.a = new Float32Array(cap * 4); this.b = new Float32Array(cap * 4); this.c = new Float32Array(cap * 4);
    this.at = [this.a, this.b, this.c].map((v) => new InstancedBufferAttribute(v, 4).setUsage(DynamicDrawUsage)); g.setAttribute("qa", this.at[0]); g.setAttribute("qb", this.at[1]); g.setAttribute("qc", this.at[2]); g.instanceCount = 0;
    const m = new ShaderMaterial({
      uniforms: { ...env }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      vertexShader: /* glsl */ `
        attribute vec4 qa, qb, qc; varying vec2 vP; varying vec4 vC; varying vec3 vRay; flat varying float vK; varying float vSeed;
        void main(){
          vK = qa.w; vC = qc; vP = position.xy * 2.; vec3 w = qa.xyz; vSeed = fract(qa.x * 1.7 + qa.z * 2.3);
          if (vK == 2. || vK == 4. || vK == 5. || vK == 7.) { // Faces the camera.
            vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            float c = cos(qb.z), s = sin(qb.z); vec2 p = mat2(c, s, -s, c) * (position.xy * qb.xy);
            w += right * p.x + up * p.y;
            if (vK == 2.) {
              // A lamp passing the lens must not turn its billboard into
              // a screen-sized veil. Use forward depth, including off-axis lights.
              float depth = -(viewMatrix * vec4(qa.xyz, 1.)).z;
              vC.rgb *= smoothstep(.95, max(2.6, qb.x * 1.8), depth);
              w += (cameraPosition - qa.xyz) * (.35 / max(length(cameraPosition - qa.xyz), .35));
            }
          } else { // Lies on the road, local y runs along the heading.
            float c = cos(qb.z), s = sin(qb.z); // PlaneGeometry faces +Z. Reverse the lateral axis to face +Y on the road.
            vec2 p = vec2(-position.x, position.y) * qb.xy; w += vec3(s * p.y + c * p.x, 0., c * p.y - s * p.x);
          }
          vRay = w - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
          vP.y += qb.w * 0.;
        }`,
      fragmentShader: HAZE_PARS + /* glsl */ `
        varying vec2 vP; varying vec4 vC; varying vec3 vRay; flat varying float vK; varying float vSeed;
        float n21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(n21(i), n21(i+vec2(1,0)), f.x), mix(n21(i+vec2(0,1)), n21(i+vec2(1,1)), f.x), f.y); }
        void main(){
          float r = length(vP), m = 0.; vec4 c = vC;
          if (vK == 0.) { vec2 q = max(abs(vP) - vec2(.52, .74), 0.) / vec2(.48, .26); m = 1. - smoothstep(0., 1., length(q)); m *= m; }
          else if (vK == 1.) { // Pair of beams that open from the car, which sits at y = -1.
            float d = vP.y * .5 + .5, w = .16 + .62 * d, l = exp(-((vP.x - .13) * (vP.x - .13) / (w*w)) * 3.) + exp(-((vP.x + .13) * (vP.x + .13) / (w*w)) * 3.);
            // MSAA can shade outside the covered triangle. A fractional
            // power of a negative end distance poisons the resolved HDR row.
            m = l * smoothstep(0., .09, d) * pow(max(0., 1. - d), 1.6) * .62 * smoothstep(1., .7, abs(vP.x)); }
          else if (vK == 2.) { m = pow(max(1. - r, 0.), 3.) * .55 + exp(-r * r * 60.) * 1.1 + .1 * smoothstep(1., 0., r) * exp(-abs(vP.y) * 26.); m *= smoothstep(1., .8, r); }
          else if (vK == 3.) { m = smoothstep(1., .55, abs(vP.x)) * (.65 + .35 * noise(vec2(vP.x * 5., vP.y * 3. + vSeed * 40.))); }
          else if (vK == 4.) { float n = noise(vP * 1.7 + vSeed * 31.) * .6 + noise(vP * 4.1 + vSeed * 57.) * .4; m = smoothstep(1., .1, r + (n - .5) * .9); m *= m; }
          else if (vK == 5.) { m = smoothstep(1., .0, abs(vP.x)) * smoothstep(1., .3, abs(vP.y)); }
          else if (vK == 7.) {
            vec2 q = vec2(vP.x * (1. + .34 * vP.y),vP.y);
            m = 1. - smoothstep(.65,1.,dot(q,q));
            c.rgb *= .78 + .22 * smoothstep(-.6,.15,q.x);
          }
          else { m = max(1. - r, 0.); m *= m; }
          if (m < .003) discard;
          c *= m; float keep = exp(-uHazeAmount * length(vRay) * .8);
          // The low tier writes to the sRGB canvas. Encoding the already
          // premultiplied exhaust made translucent puffs glow like lamps.
          if (vK == 4. || vK == 7.) c.rgb = mix(mix(uHazeFar, uHazeSun, .4), c.rgb / max(.0001, c.a), keep); else c.rgb *= keep;
          gl_FragColor = c;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          if (vK == 4. || vK == 7.) gl_FragColor.rgb *= gl_FragColor.a;
        }`,
    });
    this.mesh = new Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.name = "vehicle marks";
  }
  begin() { this.n = 0; }
  /** r, g, b add light; `cover` darkens what is behind. */
  add(kind: number, x: number, y: number, z: number, w: number, l: number, turn: number, r: number, g: number, b: number, cover: number) {
    if (this.n >= this.cap) return;
    const i = this.n++ * 4, { a, b: s, c } = this;
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = kind; s[i] = w; s[i + 1] = l; s[i + 2] = turn; s[i + 3] = 0; c[i] = r; c[i + 1] = g; c[i + 2] = b; c[i + 3] = cover;
  }
  end() {
    this.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
    for (const t of this.at) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; }
  }
}
