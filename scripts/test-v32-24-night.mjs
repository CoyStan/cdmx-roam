// Run with node scripts/test-v32-24-night.mjs. Read the shipped atlas, no HTTP.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { ShaderLib } from "three";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, cacheDir: ".cache/v32-24-night",
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true }, logLevel: "error",
});
try {
  const { Styles, hash } = await vite.ssrLoadModule("/src/world/facade-style.ts");
  const { wallMaterial } = await vite.ssrLoadModule("/src/world/facade-material.ts");
  const atlas = JSON.parse(await readFile("public/facades/facades.json", "utf8"));
  const { layers, stack } = atlas, styles = new Styles(layers);
  const colours = Array.from({ length: 6 }, () => new Set());
  const finishes = new Set();
  // Hold building and corridor constant so the differences come from zone.
  for (let bs = 0; bs < 256; bs++) {
    for (let bz = 0; bz < colours.length; bz++) {
      const data = { bs: [bs], bz: [bz], bh: [420], bf: [1] };
      const s = styles.of(data, 0), id = layers[s.up].id;
      assert.deepEqual(styles.of(data, 0), s);
      assert.equal(s.shop, hash(bs, 2) < [.72, .42, .46, .42, .3, .3][bz]);
      assert.equal(s.roofKind, hash(bs, 10) < .6 ? 2 : 3);
      assert.equal(s.low, s.up);
      if (id === "tower_ribbon") continue;
      assert(["tower_teal", "tower_dark", "tower_fins"].includes(id));
      colours[bz].add(s.tint.join(","));
      finishes.add(id + "/" + s.tint.join(","));
    }
  }
  assert(colours.every(c => c.size >= 4));
  assert.equal(new Set(colours.map(c => [...c].sort().join("/"))).size, colours.length);
  const portal = styles.of({ bs: [53922], bz: [0], bh: [289], bf: [1] }, 0);
  assert.equal(layers[portal.up].id, "centro_cantera");

  const i = layers.findIndex(l => l.id === "tower_resid"), layer = layers[i];
  for (const tier of ["low", "medium", "high"]) {
    const m = wallMaterial(atlas, { tier });
    const s = { ...ShaderLib.standard, uniforms: {} };
    m.onBeforeCompile(s);
    const { uL1, uCut } = s.uniforms;
    assert.equal(uL1.value[i].z, 2);
    for (const [j, l] of layers.entries()) {
      if (l.tower && j !== i) assert.equal(uL1.value[j].w, l.id === "tower_dark" ? 6 : 8);
      if (!l.tower) assert.deepEqual(uCut.value[j].toArray().slice(0, l.cut.length), l.cut);
    }
    // Each residential opening must have its own cell, never an artificial
    // divider through its glass. Check the light channel on both baked floors.
    const size = tier === "high" ? 1024 : 512, h = size * atlas.height / atlas.width;
    const pixels = await sharp(`public/facades/m${Math.floor(i / stack)}_${size}.webp`).extractChannel(1).raw().toBuffer();
    const edges = [0, ...uCut.value[i].toArray().filter(x => x < 1), 1];
    assert.equal(edges.length, 5);
    for (let floor = 0; floor < layer.k; floor++) {
      const y = Math.floor((i % stack + 1 - (layer.g + floor * layer.f + 1.8) / layer.th) * h);
      const mask = u => pixels[y * size + Math.floor(u * size)];
      for (const u of edges.slice(1, -1)) assert(mask(u) < 100, `cut over glass at ${u}, ${size}px`);
      for (const u of [.1, .25, .38, .46, .54, .62, .75, .9]) {
        assert(Math.abs(mask(u) - 128) < 15, `missing glass at ${u}, ${size}px`);
      }
    }
    m.dispose();
  }
  console.log("PASS curtain wall finishes", finishes.size, "colours by zone", colours.map(c => c.size), "and apartment frames at both atlas sizes");
} finally {
  await vite.close();
}
