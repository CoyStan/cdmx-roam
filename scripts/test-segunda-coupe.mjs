// node scripts/test-segunda-coupe.mjs [alternate coupe.ts]
// Exercise both meshes the fleet actually dresses, including the split
// vertices on the scan, wheel channels and the remaining batch allowance.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { transformSync } from "rolldown/utils";
import { BufferAttribute, BufferGeometry, Vector3 } from "three";

const coupe = new URL("../src/drive/coupe.ts", import.meta.url);
const fleet = new URL("../src/v2/vehicles/cdmx_traffic_variants.ts", import.meta.url);
const hooks = registerHooks({
  load(url, ctx, next) {
    if (url !== coupe.href && url !== fleet.href) return next(url, ctx);
    const file = url === coupe.href ? process.argv[2] ?? coupe : fleet;
    const source = transformSync(new URL(url).pathname, readFileSync(file, "utf8")).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { finishCoupe, COUPE_FINISH } = await import(coupe);
const { fitPlates, PLATE, finishShader } = await import(fleet);
hooks.deregister();

const bytes = gunzipSync(readFileSync(new URL("../public/vehicles/fleet.bin", import.meta.url)));
const start = bytes.readUInt32LE(0) + 4;
const { arrays, meta } = JSON.parse(bytes.toString("utf8", 4, start));
function packed(key, offset, count) {
  const [type, base, length] = arrays[key];
  const Storage = { int8: Int8Array, int16: Int16Array, uint16: Uint16Array }[type];
  return new Storage(bytes.buffer, bytes.byteOffset + start + base, length).slice(offset, offset + count);
}
function mesh(level) {
  const [v, n, i, count] = meta.deportivo.lods[level];
  const geometry = new BufferGeometry();
  const pos = Float32Array.from(packed("pos", v*3, n*3), x => x / 2000);
  geometry.setIndex(new BufferAttribute(packed("idx", i, count), 1));
  geometry.setAttribute("position", new BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new BufferAttribute(packed("nor", v*4, n*4), 4, true));
  geometry.setAttribute("uv", new BufferAttribute(packed("uv", v*2, n*2), 2, true));
  geometry.setAttribute("hub", new BufferAttribute(packed("hub", v*4, n*4), 4));
  return geometry;
}
const point = (attr, i) => new Vector3().fromBufferAttribute(attr, i);
const face = (a, b, c) => a.clone().sub(b).cross(c.clone().sub(b)).normalize();

for (const level of [0, 1]) test("Deportivo LOD " + level + " keeps its silhouette, rig and continuous lip", () => {
  const raw = mesh(level), geo = raw.clone(), original = raw.attributes;
  finishCoupe(geo);
  const { position, normal, hub, uv } = geo.attributes;
  assert.deepEqual(geo.index.array, raw.index.array);
  assert.deepEqual(uv.array, original.uv.array);
  assert.equal(position.count, original.position.count);
  raw.computeBoundingBox();
  geo.computeBoundingBox();
  assert.deepEqual(geo.boundingBox, raw.boundingBox);
  const lifted = new Set(), split = new Map();
  let peak = 0, glass = 0;
  for (let i = 0; i < position.count; i++) {
    const tag = original.hub.getW(i);
    assert.equal(hub.getW(i), tag === 0 ? -4 : tag);
    assert.deepEqual(point(hub, i), point(original.hub, i));
    const p = point(original.position, i), q = point(position, i), n = point(normal, i);
    assert.equal(p.x, q.x);
    assert.equal(p.z, q.z);
    if (p.y !== q.y) {
      assert(tag === 0 && p.z < -1.82 && Math.abs(p.x) < .675 && p.y > .81);
      assert(q.y > p.y && q.y - p.y < .030001);
      peak = Math.max(peak, q.y - p.y);
      lifted.add(i);
    }
    if (!n.equals(point(original.normal, i))) {
      assert(tag === 0 && p.z < -1.04);
      assert(Math.abs(n.length() - 1) < .01);
    }
    if (tag !== 0) continue;
    const key = p.toArray().join();
    if (split.has(key)) assert.equal(split.get(key), q.y);
    split.set(key, q.y);
    if (p.z < -1.04 && p.z > -1.82 && p.y > 1.04 && Math.abs(p.x) < .60) {
      assert(n.y > .88 && n.z < 0);
      glass++;
    }
  }
  assert(peak > .029 && glass > 0);
  for (let i = 0; i < geo.index.count; i += 3) {
    const ids = Array.from(geo.index.array.subarray(i, i+3));
    // Flat style interpolation must never depend on which vertex is last.
    assert(ids.every(j => (hub.getW(j) === -4) === (hub.getW(ids[0]) === -4)));
    if (!ids.some(j => lifted.has(j))) continue;
    const before = ids.map(j => point(original.position, j)), after = ids.map(j => point(position, j));
    assert(face(...before).dot(face(...after)) > .98, "folded lip");
    for (let k = 0; k < 3; k++) {
      const next = (k + 1) % 3;
      const ratio = after[k].distanceTo(after[next]) / before[k].distanceTo(before[next]);
      assert(ratio > .88 && ratio < 1.12, "stretched edge");
    }
  }
  const once = position.array.slice();
  finishCoupe(geo);
  assert.deepEqual(position.array, once);
  fitPlates("deportivo", geo);
  assert.equal(geo.index.count, raw.index.count + 12);
  assert.equal(geo.attributes.hub.count, position.count + 8);
  for (let i = position.count; i < position.count + 8; i++) {
    assert.equal(geo.attributes.hub.getW(i), PLATE * 4);
    if (i >= position.count + 4) assert(geo.attributes.position.getZ(i) < raw.boundingBox.min.z);
  }
  raw.dispose();
  geo.dispose();
});

test("The shared finish adds no new sampler or pass and reads the fleet brake channel", () => {
  assert.doesNotMatch(COUPE_FINISH, /\b(?:texture\w*|uniform|discard|gl_FragDepth)\b/);
  assert.match(COUPE_FINISH, /vStyle\s*==\s*-1\./);
  assert.match(COUPE_FINISH, /vLamp\.z/);
  assert.doesNotMatch(COUPE_FINISH, /vSignal/);
  for (const mobile of [true, false]) {
    const fragment = finishShader(mobile) + COUPE_FINISH;
    assert.equal(fragment.split("{").length, fragment.split("}").length);
  }
});
