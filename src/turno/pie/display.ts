import type { Game } from "../../core/types";
import type { createRack } from "./rack";
import { credit, dancePhoto, published } from "./save";

const installed=new WeakMap<Game,()=>void>();
export const refreshDisplay=(g:Game)=>installed.get(g)?.();

// No zine meshes, JPEG reads or publication code on the opening ride.
// Keep one issue at the shop and drop it on leaving the neighbourhood.
export function newspaper(g:Game) {
  let rack:ReturnType<typeof createRack>|undefined;
  let epoch=0, retry=0, enabled=published(), language=g.lang, busy=false;
  function reset() {
    epoch++; busy=false;
    rack?.dispose(); rack=undefined;
  }
  function refresh() { reset(); enabled=published(); retry=0; }
  function changed(e:StorageEvent) { if (!e.key || e.key.startsWith("cdmx-pie-v1-")) refresh(); }
  installed.set(g,refresh);
  window.addEventListener("storage",changed);
  async function load(token:number) {
    busy=true;
    try {
      const info=credit();
      if (!info) { enabled=false; return; }
      const [{composeIssue},{createRack}]=await Promise.all([import("./edition"),import("./rack")]);
      if (token!==epoch) return;
      const canvas=await composeIssue({...info,image:dancePhoto()},language,g.quality.mobile?648:900);
      try { if (token===epoch) rack=createRack(g,canvas); }
      finally { canvas.width=canvas.height=0; }
    } catch { if (token===epoch) retry=4; }
    finally { if (token===epoch) busy=false; }
  }
  return {
    update(dt:number,inView:boolean) {
      if (!enabled) return;
      if (!inView || g.mode==="title" || language!==g.lang) {
        if (rack || busy) reset();
        language=g.lang;
        return;
      }
      if (!rack && !busy && (retry-=dt)<=0) void load(epoch);
      rack?.update(dt);
    },
    dispose() {
      reset(); installed.delete(g);
      window.removeEventListener("storage",changed);
    },
  };
}
