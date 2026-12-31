import { localBest } from "../local-best";
import { gates, required } from "./course";

export const handoff = 100, smooth = 25;
const scores = localBest("cdmx-bici-v1", raw => {
  const n: unknown = JSON.parse(raw || "0");
  return typeof n === "number" && Number.isInteger(n) && n % smooth === 0 &&
    n >= required * handoff && n <= gates.length * (handoff + smooth) ? n : 0;
});

export const sessionOnly = scores.sessionOnly;
export function record(score = 0) {
  if (score) scores.save(score);
  return scores.best();
}
