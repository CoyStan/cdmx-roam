// node scripts/test-v32-20-stalls.mjs
// Exercise the real stall geometry, encounter events, saves and layout without a GPU.
import assert from "node:assert/strict";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { createServer } from "vite";

const motion = { matches: false };
globalThis.matchMedia = () => motion;
const vite = await createServer({
  configFile: false, cacheDir: ".cache/vite-20-stalls-test", logLevel: "error",
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true },
});
try {
  const { encounters } = await vite.ssrLoadModule("/src/v2/scenes/encounters.ts");
  const { stops, signs, standModels } = await vite.ssrLoadModule("/src/v2/scenes/stands.ts");
  const { prefs } = await vite.ssrLoadModule("/src/ui/state.ts");
  const models = new Map();
  standModels(models);
  const vertices = [...models.values()].reduce((n, m) => n + m.pos.length / 3, 0);
  const triangles = [...models.values()].reduce((n, m) => n + m.idx.length / 3, 0);
  console.log({ vertices, triangles, models: models.size });
  assert(vertices <= 8607 && triangles <= 6833 && models.size <= 22, "original shared batch budget");
  assert.deepEqual(stops.map(({ x, z, a }) => [x, z, a]), [
    [-32.2, 23.25, -1.4], [3633.29, -576.99, -0.405], [1280.86, 892.12, -1.56], [3875.41, -1909.1, 2.65],
  ]);

  function visit(i, value = null, mobile = true) {
    const stop = stops[i], events = new Map(), draws = new Map(), staff = [];
    const save = { value, blocked: false, cues: 0 };
    globalThis.localStorage = {
      getItem(key) {
        assert.equal(key, "cdmx-calle-v1");
        if (value === "private") throw new Error("Denied");
        return save.value;
      },
      setItem(key, v) {
        assert.equal(key, "cdmx-calle-v1");
        if (save.blocked) throw new Error("Full");
        save.value = v;
      },
    };
    const button = { style: {}, dataset: {}, blur() {}, setAttribute() {} };
    let menu = "", wall = false, shade;
    globalThis.document = {
      createElement: () => button,
      body: { append() {} },
      querySelector: selector => menu && selector.includes(menu) ? {} : null,
    };
    const g = {
      focus: { x: stop.x, y: 0.15, z: stop.z + 2 }, lang: "es", time: "dia", mode: "walk",
      scene: { add(mesh) { shade = mesh; } }, quality: { mobile, tier: "medium" },
      collider: { floor: () => 0.15, sweep: () => wall ? 0.5 : 1 },
      on(name, fn) { assert(!events.has(name)); events.set(name, fn); },
      emit(name) { events.get(name)(); },
      playCue() { save.cues++; },
    };
    const batch = {
      put(id, x, y, z, ...transform) {
        assert(models.has(id), id);
        assert([x, y, z, ...transform].every(Number.isFinite));
        const dx = x - stop.x, dz = z - stop.z;
        draws.set(id, [dx * Math.cos(stop.a) - dz * Math.sin(stop.a), y - 0.15, dx * Math.sin(stop.a) + dz * Math.cos(stop.a)]);
        used++;
      },
    };
    let used = 0;
    const scene = encounters(g, batch, { clear() { staff.length = 0; }, show(...args) { staff.push(args); } });
    assert.equal(events.size, 5);
    function draw(dt = 0, on = true) {
      used = 0;
      draws.clear();
      scene.draw(dt, on);
      assert(used <= [5, 8, 7, 7][i]);
      assert(shade.count <= 6);
      const contacts = [], steam = [];
      scene.contacts((...args) => contacts.push(args));
      scene.light([], [], { push: (...particle) => steam.push(particle) });
      return { contacts, steam, used };
    }
    const block = (panel, obstructed = false) => { menu = panel; wall = obstructed; };
    return { draw, draws, g, button, save, staff, shade, block };
  }

  for (const [i, stop] of stops.entries()) {
    const { g, draw, draws, save, button, staff, shade, block } = visit(i, "-1");
    const initial = draw();
    assert.equal(button.textContent, stop.action[0]);
    assert(!button.hidden && !button.disabled && staff.length === 1);
    const guarded = () => {
      draw();
      assert(button.hidden);
      button.onclick();
      g.emit("action");
      assert.equal(save.cues, 0);
    };
    for (const state of [{ paused: true }, { photo: true }, { action: { kind: "enter" } }, { mode: "drive" }]) {
      const property = Object.keys(state)[0], prev = g[property];
      Object.assign(g, state); guarded(); g[property] = prev;
    }
    for (const panel of ["atlas", "pause", "garage", "credits"]) { prefs.modal = panel; guarded(); }
    prefs.modal = "";
    for (const panel of [".cdmx-tour", ".ms", "dialog[open]", ".sheet"]) { block(panel); guarded(); }
    block("", true); guarded(); block("");
    g.lang = "en"; draw();
    assert.equal(button.textContent, stop.action[1]);
    save.value = String(1 << ((i + 1) % 4)); // another tab finished a different stall
    button.onclick(); g.emit("action");
    assert.equal(save.cues, 1);
    assert.equal(+save.value, (1 << i) | (1 << ((i + 1) % 4)));
    const midway = draw(0.65);
    assert(button.disabled && button.textContent === stop.reply[1] && staff[0][7] > 0);
    if (i === 0) assert(draws.get("axolotl")[1] > 2.3);
    if (i === 1) assert(draws.get("black")[1] > 1 && draws.get("card")[2] > 0);
    if (i === 2) assert(draws.has("ribbon") && draws.get("ladle")[1] > 1.5 && midway.steam.length === 3);
    if (i === 3) assert(!draws.has("rug") && midway.contacts.length === initial.contacts.length - 1);
    g.lang = "es"; g.time = "noche";
    const settled = draw(1.65);
    assert.equal(button.textContent, stop.reply[0]);
    assert(draws.has("board" + i + "1"));
    if (i === 0) assert(draws.get("axolotl")[1] < 2.3);
    if (i === 1) assert(Math.abs(draws.get("card")[2] + 0.11) < 0.001);
    if (i === 2) assert(Math.abs(draws.get("cup")[0] - 1.43) < 0.001 && settled.steam.length === 3);
    if (i === 3) assert(draws.has("rug"));
    draw(2);
    assert(button.hidden);
    g.emit("teleport"); g.emit("action");
    g.focus.x += 50;
    assert.deepEqual(draw(), { contacts: [], steam: [], used: 0 });
    assert(!shade.visible && !staff.length);
    g.focus.x = stop.x; draw();
    assert(button.hidden && draws.has("board" + i + "1"));
    assert.equal(draw(0, false).used, 0);
    assert(!shade.visible && !staff.length);
    const again = visit(i, save.value, false);
    again.draw();
    assert(again.button.hidden && again.staff.length === 2 && again.draws.has("board" + i + "1"));

    // Cast through the real front faces. Merchandise and the draped rug must
    // leave the sign legible, while the solid backing hides it from behind.
    const material = new MeshBasicMaterial(), parts = [];
    for (const [name, xyz] of again.draws) {
      const mesh = new Mesh(models.get(name).geometry(), material);
      mesh.name = name;
      mesh.position.set(...xyz);
      mesh.updateMatrixWorld();
      parts.push(mesh);
    }
    const { x, y } = signs[i];
    const first = side => new Raycaster(new Vector3(x, y, side * 4), new Vector3(0, 0, -side)).intersectObjects(parts)[0];
    assert.equal(first(1).object.name, "board" + i + "1");
    assert(first(-1).point.z < first(1).point.z - 0.04);
    for (const part of parts) part.geometry.dispose();
    material.dispose();
    console.log(stop.action[1], "OK");
  }
  motion.matches = true;
  for (const bad of ["private", "damaged", "31", "15.5", "1e0", "", "0xF", "full"]) {
    const { button, draw, draws, g, save } = visit(0, bad, false);
    save.blocked = bad === "full";
    draw();
    assert(!button.hidden && button.textContent.startsWith("E"));
    g.emit("action"); draw();
    assert(button.disabled && draws.has("board01"));
    g.emit("action"); draw(4);
    assert(button.hidden && save.cues === 1);
    if (!save.blocked && bad !== "private") assert.equal(save.value, "1");
  }
  console.log("Storage recovery, reduced motion and input guards OK");
} finally {
  await vite.close();
}
