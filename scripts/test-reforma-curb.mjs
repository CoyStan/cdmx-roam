// Run with node scripts/test-reforma-curb.mjs. The streamed models replace
// the permanent contours, so load both road tiles and both near meshes here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { transformSync } from "rolldown/utils";
import * as THREE from "three";

const src = new URL("../src/", import.meta.url);
const load = path => import(new URL(path + ".ts", src));
const read = path => readFileSync(new URL("../public/" + path, import.meta.url));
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
    return { format:"module", shortCircuit:true, source };
  },
});

async function buildStreet() {
  const { World } = await load("world/collide"), { readTile } = await load("world/terrain");
  const world = new World(), { heroes } = JSON.parse(read("landmarks/landmarks.json"));
  const { landmarks } = JSON.parse(gunzipSync(read("world/landmark_manifest.json.gz")));
  const walls = new Map(JSON.parse(gunzipSync(read("landmarks/v2-walls.bin"))));
  await world.load(heroes);
  async function mount(id, pack) {
    const { world_pivot:{x,y,z}, rotation_rad } = landmarks.find(site => site.id === id);
    world.add(await readTile({ cx:Math.floor(x/512), cz:Math.floor(z/512), size:512 }));
    const anchor = heroes.find(h => h.id === id), contours = walls.get(id);
    for (const polygon of contours) for (const ring of polygon) {
      let u = 0, v = 0;
      for (let i = 0; i < ring.length; i += 2) {
        ring[i] = (u += ring[i]) / 1000;
        ring[i+1] = (v += ring[i+1]) / 1000;
      }
    }
    world.addLandmarkWalls(contours, anchor);
    const specs = await load("v2/landmarks/" + pack);
    const model = specs.default.find(s => s.replaces === id).build(THREE), group = model.group ?? model;
    group.position.set(x,y,z);
    group.rotation.y = rotation_rad;
    const detail = world.addLandmarkSurfaces(group, pack, contours, anchor);
    return { detail, at:(u,v) => group.localToWorld(new THREE.Vector3(u,0,v)) };
  }
  return { world,
    senate:await mount("senado_republica", "reforma_artdeco_towers"),
    tower:await mount("torre_reforma_180", "reforma_angel_skyline"),
  };
}

const originalFetch = globalThis.fetch;
globalThis.fetch = async path => new Response(read(path));
const { world, senate, tower } = await buildStreet().finally(() => {
  globalThis.fetch = originalFetch;
  hooks.deregister();
});

// Each pair of pre-impact positions gives the observed heading before the
// driver's collision response. Sweep all four Taxi Rosa discs (drive/fleet)
// every 10 cm and allow another 30 cm for imperfect lane centring.
for (const [ride, site, ax, az, bx, bz, length] of [
  ["Lola, Senado", senate, 1120.040,-566.397, 1104.721,-558.608, 72],
  ["Vera, Senado", senate, 1115.900,-564.290, 1100.824,-556.632, 67],
  ["Vera, Punta Reforma", tower, 773.065,-305.278, 766.357,-289.752, 50],
]) test(ride + " — the guided taxi clears the kerb before and after streaming", () => {
  const span = Math.hypot(bx-ax, bz-az), dx = (bx-ax)/span, dz = (bz-az)/span;
  for (const loaded of [false, true]) {
    site.detail(loaded);
    for (let i = 0; i <= length*10; i++) {
      const x = ax + i*dx/10, z = az + i*dz/10, y = world.floor(x,z,0);
      const where = (loaded ? "mesh" : "contour") + " at " + x.toFixed(2) + ", " + z.toFixed(2);
      assert.ok(world.onRoad(x,z), where);
      assert.equal(y, 0, "road height changed on " + where);
      for (const offset of [1.29,.43,-.43,-1.29]) {
        const disc = { x:x+dx*offset, z:z+dz*offset };
        assert.ok(!world.resolve(disc, .91+.30, y, .45), "taxi clipped " + where);
        // Low steps can lift one side without triggering a crash.
        assert.ok(!world.resolve(disc, .91, y, .10), "wheel crossed a step on " + where);
      }
    }
  }
});

test("the eight Senado steps still reach the plaza across the full stair width", () => {
  senate.detail(true);
  for (const u of [-11.6,0,11.6]) {
    const levels = new Set();
    let y = 0;
    for (let i = 0; i <= 160; i++) {
      const p = senate.at(u, 56-i*.05);
      assert.ok(!world.resolve(p,.32,y), "walker blocked at x=" + u);
      y = world.floor(p.x,p.z,y,true);
      levels.add(Math.round(y*100));
    }
    for (let j = 1; j <= 8; j++) assert.ok(levels.has(13+j*16), "missing step " + j + " at x=" + u);
  }
});

test("the Punta plinth supports the lobby corner and the rear columns", () => {
  tower.detail(true);
  for (const [u,v] of [[23.1,8], ...[-12,-4,4,12,20].map(x => [x,-13.075])]) {
    const { x,z } = tower.at(u,v);
    assert.ok(Math.abs(world.floor(x,z,0)-.63) < .001, "unsupported at " + u + ", " + v);
  }
});
