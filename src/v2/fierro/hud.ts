// Everything the run writes on the screen: clock, points, chain, the ring
// that fills while a thing is loaded, the two cards and the share picture.
import { onLang, tr } from "../../ui/dom";
import { itemName, lineEn, reasonEn } from "./labels";
import { CHAIN_SECONDS, KINDS, RESET_PENALTY_SECONDS, RUN_SECONDS } from "./shared/rules.mjs";
import type { Row } from "./net";
import "./fierro.css";

// A single listener for the lazy module. Refresh the current labels in place
// so a language change in Pause keeps the input, scroll position and board.
const labels = new WeakMap<Element, () => void>();
onLang(() => { for (const e of document.querySelectorAll(".fv *")) labels.get(e)?.(); });
function bind(e: HTMLElement, update: () => void) { labels.set(e, update); update(); }
function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text: string | (() => string) = "") {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (typeof text === "function") {
    const node = document.createTextNode("");
    e.append(node);
    bind(e, () => { node.data = text(); });
  } else if (text) e.textContent = text;
  return e;
}
const put = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };
const show = (e: HTMLElement, on: boolean) => { if (e.hidden === on) e.hidden = !on; };
/** Board rows come from the network: keep only the ones that look like rows. */
const fair = (rows: unknown): Row[] => Array.isArray(rows) ? rows.filter((r) => r && typeof r.nick === "string" && Number.isFinite(r.points)).map((r) => ({ nick: String(r.nick).slice(0, 16), points: r.points, items: r.items })) : [];
export const money = (n: number) => Math.round(n).toLocaleString("es-MX");
export const clock = (s: number) => { const t = Math.max(0, Math.ceil(s)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
const message = (es: string) => tr(es, lineEn(es));
const item = (es: string) => tr(es, itemName(es));
const quantity = (n: number) => n + " " + (n === 1 ? tr("cosa", "item") : tr("cosas", "items"));
const load = (n: number, kg: number) => quantity(n) + " · " + money(kg) + " kg";
const bestScore = (score: number) => tr("Tu mejor de hoy: " + money(score) + " puntos.", "Your best today · " + money(score) + " points.");
// Format the supplied Mexico City day directly, without converting to local time.
function routeDate(day: string, year = false) {
  const [y, m, d] = day.split("-");
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1];
  return tr(d + "/" + m + (year ? "/" + y : ""), month + " " + Number(d) + (year ? ", " + y : ""));
}
const routeLabel = (r: Result) => r.mode === "daily" ? tr("Ruta del ", "Daily route · ") + routeDate(r.day, true) : tr("Práctica libre", "Free practice");
/** One letter per thing on the map. */
export const LETTER = ["M", "T", "C", "B", "E", "L", "R"];
export const TIER = ["lo", "lo", "mid", "mid", "hi", "hi", "top"];

export type Result = {
  mode: "daily" | "practice"; day: string; points: number; items: number; chain: number; kg: number; count: number[]; height: number;
  best: number; record: boolean; void: string; picture: HTMLCanvasElement | null;
};
export type StartChoice = { mode: "daily" | "practice"; nick: string };

export function createFierroHud(touchUi: boolean) {
  const ui = document.querySelector<HTMLElement>("#ui")!, hud = ui.querySelector<HTMLElement>(".hud")!;
  const root = h("div", "fv"); root.hidden = true;
  const time = h("b", "fv-time", clock(RUN_SECONDS)), points = h("strong", "", "0"), detail = h("small", "", tr("Camioneta vacía", "Empty truck"));
  const chainX = h("b"), chainFill = h("u"), chain = h("div", "fv-chain"); chain.append(chainX, h("i")); chain.lastElementChild!.append(chainFill); chain.hidden = true;
  const score = h("div", "fv-score"); score.append(points, detail);
  const top = h("div", "fv-top"); top.append(time, score, chain); top.setAttribute("role", "status");
  const ring = h("i"), pickName = h("span"), pick = h("div", "fv-pick"); pick.append(ring, pickName); pick.hidden = true;
  const pops = h("div", "fv-pops");
  const who = h("b"), words = h("span"), say = h("div", "fv-say"); say.append(who, words); say.hidden = true;
  const count = h("div", "fv-count"); count.hidden = true;
  const horn = h("button", "fv-horn"), reset = h("button", "fv-reset"); horn.type = reset.type = "button";
  const tools = h("div", "fv-tools"); tools.append(horn, reset);
  const card = h("section", "fv-card"); card.hidden = true; card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-label", "Fierro viejo");
  const pins = h("span", "fv-pins"); pins.setAttribute("aria-hidden", "true");
  root.append(top, pick, pops, say, count, tools, card);
  hud.append(root);
  const radar = ui.querySelector<HTMLElement>(".cdmx-radar"); radar?.prepend(pins);
  let sayUntil = 0, warned = false;
  const key = (k: string) => touchUi ? "" : " · " + k;
  bind(reset, () => put(reset, tr("A la calle", "Return to road") + " −" + RESET_PENALTY_SECONDS + " s" + key("Z")));

  function button(text: () => string, cls: string, run: () => void) { const b = h("button", cls, text); b.type = "button"; b.onclick = () => { b.blur(); run(); }; return b; }

  return {
    root,
    state(s: "load" | "count" | "run" | "over" | "card") { root.dataset.state = s; show(root, true); ui.classList.add("fv-on"); root.classList.toggle("fv-touch", touchUi); },
    onHorn(run: () => void) { horn.onclick = () => { horn.blur(); run(); }; },
    onReset(run: () => void) { reset.onclick = () => { reset.blur(); run(); }; },
    horn(level: number) {
      bind(horn, () => put(horn, tr(["Bocina: fuerte", "Bocina: bajita", "Bocina: apagada"][level], ["Speaker · loud", "Speaker · low", "Speaker · off"][level]) + key("B")));
      horn.dataset.level = String(level);
    },
    reset(left: number, allowed: boolean) { reset.disabled = !allowed || left <= 0; },
    clock(seconds: number) {
      put(time, clock(seconds));
      const low = seconds <= 30; if (low !== warned) { warned = low; time.classList.toggle("low", low); }
    },
    score(total: number, items: number, kg: number) { put(points, money(total)); put(detail, items ? load(items, kg) : tr("Camioneta vacía", "Empty truck")); },
    /** left: seconds until the chain breaks. */
    chain(multiplier: number, left: number) {
      const on = left > 0 && multiplier >= 1; show(chain, on); if (!on) return;
      put(chainX, multiplier > 1 ? "×" + String(multiplier) : tr("Racha", "Streak"));
      chainFill.style.transform = "scaleX(" + Math.max(0, Math.min(1, left / CHAIN_SECONDS)).toFixed(3) + ")";
      chain.classList.toggle("hot", multiplier >= 2);
    },
    pick(name: string, progress: number) {
      show(pick, progress > 0); if (progress <= 0) return;
      put(pickName, item(name)); ring.style.setProperty("--p", (progress * 100).toFixed(0) + "%");
    },
    pop(gain: number, name: string, multiplier: number) {
      const p = h("b", multiplier >= 2 ? "hot" : "", "+" + money(gain)); p.append(h("small", "", () => item(name) + (multiplier > 1 ? " ×" + String(multiplier) : "")));
      pops.append(p); setTimeout(() => p.remove(), 1500);
    },
    say(name: string, line: string, now: number, seconds = 3.2) { put(who, name); bind(words, () => put(words, message(line))); show(say, true); sayUntil = now + seconds; },
    tick(now: number) { if (!say.hidden && now > sayUntil) show(say, false); },
    count(text: string) { show(count, !!text); if (text) { bind(count, () => put(count, message(text))); count.classList.remove("go"); void count.offsetWidth; count.classList.add("go"); } },
    note(text: string, now: number) { put(who, ""); bind(words, () => put(words, message(text))); show(say, true); sayUntil = now + 2.6; },
    /** Six pins on the round map, heading up. range and size follow src/v2/gameplay/cdmx_minimap_radar.ts. */
    pins(list: { x: number; z: number; kind: number }[], fx: number, fz: number, heading: number) {
      if (!radar || radar.hidden) return;
      while (pins.children.length < list.length) pins.append(h("i"));
      const s = Math.sin(heading), c = Math.cos(heading);
      for (let i = 0; i < pins.children.length; i++) {
        const pin = pins.children[i] as HTMLElement, it = list[i];
        show(pin, !!it); if (!it) continue;
        const dx = it.x - fx, dz = it.z - fz, d = Math.hypot(dx, dz) || 1, far = d * 54 / 800 * 100 / 136 > 43;
        const k = Math.min(43, d * 54 / 800 * 100 / 136) / d;
        pin.style.left = (50 + (s * dz - c * dx) * k).toFixed(1) + "%"; pin.style.top = (50 - (s * dx + c * dz) * k).toFixed(1) + "%";
        put(pin, LETTER[it.kind]); const cls = TIER[it.kind] + (far ? " far" : ""); if (pin.className !== cls) pin.className = cls;
      }
    },
    hidePins() { for (const p of pins.children) (p as HTMLElement).hidden = true; },

    /** The card before the run. */
    start(today: string, bestToday: number | null, nick: string, boardOn: boolean, daily: boolean, choose: (c: StartChoice) => void, cancel: () => void) {
      card.replaceChildren(); card.dataset.kind = "start";
      const name = h("input"); name.type = "text"; name.maxLength = 16; name.value = nick; name.autocomplete = "off"; name.spellcheck = false;
      bind(name, () => {
        name.placeholder = tr("Tu apodo (opcional)", "Nickname (optional)");
        name.setAttribute("aria-label", tr("Apodo para el tablero, hasta 16 letras. Lo ven todos.", "Public leaderboard nickname, up to 16 characters."));
      });
      // Anónimo is the actual name shown by the service for an empty field.
      const who = h("div", "fv-who");
      who.append(name, h("small", "", () => tr("Este apodo lo ven todos. Si lo dejas vacío, sales como Anónimo.",
        "Everyone can see this nickname. Leave it blank to appear as Anónimo.")));
      const best = h("div", "fv-best"), table = h("ol", "fv-table");
      best.append(h("small", "", () => tr("Los mejores de hoy", "Today’s top scores")), table); best.hidden = true;
      const board = h("div", "fv-row"); if (boardOn) board.append(best, who);
      const legend = h("p", "fv-legend");
      for (let k = KINDS.length - 1; k >= 0; k--) {
        const chip = h("span", "", () => item(KINDS[k].es) + " " + KINDS[k].points);
        chip.prepend(h("i", TIER[k], LETTER[k])); legend.append(chip);
      }
      const go = button(() => tr("Ruta de hoy", "Today’s route") + " · " + routeDate(today), "main", () => choose({ mode: "daily", nick: name.value.trim() })); go.disabled = !daily;
      const free = button(() => tr("Práctica libre", "Free practice"), "", () => choose({ mode: "practice", nick: name.value.trim() }));
      const rows = h("div", "fv-buttons"); rows.append(go, free, button(() => tr("Ahorita no", "Not now"), "quiet", cancel));
      card.append(h("small", "", () => tr("Misión contra reloj", "Timed scrap run")), h("h2", "", "Fierro viejo"),
        h("p", "", () => tr("Cinco minutos y una camioneta de redilas. Las cosas salen en el mapa; en la banqueta te hace señas el dueño. Arrímate despacito y se sube sola.",
          "You have five minutes. Find items on the map and watch for people waving on the sidewalk. Pull up slowly and the truck loads itself.")),
        h("p", "", () => tr("Si juntas varias seguidas, cada una vale más.", "Pick up items quickly to build a streak and earn more points.")), legend,
        h("p", "fv-note", () => (bestToday === null ? tr("Hoy todavía no sales.", "No score yet today.") : bestScore(bestToday)) +
          (!daily ? tr(" Con parámetros de prueba solo hay práctica.", " Only practice is available with test settings.")
            : boardOn ? tr(" La ruta de hoy cuenta para el tablero.", " Today’s route counts toward the leaderboard.")
              : tr(" Sin tablero: tu marca se queda en este dispositivo.", " No leaderboard. Your score stays on this device."))),
        board, rows);
      show(card, true); root.dataset.state = "card"; show(root, true); (daily ? go : free).focus({ preventScroll: true });
      return {
        /** The first names on today's board, when it answers. */
        top(rows: Row[]) {
          rows = fair(rows);
          if (!rows.length || !best.isConnected) return;
          table.replaceChildren(...rows.slice(0, 3).map((row) => { const li = h("li"); li.append(h("span", "", row.nick), h("b", "", money(row.points))); return li; }));
          best.hidden = false;
        },
      };
    },
    loading(text: string) { card.replaceChildren(h("h2", "", "Fierro viejo"), h("p", "", () => message(text))); card.dataset.kind = "wait"; show(card, true); root.dataset.state = "card"; show(root, true); },
    /** The card after the run. */
    end(r: Result, again: () => void, leave: () => void) {
      card.replaceChildren(); card.dataset.kind = "end";
      const title = () => r.void ? tr("Vuelta anulada", "Run voided")
        : r.points >= 6000 ? tr("¡Rey del fierro viejo!", "King of scrap!")
        : r.points >= 3500 ? tr("¡Buena vuelta!", "Great run!")
        : r.points >= 1500 ? tr("Va saliendo para el gasto", "That’ll pay the bills")
        : r.items ? tr("Puro cascajo, pero algo es algo", "Every bit of scrap counts") : tr("Ni un tornillo", "Not even a screw");
      const stats = h("div", "fv-stats");
      for (const [n, es, en] of [
        [money(r.points), "puntos", "points"], [String(r.items), r.items === 1 ? "cosa" : "cosas", r.items === 1 ? "item" : "items"],
        [money(r.kg) + " kg", "de carga", "cargo"], [r.height.toFixed(1) + " m", "de pila", "pile height"],
        ["×" + String(Math.min(3, 1 + r.chain * .5)), "mejor racha", "best streak"],
      ]) {
        const s = h("div"); s.append(h("b", "", n), h("small", "", () => tr(es, en))); stats.append(s);
      }
      const list = h("p", "fv-legend");
      for (let k = KINDS.length - 1; k >= 0; k--) if (r.count[k]) {
        const chip = h("span", "", () => r.count[k] + " × " + item(KINDS[k].es));
        chip.prepend(h("i", TIER[k], LETTER[k])); list.append(chip);
      }
      const status = h("p", "fv-note fv-board"), table = h("ol", "fv-table"); table.hidden = true;
      const share = button(() => tr("Compartir", "Share"), "", () => void shareCard(r, share));
      const rows = h("div", "fv-buttons");
      rows.append(button(() => r.mode === "daily" ? tr("Otra vuelta", "Run again") : tr("Otra práctica", "Practice again"), "main", again),
        ...(r.void ? [] : [share]), button(() => tr("Salir", "Exit"), "quiet", leave));
      card.append(h("small", "", () => routeLabel(r)), h("h2", "", title));
      if (r.void) card.append(h("p", "fv-note", () => tr("No cuenta: " + r.void + ".", "This run doesn’t count (" + reasonEn(r.void) + ").")));
      if (r.picture) { r.picture.className = "fv-pile"; card.append(r.picture); }
      card.append(stats, list, h("p", "fv-note", () => r.mode === "practice" ? tr("La práctica no se guarda.", "Practice scores aren’t saved.")
        : r.record ? tr("¡Nueva marca tuya de hoy!", "New personal best today!")
          : r.best > 0 ? bestScore(r.best) : tr("Hoy todavía no tienes marca.", "No score yet today.")), status, table, rows);
      show(card, true); root.dataset.state = "card"; (rows.firstElementChild as HTMLElement).focus({ preventScroll: true });
      return {
        /** How the board answered. */
        board(text: string, top?: Row[], rank?: number) {
          bind(status, () => put(status, message(text)));
          top = fair(top);
          if (!top.length) return;
          table.replaceChildren(...top.slice(0, 5).map((row, i) => { const li = h("li", rank === i + 1 ? "me" : ""); li.append(h("span", "", row.nick), h("b", "", money(row.points))); return li; }));
          table.hidden = false;
        },
      };
    },
    closeCard() { show(card, false); },
    dispose() { ui.classList.remove("fv-on"); pins.remove(); root.remove(); },
  };
}

/** A tall picture in the selected language, made on this device. Nothing is uploaded. */
export async function shareCard(r: Result, button?: HTMLButtonElement) {
  const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!; await document.fonts?.ready;
  const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#1a2140"); sky.addColorStop(.55, "#7a2a63"); sky.addColorStop(1, "#f08a3c"); x.fillStyle = sky; x.fillRect(0, 0, W, H);
  x.fillStyle = "#f8f1e4"; x.textAlign = "center"; x.font = "700 138px 'Barlow Condensed', sans-serif"; x.fillText("FIERRO VIEJO", W / 2, 170);
  x.font = "600 44px 'Barlow Condensed', sans-serif"; x.fillStyle = "#f6c14b";
  x.fillText(routeLabel(r) + " · Ciudad de México", W / 2, 232);
  const px = 90, py = 280, pw = W - 180, ph = 560;
  x.save(); x.beginPath(); x.roundRect(px, py, pw, ph, 36); x.clip();
  if (r.picture) { const s = Math.max(pw / r.picture.width, ph / r.picture.height), w = r.picture.width * s, hh = r.picture.height * s; x.drawImage(r.picture, px + (pw - w) / 2, py + (ph - hh) / 2, w, hh); } else { x.fillStyle = "#0f1420"; x.fillRect(px, py, pw, ph); }
  x.restore(); x.lineWidth = 8; x.strokeStyle = "#f8f1e4"; x.beginPath(); x.roundRect(px, py, pw, ph, 36); x.stroke();
  x.fillStyle = "#f8f1e4"; x.font = "700 190px 'Barlow Condensed', sans-serif"; x.fillText(money(r.points), W / 2, 1030);
  x.font = "600 50px 'Barlow Condensed', sans-serif"; x.fillStyle = "#f6c14b"; x.fillText(tr("PUNTOS", "POINTS"), W / 2, 1086);
  x.fillStyle = "#f8f1e4"; x.font = "500 46px 'Barlow Condensed', sans-serif";
  const height = r.height.toFixed(1) + " m";
  x.fillText(load(r.items, r.kg) + " · " + tr("pila de " + height, height + " pile"), W / 2, 1160);
  const things = KINDS.map((k, i) => {
    const n = r.count[i];
    return n ? n + " " + item(k.es).toLowerCase() + tr("", n === 1 ? "" : k.id === "colchon" ? "es" : "s") : "";
  }).filter(Boolean).reverse().join(" · ");
  x.font = "400 36px 'Barlow Condensed', sans-serif"; x.fillStyle = "#ffe2c4"; x.fillText(things.length > 78 ? things.slice(0, 76) + "…" : things, W / 2, 1216, W - 100);
  x.font = "600 40px 'Barlow Condensed', sans-serif"; x.fillStyle = "#f8f1e4"; x.fillText(tr("¿Y tú cuánto fierro juntas?", "How much scrap can you collect?") + " · CDMX Roam", W / 2, 1296);
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/png"));
  if (!blob) return;
  const file = new File([blob], "fierro-viejo-" + r.day + ".png", { type: "image/png" }), text = tr("Junté " + money(r.points) + " puntos de fierro viejo en CDMX Roam.", "I scored " + money(r.points) + " points in Fierro viejo on CDMX Roam.");
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
  } catch (e) { if ((e as DOMException)?.name === "AbortError") return; }
  const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  if (button) {
    bind(button, () => put(button, tr("Imagen guardada", "Image saved")));
    setTimeout(() => bind(button, () => put(button, tr("Compartir", "Share"))), 2200);
  }
}
