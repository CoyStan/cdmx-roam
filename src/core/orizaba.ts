// Optional street materials, requested only after the first playable frame.
import { SRGBColorSpace, Vector2, TextureLoader, Texture, type WebGLRenderer } from "three";
import { asset } from "./asset";

export const scans = {
  uDColor: { value: null as Texture | null },
  uDRelief: { value: null as Texture | null },
  uShopCenter: { value: new Vector2() },
  uOpenings: { value: null as Texture | null },
  uScans: { value: 0 },
};
let queued = false, failures = 0, retryAt = 0;
const retryDelays = [5000, 20000];

/** A Blob lets the browser schedule decoding away from the render thread.
 * On Chrome a loaded but undecoded HTMLImageElement passed to
 * createImageBitmap can block the next several frames on its own. */
export async function loadStreetAtlas(path: string): Promise<Texture> {
  if (typeof createImageBitmap === "function" && typeof fetch === "function") {
    const response = await fetch(asset(path));
    if (!response.ok) throw new Error("Street atlas HTTP " + response.status);
    const blob = await response.blob();
    try {
      const bitmap = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
      const map = new Texture(bitmap);
      map.flipY = false;
      map.needsUpdate = true;
      map.addEventListener("dispose", () => bitmap.close());
      return map;
    } catch { /* Older mobile engines can reject bitmap options. */ }
  }
  const map = await new TextureLoader().loadAsync(asset(path));
  map.flipY = false;
  await (map.image as HTMLImageElement | null)?.decode?.().catch(() => {});
  return map;
}

export function afterStreetFrame(renderer: WebGLRenderer, mobile = false) {
  if (queued || (retryAt && performance.now() < retryAt)) return;
  queued = true;
  // The title also renders the scene. The caller waits for play, then
  // we yield through paint before requesting either optional atlas.
  if (!failures) performance.mark("orizaba-play-frame");
  requestAnimationFrame(() => requestAnimationFrame(() => void loadScans(renderer, mobile)));
}

async function loadScans(renderer: WebGLRenderer, mobile: boolean) {
  const staged: Texture[] = [];
  let closed = false, lost = false;
  // A lost and restored context between uploads must invalidate both maps.
  // The main loop already waits for restoration before calling us again.
  const interrupt = () => { lost = true; };
  function interrupted() {
    if (renderer.getContext().isContextLost()) lost = true;
    return lost;
  }
  renderer.domElement.addEventListener("webglcontextlost", interrupt);
  try {
    if (interrupted()) return;
    performance.mark(failures ? "orizaba-retry" : "orizaba-after-frame");
    // Same UVs on the half-size pair. Each gutter is still four texels.
    // Keep the originals on desktop even when the viewport is narrow.
    const suffix = mobile ? "-1024.webp" : ".webp";
    const [color, relief] = await Promise.all(["surfaces", "relief"].map(async name => {
      const map = await loadStreetAtlas("orizaba/" + name + suffix);
      // The other request may already have failed.
      if (closed) map.dispose();
      else staged.push(map);
      return map;
    }));
    color.colorSpace = SRGBColorSpace;
    // The maps can decode concurrently, but upload only one per frame.
    for (const t of [color, relief]) {
      if (interrupted()) return;
      t.anisotropy = 4;
      await new Promise(requestAnimationFrame);
      if (interrupted()) return;
      renderer.initTexture(t);
    }
    if (interrupted()) return;
    scans.uDColor.value = color;
    scans.uDRelief.value = relief;
    scans.uScans.value = 1;
    performance.mark("orizaba-ready");
  } catch {
    // The underlying street material remains usable.
  } finally {
    closed = true;
    renderer.domElement.removeEventListener("webglcontextlost", interrupt);
    if (!scans.uScans.value) {
      for (const t of staged) t.dispose();
      staged.length = 0;
      // No timers or retries in a paused or lost context. Keep a hard cap
      // even for repeated losses and retain the fallback if it is reached.
      if (failures < retryDelays.length) {
        retryAt = lost ? 0 : performance.now() + retryDelays[failures];
        failures++;
        queued = false;
      }
    }
  }
}

// Four columns, two rows. Texture derivatives precede wrapping to prevent
// stripes at tile boundaries. Eight pixels of gutter on each side.
export const SCAN_PARS = /* glsl */ `
uniform sampler2D uDColor, uDRelief, uOpenings;
uniform float uScans;
uniform vec2 uShopCenter;
vec3 scanned(float slot, vec2 p, out vec3 relief) {
  vec2 st = (vec2(mod(slot,4.),floor(slot*.25))+.015625+.96875*fract(p))*vec2(.25,.5);
  vec2 scale = vec2(.2421875,.484375);
  vec2 dx = dFdx(p)*scale, dy = dFdy(p)*scale;
  relief = textureGrad(uDRelief,st,dx,dy).xyz;
  return textureGrad(uDColor,st,dx,dy).rgb;
}
`;
