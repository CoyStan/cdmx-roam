// Run with node scripts/test-v32-08-shops.mjs. No browser or world rebake.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

const root = new URL("../", import.meta.url);
const vite = await createServer({
  root: root.pathname, configFile: false, cacheDir: ".cache/test-v32-08-shops",
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, logLevel: "error",
});

try {
  const { shopModels, shopEdge, fronts, registerShops, late, early } = await vite.ssrLoadModule("/src/v2/scenes/shops.ts");
  const { ROOM, LAMP } = await vite.ssrLoadModule("/src/v2/scenes/batch.ts");
  const { meshDetail } = await vite.ssrLoadModule("/src/world/facade-detail.ts");
  const { Styles } = await vite.ssrLoadModule("/src/world/facade-style.ts");
  const styles = new Styles(JSON.parse(readFileSync(new URL("public/facades/facades.json", root))).layers);

  // A long corner with a party wall and a courtyard. Exercise the caller,
  // including the fallback before the street batch has registered the tile.
  for (const zone of [0, 1, 2, 3, 4, 5]) {
    const d = {
      bn: [4], bh: [131], bs: [12345], bz: [zone], bf: [4],
      bv: [0, 0, 2700, 0, 2700, 2700, 0, 2700], be: [2, 2, 1, 3], bb: [0, 0, 0, 0],
    };
    const rebuild = (tier) => {
      meshDetail(d, [0], new Uint32Array([0]), styles, tier, () => {}).dispose();
      return fronts.get(d);
    };
    assert.equal(rebuild("low"), undefined);
    registerShops({ x: 0, z: 0, data: d });
    const map = rebuild("medium");
    if (zone > 3) {
      assert.equal(map, undefined);
      continue;
    }
    const snapshot = structuredClone(map);
    assert.deepEqual([...map.keys()], [0, 1]);
    const ids = (edge) => map.get(edge).map((q) => q.id);
    assert.notDeepEqual(ids(0), ids(1), "a corner must not replay its first wall");
    for (const row of map.values()) {
      assert.equal(row.length, zone === 3 ? 9 : 10);
      for (const [i, q] of row.entries()) {
        assert.equal(q.zone, zone);
        assert.ok(!row.slice(Math.max(0, i - 3), i).some((old) => old.id === q.id));
      }
    }
    assert.deepEqual(rebuild("low"), snapshot);
    assert.deepEqual(rebuild("high"), snapshot);
  }

  const wall = { x: 1, z: 2, rx: 1, rz: 0, fx: 0, fz: 1 };
  const d = { bs: [38185], bz: [1], bf: [0], bb: [0, 0, 3] };
  registerShops({ x: 1280, z: 768, data: d });
  assert.equal(shopEdge(d, 0, 1, 3.3, 4, wall), false);
  assert.equal(shopEdge(d, 0, 1, 17, 2.9, wall), false);
  assert.equal(shopEdge(d, 0, 2, 17, 4, wall), false);
  shopEdge(d, 0, 0, 17.9, 3.93, wall);
  assert.deepEqual(fronts.get(d).get(0).map((q) => [q.id, q.alt]), [[0, 0], [7, 1], [4, 1]]);

  const models = new Map(), second = new Map();
  shopModels(models);
  shopModels(second);
  let vertices = 0, triangles = 0, largestBay = 0;
  const ids = Array.from({ length: 12 }, (_, id) => id);
  assert.deepEqual(ids.filter(late), [2, 4, 6, 7, 11]);
  assert.deepEqual(ids.filter(early), [0, 8, 9]);
  for (const [name, model] of models) {
    const a = model.geometry(), b = second.get(name).geometry();
    assert.deepEqual(a.index.array, b.index.array);
    for (const [key, attr] of Object.entries(a.attributes)) {
      assert.deepEqual(attr.array, b.attributes[key].array);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(a.attributes.uv.array.every((x) => x >= 0 && x <= 1), name);
    assert.ok(a.index.array.every((x) => x < a.attributes.position.count), name);
    vertices += a.attributes.position.count;
    triangles += a.index.count / 3;
    a.dispose();
    b.dispose();
  }
  for (const id of ids) for (const alt of [0, 1]) {
    const name = "shop" + id + "." + alt, p = models.get(name), awning = models.get("awning" + id);
    const count = (piece) => piece ? piece.idx.length / 3 : 0;
    largestBay = Math.max(largestBay, count(p) + count(awning) + count(models.get("threshold"))
      + count(id === 0 && models.get("masa")) + count(early(id) && models.get("shutter")));
    assert.equal(!!awning, [0, 1, 4, 6, 7, 9].includes(id));
    assert.equal(p.tone.some((v, i) => i % 4 === 3 && v === LAMP), late(id), name);
    for (const piece of [p, awning].filter(Boolean)) {
      for (let i = 0; i < piece.pos.length; i += 3) {
        const x = piece.pos[i], y = piece.pos[i + 1], z = piece.pos[i + 2];
        assert.ok(Math.abs(x) <= 2.501 && y <= 3.601, name);
        const minScale = piece === p ? (2.95 - 0.15) / 3.6 : 0.94;
        if (z > 0.55) assert.ok(y * minScale >= 2.1 && z <= 1.34, name + " sidewalk clearance");
        if (!late(id) && piece.tone[i / 3 * 4 + 3] === ROOM)
          assert.ok(z < 0.18 && y >= 0.139 && y <= 2.599, name + " lit stock must close behind the shutter");
      }
    }
  }
  // Original shop library. The parent street batch allocates these buffers once.
  assert.equal(models.size, 35);
  assert.ok(vertices <= 21500 && triangles <= 12355 && largestBay <= 1892);
  console.log("PASS test-v32-08-shops", { models: models.size, vertices, triangles, bytes: vertices * 28 + triangles * 12, largestBay });
} finally {
  await vite.close();
}
