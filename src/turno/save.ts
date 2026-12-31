// The delivery is independent of Nico's five postcards. Reading a title or a
// failed load must never advance either story or invalidate a previous walk.
import { records } from "../atajo/records";

export type Arrival = "new" | "resume" | "return" | "direct";
export type ShiftResult = {
  runs: number;
  paid: number;
  bestTip: number;
  bestTime?: number;
  interrupted?: { leg: number; elapsed: number; bumps: number; metres?: number; parked?: boolean };
};
const KEY = "cdmx-turno-v1";
const PHOTO = "cdmx-turno-foto-v1";
const legacy = [
  "cdmx-walk-v1", "cdmx-stories-v1", "cdmx-roam-activities-v2", "cdmx-discoveries-v2", "cdmx_roam_passport_v2",
  "cdmx-pan-v1", "cdmx-bici-v1", "cdmx-mosaic-v1", "cdmx-fierro-v1", "cdmx-calle-v1",
];
let memory: ShiftResult | undefined, loaded: ShiftResult | undefined, unsaved = false;
let lastPhoto: string | undefined, temporaryPhoto = false;
const count = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : 0;

export function readShift(): ShiftResult {
  const empty = { runs: 0, paid: 0, bestTip: 0 };
  try {
    let saved: string | null;
    try { saved = localStorage.getItem(KEY); }
    catch { return memory ?? loaded ?? empty; }
    if (!saved) return memory ?? empty;
    const data = JSON.parse(saved);
    const { runs, paid, bestTip, bestTime, interrupted: ride } = data;
    if (memory && (count(runs) < memory.runs || unsaved && count(runs) === memory.runs)) return memory;
    const result: ShiftResult = { runs: count(runs), paid: count(paid), bestTip: count(bestTip), bestTime: count(bestTime) || undefined };
    if (ride && Number.isInteger(ride.leg) && ride.leg >= 0 && ride.leg <= 3) {
      result.interrupted = { leg: ride.leg, elapsed: count(ride.elapsed), bumps: count(ride.bumps),
        metres: Math.min(1000, count(ride.metres)), parked: ride.parked === true };
    }
    loaded = result;
    return result;
  } catch { return memory ?? empty; }
}
export function arrival(params: URLSearchParams): Arrival {
  if (["at","cam","qa","only"].some(k => params.has(k))) return "direct";
  if (readShift().interrupted) return "resume";
  if (params.get("turno") === "1") return "new";
  try { if (localStorage.getItem(KEY) || legacy.some(k => localStorage.getItem(k))) return "return"; } catch { /* private browsing */ }
  // A first visit can end at the wheel, before a walk was ever saved.
  if (records("avenue").best() || records("cut").best()) return "return";
  return "new";
}

function save(data: ShiftResult) {
  memory = data;
  try { localStorage.setItem(KEY, JSON.stringify(data)); unsaved = false; } catch { unsaved = true; }
}
export function flushShift() {
  if (unsaved) save(readShift());
  return !unsaved;
}
export function checkpoint(interrupted?: ShiftResult["interrupted"], expectedRuns?: number) {
  const old = readShift();
  // A sleeping tab can wake or unload after a second tab finished the trip.
  if (expectedRuns !== undefined && old.runs !== expectedRuns) return;
  save({ ...old, interrupted });
}
export function pay(tip: number, seconds: number, expectedRuns?: number) {
  const old = readShift();
  // A delivery resumed in two tabs still has only one receipt. Leave
  // a newer checkpoint intact even if it belongs to another replay.
  if (expectedRuns !== undefined && old.runs !== expectedRuns) return false;
  save({ runs: old.runs + 1, paid: old.paid + 85 + tip, bestTip: Math.max(old.bestTip, tip),
    bestTime: Math.min(old.bestTime ?? Infinity, Math.round(seconds * 10) / 10) });
  return true;
}
export function savePhoto(jpeg: string) {
  lastPhoto = jpeg;
  try { localStorage.setItem(PHOTO, jpeg); temporaryPhoto = false; } catch { temporaryPhoto = true; }
}
export function photoIsTemporary() { return temporaryPhoto; }
export function readPhoto() {
  if (temporaryPhoto) return lastPhoto;
  try {
    const image = localStorage.getItem(PHOTO);
    if (image && image.length <= 900000 && image.startsWith("data:image/jpeg;base64,")) return image;
  } catch { return lastPhoto; }
}
