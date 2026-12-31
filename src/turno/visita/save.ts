import { booking } from "../azul/save";
import { prints, type PrintId } from "../portfolio/book";
export type { PrintId };

export type FamilyAct = "bus" | "cab" | "friend" | "family" | "fridge" | "finish";
export const familyActs: FamilyAct[] = ["bus","cab","friend","family","fridge"];
export const isFamily = (id:string):id is FamilyAct => id==="finish" || familyActs.some(v=>v===id);
export type Pose = "hug" | "wave";
export type Trip = {arrived:boolean; gift?:0|1; pose?:Pose};
export type VisitBook = {current?:PrintId; trips:Record<PrintId,Trip>; count:number};
const prefix = "cdmx-visita-v1-";
type Key = "current" | PrintId | `window-${PrintId}` | `family-${PrintId}`;
const cache = new Map<Key,string>(), dirty = new Map<Key,string|undefined>();
const receipt = /^1([01][hw]?)?$/;
const isPrint = (v:unknown):v is PrintId => prints.some(id=>id===v);
const isPhoto = (v?:string) => v && v.length>=31 && v.length<=900000 && v.startsWith("data:image/jpeg;base64,/9j/");
function read(key:Key) {
  if (!dirty.has(key)) {
    try {
      const value = localStorage.getItem(prefix + key);
      if (value === null) cache.delete(key);
      else cache.set(key,value);
    } catch { /* A revoked storage permission shouldn't end the visit. */ }
  }
  return cache.get(key);
}
function flush() {
  for (const [key,original] of dirty) {
    try {
      const saved=localStorage.getItem(prefix+key)??undefined;
      const value=cache.get(key)!;
      // Someone may have finished the same visit or replaced a negative
      // in another tab while this one was out of space. Never replay an
      // older write over a completed visit, even on the same pose.
      const advanced=saved!==undefined && original!==saved &&
        (isPrint(key) ? receipt.test(saved) && saved.length>=value.length :
          key==="current" ? isPrint(saved) : isPhoto(key.startsWith("family-")?saved.slice(1):saved));
      if (key.startsWith("family-")) {
        const owner=key.slice(7) as PrintId;
        if (dirty.has(owner)) continue;
        if (localStorage.getItem(prefix+owner)?.[2]!==value[0]) {
          dirty.delete(key); cache.delete(key); continue;
        }
      }
      if (advanced) cache.set(key,saved);
      else localStorage.setItem(prefix+key,value);
      dirty.delete(key);
    } catch { /* Large prints may outgrow the device's photo storage. */ }
  }
}
function write(key:Key,value:string) {
  if (!dirty.has(key)) dirty.set(key,read(key));
  cache.set(key,value); flush();
}
function trip(id:PrintId):Trip {
  const value = read(id);
  if (!value || !receipt.test(value)) return {arrived:false};
  const gift = value[1]==="0" ? 0 : value[1]==="1" ? 1 : undefined;
  return {arrived:true,gift,pose:value[2]==="h"?"hug":value[2]==="w"?"wave":undefined};
}
export function visit():VisitBook {
  const trips:VisitBook["trips"]={vera:{arrived:false},lola:{arrived:false},tere:{arrived:false}};
  if (!booking().reserved) return {trips,count:0};
  const id = read("current");
  for (const key of prints) trips[key] = trip(key);
  return {trips,current:isPrint(id)?id:undefined,count:prints.filter(key=>trips[key].pose).length};
}
export function nextFamily(v=visit()):Exclude<FamilyAct,"finish"> {
  const t=v.current && v.trips[v.current];
  return !t ? "bus" : !t.arrived ? "cab" : t.gift===undefined ? "friend" : !t.pose ? "family" : "fridge";
}
// The two stories may have been played in either order. Never require the
// race to unlock the room, the three portraits or the folded note.
export function finishAvailable(done:ReadonlySet<string>, v=visit()) {
  return done.has("night") && v.count>0;
}
export function visitTemporary() { flush(); return dirty.size>0; }
export function chooseVisit(id:PrintId) {
  if (!isPrint(id) || !booking().reserved) return false;
  write("current",id);
  return true;
}
// Trip markers belong to the contact. Another tab may have started a
// different route since this taxi left Lafragua.
export function arriveAt(id:PrintId) {
  if (!isPrint(id) || !booking().reserved) return;
  if (!trip(id).arrived) write(id,"1");
}
export function give(id:PrintId,gift:0|1) {
  if (!isPrint(id) || !booking().reserved || gift!==0 && gift!==1) return false;
  const before=trip(id);
  if (!before.arrived) return false;
  write(id,"1"+gift+(before.pose?.charAt(0)??""));
  return true;
}
export function rememberPose(id:PrintId,pose:Pose) {
  if (!isPrint(id) || !booking().reserved || (pose!=="wave" && pose!=="hug")) return false;
  const gift=trip(id).gift;
  if (gift===undefined) return false;
  write(id,"1"+gift+pose[0]);
  return true;
}
export function keepFamily(id:PrintId,image:string,pose:Pose) {
  if (!isPhoto(image) || !rememberPose(id,pose)) return false;
  write(`family-${id}`,pose[0]+image);
  return true;
}
export function keepWindow(id:PrintId,image:string) {
  if (!isPrint(id) || !booking().reserved || !isPhoto(image)) return false;
  write(`window-${id}`,image);
  return true;
}
export function familyImage(id:PrintId,pose=trip(id).pose) {
  if (!pose) return;
  const frame = read(`family-${id}`);
  if (frame?.[0]===pose[0] && isPhoto(frame.slice(1))) return frame.slice(1);
}
export function windowImage(id:PrintId) {
  const image=read(`window-${id}`);
  return isPhoto(image) ? image : undefined;
}
