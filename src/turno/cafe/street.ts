import type { Mesh } from "three";
import type { Game } from "../../core/types";
import { createCafeFront } from "./front";
import { galleryFrame } from "./gallery-frame";
import type { displayCup } from "./rack";
import { keepMug, mugKey, onHook } from "./save";
import { cafeFronts, VERA_CAFE } from "./site";

// Both the district streamer and a fast trip can ask to open the shop
// on the same frame. Keep one copy, including the mug on the chosen hook.
function build(g:Game,prepare?:(mesh:Mesh)=>void) {
  const front=createCafeFront(g,prepare);
  const print=galleryFrame(front.root,g.quality.mobile || g.quality.tier==="low");
  cafeFronts.add(g);
  let shown:ReturnType<typeof displayCup>|undefined;
  let generation=0, studio=false, cooling=0, pending=false, loaded=false;
  function unload() {
    generation++;
    shown?.dispose();
    shown=undefined;
    pending=loaded=false;
    cooling=0;
  }
  async function load() {
    const ticket=++generation;
    keepMug();
    const mug=onHook();
    if (!mug) {loaded=true;return;}
    pending=true;
    try {
      const rack=await import("./rack");
      if (ticket!==generation) return;
      shown=rack.displayCup(g,mug);
      front.root.add(shown.root);
      loaded=true;
    } catch { cooling=6; }
    finally { if (ticket===generation) pending=false; }
  }
  function changed(e:StorageEvent) {
    if (!e.key || e.key===mugKey) unload();
  }
  window.addEventListener("storage",changed);
  return {
    root:front.root, users:0,
    work(on:boolean) {studio=on;unload();},
    update(dt:number) {
      front.update();
      const eye=g.camera.position;
      const distanceSq=(eye.x-VERA_CAFE.x)**2+(eye.z-VERA_CAFE.z)**2+eye.y**2;
      print.update(distanceSq);
      if (studio || !front.root.visible) return;
      const near=distanceSq<(loaded?26:19)**2;
      if (!near) {
        if (loaded || pending) unload();
      } else if (!pending && !loaded && (cooling-=dt)<=0) void load();
    },
    dispose() {
      unload();
      window.removeEventListener("storage",changed);
      print.dispose();
      cafeFronts.delete(g);
      front.dispose();
    },
  };
}
const shops=new WeakMap<Game,ReturnType<typeof build>>();
export function holdShop(g:Game,prepare?:(mesh:Mesh)=>void,working=false) {
  let shop=shops.get(g);
  if (!shop) {
    shop=build(g,prepare);
    shops.set(g,shop);
  }
  ++shop.users;
  const live=shop;
  let released=false;
  if (working) live.work(true);
  return {
    root:live.root,update:live.update,
    dispose() {
      if (released) return;
      released=true;
      if (working) live.work(false);
      if (--live.users) return;
      shops.delete(g);
      live.dispose();
    },
  };
}
