// Install after the HUD and driving system. The host supplies other activities' busy state.
// Viewpoints, drift timing and express taxi runs are opt-in in Pause.
import type { Quaternion, Scene } from "three";

type Three = typeof import("three");
type Point = { readonly x: number; readonly z: number };
type Stop = Point & { readonly name: string };

export interface RoamFrame {
  mode: "title" | "walk" | "drive";
  lang: "es" | "en";
  paused: boolean;
  photo: boolean;
  focus: Point;
  heading: number;
  speed: number; // m/s
  vehicle: string | null;
  input: { handbrake: boolean };
  place: { street: string; colonia: string };
  camera: { quaternion: Quaternion };
  on(event: "crash" | "teleport" | "lang", listener: () => void): void;
  on(event: "sound" | "pause", listener: (enabled: boolean) => void): void;
}

// Street-level viewpoints in metres east (+X) and south (+Z) of the Ángel.
// Use the Atlas approaches where available, keeping rings outside landmark walls.
export const MIRADORES = [
  { id: "angel", name: "Ángel", x: -54, z: 27 },
  { id: "bellasartes", name: "Bellas Artes", x: 2714, z: -872 },
  { id: "zocalo", name: "Zócalo", x: 3626, z: -560 },
  { id: "soumaya", name: "Soumaya", x: -3886, z: -1444 },
  { id: "unam", name: "Biblioteca Central UNAM", x: -2061, z: 10405 },
  { id: "wtc", name: "WTC", x: -500, z: 3598 },
  { id: "casa-azul", name: "Casa Azul Coyoacán", x: 555, z: 7987 },
  { id: "templo-mayor", name: "Templo Mayor", x: 3735, z: -862 },
  { id: "cibeles", name: "Cibeles", x: 152, z: 812 },
  { id: "antropologia", name: "Antropología", x: -1936, z: 215 },
  { id: "castillo", name: "Castillo de Chapultepec", x: -1295, z: 644 },
  { id: "revolucion", name: "Monumento a la Revolución", x: 1405, z: -919 },
] as const;
export type Mirador = typeof MIRADORES[number];

// Pickups and drop-offs lie on asphalt, including Avenida Juárez south of Bellas Artes.
export const EXPRESS_ROUTES = [
  { id: "angel-bellas", from: { name: "Ángel", x: -51, z: 32 }, to: { name: "Bellas Artes", x: 2705, z: -819 } },
  { id: "reforma-coyoacan", from: { name: "Reforma", x: -365, z: 190 }, to: { name: "Coyoacán", x: 486, z: 8581 } },
  { id: "polanco-zocalo", from: { name: "Polanco", x: -3881, z: -1439 }, to: { name: "Zócalo", x: 3625, z: -551 } },
] as const;
export type ExpressRoute = typeof EXPRESS_ROUTES[number];
export interface ExpressRun {
  route: ExpressRoute;
  phase: "pickup" | "timed";
  seconds: number;
}

export interface RoamActivities {
  readonly name: string;
  readonly discovered: ReadonlySet<Mirador["id"]>;
  readonly taxi: Readonly<ExpressRun> | null;
  readonly photosEnabled: boolean;
  readonly driftsEnabled: boolean;
  setPhotos(enabled: boolean): void;
  setDrifts(enabled: boolean): void;
  /** Uses the nearest pickup if no route is specified. Requires a Taxi Rosa in free roam. */
  startTaxi(id?: ExpressRoute["id"]): boolean;
  cancelTaxi(): void;
  bestTime(id: ExpressRoute["id"]): number | undefined;
  update(dt: number, g: RoamFrame): void;
  dispose(): void;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const inTaxi = (g: RoamFrame) => g.mode === "drive" && g.vehicle === "taxi_rosa";
const storageKey = "cdmx-roam-activities-v2";
function read(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function formatTime(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return Math.floor(tenths / 600) + ":" + ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
}

function createMarkers(scene: Scene, T: Three) {
  // The viewpoints are well separated. Reuse a single billboard for the nearest one.
  const ring = new T.Group(), beacon = new T.Group();
  ring.name = "Miradores CDMX";
  beacon.name = "Carrera Express";
  ring.visible = beacon.visible = false;
  scene.add(ring, beacon);
  const gold = new T.MeshBasicMaterial({ color: 0xffcd58, transparent: true, depthWrite: false, toneMapped: false });
  const light = new T.MeshBasicMaterial({ color: 0xfff6ce, transparent: true, depthWrite: false, toneMapped: false });
  const camera = new T.Shape();
  camera.moveTo(-.49, -.31);
  for (const [x, y] of [[.49, -.31], [.49, .24], [.25, .24], [.16, .37], [-.16, .37], [-.25, .24], [-.49, .24]]) camera.lineTo(x, y);
  camera.closePath();
  const lens = new T.Path();
  lens.absarc(0, -.03, .19, 0, Math.PI * 2, true);
  camera.holes.push(lens);
  const glint = new T.Mesh(new T.RingGeometry(.94, 1.01, 14, 1, 0, .65), light);
  ring.add(new T.Mesh(new T.RingGeometry(.955, 1, 64), gold), new T.Mesh(new T.ShapeGeometry(camera), gold), glint);

  // A translucent shaft fades to nothing at the top, with a pink halo at street level.
  const shaft = new T.CylinderGeometry(2, 5, 42, 32, 1, true);
  const colors = [];
  for (let i = 0; i < shaft.attributes.position.count; i++)
    colors.push(1, 1, 1, shaft.attributes.position.getY(i) > 0 ? 0 : .46);
  shaft.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
  const pink = new T.MeshBasicMaterial({ color: 0xff509e, transparent: true, toneMapped: false, depthWrite: false, side: T.DoubleSide });
  const glow = pink.clone();
  glow.vertexColors = true;
  glow.blending = T.AdditiveBlending;
  const beam = new T.Mesh(shaft, glow), halo = new T.Mesh(new T.RingGeometry(5, 5.5, 48), pink);
  beam.position.y = 21;
  halo.rotation.x = -Math.PI / 2;
  beacon.add(beam, halo);

  return {
    showRing(site: Mirador | undefined, g: RoamFrame, t: number) {
      ring.visible = !!site && !g.photo;
      if (!site || !ring.visible) return;
      ring.position.set(site.x, 2.15 + .12 * Math.sin(t * 2), site.z);
      ring.quaternion.copy(g.camera.quaternion);
      glint.rotation.z = t * 1.7;
      gold.opacity = .8 + .12 * Math.sin(t * 3);
    },
    showBeacon(stop: Stop | undefined, t: number) {
      beacon.visible = !!stop;
      if (!stop) return;
      beacon.position.set(stop.x, .22, stop.z);
      halo.scale.setScalar(1 + .1 * Math.sin(t * 2));
      glow.opacity = .78 + .2 * Math.sin(t * 2);
    },
    dispose() {
      for (const group of [ring, beacon]) {
        group.removeFromParent();
        for (const child of group.children) if (child instanceof T.Mesh) child.geometry.dispose();
      }
      for (const material of [gold, light, pink, glow]) material.dispose();
    },
  };
}

function createChime() {
  let context: AudioContext | undefined;
  return {
    play() {
      if (typeof AudioContext === "undefined") return;
      try {
        const ctx = context ??= new AudioContext();
        if (ctx.state === "suspended") void ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        for (const [frequency, level] of [[1174, .055], [2818, .012]]) {
          const tone = ctx.createOscillator(), amp = ctx.createGain();
          tone.frequency.value = frequency;
          amp.gain.setValueAtTime(0, now);
          amp.gain.linearRampToValueAtTime(level, now + .008);
          amp.gain.exponentialRampToValueAtTime(.0001, now + .48);
          tone.connect(amp).connect(ctx.destination);
          tone.start(now);
          tone.stop(now + .5);
        }
      } catch { /* Audio may be blocked. The discovery still counts. */ }
    },
    dispose() { if (context) void context.close().catch(() => {}); },
  };
}

// Keep updates inside the existing badge. Only one-off notices go to the live region.
function createControls(api: RoamActivities, g: RoamFrame, busy: () => boolean) {
  if (typeof document === "undefined") return;
  const menu = document.querySelector("#ui .pause .menu"), badge = document.querySelector("#ui .hud .badge .txt");
  const panel = document.createElement("details"), summary = document.createElement("summary");
  panel.className = "roam-menu";
  panel.append(summary);
  menu?.append(panel);
  const line = document.createElement("div"), notice = document.createElement("div");
  for (const el of [line, notice]) {
    el.style.cssText = "color:var(--gold);font-size:15px;font-variant-numeric:tabular-nums;pointer-events:none;overflow-wrap:anywhere";
    badge?.append(el);
  }
  notice.setAttribute("role", "status");
  const button = (click: () => void) => {
    const b = document.createElement("button");
    b.className = "item";
    b.type = "button";
    b.onclick = click;
    panel.append(b);
    return b;
  };
  const photos = button(() => api.setPhotos(!api.photosEnabled));
  const drifts = button(() => api.setDrifts(!api.driftsEnabled));
  const label = document.createElement("div");
  panel.append(label);
  const inMenu = () => g.paused && panel.open && !menu?.closest(".sheet[hidden]");
  const routes = EXPRESS_ROUTES.map(route => button(() => {
    if (!inMenu()) return;
    if (api.startTaxi(route.id)) menu?.querySelector<HTMLButtonElement>(".first")?.click();
    else refresh();
  }));
  const cancel = button(() => { if (inMenu() && api.taxi) api.cancelTaxi(); });
  function refresh() {
    const en = g.lang === "en";
    summary.textContent = en ? "Viewpoints, drifting & taxis" : "Miradores, derrapes y taxis";
    const toggle = (b: HTMLButtonElement, name: string, enabled: boolean) => {
      b.textContent = name;
      b.setAttribute("aria-pressed", String(enabled));
    };
    toggle(photos, (en ? "Viewpoints " : "Miradores ") + api.discovered.size + "/" + MIRADORES.length, api.photosEnabled);
    toggle(drifts, en ? "Drift timer" : "Tiempo de derrape", api.driftsEnabled);
    const blocked = !api.taxi && busy();
    let title = "Carrera Express";
    if (blocked) title += en ? " · Return to free roam" : " · Vuelve al modo libre";
    else if (!inTaxi(g)) title += en ? " · Drive a Taxi Rosa" : " · Sube a un Taxi Rosa";
    label.textContent = title;
    cancel.hidden = !api.taxi;
    cancel.textContent = en ? "Cancel run" : "Cancelar carrera";
    EXPRESS_ROUTES.forEach((route, i) => {
      const best = api.bestTime(route.id);
      routes[i].hidden = blocked || !inTaxi(g) || !!api.taxi;
      routes[i].textContent = route.from.name + " → " + route.to.name + (best ? " · " + formatTime(best) : "");
    });
  }
  panel.ontoggle = refresh;
  refresh();
  return {
    refresh,
    show(text: string, toast = "") {
      if (line.textContent !== text) line.textContent = text;
      if (notice.textContent !== toast) notice.textContent = toast;
    },
    dispose() { panel.remove(); line.remove(); notice.remove(); },
  };
}

// Game.on has no unsubscribe. Detach the callbacks on teardown so the game cannot
// retain scene objects, sound or DOM nodes after the system has been disposed.
function listen(g: RoamFrame, callbacks: { crash(): void; teleport(): void; refresh(): void; sound(on: boolean): void }) {
  let active: typeof callbacks | undefined = callbacks;
  g.on("crash", () => active?.crash());
  g.on("teleport", () => active?.teleport());
  g.on("lang", () => active?.refresh());
  g.on("pause", on => { if (on) active?.refresh(); });
  g.on("sound", on => active?.sound(on));
  return () => { active = undefined; };
}

export function createRoamActivities(scene: Scene, THREE: Three, busy: () => boolean = () => false): RoamActivities {
  const discovered = new Set<Mirador["id"]>(), records = new Map<ExpressRoute["id"], number>();
  let photos = false, drifts = false, sound = read("cdmx-sound") !== "0";
  try {
    const saved = JSON.parse(read(storageKey) ?? "{}");
    photos = saved.photos === true;
    drifts = saved.drifts === true;
    for (const { id } of MIRADORES) if (Array.isArray(saved.found) && saved.found.includes(id)) discovered.add(id);
    for (const { id } of EXPRESS_ROUTES) {
      const time = saved.best?.[id];
      if (Number.isFinite(time) && time > 0) records.set(id, time);
    }
  } catch { /* Ignore malformed saves. */ }
  function save() {
    try {
      const existing = JSON.parse(read(storageKey) ?? "{}");
      if (Array.isArray(existing.found)) for (const { id } of MIRADORES) if (existing.found.includes(id)) discovered.add(id);
      if (existing.best && typeof existing.best === "object") {
        for (const { id } of EXPRESS_ROUTES) {
          const time = existing.best[id];
          if (Number.isFinite(time) && time > 0) records.set(id, Math.min(records.get(id) ?? Infinity, time));
        }
      }
      localStorage.setItem(storageKey, JSON.stringify({ photos, drifts, found: [...discovered], best: Object.fromEntries(records) }));
    } catch { /* Session progress works even with storage disabled. */ }
    controls?.refresh();
  }

  const markers = createMarkers(scene, THREE), chime = createChime();
  const calm = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame: RoamFrame | undefined, controls: ReturnType<typeof createControls>, detach: (() => void) | undefined;
  let run: ExpressRun | null = null, clock = 0, shooting = false, disposed = false;
  let message = "", remaining = 0, combo = 0, crashed = false, previousVehicle: string | null = null;
  let lastX = 0, lastZ = 0;
  const notify = (text: string) => { message = text; remaining = 3; };
  const counter = () => (frame?.lang === "en" ? "Viewpoints " : "Miradores ") + discovered.size + "/" + MIRADORES.length;

  function startTaxi(id?: ExpressRoute["id"]) {
    const g = frame;
    if (disposed || run || !g || !inTaxi(g) || g.photo || busy()) return false;
    const route = id === undefined
      ? EXPRESS_ROUTES.reduce((a, b) => distance(a.from, g.focus) <= distance(b.from, g.focus) ? a : b)
      : EXPRESS_ROUTES.find(r => r.id === id);
    if (!route) return false;
    run = { route, phase: distance(g.focus, route.from) <= 26 ? "timed" : "pickup", seconds: 0 };
    remaining = 0;
    controls?.refresh();
    return true;
  }

  function cancelTaxi() {
    run = null;
    markers.showBeacon(undefined, 0);
    controls?.show("");
    controls?.refresh();
  }

  function updateTaxi(dt: number, g: RoamFrame) {
    if (!run) return "";
    if (!inTaxi(g)) { cancelTaxi(); return ""; }
    const { from, to, id } = run.route;
    const en = g.lang === "en";
    if (run.phase === "pickup") {
      if (distance(g.focus, from) <= 26) run.phase = "timed";
    } else {
      run.seconds += dt;
      if (distance(g.focus, to) <= 18 && run.seconds > 0) {
        const best = records.get(id), record = best === undefined || run.seconds < best;
        if (record) { records.set(id, run.seconds); save(); }
        const result = record ? (en ? "New best!" : "¡Récord!") : (en ? "Best " : "Mejor ") + formatTime(best);
        notify(to.name + " · " + formatTime(run.seconds) + " · " + result);
        cancelTaxi();
        return "";
      }
    }
    const pickup = run.phase === "pickup", target = pickup ? from : to;
    markers.showBeacon(g.photo ? undefined : target, clock);
    const meters = distance(g.focus, target);
    const range = meters < 1000 ? Math.round(meters) + " m" : (meters / 1000).toFixed(1) + " km";
    // A heading of zero faces south. Positive headings turn towards the driver's left.
    const angle = g.heading - Math.atan2(target.x - g.focus.x, target.z - g.focus.z);
    const arrow = "↑↗→↘↓↙←↖"[Math.round(angle * 4 / Math.PI) & 7];
    return (pickup ? (en ? "Start" : "Salida") : formatTime(run.seconds)) + " · " + arrow + " " + target.name + " · " + range;
  }

  function updatePhotos(g: RoamFrame) {
    let nearest: Mirador | undefined, radius = 110;
    if (photos) for (const site of MIRADORES) {
      if (discovered.has(site.id)) continue;
      const d = distance(g.focus, site);
      if (d < radius) { nearest = site; radius = d; }
    }
    if (nearest && (radius <= 3 || (g.photo && !shooting && radius <= 35))) {
      discovered.add(nearest.id);
      save();
      if (sound) chime.play();
      notify(nearest.name + " · " + counter());
      nearest = undefined;
    }
    shooting = g.photo;
    markers.showRing(nearest, g, clock);
    return nearest ? counter() : "";
  }

  function updateDrift(dt: number, g: RoamFrame) {
    const dx = g.focus.x - lastX, dz = g.focus.z - lastZ;
    // Project movement onto the car's lateral axis so straight braking doesn't count.
    const driving = g.mode === "drive" && !!g.vehicle && previousVehicle === g.vehicle;
    if (!drifts || !driving || crashed || g.photo) combo = 0;
    else if (g.input.handbrake && g.speed >= 8 && Math.abs(dx * Math.cos(g.heading) - dz * Math.sin(g.heading)) > 1.3 * dt) combo += dt;
    else {
      if (Math.round(combo * 1000) > 1500) {
        const road = g.place.street.replace(/^(?:Avenida |Calle )?(?:Paseo de la )?/, "") || g.place.colonia;
        const en = g.lang === "en", where = road ? (en ? " on " : " en ") + road : "";
        notify((en ? "Drift" : "¡Derrape") + where + "! " + combo.toFixed(1) + " s");
      }
      combo = 0;
    }
    if (!g.input.handbrake || !driving) crashed = false;
    lastX = g.focus.x;
    lastZ = g.focus.z;
    previousVehicle = g.vehicle;
  }

  function update(dt: number, g: RoamFrame) {
    if (disposed) return;
    if (!frame) {
      frame = g;
      controls = createControls(api, g, busy);
      detach = listen(g, {
        crash() { combo = 0; crashed = true; },
        teleport() { combo = remaining = 0; previousVehicle = null; if (run) cancelTaxi(); },
        refresh() { controls?.refresh(); },
        sound(on) { sound = on; },
      });
    }
    if (g.paused || g.mode === "title" || !Number.isFinite(dt) || dt <= 0) return;
    if (!calm) clock += dt;
    if (previousVehicle !== g.vehicle) controls?.refresh();
    if (!g.photo) remaining = Math.max(0, remaining - dt);
    updateDrift(dt, g);
    const hint = updatePhotos(g), timer = updateTaxi(dt, g);
    const toast = remaining > 0 ? message : "";
    if (g.photo) controls?.show("");
    else controls?.show(timer || (toast ? "" : hint), toast);
  }

  const api: RoamActivities = {
    name: "roam-activities", discovered, startTaxi, cancelTaxi, update,
    get taxi() { return run; },
    get photosEnabled() { return photos; },
    get driftsEnabled() { return drifts; },
    setPhotos(enabled) { photos = enabled; save(); },
    setDrifts(enabled) { drifts = enabled; combo = 0; save(); },
    bestTime: id => records.get(id),
    dispose() {
      if (disposed) return;
      disposed = true;
      detach?.();
      controls?.dispose();
      markers.dispose();
      chime.dispose();
      frame = undefined;
      run = null;
    },
  };
  return api;
}
