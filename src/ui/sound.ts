import type { Game } from "../core/types";
import { drive } from "../drive/driving";
import { loadBank } from "../v2/audio/bank";
import { createCdmxRadio } from "../v2/audio/cdmx_radio";
import { createMixer, createOutput } from "../v2/audio/mixer";
import type { WeatherAudio } from "../v2/audio/streets";
import { prefs } from "./state";

declare module "../core/types" {
  interface Game {
    nextStation?(): void;
    showStation?(label: string | null): void;
  }
}

export function createSound(g: Game, weather?: WeatherAudio) {
  let ctx: AudioContext | undefined, mixer: ReturnType<typeof createMixer> | undefined;
  let output: ReturnType<typeof createOutput> | undefined;
  let open = false, dialogue = false, parked = false, loading = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const enabled = () => prefs.sound && !g.paused && !document.hidden && g.mode !== "title";
  const audible = () => enabled() && ctx?.state === "running";
  const radio = createCdmxRadio({
    prefs, onStation: label => g.showStation?.(label),
    getAudio: () => ctx && mixer ? { context: ctx, output: mixer.radio, hornOutput: mixer.fx } : null,
  });
  radio.update(0, g); // Apply the title/drive guard before the first animation frame.
  g.nextStation = radio.nextStation;

  // Only a gesture can create or unlock the graph. Returning from the
  // background may resume a graph that we ourselves suspended.
  function wake() {
    if (!prefs.sound || g.paused || document.hidden || (g.mode === "title" && !prefs.started)) return;
    if (!ctx) {
      const make = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!make) return;
      try { ctx = new make({ latencyHint: "interactive" }); }
      catch { return; }
      try {
        const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
        if (session) session.type = "ambient";
      } catch { /* Optional on iOS. */ }
      try {
        output = createOutput(ctx, g, audible);
        if (dialogue) output.dialogue(true);
      } catch (error) { console.warn("Audio output unavailable", error); }
    }
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
  }

  function sync() {
    clearTimeout(timer);
    if (!enabled() && !(g.mode === "title" && prefs.started && !g.paused && prefs.sound && !document.hidden)) {
      open = false;
      (mixer ?? output)?.gate(false);
      timer = setTimeout(() => {
        if (!enabled() && ctx?.state === "running") {
          parked = true;
          void ctx.suspend().catch(() => {});
        }
      }, 180);
    } else if (parked && ctx) {
      parked = false;
      void ctx.resume().catch(() => {});
    }
  }
  for (const e of ["click", "pointerdown", "keydown", "touchend"]) window.addEventListener(e, wake, { passive: true });
  g.on("sound", sync);
  g.on("pause", sync);
  document.addEventListener("visibilitychange", sync);
  g.setDialogue = active => { dialogue = active; output?.dialogue(active); };
  // Seating a new driver also emits mode on a drive-to-drive garage swap.
  g.on("mode", () => { prefs.siren = false; if (g.mode !== "drive") prefs.horn = false; sync(); });

  return {
    update(dt: number) {
      radio.update(dt, g);
      if (!output || !ctx) return;
      const on = audible();
      if (open !== on) { open = on; (mixer ?? output).gate(on); }
      if (!on) return;
      // The active shift has already requested its short cues this frame.
      // Begin city and vehicle downloads once, after the context is live.
      if (!loading) {
        loading = true;
        const audio = ctx, graph = output;
        void loadBank(audio).then(bank => {
          mixer = createMixer(audio, g, bank, audible, graph);
          sync();
        }).catch(error => console.warn("Audio initialization failed", error));
      }
      mixer?.update(dt, drive, prefs.siren, weather);
    },
  };
}
