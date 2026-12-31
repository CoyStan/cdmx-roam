// The title stays interactive during city streaming. Both actions share one transition.
import type { Game } from "../core/types";
import { asset } from "../core/asset";
import { avatar, params } from "../core/config";
import { ICON, calm, el, onLang, say, tr } from "./dom";
import { prefs, type Actions } from "./state";
import type { Label } from "./ui";
import type { Arrival } from "../turno/save";

const LINES: Record<Label, [string, string]> = {
  mapa: ["Mapa de la ciudad", "City map"],
  luz: ["Iluminación", "Lighting"],
  fachadas: ["Edificios", "Buildings"],
  calles: ["Calles", "Streets"],
  monumentos: ["Monumentos", "Landmarks"],
  vida: ["Tránsito", "Traffic"],
};
const ORDER = ["Chilaquiles para Luz", "Luz’s chilaquiles"] as const;
export function createTitle(g: Game, a: Actions, root: HTMLElement, arrival: Arrival = "direct") {
  const t = el("title"), mark = el("mark"), back = el("back", "img");
  const wide = () => innerWidth / innerHeight > 0.95;
  back.alt = ""; back.decoding = "async"; back.draggable = false; back.fetchPriority = "high";
  // A fresh install and a suspended order both open into the city. Only
  // the explicit chapter link gives the order the primary button.
  const chapter = params.get("turno") === "1" && (arrival === "new" || arrival === "resume");
  const ticket = chapter && arrival === "new";
  mark.setAttribute("role", "img"); mark.setAttribute("aria-label", "CDMX Roam");
  mark.append(el("", "span", "CDMX"), el("", "span", "ROAM"));
  const pick = () => {
    const file = !chapter ? wide() ? "ui/portada.webp" : "ui/portada-v.webp"
      : avatar === "estudiante"
      ? wide() ? "ui/turno-coleta.webp" : "ui/turno-coleta-v.webp"
      : wide() ? "ui/turno.webp" : "ui/turno-v.webp";
    if (!back.src.endsWith(asset(file))) back.src = asset(file);
  };
  back.addEventListener("error", () => back.remove());
  pick(); addEventListener("resize", pick);

  const line = el("line", "p"), pct = el("pct", "span"), track = el("track", "div", el("fill"));
  track.setAttribute("role", "progressbar"); say(track, "Cargando la ciudad", "Loading the city", "aria-label");
  const load = el("load", "div", el("status", "div", line, pct), track);
  const start = el("start", "button");
  start.type = "button"; start.innerHTML = ICON.play;
  start.setAttribute("aria-keyshortcuts", "Enter");
  if (ticket) {
    start.classList.add("ticket");
    start.append(el("order", "span", say(el("", "strong"), "Aceptar pedido", "Take the order"),
      say(el("", "small"), ...ORDER)), el("", "b", "$85"));
  } else {
    const returning = arrival === "return";
    start.append(say(el("", "span"),
      chapter ? "Retomar pedido" : returning ? "Continuar" : "Jugar",
      chapter ? "Resume order" : returning ? "Continue" : "Play"));
  }
  const other = say(el("alt-play", "button"),
    chapter ? "Paseo libre" : "Retomar primer turno", chapter ? "Free roam" : "Resume first shift");
  other.type = "button"; other.hidden = !chapter && arrival !== "resume";
  const retry = el("retry", "button"); retry.type = "button"; retry.append(say(el("", "span"), "Reintentar", "Retry"));
  const go = el("go", "div", load, start, other, retry);
  const credit = el("credit", "button"); credit.type = "button";
  credit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M3 11h18M3 7l-1-3 17-2 2 4M7 7l2-4m4 4 2-4"/></svg>';
  credit.append(say(el("", "span"), "Créditos", "Credits"));
  credit.addEventListener("click", () => a.open("credits"));
  const pills = el("langs"); pills.setAttribute("role", "group");
  say(pills, "Idioma", "Language", "aria-label");
  pills.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M2.5 12h19"/></svg>';
  for (const [k, name] of [["es", "Español"], ["en", "English"]] as const) {
    const b = el("lang", "button", k.toUpperCase());
    b.type = "button"; b.lang = k; b.title = name; b.setAttribute("aria-label", name);
    b.addEventListener("click", () => a.lang(k));
    onLang(() => b.setAttribute("aria-pressed", String(tr("es", "en") === k))); pills.append(b);
  }
  const tag = say(el("tag", "p"), "Primer turno", "First shift");
  tag.hidden = !chapter;
  const credits = el("byline", "span", "© OpenStreetMap contributors");
  t.append(back, el("shade"), el("cover-type", "div", mark, tag), go, el("foot", "div", pills, credit, credits));
  root.append(t);

  let label: Label = "mapa", done = false, leaving = false;
  let phase: "loading" | "retrying" | "failed" = "loading", retryAttempt = 0, retryTotal = 0;
  let onRetry: (() => void) | null = null;
  const renderLine = () => {
    if (phase === "failed") line.textContent = tr("Sin conexión. No se pudo cargar la ciudad.", "Connection lost. Could not load the city.");
    else if (phase === "retrying") line.textContent = tr(`Reconectando… (${retryAttempt}/${retryTotal})`, `Reconnecting… (${retryAttempt}/${retryTotal})`);
    else line.textContent = ticket
      ? tr(...ORDER) + " · Casa Lamm"
      : tr(...LINES[label]);
  };
  const speak = () => { renderLine(); line.classList.remove("in"); void line.offsetWidth; line.classList.add("in"); };
  onLang(() => { if (!done) renderLine(); });
  speak();
  const triggerRetry = () => {
    if (phase !== "failed" || !onRetry) return;
    const fn = onRetry; onRetry = null; phase = "loading"; t.classList.remove("failed");
    pct.textContent = shown >= 0 ? shown + "%" : "";
    line.textContent = tr("Reintentando…", "Retrying…");
    fn();
  };
  const onKey = (e: KeyboardEvent) => {
    if (g.mode === "title" && (e.code === "Enter" || e.code === "NumpadEnter") && !(e.target as HTMLElement).closest?.(".lang, .credit, .alt-play, .sheet")) {
      e.preventDefault();
      if (phase === "failed") triggerRetry();
      else leave();
    }
  };
  const cleanup = () => { removeEventListener("resize", pick); window.removeEventListener("keydown", onKey); };
  const release = () => { back.removeAttribute("src"); t.remove(); };
  function leave(ride = chapter) {
    if (!done || leaving || prefs.modal) return; leaving = true; prefs.started = true; cleanup();
    t.classList.add("out");
    // Cut from the cover into the real street. The player is already
    // in control while the art clears, including on a reduced-motion device.
    a.play(ride);
    setTimeout(release, calm.matches ? 0 : 350);
  }
  start.addEventListener("click", () => leave());
  other.addEventListener("click", () => leave(!chapter));
  retry.addEventListener("click", triggerRetry);
  window.addEventListener("keydown", onKey);
  let shown = -1;
  return {
    element: t,
    progress(f: number, l: Label) {
      if (phase !== "loading") { phase = "loading"; onRetry = null; t.classList.remove("failed"); }
      if (l !== label) { label = l; if (!ticket) speak(); }
      const p = Math.round(f * 100); if (p === shown) return; shown = p;
      pct.textContent = p + "%"; track.style.setProperty("--p", String(f)); track.setAttribute("aria-valuenow", String(p));
    },
    retrying(attempt: number, total: number) {
      if (done || leaving) return;
      phase = "retrying"; retryAttempt = attempt; retryTotal = total; onRetry = null; t.classList.remove("failed");
      speak();
    },
    fail(cb: () => void) {
      if (done || leaving) return;
      phase = "failed"; onRetry = cb; t.classList.add("failed"); pct.textContent = "";
      speak();
      retry.focus({ preventScroll: true });
    },
    ready() { done = true; phase = "loading"; onRetry = null; t.classList.remove("failed"); if (g.mode !== "title") return; t.classList.add("done", "live"); },
    /** main.ts may start the game by itself (qa). */
    skip() { if (leaving) return; leaving = true; cleanup(); release(); },
  };
}
