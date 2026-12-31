import type { Destination, NavigationSnapshot, Navigator, Point } from "../core/navigation";
import type { Game } from "../core/types";
import { Vector3 } from "three";
import { el } from "../ui/dom";
import { stories } from "../v2/missions/stories";
import { line } from "./copy";
import { arrows, metres } from "./hud";
import { FOTO_ROMA } from "./route";
import "./contact-gps.css";

// Only journal pins have these exact IDs. An active story uses numbered
// stops and has its own UI, even when it visits the same street.
const contacts = new Set(stories.map(s => "story-" + s.id));
contacts.add(FOTO_ROMA.id);

// The last stretch across a plaza is a bearing relative to the camera,
// not a command to turn at a junction. Name what the arrow points to.
const bearings = {
  es: ["Al frente", "Adelante a la derecha", "A la derecha", "Atrás a la derecha",
    "Atrás", "Atrás a la izquierda", "A la izquierda", "Adelante a la izquierda"],
  en: ["Ahead", "Ahead on the right", "On the right", "Behind on the right",
    "Behind", "Behind on the left", "On the left", "Ahead on the left"],
};

/** Share the location badge's safe area and the mission offer's visibility
 * rules. The radar keeps the trip total, this cue shows the next maneuver. */
export function createContactGps(g: Game, nav: Navigator, busy: () => boolean) {
  const badge = document.querySelector<HTMLElement>("#ui .hud > .badge")!;
  const icon = el("", "i"), instruction = el("", "strong"), detail = el("", "small"), name = el("", "span");
  icon.setAttribute("role", "img");
  const cue = el("pt-contact", "div", el("", "div", icon, instruction, detail), name);
  cue.hidden = true;
  badge.append(cue);
  let last: NavigationSnapshot | undefined, language = g.lang;
  let glyph = "", caption = "", bearing: number | undefined;
  let shownMetres = -1, measurement = "";
  const view = new Vector3();

  function measure(distance: number) {
    const rounded = Math.round(distance);
    if (rounded !== shownMetres) measurement = metres(shownMetres = rounded);
    return measurement;
  }

  function show(destination: Destination, direction: keyof typeof arrows, label: string, text: string, extra = "") {
    if (cue.hidden) {
      badge.classList.add("pt-routing");
      cue.hidden = false;
    }
    if (glyph !== direction) {
      glyph = direction;
      icon.innerHTML = arrows[direction];
    }
    if (caption !== label) icon.setAttribute("aria-label", caption = label);
    if (instruction.textContent !== text) instruction.textContent = text;
    if (detail.textContent !== extra) detail.textContent = extra;
    if (name.textContent !== destination.name) name.textContent = destination.name;
  }

  function onFoot(destination: Destination, target: Point, gap: number) {
    last = undefined;
    g.camera.getWorldDirection(view);
    const toward = Math.atan2(target.x - g.focus.x, target.z - g.focus.z);
    const angle = (Math.round((Math.atan2(view.x, view.z) - toward) * 180 / Math.PI) + 360) % 360;
    if (bearing !== angle) {
      icon.style.transform = "rotate(" + angle + "deg)";
      bearing = angle;
    }
    const label = bearings[g.lang][Math.round(angle / 45) % 8];
    const en = g.lang === "en";
    if (g.mode === "drive") {
      const bike = g.vehicle === "moto" || g.vehicle === "ecobici";
      const exit = en ? (bike ? "Get off" : "Get out") : "Bájate";
      const action = g.speed > 2 ? (en ? "Pull over" : "Oríllate") : exit;
      show(destination, "straight", label, action, measure(gap));
    } else {
      show(destination, "straight", label, measure(gap), en ? "on foot" : "a pie");
    }
  }

  function hide() {
    if (cue.hidden) return;
    cue.hidden = true;
    badge.classList.remove("pt-routing");
    last = undefined;
  }

  function update() {
    const snapshot = nav.snapshot, { destination, nextTurn, route } = snapshot;
    if (!destination?.id || !contacts.has(destination.id) || g.mode === "title" || g.photo || g.paused || busy()) return hide();
    if (destination.id === FOTO_ROMA.id) {
      // Routing across the divided block can send a bike on a 300 m loop.
      const gap = Math.hypot(FOTO_ROMA.x - g.focus.x, FOTO_ROMA.z - g.focus.z);
      if (gap < 16) return onFoot(destination, FOTO_ROMA, gap);
    }
    if (!route || !nextTurn || snapshot.status !== "active") return hide();
    if (last === snapshot && language === g.lang) return;

    // walkingM only describes the link *to* the first road. At the other
    // end the navigator switches to a direct distance inside the approach.
    if (snapshot.walkingM !== undefined) return onFoot(destination, route.points[0], snapshot.walkingM);
    if (route.distanceM - snapshot.progressM < 30) {
      const end = route.points[route.points.length - 1];
      const gap = Math.hypot(end.x - destination.x, end.z - destination.z);
      if (gap > 43 && snapshot.remainingM <= gap + 30) return onFoot(destination, destination, snapshot.remainingM);
    }
    if (bearing !== undefined) {
      icon.style.removeProperty("transform");
      bearing = undefined;
    }
    language = g.lang;
    last = snapshot;
    const direction = nextTurn.direction === "straight" && snapshot.remainingM < 60
      ? "finish" : nextTurn.direction === "u-turn" ? "back" : nextTurn.direction;
    const amount = Math.round(nextTurn.distanceM);
    show(destination, direction, line(direction, language),
      amount <= 8 ? (language === "es" ? "Ahora" : "Now") : measure(amount));
  }

  return { update, dispose() { hide(); cue.remove(); } };
}
