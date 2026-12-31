// The validator against a run that was really driven in a browser
// (scripts/fierro-bot.mjs, real key presses) and against the ways to cheat it.
//   node --test server/fierro-viejo/test/
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readPack } from "../server.mjs";
import { fixture, grid } from "./helpers.mjs";
import { ACTIVE, PICK_HOLD_TICKS, RUN_SECONDS, SAMPLE_TICKS, TICK_HZ, buildRoute, checkClock, inBuilding, mexicoDate, scoreRun, validRoute, validateRun } from "../shared.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const real = fixture("vuelta-practica.json"), DT = SAMPLE_TICKS / TICK_HZ;
const copy = (log) => structuredClone(log);
const X = (log, i) => log.s[i * 4] / 10, Z = (log, i) => log.s[i * 4 + 1] / 10, V = (log, i) => log.s[i * 4 + 2] / 100;

test("a real recorded run passes, and the score is worked out here", () => {
  const v = validateRun(real.route, real.log, grid);
  assert.equal(v.reason, "");
  assert.ok(v.ok);
  assert.ok(real.log.p.length >= 3, "the fixture picked things up");
  assert.equal(v.points, real.shown.points, "same points the game showed");
  assert.equal(v.items, real.shown.items);
  assert.deepEqual(scoreRun(real.log.p, real.route.items.map((i) => i.k)).points, v.points);
  assert.equal(checkClock(1e12, 1e12 + (v.ticks / TICK_HZ) * 1000 + 800, v.ticks, v.resets), "");
});

test("the real run never touches a building, with room to spare", () => {
  const v = validateRun(real.route, real.log, grid);
  assert.equal(v.walls, 0, "no probe of the recorded run falls inside a footprint");
});

test("teleport: the truck appears 400 m away", () => {
  const log = copy(real.log), from = Math.floor(log.s.length / 8);
  for (let i = from; i < log.s.length / 4; i++) log.s[i * 4] += 4000;
  const v = validateRun(real.route, log, grid);
  assert.equal(v.ok, false); assert.equal(v.reason, "salto de posición");
});

test("teleport by small hops is still a jump", () => {
  const log = copy(real.log), from = Math.floor(log.s.length / 8);
  // Twelve metres more every sample than the speed allows.
  for (let i = from, k = 1; i < log.s.length / 4; i++, k++) log.s[i * 4] += Math.min(k, 30) * 120;
  assert.equal(validateRun(real.route, log, grid).ok, false);
});

test("speed hack: the same road in half the time", () => {
  const log = { v: real.log.v, s: [], p: real.log.p.map(([t, i]) => [Math.round(t / 2), i]), r: [] };
  for (let i = 0; i < real.log.s.length / 4; i += 2) log.s.push(real.log.s[i * 4], real.log.s[i * 4 + 1], Math.min(9000, real.log.s[i * 4 + 2] * 2), real.log.s[i * 4 + 3]);
  const v = validateRun(real.route, log, grid);
  assert.equal(v.ok, false);
  assert.match(v.reason, /más rápido que la camioneta|velocidad imposible|aceleración imposible|salto de posición|recogida/);
});

test("speed hack: honest speeds written over a fast road", () => {
  // Positions of a double-speed run, speeds copied from the honest one.
  const log = { v: real.log.v, s: [], p: [], r: [] };
  for (let i = 0; i < real.log.s.length / 4; i += 2) log.s.push(real.log.s[i * 4], real.log.s[i * 4 + 1], real.log.s[i * 4 + 2], real.log.s[i * 4 + 3]);
  const v = validateRun(real.route, log, grid);
  assert.equal(v.ok, false); assert.equal(v.reason, "salto de posición");
});

test("a truck faster than the truck", () => {
  const log = copy(real.log), n = log.s.length / 4;
  // A long straight at 130 km/h with matching positions.
  let i = 40; const dir = [1, 0];
  log.s.length = Math.min(n, i + 61) * 4;
  for (let k = 1; i + k < log.s.length / 4; k++) { const v = Math.min(36, V(real.log, i) + k * 1.2); log.s[(i + k) * 4] = log.s[(i + k - 1) * 4] + Math.round(dir[0] * v * DT * 10); log.s[(i + k) * 4 + 1] = log.s[(i + k - 1) * 4 + 1]; log.s[(i + k) * 4 + 2] = Math.round(v * 100); }
  log.p = log.p.filter(([t]) => t < i * SAMPLE_TICKS);
  const v = validateRun(real.route, log, null);
  assert.equal(v.ok, false); assert.match(v.reason, /más rápido que la camioneta|velocidad imposible/);
});

test("wall crossing: a straight line through a block at a legal speed", () => {
  // From a moving sample, look for a heading that goes through footprints, then drive it at 8 m/s.
  const n = real.log.s.length / 4; let found = null;
  for (let i = 30; i < n - 5 && !found; i += 5) {
    if (V(real.log, i) < 4 || V(real.log, i) > 9) continue;
    for (let a = 0; a < 16 && !found; a++) {
      const dx = Math.sin((a / 16) * Math.PI * 2), dz = Math.cos((a / 16) * Math.PI * 2); let inside = 0;
      for (let d = 1; d <= 70; d++) if (inBuilding(grid, X(real.log, i) + dx * d, Z(real.log, i) + dz * d)) inside++;
      if (inside >= 25) found = { i, dx, dz, a };
    }
  }
  assert.ok(found, "the recorded run passes beside buildings");
  const log = { v: real.log.v, s: real.log.s.slice(0, (found.i + 1) * 4), p: real.log.p.filter(([t]) => t <= found.i * SAMPLE_TICKS), r: [] };
  const v0 = V(real.log, found.i), heading = Math.round((Math.atan2(found.dx, found.dz)) * 1000);
  for (let k = 1; k <= 45; k++) log.s.push(Math.round((X(real.log, found.i) + found.dx * v0 * DT * k) * 10), Math.round((Z(real.log, found.i) + found.dz * v0 * DT * k) * 10), Math.round(v0 * 100), heading);
  assert.equal(validateRun(real.route, log, null).ok, true, "without the grid this log looks legal");
  const v = validateRun(real.route, log, grid);
  assert.equal(v.ok, false); assert.equal(v.reason, "atravesó un edificio");
});

test("remote pickup: a thing that is on the map but far away", () => {
  const log = copy(real.log), [tick, item] = log.p[0];
  // Another of the six things that were on the map at that moment.
  const at = Math.floor(tick / SAMPLE_TICKS), other = real.route.items.map((it, index) => ({ index, d: Math.hypot(it.x / 2 - X(log, at), it.z / 2 - Z(log, at)) })).filter((o) => o.index < ACTIVE && o.index !== item && o.d > 40)[0];
  assert.ok(other);
  log.p[0] = [tick, other.index]; log.p.length = 1;
  const v = validateRun(real.route, log, grid);
  assert.equal(v.ok, false); assert.equal(v.reason, "recogida desde lejos");
});

test("an extra pickup while driving past, without stopping", () => {
  const log = copy(real.log), [tick, item] = log.p[0], first = Math.ceil((tick - PICK_HOLD_TICKS) / SAMPLE_TICKS), last = Math.floor(tick / SAMPLE_TICKS);
  for (let i = first; i <= last; i++) log.s[i * 4 + 2] = 900; // 9 m/s beside the thing.
  log.p = [[tick, item]];
  const v = validateRun(real.route, log, null);
  assert.equal(v.ok, false); assert.equal(v.reason, "recogida demasiado rápida");
});

test("a thing that is not on the map yet, twice the same thing, and things too close in time", () => {
  let log = copy(real.log); log.p = [[log.p[0][0], 40]];
  assert.equal(validateRun(real.route, log, grid).reason, "fuera de la ruta");
  log = copy(real.log); log.p = [log.p[0], [log.p[0][0] + 600, log.p[0][1]]];
  assert.match(validateRun(real.route, log, grid).reason, /recogida repetida|recogida desde lejos/);
  log = copy(real.log); log.p = [log.p[0], [log.p[0][0] + 5, log.p[1][1]]];
  assert.equal(validateRun(real.route, log, grid).reason, "recogidas demasiado seguidas");
  log = copy(real.log); log.p = [[log.p[0][0], 300]];
  assert.equal(validateRun(real.route, log, grid).reason, "recogida inválida");
});

test("edited score: a score in the log is not read, it is refused", () => {
  for (const extra of [{ score: 999999 }, { points: 999999 }, { total: 1 }, { each: [9999] }]) {
    const v = validateRun(real.route, { ...copy(real.log), ...extra }, grid);
    assert.equal(v.ok, false); assert.match(v.reason, /^campo desconocido/);
  }
  // The verdict only ever carries the points worked out from the pickups.
  const less = copy(real.log); less.p.pop();
  assert.ok(validateRun(real.route, less, grid).points < validateRun(real.route, real.log, grid).points);
});

test("changed clock: more driving than the run allows, or a run that ends before or after its time", () => {
  const log = copy(real.log), last = log.s.slice(-4);
  for (let k = 0; k < 40; k++) log.s.push(...last); // Eight more seconds of game.
  assert.match(validateRun(real.route, log, grid).reason, /^(muestras|duración)$/);
  const ticks = RUN_SECONDS * TICK_HZ, go = 1_800_000_000_000;
  assert.equal(checkClock(go, go + 150e3, ticks), "terminó antes de tiempo", "a fast clock: five minutes of game in half the time");
  assert.equal(checkClock(go, go + 298e3, ticks), "", "the network may eat two seconds");
  assert.equal(checkClock(go, go + 330e3, ticks), "terminó demasiado tarde", "a slow clock: slow motion");
  assert.equal(checkClock(go, go - 1, ticks), "reloj");
  assert.equal(checkClock(go, go + 302e3, ticks - 2 * 10 * TICK_HZ, 2), "terminó demasiado tarde", "two returns to the street took 20 seconds off the run");
});

test("returns to the street: bounded, counted and paid in time", () => {
  const log = copy(real.log), n = log.s.length / 4, at = Math.floor(n / 2);
  // A hop of 30 m with a full stop is a legal return: it costs ten seconds, so this full-length log is now too long.
  for (let i = at; i < n; i++) log.s[i * 4] += 300;
  log.s[at * 4 + 2] = 0; log.r = [at * SAMPLE_TICKS - 3]; log.p = log.p.filter(([t]) => t < (at - 5) * SAMPLE_TICKS);
  assert.equal(validateRun(real.route, log, null).reason, "duración");
  log.s.length -= 60 * 4; // Twelve seconds shorter: fits.
  assert.equal(validateRun(real.route, log, null).reason, "");
  const far = copy(log); for (let i = at; i < far.s.length / 4; i++) far.s[i * 4] += 1200;
  assert.equal(validateRun(real.route, far, null).reason, "reinicio demasiado lejos");
  const rolling = copy(log); rolling.s[at * 4 + 2] = 900;
  assert.equal(validateRun(real.route, rolling, null).reason, "reinicio en movimiento");
  const many = copy(log); many.r = Array.from({ length: 13 }, (_, k) => 100 + k);
  assert.equal(validateRun(real.route, many, null).reason, "eventos");
});

test("malformed logs are refused before anything is computed", () => {
  for (const bad of [null, 7, "x", [], {}, { v: 1 }, { v: 2, s: [], p: [], r: [] }, { v: 1, s: [1, 2, 3], p: [], r: [] }, { v: 1, s: new Array(8).fill(1.5), p: [], r: [] },
    { v: 1, s: new Array(8).fill(0), p: [[1]], r: [] }, { v: 1, s: new Array(8).fill(0), p: [], r: ["a"] }, { v: 1, s: new Array(4 * 1600).fill(0), p: [], r: [] }, { v: 1, s: [0, 0, 0, 0, 0, 0, 99999, 0], p: [], r: [] }])
    assert.equal(validateRun(real.route, bad, grid).ok, false, JSON.stringify(bad)?.slice(0, 40));
});

test("the route of a day is the same everywhere and stays on the baked sidewalks", () => {
  const p = readPack([join(here, "../data/puntos-v1.bin"), join(here, "../../../public/fierro-viejo/puntos-v1.bin")].find((f) => existsSync(f))), spots = { p: p.arrays.p, h: p.arrays.h };
  const a = buildRoute(spots, "2026-12-26"), b = buildRoute(spots, "2026-12-26"), c = buildRoute(spots, "2026-12-27");
  assert.deepEqual(a, b); assert.notDeepEqual(a.items, c.items); assert.ok(validRoute(a));
  const known = new Set(); for (let i = 0; i < spots.h.length; i++) known.add(spots.p[i * 2] + "," + spots.p[i * 2 + 1]);
  for (const it of a.items) { assert.ok(known.has(it.x + "," + it.z)); assert.equal(inBuilding(grid, it.x / 2, it.z / 2), false); }
  assert.equal(mexicoDate(Date.parse("2026-12-27T05:59:00Z")), "2026-12-26"); assert.equal(mexicoDate(Date.parse("2026-12-27T06:00:00Z")), "2026-12-27");
});
