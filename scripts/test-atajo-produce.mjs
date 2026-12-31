// node scripts/test-atajo-produce.mjs
// Exercise the race car and the actual market batch without a renderer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { Matrix4, Scene, Vector3 } from "three";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url), motion = { matches: false };
globalThis.matchMedia = () => motion;
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) id += ".ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href)) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { createProduce } = await import("../src/atajo/produce.ts");
const { paintRoad } = await import("../src/atajo/paint.ts");
const { courses } = await import("../src/atajo/course.ts");
const { advance, createBody, STEP } = await import("../src/drive/body.ts");
const { vehicleOf } = await import("../src/drive/catalog.ts");
hooks.deregister();
delete globalThis.matchMedia;

const car = vehicleOf("deportivo"), gas = { throttle: 1, brake: 0, steer: 0, handbrake: false };
const start = {}, end = {};
courses.avenue.at(300, 0, start);
courses.avenue.at(400, 0, end);
const heading = Math.atan2(end.x - start.x, end.z - start.z), fx = Math.sin(heading), fz = Math.cos(heading);
function body(s, lane, speed) {
  const b = createBody(start.x + fx * (s - 300) - fz * lane, start.z + fz * (s - 300) + fx * lane, heading);
  b.vx = fx * speed; b.vz = fz * speed; b.forward = speed;
  return b;
}
function create(t, mobile = false) {
  const g = { scene: new Scene(), focus: new Vector3(start.x, 0, start.z), quality: { mobile, tier: mobile ? "low" : "high" } };
  const stage = createProduce(g), mesh = g.scene.children[0];
  t.after(() => { motion.matches = false; stage.dispose(); });
  return { ...stage, mesh, g };
}
function triangles(mesh, instances) {
  return instances.reduce((n, [, id]) => n + mesh.getGeometryRangeAt(id).count / 3, 0);
}
function snapshot(mesh) {
  const result = [], m = new Matrix4();
  for (let i = 0; i < mesh.instanceCount; i++) if (mesh.getVisibleAt(i)) {
    mesh.getMatrixAt(i, m);
    assert(m.elements.every(Number.isFinite));
    result.push([i, mesh.getGeometryIdAt(i), ...m.elements]);
  }
  return result;
}

test("clear openings, grazing and ploughing give progressively different outcomes on both sides", t => {
  const stage = create(t);
  function pass(from, to, lane) {
    stage.reset();
    const b = body(from, lane, 55), events = [];
    for (let i = 0; i < 480; i++) {
      advance(b, car.spec, car.topKmh / 3.6, gas);
      const before = b.forward, hit = stage.step(b);
      if (hit) events.push(hit);
      assert(b.forward > 0 && b.forward <= before);
      stage.update(STEP);
      if ((b.x - start.x) * fx + (b.z - start.z) * fz >= to - 300) return { events, speed: b.forward };
    }
    assert.fail("the load stopped the car");
  }
  for (const [from, to, side, kind] of [[307, 338, 1, 1], [351, 386, -1, 2]]) {
    const clear = pass(from, to, side * 2.15), nick = pass(from, to, side * 2.06), deep = pass(from, to, 0);
    assert.deepEqual(clear.events, []);
    assert.deepEqual(nick.events, [kind]);
    assert.deepEqual(deep.events, [kind]);
    assert(nick.speed < clear.speed && nick.speed > .94 * clear.speed);
    assert(deep.speed < .7 * clear.speed && deep.speed > .25 * clear.speed);
  }
  assert.deepEqual(pass(307, 386, 0).events, [1, 2]);
  // The unloading area is visible on the pavement too. Test the line that
  // used to clear the whole slalom and the gap by the shop door.
  for (const lane of [-5.8, -6.25, -7.38, -8.4, -9.46]) {
    const bypass = pass(307, 338, lane);
    assert.deepEqual(bypass.events, [1], "unloading at " + lane);
    assert(bypass.speed < 48, "outside cut at " + lane);
  }
  assert.deepEqual(pass(307, 338, -10.38).events, [], "keep clear of the facade");
});

test("a reverse strike preserves direction, slip and heading and clears the stack once", t => {
  const stage = create(t), b = body(333.9, .7, -7);
  b.slip = 1; b.vx -= fz; b.vz += fx;
  const before = { ...b };
  assert.equal(stage.step(b), 1);
  const keep = b.forward / before.forward;
  assert(keep > .7 && keep < 1);
  for (const key of ["slip", "vx", "vz"]) assert(Math.abs(b[key] / before[key] - keep) < 1e-8);
  for (const key of ["x", "z", "heading", "yaw"]) assert.equal(b[key], before[key]);
  const struck = { ...b };
  assert.equal(stage.step(b), 0);
  assert.deepEqual(b, struck);
  stage.reset();
  assert.equal(stage.step(b), 1);
});

test("debris tumbles, settles, then resets to the same batch on a rematch", t => {
  const stage = create(t), original = snapshot(stage.mesh);
  function strike(calm) {
    motion.matches = calm;
    const b = body(314, 0, 45);
    assert.equal(stage.step(b), 1);
    stage.update(.1);
    return b.forward;
  }
  const fast = strike(false), airborne = snapshot(stage.mesh);
  assert(airborne.length > original.length);
  stage.update(2);
  const settled = snapshot(stage.mesh);
  assert.notDeepEqual(settled, airborne);
  stage.update(.2);
  assert.deepEqual(snapshot(stage.mesh), settled);
  stage.reset();
  assert.deepEqual(snapshot(stage.mesh), original);
  assert.equal(strike(true), fast);
  const calm = snapshot(stage.mesh);
  // Only the empty base stays in reduced motion, no extra pieces.
  assert.equal(calm.length, original.length);
  assert(triangles(stage.mesh, calm) < triangles(stage.mesh, original));
  for (let i = 1; i < calm.length; i++) {
    const [, id] = calm[i];
    if (id !== original[i][1]) assert.equal(stage.mesh.getGeometryRangeAt(id).count, 60 * 3);
  }
  stage.update(.4);
  assert.deepEqual(snapshot(stage.mesh), calm);
});

test("intact crates take one instance per stack, simplified fruit keeps the same physics", t => {
  const high = create(t), low = create(t, true);
  const base = snapshot(high.mesh);
  assert.equal(base.length, 67);
  assert.deepEqual(snapshot(low.mesh), base);
  assert(triangles(high.mesh, base) <= 36000);
  assert(triangles(low.mesh, base) < .72 * triangles(high.mesh, base));
  const a = body(314, 0, 45), b = { ...a };
  for (const frame of [0, .016, .075, .25, 1.4, .3]) {
    assert.equal(high.step(a), low.step(b));
    assert.deepEqual(a, b);
    high.update(frame);
    low.update(frame);
    assert.deepEqual(snapshot(high.mesh), snapshot(low.mesh));
  }
  assert(snapshot(low.mesh).length > base.length);
  low.reset();
  assert.deepEqual(snapshot(low.mesh), base);
});

test("one local batch culls far from Querétaro and releases geometry and material", t => {
  const { g, mesh, update } = create(t);
  assert(mesh.isBatchedMesh && mesh.visible);
  assert.equal(g.scene.children.length, 1);
  g.focus.set(0, 0, 0);
  update(.1);
  assert(!mesh.visible);
  let freed = 0;
  for (const item of [mesh.geometry, mesh.material]) item.addEventListener("dispose", () => freed++);
  t.after(() => { assert.equal(freed, 2); assert.equal(g.scene.children.length, 0); });
});

test("both lines lead to a raised finish visible from Orizaba without leaking geometry", () => {
  const g = { scene:new Scene(), collider:{floor:()=>0} };
  const ink = paintRoad(g);
  assert.equal(g.scene.children.length,1);
  const mesh = g.scene.children[0], geometry = mesh.geometry, attr = geometry.attributes.position;
  for (const [branch,road] of Object.entries(courses)) {
    ink.reset();
    for (let s=0; s<road.end; s+=6) {
      ink.update({branch:s < road.forkS+20 ? null : branch,s});
      const n=geometry.drawRange.count;
      assert(n<=attr.count && n%3===0);
      let high=0;
      for(let i=0;i<n;i++) {
        const y=attr.getY(i);
        assert(Number.isFinite(attr.getX(i)+attr.getZ(i)+y));
        if(y>4.3)high++;
      }
      if(road.end-s < 268) assert(high>300, "finish spans the road from the final bend");
      if(road.end-s > 310) assert.equal(high,0, "leave the reunion clear");
    }
    ink.hide();
    assert.equal(mesh.visible,false);
  }
  ink.dispose();
  assert.equal(g.scene.children.length,0);
});
