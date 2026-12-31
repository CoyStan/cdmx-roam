import type { Game } from "../core/types";
import { el, ICON, tr } from "../ui/dom";
import { wrap } from "../drive/body";
import { courses, type Branch } from "./course";
import type { Run } from "./rules";
import type { Time } from "./records";
import { luzTimes } from "./pace";
import "./race.css";

export type Result = Time & {
  previous?: Time; best?: Time; otherBest?: Time; record: boolean; sessionOnly: boolean;
  branch: Branch; outcome: "win"|"tie"|"loss"; attempt: number; spilled: number;
};
type Actions = { close():void; restart():void; recover():void; lead():void };

function stamp(t: number) {
  const ticks = Math.round(t*100);
  return Math.floor(ticks/6000) + ":" + String(Math.floor(ticks/100)%60).padStart(2,"0") +
    "." + String(ticks%100).padStart(2,"0");
}
const difference = (a:number,b:number) => (Math.round(a*100)-Math.round(b*100))/100;
const seconds = (t:number) => Math.abs(t).toFixed(Math.abs(t)<.95 ? 2 : 1)+" s";
const signed = (t:number) => (t<0?"−":t>0?"+":"") + seconds(t);

// Name the leader at each stripe. A driver can come from behind or lose
// the lead on Orizaba, even when the two displayed times almost match.
function leader(delta: number) {
  if (!delta) return tr("Empate","Tie");
  const name = delta < 0 ? tr("Tú","You") : "Luz";
  const gap = Math.abs(delta);
  return name + tr(" por "," by ") + (gap < 60 ? gap.toFixed(2)+" s" : stamp(gap));
}

function reaction(r: Result) {
  const margin = difference(r.finish,luzTimes.finish);
  if (!margin) return tr("¿Quién tomó la foto?","Who’s got the finish photo?");
  if (margin > 0 && margin <= .75) return tr("¡Por poquito! ¿Otra?","That was close. Again?");
  if (r.spilled === 3) return tr("¿Trajiste azúcar? Ya hay para la naranjada.","Got sugar? We’ve got enough for punch.");
  if (r.spilled === 1) return tr("¿Y mi jugo de naranja?","So where’s my orange juice?");
  if (r.spilled === 2) return tr("Tú pon los limones, yo pongo los tacos.","You bring the limes, I’ll bring the tacos.");
  if (r.outcome === "win") {
    if (r.previous && difference(r.previous.finish,luzTimes.finish) < 0 && r.attempt%2)
      return tr("Nico quiere foto de los dos. ¡Bájale!","Nico wants us both in the shot. Slow down!");
    if (r.branch === "cut") return tr("Ah, conque sí te sabías el atajo.","So you did know the shortcut.");
    return r.attempt%2
      ? tr("A ver si muy rápido en mi Vocho.","Let’s see you do that in my Vocho.")
      : tr("¿Y yo para qué di tanta vuelta?","Why did I take all those turns?");
  }
  if (margin > 20) return tr("¿Pasaste por pan?","Did you stop for pastries?");
  return r.branch === "avenue"
    ? tr("Te guardé lugar en el semáforo.","Saved you a spot at the light.")
    : tr("Te faltó echarle ganas… al freno.","A little more effort… on the brakes.");
}

const paths = {
  fork:"M10 29V4M3 11L10 4L17 11M10 20H29M22 13L29 20L22 27",
  left:"M25 28V16Q25 10 19 10H5M12 3L5 10L12 17",
  right:"M7 28V16Q7 10 13 10H27M20 3L27 10L20 17",
  bearRight:"M6 29V24L25 5M10 5H25V20",
  bearLeft:"M26 29V24L7 5M22 5H7V20",
  straight:"M16 29V4M6 14L16 4L26 14",
  back:"M25 29V12A9 9 0 0 0 7 12V25M1 18L7 25L13 18",
  finish:"M6 30V4H27L22 11L27 18H6",
};
type Signal = keyof typeof paths;

export function raceHud(g: Game, actions: Actions) {
  const root = document.getElementById("ui")!;
  const clock = el("", "time", "0:00.00");
  const launch = el("aj-launch","span");
  const timer = el("aj-timer", "div", el("aj-flag", "i"), clock, launch);
  const arrow = el("aj-arrow","i");
  arrow.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/></svg>';
  const path = arrow.querySelector("path")!;
  const street = el("", "span"), dist = el("", "strong"), hint = el("aj-brake","span");
  const cue = el("aj-cue","div",arrow,street,dist);
  const guide = el("aj-guide","div",cue,hint);
  const cross = el("aj-cross","div");
  cross.setAttribute("role","status");
  function button(name:string,key:string,press:()=>void) {
    const b = el("aj-"+name, "button", el("", "kbd",key), el("","span"));
    b.type = "button";
    b.setAttribute("aria-keyshortcuts",key);
    b.onclick = () => { if (!g.paused && !b.hidden) { press(); b.blur(); } };
    return b;
  }
  const exit = button("exit","Q",actions.close);
  exit.replaceChildren();
  exit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
  const rescue = button("rescue","Z",actions.recover);
  const retry = button("retry","R",actions.restart), resume = button("roam","Q",actions.close);
  const lead = button("lead","B",actions.lead);
  const pin = el("", "i");
  pin.innerHTML = ICON.pin;
  lead.querySelector("span")!.before(pin);
  const heading = el("", "h2"), owner = el("", "span"), total = el("", "strong");
  const times = el("aj-times","div",el("aj-time","div",owner,total),
    el("aj-detail-time","div",el("","span","Luz"),el("","strong",stamp(luzTimes.finish))));
  const crossing = el("","span"), flag = el("","span"), atCrossing = el("","b"), atFlag = el("","b");
  const margins = el("aj-margins","div",crossing,atCrossing,flag,atFlag);
  const personal = el("aj-personal","div"), other = el("aj-other","div"), session = el("aj-session","div");
  const reply = el("aj-reply","p");
  const slip = el("aj-slip","div",heading,times,margins,personal,other,session);
  const result = el("aj-result","section",slip,el("aj-options","div",retry,resume),el("aj-story","div",reply,lead));
  slip.setAttribute("role","status");
  const speech = el("aj-speech","div",el("","b","Luz"),el("","span"));
  speech.setAttribute("role","status");
  const panel = el("aj","section",timer,cross,guide,exit,rescue,speech,result);
  panel.setAttribute("aria-label",tr("¿Te sabes un atajo?", "Know a shortcut?"));
  root.querySelector(".hud")!.append(panel);
  const fingers = () => root.classList.contains("fingers");
  let prev: Signal | undefined, lastLanguage = "", vsBest: number | undefined, vsLuz = 0;
  let limes = false;
  function label(b: HTMLButtonElement, msg: string) { b.querySelector("span")!.textContent = msg; }
  function language() {
    const leave = tr("Salir de la carrera","Leave race")+" (Q)";
    exit.title = leave; exit.setAttribute("aria-label",leave);
    label(retry, tr("Revancha","Rematch"));
    label(resume,tr("Seguir","Keep driving"));
    label(rescue,tr("Volver a la ruta","Back on track"));
    label(lead,tr("Carrera nocturna · Zócalo","Night race · Zócalo"));
    lead.title = tr("Carrera nocturna · Zócalo. Ver ruta a Foto de llegada","Night race · Zócalo. Show directions to Photo Finish");
    lead.setAttribute("aria-label",lead.title);
    crossing.textContent = tr("Cruce","Crossing");
    flag.textContent = tr("Meta","Finish");
    session.textContent = tr("Esta sesión solamente","This session only");
    panel.setAttribute("aria-label",tr("¿Te sabes un atajo?", "Know a shortcut?"));
    speech.lastElementChild!.textContent = tr("¿Te sabes un atajo? Porque yo sí.","Know a shortcut? I do.");
    lastLanguage = g.lang;
  }
  function showSignal(kind: Signal, text: string, metres?: number, message = "", braking = false) {
    if (prev !== kind) { path.setAttribute("d",paths[kind]); prev = kind; }
    if (street.textContent !== text) street.textContent = text;
    const value = metres == null ? "" : Math.max(0,Math.round(metres))+" m";
    if (dist.textContent !== value) dist.textContent = value;
    dist.hidden = !value;
    if (hint.textContent !== message) hint.textContent = message;
    hint.hidden = !message;
    guide.classList.toggle("braking",braking);
  }
  function reset() {
    limes = false;
    result.hidden = rescue.hidden = cross.hidden = true;
    timer.hidden = exit.hidden = launch.hidden = false;
    guide.hidden = clock.hidden = true;
    root.classList.remove("atajo-result");
    panel.dataset.phase = "grid";
    clock.textContent = "0:00.00";
    speech.hidden = true;
    panel.removeAttribute("data-route");
  }
  function showResult(r: Result) {
    const diff = r.previous ? difference(r.finish,r.previous.finish) : 0;
    root.classList.add("atajo-result");
    panel.dataset.phase = "finish";
    result.hidden = false;
    timer.hidden = cross.hidden = guide.hidden = speech.hidden = exit.hidden = rescue.hidden = true;
    heading.textContent = r.outcome === "win" ? tr("¡Le ganaste!", "You beat Luz!") :
      r.outcome === "loss" ? tr("Ganó Luz","Luz wins") : tr("¡Empate!","Dead heat!");
    const route = r.branch === "cut" ? tr("Atajo","Shortcut") : tr("Avenida","Avenue");
    owner.textContent = tr("Tú · ","You · ")+route;
    clock.textContent = total.textContent = stamp(r.finish);
    atCrossing.textContent = leader(difference(r.split,luzTimes.split));
    atFlag.textContent = leader(difference(r.finish,luzTimes.finish));
    personal.hidden = !r.best;
    personal.textContent = !r.previous ? tr("Tu primer tiempo","First time on this route")
      : r.record ? tr("Le bajaste ","You shaved off ")+seconds(diff)
      : diff > 0 ? tr("Tu récord ","Your best ")+stamp(r.previous.finish)
      : tr("Igualaste tu récord","You matched your best");
    session.hidden = !r.sessionOnly;
    other.hidden = !r.otherBest;
    if (r.otherBest) {
      const alternate = r.branch === "cut" ? tr("Avenida","Avenue") : tr("Atajo","Shortcut");
      const comparison = !r.previous ? tr("primer tiempo","first run")
        : r.record ? "−"+seconds(diff)
        : diff > 0 ? tr("récord ","best ")+stamp(r.previous.finish)
        : tr("igualaste tu récord","matched your best");
      personal.textContent = route+" · "+comparison;
      other.textContent = alternate+tr(" · récord "," · best ")+stamp(r.otherBest.finish);
    }
    reply.textContent = "Luz  “"+reaction(r)+"”";
    lead.hidden = r.outcome !== "win";
  }
  function reunion(t: number, best?: Time) {
    vsBest = best ? difference(t,best.split) : undefined;
    vsLuz = difference(t,luzTimes.split);
    cross.classList.toggle("ahead",vsLuz <= 0);
  }
  function showCross() {
    const gap = !vsLuz ? tr("A la par","Neck and neck")
      : vsLuz<0 ? seconds(vsLuz)+tr(" delante"," ahead") : seconds(vsLuz)+tr(" detrás"," behind");
    cross.textContent = gap + (vsBest !== undefined ? tr("  ·  Marca  ","  ·  Best  ")+signed(vsBest) : "");
  }
  function update(run: Run,t: number,ready: boolean,r: Result|undefined,attempt: number) {
    const changed = lastLanguage !== g.lang;
    if (changed) language();
    if (r) return showResult(r);
    const road = courses[run.branch ?? "avenue"];
    const next = road.gates[run.next];
    const phase = t === 0 ? "grid" : ready ? "lost" : "race";
    if (panel.dataset.phase !== phase) panel.dataset.phase = phase;
    if (run.branch !== (panel.dataset.route || null)) {
      if (run.branch) panel.dataset.route = run.branch;
      else panel.removeAttribute("data-route");
    }
    clock.textContent = stamp(t);
    speech.hidden = !!t || !!attempt;
    rescue.hidden = !ready;
    const split = run.split !== null && t-run.split <= 4;
    if (split && (cross.hidden || changed)) showCross();
    cross.hidden = !split;
    clock.hidden = !t;
    launch.hidden = !!t;
    guide.hidden = !t;
    if (!t) {
      launch.textContent = fingers() ? tr("Mantén Gas","Hold Gas") : tr("Acelera con W","Hold W to go");
      return;
    }
    if (run.wrong) {
      const target = run.missed?.approach ?? next;
      const bearing = wrap(Math.atan2(target.x-g.focus.x,target.z-g.focus.z)-g.heading);
      const distance = Math.hypot(target.x-g.focus.x,target.z-g.focus.z);
      if (run.retreat > 4 && !run.missed && Math.abs(bearing) > 2.45)
        return showSignal("back", tr("Da la vuelta","Turn around"));
      return showSignal(Math.abs(bearing) > 2.45 ? "back" : Math.abs(bearing) < .42 ? "straight" : bearing>0?"left":"right",
        run.missed?.street ?? next.street,distance,run.missed ? tr("Vuelve a cruzar","Cross again") : "");
    }
    const brake = (g.speed*g.speed-120)/34 + g.speed*.36+12;
    if (!run.branch) {
      const d = courses.cut.forkS-run.s;
      // The first right is Orizaba, the home stretch. Let the driver
      // clear it before offering the turn at Córdoba. Leave the junction
      // itself clear while either exit can still earn the branch gate.
      if (run.s < 46) return showSignal("straight", tr("Hasta Córdoba","To Córdoba"), d);
      if (d <= 2) { guide.hidden = true; return; }
      const slow = d <= brake && g.speed>14;
      return showSignal("fork",tr("Avenida o atajo","Avenue or shortcut"),d,
        slow ? tr("Frena si vas a la derecha","Brake to turn right") : tr("Atajo a la derecha","Shortcut on the right"),slow);
    }
    if (run.branch === "avenue" && run.s < 381) {
      // Lead the weave by about .7 s. A slow driver used to see a left
      // arrow before the orange van. Don't flip it back under braking.
      if (run.s < 295) limes = false;
      if (run.s > 331 - Math.min(24, g.speed*.7)) limes = true;
      const d = (limes ? 359 : 315) - run.s;
      const slow = !limes && g.speed > 27.5 && d < 38 + g.speed*.46 + (g.speed*g.speed-729)/32;
      return showSignal(limes ? "bearLeft" : "bearRight", limes ? tr("Limones","Limes") : tr("Naranjas","Oranges"),
        d>0 ? d : undefined, slow ? tr("Bájale","Ease off") : tr("Entre los puestos","Weave through"),slow);
    }
    const turn = road.turns.find(v=>v.s>run.s-5);
    if (!turn) return showSignal("finish",tr("Meta","Finish"),road.end-run.s);
    const d = turn.s-run.s;
    const slow = d<=brake && g.speed>14;
    showSignal(turn.direction, turn.street, d, slow ? tr("Frena","Brake") : "",slow);
  }
  reset();
  return {
    reset, reunion, update,
    dispose() { root.classList.remove("atajo-result"); panel.remove(); },
  };
}
