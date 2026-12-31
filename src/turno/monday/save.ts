import type { JobId } from "../portfolio/copy";

export type Design = 0 | 1 | 2;
export type Wall = JobId | "luz" | "cover";
export type Act = "table" | "show" | "keys" | "home";
export interface Residency {
  cover?: Design;
  installed: boolean;
  key: boolean;
  wall?: Wall;
}
export const commissionPay = 180;
export const prints: Wall[] = ["cover","luz","vera","lola","tere","studio"];
export function nextAct(r: Residency): Act {
  return r.cover === undefined ? "table" : !r.installed ? "show" : !r.key ? "keys" : "home";
}

// Each success has its own small receipt. Replaying a stage in another tab
// cannot evict a signed lease, lock the room or duplicate the catalog fee.
const prefix = "cdmx-lunes-v1-";
type Part = "cover" | "installed" | "key" | "wall" | "jpeg" | "sent" | "seen";
const cache = new Map<Part,string>(), pending = new Set<Part>();
function read(part: Part): string | undefined {
  if (!pending.has(part)) {
    try {
      const saved = localStorage.getItem(prefix+part);
      if (saved === null) cache.delete(part);
      else cache.set(part,saved);
    } catch { /* Retain the last valid session memory. */ }
  }
  return cache.get(part);
}
function remember(part: Part, value: string) {
  cache.set(part,value);
  pending.add(part);
  retry();
}
function retry(receiptOnly=false) {
  for (const name of pending) {
    if (receiptOnly && name !== "cover") continue;
    try {
      if (name==="jpeg") {
        if (pending.has("cover")) continue;
        // A retake saved in another tab may have replaced this design
        // while the browser was refusing large writes.
        if (cache.get(name)?.[0] !== localStorage.getItem(prefix+"cover")) {
          pending.delete(name); cache.delete(name);
          continue;
        }
      }
      localStorage.setItem(prefix+name,cache.get(name)!); pending.delete(name);
    }
    catch { /* Memory fallback for quota and private browsing. */ }
  }
}
export function flushCommission() { retry(true); return !pending.has("cover"); }
export function flushAddress() {
  retry();
  return ![...pending].some(key => key !== "jpeg");
}
export function readResidency(): Residency {
  const saved = read("cover");
  const cover = saved === "0" || saved === "1" || saved === "2" ? Number(saved) as Design : undefined;
  const installed = cover !== undefined && read("installed") === "1";
  const key = installed && read("key") === "1";
  const wall = key ? read("wall") as Wall : undefined;
  return { cover, installed, key, wall:wall && prints.includes(wall) ? wall : undefined };
}
export function temporaryResidency() { return pending.size > 0; }
function valid(jpeg: unknown): jpeg is string {
  return typeof jpeg === "string" && jpeg.length > 30 && jpeg.length < 500000 && jpeg.startsWith("data:image/jpeg;base64,/9j/");
}
export function coverImage(design: Design | undefined) {
  if (design === undefined) return;
  const text = read("jpeg");
  if (text?.[0] !== String(design)) return;
  const jpeg = text.slice(1);
  if (valid(jpeg)) return jpeg;
}
export function sendCover(design: Design, jpeg?: string) {
  if (![0,1,2].includes(design)) return 0;
  const print = readResidency();
  // When capture is blocked the installed design is enough to reproduce
  // the tile drawing. An existing photo remains on the wall after a failure.
  if (print.cover !== undefined && !valid(jpeg)) return 0;
  remember("cover",String(design));
  if (valid(jpeg)) remember("jpeg",String(design)+jpeg);
  return print.cover === undefined ? commissionPay : 0;
}
export function hangShow() {
  if (readResidency().cover === undefined) return false;
  remember("installed","1");
  return true;
}
export function takeKey() {
  if (!readResidency().installed) return false;
  remember("key","1");
  return true;
}
export function decorate(wall: Wall) {
  if (!readResidency().key || !prints.includes(wall)) return false;
  remember("wall",wall);
  return true;
}
// A reload after hanging the photo must still let the player text Mom.
// Separate receipts prevent a sleeping tab from rewinding a read reply.
export function letterStage() {
  if (!readResidency().wall || read("seen")==="1") return "home";
  return read("sent")==="1" ? "mom" : "address";
}
export function replied() { return !!readResidency().wall && read("seen")==="1"; }
export function letterStep(action:"sent"|"seen") {
  const stage=letterStage();
  if (stage==="address" && action==="sent" || stage==="mom" && action==="seen") remember(action,"1");
}
