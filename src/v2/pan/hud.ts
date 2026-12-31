import { Vector3 } from "three";
import type { Game } from "../../core/types";
import { breads, illustration } from "./bread";
import { seconds, stops, type Stop } from "./route";
import "./pan.css";

export const clock = (t: number) => Math.floor(Math.ceil(t) / 60) + ":" + String(Math.ceil(t) % 60).padStart(2, "0");

export function createHud(g: Game, pick: (i: number) => void, cancel: () => void) {
  const root = document.querySelector<HTMLElement>("#ui")!;
  const el = document.createElement("div"), card = document.createElement("dialog");
  root.classList.add("pan-active");
  el.className = "pan-hud";
  card.className = "pan-card";
  card.setAttribute("aria-labelledby", "pan-title");
  card.oncancel = e => { e.preventDefault(); cancel(); };
  root.append(card);
  // The HUD delegates pointer taps, including the second finger on a phone.
  root.querySelector(".hud")!.append(el);
  const tray = breads.map((b, i) => `<button type="button"><kbd>${i + 1}</kbd>${illustration(i)}${b.name}</button>`).join("");
  el.innerHTML = `
    <section class="pan-ticket">
      <div class="pan-compass"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3L34 35L20 28L6 35Z" fill="currentColor"/></svg><b></b></div>
      <div class="pan-address"><small></small><strong></strong><span></span></div>
      <div class="pan-totals"><b></b><span></span></div>
    </section>
    <div class="pan-pin" aria-hidden="true"></div>
    <div class="pan-say" role="status"></div>
    <section class="pan-order" hidden><strong role="status"></strong><div>${tray}</div></section>`;
  const get = (selector: string) => el.querySelector<HTMLElement>(selector)!;
  const distance = get(".pan-compass b"), arrow = get(".pan-compass svg"), pin = get(".pan-pin");
  const name = get("small"), goods = get(".pan-address strong"), street = get(".pan-address span");
  const timer = get(".pan-totals b"), score = get(".pan-totals span"), say = get(".pan-say");
  const order = get(".pan-order"), clue = get(".pan-order strong");
  const buttons = [...order.querySelectorAll("button")];
  buttons.forEach((b, i) => { b.onclick = () => { b.blur(); pick(i); }; });
  const view = new Vector3(), point = new Vector3();
  const text = (node: Element, value: string) => { if (node.textContent !== value) node.textContent = value; };

  function closeCard() {
    if (!card.open) return;
    card.close();
    g.paused = false;
    g.emit("pause", false);
    el.hidden = false;
  }
  function show(title: string, body: string, stat: string, action?: [string, () => void], extra?: [string, () => void]) {
    const en = g.lang === "en";
    el.hidden = true;
    card.lang = g.lang;
    // Only local copy and numbers appear here. No saved strings are used as HTML.
    card.innerHTML = `
      <header>✦ &nbsp; ROMA NORTE &nbsp; ✦</header>
      <div class="pan-art">${illustration(2)}${illustration(0)}${illustration(1)}</div>
      <h2 id="pan-title">${title}</h2>
      <p>${body}</p>
      <div class="pan-stat">${stat}</div>
      <footer></footer>`;
    const add = ([label, fn]: [string, () => void]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      // A HUD touch is handled on pointerup. Its later compatibility click
      // can land on the result card that just appeared under that finger.
      let pressed = false;
      b.onpointerdown = () => { pressed = true; };
      b.onpointercancel = () => { pressed = false; };
      b.onclick = e => { if (!e.detail || pressed) fn(); pressed = false; };
      card.querySelector("footer")!.append(b);
    };
    if (action) add(action);
    if (extra) add(extra);
    add([en ? "Back to the street" : "Volver a la calle", cancel]);
    if (!card.open) {
      g.paused = true;
      g.emit("pause", true);
      if (document.pointerLockElement) document.exitPointerLock();
      card.showModal();
    }
    card.querySelector("button")!.focus({ preventScroll: true });
  }

  return {
    show, closeCard,
    target(stop: Stop, i: number) {
      el.lang = g.lang;
      text(name, (g.lang === "en" ? "Order " : "Pedido ") + (i + 1) + " / " + stops.length);
      text(goods, stop.who + " · " + stop[g.lang]);
      text(street, stop.street);
      text(pin, String(i + 1));
      el.style.setProperty("--stall", "#" + stop.color.toString(16).padStart(6, "0"));
      order.hidden = pin.hidden = true;
      say.textContent = "";
    },
    guide(stop: Stop, d: number, left: number, points: number, free: boolean, message: string, arrivalYaw?: number) {
      const dx = stop.x - g.focus.x, dz = stop.z - g.focus.z;
      if (arrivalYaw === undefined) g.camera.getWorldDirection(view);
      const delta = (arrivalYaw ?? Math.atan2(view.x, view.z)) - Math.atan2(dx, dz);
      arrow.style.transform = "rotate(" + delta.toFixed(3) + "rad)";
      text(distance, Math.round(d) + " m");
      text(timer, free ? "∞" : clock(Math.max(0, Math.min(seconds, left))));
      timer.classList.toggle("pan-low", !free && left <= 30);
      text(score, points + " pts");
      text(say, message);
      pin.hidden = true;
      if (d > 160 || d < 2) return;
      point.set(stop.x, 3.35 + d * .035, stop.z).project(g.camera);
      if (point.z > 1 || point.z < -1 || Math.abs(point.x) > .92 || Math.abs(point.y) > .76) return;
      pin.style.left = (50 + 50 * point.x).toFixed(2) + "%";
      pin.style.top = (50 - 50 * point.y).toFixed(2) + "%";
      pin.hidden = false;
    },
    tray(prompt: string, missed: Set<number>) {
      order.hidden = !prompt;
      text(clue, prompt);
      buttons.forEach((b, i) => { b.disabled = missed.has(i); });
    },
    dispose() {
      closeCard();
      card.remove();
      el.remove();
      root.classList.remove("pan-active");
    },
  };
}
