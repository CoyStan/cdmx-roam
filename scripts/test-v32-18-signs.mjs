// node scripts/test-v32-18-signs.mjs
// Real packed streets, kerbs and walls, with a recording canvas in place of GL.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Scene } from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
const tiles = [[6, -2], [2, 1], [1, 4], [0, -1], [0, 0], [-1, 0], [1, 2]];
const files = ["graph", ...tiles.map(([i, j]) => `c_${i}_${j}`)].map(id => "world/" + id + ".bin");
globalThis.__ASSET_HASHES__ = Object.fromEntries(files.map(name => [name, "test"]));
globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
const vite = await createServer({
  configFile: false, cacheDir: ".cache/test-v32-18-signs", logLevel: "error",
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true },
});
try {
  const { loadGraph } = await vite.ssrLoadModule("/src/core/graph.ts");
  const { readTile } = await vite.ssrLoadModule("/src/world/terrain.ts");
  const { World } = await vite.ssrLoadModule("/src/world/collide.ts");
  const { nearbyCorners, createStreetPlates } = await vite.ssrLoadModule("/src/world/street-plates.ts");
  const graph = await loadGraph(), collider = new World(), list = new Map();
  for (const [cx, cz] of tiles) {
    const tile = await readTile({ cx, cz, size: 512 });
    list.set(cx + "," + cz, tile);
    collider.add(tile);
  }
  const position = { x: 0, y: 1.75, z: 0 }, scene = new Scene(), events = {};
  const game = { graph, collider, camera: { position }, scene, chunks: { list }, mode: "walk",
    on: (event, fn) => { events[event] = fn; } };
  function at(node) {
    position.x = graph.nodes[node*2];
    position.z = graph.nodes[node*2+1];
    return nearbyCorners(game);
  }
  const cases = [
    [10754, "Avenida 5 de Mayo", "Calle Isabel la Católica"],
    [560, "Calle Frontera", "Avenida Álvaro Obregón"],
    [10819, "Calle Río Danubio", "Avenida Paseo de la Reforma"],
    [10820, "Calle Río Sena", "Avenida Paseo de la Reforma"],
  ];
  for (const [node, first, second] of cases) {
    const [c] = at(node);
    assert.equal(c?.node, node);
    assert.deepEqual(c.streets.map(s => s.edge.name), [first, second]);
    assert.equal(c.y, collider.floor(c.x, c.z, .3));
    assert.ok(Math.abs(c.y - .15) < .02);
    for (const { edge, dx, dz } of c.streets) {
      const i = edge.a === node ? 0 : edge.pts.length - 4;
      assert.ok(dx*(edge.pts[i+2] - edge.pts[i]) + dz*(edge.pts[i+3] - edge.pts[i+1]) > 0,
        edge.name + " arrow follows traffic even at an incoming endpoint");
    }
    const around = graph.around;
    graph.around = (...args) => around(...args).reverse();
    position.z += 4;
    assert.deepEqual(nearbyCorners(game)[0], c, "camera and index order must not move the plate");
    graph.around = around;
  }
  assert.equal(at(560).length, 1, "one post for both carriageways of Álvaro Obregón");
  assert.equal(at(10826).filter(c => c.streets.some(s => s.edge.name === "Calle Florencia")).length, 1,
    "one post across the wider split at Reforma and Florencia");
  assert.ok(at(733).some(c => c.streets.some(s => s.edge.name === "Calle Tepic")), "Roma Sur");
  assert.ok(!at(577).some(c => c.node === 577), "keep the hand-placed plaque at Mérida");
  at(560);
  const tile = list.get("2,1");
  list.delete("2,1");
  assert.equal(nearbyCorners(game).length, 0, "never plant on missing ground");
  list.set("2,1", tile);
  game.arrivals = { reserved: () => true };
  assert.equal(nearbyCorners(game).length, 0, "respect arrival clearance");
  delete game.arrivals;

  let canvases = 0;
  const text = [], arrowheads = [];
  const ctx = { save() {}, restore() {}, translate() {}, beginPath() {}, roundRect() {}, arc() {},
    fill() {}, fillRect() {}, moveTo(x) { arrowheads.push(x); }, lineTo() {}, fillText(s) { text.push(s); } };
  globalThis.document = { createElement() { canvases++; return { getContext: () => ctx }; } };
  const update = createStreetPlates(game);
  position.z = 8600;
  update(true);
  assert.equal(canvases, 0);
  at(560);
  update(true);
  const [mesh] = scene.children, atlas = mesh.material.uniforms.atlas.value;
  assert.ok(text.includes("ÁLVARO OBREGÓN") && text.includes("FRONTERA"));
  const initial = atlas.version;
  update(true);
  assert.equal(atlas.version, initial, "no upload for an unchanged corner");
  for (let i = 0; i < 30; i++) {
    const [node, first, second] = cases[i % cases.length];
    events.teleport();
    assert.equal(mesh.visible, false);
    update(true);
    assert.equal(mesh.visible, false, "old camera cannot revive the previous street");
    const [c] = at(node);
    text.length = arrowheads.length = 0;
    update(false);
    assert.ok(mesh.visible && mesh.geometry.instanceCount > 0);
    assert.ok(Math.abs(mesh.geometry.getAttribute("aA").getX(0) - c.x) < .001);
    assert.deepEqual([...mesh.geometry.getAttribute("aB").array.slice(0, 4)],
      c.streets.flatMap(s => [Math.fround(s.dx), Math.fround(s.dz)]));
    assert.deepEqual(arrowheads.map(x => Math.sign(x - atlas.image.width / 4)),
      node === 10820 ? [-1, 1, 1] : [1, 1], "only Río Sena has opposing traffic here");
    for (const name of [first, second]) assert.ok(text.includes(name.replace(/^(Calle|Avenida) /, "").toUpperCase()));
    assert.equal(mesh.material.uniforms.atlas.value, atlas);
  }
  assert.equal(canvases, 1);
  assert.equal(scene.children.length, 1);

  // The new title warms just the shader at Orizaba. The same mesh must
  // survive the title → walk → ride cut, late clearance and return trips.
  const { MOTO_START } = await vite.ssrLoadModule("/src/turno/route.ts");
  const launch = { ...game, mode: "title", scene: new Scene(), focus: { ...MOTO_START, y: 0 },
    camera: { position: { ...MOTO_START, y: .89 } } };
  const cold = createStreetPlates(launch);
  cold(true);
  assert.equal(launch.scene.children.length, 0, "other titles stay lazy");
  const open = createStreetPlates(launch, true);
  const [sign] = launch.scene.children, shader = sign.material;
  const posts = () => {
    const list = [];
    open.contacts((x, z) => list.push([x, z]));
    return list;
  };
  assert(shader.isShaderMaterial);
  assert.equal(open(true), false);
  launch.mode = "walk"; events.mode();
  launch.mode = "drive"; events.mode();
  launch.arrivals = { reserved: () => true };
  assert.equal(open(true), false);
  assert.equal(shader.uniforms.atlas.value, null);
  assert.equal(sign.visible, false);
  assert.equal(sign.geometry.instanceCount, 0);
  assert.deepEqual(posts(), []);
  assert.equal(canvases, 1);
  delete launch.arrivals;
  text.length = 0;
  assert.equal(open(true), true);
  assert(text.includes("ORIZABA") && text.includes("QUERÉTARO"));
  const lettering = shader.uniforms.atlas.value;
  assert(lettering.isCanvasTexture);
  const { uFocus, uChase } = shader.uniforms;
  assert.equal(uFocus.value, launch.focus, "follow the live vehicle position");
  assert.equal(uChase.value, true, "the warmed shader entered chase view");
  const before = posts();
  for (const [key, event] of [["firstPerson", "view"], ["photo", "photo"]]) {
    launch[key] = true; events[event]();
    assert.equal(uChase.value, false, key + " keeps both blades");
    launch[key] = false; events[event]();
    assert.equal(uChase.value, true);
  }
  launch.mode = "walk"; events.mode();
  assert.equal(uChase.value, false);
  assert.deepEqual(posts(), before, "camera changes preserve contact points");
  launch.mode = "drive"; events.mode();
  for (let i = 0; i < 3; i++) {
    events.teleport();
    open(true);
    assert.equal(sign.visible, false);
    assert.deepEqual(posts(), []);
    assert.equal(open(false), true);
    assert.equal(launch.scene.children.length, 1);
    assert.equal(launch.scene.children[0], sign);
    assert.equal(sign.material, shader);
    assert.equal(shader.uniforms.atlas.value, lettering);
    assert.equal(posts().length, sign.geometry.instanceCount);
    assert(sign.visible && sign.geometry.instanceCount > 0);
  }
  assert.equal(canvases, 2);
  console.log("PASS street plates, real crossings and 30 teleports", {
    atlas: [atlas.image.width, atlas.image.height], trianglesPerPost: mesh.geometry.index.count / 3,
  });
} finally {
  await vite.close();
}
