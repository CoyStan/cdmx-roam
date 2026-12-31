import type { Game, GameEvent, Place } from "../../core/types";
import { BICI_START, type BiciOptions } from "./index";
import { createPanel, type Phase } from "./hud";
import { flowers } from "./flowers";
import { Lap, type Outcome } from "./lap";
import { record } from "./score";

export function openRide(g: Game, cancel: () => void, options: BiciOptions) {
  let phase: Phase = "ready", best = record(), language = g.lang;
  let lap: Lap | undefined, display: ReturnType<typeof flowers> | undefined;
  let closed = false, request = 0, loading = 0, redraw = 0;
  let seating = false, dispatched = false, destination: Place | undefined;
  const panel = createPanel(g, go, cancel);
  const previous = g.lock;

  // Game.on has no unsubscribe. Observe real crash events in the existing
  // event filter instead, chaining and restoring the host (including Fierro).
  function lock(event: GameEvent, detail: unknown) {
    if (previous?.(event, detail)) return true;
    if (closed) return false;
    if (event === "crash" && phase === "ride" && !g.paused) {
      lap?.bump();
      redraw = 0;
    }
    if (event === "vehicle") return !seating || detail !== "ecobici";
    if (event === "teleport") {
      if ((detail as Place)?.id === "city-limit") {
        if (phase === "ride" || phase === "travel") finish("interrupted");
        return false;
      }
      return !destination || detail !== destination;
    }
    return event === "action" || event === "jump";
  }

  function finish(result: Outcome | "unavailable") {
    ++request;
    phase = result;
    display?.dispose();
    display = undefined;
    const won = result === "won";
    if (won) best = record(lap!.score);
    panel.show(phase, best, lap);
    g.playCue?.(won ? "success" : "fail");
    if (won) options.onFinish?.(lap!.score);
  }

  function go() {
    if (closed || phase === "travel" || phase === "ride" || g.paused || g.photo || options.busy()) return;
    phase = "travel";
    loading = 0;
    dispatched = false;
    lap = undefined;
    panel.show(phase, best);
    const token = ++request;
    seating = true;
    try { g.emit("vehicle", "ecobici"); } finally { seating = false; }
    if (g.mode !== "drive" || g.vehicle !== "ecobici") return finish("unavailable");
    const travel = () => {
      if (closed || request !== token || dispatched || g.photo || options.busy()) return;
      dispatched = true;
      destination = { ...BICI_START };
      try { g.emit("teleport", destination); } finally { destination = undefined; }
    };
    if (options.prepare) options.prepare(BICI_START, travel, () => {
      if (!closed && request === token && !dispatched) finish("unavailable");
    });
    else travel();
  }

  function key(e: KeyboardEvent) {
    if (g.paused || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented ||
        (e.target as HTMLElement)?.closest?.("input,select,textarea,[contenteditable=true]")) return;
    if (e.code === "Tab") {
      // Preserve native focus traversal while suppressing the garage shortcut.
      e.stopImmediatePropagation();
      return;
    }
    if ((e.code === "Enter" || e.code === "NumpadEnter") && !(e.target instanceof HTMLButtonElement)) {
      if (!e.repeat) go();
    } else if (e.code === "KeyQ") {
      if (!e.repeat) cancel();
    } else if (e.code !== "KeyC" && e.code !== "KeyE") return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function update(dt: number) {
    if (language !== g.lang) {
      language = g.lang;
      panel.show(phase, best, lap);
      redraw = 0;
    }
    if (phase === "travel") {
      if ((loading += dt) > 20) return finish("unavailable");
      if (!dispatched || Math.hypot(g.focus.x - BICI_START.x, g.focus.z - BICI_START.z) > 5 ||
          Math.cos(g.heading - BICI_START.heading) < .9) return;
      if (g.mode !== "drive" || g.vehicle !== "ecobici") return finish("interrupted");
      phase = "ride";
      lap = new Lap(g);
      display = flowers(g);
      panel.show(phase, best);
      redraw = 0;
    }
    if (phase !== "ride" || !lap || !display) return;
    const index = lap.index, delivered = lap.delivered;
    const outcome = lap.tick(g, dt);
    if (outcome) return finish(outcome);
    if (lap.index !== index) {
      panel.mark(index, lap.delivered > delivered);
      redraw = 0;
    }
    display.update(lap);
    if ((redraw -= dt) <= 0) { panel.ride(lap); redraw = .08; }
  }

  panel.show(phase, best);
  g.lock = lock;
  window.addEventListener("keydown", key, true);
  return {
    update,
    close() {
      closed = true;
      ++request;
      if (g.lock === lock) g.lock = previous;
      window.removeEventListener("keydown", key, true);
      display?.dispose();
      panel.remove();
    },
  };
}
