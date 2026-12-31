// Exercise the real compressed packs without a browser or a network connection.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

globalThis.location = new URL("http://127.0.0.1/cdmx-roam/");
globalThis.matchMedia = () => ({ matches: false });
globalThis.screen = { width: 1280, height: 800 };
globalThis.devicePixelRatio = 1;
const counts = new Map();
const digest = data => createHash("sha256").update(data).digest("hex");
globalThis.fetch = async url => {
  const file = new URL(url, location);
  assert.equal(file.origin, location.origin);
  assert.match(file.pathname, /^\/cdmx-roam\/people\/(clips|crowd)\.bin$/);
  const body = readFileSync("public/" + file.pathname.slice("/cdmx-roam/".length));
  assert.equal(file.searchParams.get("v"), digest(body).slice(0, 16));
  const n = (counts.get(file.pathname) ?? 0) + 1;
  counts.set(file.pathname, n);
  return n === 1 ? new Response(null, { status: 503 }) : new Response(body);
};

const server = await createServer({
  cacheDir: ".cache/v32-boot-people", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = name => server.ssrLoadModule("/src/life/" + name + ".ts");
  const { Clips, loadBodies, shareBootPeople } = await load("people");
  const { ROLES } = await load("crowd");
  const { crowdAtlas } = await load("crowd-contact");
  const { dressStanding } = await load("stand");
  const crowd = () => loadBodies("crowd");
  shareBootPeople(true);
  for (const read of [() => Clips.load(), crowd]) {
    const first = read();
    assert.equal(read(), first);
    await assert.rejects(first, /503 people/);
  }
  const clips = await Clips.load(), pack = await crowd();
  assert.equal(await Clips.load(), clips);
  assert.equal(await crowd(), pack);
  assert.deepEqual([...counts.values()], [2, 2]);
  shareBootPeople(false);
  assert.notEqual(await Clips.load(), clips);
  assert.notEqual(await crowd(), pack);
  assert.deepEqual([...counts.values()], [3, 3]);
  const { meta: { people }, geometry } = pack;
  const a = geometry(people[0].lods[0]), b = geometry(people[0].lods[0]);
  assert.notEqual(a, b);
  assert.notEqual(a.attributes.position.array.buffer, b.attributes.position.array.buffer);
  a.dispose(); b.dispose();

  // The original two-pass solver produced these exact half-float rows.
  const roles = b => [...ROLES.map(role => (b.woman ? "f-" : "") + role), "cook"];
  const { rows, texture } = crowdAtlas(clips, people, roles, geometry);
  assert.equal(digest(texture.image.data), "c8b20deeba7a833c9d8e22b9b2f1bd939a9899311c884fce4b3d285fb5732e11");
  dressStanding(texture, rows, clips, people);
  assert.equal(digest(texture.image.data), "9ee122d57fc67be9cf8811213668088808613d2c7315bdd26400a0ea080bbcda");
  texture.dispose();
  console.log("PASS two transient failures, retry, scoped sharing, independent models and both crowd textures");
} finally {
  await server.close();
}
