// Create once after the HUD. Call photo.update(dt) before the systems loop,
// skipping player, driving and traffic while photo.isActive(). Keep post.render in this tick.
import type { Game } from "../../core/types";
import { markSvg } from "../../ui/wordmark";
import type { V2BuildContext } from "../types";
import { MIRADORES } from "./roam_activities";

export interface CdmxPhotoMode {
  isActive(): boolean;
  toggle(): void;
  open(): void;
  close(): void;
  update(dt: number): void;
  dispose(): void;
}

const looks = [
  { name: "Original CDMX", contrast: 1, saturation: 1, light: 1, wash: null },
  { name: "Atardecer Reforma", contrast: 1.12, saturation: 1.26, light: 1.04, wash: ["#ffad3261", "#dc006f33"] },
  { name: "Cine de Oro", contrast: 1.34, saturation: 0, light: 1.02, wash: null },
  { name: "Noche Neón", contrast: 1.22, saturation: 1.85, light: .78, wash: ["#02dfff36", "#fc00824a"] },
] as const;
type Look = typeof looks[number];
const times = { dia: ["Día", "Day"], atardecer: ["Atardecer", "Sunset"], noche: ["Noche", "Night"] };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const filter = (look: Look) => look === looks[0] ? "none" :
  `brightness(${look.light}) contrast(${look.contrast}) saturate(${look.saturation})`;

// Some mobile 2D contexts lack CSS filters. Only touch pixels on export there.
function gradePixels(ctx: CanvasRenderingContext2D, look: Look) {
  const frame = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height), p = frame.data;
  const { light, contrast, saturation } = look;
  for (let i = 0; i < p.length; i += 4) {
    const gray = .213 * p[i] + .715 * p[i + 1] + .072 * p[i + 2];
    for (let j = i; j < i + 3; j++)
      p[j] = ((gray + (p[j] - gray) * saturation) * light - 127.5) * contrast + 127.5;
  }
  ctx.putImageData(frame, 0, 0);
}

function caption(g: Game) {
  const site = MIRADORES.find(p => Math.hypot(g.focus.x - p.x, g.focus.z - p.z) <= 35);
  return site?.name || g.place.colonia || g.place.street || (g.lang === "en" ? "Mexico City" : "Ciudad de México");
}

function postcard(g: Game, look: Look, mark: HTMLImageElement) {
  const source = g.renderer.domElement, { width: w, height: h } = source;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d");
  if (!ctx || !w || !h) throw new Error("Canvas unavailable");
  const native = "filter" in ctx;
  if (native) ctx.filter = filter(look);
  ctx.drawImage(source, 0, 0);
  if (native) ctx.filter = "none";
  else if (look !== looks[0]) gradePixels(ctx, look);
  if (look.wash) {
    const wash = ctx.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, look.wash[0]);
    wash.addColorStop(1, look.wash[1]);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
  }

  // Draw the same stacked Mexico 68 lockup as the title, at backing-store resolution.
  const u = Math.min(w, h) / 720, x = 22 * u, y = h - 22 * u;
  const shade = ctx.createLinearGradient(0, h - 120 * u, 0, h);
  shade.addColorStop(0, "rgba(15,20,32,0)");
  shade.addColorStop(1, "rgba(15,20,32,.78)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, h - 120 * u, w, 120 * u);
  const font = (size: number) => `600 ${size * u}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  if (mark.naturalWidth) ctx.drawImage(mark, x, y - 60 * u, 99 * u, 60 * u);
  else {
    ctx.fillStyle = "#e4007c";
    ctx.fillRect(x, y - 60 * u, 99 * u, 60 * u);
    ctx.fillStyle = "#fbf3e4";
    ctx.font = font(22);
    ctx.fillText("CDMX ROAM", x + 5 * u, y - 22 * u, 89 * u);
  }
  ctx.fillStyle = "#f8f1e4";
  ctx.font = font(30);
  ctx.fillText(caption(g), x + 114 * u, y - 24 * u, w - 158 * u);
  ctx.fillStyle = "#f6c14b";
  ctx.font = font(19);
  ctx.fillText(times[g.time][g.lang === "en" ? 1 : 0], x + 115 * u, y - 2 * u);
  return out;
}

function createOrbit(g: Game) {
  const { camera, focus } = g, start = camera.position.clone(), rotation = camera.quaternion.clone(), fov = camera.fov;
  const dx = start.x - focus.x, dz = start.z - focus.z, flat = Math.hypot(dx, dz);
  const height = g.mode === "drive" ? 1.2 : 1.5, dy = start.y - focus.y - height;
  const aim = focus.clone(), eye = start.clone();
  const target = {
    yaw: g.firstPerson || flat < .1 ? g.heading + Math.PI : Math.atan2(dx, dz),
    pitch: g.firstPerson ? .18 : clamp(Math.atan2(dy, flat), -1.4, 1.4),
    radius: g.firstPerson ? (g.mode === "drive" ? 7 : 4) : clamp(Math.hypot(flat, dy), 1, 42),
    height, fov: clamp(fov, 28, 75),
  };
  const current = { ...target };
  const calm = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let entry = 0;
  function lens(value: number) {
    if (camera.fov !== value) { camera.fov = value; camera.updateProjectionMatrix(); }
  }
  return {
    target,
    zoom(factor: number) { target.radius = clamp(target.radius * factor, 1, 42); },
    update(dt: number) {
      const k = calm ? 1 : 1 - Math.exp(-16 * dt);
      current.yaw += (target.yaw - current.yaw) * k;
      current.pitch += (target.pitch - current.pitch) * k;
      current.radius += (target.radius - current.radius) * k;
      current.height += (target.height - current.height) * k;
      const reach = current.radius * Math.cos(current.pitch), rise = current.radius * Math.sin(current.pitch);
      aim.copy(focus).y += current.height;
      eye.set(Math.sin(current.yaw) * reach, rise, Math.cos(current.yaw) * reach).add(aim);
      const free = g.collider.sweep(aim.x, aim.z, eye.x, eye.z, aim.y + rise * .5);
      if (free < 1) eye.lerp(aim, 1 - Math.max(.02, free - .3 / reach));
      eye.y = Math.max(eye.y, g.collider.floor(eye.x, eye.z, eye.y + .3) + .32);
      entry = calm ? 1 : Math.min(1, entry + dt * 4);
      const blend = entry * entry * (3 - 2 * entry);
      camera.position.copy(eye);
      camera.lookAt(aim);
      if (entry < 1) {
        camera.position.lerp(start, 1 - blend);
        camera.quaternion.slerp(rotation, 1 - blend);
      }
      lens(target.fov);
    },
    restore() {
      camera.position.copy(start);
      camera.quaternion.copy(rotation);
      lens(fov);
    },
  };
}

type Orbit = ReturnType<typeof createOrbit>;
function gestures(surface: HTMLElement, orbit: Orbit) {
  const fingers = new Map<number, PointerEvent>();
  surface.onpointerdown = e => {
    if (fingers.size >= 2) return;
    try { surface.setPointerCapture(e.pointerId); } catch { return; }
    fingers.set(e.pointerId, e);
  };
  surface.onpointermove = e => {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    if (fingers.size === 1) {
      const k = e.pointerType === "mouse" ? .005 : .008;
      orbit.target.yaw -= (e.clientX - last.clientX) * k;
      orbit.target.pitch = clamp(orbit.target.pitch + (e.clientY - last.clientY) * k, -1.4, 1.4);
    } else {
      for (const [id, other] of fingers) if (id !== e.pointerId) {
        const distance = (p: PointerEvent) => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
        orbit.zoom(distance(last) / distance(e));
      }
    }
    fingers.set(e.pointerId, e);
  };
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = e => { fingers.delete(e.pointerId); };
  surface.oncontextmenu = e => e.preventDefault();
  surface.onwheel = e => {
    e.preventDefault();
    const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    orbit.zoom(Math.exp(clamp(pixels * .0015, -.6, .6)));
  };
}

const css = `
dialog.postal{position:fixed;inset:0;margin:0;padding:0;border:0;width:100%;height:100%;max-width:none;max-height:none;background:transparent;color:inherit;font:inherit;pointer-events:auto;overflow:hidden}
.postal::backdrop{background:none}
.postal .orbit{position:absolute;inset:0;touch-action:none;cursor:grab}
.postal .orbit:active{cursor:grabbing}
.postal header,.postal footer{position:absolute;left:calc(var(--l) + var(--gap));right:calc(var(--r) + var(--gap));display:flex;align-items:center;gap:10px}
.postal header{top:calc(var(--t) + var(--gap));pointer-events:none}
.postal header span,.postal footer{background:rgba(13,17,28,.82);border-radius:16px;backdrop-filter:blur(12px)}
.postal header span{padding:8px 14px;border-left:4px solid var(--pink);font-size:16px}
#ui .postal header button:last-child{margin-left:auto}
#ui .postal .hour{width:auto;padding:0 14px;border-radius:23px;color:var(--gold)}
.postal footer{bottom:calc(var(--b) + var(--gap));max-width:660px;margin:auto;padding:10px;flex-wrap:wrap;border:1px solid var(--edge)}
.postal nav{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;width:100%}
#ui .postal nav button,#ui .postal .save{min-height:44px;border-radius:10px;font-weight:600;line-height:1.05;padding:4px 6px}
#ui .postal nav button:hover{background:#ffffff18}
#ui .postal nav button[aria-pressed=true]{color:var(--ink);background:var(--cream);box-shadow:inset 0 -3px var(--gold)}
#ui .postal .save{padding:0 18px;background:var(--pink);font-size:20px;color:white}
#ui .postal .save:hover{filter:brightness(1.12)}
.postal label{flex:1;min-width:0;padding:0 6px}
.postal .reading{float:right;color:var(--gold);font-variant-numeric:tabular-nums}
.postal input{display:block;width:100%;height:26px;margin:0;accent-color:var(--hot);cursor:pointer;touch-action:none}
@media(max-width:520px){.postal footer{gap:6px;padding:7px}.postal nav{font-size:15px}.postal .save{width:100%}}
`;

function createPanel(g: Game, orbit: Orbit, close: () => void) {
  const view = g.renderer.domElement, previous = view.style.filter;
  const root = document.querySelector<HTMLElement>("#ui") ?? document.body;
  const dialog = document.createElement("dialog"), style = document.createElement("style");
  const surface = document.createElement("div"), head = document.createElement("header");
  const panel = document.createElement("footer"), row = document.createElement("nav");
  const hint = document.createElement("span"), mark = document.createElement("img");
  mark.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markSvg().replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="1116" height="674" '));
  dialog.className = "postal";
  dialog.setAttribute("role", "dialog");
  style.textContent = css;
  surface.className = "orbit";
  gestures(surface, orbit);
  const button = (parent: HTMLElement, text: string, run: () => void, cls = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.textContent = text;
    b.onclick = run;
    parent.append(b);
    return b;
  };
  const clock = root.querySelector<HTMLButtonElement>(".hud .time");
  const time = button(head, "", () => clock?.click(), "rb hour");
  time.hidden = !clock;
  head.append(hint);
  const exit = button(head, "×", close, "rb");
  exit.style.fontSize = "30px";
  let look: Look = looks[0];
  function choose(next: Look) {
    look = next;
    view.style.filter = filter(next);
    surface.style.background = next.wash ? `linear-gradient(${next.wash.join(",")})` : "none";
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(looks[i] === next)));
  }
  const buttons = looks.map(item => button(row, item.name, () => choose(item)));
  choose(look);
  panel.append(row);
  function slider(key: "height" | "fov", min: number, max: number, step: number, suffix: string) {
    const label = document.createElement("label"), text = document.createElement("span");
    const input = document.createElement("input"), value = document.createElement("span");
    value.className = "reading";
    value.setAttribute("aria-hidden", "true");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(orbit.target[key]);
    const sync = () => {
      orbit.target[key] = clamp(Number(input.value), min, max);
      value.textContent = orbit.target[key] + suffix;
      input.setAttribute("aria-valuetext", value.textContent);
    };
    input.oninput = sync;
    sync();
    label.append(text, value, input);
    panel.append(label);
    return text;
  }
  const height = slider("height", .3, 18, .1, " m"), lens = slider("fov", 28, 75, 1, "°");
  let pending = false, closed = false, failed = false;
  function snap() {
    if (save.disabled || closed) return;
    pending = save.disabled = true;
    refresh();
  }
  const save = button(panel, "", snap, "save");
  save.autofocus = true;
  save.setAttribute("aria-live", "polite");
  let lang = g.lang, hour = g.time;
  function refresh() {
    lang = g.lang;
    hour = g.time;
    const en = lang === "en";
    dialog.lang = lang;
    dialog.setAttribute("aria-label", en ? "Photo mode" : "Modo foto");
    hint.textContent = en ? "Drag to orbit · Scroll or pinch to zoom" : "Arrastra para girar · Zoom con rueda o dos dedos";
    time.textContent = times[hour][en ? 1 : 0];
    time.setAttribute("aria-label", en ? "Time of day" : "Hora del día");
    exit.setAttribute("aria-label", en ? "Leave photo mode" : "Salir del modo foto");
    height.textContent = en ? "Height" : "Altura";
    lens.textContent = en ? "FOV" : "Ángulo";
    save.textContent = save.disabled ? (en ? "Saving…" : "Guardando…") : failed ? (en ? "Retry" : "Reintentar") : (en ? "Save Postcard" : "Descargar Postal");
  }
  refresh();
  dialog.append(style, surface, head, panel);
  dialog.oncancel = e => { e.preventDefault(); close(); };
  root.append(dialog);
  if (dialog.showModal) dialog.showModal();
  else dialog.setAttribute("open", "");

  function finish(blob: Blob | null) {
    if (closed) return;
    failed = !blob;
    if (blob) try {
      const link = document.createElement("a");
      link.download = "cdmx-roam-postal.png";
      const url = link.href = URL.createObjectURL(blob);
      try { link.click(); }
      finally { setTimeout(() => URL.revokeObjectURL(url), 1500); }
    } catch { failed = true; }
    save.disabled = false;
    refresh();
  }
  return {
    snap,
    update() {
      if (lang !== g.lang || hour !== g.time) refresh();
      if (!pending) return;
      pending = false;
      // The loop renders synchronously after update. Copy after post.render but
      // before the browser presents and discards the default WebGL framebuffer.
      queueMicrotask(() => {
        if (closed) return;
        try { postcard(g, look, mark).toBlob(finish, "image/png"); }
        catch { finish(null); }
      });
    },
    dispose() {
      closed = true;
      view.style.filter = previous;
      dialog.close?.();
      dialog.remove();
    },
  };
}

export function createCdmxPhotoMode(context: V2BuildContext): CdmxPhotoMode {
  const g = context.game;
  let orbit: Orbit | undefined, panel: ReturnType<typeof createPanel> | undefined, disposed = false;
  function stopInput() {
    const i = g.input;
    i.x = i.y = i.gas = i.brake = i.lookX = i.lookY = i.zoom = 0;
    i.handbrake = i.run = i.jump = false;
  }
  function setPhoto(on: boolean) {
    if (g.photo === on) return;
    g.photo = on;
    g.emit("photo", on);
  }
  function open() {
    if (disposed || orbit || g.paused || g.mode === "title" || typeof document === "undefined" || document.querySelector("#ui .sheet:not([hidden])")) return;
    orbit = createOrbit(g);
    stopInput();
    setPhoto(true);
    panel = createPanel(g, orbit, close);
  }
  function close() {
    if (disposed) return;
    panel?.dispose();
    orbit?.restore();
    if (orbit) stopInput();
    orbit = panel = undefined;
    setPhoto(false);
  }
  function isActive() { return !disposed && g.photo; }
  function toggle() { if (isActive()) close(); else open(); }

  // Capture before the existing P toggle and Enter shutter. Leave native
  // keyboard activation, tab order and range adjustments to the dialog.
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.defaultPrevented || g.paused || g.mode === "title") return;
    const target = e.target as HTMLElement | null;
    if (!orbit && (e.code !== "KeyP" || target?.isContentEditable ||
        target?.closest?.('input,textarea,select,[role="dialog"]'))) return;
    if ((e.code === "KeyT" && e.shiftKey) || e.code === "KeyM") return;
    e.stopImmediatePropagation();
    if (e.code === "KeyP" || e.code === "Escape") {
      e.preventDefault();
      if (!e.repeat) toggle();
    } else if ((e.code === "Enter" || e.code === "Space") && !target?.matches?.("button")) {
      e.preventDefault();
      if (!e.repeat) panel?.snap();
    }
  }
  if (typeof window !== "undefined") window.addEventListener("keydown", key, true);
  return {
    isActive, toggle, open, close,
    update(dt) {
      if (disposed) return;
      // The HUD camera and pause menu already set g.photo. Read it directly
      // instead of retaining callbacks in Game.on, which has no unsubscribe.
      if (orbit && (!g.photo || g.mode === "title" || g.paused)) close();
      else if (!orbit && g.photo) open();
      if (!orbit) return;
      stopInput();
      orbit.update(Number.isFinite(dt) ? Math.max(0, dt) : 0);
      panel?.update();
    },
    dispose() {
      if (disposed) return;
      close();
      disposed = true;
      if (typeof window !== "undefined") window.removeEventListener("keydown", key, true);
    },
  };
}
