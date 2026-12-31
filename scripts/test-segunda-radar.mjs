// Count the real radar's canvas paints and inspect the marks on the last one.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const hooks = registerHooks({
  resolve(id, ctx, next) {
    return next(id === "../../core/region" ? id + ".ts" : id, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith(".ts") && !url.endsWith("/scripts/region.json")) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { createMinimapRadar } = await import("../src/v2/gameplay/cdmx_minimap_radar.ts");
hooks.deregister();

function setup() {
  let quiet = false, changed, race, shift = false, reads = 0;
  const frames = [], statuses = [];
  const win = Object.assign(new EventTarget(), {
    MutationObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(target, options) {
        if (target === root && options.attributeFilter?.includes("class")) changed = this.callback;
      }
      disconnect() { if (changed === this.callback) changed = undefined; }
    },
  });
  const noop = () => {};
  function surface() {
    const ctx = { createRadialGradient: () => ({ addColorStop: noop }) };
    return new Proxy(ctx, { get: (target, key) => target[key] ?? noop });
  }
  const doc = {
    defaultView: win,
    createElement(tag) {
      const ctx = tag === "canvas" && surface();
      return Object.assign(new EventTarget(), {
        ownerDocument: doc, children: [], closest() { return this; },
        append(...nodes) { this.children.push(...nodes); }, remove: noop, removeAttribute: noop,
        setAttribute(k, v) { this[k] = v; }, matches: selector => quiet && selector.includes(".quiet-roam"),
        querySelector: () => null, querySelectorAll: () => [], getContext: () => ctx,
      });
    },
  };
  const root = doc.createElement("div"), discovered = new Set();
  const navigator = { snapshot: { version: 0, status: "idle" } };
  const radar = createMinimapRadar({
    root, discovered, navigator, onRouteStatus: status => statuses.push(status),
    isShift: () => shift, challenge: () => race,
  });
  radar.registerLandmarks([{ id: "shop", x: 200, z: 0, get discovered() { reads++; return false; } }]);
  const button = root.children.at(-1), ctx = button.children[1].getContext("2d");
  ctx.clearRect = () => frames.push([]);
  for (const op of ["lineTo", "arc", "transform", "fillText", "drawImage"])
    ctx[op] = (...args) => frames.at(-1).push([op, ...args]);
  const state = { mode: "drive", focus: { x: 0, z: 0 }, heading: 0, lang: "en" };
  function tick(paints = 1, dt = .04) {
    const n = frames.length;
    radar.update(dt, state);
    assert.equal(frames.length - n, paints);
    return frames.at(-1);
  }
  return {
    state, navigator, button, radar, statuses, tick, discovered, get reads() { return reads; },
    quiet(on, hidden = on) { quiet = on; changed(); assert.equal(button.hidden, hidden); },
    race(value) { race = value; shift = !!race; },
  };
}

test("Quiet driving skips painting but keeps route status and honours the radar toggle", () => {
  const h = setup();
  h.tick();
  h.quiet(true);
  h.navigator.snapshot = { version: 1, status: "pending" };
  for (let i = 0; i < 120; i++) { h.state.focus.x++; h.tick(0, 1/60); }
  h.navigator.snapshot = { version: 2, status: "active", destination: { x: 420, z: 0 },
    route: { points: [{ x: 120, z: 0, distanceM: 0 }, { x: 420, z: 0, distanceM: 300 }] },
    segment: 0, remainingM: 300, progressM: 0 };
  h.tick(0);
  assert.deepEqual(h.statuses, ["pending", null]);
  h.quiet(false);
  assert(h.tick(1, 0).some(([op, label]) => op === "fillText" && label === "300 m"));
  h.navigator.snapshot = { ...h.navigator.snapshot, remainingM: 285, progressM: 15 };
  assert(h.tick().some(([op, label]) => op === "fillText" && label === "285 m"));
  h.radar.toggle();
  h.quiet(true);
  h.quiet(false, true);
  h.tick(0);
  h.radar.toggle();
  h.tick(1, 0);
  h.radar.dispose();
});

test("Stationary retries repaint only changed branches, courses, rival, missed turn or heading", () => {
  const h = setup();
  const race = { avenue: new Float32Array([0,0,100,0]), cut: new Float32Array([0,0,0,100]),
    branch: null, rival: { x: 0, z: 0 } };
  h.race(race);
  const lines = () => h.tick().filter(([op,x,z]) => op === "lineTo" && (x >= 39 || z >= 39));
  const both = [["lineTo",39,0], ["lineTo",0,39]];
  assert.deepEqual(lines(), both);
  // At zero race time, Luz still eases sideways from 2.27 m to 2.31 m.
  for (let i = 0; i < 300; i++) {
    race.rival.x += (.04 - race.rival.x) * 4 / 60;
    h.tick(0, 1/60);
  }
  race.rival.x += .02;
  h.tick(); // Cumulative displacement crossed 5 cm since the last paint.
  race.rival.x = 100;
  assert(h.tick().some(([op,x,z]) => op === "arc" && x === 39 && z === 0));
  race.rival.z = 100;
  assert(h.tick().some(([op,x,z]) => op === "arc" && x === 39 && z === 39));
  race.branch = "cut";
  assert.deepEqual(lines(), [both[1]]);
  race.missed = { x: 0, z: 200 };
  assert(h.tick().some(([op,,z]) => op === "arc" && Math.abs(z - 45) < 1e-8));
  race.missed.z = -200;
  assert(h.tick().some(([op,,z]) => op === "arc" && Math.abs(z + 45) < 1e-8));
  race.missed = undefined;
  assert(!h.tick().some(([op,,,r]) => op === "arc" && r === 6.3));
  h.state.heading = Math.PI / 2;
  assert(h.tick().some(([op,,,sin]) => op === "transform" && sin === 1));
  for (let i = 0; i < 20; i++) {
    race.branch = "avenue";
    assert.deepEqual(lines(), [both[0]]);
    race.branch = null;
    assert.deepEqual(lines(), both);
    h.tick(0);
  }
  race.cut = new Float32Array([0,0,0,200]);
  assert.deepEqual(lines(), [both[0], ["lineTo",0,78]]);
  h.discovered.add("shop");
  h.tick(0);
  assert.equal(h.reads, 0);
  h.race(undefined);
  assert(h.tick(1, 0).some(([op,,column,,width]) => op === "drawImage" && column === 24 && width === 24));
  h.radar.dispose();
});
