export const VERSION: number, RUN_SECONDS: number, COUNTDOWN_SECONDS: number, TICK_HZ: number, SAMPLE_TICKS: number;
export const ACTIVE: number, ROUTE_ITEMS: number, PICK_RADIUS: number, PICK_SPEED: number, PICK_HOLD_TICKS: number;
export const CHAIN_SECONDS: number, CHAIN_STEP: number, CHAIN_MAX: number;
export const RESET_PENALTY_SECONDS: number, MAX_RESETS: number, RESET_REACH: number;
export const TRUCK: { topKmh: number; accel: number; brake: number; reverseKmh: number };
export type KindId = "microondas" | "tambo" | "colchon" | "base" | "estufa" | "lavadora" | "refri";
export const KINDS: { id: KindId; es: string; points: number; kg: number; weight: number }[];
export function multiplier(chain: number): number;
export function scoreRun(pickups: ArrayLike<readonly [number, number]> & Iterable<readonly [number, number]>, kinds: ArrayLike<number>):
  { points: number; items: number; chain: number; kg: number; count: number[]; each: number[] };
