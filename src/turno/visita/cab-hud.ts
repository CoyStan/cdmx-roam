import type { Navigator } from "../../core/navigation";
import { el } from "../../ui/dom";
import type { Desk } from "../azul/scene";
import { arrows, metres } from "../hud";
import { button, thumbnail } from "../portfolio/journal";
import type { Line } from "../portfolio/copy";
import "./cab.css";

export type CabAction="go"|"guide"|"recover"|"book";
export type Ride = {
  near:boolean; slow:boolean; started:boolean; guided:boolean;
  stuck:boolean; gap:number; line:string; shown:boolean;
};
const put=(e:HTMLElement,value:string)=>{ if (e.textContent!==value) e.textContent=value; };
const show=(e:HTMLElement,yes:boolean)=>{ if (e.hidden===yes) e.hidden=!yes; };
export function cabHud(ctx:Desk,trip:{id:string;place:Line;speaker:Line},nav:Navigator,act:(key:CabAction)=>void,hasPhoto:boolean) {
  const {g,text,ui}=ctx, shell=document.getElementById("ui")!;
  ui.draw({stage:"cab",tag:"",buttons:[],walking:true});
  const root=el("pf-run vm-cab","section");
  root.dataset.trip=trip.id;
  shell.classList.add("turno-on","pf-riding");
  function command(key:CabAction,hotkey:string) {
    const b=button("pf-command","",()=>{ if (!g.paused) act(key); });
    b.dataset.cab=key;
    b.setAttribute("aria-keyshortcuts",hotkey);
    return b;
  }
  const guide=command("guide","R"),reset=command("recover","Z"),book=command("book","B");
  const place=el("","b"), dist=el("","small");
  const head=el("pf-head","div",place,dist), tools=el("pf-toggles","div",guide,book);
  const meter=el("pf-loadout","div",head,tools);
  const arrow=el("","i"), step=el("","b"), gps=el("pf-turn","div",arrow,step);
  const from=el("","strong"), remark=el("","span"), note=el("pf-call","div",from,remark);
  note.setAttribute("role","status");
  const snap=command("go","E"), buttons=el("pf-pedals","div",snap,reset);
  const photo=hasPhoto ? el("vm-glimpse","figure") : undefined;
  root.append(meter,gps,note,buttons);
  if (photo) root.append(photo);
  else snap.hidden=true;
  ui.root.after(root);
  let stage="",mode="",last="",locale="",active="";
  function render(v:Ride) {
    const next=v.near ? "stop" : v.started ? "ride" : "start";
    const touch=shell.classList.contains("fingers")?"yes":"no";
    if (touch!==mode) root.dataset.touch=mode=touch;
    const value=String(v.guided);
    if (v.near || next!==stage || value!==active || locale!==g.lang) {
      if (next!==stage) root.dataset.stage=stage=next;
      locale=g.lang;
      put(place,trip.place[g.lang]);
      put(from,trip.speaker[g.lang]);
      show(snap,hasPhoto || v.near);
      put(snap,v.near ? v.slow ? text("Bajar","Get out") : text("Frena","Brake") :
        hasPhoto ? text("Pedir foto","Ask for a photo") : "");
      snap.disabled=v.near && !v.slow;
      put(reset,text("Reubicar","Recenter"));
      put(guide,text("Guía","Assist")+(v.guided ? " ✓" : ""));
      put(book,text("Viaje","Ride"));
      if (active!==value) guide.setAttribute("aria-pressed",active=value);
      guide.setAttribute("aria-label",text("Dirección asistida","Steering assist"));
      book.setAttribute("aria-label",text("Opciones del viaje","Ride options"));
    }
    show(reset,v.stuck && !v.near);
    if (photo) show(photo,v.shown && !v.near);
    const gpsData=nav.snapshot, nextTurn=gpsData.nextTurn;
    const turn=v.near || !nextTurn && v.gap<125 ? "finish" : nextTurn?.direction==="u-turn" ? "back" :
      nextTurn?.direction ?? "straight";
    if (turn!==last) arrow.innerHTML=arrows[last=turn];
    put(step,metres(v.near ? v.gap : nextTurn?.distanceM ?? v.gap));
    put(dist,text("Taxi rosa · ","Pink taxi · ")+metres(gpsData.route ? gpsData.remainingM : v.gap));
    show(note,!!v.line);
    put(remark,v.line);
  }
  return {
    render,
    preview(image:string) {
      photo?.replaceChildren(thumbnail(image,text("La foto de mamá","Mom’s picture")));
    },
    dispose() {
      root.remove(); shell.classList.remove("turno-on","pf-riding");
    },
  };
}
