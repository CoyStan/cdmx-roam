// The City Atlas: the whole corridor as one vector map, plus the places to jump to.
import { PLACES } from "../core/config";
import { NW, SE, corridor } from "../core/region";
import type { Game, Place } from "../core/types";
import { createRouteControls, spotOf, type LandmarkMarker } from "../v2/gameplay/cdmx_landmark_passport";
import { atlasSign, turnSign } from "./atlas-signs";
import "./atlas.css";
// Keep the layer styles with the atlas. A separate CSS preload can send
// a failed modulepreload twice before our explicit retry even runs.
import "./story-map.css";
import { withRetry } from "../core/retry";
import { STUDIO_DOOR } from "../turno/route";
import { readShift } from "../turno/save";
import { ICON, el, onLang, round, say, tr } from "./dom";
import { arrow, diamond, mapInterval, type City } from "./map";
import type { Discoveries } from "./discoveries";
import type { Actions } from "./state";

// Start at the real site. If the player's arrow covers Foto Roma, put
// its camera towards the open southeast, clear of the Reforma cluster.
const cameraOffsets = [[30,32],[24,38],[34,24],[38,18],[38,12],[38,5],[34,0],[0,44]];
const badgeOffsets: [number, number][] = [];
for (const distance of [10,16,22,28,34,40,46,54,64,80,96,120,144]) {
  for (let i=0;i<16;i++) {
    const a=i*Math.PI/8;
    badgeOffsets.push([Math.round(Math.cos(a)*distance), Math.round(Math.sin(a)*distance)]);
  }
}
const green = "#153334", dark = "#092d2b", paper = "#f7f0db", brick = "#bf391f", amber = "#ffc647";
// Only on the small-scale map. Keep the names locals use, with the full
// title available in the directory and when selecting a marker.
const indexNames: Record<string,string> = {
  angel:"Ángel", torres:"Torres de Reforma", chapultepec:"Chapultepec",
  revolucion:"Revolución", bellasartes:"Bellas Artes", polanco:"Soumaya", coyoacan:"Coyoacán",
};
function numberStamp(c: CanvasRenderingContext2D, x: number, y: number, number: number, radius: number, selected: boolean, hover: boolean) {
  c.save();
  c.translate(x,y);
  c.beginPath(); c.arc(0,0,radius,0,2*Math.PI);
  c.lineWidth=3; c.strokeStyle=paper; c.stroke();
  c.fillStyle=selected?brick:hover||!number?amber:dark; c.fill();
  if (hover) { c.strokeStyle=dark; c.lineWidth=1.4; c.stroke(); }
  c.fillStyle=hover&&!selected?green:paper;
  if (number) {
    c.font="700 "+Math.min(16,radius+2.5)+"px Barlow Condensed, sans-serif";
    c.fillText(String(number).padStart(2,"0"),0,.75);
  } else {
    // Foto Roma has a camera rather than a number. Keep the bright sign
    // and the three-part lens legible even in the Reforma cluster.
    const ink=selected?paper:dark;
    c.strokeStyle=ink; c.lineWidth=1.8; c.stroke();
    c.fillStyle=ink;
    c.beginPath(); c.roundRect(-9,-4,18,11,2); c.fill(); c.fillRect(-5,-6,9,3);
    c.beginPath(); c.arc(0,1,3.45,0,2*Math.PI); c.lineWidth=1.8; c.strokeStyle=selected?brick:amber; c.stroke();
  }
  c.restore();
}
function north(c:CanvasRenderingContext2D,x:number,y:number) {
  c.save();c.translate(x,y);
  c.fillStyle=dark; c.font="700 15px Barlow Condensed, sans-serif";c.fillText("N",0,-28);
  c.strokeStyle=green;c.lineWidth=1.15;
  c.beginPath();c.arc(0,0,14,0,2*Math.PI);c.stroke();
  for(let i=0;i<8;i++) {
    c.beginPath();c.moveTo(0,9);c.lineTo(0,i%2?14:19);c.stroke();
    c.rotate(Math.PI/4);
  }
  c.beginPath();c.moveTo(0,-20);c.lineTo(-6,11);c.lineTo(0,6);c.lineTo(6,11);c.closePath();
  c.fillStyle=brick;c.fill();
  c.beginPath();c.moveTo(0,-20);c.lineTo(0,6);c.lineTo(6,11);c.closePath();
  c.fillStyle=dark;c.fill();
  c.restore();
}
function scaleRule(c:CanvasRenderingContext2D,x:number,y:number,meters:number,width:number) {
  c.save();c.translate(x,y);
  c.fillStyle=dark;c.fillRect(0,0,width,5);
  c.fillStyle=paper;
  for (let i=1;i<4;i+=2)c.fillRect(width*i/4,1,width/4-1,3);
  c.fillStyle=dark;c.font="600 14px Barlow Condensed, sans-serif";
  c.textAlign="left";c.fillText("0",0,-10);
  c.textAlign="right";c.fillText(meters>=1000?meters/1000+" km":meters+" m",width,-10);
  c.restore();
}

export function createAtlas(g: Game, a: Actions, city: City, root: HTMLElement, discoveries: Discoveries, go: (p: Place) => void) {
  const box = el("sheet atlas"), canvas = el("chart", "canvas"), c = canvas.getContext("2d", { alpha: false })!, side = el("side"), grid = el("cards");
  box.hidden = true; box.setAttribute("aria-modal", "true"); box.setAttribute("role", "dialog"); say(box, "Atlas de la ciudad", "City atlas", "aria-label");
  const gps = createRouteControls(root, tr);
  say(canvas, "Mapa de la ciudad", "City map", "aria-label");
  const legend = el("atlas-legend","div",say(el("", "span"),"Ver en el mapa","Show on map"),el("","span","GPS"));
  const close = round(ICON.close, "Cerrar", "Close", () => a.open("atlas"), "", "x");
  const fold = el("atlas-fold", "button", say(el("", "span"), "Índice", "Index"), el("", "i"));
  fold.type = "button";
  fold.setAttribute("aria-expanded", "true");
  const head = el("head", "div", el("", "div", el("", "h2", "Ciudad de México"), gps.bar), close, fold);
  const folded = () => box.classList.contains("folded");
  function foldLabel() {
    const text = folded() ? tr("Abrir índice", "Open index") : tr("Ocultar índice", "Hide index");
    fold.setAttribute("aria-label", text);
    fold.title = text;
  }
  function foldIndex(hide: boolean) {
    if (hide === folded()) return;
    box.classList.toggle("folded", hide);
    fold.setAttribute("aria-expanded", String(!hide));
    foldLabel();
    hot = null;
    fingers.clear();
    resize();
  }
  fold.onclick = () => foldIndex(!folded());
  gps.bar.addEventListener("click", e => {
    if (!e.detail && e.target instanceof HTMLButtonElement) close.focus({ preventScroll:true });
  });
  function route(p: Place) {
    gps.start({ id: p.id, name: tr(p.es, p.en), x: p.x, z: p.z });
    a.open("");
  }
  function placeCard(p: Place, number?: number) {
    const b = el("card", "button"); b.type = "button";
    const cut = el("atlas-sign","i");
    cut.innerHTML = atlasSign(p.id);
    const code = el("atlas-id","span",number ? String(number).padStart(2,"0") : "");
    code.setAttribute("aria-hidden","true");
    const label = el("cap", "div", say(el("", "b"), p.es, p.en), el("", "span", p.sub));
    b.append(code, cut, label);
    say(b, "Ver en el mapa · " + p.es, "Show on map · " + p.en, "aria-label");
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-controls", "atlas-target");
    b.onclick = e => {
      if (box.hidden || !city.ready || folded()) return;
      select(p, b);
      // Key presses move straight to the two actions. Touch and mouse
      // can continue browsing the list in its current position.
      if (!e.detail) travel.focus({ preventScroll:true });
    };
    const start = el("gps-route", "button");
    start.type = "button";
    start.innerHTML = turnSign;
    start.onclick = () => route(p);
    for (const attr of ["aria-label", "title"])
      say(start, "Marcar ruta · " + p.es, "Set route · " + p.en, attr);
    const item = el("atlas-place", "div", b, start);
    item.dataset.place = p.id;
    const light = () => { hot = p; paint(); };
    const clear = () => { if (hot === p) { hot = null; paint(); } };
    item.addEventListener("pointerenter", light); item.addEventListener("pointerleave", clear);
    item.addEventListener("focusin", light); item.addEventListener("focusout", clear);
    return item;
  }
  PLACES.forEach((p, i) => grid.append(placeCard(p, i + 1)));
  let studio: HTMLDivElement | undefined, unlocked = false;
  // Atlas can be constructed before the very first shift. Recheck once
  // per opening, independent of how often the player moves the map.
  function refreshStudio() {
    const hasRun = readShift().runs > 0;
    if (hasRun === unlocked) return;
    unlocked = hasRun;
    if (unlocked) {
      studio ??= placeCard(STUDIO_DOOR);
      grid.append(studio);
    } else {
      studio?.remove();
      if (hot === STUDIO_DOOR) hot = null;
    }
  }
  const { toggle } = discoveries;
  // Tab moves between the two actions and out of the directory. Arrow
  // keys move through places without initiating a trip or setting a route.
  // Enter at the nearest end until the player has focused a specific row.
  grid.setAttribute("role", "group");
  say(grid, "Destinos", "Destinations", "aria-label");
  say(grid, "Usa ↑ y ↓ para cambiar de destino. Usa ← y → para ver el lugar o marcar ruta.",
    "Use ↑ and ↓ to change destinations. Use ← and → to preview or set a route.", "aria-description");
  function stops(row?: Element) {
    const first = grid.firstElementChild?.firstElementChild, last = grid.lastElementChild?.lastElementChild;
    for (const b of grid.querySelectorAll("button")) {
      const inRow = row ? b.parentElement === row : b === first || b === last;
      b.tabIndex = inRow ? 0 : -1;
    }
  }
  grid.addEventListener("focusin", e => {
    if (e.target instanceof HTMLButtonElement) stops(e.target.parentElement!);
  });
  grid.addEventListener("keydown", e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || !(e.target instanceof HTMLButtonElement)) return;
    const row = e.target.parentElement!;
    let dest: Element | null = row, route = e.target.classList.contains("gps-route");
    switch (e.key) {
      case "ArrowDown": dest = row.nextElementSibling ?? grid.firstElementChild; break;
      case "ArrowUp": dest = row.previousElementSibling ?? grid.lastElementChild; break;
      case "Home": dest = grid.firstElementChild; break;
      case "End": dest = grid.lastElementChild; break;
      case "ArrowLeft": route = false; break;
      case "ArrowRight": route = true; break;
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
    dest?.querySelector<HTMLButtonElement>(route ? ".gps-route" : ".card")?.focus();
  });
  toggle.addEventListener("click", () => {
    a.open("");
    root.querySelector<HTMLButtonElement>(".passport-entry")?.click();
  });
  side.append(head, legend, grid, toggle);
  box.addEventListener("keydown", event => {
    // Holding Enter while previewing must not confirm travel after focus
    // moves. The zoom controls intentionally support key repeat.
    if (event.repeat && event.key === "Enter" && !(event.target as Element).closest(".zoomers")) {
      event.preventDefault();
      return;
    }
    if (event.key === "Escape" && !target.hidden) {
      event.stopPropagation();
      event.preventDefault();
      dismiss.click();
      return;
    }
    if (event.code !== "Tab") return;
    const buttons = [...box.querySelectorAll("button")].filter(b => b.tabIndex >= 0 && !b.disabled && b.offsetParent);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    const next = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
    buttons[next]?.focus();
  });
  // A keyboard user can press Enter repeatedly to zoom. The default round
  // HUD action blurs on activation, which would strand focus behind the map.
  const zoomIn = round('<span class="sign">+</span>', "Acercar", "Zoom in", null);
  const zoomOut = round('<span class="sign">−</span>', "Alejar", "Zoom out", null);
  const here = round(ICON.locate, "Dónde estoy", "Where am I", null);
  zoomIn.onclick = () => zoom(1.5);
  zoomOut.onclick = () => zoom(1 / 1.5);
  here.onclick = () => { previousView = undefined; focusAt(g.focus, .55); };
  type Spot = Place | LandmarkMarker;
  let selected: Place | null = null, pin: Spot | null = null;
  const name = el("", "b");
  name.setAttribute("aria-live", "polite");
  const travel = say(el("atlas-go", "button"), "Ir ahora", "Go now");
  const directions = say(el("gps-route", "button"), "Marcar ruta", "Set route");
  travel.type = directions.type = "button";
  travel.addEventListener("click", () => { if (selected) go(selected); });
  directions.addEventListener("click", () => { if (selected) route(selected); });
  const dismiss = round(ICON.close, "Cerrar destino", "Dismiss destination", null);
  let origin: HTMLButtonElement | undefined;
  dismiss.onclick = e => {
    const back = origin && !folded() ? origin : close;
    select(null);
    if (!e.detail) back.focus();
  };
  const target = el("atlas-target", "div", name, travel, directions, dismiss);
  target.id = "atlas-target";
  function refreshSelection() {
    target.hidden = !selected;
    name.textContent = selected ? tr(selected.es, selected.en) : "";
    for (const card of grid.querySelectorAll(".card"))
      card.setAttribute("aria-pressed", String(card.parentElement?.dataset.place === selected?.id));
    if (selected) {
      travel.title = tr("Ir ahora · ", "Go now · ") + name.textContent;
      directions.title = tr("Marcar ruta · ", "Set route · ") + name.textContent;
      travel.setAttribute("aria-label", travel.title);
      directions.setAttribute("aria-label", directions.title);
    }
    paint();
  }
  // A directory preview shows nearby streets. Dismissing it returns to
  // the previous overview or manual zoom, unless the player moved the map.
  let previousView: Pick<typeof placesView, "x"|"z"|"scale"|"manualScale"> | undefined;
  function select(spot: Spot | null, from?: HTMLButtonElement) {
    origin = from;
    pin = spot;
    selected = spot && spotOf(g, spot);
    refreshSelection();
    if (selected && from) {
      const { x, z, scale, manualScale } = v;
      previousView ??= { x, z, scale, manualScale };
      focusAt(selected, .32);
    } else if (!spot && previousView) {
      Object.assign(placesView, previousView);
      previousView = undefined;
      resize();
    }
  }
  target.hidden = true;
  box.append(canvas, el("zoomers", "div", zoomIn, zoomOut, here), target, side); root.append(box);

  // Keep the chosen scale independent of the minimum for any one layout.
  // Zero requests the layer's overview, including after a hidden resize.
  const placesView = { x: 0, z: 0, w: 0, h: 0, scale: .2, manualScale: 0 };
  let v = placesView, hot: Place | null = null, dirty = false, fresh = true, dpr = 1;
  let storyMap: ReturnType<typeof import("./story-map").createStoryMap> | undefined;
  let retry: HTMLButtonElement | undefined;
  const paint = () => { if (dirty || box.hidden) return; dirty = true; requestAnimationFrame(draw); };
  const fit = () => {
    const panel = side.getBoundingClientRect(), below = panel.width >= box.clientWidth - 1;
    dpr = Math.min(2, devicePixelRatio || 1);
    v.w = Math.max(1, box.clientWidth - (below || folded() ? 0 : panel.width));
    v.h = Math.max(1, box.clientHeight - (below ? panel.height : 0));
    canvas.style.width = v.w + "px"; canvas.style.height = v.h + "px";
    target.style.setProperty("--map-w", v.w + "px");
    box.style.setProperty("--map-h", v.h + "px");
    const width = Math.round(v.w * dpr), height = Math.round(v.h * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    return below;
  };
  const least = () => {
    const [x0, z0, x1, z1] = city.bounds;
    return city.ready ? .91 * Math.min(v.w / (x1 - x0), v.h / (z1 - z0)) : .02;
  };
  function show() {
    if (box.hidden || !city.ready) return;
    if (fresh) {
      // Cancelling GPS can resize the panel even while the import is pending.
      new ResizeObserver(resize).observe(side);
      fresh = false;
    }
    v.x = g.focus.x; v.z = g.focus.z;
    if (storyMap) {
      storyMap.layers.hidden = !available();
      box.classList.toggle("layered", !storyMap.layers.hidden);
    } else if (!retry && available()) {
      const button = retry = el("missions-retry", "button");
      button.type = "button";
      button.setAttribute("aria-live", "polite");
      button.onclick = () => void loadStories(button);
      head.after(el("atlas-pending", "div", button));
      void loadStories(button);
    }
    resize();
  }
  function available() {
    // A host without the busy callback still has the mission ticket and
    // pause menu. The latter stays accurate while the ticket is suspended.
    return !box.hidden && !city.pins && !root.classList.contains("fv-on") &&
      !(city.missionBusy?.() ?? root.querySelector(".ms:not([hidden],[data-state=offer]), .ms-menu > button:first-of-type[hidden]"));
  }
  function focusAt(point: { x: number; z: number }, scale: number) {
    v.x = point.x; v.z = point.z; v.scale = Math.max(scale, v.scale);
    keep(); v.manualScale = v.scale; paint();
  }
  function switchLayer(active: boolean) {
    if (!storyMap || (active && !available())) return;
    hot = null; select(null);
    legend.hidden = toggle.hidden = grid.hidden = active;
    storyMap.setLayer(active);
    v = active ? { ...placesView, manualScale: 0 } : placesView;
    resize();
  }
  function labelRetry() {
    if (retry) retry.textContent = retry.ariaDisabled === "true"
      ? tr("Cargando misiones…", "Loading missions…") : tr("Misiones · Reintentar", "Missions · Retry");
  }
  function clearRetry() {
    retry?.parentElement?.remove();
    retry = undefined;
  }
  async function loadStories(button: HTMLButtonElement) {
    // Each opening owns a different button. A closed Atlas must neither
    // retry after the delay nor install a stale result on a later opening.
    const current = () => button === retry && available();
    if (!current() || button.ariaDisabled === "true") return;
    button.ariaDisabled = "true";
    labelRetry();
    try {
      const module = await withRetry(async () => current() ? import("./story-map") : null, { delays: [350] });
      if (module && current()) {
        storyMap = module.createStoryMap(g, side, city.activities, {
          switchLayer,
          focus({ start }) { focusAt(start, .35); },
          route(p) { if (available()) route(p); },
          travel(p) { if (available()) go(p); },
        });
        storyMap.setLayer(false);
        box.classList.add("layered");
        if (document.activeElement === button) storyMap.layers.querySelector<HTMLButtonElement>(".missions")?.focus({ preventScroll: true });
      }
    } catch (error) {
      if (current()) {
        console.warn("Atlas missions", error);
        button.ariaDisabled = "false";
        labelRetry();
        return;
      }
    }
    if (button !== retry) return;
    clearRetry();
    resize();
  }
  function keep() { const [x0, z0, x1, z1] = city.bounds; v.scale = Math.max(least(), Math.min(3.2, v.scale)); v.x = Math.max(x0, Math.min(x1, v.x)); v.z = Math.max(z0, Math.min(z1, v.z)); }
  function centerCity() {
    const [x0, z0, x1, z1] = city.bounds;
    v.scale = least(); v.x = (x0 + x1) / 2; v.z = (z0 + z1) / 2;
  }
  function zoom(k: number, px = v.w / 2, py = v.h / 2) {
    previousView = undefined;
    const wx = v.x + (px - v.w / 2) / v.scale, wz = v.z + (py - v.h / 2) / v.scale;
    v.scale *= k; keep();
    v.x = wx - (px - v.w / 2) / v.scale; v.z = wz - (py - v.h / 2) / v.scale;
    v.manualScale = v.scale;
    if (v === placesView && v.scale <= least() * 1.0001) {
      v.manualScale = 0;
      centerCity();
    }
    keep(); paint();
  }
  let spots: { x: number; y: number; place: Spot }[] = [];
  const placeLabels: {x:number;y:number;w:number;place:Spot}[] = [];
  function draw() {
    dirty = false; if (box.hidden || !city.ready) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    city.draw(c, v, v.scale > .5, true);
    const sx = (x: number) => (x - v.x) * v.scale + v.w / 2;
    const sy = (z: number) => (z - v.z) * v.scale + v.h / 2;
    const taken: [number, number, number, number][] = [];
    const free = (x: number, y: number, w: number, h: number) => {
      if (x - w < 1 || y - h < 1 || x + w > v.w - 1 || y + h > v.h - 1) return false;
      // Round mission badges and the player can sit diagonally adjacent
      // even when the corners of their bounding boxes overlap.
      if (taken.some(([tx, ty, tw, th]) => w === h && tw === th
        ? Math.hypot(tx - x, ty - y) < tw + w
        : Math.abs(tx - x) < tw + w && Math.abs(ty - y) < th + h)) return false;
      taken.push([x, y, w, h]);
      return true;
    };
    const text = (s:string,x:number,y:number,fill:string) => {
      c.lineJoin="round";c.lineWidth=4;c.strokeStyle=paper;c.strokeText(s,x,y);
      c.fillStyle=fill;c.fillText(s,x,y);
    };
    c.textAlign="center"; c.textBaseline="middle";
    spots.length=0; placeLabels.length=0;
    // The folded tab floats over the map on wide screens. Keep labels
    // and displaced symbols clear of it and of the selected address.
    function reserveControl(control: HTMLElement) {
      const r = control.getBoundingClientRect();
      if (r.width && r.height) taken.push([r.x+r.width/2,r.y+r.height/2,r.width/2+4,r.height/2+4]);
    }
    reserveControl(box.querySelector<HTMLElement>(".zoomers")!);
    if (folded()) reserveControl(side);
    if (!target.hidden) reserveControl(target);
    const px=sx(g.focus.x), py=sy(g.focus.z);
    taken.push([px,py,17,17]);
    const destinations=v===placesView;
    if (!destinations) storyMap?.draw(c,sx,sy,free);
    else {
      // Preserve the actual world anchors as well as the printed symbols.
      // First reserve the sites that stand alone, then spread the close
      // pairs outwards. Hover, focus and selection never reorder the stops.
      // Short displays have a denser overview. Only shrink the printed
      // discs, leaving the hit zones and full-size directory intact.
      const span=v.scale<.024?13.75:v.scale<.036?15.75:v.scale<.05?17.5:19;
      const radius=span<15?11.75:span<17?13.75:15;
      type Stop = { place:Place; number:number; u:number; v:number; x:number; y:number; set:boolean };
      const marks:Stop[]=[];
      function add(place:Place,number:number) {
        const x=sx(place.x),y=sy(place.z);
        if (x<0 || y<0 || x>v.w || y>v.h) return;
        marks.push({place,number,u:x,v:y,x,y,set:false});
        spots.push({x,y,place});
      }
      if (unlocked && !city.pins) add(STUDIO_DOOR,0);
      PLACES.forEach((p,i)=>add(p,i+1));
      function claim(m:Stop,x:number,y:number,r:number) {
        // A displaced badge must not hide another stop's true position.
        if (marks.some(q=>q!==m && Math.hypot(x-q.u,y-q.v)<span)) return false;
        if (!free(x,y,r,r)) return false;
        m.x=x; m.y=y; m.set=true;
        return true;
      }
      for (const m of marks) claim(m,m.u,m.v,span);
      for (const m of marks) {
        if (m.set) continue;
        if (!m.number && cameraOffsets.some(([dx,dy])=>claim(m,m.u+dx,m.v+dy,span))) continue;
        for (const r of [span,13]) {
          if (badgeOffsets.some(([dx,dy])=>claim(m,m.u+dx,m.v+dy,r))) break;
        }
      }
      for (const m of marks) {
        if (!m.set || m.x===m.u && m.y===m.v) continue;
        const {u,v:y0,x,y,place}=m;
        spots.push({x,y,place});
        c.beginPath();c.moveTo(u,y0);c.lineTo(x,y);
        c.strokeStyle=paper;c.lineWidth=4;c.stroke();
        c.strokeStyle=green;c.lineWidth=1.5;c.stroke();
        c.beginPath();c.arc(u,y0,3,0,2*Math.PI);c.fillStyle=green;c.fill();
        taken.push([u,y0,5,5]);
      }
      // The title itself is a hit area. Give the camera first choice and
      // keep typography stable when the mouse moves from a dot to its name.
      for (const m of marks) {
        if (!m.set) continue;
        const {place:p,number,x,y}=m;
        const on=p===hot || p===pin;
        c.font=number?"700 16px Barlow Condensed, sans-serif":"italic 900 17px Turno, sans-serif";
        const label=v.scale<.16 && indexNames[p.id] || tr(p.es,p.en);
        const w=c.measureText(label).width/2+4;
        const side=x>v.w/2?1:-1;
        const offset=side*(w+span+1);
        const candidates=[[x+offset,y],[x-offset,y],[x,y+span+12],[x,y-span-12]];
        if (!number || on) {
          for (const d of [7,14,21,28,37,46,56,70,86]) for (const sign of [1,-1]) {
            candidates.push([x+offset,y+d*sign],[x-offset,y+d*sign],[x+sign*d,y+span+12],[x+sign*d,y-span-12]);
            if (d>27) candidates.push([x+sign*d,y+span+31],[x+sign*d,y-span-31],[x,y+sign*d]);
          }
        }
        for (const [cx,cy] of candidates) {
          if (!free(cx,cy,w,11)) continue;
          if ((!number || on) && (Math.abs(cy-y)>11 && Math.abs(cx-x)>w || Math.abs(cy-y)>42)) {
            c.beginPath();c.moveTo(x,y);c.lineTo(cx,cy);c.lineWidth=1.5;c.strokeStyle=brick;c.stroke();
          }
          text(label,cx,cy+.5,on || !number ? brick : dark);
          placeLabels.push({x:cx,y:cy,w,place:p});
          break;
        }
      }
      for (const m of marks) if (m.set) numberStamp(c,m.x,m.y,m.number,radius,pin===m.place,hot===m.place);
      if (v.scale>.34) for (const h of [...city.heroes].sort((p,q)=>q.height-p.height)) {
        const x=sx(h.x), y=sy(h.z);
        if (!free(x,y,7,7)) continue;
        diamond(c,x,y,Math.min(6,2.6+v.scale*3),amber); spots.push({x,y,place:h});
        c.font="600 14px Barlow Condensed, sans-serif";
        const w=c.measureText(h.name).width/2+3;
        if (v.scale>.62 && free(x,y+17,w,9)) {
          text(h.name,x,y+17,green);
          placeLabels.push({x,y:y+17,w,place:h});
        }
      }
    }
    // Set the compass and the measured rule in the margin, out of the road
    // network. When zoomed right into the city the streets take precedence.
    const meters=mapInterval(v.scale,Math.min(116,v.w*.22)), width=meters*v.scale;
    const x=v.w-21-width/2, y=v.h-25;
    const outside=(left:number,top:number)=>left>sx(SE.x)+6 || top>sy(SE.z)+6 ||
      top>sy(corridor.join)+6 && left>sx(corridor.east)+6;
    if (width>=42 && outside(x-width/2,y-22) && free(x,y-6,width/2+3,16))
      scaleRule(c,x-width/2,y,meters,width);
    if (outside(x-22,y-113) && free(x,y-80,23,31)) north(c,x,y-73);
    c.letterSpacing="1.5px";
    if (v.scale>=.09) for (const l of city.colonias) {
      if (l.rank<26 && v.scale<.5) continue;
      const size=Math.min(21,12+Math.sqrt(l.rank)*.42+v.scale*5),s=l.text.toUpperCase();
      c.font="600 "+size+"px Barlow Condensed, sans-serif";
      if (free(sx(l.x),sy(l.z),c.measureText(s).width/2+5,size*.62)) text(s,sx(l.x),sy(l.z),"#386557");
    }
    c.letterSpacing="0px";
    let n=0;
    const many=v.scale>.9?160:v.scale>.4?90:v.scale>.12?34:0;
    for (const l of city.streets) {
      if (n>=many || v.scale<.3 && l.rank<21000 || v.scale<.7 && l.rank<13000) break;
      const x=sx(l.x),y=sy(l.z);
      if (x<0 || y<0 || x>v.w || y>v.h) continue;
      c.font="600 "+(l.rank>21000?14:12)+"px Barlow Condensed, sans-serif";
      const w=c.measureText(l.text).width/2+3, ca=Math.abs(Math.cos(l.a)),sa=Math.abs(Math.sin(l.a));
      if (!free(x,y,w*ca+7*sa,w*sa+7*ca)) continue;
      c.save();c.translate(x,y);c.rotate(l.a);text(l.text,0,0,l.rank>21000?dark:"#455c54");c.restore();n++;
    }
    city.pins?.(c,sx,sy);
    if (pin && pin!==STUDIO_DOOR && !PLACES.some(p=>p===pin)) diamond(c,sx(pin.x),sy(pin.z),12,brick);
    c.beginPath(); c.arc(px,py,17,0,2*Math.PI);
    c.fillStyle="#eb007b38";c.fill();c.strokeStyle="#c80068";c.lineWidth=1.6;c.stroke();
    arrow(c,px,py,11,Math.PI-g.heading);
  }
  // Pan, pinch, wheel and tap.
  const fingers = new Map<number, [number, number]>(); let moved = 0, spread = 0;
  const local = (e: { clientX: number; clientY: number }): [number, number] => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const over = (x: number, y: number) => {
    for (const l of placeLabels) if (Math.abs(l.x-x)<=l.w && Math.abs(l.y-y)<=11) return l.place;
    let best: Spot | null = null, d = 22;
    for (const s of spots) {
      const q = Math.hypot(s.x - x, s.y - y) - ("name" in s.place ? 0 : 6);
      if (q < d) { d = q; best = s.place; }
    }
    return best;
  };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    moved = fingers.size ? 99 : 0;
    fingers.set(e.pointerId, local(e));
    spread = 0;
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = local(e), old = fingers.get(e.pointerId);
    if (!old && v !== placesView) { canvas.style.cursor = storyMap?.hit(...p) ? "pointer" : ""; return; }
    if (!old) { const h = over(...p), t = h && "es" in h ? h : null; canvas.style.cursor = h ? "pointer" : ""; if (t !== hot) { hot = t; paint(); } return; }
    if (v !== placesView) v.manualScale = v.scale;
    fingers.set(e.pointerId, p);
    if (fingers.size === 1) {
      moved += Math.abs(p[0] - old[0]) + Math.abs(p[1] - old[1]);
      if (moved > 7) previousView = undefined;
      v.x -= (p[0] - old[0]) / v.scale; v.z -= (p[1] - old[1]) / v.scale;
      keep(); paint(); return;
    }
    const [m, n] = [...fingers.values()], d = Math.hypot(m[0] - n[0], m[1] - n[1]); moved = 99; if (spread) zoom(d / spread, (m[0] + n[0]) / 2, (m[1] + n[1]) / 2); spread = d;
  });
  const lift = (e: PointerEvent) => {
    const had = fingers.delete(e.pointerId);
    spread = 0;
    if (!had || e.type !== "pointerup" || moved > 7 || !city.ready) return;
    const [px, py] = local(e);
    if (storyMap && v !== placesView) {
      const story = storyMap.hit(px, py);
      if (story) { foldIndex(false); storyMap.select(story); paint(); }
      return;
    }
    const h = over(px, py);
    if (h) {
      select(h);
      return;
    }
    const x = v.x + (px - v.w / 2) / v.scale, z = v.z + (py - v.h / 2) / v.scale;
    if (x < NW.x || x > SE.x || z < NW.z || z > SE.z ||
      (z >= corridor.join && (x < corridor.west || x >= corridor.east))) return select(null);
    select({ id: "map-pin", es: "Punto del mapa", en: "Map pin", x, z, sub: "", heading: 0 });
  };
  canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
  // A bottom pin can reveal the travel button under the finger. Pointerup
  // already selected the pin, so don't send a second click to that button.
  canvas.addEventListener("touchend", e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), ...local(e)); }, { passive: false });
  function resize() {
    if (box.hidden || !city.ready) return;
    const below = fit();
    if (v !== placesView && !folded()) storyMap?.align();
    if (v === placesView && v.manualScale <= least()) centerCity();
    else if (v.manualScale) v.scale = v.manualScale;
    else if (storyMap) {
      // On narrow maps spend some of the 50px label margins on spacing
      // the starts. Keep at least 22px on each edge for the badges.
      const frame = { ...v, w: v.w + Math.min(56, Math.max(0, 320 - v.w)) };
      storyMap.overview(frame, below);
      v.x = frame.x; v.z = frame.z; v.scale = frame.scale;
    }
    keep(); paint();
  }
  addEventListener("resize", resize);
  onLang(() => { gps.refresh(); labelRetry(); foldLabel(); refreshSelection(); });
  a.panel("atlas", (open) => {
    box.hidden = !open;
    if (!open) {
      box.querySelector<HTMLElement>(":focus")?.blur();
      clearRetry();
      fingers.clear();
      foldIndex(false);
      hot = null;
      if (v !== placesView) switchLayer(false); else select(null);
      if (g.quality.mobile) { canvas.width = 0; canvas.height = 0; }
      return;
    }
    refreshStudio();
    stops();
    close.focus({ preventScroll: true });
    gps.checkArrival(g.focus);
    gps.refresh();
    show(); void document.fonts?.ready.then(paint);
  });
  return { show };
}
