import type { Game } from "../../core/types";
import { asset } from "../../core/asset";
import { el, ICON } from "../../ui/dom";
import { metres } from "../hud";
import type { Mode, Take } from "./lens";
import "./hud.css";

export type Stage = "ride" | "ready" | "live" | "review" | "posted";
export type Action = "go" | "assist" | "again" | "reset" | "leave" | "race" | "book";
export type Frame = {
  stage: Stage; beat: number; near: boolean; guided: boolean; distance: number;
  stuck: boolean; slow: boolean; loading: boolean; alert: "early"|"late"|"blocked"|"empty"|"failed"|"retry"|"";
  grade: Take; mode: Mode; locked: boolean; target: boolean; shooting: boolean;
  negative?: string; added: number; temporary: boolean; unpaid?: boolean;
};

const put = (n: HTMLElement, text: string) => { if (n.textContent!==text) n.textContent=text; };
const show = (n: HTMLElement, yes: boolean) => { if (n.hidden===yes) n.hidden=!yes; };
const name = "El barrido";
export const sweepTitle = (en:boolean) => en ? "The panning shot" : name;

export function createSweepHud(g:Game, act:(key:Action)=>void) {
  const ui=document.querySelector<HTMLElement>("#ui")!;
  const root=el("br-run","section"), header=el("br-heading"), nameplate=el("","strong"), side=el("","span");
  const lens=el("br-lens","div",el("br-reticle","i"));
  const call=el("br-call","p"), foot=el("br-foot"), words=el("br-line","p");
  const t=(es:string,en:string)=>g.lang==="es"?es:en;
  const touch=ui.classList.contains("fingers");
  const button=(key:Action, shortcut:string) => {
    const b=el("br-btn","button",el("","kbd",shortcut),el("","span"));
    b.type="button";
    b.dataset.br=key;
    b.setAttribute("aria-keyshortcuts",shortcut);
    b.onclick=()=>{if (!b.hidden && !g.paused && !b.disabled && root.isConnected) { b.blur(); act(key); }};
    return b;
  };
  const go=button("go","E"), assist=button("assist","R"), reset=button("reset","Z");
  const again=button("again","R"), leave=button("leave","Q"), race=button("race","Z"), book=button("book","E");
  const shot=el("br-print","figure"), image=el("","img"), save=el("br-save","a");
  image.alt="";
  save.download="Luz-La-de-Siempre.jpg";
  save.innerHTML=ICON.camera;
  save.append(el("","span"));
  const choices=el("br-choices","div",go,book,again,race,reset,leave);
  const label=(b:HTMLElement,text:string)=>put(b.lastElementChild as HTMLElement,text);
  header.append(nameplate,side);
  shot.append(image);
  call.setAttribute("role","status");
  words.setAttribute("role","status");
  foot.append(words,choices);
  root.append(lens,header,assist,shot,save,call,foot);
  ui.querySelector(".hud")!.append(root);
  ui.classList.add("turno-on","br-on");
  let last="",oldImage:string|undefined;
  function render(v:Frame) {
    const { stage,grade,mode }=v;
    const ride=stage==="ride",live=stage==="live",ready=stage==="ready",review=stage==="review",posted=stage==="posted";
    const miss=grade==="miss",fixed=mode==="fixed",sharp=grade==="sharp",free=mode==="free";
    const tracked=ride?v.guided:mode==="track";
    if (last!==stage) {
      last=stage;
      root.dataset.stage=stage;
      ui.classList.toggle("turno-end",!ride);
    }
    if (root.dataset.grade!==grade) root.dataset.grade=grade;
    if (root.dataset.lens!==mode) root.dataset.lens=mode;
    const value=String(v.beat);
    if (root.dataset.beat!==value) root.dataset.beat=value;
    const guide=v.guided?"on":"off";
    if (root.dataset.guide!==guide) root.dataset.guide=guide;
    const marker=v.locked?"lock":v.target?"car":"search";
    if (lens.dataset.seen!==marker) lens.dataset.seen=marker;
    show(header,ride || posted || ready);
    show(lens,live || ready);
    show(go,!v.loading && !posted && (!ride || v.near));
    show(book,posted);
    show(again,review && !miss);
    show(reset,ride && v.stuck && !v.near);
    show(leave,posted || review || ready);
    show(race,posted);
    show(assist,!v.loading && (ride || (live || ready) && !fixed));
    show(shot,review);
    show(save,(posted || review && !miss) && !!v.negative);
    if (oldImage!==v.negative) {
      oldImage=v.negative;
      if (oldImage) {
        image.src=asset(oldImage);
        save.href=asset(oldImage);
      } else {
        image.removeAttribute("src");
        save.removeAttribute("href");
      }
    }
    if (assist.getAttribute("aria-pressed")!==String(tracked)) assist.setAttribute("aria-pressed",String(tracked));
    go.disabled=v.shooting || ride && !v.slow;
    assist.disabled=v.shooting;
    let line="", notice="";
    if (ride) {
      put(nameplate,v.loading?t("Álvaro Obregón","Álvaro Obregón"):t("Café de Vera","Vera’s café"));
      put(side,v.loading?t("Volviendo a Roma…","Returning to Roma…"):
        (v.near?t("Camellón","Median"):metres(v.distance))+" · "+sweepTitle(g.lang==="en"));
      label(assist,t("Guía","Guide"));
      label(reset,t("Retomar ruta","Back on route"));
      label(go,v.slow?t("Sacar cámara","Get camera"):t("Frena","Brake"));
      if (v.alert==="early") notice=t("Luz  ·  Adelántate por Álvaro Obregón. Todo derecho.","Luz  ·  Get ahead of me. Straight down Álvaro Obregón.");
      else if (v.alert==="late") notice=t("Luz  ·  Desde el camellón sale el letrero del café.","Luz  ·  You can get the café sign from the median.");
      else if (v.alert==="blocked") notice=t("Hazme tantito espacio para bajar.","Pull forward a little to get off.");
    } else if (ready || live) {
      put(nameplate,sweepTitle(g.lang==="en"));
      put(side,t("Luz Tapia · Roma Norte","Luz Tapia · Roma Norte"));
      label(assist,tracked?t("Siguiendo","Tracking"):t("Seguir al Vocho","Track car"));
      label(go,ready?t("¡Dale, Luz!","Go, Luz!"):t("Tomar foto","Take photo"));
      if (ready) {
        line=fixed||tracked ? t("Dispara cuando pase frente al café.","Shoot as she passes the café.") :
          touch?t("Arrastra a la izquierda. Toma la foto sin dejar de seguir al Vocho.","Drag left. Keep following the Beetle as you shoot.") :
          t("Sigue al Vocho con ← y dispara frente al café.","Hold ← to follow the Beetle. Shoot by the café.");
        if (v.alert==="retry") notice=t("Luz  ·  Le doy otra vuelta.","Luz  ·  I’ll come round again.");
        if (v.alert==="empty") notice=t("Todavía no llega Luz. Inténtalo otra vez.","Luz is still on her way. Try again.");
        if (v.alert==="failed") notice=t("No se guardó la foto. ¿Otra vuelta?","Couldn’t save the photo. Another pass?");
      } else if (v.beat<25) line=free?(touch?t("← Arrastra para seguirla","← Drag to follow"):t("← Sigue al Vocho","← Follow the Beetle")):t("Ahí viene…","Here she comes…");
    } else if (review) {
      label(go,miss?t("Otra vuelta","Try again"):t("Mandar a Vera","Send to Vera"));
      label(again,t("Repetir","Retake"));
      line=miss?t("Luz  ·  Otra vuelta. Tú dispara cuando esté en el centro.","Luz  ·  One more pass. Shoot when I’m dead center."):
        sharp?t("Luz  ·  Ésa la quiero en grande. ¿Le mandas una a Vera?","Luz  ·  I want that one on my wall. Send a copy to Vera?"):
        t("Luz  ·  Ésta me gusta. ¿Se la mandas a Vera?","Luz  ·  I like this one. Send it to Vera?");
    } else {
      put(nameplate,v.added ? "+$"+v.added+"  ·  "+t("Foto vendida","Photo sold"):t("Nueva copia","New print"));
      put(side,"La de Siempre");
      line=t("Vera  ·  Siempre le digo que me tapa el letrero. Hoy le pedí dos copias.",
        "Vera  ·  I’m always telling her she blocks my sign. Today I asked for two prints.");
      label(book,t("Foto Roma","Foto Roma"));
      label(race,t("Ruta al Zócalo","Zócalo route"));
      if (v.unpaid) notice=t("El pago solo cuenta en esta pestaña. Descarga tu foto.","Payment only counts in this tab. Download your photo.");
      else if (v.temporary) notice=t("Descarga tu foto antes de salir.","Download your photo before leaving.");
    }
    label(save,t("Descargar foto","Download photo"));
    label(leave,t("Paseo libre","Free roam"));
    show(words,!!line); put(words,line);
    show(call,!!notice);put(call,notice);
  }
  return {render,dispose(){
    root.remove();
    ui.classList.remove("turno-on","br-on","turno-end");
  }};
}
