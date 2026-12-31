// Regression test for offline boot retry with backoff and ES/EN title retry UI.
import assert from "node:assert/strict";
import path from "node:path";
import { createServer } from "vite";

const ROOT = path.resolve(import.meta.dirname, "..");

function makeNode(tag = "div") {
  const attrs = new Map();
  const classes = new Set();
  const listeners = new Map();
  const children = [];
  const node = {
    tagName: tag.toUpperCase(),
    children,
    parentNode: null,
    isConnected: true,
    get className() { return [...classes].join(" "); },
    set className(v) { classes.clear(); for (const k of String(v || "").split(/\s+/).filter(Boolean)) classes.add(k); },
    textContent: "",
    innerHTML: "",
    type: "",
    alt: "",
    decoding: "",
    draggable: false,
    src: "",
    lang: "",
    focused: false,
    dataset: {},
    style: { setProperty() {} },
    classList: {
      add(...cs) { for (const c of cs) for (const k of c.split(/\s+/).filter(Boolean)) classes.add(k); node.className = [...classes].join(" "); },
      remove(...cs) { for (const c of cs) classes.delete(c); node.className = [...classes].join(" "); },
      contains(c) { return classes.has(c); },
      toggle(c, force) { const on = force ?? !classes.has(c); if (on) classes.add(c); else classes.delete(c); return on; },
    },
    get firstElementChild() { return children[0] ?? null; },
    get offsetWidth() { return 100; },
    append(...items) {
      for (const item of items) {
        if (typeof item === "string") node.textContent += item;
        else if (item) { item.parentNode = node; children.push(item); }
      }
    },
    remove() { node.isConnected = false; },
    focus() { node.focused = true; },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    removeAttribute(k) { attrs.delete(k); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    addEventListener(type, fn) { (listeners.get(type) ?? listeners.set(type, []).get(type)).push(fn); },
    removeEventListener(type, fn) { const l = listeners.get(type); if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
    dispatch(type, ev = {}) { for (const fn of [...(listeners.get(type) ?? [])]) fn({ target: node, preventDefault() {}, ...ev }); },
    closest() { return null; },
    find(cls) {
      if (classes.has(cls) || String(node.className || "").split(/\s+/).includes(cls)) return node;
      for (const c of children) { const hit = c.find?.(cls); if (hit) return hit; }
      return null;
    },
  };
  return node;
}

globalThis.__ASSET_HASHES__ = { "ui/turno.webp": "a", "ui/turno-v.webp": "b" };
const winListeners = new Map();
globalThis.window = globalThis;
globalThis.innerWidth = 390;
globalThis.innerHeight = 844;
globalThis.location = { search: "", href: "http://127.0.0.1/" };
globalThis.matchMedia = () => ({ matches: false });
globalThis.addEventListener = (t, fn, opts) => (winListeners.get(t) ?? winListeners.set(t, []).get(t)).push({ fn, once: !!opts?.once });
globalThis.removeEventListener = (t, fn) => {
  const l = winListeners.get(t);
  if (!l) return;
  const i = l.findIndex((x) => x.fn === fn);
  if (i >= 0) l.splice(i, 1);
};
function emitWin(t, ev = {}) {
  for (const item of [...(winListeners.get(t) ?? [])]) {
    if (item.once) globalThis.removeEventListener(t, item.fn);
    item.fn({ preventDefault() {}, target: { closest: () => null }, ...ev });
  }
}
globalThis.document = {
  documentElement: makeNode("html"),
  body: makeNode("body"),
  createElement(tag) { return makeNode(tag); },
};

const vite = await createServer({
  root: ROOT,
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
try {
  const { withRetry } = await vite.ssrLoadModule("/src/core/retry.ts");

  // 1. Automatic retry with backoff recovers when connection returns.
  let tries = 0;
  const events = [];
  const val = await withRetry(async () => {
    tries++;
    if (tries < 3) throw new Error("offline");
    return "ok";
  }, { delays: [10, 10, 10], onRetry: (a, n) => events.push([a, n]) });
  assert.equal(val, "ok");
  assert.equal(tries, 3);
  assert.deepEqual(events, [[1, 3], [2, 3]]);

  // 2. Wakes immediately when browser fires "online".
  let onlineTries = 0;
  const t0 = Date.now();
  setTimeout(() => emitWin("online"), 20);
  const resOnline = await withRetry(async () => {
    onlineTries++;
    if (onlineTries === 1) throw new Error("offline");
    return "back";
  }, { delays: [5000] });
  assert.equal(resOnline, "back");
  assert.ok(Date.now() - t0 < 500, "online event must wake backoff early");

  // 3. Exhausted retries throw so boot can show error + retry button.
  let failTries = 0;
  await assert.rejects(
    () => withRetry(async () => { failTries++; throw new Error("still down"); }, { delays: [5, 5] }),
    /still down/,
  );
  assert.equal(failTries, 3);

  // 4. Title UI shows ES/EN error + Retry button, updates on lang toggle, and invokes callback.
  const dom = await vite.ssrLoadModule("/src/ui/dom.ts");
  const { createTitle } = await vite.ssrLoadModule("/src/ui/title.ts");
  dom.setLang("es");
  const root = makeNode("div");
  const g = { mode: "title", lang: "es" };
  const actions = { lang(l) { g.lang = l; dom.setLang(l); }, open() {}, play() {} };
  const title = createTitle(g, actions, root);

  title.retrying(1, 3);
  const line = title.element.find("line");
  const retryBtn = title.element.find("retry");
  assert.ok(retryBtn, "retry button exists");
  assert.match(line.textContent, /Reconectando.*1\/3/);

  dom.setLang("en");
  assert.match(line.textContent, /Reconnecting.*1\/3/);

  let retried = 0;
  title.fail(() => { retried++; });
  assert.equal(title.element.classList.contains("failed"), true);
  assert.equal(retryBtn.focused, true);
  assert.match(line.textContent, /Connection lost/i);
  assert.equal(retryBtn.children[0].textContent, "Retry");

  dom.setLang("es");
  assert.match(line.textContent, /Sin conexión/i);
  assert.equal(retryBtn.children[0].textContent, "Reintentar");

  retryBtn.dispatch("click");
  assert.equal(retried, 1);
  assert.equal(title.element.classList.contains("failed"), false);
  assert.match(line.textContent, /Reintentando/i);

  // Also test Enter key triggers Retry when failed
  title.fail(() => { retried++; });
  emitWin("keydown", { code: "Enter" });
  assert.equal(retried, 2);

  title.skip();
} finally {
  await vite.close();
}
console.log("PASS test-boot-retry");
