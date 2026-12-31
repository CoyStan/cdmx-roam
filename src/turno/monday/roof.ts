import type { Game } from "../../core/types";
import type { createShell } from "./shell";

type Room = ReturnType<typeof createShell>;
type State = { room?:Room; boot?:Promise<Room>; loaded:boolean };
const states = new WeakMap<Game,State>();

/** The extra roof is a streaming street prop. The caller warms it at a
 * natural pause before the player gets the key. On a later visit the same
 * group doubles as the interior and the exterior seen from Zacatecas. */
export function installRoof(g: Game) {
  const slot: State = { loaded:false };
  states.set(g,slot);
  let wanted = false, checked = false, retry = 0;
  return {
    update(near: boolean, dt: number) {
      if (!checked) {
        checked = true;
        try { wanted = localStorage.getItem("cdmx-lunes-v1-installed")==="1"; } catch { /* optional */ }
      }
      if (slot.room) wanted = true;
      slot.loaded = near;
      if (wanted && near && !slot.boot && (retry-=dt)<=0) {
        retry = 12;
        void ensureRoof(g).catch(()=>{ /* A failed import is retried at the doorway. */ });
      }
      if (slot.room) {
        const d = (g.focus.x - 892)**2+(g.focus.z - 1214)**2;
        if (d>245*245) {
          slot.room.dispose(); slot.room = undefined; slot.boot = undefined;
        } else slot.room.root.visible = near;
      }
    },
    dispose() { states.delete(g); slot.room?.dispose(); },
  };
}
export function ensureRoof(g:Game): Promise<Room> {
  const slot = states.get(g);
  if (!slot) return Promise.reject(new Error("Foto Roma block unavailable"));
  return slot.boot ??= import("./shell").then(({createShell})=>{
    if (slot !== states.get(g)) throw new Error("Block disposed");
    const room = createShell(g);
    slot.room = room;
    room.root.visible = slot.loaded;
    g.scene.add(room.root);
    room.root.updateMatrixWorld(true);
    return room;
  }).catch(error=>{slot.boot = undefined;throw error;});
}
