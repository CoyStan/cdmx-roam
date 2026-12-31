// Real sign, street, player and pedestrian systems, with texture decoding stubbed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BoxGeometry, Mesh, PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from "three";
import { createServer } from "vite";

globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.matchMedia = () => ({ matches: false });
globalThis.fetch = async url => new Response(readFileSync("public/" + url.split("?")[0].replace(/^\/cdmx-roam\//, "")));
TextureLoader.prototype.loadAsync = async () => new Texture();
const noop = () => {};
const ctx = new Proxy({}, { get: () => noop });
globalThis.document = {
  createElement: () => ({ style: {}, dataset: {}, setAttribute: noop, getContext: () => ctx }),
  body: { append: noop }, querySelector: () => null,
};
const vite = await createServer({
  cacheDir: ".cache/test-v32-79-posts", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
const load = id => vite.ssrLoadModule("/src/" + id + ".ts");
try {
  const { createFurniture } = await load("world/furniture");
  const { World } = await load("world/collide");
  const { readTile } = await load("world/terrain");
  const { loadGraph } = await load("core/graph");
  const { createPlayer } = await load("life/player");
  const { Footpaths } = await load("life/footpaths");
  const { streetBlocked } = await load("v2/scenes/contacts");
  const { fronts } = await load("v2/scenes/shops");
  const { stops } = await load("v2/scenes/stands");
  const { nearbyCorners } = await load("world/street-plates");
  const { props } = JSON.parse(readFileSync("public/landmarks/landmarks.json"));
  const graph = await loadGraph(), collider = new World(), events = new Map();
  const chunks = { list: new Map(), onAdd: [], onRemove: [] };
  for (const [cx, cz] of [[2, 1], [6, -2], [0, -1]]) {
    const c = await readTile({ cx, cz, size: 512 });
    collider.add(c);
    chunks.list.set(cx + "," + cz, c);
  }
  const camera = new PerspectiveCamera(62, 320 / 568), focus = new Vector3(1239.6012, .15, 894.9676);
  camera.position.copy(focus).y = 2;
  const g = {
    graph, collider, chunks, focus, camera, scene: new Scene(), renderer: { getDrawingBufferSize: noop },
    quality: { mobile: true, tier: "low" }, mode: "walk", lang: "en", time: "dia", speed: 0, heading: -.721,
    input: { x: 0, y: 0, lookX: 0, lookY: 0 },
    on(name, fn) { if (!events.has(name)) events.set(name, []); events.get(name).push(fn); },
    emit(name, p) { for (const fn of events.get(name) ?? []) fn(p); },
  };
  const furniture = await createFurniture(g, props, []), player = await createPlayer(g, read => read());
  const paths = new Footpaths(g, props, { cars: new Set() });
  const tick = () => furniture.update(.05);
  for (let i = 0; i < 12; i++) tick();
  const mesh = g.scene.getObjectByName("Placas de calle");
  const feet = () => {
    const a = mesh.geometry.attributes.aA;
    return Array.from({ length: mesh.visible ? mesh.geometry.instanceCount : 0 },
      (_, i) => ({ x: a.getX(i), z: a.getZ(i) }));
  };
  const dist = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  const discs = p => collider.dynamic.filter(d => dist(p, d) < .001);
  const blocked = p => streetBlocked(g, p.x, p.z, .35);
  const [roma] = feet();
  assert.deepEqual(roma, { x: 1236.7626953125, z: 898.1975708007812 });
  const corner = node => {
    camera.position.set(graph.nodes[node*2], 2, graph.nodes[node*2+1]);
    return nearbyCorners(g).find(c => c.node === node);
  };
  const centro = corner(10754);
  assert(centro);
  const at = (x, z, heading) => ({ x, z, heading });
  const start = at(1239.6012, 894.9676, -.721);
  const approach = (p, heading, offset) => {
    const s = Math.sin(heading), c = Math.cos(heading);
    return at(p.x - 4.3*s + offset*c, p.z - 4.3*c - offset*s, heading);
  };
  function land(p) {
    g.input.y = 0;
    g.emit("teleport", p);
    assert.deepEqual(feet(), []);
    assert(!blocked(roma) && !blocked(centro));
    tick();
    assert.deepEqual(feet(), [], "old camera must not repopulate the previous site");
    player.update(.05);
    tick();
  }
  function walk(p, from, bypass = false) {
    land(from);
    const post = feet().find(q => dist(q, p) < .001);
    assert(post, "post rendered at " + JSON.stringify(from));
    assert.deepEqual(discs(post).map(d => d.r), [.095]);
    assert(!collider.resolve({ ...post }, .32, .15), "no new wall");
    paths.sync();
    // Check the exact radius separately from other obstacles. A pedestrian
    // must still have a path alongside the sign with furniture indexed.
    let clear = 0;
    for (let i = 0; i < 16; i++) {
      const dx = Math.cos(i * Math.PI / 8), dz = Math.sin(i * Math.PI / 8);
      assert(streetBlocked(g, post.x + .444*dx, post.z + .444*dz, .35));
      assert(paths.blocked(post.x + .444*dx, post.z + .444*dz, .35));
      assert(!streetBlocked(g, post.x + .446*dx, post.z + .446*dz, .35));
      if (!paths.blocked(post.x + dx, post.z + dz, .35)) clear++;
    }
    assert(clear > 0, "pedestrian bypass");
    const s = Math.sin(from.heading), c = Math.cos(from.heading);
    const cross = () => (focus.x - post.x)*c - (focus.z - post.z)*s;
    const side = cross();
    let min = Infinity, maxStep = 0;
    g.input.y = 1;
    for (let i = 0; i < 60; i++) {
      tick();
      const before = focus.clone();
      player.update(.05);
      maxStep = Math.max(maxStep, dist(before, focus));
      min = Math.min(min, dist(post, focus));
      assert.equal(focus.y, collider.floor(focus.x, focus.z, focus.y));
      if (bypass) assert(Math.abs(cross() - side) < 1e-7, "clear path must stay straight");
      if ((focus.x - post.x)*s + (focus.z - post.z)*c > 1) break;
    }
    const forward = (focus.x - post.x)*s + (focus.z - post.z)*c;
    console.log({ from, min, maxStep, forward, lateral: cross(), clear });
    assert(maxStep <= .190001 && forward > 1, "smooth passage around the post");
    assert(min >= .415 - 1e-7);
    if (!bypass) assert(min < .416 && Math.abs(cross()) > .40);
  }
  walk(roma, start);
  walk(centro, approach(centro, 0, .09));
  for (const side of [-.55, .55]) walk(roma, approach(roma, start.heading, side), true);

  // A shop with three projecting stands, plus the real Roma atole stop.
  // Only the camera changes while the post slides out of the draw radius.
  const tile = chunks.list.get("2,1"), shop = { x: start.x + 6, z: start.z };
  fronts.set(tile.data, new Map([[0, [{
    x: shop.x - tile.x, z: shop.z - tile.z, a: 0, w: 5, h: 4, id: 1, alt: 0, seed: 1,
  }]]]));
  function pan(x, z) {
    camera.position.set(x, 2, z);
    for (let i = 0; i < 8; i++) tick();
  }
  // Two Roma corners (nodes 547 and 546) exchange rows in one camera move.
  land(at(1117.55, 710, 0));
  pan(1076.375, 718.25);
  const pair = feet();
  assert.equal(pair.length, 2);
  assert(pair.every(blocked));
  pan(1076.375, 726.05);
  assert.deepEqual(feet(), [pair[1], pair[0]]);
  assert(pair.every(blocked));
  assert.equal(discs(pair[0]).length, 1);
  pan(pair[0].x, pair[0].z);
  assert(blocked(pair[0]) && !blocked(pair[1]));
  land(start);
  for (const offset of [45.99, 55, 46.01, 0]) {
    pan(roma.x + offset, roma.z);
    assert.equal(feet().some(p => dist(p, roma) < .001), offset <= 46);
    assert.equal(discs(roma).length, Number(offset <= 46));
    assert.equal(blocked(roma), offset <= 46);
    assert.equal(collider.dynamic.filter(d => dist(d, shop) < 2 && d.r === .2).length, 3);
    assert(blocked(shop) && blocked(stops[2]));
  }
  chunks.list.delete("2,1");
  for (const fn of chunks.onRemove) fn(tile);
  pan(roma.x, roma.z);
  assert(!feet().length && !discs(roma).length && !blocked(roma));
  chunks.list.set("2,1", tile);
  for (const fn of chunks.onAdd) fn(tile);
  land(start);
  const first = discs(roma)[0];
  // In photo mode the traffic pass is skipped. Repeated frames must reuse one
  // slot, then relinquish it if traffic repurposes that very object.
  g.photo = true;
  for (let i = 0; i < 50; i++) {
    camera.rotation.y += .45;
    tick();
    assert.equal(discs(roma).length, 1);
    assert.equal(discs(roma)[0], first);
  }
  g.photo = false;
  const car = { x: 0, z: 0, r: .8, owner: {} };
  Object.assign(first, car);
  collider.dynamic.length = collider.dynamic.indexOf(first) + 1;
  tick();
  assert.deepEqual(first, car);
  assert.equal(discs(roma).length, 1);
  assert(blocked(roma));

  for (const delta of [13.001, 13, 12.999]) {
    focus.set(roma.x + delta, .15, roma.z);
    tick();
    assert.equal(discs(roma).length, Number(delta <= 13));
    assert(blocked(roma), "pedestrians still see the post outside the player radius");
  }
  land(start);
  // An exit on the foot of a previously rendered sign reserves the landing.
  g.mode = "drive";
  g.emit("mode", start);
  tick();
  g.mode = "walk";
  g.emit("mode", { ...roma, heading: 0 });
  tick();
  assert(!feet().length && !discs(roma).length && !blocked(roma));
  land(start);
  for (let i = 0; i < 32; i++) {
    g.paused = true;
    g.emit("pause", true);
    g.paused = false;
    g.emit("pause", false);
    g.mode = "drive";
    g.emit("mode", { ...start });
    tick();
    assert(!blocked(roma) && !discs(roma).length);
    g.mode = "walk";
    g.emit("mode", { ...start });
    tick();
    assert(blocked(roma) && discs(roma).length === 1);
    land(approach(centro, 0, .09));
    assert(blocked(centro) && !blocked(roma));
    assert(discs(centro).length === 1 && !discs(roma).length);
    land(start);
    assert(blocked(roma) && !blocked(centro));
    assert(discs(roma).length === 1 && !discs(centro).length);
  }
  assert.equal(g.scene.children.filter(m => m.name === mesh.name).length, 1);
  // Adjacent stair treads keep their independent heights across a camera refill.
  const steps = [.3, .45, .6].map((y, i) => {
    const tread = new Mesh(new BoxGeometry(.4, .15, .3));
    const x = roma.x - .85, z = roma.z + (i - 1) * .3;
    tread.position.set(x, y - .075, z);
    collider.addLandmarkSurfaces(tread, "", []);
    return { x, y, z };
  });
  for (const dx of [55, 0]) {
    pan(roma.x + dx, roma.z);
    for (const { x, y, z } of steps) assert(Math.abs(collider.floor(x, z, y) - y) < 1e-6);
  }
  console.log("PASS post contacts, motion, free paths, traffic reuse and 64 alternating teleports");
} finally {
  await vite.close();
}
