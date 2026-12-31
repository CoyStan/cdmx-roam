// A byline stays on this device. Limit its length on the actual print,
// remove directional overrides and never write player text as markup.
export function signature(value:string) {
  return Array.from(value.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} .’'·_-]/gu,"")
    .replace(/ +/g," ").trim()).slice(0,24).join("").trim();
}
