import type { Game } from "../../core/types";
import { el } from "../../ui/dom";
import { prefs } from "../../ui/state";

/** Z deliberately stays separate from E at a curb where a parked vehicle
 * may still be offering a ride. Only the nearest visible host listens. */
export function streetDoor(g:Game,root:HTMLElement,kind:"cine"|"cafe"|"mono"|"sunday",
    near:()=>boolean,label:()=>string,open:()=>void) {
  const span=el("","span");
  const button=el("pill "+kind+"-door","button",el("ek","kbd","Z"),span);
  button.type="button";button.hidden=true;button.dataset.street=kind;
  button.setAttribute("aria-keyshortcuts","Z");
  root.querySelector(".hud .dock")!.append(button);
  const other=".ms:not([hidden]),.objective:not(:empty),.pill[data-street]:not(."+kind+
    "-door,[hidden]),.dock .notice[data-kind=dialogue]:not(:empty),dialog[open]";
  function free() {
    return g.mode==="walk" && !g.photo && !g.paused && !g.handoff && !prefs.modal && near() && !root.querySelector(other);
  }
  function hide() {
    if (!button.hidden) {
      button.hidden=true;
      window.removeEventListener("keydown",key,true);
    }
  }
  function accept(e?:KeyboardEvent) {
    if (button.hidden || !free()) return;
    e?.preventDefault();e?.stopImmediatePropagation();
    button.blur();
    hide();
    open();
  }
  function key(e:KeyboardEvent) {
    if (e.code!=="KeyZ" || e.repeat || e.isComposing || e.defaultPrevented || e.altKey ||
        e.ctrlKey || e.metaKey || e.shiftKey || /^[wasd]$/i.test(e.key) ||
        (e.target as HTMLElement)?.closest?.("input,textarea,select,form,[contenteditable],[role=textbox]")) return;
    accept(e);
  }
  button.onclick=()=>accept();
  return {
    hide,
    update() {
      if (!free()) return hide();
      const text=label();
      if (text!==span.textContent) span.textContent=text;
      if (button.hidden) {
        button.hidden=false;
        window.addEventListener("keydown",key,true);
      }
    },
    dispose() {hide();button.remove();},
  };
}
