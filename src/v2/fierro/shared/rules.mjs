// Rules of the Fierro Viejo run. Plain ESM shared by the game and by the score
// service, so both compute the same route and the same score. No DOM, no Node.
export const VERSION = 1;
export const RUN_SECONDS = 300;
export const COUNTDOWN_SECONDS = 3;
export const TICK_HZ = 120; // Fixed physics step of src/drive/body.ts.
export const SAMPLE_TICKS = 24; // The log keeps one sample every 24 steps: 5 Hz.
export const ACTIVE = 8; // Things shown on the map at once.
export const ROUTE_ITEMS = 72;
export const PICK_RADIUS = 9; // Metres from the centre of the truck to the thing.
export const PICK_SPEED = 3.4; // m/s: stop or crawl.
export const PICK_HOLD_TICKS = 54; // 0.45 s inside the radius and under the speed.
export const CHAIN_SECONDS = 20;
export const CHAIN_STEP = 0.5;
export const CHAIN_MAX = 3;
export const RESET_PENALTY_SECONDS = 10;
export const MAX_RESETS = 12;
export const RESET_REACH = 90; // Metres a reset may move the truck.
/** Limits of the unloaded truck. The load only ever makes it slower. */
export const TRUCK = { topKmh: 84, accel: 4.3, brake: 9.4, reverseKmh: 22 };

/** points and weight (kg) of each old thing. */
export const KINDS = [
  { id: "microondas", es: "Microondas", points: 60, kg: 14, weight: 15 },
  { id: "tambo", es: "Tambo", points: 80, kg: 18, weight: 14 },
  { id: "colchon", es: "Colchón", points: 100, kg: 28, weight: 20 },
  { id: "base", es: "Base de cama", points: 120, kg: 34, weight: 12 },
  { id: "estufa", es: "Estufa", points: 160, kg: 46, weight: 14 },
  { id: "lavadora", es: "Lavadora", points: 190, kg: 62, weight: 13 },
  { id: "refri", es: "Refri", points: 250, kg: 78, weight: 12 },
];

export const multiplier = (chain) => Math.min(CHAIN_MAX, 1 + chain * CHAIN_STEP);

/** pickups: [tick, item index] in the order they happened. kinds: kind index of every route item. */
export function scoreRun(pickups, kinds) {
  let points = 0, chain = 0, best = 0, last = -Infinity, kg = 0;
  const count = new Array(KINDS.length).fill(0), each = [];
  for (const [tick, item] of pickups) {
    const kind = KINDS[kinds[item]];
    chain = tick - last <= CHAIN_SECONDS * TICK_HZ ? chain + 1 : 0;
    last = tick;
    if (chain > best) best = chain;
    const gain = Math.round(kind.points * multiplier(chain));
    points += gain; kg += kind.kg; count[kinds[item]]++; each.push(gain);
  }
  return { points, items: pickups.length, chain: best, kg, count, each };
}
