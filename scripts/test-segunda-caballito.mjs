// node scripts/test-segunda-caballito.mjs
// The loaded plaza has a low platform which isn't in the permanent wall rings.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { transformSync } from "rolldown/utils";
import * as THREE from "three";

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
const { landmarks } = await import("../src/v2/landmarks/reforma_corridor.ts");
hooks.deregister();

const id = "torre_caballito", world = new World();
const { heroes } = JSON.parse(read("landmarks/landmarks.json"));
const anchor = heroes.find(h => h.id === id);
const { world_pivot: pivot, rotation_rad } =
  JSON.parse(gunzipSync(read("world/landmark_manifest.json.gz"))).landmarks.find(h => h.id === id);
const contours = new Map(JSON.parse(gunzipSync(read("landmarks/v2-walls.bin")))).get(id);
for (const polygon of contours) for (const ring of polygon) {
  for (let i = 0, x = 0, z = 0; i < ring.length; i += 2) {
    ring[i] = (x += ring[i]) / 1000;
    ring[i+1] = (z += ring[i+1]) / 1000;
  }
}
const original = globalThis.fetch;
try {
  globalThis.fetch = async path => new Response(read(path));
  await world.load(heroes);
  world.addLandmarkWalls(contours, anchor);
  for (const cz of [-3, -2]) world.add(await readTile({ cx: 3, cz, size: 512 }));
} finally { globalThis.fetch = original; }
const { group } = landmarks.find(l => l.id === id).build(THREE);
group.position.copy(pivot);
group.rotation.y = rotation_rad;
const detail = world.addLandmarkSurfaces(group, "reforma_corridor", contours, anchor);

function clear(p, radius) {
  const where = p.x.toFixed(2) + ", " + p.z.toFixed(2);
  assert.ok(world.onRoad(p.x,p.z), where);
  assert.equal(world.floor(p.x,p.z,0), 0, "raised asphalt at " + where);
  assert.ok(!world.resolve(p,radius,0,.45), "blocked lane at " + where);
}

// Centreline of the Reforma Norte frontage road from the street graph.
const x = 2040.738, z = -1058.642, dx = 1979.765-x, dz = -1016.705-z;
const length = Math.hypot(dx,dz);
function frontage(s, lane) {
  return { x: x+(dx*s-dz*lane)/length, z: z+(dz*s+dx*lane)/length };
}

for (const loaded of [false, true]) test((loaded ? "Mounted" : "Distant") + " Caballito clears both carriageways", () => {
  detail(loaded);
  // Sweep each Vocho disc centre along the shared Tacuba / Belisario turn.
  // Include the passing line where the car struck the plaza at 1,888 m.
  const road = course(false), pose = {};
  for (const lane of [-1.5, 0, 1.15, 2.25, 4.8]) for (let s = 1860; s <= 1930; s += .25) {
    road.at(s,lane,pose);
    for (const d of [1.225, 1.225/3, -1.225/3, -1.225]) {
      clear({ x: pose.x + d*Math.sin(pose.heading), z: pose.z + d*Math.cos(pose.heading) }, .8);
    }
  }
  for (let s = 0; s <= length; s += .25) for (const lane of [0,2.4]) {
    clear(frontage(s,lane), 1.05);
  }
});

test("The raised plaza still supports the horse and leaves a walkable pavement", () => {
  detail(true);
  assert.ok(world.floor(pivot.x-3,pivot.z+36.5,.15,true) > 1);
  for (let s = 42; s <= 73; s += .5) {
    const walk = frontage(s,4.5), plaza = frontage(s,5.8);
    assert.equal(world.floor(walk.x,walk.z,.15,true), .15);
    assert.ok(!world.resolve(walk,.32,.15));
    assert.ok(Math.abs(world.floor(plaza.x,plaza.z,.15,true) - (pivot.y+.52)) < .001);
  }
});
