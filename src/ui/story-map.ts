// Loaded on demand by the Atlas. The street invitation still owns starting,
// continuing and scoring a story. The map only gets the player to its start.
import type { Game, Place } from "../core/types";
import { stories, type Story } from "../v2/missions/stories";
import { ICON, el, onLang, round, say, tr } from "./dom";
import type { MapActivity, View } from "./map";

const mint = "#ffc647";

function startOf({ id, start, title, area, stops }: Story): Place {
  return { id: "story-start-" + id, ...start, ...title, sub: area,
    heading: Math.atan2(stops[0].x - start.x, stops[0].z - start.z) };
}

type Reserve = (x: number, y: number, halfWidth: number, halfHeight: number) => boolean;
type Entry = Pick<Story, "area" | "character" | "title" | "invitation"> & { start: Place; activity?: MapActivity };
type Point = { x: number; y: number };
type Marker = Point & { story: Entry; label?: Point & { width: number } };

// Search nearest first, with fixed tie breaks independent of selection and
// heading. Reuse the offsets across pans. Only a successful reserve
// claims space in the Atlas, which also knows about the player and zoom UI.
const offsets: Point[] = [];
for (let y = -160; y <= 160; y += 8) for (let x = -160; x <= 160; x += 8) {
  if (x * x + y * y <= 160 ** 2) offsets.push({ x, y });
}
offsets.sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y);

export function createStoryMap(g: Game, side: HTMLElement, activities: MapActivity[], actions: {
  switchLayer: (missions: boolean) => void;
  focus: (story: Entry) => void;
  route: (place: Place) => void;
  travel: (place: Place) => void;
}) {
  const entries: Entry[] = stories.map(s => ({ ...s, start: startOf(s) }));
  for (const activity of activities) {
    const { area, character, invitation, startInfo } = activity;
    entries.push({ area, character, invitation, title: startInfo, start: startInfo, activity });
  }
  const places = say(el("destinations", "button"), "Destinos", "Destinations");
  const missions = el("missions", "button", el("", "i"), say(el("", "span"), "Misiones · " + entries.length, "Missions · " + entries.length));
  const layers = el("map-layers", "div", places, missions);
  const list = el("story-list"), heading = el("", "small"), name = el("", "strong"), hint = el("");
  list.setAttribute("role", "group");
  say(list, "Misiones", "Missions", "aria-label");
  say(list, "Usa las flechas para cambiar de misión.", "Use arrow keys to change missions.", "aria-description");
  const previous = round(ICON.back, "Misión anterior", "Previous mission", null);
  const next = round(ICON.back, "Misión siguiente", "Next mission", null);
  const strip = el("story-strip", "div", previous, list, next);
  const travel = el("atlas-go", "button");
  const gps = say(el("gps-route", "button"), "Marcar ruta", "Set route");
  const copy = el("", "div", heading, name, hint);
  copy.setAttribute("aria-live", "polite");
  copy.setAttribute("aria-atomic", "true");
  const panel = el("story-panel", "div", strip, el("story-detail", "div", copy, el("story-actions", "div", travel, gps)));
  side.querySelector(".head")!.after(layers);
  side.append(panel);
  for (const b of [places, missions, travel, gps]) b.type = "button";
  places.onclick = () => actions.switchLayer(false);
  missions.onclick = () => actions.switchLayer(true);
  const distance = (s: Entry) => Math.hypot(s.start.x - g.focus.x, s.start.z - g.focus.z);
  const nearest = () => entries.reduce((a, b) => distance(a) <= distance(b) ? a : b);
  let selected = nearest();
  g.on("teleport", () => { selected = nearest(); });
  travel.onclick = () => {
    readStrip();
    if (selected.activity) {
      if (selected.activity.canStart()) void selected.activity.start();
    } else actions.travel(selected.start);
  };
  gps.onclick = () => { readStrip(); actions.route(selected.start); };
  const choices = entries.map((story, i) => {
    const title = say(el("", "b"), story.title.es, story.title.en), range = el("", "span");
    const count = el("", "i", (i + 1) + " / " + entries.length);
    const button = el("story-choice", "button", count, el("", "div", story.area, title), range);
    button.type = "button";
    button.onclick = () => { select(story); actions.focus(story); };
    list.append(button);
    return { story, button, range };
  });
  function refresh() {
    travel.disabled = !!selected.activity && !selected.activity.canStart();
    travel.textContent = !selected.activity ? tr("Ir ahora", "Go now") :
      travel.disabled ? tr("Baja del vehículo", "Get out first") : tr("Ver misión", "View mission");
    name.textContent = selected.title[g.lang];
    hint.textContent = selected.invitation[g.lang];
    heading.textContent = selected.character;
    for (const { story, button, range } of choices) {
      const d = distance(story);
      range.textContent = d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km";
      button.tabIndex = story === selected ? 0 : -1;
      button.setAttribute("aria-label", story.area + " · " + story.title[g.lang] + " · " + range.textContent);
      button.setAttribute("aria-pressed", String(story === selected));
    }
    for (const button of [travel, gps])
      button.setAttribute("aria-label", button.textContent + " · " + name.textContent);
  }
  onLang(refresh);
  // On a phone a single entire stop fills the aperture between the arrows.
  // Keep it aligned through a layer switch or a portrait/landscape rotation.
  function align() {
    choices[entries.indexOf(selected)].button.scrollIntoView({ block: "nearest", inline: "center" });
  }
  function select(story: Entry) {
    selected = story;
    refresh();
    align();
  }
  function step(index: number, focus = false) {
    const item = choices[(index + entries.length) % entries.length];
    item.button.click();
    if (focus) item.button.focus({ preventScroll: true });
  }
  previous.onclick = () => step(entries.indexOf(selected) - 1);
  next.onclick = () => step(entries.indexOf(selected) + 1);
  list.addEventListener("keydown", e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const at = choices.findIndex(item => item.button === e.target);
    if (at < 0) return;
    let index: number;
    switch (e.key) {
      case "ArrowLeft": case "ArrowUp": index = at - 1; break;
      case "ArrowRight": case "ArrowDown": index = at + 1; break;
      case "Home": index = 0; break;
      case "End": index = entries.length - 1; break;
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
    step(index, true);
  });
  // Let the browser handle momentum and snapping. Only the settled slide
  // changes the map. Tapping an action during a fling takes the centre one.
  function readStrip() {
    if (panel.hidden || !list.clientWidth || list.scrollWidth <= list.clientWidth + 1) return;
    const index = Math.round(list.scrollLeft * entries.length / list.scrollWidth);
    if (entries[index] && entries[index] !== selected) step(index, list.contains(document.activeElement));
  }
  if ("onscrollend" in document.documentElement) list.addEventListener("scrollend", readStrip);
  else {
    let pending: number;
    list.addEventListener("scroll", () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(readStrip, 120);
    });
  }

  // On a tall phone the cluster fits below the controls. Otherwise leave
  // extra room on their side of the map, plus half a label at either edge.
  const xs = entries.map(s => s.start.x), zs = entries.map(s => s.start.z);
  const west = Math.min(...xs), east = Math.max(...xs), north = Math.min(...zs), south = Math.max(...zs);
  function overview(v: View, controlsRight: boolean) {
    if (!(v.w > 0 && v.h > 0 && Number.isFinite(v.w + v.h))) return;
    const extra = controlsRight && v.h > 480 ? 0 : 58;
    v.scale = Math.max(.01, Math.min((v.w - 100 - extra) / (east - west), (v.h - 100) / (south - north)));
    v.x = (west + east) / 2 + (controlsRight ? extra : -extra) / (2 * v.scale);
    const above = (v.h - (south - north) * v.scale) / 2;
    v.z = (north + south) / 2 + Math.min(v.h * .12, Math.max(0, above - 200)) / v.scale;
  }

  const pins: Marker[] = [];
  function draw(c: CanvasRenderingContext2D, sx: (x: number) => number, sy: (z: number) => number, reserve: Reserve) {
    pins.length = 0;
    const { width, height } = c.canvas.getBoundingClientRect();
    if (width < 46 || height < 46) return;
    c.save();
    c.lineWidth = 3;
    c.font = "600 16px Barlow Condensed, sans-serif";
    function near(u: number, v: number, w: number, h: number) {
      for (const d of offsets) {
        const x = u + d.x, y = v + d.y;
        if (reserve(x, y, w, h)) return { x, y };
      }
    }
    function connect(x: number, y: number, to: Point) {
      c.strokeStyle = mint; c.beginPath(); c.moveTo(x, y); c.lineTo(to.x, to.y); c.stroke();
    }
    // Claim unobstructed starts first, so displaced badges cannot push other
    // missions off their own coordinates. Paint in catalogue order.
    const visible = [];
    for (const story of entries) {
      const u = sx(story.start.x), v = sy(story.start.z);
      if (!(u >= 0 && u < width && v >= 0 && v < height)) continue;
      visible.push({ story, u, v, fixed: reserve(u, v, 22, 22) });
    }
    for (const { story, u, v, fixed } of visible) {
      const badge = fixed ? { x: u, y: v } : near(u, v, 22, 22);
      if (!badge) continue;
      if (!fixed) connect(u, v, badge);
      pins.push({ story, ...badge });
    }
    // Give the selected name first choice, without moving its neighbours.
    function label(pin: Marker) {
      const { x, y, story } = pin, w = c.measureText(story.area).width / 2 + 8;
      let pos = [{ x, y: Math.min(height - 13, y + 36) }, { x, y: Math.max(13, y - 36) },
        { x: x + w + 24, y }, { x: x - w - 24, y }].find(p => reserve(p.x, p.y, w, 12));
      if (!pos && story === selected) {
        pos = near(x, y, w, 13);
        if (pos) connect(x, y, pos);
      }
      if (pos) pin.label = { ...pos, width: w };
    }
    const current = pins.find(p => p.story === selected);
    if (current) label(current);
    for (const pin of pins) if (pin !== current) label(pin);
    for (const pin of pins) {
      const { x, y, story } = pin, active = story === selected;
      const dark = "#092d2b";
      c.fillStyle = mint; c.strokeStyle = dark;
      c.beginPath(); c.arc(x, y, 13, 0, Math.PI * 2); c.fill(); c.stroke();
      if (active) {
        c.strokeStyle = "#fff"; c.beginPath(); c.arc(x, y, 16.5, 0, Math.PI * 2); c.stroke();
      }
      c.fillStyle = dark; c.beginPath(); c.moveTo(x - 4, y - 6); c.lineTo(x + 7, y); c.lineTo(x - 4, y + 6); c.fill();
      if (!pin.label) continue;
      const { x: lx, y: ly, width: w } = pin.label;
      c.fillStyle = active ? mint : dark; c.beginPath(); c.roundRect(lx - w, ly - 12, w * 2, 24, 8); c.fill();
      c.fillStyle = active ? dark : "#fff"; c.fillText(story.area, lx, ly + 1);
    }
    c.restore();
  }

  return {
    layers, overview, draw, select, align,
    setLayer(active: boolean) {
      panel.hidden = !active;
      places.setAttribute("aria-pressed", String(!active));
      missions.setAttribute("aria-pressed", String(active));
      pins.length = 0;
      if (active) select(selected);
    },
    hit(x: number, y: number) {
      return pins.find(p => Math.hypot(x - p.x, y - p.y) <= 22 ||
        (p.label && Math.abs(y - p.label.y) <= 12 && Math.abs(x - p.label.x) <= p.label.width))?.story;
    },
  };
}
