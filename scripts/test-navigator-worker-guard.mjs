// Verifies that Navigator survives blocked Worker construction (e.g. strict CSP)
// instead of throwing during boot.
import assert from "node:assert/strict";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

try {
  const { createNavigator } = await vite.ssrLoadModule("/src/core/navigation.ts");
  const origWorker = globalThis.Worker;
  globalThis.Worker = function () {
    throw new DOMException("Worker blocked by CSP", "SecurityError");
  };
  try {
    const nav = createNavigator({
      nodes: new Float32Array([0, 0, 100, 0]),
      edges: [],
      out: [[], []],
      metrobus: [],
    });
    nav.update(0, 0, 0, 0);
    nav.setDestination({ id: "dest", name: "Dest", x: 100, z: 0 });
    assert.equal(nav.snapshot.status, "unreachable");
    nav.dispose();
  } finally {
    globalThis.Worker = origWorker;
  }
  console.log("PASS test-navigator-worker-guard");
} finally {
  await vite.close();
}
