// Node 22. Exercise boot and first-input lifetimes without a browser or GPU.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setImmediate as flush } from "node:timers/promises";
import { transformSync } from "rolldown/utils";
import { PerspectiveCamera, Vector3 } from "three";

const src = new URL("../src/", import.meta.url);
const fixtures = {
  "core/asset.ts": "export const asset = path => path",
  "core/env.ts": "export const dress = material => material",
  "core/region.ts": "export const SIZE = 512",
  "drive/driving.ts": "export const drive = { rpm:0, gear:1, throttle:0, skid:0 }",
};
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (!id.startsWith(".") || !ctx.parentURL?.startsWith(src.href)) return next(id, ctx);
    return { url: new URL(id + ".ts", ctx.parentURL).href, shortCircuit: true };
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href)) return next(url, ctx);
    const file = new URL(url);
    const source = fixtures[url.slice(src.href.length)] ?? transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { source, format: "module", shortCircuit: true };
  },
});
const { loadFacades } = await import("../src/world/facade-material.ts");
const { createSound } = await import("../src/ui/sound.ts");
const { prefs } = await import("../src/ui/state.ts");
const { createShiftSound } = await import("../src/turno/sound.ts");
hooks.deregister();

const info = JSON.parse(readFileSync(new URL("../public/facades/facades.json", import.meta.url)));
function facades(t, fail = () => false, delayLabels) {
  const requested = [], open = new Set(), targets = new Set(), released = new Set();
  let peak = 0, draws = 0, current;
  const renderer = {
    domElement: new EventTarget(), autoClear: true, capabilities: { getMaxAnisotropy: () => 8 },
    getRenderTarget: () => current,
    setRenderTarget(rt) {
      current = rt;
      if (!rt || targets.has(rt)) return;
      targets.add(rt);
      rt.addEventListener("dispose", () => released.add(rt));
    },
    render(scene) {
      draws++;
      const { a, b, both } = scene.children[0].material.uniforms;
      assert.equal(a.value.generateMipmaps, !!both.value && current.width === 256);
      assert.equal(b.value.generateMipmaps, true);
      assert.equal(current.texture.generateMipmaps, true);
    },
  };
  t.mock.method(globalThis, "fetch", async url => {
    requested.push(url);
    if (fail(url)) throw new Error("offline " + url);
    if (url.includes("signs")) await delayLabels;
    return { ok: true, json: async () => info, blob: async () => url };
  });
  const original = globalThis.createImageBitmap;
  t.after(() => { if (original) globalThis.createImageBitmap = original; else delete globalThis.createImageBitmap; });
  globalThis.createImageBitmap = async url => {
    open.add(url);
    peak = Math.max(peak, [...open].filter(n => !n.includes("signs")).length);
    return { width: url.includes("1024") ? 1024 : 512, close: () => open.delete(url) };
  };
  return { requested, open, targets, released, renderer, verify() {
    assert.equal(draws, info.layers.length * 2);
    assert.equal(current, undefined);
    assert.equal(renderer.autoClear, true);
    assert.ok(peak <= 6, peak + " open source bitmaps");
  } };
}

for (const [tier, mobile] of [["high", false], ["medium", false], ["high", true]]) {
  await test(`facade blits and atlas resolution, ${tier} ${mobile ? "phone" : "desktop"}`, async t => {
    const p = facades(t), large = tier === "high" && !mobile;
    const f = await loadFacades(p.renderer, { mobile, tier, facadeSize: large ? 1024 : 512 });
    p.verify();
    assert.deepEqual([...p.open], [large ? "facades/signs.webp" : "facades/signs_1024.webp"]);
    assert.equal(p.requested.filter(r => r.includes("signs")).length, 1);
    f.signs.dispose();
    assert.equal(p.open.size, 0);
  });
}
await test("offline signs leave usable buildings and neutral vertex colours", async t => {
  const p = facades(t, url => url.includes("signs"));
  t.mock.method(console, "warn", () => {});
  const f = await loadFacades(p.renderer, { mobile: false, tier: "high", facadeSize: 1024 });
  p.verify();
  assert.deepEqual(p.requested.filter(r => r.includes("signs")), ["facades/signs.webp", "facades/signs_1024.webp"]);
  assert.deepEqual([...f.signs.image.data], [255,255,255,255]);
  assert.equal(p.open.size, 0);
});
await test("failed initial stack releases both targets and installs no restore listener", async t => {
  const p = facades(t, url => url.endsWith("m1_512.webp"));
  await assert.rejects(loadFacades(p.renderer, { mobile: true, tier: "low", facadeSize: 512 }), /offline/);
  const count = p.requested.length;
  p.renderer.domElement.dispatchEvent(new Event("webglcontextrestored"));
  await flush();
  assert.equal(p.requested.length, count);
  assert.equal(p.targets.size, 2);
  assert.deepEqual(p.released, p.targets);
  assert.equal(p.open.size, 0);
  assert.equal(p.renderer.autoClear, true);
});
await test("a failed upload releases targets without waiting on a stalled sign sheet", async t => {
  const held = Promise.withResolvers(), p = facades(t, undefined, held.promise);
  p.renderer.render = () => { if (p.targets.size === 2) throw Error("upload failed"); };
  const failure = assert.rejects(loadFacades(p.renderer, { mobile: true, tier: "low", facadeSize: 512 }), /upload/);
  await flush();
  assert.equal(p.released.size, 2);
  assert.equal(p.renderer.autoClear, true);
  assert.equal(p.renderer.getRenderTarget(), undefined);
  held.resolve();
  await failure;
  await flush();
  assert.equal(p.open.size, 0);
});

await test("gesture unlock, priority cues, mute and resume while both city banks are pending", async t => {
  const held = Promise.withResolvers(), requests = [], starts = [], gains = [];
  let contexts = 0, compressors = 0;
  const param = () => ({
    value: 0, setTargetAtTime(n) { this.value = n; }, cancelScheduledValues() {},
    setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {},
  });
  class Audio {
    constructor() { contexts++; }
    state = "suspended";
    currentTime = 0;
    destination = {};
    async resume() { this.state = "running"; }
    async suspend() { this.state = "suspended"; }
    async decodeAudioData(name) { return { name, duration: 1 }; }
    createDynamicsCompressor() {
      compressors++;
      return { context: this, connect() {}, threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() };
    }
    createGain() { const gain = param(); gains.push(gain); return { context: this, connect() {}, gain }; }
    createDelay() { return { context: this, connect() {}, delayTime: param() }; }
    createBiquadFilter() { return { context: this, connect() {}, frequency: param(), Q: param() }; }
    createStereoPanner() { return { context: this, connect() {}, pan: param() }; }
    createBufferSource() {
      return { playbackRate: param(), frequency: param(), connect() {}, stop() {}, start() { starts.push(this.buffer?.name ?? "chime"); } };
    }
    createOscillator() { return this.createBufferSource(); }
  }
  globalThis.window = Object.assign(new EventTarget(), { webkitAudioContext: Audio });
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  const events = new EventTarget();
  const g = {
    mode: "title", vehicle: "moto", speed: 0, focus: new Vector3(), camera: new PerspectiveCamera(),
    place: {}, graph: { nearest: () => null }, collider: { floor: () => 0, dynamic: [] },
    on: (event, fn) => events.addEventListener(event, fn), emit: event => events.dispatchEvent(new Event(event)),
  };
  t.mock.method(globalThis, "fetch", async (name, options) => {
    requests.push([name, options?.priority]);
    if (!name.endsWith(".bin")) return { ok: true, arrayBuffer: async () => name };
    await held.promise;
    return { ok: true, arrayBuffer: async () => Uint8Array.of(2,0,0,0,123,125).buffer }; // Empty JSON index
  });
  const sound = createSound(g), shift = createShiftSound(g);
  const gesture = () => window.dispatchEvent(new Event("touchend"));
  gesture();
  prefs.started = true; prefs.sound = false; g.mode = "drive";
  gesture(); shift.update(.01); sound.update(.01);
  assert.equal(contexts, 0);
  assert.equal(requests.length, 0);
  prefs.sound = true; g.emit("sound"); sound.update(.01);
  assert.equal(contexts, 0);
  gesture(); gesture();
  const bus = g.soundBus();
  shift.update(.01); sound.update(.01);
  await flush();
  assert.deepEqual(requests.slice(0, 2), [["ui/turno-arranque.mp3", "high"], ["ui/turno-comal.mp3", "high"]]);
  assert.deepEqual(starts, ["ui/turno-arranque.mp3", "ui/turno-comal.mp3"]);
  assert.equal(g.playCue, undefined);
  assert.equal(gains[0].value, .86);
  for (const paused of [true, false]) {
    g.paused = paused; g.emit("pause"); sound.update(.01);
    assert.equal(g.soundBus(), paused ? null : bus);
    assert.equal(gains[0].value, paused ? 0 : .86);
  }
  for (const hidden of [true, false]) {
    document.hidden = hidden; document.dispatchEvent(new Event("visibilitychange")); sound.update(.01);
    assert.equal(g.soundBus(), hidden ? null : bus);
    assert.equal(gains[0].value, hidden ? 0 : .86);
  }
  shift.update(.65); sound.update(.01);
  assert.deepEqual(starts.slice(2), ["chime", "chime"]);
  g.setDialogue(true);
  prefs.sound = false; g.emit("sound");
  assert.equal(g.soundBus(), null);
  assert.equal(gains[0].value, 0);
  held.resolve(); await flush();
  assert.equal(typeof g.playCue, "function");
  assert.equal(g.soundBus(), null);
  prefs.sound = true; g.emit("sound"); sound.update(.01);
  assert.equal(g.soundBus(), bus);
  assert.equal(gains[1].value, .34);
  assert.equal(compressors, 1);
  assert.equal(contexts, 1);
  assert.equal(requests.filter(([name]) => name.endsWith(".bin")).length, 2);
  shift.dispose();
  const resumed = createShiftSound(g, true);
  resumed.update(.8); await flush();
  assert.equal(starts.length, 4);
  resumed.dispose();
});
