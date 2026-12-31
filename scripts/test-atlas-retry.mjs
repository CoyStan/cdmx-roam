// Verifies that ui.ts retries loading the Atlas city map after a transient failure
// instead of leaving the Atlas permanently blank for the rest of the session.
import assert from "node:assert/strict";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.devicePixelRatio = 1;
globalThis.innerWidth = 1000;
globalThis.innerHeight = 700;
globalThis.screen = { width: 1000, height: 700 };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.Path2D = class {};
globalThis.MutationObserver = class { observe() {} disconnect() {} };

class FakeEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.className = "";
    this.textContent = "";
    this.innerHTML = "";
    this.src = "";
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
  get isConnected() { return this.parentNode !== null; }
  append(...kids) { for (const k of kids) if (k && typeof k !== "string") { k.parentNode = this; this.children.push(k); } }
  remove() { this.parentNode = null; }
  setAttribute() {}
  removeAttribute(name) { if (name === "src") this.src = ""; }
  getAttribute() { return null; }
  addEventListener(type, fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  querySelector(sel) {
    if (sel === ".g1" || sel === ".txt" || sel === ".where") return new FakeEl("span");
    return null;
  }
  querySelectorAll() { return []; }
  getContext() { return { save() {}, restore() {}, clearRect() {}, fillRect() {}, scale() {}, translate() {}, beginPath() {}, arc() {}, fill() {}, stroke() {}, fillText() {}, setTransform() {} }; }
  focus() {}
}

const uiRoot = new FakeEl("div");
globalThis.document = {
  defaultView: globalThis,
  documentElement: new FakeEl("html"),
  body: new FakeEl("body"),
  title: "",
  hidden: false,
  createElement: (tag) => new FakeEl(tag),
  createElementNS: (_ns, tag) => new FakeEl(tag),
  querySelector: (sel) => (sel === "#ui" ? uiRoot : null),
  getElementById: (id) => (id === "ui" ? uiRoot : null),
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
  const { createUi } = await vite.ssrLoadModule("/src/ui/ui.ts");
  const { prefs } = await vite.ssrLoadModule("/src/ui/state.ts");
  const listeners = new Map();
  const g = {
    renderer: { domElement: new FakeEl("canvas") },
    quality: { tier: "low", mobile: false },
    time: "dia", lang: "es", mode: "walk", paused: false, photo: false, firstPerson: false,
    speed: 0, vehicle: null, action: null,
    focus: { x: 0, y: 0, z: 0 }, heading: 0,
    place: { colonia: "", street: "" },
    input: { x: 0, y: 0, gas: 0, brake: 0, handbrake: false, run: false, jump: false, lookX: 0, lookY: 0, zoom: 0 },
    chunks: { list: new Map(), onAdd: [], onRemove: [] },
    graph: { nodes: new Float32Array(), edges: [], out: [], metrobus: [] },
    emit(e, d) { for (const f of listeners.get(e) ?? []) f(d); },
    on(e, f) { (listeners.get(e) ?? listeners.set(e, []).get(e)).push(f); },
  };

  const ui = createUi(g, { play() {} });
  let attempts = 0;
  ui.city.load = async () => {
    attempts++;
    if (attempts === 1) throw new Error("500 world/map.bin");
    ui.city.ready = true;
  };

  // First update triggers initial map.bin load which fails transiently
  ui.update(0.05);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(attempts, 1);
  assert.equal(ui.city.ready, false);

  // Player opens Atlas later after network recovers (note: game is paused while Atlas is open,
  // so retry must run even without ui.update() ticking!)
  prefs.modal = "atlas";
  g.paused = true;
  g.emit("pause", true);
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(attempts, 2, "Atlas map load must retry after a transient failure");
  assert.equal(ui.city.ready, true, "Atlas city map should become ready on retry");
  g.emit("mode"); // Dismisses title interval cleanly
  console.log("PASS test-atlas-retry");
} finally {
  await vite.close();
}
