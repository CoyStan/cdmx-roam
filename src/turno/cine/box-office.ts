import type { Game } from "../../core/types";
import { streetDoor } from "../portfolio/street-door";
import { reprint } from "./save";
import { stagePoster } from "./stage-points";

// The neighbours take their chairs home. The chosen playbill is the one
// object that remains after the show, even when revisiting the block.
export function createBoxOffice(g:Game,root:HTMLElement,busy:()=>boolean,open:()=>void) {
  let clear:(()=>void)|undefined, pending=false, dead=false, check=0, serial=0;
  let dirty=false,lang=g.lang;
  const closeBy=()=> (g.focus.x-stagePoster.x)**2+(g.focus.z-stagePoster.z)**2;
  const door=streetDoor(g,root,"cine",()=>!!clear && !dead && closeBy()<5.4**2 && !busy(),
    ()=>g.lang==="es"?"Ver el programa":"View programme",open);
  function unload() {
    door.hide();serial++;pending=false;dirty=false;check=0;
    clear?.();clear=undefined;
  }
  async function install() {
    const receipt=reprint(g.lang);
    if (!receipt) {check=3;return;}
    lang=g.lang;
    const ticket=++serial;
    pending=true;
    try {
      const [{playbill},{hangPoster}]=await Promise.all([import("./bill"),import("./poster")]);
      if (dead || ticket!==serial) return;
      const page=playbill(receipt);
      const remove=hangPoster(g,page);
      clear=()=>{remove();page.width=page.height=0;};
    } catch {
      if (ticket===serial) check=6;
    } finally {
      if (ticket===serial) pending=false;
    }
  }
  function changed(e:StorageEvent) {
    if (!e.key || e.key==="cdmx-cine-v1") dirty=true;
  }
  window.addEventListener("storage",changed);
  return {
    update(dt:number) {
      if (dead) return;
      if (g.mode==="title" || closeBy()>(clear || pending ? 95**2 : 73**2) || busy()) {
        if (clear || pending || check>0) unload();
        return;
      }
      if (dirty || lang!==g.lang) {unload();lang=g.lang;}
      if ((check-=dt)>0) return;
      check=.15;
      if (!clear) { if (!pending) void install();return; }
      door.update();
    },
    dispose() {
      dead=true;unload();door.dispose();window.removeEventListener("storage",changed);
    },
  };
}
