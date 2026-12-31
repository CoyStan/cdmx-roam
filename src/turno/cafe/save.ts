import type { Motif } from "./art";

export type Hook = "window"|"counter";
export type Stamp = Motif|"blank";
export type Ink = 0|1|2|3;
export interface Stroke {ink:Ink; dots:number[]}
export interface Painting {stamp:Stamp; marks:Stroke[]}
export interface Mug extends Painting {hook:Hook; rev:number}
export const mugKey="cdmx-taza-v1";
export const maxMarks=52, maxPoints=1730;
export const stamps:Stamp[]=["pan","colibri","petalo","blank"];

// One logical 1024×384 wrap. Store the brush marks, never WebGL pixels,
// so the full brush detail can be rebuilt after switching graphics tiers.
export const pack=(x:number,y:number)=>((x+1024)%1024)+1024*y;
export const dotX=(xy:number)=>xy%1024;
export const dotY=(xy:number)=>Math.floor(xy/1024);
const validPoint=(xy:unknown)=>typeof xy==="number" && Number.isInteger(xy) && xy>=0 && xy<1024*384;
function wellFormed(m:Mug) {
  if (!m || !Number.isSafeInteger(m.rev) || m.rev<1 || m.rev>=Number.MAX_SAFE_INTEGER ||
      m.hook!=="window" && m.hook!=="counter" || !stamps.includes(m.stamp) ||
      !Array.isArray(m.marks) || m.marks.length>maxMarks || !m.marks.length && m.stamp==="blank") return false;
  let count=0;
  for (const stroke of m.marks) {
    if (!stroke || !Number.isInteger(stroke.ink) || stroke.ink<0 || stroke.ink>3 ||
        !Array.isArray(stroke.dots) || !stroke.dots.length ||
        (count+=stroke.dots.length)>maxPoints || !stroke.dots.every(validPoint)) return false;
  }
  return true;
}
function decode(raw:string|null):Mug|undefined {
  if (!raw || raw.length>18_000) return;
  try {
    const mug=JSON.parse(raw);
    if (wellFormed(mug)) return mug;
  } catch { /* Opening Vera's shop never depends on a parseable receipt. */ }
}
let seen:string|null=null, local:Mug|undefined, pending:string|undefined;
export function onHook():Mug|undefined {
  try {
    const raw=localStorage.getItem(mugKey);
    if (raw!==seen) {
      seen=raw;
      local=decode(raw);
      pending=undefined;
    }
  } catch { /* A blocked origin can still keep one cup during the session. */ }
  return local;
}
export function keepMug() {
  if (!pending) return true;
  try {
    if (localStorage.getItem(mugKey)!==seen) {onHook();return !pending;}
    localStorage.setItem(mugKey,pending);
    seen=pending;
    pending=undefined;
    return true;
  } catch { return false; }
}
export function hang(prior:Mug|undefined,art:Painting,hook:Hook) {
  if (onHook()!==prior) return;
  const record:Mug={rev:(prior?.rev??0)+1,hook,stamp:art.stamp,marks:art.marks};
  if (!wellFormed(record)) return;
  const json=JSON.stringify(record), saved=decode(json);
  if (!saved) return;
  local=saved;
  pending=json;
  keepMug();
  if (saved===local) return saved;
}
