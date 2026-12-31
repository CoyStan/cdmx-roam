import type { Game } from "../../core/types";
import type { Navigator } from "../../core/navigation";
import { el } from "../../ui/dom";
import { arrows, metres } from "../hud";
import { button } from "./journal";
import { errands } from "./deliveries";
import { createLoupe } from "./envelope";
import type { Line } from "./copy";
import type { RideId } from "./wallet";
import "./parcel.css";

export type ParcelAction = "leave" | "handoff" | "next" | "guide" | "reset" | "options";
export type RideView = {
  loading: boolean; underway: boolean; near: boolean; slow: boolean; stuck: boolean; guided: boolean;
  clock: number; distance: number; pickup?: number; seen: boolean; collected: boolean;
  from: string; note?: Line; result?: Line; added?: number; temporary?: boolean;
};
const put = (node: HTMLElement, value: string) => { if (node.textContent !== value) node.textContent = value; };
const show = (node: HTMLElement, on: boolean) => { if (node.hidden === on) node.hidden = !on; };

export function createParcelHud(g: Game, nav: Navigator, id: RideId, cargo: HTMLElement, act: (key: ParcelAction) => void) {
  const ui = document.querySelector<HTMLElement>("#ui")!, hud = ui.querySelector<HTMLElement>(".hud")!;
  const job = errands[id === "atole" ? "atole" : "negative"], film = id === "film";
  const root = el("pf-run","section"), label = el("","b"), stats = el("","small");
  root.dataset.ride = id;
  function command(key: ParcelAction, shortcut = "") {
    const c = button("pf-command","",() => { if (!g.paused) act(key); });
    c.dataset.run = key;
    if (shortcut) c.setAttribute("aria-keyshortcuts",shortcut);
    return c;
  }
  const guide = command("guide","R"), reset = command("reset","Z"), options = command("options","B");
  const heading = el("pf-head","div",label,stats), tools = el("pf-toggles","div",guide,options);
  const meter = el("pf-loadout","div",heading,cargo,tools);
  const arrow = el("","i"), next = el("","b"), gps = el("pf-turn","div",arrow,next);
  const from = el("","strong"), message = el("","span"), chip = el("pf-call","div",from,message);
  chip.setAttribute("role","status");
  const action = command("handoff","E"), back = command("leave","Q"), advance = command("next","E");
  const bottom = el("pf-pedals","div",action,reset);
  const result = el("","h2"), sender = el("","b"), answer = el("","p"), status = el("","small");
  const frame = el("pf-proof");
  const receipt = el("pf-receipt","article",frame,result,sender,answer,status,el("pf-choices","div",advance,back));
  receipt.setAttribute("role","status");
  const slip = el("pf-finish","div",receipt);
  root.append(meter,gps,chip,bottom,slip);
  hud.append(root);
  ui.classList.add("turno-on","pf-riding");
  const text = (es: string,en: string) => g.lang === "es" ? es : en;
  let lastArrow = "", second = -1, lastNear = "", lastLocale = "";
  let loupe: ReturnType<typeof createLoupe> | undefined;
  function render(v: RideView) {
    const lang = g.lang, done = !!v.result, touch = ui.classList.contains("fingers");
    const stage = done ? "paid" : v.loading ? "loading" : v.near ? "stop" : v.collected ? "collected" :
      v.pickup !== undefined ? "pickup" : v.underway ? "ride" : "start";
    if (stage !== lastNear || lastLocale !== lang) {
      root.dataset.stage = lastNear = stage;
      lastLocale = lang;
      show(slip,done); show(meter,!done); show(bottom,!done);
      show(gps,!done && !v.loading && !v.near);
      ui.classList.toggle("turno-end",done);
      put(label,job.goal[lang]);
      put(options,text("Encargo","Job"));
      put(reset,text("Reubicar","Recenter"));
      if (v.result) {
        if (v.collected) {
          if (!loupe) {
            loupe = createLoupe(g,cargo);
            frame.append(loupe.element);
          }
          loupe.update();
        } else if (cargo.parentElement !== frame) frame.append(cargo);
        put(result,v.added ? "+$"+v.added : text("¡Entregado!","Delivered!"));
        put(sender,job.sender);
        put(answer,v.result[lang]);
        put(status,v.temporary ? text("El pago se guarda en esta sesión.","Payment saved for this session.") : "");
        put(advance,film ? text("Entrar a Foto Roma","Meet Luz") : text("Hablar con Lola","Talk to Lola"));
        put(back,text("Paseo libre","Free roam"));
        show(chip,false);
      }
      second = -1;
    }
    if (done) return;
    const time = Math.ceil(v.clock);
    if (time !== second) {
      second = time;
      let value = v.loading ? text("En camino…","On the way…") : job.name[lang];
      if (film && v.underway) value = time ? text("Extra","Bonus")+" · "+Math.floor(time/60)+":"+String(time%60).padStart(2,"0") :
        text("Hay otra tanda","Next print run");
      put(stats,value);
    }
    const here = v.pickup !== undefined, stop = v.near && !v.loading;
    show(action,stop); show(reset,v.stuck && !stop && !v.loading);
    show(tools,!v.loading);
    if (stop) {
      action.disabled = !v.slow;
      put(action, v.slow ? text("Entregar","Deliver") : text("Frena","Brake"));
    }
    const assisted = String(v.guided);
    if (guide.getAttribute("aria-pressed") !== assisted) guide.setAttribute("aria-pressed",assisted);
    put(guide,v.guided ? text("Guía ✓","Assist ✓") : text("Guía","Assist"));
    const name = text("Dirección asistida","Steering assist");
    if (guide.getAttribute("aria-label") !== name) guide.setAttribute("aria-label",name);
    const note = v.loading ? "" : stop ? job.arrived[lang] : v.note?.[lang] ??
      (v.underway ? "" : (film ? text("¡Dale gas! ","Hit the gas! ") : text("Dale suave al gas. ","Easy on the gas. "))+
        job.moving[lang]);
    show(chip,!!note);
    if (note) {
      put(from,stop || !v.underway ? job.sender : v.from);
      put(message,note);
    }
    if (!v.near && !v.loading) {
      const step = nav.snapshot.nextTurn;
      const turn = here || !step && v.distance < 125 ? "finish" : step?.direction === "u-turn" ? "back" : step?.direction ?? "straight";
      if (lastArrow !== turn) arrow.innerHTML = arrows[lastArrow = turn];
      put(next,(here ? text("Taxi · ","Cab · ") : "") + metres(v.pickup ?? step?.distanceM ?? v.distance));
    }
    const key = touch ? "yes" : "no";
    if (root.dataset.touch !== key) root.dataset.touch = key;
  }
  return {
    render,
    dispose() { loupe?.dispose(); root.remove(); ui.classList.remove("turno-on","turno-end","pf-riding"); },
  };
}
