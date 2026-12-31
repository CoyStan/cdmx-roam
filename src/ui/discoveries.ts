import { el, onLang, tr } from "./dom";

// The passport owns the canonical IDs and count. Both views subscribe to
// that one catalogue, including sites registered after the HUD is mounted.
const views = new WeakMap<HTMLElement, (count: number, total: number) => void>();
export function publishProgress(root: HTMLElement, count: number, total: number) {
  views.get(root)?.(count, total);
}

export function createDiscoveries(root: HTMLElement) {
  const counter = el("discovered", "strong"), toggle = el("journal-toggle", "button");
  toggle.type = "button";
  toggle.setAttribute("aria-haspopup", "dialog");
  let visited = 0, available = 0;
  function refresh() {
    const count = available ? visited + " / " + available : "";
    counter.textContent = count;
    counter.setAttribute("aria-label", tr("Lugares descubiertos", "Places discovered") + " " + count);
    toggle.textContent = tr("Pasaporte CDMX", "CDMX Passport") + " · " + count;
  }
  views.set(root, (count, total) => { visited = count; available = total; refresh(); });
  onLang(refresh);
  return { counter, toggle };
}
export type Discoveries = ReturnType<typeof createDiscoveries>;
