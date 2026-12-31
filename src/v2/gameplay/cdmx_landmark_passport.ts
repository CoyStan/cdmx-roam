import { publishProgress } from "../../ui/discoveries";
import { hudMessages } from "../../ui/notices";
import { atlasSign, turnSign } from "../../ui/atlas-signs";
import region from "../../../scripts/region.json" with { type: "json" };
import { NAVIGATION_EVENT, requestRoute, type Destination, type Navigator } from "../../core/navigation";
import { project } from "../../core/region";
import type { Game, Lang, Place } from "../../core/types";
import type { V2LandmarkSpec } from "../types";
import { BICI_START } from "../bici";
import { MOSAIC_START } from "../mosaic";
import { PAN_START } from "../pan";
import "./cdmx_landmark_passport.css";

type Point = { x: number; z: number };
type Label = Pick<V2LandmarkSpec, "id" | "replaces" | "name" | "district">;
type Spec = Label & Pick<V2LandmarkSpec, "lat" | "lon">;
type Approach = { approach_point?: Point };
export type LandmarkMarker = Point & Label & Approach;
export type PassportLandmark = LandmarkMarker | (Spec & Approach) | (Point & Approach & { spec: Spec });
export type PassportState = Point | ({ focus: Point } & Partial<Pick<Game, "mode" | "paused" | "photo" | "lang">>);
type Teleport = (lat: number, lon: number, name: string) => void;
type RouteNavigator = Pick<Navigator, "snapshot" | "setDestination" | "clearRoute">;
export type LandmarkPassportOptions = {
  root?: HTMLElement;
  lang?: Lang;
  /** Override the route request for a landmark, using its travel coordinates. */
  onRoute?: (landmark: Readonly<Spec & Point>) => void;
  navigator?: RouteNavigator;
  /** Pass packs.sites to retain both map markers and travel approaches. */
  landmarks?: Iterable<PassportLandmark>;
} & ({ game: Game; onTeleport?: Teleport } | { game?: Game; onTeleport: Teleport });

const storageKey = "cdmx_roam_passport_v2";
const stampRadius = 75;

// Both panels share the same game root. Without an injected navigator, track
// requests from either panel through the game's navigation bridge.
type RouteState = { navigator?: RouteNavigator; requested: Destination | null };
const routes = new WeakMap<HTMLElement, RouteState>();
const activityStarts = [BICI_START, MOSAIC_START, PAN_START];

export function createRouteControls(root: HTMLElement, tr: (es: string, en: string) => string, navigator?: RouteNavigator) {
  const doc = root.ownerDocument, host = doc.defaultView!;
  const state: RouteState = routes.get(root) ?? { requested: null };
  if (navigator) state.navigator = navigator;
  routes.set(root, state);
  const bar = doc.createElement("div"), label = doc.createElement("span"), cancel = doc.createElement("button");
  bar.className = "gps-bar";
  label.setAttribute("role", "status");
  cancel.type = "button";
  cancel.className = "gps-cancel";
  bar.append(label, cancel);
  function refresh() {
    const snapshot = state.navigator?.snapshot;
    const target = snapshot ? snapshot.destination : state.requested;
    cancel.hidden = !target;
    cancel.textContent = tr("Cancelar ruta", "Cancel route");
    label.classList.toggle("gps-status", !!target);
    const status = snapshot?.status === "unreachable" ? tr("Sin ruta", "No route") :
      snapshot?.status === "pending" ? tr("Calculando", "Calculating") : tr("Ruta activa", "Active route");
    const activity = target && activityStarts.find(place => place.id === target.id);
    const name = activity ? tr(activity.es, activity.en) : target?.name;
    label.textContent = target ? status + " · " + name : tr("Elige un destino", "Choose a destination");
    label.title = label.textContent;
  }
  function receive(event: Event) {
    const target = (event as CustomEvent<Destination | null>).detail;
    if (target !== null && (!target || typeof target.name !== "string" || !Number.isFinite(target.x) || !Number.isFinite(target.z))) return;
    state.requested = target;
    // bindNavigation may run after this listener in the same dispatch.
    if (state.navigator) queueMicrotask(refresh);
    else refresh();
  }
  function start(target: Destination, override?: () => void) {
    if (!override && !state.navigator) return requestRoute(target, host);
    state.requested = target;
    if (override) override();
    else state.navigator?.setDestination(target);
    refresh();
  }
  cancel.onclick = () => {
    if (!state.navigator) return requestRoute(null, host);
    state.requested = null;
    state.navigator.clearRoute();
    refresh();
  };
  host.addEventListener(NAVIGATION_EVENT, receive);
  refresh();
  return {
    bar, start, refresh,
    checkArrival({ x, z }: Point) {
      // The request bridge has no arrival event. Mirror Navigator's 30 m
      // arrival radius only when the authoritative snapshot is unavailable.
      const pin = state.requested;
      if (!state.navigator && pin && (pin.x - x) ** 2 + (pin.z - z) ** 2 < 30 ** 2) state.requested = null;
    },
    dispose() {
      host.removeEventListener(NAVIGATION_EVENT, receive);
      if (navigator && state.navigator === navigator) {
        state.requested = navigator.snapshot.destination;
        state.navigator = undefined;
      }
    },
  };
}

// Prefer pack labels at district boundaries. For a new or missing label, use
// the nearest district centre in game metres and retain the original colonia.
const areas = [
  ["Centro Histórico", /^(centro|alameda|guerrero|buenavista|tlatelolco|jamaica)\b/, 3210, -790],
  ["Reforma", /^(paseo de la reforma|reforma|cuauhtemoc|tabacalera|san rafael|zona rosa|juarez)\b/, 350, -175],
  ["Chapultepec", /\bchapultepec\b(?! polanco)/, -2250, 660],
  ["Polanco", /\b(polanco|granada)\b/, -3290, -920],
  ["Roma & Condesa", /\b(roma|condesa|hipodromo|tacubaya)\b/, 130, 1590],
  ["Nápoles & Del Valle", /\b(napoles|del valle|benito juarez|narvarte|mixcoac|insurgentes|ciudad de los deportes)\b/, -510, 4920],
  ["Coyoacán", /\b(coyoacan|churubusco|xoco)\b/, 540, 8370],
  ["San Ángel & UNAM", /\b(san angel|unam|ciudad universitaria)\b/, -2240, 9660],
] as const;
const districts = areas.map(([name]) => name);
type District = typeof districts[number];
type Site = LandmarkMarker & { group: District; search: string };
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function groupOf(label: string, x: number, z: number): District {
  const key = fold(label);
  let closest: District = districts[0], distance = Infinity;
  for (const [district, pattern, cx, cz] of areas) {
    if (pattern.test(key)) return district;
    const d = (x - cx) ** 2 + (z - cz) ** 2;
    if (d < distance) { closest = district; distance = d; }
  }
  return closest;
}

function indexSite(input: PassportLandmark): Site {
  const spec = "spec" in input ? input.spec : input;
  const id = spec.replaces ?? spec.id, { name, district = "" } = spec;
  // Grouping and the physical stamp check always use the map marker.
  const { x, z } = "x" in input ? input : project(input.lat, input.lon);
  const group = groupOf(district, x, z);
  return { id, name, district, x, z, approach_point: input.approach_point, group,
    search: fold([name, district, group, id, spec.id].join(" ")) };
}

function geographic({ x, z }: Point) {
  const [east, south] = region.metres_per_degree;
  return { lat: region.origin[1] - z / south, lon: region.origin[0] + x / east };
}

function clearPavement({ collider }: Game, { x, z }: Point, dx: number, dz: number, toRoad: number) {
  if (collider.resolve({ x, z }, .45, .15)) return false;
  // A disc deep inside a packed contour misses its edges. Probe just before
  // the first wall on either side of the street (another facade can mask one
  // side). A correction through the wall means we started inside.
  for (const reach of [220, -220]) {
    const hit = collider.sweep(x, z, x + dx * reach, z + dz * reach, 1.2);
    if (reach > 0 && hit * reach < toRoad) return false; // No clear path to the street.
    if (hit === 1) continue;
    const distance = hit * reach - Math.sign(reach) * .02;
    const px = x + dx * distance, pz = z + dz * distance;
    const probe = { x: px, z: pz };
    collider.resolve(probe, .05, .15);
    if (((probe.x - px) * dx + (probe.z - pz) * dz) * reach > 0) return false;
  }
  return true;
}

function streetPoint(game: Game, { x, z }: Point, mapPin: boolean) {
  const tried = new Set<number>();
  // Prefer the original near pavement, then the opposite side and nearby
  // streets. The castle has no street within the usual 220 m search.
  for (let attempt = 0; attempt < 12; attempt++) {
    const road = game.graph.nearest(x, z, 220, e => e.cls <= 5 && !tried.has(e.id)) ??
      (!mapPin && game.graph.nearest(x, z, 600, e => e.cls <= 5 && !tried.has(e.id)));
    if (!road) break;
    tried.add(road.edge.id);
    const side = Math.sign((x - road.x) * -road.dz + (z - road.z) * road.dx) || 1;
    // Stay near the kerb for legacy landmarks. At 1.6 m some narrow
    // pavements reach a facade that may not have streamed in yet.
    const offset = road.edge.half + (mapPin ? 1.6 : .6);
    for (const sign of [side, -side]) {
      const dx = road.dz * sign, dz = -road.dx * sign;
      const p = { x: road.x - dx * offset, z: road.z - dz * offset };
      if (mapPin || clearPavement(game, p, dx, dz, offset)) return p;
    }
  }
  return mapPin ? undefined : { x: x + 40, z };
}

/** Resolve once per selection. The target is the sightline, never the GPS endpoint. */
export function spotOf(game: Game | undefined, marker: LandmarkMarker | Place): Place {
  const { id, x, z } = marker;
  const landmark = "name" in marker;
  if (!landmark && id !== "map-pin") return marker;
  const approach = landmark ? marker.approach_point : undefined;
  const point = approach ?? (game && streetPoint(game, marker, !landmark));
  const label = landmark ? { id, es: marker.name, en: marker.name, sub: marker.district ?? "" } : marker;
  if (!point) return { ...label, x, z, heading: 0 };
  return { ...label, x: point.x, z: point.z, heading: Math.atan2(x - point.x, z - point.z), target: { x, z } };
}

function readStamps() {
  const stamps = new Set<string>();
  // Keep legacy IDs even when a pack is missing. Only registered IDs count.
  for (const key of [storageKey, "cdmx-discoveries-v2"]) try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(saved)) for (const id of saved) if (typeof id === "string") stamps.add(id);
  } catch { /* Private browsing or invalid saved data. */ }
  return stamps;
}

/** Create after createUi so the Pause menu exists. Pass game to own pause
 * and use atlas travel, or supply onTeleport for a custom destination handler. */
export function createLandmarkPassport(options: LandmarkPassportOptions) {
  const { game } = options;
  const root = options.root ?? (typeof document !== "undefined" ? document.getElementById("ui") ?? document.body : undefined);
  const win = root?.ownerDocument.defaultView;
  const sites = new Map<string, Site>(), stamps = readStamps();
  const messages = root && hudMessages(root);
  let lang = options.lang ?? game?.lang ?? (root?.ownerDocument.documentElement.lang === "en" ? "en" : "es");
  let opened = false, disposed = false, ownsPause = false, count = 0;
  let scanX = 0, scanZ = 0, clearRadius2 = 0;
  const tr = (es: string, en: string) => lang === "en" ? en : es;

  function getStats() {
    const byDistrict = districts.map(district => ({ district, total: 0, discovered: 0 }));
    for (const site of sites.values()) {
      const row = byDistrict[districts.indexOf(site.group)];
      row.total++;
      if (stamps.has(site.id)) row.discovered++;
    }
    return { total: sites.size, discovered: count, remaining: sites.size - count, districts: byDistrict };
  }

  /** Merge packs by their canonical loader ID. */
  function registerLandmarks(list: Iterable<PassportLandmark>) {
    if (disposed) return;
    for (const input of list) {
      const site = indexSite(input);
      if (!site.id || !site.name || !Number.isFinite(site.x) || !Number.isFinite(site.z)) continue;
      if (!sites.has(site.id) && stamps.has(site.id)) count++;
      sites.set(site.id, site);
      clearRadius2 = 0; // A replacement can move a marker without changing the count.
    }
    if (root) publishProgress(root, count, sites.size);
    if (opened) view?.render();
  }

  function open() {
    if (disposed || opened || game?.mode === "title" || game?.photo || view?.blocked()) return;
    root?.querySelector<HTMLButtonElement>(".sheet:not([hidden]) .pause .menu .first")?.click();
    opened = true;
    if (game && !game.paused) {
      ownsPause = game.paused = true;
      game.emit("pause", true);
    }
    const doc = root?.ownerDocument;
    if (doc?.pointerLockElement) doc.exitPointerLock();
    view?.show();
  }
  function close() {
    if (!opened) return;
    opened = false;
    view?.hide();
    if (game && ownsPause) {
      ownsPause = game.paused = false;
      game.emit("pause", false);
    }
  }
  function toggle() { if (opened) close(); else open(); }
  function visit(site: Site) {
    if (!opened || disposed) return;
    close();
    const place = spotOf(game, site);
    if (options.onTeleport) {
      const { lat, lon } = geographic(place);
      options.onTeleport(lat, lon, site.name);
    } else game?.emit("teleport", place);
  }
  function route(site: Site) {
    if (!opened || disposed) return;
    const { id, name, district } = site;
    const { x, z } = spotOf(game, site);
    const { onRoute } = options;
    gps?.start({ id, name, x, z }, onRoute && (() => onRoute({ id, name, district, x, z, ...geographic({ x, z }) })));
    close();
  }
  function surprise() {
    const remaining = [...sites.values()].filter(s => !stamps.has(s.id));
    if (remaining.length) visit(remaining[Math.floor(Math.random() * remaining.length)]);
  }

  function setLanguage(next: Lang) {
    if (disposed || lang === next) return;
    lang = next;
    view?.localize();
    if (opened) view?.render();
    messages?.refresh();
  }
  /** Elapsed seconds and the game frame or a position in local metres. */
  function update(_dt: number, state: PassportState) {
    if (disposed) return;
    const frame = "focus" in state ? state : game;
    if (frame?.lang) setLanguage(frame.lang);
    if (opened || frame?.paused || frame?.photo || frame?.mode === "title") return;
    const position = "focus" in state ? state.focus : state;
    gps?.checkArrival(position);
    const { x, z } = position;
    if (count === sites.size || !Number.isFinite(x) || !Number.isFinite(z)) return;
    if ((x - scanX) ** 2 + (z - scanZ) ** 2 < clearRadius2) return;
    const before = count;
    let first = "", nearest2 = 1000 ** 2;
    for (const site of sites.values()) {
      const d2 = (site.x - x) ** 2 + (site.z - z) ** 2;
      if (d2 >= nearest2 || stamps.has(site.id)) continue;
      if (d2 > stampRadius ** 2) { nearest2 = d2; continue; }
      stamps.add(site.id);
      count++;
      first ||= site.name;
    }
    // By the triangle inequality no remaining marker can be reached inside
    // this radius. Cap the nearest distance at 1 km and round inward for safety.
    scanX = x; scanZ = z;
    clearRadius2 = Math.max(0, Math.sqrt(nearest2) - stampRadius - 1e-6) ** 2;
    if (before === count) return;
    for (const id of readStamps()) if (!stamps.has(id)) { stamps.add(id); if (sites.has(id)) count++; }
    try { localStorage.setItem(storageKey, JSON.stringify([...stamps])); } catch { /* Session only. */ }
    if (root) publishProgress(root, count, sites.size);
    const extra = count - before > 1 ? " +" + (count - before - 1) : "";
    messages?.enqueue("discovery", () => tr("Nuevo lugar · ", "Discovered · ") + first + extra);
  }

  function key(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    const editing = target?.isContentEditable || target?.matches?.("input,textarea,select");
    const shortcut = (e.code === "KeyL" || e.key === "l" || e.key === "L") && !editing && !e.altKey && !e.ctrlKey && !e.metaKey;
    const escape = e.code === "Escape" || e.key === "Escape";
    if (opened) {
      e.stopImmediatePropagation(); // Keep game controls out of the native dialog.
      if (!editing && !e.isComposing && !e.defaultPrevented) view?.move(e);
    }
    if (e.isComposing || e.defaultPrevented || !(shortcut || (opened && escape))) return;
    if (!opened && (game?.mode === "title" || game?.photo || view?.blocked())) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) toggle();
  }

  const gps = root && createRouteControls(root, tr, options.navigator);
  const view = root && gps && createView(root, { sites, stamps, tr, open, close, visit, route, gps, surprise, getStats, setLanguage, game });
  if (options.landmarks) registerLandmarks(options.landmarks);
  win?.addEventListener("keydown", key, true);
  return {
    name: "landmark-passport", registerLandmarks, update, open, close, toggle, isOpen: () => opened, getStats, setLanguage,
    dispose() {
      if (disposed) return;
      disposed = true;
      close();
      win?.removeEventListener("keydown", key, true);
      gps?.dispose();
      view?.dispose();
      sites.clear();
      stamps.clear();
      count = 0;
    },
  };
}
export type LandmarkPassport = ReturnType<typeof createLandmarkPassport>;

// Pictorial postmarks, chosen from the landmark itself rather than its
// position in a filtered list. The artwork never becomes part of a save.
const impressions = new Map([
  ["castillo de chapultepec", "chapultepec"],
  ["catedral metropolitana de la ciudad de mexico", "zocalo"],
  ["foro lindbergh parque mexico", "mexico"],
  ["fuente de cibeles", "roma"],
  ["fuente de los coyotes jardin centenario", "coyoacan"],
  ["monumento a la revolucion", "revolucion"],
  ["museo soumaya", "polanco"],
  ["palacio de bellas artes", "bellasartes"],
  ["world trade center ciudad de mexico", "wtc"],
  ["biblioteca central unam", "unam"],
]);
const travelSign = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M4 20 19 5M7 5h12v12M2 14l4-4m4 12 4-4"/></svg>';
function plate(s: string) {
  const impression = impressions.get(s);
  if (impression) return impression;
  if (/angel de la independencia|monumento a la independencia|victoria alada/.test(s)) return "angel";
  if (/templo mayor|piramide/.test(s)) return "pyramid";
  if (/revolucion|\barcos?\b|acueducto/.test(s)) return "arch";
  if (/catedral|parroquia|iglesia|templo|convento|basilica|capilla|santuario/.test(s)) return "church";
  if (/^mercado|del mercado/.test(s)) return "market";
  if (/^casa |\bcasa lamm|la casa azul|museo casa/.test(s)) return "house";
  if (/biblioteca|colegio|academia|facultad|\blibro\b/.test(s)) return "book";
  if (/teatro|\bcine|auditorio/.test(s)) return "theater";
  if (/^fuente/.test(s)) return "fountain";
  if (/torre|rascacielos|edificio|hotel|corporativo|latinoamericana/.test(s)) return "tower";
  if (/parque|alameda|bosque|jardin|lago|viveros|fuente|arbol/.test(s)) return "park";
  if (/plaza|kiosco|quiosco|glorieta/.test(s)) return "plaza";
  if (/palacio|bellas artes|opera|foro/.test(s)) return "dome";
  return "museum";
}

function createView(root: HTMLElement, api: {
  sites: Map<string, Site>; stamps: Set<string>;
  game?: Game;
  tr(es: string, en: string): string;
  open(): void; close(): void; visit(site: Site): void; route(site: Site): void; surprise(): void;
  gps: ReturnType<typeof createRouteControls>;
  getStats: LandmarkPassport["getStats"]; setLanguage(lang: Lang): void;
}) {
  const doc = root.ownerDocument, { tr, sites, stamps } = api;
  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") {
    const node = doc.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  }
  function button(cls: string, action: () => void) {
    const b = el("button", cls);
    b.type = "button";
    b.onclick = action;
    return b;
  }
  const dialog = el("dialog", "cdmx-passport panel");
  const menu = root.querySelector(".pause .menu");
  const entry = button("item passport-entry", api.open), shortcut = el("kbd", "", "L");
  entry.setAttribute("aria-haspopup", "dialog");
  const atlas = menu?.querySelector(".first")?.nextElementSibling;
  menu?.insertBefore(entry, atlas?.nextElementSibling ?? null);
  dialog.setAttribute("role", "dialog");
  const head = el("header", "head"), title = el("h2"), subtitle = el("small");
  const mast = el("div"), tally = el("strong"), exit = button("rb", api.close);
  const book = el("div", "pp-count"), stampLabel = el("small");
  const skyline = el("div", "pp-skyline");
  skyline.setAttribute("aria-hidden", "true");
  exit.textContent = "×";
  book.append(stampLabel, tally);
  mast.append(subtitle, title);
  head.append(mast, skyline, book, exit);
  const progress = el("div", "pp-progress"), fill = el("div");
  progress.append(fill);
  const filters = el("div", "pp-tools"), search = el("input"), district = el("select"), status = el("select");
  search.type = "search";
  search.autocomplete = "off";
  const surprise = button("pp-surprise", api.surprise);
  const guide = el("div", "pp-guide"), hint = el("span"), foundCount = el("span");
  foundCount.setAttribute("role", "status");
  const legend = el("div", "pp-legend"), travelKey = el("span", "pp-travel-key"), gpsKey = el("span", "pp-gps-key");
  travelKey.innerHTML = travelSign;
  gpsKey.innerHTML = turnSign;
  const travelLabel = el("span"), gpsLabel = el("span");
  travelKey.append(travelLabel);
  gpsKey.append(gpsLabel);
  legend.append(travelKey, gpsKey);
  guide.append(hint, foundCount, legend);
  const results = el("div", "pp-results");
  results.setAttribute("role", "group");
  filters.append(search, district, status, surprise);
  dialog.append(head, progress, filters, api.gps.bar, guide, results);
  root.append(dialog);

  function choices(select: HTMLSelectElement, names: string[]) {
    const index = select.selectedIndex;
    select.replaceChildren(...names.map(name => el("option", "", name)));
    select.selectedIndex = Math.max(index, 0);
  }
  function localize() {
    api.gps.refresh();
    dialog.lang = tr("es", "en");
    const name = tr("Pasaporte CDMX", "CDMX Passport");
    title.textContent = tr("Pasaporte", "Passport");
    subtitle.textContent = tr("Ciudad de México", "Mexico City");
    stampLabel.textContent = tr("Sellos", "Stamps");
    hint.textContent = tr(`Acércate a ${stampRadius} m para ganar un sello.`, `Get within ${stampRadius} m to earn a stamp.`);
    travelLabel.textContent = tr("Ir ahora", "Go now");
    gpsLabel.textContent = tr("Marcar ruta", "Set route");
    results.setAttribute("aria-label", tr("Lugares", "Places"));
    results.setAttribute("aria-description", tr("Usa las flechas para cambiar de lugar o acción. Inicio y Fin saltan al primer y último lugar.",
      "Use the arrow keys to change places or actions. Home and End jump to the first and last places."));
    dialog.setAttribute("aria-label", name);
    entry.replaceChildren(name + " ", shortcut);
    exit.setAttribute("aria-label", tr("Cerrar", "Close"));
    search.placeholder = tr("Lugar o colonia", "Place or area");
    search.setAttribute("aria-label", tr("Buscar lugar o colonia", "Search places and neighborhoods"));
    choices(district, [tr("Toda la ciudad", "All areas"), ...districts]);
    choices(status, [tr("Todos", "All places"), tr("Sin sello", "Unstamped"), tr("Con sello", "Stamped")]);
    district.setAttribute("aria-label", tr("Zona", "Area"));
    status.setAttribute("aria-label", tr("Filtrar por sello", "Filter by stamp"));
  }
  // Only the current pair of actions participates in Tab order. Read the
  // actual row positions on a key press so rotation, zoom and odd districts
  // work without a second copy of the CSS breakpoints.
  const rows: { id: string; item: HTMLElement; card: HTMLButtonElement; gps: HTMLButtonElement }[] = [];
  let active = 0;
  results.addEventListener("focusin", event => {
    const index = Number((event.target as HTMLElement).parentElement?.dataset.index);
    if (!rows[index] || active === index) return;
    rows[active].card.tabIndex = rows[active].gps.tabIndex = -1;
    active = index;
    rows[active].card.tabIndex = rows[active].gps.tabIndex = 0;
  });
  function move(e: KeyboardEvent) {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const row = rows[active];
    if (!row || (e.target !== row.card && e.target !== row.gps)) return;
    let dest = row, gps = e.target === row.gps;
    const step = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1;
    const adjacent = rows[(active + step + rows.length) % rows.length];
    switch (e.key) {
      case "Home": dest = rows[0]; break;
      case "End": dest = rows[rows.length - 1]; break;
      case "ArrowUp":
      case "ArrowDown": {
        const beyond = rows[(active + 2 * step + rows.length * 2) % rows.length];
        const skip = row.item.offsetTop === adjacent.item.offsetTop ||
          (row.item.offsetLeft !== adjacent.item.offsetLeft && adjacent.item.offsetTop === beyond.item.offsetTop);
        dest = skip && beyond !== row ? beyond : adjacent;
        break;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        const right = step > 0;
        if (gps !== right) gps = right;
        else if (row.item.offsetTop === adjacent.item.offsetTop && (adjacent.item.offsetLeft - row.item.offsetLeft) * step > 0) {
          dest = adjacent;
          gps = !right;
        }
        break;
      }
      default: return;
    }
    e.preventDefault();
    (gps ? dest.gps : dest.card).focus();
  }
  function releasePages() {
    if (dialog.open) return;
    rows.length = 0;
    results.replaceChildren();
  }
  function render() {
    const previous = rows[active], focus = doc.activeElement;
    const restore = previous && (focus === previous.card || focus === previous.gps);
    rows.length = 0;
    active = 0;
    const stats = api.getStats();
    tally.textContent = stats.discovered + " / " + stats.total;
    fill.style.width = (stats.total ? 100 * stats.discovered / stats.total : 0) + "%";
    surprise.disabled = !stats.remaining;
    hint.hidden = !stats.remaining;
    surprise.textContent = stats.total && !stats.remaining ? tr("¡Completo!", "Complete!") : tr("Viaje sorpresa", "Surprise trip");
    surprise.title = stats.remaining ? tr("Ir ahora a un lugar que te falta", "Go now to a place you haven’t visited") : "";
    const words = fold(search.value).split(" ");
    const groups = new Map<District, Site[]>();
    let count = 0;
    for (const site of sites.values()) {
      if (district.selectedIndex && district.value !== site.group) continue;
      if (status.selectedIndex && stamps.has(site.id) !== (status.selectedIndex === 2)) continue;
      if (!words.every(word => site.search.includes(word))) continue;
      const group = groups.get(site.group) ?? [];
      group.push(site);
      count++;
      groups.set(site.group, group);
    }
    foundCount.textContent = count + (count === 1 ? tr(" lugar", " place") : tr(" lugares", " places"));
    const list = doc.createDocumentFragment();
    const from = api.game?.focus;
    for (const row of stats.districts) {
      const matches = groups.get(row.district);
      if (!matches) continue;
      const section = el("section"), heading = el("h3", "", row.district);
      section.dataset.area = row.district;
      heading.append(el("small", "", row.discovered + " / " + row.total));
      const grid = el("div", "pp-grid");
      for (const site of matches.sort((a, b) => a.name.localeCompare(b.name, "es"))) {
        const found = stamps.has(site.id), card = button("pp-site", () => api.visit(site));
        const seal = el("span", "pp-seal");
        const name = fold(site.name), mark = plate(name);
        seal.setAttribute("data-plate", mark);
        if (impressions.has(name)) seal.innerHTML = atlasSign(mark);
        seal.setAttribute("aria-hidden", "true");
        seal.title = found ? tr("Con sello", "Stamped") : tr("Sin sello", "Unstamped");
        card.classList.toggle("pp-found", found);
        const caption = el("span", "pp-caption");
        caption.append(el("b", "", site.name));
        const details: string[] = [];
        if (from) {
          const d = Math.hypot(site.x - from.x, site.z - from.z);
          if (Number.isFinite(d)) details.push(d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km");
        }
        if (site.district && site.district !== row.district) details.push(site.district);
        if (details.length) caption.append(el("small", "", details.join(" · ")));
        card.title = travelLabel.textContent + " · " + site.name;
        card.setAttribute("aria-label", [card.title, seal.title, ...details].join(" · "));
        const visit = el("span", "pp-visit");
        visit.innerHTML = travelSign;
        card.append(seal, caption, visit);
        const item = el("div", "pp-card"), gps = button("gps-route", () => api.route(site));
        gps.innerHTML = turnSign;
        gps.title = gpsLabel.textContent + " · " + site.name;
        gps.setAttribute("aria-label", gps.title);
        item.dataset.index = String(rows.length);
        if (restore && previous.id === site.id) active = rows.length;
        card.tabIndex = gps.tabIndex = -1;
        rows.push({ id: site.id, item, card, gps });
        item.append(card, gps);
        grid.append(item);
      }
      section.append(heading, grid);
      list.append(section);
    }
    if (!groups.size) list.append(el("p", "pp-empty", sites.size
      ? tr("Sin resultados. Prueba otra zona o cambia los filtros.", "No matches. Try another area or change the filters.")
      : tr("Aún no hay lugares en el pasaporte.", "No places in your passport yet.")));
    const row = rows[active];
    if (row) row.card.tabIndex = row.gps.tabIndex = 0;
    results.replaceChildren(list);
    if (!restore) results.scrollTop = 0;
    else if (!row) search.focus();
    else (focus === previous.gps ? row.gps : row.card).focus();
  }
  search.oninput = district.onchange = status.onchange = render;
  dialog.oncancel = e => { e.preventDefault(); api.close(); };
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) api.close();
  };
  localize();
  // Pause stops the game loop. The UI still writes document.lang on a language change.
  const observer = new doc.defaultView!.MutationObserver(() => api.setLanguage(doc.documentElement.lang === "en" ? "en" : "es"));
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return {
    render, localize, move,
    blocked: () => root.matches('[data-mode="title"], .shooting') ||
      !!root.querySelector(".sheet:not([hidden]):not(:has(.pause)), dialog[open], .cdmx-tour:not([hidden])"),
    show() {
      api.gps.refresh();
      search.value = "";
      district.selectedIndex = status.selectedIndex = 0;
      render();
      if (dialog.showModal) dialog.showModal();
      else dialog.open = true;
      exit.focus({ preventScroll: true });
    },
    hide() {
      if (dialog.close) dialog.close();
      else dialog.open = false;
      // Release the 500 buttons and their handlers after the cover fades.
      // A quick reopen cancels the animation and keeps the new pages intact.
      const fade = dialog.getAnimations?.()[0];
      if (fade) fade.finished.then(releasePages, releasePages);
      else releasePages();
    },
    dispose() {
      observer.disconnect();
      releasePages();
      entry.remove();
      dialog.remove();
    },
  };
}
