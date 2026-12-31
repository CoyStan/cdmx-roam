import { signature } from "../byline";
export { signature } from "../byline";
import type { Issue, Lead } from "./edition";
import { isFinishPrint } from "../meta/save";
import { visit } from "../visita/save";

export const pieActs = ["market","baile","issue","window"] as const;
export type PieAct = typeof pieActs[number];
export const isPie=(v:string):v is PieAct=>pieActs.some(a=>a===v);
export const issuePay = 260;
type Key = "market"|"best"|"frame"|"proof"|"window";
type Credit = Pick<Issue,"lead"|"name">;
const prefix="cdmx-pie-v1-";
const dirty=new Map<Key,string|undefined>(), known=new Map<Key,string>();

function read(key:Key) {
  if (!dirty.has(key)) {
    try {
      const value=localStorage.getItem(prefix+key);
      if (value===null) known.delete(key); else known.set(key,value);
    } catch { /* Keep the session copy. */ }
  }
  return known.get(key);
}

function proof(value?:string):Credit|undefined {
  if (!value || value.length>54) return;
  const name=value.slice(1);
  if ((value[0]!=="0" && value[0]!=="1") || !/[\p{L}\p{N}]/u.test(name) || signature(name)!==name) return;
  return {name,lead:value[0]==="0"?"then":"now"};
}
const points=(value?:string)=>value && /^(?:[0-9]|1[0-3])$/.test(value) ? Number(value) : -1;
const dedication=(value?:string)=>value==="1"?"mine":value==="2"?"grandma":undefined;
function store(key:Key,value:string) {
  if (!dirty.has(key)) dirty.set(key,read(key));
  known.set(key,value);
  flushIssue();
}
// A file and its royalty are independent. Never let an oversized JPEG
// prevent an edition going to press or a later tab improving the score.
export function flushIssue() {
  for (const [key,original] of dirty) {
    try {
      const saved=localStorage.getItem(prefix+key)??undefined;
      const value=known.get(key)!;
      // A reprint can update the byline or image, but only the first
      // successful publication gets to dedicate copy 01.
      if (saved && (key==="window" && dedication(saved) || key==="best" && points(saved)>points(value) ||
        saved!==original && (key==="proof" && proof(saved) || key==="frame" && isFinishPrint(saved)))) {
        known.set(key,saved);
      } else localStorage.setItem(prefix+key,value);
      dirty.delete(key);
    } catch { /* A session print and the fee still count in this tab. */ }
  }
  return !dirty.has("proof") && !dirty.has("best") && !dirty.has("market");
}
export function pieTemporary() { flushIssue(); return dirty.size>0; }
export function found() { return read("market")==="1"; }
export function bestDance() { return points(read("best")); }
export function credit() { return found() && bestDance()>=0 ? proof(read("proof")) : undefined; }
export function firstCopy():"mine"|"grandma"|undefined {
  if (credit()) return dedication(read("window"));
}
export function published() { return firstCopy()!==undefined; }
export function nextPie():PieAct {
  return !found()?"market":bestDance()<0?"baile":!credit()?"issue":"window";
}
export function canPlay(id:PieAct) {
  return isPie(id) && visit().count>0 && pieActs.indexOf(id)<=pieActs.indexOf(nextPie());
}
export function dancePhoto() {
  const image=read("frame");
  if (isFinishPrint(image)) return image;
}
export function markRoll() {
  if (!canPlay("market")) return false;
  store("market","1");
  return true;
}
export function saveDance(score:number,photo?:string) {
  if (!canPlay("baile") || !Number.isInteger(score) || score<0 || score>13) return false;
  store("best",String(Math.max(score,bestDance())));
  if (isFinishPrint(photo)) store("frame",photo!);
  return true;
}
export function sign(lead:Lead,name:string) {
  if (!canPlay("issue") || (lead!=="then" && lead!=="now")) return;
  const value=(lead==="then"?"0":"1")+signature(name);
  if (!proof(value)) return;
  const added=credit()?0:issuePay;
  store("proof",value);
  return {added};
}
export function hang(to:"mine"|"grandma"="mine") {
  if (!canPlay("window") || (to!=="mine" && to!=="grandma")) return false;
  if (!firstCopy()) store("window",to==="mine"?"1":"2");
  return true;
}
