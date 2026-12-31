// Node 22, from the repository root. No WebGL, assets, server or timers.
// Hold the ride import at the boundary between controller and session.
// The host and test retain callbacks to simulate delivery after a restart.
import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const src = pathToFileURL(process.cwd() + "/src/");
const { transformSync } = await import(createRequire(src).resolve("rolldown/utils"));
const load = path => import(new URL(path, src));
const hooks = registerHooks({
  load(url, context, next) {
    if (!url.startsWith(src.href) || !url.endsWith(".ts")) return next(url, context);
    const source = transformSync(new URL(url).pathname, readFileSync(new URL(url), "utf8")).code;
    return { format: "module", source, shortCircuit: true };
  },
  resolve(id, context, next) {
    if ((id === "./state" || id === "../drive/taps") && context.parentURL.endsWith("/ui/controls.ts"))
      return next(id + ".ts", context);
    if (id === "./ride" && context.parentURL.endsWith("/bici/index.ts"))
      return next("data:text/javascript,export function openRide(g, quit) { return g.open(quit) }", context);
    return next(id, context);
  },
});
const { createActions, prefs } = await load("ui/state.ts");
const { createControls } = await load("ui/controls.ts");
const { createBici } = await load("v2/bici/index.ts");
const { createWalk } = await load("v2/walk.ts");

function fixture() {
  const entries = [], events = new EventTarget(), keys = [new Set(), new Set()];
  class Element extends EventTarget {
    style = {};
    classList = { remove() {} };
    firstElementChild = { style: {} };
    after(button) { entries.push(button); }
    querySelector() { return this; }
    remove() {}
  }
  const menu = new Element(), radar = new Element();
  globalThis.window = Object.assign(new EventTarget(), {
    addEventListener(name, fn, capture) { if (name === "keydown") keys[capture ? 0 : 1].add(fn); },
    removeEventListener(name, fn, capture) { if (name === "keydown") keys[capture ? 0 : 1].delete(fn); },
  });
  globalThis.document = Object.assign(new EventTarget(), {
    createElement: () => new Element(),
    querySelector: selector => selector.includes("radar") ? radar : menu,
  });
  globalThis.screen = {};
  globalThis.HTMLButtonElement = Element;
  const callbacks = [];
  const base = () => false;
  const g = {
    lang: "en", mode: "walk", photo: false, paused: false, lock: base,
    renderer: { domElement: new Element() }, input: {},
    on(name, fn) { events.addEventListener(name, e => fn(e.detail)); },
    emit(name, detail) { if (!g.lock(name, detail)) events.dispatchEvent(new CustomEvent(name, { detail })); },
    open(quit) {
      callbacks.push(quit);
      return { close() {}, dispose() {}, refresh() {}, key() { return false; } };
    },
  };
  prefs.modal = "";
  const actions = createActions(g, () => {});
  createControls(g, actions, new Element());
  const options = { menu: true, busy: () => false, closeModal() { if (prefs.modal) actions.open(prefs.modal); } };
  const bici = createBici(g, options);
  const walk = createWalk(g, options, {
    startInfo: { id: "test", en: "Start" }, label: {}, leave: { en: "Leave" },
    load: async () => (game, opts, quit) => game.open(quit),
  });
  function key(code) {
    let stopped = false;
    const e = { code, preventDefault() {}, stopImmediatePropagation() { stopped = true; } };
    for (const phase of keys) for (const fn of phase) if (!stopped) fn(e);
  }
  return { g, base, callbacks, key, actions, bici, walk, radar, entry: entries[0] };
}

await test("Garage cannot retain keyboard ownership over a newly imported ride", async () => {
  const { bici, key, radar } = fixture();
  const loading = bici.start();
  key("Tab"); // From the street, with focus on the document.
  await loading;
  const conflict = bici.active() && prefs.modal === "garage";
  bici.cancel();
  assert.equal(radar.disabled, false);
  assert.equal(conflict, false);
});

await test("Pause opened during the import offers Start when the ride aborts", async () => {
  const { bici, actions, entry } = fixture();
  const original = entry.textContent;
  const loading = bici.start();
  actions.open("pause");
  await loading;
  assert.equal(prefs.modal, "pause");
  assert.equal(bici.active(), false);
  assert.equal(entry.textContent, original);
});

for (const kind of ["walk", "bici"]) {
  await test(kind + " ignores the previous session's Leave after restart", async () => {
    const host = fixture(), activity = host[kind];
    assert.equal(await activity.start(), true);
    const leave = host.callbacks[0];
    leave();
    assert.equal(await activity.start(), true);
    const current = host.g.lock;
    leave();
    assert.equal(activity.active(), true);
    assert.equal(host.g.lock, current);
    activity.dispose();
    assert.equal(host.g.lock, host.base);
  });
}
hooks.deregister();
