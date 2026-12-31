// Check the material variants used by the phone and desktop follow cameras.
import assert from "node:assert/strict";
import { Mesh, MeshBasicMaterial, Scene, ShaderLib } from "three";
import { createServer } from "vite";

globalThis.location = { search: "?q=medium" };
globalThis.matchMedia = () => ({ matches: true });
globalThis.screen = { width: 390, height: 844 };
globalThis.devicePixelRatio = 2;
const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, define: { __ASSET_HASHES__: "{}" },
});
try {
  const { createSightline } = await vite.ssrLoadModule("/src/core/camera/visibility.ts");
  const { plantMaterial } = await vite.ssrLoadModule("/src/world/flora-shader.ts");
  const scene = new Scene();
  const game = { scene, collider: {dynamic: []}, mode: "walk", focus: {x: 1, y: 0, z: 2}, camera: {position: {x: 1, y: 1.6, z: 5}} };
  const view = createSightline(game);
  for (const suffix of ["", "+", "-m", "+-m"]) {
    const car = new MeshBasicMaterial();
    const key = "cdmx-vehicle" + suffix;
    car.customProgramCacheKey = () => key;
    const tree = plantMaterial(0);
    scene.clear().add(new Mesh(undefined, car), new Mesh(undefined, tree));
    view.prepareOpaque(scene);
    view.prepareOpaque(scene);
    assert.equal(car.customProgramCacheKey(), key + "-sightline");
    const shader = { ...ShaderLib.basic, uniforms: {} };
    car.onBeforeCompile(shader);
    assert.match(shader.fragmentShader, /vSeat.w != uDriverSlot/);
    assert.equal(shader.fragmentShader.match(/float nearLens/g).length, 1);
    const plant = { ...ShaderLib.lambert, uniforms: {} };
    tree.onBeforeCompile(plant);
    assert.match(plant.vertexShader, /root.xz - cameraPosition.xz/);
    assert.equal(plant.uniforms.uSubject, shader.uniforms.uSubject);
    view.update();
    assert.equal(shader.uniforms.uSubject.value.w, .8);
    game.portraitSpace = {x: 1, z: 2, radiusSq: 36};
    view.update();
    assert.equal(shader.uniforms.uSubject.value.w, 0, "the car in the portrait must stay opaque");
    delete game.portraitSpace;
    view.update();
    assert.equal(plant.uniforms.uSubject.value.w, .8);
    view.clear();
    assert.equal(plant.uniforms.uSubject.value.w, 0);
  }
  console.log("Phone and desktop vehicle variants, driver exception, tree visibility and reset passed");
} finally { await vite.close(); }
