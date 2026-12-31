import { readBook } from "../portfolio/book";
import { readShift } from "../save";

export type Crate="blue"|"gold";
export type AguasAct="books"|"sunday";
export const isAguas=(key:string):key is AguasAct=>key==="books" || key==="sunday";
const prefix="cdmx-aguas-v1-";
type Entry="crate"|"clean"|"sunday";
const memory=new Map<Entry,string>(), pending=new Set<Entry>();
const valid=(k:Entry,s?:string|null)=>k==="clean"?!!s && /^[0-3]$/.test(s):s==="blue" || s==="gold";
function read(key:Entry) {
  if (!pending.has(key)) {
    try {
      const s=localStorage.getItem(prefix+key);
      if (s && valid(key,s)) memory.set(key,s); else memory.delete(key);
    } catch { /* Use the last legible record. */ }
  }
  return memory.get(key);
}
// Your first crate is the story. A faster replay or a late retry of an
// offline save must never rewrite it, even from a different tab.
export function suspended() {
  for (const key of pending) {
    const value=memory.get(key)!;
    try {
      const disk=localStorage.getItem(prefix+key);
      if (key==="sunday") {
        if (pending.has("crate")) continue;
        if (value!==localStorage.getItem(prefix+"crate")) {
          pending.delete(key); memory.delete(key); continue;
        }
      }
      if (disk && valid(key,disk) && (disk===value || key==="crate" || key==="clean" && disk>=value)) memory.set(key,disk);
      else localStorage.setItem(prefix+key,value);
      pending.delete(key);
    } catch { /* Keep the choice, score and comic in the current page. */ }
  }
  return pending.size>0;
}
function write(k:Entry,s:string) {
  memory.set(k,s); pending.add(k); suspended();
}
export function savedCrate() {
  const which=read("crate");
  if (which==="blue" || which==="gold") return which;
}
export function available(day:AguasAct) {
  return !!readShift().runs && (day==="books" || day==="sunday" && !!savedCrate() && !!readBook().pages.vera);
}
export function comic() { return available("sunday") && read("sunday")===savedCrate(); }
export function nextAguas():AguasAct { return available("sunday")?"sunday":"books"; }
export function personalBest() { return savedCrate()?Number(read("clean")??0):0; }
export function shelter(crate:Crate,clean:number) {
  if (!available("books") || !valid("crate",crate) || !Number.isInteger(clean) || clean<0 || clean>3) return false;
  if (!savedCrate()) write("crate",crate);
  if (personalBest()<clean) write("clean",String(clean));
  return true;
}
export function acceptComic(crate:Crate) {
  if (!available("sunday") || savedCrate()!==crate) return false;
  write("sunday",crate);
  return true;
}
