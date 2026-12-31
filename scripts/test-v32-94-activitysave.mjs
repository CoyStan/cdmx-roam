// Two independent module instances share only the device's Storage. Deliver
// the other tab's entire win after this tab's read, before its first write.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const vite = await createServer({
  root, configFile: false, logLevel: "error", cacheDir: ".cache/vite-94-activitysave",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});

const disk = new Map();
let interrupt;
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem(key) { return disk.get(key) ?? null; },
  setItem(key, value) {
    const pending = interrupt;
    interrupt = undefined;
    pending?.();
    disk.set(key, String(value));
  },
} });

let id = 0;
async function tab(file) {
  const mod = await vite.ssrLoadModule("/src/v2/" + file + ".ts?tab=" + ++id);
  return { read: mod.best ?? mod.record, write: mod.save ?? mod.record };
}

try {
  const results = {};
  for (const [file, low, high] of [
    ["pan/route", 875, 1075], ["bici/score", 525, 750], ["mosaic/route", 350, 450],
  ]) {
    disk.clear();
    const a = await tab(file), b = await tab(file);
    assert.equal(a.read(), 0);
    assert.equal(b.read(), 0);
    interrupt = () => b.write(high);
    a.write(low);
    assert.equal(interrupt, undefined, "Both winning runs must reach storage");
    results[file] = (await tab(file)).read();
  }

  // Time only contributes pairs of points. A perfect round earns 875
  // before time. Missing even one first try caps that subtotal at 750.
  disk.clear();
  disk.set("cdmx-pan-v1", "1354");
  const delivery = await tab("pan/route");
  results.corrupt = delivery.read();
  delivery.write(1075);
  results.recovered = (await tab("pan/route")).read();

  assert.deepEqual(results, {
    "pan/route": 1075, "bici/score": 750, "mosaic/route": 450, corrupt: 0, recovered: 1075,
  });
  console.log("PASS simultaneous wins and recovery from an impossible Pan record");
} finally {
  await vite.close();
}
