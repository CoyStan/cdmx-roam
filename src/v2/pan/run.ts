import type { Game, Place } from "../../core/types";
import { PAN_START, type PanOptions } from "./index";
import { breads, orders } from "./bread";
import { best, reach, reward, save, seconds, stops } from "./route";
import { clock, createHud } from "./hud";
import { createStall } from "./stall";

type Phase = "intro" | "travel" | "error" | "run" | "timeout" | "won" | "closed";

export function openPan(g: Game, options: PanOptions, cancel: () => void) {
  const hud = createHud(g, pick, cancel), stall = createStall(g);
  const tr = (es: string, en: string) => g.lang === "en" ? en : es;
  let lang = g.lang, phase: Phase = "intro", trip = 0, permit: Place | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let list: ReturnType<typeof orders>, index = 0, left = seconds, points = 0, streak = 0, clean = 0;
  let free = false, near = false, redraw = 0, note = 0, gain = 0;
  let result: ReturnType<typeof save> | undefined;
  const missed = new Set<number>();
  const distance = (p: { x: number; z: number }) => Math.hypot(p.x - g.focus.x, p.z - g.focus.z);

  function card() {
    const high = best(), count = index + "/" + stops.length;
    const retry: [string, () => void] = [tr("Otra vuelta", "Try again"), begin];
    const record = high ? tr("Récord local", "Local best") + " · " + high + " pts" : tr("Solo en este dispositivo", "On this device only");
    if (phase === "intro") hud.show(tr("Reparto de pan dulce", "Pan dulce delivery"),
      tr("Lleva cinco pedidos a pie en cuatro minutos. Sigue la flecha y elige el pan de cada pista con un toque o con 1, 2 o 3.",
         "Deliver five orders on foot in four minutes. Follow the arrow and match each clue to a pastry by tapping it or pressing 1, 2 or 3."),
      tr("A la primera hay propina. Cada segundo que sobre vale 2 puntos.", "Earn tips on first tries and 2 points per second left.") + "<br>" + record,
      [tr("Ir a la panadería", "Go to the bakery"), begin]);
    if (phase === "travel") hud.show(tr("Sale el pan…", "Fresh from the oven…"), "Colima · Roma Norte", "");
    if (phase === "error") hud.show(tr("No llegamos a la panadería", "Couldn’t reach the bakery"),
      tr("No empezó el reloj. Vuelve a intentarlo.", "The clock hasn’t started. Give it another try."), "", retry);
    if (phase === "timeout") hud.show(tr("Se acabó el tiempo", "Time’s up"),
      tr("Aún puedes entregar lo que falta sin reloj. Esta vuelta ya no cuenta para el récord.",
         "You can still deliver the rest without a timer. This round won’t count toward your best."),
      count + tr(" entregas", " delivered") + " · " + points + " pts", retry,
      [tr("Seguir sin reloj", "Keep going untimed"), () => { free = true; play(); }]);
    if (phase === "won") {
      const bonus = free ? 0 : 2 * Math.floor(left);
      hud.show(tr("¡Canasta vacía!", "Basket empty!"),
        "Paz · “" + stops.at(-1)!.thanks[g.lang === "en" ? 1 : 0] + "”<br>" +
        clean + tr("/5 a la primera", "/5 first try") + " · " +
        (free ? tr("Sin reloj", "Untimed") : clock(seconds - left) + tr(" · Tiempo +", " · Time +") + bonus),
        "<b>" + points + " pts</b><br>" + (result?.record ? tr("¡Nuevo récord!", "New best!") : record) +
        (result?.persisted === false ? tr(" · Solo esta sesión", " · This session only") : ""), retry);
    }
  }

  function begin() {
    if (phase === "closed" || phase === "travel") return;
    if (g.mode !== "walk" || g.photo || options.busy?.()) return cancel();
    stall.clear();
    phase = "travel";
    card();
    const token = ++trip;
    const fail = () => {
      if (phase !== "travel" || trip !== token) return;
      clearTimeout(timeout);
      phase = "error";
      card();
    };
    // Warm the destination with the host loader. Never publish a stale teleport
    // if the player leaves the card or retries while a chunk is in flight.
    timeout = setTimeout(fail, 20000);
    function jump(p: Place) {
      if (phase !== "travel" || token !== trip) return;
      if (Math.hypot(p.x - PAN_START.x, p.z - PAN_START.z) > 2) return fail();
      permit = { ...PAN_START };
      try { g.emit("teleport", permit); } finally { permit = undefined; }
    }
    try {
      if (options.prepare) options.prepare(PAN_START, jump, fail);
      else jump(PAN_START);
    } catch { fail(); }
  }

  function arrived(p: Place) {
    if (phase !== "travel" || p?.id !== PAN_START.id) return;
    clearTimeout(timeout);
    if (distance(PAN_START) > 3 || g.mode !== "walk") { phase = "error"; card(); return; }
    list = orders(stops.length);
    index = points = streak = clean = gain = 0;
    left = seconds;
    free = false;
    result = undefined;
    missed.clear();
    play(PAN_START.heading);
  }
  function play(arrivalYaw?: number) {
    phase = "run";
    hud.closeCard();
    near = false;
    redraw = 0;
    note = index ? 0 : 6;
    hud.target(stops[index], index);
    // Teleport fires before the walking camera has adopted its new yaw.
    update(0, arrivalYaw);
    if (arrivalYaw !== undefined) redraw = 0;
  }
  function tray() {
    const { bread, clue } = list[index];
    const prompt = missed.size ? tr("Prueba con ", "Try ") + breads[bread].name : breads[bread][g.lang][clue];
    hud.tray(near ? prompt : "", missed);
  }
  function pick(i: number) {
    if (phase !== "run" || g.paused || g.photo || g.mode !== "walk" || !near || missed.has(i) ||
        distance(stops[index]) > reach || options.busy?.()) return;
    if (list[index].bread !== i) {
      streak = 0;
      missed.add(i);
      tray();
      return;
    }
    if (!missed.size) { clean++; streak++; }
    gain = reward(streak);
    points += gain;
    near = false;
    missed.clear();
    stall.clear();
    if (++index === stops.length) {
      phase = "won";
      if (!free) {
        points += Math.floor(left) * 2;
        result = save(points);
      }
      card();
    } else {
      note = 3.4;
      redraw = 0;
      hud.target(stops[index], index);
      update(0);
    }
  }
  function update(dt: number, arrivalYaw?: number) {
    if (phase !== "run" || g.paused || document.hidden || !Number.isFinite(dt) || dt < 0) return;
    if (g.mode !== "walk" || g.photo || options.busy?.()) return cancel();
    if (!free && (left -= dt) <= 0) {
      phase = "timeout";
      card();
      return;
    }
    note -= dt;
    const stop = stops[index], d = distance(stop);
    if (near !== (d <= reach)) {
      near = !near;
      redraw = 0;
      tray();
    }
    if ((redraw -= dt) > 0) return;
    redraw = .06;
    stall.update(stop, d);
    const last = stops[index - 1];
    const message = near || note <= 0 ? "" : last ? "+" + gain + " · " + last.who + " · " + last.thanks[g.lang === "en" ? 1 : 0]
      : tr("Al caminar, mantén Shift o toca Correr", "While moving, hold Shift or tap Run");
    hud.guide(stop, d, left, points, free, message, arrivalYaw);
  }
  card();
  return {
    update, arrived,
    allows: (detail: unknown) => !!permit && detail === permit,
    key(e: KeyboardEvent) {
      if (phase !== "run") {
        if (e.code === "Escape") { if (!e.repeat) cancel(); return true; }
        if (e.repeat && e.key === "Enter") return true;
        e.stopImmediatePropagation(); // Leave native Tab and button activation intact.
        return false;
      }
      if (g.paused || !near || !/^(Digit|Numpad)[123]$/.test(e.code)) return false;
      if (!e.repeat) pick(Number(e.code.slice(-1)) - 1);
      return true;
    },
    refresh() {
      if (lang === g.lang) return;
      lang = g.lang;
      if (phase !== "run") return card();
      hud.target(stops[index], index);
      tray();
      redraw = 0;
    },
    dispose() {
      phase = "closed";
      clearTimeout(timeout);
      stall.dispose();
      hud.dispose();
    },
  };
}
