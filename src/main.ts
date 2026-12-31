// Boot, main loop and the title camera. Every system lives in its own module and
// only talks to the others through `Game`.
import { ACESFilmicToneMapping, DirectionalLight, HemisphereLight, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from "three";
import { LANDMARK_ENTRANCES, OPENING, params, pickQuality, PLACES } from "./core/config";
import { frameSeconds } from "./core/frame";
import { afterStreetFrame } from "./core/orizaba";
import { detailedStreets, env } from "./core/env";
import { loadGraph, streetAt } from "./core/graph";
import { asset } from "./core/asset";
import { withRetry } from "./core/retry";
import type { Game, GameEvent, Place, System } from "./core/types";
import { Chunks } from "./world/chunks";
import { World } from "./world/collide";
import { createLandmarks, type Hero, type PropSet } from "./world/landmarks";
import { createBuildings } from "./world/buildings";
import { createGround } from "./world/ground";
import { blossomAt } from "./world/ground-map";
import { createFlora } from "./world/flora";
import { romaCanopy } from "./world/roma-canopy";
import { createFurniture } from "./world/furniture";
import { createOrizabaBirds } from "./world/orizaba-birds";
import { createAtmosphere } from "./sky/atmosphere";
import { createPost } from "./sky/post";
import { bindNavigation, createNavigator } from "./core/navigation";
import { backToStreet } from "./world/recovery";
import { createPlayer, createVehicleCameraTransition } from "./life/player";
import { shareBootPeople } from "./life/people";
import { createPedestrians } from "./life/pedestrians";
import { createFleet } from "./drive/fleet";
import { createDriving, drive } from "./drive/driving";
import { createCockpit } from "./drive/cockpit";
import { createPatrol } from "./drive/patrol";
import { createTraffic } from "./drive/traffic";
import { hudMessages } from "./ui/notices";
import { prefs, TIMES } from "./ui/state";
import { createUi } from "./ui/ui";
import { createSound } from "./ui/sound";
import { loadV2Packs, playableArea } from "./v2/loadV2Packs";
import { registerExtraDrivableVehicles } from "./v2/vehicles/extra_drivable_vehicles";
import { registerNostalgiaDrivableVehicles } from "./v2/vehicles/cdmx_nostalgia_vehicles";
import { scatterStreetLife } from "./v2/props/street_life";
import { createStreetCulture } from "./v2/props/cdmx_street_culture";
import { createLivingDetails } from "./v2/props/cdmx_living_details";
import { createExtraVehicles } from "./v2/props/extra_vehicles";
import { createCdmxSignage } from "./v2/props/cdmx_signage";
import { createCorridor } from "./turno/corridor";
import { createGuidedTour, tourArrivals } from "./v2/gameplay/cdmx_guided_tour";
import { createLandmarkPassport } from "./v2/gameplay/cdmx_landmark_passport";
import { createCdmxPhotoMode } from "./v2/gameplay/cdmx_photo_mode";
import { createCdmxWeather } from "./v2/gameplay/cdmx_weather";
import { createNeighborhoodHud } from "./v2/gameplay/cdmx_neighborhood_hud";
import { createMinimapRadar } from "./v2/gameplay/cdmx_minimap_radar";
import { stories } from "./v2/missions/stories";
import { detour } from "./v2/missions/rides";
import { createMissions } from "./v2/missions";
import { createMosaic, MOSAIC_START } from "./v2/mosaic";
import { createPan, PAN_START } from "./v2/pan";
import { BICI, BICI_START, createBici } from "./v2/bici";
import { createVisits } from "./v2/visits/host";
import { createFierro } from "./v2/fierro";
import { frameDeparture } from "./turno/camera";
import { arrival, readPhoto } from "./turno/save";
import { windowPrint } from "./turno/portfolio/book";
import { courierStandAt, DROP_OFF, FOTO_ROMA, LUZ_STAND, MOTO_START } from "./turno/route";
import { createShift } from "./turno/chapter";
import { installAtajo } from "./atajo";
import { createContactGps } from "./turno/contact-gps";
import { installPortfolio } from "./turno/portfolio/bridge";
import { createRoamActivities, EXPRESS_ROUTES, MIRADORES } from "./v2/gameplay/roam_activities";

const only = params.get("only")?.split(","), qa = params.has("qa");
const quality = pickQuality();
const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
let software = false;
function graphics() {
  try {
    const r = new WebGLRenderer({ canvas, antialias: !quality.post, powerPreference: "high-performance", preserveDrawingBuffer: qa });
    const gl = r.getContext(), debug = gl.getExtension("WEBGL_debug_renderer_info");
    if (!qa && params.get("q") !== "low" && debug &&
        /swiftshader|llvmpipe|software rasterizer|basic render driver|\bwarp\b/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))) {
      software = true;
      r.dispose();
      return;
    }
    return r;
  } catch { return; }
}
const renderer = graphics();
if (!renderer) {
  const warning = document.createElement("p");
  warning.setAttribute("role","alert");
  warning.style.cssText = "position:relative;color:white;margin:20vh auto;padding:24px;max-width:30em;font:20px/1.5 system-ui";
  warning.textContent = navigator.language.startsWith("en")
    ? "CDMX Roam needs WebGL 2 and hardware acceleration. Enable graphics acceleration in your browser settings and restart the browser."
    : "CDMX Roam necesita WebGL 2 y aceleración por hardware. Activa la aceleración gráfica en la configuración de tu navegador y reinícialo.";
  if (software) {
    const low = document.createElement("a"), url = new URL(location.href);
    url.searchParams.set("q", "low");
    low.href = url.href;
    low.textContent = navigator.language.startsWith("en") ? "Try low graphics" : "Probar calidad baja";
    low.style.cssText = "display:block;color:#97fbd0;margin-top:1em";
    warning.append(low);
  }
  canvas.replaceWith(warning);
} else startGame(renderer);

function startGame(renderer: WebGLRenderer) {
const bootWidth = Math.max(1, innerWidth), bootHeight = Math.max(1, innerHeight);
renderer.setPixelRatio(quality.pixelRatio); renderer.setSize(bootWidth, bootHeight); renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.info.autoReset = false;
const scene = new Scene(), camera = new PerspectiveCamera(62, bootWidth / bootHeight, 0.25, 90000);
const sun = new DirectionalLight(0xffffff, 3), sky = new HemisphereLight(0xbcd2ee, 0x6b6257, 1);
sun.castShadow = true; scene.add(sun, sun.target, sky);
// V3.2.1 kept checkpoints but no free-roam coordinates. Keep its arrival
// for existing saves, and restore subsequent walks from a separate key.
function startPoint() {
  try {
    const saved = localStorage.getItem("cdmx-walk-v1");
    if (saved) {
      const p = JSON.parse(saved);
      if ([p.x,p.z,p.heading].every(Number.isFinite)) return {x:p.x,z:p.z,heading:p.heading};
    }
  } catch { /* Missing or invalid storage. */ }
  try { if (localStorage.getItem("cdmx-stories-v1")) return PLACES[0]; } catch {}
  return OPENING;
}
const entry = arrival(params);
const fresh = entry === "new" || entry === "resume";
const start = startPoint(), coordinates = params.get("at")?.split(",").map(Number);
const at = coordinates && coordinates.length >= 2 && coordinates.every(Number.isFinite) ? coordinates : undefined;
const listeners = new Map<GameEvent, ((d: any) => void)[]>();
let travel: Chunks | undefined;
let travelPending = false;
const savedPref = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
// A stale preference or mistyped link must not break the title. Ignore
// unrecognised values without rewriting the player's stored settings.
const timePref = (value: string | null) => TIMES.find(t => t === value);
const time = timePref(params.get("time")) ?? timePref(savedPref("cdmx-time"));
const lang = savedPref("cdmx-lang");
const g: Game = {
  renderer, scene, camera, quality, sun, sky,
  time: time ?? (fresh ? "dia" : "atardecer"),
  morning: fresh && !time,
  lang: lang === "es" || lang === "en" ? lang : navigator.language.startsWith("en") ? "en" : "es",
  mode: "title", paused: false, photo: false, graph: undefined!, collider: undefined!,
  chunks: { list: new Map(), onAdd: [], onRemove: [] },
  input: { x: 0, y: 0, gas: 0, brake: 0, handbrake: false, run: false, jump: false, lookX: 0, lookY: 0, zoom: 0 },
  focus: new Vector3(at?.[0] ?? start.x, 0, at?.[1] ?? start.z), heading: at?.[2] ?? start.heading, speed: 0, firstPerson: false, action: null, vehicle: null, place: { colonia: "", street: "" },
  emit(e, d) {
    if (g.lock?.(e, d)) return;
    const dispatch = (value: unknown) => { for (const f of listeners.get(e) ?? []) f(value); };
    if (e === "teleport" && travel) {
      // Chunks only delivers the latest request. The map's fade can clear
      // before a slow destination is ready, or begin before loading starts.
      const assignment = (d as Place)?.id?.startsWith("story-foto-") ? g.lock : undefined;
      travelPending = true;
      travel.travel(d as Place, p => {
        travelPending = false;
        // Leave assignment can run while the street tiles are downloading.
        // A cancelled transfer must not teleport the player or clear their GPS.
        if (assignment && (g.lock !== assignment || assignment("teleport",p))) return;
        dispatch(p);
      });
    } else dispatch(d);
  },
  on(e, f) { (listeners.get(e) ?? listeners.set(e, []).get(e)!).push(f); },
};

async function boot() {
  const installExtra = registerExtraDrivableVehicles();
  const installNostalgia = registerNostalgiaDrivableVehicles();
  let shift: ReturnType<typeof createShift> | undefined, portfolio: ReturnType<typeof installPortfolio> | undefined;
  let atajo: ReturnType<typeof installAtajo> | undefined;
  let contextLost = false, contextOverlay: HTMLElement | undefined, restoreTimer: ReturnType<typeof setTimeout> | undefined;
  // Bind before both the title and the chapter shortcuts. E must never
  // accept a delivery or sell a photo behind a graphics recovery screen.
  function recoveryKey(event: KeyboardEvent) {
    if (!contextLost) return;
    event.stopImmediatePropagation();
    if (event.code==="Tab") {
      event.preventDefault();
      contextOverlay?.querySelector("button")?.focus({preventScroll:true});
    } else if (event.target instanceof Node && !contextOverlay?.contains(event.target) &&
        (event.code==="Space" || event.code==="Enter")) event.preventDefault();
  }
  window.addEventListener("keydown", recoveryKey, true);
  const ui = createUi(g, { play, arrival: entry }), systems: System[] = [];
  let stopLinkProgress: (() => void) | undefined;
  function stopTrackingLinks() {
    stopLinkProgress?.();
    stopLinkProgress = undefined;
  }
  // A lost context can leave compileAsync pending forever. During boot the
  // world is incomplete, so offer a restart before awaiting any GPU work.
  function lostDuringBoot(event: Event) {
    event.preventDefault();
    contextLost = true;
    stopTrackingLinks();
    showContextOverlay(true);
  }
  canvas.addEventListener("webglcontextlost", lostDuringBoot);
  // Systems account for 100 units. Leave room for the actual GPU work and
  // first rendered frame, which dominate a cold start on many devices.
  const total = 220; let done = 0;
  const step = (n: number, label: "mapa" | "calles" | "fachadas" | "monumentos" | "vida" | "luz") => { done = Math.min(total, done + n); ui.progress(done / total, label); };
  const add = async (name: string, weight: number, label: Parameters<typeof step>[1], make: () => Promise<System> | System) => {
    if (contextLost) return;
    if (!only || only.includes(name)) try { systems.push(await make()); } catch (e) { console.error("system " + name, e); }
    step(weight, label);
  };
  const fetchJson = async <T>(file: string): Promise<T> => {
    const r = await fetch(asset(file));
    if (!r.ok) throw new Error(`${r.status} ${file}`);
    return r.json() as Promise<T>;
  };
  const bootLoad = async <T>(fn: () => Promise<T>): Promise<T> => {
    for (;;) {
      try {
        return await withRetry(fn, { onRetry: (attempt, total) => ui.retrying(attempt, total) });
      } catch (e) {
        console.warn("boot load failed", e);
        await new Promise<void>((resolve) => ui.fail(resolve));
      }
    }
  };
  const world = new World(); g.collider = world;
  let graph!: Awaited<ReturnType<typeof loadGraph>>, index!: NonNullable<Game["worldIndex"]>, marks!: { heroes: Hero[]; props: PropSet[] };
  await bootLoad(async () => {
    await Promise.all([
      graph ? Promise.resolve(graph) : loadGraph().then((v) => { graph = v; }),
      index ? Promise.resolve(index) : fetchJson<NonNullable<Game["worldIndex"]>>("world/world.json").then((v) => { index = v; }),
      marks ? Promise.resolve(marks) : fetchJson<{ heroes: Hero[]; props: PropSet[] }>("landmarks/landmarks.json").then((v) => { marks = v; }),
    ]);
  });
  const inside = playableArea(index);
  const heroes = marks.heroes.filter(h => inside(h.x, h.z));
  g.worldIndex = index;
  // Furniture filters playable locations. Keep the original catalogue for walkers.
  const props = marks.props.map(p => ({ ...p, places: p.places.filter(([x, z]) => inside(x, z)) }));
  g.graph = graph;
  if (contextLost) return;
  await bootLoad(() => world.load(heroes));
  g.chunks.onAdd.push(romaCanopy);
  const packs = await bootLoad(() => loadV2Packs(g, heroes, inside));
  if (contextLost) return;
  const { context, sites } = packs;
  ui.city.heroes = sites;
  step(8, "mapa");
  g.chunks.onAdd.push((c) => world.add(c)); g.chunks.onRemove.push((c) => world.remove(c));
  const chunks = travel = new Chunks(g, index);
  await add("atmosphere", 6, "luz", () => createAtmosphere(g));
  await add("buildings", 14, "fachadas", () => createBuildings(g));
  await add("ground", 8, "calles", () => createGround(g));
  await add("landmarks", 12, "monumentos", () => createLandmarks(g, heroes, packs));
  if (contextLost) return;
  let part = 0;
  await bootLoad(async () => {
    // At Orizaba four tiles cover 300 m in every direction. Stream the
    // outer ring after ready, just as on an ordinary arrival.
    const radius = quality.mobile ? (!at && start === OPENING ? 300 : 420) : 760;
    await chunks.surround(radius, (f) => { step((f - part) * 24, "calles"); part = f; });
    if (!g.chunks.list.size) throw new Error("No initial chunks loaded");
  });
  await add("flora", 7, "calles", () => createFlora(g));
  shareBootPeople(true);
  await add("furniture", 5, "calles", () => createFurniture(g, props, [
    ...sites.map(s => s.approach_point ?? s), ...LANDMARK_ENTRANCES.values(), ...PLACES, ...tourArrivals, PAN_START, BICI_START, MOSAIC_START,
    MOTO_START, DROP_OFF, LUZ_STAND, courierStandAt(DROP_OFF), ...MIRADORES, ...EXPRESS_ROUTES.flatMap(r => [r.from, r.to]),
    ...stories.flatMap(s => [s.start, ...s.stops]), detour,
  ], entry === "new" && start === OPENING && !at));
  const messages = hudMessages(document.getElementById("ui")!);
  let streetBusy = () => true;
  const glide = createVehicleCameraTransition(g);
  const cockpit = createCockpit(g, drive);
  g.on("photo", glide.cancel);
  let tourRef: ReturnType<typeof createGuidedTour> | undefined;
  await add("player", 6, "vida", () => createPlayer(g, bootLoad));
  if (contextLost) return;
  const fleet = await createFleet(g).catch((e) => { console.error("fleet", e); return undefined; });
  if (fleet) {
    installExtra(fleet, scene);
    installNostalgia(fleet, scene);
    await add("driving", 3, "vida", () => createDriving(g, fleet, {
      cockpit, blossomAt, glide: false, isTouring: () => tourRef?.isActive() ?? false,
      blockedExit: () => messages.enqueue("blockedExit", () => g.lang === "es"
        ? "No hay espacio para bajar. Muévete un poco."
        : "No room to get out. Move a little.", 2.3),
    }));
    await add("traffic", 3, "vida", () => createTraffic(g, fleet, () => streetBusy()));
  }
  await add("pedestrians", 4, "vida", () => createPedestrians(g, fleet, marks));
  shareBootPeople(false);
  await add("streetLife", 0, "vida", () => scatterStreetLife(context));
  await add("streetCulture", 0, "vida", () => createStreetCulture(context));
  await add("livingDetails", 0, "vida", () => createLivingDetails(context));
  await add("extraVehicles", 0, "vida", () => {
    const vehicles = createExtraVehicles(context);
    // Warm the shared Turibús material with the follow-camera shader key.
    // Its fade stays off on the title. Fixed cameras never use it.
    if (!params.has("cam")) glide.prepareOpaqueSightline(vehicles.group);
    return vehicles;
  });
  await add("signage", 0, "vida", () => createCdmxSignage(context));
  let corridor: ReturnType<typeof createCorridor> | undefined;
  await add("corridor", 0, "vida", () => corridor = createCorridor(g,
    params.has("cam") ? undefined : glide.prepareOpaqueSightline, () => streetBusy()));
  await add("orizabaBirds", 0, "vida", () =>
    createOrizabaBirds(g, () => streetBusy(), (x,z) => g.playFlutter?.(x,z)));
  if (contextLost) return;

  // Capture modal shortcuts in priority order, before the gameplay shortcuts.
  g.on("mode", () => messages.dismiss("blockedExit"));
  const nav = createNavigator(graph, {
    isDriving: () => g.mode === "drive",
    entrance: ({ id, x, z }) => id === "story-turno" || id?.startsWith("story-foto-taxi-") ? { x, z, radius: 6 } :
      id?.startsWith("story-foto-") ? { x, z, radius: 13 } :
      id === FOTO_ROMA.id ? { x:FOTO_ROMA.x, z:FOTO_ROMA.z, radius:2.55 } : id ? LANDMARK_ENTRANCES.get(id) : undefined,
    onArrival(destination) {
      if (destination.id === FOTO_ROMA.id) {
        const es = g.lang === "es";
        const note = windowPrint() ? es ? "Mi exposición" : "My exhibition" :
          readPhoto() ? es ? "Mi foto en la vitrina" : "My photo’s in the window" :
          es ? "Orizaba y Zacatecas" : "Orizaba & Zacatecas";
        messages.reward("Foto Roma · " + note);
        return;
      }
      // A story has its own, closer stop and completion prompt.
      if (!destination.id?.startsWith("story-")) messages.reward((g.lang === "es" ? "Llegaste a " : "Arrived at ") + destination.name);
    },
  });
  nav.update(g.focus.x, g.focus.z, g.heading, 0);
  const unbindNavigation = bindNavigation(nav);
  const fade = document.querySelector("#ui > .fade");
  const traveling = () => travelPending || !!fade?.classList.contains("on");
  // Install before the passport and photo mode capture gameplay shortcuts.
  const working = () => !!shift?.active() || !!portfolio?.active() || !!atajo?.active();
  const cityBusy = (): boolean => traveling() || tour.isActive() || missions.busy() || fierro.active() || !!activities.taxi || working();
  const localActive = (): boolean => pan.active() || bici.active() || mosaic.active() || working();
  const shiftKey = (e: KeyboardEvent) => {
    atajo?.key(e);
    if (e.defaultPrevented) return;
    if (portfolio?.active()) portfolio.key(e);
    else shift?.key(e);
  };
  window.addEventListener("keydown", shiftKey, true);
  const pan = createPan(g, {
    busy: () => cityBusy() || bici.active() || mosaic.active(),
    prepare: (place, ready, fail) => chunks.travel(place, ready, fail), closeModal: ui.closeModal,
  });
  ui.city.activities.push({
    area: "Colima", character: "Roma Norte", startInfo: pan.startInfo,
    invitation: { es: "Reparte cinco pedidos a pie en cuatro minutos.", en: "Deliver five orders on foot in four minutes." },
    canStart: pan.canStart, start: pan.start,
  });
  const bici = createBici(g, {
    busy: () => !fleet || cityBusy() || pan.active() || mosaic.active(), closeModal: ui.closeModal,
    prepare: (place, ready, fail) => chunks.travel(place, ready, fail), menu: !!fleet,
  });
  if (fleet) ui.city.activities.push({
    area: BICI.area, character: BICI.character, startInfo: BICI_START,
    invitation: BICI.invitation, canStart: bici.canStart, start: bici.start,
  });
  const mosaic = createMosaic(g, {
    busy: () => cityBusy() || pan.active() || bici.active(),
    prepare: (place, ready, fail) => chunks.travel(place, ready, fail), closeModal: ui.closeModal,
  });
  ui.city.activities.push({
    area: "Coyoacán", character: "Inés", startInfo: mosaic.startInfo,
    invitation: { es: "Arma tres azulejos en un paseo entre dos jardines.", en: "Piece together three tiles on a walk through two gardens." },
    canStart: mosaic.canStart, start: mosaic.start,
  });
  const passport = createLandmarkPassport({ game: g, landmarks: sites, navigator: nav });
  const tour = tourRef = createGuidedTour({ game: g });
  const photo = createCdmxPhotoMode(context);
  const weather = createCdmxWeather(context);
  const activities = createRoamActivities(scene, context.THREE,
    () => traveling() || tour.isActive() || missions.busy() || fierro.active() || localActive());
  const neighborhood = createNeighborhoodHud({ game: g, chunks });
  const radar = createMinimapRadar({
    graph, navigator: nav, isShift: working, challenge: () => atajo?.radar(),
    onRouteStatus(status) {
      if (!status) return messages.dismiss("gps");
      messages.enqueue("gps", () => status === "pending"
        ? (g.lang === "es" ? "Calculando…" : "Calculating…")
        : (g.lang === "es" ? "Sin ruta" : "No route"));
    },
  });
  radar.registerLandmarks(sites);
  g.on("lang", passport.setLanguage);
  const sound = createSound(g, weather), post = createPost(g);
  // Compile the follow view once, including mobile cars and nearby trees.
  // A late material change here would recompile them on the first walk.
  if (!params.has("cam")) glide.prepareOpaqueSightline(scene);
  // isContextLost() changes synchronously. The webglcontextlost event can
  // arrive after a warm-cache compile has already resolved. In that gap
  // keep the boot listener in charge and don't enable Play.
  const graphicsInterrupted = () => contextLost || renderer.getContext().isContextLost();
  async function primeTitleEffects() {
    post.primeEffects();
    stopLinkProgress = post.trackLinking(f => step(160 + f * 36 - done, "luz"));
  }
  try {
    await packs.prepare(post.warm);
    if (graphicsInterrupted()) return;
    step(6, "luz");
    await post.queueTitle(f => step(106 + 54*f - done, "luz"), graphicsInterrupted);
    if (graphicsInterrupted()) return;
    // Observe both failures even if a driver throws while the city links.
    await Promise.all([post.warm(), primeTitleEffects()]);
  } catch (error) {
    if (!contextLost && !renderer.getContext().isContextLost()) console.error("Graphics startup failed", error);
    contextLost = true;
    showContextOverlay(true);
    return;
  } finally {
    stopTrackingLinks();
  }
  if (graphicsInterrupted()) return;
  step(196 - done, "vida");

  g.on("teleport", () => {
    nav.clearRoute();
    nav.update(g.focus.x, g.focus.z, g.heading, 0);
    chunks.evict(true);
    void chunks.surround(300);
  });
  const fierro = createFierro(g, {
    fleet, busy: () => traveling() || tour.isActive() || missions.busy() || localActive() || !!activities.taxi,
    stopTour: () => { if (tour.isActive()) tour.stop(); },
    showRadar: () => radar.setVisible(true), clearRoute: () => nav.clearRoute(), closeModal: ui.closeModal,
    atlasPins: (draw) => { ui.city.pins = draw; },
  });
  const missions = createMissions(g, nav,
    () => traveling() || tour.isActive() || fierro.active() || localActive() || !!activities.taxi, ui.city.activities, false,
    () => portfolio?.open("nico"),() => portfolio?.open("cafe"));
  portfolio = installPortfolio(g, nav, {
    actions: ui.actions, fleet, completed: missions.completed, notify: s => messages.reward(s),
    onShift: () => !!shift?.active(),
    busy: () => cityBusy() || localActive() || g.photo || passport.isOpen(),
    clear: ui.clearInput, cancelGlide: glide.cancel,
    prepareProp: params.has("cam") ? undefined : glide.prepareOpaqueSightline,
  });
  if (fleet?.kinds.moto && g.mountMoto) shift = createShift(g, nav, {
    prepare: (place, ready, fail) => chunks.travel(place, ready, fail),
    busy: () => cityBusy() || pan.active() || bici.active() || mosaic.active() || g.photo,
    clear: ui.clearInput, closeModal: ui.closeModal, cancelGlide: glide.cancel,
    prepareProp: params.has("cam") ? undefined : glide.prepareOpaqueSightline,
    completed: missions.completed,
    onFreeRoam: () => atajo?.freeRoam(),
    portfolio: entry => portfolio?.open(entry),
    notify: s => messages.reward(s),
  });
  if (fleet?.kinds.deportivo && fleet.kinds.vocho && g.mountDeportivo) atajo = installAtajo(g, fleet, nav, {
    busy: () => cityBusy() || localActive() || g.photo || passport.isOpen(),
    actions: ui.actions, clear: ui.clearInput, closeModal: ui.closeModal, cancelGlide: glide.cancel,
    prepareProp: params.has("cam") ? undefined : glide.prepareOpaqueSightline,
    prepare: (place, ready, fail) => chunks.travel(place, ready, fail),
    dismissLuz: () => shift?.dismissLuz(), notify: text => messages.reward(text),
    // Only the explicit GPS pin restores guidance. Keep driving (Q) and
    // rematches respect F2 and N, including a map hidden before the race.
    enableGuidance() { prefs.quietRoam = false; radar.setVisible(true); },
  });
  const contactGps = createContactGps(g, nav, () => cityBusy() || localActive());
  // Check again at activation. A timed run can take the lock while a
  // prompt is still visible. Use normal travel so its lock also applies.
  streetBusy = () => !!prefs.modal || g.paused || !!g.photo || cityBusy() || localActive() || passport.isOpen();
  if (fleet) fleet.patrol = createPatrol(g, fleet, () => cityBusy() || localActive());
  g.canRecover = () => !traveling() && !tour.isActive() && !fierro.active() && !localActive() && !activities.taxi && !g.photo && g.mode !== "title";
  g.recover = () => {
    if (!g.canRecover?.()) return;
    const destination = backToStreet(g);
    ui.closeModal();
    g.emit("teleport", { ...destination, id:"street", es:"De vuelta en la calle", en:"Back on the street", sub:"" });
  };
  ui.city.missionBusy = () => cityBusy() || localActive();
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return; // A restored page still owns its worker and panels.
    if (!at && !qa && g.mode === "walk" && !cityBusy() && !localActive() && !g.photo &&
        chunks.limits.contains(g.focus.x,g.focus.z,12,true) && g.focus.y>=.1 && g.focus.y<.32) {
      const {x,z}=g.focus;
      try { localStorage.setItem("cdmx-walk-v1", JSON.stringify({x,z,heading:g.heading})); } catch {}
    }
    renderer.setAnimationLoop(null);
    clearTimeout(resizeTimer);
    clearContextOverlay();
    window.removeEventListener("keydown", shiftKey, true);
    window.removeEventListener("keydown", recoveryKey, true);
    atajo?.dispose();
    portfolio?.dispose();
    shift?.dispose();
    contactGps.dispose();
    cockpit.dispose();
    fleet?.rearView?.dispose();
    corridor?.dispose();
    visits.dispose();
    mosaic.dispose();
    bici.dispose();
    pan.dispose();
    missions.dispose();
    unbindNavigation();
    nav.dispose();
    radar.dispose();
    passport.dispose();
    tour.dispose();
  });
  // While paused the city, camera, shadows and clock stand still. The
  // paper menus animate in CSS. Invalidate on real render-target changes
  // and leave a low-rate refresh for any outstanding texture uploads.
  let nextPauseFrame = 0;
  const redraw = () => { nextPauseFrame = 0; };
  g.on("quality",redraw);
  g.on("pause",redraw);
  g.on("time",redraw);
  g.on("teleport",redraw);
  let lastW = bootWidth, lastH = bootHeight, resizeTimer: ReturnType<typeof setTimeout> | undefined;
  function applyResize() {
    resizeTimer = undefined;
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    if (w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (renderer.getContext().isContextLost()) return;
    renderer.setSize(w, h);
    post.resize();
    redraw();
  }
  addEventListener("resize", () => {
    if (!quality.mobile) { applyResize(); return; }
    // Coalesce mobile address-bar show/hide height oscillations before resizing WebGL targets.
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyResize, 180);
  });
  // The phone may already have rotated while the road and shaders loaded.
  applyResize();

  // Handle WebGL context loss/restoration cleanly (important on mobile Safari/Chrome memory pressure).
  function clearContextOverlay() {
    clearTimeout(restoreTimer);
    restoreTimer = undefined;
    contextOverlay?.remove();
    contextOverlay = undefined;
  }
  function showContextOverlay(duringBoot = false) {
    if (contextOverlay) return;
    const en = g.lang === "en";
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "alert");
    overlay.style.cssText = "position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:24px;background:#071f1edb;color:#102f2c;font:530 16px/1.4 var(--type)";
    const card = document.createElement("div");
    overlay.style.pointerEvents = "auto";
    overlay.addEventListener("keydown", e => e.stopPropagation());
    card.style.cssText = "max-width:340px;padding:24px;border-radius:5px;background:#f7f0db;box-shadow:0 6px 28px #071d1b55";
    const heading = document.createElement("h2");
    heading.style.cssText = "margin:0 0 8px;font:800 22px/1.1 var(--type);letter-spacing:-.03em";
    heading.textContent = en ? "Graphics paused" : "Gráficos en pausa";
    const body = document.createElement("p");
    body.style.cssText = "margin:0 0 16px";
    body.textContent = en
      ? "Trying to bring the city back. Give it a moment."
      : "Estamos recuperando la ciudad. Danos un momento.";
    const reload = document.createElement("button");
    reload.type = "button";
    reload.style.cssText = "padding:12px 18px;min-height:46px;border-radius:3px;background:#ffc445;color:#092724;font:750 16px/1.2 var(--type)";
    reload.textContent = en ? "Reload city" : "Recargar ciudad";
    reload.onclick = () => location.reload();
    card.append(heading, body, reload);
    overlay.append(card);
    (document.getElementById("ui") ?? document.body).append(overlay);
    contextOverlay = overlay;
    if (duringBoot) {
      body.textContent = en
        ? "Graphics stopped while loading. Reload to try again."
        : "Se interrumpió la carga de los gráficos. Recarga para volver a intentarlo.";
      reload.focus({ preventScroll: true });
      return;
    }
    // Even a fully loaded title must keep its activation key on recovery.
    if (g.mode === "title") reload.focus({ preventScroll: true });
    restoreTimer = setTimeout(() => {
      if (!contextLost || !contextOverlay) return;
      body.textContent = en
        ? "Could not restore graphics automatically. Tap below to reload."
        : "No fue posible recuperar los gráficos automáticamente. Toca abajo para recargar.";
    }, 4500);
  }
  canvas.removeEventListener("webglcontextlost", lostDuringBoot);
  let contextVersion = 0;
  renderer.domElement.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    contextVersion++;
    contextLost = true;
    ui.clearInput();
    g.releasePointer?.();
    portfolio?.release();
    cockpit.dispose();
    fleet?.rearView?.dispose();
    post.drop();
    showContextOverlay();
  });
  renderer.domElement.addEventListener("webglcontextrestored", async () => {
    const version = contextVersion;
    const current = () => version === contextVersion && !renderer.getContext().isContextLost();
    try {
      for (const system of systems) {
        if (!current()) return;
        if (system.restore) await system.restore(current);
      }
    } catch (error) {
      if (current()) console.warn("Graphics could not be restored", error);
      return; // Keep the reload action available and don't run a blind ride.
    }
    if (!current()) return;
    contextLost = false;
    clearContextOverlay();
    // The renderer retains the current adaptive or Light mode pixel ratio.
    renderer.setSize(Math.max(1, innerWidth), Math.max(1, innerHeight));
    post.resize(true);
    redraw();
    last = performance.now();
  });

  const free = params.get("cam")?.split(",").map(Number), target = new Vector3();
  const cameraOverridden = () => tour.isActive() || g.firstPerson || g.photo || portfolio?.camera() || g.mode === "title" || !!free;
  // The visit renders in the paused city's context. Load its geometry only
  // after an explicit choice, without teleporting or changing navigation.
  const visits = createVisits(g, {
    busy: () => cameraOverridden() || cityBusy() || localActive() || passport.isOpen(),
    sites: [{
      id: "xochimilco", es: "Xochimilco · En trajinera", en: "Xochimilco · Aboard a trajinera",
      load: () => import("./v2/visits/xochimilco"),
    }, {
      id: "tlatelolco", es: "Tlatelolco · Plaza de las Tres Culturas", en: "Tlatelolco · Plaza of the Three Cultures",
      load: () => import("./v2/visits/tlatelolco"),
    }],
  });
  let last = performance.now(), clock = 0, named = 0, frames = 0, since = last, frozen = false; const failed = new Set<string>();
  // Give nearby blocks and shadow casters a moment to settle. The cover
  // is opaque and all of its transitions run in CSS, so there's no reason
  // to render a hidden skyline at full refresh while waiting for input.
  const warmCoverUntil = last + 1650;
  let nextCoverFrame = 0;
  const info = { calls: 0, triangles: 0, fps: 0, ms: 0 };
  function tick(now: number) {
    if (contextLost || renderer.getContext().isContextLost()) return;
    if (g.mode === "title" && !free && now > warmCoverUntil) {
      if (now < nextCoverFrame) return;
      nextCoverFrame = now + 125;
    }
    const dt = frameSeconds(now - last, g.mode !== "title" && !g.paused); last = now;
    if (cameraOverridden()) glide.cancel();
    let writtenBy: "walk" | "drive" | null = null;
    if (visits.render(dt)) { redraw(); return; }
    if (frozen) return;
    if (g.paused) {
      if (now >= nextPauseFrame) {
        nextPauseFrame = now + 500;
        renderer.info.reset(); post.render(dt);
      }
      return;
    }
    const t0 = performance.now();
    clock += dt; env.uTime.value = clock;
    shift?.beforeInput(dt);
    const touring = tour.isActive();
    if (touring) { tour.update(dt, camera); fleet?.quads.begin(); }
    else photo.update(dt);
    chunks.update();
    if ((named -= dt) < 0) {
      named = 0.4;
      g.place.colonia = chunks.colonia(g.focus.x, g.focus.z);
      g.place.street = streetAt(graph, g.focus.x, g.focus.z, g.place.street, g.mode === "drive" ? g.heading : undefined);
    }
    for (const s of systems) {
      if ((touring || g.photo) && (s.name === "player" || s.name === "driving")) continue;
      if (g.photo && s.name === "traffic") continue;
      try {
        const before = g.mode;
        s.update(dt, g);
        // A deferred exit can switch modes after the walker has already run.
        if (dt > 0 && before === g.mode && ((s.name === "player" && before === "walk") ||
            (s.name === "driving" && before === "drive"))) writtenBy = before;
      } catch (e) { if (!failed.has(s.name)) { failed.add(s.name); console.error("update " + s.name, e); } }
    }
    if (g.photo && fleet) {
      // Traffic is paused but the free camera may cross a detail band.
      fleet.quads.begin();
      fleet.commit(0);
      fleet.quads.end();
    }
    if (touring || cameraOverridden()) glide.cancel();
    else if (writtenBy === g.mode) glide.update(dt, g);
    if (!touring) {
      ui.update(dt, !!shift?.active(), prefs.quietRoam && !streetBusy());
      activities.update(dt, g);
      neighborhood.update(dt, g);
      if (!g.paused && !g.photo && g.mode !== "title") nav.update(g.focus.x, g.focus.z, g.heading, dt);
      passport.update(dt, g);
      radar.update(dt, g);
    }
    missions.update(dt);
    fierro.update(dt);
    pan.update(dt);
    bici.update(dt);
    mosaic.update(dt);
    shift?.update(dt);
    portfolio?.update(dt);
    atajo?.update(dt);
    contactGps.update();
    weather.update(dt);
    sound.update(dt);
    if (g.mode === "title" && params.get("turno") === "1" && entry === "new" && shift && !at) {
      frameDeparture(g,target,MOTO_START,MOTO_START.heading,0,0,true);
    } else if (g.mode === "title") {
      // Keep the title camera over the area we actually loaded. A returning
      // walk can be several kilometres from the Reforma skyline.
      const a = clock * 0.03, sway = Math.sin(a) * 26;
      if (Math.hypot(g.focus.x, g.focus.z) > 500) {
        camera.position.set(g.focus.x + 86 + sway, 108, g.focus.z + 125);
        target.set(g.focus.x - 125, 29, g.focus.z - 150);
      } else {
        camera.position.set(500 + sway * .4, 186 + Math.sin(a * .7) * 5, -264 + sway);
        target.set(-450, 132, 215);
      }
      camera.lookAt(target);
      if (camera.fov !== 46) { camera.fov = 46; camera.updateProjectionMatrix(); }
    }
    if (free) { camera.position.set(free[0], free[1], free[2]); camera.lookAt(free[3], free[4], free[5]); if (free[6]) { camera.fov = free[6]; camera.updateProjectionMatrix(); } }
    renderer.info.reset();
    cockpit.paint(dt, touring || !!free);
    fleet?.rearView?.update(dt);
    post.render(dt);
    shift?.afterRender();
    portfolio?.afterRender();
    if (detailedStreets && g.mode !== "title") afterStreetFrame(renderer, quality.mobile);
    info.calls = renderer.info.render.calls; info.triangles = renderer.info.render.triangles; info.ms = performance.now() - t0;
    frames++; if (now - since > 1000) { info.fps = Math.round(frames * 10000 / (now - since)) / 10; frames = 0; since = now; }
  }
  function play(chapter = false) {
    if (g.mode !== "title") return;
    last = since = performance.now(); frames = 0;
    g.mode = "walk";
    g.emit("mode", { x: g.focus.x, z: g.focus.z, heading: g.heading });
    if (chapter && shift) shift.start(entry === "resume");
    else if (chapter) messages.reward(g.lang === "es"
      ? "No cargó la moto. Puedes explorar a pie y volver a intentar al recargar."
      : "The bike couldn’t load. Explore on foot or reload to try again.");
  }
  Object.assign(window, { __town: { g, info, play, chunks, ...(qa && { packs, tour, photo, weather, passport, radar, activities, nav, glide, fierro, pan, bici, mosaic, visits, shift, fleet }), freeze: (v = true) => { frozen = v; }, ready: false } });
  renderer.setAnimationLoop(tick);
  await new Promise((r) => setTimeout(r, 60));
  step(total, "vida"); ui.ready();
  if (qa) play();
  (window as any).__town.ready = true;
}
void boot();
}
