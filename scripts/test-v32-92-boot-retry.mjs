// A street texture fails while the vendor's animation request is still
// pending. Joining that request must not leave the city without a walker.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Scene, Vector3, TextureLoader, Texture, PerspectiveCamera } from "three";
import { gunzipSync } from "node:zlib";
import { createServer } from "vite";
globalThis.location = new URL("http://127.0.0.1/cdmx-roam/");
globalThis.matchMedia = () => ({ matches: false });
globalThis.screen = { width: 1280, height: 720 };
globalThis.devicePixelRatio = 1;
const delayed = Promise.withResolvers();
let requests = 0, retries = 0, fieldRequests = 0;
const fieldBody = gunzipSync(readFileSync("public/landmarks/fields.bin"));
globalThis.fetch = async url => {
  const file = new URL(url, location);
  assert.equal(file.origin, location.origin);
  if (file.pathname === "/cdmx-roam/landmarks/fields.bin") {
    fieldRequests++;
    return fieldRequests === 2 ? new Response(fieldBody) : new Response(fieldBody.subarray(0, 100), { status: 206 });
  }
  assert.match(file.pathname, /^\/cdmx-roam\/people\/(clips|chavo|crowd)\.bin$/);
  if (file.pathname.endsWith("/clips.bin") && !requests++) return delayed.promise;
  return new Response(readFileSync("public/" + file.pathname.slice("/cdmx-roam/".length)));
};
TextureLoader.prototype.loadAsync = async () => new Texture();
const server = await createServer({ cacheDir: ".cache/v32-boot-retry", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  const load = name => server.ssrLoadModule("/src/" + name + ".ts");
  const { shareBootPeople } = await load("life/people");
  const { cityCrowd } = await load("life/city-crowd");
  const { createPlayer } = await load("life/player");
  const { withRetry } = await load("core/retry");
  // A proxy can return a short uncompressed field even with a 2xx status.
  const { World } = await server.ssrLoadModule("/src/world/collide.ts");
  const world = new World(), { heroes } = JSON.parse(readFileSync("public/landmarks/landmarks.json", "utf8"));
  await withRetry(() => world.load(heroes), { delays: [1] });
  assert.equal(fieldRequests, 2);
  const data = world.data;
  assert.equal(data.length, fieldBody.length);
  await assert.rejects(world.load(heroes), /Incomplete landmarks/);
  assert.equal(world.data, data, "a partial response displaced healthy collision data");
  console.log("PASS truncated terrain recovery and retention of valid fields");
  shareBootPeople(true);
  const g = { quality: { mobile: false, pedestrians: 4, tier: "medium" }, mode: "walk", heading: 0, input: {},
    scene: new Scene(), camera: new PerspectiveCamera(), focus: new Vector3(), on() {},
    collider: { floor: () => 0, resolve() {} } };
  const actors = cityCrowd(g);
  await assert.rejects(Promise.all([actors, Promise.reject(Error("street texture"))]), /street texture/);
  const earlier = assert.rejects(actors, /503 people/);
  const player = createPlayer(g, fn => withRetry(fn, { delays: [1], onRetry() { retries++; } }));
  assert.equal(requests, 1);
  assert.equal(g.scene.getObjectByName("player"), undefined);
  delayed.resolve(new Response(null, { status: 503 }));
  await earlier;
  const system = await player;
  assert.equal(retries, 1);
  assert.equal(requests, 2);
  assert.equal(system.name, "player");
  assert.equal(g.scene.children.filter(node => node.name === "player").length, 1);
  const fresh = cityCrowd(g);
  assert.notEqual(fresh, actors);
  assert.equal(cityCrowd(g), fresh);
  await fresh;
  assert.equal(requests, 2);
  shareBootPeople(false);
  console.log("PASS overlapping vendor and shared clip failures, one player, recovered desktop crowd");
} finally {
  await server.close();
}
