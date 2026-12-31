// Compare the real Turibús colour program at warm-up and first use without a GPU.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DirectionalLight, HemisphereLight, PCFShadowMap, PerspectiveCamera, Scene, Vector3 } from "three";
import { WebGLLights } from "three/src/renderers/webgl/WebGLLights.js";
import { WebGLPrograms } from "three/src/renderers/webgl/WebGLPrograms.js";
import { createServer } from "vite";

globalThis.location = { search: "" };
const vite = await createServer({
  configFile: false, cacheDir: ".cache/vite-v321-angel-warm", logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
try {
  const { createVehicleCameraTransition } = await vite.ssrLoadModule("/src/life/player.ts");
  const { createExtraVehicles } = await vite.ssrLoadModule("/src/v2/props/extra_vehicles.ts");
  const { createPost } = await vite.ssrLoadModule("/src/sky/post.ts");
  const { env } = await vite.ssrLoadModule("/src/core/env.ts");
  const host = readFileSync("src/main.ts", "utf8");
  // Keep the opaque vehicle variant ready before linking. Start linking first,
  // prime effects synchronously alongside it, and handle rejection from either.
  assert.match(host, /async function primeTitleEffects\(\)\s*\{\s*post\.primeEffects\(\)/);
  assert.match(host, /if \(!params\.has\("cam"\)\) glide\.prepareOpaqueSightline\(vehicles\.group\)[\s\S]*await Promise\.all\(\[post\.warm\(\), primeTitleEffects\(\)\]\);[\s\S]*catch \(error\)[\s\S]*showContextOverlay\(true\)/);

  const scene = new Scene(), camera = new PerspectiveCamera(68, 390 / 844, .25, 90000);
  camera.position.set(-57, 1.5, 29);
  const events = new Map();
  const game = {
    scene, camera, collider: { dynamic: [] }, focus: new Vector3(-54, 0, 27), mode: "title", on: (name, fn) => events.set(name, fn),
    quality: { mobile: true, post: true, tier: "medium", pixelRatio: 1 },
  };
  const glide = createVehicleCameraTransition(game);
  const actors = createExtraVehicles({ game, env, elevation: () => 0, project: (x, z) => ({ x, z }) });
  const bus = scene.getObjectByName("Turibús CDMX"), jet = scene.getObjectByName("AICM approach");
  const paint = bus.material, version = paint.version;
  assert.equal(paint, scene.getObjectByName("SSC patrol").material);
  assert.equal(paint.customProgramCacheKey(), "cdmx-furniture");

  // Use Three's actual key builder on the target selected by post.warm().
  let target = null, hdr, warmKey, jetWarmKey, shader;
  const renderer = game.renderer = {
    extensions: { has: () => false }, shadowMap: { enabled: true, type: PCFShadowMap },
    state: { buffers: { depth: { getReversed: () => false } } },
    getDrawingBufferSize: size => size.set(390, 844),
    getRenderTarget: () => target, setRenderTarget(value) { target = value; },
    compile(root) {
      assert.equal(root, scene);
      hdr = target;
      shader = parameters(bus);
      warmKey = programs.getProgramCacheKey(shader);
      jetWarmKey = programs.getProgramCacheKey(parameters(jet));
      shader.uniforms = programs.getUniforms(paint);
      paint.onBeforeCompile(shader, renderer);
    },
  };
  const sun = new DirectionalLight(), lights = WebGLLights(renderer.extensions);
  sun.castShadow = true;
  lights.setup([sun, new HemisphereLight()]);
  const programs = WebGLPrograms(renderer, new Map(), renderer.extensions, { precision: "highp" }, {}, { numPlanes: 0, numIntersection: 0 });
  const parameters = mesh => programs.getParameters(mesh.material, lights.state, [sun], scene, mesh, []);
  function groupKeys() {
    const keys = new Set();
    actors.group.traverse(node => { if (node.isMesh) keys.add(programs.getProgramCacheKey(parameters(node))); });
    return keys;
  }
  const original = groupKeys();
  glide.prepareOpaqueSightline(actors.group);
  const prepared = groupKeys();
  assert.equal(prepared.size, original.size);
  assert.equal([...prepared].filter(key => !original.has(key)).length, 1);
  assert.equal(paint.customProgramCacheKey(), "cdmx-furniture-sightline");
  assert.equal(paint.version, version + 1);
  assert.equal(jet.material.customProgramCacheKey(), "cdmx-furniture");
  assert.deepEqual(camera.position.toArray(), [-57, 1.5, 29]);
  await createPost(game).warm();
  assert.ok(hdr.isWebGLRenderTarget);
  assert.equal(target, null);
  const { uSubject, uFollowEye, uDriverSlot, uNight } = shader.uniforms;
  assert.deepEqual(uSubject.value.toArray(), [0, 0, 0, 0]);
  assert.deepEqual(uFollowEye.value.toArray(), [0, 0, 0]);
  assert.match(shader.fragmentShader, /uSubject\.w > 0\./);

  game.mode = "walk";
  events.get("mode")();
  glide.update(1 / 60, game);
  actors.update(5.28, .6);
  renderer.setRenderTarget(hdr);
  assert.equal(programs.getProgramCacheKey(parameters(bus)), warmKey);
  assert.equal(paint.version, version + 1);
  assert.equal(jet.material.customProgramCacheKey(), "cdmx-furniture");
  assert.equal(programs.getProgramCacheKey(parameters(jet)), jetWarmKey);
  assert.notEqual(programs.getProgramCacheKey(parameters(jet)), warmKey);
  assert.equal(uNight.value, .6);
  assert.equal(uSubject.value.w, .8);
  assert.ok(uFollowEye.value.equals(camera.position));
  assert.equal(uDriverSlot.value, -1);

  game.mode = "drive";
  events.get("mode")();
  game.collider = { dynamic: [{ owner: { state: "player", slot: 7, kind: { height: 2, width: 2 } } }] };
  glide.cancel();
  assert.equal(uSubject.value.w, 0);
  glide.update(1 / 60, game);
  assert.equal(uDriverSlot.value, 7);
  assert.equal(uSubject.value.w, 1.6);
  assert.equal(programs.getProgramCacheKey(parameters(bus)), warmKey);
  game.firstPerson = true;
  glide.update(1 / 60, game);
  assert.equal(uSubject.value.w, 0);
  actors.dispose();
  console.log("PASS Turibús warm key, inactive title fade, shared paint, walk, drive and first person");
} finally {
  await vite.close();
}
