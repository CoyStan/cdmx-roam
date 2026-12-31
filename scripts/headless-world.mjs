// The game's own collider without a browser: every baked tile, every landmark
// contour and the collision skins a landmark can show while it streams.
//
//   const city = await loadCity();            // from the project root, Node 22+
//   city.world.floor(x, z, y)                 // exactly what the walker asks
//   city.skins("sharp" | "light" | "bare")    // what stands around the player
//
// sharp  the detailed model (rebuilt landmarks, or the near legacy mesh)
// light  the distant legacy model, as when the draw budget revokes a detail
// bare   nothing streamed yet: permanent contours and the baked height fields
import { createServer } from "vite";
import { existsSync, readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "meshoptimizer";
import * as T from "three";

export const SKINS = ["sharp", "light", "bare"];

export async function loadCity({ root = process.cwd(), tiles = "all", models = true, log = () => {} } = {}) {
  const file = (name) => readFileSync(root + "/public/" + name);
  const json = (name) => JSON.parse(file(name));
  const previous = { fetch: globalThis.fetch, location: globalThis.location };
  globalThis.fetch = async (path) => new Response(file(String(path).split("?")[0].replace(/^\/cdmx-roam\//, "")));
  globalThis.location ??= { search: "" };
  const vite = await createServer({
    root, server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }, logLevel: "error", cacheDir: root + "/.cache/vite-headless",
  });
  const load = (path) => vite.ssrLoadModule(path);
  const { loadV2Packs, playableArea } = await load("/src/v2/loadV2Packs.ts");
  const { World, LIFT } = await load("/src/world/collide.ts");
  const { readPack } = await load("/src/core/pack.ts");
  const { loadGraph } = await load("/src/core/graph.ts");
  const { CityLimits } = await load("/src/world/city-limits.ts");
  const config = await load("/src/core/config.ts");
  const recovery = existsSync(root + "/src/world/recovery.ts") ? await load("/src/world/recovery.ts") : {};
  const index = json("world/world.json"), inside = playableArea(index);
  const heroes = json("landmarks/landmarks.json").heroes.filter((h) => inside(h.x, h.z));
  const world = new World();
  const game = {
    quality: { mobile: true, tier: "medium" }, chunks: { onAdd: [], onRemove: [], list: new Map() },
    collider: world, scene: new T.Scene(), focus: new T.Vector3(), lang: "es", worldIndex: index,
  };
  await world.load(heroes);
  const packs = await loadV2Packs(game, heroes, inside);
  const graph = await loadGraph();
  game.graph = graph;
  const limits = new CityLimits(index, game);
  const { sites, entries, context } = packs;
  log("sites " + sites.length + ", rebuilt " + entries.size + ", legacy " + heroes.length);

  // Collision layers, switched the way landmarks.ts and loadV2Packs.ts do.
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const sharp = [], light = [];
  const glb = async (name) => {
    const bytes = file("landmarks/" + name);
    return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "")).scene;
  };
  const place = (group, h) => { group.position.set(h.x, LIFT, h.z); group.rotation.y = (-h.heading * Math.PI) / 180; return group; };
  const boxes = new Map();
  const cover = (id, group) => {
    const box = new T.Box3().setFromObject(group), old = boxes.get(id);
    if (old) old.union(box); else boxes.set(id, box);
  };
  if (models) {
    for (const [id, e] of entries) {
      const built = e.spec.build(T, context), group = built.group ?? built;
      if (e.mount) { group.rotation.y = e.mount.rotation_rad; group.position.set(e.x, e.mount.world_pivot.y, e.z); }
      else { group.rotation.y += e.spec.heading ?? 0; group.position.set(e.x, e.anchor ? LIFT : context.elevation(e.x, e.z), e.z); }
      const layer = world.addLandmarkSurfaces(group, e.pack, e.contours, e.anchor);
      layer(false); sharp.push(layer); cover(id, group);
    }
    for (const h of heroes) {
      const far = place(await glb(h.id + (h.lod1 ? ".lod1" : "") + ".glb"), h);
      const proxy = world.addLandmarkSurfaces(far, "", [], h);
      proxy(false); light.push(proxy); cover(h.id, far);
      // A rebuilt landmark keeps only the distant legacy mesh as its stand-in.
      if (entries.has(h.id)) continue;
      if (!h.lod1) { sharp.push(proxy); continue; }
      const near = place(await glb(h.id + ".glb"), h);
      const detail = world.addLandmarkSurfaces(near, "", [], h);
      detail(false); sharp.push(detail); cover(h.id, near);
    }
    log("landmark models mounted");
  }
  await vite.close();
  globalThis.fetch = previous.fetch;

  const wanted = tiles === "all" ? index.chunks : index.chunks.filter(([cx, cz]) => tiles(cx, cz));
  const fetchAgain = globalThis.fetch;
  globalThis.fetch = async (path) => new Response(file(String(path).split("?")[0].replace(/^\/cdmx-roam\//, "")));
  for (const [cx, cz] of wanted) {
    const { arrays: data } = await readPack("world/c_" + cx + "_" + cz + ".bin");
    const chunk = { cx, cz, x: (cx + .5) * index.size, z: (cz + .5) * index.size, data, distance: 0 };
    for (const prepare of game.chunks.onAdd) prepare(chunk);
    world.add(chunk);
    game.chunks.list.set(cx + "," + cz, chunk);
  }
  globalThis.fetch = fetchAgain;
  world.limits = limits;
  log("tiles " + wanted.length);

  let current = "";
  function skins(name) {
    if (name === current) return;
    current = name;
    for (const layer of new Set([...sharp, ...light])) layer(false);
    if (name === "sharp") for (const layer of sharp) layer(true);
    if (name === "light") for (const layer of light) layer(true);
  }
  if (models) skins("sharp");
  return { ...recovery, world, game, graph, limits, index, heroes, sites, entries, config, boxes, skins, inside, LIFT };
}
