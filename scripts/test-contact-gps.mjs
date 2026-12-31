// Node 22. Exercise the real sign, icons and story pins without a renderer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const root = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(id, context, next) {
    if (!context.parentURL?.startsWith(root.href) || !id.startsWith(".")) return next(id, context);
    return { url: new URL(id.endsWith(".css") ? id : id + ".ts", context.parentURL).href, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.startsWith(root.href)) return next(url, context);
    const file = new URL(url);
    const source = url.endsWith(".css") ? "" : transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { format: "module", source, shortCircuit: true };
  },
});
globalThis.matchMedia = () => ({ matches: false });
const { createContactGps } = await import("../src/turno/contact-gps.ts");
const { FOTO_ROMA } = await import("../src/turno/route.ts");
const { stories } = await import("../src/v2/missions/stories.ts");
const { arrows } = await import("../src/turno/hud.ts");
hooks.deregister();
delete globalThis.matchMedia;

const pins = stories.map(s => ({ ...s.start, id: "story-" + s.id, name: s.character.split(" ")[0] + " · " + s.area }));
function scene(t, destination = pins[0]) {
  let writes = 0;
  class Elem {
    children = [];
    text = "";
    style = { removeProperty(key) { delete this[key]; } };
    classList = { add: key => this[key] = true, remove: key => this[key] = false };
    append(...kids) { this.children.push(...kids); }
    setAttribute(key, value) { writes++; this[key] = value; }
    get textContent() { return this.text; }
    set textContent(value) { writes++; this.text = value; }
    set innerHTML(value) { writes++; this.html = value; }
    remove() { this.removed = true; }
  }
  const badge = new Elem();
  globalThis.document = { querySelector: () => badge, createElement: () => new Elem() };
  t.after(() => { delete globalThis.document; });
  const g = { lang: "es", mode: "walk", focus: { x: 0, z: 0 }, yaw: 0,
    camera: { getWorldDirection: v => v.set(Math.sin(g.yaw), 0, Math.cos(g.yaw)) } };
  const nav = { snapshot: { status: "active", destination, route: { distanceM: 350, points: [destination] },
    nextTurn: { direction: "left", distanceM: 82 }, progressM: 0, remainingM: 350 } };
  const gps = createContactGps(g, nav, () => g.busy);
  const [cue] = badge.children, [row, name] = cue.children, [icon, main, detail] = row.children;
  const tick = changes => {
    if (changes) nav.snapshot = { ...nav.snapshot, ...changes };
    gps.update();
    assert.equal(!!badge["pt-routing"], !cue.hidden);
    return [main.text, detail.text, name.text, icon["aria-label"]];
  };
  return { tick, g, gps, cue, icon, writes: () => writes };
}

test("Only journal pins override the street. Pause, photo, title, missions and cancellation restore it.", t => {
  const { g, tick, cue, gps, writes } = scene(t);
  for (const destination of pins) {
    assert.deepEqual(tick({ destination }), ["82 m", "", destination.name, "Gira a la izquierda"]);
    assert(!cue.hidden);
  }
  const before = writes();
  tick(); tick({ nextTurn: { direction: "left", distanceM: 82.17 } });
  assert.equal(writes(), before);
  for (const flag of ["paused", "photo", "busy"]) {
    g[flag] = true; tick(); assert(cue.hidden);
    g[flag] = false; tick(); assert(!cue.hidden);
  }
  g.mode = "title"; tick(); assert(cue.hidden);
  g.mode = "walk"; tick(); assert(!cue.hidden);
  for (const destination of [{ id: "story-night-2" }, { id: "angel" }, null]) {
    tick({ destination }); assert(cue.hidden);
  }
  tick({ destination: pins[0] });
  gps.dispose(); assert(cue.hidden && cue.removed);
});

test("The last metres into Foto Roma survive a reroute or dismount, with the exit appropriate to the vehicle.", t => {
  const { g, tick, icon, cue } = scene(t, FOTO_ROMA);
  g.focus = { x: FOTO_ROMA.x - 15, z: FOTO_ROMA.z };
  Object.assign(g, { mode: "drive", vehicle: "moto", speed: 3 });
  assert.deepEqual(tick({ status: "pending" }), ["Oríllate", "15 m", "Foto Roma", "A la izquierda"]);
  assert.equal(icon.style.transform, "rotate(270deg)");
  g.lang = "en"; assert.equal(tick()[0], "Pull over");
  g.speed = 0; assert.equal(tick()[0], "Get off");
  g.vehicle = "taxi_rosa"; assert.equal(tick()[0], "Get out");
  g.mode = "walk"; g.yaw = Math.PI / 2;
  assert.deepEqual(tick(), ["15 m", "on foot", "Foto Roma", "Ahead"]);
  g.focus.x -= 2; tick(); assert(cue.hidden);
  assert.equal(tick({ status: "active", nextTurn: { direction: "u-turn", distanceM: 0 } })[0], "Now");
  assert.equal(icon.html, arrows.back); assert.equal(icon.style.transform, undefined);
  g.lang = "es"; assert.equal(tick()[0], "Ahora");
});

test("Joining a road and crossing a final plaza point to different places. Turning the camera updates a stationary pin.", t => {
  const { tick, g, icon, writes } = scene(t);
  const destination = { ...pins[0], x: -60, z: 0 };
  const route = { distanceM: 240, points: [{ x: 0, z: 50 }, { x: 0, z: 0 }] };
  assert.deepEqual(tick({ destination, route, walkingM: 50 }), ["50 m", "a pie", destination.name, "Al frente"]);
  g.yaw = Math.PI; assert.equal(tick()[3], "Atrás");
  assert.equal(icon.style.transform, "rotate(180deg)");
  const before = writes(); tick(); assert.equal(writes(), before);
  tick({ walkingM: undefined }); assert.equal(icon.html, arrows.left);
  assert.equal(icon.style.transform, undefined);
  g.yaw = 0;
  assert.deepEqual(tick({ progressM: 225, remainingM: 60 }), ["60 m", "a pie", destination.name, "A la derecha"]);
  assert.equal(icon.style.transform, "rotate(90deg)");
});
