// Small helpers: elements, bilingual text that switches live, and the icon set.
import type { Lang } from "../core/types";

export function el<K extends keyof HTMLElementTagNameMap = "div">(cls: string, tag: K = "div" as K, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); e.className = cls; e.append(...kids); return e;
}
let lang: Lang = "es";
const bound = new Set<() => void>();
export const tr = (es: string, en: string) => (lang === "en" ? en : es);
/** Text (or an attribute) that follows the language. */
export function say<T extends Element>(e: T, es: string, en: string, attr = ""): T {
  const run = () => { const s = tr(es, en); if (attr) e.setAttribute(attr, s); else e.textContent = s; };
  bound.add(run); run(); return e;
}
export function setLang(l: Lang) { lang = l; document.documentElement.lang = l; for (const f of bound) f(); }
export const onLang = (f: () => void) => { bound.add(f); f(); };
/** Round button with a label for screen readers and a tooltip. */
export function round(icon: string, es: string, en: string, run: (() => void) | null, key = "", cls = ""): HTMLButtonElement {
  const b = el("rb " + cls, "button"); b.type = "button"; b.innerHTML = icon; if (key) b.append(el("key", "kbd", key));
  say(b, es, en, "aria-label"); say(b, es + (key ? ` (${key})` : ""), en + (key ? ` (${key})` : ""), "title");
  if (run) b.addEventListener("click", () => { run(); b.blur(); }); return b;
}
/** "Avenida Paseo de la Reforma" reads better as people say it. */
export const street = (n: string) => n.replace(/^Avenida (?=Paseo|Calzada)/, "").replace(/^Avenida /, "Av. ").replace(/^Calle /, "");
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

const i = (d: string, extra = "") => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;
export const ICON = {
  more: i('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  camera: i('<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.500a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.4"/>'),
  sound: i('<path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.500a7.8 7.8 0 0 1 0 11"/>'),
  mute: i('<path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500Z"/><path d="m16 9.5 5 5M21 9.500l-5 5"/>'),
  dia: i('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.400M5.6 18.4 7 17M17 7l1.4-1.4"/>'),
  atardecer: i('<path d="M7.5 15a4.5 4.5 0 0 1 9 0M3 15h2M19 15h2M12 6v2.500M5.6 8.6 7.2 10.200M18.4 8.600l-1.6 1.600M4 18.500h16M8 21.500h8"/>'),
  noche: i('<path d="M19.5 14.500A8 8 0 0 1 9.5 4.500a8 8 0 1 0 10 10Z"/>'),
  pause: i('<path d="M9 6v12M15 6v12"/>', 'class="fat"'),
  map: i('<path d="m3.5 6.5 5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2ZM9 4.500v13M15 6.500v13"/>'),
  car: i('<path d="M4 16.500v-4l2-5h12l2 5v4ZM4 12.500h16M6 16.500V19M18 16.500V19"/><path d="M7.5 14.500h.01M16.5 14.500h.01"/>'),
  view: i('<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.7"/>'),
  horn: i('<path d="M3.5 10v4h3l9 4.500v-13l-9 4.500ZM18.5 9.500a4 4 0 0 1 0 5"/>'),
  radio: i('<rect x="3" y="8" width="18" height="13" rx="2.5"/><path d="m5 8 13-5M6.5 13h4M6.5 16h2"/><circle cx="15.5" cy="14.5" r="2.5"/>'),
  siren: i('<path d="M6.5 18v-5.500a5.5 5.5 0 0 1 11 0V18M4.5 18h15v2.500h-15ZM12 3v1.500M4.5 6l1.2 1.200M19.5 6l-1.2 1.2"/>'),
  jump: i('<path d="m6 13 6-6 6 6M6 18.500l6-6 6 6"/>'),
  run: i('<circle cx="14.5" cy="4.5" r="1.7"/><path d="m8 9.5 4-2 2.5 2.5 1 2.5 3 .5M12 8l-1.5 5.5 3.5 2.5.5 5M10.5 13.5 9 17l-4 .5"/>'),
  exit: i('<path d="M13 4.500H6v15h7M10.5 12H20M16.5 8.5 20 12l-3.5 3.5"/>'),
  close: i('<path d="m6 6 12 12M18 6 6 18"/>'),
  back: i('<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>'),
  play: i('<path d="M7.5 4.500v15l12-7.500Z"/>', 'class="solid"'),
  pin: i('<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>'),
  locate: i('<circle cx="12" cy="12" r="6"/><path d="M12 2.500V6M12 18v3.500M2.5 12H6M18 12h3.5"/>'),
};
