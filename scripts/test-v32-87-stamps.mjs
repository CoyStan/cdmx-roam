// CPU only. Replay the baked markers in loader order against an exhaustive stamp check.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createServer } from "vite";

const key = "cdmx_roam_passport_v2", legacy = "cdmx-discoveries-v2";
const saves = new Map();
let blocked = false;
globalThis.localStorage = {
  getItem(k) { if (blocked) throw Error("blocked"); return saves.get(k) ?? null; },
  setItem(k, value) { if (blocked) throw Error("blocked"); saves.set(k, value); },
};
globalThis.matchMedia = () => ({ matches: false });
const vite = await createServer({
  configFile: false, cacheDir: ".cache/vite-4697-stamps", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});

// Drive the real observers explicitly. Record each radar redraw and its sprite
// columns (0 = new, 24 = discovered), without a browser or animation clock.
function hud() {
  const changed = new Map(), counter = {}, panel = {}, nodes = [], draws = [];
  const win = Object.assign(new EventTarget(), {
    localStorage,
    MutationObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(target) { changed.set(target, this.callback); }
      disconnect() { for (const [t, fn] of changed) if (fn === this.callback) changed.delete(t); }
    },
  });
  const context = new Proxy({
    createRadialGradient: () => ({ addColorStop() {} }),
    drawImage(_, column, y, width) {
      if (width === 256) draws.push([]);
      if (width === 24) draws.at(-1).push(column);
    },
  }, { get: (obj, prop) => obj[prop] ?? (() => {}) });
  const doc = {
    defaultView: win, documentElement: { lang: "es" },
    createDocumentFragment: () => doc.createElement("fragment"),
    createElement(tag) {
      const node = Object.assign(new EventTarget(), {
        ownerDocument: doc, tag, children: [], style: {}, dataset: {}, value: "", classList: { toggle() {} },
        append(...kids) { this.children.push(...kids); }, replaceChildren(...kids) { this.children = kids; },
        setAttribute(k, v) { this[k] = v; }, focus() {}, blur() {}, remove() {},
        getContext: () => context, closest() { return this; }, matches: () => !!panel.open,
        querySelector: () => null, querySelectorAll: sel => sel.includes(".discovered") ? [counter] : [panel],
      });
      nodes.push(node);
      return node;
    },
  };
  return {
    root: doc.createElement("div"), win, draws, find: cls => nodes.find(n => n.className === cls),
    refresh: () => changed.get(counter)(), cover(open) { panel.open = open; changed.get(panel)(); },
    press(code) { win.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { code })); },
  };
}

try {
  const { createLandmarkPassport } = await vite.ssrLoadModule("/src/v2/gameplay/cdmx_landmark_passport.ts");
  const { createMinimapRadar } = await vite.ssrLoadModule("/src/v2/gameplay/cdmx_minimap_radar.ts");
  const { hudMessages } = await vite.ssrLoadModule("/src/ui/notices.ts");
  const { requestRoute } = await vite.ssrLoadModule("/src/core/navigation.ts");
  const manifest = JSON.parse(gunzipSync(readFileSync("public/world/landmark_manifest.json.gz")));
  const views = JSON.parse(readFileSync("src/core/viewpoints.json"));
  const sites = manifest.landmarks.map(({ id, name, poi_marker, approach_point }) =>
    ({ id, name, ...poi_marker, approach_point: views[id] ?? approach_point }));
  assert.equal(sites.length, 250);
  const ui = hud(), passport = createLandmarkPassport({ root: ui.root, landmarks: sites });
  const radar = createMinimapRadar({ root: ui.root });
  radar.registerLandmarks(sites);
  const expected = new Set();
  let frames = 0, writes = 0, saved;
  function step(x, z, mode = "walk", flags) {
    const frame = { focus: { x, z }, mode, heading: 0, ...flags };
    const before = expected.size;
    if (!frame.paused && !frame.photo && mode !== "title") {
      for (const p of sites) if ((p.x - x) ** 2 + (p.z - z) ** 2 <= 75 ** 2) expected.add(p.id);
    }
    if (before !== expected.size) { saved = JSON.stringify([...expected]); writes++; }
    passport.update(.02, frame);
    assert.equal(saves.get(key), saved, "stamp order or arrival frame " + frames);
    radar.update(.02, frame);
    if (before !== expected.size) ui.refresh();
    frames++;
  }
  for (let i = 0; i < 500; i++) step(-54, 27);
  for (let i = 0; i < 3000; i++) step(-54 + i * .04, 27 - i * .02);
  for (let i = 0; i < 4000; i++) step(66 + i * .7, -33 - i * .35, "drive");
  for (const { x, z } of sites.slice(0, 8)) {
    step(x, z, "title"); step(x, z, "walk", { paused: true }); step(x, z, "drive", { photo: true });
    step(-54, 27);
  }
  // Travel requests can land on an approach rather than on the marker.
  for (const { approach_point: p } of sites) step(p.x, p.z);
  for (const p of sites) step(p.x, p.z);
  step(0, 0);
  assert.equal(passport.getStats().remaining, 0);
  assert.equal(expected.size, sites.length);
  passport.dispose(); radar.dispose();
  console.log("PASS catalogue", { frames, writes, stamps: expected.size, redraws: ui.draws.length });

  saves.clear();
  const panel = hud(), lane = hudMessages(panel.root), notice = { dataset: {} };
  lane.mount(notice, {});
  const pause = [], game = { lang: "es", mode: "walk", paused: false, emit: (_, on) => pause.push(on) };
  const book = createLandmarkPassport({ root: panel.root, game });
  const at = (x, z = 0) => book.update(0, { x, z });
  const marker = (id, x, z = 0) => ({ id, name: id, x, z });
  at(0);
  assert.equal(book.getStats().total, 0);
  book.registerLandmarks([marker("A", 1000), marker("B", 45, 60), marker("C", 900)]);
  at(-100); at(-Number.EPSILON * 75);
  assert.equal(book.getStats().discovered, 0);
  book.registerLandmarks([{ ...marker("replacement", 75), replaces: "A", name: "Nuevo" }]);
  saves.set(legacy, '["C","missing"]');
  at(-Number.EPSILON * 75);
  assert.equal(saves.has(key), false);
  at(0);
  assert.equal(saves.get(key), '["A","B","C","missing"]');
  assert.equal(notice.textContent, "Nuevo lugar · Nuevo +2");
  game.lang = "en";
  at(0);
  assert.equal(notice.textContent, "Discovered · Nuevo +2");
  lane.tick(3, "", false);
  assert.equal(notice.textContent, "");
  book.registerLandmarks([marker("missing", 0), marker("D", 4000)]);
  at(0);
  book.registerLandmarks([{ spec: { id: "new", replaces: "D", name: "Moved" }, x: 0, z: -75 }]);
  at(0);
  assert.equal(notice.textContent, "Discovered · Moved");
  assert.equal(book.getStats().discovered, 5);
  lane.tick(3, "", false);
  book.registerLandmarks([marker("E", 175)]);
  at(0);
  book.registerLandmarks([{ ...marker("same-position", 175), replaces: "E", name: "Renamed" }]);
  at(100);
  assert.equal(notice.textContent, "Discovered · Renamed");
  book.registerLandmarks([marker("far", 1e200)]);
  at(-1e200); at(NaN); at(Infinity); at(1e200);
  assert.equal(book.getStats().remaining, 0);

  // The request bridge must check arrival even with no stamp scan. Rerouting
  // near a previous destination must not cancel the replacement.
  book.registerLandmarks([marker("other", -3000)]);
  at(0);
  requestRoute(marker("first", 0), panel.win);
  requestRoute(marker("second", 30), panel.win);
  at(0);
  panel.press("KeyL");
  const label = panel.find("gps-bar").children[0];
  assert.equal(label.textContent, "Active route · second");
  at(1);
  panel.press("Escape");
  assert.deepEqual(pause, [true, false]);
  at(1);
  book.open();
  assert.equal(label.textContent, "Choose a destination");
  book.dispose();
  blocked = true;
  const privateBook = createLandmarkPassport({ landmarks: [marker("A", 0)] });
  privateBook.update(0, { x: 75, z: 0 });
  assert.equal(privateBook.getStats().discovered, 1);
  privateBook.dispose();
  blocked = false;
  console.log("PASS boundary, replacement, simultaneous reward, language, expiry, pause, GPS and blocked saves");

  saves.clear();
  const map = hud(), nav = { snapshot: { version: 0, status: "idle" } }, status = [];
  const r = createMinimapRadar({ root: map.root, navigator: nav, onRouteStatus: s => status.push(s) });
  const a = marker("A", 200), frame = { mode: "walk", heading: 0, focus: { x: 0, z: 0 } };
  r.registerLandmarks([a]);
  function check(column, dt = .04) {
    const before = map.draws.length;
    r.update(dt, frame);
    assert.deepEqual(map.draws.slice(before), column === null ? [] : [[column]]);
  }
  check(0); check(null);
  saves.set(key, '["A"]');
  map.refresh();
  check(null, .01); check(24, .03);
  a.discovered = true;
  saves.set(key, '["B"]');
  map.refresh();
  check(null);
  delete a.discovered;
  check(0);
  r.registerLandmarks([{ ...a, replaces: "B" }, a]);
  check(24);
  map.cover(true);
  nav.snapshot = { version: 1, status: "pending" };
  check(null);
  blocked = true; map.refresh(); blocked = false;
  nav.snapshot = { version: 2, status: "unreachable" };
  check(null);
  nav.snapshot = { version: 3, status: "idle" };
  check(null);
  assert.deepEqual(status, ["pending", "unreachable", null]);
  map.cover(false); check(0, 0);
  map.press("KeyN"); check(null);
  frame.lang = "en";
  map.press("KeyN"); check(0, 0);
  assert.equal(map.find("cdmx-radar")["aria-label"], "Open the city atlas");
  r.dispose();

  const live = new Set(["A"]), overlay = hud(), reads = [];
  const external = createMinimapRadar({ root: overlay.root, discovered: live });
  const b = marker("B", -200);
  for (const p of [a, b]) Object.defineProperty(p, "discovered", { get() { reads.push(p.id); return false; } });
  external.registerLandmarks([a, b]);
  external.update(.04, frame);
  external.update(.04, frame);
  live.delete("A"); live.add("B");
  external.update(.04, frame);
  assert.deepEqual(reads, ["A", "B", "A", "B", "A", "B"]);
  assert.deepEqual(overlay.draws, [[24, 0], [0, 24]]);
  external.dispose();
  console.log("PASS journal changes, cadence, replacement, overlays, hidden reroutes and live same-size Set swaps");
} finally {
  await vite.close();
}
