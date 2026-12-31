import { flushAddress, replied } from "../monday/save";

export type Way = "air" | "hand";
export type Eye = "wink" | "open";
export type BlueAct = "parcel" | "press" | "last" | "theatre";
export const blueActs: BlueAct[] = ["parcel","press","last","theatre"];
export const isBlue = (id: string): id is BlueAct => blueActs.some(a=>a===id);
export const showPay = 220;
export type Booking = {
  opened: boolean;
  eye?: Eye;
  shot?: Way;
  sent: boolean;
  paid: boolean;
  reserved: boolean;
  encore: boolean;
};

const prefix = "cdmx-azul-v1-";
type Piece = "opened" | "eye" | "shot" | "jpeg" | "sent" | "paid" | "reserved" | "encore";
const memory = new Map<Piece,string>(), pending = new Set<Piece>();
function read(part:Piece) {
  if (!pending.has(part)) {
    try {
      const value = localStorage.getItem(prefix+part);
      if (value === null) memory.delete(part); else memory.set(part,value);
    } catch { /* Preserve the current visit when storage is unavailable. */ }
  }
  return memory.get(part);
}
function valid(part:Piece, value:string | null | undefined) {
  return part==="eye" ? value==="open" || value==="wink" :
    part==="shot" ? value==="air" || value==="hand" :
    part==="jpeg" ? !!value && /^(air|hand):data:image\/jpeg;base64,\/9j\//.test(value) &&
      value.length>34 && value.length<900010 : value==="1";
}
function record(part:Piece,value="1") {
  if (!valid(part, value)) return;
  // A spool gets one exposure. On a replay keep the original proof, even
  // when another tab has already developed it or filled the photo store.
  if (!valid(part, read(part))) {
    memory.set(part,value);
    pending.add(part);
  }
  store();
}
function store() {
  for (const part of pending) {
    try {
      const existing = localStorage.getItem(prefix+part);
      const value = memory.get(part)!;
      if (part==="jpeg" && value.split(":",1)[0] !== localStorage.getItem(prefix+"shot")) {
        if (pending.has("shot")) continue;
        pending.delete(part);
        memory.delete(part);
        continue;
      }
      if (valid(part,existing)) memory.set(part,existing!);
      else localStorage.setItem(prefix+part,value);
      pending.delete(part);
    } catch { /* A photo can be larger than the space left for it. */ }
  }
}

export function booking(): Booking {
  const opened = replied() && read("opened")==="1";
  const mark = opened ? read("eye") : undefined;
  const eye = mark==="open" || mark==="wink" ? mark : undefined;
  const way = eye ? read("shot") : undefined;
  const shot = way==="air" || way==="hand" ? way : undefined;
  const sent = !!shot && read("sent")==="1";
  const paid = sent && read("paid")==="1";
  const reserved = paid && read("reserved")==="1";
  return {opened,eye,shot,sent,paid,reserved,encore:reserved && read("encore")==="1"};
}
export function nextBlue(b=booking()):BlueAct {
  return !b.opened ? "parcel" : !b.eye ? "press" : !b.sent ? "last" : "theatre";
}
export function blueTemporary() { return pending.size>0; }
export function flushShow() {
  store();
  if (!booking().paid) return true;
  return flushAddress() && ![...pending].some(p=>p!=="jpeg" && p!=="reserved" && p!=="encore");
}
export function openCase() {
  if (replied()) record("opened");
}
export function printEye(eye:Eye) {
  if (booking().opened) record("eye",eye);
}
export function expose(way:Way,jpeg?:string) {
  const b=booking();
  if (!b.eye || b.shot || !valid("shot",way)) return;
  record("shot",way);
  if (jpeg && read("shot")===way) record("jpeg",way+":"+jpeg);
}
export function lastImage(shot=booking().shot) {
  if (!shot) return;
  const value=read("jpeg");
  if (value?.startsWith(shot+":") && valid("jpeg",value)) return value.slice(shot.length+1);
}
export function leaveCards() {
  if (booking().shot) record("sent");
}
export function playShow(way:Way) {
  const b=booking();
  if (!b.sent || !valid("shot",way)) return 0;
  if (b.shot!==way) {
    if (b.reserved) record("encore");
    return 0;
  }
  if (b.paid) return 0;
  record("paid");
  return showPay;
}
export function reserveSeat() {
  if (booking().paid) record("reserved");
}
