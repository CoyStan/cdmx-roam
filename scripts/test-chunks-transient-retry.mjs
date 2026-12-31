// Verifies that a transient chunk fetch failure (e.g. brief offline drop) backs off
// and retries later instead of permanently excluding the tile from CityLimits.
import assert from "node:assert/strict";
import fs from "node:fs";
import { Vector3 } from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.matchMedia = () => ({ matches: false });

const winListeners = new Map();
globalThis.window = globalThis;
globalThis.addEventListener = (type, fn) => {
  (winListeners.get(type) ?? winListeners.set(type, new Set()).get(type)).add(fn);
};
globalThis.removeEventListener = (type, fn) => { winListeners.get(type)?.delete(fn); };
globalThis.dispatchEvent = (ev) => {
  for (const fn of [...(winListeners.get(ev.type) ?? [])]) fn(ev);
  return true;
};

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

try {
  const { Chunks } = await vite.ssrLoadModule("/src/world/chunks.ts");
  const world = JSON.parse(fs.readFileSync("dist/world/world.json", "utf8"));
  const g = {
    quality: { tier: "low", mobile: false, chunkRadius: 850 },
    mode: "walk", lang: "es",
    focus: new Vector3(0, 0, 0), heading: 0,
    chunks: { list: new Map(), onAdd: [], onRemove: [] },
    collider: { floor: () => 0 },
    graph: { nodes: new Float32Array([0, 0, 50, 0]), edges: [{ id: 0, a: 0, b: 1, cls: 2, fwd: 2, back: 2, pts: new Float32Array([0, 0, 50, 0]), length: 50 }] },
    emit() {},
    on() {},
  };

  const chunks = new Chunks(g, world);
  let offline = true;
  let failedTile = "";
  chunks.tiles = {
    request(cx, cz) {
      const k = `${cx},${cz}`;
      if (offline && (!failedTile || failedTile === k)) {
        failedTile = k;
        return Promise.reject(new Error("net::ERR_INTERNET_DISCONNECTED"));
      }
      return Promise.resolve({ cx, cz, x: cx * 512 + 256, z: cz * 512 + 256, distance: 0, data: {} });
    },
  };

  // First load while offline fails one tile transiently
  await chunks.surround(100);
  assert.ok(failedTile, "expected a tile fetch to fail while offline");
  assert.equal(chunks.limits.hasTile(failedTile), true, `tile ${failedTile} must not be permanently excluded on transient network error`);
  assert.equal(g.chunks.list.has(failedTile), false);

  // Connection returns: dispatching online (or retrying surround) must load the tile!
  offline = false;
  globalThis.dispatchEvent({ type: "online" });
  await chunks.surround(100);
  assert.equal(g.chunks.list.has(failedTile), true, `tile ${failedTile} should load once connection returns`);
  console.log("PASS test-chunks-transient-retry");
} finally {
  await vite.close();
}
