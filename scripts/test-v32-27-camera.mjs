// Exercise the follow camera against the streamed facades in Roma and Centro.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PerspectiveCamera, Vector3 } from "three";
import { createServer } from "vite";

const tiles = [[2, 1], [6, -2]];
const assets = Object.fromEntries(tiles.map(([x, z]) => [`world/c_${x}_${z}.bin`, "test"]));
const vite = await createServer({
  configFile: false, cacheDir: ".cache/vite-test-27-camera",
  define: { __ASSET_HASHES__: JSON.stringify(assets) },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true }, logLevel: "error",
});
const { World } = await vite.ssrLoadModule("/src/world/collide.ts");
const { readTile } = await vite.ssrLoadModule("/src/world/terrain.ts");
const { createBoom, clearance } = await vite.ssrLoadModule("/src/core/camera/boom.ts");
await vite.close();

const world = new World();
globalThis.fetch = async url => {
  const [path, query] = url.split("?");
  assert.ok(Object.hasOwn(assets, path.slice(1)) && query === "v=test");
  return new Response(readFileSync("public" + path));
};
for (const [cx, cz] of tiles) world.add(await readTile({ cx, cz, size: 512 }));

const focus = new Vector3(), end = new Vector3(), camera = new PerspectiveCamera(60, 16 / 9, .25, 90000);
let sweeps = 0;
const g = { focus, camera, mode: "walk", collider: {
  sweep(...args) { sweeps++; return world.sweep(...args); },
  floor: world.floor.bind(world),
} };
const place = createBoom(g);
function frame(yaw, reset = false) {
  const drive = g.mode === "drive", height = drive ? 1.15 : 1.3;
  const side = drive ? 0 : Math.min(.546, 3.9 * camera.aspect * .19);
  const back = drive ? 6.4 * Math.cos(.21) : 3.9 * Math.cos(.03);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  end.set(focus.x - fx * back - fz * side, focus.y + (drive ? 2.9 : 1.503), focus.z - fz * back + fx * side);
  const limit = clearance(g, end, height);
  sweeps = 0;
  const reach = place(end, height, 1 / 60, reset);
  assert.ok(sweeps <= (drive ? 6 : 8));
  assert.ok(reach >= 0 && reach <= limit);
  const eye = camera.position;
  assert.equal(world.sweep(focus.x, focus.z, eye.x, eye.z, focus.y + height), 1);
  return { limit, arm: Math.hypot(eye.x - focus.x, eye.z - focus.z) };
}

// A 2.57 m passage. Walk 90 cm from the right wall, parallel to it.
// The outer warning ray starts close to that wall even with a clear lens.
const alley = Math.atan2(-7.98, -31.38);
for (const [aspect, fov] of [[390 / 844, 68], [16 / 9, 60]]) {
  camera.aspect = aspect;
  camera.fov = fov;
  for (let i = 0; i <= 60; i++) {
    focus.set(1158.397762 + Math.sin(alley) * i / 20, .15, 768.351812 + Math.cos(alley) * i / 20);
    assert.equal(world.resolve(focus.clone(), .32, focus.y), false);
    const { limit, arm } = frame(alley, i === 0);
    assert.equal(limit, 1);
    assert.ok(arm > 1.7, `clear passage pulled the camera in to ${arm} m`);
  }
}

// The same flank must still warn before a real corner enters the sightline.
function corner(x, z, yaw, gap) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let previous = 0, warned = false, blocked = false;
  for (let i = -60; i <= 60; i++) {
    focus.set(x + fx * i / 20 + fz * gap, .15, z + fz * i / 20 - fx * gap);
    const { limit, arm } = frame(yaw + .45, i === -60);
    if (limit < 1) blocked = true;
    if (!blocked && arm < 3) warned = true;
    assert.ok(previous - arm <= .151, `late corner correction of ${previous - arm} m`);
    previous = arm;
  }
  assert.ok(warned && blocked);
  return previous;
}
corner(3286.02, -569.9, Math.atan2(30.52, 4.56), .72);
const street = Math.atan2(5.8, -77);
let previous = corner(1420.52, 768.92, street, .9);

// Pull back out with damping. Travel must cut independently of that history.
for (let i = 0; i < 120; i++) {
  const { arm } = frame(street - .3);
  assert.ok(arm >= previous - 1e-6 && arm - previous <= .151);
  previous = arm;
}
assert.ok(previous > 3.9);
for (const mode of ["walk", "drive"]) {
  g.mode = mode;
  focus.set(1422.522542, .15, 730.352399);
  assert.ok(frame(street + 1, true).limit < .3);
  focus.set(1409.93, .15, 713.53);
  assert.ok(frame(0, true).arm > (mode === "drive" ? 6 : 3.9));
}
console.log("PASS camera passage, corner warning, hard limit, damped recovery and travel cuts");
