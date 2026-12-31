// node scripts/test-segunda-bay.mjs
// The bakery launch uses the real street, pavement and ambient parking system.
// No moving drivers here. Both cross streets still require a look in play.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";
import { PerspectiveCamera } from "three";

const src = new URL("../src/", import.meta.url);
const load = id => import(new URL(id + ".ts", src));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id))
      id += existsSync(new URL(id + ".ts", ctx.parentURL)) ? ".ts" : "/index.ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { BAKERY_BAY: start, inLoadingBay } = await load("world/orizaba");
const { World } = await load("world/collide");
const { Placer, KINDS, STRIDE } = await load("world/furniture-place");
const { loadGraph } = await load("core/graph");
const { readTile } = await load("world/terrain");
const { readPack } = await load("core/pack");
const { specOf } = await load("drive/catalog");
const { createTraffic } = await load("drive/traffic");
const { Car } = await load("drive/fleet");
hooks.deregister();

const world = new World(), tiles = new Map(), fetch = globalThis.fetch;
let graph, fleetMeta;
try {
  globalThis.fetch = async path => new Response(readFileSync(new URL("../public/" + path, import.meta.url)));
  graph = await loadGraph();
  for (const cz of [2, 3]) {
    const chunk = await readTile({ cx: 1, cz, size: 512 });
    tiles.set(cz, chunk);
    world.add(chunk);
  }
  fleetMeta = (await readPack("vehicles/fleet.bin")).meta;
} finally { globalThis.fetch = fetch; }
const dx = Math.sin(start.heading), dz = Math.cos(start.heading);
const at = (s, right = 0) => ({ x: start.x + dx*s - dz*right, z: start.z + dz*s + dx*right });
const local = (x, z) => [(x-start.x)*dx + (z-start.z)*dz, (z-start.z)*dx - (x-start.x)*dz];
const coupe = specOf("deportivo"), sedan = specOf("sedan"), end = 200;
const launch = fleetMeta.deportivo;
const stalls = [];
for (const { x, z, data: d } of tiles.values()) for (let i = 0; i < d.cs.length; i++) {
  const px = x + d.cp[i*2]/50, pz = z + d.cp[i*2+1]/50;
  const [s, r] = local(px, pz);
  stalls.push({ x: px, z: pz, s, r, heading: d.cr[i]*2*Math.PI/65536 });
}

test("Only the bakery side of Orizaba is held, with room beyond the 200 m mark", t => {
  let held = 0, opposite = 0;
  for (const { x, z, s, r } of stalls) {
    const onPath = s >= 0 && s <= end && Math.abs(r) < 2;
    assert.equal(inLoadingBay(x, z), onPath, `parking at ${x}, ${z}`);
    if (onPath) held++;
    if (s > 0 && s < end && r < -4 && r > -6) opposite++;
  }
  assert.equal(held, 23);
  assert(opposite > 10);
  const next = stalls.filter(b => b.s > end && Math.abs(b.r) < 2).sort((a,b) => a.s - b.s)[0];
  const angle = next.heading - start.heading;
  const tail = -fleetMeta.sedan.lo[2] * Math.cos(angle) + fleetMeta.sedan.hi[0] * Math.abs(Math.sin(angle));
  const margin = next.s - end - launch.hi[2] - tail;
  assert(margin > 19);
  t.diagnostic(`Next bay at +${next.s.toFixed(2)} m. A sedan leaves ${margin.toFixed(2)} m nose clearance at +200 m.`);
});

test("Both sides of both axles stay on asphalt beside a lane-centred sedan", t => {
  let minDisc = Infinity, minMirror = Infinity;
  for (let i = 0; i <= end*10; i++) {
    const s = i / 10, p = at(s);
    const road = graph.nearest(p.x, p.z, 4, e => e.name === "Calle Orizaba");
    assert(road && road.edge.fwd === 1 && road.edge.back === 0 && road.dz > 0);
    const offset = (p.z-road.z)*road.dx - (p.x-road.x)*road.dz;
    const skew = Math.abs(dx*road.dz - dz*road.dx);
    const radius = coupe.width/2 + .03;
    minDisc = Math.min(minDisc, offset - (launch.hi[2]-radius)*skew - radius - (sedan.width/2+.03));
    minMirror = Math.min(minMirror, offset - launch.hi[2]*skew - launch.hi[0] - fleetMeta.sedan.hi[0]);
    for (const axle of [coupe.axles.front, coupe.axles.rear]) {
      assert(!world.resolve(at(s+axle), radius, .15));
      for (const side of [-1, 1]) {
        // driving.ground samples a little inboard of the rendered wheels.
        for (const track of [coupe.width/2-.15, coupe.axles.face]) {
          const wheel = at(s+axle, track*side);
          assert(world.floor(wheel.x, wheel.z, .15) < .05, `kerb at +${s} m, axle ${axle}, side ${side}`);
        }
      }
    }
  }
  assert(minDisc > .35 && minMirror > .24);
  t.diagnostic(`A centred sedan leaves ${minDisc.toFixed(2)} m at the collision discs and ${minMirror.toFixed(2)} m at the mirrors.`);
});

test("Streamed parking and street furniture keep the run open and the median occupied", async () => {
  const g = {
    graph, collider: world, chunks: { list: tiles, onAdd: [], onRemove: [] }, mode: "drive", focus: at(0),
    quality: { tier: "high", traffic: 0 }, camera: new PerspectiveCamera(), on() {},
  };
  const { props } = JSON.parse(readFileSync(new URL("../public/landmarks/landmarks.json", import.meta.url)));
  const placer = new Placer(g, props);
  let buckets = 0;
  for (const chunk of tiles.values()) {
    const block = placer.build(chunk);
    for (let i = 0; i < block.n; i++) {
      const [s, r] = local(block.data[i*STRIDE], block.data[i*STRIDE+2]);
      if (s < 0 || s > end + launch.hi[2]) continue;
      const type = KINDS[block.kind[i]].models;
      assert(Math.abs(r) > launch.hi[0] + .3, `${type} on the line at +${s} m`);
      if (type === "bucket" && r < -4 && r > -6) buckets++;
    }
  }
  assert.equal(buckets, 2);

  // Keep real Car.reach and park() decisions. Only the renderer and moving
  // traffic are absent. Move the focus to exercise the streaming radius.
  const kinds = {};
  for (const [id, { lo, hi }] of Object.entries(fleetMeta)) {
    kinds[id] = { id, width: Math.min(specOf(id).width, hi[0]-lo[0]), length: hi[2]-lo[2],
      nose: hi[2], tail: lo[2], discs: [] };
  }
  const fleet = {
    kinds, cars: new Set(), commit() {}, quads: { end() {} },
    add(id, state) {
      const car = new Car(kinds[id], this.cars.size, state);
      this.cars.add(car);
      return car;
    },
    remove(car) { this.cars.delete(car); },
  };
  const traffic = await createTraffic(g, fleet);
  let hasMedian = false, hasNext = false;
  for (let s = 0; s <= end; s += 25) {
    g.focus = at(s);
    traffic.update(.5);
    for (const car of fleet.cars) {
      const [f, r] = local(car.x, car.z);
      if (f >= 0 && f <= end) {
        assert(Math.abs(r) > 2, `parked ${car.kind.id} at +${f} m`);
        if (r < -4 && r > -6) hasMedian = true;
      }
      if (f > end && f < end+25 && Math.abs(r) < 1) hasNext = true;
    }
  }
  assert(hasMedian && hasNext);
});
