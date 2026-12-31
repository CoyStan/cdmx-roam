// Focused offline checks. No game or score service needs to be running.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { Scene, Vector3 } from "three";
import { build, createServer } from "vite";

const files = ["world/c_-1_2.bin", "world/c_-1_3.bin", "world/graph.bin"];
const config = { configFile: false, cacheDir: ".cache/vite-26-delivery", logLevel: "error" };
const server = await createServer({
  ...config, server: { middlewareMode: true, hmr: false, watch: null },
  define: { __ASSET_HASHES__: JSON.stringify(Object.fromEntries(files.map(k => [k, "test"]))) },
  optimizeDeps: { noDiscovery: true },
});
const load = file => server.ssrLoadModule("/src/" + file + ".ts");
const { BICI_START, createBici } = await load("v2/bici/index");
const { at, project, gates, zone, seconds } = await load("v2/bici/course");
const { Lap } = await load("v2/bici/lap");
const { record } = await load("v2/bici/score");
const { flowers } = await load("v2/bici/flowers");
const { World } = await load("world/collide");
const { readTile } = await load("world/terrain");
const { loadGraph } = await load("core/graph");
const { lanePose } = await load("drive/place");

globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
const collider = new World(), graph = await loadGraph();
for (const cz of [2, 3]) collider.add(await readTile({ cx: -1, cz, size: 512 }));
globalThis.fetch = () => assert.fail("unexpected request");
const start = lanePose({ graph }, BICI_START.x, BICI_START.z, 60, BICI_START.heading);
assert.ok(start && project(start).offset < 1 && project(start).s < 1);
assert.ok(Math.cos(start.heading - BICI_START.heading) > .99);
const end = gates.at(-1).s + zone;
for (let s = 0; s <= end; s++) {
  const p = at(s);
  const near = graph.nearest(p.x, p.z, 2, e => e.name === "Avenida México");
  assert.ok(near && near.distance <= 1 && near.edge.fwd, "lane at " + s);
  assert.ok(collider.onRoad(p.x, p.z), "asphalt at " + s);
  assert.ok(!collider.resolve({ ...p }, .82, .15), "clear at " + s);
  assert.ok(Math.abs(project(p).s - s) < .001);
}
console.log("PASS lane spawn, one-metre collision and street samples", start, gates.map(({ name, s }) => [name, at(s)]));

function bike() {
  return {
    mode: "drive", vehicle: "ecobici", heading: start.heading,
    focus: new Vector3(start.x, 0, start.z), speed: 8, input: { gas: 1, brake: 0, y: 0 },
  };
}
// A sub-step crossing the entry line must not earn its full distance.
{
  const g = bike(), line = gates[0].s - zone;
  const a = at(line - .3), b = at(line + .1);
  g.focus.set(a.x, 0, a.z);
  g.heading = Math.atan2(b.x - a.x, b.z - a.z);
  const lap = new Lap(g);
  g.input.gas = 0;
  g.focus.set(b.x, 0, b.z);
  lap.tick(g, .05);
  assert.ok(Math.abs(lap.coast - .1) < .001, "gold zone entry " + lap.coast);
}
function run(skip, bump = false) {
  const g = bike(), lap = new Lap(g);
  if (bump) lap.bump();
  let result;
  for (let i = 1; !result && i < 3000; i++) {
    const p = at(i * .4);
    g.focus.set(p.x, 0, p.z);
    g.heading = p.heading;
    g.input.gas = skip.includes(lap.index) || lap.distance > zone ? 1 : 0;
    result = lap.tick(g, .05);
  }
  return { result, score: lap.score, delivered: lap.delivered, elapsed: seconds - lap.remaining };
}
const win = run([]);
assert.equal(win.result, "won");
assert.equal(win.score, 750);
assert.ok(win.elapsed > 120 && win.elapsed < 180);
assert.equal(run([], true).score, 725);
assert.equal(run([1,3]).result, "won");
assert.equal(run([1,3,5]).result, "missed");
assert.equal(run([0,1,2,3,4,5]).delivered, 0);
for (const cheat of [g => g.focus.set(0,0,0), g => g.focus.y = 1, g => g.input.jump = true,
  g => g.vehicle = "taxi_rosa", g => g.mode = "walk", g => g.speed = NaN]) {
  const g = bike(), lap = new Lap(g);
  cheat(g);
  assert.equal(lap.tick(g, .05), "interrupted");
}
const still = bike(), late = new Lap(still);
assert.equal(late.tick(still, seconds), "late");
console.log("PASS coasting, collisions, timeout, interruptions and missed gates", win);

const values = new Map([["cdmx-bici-v1", "☹"], ["cdmx-bici-v1-backup", "9e8"]]);
globalThis.localStorage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
assert.equal(record(), 0);
assert.equal(record(575), 575);
values.set("cdmx-bici-v1", "{");
values.set("cdmx-bici-v1-backup", "725");
assert.equal(record(600), 725);
assert.equal(values.get("cdmx-bici-v1"), "725");
globalThis.localStorage = { getItem() { throw Error(); }, setItem() { throw Error(); } };
assert.equal(record(750), 750);
assert.equal(record(), 750);
console.log("PASS invalid saves, second tab, corrupt primary, blocked storage");

const handlers = new Map();
const g = { ...bike(), scene: new Scene(), collider, on(type, fn) { handlers.set(type, fn); } };
const display = flowers(g), lap = new Lap(g);
const group = g.scene.children[0];
let freed = 0;
for (const part of group.children) part.geometry.addEventListener("dispose", () => freed++);
group.children[0].material.addEventListener("dispose", () => freed++);
let prior = Infinity;
for (lap.index = 0; lap.index < gates.length; lap.index++) {
  lap.delivered = lap.index;
  display.update(lap);
  const n = group.children[0].geometry.drawRange.count;
  assert.ok(n > 0 && n < prior);
  prior = n;
}
display.dispose();
assert.equal(freed, 4);
assert.equal(g.scene.children.length, 0);
let busy = true;
const bici = createBici(g, { busy: () => busy });
assert.equal(await bici.start(), false);
busy = false;
const pending = bici.start();
assert.ok(bici.active());
const duplicate = bici.start();
handlers.get("sheet")("garage");
assert.equal(bici.active(), false);
assert.equal(await duplicate, false);
assert.equal(await pending, false);
bici.dispose();
assert.equal(await bici.start(), false);
assert.equal(bici.active(), false);
await server.close();
console.log("PASS load depletion, GPU disposal, busy, pending cancel, repeat start, dispose");

const { output } = await build({ ...config, publicDir: false, build: {
  target: "es2022", write: false, minify: true,
  rolldownOptions: { input: "src/v2/bici/index.ts", external: ["three"], preserveEntrySignatures: "strict" },
} });
const size = output.map(o => [o.fileName, gzipSync(o.code ?? o.source).length]);
assert.ok(size.filter(([name]) => name.endsWith(".js")).length >= 2);
assert.ok(size.reduce((sum, [, bytes]) => sum + bytes, 0) < 30 * 1024);
console.log("PASS lazy entry and gzip limit (Three shared)", size);
