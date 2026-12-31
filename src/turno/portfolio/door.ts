import type { Game } from "../../core/types";
import { el } from "../../ui/dom";
import { prefs } from "../../ui/state";
import { STUDIO_DOOR } from "../route";
import { readShift } from "../save";

/** One doorstep for the print shop and the rented room above it. Getting
 * off a vehicle consumes E. Only the following press can open the shop. */
export function studioDoor(g:Game,root:HTMLElement,busy:()=>boolean,open:()=>void) {
  const dock=root.querySelector<HTMLElement>(".hud .dock")!;
  const label=el("","span","Foto Roma");
  const button=el("pill fr-door","button",el("ek","kbd","E"),label);
  button.type="button";
  button.hidden=true;
  button.dataset.street="studio";
  button.setAttribute("aria-keyshortcuts","E");
  dock.append(button);
  let dead=false, eligible:boolean|undefined, refresh=0;
  function hide() { if (!button.hidden) button.hidden=true; }
  function reset() { hide(); eligible=undefined; refresh=0; }
  function near() {
    const {x,z}=g.focus;
    return g.mode==="walk" && (x-STUDIO_DOOR.x)**2+(z-STUDIO_DOOR.z)**2 < (button.hidden ? 2.8**2 : 3.25**2);
  }
  function free() {
    if (g.paused || g.photo || g.action || prefs.modal || busy()) return false;
    if (root.querySelector(".ms:not([hidden]),.pill[data-street]:not(.fr-door,[hidden]),.dock .notice[data-kind=dialogue]:not(:empty)")) return false;
    const f=g.focus;
    return g.collider.sweep(f.x,f.z,891.43,1215.87,f.y+1.2)===1;
  }
  function enter() {
    if (dead || button.hidden || !near() || !free() || !readShift().runs) return;
    button.blur();
    reset();
    open();
  }
  for (const event of ["mode","sheet","pause","teleport","photo"] as const) g.on(event,reset);
  g.on("action",enter);
  button.onclick=enter;
  const changed=(e:StorageEvent)=>{if (!e.key || e.key==="cdmx-turno-v1") reset();};
  window.addEventListener("storage",changed);
  return {
    update(dt:number) {
      if (dead || !near()) {
        if (eligible!==undefined) reset();
        return;
      }
      if (g.action || g.paused || g.photo || prefs.modal || busy()) return hide();
      eligible??=!!readShift().runs;
      if (!eligible || (refresh-=dt)>0) return;
      refresh=.11;
      button.hidden=!free();
    },
    dispose() {
      dead=true;
      reset();button.remove();
      window.removeEventListener("storage",changed);
    },
  };
}
