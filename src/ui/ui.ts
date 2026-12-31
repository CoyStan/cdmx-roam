// The whole interface: title, HUD, atlas, garage, pause. Plain DOM over the canvas.
import "./style.css";
import "./hud.css";
import "./title.css";
import type { Arrival } from "../turno/save";
import type { Game } from "../core/types";
import { createAtlas } from "./atlas";
import { createControls } from "./controls";
import { el, setLang } from "./dom";
import { createDiscoveries } from "./discoveries";
import { createHud } from "./hud";
import { City } from "./map";
import { createCredits, createGarage, createPause } from "./panels";
import { createActions, prefs } from "./state";
import { createTitle } from "./title";

export type Label = "mapa" | "calles" | "fachadas" | "monumentos" | "vida" | "luz";
export function createUi(g: Game, actions: { play(shift?: boolean): void; arrival?: Arrival }) {
  const root = document.querySelector<HTMLElement>("#ui")!, query = new URLSearchParams(location.search); root.textContent = "";
  if (query.get("hud") === "0") root.classList.add("bare");
  setLang(g.lang); g.on("lang", setLang); root.dataset.mode = g.mode;
  const city = new City(g), stick = el("stick", "div", el("", "i"));
  const a = createActions(g, actions.play, () => city.missionBusy?.() ?? false);
  const fingers = () => root.classList.add("fingers"); // Thumb controls appear on phones or at the first touch.
  if (matchMedia("(pointer: coarse)").matches) fingers(); else window.addEventListener("pointerdown", function first(e) { if (e.pointerType === "touch") { fingers(); window.removeEventListener("pointerdown", first); } });
  const discoveries = createDiscoveries(root);
  const controls = createControls(g, a, stick), hud = createHud(g, a, root, controls, discoveries); root.append(stick);
  const atlas = createAtlas(g, a, city, root, discoveries, (p) => hud.travel(p)); createGarage(g, a, root); createPause(g, a, root);
  const title = createTitle(g, a, root, actions.arrival); createCredits(a, root);
  document.title = "CDMX Roam";
  g.on("mode", () => { if (g.mode !== "title" && title.element.isConnected && !prefs.started) title.skip(); });
  let asked = false, retryAt = 0;
  function loadCity(force = false) {
    if (asked || city.ready || (!force && performance.now() < retryAt)) return;
    asked = true;
    void city.load().then(atlas.show).catch((e) => { asked = false; retryAt = performance.now() + 4000; console.warn("atlas", e); });
  }
  // Moving from Pause to Atlas keeps the game paused, so there is no
  // pause event on this path. A direct opening also works via the event.
  a.panel("atlas", open => { if (open && g.paused) loadCity(true); });
  g.on("pause", () => { if (prefs.modal === "atlas") loadCity(true); });
  return {
    city, actions: a, clearInput: controls.clear, progress: title.progress, retrying: title.retrying, fail: title.fail,
    ready() { title.ready(); },
    /** Closes whatever sheet is open: a timed mission ends even behind the pause screen. */
    closeModal() { if (prefs.modal) a.open(prefs.modal); },
    update(dt: number, deferAtlas = false, quiet = false) {
      if (root.classList.contains("quiet-roam") !== quiet) root.classList.toggle("quiet-roam",quiet);
      if (g.mode !== "title") {
        if (!deferAtlas) loadCity();
        hud.update(dt);
      }
    },
  };
}
