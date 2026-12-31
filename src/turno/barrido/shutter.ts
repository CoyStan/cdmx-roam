/**
 * A short, actual exposure. Blend a bounded burst of rendered frames rather
 * than smearing a screenshot after the fact. Pan with the car to keep its
 * lettering sharp while the shop slides across the background. On a slow
 * device, or with limited motion, one frame still gives a complete picture.
 */
export function openShutter(still: boolean) {
  let sheet: HTMLCanvasElement | undefined;
  let total = 0, start = -1, previous = -1, frames = 0;
  const dispose = () => {
    if (sheet) sheet.width = sheet.height = 0;
    sheet = undefined;
  };
  const finish = () => {
    try {
      const image = sheet?.toDataURL("image/jpeg", .87);
      if (image?.startsWith("data:image/jpeg;base64,/9j/") && image.length < 900000) return image;
    } catch { /* An interrupted WebGL context can always be retried. */ }
    finally { dispose(); }
    return "";
  };
  return {
    dispose,
    // undefined while the shutter is open. Empty string asks for a new take.
    frame(source: HTMLCanvasElement, t: number, endOfPass = false): string | undefined {
      if (start < 0) start = t;
      if (t-start > .074) return finish();
      // A shot taken in the final 47 ms may have only one usable frame.
      // The vehicle clock stops at the bend, so never wait for another.
      if (t === previous) return endOfPass ? finish() : undefined;
      previous = t;
      const w = Math.min(source.width, Math.round(source.height * 1.9));
      const h = Math.min(source.height, Math.round(source.width * 1.25));
      if (!w || !h) return finish();
      if (!sheet) {
        const scale = Math.min(1, 960 / Math.max(w,h));
        sheet = document.createElement("canvas");
        sheet.width = Math.round(scale*w);
        sheet.height = Math.round(scale*h);
      }
      if (Math.abs(w/h - sheet.width/sheet.height) > .02) return finish();
      try {
        const c = sheet.getContext("2d", { alpha: false });
        if (!c) { dispose(); return ""; }
        // Weight the opening frame more heavily. A slow renderer cannot
        // produce a continuous trail between widely separated frames.
        const weight = frames ? Math.max(.15, .8 - 7 * (t-start)) : 1;
        c.globalAlpha = weight / (total += weight);
        c.drawImage(source,(source.width-w)*.5,(source.height-h)*.5,w,h,0,0,sheet.width,sheet.height);
      } catch { dispose(); return ""; }
      if (++frames >= 14 || still || endOfPass || t-start >= .047) return finish();
    },
  };
}
