import type { Game, Lang, Place } from "../core/types";

export type WalkOptions = {
  busy?(): boolean;
  closeModal?(): void;
  /** Preload collision before committing the jump. A cancelled trip stays put. */
  prepare?(place: Place, ready: (p: Place) => void, fail: () => void): void;
  menu?: boolean;
};
type Session = {
  update(dt: number): void;
  arrived(p: Place): void;
  allows(detail: unknown): boolean;
  key(e: KeyboardEvent): boolean;
  refresh(): void;
  dispose(): void;
};
type WalkSpec = {
  startInfo: Place;
  menuClass: string;
  label: Record<Lang, string>;
  leave: Record<Lang, string>;
  load(): Promise<(g: Game, options: WalkOptions, cancel: () => void) => Session>;
};

// Game has no off(). Leave only a detached slot on the bus after disposal.
function listen(g: Game, callbacks: { interrupt(): void; refresh(): void; arrived(p: Place): void }) {
  let target: typeof callbacks | undefined = callbacks;
  g.on("sheet", () => target?.interrupt());
  g.on("pause", on => { if (on) target?.refresh(); });
  g.on("lang", () => target?.refresh());
  g.on("teleport", p => target?.arrived(p));
  return () => { target = undefined; };
}

/** Install before the passport, tour and photo mode capture their shortcuts.
 * Acquire the event lock only while playing, chaining the host (including Fierro). */
export function createWalk(g: Game, options: WalkOptions, spec: WalkSpec) {
  const { startInfo } = spec;
  let session: Session | undefined, loading = false, disposed = false, generation = 0;
  let unlock: (() => void) | undefined;
  const active = () => loading || !!session;
  const unavailable = () => g.mode !== "walk" || g.photo || !!options.busy?.();
  const menu = document.querySelector<HTMLElement>("#ui .pause .menu");
  const entry = document.createElement("button");
  entry.className = "item " + spec.menuClass;
  entry.type = "button";
  entry.textContent = startInfo[g.lang];
  if (options.menu !== false) menu?.querySelector(".first")?.after(entry);
  entry.onclick = () => {
    if (active()) { cancel(); resume(); }
    else void start();
  };

  function resume() {
    if (options.closeModal) options.closeModal();
    else if (g.paused) menu?.querySelector<HTMLButtonElement>(".first")?.click();
  }
  function refresh() {
    if (disposed) return;
    const en = g.lang === "en";
    entry.disabled = !active() && unavailable();
    entry.textContent = active() ? spec.leave[g.lang]
      : g.mode === "drive" ? spec.label[g.lang] + (en ? " · Get out first" : " · Baja del auto")
      : entry.disabled ? spec.label[g.lang] + (en ? " · Finish your run first" : " · Termina tu vuelta")
      : startInfo[g.lang];
    session?.refresh();
  }

  const detach = listen(g, { interrupt() { if (loading) cancel(); }, refresh, arrived: p => session?.arrived(p) });
  function acquire(ticket: number) {
    const previous = g.lock;
    const lock: NonNullable<Game["lock"]> = (event, detail) => {
      if (previous?.(event, detail)) return true;
      if (generation !== ticket) return false;
      if (event === "teleport") return !session?.allows(detail) && (detail as Place)?.id !== "city-limit";
      // The host photo action writes its flag before it emits the event.
      if (event === "photo" && detail !== false) { g.photo = false; return true; }
      return event === "vehicle" || event === "action";
    };
    g.lock = lock;
    return () => { if (g.lock === lock) g.lock = previous; };
  }
  function key(e: KeyboardEvent) {
    if (!active() || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (session?.key(e) || e.key === "l" || e.key === "L" || ["KeyL", "KeyP", "KeyT", "KeyC", "KeyE"].includes(e.code)
        || (e.code === "KeyG" && e.shiftKey) || (e.code === "Tab" && !g.paused)) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }
  window.addEventListener("keydown", key, true);

  function cancel() {
    if (!active()) return;
    generation++;
    loading = false;
    const current = session;
    session = undefined;
    unlock?.();
    unlock = undefined;
    current?.dispose();
    refresh();
  }
  async function start() {
    if (disposed || active() || unavailable()) return false;
    resume();
    if (g.paused) return false;
    const ticket = ++generation;
    loading = true;
    unlock = acquire(ticket);
    refresh();
    try {
      const open = await spec.load();
      if (generation !== ticket) return false;
      if (unavailable() || g.paused) { cancel(); return false; }
      session = open(g, options, () => { if (generation === ticket) cancel(); });
      loading = false;
      return true;
    } catch (error) {
      console.warn(startInfo.id, error);
      if (generation === ticket) cancel();
      return false;
    }
  }

  return {
    startInfo, canStart: (): boolean => !disposed && !active() && !unavailable(), start, cancel, active,
    update(dt: number) { session?.update(dt); },
    dispose() {
      disposed = true;
      cancel();
      detach();
      entry.remove();
      window.removeEventListener("keydown", key, true);
    },
  };
}
