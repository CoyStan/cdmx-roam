// From light to picture: ambient occlusion, bloom, ACES, grading. Few passes, own chain.
import { BackSide, BufferAttribute, BufferGeometry, Camera, CustomToneMapping, DepthTexture, DoubleSide, FrontSide, HalfFloatType, LinearFilter, Mesh, MeshDepthMaterial, MeshLambertMaterial, MeshStandardMaterial, NearestFilter, Object3D, PCFShadowMap, RGBAFormat, ShaderChunk, ShaderMaterial, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type Texture } from "three";
import { params } from "../core/config";
import { env, detailedStreets } from "../core/env";
import type { Game } from "../core/types";
import { REFLECTION, wetness } from "./wet";
import { look } from "./atmosphere";

const VERT = "varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
// The depth attachment has exactly one level. Avoid implicit derivatives
// inside the obscurance loop, especially next to the sky's early exit.
const DEPTH = `uniform sampler2D uDepth; uniform vec4 uLens; // near, far, tan half fov x, y
float zAt(vec2 uv){ float d = textureLod(uDepth, uv, 0.).r; return uLens.x * uLens.y / (uLens.y - d * (uLens.y - uLens.x)); }`;

// Use the same film response when drawing directly to the phone canvas.
const filmic = (exposure: string) => /* glsl */ `
    vec3 fit(vec3 v){ vec3 a = v * (v + .084), b = v * (v + .55) + .274; return a / b; }
    vec3 aces(vec3 c){ // ACES primaries with a gentler shoulder and a linear toe.
      c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * (c * ${exposure} / .6); c = fit(c);
      return max(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0.); }`;
const COMPRESS = /* glsl */ `
      // Compress out-of-gamut highlights together to preserve hue.
      float peak = max(c.r, max(c.g, c.b)), excess = max(peak - .84, 0.);
      c *= 1. - excess * excess / ((.15 + excess) * max(peak, .001));`;

export function createPost(g: Game) {
  const { renderer, scene, camera } = g, size = new Vector2(), blank = new Camera(), dynamic = !params.has("qa") || params.has("dyn");
  if (!g.quality.post) {
    // Keep zero-valued light black for additive sprites. Lift only the
    // darkest occupied tones, without another render target or full-screen pass.
    ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
      "vec3 CustomToneMapping( vec3 color ) { return color; }", /* glsl */ `
      ${filmic("toneMappingExposure")}
      vec3 CustomToneMapping(vec3 color) {
        vec3 c = aces(color);
        c += min(c * .6, vec3(.002, .003, .005));
        ${COMPRESS}
        return c;
      }`);
    renderer.toneMapping = CustomToneMapping;
  }
  const tri = new Mesh(new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); tri.frustumCulled = false;
  const mat = (fragmentShader: string, uniforms: Record<string, { value: any }>, extra = {}) => new ShaderMaterial({ vertexShader: VERT, fragmentShader: "precision highp float; varying vec2 vUv;\n" + fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const draw = (m: ShaderMaterial, to: WebGLRenderTarget | null) => { tri.material = m; renderer.setRenderTarget(to); renderer.render(tri, blank); };
  const lens = { value: [0.25, 90000, 1, 1] }, depth = { value: null as Texture | null };

  // Obscurance at half size: eight taps on a spiral, turned on a 4 x 4 pattern that the blur removes.
  const aoMat = mat(`${DEPTH} uniform vec2 uPx; uniform float uRadius;
    vec3 P(vec2 uv){
      // With half-resolution AO the centre falls on a boundary between
      // depth texels. Use one consistent full-resolution sample per ray.
      ${detailedStreets ? "uv=(floor(uv*2./uPx+.001)+.5)*uPx*.5;" : ""}
      return vec3((uv * 2. - 1.) * uLens.zw, -1.) * zAt(uv); }
    void main(){
      vec3 p = P(vUv); float z = -p.z; if (z > 170.) { gl_FragColor = vec4(1., min(z, 4000.), 0., 1.); return; } // Capped: the sky overflows a half float.
      vec3 r = P(vUv + vec2(uPx.x, 0.)) - p, l = p - P(vUv - vec2(uPx.x, 0.)), t = P(vUv + vec2(0., uPx.y)) - p, b = p - P(vUv - vec2(0., uPx.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      vec2 q = mod(floor(gl_FragCoord.xy), 4.); float turn = fract((q.x * 4. + q.y) * .618034 + q.x * .25) * 6.2831853, R = uRadius * (1. + z * .012);
      vec2 disk = min(vec2(R / (z * uLens.z), R / (z * uLens.w)) * .5, vec2(.16, .24)); float sum = 0., R2 = R * R;
      for (int i = 0; i < 8; i++) {
        float a = (float(i) + .5) / 8., f = a * 6.2831853 * 3. + turn; vec3 v = P(vUv + vec2(cos(f), sin(f)) * (a * (.55 + .45 * a)) * disk) - p; float vv = dot(v, v), vn = dot(v, n) - .006 - z * .00075;
        float w = max(1. - vv / R2, 0.); sum += w * w * max(vn / sqrt(vv + .005), 0.);
      }
      float ao = clamp(1. - sum * .37, 0., 1.); gl_FragColor = vec4(mix(.28 + .72 * ao * ao, 1., smoothstep(90., 170., z)), z, 0., 1.);
    }`, { uDepth: depth, uLens: lens, uPx: { value: new Vector2() }, uRadius: { value: 1.7 } });
  const blurMat = mat(`uniform sampler2D uMap; uniform vec2 uPx;
    void main(){ float z = texture2D(uMap, vUv).g, s = 0., w = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 t = texture2D(uMap, vUv + vec2(x, y) * uPx).rg; float k = max(0., 1. - abs(t.g - z) / (.18 + z * .02)) + 1e-4; s += t.r * k; w += k; } gl_FragColor = vec4(s / w, z, 0., 1.); }`, { uMap: { value: null }, uPx: { value: new Vector2() } });
  // Bloom. The first step weighs by brightness, so single bright pixels do not flicker.
  const firstMat = mat(`uniform sampler2D uMap; uniform vec2 uPx; uniform float uKnee;
    vec4 tap(vec2 o){ vec3 c = texture2D(uMap, vUv + o * uPx).rgb; c = all(lessThan(c, vec3(9e3))) ? clamp(c, 0., 24.) : vec3(0.); float l = max(c.r, max(c.g, c.b)), s = clamp(l - uKnee * .6, 0., uKnee * .8); s = s * s / (uKnee * 1.6 + 1e-4); c *= max(s, l - uKnee) / max(l, 1e-4); return vec4(c, 1.) / (1. + l * .35); }
    void main(){ vec4 s = tap(vec2(-1., -1.)) + tap(vec2(1., -1.)) + tap(vec2(-1., 1.)) + tap(vec2(1., 1.)); gl_FragColor = vec4(s.rgb / s.w, 1.); }`, { uMap: { value: null }, uPx: { value: new Vector2() }, uKnee: { value: 1 } });
  const downMat = mat(`uniform sampler2D uMap; uniform vec2 uPx;
    void main(){ vec3 c = texture2D(uMap, vUv).rgb * .25; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += texture2D(uMap, vUv + o * uPx * 1.25).rgb * .1875; } gl_FragColor = vec4(c, 1.); }`, { uMap: { value: null }, uPx: { value: new Vector2() } });
  const upMat = mat(`uniform sampler2D uMap, uBase; uniform vec2 uPx; uniform float uWide;
    void main(){ vec3 c = texture2D(uMap, vUv).rgb * .25; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += texture2D(uMap, vUv + o * uPx * .75).rgb * .1875; } gl_FragColor = vec4(texture2D(uBase, vUv).rgb + c * uWide, 1.); }`, { uMap: { value: null }, uBase: { value: null }, uPx: { value: new Vector2() }, uWide: { value: 0.9 } });
  const lastMat = mat(`${DEPTH} uniform sampler2D uMap, uAo, uBloom; uniform vec2 uPx, uSize; uniform vec3 uLift, uGain; uniform float uExposure, uSat, uContrast, uGlow, uVignette, uAoOn, uTime;
    ${g.quality.ao ? REFLECTION : ""}${filmic("uExposure")}
    void main(){
      vec4 sceneColor = texture2D(uMap, vUv); vec3 c = sceneColor.rgb; if (!all(lessThan(c, vec3(9e3)))) c = vec3(.04);
      if (uAoOn > 0.) {
        float z = zAt(vUv);
        ${g.quality.ao ? "if (uWetness > 0. && z < 74. && sceneColor.a > 1.01) c = reflectedStreet(c, z, min(sceneColor.a - 1., 1.));" : ""}
        if (z < 170.) {
          vec2 q = vUv / uPx - .5, f = fract(q), o = (floor(q) + .5) * uPx; float s = 0., w = 0.;
          for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1), t = texture2D(uAo, o + k * uPx).rg, b = mix(1. - f, f, k); float e = b.x * b.y * (max(0., 1. - abs(t.g - z) / (.1 + z * .03)) + .002) + 1e-5; s += t.r * e; w += e; }
          float ao = s / w, l = dot(c, vec3(.3, .6, .1)); ao = mix(ao, 1., smoothstep(.5, 2.2, l) * .7); c *= mix(vec3(1.), vec3(ao), uAoOn);
        }
      }
      c += texture2D(uBloom, vUv).rgb * uGlow;
      vec2 v = (vUv - .5) * vec2(1., .82); c *= 1. - uVignette * smoothstep(.08, .62, dot(v, v) * 1.9);
      c = aces(c);
      c = c * uGain + uLift * (1. - c) * (1. - c);
      float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uSat), 0.);${COMPRESS}
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      c = mix(vec3(.46), c, uContrast);
      c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(.06711056, .00583715)))) - .5) / 255.;
      gl_FragColor = vec4(c, 1.);
    }`, { uDepth: depth, uLens: lens, uMap: { value: null }, uAo: { value: null }, uBloom: { value: null }, uPx: { value: new Vector2() }, uSize: { value: size }, uLift: { value: new Vector3() }, uGain: { value: new Vector3() }, uExposure: { value: 1 }, uSat: { value: 1 }, uContrast: { value: 1 }, uGlow: { value: 0 }, uVignette: { value: 0 }, uAoOn: { value: 0 }, uTime: env.uTime, uViewUp: { value: new Vector3() }, uWetness: wetness });

  let main: WebGLRenderTarget | null = null, ao: WebGLRenderTarget | null = null, ao2: WebGLRenderTarget | null = null, down: WebGLRenderTarget[] = [], up: WebGLRenderTarget[] = [];
  let builtW = 0, builtH = 0, builtAo = false, builtSamples = -1;
  const mobile = g.quality.mobile, nativeSamples = mobile ? 0 : g.quality.tier === "high" ? 4 : 2;
  let useAo = g.quality.ao, samples = nativeSamples, ratio = g.quality.pixelRatio;
  const target = (w: number, h: number, filter: typeof LinearFilter | typeof NearestFilter = LinearFilter) => new WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: filter as typeof LinearFilter, magFilter: filter as typeof LinearFilter });
  function drop() { for (const t of [main, ao, ao2, ...down, ...up]) { t?.depthTexture?.dispose(); t?.dispose(); } main = ao = ao2 = null; down = []; up = []; builtW = builtH = 0; }
  function build(force = false) {
    renderer.getDrawingBufferSize(size);
    if (!g.quality.post) { drop(); return; }
    const w = Math.max(2, size.x), h = Math.max(2, size.y);
    if (!force && main && w === builtW && h === builtH && useAo === builtAo && samples === builtSamples) return;
    drop();
    builtW = w; builtH = h; builtAo = useAo; builtSamples = samples;
    main = new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGBAFormat, samples, depthBuffer: true, minFilter: LinearFilter, magFilter: LinearFilter });
    if (useAo) {
      const d = new DepthTexture(w, h, UnsignedIntType); d.minFilter = d.magFilter = NearestFilter; main.depthTexture = d; depth.value = d; const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      ao = target(hw, hh, NearestFilter); ao2 = target(hw, hh, NearestFilter); aoMat.uniforms.uPx.value.set(1 / hw, 1 / hh); blurMat.uniforms.uPx.value.set(1 / hw, 1 / hh); lastMat.uniforms.uPx.value.set(1 / hw, 1 / hh);
    } else depth.value = null;
    let bw = w >> 2, bh = h >> 2; for (let i = 0; i < (mobile ? 3 : 5) && (i === 0 || bh > 7); i++) { down.push(target(bw, bh)); if (i) up.push(target(down[i - 1].width, down[i - 1].height)); bw >>= 1; bh >>= 1; }
  }
  build();
  // Keep the same render pipeline and its already compiled city shaders.
  // The preference caps the automatic setting, so switching it off on a
  // struggling device doesn't send the render targets back to native DPR.
  const fullRadius = g.quality.chunkRadius, fullShadow = g.quality.shadowSize;
  let manual = false, reduced = false, adaptive = ratio;
  let last = 0, frames = 0, spent = 0, slow = 0, fast = 0, grace = mobile ? 3 : 6;
  function apply() {
    const light = manual || reduced;
    useAo = !light && g.quality.ao;
    samples = light ? 0 : nativeSamples;
    ratio = manual ? Math.min(.75, adaptive) : adaptive;
    g.quality.shadowSize = light ? Math.min(1024, fullShadow) : fullShadow;
    g.quality.reuseShadows = light;
    g.quality.chunkRadius = light ? Math.min(fullRadius, mobile ? 500 : 1050) : fullRadius;
    renderer.setPixelRatio(ratio);
    build();
    g.emit("quality");
  }
  g.lightMode = enabled => {
    if (enabled !== undefined && enabled !== manual) {
      manual = enabled;
      grace = 3; frames = spent = slow = fast = 0;
      apply();
    }
    return manual;
  };
  g.on("teleport", () => { grace = 2; frames = spent = slow = fast = 0; });
  function watch() {
    const now = performance.now(), d = (now - last) / 1000; last = now;
    if (!dynamic || manual || g.paused || g.mode === "title" || document.hidden || d <= 0 || d > .4) return;
    if (grace > 0) { grace -= d; return; }
    frames++; spent += d; if (spent < (mobile ? 1 : 1.5)) return;
    const fps = frames / spent;
    slow = fps < (mobile ? 34 : 40) ? slow + 1 : 0;
    fast = fps > 54 ? fast + 1 : 0;
    frames = spent = 0;
    if (slow >= (mobile ? 2 : 3)) {
      if (reduced && adaptive <= .8) return;
      reduced = true;
      if (adaptive > .8) adaptive = Math.max(.8,adaptive * .9);
    } else if (fast >= 7) {
      if (adaptive < g.quality.pixelRatio) adaptive = Math.min(g.quality.pixelRatio, adaptive * 1.1);
      else if (reduced) reduced = false;
      else return;
    } else return;
    fast = slow = 0; grace = 1.5;
    apply();
  }

  // Three's colour warm-up skips the vertex deformation used for shadows.
  // Borrow only leaf meshes so their instancing and batching flags match
  // the first shadow pass. One compile collects the scene's lights once.
  function primeCasterDepth() {
    if (mobile || !renderer.shadowMap.enabled || renderer.shadowMap.type !== PCFShadowMap) return;
    const casters = new Object3D(), restore = new Map<MeshDepthMaterial, () => void>();
    try {
      scene.traverse(mesh => {
        if (!mesh.castShadow || mesh.children.length || !(mesh instanceof Mesh)) return;
        const depth = mesh.customDepthMaterial, colour = mesh.material;
        if (!(depth instanceof MeshDepthMaterial) || restore.has(depth)) return;
        if (!(colour instanceof MeshStandardMaterial || colour instanceof MeshLambertMaterial)) return;
        const { side, map, alphaMap, alphaTest } = depth;
        restore.set(depth, () => {
          mesh.material = colour;
          Object.assign(depth, { side, map, alphaMap, alphaTest });
        });
        // Match WebGLShadowMap's PCF face reversal and cutout defines.
        depth.side = colour.shadowSide ?? (colour.side === DoubleSide ? DoubleSide : colour.side === FrontSide ? BackSide : FrontSide);
        depth.map = colour.map;
        depth.alphaMap = colour.alphaMap;
        depth.alphaTest = colour.alphaToCoverage ? .5 : colour.alphaTest;
        mesh.material = depth;
        casters.children.push(mesh); // No reparenting or extra geometry.
      });
      if (casters.children.length) renderer.compile(casters, camera, scene);
    } finally {
      for (const undo of restore.values()) undo();
    }
  }

  const chain = {
    // On a cold graphics driver even *submitting* every shader in one
    // call can block the title for seconds. Queue a few at a time and let
    // input and paint through on a slow load. Keep the normal full warm()
    // as the barrier for all variants, including meshes with children.
    async queueTitle(report: (fraction: number) => void, interrupted: () => boolean) {
      const leaves: Mesh[] = [], seen = new Set<Mesh["material"]>();
      scene.traverse(m => {
        if (!(m instanceof Mesh) || m.children.length || seen.has(m.material)) return;
        leaves.push(m);
        seen.add(m.material);
      });
      const group = new Object3D();
      let last = performance.now();
      for (let i = 0; i < leaves.length; i += 8) {
        group.children.length = 0;
        for (let j = i; j < Math.min(i+8, leaves.length); j++) group.children.push(leaves[j]);
        const previous = renderer.getRenderTarget();
        try {
          renderer.setRenderTarget(main);
          renderer.compile(group, camera, scene);
        } finally {
          renderer.setRenderTarget(previous);
        }
        if (performance.now() - last < 48) continue;
        report(Math.min(1, (i+8)/leaves.length));
        await new Promise(resolve => setTimeout(resolve, 0));
        if (interrupted()) return;
        last = performance.now();
      }
    },
    /** The full-screen passes use an unlit scene. Link them alongside the
     * street materials so the first frame doesn't compile six in a row. */
    primeEffects() {
      if (!main || !renderer.extensions.has("KHR_parallel_shader_compile")) return;
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(main);
        primeCasterDepth();
        for (const effect of [aoMat, blurMat, firstMat, downMat, upMat]) {
          if (!useAo && (effect === aoMat || effect === blurMat)) continue;
          tri.material = effect;
          renderer.compile(tri, blank);
        }
        tri.material = lastMat;
        renderer.setRenderTarget(null);
        renderer.compile(tri, blank);
      } finally { renderer.setRenderTarget(previous); }
    },
    /** Sample completion flags, never blocking link status or driver logs.
     * Only the initial title uses this observer. Three owns compilation. */
    trackLinking(report: (fraction: number) => void) {
      const gl = renderer.getContext(), ext = gl.getExtension("KHR_parallel_shader_compile");
      const programs = renderer.info.programs;
      if (!ext || !programs?.length) return () => {};
      const pending = new Set(programs), total = pending.size;
      const timer = setInterval(() => {
        if (gl.isContextLost()) return;
        for (const item of pending) {
          if (!item.program || gl.getProgramParameter(item.program as WebGLProgram, ext.COMPLETION_STATUS_KHR)) pending.delete(item);
        }
        report(1 - pending.size / total);
      }, 160);
      return () => clearInterval(timer);
    },
    async warm(root: Object3D = scene) {
      // Compile hidden and off-camera batches too. The HDR scene and the
      // direct canvas have different tone mapping and output color spaces.
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(main);
        // Three captures the target and lights synchronously. Never leave
        // the off-screen target bound while a streamed program is linking.
        if (renderer.extensions.has("KHR_parallel_shader_compile")) {
          return renderer.compileAsync(root, camera, scene);
        }
        renderer.compile(root, camera, scene);
      } finally {
        renderer.setRenderTarget(previous);
      }
    },
    render(_dt: number) {
      watch();
      if (!g.quality.post || !main) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      const auto = renderer.shadowMap.autoUpdate, clear = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
      if (useAo && ao && ao2) {
        const t = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom; lens.value = [camera.near, camera.far, t * camera.aspect, t];
        draw(aoMat, ao); blurMat.uniforms.uMap.value = ao.texture; draw(blurMat, ao2);
      }
      firstMat.uniforms.uMap.value = main.texture; firstMat.uniforms.uPx.value.set(1 / main.width, 1 / main.height); firstMat.uniforms.uKnee.value = look.knee; draw(firstMat, down[0]);
      for (let i = 1; i < down.length; i++) { downMat.uniforms.uMap.value = down[i - 1].texture; downMat.uniforms.uPx.value.set(1 / down[i - 1].width, 1 / down[i - 1].height); draw(downMat, down[i]); }
      let top = down[down.length - 1]; for (let i = down.length - 2; i >= 0; i--) { upMat.uniforms.uMap.value = top.texture; upMat.uniforms.uBase.value = down[i].texture; upMat.uniforms.uPx.value.set(1 / top.width, 1 / top.height); draw(upMat, up[i]); top = up[i]; }
      const o = lastMat.uniforms; o.uMap.value = main.texture; o.uAo.value = ao2?.texture ?? null; o.uBloom.value = top.texture; o.uExposure.value = renderer.toneMappingExposure; o.uLift.value.fromArray(look.lift); o.uGain.value.fromArray(look.gain);
      o.uViewUp.value.setFromMatrixColumn(camera.matrixWorldInverse, 1);
      o.uSat.value = look.sat; o.uContrast.value = look.contrast; o.uGlow.value = look.bloom; o.uVignette.value = look.vignette; o.uAoOn.value = useAo ? look.ao : 0; draw(lastMat, null);
      renderer.autoClear = clear; renderer.shadowMap.autoUpdate = auto;
    },
    drop,
    resize(force = false) { build(force); },
  };
  if (params.has("qa")) (window as any).__post = { set(o: { ao?: boolean; samples?: number }) { useAo = o.ao ?? useAo; samples = o.samples ?? samples; build(); }, chain };
  return chain;
}
