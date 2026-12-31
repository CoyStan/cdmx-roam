/** One fee per favor. Carry the previous dedication right through a replay.
 * Keep the cab, checkpoint and final knot in one atomic storage write. */
export type Knot = "mirror" | "print";
export type Leg = "mono" | "mono-cab" | "mono-tie";
export const knotFee = 70;
export const isRibbon = (id:string):id is Leg => id==="mono" || id==="mono-cab" || id==="mono-tie";

type Trip = Readonly<{rev:number;leg:Leg;cab:0|1;mark?:Knot}>;
const proof="cdmx-lazo-v1";
const valid=(v:unknown):v is Knot=>v==="mirror" || v==="print";
let raw:string|null=null, pending=false, current:Trip={rev:0,leg:"mono",cab:1};

function decode(value:string|null):Trip {
  const start:Trip={rev:0,leg:"mono",cab:1};
  if (!value) return start;
  if (valid(value)) return {...start,mark:value};
  try {
    const data=JSON.parse(value);
    if (data && Number.isSafeInteger(data.rev) && data.rev>0 && data.rev<Number.MAX_SAFE_INTEGER &&
        isRibbon(data.leg) && (data.cab===0 || data.cab===1) && (data.mark===undefined || valid(data.mark))) {
      return {rev:data.rev,leg:data.leg,cab:data.cab,mark:data.mark};
    }
  } catch { /* A malformed receipt is worth nothing. */ }
  return start;
}

// A trip can finish with storage blocked. Retry only while the last observed
// record is still current. A different tab may since have started another trip.
export function trip():Trip {
  try {
    const disk=localStorage.getItem(proof);
    if (raw!==disk) {
      current=decode(disk);
      raw=disk;
      pending=false;
    }
  } catch { /* Use this tab's current leg until storage returns. */ }
  return current;
}
export function flushKnot() {
  if (!pending) return true;
  trip();
  if (!pending) return true;
  try {
    // Read access can be blocked independently from a failed write.
    if (localStorage.getItem(proof)!==raw) {trip();return !pending;}
    const next=JSON.stringify(current);
    localStorage.setItem(proof,next);
    raw=next;
    pending=false;
    return true;
  } catch { return false; }
}
export const knot=()=>trip().mark;
export const knotTemporary=()=>pending;
export const nextLeg=()=>trip().leg;
function advance(prior:Trip,leg:Leg,cab=prior.cab,mark=prior.mark) {
  const next:Trip={rev:prior.rev+1,leg,cab,mark};
  current=next;
  pending=true;
  flushKnot();
  return current===next;
}
export function checkpoint(leg:"mono-cab"|"mono-tie",prior=trip(),cab=prior.cab) {
  if (trip()!==prior || (leg==="mono-cab" ? prior.leg!=="mono" : leg!=="mono-tie" || prior.leg!=="mono-cab")) return false;
  return advance(prior,leg,cab);
}
/** Zero is a genuine replay. A declined or stale action has no result. */
export function tie(choice:Knot,prior=trip()) {
  if (!valid(choice) || trip()!==prior || prior.leg!=="mono-tie") return;
  if (advance(prior,"mono",prior.cab,choice)) return prior.mark?0:knotFee;
}
