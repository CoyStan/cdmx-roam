// Verifies that title.ts removes its window resize and keydown listeners once
// dismissed via skip() or leave(), so screen rotation no longer fetches portada images.
import assert from "node:assert/strict";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;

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

class FakeEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.className = "";
    this.textContent = "";
    this.innerHTML = "";
    this._src = "";
    this.srcSets = [];
    this.style = { setProperty() {} };
    this.listeners = new Map();
    const classes = new Set();
    this.classList = {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      contains: (c) => classes.has(c),
    };
  }
  get src() { return this._src; }
  set src(v) { this._src = String(v); this.srcSets.push(this._src); }
  get firstElementChild() { return this.children[0] ?? null; }
  append(...kids) { for (const k of kids) if (k && typeof k !== "string") { k.parentNode = this; this.children.push(k); } }
  remove() { this.parentNode = null; }
  setAttribute() {}
  removeAttribute(name) { if (name === "src") this._src = ""; }
  addEventListener(type, fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)).add(fn); }
  focus() {}
}

globalThis.document = {
  documentElement: new FakeEl("html"),
  body: new FakeEl("body"),
  createElement: (tag) => new FakeEl(tag),
  createElementNS: (_ns, tag) => new FakeEl(tag),
};

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});

try {
  const { createTitle } = await vite.ssrLoadModule("/src/ui/title.ts");
  const root = new FakeEl("div");
  const title = createTitle({ mode: "title", lang: "es" }, { play() {}, open() {}, lang() {} }, root);
  const back = title.element.children[0];
  assert.equal(back.tagName, "IMG");
  assert.equal(winListeners.get("resize")?.size ?? 0, 1);
  assert.equal(winListeners.get("keydown")?.size ?? 0, 1);

  assert.ok(back.src, "the title should have cover art");
  title.skip();
  assert.equal(back.src, "", "the detached cover should release its image");
  const setsBefore = back.srcSets.length;
  globalThis.innerWidth = 390; globalThis.innerHeight = 844;
  globalThis.dispatchEvent({ type: "resize" });

  assert.equal(winListeners.get("resize")?.size ?? 0, 0, "resize listener must be removed after title dismissal");
  assert.equal(winListeners.get("keydown")?.size ?? 0, 0, "keydown listener must be removed after title dismissal");
  assert.equal(back.srcSets.length, setsBefore, "detached title image src must not be mutated on resize");
  console.log("PASS test-title-listeners");
} finally {
  await vite.close();
}
