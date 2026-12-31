// node scripts/test-atajo-course.mjs
// Use the shipped graph, terrain and collision code without a renderer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const read = id => readFileSync(new URL("../public/" + id, import.meta.url));
const load = id => import(new URL(id + ".ts", src));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (!id.startsWith(".") || !ctx.parentURL?.startsWith(src.href)) return next(id, ctx);
    const url = new URL(id, ctx.parentURL);
    if (!/\.(ts|json)$/.test(url.pathname)) url.pathname += ".ts";
    return { shortCircuit: true, url: url.href };
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith(".json") ? "export default " + text
      : url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});

const { courses, START, FINISH } = await load("atajo/course");
const { pace, luzTimes } = await load("atajo/pace");
const { records } = await load("atajo/records");
const { advanceRun, createRun, outcome, recoveryPose } = await load("atajo/rules");
const { loadGraph, streetAt } = await load("core/graph");
const { World } = await load("world/collide");
const { readTile } = await load("world/terrain");
const { specOf } = await load("drive/catalog");
hooks.deregister();

const { avenue, cut } = courses;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function point(road, s, lane = 0) {
  const p = { ...START };
  road.at(s, lane, p);
  return p;
}
function offset(p, along, side) {
  const dx = Math.sin(p.heading), dz = Math.cos(p.heading);
  return { x: p.x + along*dx - side*dz, z: p.z + along*dz + side*dx };
}

test("Both routes follow contiguous one-way roads and leave a clear braking lane", async () => {
  const oldFetch = globalThis.fetch, world = new World();
  let graph;
  try {
    globalThis.fetch = async id => new Response(read(id));
    graph = await loadGraph();
    await world.load(JSON.parse(read("landmarks/landmarks.json")).heroes);
    for (const cx of [1,2]) for (const cz of [2,3]) world.add(await readTile({ cx, cz, size: 512 }));
  } finally { globalThis.fetch = oldFetch; }
  // Recorded mobile left turn across the two halves of Orizaba.
  const orizaba = "Calle Orizaba", slp = "Calle San Luis Potosí";
  assert.equal(streetAt(graph, 933.9, 1406.21, orizaba, 1.085), slp);
  assert.equal(streetAt(graph, 940.76, 1408.70, slp, 1.88), slp);
  assert.equal(streetAt(graph, 940.76, 1408.70, slp, -2.909), orizaba);
  assert.equal(streetAt(graph, 940.76, 1408.70, slp), orizaba);
  const car = specOf("deportivo");
  for (const [branch, road] of Object.entries(courses)) {
    assert.ok(gap(point(road, 0), START) < .01 && gap(point(road, road.end), FINISH) < .01);
    let previous, street = "Querétaro", i = 0;
    for (let s = 0; s <= road.end + 120; s += .5) {
      const label = branch + " at " + s + " m";
      if (s >= road.turns[i]?.s) street = road.turns[i++].street;
      const name = (street === "Querétaro" || street === "Cuauhtémoc" ? "Avenida " : "Calle ") + street;
      const p = point(road, s);
      const hit = graph.nearest(p.x, p.z, 8, e => e.name === name && e.fwd > 0);
      assert.ok(hit && hit.distance < hit.edge.half, label + " left " + name);
      assert.ok(hit.dx*Math.sin(p.heading) + hit.dz*Math.cos(p.heading) > .5, label + " against traffic");
      if (previous && previous !== hit.edge) assert.equal(previous.b, hit.edge.a, label + " disconnected");
      previous = hit.edge;
      for (const lane of [-1.65, 0, 1.65]) {
        road.at(s, lane, p);
        assert.ok(world.onRoad(p.x, p.z), label + " off the asphalt");
        for (const axle of [car.axles.front, car.axles.rear]) {
          assert.ok(!world.resolve(offset(p, axle, 0), car.width/2, .15), label + " hit a wall");
          for (const side of [-car.axles.face, car.axles.face]) {
            const tyre = offset(p, axle, side);
            assert.ok(world.floor(tyre.x, tyre.z, .15) < .05, label + " on the kerb");
          }
        }
      }
    }
  }
});

test("The shortcut trades distance for corners and rejoins at exactly the same stripe", () => {
  assert.ok(avenue.end - cut.end > 80 && avenue.end - cut.end < 100);
  assert.deepEqual(avenue.turns.map(t => t.direction), ["right", "right", "right"]);
  assert.deepEqual(cut.turns.map(t => t.direction), ["right", "left", "right", "right", "right"]);
  for (const road of [avenue, cut]) {
    assert.ok(road.forkS < 180 && road.end > 1000 && road.end < 1600);
    assert.deepEqual(road.gates.map(g => g.kind), ["grid","branch","route","reunion","route","route","finish"]);
    assert.equal(road.gates[3].s, road.reunionS);
    for (const turn of road.turns) {
      const angle = point(road, turn.s - 18).heading - point(road, turn.s + 18).heading;
      assert.equal(Math.sin(angle) > 0 ? "right" : "left", turn.direction);
    }
  }
  for (const i of [0,3,4,5,6]) {
    const a = avenue.gates[i], b = cut.gates[i];
    assert.ok(gap(a,b) < .001 && Math.abs(a.heading - b.heading) < .001);
  }
  assert.ok(Math.abs((avenue.end - avenue.reunionS) - (cut.end - cut.reunionS)) < .001);
});

test("Swept sub-frame splits and finishes agree across sample rates, including a fast outside line", () => {
  for (const [branch, road] of Object.entries(courses)) {
    for (const hz of [15,30,60,120]) for (const lane of [0,-1.65,1.65]) {
      const speed = lane === 0 ? 23.73 : 67.43;
      const p = point(road, 0, lane), run = createRun(p);
      for (let tick = 1; tick <= Math.ceil(road.end / speed * hz) + 1; tick++) {
        const now = tick/hz;
        road.at(speed*now, lane, p);
        advanceRun(run, p, now);
        assert.ok(!run.wrong);
        if (speed*now < road.forkS) assert.equal(run.branch, null);
      }
      assert.equal(run.branch, branch);
      assert.equal(run.next, road.gates.length);
      // Offset wheel tracks turn with the interpolated nose of the car.
      // At the shared stripe this moves their centres by up to 4.4 cm.
      const tolerance = lane ? .001 : 1e-7;
      assert.ok(Math.abs(run.split - road.reunionS/speed) < tolerance);
      assert.ok(Math.abs(run.finish - road.end/speed) < tolerance);
      const scored = { ...run };
      advanceRun(run, point(road, road.end - 1), run.elapsed + 1);
      advanceRun(run, point(road, road.end + 1), run.elapsed + 2);
      assert.deepEqual(run, scored);
    }
  }
});

// Two-metre steps leave enough resolution to reverse through a gate.
function travel(run, road, start, end) {
  const step = Math.sign(end - start) * 2;
  for (let s = start; step*(end-s) > 0; s += step) {
    advanceRun(run, point(road, s), run.elapsed + .1);
  }
  advanceRun(run, point(road, end), run.elapsed + .1);
}

test("An overshot fork can be backed up and retaken on the other street", () => {
  const run = createRun();
  travel(run, avenue, 0, 212);
  assert.equal(run.branch, "avenue");
  travel(run, avenue, 212, 140);
  assert.equal(run.branch, null);
  travel(run, cut, 140, cut.end + 2);
  assert.equal(run.branch, "cut");
  assert.ok(run.split > 0 && run.finish > run.split);
  assert.deepEqual(createRun(), { x: START.x, z: START.z, elapsed: 0, branch: null,
    next: 0, finish: null, split: null, wrong: false, retreat: 0, missed: null, s: 0 });
});

test("Backing up immediately after a rescue can change either fork without earning a free gate", () => {
  for (const [branch, other] of [["avenue","cut"],["cut","avenue"]]) {
    const road = courses[branch], run = createRun();
    assert.equal(recoveryPose(run,0).s,0);
    travel(run, road, 0, 236);
    const safe = run.s;
    travel(run, road, 236, 219);
    assert.ok(run.wrong);
    const home = recoveryPose(run,safe);
    assert.equal(run.branch,branch);
    assert.equal(run.next,2);
    // Start the reverse from the actual lateral offset, not the road centre.
    Object.assign(run,{x:home.x,z:home.z,s:home.s,wrong:false,retreat:0,missed:null});
    for (let s=home.s-.15; s>141; s-=.15) {
      advanceRun(run,point(road,s,-1.15),run.elapsed+1/60);
    }
    assert.equal(run.branch,null);
    assert.equal(run.next,1);
    travel(run,courses[other],141,246);
    assert.equal(run.branch,other);
    assert.equal(run.next,2);
    assert.ok(!run.wrong);
    assert.equal(run.split,null);
    travel(run,courses[other],246,courses[other].end+2);
    assert.ok(run.finish > run.split && run.split > 0);
  }
});

test("A driver must return to a missed gate and cross it in the correct direction", () => {
  for (const road of [avenue, cut]) {
    const run = createRun(), g = road.gates[2];
    travel(run, road, 0, g.s - 4);
    for (const d of [-3,3]) advanceRun(run, offset(g, d, g.half + .4), run.elapsed + .2);
    assert.equal(run.next, 2);
    assert.ok(run.wrong);
    travel(run, road, g.s + 4, road.reunionS + 5);
    assert.equal(run.split, null);
    assert.equal(run.next, 2);
    travel(run, road, road.reunionS + 5, g.s - 4);
    assert.equal(run.next, 2);
    travel(run, road, g.s - 4, road.end + 1);
    assert.ok(run.finish > run.split && run.split > 0 && !run.wrong);
  }
});

test("Missing Orizaba never shows the finish on a backwards approach", () => {
  for (const road of [avenue, cut]) {
    const g = road.gates.at(-2), run = createRun();
    travel(run, road, 0, g.s - 5);
    for (const d of [-3, 3]) advanceRun(run,offset(g,d,g.half+.4),run.elapsed+.2);
    travel(run,road,g.s+5,g.s+42);
    assert.ok(run.wrong);
    travel(run,road,g.s+42,g.s-2);
    assert.ok(run.wrong, "the missed gate still needs a forward approach");
    assert.equal(run.missed,g);
    assert(gap(run.missed.approach,point(road,g.s-16)) < .01);
    assert.equal(run.next,5);
    assert(!run.finish);
    travel(run,road,g.s-2,g.s-18);
    assert.ok(run.wrong, "turn around before following the finish straight");
    travel(run,road,g.s-18,g.s+2);
    assert.ok(!run.wrong);
    assert.equal(run.next,6);
    travel(run,road,g.s+2,road.end+1);
    assert.ok(run.finish);
  }
});

test("Running back along Coahuila calls for a U-turn even between gates", () => {
  for (const road of [avenue, cut]) {
    const run = createRun(), start = road.gates[4].s + 135;
    travel(run,road,0,start);
    travel(run,road,start,start-2);
    assert(!run.wrong,"allow a short adjustment");
    travel(run,road,start-2,start-25);
    assert(run.wrong);
    travel(run,road,start-25,start-21);
    assert(!run.wrong,"return to normal directions when moving forward again");
  }
});

test("Pausing, reversing, resets, invalid samples and a shortcut to the finish earn no free gates", () => {
  const run = createRun(), grid = cut.gates[0];
  travel(run, cut, 0, grid.s - 2);
  const paused = { ...run };
  for (const time of [run.elapsed, run.elapsed - 1, Infinity, NaN]) advanceRun(run, offset(grid, 2, 0), time);
  advanceRun(run, { x: NaN, z: 0 }, run.elapsed + .1);
  assert.deepEqual(run, paused);
  advanceRun(run, offset(grid, 25, 0), run.elapsed + .1);
  assert.ok(run.wrong);
  travel(run, cut, grid.s + 25, grid.s - 2);
  assert.equal(run.next, 0);
  travel(run, cut, grid.s - 2, grid.s + 2);
  assert.equal(run.next, 1);
  travel(run, cut, cut.end - 6, cut.end + 2);
  assert.equal(run.next, 1);
  assert.equal(run.split, null);
  assert.equal(run.finish, null);
  assert.ok(run.wrong);
});

test("The same displayed hundredth is a tie", () => {
  assert.equal(outcome(62.314, 62.306), "tie");
  assert.equal(outcome(62.304, 62.306), "win");
  assert.equal(outcome(62.306, 62.304), "loss");
});

test("Luz rolls continuously through both stripes at the times shown on the slip", () => {
  const p = {s:0, speed:0, acceleration:0};
  pace(0,p);
  assert.equal(p.speed,0);
  assert.ok(p.s > 3 && p.s < 7);
  for (const hz of [15,30,60,120]) {
    pace(0,p);
    for (let i = 1; i <= hz*65; i++) {
      const before = {...p};
      pace(i/hz,p);
      assert.ok(p.s >= before.s && p.s - before.s <= 41/hz+.001);
      assert.ok(Math.abs(p.speed-before.speed) <= 16.3/hz);
      assert.ok(Number.isFinite(p.acceleration));
    }
    assert.equal(p.speed,0);
    assert.ok(p.s > cut.end+75 && p.s <= cut.end+79);
  }
  for (const [time,s] of [[luzTimes.split,cut.reunionS],[luzTimes.finish,cut.end]]) {
    pace(time,p);
    assert.ok(Math.abs(p.s-s)<.01, JSON.stringify({time,s,p}));
  }
  assert.ok(luzTimes.finish>45 && luzTimes.finish<90);
});

const rootKey = "cdmx-atajo-v1-deportivo-manual-";
function storage(t) {
  const old = Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const legacy = [["cdmx-turno-v1",'{"paid":120}'],["cdmx-stories-v1",'{"done":["taxi"]}'],
    ["cdmx-fotoroma-v1","older album"],["cdmx-turno-foto-v1","saved photo"]];
  const disk = new Map(legacy);
  const store = { disk, reads:0, writes:0, blocked:false, full:false,
    getItem(key) {
      ++this.reads;
      if (this.blocked) throw new Error("private browsing");
      return disk.get(key) ?? null;
    },
    setItem(key,value) {
      ++this.writes;
      if (this.blocked || this.full) throw new Error("storage unavailable");
      this.before?.(key);
      assert.ok(key.startsWith(rootKey));
      disk.set(key,value);
    },
  };
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:store});
  t.after(() => {
    if (old) Object.defineProperty(globalThis,"localStorage",old);
    else delete globalThis.localStorage;
    for (const [key,value] of legacy) assert.equal(disk.get(key),value);
    assert.ok(disk.size <= legacy.length + 4);
  });
  return store;
}

test("Each road keeps a finish and its own split as a pair, even on ties and slower laps", t => {
  const store = storage(t), a = records("avenue"), b = records("cut");
  assert.equal(store.reads,0);
  assert.equal(a.best(),undefined);
  const first = {finish:52.75,split:25.41}, improved = {finish:49.66,split:25.9};
  assert.ok(a.save(first).record);
  assert.equal(store.writes,2);
  assert.equal(b.best(),undefined);
  for (const finish of [52.746,52.75,52.754,52.76,78]) {
    assert.ok(!a.save({finish,split:19}).record);
    assert.deepEqual(a.best(),first);
  }
  assert.equal(store.writes,2);
  assert.ok(b.save({finish:51,split:20}).record);
  const next = a.save(improved);
  assert.deepEqual(next.previous,first);
  assert.equal(next.sessionOnly,false);
  assert.deepEqual(records("avenue").best(),improved);
  assert.deepEqual(records("cut").best(),{finish:51,split:20});
  assert.ok(!a.save(first).record);
  assert.equal(store.writes,6);
});

test("Corrupt data, blocked origins, full quota and overlapping tabs do not replace a faster run", t => {
  const store = storage(t), key = rootKey+"cut";
  for (const bad of ["NaN","0","-1","102.3","x","1e11","99999999999999","1".repeat(99),"86399998639999"]) {
    store.disk.set(key,bad);
    assert.equal(records("cut").best(),undefined,bad);
  }
  const a = records("cut");
  for (const [finish,split] of [[35,34],[NaN,20],[Infinity,25],[-1,4],[86400,42],[48,Infinity],[45,-22]]) {
    assert.equal(a.save({finish,split}).record,false);
  }
  assert.equal(store.writes,0);
  store.blocked = true;
  assert.ok(a.save({finish:61,split:28}).sessionOnly);
  assert.deepEqual(a.best(),{finish:61,split:28});
  store.blocked = false;
  store.full = true;
  assert.ok(a.save({finish:55,split:29}).sessionOnly);
  assert.equal(records("cut").best(),undefined);
  store.full = false;
  assert.ok(a.save({finish:54,split:24}).record);
  store.disk.set(key,"broken");
  assert.deepEqual(records("cut").best(),{finish:54,split:24});
  const rival = {finish:48.1,split:23.75};
  store.before = () => { store.before = null; records("cut").save(rival); };
  const stale = a.save({finish:49.2,split:22});
  assert.equal(stale.record,false);
  assert.deepEqual(stale.best,rival);
  assert.deepEqual(records("cut").best(),rival);
});
