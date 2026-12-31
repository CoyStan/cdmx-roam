// State that belongs to the interface and the actions every button and key share.
import type { Game, Input, Lang, TimeOfDay } from "../core/types";

function savedSound() {
  try { return localStorage.getItem("cdmx-sound") !== "0"; } catch { return true; }
}

export const prefs = {
  sound: savedSound(), // Remembered, on by default.
  // Deliberately session-only. Never strand a returning or shared-device
  // player in a hidden interface.
  quietRoam: false,
  horn: false, // Held right now.
  siren: false,
  started: false, // The player pressed Jugar, so audio may start.
  modal: "" as "" | "atlas" | "garage" | "pause" | "credits" | "portfolio",
};
export const TIMES: TimeOfDay[] = ["dia", "atardecer", "noche"];

// Foot controls can change between two walk steps. Preserve one direction
// and jump press separately from the actual holds. Run grace is only set by
// a deliberate touch release, for the trip from Run to Jump.
const footState = () => ({ pressed: false, reset: false, x: 0, y: 0, runGrace: 0 });
const jumps = new WeakMap<Input, ReturnType<typeof footState>>();
export function jumpInput(input: Input) {
  let state = jumps.get(input);
  if (!state) jumps.set(input, state = footState());
  return state;
}

export type Actions = ReturnType<typeof createActions>;
export function createActions(g: Game, play: (shift?: boolean) => void, missionBusy = () => false) {
  const panels = new Map<string, ((open: boolean) => void)[]>();
  let hornKey = false, hornButton = false;
  const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
  const a = {
    play,
    /** Panels register here, so keys and buttons can open them. */
    panel(name: string, run: (open: boolean) => void) {
      (panels.get(name) ?? panels.set(name, []).get(name)!).push(run);
    },
    open(name: typeof prefs.modal) {
      if (name === prefs.modal) name = "";
      // Cancel pending invitations before the new sheet computes availability.
      if (name) g.emit("sheet", name);
      const last = prefs.modal; prefs.modal = name;
      if (document.pointerLockElement) document.exitPointerLock();
      if (last) {
        panels.get(last)?.forEach(run => run(false));
        // When the previous focus was the body, focus() may leave the
        // hidden button handling shortcuts until the next browser paint.
        const focused = document.activeElement;
        if (focused?.closest(".sheet[hidden]")) (focused as HTMLElement).blur();
      }
      if (name) panels.get(name)?.forEach(run => run(true));
      // Keep free-roam traffic moving in the garage. During a job the
      // car must stop with its clock, even when arriving here via Pause.
      const paused = !!name && (name !== "garage" || missionBusy());
      if (g.mode !== "title" && g.paused !== paused) { g.paused = paused; g.emit("pause", paused); }
    },
    time(t: TimeOfDay = TIMES[(TIMES.indexOf(g.time) + 1) % 3]) { g.morning = false; g.time = t; save("cdmx-time", t); g.emit("time", t); },
    lang(l: Lang) { if (l === g.lang) return; g.lang = l; save("cdmx-lang", l); g.emit("lang", l); },
    sound(on = !prefs.sound) { prefs.sound = on; save("cdmx-sound", on ? "1" : "0"); g.emit("sound", on); },
    photo(on = !g.photo) { if (g.mode === "title") return; g.photo = on; g.emit("photo", on); },
    view() { if (g.mode === "title") return; g.firstPerson = !g.firstPerson; g.emit("view", g.firstPerson); },
    action() { if (g.mode !== "title") g.emit("action"); },
    horn(on: boolean, source: "key" | "button" = "button") {
      if (on && g.mode !== "drive") return;
      if (source === "key") hornKey = on; else hornButton = on;
      const held = hornKey || hornButton;
      if (held === prefs.horn) return;
      prefs.horn = held;
      g.emit("horn", held);
    },
    siren(on = !prefs.siren) { if (on === prefs.siren || !["patrulla_ssc", "bomberos", "ambulancia"].includes(g.vehicle ?? "")) return; prefs.siren = on; g.emit("siren", on); },
  };
  return a;
}
