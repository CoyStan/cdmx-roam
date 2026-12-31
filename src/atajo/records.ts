import { localBest } from "../v2/local-best";
import type { Branch } from "./course";

export type Time = { finish: number; split: number };

// One score per route, so the delta at the crossing always belongs to
// the same drive as the total. Use hundredths throughout, like the flag.
// The multiplier leaves room for a very leisurely race (under 24 h).
const DAY = 8_640_000;
const SCALE = 10_000_000;

function encode(time: Time) {
  const total = Math.round(time.finish * 100), crossing = Math.round(time.split * 100);
  if (!(total < DAY && crossing >= 700 && total - crossing >= 800)) return 0;
  return (DAY - total) * SCALE + (DAY - crossing);
}
function unpack(value: number): Time {
  return { finish: (DAY - Math.floor(value / SCALE)) / 100, split: (DAY - value % SCALE) / 100 };
}
function validate(text: string) {
  if (!/^[1-9]\d{0,13}$/.test(text)) return 0;
  const value = Number(text);
  return encode(unpack(value)) === value ? value : 0;
}

export function records(branch: Branch) {
  const scores = localBest("cdmx-atajo-v1-deportivo-manual-" + branch, validate);
  function best() {
    const n = scores.best();
    return n ? unpack(n) : undefined;
  }
  function save(time: Time) {
    const score = encode(time);
    const previous = best();
    if (!score || previous && Math.round(time.finish * 100) >= Math.round(previous.finish * 100)) {
      return { previous, best: previous, record: false, sessionOnly: scores.sessionOnly() };
    }
    const result = scores.save(score);
    return { previous, best: best(), record: result.record, sessionOnly: !result.persisted };
  }
  return { best, save };
}
