// Heads-up display: place badge, round buttons, minimap, action pill, speedometer,
// photo mode and the thumb controls.
import type { Game, Place, TimeOfDay } from "../core/types";
import { vehicleOf } from "../drive/catalog";
import * as driving from "../drive/driving";
import type { Discoveries } from "./discoveries";
import { hudMessages, relayNotices } from "./notices";
import { bindHudTaps, type createControls } from "./controls";
import { ICON, calm, el, onLang, round, say, street, tr } from "./dom";
import { prefs, type Actions } from "./state";

const TIME: Record<TimeOfDay, [string, string]> = { dia: ["Día", "Day"], atardecer: ["Atardecer", "Sunset"], noche: ["Noche", "Night"] };
type Drive = { gear?: number; rpm?: number; siren?: boolean };

const padIcon = (body: string, bounds = "0 0 32 32") => `<svg viewBox="${bounds}" aria-hidden="true">${body}</svg>`;
const accelerator = padIcon(`<g transform="translate(4 0) skewX(-14)">
  <rect x="8" y="2" width="16" height="28" rx="2"/><path d="M13.3 3v26M18.7 3v26"/></g>`);
const stopPedal = padIcon(`<g transform="translate(4 0) skewX(-14)">
  <rect x="4" y="9" width="24" height="14" rx="2"/><path d="M10 10v12M16 10v12M22 10v12"/></g>`, "0 4 32 24");
const skid = padIcon(`<g transform="rotate(9 17 11)">
  <path d="M7 17V9l3-6h14l3 6v8ZM7 9h20M9 17v2m16-2v2M10 13h2m10 0h2"/></g>
  <path d="M10 21c0 3-10 3-5 7M24 23c0 3-9 3-4 7"/>`);
const steer = padIcon('<path d="M20 6 10 16l10 10"/>');

export function createHud(g: Game, a: Actions, root: HTMLElement, controls: ReturnType<typeof createControls>, discoveries: Discoveries) {
  const { bindHold } = controls;
  const lane = hudMessages(root);
  const hud = el("hud"); root.append(hud); bindHudTaps(hud);
  // Place badge.
  const colonia = el("", "b"), road = el("", "span");
  const unit = say(el("stamp-unit", "span"), "sellos", "stamps");
  unit.setAttribute("aria-hidden", "true"); // The counter already names the places discovered.
  const badge = el("badge", "div", el("mk", "i"), el("txt", "div",
    el("city", "small", discoveries.counter, unit), el("row", "div", colonia, road)));
  // Round buttons.
  const time = round("", "Hora del día", "Time of day", () => a.time(), "Shift+T", "time"), sound = round("", "Sonido", "Sound", () => a.sound(), "M");
  const raceSound = round("", "Sonido", "Sound", () => a.sound(), "M", "race-sound");
  const view = round(ICON.view, "Cambiar cámara", "Change camera", () => a.view(), "V", "view");
  const more = round(ICON.more, "Más controles", "More controls", () => expand(!expanded), "", "more");
  const pause = round(ICON.pause, "Pausa y controles", "Pause and controls", () => a.open("pause"), "Esc", "pauseb");
  const atlas = round(ICON.map, "Atlas de la ciudad", "City atlas", () => a.open("atlas"), "Shift+G", "atlasb");
  const camera = round(ICON.camera, "Modo foto", "Photo mode", () => a.photo(true), "P");
  const quick = el("quick", "div", camera, time, sound);
  const bar = el("bar", "div", quick, atlas, more, raceSound, view, pause);
  const syncView = () => view.setAttribute("aria-pressed", String(g.firstPerson));
  syncView(); g.on("view", syncView);
  quick.id = "quick-controls";
  more.setAttribute("aria-controls", quick.id);
  let expanded: boolean | undefined;
  function expand(on: boolean) {
    if (expanded === on) return;
    expanded = on;
    quick.hidden = !on;
    hud.classList.toggle("expanded", on);
    more.setAttribute("aria-expanded", String(on));
    if (on && more.matches(":focus-visible")) camera.focus();
  }
  expand(false);
  g.renderer.domElement.addEventListener("pointerdown", () => expand(false));
  g.on("pause", () => expand(false));
  const timeLabel = el("tl", "span");
  const syncTime = () => { time.innerHTML = ICON[g.time]; timeLabel.textContent = tr(...TIME[g.time]); time.append(timeLabel, el("key", "kbd", "Shift+T")); };
  const syncSound = () => {
    for (const button of [sound, raceSound]) {
      button.innerHTML = prefs.sound ? ICON.sound : ICON.mute;
      button.append(el("key", "kbd", "M"));
      button.setAttribute("aria-pressed", String(prefs.sound));
    }
  };
  onLang(syncTime); g.on("time", syncTime); syncSound(); g.on("sound", syncSound);
  // Minimap.
  const corner = el("corner");
  // Action pill.
  const pillText = el("", "span"), pill = el("pill", "button", el("ek", "kbd", "E"), pillText); pill.type = "button"; pill.addEventListener("click", () => { pill.blur(); a.action(); });
  // Speedometer.
  const gauge = face("gauge", "0 0 140 112");
  gauge.innerHTML = `<path class="g0" d="M${arc()}"/><path class="g1" pathLength="100" d="M${arc()}"/><path class="g2" d="M${arc(0.86, 1)}"/>`;
  const kmh = el("kmh single", "b", "0"), gear = el("gear", "i", "1"), name = el("vname", "span");
  const speedo = el("speedo", "div", gauge, roadDial(), el("num", "div", kmh, el("", "small", "km/h")), gear);
  speedo.setAttribute("role", "group");
  say(speedo, "Velocidad y marcha", "Speed and gear", "aria-label");
  const horn = round(ICON.horn, "Claxon", "Horn", null, "H", "horn"), siren = round(ICON.siren, "Sirena", "Siren", () => a.siren(), "F", "siren");
  bindHold("horn",horn);
  const garage = round(ICON.car, "Garaje", "Garage", () => a.open("garage"), "C", "garageb"), exit = round(ICON.exit, "Bajar", "Get out", () => a.action(), "E", "exit");
  // Keep the radio next to Exit so hiding the horn never moves the touch target.
  const radio = round(ICON.radio, "Cambiar estación de radio", "Next radio station", () => g.nextStation?.(), "R", "radio");
  const dial = el("", "span");
  radio.append(dial);
  radio.setAttribute("aria-keyshortcuts", "R");
  let station: string | null = null;
  let steerHold: number | undefined;
  const radioStatus = () => !prefs.sound
    ? tr("Activa el sonido para escuchar la radio", "Turn on sound to hear the radio")
    : station ?? tr("Radio apagada", "Radio off");
  function syncRadio() {
    const tuned = prefs.sound && station;
    dial.textContent = tuned ? tuned.split(" ")[0] : "Radio";
    radio.classList.toggle("tuned", !!tuned);
    radio.setAttribute("aria-description", radioStatus());
    radio.title = radio.getAttribute("aria-label") + " (R) · " + radioStatus();
  }
  g.showStation = label => {
    station = label;
    syncRadio();
    endSteeringHint();
    lane.enqueue("radio", radioStatus, 2.5);
  };
  onLang(syncRadio); g.on("sound", syncRadio);
  const dash = el("dash", "div", el("tools", "div", garage, siren, horn, radio, exit), name, speedo);
  // Thumbs.
  const pad = (cls: string, icon: string, es: string, en: string) => { const b = el("pad " + cls, "button"); b.type = "button"; b.innerHTML = icon; b.append(say(el("", "span"), es, en)); return b; };
  const jump = pad("jump", ICON.jump, "Saltar", "Jump"), run = pad("run", ICON.run, "Correr", "Run");
  const gas = pad("gas", accelerator, "Gas", "Gas"), brake = pad("brake", stopPedal, "Freno", "Brake"), drift = pad("drift", skid, "Derrape", "Drift");
  bindHold("jump",jump); bindHold("run",run);
  bindHold("gas",gas); bindHold("brake",brake); bindHold("drift",drift);
  const left = pad("turn-left", steer, "Girar a la izquierda", "Turn left"), right = pad("turn-right", steer, "Girar a la derecha", "Turn right");
  bindHold("left", left); bindHold("right", right);
  const thumbs = el("thumbs", "div", run, jump, drift, brake, gas, left, right), ghost = el("ghost", "div", el("", "i"));
  const notice = el("notice stick-hint"), goal = el("objective"), fade = el("fade");
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-atomic", "true");
  goal.setAttribute("role", "note");
  lane.mount(notice, goal);
  const dock = el("dock", "div", notice, pill);
  run.setAttribute("aria-pressed", "false");
  say(g.renderer.domElement, "Ciudad en 3D. Arrastra para mirar.", "3D city. Drag to look.", "aria-label");
  const rescue = say(el("rescue", "button"), "¿Sin salida? Volver a la calle", "Stuck? Back to the street");
  rescue.hidden = true;
  rescue.onclick = () => g.recover?.();
  let anchorX = 0, anchorZ = 0, blocked = 0, offered = 0;
  function resetOffer() { blocked = offered = 0; rescue.hidden = true; }
  g.on("teleport", resetOffer); g.on("mode", resetOffer); g.on("pause", resetOffer);
  function checkMotion(dt: number) {
    const f = g.focus, drive = g.mode === "drive";
    const trying = drive ? g.input.gas || g.input.brake : Math.abs(g.input.x)+Math.abs(g.input.y) > .36;
    if ((f.x-anchorX)**2+(f.z-anchorZ)**2 > 1.6) {
      anchorX=f.x; anchorZ=f.z; blocked=offered=0;
    } else if (trying && g.canRecover?.()) {
      if ((blocked+=dt) > 4) { offered=7; blocked=0; }
    } else blocked=0;
    const show = offered > 0 && !!g.canRecover?.();
    if (show) offered-=dt;
    if (rescue.hidden===show) rescue.hidden=!show;
  }
  hud.append(rescue,badge, bar, corner, ghost, dock, goal, dash, thumbs);
  relayNotices(hud, badge.querySelector(".txt")!, lane);
  root.append(fade);
  const syncPhoto = () => { expand(false); root.classList.toggle("shooting", g.photo); if (g.photo && document.pointerLockElement) document.exitPointerLock(); }; g.on("photo", syncPhoto);

  let lastColonia = "", lastStreet = "", lastPill = "", lastName = "", lastKmh = -1, lastGear = "", lastArc = -1, lastSiren: boolean | null = null, wait = 0;
  let moved = false, drove = false, mapped = false, moving = false, elapsed = 0, guided = false;
  let firstStep = true;
  const firstMinute = "cdmx-guide-v3";
  try { mapped = localStorage.getItem(firstMinute) === "done"; } catch { /* Session only. */ }
  function guide() {
    if (mapped || elapsed > 60) return "";
    const finger = root.classList.contains("fingers");
    if (firstStep) {
      if (!moved && !drove && elapsed < 12) return finger
        ? tr("Arrastra para caminar", "Drag to walk")
        : tr("WASD para caminar", "WASD to walk");
      firstStep = false;
      notice.classList.remove("stick-hint");
    }
    if (!drove && !controls.looked() && elapsed < 24) return finger
      ? tr("Arrastra del lado derecho para mirar", "Drag on the right to look")
      : tr("Arrastra el ratón para mirar", "Drag the mouse to look");
    if (!drove && elapsed < 40) return g.action ? "" : finger
      ? tr("Acércate a un auto y toca Subir", "Walk up to a car and tap Get in")
      : tr("Acércate a un auto y pulsa E", "Walk up to a car and press E");
    // Leave the road clear after the steering cue. The atlas tip can wait
    // until the rider gets off the bike.
    if (g.mode === "drive") return "";
    return finger ? tr("Toca el radar para abrir el mapa", "Tap the radar to open the map")
      : tr("Shift + G para ver el mapa", "Shift + G for the map");
  }
  g.on("pause", () => {
    if (prefs.modal !== "atlas") return;
    mapped = true;
    try { localStorage.setItem(firstMinute, "done"); } catch { /* Session only. */ }
  });
  g.on("teleport", lane.clearTravel);
  function syncMode() {
    root.dataset.mode = g.mode;
    root.classList.toggle("moto-pads", g.mode === "drive" && g.vehicle === "moto");
    endSteeringHint();
    if (g.mode !== "drive") { lane.dismiss("radio"); lane.dismiss("pedals"); }
    if (g.mode === "title") return;
    hud.classList.add("on");
    expand(false);
    if (g.mode === "drive" && !drove) {
      drove = true;
      lane.enqueue("pedals", () => root.classList.contains("fingers")
        ? tr("Mantén Gas", "Hold Gas")
        : tr("W o ↑ para acelerar · S o ↓ para frenar", "W or ↑ to accelerate · S or ↓ to brake"), 7);
    }
    lastName = "?";
  }
  function endSteeringHint() {
    if (steerHold === undefined) return;
    steerHold = undefined;
    notice.classList.remove("steer-hint");
    lane.dismiss("pedals");
  }
  g.on("mode", syncMode);
  g.on("vehicle", () => { lastName = "?"; });
  onLang(() => { lastPill = lastName = "?"; lane.refresh(); });

  let trip = 0;
  return {
    travel(p: Place) {
      const token = ++trip;
      a.open(""); fade.classList.add("on"); const t0 = performance.now(), quick = calm.matches ? 60 : 260;
      setTimeout(() => {
        if (token !== trip) return;
        g.emit("teleport", p);
        const here = () => { const c = g.chunks.list.get(Math.floor(p.x / 512) + "," + Math.floor(p.z / 512)); return (!!c && [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([i, j]) => g.chunks.list.has(Math.floor(p.x / 512) + i + "," + (Math.floor(p.z / 512) + j))).length >= 2) || performance.now() - t0 > 5000; };
        const poll = () => { if (token !== trip) return; if (performance.now() - t0 > quick + 450 && here()) setTimeout(() => { if (token === trip) fade.classList.remove("on"); }, 120); else setTimeout(poll, 80); }; poll();
      }, quick);
    },
    update(dt: number) {
      if (g.mode === "title") return;
      if (g.photo || prefs.modal) return;
      const active = !!(g.input.x || g.input.y || (g.mode === "drive" && Math.abs(g.speed) > .5));
      if (moving !== active) {
        moving = active;
        moved ||= active;
        if (active) expand(false);
        hud.classList.toggle("moving", active);
      }
      checkMotion(dt);
      elapsed += dt;
      // Do not explain the throttle to someone already accelerating.
      // A separate post-delivery steering cue dismisses on a steering input.
      if (steerHold === undefined && notice.dataset.kind === "pedals" &&
          (g.input.gas > 0 || g.input.brake > 0 || g.speed > 1)) lane.dismiss("pedals");
      if (guided && !g.bikeGuide && g.mode === "drive" && g.vehicle === "moto") {
        steerHold = 0;
        notice.classList.add("steer-hint");
        lane.enqueue("pedals", () => root.classList.contains("fingers")
          ? tr("Mantén para girar", "Hold to steer")
          : tr("Mantén A o D para girar", "Hold A or D to steer"), 5);
      }
      if (steerHold !== undefined) {
        steerHold = g.input.x ? steerHold + dt : 0;
        if (steerHold >= .25 || notice.dataset.kind !== "pedals") endSteeringHint();
      }
      // A normal GPS replan on a courier job may release its guide for a
      // few frames. Only the opening chapter teaches the free-roam controls.
      guided = !!g.bikeGuide && !root.classList.contains("pf-riding");
      // Cars on the adjacent lane shouldn't flash an invitation over every
      // stride or jump. Release Run to see the nearest door immediately.
      const running = g.mode === "walk" && (g.speed > 5 || g.input.jump);
      const act = g.action, keyAct = !running && g.mode === "walk" && act?.kind === "enter" ? act.name : "";
      if (keyAct !== lastPill) {
        lastPill = keyAct;
        if (pill.hidden === !!keyAct) pill.hidden = !keyAct;
        pillText.textContent = tr("Subir", act?.vehicleId === "moto" || act?.vehicleId === "ecobici" ? "Get on" : "Get in") + " · " + keyAct;
      }
      lane.tick(dt, keyAct || running ? "" : guide(), !!keyAct);
      dash.classList.toggle("fitted", !!g.instrumentCluster);
      if (g.mode === "drive") {
        const d = ((driving as any).drive ?? {}) as Drive, v = Math.round(Math.abs(g.speed) * 3.6), spec = g.vehicle ? vehicleOf(g.vehicle) : undefined;
        if (v !== lastKmh) {
          if ((v < 10) !== (lastKmh < 10)) kmh.classList.toggle("single", v < 10);
          if ((v >= 100) !== (lastKmh >= 100)) kmh.classList.toggle("three", v >= 100);
          lastKmh = v;
          kmh.textContent = String(v);
        }
        const f = Math.round(Math.min(1, v / (spec?.topKmh ?? 180)) * 200) / 200;
        if (f !== lastArc) { lastArc = f; speedo.style.setProperty("--pace", String(f)); }
        const gr = d.gear === undefined ? (g.speed < -0.3 ? "R" : "D") : d.gear < 0 ? "R" : d.gear === 0 ? "N" : String(d.gear); if (gr !== lastGear) {
          lastGear = gr;
          gear.textContent = gr;
          speedo.classList.toggle("reverse", gr === "R");
        }
        const n = g.vehicle ?? ""; if (n !== lastName) { lastName = n; name.textContent = spec?.short ?? act?.name ?? ""; speedo.style.setProperty("--tone", spec?.accent ?? "#ff2d8f"); siren.hidden = !["patrulla_ssc", "bomberos", "ambulancia"].includes(n); }
        const s = d.siren ?? prefs.siren; if (s !== lastSiren || prefs.siren !== s) { lastSiren = s; prefs.siren = s; siren.setAttribute("aria-pressed", String(s)); }
      }
      if ((wait -= dt) > 0) return; wait = 0.2;
      const { colonia: c, street: s } = g.place;
      if (lastColonia !== c) {
        lastColonia = c;
        colonia.textContent = c;
        // Only replaying an existing animation needs a layout flush.
        if (!badge.classList.contains("tick")) badge.classList.add("tick");
        else if (!calm.matches) {
          badge.classList.remove("tick"); void badge.offsetWidth; badge.classList.add("tick");
        }
      }
      if (lastStreet !== s) {
        lastStreet = s;
        road.textContent = street(s);
      }
    },
    sync: syncMode,
  };
}
function face(cls: string, bounds: string) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", bounds);
  svg.setAttribute("class", cls);
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

// Lay out the scale once. The long ticks mark eighths of the current car's
// maximum speed. Both this dial and the opening ride use the same --pace.
function roadDial() {
  const svg = face("road-dial", "0 0 210 118");
  const point = (i: number, radius: number) => {
    const a = (180 + 135 * i / 32) * Math.PI / 180;
    return `${(104 + radius * Math.cos(a)).toFixed(2)} ${(108 + radius * Math.sin(a)).toFixed(2)}`;
  };
  const rail = `M${point(0, 98)}A98 98 0 0 1 ${point(32, 98)}`;
  let ticks = "";
  for (let i = 0; i <= 32; i++) ticks += `M${point(i, 98)}L${point(i, i % 4 ? 91 : 85)}`;
  svg.innerHTML = `<g transform="translate(31 0) skewX(-16)">
    <path d="${ticks}"/><path class="rail" d="${rail}"/>
    <path class="sweep" pathLength="100" d="${rail}"/>
    <path class="needle" d="M2 108H20"/>
  </g>`;
  return svg;
}

function arc(from = 0, to = 1) {
  const p = (t: number) => { const q = ((144 + 252 * t) * Math.PI) / 180; return `${(70 + 57.14 * Math.cos(q)).toFixed(2)} ${(66 + 57.14 * Math.sin(q)).toFixed(2)}`; };
  return `${p(from)}A57.14 57.14 0 ${(to - from) * 252 > 180 ? 1 : 0} 1 ${p(to)}`;
}
