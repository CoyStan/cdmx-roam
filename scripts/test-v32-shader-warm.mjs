// Exercise the production warm-up on both kinds of WebGL2 context without a GPU.
import assert from "node:assert/strict";
import { createServer } from "vite";
import { Group, Mesh, Scene } from "three";

globalThis.location = { search: "" };
const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, logLevel: "error",
});
try {
  const { createPost } = await server.ssrLoadModule("/src/sky/post.ts");
  for (const supportsParallel of [true, false]) {
    const previous = {}, scene = {}, camera = {}, group = {};
    const calls = [];
    const link = Promise.withResolvers();
    let target = previous;
    const renderer = {
      getDrawingBufferSize: size => size.set(390, 844),
      getRenderTarget: () => target,
      setRenderTarget(value) { target = value; },
      extensions: { has(id) {
        assert.equal(id, "KHR_parallel_shader_compile");
        return supportsParallel;
      } },
      compile(...args) { calls.push(["sync", target, ...args]); },
      compileAsync(...args) { calls.push(["async", target, ...args]); return link.promise; },
    };
    const quality = { mobile: true, post: true, tier: "medium", pixelRatio: 1 };
    const post = createPost({ quality, renderer, scene, camera, on() {} });
    const warming = post.warm(group);
    assert.equal(target, previous, "must restore the target before linking finishes");
    assert.equal(calls.length, 1);
    const [kind, main, root, view, lights] = calls[0];
    assert.equal(kind, supportsParallel ? "async" : "sync");
    assert.equal(main.isWebGLRenderTarget, true);
    assert.equal(root, group);
    assert.equal(view, camera);
    assert.equal(lights, scene);
    link.resolve();
    await warming;

    const street = new Scene(), row = new Group();
    street.add(row);
    // All leaves start attached, one is off camera, one shares paint.
    // Submission must leave even the hidden objects in the real scene.
    const models = Array.from({length:19}, () => new Mesh());
    models[4].visible = false;
    const twin = new Mesh(models[0].geometry, models[0].material);
    row.add(...models, twin);
    const batch = createPost({quality, renderer, scene:street, camera, on() {}});
    const submitted = [];
    renderer.compile = (borrowed, view, lights) => {
      assert.equal(view, camera);
      assert.equal(lights, street);
      assert.equal(target.isWebGLRenderTarget, true);
      assert(borrowed.children.length <= 8);
      for (const mesh of borrowed.children) {
        assert.equal(mesh.parent, row);
        submitted.push(mesh);
      }
    };
    await batch.queueTitle(() => assert.equal(target, previous), () => false);
    assert.deepEqual(submitted, models);
    assert.equal(row.children.length, models.length+1);
    assert.equal(target, previous);

    // A real context loss is delivered between tasks. Simulate one
    // slow driver batch without tying the test's result to CPU speed.
    const realClock = globalThis.performance;
    try {
      let now = 0, progress = 0;
      globalThis.performance = { now: () => (now += 60) };
      submitted.length = 0;
      await batch.queueTitle(f => { progress = f; assert.equal(target, previous); }, () => true);
      assert(progress > 0 && progress < 1);
      assert.equal(submitted.length, 8);
    } finally { globalThis.performance = realClock; }
    renderer.compile = () => { throw Error("queue failed"); };
    await assert.rejects(batch.queueTitle(() => {}, () => false), /queue failed/);
    assert.equal(target, previous);
    for (const mesh of models) { mesh.geometry.dispose(); mesh.material.dispose(); }

    renderer.compile = renderer.compileAsync = () => { throw Error("link failed"); };
    await assert.rejects(post.warm(), /link failed/);
    assert.equal(target, previous);
    if (supportsParallel) {
      // An effect can fail immediately while a city program is still linking.
      const late = Promise.withResolvers();
      renderer.compileAsync = () => late.promise;
      const city = post.warm();
      assert.equal(target, previous);
      renderer.compile = () => { throw Error("effect failed"); };
      assert.throws(() => post.primeEffects(), /effect failed/);
      assert.equal(target, previous);
      late.reject(Error("delayed link failure"));
      await assert.rejects(city, /delayed link failure/);
      assert.equal(target, previous);
    }
  }
  console.log("PASS shader warm-up with and without parallel compilation, target restoration and failure propagation");
} finally {
  await server.close();
}
