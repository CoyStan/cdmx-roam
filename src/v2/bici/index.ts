// Only the invitation and lifecycle are needed by the host at boot.
import type { Game, Place } from "../../core/types";

export const BICI = {
  id: "bici", area: "Parque México", character: "Ecobici",
  title: { es: "Rodada en flor", en: "Flowers on wheels" },
  invitation: {
    es: "Reparte ramos en bici. Cruza los arcos sin pedalear.",
    en: "Deliver bouquets by bike. Coast through the arches.",
  },
  start: { x: -84, z: 1368, heading: -1.21 },
} as const;

export const BICI_START: Place = {
  id: "story-start-bici", ...BICI.start, ...BICI.title, sub: BICI.area,
};

export interface BiciOptions {
  /** Other owners of the player, excluding this activity. */
  busy(): boolean;
  menu?: boolean;
  closeModal?(): void;
  /** Optional host preflight. Loading chunks alone cannot move a cancelled ride. */
  prepare?(place: Place, ready: () => void, fail: () => void): void;
  /** Once per win, including successful replays. Scores are device-only. */
  onFinish?(score: number): void;
}

type Session = ReturnType<typeof import("./ride").openRide>;

function listen(g: Game, callbacks: { interrupt(): void; refresh(): void }) {
  let target: typeof callbacks | undefined = callbacks;
  g.on("sheet", () => target?.interrupt());
  g.on("pause", on => { if (on) target?.refresh(); });
  g.on("lang", () => target?.refresh());
  return () => { target = undefined; };
}

export function createBici(g: Game, options: BiciOptions) {
  let session: Session | undefined, pending = false, disposed = false, generation = 0;
  const active = () => pending || !!session;
  const blocked = () => disposed || g.mode === "title" || g.photo || options.busy();

  const canStart = (): boolean => !active() && !blocked();
  // Install before the passport, photo mode and tour capture their shortcuts.
  const entry = options.menu ? document.createElement("button") : undefined;
  function refresh() {
    if (!entry || disposed) return;
    entry.disabled = !active() && !canStart();
    entry.textContent = active() ? (g.lang === "es" ? "Dejar la rodada" : "Leave the ride") : BICI.title[g.lang];
    entry.title = active() ? "" : BICI.title[g.lang] + " · Ecobici";
  }
  function protect(e: KeyboardEvent) {
    if (!active() || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (e.key === "l" || e.key === "L" || ["KeyL", "KeyP", "KeyC", "KeyE"].includes(e.code) ||
        (e.code === "KeyT" && !e.shiftKey) || (e.code === "KeyG" && e.shiftKey)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }
  const detach = listen(g, { interrupt() { if (pending) cancel(); }, refresh });
  if (entry) {
    entry.type = "button";
    entry.className = "item bici-menu";
    entry.textContent = BICI.title[g.lang];
    entry.title = BICI.title[g.lang] + " · Ecobici";
    entry.onclick = () => {
      if (active()) { cancel(); options.closeModal?.(); }
      else void start();
    };
    (document.querySelector("#ui .pause .menu .pan-menu") ?? document.querySelector("#ui .pause .menu .first"))?.after(entry);
    window.addEventListener("keydown", protect, true);
  }

  // Keep the route visible while riding. A tap must not open fast travel
  // during a lap or while its module is still loading.
  let heldRadar: HTMLButtonElement | null = null;
  function releaseRadar() {
    if (heldRadar) heldRadar.disabled = false;
    heldRadar = null;
  }
  function cancel() {
    ++generation;
    pending = false;
    session?.close();
    session = undefined;
    releaseRadar();
  }

  async function start(): Promise<boolean> {
    if (active() || blocked()) return false;
    const request = ++generation;
    pending = true;
    try {
      if (entry) {
        heldRadar = document.querySelector<HTMLButtonElement>("#ui .cdmx-radar:enabled");
        if (heldRadar) heldRadar.disabled = true;
      }
      options.closeModal?.();
      if (g.paused) return false;
      const { openRide } = await import("./ride");
      if (g.paused || request !== generation || blocked()) return false;
      session = openRide(g, () => { if (generation === request) cancel(); }, options);
      return true;
    } catch (error) {
      console.warn("Ecobici", error);
      return false;
    } finally {
      if (request === generation) {
        pending = false;
        if (!session) releaseRadar();
      }
    }
  }
  return {
    start, active, cancel, canStart, startInfo: BICI_START,
    /** Tick after driving. An external takeover invalidates the whole attempt. */
    update(dt: number) {
      if (!session) return;
      if (blocked()) cancel();
      else if (!g.paused && Number.isFinite(dt) && dt > 0) session.update(dt);
    },
    dispose() {
      disposed = true;
      detach();
      cancel();
      if (entry) { entry.remove(); window.removeEventListener("keydown", protect, true); }
    },
  };
}
