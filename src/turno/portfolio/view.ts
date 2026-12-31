import type { Game } from "../../core/types";
import type { Navigator } from "../../core/navigation";
import { el, ICON } from "../../ui/dom";
import { arrows, metres } from "../hud";
import { line } from "../copy";
import { prints, readBook, readPrint, sequence, temporary, type PrintId } from "./book";
import { hello, jobs, mom, monday, type JobId, type Pick } from "./copy";
import { button, download, thumbnail } from "./journal";
import { locations } from "./locations";
import { knot } from "../mono/save";
import "./view.css";

export type Phase = "trip" | "select" | "frame" | "review" | "sent";
export interface View {
  id: JobId; phase: Phase; pick: Pick; lead: PrintId;
  frameTime: number; cue: number; timer: number; quality: number;
  factor?: number; focus?: { x: number; y: number }; feedback?: "frame" | "wait" | "ready";
  image?: string; added: number; ready: boolean; distance: number;
  loading: boolean; near: boolean; failed: boolean;
}
export type Command = "primary" | "back" | "leave" | "journal" | "near" | "left" | "right" |
  "vera" | "lola" | "tere" | "centre" | "in" | "out";
const updateText = (el: HTMLElement, value: string) => { if (el.textContent !== value) el.textContent = value; };
const icon = (markup: string) => { const i = el("","i"); i.innerHTML = markup; return i; };

/** Build the controls once per state change. The focus mark follows the
 * person or prop, keeping the shutter still for fingers and keyboards. */
export function createFinder(g: Game, nav: Navigator, completed: ReadonlySet<string>, act: (what: Command) => void) {
  const ui = document.querySelector<HTMLElement>("#ui")!, hud = ui.querySelector<HTMLElement>(".hud")!;
  const root = el("fr-finder","section");
  const top = el("fr-context"), bottom = el("fr-bottom"), header = el("fr-caption","strong");
  const keyline = el("fr-byline","span"), letter = el("fr-letter","p");
  const tape = el("fr-ticket","div", el("","div",header,keyline));
  const frame = el("fr-finder-frame");
  const mark = el("fr-focus","div",el("","i"),el("","i"),el("","i"),el("","i"));
  frame.setAttribute("aria-hidden","true");
  mark.setAttribute("aria-hidden","true");
  const clock = el("fr-count","span");
  const bonus = el("fr-timing","span","+$25");
  const status = el("fr-status","span"), middle = el("fr-middle");
  const arrow = icon(""), distance = el("","b"), instruction = el("","span");
  const gps = el("fr-gps","div",arrow,el("","div",distance,instruction));
  clock.setAttribute("aria-live","polite"); header.setAttribute("aria-live","polite"); status.setAttribute("role","status");
  const label = (es: string, en: string) => g.lang === "es" ? es : en;
  const prior = readBook();
  const controls = (command: Command, message: string, style = "", key = "", symbol = "") => {
    const b = button(style,message,() => { if (!g.paused) act(command); });
    b.dataset.cmd = command;
    if (symbol) b.prepend(icon(symbol));
    if (key) {
      b.prepend(el("", "kbd", key));
      b.setAttribute("aria-keyshortcuts",key);
    }
    return b;
  };
  root.append(frame,mark,top,clock,middle,bottom);
  hud.append(root);
  ui.classList.add("fr-on");
  let cache = "", lastArrow = "", lastBearing = 0, lastX = -1, lastY = -1;
  let primary: HTMLButtonElement | undefined, scale: HTMLButtonElement | undefined;

  // The navigator only knows the street portion of a trip. From a plaza
  // point to the start of that street. At the far end point to the subject.
  function directions(v: View) {
    const { route, progressM, walkingM, nextTurn: turn, status } = nav.snapshot;
    const site = locations[v.id], end = route?.points[route.points.length-1];
    const gap = end ? Math.hypot(site.x-end.x,site.z-end.z) : 0;
    const approach = route && route.distanceM-progressM < 30 && v.distance <= gap+30;
    const target = walkingM && route ? route.points[0] : (approach || !turn) ? site : undefined;
    const direction = target ? "straight" : turn?.direction === "u-turn" ? "back" : turn?.direction ?? "straight";
    if (direction !== lastArrow) arrow.innerHTML = arrows[lastArrow = direction];
    const bearing = target ? Math.round((g.heading - Math.atan2(target.x-g.focus.x,target.z-g.focus.z))*180/Math.PI) : 0;
    if (lastBearing !== bearing) {
      lastBearing = bearing;
      arrow.style.transform = bearing ? `rotate(${bearing}deg)` : "";
    }
    const metresLeft = target ? walkingM ?? v.distance : turn?.distanceM ?? v.distance;
    updateText(distance,!target && direction !== "straight" && metresLeft < 7 ? line("here",g.lang) : metres(metresLeft));
    updateText(instruction,walkingM ? label("A la calle","To the street") :
      status === "pending" ? label("Calculando…","Routing…") :
      target ? g.mode === "drive" && approach && gap > 18 ? label("Sigue a pie","Walk from here") :
        label("Al destino","To location") : line(direction,g.lang));
  }

  function render(v: View) {
    const {id,phase,pick} = v, {lang} = g, job = jobs[id];
    const trip = phase === "trip", live = phase === "frame", sent = phase === "sent", review = phase === "review";
    const studio = id === "studio", counting = v.timer > 0;
    const waitForJoke = live && id === "tere" && pick === 1 && (v.cue < 0 || v.cue >= 3.1);
    const braking = trip && v.near && g.mode === "drive" && Math.abs(g.speed) > 1.25;
    const vehicle = trip && !v.near && !v.loading ? g.action : null;
    const key = [phase,lang,pick,v.near,braking,v.loading,v.failed,counting,waitForJoke,vehicle?.kind,vehicle?.name].join("");
    if (key !== cache) {
      const active = document.activeElement;
      const keep = live && root.dataset.phase === phase && active instanceof HTMLButtonElement && root.contains(active)
        ? active.dataset.cmd : undefined;
      cache = key;
      root.dataset.job = id;
      root.dataset.phase = phase;
      ui.classList.toggle("fr-expose",!trip);
      const index = sequence.indexOf(id)+1;
      const who = job.contact.split(" ")[0];
      const brief = hello(id,completed,id==="tere"?knot():undefined)[lang];
      keyline.textContent = "0"+index+"   /   "+who+" · "+job.area;
      header.textContent = job.title[lang];
      top.replaceChildren(live ? letter : tape);
      middle.replaceChildren();
      bottom.replaceChildren();
      frame.hidden = !live;
      mark.hidden = !live || studio;
      clock.hidden = !counting;
      gps.hidden = !trip || v.near || v.loading;
      primary = scale = undefined;
      const exit = controls("leave",label("Paseo libre","Free roam"),"fr-secondary","Q");
      const row = el("fr-row");
      if (trip) {
        const goal = label("Ir ahora","Go now");
        top.append(gps);
        if (!v.loading) {
          primary = controls(v.near ? "primary" : "near",
            v.near ? braking ? label("Frena para sacar la cámara","Brake to use camera") :
              studio ? label("Elegir ampliación","Pick a print") : label("Sacar cámara","Frame photo") : goal,
            "fr-main",v.near ? braking ? "" : "E" : "B",v.near ? ICON.camera : ICON.pin);
          primary.disabled = braking;
          row.append(primary);
        }
        letter.textContent = v.loading ? label("En camino…","On the way…") : v.near ? brief : job.brief[lang];
        top.append(letter);
        row.append(controls("journal",label("Encargo","Assignment"),"fr-secondary"));
        if (vehicle) {
          const kind = vehicle.vehicleId ?? g.vehicle;
          const bike = kind === "moto" || kind === "ecobici";
          const enter = vehicle.kind === "enter";
          const action = enter ? label("Subir",bike ? "Get on" : "Get in") : label("Bajar",bike ? "Get off" : "Get out");
          const ride = controls("primary",action,"fr-vehicle","E",ICON.exit);
          ride.setAttribute("aria-label",action+" · "+vehicle.name);
          ride.title = vehicle.name;
          ride.dataset.vehicle = vehicle.kind;
          row.append(ride);
        }
        bottom.append(row);
      } else if (phase === "select") {
        const tray = el("fr-board","section",el("","h2",label("¿Cuál va en la vitrina?","Which one goes in the window?")));
        const options = el("fr-grid");
        const book = readBook();
        for (const print of prints) {
          const page = book.pages[print], jpeg = readPrint(print,book), selection = jobs[print];
          const b = controls(print,"","fr-choice");
          b.setAttribute("aria-pressed",String(print === v.lead));
          b.append(jpeg ? thumbnail(jpeg,"") : icon(ICON.camera),el("","span",selection.choices[page?.pick ?? 0][lang]));
          options.append(b);
        }
        tray.append(options); middle.append(tray);
        row.append(controls("primary",label("Preparar el tripié","Set up tripod"),"fr-main","E",ICON.camera),exit);
        bottom.append(row);
      } else if (live) {
        const choices = el("fr-choices");
        for (const side of [0,1] as const) {
          const b = controls(side ? "right" : "left",job.choices[side][lang],"fr-lens",side?"D":"A");
          b.setAttribute("aria-pressed",String(pick === side));
          b.disabled = counting;
          choices.append(b);
        }
        const zoom = el("fr-zoom");
        for (const [cmd,text,es,en] of [["out","−","Alejar","Zoom out"],["centre","1×","Centrar","Recenter"],["in","+","Acercar","Zoom in"]] as const) {
          const b = controls(cmd,text);
          if (cmd === "centre") scale = b;
          b.setAttribute("aria-label",label(es,en));
          b.title = label(es,en);
          zoom.append(b);
        }
        if (!counting) middle.append(zoom);
        letter.textContent = job.direction[pick][lang];
        if (!studio && !prior.pages[id]?.best) top.append(bonus);
        bottom.append(choices);
        const joke = completed.has("centro") ? label("¡Miga!","Crumb!") : label("¡Pajarito!","Say cheese!");
        const title = counting ? label("Cancelar","Cancel") : studio ? label("Temporizador · 3 s","Self-timer · 3s") :
          waitForJoke ? joke : label("Tomar foto","Take photo");
        primary = controls("primary",title,"fr-main","E",ICON.camera);
        primary.setAttribute("aria-keyshortcuts","E Space");
        row.append(primary,controls("back",label("Atrás","Back"),"fr-secondary","Q"));
        bottom.append(row);
        if (keep) {
          const button = root.querySelector<HTMLButtonElement>(`[data-cmd="${keep}"]`);
          if (button && !button.disabled) button.focus({preventScroll:true});
        }
      } else if (review || sent) {
        const board = el("fr-board fr-review", "section");
        const image = v.image && thumbnail(v.image,job.choices[pick][lang]);
        const caption = el("","figcaption",job.choices[pick][lang]);
        const print = el("fr-negative","figure",image || icon(ICON.camera),caption);
        const text = el("fr-reply");
        if (sent) {
          const book = readBook();
          const result = v.added ? "+$"+v.added : v.failed ? label("Se conservó tu foto anterior.","Your previous photo was kept.") :
            label("Foto actualizada","Photo updated");
          text.append(el("fr-result","strong",result));
          if (studio && book.lead) {
            text.append(el("","b",lang==="es"?mom:"Mom"),el("","p",monday(book.lead,book.sitting?.pick ?? book.pages[book.lead]!.pick)[lang]),
              el("","b",who),el("","p",job.replies[pick][lang]));
          } else {
            text.append(el("","b",who),el("","p",job.replies[pick][lang]),el("","p",job.follow[lang]));
          }
          if (v.image && temporary(id)) text.append(download(v.image,id,label("Descargar antes de salir","Download before leaving")));
        } else {
          if (v.failed) text.append(el("","p",label("No se pudo guardar la imagen. Repite la toma o sigue sin foto.",
            "Couldn’t save the picture. Retake it or continue without a photo.")));
          else if (!studio && v.quality >= .78 && !prior.pages[id]?.best) caption.append(el("","b"," +$25"));
        }
        board.append(print);
        if (text.hasChildNodes()) board.append(text);
        middle.append(board);
        const next = studio ? label("Ver mi portafolio","My portfolio") : label("Siguiente encargo","Next assignment");
        const recipient = studio ? label("mamá","Mom") : who;
        const send = v.failed && prior.pages[id] ? label("Conservar la anterior","Keep previous") :
          v.failed ? label("Continuar","Continue") : label("Enviar a "+recipient,"Send to "+recipient);
        row.append(controls("primary",sent ? next : send,"fr-main","E"),
          sent ? exit : controls("back",label("Repetir","Retake"),"fr-secondary","Q"));
        bottom.append(row);
      }
      bottom.prepend(status);
    }
    if (phase === "select") for (const b of middle.querySelectorAll<HTMLButtonElement>("button[data-cmd]")) {
      const pressed = String(b.dataset.cmd === v.lead);
      if (b.getAttribute("aria-pressed")!==pressed) b.setAttribute("aria-pressed",pressed);
    }
    if (live) {
      if (counting) updateText(clock,String(Math.ceil(v.timer)));
      if (scale) updateText(scale,Number((v.factor ?? 1).toFixed(2))+"×");
      const feedback = v.feedback === "frame" ? "frame" : waitForJoke ? "cue" : v.feedback ?? "wait";
      if (root.dataset.focus !== feedback) root.dataset.focus = feedback;
      updateText(letter,feedback === "frame" ? label("Vuelve a encuadrar.","Bring the subject back in frame.") :
        id === "tere" && pick === 1 && !waitForJoke ? label("¡Ahí va la risa!","Here comes the laugh!") :
        job.direction[pick][lang]);
      mark.hidden = !v.focus || studio || feedback === "frame" || !v.ready;
      if (v.focus && !mark.hidden) {
        const x = Math.round(v.focus.x*1000), y = Math.round(v.focus.y*1000);
        if (x !== lastX || y !== lastY) {
          lastX = x; lastY = y;
          mark.style.transform = `translate3d(calc(${x/10}vw - 50%),calc(${y/10}vh - 50%),0)`;
        }
      }
      if (primary) primary.disabled = !v.ready;
    }
    if (!gps.hidden) directions(v);
  }
  return {
    render,
    alert(message: string) { status.textContent = message; },
    dispose() { ui.classList.remove("fr-on","fr-expose"); root.remove(); },
  };
}
