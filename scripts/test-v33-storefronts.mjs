// Run from the game directory with node scripts/test-v33-storefronts.mjs.
import assert from "node:assert/strict";
import { createServer } from "vite";

globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, define: { __ASSET_HASHES__: "{}" },
});
try {
  const { recesses } = await vite.ssrLoadModule("/src/v2/scenes/recesses.ts");
  const { scans } = await vite.ssrLoadModule("/src/core/orizaba.ts");
  const shop = recesses();
  const map = scans.uOpenings.value.image;
  assert.equal(map.data.byteLength, 1024 * 1024);
  function height(x, z) {
    const origin = scans.uShopCenter.value;
    const ix = Math.floor((x - origin.x) * 12.8 + 512);
    const iz = Math.floor((z - origin.y) * 12.8 + 512);
    assert(ix >= 0 && ix < 1024 && iz >= 0 && iz < 1024);
    return map.data[iz*1024 + ix] * 8 / 255;
  }
  for (const [x,z] of [[907.031,1327.183],[-54,27],[3626,-560],[548,8604],[-2061,10405]]) {
    for (let j=0; j<12; j++) {
      const a = j*Math.PI/6, s = Math.sin(a), c = Math.cos(a);
      const bx = x + 32.9*s, bz = z + 32.9*c;
      shop.begin(x,z);
      assert.equal(shop.glass.count, 0);
      assert.equal(height(bx,bz), 0);
      shop.bay(bx,bz,a,1,1,1,false);
      assert.equal(shop.glass.count, 2);
      for (let i=-22; i<=22; i++) {
        const u = bx + i*.1*c, v = bz - i*.1*s;
        // Never cut through the neighbouring doorway or the upper storey.
        assert(height(u,v) >= 2.78 && height(u,v) < 2.82);
        assert.equal(height(u+.3*s,v+.3*c), 0);
      }
      assert.equal(height(bx+2.65*c,bz-2.65*s), 0);
      shop.bay(bx,bz,a,1,.9,-1,true);
      assert.equal(shop.glass.count, 3);
      assert(height(bx,bz) >= 2.78);
    }
  }
  shop.begin();
  assert(map.data.every(v=>v===0));
  assert.equal(shop.glass.count,0);
  const blank = scans.uOpenings.value.version;
  assert(blank > 0);
  for (let i=0; i<125; i++) shop.begin(i*7, 30);
  assert.equal(scans.uOpenings.value.version,blank, "a ride should reuse the empty opening mask");
  shop.bay(870,30,0,1,1,1,true);
  assert(scans.uOpenings.value.version > blank);
  assert(height(870,30) > 2);
  shop.begin();
  assert(map.data.every(v=>v===0));
  console.log("Storefront alignment, corners, height and reset passed at 60 poses");
} finally { await vite.close(); }
