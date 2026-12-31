// Verifies that blocked (SecurityError) or full (QuotaExceededError) localStorage
// never crashes boot, UI state initialization, or quality switching.
import assert from "node:assert/strict";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);

function makeMemoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
  };
}

let storage = makeMemoryStorage();
let blockStorage = false;
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  get() {
    if (blockStorage) throw new DOMException("Access is denied for this document.", "SecurityError");
    return storage;
  },
});
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.devicePixelRatio = 1;
globalThis.screen = { width: 1280, height: 720 };
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
// The pause sheet watches late activity registrations. None are mounted
// in this fixture, which only exercises the browser storage fallbacks.
globalThis.MutationObserver = class { observe() {} disconnect() {} };

class FakeEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.textContent = "";
    this.innerHTML = "";
    this.className = "";
    this.hidden = false;
    this.style = { setProperty() {}, cssText: "" };
    this.listeners = new Map();
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  append(...kids) { for (const k of kids) if (k && typeof k !== "string") this.children.push(k); }
  setAttribute() {}
  getAttribute() { return null; }
  matches(sel) { return sel.startsWith(".") && this.className.split(" ").includes(sel.slice(1)); }
  addEventListener(type, fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)).add(fn); }
  querySelector(sel) {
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
  documentElement: new FakeEl("html"),
  body: new FakeEl("body"),
  createElement: (tag) => new FakeEl(tag),
  createElementNS: (_ns, tag) => new FakeEl(tag),
  addEventListener() {},
};

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

try {
  // 1. Blocked localStorage must not crash config.ts pickQuality() or ui/state.ts module evaluation
  blockStorage = true;
  const { pickQuality } = await vite.ssrLoadModule("/src/core/config.ts");
  const quality = pickQuality();
  assert.ok(["low", "medium", "high"].includes(quality.tier), "pickQuality should pick a valid tier when storage is blocked");

  const { prefs } = await vite.ssrLoadModule("/src/ui/state.ts");
  assert.equal(prefs.sound, true, "ui/state.ts should default sound to true when storage is blocked");

  // 2. Full localStorage (QuotaExceededError) must not crash quality switch in panels.ts,
  // and must preserve the requested quality via ?q= in the reload URL
  blockStorage = false;
  const { createPause } = await vite.ssrLoadModule("/src/ui/panels.ts");
  const root = new FakeEl("div");
  const game = { mode: "walk", paused: false, time: "dia", lang: "es", quality: { tier: "low" }, place: { colonia: "", street: "" } };
  createPause(
    game,
    { panel() {}, open() {}, time() {}, lang() {}, sound() {}, photo() {} },
    root,
  );
  const buttons = [];
  (function walk(node) {
    if (node.tagName === "BUTTON") buttons.push(node);
    for (const c of node.children) walk(c);
  })(root);
  const medBtn = buttons.find((b) => b.textContent === "Media" || b.textContent === "Medium");
  assert.ok(medBtn, "expected Medium quality button");
  const hairBtn = buttons.find((b) => b.textContent === "Coleta" || b.textContent === "Ponytail");
  assert.ok(hairBtn, "expected alternate character button");

  const origSet = storage.setItem;
  storage.setItem = () => { throw new DOMException("QuotaExceededError", "QuotaExceededError"); };
  let navigated = "";
  globalThis.location = {
    search: "?q=low",
    get href() { return navigated || "http://127.0.0.1/cdmx-roam/?q=low"; },
    set href(v) { navigated = v; },
  };
  try {
    for (const fn of medBtn.listeners.get("click") ?? []) fn();
    assert.equal(navigated, "", "a stale click outside Pause should not reload the city");
    game.paused = true;
    prefs.modal = "pause";
    for (const fn of medBtn.listeners.get("click") ?? []) fn();
    assert.ok(navigated.includes("q=medium"), `expected reload URL with q=medium when storage is full, got ${navigated}`);
    for (const fn of hairBtn.listeners.get("click") ?? []) fn();
    const params = new URL(navigated).searchParams;
    assert.equal(params.get("who"), "estudiante", "the character should survive a blocked save");
    assert.equal(params.get("q"), "medium", "switching character should preserve quality");
  } finally {
    storage.setItem = origSet;
  }
  console.log("PASS test-storage-resilience");
} finally {
  await vite.close();
}
