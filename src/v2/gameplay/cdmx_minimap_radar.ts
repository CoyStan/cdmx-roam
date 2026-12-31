// Install after driving. The game and the Atlas use metres east (+X) and south (+Z).
import { corridor, NW, project, SE } from "../../core/region";
import type { NavigationSnapshot } from "../../core/navigation";
import type { Game, Graph } from "../../core/types";

type Point = { readonly x: number; readonly z: number };
type Challenge = {
  avenue: Float32Array; cut: Float32Array; branch: "avenue" | "cut" | null;
  rival: Point; missed?: Point;
};
type LandmarkId = { id: string; replaces?: string };
export type RadarLandmark = { discovered?: boolean } & (
  (LandmarkId & (Point | { lat: number; lon: number })) | (Point & { spec: LandmarkId })
);
export type RadarState = Pick<Game, "mode" | "heading"> &
  Partial<Pick<Game, "paused" | "photo" | "lang" | "pursuit">> & {
    focus: Point;
    /** Omit to remember the last driving position. Explicit null clears it. */
    parkedVehicle?: Point | null;
  };

export interface MinimapRadarOptions {
  root?: HTMLElement;
  graph?: Pick<Graph, "edges"> & Partial<Pick<Graph,"around">>;
  isShift?: () => boolean;
  challenge?: () => Challenge | undefined;
  /** Updated independently by the game, including when the radar is hidden. */
  navigator?: { readonly snapshot: NavigationSnapshot };
  /** Standalone radars keep the status in their caption. */
  onRouteStatus?: (status: "pending" | "unreachable" | null) => void;
  /** Live IDs. Defaults to the existing V2 discovery journal. */
  discovered?: ReadonlySet<string>;
  /** Defaults to the HUD's Atlas button. */
  onOpenAtlas?: () => void;
}

export interface MinimapRadar {
  readonly name: string;
  /** Replaces the catalogue. Coordinates are projected once on registration. */
  registerLandmarks(list: Iterable<RadarLandmark>): void;
  update(dt: number, state: RadarState): void;
  setVisible(visible: boolean): void;
  toggle(): void;
  isVisible(): boolean;
  dispose(): void;
}

const { x: west, z: north } = NW, { x: right, z: bottom } = SE;
const { join, west: leftEdge, east: rightEdge } = corridor;
const size = 136, center = size / 2, range = 800, scale = 54 / range, interval = 1 / 25;
const ink = "#0a2423", mint = "#77f7cb", gold = "#ffc746", cream = "#fff6db";
const tau = Math.PI * 2;

// Simplified centre lines and outlines from the V2 graph and map packs.
// Keep these even without a graph, e.g. when embedding just the HUD.
const arteries = [
  // Paseo de la Reforma
  [-4760,350,-4500,290,-4020,0,-3760,-48,-2750,120,-850,422,0,0,1930,-965,2180,-1100,3300,-2160],
  // Av. Insurgentes
  [1520,-2160,1270,-1430,828,-410,495,370,-294,3000,-1220,6000,-2390,9720,-2180,11520],
  // Av. Chapultepec
  [-1310,1100,-1170,830,-930,695,495,370,1977,-25],
  // Eje Central Lázaro Cárdenas
  [3020,-2160,2845,-1000,2690,0,2580,500,2375,2625],
  // Av. Universidad
  [1614,4030,1350,4500,415,6000,-430,7470,-1250,8540,-1555,9750,-1810,10010,-2370,9850],
  // Circuito Interior: Melchor Ocampo, Vasconcelos, Río Mixcoac, Río Churubusco
  [265,-2160,195,-1830,-790,0,-1054,399,-1070,930,-1490,1650,-1740,2110,-1810,3000,-2120,5980,
    -1750,6315,-1500,6450,-1000,7010,-430,7470,-240,7560,1650,7685],
  // Periférico
  [-3950,-308,-3540,25,-3450,250,-2925,750,-2900,1000,-2700,1350,-2770,1990,-2560,2440,
    -2580,2820,-2180,3720,-2530,5000,-2545,6000,-2430,6750,-2510,7250,-2700,7500,-3100,7770],
];
const connectors = [
  [-4760,-1320,-1750,-1160,-510,-580], [-4300,2720,-1750,1270,-1170,1106],
  [-2530,3000,-1250,3025,-750,3170,1250,2540,3245,2595,4890,2390],
  [-210,1190,1410,835], [1880,-973,2815,-802,3625,-675], [3610,-545,3710,335,3260,2600],
  [-290,2950,-110,3500,555,4250,1600,7960], [-2120,5980,-2400,8500,-2350,9000,-2700,10200],
  [-2030,8605,-1250,8900,1630,9290], [-1090,2330,-1490,3720,-1580,4500,-2040,6030],
];
const parks = [
  // Bosque de Chapultepec, Parque México, Alameda Central, Viveros, UNAM Las Islas
  [-4760,400,-3970,120,-3450,0,-2980,440,-2470,-260,-1430,-90,-1070,385,-1180,1110,
    -1780,1300,-2950,1940,-4120,2650,-4760,2520],
  [-140,1410,-42,1537,-80,1650,-154,1780,-268,1832,-320,1780,-244,1593],
  [2254,-906,2686,-829,2715,-1023,2289,-1107],
  [-141,7823,-522,7740,-1012,8310,-712,8384,-217,8389,-34,7950],
  [-1688,10350,-1716,10327,-2002,10354,-1999,10510,-1662,10476],
];

type Context = CanvasRenderingContext2D;
function trace(c: Context, points: ArrayLike<number>) {
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
}

// Cache at two samples per CSS pixel. Each redraw rotates only a local crop.
const ppm = scale * 2;
function bakeMap(doc: Document, graph?: MinimapRadarOptions["graph"]) {
  const map = doc.createElement("canvas");
  map.width = Math.ceil((right - west) * ppm);
  map.height = Math.ceil((bottom - north) * ppm);
  const c = map.getContext("2d")!;
  c.setTransform(ppm, 0, 0, ppm, -west * ppm, -north * ppm);
  c.beginPath();
  c.rect(west, north, right - west, join - north);
  c.rect(leftEdge, join, rightEdge - leftEdge, bottom - join);
  c.clip();
  c.fillStyle = "#0f2c2a";
  c.fillRect(west, north, right - west, bottom - north);
  c.fillStyle = "#246149";
  for (const ring of parks) {
    c.beginPath(); trace(c, ring); c.closePath(); c.fill();
  }
  c.lineCap = c.lineJoin = "round";
  if (graph) {
    c.strokeStyle = "#405e56";
    c.lineWidth = .8 / scale;
    c.beginPath();
    for (const edge of graph.edges) if (edge.cls <= 5) trace(c, edge.pts);
    c.stroke();
  }
  c.beginPath();
  for (const road of connectors) trace(c, road);
  c.strokeStyle = "#758c7c"; c.lineWidth = 1.5 / scale; c.stroke();
  c.beginPath();
  for (const road of arteries) trace(c, road);
  c.strokeStyle = ink; c.lineWidth = 4 / scale; c.stroke();
  c.strokeStyle = "#cfd0af"; c.lineWidth = 2.25 / scale; c.stroke();
  return map;
}

const blockedHud = ".bare,.shooting,.quiet-roam,[data-mode=title],:has(> .sheet:not([hidden]),> dialog[open],> .cdmx-tour:not([hidden]))";
const css = `
.cdmx-radar {
  position:absolute; left:calc(var(--gap,12px) + var(--l,0px)); bottom:calc(var(--gap,12px) + var(--b,0px));
  width:136px; height:136px; padding:0; border:0; border-radius:50%; background:none;
  pointer-events:auto; touch-action:manipulation; cursor:pointer; box-shadow:0 4px 13px #0f142066;
}
.cdmx-radar canvas { position:absolute; inset:0; width:100%; height:100%; border-radius:50%; pointer-events:none }
.cdmx-radar .gps-message {
  position:absolute; z-index:1; left:50%; bottom:17%; transform:translateX(-50%);
  padding:2px 5px; border-radius:3px; border:1px solid #fff6db99; background:#0a2423; color:#fff6db;
  font:680 11px/1.2 var(--type,sans-serif); white-space:nowrap; pointer-events:none;
}
.cdmx-radar .gps-message:empty { display:none }
/* Only idle invitations use the Atlas play symbol. A live race keeps its
   rival and checkpoint markers, and the scrap run owns its entire overlay. */
#ui.fv-on .cdmx-radar .ms-pins,
.hud:has(.ms:is([data-state=opening],[data-state=won],[data-state=failed]):not([hidden])) .ms-pins i { display:none }
.hud:not(:has(.ms[data-state=play]:not([hidden]))) .ms-pins i {
  width:max(14px,12%); transform:translate(-50%,-50%); border-radius:50%;
  background:#fff6db; box-shadow:0 0 0 1px #143832;
}
.hud:not(:has(.ms[data-state=play]:not([hidden]))) .ms-pins i::after {
  inset:16% 17% 16% 29%; border-radius:0; clip-path:polygon(0 0,100% 50%,0 100%);
}
.cdmx-radar:active { transform:scale(.96) }
.cdmx-radar:focus-visible { outline:3px solid var(--gold,#f6c14b); outline-offset:3px }
.fingers .cdmx-radar { top:calc(var(--gap,12px) + var(--t,0px)); bottom:auto; width:88px; height:88px }
@media (pointer:coarse) {
  .cdmx-radar { top:calc(var(--gap,12px) + var(--t,0px)); bottom:auto; width:88px; height:88px }
}
/* Reuse the reserved corner, including its route caption, when the original HUD is installed. */
.corner:has(> .cdmx-radar) { width:136px }
.fingers .corner:has(> .cdmx-radar) { width:104px }
.corner > .cdmx-radar { position:relative; inset:auto; order:-1; flex:none }
#ui .corner:has(> .cdmx-radar) > .radar,
.corner:has(> .cdmx-radar[hidden]) > .route,
#ui:is(${blockedHud}) .cdmx-radar { display:none }
@keyframes cdmx-radar-pulse { from { opacity:.24 } to { opacity:1 } }
@media (prefers-reduced-motion:no-preference) {
  .cdmx-radar canvas:last-child:not([hidden]) { animation:cdmx-radar-pulse .85s ease-in-out infinite alternate }
}
`;

function circle(c: Context, x: number, y: number, radius: number) {
  c.beginPath(); c.arc(x, y, radius, 0, tau);
}

function frame(c: Context, sin: number, cos: number) {
  circle(c, 0, 0, 65);
  c.lineWidth = 5; c.strokeStyle = ink; c.stroke();
  c.lineWidth = 1.5; c.strokeStyle = "#fff6dbad"; c.stroke();
  const x = -sin * 58, y = cos * 58;
  circle(c, x, y, 8);
  c.fillStyle = "#a83c22"; c.fill(); c.strokeStyle = cream; c.stroke();
  // Geometric N stays upright on the rotating pip, independent of font loading.
  c.beginPath(); c.moveTo(x - 2.4, y + 3.3); c.lineTo(x - 2.4, y - 3.3);
  c.lineTo(x + 2.4, y + 3.3); c.lineTo(x + 2.4, y - 3.3);
  c.lineWidth = 1.7; c.stroke();
  c.beginPath(); c.moveTo(0, -10); c.lineTo(7, 7); c.lineTo(0, 4); c.lineTo(-7, 7); c.closePath();
  c.lineWidth = 5; c.strokeStyle = ink; c.stroke();
  c.lineWidth = 1.3; c.strokeStyle = cream; c.stroke();
  c.fillStyle = mint; c.fill();
}

// Draw only the untravelled street geometry in the map's rotated coordinates.
// Reject distant segments before stroking so the glow stays local to the radar.
function drawRoute(c: Context, nav: NavigationSnapshot, x: number, z: number, zoom = scale, colour = mint) {
  if (!nav.route) return;
  const { points } = nav.route;
  if (nav.walkingM) {
    // The off-road leg is a pedestrian bearing, never a drivable shortcut.
    c.save();
    c.beginPath(); c.moveTo(0, 0);
    c.lineTo((points[0].x - x) * zoom, (points[0].z - z) * zoom);
    c.setLineDash([2, 3]); c.lineWidth = 2; c.strokeStyle = cream; c.stroke();
    c.restore();
  }
  const limit = 70 / zoom;
  let connected = false;
  c.beginPath();
  for (let i = nav.segment; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1];
    if (Math.min(a.x, b.x) > x + limit || Math.max(a.x, b.x) < x - limit ||
        Math.min(a.z, b.z) > z + limit || Math.max(a.z, b.z) < z - limit) {
      connected = false;
      continue;
    }
    if (!connected) {
      const t = i === nav.segment ? (nav.progressM - a.distanceM) / (b.distanceM - a.distanceM) : 0;
      c.moveTo((a.x - x + (b.x - a.x) * t) * zoom, (a.z - z + (b.z - a.z) * t) * zoom);
    }
    c.lineTo((b.x - x) * zoom, (b.z - z) * zoom);
    connected = true;
  }
  c.shadowColor = colour; c.shadowBlur = 5;
  c.strokeStyle = ink; c.lineWidth = 6; c.stroke();
  c.shadowBlur = 0; c.strokeStyle = colour; c.lineWidth = 3.5; c.stroke();
}

function destinationPin(c: Context, glow: Context, x: number, y: number, labelY: number, metres: number) {
  circle(glow, x, y, 8);
  glow.strokeStyle = mint; glow.lineWidth = 2.5; glow.stroke();
  circle(c, x, y, 5.5);
  c.fillStyle = mint; c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.stroke();
  circle(c, x, y, 2.25); c.fillStyle = cream; c.fill();

  const label = metres >= 1000 ? (metres / 1000).toFixed(1) + " km" : Math.round(metres) + " m";
  c.beginPath(); c.roundRect(-27, labelY - 8, 54, 16, 3);
  c.fillStyle = ink; c.fill(); c.lineWidth = 1; c.strokeStyle = mint; c.stroke();
  c.fillStyle = cream; c.font = "700 11px Archivo, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(label, 0, labelY + .5, 46);
}

function car(c: Context, x: number, y: number) {
  circle(c, x, y, 8); c.fillStyle = ink; c.fill();
  c.fillStyle = cream;
  c.beginPath(); c.moveTo(x - 6, y + 3); c.lineTo(x - 6, y - 1);
  c.lineTo(x - 3.5, y - 5); c.lineTo(x + 3.5, y - 5);
  c.lineTo(x + 6, y - 1); c.lineTo(x + 6, y + 3); c.closePath(); c.fill();
  c.fillRect(x - 5, y + 2, 2, 3); c.fillRect(x + 3, y + 2, 2, 3);
  c.fillStyle = ink; c.fillRect(x - 3, y - 3.5, 6, 2.5);
  c.fillRect(x - 5, y, 2, 1.5); c.fillRect(x + 3, y, 2, 1.5);
}

// The two diamonds and their soft halo are reused at every bearing.
function pinSprites(doc: Document) {
  const sprites = doc.createElement("canvas");
  sprites.width = 84; sprites.height = 36;
  const c = sprites.getContext("2d")!;
  c.scale(2, 2);
  c.lineJoin = "round"; c.strokeStyle = ink; c.lineWidth = 2;
  for (let i = 0; i < 2; i++) {
    const x = 6 + i * 12, r = i ? 3.2 : 4;
    c.beginPath(); c.moveTo(x, 6 - r); c.lineTo(x + r, 6);
    c.lineTo(x, 6 + r); c.lineTo(x - r, 6); c.closePath();
    c.stroke(); c.fillStyle = i ? "#6aa98b" : gold; c.fill();
  }
  const halo = c.createRadialGradient(33, 9, 1, 33, 9, 9);
  halo.addColorStop(0, "#ffea9eb0"); halo.addColorStop(1, "#f6c14b00");
  c.fillStyle = halo; c.fillRect(24, 0, 18, 18);
  return sprites;
}

type Pin = Point & { id: string; source: RadarLandmark; saved: boolean; found: boolean };
function createView(root: HTMLElement, options: MinimapRadarOptions) {
  const doc = root.ownerDocument, win = doc.defaultView;
  const button = doc.createElement("button"), style = doc.createElement("style");
  style.textContent = css;
  button.type = "button"; button.className = "cdmx-radar"; button.hidden = true;
  button.setAttribute("aria-keyshortcuts", "N");
  const canvas = doc.createElement("canvas"), pulse = doc.createElement("canvas");
  const c = canvas.getContext("2d")!, glow = pulse.getContext("2d")!;
  const sprites = pinSprites(doc);
  // Delivery directions use a small map of the surrounding streets. Avoid
  // allocating an additional full-city canvas until the player needs it.
  let map: HTMLCanvasElement | undefined;
  pulse.hidden = true;
  const message = doc.createElement("span");
  message.className = "gps-message";
  message.setAttribute("role", "status");
  button.append(message, canvas, pulse);
  const parent = root.querySelector<HTMLElement>(".corner") ?? root;
  parent.append(style, button);
  let lang: RadarState["lang"], dirty = true, delivery = false, racing = false;
  // At most 169 non-overlapping 10 px markers fit inside the 54 px radius.
  const placed = new Float32Array(169 * 2);
  function resize() {
    const pixels = Math.round(size * Math.min(2, Math.max(1, win?.devicePixelRatio || 1)));
    if (canvas.width === pixels && canvas.height === pixels) return;
    canvas.width = canvas.height = pulse.width = pulse.height = pixels;
    const ratio = pixels / size;
    c.setTransform(ratio, 0, 0, ratio, pixels / 2, pixels / 2);
    glow.setTransform(ratio, 0, 0, ratio, pixels / 2, pixels / 2);
    // Cut out the player once so even close pins can pulse behind the arrow.
    glow.beginPath(); glow.rect(-center, -center, size, size);
    glow.moveTo(0, -13); glow.lineTo(10, 10); glow.lineTo(0, 6); glow.lineTo(-10, 10);
    glow.closePath(); glow.clip("evenodd");
    c.lineJoin = c.lineCap = "round";
    dirty = true;
  }
  resize();
  win?.addEventListener("resize", resize);
  // During a delivery only the next two blocks matter. Cache local roads
  // for at least 45 m and draw the exact same GPS as the full atlas.
  let localRoads: Graph["edges"] = [], centerX = Infinity, centerZ = Infinity;
  function shiftMap(x: number, z: number, sin: number, cos: number, nav?: NavigationSnapshot, race?: Challenge) {
    const zoom = .39;
    if (Math.abs(centerX-x) > 45 || Math.abs(centerZ-z) > 45) {
      centerX = x; centerZ = z;
      localRoads = options.graph?.around?.(x, z, 255) ?? [];
    }
    c.save();
    circle(c, 0, 0, 64); c.fillStyle = "rgba(12,39,36,.95)"; c.fill(); c.clip();
    c.translate(0, 12);
    c.save();
    c.transform(-cos, -sin, sin, -cos, 0, 0);
    c.beginPath();
    for (const e of localRoads) {
      if (e.cls > 6) continue;
      const p = e.pts;
      c.moveTo((p[0]-x)*zoom, (p[1]-z)*zoom);
      for (let i = 2; i < p.length; i += 2) c.lineTo((p[i]-x)*zoom, (p[i+1]-z)*zoom);
    }
    c.strokeStyle = "#556d60"; c.lineWidth = 5; c.stroke();
    if (race) {
      const route = (line: Float32Array, color: string) => {
        c.beginPath();
        c.moveTo((line[0]-x)*zoom, (line[1]-z)*zoom);
        for (let j=2; j<line.length; j+=2) c.lineTo((line[j]-x)*zoom, (line[j+1]-z)*zoom);
        c.lineWidth = 6; c.strokeStyle = ink; c.stroke();
        c.lineWidth = 3.6; c.strokeStyle = color; c.stroke();
      };
      if (race.branch !== "cut") route(race.avenue, gold);
      if (race.branch !== "avenue") route(race.cut, mint);
      circle(c,(race.rival.x-x)*zoom,(race.rival.z-z)*zoom,5.2);
      c.fillStyle = "#ff7016"; c.strokeStyle = cream; c.lineWidth = 1.8; c.fill(); c.stroke();
      if (race.missed) {
        const dx = (race.missed.x-x)*zoom, dz = (race.missed.z-z)*zoom;
        const scale = Math.min(1, 45 / (Math.hypot(dx,dz) || 1));
        circle(c, dx*scale, dz*scale, 6.3);
        c.strokeStyle = cream; c.lineWidth = 3; c.stroke();
      }
    } else if (nav?.route) drawRoute(c, nav, x, z, zoom, mint);
    if (!race && nav?.destination) {
      const dx = (nav.destination.x-x)*zoom, dz = (nav.destination.z-z)*zoom;
      circle(c, dx, dz, 5);
      c.strokeStyle = ink; c.lineWidth = 2; c.fillStyle = gold; c.fill(); c.stroke();
    }
    c.restore();
    c.beginPath(); c.moveTo(0,-11); c.lineTo(8.5,8); c.lineTo(0,4); c.lineTo(-8.5,8); c.closePath();
    c.strokeStyle = ink; c.lineWidth = 3; c.fillStyle = mint; c.stroke(); c.fill();
    c.restore();
    circle(c,0,0,64); c.strokeStyle = "#fffaf14a"; c.lineWidth = 1.5; c.stroke();
    pulse.hidden = true;
  }
  function open() {
    if (button.hidden || options.isShift?.()) return;
    button.blur();
    if (options.onOpenAtlas) options.onOpenAtlas();
    else doc.querySelector<HTMLButtonElement>("#ui .atlasb")?.click();
  }
  button.addEventListener("click", open);

  return {
    visible(show: boolean) { button.hidden = !show; },
    language(next: RadarState["lang"] = "es", shift: boolean, challenge: boolean) {
      if (lang === next && delivery === shift && challenge === racing) return;
      racing = challenge;
      // Ecobici owns the native disabled state while its course is running.
      // Delivery is a passive map. open() also guards programmatic clicks.
      if (delivery !== shift) {
        button.tabIndex = shift ? -1 : 0;
        if (shift) button.setAttribute("aria-disabled", "true");
        else button.removeAttribute("aria-disabled");
      }
      delivery = shift;
      lang = next;
      dirty = true;
      button.setAttribute("aria-label", racing ? (lang === "es" ? "Carrera contra Luz" : "Race against Luz") :
        shift ? (lang === "es" ? "Ruta del pedido" : "Delivery route") :
        (lang === "es" ? "Abrir el atlas de la ciudad" : "Open the city atlas"));
    },
    get dirty() { return dirty; },
    draw(x: number, z: number, heading: number, carX: number, carZ: number, pins: Pin[], nav?: NavigationSnapshot, race?: Challenge, pursuit?: Game["pursuit"]) {
      dirty = false;
      const es = lang === "es";
      const status = nav?.status === "pending" ? (es ? "Calculando…" : "Calculating…") :
        nav?.status === "unreachable" ? (es ? "Sin ruta" : "No route") :
        nav?.walkingM ? (es ? "Camina " : "Walk ") + Math.ceil(nav.walkingM) + " m" : "";
      const caption = options.onRouteStatus && !nav?.walkingM ? "" : status;
      if (message.textContent !== caption) message.textContent = caption;
      // Forward = (sin h, cos h). Its dot product is negative screen Y.
      const sin = Math.sin(heading), cos = Math.cos(heading);
      c.clearRect(-center, -center, size, size);
      glow.clearRect(-center, -center, size, size);
      if (delivery) return shiftMap(x,z,sin,cos,nav,race);
      c.save();
      circle(c, 0, 0, 63); c.fillStyle = ink; c.fill(); c.clip();
      c.save(); c.transform(-cos, -sin, sin, -cos, 0, 0);
      map ??= bakeMap(doc, options.graph);
      c.drawImage(map, (x - west) * ppm - 128, (z - north) * ppm - 128, 256, 256, -64, -64, 128, 128);
      if (nav?.route) drawRoute(c, nav, x, z);
      c.restore();

      let cx = Infinity, cy = Infinity;
      if (Number.isFinite(carX) && Number.isFinite(carZ)) {
        const dx = carX - x, dz = carZ - z;
        const d = Math.sqrt(dx * dx + dz * dz);
        // Reserve space beside the player on exit. Keep distant cars on the rim.
        const k = d ? Math.min(43, Math.max(18, d * scale)) / d : 0;
        cx = (sin * dz - cos * dx) * k;
        cy = d ? (-sin * dx - cos * dz) * k : 18;
      }

      let tx = Infinity, ty = Infinity, labelY = Infinity;
      if (nav?.route && nav.destination) {
        const dx = nav.destination.x - x, dz = nav.destination.z - z;
        const d = Math.hypot(dx, dz);
        // Keep offscreen destinations on their bearing, clear of the compass.
        const k = d ? Math.min(41, Math.max(17, d * scale)) / d : 0;
        tx = (sin * dz - cos * dx) * k;
        ty = (-sin * dx - cos * dz) * k;
        labelY = nav.walkingM || ty > 0 ? -36 : 36;
      }

      let glowing = false, count = 0;
      // Catalogue order breaks ties in dense clusters. Don't draw over the car or N.
      nextPin: for (let i = 0; i < pins.length; i++) {
        const pin = pins[i], dx = pin.x - x, dz = pin.z - z;
        const d2 = dx * dx + dz * dz;
        if (d2 > range * range) continue;
        const u = (sin * dz - cos * dx) * scale, v = (-sin * dx - cos * dz) * scale;
        if ((u - tx) ** 2 + (v - ty) ** 2 < 15 ** 2 || (Math.abs(u) < 34 && Math.abs(v - labelY) < 15)) continue;
        if ((u - cx) ** 2 + (v - cy) ** 2 < 13 ** 2 || (u + sin * 58) ** 2 + (v - cos * 58) ** 2 < 13 ** 2) continue;
        for (let j = 0; j < count; j += 2)
          if ((u - placed[j]) ** 2 + (v - placed[j + 1]) ** 2 < 100) continue nextPin;
        placed[count++] = u; placed[count++] = v;
        c.drawImage(sprites, pin.found ? 24 : 0, 0, 24, 24, u - 6, v - 6, 12, 12);
        if (!pin.found) {
          glowing = true;
          glow.drawImage(sprites, 48, 0, 36, 36, u - 9, v - 9, 18, 18);
        }
      }
      if (cx !== Infinity) car(c, cx, cy);
      if (nav && tx !== Infinity) {
        destinationPin(c, glow, tx, ty, labelY, nav.remainingM);
        glowing = true;
      }
      if (pursuit?.unit) {
        const dx = pursuit.unit.x-x, dz = pursuit.unit.z-z, d = Math.hypot(dx,dz);
        // Offset the light bar far enough to keep the player's arrow visible.
        const k = Math.min(48,Math.max(19,d*scale))/(d || 1);
        const u = (sin*dz-cos*dx)*k, v = (-sin*dx-cos*dz)*k;
        circle(c,u,v,8); c.fillStyle = ink; c.fill();
        c.lineWidth = 1.5; c.strokeStyle = pursuit.phase === "search" ? mint : cream; c.stroke();
        c.fillStyle = "#ff5956"; c.fillRect(u-6,v-3,5,6);
        c.fillStyle = "#57bcff"; c.fillRect(u+1,v-3,5,6);
      }
      if (pulse.hidden === glowing) pulse.hidden = !glowing;
      c.restore();
      frame(c, sin, cos);
    },
    dispose() {
      win?.removeEventListener("resize", resize);
      button.removeEventListener("click", open);
      button.remove(); style.remove();
      canvas.width = pulse.width = sprites.width = 0;
      if (map) map.width = map.height = 0;
    },
  };
}

export function createMinimapRadar(options: MinimapRadarOptions = {}): MinimapRadar {
  const root = options.root ?? (typeof document === "undefined" ? null :
    document.querySelector<HTMLElement>("#ui .hud") ?? document.getElementById("ui"));
  const ui = root?.closest<HTMLElement>("#ui"), win = root?.ownerDocument.defaultView;
  const pins: Pin[] = [], journal = new Set<string>();
  const discovered = options.discovered;
  let view = root ? createView(root, options) : undefined;
  let enabled = true, playing = true, blocked = false, disposed = false, dirty = true;
  let wasShift = false, showedPatrol = false;
  let wait = 0, lastX = NaN, lastZ = NaN, lastHeading = NaN, lastCarX = Infinity, lastCarZ = Infinity;
  let parkedX = Infinity, parkedZ = Infinity;
  let lastNav: NavigationSnapshot | undefined;
  // The course arrays are fixed, but the rival and race state mutate in
  // place. Snapshot the drawn coordinates without retaining a fleet car.
  let lastAvenue: Float32Array | undefined, lastCut: Float32Array | undefined;
  let lastBranch: Challenge["branch"] | undefined;
  let rivalX = NaN, rivalZ = NaN;
  let missedX: number | undefined, missedZ: number | undefined;
  let reported: "pending" | "unreachable" | null = null;

  function isVisible() { return (enabled || !!options.isShift?.()) && playing && !blocked && !disposed; }
  function sync() {
    view?.visible(isVisible());
    dirty = true;
  }
  function setVisible(visible: boolean) {
    if (disposed || enabled === visible) return;
    enabled = visible;
    sync();
  }
  function toggle() { setVisible(!enabled); }
  function key(event: KeyboardEvent) {
    const shortcut = event.code === "KeyN" || event.key === "n" || event.key === "N";
    if (!playing || blocked || !shortcut || event.repeat || event.defaultPrevented ||
      event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const target = event.target as HTMLElement | null;
    if (target?.isContentEditable || target?.matches?.("input,textarea,select")) return;
    toggle();
  }
  win?.addEventListener("keydown", key);

  // Pause stops the main tick, while Garage leaves it running. Observe both
  // kinds of sheet without polling the DOM or forcing layout during update.
  function checkHud() {
    const hidden = !!ui?.matches(blockedHud);
    if (blocked !== hidden) { blocked = hidden; sync(); }
  }
  // The journal and passport keep private Sets. Read their saves at mount
  // and on counter/stamp changes only, including modules mounted after us.
  function refreshJournal() {
    journal.clear();
    for (const key of ["cdmx-discoveries-v2", "cdmx_roam_passport_v2"]) {
      try {
        const ids: unknown = JSON.parse(win?.localStorage.getItem(key) ?? "[]");
        if (Array.isArray(ids)) for (const id of ids) if (typeof id === "string") journal.add(id);
      } catch { /* Storage can be unavailable in private browsing. */ }
    }
    // Only this private Set changes on observer callbacks. Source flags and
    // a caller's live Set still need polling on every eligible radar update.
    for (let i = 0; i < pins.length; i++) pins[i].saved = journal.has(pins[i].id);
  }
  const journalObserver = !options.discovered && win?.MutationObserver ? new win.MutationObserver(refreshJournal) : undefined;
  const hudObserver = win?.MutationObserver ? new win.MutationObserver(checkHud) : undefined;
  const mountObserver = win?.MutationObserver ? new win.MutationObserver(observeHud) : undefined;
  function observeHud() {
    if (ui && hudObserver) {
      hudObserver.disconnect();
      hudObserver.observe(ui, { attributes: true, attributeFilter: ["class", "data-mode"] });
      for (const panel of ui.querySelectorAll(":scope > :is(.sheet, dialog, .cdmx-tour)"))
        hudObserver.observe(panel, { attributes: true, attributeFilter: ["hidden", "open"] });
      if (journalObserver) {
        journalObserver.disconnect();
        for (const counter of ui.querySelectorAll(".discovered, .cdmx-stamp"))
          journalObserver.observe(counter, { childList: true });
      }
    }
    if (!options.discovered) refreshJournal();
    checkHud();
  }
  if (ui) mountObserver?.observe(ui, { childList: true });
  observeHud();
  sync();

  return {
    name: "cdmx-minimap-radar",
    registerLandmarks(list) {
      if (disposed) return;
      pins.length = 0;
      const ids = new Set<string>();
      for (const source of list) {
        const spec = "spec" in source ? source.spec : source;
        const id = spec.replaces ?? spec.id;
        const { x, z } = "x" in source ? source : project(source.lat, source.lon);
        if (!id || ids.has(id) || !(x >= west && x <= right && z >= north && z <= bottom) ||
          (z >= join && (x < leftEdge || x >= rightEdge))) continue;
        ids.add(id);
        pins.push({ id, x, z, source, saved: !discovered && journal.has(id), found: false });
      }
      dirty = true;
    },
    update(dt, state) {
      if (disposed) return;
      const { mode, heading, focus } = state;
      const shift = !!options.isShift?.();
      if (shift !== wasShift) { wasShift = shift; sync(); }
      const active = mode !== "title" && !state.paused && !state.photo;
      if (playing !== active) { playing = active; sync(); }
      if (mode === "title") { parkedX = parkedZ = Infinity; return; }
      if (mode === "drive") {
        parkedX = focus.x; parkedZ = focus.z;
      } else if (state.parkedVehicle !== undefined) {
        parkedX = state.parkedVehicle?.x ?? Infinity;
        parkedZ = state.parkedVehicle?.z ?? Infinity;
      }
      const nav = options.navigator?.snapshot;
      // A hidden radar must still clear a calculation notice when planning ends.
      const status = !shift && (nav?.status === "pending" || nav?.status === "unreachable") ? nav.status : null;
      if (reported !== status) {
        reported = status;
        options.onRouteStatus?.(status);
      }
      if (!isVisible() || !view) return;
      if (nav?.version !== lastNav?.version) dirty = true;
      if (Number.isFinite(dt) && dt > 0) wait -= dt;
      if (!dirty && !view.dirty && wait > 1e-8) return;
      wait = wait < 0 && wait > -interval ? wait + interval : interval;
      const race = options.challenge?.();
      view.language(state.lang, shift, !!race);
      const x = focus.x, z = focus.z;
      if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(heading)) return;
      const carX = mode === "walk" ? parkedX : Infinity, carZ = mode === "walk" ? parkedZ : Infinity;
      // The local street map has no discovery pins. Refresh them on exit.
      if (!shift) for (let i = 0; i < pins.length; i++) {
        const pin = pins[i], found = pin.source.discovered === true || (discovered ? discovered.has(pin.id) : pin.saved);
        if (found !== pin.found) { pin.found = found; dirty = true; }
      }
      // Luz settles 4 cm sideways on the grid. Ignore less than .02 CSS
      // pixels of drift at .39 px/m, measured since the last actual paint.
      if (!dirty && !view.dirty && !showedPatrol && !state.pursuit?.unit && x === lastX && z === lastZ && heading === lastHeading &&
        carX === lastCarX && carZ === lastCarZ && nav === lastNav &&
        race?.avenue === lastAvenue && race?.cut === lastCut && race?.branch === lastBranch &&
        (!race || (race.rival.x - rivalX) ** 2 + (race.rival.z - rivalZ) ** 2 < .05 ** 2) &&
        race?.missed?.x === missedX && race?.missed?.z === missedZ) return;
      view.draw(x, z, heading, carX, carZ, pins, nav, race, state.pursuit);
      showedPatrol = !!state.pursuit?.unit;
      lastAvenue = race?.avenue; lastCut = race?.cut; lastBranch = race?.branch;
      if (race) { rivalX = race.rival.x; rivalZ = race.rival.z; }
      missedX = race?.missed?.x; missedZ = race?.missed?.z;
      lastNav = nav;
      lastX = x; lastZ = z; lastHeading = heading; lastCarX = carX; lastCarZ = carZ;
      dirty = false;
    },
    setVisible, toggle, isVisible,
    dispose() {
      if (disposed) return;
      disposed = true;
      win?.removeEventListener("keydown", key);
      mountObserver?.disconnect(); hudObserver?.disconnect(); journalObserver?.disconnect();
      view?.dispose(); view = undefined;
      lastNav = lastAvenue = lastCut = undefined;
      pins.length = 0; journal.clear();
    },
  };
}
