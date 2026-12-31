import { denim } from "../core/env";
import { avatar } from "../core/config";
// Garage, pause screen and credits.
import type { Game, Tier } from "../core/types";
import { CATALOG } from "../drive/catalog";
import { asset } from "../core/asset";
import { weatherFor, type CdmxWeatherMode } from "../v2/gameplay/cdmx_weather";
import { ICON, el, round, say, street } from "./dom";
import { hudMessages } from "./notices";
import { prefs, type Actions } from "./state";
import "./pause.css";
import "./garage.css";

const head = (es: string, en: string, close: () => void, sub?: [string, string]) => el("head", "div", el("", "div", say(el("", "h2"), es, en), ...(sub ? [say(el("", "p"), ...sub)] : [])), round(ICON.close, "Cerrar", "Close", close, "", "x"));
/** A dialog over a dimmed game. Keeps the keyboard inside. */
export function sheet(name: "garage" | "pause" | "credits" | "portfolio", a: Actions, root: HTMLElement, label: [string, string], onOpen?: () => void) {
  const card = el("panel " + name), box = el("sheet dim", "div", card); box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); say(box, ...label, "aria-label");
  box.addEventListener("pointerdown", (e) => { if (e.target === box) a.open(name); });
  box.addEventListener("keydown", e => {
    if (e.code !== "Tab") return;
    e.preventDefault();
    e.stopPropagation();
    // A closed details element can retain layout boxes for hidden children.
    const closed = [...card.querySelectorAll("details:not([open])")];
    const stops = [...card.querySelectorAll<HTMLElement>("button, a[href], summary")].filter(b =>
      b.tabIndex >= 0 && !b.matches(":disabled") && b.getClientRects().length &&
      !closed.some(d => d.contains(b) && d.querySelector(":scope > summary") !== b));
    if (!stops.length) return;
    const index = stops.indexOf(document.activeElement as HTMLElement);
    const next = e.shiftKey ? (index <= 0 ? stops.length - 1 : index - 1) : (index + 1) % stops.length;
    stops[next].focus();
  });
  let before: Element | null = null;
  a.panel(name, (open) => {
    box.hidden = !open;
    if (!open) {
      (before as HTMLElement)?.focus?.({ preventScroll: true });
      // Body or a hidden opener may not take focus. Don't leave the next
      // shortcut targeting a dialog until the browser's next layout.
      box.querySelector<HTMLElement>(":focus")?.blur();
      return;
    }
    before = document.activeElement;
    card.scrollTop = 0;
    onOpen?.();
    (card.querySelector<HTMLElement>(".first") ?? card.querySelector("button"))?.focus({ preventScroll: true });
  });
  root.append(box); return card;
}

export function createGarage(g: Game, a: Actions, root: HTMLElement) {
  const names: [string, string][] = [["Velocidad", "Speed"], ["Empuje", "Thrust"], ["Control", "Control"], ["Peso", "Weight"]];
  const cards = new Map<string, HTMLButtonElement>();
  const list = el("rides"), count = el("fleet-count", "p");
  const box = sheet("garage", a, root, ["Garaje", "Garage"], () => {
    if (!cards.size) populate();
    const current = cards.get(g.vehicle ?? "");
    const first = current ?? cards.get(CATALOG[0].id);
    for (const card of cards.values()) {
      card.classList.toggle("on", card === current);
      card.classList.toggle("first", card === first);
      card.setAttribute("aria-current", String(card === current));
    }
    list.scrollTop = 0;
    current?.scrollIntoView({ block: "nearest" });
  });
  box.parentElement?.classList.add("manual-screen");
  const title = head("Garaje", "Garage", () => a.open("garage"));
  title.firstElementChild!.append(count);
  box.append(title, list);
  // Wait for the complete roster, including the optional packs. No thumbnail
  // requests on boot, and only one set of controls to localize and focus.
  function populate() {
    say(count, CATALOG.length + " vehículos", CATALOG.length + " vehicles");
    for (const [index, v] of CATALOG.entries()) {
      const b = el("ridecard", "button"), pic = el("", "img");
      b.type = "button";
      b.style.setProperty("--tone", v.accent);
      pic.alt = "";
      pic.decoding = "async";
      pic.src = asset(v.thumb);
      const folio = el("folio", "span", String(index + 1).padStart(2, "0"));
      folio.setAttribute("aria-hidden", "true");
      const speed = el("top", "div", String(v.topKmh), el("", "small", "km/h"));
      const cap = el("cap", "div", el("", "b", v.short), say(el("", "span"), v.kindEs, v.kindEn), speed);
      const stats = el("stats");
      v.stats.forEach((n, i) => {
        const bar = el("bar", "i", n + "/10");
        bar.style.setProperty("--v", String(n / 10));
        stats.append(say(el("", "span"), ...names[i]), bar);
      });
      b.append(el("plate", "div", folio, pic), cap, stats);
      b.addEventListener("click", () => { a.open("garage"); g.emit("vehicle", v.id); });
      cards.set(v.id, b);
      list.append(b);
    }
  }
}

const KEYS: [string, string, string][] = [
  ["W A S D", "Caminar o manejar", "Walk or drive"], ["Mouse", "Mirar (clic para fijar)", "Look (click to lock)"], ["Shift", "Correr", "Run"], ["X", "Paso lento / mirar atrás al manejar", "Walk slowly / look back while driving"], ["Espacio", "Saltar / freno de mano", "Jump / handbrake"],
  ["E", "Subir o bajar", "Get in or out"], ["V", "Cámara 1ra / 3ra persona", "1st / 3rd person camera"], ["Shift+G", "Atlas de la ciudad", "City atlas"], ["C / Tab", "Garaje", "Garage"],
  ["J", "Carrera con Luz", "Race Luz"], ["F2", "Ocultar interfaz en paseo libre", "Toggle free roam HUD"],
  ["H", "Claxon", "Horn"], ["F", "Sirena", "Siren"], ["R", "Radio", "Radio"], ["G", "Clima", "Weather"],
  ["T", "Tour", "Tour"], ["L", "Pasaporte", "Passport"], ["N", "Radar", "Radar"], ["Shift+T", "Día, atardecer, noche", "Day, sunset, night"], ["P", "Fotos", "Photos"], ["M", "Sonido", "Sound"], ["Esc", "Pausa", "Pause"],
];
const TOUCH: [string, string, string, string][] = [
  ["Pulgar izq.", "Left thumb", "Caminar o girar el volante", "Walk or steer"],
  ["Lado der.", "Right side", "Arrastra para mirar", "Drag to look"],
  ["A pie", "On foot", "Desliza de Correr a Saltar", "Slide from Run to Jump"],
  ["Auto", "Car", "Acércate y toca Subir", "Walk up and tap Get in"],
  ["Cámara", "Camera", "Al manejar, mantén el ojo para mirar atrás", "While driving, hold the eye to look back"],
  ["Mapa", "Map", "Toca el radar para abrir el atlas", "Tap the radar to open the atlas"],
];
const RACE_KEYS: typeof KEYS = [
  ["W", "Acelerar", "Accelerate"], ["A D", "Girar", "Steer"],
  ["S", "Frenar o mantener para ir en reversa", "Brake or hold to reverse"],
  ["Espacio", "Un toque al girar para derrapar", "Tap while turning to drift"],
  ["Z", "Volver a la ruta si te sales o te atoras", "Back on track if lost or stuck"],
  ["R", "Reiniciar la carrera", "Restart race"], ["Q", "Salir de la carrera", "Leave race"],
  ["B", "Al ganar, marcar la ruta a Luz", "After a win, plot a route to Luz"],
  ["X", "Mirar atrás", "Look back"], ["V", "Cambiar de cámara", "Change camera"], ["M", "Sonido", "Sound"], ["Esc", "Pausa", "Pause"],
];
const RACE_TOUCH: typeof TOUCH = [
  ["Gas", "Gas", "Mantén para acelerar", "Hold to accelerate"],
  ["Flechas", "Arrows", "Mantén para girar", "Hold to steer"],
  ["Freno", "Brake", "Suelta el gas y mantén para ir en reversa", "Release Gas and hold Brake to reverse"],
  ["Derrape", "Drift", "Da un toque al girar", "Tap while turning"],
  ["Volver a la ruta", "Back on track", "Si te sales o te atoras", "If you get lost or stuck"],
  ["Pausa", "Pause", "Toca Otra vuelta para reiniciar", "Tap Race again to restart"],
  ["×", "×", "Salir de la carrera", "Leave race"],
];

function controlTables(keys: typeof KEYS, touch: typeof TOUCH) {
  const table = el("keys", "dl"), finger = el("keys fingers", "dl");
  for (const [key, es, en] of keys) {
    const caps = key.split(" ").map(k => k === "/" ? "/" : k === "Espacio" ? say(el("", "kbd"), "Espacio", "Space") : el("", "kbd", k));
    table.append(el("", "dt", ...caps), say(el("", "dd"), es, en));
  }
  for (const [keyEs, keyEn, es, en] of touch) {
    finger.append(say(el("", "dt"), keyEs, keyEn), say(el("", "dd"), es, en));
  }
  return [table, finger];
}

export function createPause(g: Game, a: Actions, root: HTMLElement) {
  let closePressed = false;
  const box = sheet("pause", a, root, ["Pausa", "Paused"], () => {
    closePressed = false;
    // Activities register their own buttons during boot. Keep their actual
    // controls and order the printed index and keyboard stops together.
    const passport = left.querySelector<HTMLElement>(":scope > .passport-entry");
    const tour = left.querySelector<HTMLElement>(":scope > .tour-launch");
    resume.after(atlas, garage, camera);
    if (passport) camera.after(passport);
    if (tour) (passport ?? camera).after(tour);
    arrangeOutings();
    const controls = root.classList.contains("atajo-on") ? (raceControls ??= controlTables(RACE_KEYS, RACE_TOUCH)) : roamControls;
    if (!help.contains(controls[0])) help.replaceChildren(summary, ...controls);
    sync();
  }), left = el("menu"), right = el("info");
  box.parentElement?.classList.add("pause-screen");
  const area = el("", "strong"), road = el("", "span");
  const strip = el("pause-strip", "header", say(el("", "h2"), "Pausa", "Paused"), el("where", "p", area, road));
  function item(es: string, en: string, run: () => void, cls = "", shortcut = "", icon = "") {
    const b = el("item " + cls, "button");
    if (icon) b.innerHTML = icon;
    b.append(say(el("", "span"), es, en));
    b.type = "button";
    if (shortcut) {
      const key = el("", "kbd", shortcut);
      key.setAttribute("aria-hidden", "true");
      b.append(key);
    }
    b.addEventListener("click", run);
    return b;
  }
  const resume = item("Continuar", "Resume", () => a.open("pause"), "first main");
  const atlas = item("Atlas de la ciudad", "City atlas", () => a.open("atlas"), "pause-atlas", "Shift+G", ICON.map);
  const garage = item("Garaje", "Garage", () => a.open("garage"), "pause-garage", "C", ICON.car);
  const camera = item("Modo foto", "Photo mode", () => { a.open("pause"); a.photo(true); }, "pause-photo", "P");
  left.append(resume, atlas, garage, camera);
  const outings = el("pause-outings");
  outings.id = "pause-outings";
  outings.hidden = true;
  const more = item("Más actividades", "More activities", () => {
    outings.hidden = !outings.hidden;
    more.setAttribute("aria-expanded", String(!outings.hidden));
  }, "pause-more");
  more.setAttribute("aria-controls", outings.id);
  more.setAttribute("aria-expanded", "false");
  const extraClasses = [".mosaic-menu", ".pan-menu", ".bici-menu", ".visits-menu", ".roam-menu"];
  const scrapButton = (b: Element) => b.matches("button.item") && b.classList.length === 1;
  // A neighborhood pack can arrive or be disposed while Pause is open.
  // Observe just the two lists, ignoring language and contact updates.
  const changes = new MutationObserver(records => {
    if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node =>
      node instanceof HTMLElement && (scrapButton(node) || node.matches(extraClasses.join(",")))))) arrangeOutings();
  });
  a.panel("pause", open => { if (!open) changes.disconnect(); });
  // Optional activities register after the UI and can be disposed between
  // openings. Keep the real controls, including their current open state,
  // listeners and labels. Live jobs must be direct children of the menu
  // so their restricted Pause layout still exposes the way out.
  function arrangeOutings() {
    changes.disconnect();
    const entries = [...left.children, ...outings.children] as HTMLElement[];
    // Fierro registers a pair of plain .item buttons (start and leave).
    // The other hosts tag their own entries, including the two city guides.
    const scrap = entries.filter(scrapButton);
    const list = [...scrap, ...extraClasses.flatMap(sel => entries.filter(b => b.matches(sel)))];
    for (const row of list) {
      const live = scrap.includes(row) && root.classList.contains("fv-on") ||
        row.matches(".pan-menu") && root.classList.contains("pan-active") ||
        row.matches(".mosaic-menu") && root.classList.contains("mosaic-active") ||
        row.matches(".bici-menu") && root.querySelector(".bici") !== null ||
        row.matches(".roam-menu") && row.querySelector("button:last-child:not([hidden])") !== null;
      row.toggleAttribute("data-live-job", live);
      if (live) resume.after(row);
      else outings.append(row);
    }
    more.hidden = !outings.childElementCount;
    left.append(more, outings);
    const stories = left.querySelector<HTMLElement>(":scope > .ms-menu");
    if (stories) {
      if (stories.querySelector("button:first-of-type[hidden]")) resume.after(stories);
      else outings.after(stories);
    }
    changes.observe(left, { childList:true });
    changes.observe(outings, { childList:true });
  }
  const credits = item("Créditos", "Credits", () => a.open("credits"), "pause-credits");
  const syncs: (() => void)[] = [], sync = () => {
    area.textContent = g.place.colonia || "Ciudad de México";
    road.textContent = street(g.place.street);
    for (const f of syncs) f();
  };
  // Time and mute shortcuts still work in Pause. The tour and camera
  // normally yield to dialogs, so use only their visible menu actions.
  for (const event of ["sound", "time"] as const) g.on?.(event, () => {
    if (prefs.modal === "pause") sync();
  });
  box.addEventListener("keydown", e => {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.metaKey || e.ctrlKey ||
        e.altKey || e.shiftKey || !g.paused || prefs.modal !== "pause") return;
    const action = e.code === "KeyP" ? camera : e.code === "KeyT" ? left.querySelector<HTMLButtonElement>(".tour-launch") : null;
    if (!action || action.disabled || !action.getClientRects().length) return;
    e.preventDefault();
    e.stopPropagation();
    action.click();
  });
  const recover = item("Volver a la calle", "Get unstuck", () => g.recover?.(), "back-to-street");
  say(recover, "Si te atoras, vuelve a la calle más cercana.", "Return to the nearest street if you get stuck.", "title");
  const light = item("Modo rendimiento", "Performance mode", () => { g.lightMode?.(!g.lightMode()); sync(); }, "light-mode");
  say(light, "Baja la resolución y el detalle de las sombras para jugar con más fluidez.",
    "Lower resolution and shadow detail for smoother play.", "title");
  syncs.push(() => {
    recover.hidden = !g.canRecover?.();
    light.setAttribute("aria-pressed", String(!!g.lightMode?.()));
  });
  function pick<T extends string>(es: string, en: string, options: [T, string, string][], get: () => T, set: (v: T) => void) {
    const row = el("seg"); row.setAttribute("role", "group"); say(row, es, en, "aria-label");
    for (const [v, x, y] of options) { const b = say(el("", "button"), x, y); b.type = "button"; b.addEventListener("click", () => { set(v); sync(); }); syncs.push(() => b.setAttribute("aria-pressed", String(get() === v))); row.append(b); }
    return el("opt", "div", say(el("", "span"), es, en), row);
  }
  const note = say(el("note", "p"), "Cambiar de personaje o de calidad recarga la ciudad.", "Changing character or quality reloads the city.");
  function reloadWith(key: "q" | "who", value: string) {
    if (!g.paused || prefs.modal !== "pause" || g.mode === "title") return;
    const url = new URL(location.href);
    try {
      localStorage.setItem("cdmx-" + key, value);
      url.searchParams.delete(key);
    } catch { url.searchParams.set(key, value); }
    location.href = url.href;
  }
  const settings = el("settings", "details", say(el("", "summary"), "Ajustes", "Settings"));
  settings.open = !matchMedia("(max-width:710px)").matches;
  const weather = el("", "section", pick<CdmxWeatherMode>("Clima", "Weather", [
    ["clear", "Despejado", "Clear"], ["rain", "Lluvia", "Rain"], ["haze", "Bruma", "Haze"],
  ], () => weatherFor(g)?.getMode() ?? "clear", v => {
    if (!g.paused || prefs.modal !== "pause" || g.mode === "title") return;
    weatherFor(g)?.setMode(v);
    // A previous G notice may still be queued behind dialogue while paused.
    hudMessages(root).dismiss("weather");
  }));
  syncs.push(() => { weather.hidden = !weatherFor(g); });
  settings.append(
    pick("Chamarra", "Jacket", [["graphite", "Grafito", "Graphite"], ["orange", "Naranja", "Orange"]],
      () => denim.value ? "graphite" : "orange", v => {
        denim.value = +(v === "graphite");
        try { localStorage.setItem("cdmx-shirt", v); } catch { /* Session only. */ }
      }),
    pick("Hora", "Time", [["dia", "Día", "Day"], ["atardecer", "Atardecer", "Sunset"], ["noche", "Noche", "Night"]], () => g.time, (v) => a.time(v)),
    weather,
    pick("Idioma", "Language", [["es", "Español", "Español"], ["en", "English", "English"]], () => g.lang, (v) => a.lang(v)),
    pick("Sonido", "Sound", [["1", "Sí", "On"], ["0", "No", "Off"]], () => (prefs.sound ? "1" : "0"), (v) => a.sound(v === "1")),
    pick("Interfaz en paseo", "Free roam HUD", [["1", "Sí", "On"], ["0", "No", "Off"]],
      () => prefs.quietRoam ? "0" : "1", v => { prefs.quietRoam = v==="0"; }),
    pick("Personaje", "Character", [["chavo", "Pelo corto", "Short hair"], ["estudiante", "Coleta", "Ponytail"]],
      () => avatar, v => { if (v !== avatar) reloadWith("who", v); }),
    pick<Tier>("Calidad", "Quality", [["low", "Baja", "Low"], ["medium", "Media", "Medium"], ["high", "Alta", "High"]], () => g.quality.tier, v => { if (v !== g.quality.tier) reloadWith("q", v); }), note);
  const summary = say(el("", "summary"), "Controles", "Controls");
  const roamControls = controlTables(KEYS, TOUCH);
  let raceControls: ReturnType<typeof controlTables> | undefined;
  const help = el("help", "details", summary, ...roamControls);
  right.append(settings, light, help, el("pause-extras", "div", recover, credits));
  // On a narrow screen the HUD opens Pause on pointerup directly over
  // Close. Ignore its follow-up click unless this button got the press.
  const close = round(ICON.close, "Cerrar", "Close", null, "", "x");
  close.onpointerdown = () => { closePressed = true; };
  close.onpointercancel = () => { closePressed = false; };
  close.onclick = e => {
    if (!e.detail || closePressed) a.open("pause");
    closePressed = false;
  };
  box.append(strip, left, right, close);
}

export function createCredits(a: Actions, root: HTMLElement) {
  const box = sheet("credits", a, root, ["Créditos", "Credits"]);
  box.parentElement?.classList.add("manual-screen");
  const rows: [string, string, string, string, string?][] = [
    ["Mapa y calles", "Map and streets", "© OpenStreetMap contributors, ODbL", "© OpenStreetMap contributors, ODbL", "https://www.openstreetmap.org/copyright"],
    ["Edificios", "Buildings", "Overture Maps Foundation", "Overture Maps Foundation", "https://overturemaps.org"],
    ["Relieve y estadística", "Terrain and statistics", "INEGI", "INEGI", "https://www.inegi.org.mx"],
    ["Colonias, arbolado y transporte", "Neighbourhoods, trees and transit", "Portal de Datos Abiertos de la Ciudad de México", "Mexico City Open Data Portal", "https://datos.cdmx.gob.mx"],
    ["Altura de los árboles", "Tree height", "Meta y World Resources Institute (WRI), 2026. CHMv2. Imágenes © 2016 Vantor. Consulta del 26 de diciembre de 2026 (UTC).", "Meta and World Resources Institute (WRI), 2026. Version 2 High Resolution Canopy Height Maps (CHMv2). Source imagery for CHM © 2016 Vantor. Accessed 26 December 2026 (UTC).", "https://registry.opendata.aws/dataforgood-fb-forestsv2/"],
    ["Licencia de CHMv2", "CHMv2 licence", "CC BY 4.0. Adaptado para ubicar y dimensionar los árboles.", "CC BY 4.0. Adapted to place and scale trees.", "https://creativecommons.org/licenses/by/4.0/"],
    ["Personajes", "Characters", "MakeHuman, CC0", "MakeHuman, CC0", "http://www.makehumancommunity.org"],
    ["Animaciones", "Animations", "Mesh2Motion, CC0", "Mesh2Motion, CC0", "https://mesh2motion.org"],
    ["Tipografía", "Typeface", "Barlow Condensed, SIL Open Font License", "Barlow Condensed, SIL Open Font License", asset("ui/barlow-OFL.txt")],
    ["Tipografía", "Typeface", "Archivo, SIL Open Font License", "Archivo, SIL Open Font License", asset("ui/archivo-OFL.txt")],
    ["Licencias de software", "Software licences", "three.js, Earcut y meshoptimizer", "three.js, Earcut and meshoptimizer", asset("ui/software-notices.txt")],
    ["Arte de las calles, misiones y visitas", "Street, mission and visit artwork", "Obras originales bajo los mismos términos del juego", "Original work under the same terms as the game"],
    ["Monumentos, vehículos, música y sonidos", "Landmarks, vehicles, music and sounds", "Hechos para este proyecto", "Made for this project"],
  ];
  const list = el("credlist", "dl");
  for (const [es, en, x, y, url] of rows) {
    const dd = el("", "dd");
    if (url) {
      const link = say(el("", "a"), x, y);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      dd.append(link);
    } else say(dd, x, y);
    list.append(say(el("", "dt"), es, en), dd);
  }
  const note = say(el("note", "p"), "CDMX Roam es una recreación artística. Nada como recorrer la ciudad a pie.",
    "CDMX Roam is an artistic recreation. Nothing beats exploring the real city on foot.");
  box.append(head("Créditos", "Credits", () => a.open("credits")), el("colophon", "div", list, note));
}
