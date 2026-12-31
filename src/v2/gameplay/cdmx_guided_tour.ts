// Create after createUi, before photo mode's capture listener. Call update
// before chunks.update(). While active, skip player, driving, photo and
// activities, keeping the normal world and render passes.
import { corridor, project } from "../../core/region";
import type { Game, Lang, Place } from "../../core/types";
import { MIRADORES } from "./roam_activities";

export interface GuidedTourOptions {
  /** Supplies streaming focus, mode guards and the normal teleport event. */
  game?: Pick<Game, "focus" | "mode" | "paused" | "photo" | "lang" | "emit">;
  lang?: Lang;
  /** Overrides game.emit("teleport", place), e.g. for a custom travel system. */
  onDropIn?: (place: Place, stop: GuidedTourStop) => void;
}

export interface TourCamera {
  position: { set(x: number, y: number, z: number): void };
  lookAt(x: number, y: number, z: number): void;
}

export interface GuidedTour {
  isActive(): boolean;
  toggle(): void;
  start(): void;
  stop(): void;
  nextStop(): void;
  prevStop(): void;
  /** Seconds. The tour owns the camera through the drop-in fade. */
  update(dt: number, camera: TourCamera): void;
  getCurrentStop(): GuidedTourStop;
  setLanguage(lang: Lang): void;
  dispose(): void;
}

const ORBIT = 8, RAD = Math.PI / 180;
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// Preserve the surveyed route separately from the actual model centres in
// landmarks.json. V2 replacements inherit those centres. The third point is a
// street approach, so the normal teleport never puts a walker inside a model.
function shot(id: typeof MIRADORES[number]["id"] | "san-angel", lat: number, lon: number,
  es: string, en: string, sub: string, subEn: string,
  aim: [number, number, number], radius: number, low: number, from: number, to: number) {
  const target = { x: aim[0], y: aim[1], z: aim[2] };
  const { x, z } = id === "san-angel" ? { x: -2541, z: 8587 } : MIRADORES.find(m => m.id === id)!;
  const place: Place = { id, es, en, sub, x, z, heading: Math.atan2(target.x - x, target.z - z), target };
  return { id, lat, lon, ...project(lat, lon), es, en, sub, subEn, target, place,
    radius, low, from: from * RAD, to: to * RAD };
}

const studio = project(19.3497, -99.1920);
const plaza = project(19.4326, -99.1332);
const stops = [
  shot("angel", 19.4270, -99.1677, "Ángel de la Independencia", "Angel of Independence",
    "Paseo de la Reforma", "Paseo de la Reforma", [0, 23, 0], 82, 47, 105, -26),
  shot("castillo", 19.4204, -99.1819, "Castillo de Chapultepec", "Chapultepec Castle",
    "Puerta de los Leones", "Lions’ Gate", [-1513.71, 49, 723.71], 213, 64, -58, 56),
  shot("soumaya", 19.4407, -99.2047, "Museo Soumaya", "Soumaya Museum",
    "Nuevo Polanco", "Nuevo Polanco", [-3879.22, 24, -1512.30], 122, 50, 9, 129),
  shot("bellasartes", 19.4352, -99.1412, "Palacio de Bellas Artes", "Palace of Fine Arts",
    "Torre Latinoamericana", "Torre Latinoamericana", [2772.52, 27, -941.15], 130, 58, 39, 174),
  shot("zocalo", 19.4326, -99.1332, "Zócalo", "Zócalo",
    "Palacio Nacional, Catedral y SCJN", "National Palace, Cathedral & Supreme Court",
    [plaza.x, 12, plaza.z], 116, 49, 141, 12),
  shot("cibeles", 19.4195, -99.1639, "Roma Norte", "Roma Norte",
    "Fuente de Cibeles", "Cibeles Fountain", [142.31, 4, 772.45], 55, 35, 44, -84),
  // Clear the 69.6 m rooftop northwest of the tower.
  shot("wtc", 19.3948, -99.1746, "WTC", "WTC",
    "Polyforum Cultural Siqueiros", "Polyforum Cultural Siqueiros", [-650.14, 86, 3579.59], 205, 73, -36, -164),
  shot("casa-azul", 19.3552, -99.1625, "Coyoacán", "Coyoacán",
    "Casa Azul y Plaza Hidalgo", "Blue House & Hidalgo Square", [557.65, 5, 7955.51], 67, 37, -136, -7),
  // Use the playable V2 studio location instead of the off-map GLB.
  shot("san-angel", 19.3497, -99.1920, "San Ángel", "San Ángel",
    "Casa Estudio Diego y Frida", "Diego & Frida’s Studio House", [studio.x, 6, studio.z], 93, 42, 55, -55),
  shot("unam", 19.3333, -99.1872, "Ciudad Universitaria (UNAM)", "University City (UNAM)",
    "Biblioteca Central y Estadio Olímpico", "Central Library & Olympic Stadium",
    [-2064.22, 27, 10362.46], 125, 55, -73, 72),
];
export const tourArrivals = stops.map(stop => stop.place);
export type GuidedTourStop = Readonly<ReturnType<typeof shot>>;

// Cubic segments share zero endpoint velocity. Interpolate bearing separately
// so the lens never flips through its target on a change of travel direction.
const legs = stops.map((a, i) => {
  const b = stops[(i + 1) % stops.length];
  const dx = b.x - a.x, dz = b.z - a.z, bearing = Math.atan2(-dz, -dx);
  const duration = 4 + Math.hypot(dx, dz) / 335;
  return { a, b, duration, depart: turn(a.to, bearing), arrive: turn(bearing, b.from) };
});
const cycle = legs.reduce((sum, leg) => sum + ORBIT + leg.duration, 0);

function frame(index: number, time: number, camera: TourCamera, game: GuidedTourOptions["game"]) {
  const leg = legs[index], a = leg.a, b = leg.b;
  let x = a.target.x, y = a.target.y, z = a.target.z, radius = a.radius;
  let angle: number, height: number;
  if (time <= ORBIT) {
    angle = mix(a.from, a.to, ease(time / ORBIT));
    height = mix(a.low, 75, ease(Math.abs(2 * time / ORBIT - 1)));
  } else {
    const t = (time - ORBIT) / leg.duration, u = ease(t);
    const half = ease(Math.min(1, 2 * t)), second = ease(Math.max(0, 2 * t - 1));
    const lift = half - second;
    angle = a.to + leg.depart * half + leg.arrive * second;
    x = mix(x, b.target.x, u);
    z = mix(z, b.target.z, u);
    y = mix(y, b.target.y, u) + 35 * lift;
    radius = mix(radius, b.radius, u) + 195 * lift;
    // Clear the Reforma towers before crossing the skyline at cruise speed.
    height = 75 + 190 * ease(Math.min(1, 3.6 * Math.min(t, 1 - t)));
  }
  const cx = x + radius * Math.cos(angle), cz = z + radius * Math.sin(angle);
  camera.position.set(cx, height, cz);
  camera.lookAt(x, y, z);
  // Stream around the subject, including the last playable chunk at San Ángel.
  if (game) game.focus.set(z >= corridor.join ? Math.max(corridor.west + 1, x) : x, 0, z);
}

const css = `
#ui:has(> .cdmx-tour:not([hidden])) > :is(.hud,.stick){display:none}
#ui .cdmx-tour{position:absolute;inset:0;z-index:6;pointer-events:auto;display:flex;align-items:flex-end;
 padding:var(--gap);padding-left:calc(var(--l) + var(--gap));padding-bottom:calc(var(--b) + var(--gap));
 background:linear-gradient(25deg,rgba(8,11,21,.66),transparent 48%)}
.cdmx-tour article{max-width:100%;padding:12px 16px 14px;background:rgba(15,20,32,.86);
 border-left:7px double var(--pink);border-radius:0 14px 14px 0;box-shadow:0 8px 32px #0003}
.cdmx-tour small{font-size:15px;font-weight:600;letter-spacing:.1em;color:var(--gold);font-variant-numeric:tabular-nums}
#ui .cdmx-tour h2{font:600 clamp(24px,3vw,39px)/1.08 "Barlow Condensed","Arial Narrow",sans-serif;margin:3px 0}
.cdmx-tour nav{display:flex;gap:6px;margin-top:13px;flex-wrap:wrap}
#ui .cdmx-tour button{border-radius:9px;padding:0 clamp(9px,1.2vw,16px);min-height:42px;
 font-weight:600;background:#ffffff24;color:var(--cream)}
#ui .cdmx-tour button:last-child{background:var(--pink);color:white}
#ui .cdmx-tour button:hover{filter:brightness(1.16);box-shadow:inset 0 0 0 1px var(--cream)}
#ui .item.tour-launch{font-size:18px;color:var(--gold);height:auto;min-height:42px}
#ui .tour-curtain{position:absolute;inset:0;z-index:7;background:var(--ink);opacity:0;pointer-events:none;transition:opacity .48s}
#ui .tour-curtain.down{opacity:1;pointer-events:auto;transition-duration:.24s}
@media(prefers-reduced-motion:reduce){#ui .tour-curtain,#ui .tour-curtain.down{transition:none}}
`;

function createCard(root: HTMLElement, api: GuidedTour) {
  const menu = root.querySelector(".pause .menu");
  const layer = document.createElement("section"), curtain = document.createElement("div");
  const style = document.createElement("style");
  style.textContent = css;
  layer.className = "cdmx-tour";
  layer.hidden = true;
  curtain.className = "tour-curtain";
  const card = document.createElement("article"), titles = document.createElement("div"), nav = document.createElement("nav");
  titles.setAttribute("aria-live", "polite");
  titles.setAttribute("aria-atomic", "true");
  const panels = stops.map((_, i) => {
    const panel = document.createElement("div"), count = document.createElement("small");
    const title = document.createElement("h2"), sub = document.createElement("p");
    count.textContent = String(i + 1).padStart(2, "0") + " / " + stops.length + " · CDMX";
    panel.hidden = i !== 0;
    panel.append(count, title, sub);
    titles.append(panel);
    return { panel, title, sub };
  });
  function button(action: () => void) {
    const b = document.createElement("button");
    b.type = "button";
    b.onclick = action;
    return b;
  }
  const launch = button(api.start), prev = button(api.prevStop), next = button(api.nextStop), drop = button(api.stop);
  launch.className = "item tour-launch";
  const tourName = document.createElement("span"), shortcut = document.createElement("kbd");
  shortcut.setAttribute("aria-hidden", "true");
  shortcut.textContent = "T";
  launch.append(tourName, shortcut);
  menu?.append(launch);
  nav.append(prev, next, drop);
  card.append(titles, nav);
  layer.append(card);
  root.append(style, layer, curtain);

  function setLanguage(lang: Lang) {
    const en = lang === "en";
    layer.lang = launch.lang = lang;
    const name = en ? "CDMX Cinematic Tour" : "Tour Cinematográfico CDMX";
    tourName.textContent = en ? "CDMX tour" : "Tour por la CDMX";
    launch.title = name;
    layer.setAttribute("aria-label", name);
    prev.textContent = en ? "Previous" : "Anterior";
    next.textContent = en ? "Next" : "Siguiente";
    drop.textContent = en ? "Drop In Here" : "Jugar Aquí";
    panels.forEach(({ title, sub }, i) => {
      title.textContent = en ? stops[i].en : stops[i].es;
      sub.textContent = en ? stops[i].subEn : stops[i].sub;
    });
  }
  // ui/dom.ts updates <html lang> on every language switch. Its global
  // translation bindings have no unsubscribe, so keep our observer local.
  const observer = new MutationObserver(() => setLanguage(document.documentElement.lang === "en" ? "en" : "es"));
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  function resume() {
    if (menu?.closest(".sheet:not([hidden])")) menu.querySelector<HTMLButtonElement>(".first")?.click();
  }
  // The existing controls open Pause when the canvas releases pointer lock.
  function unlocked() {
    if (!document.pointerLockElement && api.isActive()) resume();
  }
  document.addEventListener("pointerlockchange", unlocked);
  return {
    setLanguage,
    show() {
      resume();
      if (document.pointerLockElement) document.exitPointerLock();
      layer.hidden = false;
      next.focus({ preventScroll: true });
    },
    select(old: number, current: number) {
      panels[old].panel.hidden = true;
      panels[current].panel.hidden = false;
    },
    fade() { curtain.classList.add("down"); },
    hide() {
      layer.hidden = true;
      curtain.classList.remove("down");
    },
    dispose() {
      observer.disconnect();
      document.removeEventListener("pointerlockchange", unlocked);
      launch.remove();
      layer.remove();
      curtain.remove();
      style.remove();
    },
  };
}

export function createGuidedTour(options: GuidedTourOptions): GuidedTour {
  const { game, onDropIn } = options;
  const root = typeof document === "undefined" ? null : document.querySelector<HTMLElement>("#ui");
  let index = 0, elapsed = 0, active = false, disposed = false;
  let fadeTimer: ReturnType<typeof setTimeout> | undefined;
  let savedX = 0, savedY = 0, savedZ = 0;

  function select(i: number) {
    if (i !== index) ui?.select(index, i);
    index = i;
    elapsed = 0;
  }
  function start() {
    if (disposed || active || game?.mode === "title" || game?.photo) return;
    const sheet = root?.querySelector(".sheet:not([hidden])");
    if ((game?.paused || sheet) && !sheet?.querySelector(".pause")) return;
    if (game) {
      savedX = game.focus.x;
      savedY = game.focus.y;
      savedZ = game.focus.z;
    }
    active = true;
    select(0);
    ui?.show();
  }
  function finish() {
    fadeTimer = undefined;
    active = false;
    ui?.hide();
    const stop = stops[index];
    if (game) game.focus.set(savedX, savedY, savedZ);
    if (onDropIn) onDropIn(stop.place, stop);
    else game?.emit("teleport", stop.place);
  }
  function stop() {
    if (!active || fadeTimer !== undefined) return;
    if (!ui) return finish();
    ui.fade();
    fadeTimer = setTimeout(finish, 260);
  }
  function toggle() { if (active) stop(); else start(); }
  function nextStop() { if (active && fadeTimer === undefined) select((index + 1) % stops.length); }
  function prevStop() { if (active && fadeTimer === undefined) select((index + stops.length - 1) % stops.length); }

  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    if (target?.isContentEditable || target?.matches?.("input,textarea,select")) return;
    // Shift+T falls through to the existing time-of-day action.
    if (e.code === "KeyM" || (e.code === "KeyT" && e.shiftKey)) return;
    if (!active && (game?.paused || e.code !== "KeyT" || game?.mode === "title" || game?.photo)) return;
    e.stopImmediatePropagation();
    if (e.code !== "KeyT" && e.code !== "Escape" && e.code !== "ArrowLeft" && e.code !== "ArrowRight") return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === "KeyT") toggle();
    else if (e.code === "Escape") stop();
    else if (e.code === "ArrowLeft") prevStop();
    else nextStop();
  }

  function update(dt: number, camera: TourCamera) {
    if (!active) return;
    if (fadeTimer === undefined && Number.isFinite(dt) && dt > 0) {
      elapsed += dt % cycle;
      while (elapsed >= ORBIT + legs[index].duration) {
        elapsed -= ORBIT + legs[index].duration;
        const next = (index + 1) % stops.length;
        ui?.select(index, next);
        index = next;
      }
    }
    frame(index, elapsed, camera, game);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (fadeTimer !== undefined) clearTimeout(fadeTimer);
    if (active && game) game.focus.set(savedX, savedY, savedZ);
    active = false;
    if (typeof window !== "undefined") window.removeEventListener("keydown", key, true);
    ui?.dispose();
  }

  const api: GuidedTour = {
    isActive: () => active, toggle, start, stop, nextStop, prevStop, update,
    getCurrentStop: () => stops[index],
    setLanguage(lang) { if (!disposed) ui?.setLanguage(lang); },
    dispose,
  };
  const ui = root ? createCard(root, api) : undefined;
  ui?.setLanguage(options.lang ?? game?.lang ?? "es");
  if (typeof window !== "undefined") window.addEventListener("keydown", key, true);
  return api;
}
