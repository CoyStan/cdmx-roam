import type { Game } from "../../core/types";
import { BICI } from "./index";
import { at, gates, glide, required, seconds, zone } from "./course";
import type { Feedback, Lap, Outcome } from "./lap";
import { sessionOnly, smooth } from "./score";
import css from "./ride.css?inline";

export type Phase = "ready" | "travel" | "unavailable" | "ride" | Outcome;
const hints: Record<Feedback, [string, string]> = {
  clean: ["¡Suave! +125", "Smooth! +125"],
  sent: ["Ramo entregado +100", "Bouquet delivered +100"],
  miss: ["Se pasó el arco", "Missed the arch"],
  turn: ["Giro brusco · Sin bono", "Sharp turn · No bonus"],
  bump: ["Golpe · Sin bono", "Bump · No bonus"],
};
const clock = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

export function createPanel(g: Game, go: () => void, quit: () => void) {
  const node = document.createElement("section");
  node.className = "bici";
  node.innerHTML = `<style></style><small></small><strong></strong>
    <div class="bc-line"></div><div class="bc-stats"></div><div class="bc-meter"></div>
    <nav><button type="button" class="bc-go" aria-keyshortcuts="Enter"><kbd>Enter</kbd><span></span></button>
    <button type="button" class="bc-quit" aria-keyshortcuts="Q"></button></nav>`;
  const get = (sel: string) => node.querySelector<HTMLElement>(sel)!;
  get("style").textContent = css;
  const title = get("strong"), top = get("small"), line = get(".bc-line"), stats = get(".bc-stats");
  const start = get(".bc-go"), label = get("span"), exit = get(".bc-quit"), meter = get(".bc-meter");
  const bars = gates.map(() => meter.appendChild(document.createElement("i")));
  start.onclick = () => { start.blur(); go(); };
  exit.onclick = quit;
  document.querySelector("#ui .hud")!.append(node);
  const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  const t = (es: string, en: string) => g.lang === "es" ? es : en;

  function show(phase: Phase, best: number, lap?: Lap) {
    const reset = node.dataset.state !== phase;
    node.dataset.state = phase;
    node.className = "bici";
    const riding = phase === "ride";
    start.hidden = riding || phase === "travel";
    meter.hidden = !riding;
    const close = phase === "won" ? t("Listo", "Done") : t("Salir", "Leave");
    put(exit, riding ? "×" : close);
    exit.title = close + " (Q)";
    exit.setAttribute("aria-label", close);
    if (riding) {
      if (reset) for (const bar of bars) bar.className = "";
      return;
    }
    put(top, "Parque México  ·  Ecobici  ·  " + clock(seconds));
    put(label, phase === "ready" ? t("Rodar", "Ride") : t("Reintentar", "Retry"));
    const headline = {
      ready: BICI.title[g.lang],
      travel: t("Preparando los ramos…", "Loading the bouquets…"),
      unavailable: t("No se pudo iniciar la ruta", "Couldn’t start the route"),
      interrupted: t("Rodada interrumpida", "Ride interrupted"),
      lost: t("Te saliste de la ruta", "Off the route"),
      late: t("Se acabó el tiempo", "Time’s up"),
      missed: t("Faltaron ramos", "Too few deliveries"),
      won: lap?.delivered === gates.length ? t("¡Ni un ramo de sobra!", "Every bouquet delivered!") :
        t("¡Rodada completa!", "Ride complete!"),
    };
    put(title, headline[phase]);
    const result = lap && phase === "won";
    put(line, result
      ? t(`${lap.delivered} de 6 ramos · ${lap.score} puntos\nBono por manejo suave +${lap.bonus}`,
          `${lap.delivered} of 6 bouquets · ${lap.score} points\nSmooth riding bonus +${lap.bonus}`)
      : phase === "travel" ? "" : t(
        `Pasa por los 6 arcos y entrega al menos ${required} ramos. En las flechas doradas, rueda ${glide} m sin pedalear ni frenar.\nSin golpes ni giros bruscos, +${smooth} por tramo.`,
        `Ride through all 6 arches and deliver at least ${required} bouquets. Coast ${glide} m on the gold arrows without braking.\nAvoid bumps and sharp turns for +${smooth} per leg.`));
    put(stats, [lap && !result && t("Entregas ", "Delivered ") + lap.delivered + "/6",
      best && t("Récord local ", "Local best ") + best,
      best && sessionOnly() && t("Solo esta sesión", "This session only")].filter(Boolean).join("  ·  "));
    stats.hidden = !stats.textContent;
  }

  function ride(lap: Lap) {
    const time = Math.ceil(lap.remaining), d = Math.max(0, Math.round(lap.distance));
    const p = at(lap.s + 16);
    const turn = g.heading - Math.atan2(p.x - g.focus.x, p.z - g.focus.z);
    const arrow = "↑↗→↘↓↙←↖"[Math.round(turn * 4 / Math.PI) & 7];
    const coast = lap.inside && g.speed > 1.5;
    const off = lap.offset > (d <= zone ? 4 : 7);
    const warning = off || lap.message === "bump" || lap.message === "turn" || lap.message === "miss";
    node.classList.toggle("coast", coast);
    node.classList.toggle("warn", warning);
    node.classList.toggle("rush", time <= 20);
    put(top, lap.delivered + "/6  ·  " + clock(time) + "  ·  " + lap.score + " pts");
    put(title, arrow + " " + lap.gate.name + (lap.inside ? "" : " · " + d + " m"));
    put(line, off ? t("Vuelve a las flechas", "Return to the arrows") :
      coast ? t("Deja de pedalear y rueda 3 m", "Stop pedaling and coast 3 m") :
      lap.message ? t(...hints[lap.message]) :
      d < 38 ? t("Pedalea hasta el arco", "Pedal to the arch") :
      t("Sigue las flechas", "Follow the arrows"));
    bars[lap.index].className = "next";
    meter.style.setProperty("--fill", (lap.coast / glide * 100).toFixed(1) + "%");
  }
  return {
    show, ride,
    mark(index: number, delivered: boolean) { bars[index].className = delivered ? "good" : "miss"; },
    remove() { node.remove(); },
  };
}
