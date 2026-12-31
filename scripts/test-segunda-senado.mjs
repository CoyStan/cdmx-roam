// node scripts/test-segunda-senado.mjs
// Reproduce the mobile skyline switch while another car is still on Reforma.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { transformSync } from "rolldown/utils";
import { Scene } from "three";

const src = new URL("../src/", import.meta.url);
const read = name => readFileSync(new URL("../public/" + name, import.meta.url));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) id += ".ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { World } = await import("../src/world/collide.ts");
const { readTile } = await import("../src/world/terrain.ts");
const { course } = await import("../src/v2/missions/course.ts");
const { createLandmarks, loader } = await import("../src/world/landmarks.ts");
hooks.deregister();

test("The distant Senado and Caballito keep Reforma open and their permanent walls solid", async () => {
  const sites = ["senado_republica", "torre_caballito"];
  const { heroes } = JSON.parse(read("landmarks/landmarks.json"));
  const anchors = sites.map(id => heroes.find(h => h.id === id));
  const walls = new Map(JSON.parse(gunzipSync(read("landmarks/v2-walls.bin"))));
  const world = new World(), scene = new Scene();
  const game = {
    focus: { x: 1400, z: -720 }, scene, collider: world, on() {},
    quality: { tier: "medium", mobile: true, chunkRadius: 750, maxLandmarks: 64 },
    renderer: { info: { render: { calls: 50 } } },
  };
  const packs = { entries: new Map(), active: new Set(sites), selectedDetails: new Set(), select: n => n };
  const originalFetch = globalThis.fetch, originalLoad = loader.loadAsync;
  let skyline;
  try {
    globalThis.fetch = async path => new Response(read(path));
    loader.loadAsync = path => {
      const bytes = read(path);
      return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength), "");
    };
    await world.load(anchors);
    for (const [cx,cz] of [[2,-2],[3,-2],[3,-3]]) world.add(await readTile({ cx, cz, size: 512 }));
    for (const h of anchors) {
      const contours = walls.get(h.id);
      for (const polygon of contours) for (const ring of polygon) {
        for (let i = 0, x = 0, z = 0; i < ring.length; i += 2) {
          ring[i] = (x += ring[i])/1000;
          ring[i+1] = (z += ring[i+1])/1000;
        }
      }
      world.addLandmarkWalls(contours,h);
      packs.entries.set(h.id,{ contours });
    }
    skyline = await createLandmarks(game,anchors,packs);
  } finally {
    globalThis.fetch = originalFetch;
    loader.loadAsync = originalLoad;
  }
  const [batch] = scene.children;
  assert.equal(batch.instanceCount,2);
  packs.active.clear();
  skyline.update(.13);
  for (const i of [0,1]) {
    assert.ok(batch.getVisibleAt(i), "the distant mesh must still draw");
    const [x,z] = walls.get(sites[i])[0][0];
    assert.ok(world.resolve({x,z},.8,0,.45), "missing permanent wall at " + sites[i]);
  }
  const road = course(true), p = {};
  for (const [lo,hi,lanes] of [[3460,3510,[-1.5,0,1.5,2.25]], [2430,2470,[2.25,3,4.5]]]) {
    for (const lane of lanes) for (let s = lo; s <= hi; s += .25) {
      road.at(s,lane,p);
      const where = "Belisario at " + s + " m, lane " + lane;
      assert.ok(world.onRoad(p.x,p.z),where);
      assert.equal(world.floor(p.x,p.z,0),0,where);
      assert.ok(!world.resolve(p,.8,0,.45),where);
    }
  }
  batch.dispose();
  batch.material.dispose();
});
