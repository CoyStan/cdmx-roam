import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { street } from "./street.mjs";

const data = readFileSync(new URL("../public/world/c_1_1.bin", import.meta.url));
const block = street(data);
const index = Array.from({ length: block.count }, (_, i) => i)
  .find(i => block.object(i).kind === 23 && Math.abs(block.object(i).x - 768) < 254);

test("a stall moves in 2 cm steps and only the selected coordinate changes", () => {
  assert.equal(block.cx, 1);
  assert.equal(block.cz, 1);
  const before = block.object(index);
  const moved = street(block.move(index, .499, 0));
  assert.equal(before.label, "tacos");
  assert.deepEqual(moved.object(index), { ...before, x: before.x + .5 });
  assert.deepEqual(block.object(index), before);
  assert.deepEqual(gunzipSync(moved.move(index, -.5, 0)), gunzipSync(data));
});

test("invalid positions cannot silently wrap around or cross tile boundaries", () => {
  for (const i of [-1, .2, block.count]) assert.throws(() => block.move(i, 0, 0), RangeError);
  for (const d of [NaN, Infinity, -512, 512]) assert.throws(() => block.move(index, 0, d), RangeError);
});
