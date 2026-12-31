import { isFinishPrint } from "../meta/save";

export interface Exposure {
  second:boolean;
  seconds:number;
  guided:boolean;
  ponytail:boolean;
  orange:boolean;
}
type Kind="sprint"|"sketch";
const prefix="cdmx-doble-v1-";
interface Keepsake { meta:Exposure; jpeg?:string; printed?:Exposure }
const pending=new Map<Kind,Keepsake>();

const kind=(take:Exposure):Kind=>take.second?"sprint":"sketch";
function valid(meta:Exposure) {
  return !!meta && typeof meta.second==="boolean" && typeof meta.guided==="boolean" &&
    typeof meta.ponytail==="boolean" && typeof meta.orange==="boolean" &&
    Number.isFinite(meta.seconds) && meta.seconds>0 && meta.seconds<=600;
}
function better(t:Exposure,old?:Exposure) {
  if (!old) return true;
  if (!t.second) return false;
  return t.guided!==old.guided ? !t.guided : t.seconds<old.seconds;
}
function parse(which:Kind,s:string|null) {
  if (!s || s.length>256) return;
  try {
    const meta:Exposure=JSON.parse(s);
    if (valid(meta) && kind(meta)===which) return meta;
  } catch { /* A damaged receipt is never a record. */ }
}

// Store both endings. The fastest run and the best available negative can
// differ when the browser has space for a time but not another photograph.
// Give the image its own exposure so reprints never claim the wrong time.
function disk(which:Kind,withImage:boolean):Keepsake | undefined {
  const key=prefix+which;
  const meta=parse(which,localStorage.getItem(key));
  if (!meta) return;
  if (withImage) {
    const image=localStorage.getItem(key+"-negative");
    if (image && image.length<900260) {
      const split=image.indexOf("|");
      const printed=split>0 && parse(which,image.slice(0,split));
      const jpeg=image.slice(split+1);
      if (printed && isFinishPrint(jpeg)) return {meta,jpeg,printed};
    }
  }
  return {meta};
}
function merge(a:Keepsake,b?:Keepsake):Keepsake {
  const meta=better(a.meta,b?.meta)?a.meta:b!.meta;
  const {printed,jpeg}=a.printed && better(a.printed,b?.printed)?a:b??a;
  return {meta,printed,jpeg};
}
export function flushAlbums() {
  for (const [which,take] of pending) {
    try {
      const old=disk(which,true), key=prefix+which;
      const best=merge(take,old);
      if (best.meta!==old?.meta) localStorage.setItem(key,JSON.stringify(best.meta));
      if (best.jpeg && best.printed!==old?.printed) {
        localStorage.setItem(key+"-negative",JSON.stringify(best.printed)+"|"+best.jpeg);
      }
      pending.delete(which);
    } catch { /* The session can still export its original photograph. */ }
  }
  return pending.size>0;
}
export function keepsake(which:Kind,withImage=false):Keepsake|undefined {
  const take=pending.get(which);
  try {
    const old=disk(which,withImage);
    return take?merge(take,old):old;
  } catch {return take;}
}
export function keep(take:Exposure,jpeg?:string) {
  if (!valid(take)) return false;
  const which=kind(take), old=keepsake(which,true);
  const accepted=better(take,old?.meta);
  const meta={...take}, negative=isFinishPrint(jpeg)?{jpeg,printed:meta}:undefined;
  if (accepted || negative && better(take,old?.printed)) {
    pending.set(which,merge({meta,...negative},old));
    flushAlbums();
  }
  return accepted;
}
