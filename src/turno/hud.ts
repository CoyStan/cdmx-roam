import type { Game } from "../core/types";
import { asset } from "../core/asset";
import { reducedMotion } from "../core/camera/boom";
import { ICON, street } from "../ui/dom";
import { line, stopTitle, type ShiftLine } from "./copy";
import { deliveryLogo } from "./ahorita";
import { photoIsTemporary, readPhoto } from "./save";
import "./hud.css";

export type ShiftAction = "skip" | "reset" | "mount" | "deliver" | "frame" | "snap" | "lead" | "roam" | "portfolio" | "barrido";
export type ShiftView = {
  stage: "start" | "ride" | "follow" | "stop" | "handoff" | "paid" | "photo" | "lead";
  age: number;
  elapsed: number;
  distance: number;
  progress: number;
  tip: number;
  alreadyPaid?: boolean;
  speed: number;
  turn: "left" | "right" | "straight" | "back" | "finish";
  turnIn: number;
  street: string;
  hint: "gas" | "left" | "right" | "brake" | "mount" | "deliver" | "none";
  smooth: boolean;
  taking: boolean;
  photoFailed?: boolean;
  offer?: boolean;
  assist?: boolean;
  blocked?: boolean;
  favor?: boolean;
  moved?: boolean;
  signaling?: boolean;
  greeting?: "call" | "answer";
  oneBeep?: boolean;
  inSight?: boolean;
  armed?: boolean;
  recover: boolean;
  clock: number;
};

const icon = (body: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
const vocho = icon(`<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6 13 8 7Q9 4 12 4h8q3 0 4 3l2 6q4 1 4 5v5h-3v3a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3H10v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-3H2v-5q0-4 4-5Zm3-1h14l-1.6-4q-.3-1-1.3-1h-8.2q-1 0-1.3 1ZM7 16a2.2 2.2 0 1 0 .01 0Zm18 0a2.2 2.2 0 1 0 .01 0Z"/>`);
const check = icon('<path d="M5 17l7 7L27 8" stroke-width="4"/>');
export const arrows = {
  right: icon('<path d="M6 28V15q0-7 7-7h14m-6-6 6 6-6 6"/>'),
  left: icon('<path d="M26 28V15q0-7-7-7H5m6-6-6 6 6 6"/>'),
  straight: icon('<path d="M16 28V4m-9 9 9-9 9 9"/>'),
  back: icon('<path d="M25 28V12a9 9 0 1 0-18 0v10m-5-5 5 6 6-6"/>'),
  finish: ICON.pin,
};
const keys = { gas: "W", brake: "S", left: "A", right: "D" };
export const metres = (m: number) => m < 1000 ? Math.max(0, Math.round(m)) + " m" : (m / 1000).toFixed(1) + " km";
function clock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function put(el: HTMLElement, value: string) {
  if (el.textContent !== value) el.textContent = value;
}
function show(el: HTMLElement, visible: boolean) {
  if (el.hidden === visible) el.hidden = !visible;
}

export function createShiftHud(g: Game, act: (action: ShiftAction) => void) {
  const ui = document.querySelector<HTMLElement>("#ui")!;
  const hud = ui.querySelector<HTMLElement>(".hud")!;
  // Reuse bindHudTaps on the live HUD. A second finger can accept the handoff
  // while the first is still braking. Keep dynamic text out of the template.
  const panel = document.createElement("section");
  panel.className = "pt";
  panel.innerHTML = `
    <div class="pt-info">
      <div class="pt-order">
        <i class="pt-symbol"></i><img class="pt-print" decoding="async" hidden alt="">
        <div class="pt-to"><strong aria-live="polite"></strong><span></span></div>
        <div class="pt-route" aria-hidden="true"><i></i></div>
      </div>
      <div class="pt-turn">
        <i></i><div><strong></strong><span></span></div>
      </div>
      <span class="pt-cue" role="status" aria-atomic="true"></span>
    </div>
    <div class="pt-message" role="status" aria-atomic="true" hidden>
      <div class="pt-portrait"><img alt="" decoding="async"></div>
      <div><div class="pt-from"><b>Luz Tapia</b><kbd hidden>H</kbd></div><p></p></div>
    </div>
    <div class="pt-frame" hidden><i></i><i></i><i></i><i></i><span role="status"></span></div>
    <div class="pt-actions">
      <div class="pt-hint" hidden><kbd></kbd><span></span></div>
    </div>
    <div class="pt-flash" aria-hidden="true"></div>`;
  const find = (selector: string) => panel.querySelector<HTMLElement>(selector)!;
  const order = find(".pt-order"), title = find(".pt-to strong"), detail = find(".pt-to span");
  const badge = find(".pt-symbol"), route = find(".pt-route"), fill = find(".pt-route i");
  const turn = find(".pt-turn"), arrow = find(".pt-turn i"), distance = find(".pt-turn strong"), road = find(".pt-turn span");
  const message = find(".pt-message"), face = find(".pt-portrait"), cue = find(".pt-cue");
  const from = find(".pt-from"), words = find(".pt-message p"), hornKey = find(".pt-from kbd");
  const hint = find(".pt-hint"), code = find(".pt-hint kbd"), help = find(".pt-hint span");
  const frame = find(".pt-frame"), frameHelp = find(".pt-frame span"), actions = find(".pt-actions");
  const portrait = panel.querySelector<HTMLImageElement>(".pt-portrait img")!;
  portrait.onerror = () => { portrait.style.visibility = "hidden"; };
  portrait.src = asset("ui/luz.webp");
  const proof = panel.querySelector<HTMLImageElement>(".pt-print")!;
  let exposure: Animation | undefined, reply: Animation | undefined;
  proof.onload = () => {
    if (panel.dataset.stage !== "lead") return;
    proof.classList.toggle("portrait", proof.naturalHeight > proof.naturalWidth);
    show(proof, true);
    if (reducedMotion() || !proof.animate) return;
    // Let the player see their actual exposure before it becomes a stamp.
    // Use the same decoded image, so the handoff needs no second canvas.
    const box = proof.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const top = order.getBoundingClientRect().bottom + 12;
    const bottom = Math.min(actions.getBoundingClientRect().top, commission.getBoundingClientRect().top || innerHeight) - 12;
    const scale = Math.min(innerWidth * .72 / box.width, (bottom - top) / box.height, innerHeight * .55 / box.height);
    if (scale < 1.45) return;
    const dx = innerWidth * .5 - box.left - box.width / 2;
    const dy = (top + bottom - box.top - box.bottom) / 2;
    const print = {
      transform: `translate(${dx}px,${dy}px) rotate(1.6deg) scale(${scale})`,
      borderWidth: "1px 1px 2px", borderRadius: "1px",
    };
    exposure = proof.animate([
      { ...print, opacity: 0, offset: 0 },
      { ...print, opacity: 1, offset: .08 },
      { ...print, opacity: 1, offset: .48, easing: "cubic-bezier(.45,.08,.14,1)" },
      { transform: "translate(0,0) rotate(-4deg) scale(1)", opacity: 1, offset: 1 },
    ], { duration: 920 });
    // The sheet passes over the incoming message on narrow phones.
    reply = message.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 765, duration: 145, fill: "backwards" });
  };
  const buttons = new Map<ShiftAction, HTMLButtonElement>();
  const text = (key: ShiftLine) => line(key, g.lang);
  for (const action of ["mount", "deliver", "frame", "snap", "lead", "barrido", "skip", "reset", "roam"] as const) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.action = action;
    b.hidden = true;
    if (action !== "reset" && action !== "skip" && action !== "roam") {
      b.className = "pt-primary";
      b.setAttribute("aria-keyshortcuts", "E");
      b.innerHTML = `<kbd>E</kbd>${action === "snap" || action === "frame" ? ICON.camera :
        action === "lead" ? ICON.pin : ""}`;
    } else {
      const key = action === "reset" ? "Z" : "Q";
      b.setAttribute("aria-keyshortcuts", key);
      b.innerHTML = `<kbd>${key}</kbd>`;
    }
    b.append(document.createElement("span"));
    b.onclick = () => {
      if (b.hidden || g.paused || g.photo || !panel.isConnected) return;
      b.blur();
      act(action);
    };
    buttons.set(action, b);
    actions.append(b);
  }
  const commission = document.createElement("button");
  commission.type = "button";
  commission.className = "pt-invite";
  commission.dataset.action = "portfolio";
  commission.hidden = true;
  commission.innerHTML = "<kbd>B</kbd>" + ICON.camera + "<span></span>";
  commission.setAttribute("aria-keyshortcuts", "B");
  commission.onclick = () => {
    if (commission.hidden || g.paused || !panel.isConnected) return;
    commission.blur();
    act("portfolio");
  };
  panel.append(commission);
  const race = buttons.get("lead")!;
  ui.classList.add("turno-on");
  hud.append(panel);
  // Keep the secondary action reachable while the canvas holds the pointer.
  // Use the exact rendered button so disabled/hidden actions cannot fire.
  function secondaryKey(e: KeyboardEvent) {
    if (e.code !== "KeyQ" && e.code !== "KeyZ" && e.code !== "KeyB") return;
    if (e.repeat || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || /^[wasd]$/i.test(e.key) ||
      g.paused || g.photo || (e.target as Element)?.closest?.("input, textarea, select, [contenteditable=true]")) return;
    const b = e.code === "KeyB" ? commission : e.code==="KeyZ" && race.classList.contains("pt-invite") ? race :
      buttons.get(e.code === "KeyZ" ? "reset" : buttons.get("skip")!.hidden ? "roam" : "skip")!;
    if (b.hidden || b.disabled) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    b.click();
  }
  window.addEventListener("keydown", secondaryKey, true);
  let lastSymbol = "", lastTurn = "", progress = -1, flash = false, startAge = 0;

  function render(v: ShiftView) {
    const { stage, age, turnIn, hint: prompt } = v;
    const start = stage === "start", ride = stage === "ride", chase = stage === "follow", stop = stage === "stop";
    const paid = stage === "paid", photo = stage === "photo", lead = stage === "lead";
    const riding = start || ride || chase || stop;
    const touch = ui.classList.contains("fingers");
    show(commission, lead && !v.taking);
    if (lead) put(commission.lastElementChild as HTMLElement, g.lang === "es" ? "Ver encargos de Foto Roma" : "Jobs at Foto Roma");
    if (panel.dataset.stage !== stage) {
      panel.dataset.stage = stage;
      ui.classList.toggle("turno-end", !riding);
      show(proof, false);
      show(badge, true);
      if (lead) {
        if (v.offer) {
          // The exposed frame becomes a link to the album. Keep only
          // the short ride and free roam beside the player's thumbs.
          commission.className="pt-album";
          commission.setAttribute("aria-label",g.lang==="es"?"Abrir Foto Roma":"Open Foto Roma");
          order.append(commission);
          race.className="pt-invite";
          race.querySelector("kbd")!.textContent="Z";
          race.setAttribute("aria-keyshortcuts","Z");
          panel.append(race);
        }
        const saved = readPhoto();
        if (saved) proof.src = asset(saved);
      }
    }
    if (panel.dataset.hint !== prompt) panel.dataset.hint = prompt;
    const titleKey = paid ? "paid" : lead ? "saved" : chase ? v.signaling ? "slowing" : "follow" : stop ? stopTitle(prompt) :
      stage === "handoff" ? "handoff" : "order";
    show(order, !photo);
    put(title, text(titleKey));
    const symbol = paid ? check : lead ? ICON.camera : chase || stop ? vocho : deliveryLogo;
    if (symbol !== lastSymbol) badge.innerHTML = lastSymbol = symbol;
    const remaining = v.clock > 0 && !start;
    put(detail, paid ? v.alreadyPaid ? text("alreadyPaid") : v.tip ? `$85 + $${v.tip}${g.lang === "es" ? " de propina" : " tip"}` : "+$85" :
      lead ? text(photoIsTemporary() ? "temporary" : v.offer ? "invite" : "portfolio") : start ? text("fare") :
      ride ? remaining ? `$85 · ${text("tip")} ${clock(v.clock)}` : "Luz · $85" :
      chase || stop && prompt !== "deliver" ? metres(v.distance) + (remaining ? ` · ${text("tip")} ${clock(v.clock)}` : "") : "");
    show(route, riding && !start);
    const step = prompt === "deliver" ? 100 : Math.round(Math.min(1, Math.max(0, v.progress)) * 100);
    if (step !== progress) {
      progress = step;
      fill.style.transform = `scaleX(${step / 100})`;
    }

    // A player who waited at the kerb has already read the opening line.
    if (start) startAge = age;
    const intro = (start || ride) && startAge + v.elapsed < 6 && v.elapsed < 4;
    const quote = v.blocked ? "blocked" : intro ? "intro" : ride && v.favor && !v.recover ? "favor" :
      (ride || chase) && v.moved && !v.recover ? "moved" :
      chase && v.greeting ? v.greeting === "call" && v.oneBeep ? "again" : v.greeting :
      stop && age < 4 ? "parked" : paid ? !v.tip ? "photoLate" : v.smooth ? "photoSmooth" : "photoOffer" :
      lead ? v.offer ? "another" : "next" : undefined;
    const honk = quote === "call" || quote === "again";
    if (panel.classList.contains("pt-honk") !== honk) panel.classList.toggle("pt-honk", honk);
    show(hornKey, honk && !touch);
    show(message, !!quote);
    if (quote) {
      message.classList.toggle("pt-caption", intro);
      show(face, !intro); show(from, !intro);
      put(words, text(quote));
    }
    const showTurn = (ride || chase || stop) && prompt !== "deliver" &&
      prompt !== "mount" && Number.isFinite(turnIn) && !(chase && v.inSight && v.turn==="straight");
    show(turn, showTurn);
    if (showTurn) {
      if (v.turn !== lastTurn) {
        lastTurn = v.turn;
        arrow.innerHTML = arrows[v.turn];
      }
      const next = text(v.turn);
      if (arrow.getAttribute("aria-label") !== next) {
        arrow.setAttribute("role", "img");
        arrow.setAttribute("aria-label", next);
      }
      const near = turnIn <= 9 && v.turn !== "straight";
      turn.classList.toggle("pt-armed", !!v.armed);
      turn.classList.toggle("pt-near", near);
      turn.classList.toggle("pt-distant", turnIn > 45);
      put(distance, near ? v.turn === "back" ? next : text("here") : metres(turnIn));
      put(road, v.street ? street(v.street) : next);
    }

    const primary = paid ? "frame" : photo ? "snap" : lead ? v.offer ? "barrido" : "lead" :
      riding && (prompt === "mount" || prompt === "deliver") ? prompt : null;
    const secondary = v.taking ? null : paid || photo || lead ? "roam" :
      v.recover && riding ? "reset" : start ? "skip" : null;
    for (const [action, button] of buttons) {
      const active = !v.taking && (action === primary || action === secondary || lead && action==="lead");
      show(button, active);
      if (active) put(button.lastElementChild as HTMLElement, text(action === "skip" ? "roam" : action));
    }
    const hintKey = prompt === "gas" || prompt === "left" || prompt === "right" || prompt === "brake" ? prompt : null;
    put(cue, v.armed && showTurn ? text("lined") : !v.recover && riding && (hintKey === "left" || hintKey === "right")
      ? text(hintKey) + (v.street ? " · " + street(v.street) : "") : "");
    show(hint, !v.recover && riding && !!hintKey);
    if (hintKey) {
      put(code, keys[hintKey]);
      put(help, text(v.assist && hintKey === "left" ? touch ? "tapLeft" : "pressLeft" :
        v.assist && hintKey === "right" ? touch ? "tapRight" : "pressRight" :
        touch && hintKey === "gas" ? "gasTouch" : touch && hintKey === "brake" ? "brakeTouch" : hintKey));
    }
    show(frame, photo && !v.taking);
    if (photo) put(frameHelp, text(v.photoFailed ? "photoFailed" : touch ? "photo" : "photoKeys"));
    if (flash !== v.taking) {
      flash = v.taking;
      panel.classList.toggle("pt-taken", flash);
    }
  }

  return { render, dispose() {
    window.removeEventListener("keydown", secondaryKey, true);
    proof.onload = null;
    exposure?.cancel();
    reply?.cancel();
    portrait.onerror = null;
    for (const b of buttons.values()) b.onclick = null;
    buttons.clear();
    panel.remove();
    ui.classList.remove("turno-on", "turno-end");
  }};
}
