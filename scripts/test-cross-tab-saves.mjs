// Verifies that saving progress in one tab merges with existing localStorage data
// instead of clobbering progress saved concurrently in another tab.
import assert from "node:assert/strict";
import * as THREE from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);

const store = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    get length() { return store.size; },
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(String(k), String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  },
});
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
globalThis.devicePixelRatio = 1;
globalThis.screen = { width: 1280, height: 720 };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

try {
  // 1. Landmark Passport cross-tab stamp merge
  store.clear();
  const { createLandmarkPassport } = await vite.ssrLoadModule("/src/v2/gameplay/cdmx_landmark_passport.ts");
  const lms = [
    { id: "lm_a", name: "Landmark A", x: 100, z: 100 },
    { id: "lm_b", name: "Landmark B", x: 1000, z: 1000 },
  ];
  const p1 = createLandmarkPassport({ landmarks: lms });
  const p2 = createLandmarkPassport({ landmarks: lms });
  p1.update(0.05, { x: 100, z: 100 });
  p2.update(0.05, { x: 1000, z: 1000 });
  const stamps = JSON.parse(store.get("cdmx_roam_passport_v2") ?? "[]");
  p1.dispose(); p2.dispose();
  assert.ok(stamps.includes("lm_a") && stamps.includes("lm_b"), `passport clobbered Tab 1 stamp: ${JSON.stringify(stamps)}`);

  // 2. Roam Activities cross-tab mirador merge
  store.clear();
  const { createRoamActivities, MIRADORES } = await vite.ssrLoadModule("/src/v2/gameplay/roam_activities.ts");
  const makeFrame = (x, z) => ({
    mode: "walk", paused: false, photo: true, lang: "es", speed: 0, vehicle: null,
    focus: new THREE.Vector3(x, 0, z), heading: 0,
    input: { handbrake: false },
    on() {},
  });
  const a1 = createRoamActivities(new THREE.Scene(), THREE);
  const a2 = createRoamActivities(new THREE.Scene(), THREE);
  a1.setPhotos(true); a2.setPhotos(true);
  a1.update(0.05, makeFrame(MIRADORES[0].x, MIRADORES[0].z));
  a2.update(0.05, makeFrame(MIRADORES[1].x, MIRADORES[1].z));
  const actSaved = JSON.parse(store.get("cdmx-roam-activities-v2") ?? "{}");
  a1.dispose(); a2.dispose();
  assert.ok(
    actSaved.found?.includes(MIRADORES[0].id) && actSaved.found?.includes(MIRADORES[1].id),
    `activities clobbered Tab 1 mirador: ${JSON.stringify(actSaved.found)}`,
  );

  // 3. Missions cross-tab save merge (simulate Tab 1 already completed "reforma" while Tab 2 loaded earlier)
  store.clear();
  // Verify merge logic via createMissions: Tab 2 boots empty, then Tab 1 writes "reforma" + records, then Tab 2 saves "centro"
  const { mergeMissionSave } = await vite.ssrLoadModule("/src/v2/missions/index.ts");
  assert.equal(typeof mergeMissionSave, "function", "expected mergeMissionSave helper in missions/index.ts");
  store.set("cdmx-stories-v1", JSON.stringify({ seen: true, done: ["reforma"], records: { bestTip: 80, bestTime: 185 } }));
  const merged = mergeMissionSave(new Set(["centro"]), { bestTip: 60, bestTime: 210 }, undefined);
  assert.ok(merged.done.includes("reforma") && merged.done.includes("centro"), `missions clobbered Tab 1 done: ${JSON.stringify(merged.done)}`);
  assert.equal(merged.records.bestTip, 80, "missions should keep higher bestTip across tabs");
  assert.equal(merged.records.bestTime, 185, "missions should keep faster bestTime across tabs");

  console.log("PASS test-cross-tab-saves");
} finally {
  await vite.close();
}
