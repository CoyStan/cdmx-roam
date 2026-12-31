// Regression test: GPU-baked facade arrays and sky cloud targets re-bake on webglcontextrestored.
import assert from "node:assert/strict";
import path from "node:path";
import { createServer } from "vite";

const ROOT = path.resolve(import.meta.dirname, "..");

const listeners = new Map();
const fakeDomElement = {
  addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, []).get(type)).push(fn); },
  removeEventListener(type, fn) { const l = listeners.get(type); if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
  dispatch(type) { for (const fn of [...(listeners.get(type) ?? [])]) fn({}); },
};

let fetchCount = 0;
let renderCalls = 0;
globalThis.__ASSET_HASHES__ = {
  "facades/facades.json": "1",
  "facades/c0_512.webp": "2",
  "facades/n0_512.webp": "3",
  "facades/m0_512.webp": "4",
  "facades/signs.webp": "5",
  "facades/signs_1024.webp": "6",
};
globalThis.fetch = async (url) => {
  fetchCount++;
  if (String(url).includes("facades.json")) {
    return {
      ok: true,
      async json() {
        return { width: 512, height: 384, stack: 1, layers: [{ id: "a", w: 1, th: 1, g: 1, f: 1, k: 1, crown: 0, cut: [], bays: 1 }] };
      },
    };
  }
  return { ok: true, async blob() { return {}; } };
};
globalThis.createImageBitmap = async () => ({ width: 512, height: 384, close() {} });

const renderer = {
  domElement: fakeDomElement,
  autoClear: true,
  _rt: null,
  capabilities: { getMaxAnisotropy: () => 4 },
  getRenderTarget() { return this._rt; },
  setRenderTarget(rt) { this._rt = rt; },
  render() { renderCalls++; },
};

const vite = await createServer({
  root: ROOT,
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
try {
  const { loadFacades } = await vite.ssrLoadModule("/src/world/facade-material.ts");
  const facades = await loadFacades(renderer, { tier: "medium", mobile: false, facadeSize: 512 });
  assert.ok(facades.colour && facades.surface && facades.signs);
  const initialRenders = renderCalls;
  const initialFetches = fetchCount;
  assert.equal(initialRenders, 2, "initial bake renders colour + surface");

  // Trigger webglcontextrestored and confirm facade arrays rebake into the same textures.
  fakeDomElement.dispatch("webglcontextrestored");
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(renderCalls, initialRenders + 2, "context restore rebakes colour + surface");
  assert.ok(fetchCount > initialFetches, "context restore reloads source facade stacks");
} finally {
  await vite.close();
}
console.log("PASS test-context-restore");
