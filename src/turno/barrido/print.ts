/** The paper print has its own quota. A failed image write can never void
 * the job or displace the permanent first photo of Luz. */
export const sweepKey = "cdmx-barrido-print-v1";
const valid = (jpeg: unknown): jpeg is string =>
  typeof jpeg === "string" && jpeg.length > 30 && jpeg.length <= 900000 &&
  jpeg.startsWith("data:image/jpeg;base64,/9j/");

let temporary: string | undefined, replaced: string | null | undefined;
export function mountedPrint() {
  let stored: string | null;
  try { stored = localStorage.getItem(sweepKey); }
  catch { return temporary; }
  // If another tab mounted a different picture, leave its print alone.
  if (temporary && (replaced === undefined || stored === replaced)) return temporary;
  temporary = undefined;
  return valid(stored) ? stored : undefined;
}
export function mountPrint(jpeg: string) {
  if (!valid(jpeg)) return false;
  replaced = undefined;
  try {
    replaced = localStorage.getItem(sweepKey);
    localStorage.setItem(sweepKey,jpeg);
    temporary = undefined;
  } catch { temporary = jpeg; }
  window.dispatchEvent(new Event("cdmx-barrido"));
  return !temporary;
}
export function printTemporary() { return !!temporary; }
