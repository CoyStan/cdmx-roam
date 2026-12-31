// Fierro viejo, as far as the city knows it: one entry in the pause menu and a
// lock while a run is on. The mission itself is fetched when it is opened.
import type { Game, GameEvent, Place } from "../../core/types";
import type { Fleet } from "../../drive/fleet";
import type { Deps } from "./run";

type Session = ReturnType<typeof import("./run").openFierro>;
const TRUCK = "fierro";

// The tour, the passport and photo mode listen for their keys on window, in the capture phase.
// This listener is added when the module loads, before any of them, so a run can silence those keys first.
let guard: ((e: KeyboardEvent) => void) | undefined;
if (typeof window !== "undefined") window.addEventListener("keydown", (e) => guard?.(e), true);

export function createFierro(g: Game, deps: Omit<Deps, "fleet"> & { fleet: Fleet | undefined }) {
  let session: Session | undefined, loading = false;
  const menu = document.querySelector<HTMLElement>("#ui .pause .menu"), resume = () => menu?.querySelector<HTMLButtonElement>(".first")?.click();
  const open = document.createElement("button"), quit = document.createElement("button");
  open.type = quit.type = "button"; open.className = quit.className = "item"; quit.hidden = true;
  const occupied = () => g.mode === "title" || g.photo || deps.busy();
  const label = () => {
    open.disabled = g.paused && occupied();
    open.textContent = open.disabled
      ? (g.lang === "en" ? "Fierro viejo · Finish your activity first" : "Fierro viejo · Termina tu actividad")
      : "Fierro viejo";
    open.title = open.disabled ? "" : (g.lang === "en" ? "Collect scrap metal in a pickup" : "Recoge fierro viejo en la camioneta");
    quit.textContent = g.lang === "en" ? "Leave the scrap run" : "Dejar la vuelta de fierro viejo";
  };
  label(); g.on("lang", label);
  g.on("pause", label);
  open.onclick = () => { resume(); void start(); };
  quit.onclick = () => { session?.close(); resume(); };
  if (deps.fleet) menu?.querySelector(".first")?.after(open, quit);

  async function start() {
    // A competing activity must not lose its player lock just because the
    // player opened a second card. Recheck after the asynchronous import.
    if (session || loading || !deps.fleet || occupied()) return;
    loading = true;
    try {
      const { openFierro } = await import("./run");
      if (occupied() || g.paused) return;
      session = openFierro(g, deps as Deps, () => { session = undefined; sync(); });
    } catch (e) { console.warn("Fierro viejo", e); } finally { loading = false; sync(); }
  }
  function sync() { open.hidden = !!session; quit.hidden = !session; }
  guard = (e) => session?.key(e);

  // No shortcuts during a run: travel, another vehicle, getting out and photo mode wait.
  g.lock = (event: GameEvent, detail: unknown) => {
    if (!session?.locked()) return false;
    const stop = event === "teleport" ? !["fierro", "city-limit"].includes((detail as Place)?.id)
      : event === "vehicle" ? detail !== TRUCK : event === "action" || event === "photo";
    if (stop) session.blocked();
    return stop;
  };

  return {
    /** A run or its cards are on screen. */
    active: () => !!session || loading,
    update(dt: number) { session?.update(dt); },
    start,
    peek: () => session?.peek(),
  };
}
