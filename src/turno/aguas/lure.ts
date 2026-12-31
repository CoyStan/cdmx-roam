import type { Mesh } from "three";
import type { Game } from "../../core/types";
import { el } from "../../ui/dom";
import { prefs } from "../../ui/state";
import { LUZ_STAND } from "../route";
import { readShift } from "../save";
import type { prepareCaller } from "./caller";
import { savedCrate } from "./save";
import "./lure.css";

type Mount=Awaited<ReturnType<typeof prepareCaller>>;
const conflict=".ms:not([hidden]),.pt-contact:not([hidden]),.objective:not(:empty),"+
  ".pill[data-street]:not(.memo-call,[hidden]),.dock .notice[data-kind=dialogue]:not(:empty),dialog[open]";

export function createInvitation(g:Game,root:HTMLElement,blocked:()=>boolean,start:()=>void,
    prepareProp?:(mesh:Mesh)=>void) {
  const dock=root.querySelector<HTMLElement>(".hud .dock")!;
  const label=el("","span");
  const button=el("pill memo-call","button",el("ek","kbd","Z"),label);
  button.hidden=true;
  button.type="button";
  button.dataset.street="memo";
  button.setAttribute("aria-keyshortcuts","Z");
  dock.append(button);
  let eligible:boolean|undefined, mount:Mount|undefined, fair:ReturnType<Mount>;
  let dead=false, loading=false, cooldown=0, refresh=0;

  function hide() {
    if (button.hidden) return;
    button.hidden=true;
    window.removeEventListener("keydown",key,true);
  }
  function dismiss() {
    hide();
    eligible=undefined;
    refresh=0;
    fair?.dispose();
    fair=undefined;
  }
  function awake() {
    return !g.paused && !g.photo && !prefs.modal && !g.handoff;
  }
  function available() {
    return g.mode==="walk" && awake() && fair?.near() && !root.querySelector(conflict);
  }
  function unlocked() { return readShift().runs>0 && !savedCrate(); }
  // Never emit "action". The first handoff can leave the scooter within
  // arm's reach, and E must keep working independently of the invitation.
  function accept(event?:KeyboardEvent) {
    if (dead || button.hidden || blocked() || !available() || !unlocked()) return;
    event?.preventDefault();
    event?.stopImmediatePropagation();
    button.blur();
    dismiss();
    cooldown=1;
    start();
  }
  function key(e:KeyboardEvent) {
    if (e.code!=="KeyZ" || e.repeat || e.isComposing || e.defaultPrevented ||
        e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || /^[wasd]$/i.test(e.key)) return;
    if (e.target instanceof Element && e.target.closest("input,textarea,select,form,[contenteditable],[role=textbox]")) return;
    accept(e);
  }
  button.onclick=()=>accept();
  function changed(e:StorageEvent) {
    if (!e.key || e.key==="cdmx-turno-v1" || e.key==="cdmx-aguas-v1-crate") eligible=undefined;
  }
  window.addEventListener("storage",changed);

  async function load() {
    loading=true;
    try {
      const {prepareCaller}=await import("./caller");
      if (dead || !eligible || blocked()) return;
      const create=await prepareCaller(g,prepareProp);
      if (!dead) mount=create;
    } catch { cooldown=8; } // Retry a missing pack without interrupting free roam.
    finally { loading=false; }
  }
  function update(dt:number) {
    if (dead) return;
    const d2=(g.focus.x-LUZ_STAND.x)**2+(g.focus.z-LUZ_STAND.z)**2;
    if (g.mode==="title" || d2>(fair ? 52**2 : 48**2) || blocked()) {
      if (fair || eligible!==undefined) dismiss();
      return;
    }
    if (!awake()) return hide();
    if (cooldown>0 && (cooldown-=dt)>0) return;
    if (!(eligible??=unlocked())) {
      if (fair) dismiss();
      return;
    }
    if (!fair) {
      if (g.mode==="drive" && Math.abs(g.speed)>5) return;
      if (!mount) {
        if (!loading) void load();
        return;
      }
      // Coasting can warm the module. Keep the procedural art off a
      // moving rider's frame, even when arriving at the end of the block.
      if (g.mode==="drive" && Math.abs(g.speed)>.35) return;
      try { fair=mount(); }
      catch { cooldown=8; return; }
      if (!fair) { cooldown=.25; return; }
    }
    if (g.mode==="drive" && fair.inWay()) return dismiss();
    fair.update(dt);
    if (g.mode!=="walk") return hide();
    if ((refresh-=dt)>0) return;
    refresh=.1;
    if (!available()) return hide();
    const title=g.lang==="en" ? "Help Memo" : "Ayudar a Memo";
    if (label.textContent!==title) label.textContent=title;
    if (button.hidden) {
      button.hidden=false;
      window.addEventListener("keydown",key,true);
    }
  }
  return {
    update, dismiss,
    dispose() {
      dead=true;
      dismiss();
      button.remove();
      window.removeEventListener("storage",changed);
    },
  };
}
