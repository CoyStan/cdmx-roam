import { createServer } from "vite";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "meshoptimizer";
import fs from "node:fs";
import assert from "node:assert/strict";
const arrival = JSON.parse(fs.readFileSync("src/core/viewpoints.json")).castillo_chapultepec;
let v = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
let { World, LIFT } = await v.ssrLoadModule("/src/world/collide.ts"),
  { readPack } = await v.ssrLoadModule("/src/core/pack.ts");
await v.close();
globalThis.fetch = async (p) => new Response(fs.readFileSync("public/" + p.split("?")[0].replace(/^\/cdmx-roam\//, "")));
for (let ext of ["", ".lod1"]) {
  let b = fs.readFileSync("public/landmarks/castillo_chapultepec" + ext + ".glb");
  let group = (
    await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "")
  ).scene;
  group.position.set(-1513.71, LIFT, 723.71);
  let world = new World();
  let { arrays: data } = await readPack("world/c_-3_1.bin");
  world.add({ cx: -3, cz: 1, x: -1280, z: 768, data });
  world.addLandmarkSurfaces(group, "", [], { hill: true });
  const { x, z } = arrival;
  const floor = world.floor(x, z, 0.15);
  assert.ok(floor > 42 && floor < 43.2);
  assert.equal(world.resolve({ x, z }, 0.45, floor), false);
  const pts = [
    [-1331.71, 727.71],
    [-1337.893, 732.405],
    [-1343.585, 737.616],
    [-1348.573, 743.564],
    [-1353.33, 749.736],
    [-1358.431, 755.507],
    [-1364.386, 760.314],
    [-1371.175, 764.073],
    [-1378.519, 766.935],
    [-1386.138, 769.056],
    [-1393.816, 770.621],
    [-1401.484, 771.895],
    [-1409.098, 773.15],
    [-1416.611, 774.662],
    [-1423.98, 776.695],
    [-1431.24, 779.203],
    [-1438.519, 781.787],
    [-1445.947, 784.027],
    [-1453.657, 785.504],
    [-1461.707, 785.787],
    [-1469.497, 784.348],
    [-1476.085, 780.609],
    [-1480.949, 774.577],
    [-1484.438, 767.45],
    [-1487.11, 760.21],
  ];
  // Integrate short ground steps up three lanes, and down the same lanes.
  // The two meshes are switched asynchronously as draw budgets change.
  for (const lane of [-2, 0, 2])
    for (const dir of [1, -1]) {
      const path = dir === 1 ? pts : pts.slice().reverse();
      const route = path.map(([x, z], i) => {
        const a = path[Math.max(0, i - 1)],
          b = path[Math.min(i + 1, path.length - 1)];
        const dx = b[0] - a[0],
          dz = b[1] - a[1],
          k = lane / Math.hypot(dx, dz);
        return [x - dz * k, z + dx * k];
      });
      let last = world.floor(route[0][0], route[0][1], 0.15);
      for (let i = 0; i < route.length - 1; i++) {
        const [x, z] = route[i],
          dx = route[i + 1][0] - x,
          dz = route[i + 1][1] - z;
        for (let j = 0; j < 80; j++) {
          const p = { x: x + (dx * j) / 80, z: z + (dz * j) / 80 };
          const y = world.floor(p.x, p.z, last);
          assert.equal(world.resolve(p, 0.32, last), false, JSON.stringify({ ext, lane, dir, i, j, p }));
          assert.ok(Math.abs(y - last) < 0.2, JSON.stringify({ ext, lane, dir, i, j, y, last }));
          last = y;
        }
      }
      assert.ok(Math.abs(last - (dir === 1 ? 43 + LIFT : 0.15)) < 0.2);
    }
  console.log("PASS castle arrival, ascent and descent", ext || "detail");
}
