import { asset } from "../core/asset";
import type { Game } from "../core/types";
import { el, ICON, say } from "../ui/dom";
import { photoIsTemporary, readPhoto, readShift } from "./save";
import { readBook, windowPrint } from "./portfolio/book";
import { sweepFee } from "./portfolio/wallet";
import { nextStory } from "./portfolio/next";
import { contactLeads } from "./contacts";
import { deliveryLogo } from "./ahorita";
import type { Story } from "../v2/missions/stories";
import "./pause.css";

interface ShiftMenu {
  active(): boolean;
  canStart(): boolean;
  ending(): boolean;
  reset(): void;
  leave(): void;
  start(): void;
  assist(): boolean;
  setAssist(v: boolean): void;
  completed(): ReadonlySet<string>;
  route(story: Story): void;
  studio(): void;
  portfolio(): void;
  barrido(): void;
}

function time(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}

/** Keep the city's focus trap, settings, scroll position and Resume button.
 * The shift owns just one slot, which becomes a journal after the delivery. */
export function createShiftPause(g: Game, host: ShiftMenu) {
  const pause = document.querySelector<HTMLElement>("#ui .panel.pause")!;
  const root = pause.closest<HTMLElement>("#ui")!;
  const pending = say(el("pt-wait", "div"), "Preparando la moto…", "Getting the bike ready…");
  pending.setAttribute("role", "status");
  pending.hidden = true;
  root.querySelector(".hud")!.append(pending);
  const sheet = pause.closest<HTMLElement>(".sheet")!, resume = pause.querySelector<HTMLElement>(".menu .first")!;
  const slot = el("pt-break", "section");
  const chapter = el("pt-chapter", "h3");
  const service = el("pt-service", "span");
  service.innerHTML = deliveryLogo + "Ahorita";
  const guidance = el("pt-guide", "p");
  const label = el("", "span");
  const assist = el("pt-assist", "button", label, el("", "i"));
  assist.type = "button";
  assist.setAttribute("role", "switch");
  guidance.id = "pt-steering-help";
  assist.setAttribute("aria-describedby", guidance.id);
  function button(kind: string, run: () => void) {
    const b = el("item pt-" + kind, "button");
    b.type = "button";
    b.onclick = () => {
      if (sheet.hidden || !g.paused || b.hidden || b.disabled) return;
      run();
    };
    return b;
  }
  const reset = button("reset", () => { if (host.active() && !host.ending()) host.reset(); });
  const leave = button("leave", () => { if (host.active()) host.leave(); });
  const ride = el("pt-ride", "div", el("pt-heading", "div", chapter, service), assist, guidance, reset, leave);
  const start = () => { if (!host.active() && host.canStart()) host.start(); };
  const first = button("start", start), replay = button("replay", start);
  const leads = el("pt-contacts", "section");

  const summary = el("", "span"), amount = el("", "strong");
  const toggle = el("", "summary", summary, amount);
  const stats = el("pt-stats", "p");
  const image = el("", "img"), save = el("", "a");
  image.decoding = "async";
  save.download = "Roma-Norte-CDMX.jpg";
  const note = el("pt-studio-note", "p");
  const proof = el("pt-proof", "figure", image, el("", "figcaption", save, note));
  const studio = button("studio", () => {
    if (!host.active() && host.canStart() && readShift().runs) host.studio();
  });
  const windowLabel = el("", "span");
  studio.innerHTML = ICON.pin;
  studio.append(windowLabel);
  studio.hidden = true;
  image.onload = () => proof.classList.toggle("portrait", image.naturalHeight > image.naturalWidth);
  image.onerror = () => {
    proof.hidden = true;
    if (!windowPrint()) windowLabel.textContent=g.lang==="es"?"Ir a Foto Roma":"Go to Foto Roma";
  };
  const record = el("pt-log", "details", toggle, stats, proof, studio, replay, leads);
  slot.hidden = proof.hidden = true;
  const portfolio = button("portfolio", host.portfolio);
  const brief = el("", "span"), count = el("", "strong");
  portfolio.innerHTML = ICON.camera;
  portfolio.append(brief, count);
  const motion = button("motion", () => {
    if (!host.active() && host.canStart() && readShift().runs) host.barrido();
  });
  const invitation = el("","span"), fee = el("","strong");
  motion.append(invitation,fee);
  slot.append(ride,first,motion,portfolio,record);
  resume.after(slot);

  // Only read/decode the optional JPEG when the player opens their log.
  function photo() {
    if (sheet.hidden || !record.open || record.hidden) return;
    const saved = readPhoto(), exhibition = !!windowPrint();
    proof.hidden = !saved;
    studio.hidden = host.active();
    note.hidden = !host.active();
    note.textContent = g.lang === "es"
      ? "Tu foto está en la vitrina de Foto Roma. Vuelve aquí en paseo libre para marcar la ruta."
      : "Your print’s in the Foto Roma window. Come back here in free roam for directions.";
    if (exhibition) note.textContent = g.lang === "es" ? "Tu exposición está en Foto Roma." :
      "Your exhibition is up at Foto Roma.";
    windowLabel.textContent = !exhibition && !saved ? g.lang==="es"?"Ir a Foto Roma":"Go to Foto Roma" :
      exhibition ? g.lang === "es" ? "Ver mi exposición en Foto Roma" :
      "See my exhibition at Foto Roma" : g.lang === "es" ? "Ver mi foto en Foto Roma" : "See my print at Foto Roma";
    if (!saved) {
      image.removeAttribute("src");
      save.removeAttribute("href");
      proof.classList.remove("portrait");
    } else if (image.getAttribute("src") !== saved) {
      image.src = asset(saved);
      save.href = asset(saved);
    }
    if (host.active()) return;
    const en = g.lang === "en";
    leads.replaceChildren(el("", "h4", en ? "Contacts · Set route" : "Contactos · Marcar ruta"));
    for (const { story, message } of contactLeads(host.completed(), !!saved)) {
      const pin = button("lead", () => {
        if (!host.active() && host.canStart() && readShift().runs) host.route(story);
      });
      pin.dataset.story = story.id;
      pin.append(el("", "strong", story.character.split(" ")[0] + " · " + story.area),
        el("", "span", message[g.lang]));
      leads.append(pin);
    }
  }
  record.ontoggle = photo;

  function settings() {
    const en = g.lang === "en", on = host.assist();
    const touch = pause.closest("#ui")!.classList.contains("fingers");
    assist.setAttribute("aria-checked", String(on));
    label.textContent = en ? "Turn assist" : "Giro asistido";
    if (touch) {
      guidance.textContent = on
        ? en ? "Hold Gas. Tap the lit arrow to turn. Stop by the Beetle and tap Hand over order."
             : "Mantén Gas y toca la flecha que se ilumine para girar. Frena junto al Vocho y toca Entregar."
        : en ? "You control speed and steering. Brake before turns and stop by the Beetle."
             : "Tú controlas la velocidad y el giro. Frena antes de cada vuelta y detente junto al Vocho.";
    } else {
      guidance.textContent = on
        ? en ? "Hold W. Tap A or D when prompted to turn. Brake with S, then press E to deliver."
             : "Mantén W. Pulsa A o D cuando aparezca el aviso de giro. Frena con S y entrega con E."
        : en ? "W for gas, S to brake, A and D to steer. Brake before turns and stop by the Beetle."
             : "Acelera con W, frena con S y gira con A o D. Frena antes de cada vuelta y junto al Vocho.";
    }
  }
  assist.onclick = () => {
    if (sheet.hidden || !g.paused || !host.active() || host.ending()) return;
    host.setAssist(!host.assist());
    settings();
  };

  function sync() {
    if (sheet.hidden) return;
    // Free-roam shortcuts are sorted on open. Keep the current job first.
    if (resume.nextElementSibling !== slot) resume.after(slot);
    const active = host.active(), en = g.lang === "en";
    pause.classList.toggle("pt-shift", active);
    slot.hidden = !active && !host.canStart();
    if (slot.hidden) return;
    const title = en ? "First shift" : "Primer turno";
    const saved = readShift(), completed = saved.runs > 0;
    ride.hidden = !active;
    first.hidden = active || completed;
    // On the reward screen the journal is already the way to download
    // the shot, particularly when the browser cannot save it for later.
    record.hidden = !completed || (active && !host.ending());
    portfolio.hidden = record.hidden;
    motion.hidden = !completed || active;
    if (completed) {
      const sold = sweepFee();
      invitation.textContent = sold ? (en ? "Reshoot Luz’s Beetle" : "Repetir el barrido") :
        (en ? "Luz · The panning shot" : "Luz · El barrido");
      fee.textContent = sold ? "↻" : "$95";
      // Let the old, paid assignment live with the receipt after the
      // first sale. The next Foto Roma job then takes over the top row.
      if (sold && motion.parentNode !== record) record.insertBefore(motion,replay);
      if (!sold && motion.parentNode !== slot) slot.insertBefore(motion,portfolio);
      const book = readBook(), entries = Object.keys(book.pages).length;
      const cue = book.pages.studio && nextStory(g.lang,host.completed());
      brief.textContent = cue ? cue.from+" · "+cue.place :
        en ? "Foto Roma assignments" : "Encargos de Foto Roma";
      count.textContent = cue ? cue.badge : entries ? entries + "/4" : en ? "New" : "Nuevo";
      portfolio.setAttribute("aria-label","Foto Roma · "+brief.textContent+" · "+count.textContent);
    }
    replay.hidden = leads.hidden = active;
    if (active) {
      const ending = host.ending();
      chapter.textContent = ending ? (en ? "Order delivered" : "Pedido entregado") : title;
      reset.hidden = assist.hidden = guidance.hidden = ending || !pending.hidden;
      reset.textContent = en ? "Back on route" : "Volver a la ruta";
      leave.textContent = ending ? (en ? "Free roam" : "Paseo libre") : (en ? "Leave delivery" : "Salir del reparto");
      if (!ending) settings();
    } else if (!completed) first.textContent = saved.interrupted ? (en ? "Resume first shift" : "Retomar primer turno") : title;
    if (!record.hidden) {
      summary.textContent = title;
      amount.textContent = "$" + saved.paid;
      const runs = en ? (saved.runs === 1 ? "delivery" : "deliveries") : (saved.runs === 1 ? "entrega" : "entregas");
      const best = saved.bestTime ? " · " + (en ? "Best " : "Récord ") + time(saved.bestTime) : "";
      stats.textContent = saved.runs + " " + runs + best;
      replay.textContent = saved.interrupted ? (en ? "Resume first shift" : "Retomar primer turno")
        : (en ? "Replay first shift" : "Repetir primer turno");
      image.alt = en ? "Your photo in Roma Norte" : "Tu foto en la Roma Norte";
      save.textContent = photoIsTemporary() ? (en ? "Download before leaving" : "Descárgala antes de salir")
        : (en ? "Download photo" : "Descargar foto");
      photo();
    }
  }

  // Watching the dialog covers transitions from another already-paused
  // sheet. No global game listeners remain when this chapter is disposed.
  const watch = new MutationObserver(sync);
  watch.observe(sheet, { attributes: true, attributeFilter: ["hidden"] });
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  sync();
  return { pending(on: boolean) {
    root.classList.toggle("pt-loading", on);
    pending.hidden = !on;
    sync();
  }, dispose() {
    watch.disconnect();
    root.classList.remove("pt-loading");
    pending.remove();
    pause.classList.remove("pt-shift");
    slot.remove();
  } };
}
