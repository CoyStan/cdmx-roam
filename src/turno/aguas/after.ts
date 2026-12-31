import type { Game } from "../../core/types";
import type { createResult } from "./result";
import { available, savedCrate, type Crate } from "./save";

const watchers=new WeakMap<Game,()=>void>();
export function refreshMarket(g:Game) { watchers.get(g)?.(); }

// A crate and a photograph can be saved in either order. Only import
// the corresponding street art once the player visits the right block.
export function sundayStalls(g:Game) {
  let last:Crate|undefined, shop:ReturnType<typeof createResult>|undefined;
  let dead=false, pending=false, retry=0;
  function refresh() {
    const id=savedCrate();
    const ready=id && available("sunday")?id:undefined;
    if (ready!==last) { shop?.dispose(); shop=undefined; retry=0; }
    last=ready;
  }
  function storage(e:StorageEvent) {
    if (!e.key || /^cdmx-(?:aguas|fotoroma|turno)-v1/.test(e.key)) refresh();
  }
  watchers.set(g,refresh);
  window.addEventListener("storage",storage);
  refresh();
  return {
    update(dt:number) {
      if (!last || dead || g.mode==="title") return;
      if (shop) return shop.update(dt);
      const {x,z}=g.focus;
      if (pending || (retry-=dt)>0 || (x-910)**2+(z-(last==="blue"?627:1324))**2>143**2) return;
      pending=true;
      void import("./result").then(({createResult})=>{
        if (last && !dead) shop=createResult(g,last);
      }).catch(()=>{retry=4;}).finally(()=>{pending=false;});
    },
    dispose() {
      dead=true;
      shop?.dispose();
      watchers.delete(g);
      window.removeEventListener("storage",storage);
    },
  };
}
