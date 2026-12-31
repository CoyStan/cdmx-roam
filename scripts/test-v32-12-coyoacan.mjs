// Exercise the same rotated meshes and contact surfaces as the two mobile plazas.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as THREE from "three";
import { createServer } from "vite";

const { landmarks: mounts } = JSON.parse(gunzipSync(readFileSync("public/world/landmark_manifest.json.gz")));
const vite = await createServer({
  configFile: false, cacheDir: ".cache/test-v32-12-coyoacan", logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
try {
  const { landmarks } = await vite.ssrLoadModule("/src/v2/landmarks/coyoacan.ts");
  const { World } = await vite.ssrLoadModule("/src/world/collide.ts");
  for (const id of ["parroquia_coyoacan", "fuente_coyotes"]) {
    const mount = mounts.find(m => m.id === id);
    const { group } = landmarks.find(s => s.id === mount.spec_id).build(THREE);
    assert.equal(group.children.length, 1);
    const [mesh] = group.children;
    assert.ok(mesh.isMesh && mesh.castShadow && !Array.isArray(mesh.material) && !mesh.material.transparent);
    const geo = mesh.geometry;
    geo.computeBoundingBox();
    const bounds = [...geo.boundingBox.min.toArray(), ...geo.boundingBox.max.toArray()].map(v => +v.toFixed(3));
    const triangles = geo.index.count / 3;
    console.log(id, { bounds, triangles, vertices: geo.attributes.position.count });
    const hidalgo = id === "parroquia_coyoacan";
    assert.deepEqual(bounds, hidalgo ? [-20, 0, -32.3, 20, 36.5, 25] : [-16.5, 0, -14.5, 16.5, 7.775, 14.5]);
    assert.ok(triangles <= (hidalgo ? 11638 : 11008));
    // The tile course must wrap exactly once. A truncated U byte or a missing
    // endpoint shows up as a stretched flower on the final polygon.
    const tone = geo.attributes.tone.array;
    const [sides, repeat] = hidalgo ? [8, 6] : [48, 3];
    const strip = [];
    for (let i = 0; i < tone.length; i += 4)
      if (tone[i + 3] === 15) strip.push([tone[i], tone[i + 1]]);
    assert.deepEqual(strip, Array.from({ length: sides + 1 }, (_, i) => [[i * repeat, 0], [i * repeat, 255]]).flat());

    const pivot = mount.world_pivot, world = new World();
    group.position.set(pivot.x, pivot.y, pivot.z);
    group.rotation.y = mount.rotation_rad;
    world.addLandmarkSurfaces(group, "coyoacan", []);
    const paving = pivot.y + mount.walkable_surface_hint.dominant_low_plane_m;
    function step(x, z, last = paving) {
      const p = group.localToWorld(new THREE.Vector3(x, 0, z));
      const y = world.floor(p.x, p.z, last);
      assert.equal(world.resolve(p, .32, last), false, `${id} obstructed at ${x}, ${z}`);
      assert.ok(Math.abs(y - last) < .36, `${id} step at ${x}, ${z}`);
      return y;
    }
    if (hidalgo) {
      for (let z = 2; z < 24; z += .25) assert.ok(Math.abs(step(0, z) - paving) < 1e-5);
      for (const side of [-1, 1]) {
        let y = paving;
        for (let i = 72; i >= 0; i--) y = step(-10.4, 16.7 + side * i / 10, y);
        assert.ok(Math.abs(y - paving - 1.7) < 1e-5);
      }
    } else {
      for (const x of [-5.8, 0, 5.8])
        for (let z = -13.5; z < -8; z += .25) assert.ok(Math.abs(step(x, z) - paving) < 1e-5);
      for (let i = 0; i < 72; i++) {
        const a = i * Math.PI / 36;
        assert.ok(Math.abs(step(8.4 * Math.cos(a), 8.4 * Math.sin(a)) - paving) < 1e-5);
      }
    }
  }
} finally {
  await vite.close();
}
console.log("PASS Coyoacán gateway, kiosk stairs, Centenario arches and basin path");
