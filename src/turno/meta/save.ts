/** Keep the promise to Nico even on a device with no room for a second
 * negative. A proof belongs to this browser until the player sends it. */
const key="cdmx-meta-v1", print=key+"-print";
let pending=false, copy:string|undefined, original:string|null|undefined;
export const isFinishPrint=(jpeg?:string|null):jpeg is string=>typeof jpeg==="string" && jpeg.length>=31 && jpeg.length<900000 &&
  jpeg.startsWith("data:image/jpeg;base64,/9j/") && (jpeg.length-23)%4===0 &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(jpeg.slice(23));

function read(k:string) {
  try { return localStorage.getItem(k); } catch { return undefined; }
}
export function sent() {
  return pending || read(key)==="1";
}
export function finishImage() {
  if (copy) return copy;
  const jpeg=read(print);
  if (isFinishPrint(jpeg) && sent()) return jpeg;
}
export function flushFinish() {
  try {
    if (pending) {
      localStorage.setItem(key,"1");
      pending=false;
    }
    if (copy) {
      const stored=localStorage.getItem(print);
      // A failed retake must not overwrite a newer print from another tab.
      if (original===stored || !isFinishPrint(stored)) localStorage.setItem(print,copy);
      copy=undefined; original=undefined;
    }
  } catch { /* Preserve a downloadable session copy. */ }
  return pending || !!copy;
}
export function sendFinish(image:string) {
  if (!isFinishPrint(image)) return false;
  original=read(print);
  copy=image;
  pending=true;
  flushFinish();
  return true;
}
