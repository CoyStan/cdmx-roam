// Verifies that overlapping hud.travel() calls do not let an earlier trip clear
// the black fade overlay while a newer fast-travel destination is still loading.
import assert from "node:assert/strict";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
// Use reduced motion (quick = 60ms) so the test completes in under 1 second.
globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
globalThis.devicePixelRatio = 1;
globalThis.innerWidth = 1000;
globalThis.innerHeight = 700;
globalThis.screen = { width: 1000, height: 700 };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.MutationObserver = class { observe() {} disconnect() {} };

class FakeEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.className = "";
    this.textContent = "";
    this.innerHTML = "";
    this.dataset = {};
    this.hidden = false;
    this.style = { setProperty() {}, cssText: "" };
    this.listeners = new Map();
    const classes = new Set();
    this.classList = {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, v) => (v === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : v ? classes.add(c) : classes.delete(c)),
      contains: (c) => classes.has(c),
    };
  }
  get ownerDocument() { return globalThis.document; }
  get firstElementChild() { return this.children[0] ?? null; }
  append(...kids) { for (const k of kids) if (k && typeof k !== "string") { k.parentNode = this; this.children.push(k); } }
  remove() { this.parentNode = null; }
  setAttribute() {}
  getAttribute() { return null; }
  addEventListener(type, fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  querySelector(sel) {
    if (sel === ".g1" || sel === ".txt") return new FakeEl("span");
    const cls = sel.startsWith(".") ? sel.slice(1) : "";
    for (const c of this.children) {
      if (cls && c.className.split(" ").includes(cls)) return c;
      const found = c.querySelector(sel);
      if (found) return found;
    }
    return null;
  }
  querySelectorAll() { return []; }
  focus() {}
}

globalThis.document = {
  defaultView: globalThis,
  documentElement: new FakeEl("html"),
  body: new FakeEl("body"),
  hidden: false,
  createElement: (tag) => new FakeEl(tag),
  createElementNS: (_ns, tag) => new FakeEl(tag),
  addEventListener() {},
  removeEventListener() {},
};

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

try {
  const { createHud } = await vite.ssrLoadModule("/src/ui/hud.ts");
  const listeners = new Map();
  // Chunks loaded ONLY around Place A (0,0), NOT around Place B (5000,5000)
  const chunks = new Map([["0,0", {}], ["-1,0", {}], ["1,0", {}], ["0,-1", {}], ["0,1", {}]]);
  const g = {
    renderer: { domElement: new FakeEl("canvas") },
    quality: { tier: "low", mobile: false },
    time: "dia", lang: "es", mode: "walk", paused: false, photo: false, firstPerson: false,
    speed: 0, vehicle: null, action: null,
    focus: { x: 0, y: 0, z: 0 }, heading: 0,
    place: { colonia: "", street: "" },
    input: { x: 0, y: 0, gas: 0, brake: 0, handbrake: false, run: false, jump: false, lookX: 0, lookY: 0, zoom: 0 },
    chunks: { list: chunks, onAdd: [], onRemove: [] },
    emit(e, d) { for (const f of listeners.get(e) ?? []) f(d); },
    on(e, f) { (listeners.get(e) ?? listeners.set(e, []).get(e)).push(f); },
  };
  const root = new FakeEl("div");
  const hud = createHud(
    g,
    { open() {}, time() {}, lang() {}, sound() {}, photo() {}, view() {}, action() {}, horn() {}, siren() {}, panel() {}, play() {} },
    root,
    { apply() {}, clear() {}, live: () => true, bindHold() {}, looked: () => false },
    { mount() {}, show() {} },
  );
  const fade = root.querySelector(".fade");
  assert.ok(fade, "expected .fade element");

  // Start travel A (loaded chunks), then 100ms later start travel B (unloaded chunks)
  hud.travel({ id: "a", es: "A", en: "A", sub: "", x: 100, z: 100, heading: 0 });
  await new Promise((r) => setTimeout(r, 100));
  hud.travel({ id: "b", es: "B", en: "B", sub: "", x: 5000, z: 5000, heading: 0 });

  // Wait past travel A's poll + 120ms clear window (~850ms total); travel B is STILL loading!
  await new Promise((r) => setTimeout(r, 750));
  assert.equal(fade.classList.contains("on"), true, "earlier travel(A) must not clear fade while travel(B) is still loading");

  // Once travel B's chunks finish loading, fade should clear cleanly
  const bx = Math.floor(5000 / 512), bz = Math.floor(5000 / 512);
  chunks.set(`${bx},${bz}`, {}); chunks.set(`${bx + 1},${bz}`, {}); chunks.set(`${bx},${bz + 1}`, {});
  await new Promise((r) => setTimeout(r, 260));
  assert.equal(fade.classList.contains("on"), false, "fade should clear after travel(B) chunks load");
  console.log("PASS test-hud-travel-race");
} finally {
  await vite.close();
}
