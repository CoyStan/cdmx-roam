// Replays the compact log of a run against the rules. The score service calls
// this with its own route and never reads a score from the browser. The game
// runs the same check before it offers to send a run.
//
// Log: { v, s: [x dm, z dm, speed cm/s, heading mrad, ...], p: [[tick, item], ...], r: [tick, ...] }
// Sample i was taken after physics step i * SAMPLE_TICKS. Positions are city metres.
import {
  ACTIVE, KINDS, MAX_RESETS, PICK_HOLD_TICKS, PICK_RADIUS, PICK_SPEED, RESET_PENALTY_SECONDS, RESET_REACH,
  ROUTE_ITEMS, RUN_SECONDS, SAMPLE_TICKS, TICK_HZ, TRUCK, VERSION, scoreRun,
} from "./rules.mjs";

const DT = SAMPLE_TICKS / TICK_HZ;
const TOP = TRUCK.topKmh / 3.6;
export const LIMITS = {
  maxSamples: (RUN_SECONDS * TICK_HZ) / SAMPLE_TICKS + 2,
  speed: TOP * 1.04 + 0.4, // advance() lets the body reach 1.02 x top.
  shove: TOP * 1.5, // A bus from behind, never for long.
  gain: TRUCK.accel * DT * 1.2 + 0.3, // m/s per sample.
  turn: 0.62, // rad per sample: full lock at walking pace plus a handbrake slide.
  slack: 0.7, // m of rounding and sub-step drift per sample.
  knocks: 14, // Samples that may break gain or turn: collisions.
  shoved: 10, // Samples that may exceed top speed after a shove.
  walls: 2, // Probes inside a building tolerated: grid cells are coarse.
  startReach: 45,
};
const fail = (reason, at = -1) => ({ ok: false, reason, at });
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

/** grid: { x, z, w, h, cell, bits } or null to skip the wall test (the game does not carry the grid). */
export function inBuilding(grid, x, z) {
  const i = Math.floor((x - grid.x) / grid.cell), j = Math.floor((z - grid.z) / grid.cell);
  if (i < 0 || j < 0 || i >= grid.w || j >= grid.h) return false;
  const k = j * grid.w + i;
  return (grid.bits[k >> 3] & (1 << (k & 7))) !== 0;
}

export function validateRun(route, log, grid = null) {
  // Shape first: nothing below may read a value that was not checked here.
  if (!log || typeof log !== "object" || Array.isArray(log)) return fail("formato");
  for (const key of Object.keys(log)) if (!["v", "s", "p", "r"].includes(key)) return fail("campo desconocido: " + String(key).slice(0, 20));
  if (log.v !== VERSION) return fail("versión");
  const { s, p, r } = log;
  if (!Array.isArray(s) || s.length % 4 || s.length < 8 || s.length > LIMITS.maxSamples * 4) return fail("muestras");
  if (!Array.isArray(p) || p.length > ROUTE_ITEMS || !Array.isArray(r) || r.length > MAX_RESETS) return fail("eventos");
  const n = s.length / 4, lastTick = (n - 1) * SAMPLE_TICKS;
  for (let i = 0; i < n; i++) {
    if (!int(s[i * 4], -60000, 60000) || !int(s[i * 4 + 1], -40000, 130000) || !int(s[i * 4 + 2], 0, 9000) || !int(s[i * 4 + 3], -3200, 3200)) return fail("muestra inválida", i);
  }
  let before = -1;
  for (const t of r) { if (!int(t, 1, lastTick) || t <= before) return fail("reinicio inválido"); before = t; }
  before = 0;
  const taken = new Set();
  for (const e of p) {
    if (!Array.isArray(e) || e.length !== 2 || !int(e[0], PICK_HOLD_TICKS, lastTick) || !int(e[1], 0, ROUTE_ITEMS - 1)) return fail("recogida inválida");
    if (e[0] < before + PICK_HOLD_TICKS) return fail("recogidas demasiado seguidas");
    before = e[0];
  }
  const budget = (RUN_SECONDS - r.length * RESET_PENALTY_SECONDS) * TICK_HZ;
  if (lastTick > budget + TICK_HZ) return fail("duración");

  const X = (i) => s[i * 4] / 10, Z = (i) => s[i * 4 + 1] / 10, V = (i) => s[i * 4 + 2] / 100, H = (i) => s[i * 4 + 3] / 1000;
  const start = { x: route.start.x / 2, z: route.start.z / 2 };
  if (Math.hypot(X(0) - start.x, Z(0) - start.z) > LIMITS.startReach) return fail("salida", 0);
  if (V(0) > 1.5) return fail("salida en movimiento", 0);

  let knocks = 0, shoved = 0, walls = 0, reset = 0;
  for (let i = 1; i < n; i++) {
    const a = i - 1, dx = X(i) - X(a), dz = Z(i) - Z(a), d = Math.hypot(dx, dz), va = V(a), vb = V(i);
    // A reset lands between two samples: one bounded hop, then from standstill.
    let hop = false;
    while (reset < r.length && r[reset] <= i * SAMPLE_TICKS) { if (r[reset] > a * SAMPLE_TICKS) hop = true; reset++; }
    if (hop) {
      if (d > RESET_REACH) return fail("reinicio demasiado lejos", i);
      if (vb > 2) return fail("reinicio en movimiento", i);
      continue;
    }
    if (vb > LIMITS.shove) return fail("velocidad imposible", i);
    if (vb > LIMITS.speed && ++shoved > LIMITS.shoved) return fail("más rápido que la camioneta", i);
    if (d > Math.max(va, vb) * DT * 1.08 + LIMITS.slack) return fail("salto de posición", i);
    let turn = Math.abs(H(i) - H(a)); if (turn > Math.PI) turn = Math.PI * 2 - turn;
    if ((vb - va > LIMITS.gain || turn > LIMITS.turn) && ++knocks > LIMITS.knocks) return fail("aceleración imposible", i);
    if (grid) {
      const steps = Math.max(1, Math.ceil(d));
      for (let k = 1; k <= steps; k++) if (inBuilding(grid, X(a) + (dx * k) / steps, Z(a) + (dz * k) / steps) && ++walls > LIMITS.walls) return fail("atravesó un edificio", i);
    }
  }
  // Any two seconds: the engine alone cannot add more than this, shoves included.
  for (let i = 10; i < n; i++) if (V(i) - V(i - 10) > TRUCK.accel * 2 * 1.2 + 9) return fail("aceleración imposible", i);

  const kinds = route.items.map((it) => it.k);
  for (let q = 0; q < p.length; q++) {
    const [tick, item] = p[q];
    if (taken.has(item)) return fail("recogida repetida");
    // Only the things on the map exist: item j appears after j - ACTIVE + 1 pickups.
    if (item >= ACTIVE + q) return fail("fuera de la ruta");
    taken.add(item);
    const it = route.items[item], ix = it.x / 2, iz = it.z / 2;
    const first = Math.ceil((tick - PICK_HOLD_TICKS) / SAMPLE_TICKS), last = Math.floor(tick / SAMPLE_TICKS);
    if (last < first) return fail("recogida inválida");
    for (let i = first; i <= last; i++) {
      if (Math.hypot(X(i) - ix, Z(i) - iz) > PICK_RADIUS + 1) return fail("recogida desde lejos", i);
      if (V(i) > PICK_SPEED + 0.5) return fail("recogida demasiado rápida", i);
    }
  }
  const score = scoreRun(p, kinds);
  return { ok: true, reason: "", at: -1, ticks: lastTick, resets: r.length, knocks, shoved, walls, ...score, kinds: p.map(([, item]) => kinds[item]) };
}

/** The server's clock, never the browser's: `goMs` and `nowMs` are both read by the service. */
export function checkClock(goMs, nowMs, ticks, resets = 0) {
  const elapsed = (nowMs - goMs) / 1000, simulated = ticks / TICK_HZ;
  if (!Number.isFinite(elapsed) || elapsed < 0) return "reloj";
  if (simulated > elapsed + 2) return "terminó antes de tiempo"; // The simulation ran ahead of real time.
  if (elapsed > RUN_SECONDS - resets * RESET_PENALTY_SECONDS + 20) return "terminó demasiado tarde";
  return "";
}

export const kindName = (k) => KINDS[k]?.es ?? "";
