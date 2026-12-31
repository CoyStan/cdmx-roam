import { Vector3 } from "three";
import type { Game } from "../../core/types";
import { el } from "../../ui/dom";
import { button, thumbnail } from "../portfolio/journal";
import { printCatalog } from "./print";
import "./panel.css";

export type Action = "go" | "next" | "extra" | "back" | "close" | "left" | "right" | "design" | "print" | "pin" | "wall" | "room"
  | "up" | "down" | "way" | "nudge" | "blue" | "seat" | "card";
type Key = "E" | "Q" | "B" | "A" | "D" | "Z" | "R" | "W" | "S";
export type Choice = { label:string; action:Action; key?: Key; strong?:boolean; value?:string; image?:string; selected?:boolean; aria?:string };
export interface Screen {
  stage:string;
  tag:string;
  caption?:string;
  text?:string;
  status?:string;
  picture?:string;
  buttons: Choice[];
  choices?: Choice[];
  walking?:boolean;
  gauge?:boolean;
  note?:string;
}

const put = (node: HTMLElement, value: string) => { if (node.textContent !== value) node.textContent = value; };
const show = (node: HTMLElement, on: boolean) => { if (node.hidden === on) node.hidden = !on; };

/** Shared street caption and controls. Keep the live bits (directions,
 * dialogue, light meter) independent of the current button elements. */
export function createMondayPanel(g: Game, act: (key:Action,value?:string)=>void) {
  const ui = document.querySelector<HTMLElement>("#ui")!, hud = ui.querySelector<HTMLElement>(".hud")!;
  const root = el("mo-live","section"), title = el("","strong"), label = el("","span"), line = el("","p");
  const top = el("mo-caption","section",title,label,line);
  const toast = el("mo-feedback","p");
  const notes = el("mo-hint","div");
  const buttons = el("mo-buttons"), choices = el("mo-choices"), rail = el("mo-rail","i");
  const value = el("","b"), gauge = el("mo-gauge","div",rail,value);
  const base = el("mo-bottom","div",toast,notes,gauge,choices,buttons);
  const staged = el("mo-easel");
  const marker = el("mo-follow","div",el("","span"),el("","i"));
  const aim = el("mo-aim","div");
  const targets = ["0","1"].map(pos => {
    const b = button("mo-pin","",()=>{ if (!g.paused) act("pin",pos); });
    b.dataset.peg = pos;
    return b;
  });
  const vector = new Vector3();
  toast.setAttribute("role","status");
  line.setAttribute("aria-live","polite");
  line.setAttribute("aria-atomic","true");
  choices.setAttribute("role","group");
  gauge.setAttribute("role","meter");
  gauge.setAttribute("aria-valuemin","0");
  gauge.setAttribute("aria-valuemax","100");
  marker.setAttribute("aria-hidden","true");
  aim.setAttribute("aria-hidden","true");
  root.append(staged,marker,aim,...targets,top,base);
  hud.append(root);
  ui.classList.add("fr-on","mo-on");
  let meter = -1, choice = "", guided = false, lastTarget = "", markerX = "", markerY = "";
  let go: HTMLButtonElement | undefined;
  let defs: Choice[] = [];
  function control(info: Choice) {
    const b = button(info.strong ? "mo-button mo-go" : "mo-button","",() => {
      if (g.paused || b.hidden) return;
      if (info.action==="print") void printCatalog(b,g.lang);
      else if (info.action==="card") {
        b.disabled=true;
        void import("../azul/proof").then(m=>b.isConnected ? m.printCards(b,g.lang) : undefined).catch(()=>{
          b.disabled=false;
          b.textContent=g.lang==="es"?"Reintentar":"Retry";
        });
      }
      else act(info.action,info.value);
    });
    b.dataset.mo = info.action;
    if (info.aria) b.setAttribute("aria-label",info.aria);
    else if (info.action==="left" || info.action==="right") {
      const left = info.action==="left";
      b.setAttribute("aria-label",g.lang==="es" ? left ? "Mover reflector a la izquierda" : "Mover reflector a la derecha"
        : left ? "Move reflector left" : "Move reflector right");
    }
    if (info.value) b.dataset.value = info.value;
    if (info.selected !== undefined) b.setAttribute("aria-pressed",String(info.selected));
    if (info.key) {
      const key = el("","kbd",info.key);
      key.setAttribute("aria-hidden","true");
      b.append(key);
      b.setAttribute("aria-keyshortcuts",info.key);
    }
    if (info.image) b.append(thumbnail(info.image,""));
    b.append(el("","span",info.label));
    if (info.strong) go = b;
    return b;
  }
  function draw(v: Screen) {
    go = undefined; meter = -1; choice = "";
    root.dataset.stage = v.stage;
    root.lang = g.lang;
    root.setAttribute("aria-label",v.tag);
    // GPS distances change every metre. Announce dialogue and interaction
    // prompts, leaving these continuous readings available on demand.
    notes.setAttribute("aria-live",v.stage==="trip" ? "off" : "polite");
    ui.classList.toggle("mo-lock",!v.walking);
    ui.classList.toggle("mo-home",v.stage === "home");
    put(title,v.tag);
    show(label,!!v.caption && v.caption!==v.tag); put(label,v.caption ?? "");
    show(line,!!v.text); put(line,v.text ?? "");
    put(notes,v.note ?? "");
    put(toast,v.status ?? "");
    defs = [...v.buttons,...(v.choices ?? [])];
    buttons.replaceChildren(...v.buttons.map(control));
    choices.replaceChildren(...(v.choices ?? []).map(control));
    choices.classList.toggle("mo-select",!!v.choices?.length && v.choices.every(c=>c.selected!==undefined));
    choices.setAttribute("aria-label",v.tag);
    show(choices,!!v.choices?.length);
    show(gauge,!!v.gauge);
    show(aim,!!v.gauge);
    for (const b of targets) {
      show(b,v.stage === "pin");
      b.setAttribute("aria-label",b.dataset.peg === "0" ? g.lang === "es" ? "Esquina izquierda" : "Left corner" :
        g.lang === "es" ? "Esquina derecha" : "Right corner");
    }
    show(marker,false);
    show(staged,!!v.picture);
    if (v.picture) staged.replaceChildren(el("mo-card","figure",thumbnail(v.picture,v.tag)));
    else staged.replaceChildren();
    guided = false;
  }
  function quality(amount: number) {
    const n = Math.floor(amount*100);
    if (n === meter) return;
    meter = n;
    rail.style.setProperty("--meter",n+"%");
    const ready = n >= 80;
    const text = ready ? g.lang === "es" ? "Firma legible" : "Signature clear" :
      g.lang === "es" ? "Hay reflejo" : "Glare";
    put(value,text);
    gauge.classList.toggle("mo-clear",ready);
    gauge.setAttribute("aria-label",text);
    gauge.setAttribute("aria-valuenow",String(n));
    if (go) go.disabled = !ready;
  }
  return {
    draw,quality,
    root,
    key(code:string) {
      const binding = defs.find(c => c.key && "Key"+c.key === code);
      if (binding && !(binding.strong && go?.disabled)) act(binding.action,binding.value);
      return !!binding;
    },
    status(message:string) { put(toast,message); },
    fixedClip() {
      const item = buttons.querySelector<HTMLButtonElement>('button[data-mo="pin"][data-value="0"]');
      if (item) item.disabled = true;
      defs = defs.filter(d=>d.action!=="pin" || d.value!=="0");
    },
    pinTargets(left:Vector3,right:Vector3,selected:number) {
      for (let i=0; i<targets.length; ++i) {
        const b = targets[i];
        vector.copy(i===0 ? left : right).project(g.camera);
        const x = ((vector.x+1)*50).toFixed(2)+"%", y = ((1-vector.y)*50).toFixed(2)+"%";
        if (b.style.left !== x) b.style.left = x;
        if (b.style.top !== y) b.style.top = y;
        show(b,selected !== i);
      }
    },
    line(text:string) { put(line,text); show(line,!!text); },
    hint(text:string) { put(notes,text); },
    primary(text:string, enabled=true) {
      if (go) { put(go.lastElementChild as HTMLElement,text); go.disabled = !enabled; }
    },
    selected(key:string) {
      if (key === choice) return;
      choice = key;
      for (const node of choices.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")) node.setAttribute("aria-pressed",String(node.dataset.value === key));
    },
    follow(x:number,y:number,z:number,tag:string) {
      if (!guided) { guided = true; show(marker,true); }
      vector.set(x,y,z).project(g.camera);
      const back = vector.z > 1;
      const h = Math.min(1,Math.max(-1,back ? -vector.x : vector.x));
      const v = Math.min(.7,Math.max(-.7,vector.y));
      const side = back || Math.abs(h)>.94 ? h<0 ? "left" : "right" : "ahead";
      const pos = "clamp(var(--l) + 48px,"+Math.round(500+500*h)/10+"vw,100vw - var(--r) - 48px)";
      const height = "clamp(138px,"+Math.round(500-500*v)/10+"vh,100vh - 140px)";
      if (lastTarget !== side) marker.dataset.side = lastTarget = side;
      put(marker.firstElementChild as HTMLElement,tag);
      if (markerX!==pos) marker.style.left = markerX = pos;
      if (markerY!==height) marker.style.top = markerY = height;
    },
    dispose() {
      root.remove();
      ui.classList.remove("fr-on","mo-on","mo-lock","mo-home");
    },
  };
}
