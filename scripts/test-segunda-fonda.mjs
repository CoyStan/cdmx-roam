// node scripts/test-segunda-fonda.mjs
// Sample the shipped taquero rig and the actual steam instance attributes.
// Only canvas lettering and texture requests use stand-ins.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { Scene, Texture, TextureLoader, Vector3 } from "three";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const load = path => import(new URL(path + ".ts", src));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) id += ".ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href)) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const motion = { matches: false };
globalThis.matchMedia = q => q.includes("reduced-motion") ? motion : { matches: false };
globalThis.fetch = async path => new Response(readFileSync(new URL("../public/" + path, import.meta.url)));
TextureLoader.prototype.loadAsync = async () => new Texture();
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
globalThis.Image = class {};
const { createFonda } = await load("turno/fonda");
const { FONDA, fromCart } = await load("turno/fonda-site");
const { cityCrowd, turnoSlot } = await load("life/city-crowd");
const { JOINT } = await load("life/people");
hooks.deregister();

const listeners = new Map();
const g = {
  mode: "walk", speed: 0, heading: FONDA.heading + Math.PI,
  quality: { tier: "high", pedestrians: 2, mobile: false }, scene: new Scene(),
  focus: new Vector3(927.03, 0, 1324.69), camera: { position: new Vector3(924, 1.6, 1326) },
  collider: { dynamic: [], floor: () => 0 },
  on(event, fn) { assert(!listeners.has(event), "duplicate " + event); listeners.set(event, fn); },
  emit(event, detail) { listeners.get(event)(detail); },
};
const crowd = await cityCrowd(g), who = crowd.bodies.findIndex(b => b.id === "taquero");
const body = crowd.bodies[who];
async function open(low = false) {
  Object.assign(g, { mode: "walk", speed: 0, paused: false, photo: false, busy: false });
  g.focus.set(927.03, 0, 1324.69);
  g.quality.mobile = low;
  g.quality.tier = low ? "low" : "high";
  const slot = turnoSlot(g, "cook"), o = slot * 16;
  let booted = false;
  const stand = createFonda(g, undefined, () => { assert(booted); return g.busy; });
  await Promise.resolve();
  booted = true;
  const steam = g.scene.children.find(m => m.geometry?.attributes.aB), geo = steam.geometry;
  const b = geo.attributes.aB, idle = b.array.slice();
  const blend = () => crowd.self[o+2];
  const role = name => {
    const frame = crowd.self[o+1] - crowd.row(who, name) - .5;
    return frame >= 0 && frame <= crowd.clip(who, name).n;
  };
  const joint = j => crowd.attachment(slot, j, new Vector3().fromArray(body.joints, j*3), new Vector3());
  const step = seconds => { for (let i = 0; i < Math.round(seconds*50); i++) stand.update(.02); };
  const close = () => {
    stand.dispose();
    assert.equal(g.collider.dynamic.length, 0);
    assert(!crowd.mesh.getVisibleAt(slot));
    assert.deepEqual(g.scene.children, [crowd.mesh]);
  };
  assert.equal(g.scene.children.length, 4);
  assert.equal(g.collider.dynamic.length, 4);
  return { stand, geo, b, idle, step, joint, blend, role, close };
}

test("Beto waves once to a customer, then returns to the stove until they leave", async () => {
  const { step, joint, blend, role, b, idle, close } = await open();
  g.speed = 4;
  step(1);
  assert.equal(blend(), 0);
  g.speed = 1.5;
  step(.9);
  assert(role("wave") && blend() > .99);
  assert(joint(JOINT.foreR + 1).y > joint(JOINT.head).y - .16);
  g.speed = 0;
  step(4);
  assert.equal(blend(), 0);
  const version = b.version;
  step(.9);
  assert.equal(blend(), 0);
  assert.equal(b.version, version);
  assert.deepEqual(b.array, idle);
  Object.assign(g.focus, fromCart(0, 6));
  step(.1);
  Object.assign(g.focus, fromCart(0, 1.8));
  step(.9);
  assert(blend() > .99);
  close();
});

test("A jump mid-wave gets one answering puff at landing and a hand to the chest", async () => {
  const { step, joint, role, blend, idle, b, geo, close } = await open();
  step(.9);
  g.emit("jump", .6);
  step(.12);
  assert(role("wave") && blend() > 0 && blend() < .9);
  step(.36);
  assert(b.array[3] > idle[3]*1.6 && b.array[7] > idle[7]*1.6);
  assert.deepEqual(b.array.slice(8), idle.slice(8));
  assert.equal(geo.instanceCount, 5);
  step(.14);
  assert(role("laugh") && blend() > .99);
  assert(joint(JOINT.foreR + 1).distanceTo(joint(JOINT.spine3)) < .4);
  const hand = joint(JOINT.foreR + 1), plume = b.array.slice();
  g.paused = true;
  step(.8);
  assert.deepEqual(b.array, plume);
  assert(hand.distanceTo(joint(JOINT.foreR + 1)) < .001);
  g.paused = false;
  step(1.2);
  assert.equal(blend(), 0);
  assert.deepEqual(b.array, idle);
  const version = b.version;
  for (let i=0; i<3; i++) { g.emit("jump", .6); step(.52); }
  assert.equal(b.version, version);
  g.emit("jump", .6);
  step(.9);
  assert.equal(b.version, version, "an early jump was queued");
  g.emit("jump", .6);
  step(.5);
  assert(b.array[3] > idle[3]*1.6);
  close();
});

test("At the kerb a horn gets two beats even on low, with no response to release", async () => {
  const { step, role, blend, idle, b, geo, close } = await open(true);
  g.mode = "drive";
  g.focus.set(922.735, 0, 1327.972);
  g.speed = 8;
  g.emit("horn", true);
  step(.6);
  assert.equal(blend(), 0);
  assert.deepEqual(b.array, idle);
  g.speed = 0;
  g.emit("horn", false);
  step(.9);
  assert(role("wave") && blend() > .99);
  g.emit("horn", true);
  step(.34);
  assert(b.array[3] > idle[3]*1.6 && b.array[7] === idle[7]);
  step(.34);
  assert(b.array[7] > idle[7]*1.6 && b.array[3] < idle[3]*1.05);
  assert.equal(geo.instanceCount, 3);
  assert.equal(g.scene.children.length, 4);
  step(4);
  assert.deepEqual(b.array, idle);
  g.emit("horn", false);
  step(.6);
  assert.equal(blend(), 0);
  close();
});

test("The opening wave and photographed plume keep their timing through a reload", async () => {
  g.emit("jump", .6);
  const { stand, step, role, blend, geo, idle, b, close } = await open();
  step(.48);
  assert.deepEqual(b.array, idle);
  g.missionDrive = {kind:"turno"};
  g.emit("jump", .6);
  step(.6);
  assert(role("wave") && blend() === 1);
  assert.deepEqual(b.array, idle);
  step(2);
  assert.equal(blend(), 0);
  delete g.missionDrive;
  g.emit("jump", .6);
  step(.6);
  assert(role("laugh") && blend() > .99);
  g.portraitSpace = { wave: .25, steam: .6 };
  stand.update(0);
  assert(role("wave") && blend() === .25);
  g.emit("jump", .6);
  step(.6);
  assert(role("wave") && blend() === .25);
  assert.equal(geo.instanceCount, 8);
  assert(Math.abs(b.array[3] - .54*(.29+.71*.6**2)) < 1e-6);
  delete g.portraitSpace;
  close();
});

test("Busy, paused, backstage and far away stay quiet. Reduced motion keeps the plume still", async () => {
  motion.matches = true;
  const { step, joint, role, blend, b, idle, close } = await open(true);
  for (const state of ["busy", "paused", "handoff", "photo", "audienceSpace"]) {
    g[state] = true;
    g.emit("jump", .6);
    step(.9);
    assert.equal(blend(), 0);
    delete g[state];
  }
  for (const v of [-1.1, 12]) {
    Object.assign(g.focus, fromCart(0, v));
    g.emit("jump", .6);
    step(.9);
    assert.equal(blend(), 0);
  }
  Object.assign(g.focus, fromCart(0, 1.8));
  step(.92);
  const hand = joint(JOINT.foreR+1);
  step(.38);
  assert(hand.distanceTo(joint(JOINT.foreR+1)) < .001);
  g.emit("jump", .6);
  step(.6);
  assert(role("laugh") && blend() > .99);
  assert.deepEqual(b.array, idle);
  assert.equal(listeners.size, 2);
  close();
  motion.matches = false;
});
