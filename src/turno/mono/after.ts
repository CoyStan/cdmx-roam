import type { Game } from "../../core/types";
import type { Car } from "../../drive/fleet";
import { knot } from "./save";

// A studio retake or a visit with Mom can happen before the trip. They
// need no cloth or print assets until the player has left Tere a keepsake.
export function rememberBow(g:Game,car:Car) {
  const saved=knot();
  if (!saved) return;
  let alive=true,remove:(()=>void)|undefined;
  void import("./prop").then(({adorn})=>{
    if (alive) remove=adorn(g,car,saved,"coral",true).dispose;
  }).catch(()=>{ /* The rest of the portrait stays usable offline. */ });
  return ()=>{alive=false;remove?.();};
}
