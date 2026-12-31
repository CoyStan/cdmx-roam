import type { Navigator } from "../../core/navigation";
import type { Desk, Scene } from "../azul/scene";
import type { FamilyAct, PrintId } from "./save";

// The bus, passenger camera, street games, portrait and apartment keepsake
// have separate lifetimes. Do not allocate a stage until its journey
// still owns the ticket, even if the player closes the book mid-import.
export async function prepareVisit(ctx:Desk,id:FamilyAct,guest:PrintId,nav:Navigator,
  choose:(id:PrintId,stage?:"cab"|"friend"|"family")=>void,open:()=>void):Promise<()=>Scene> {
  if (id==="finish") {
    const {createFinish}=await import("../meta/scene");
    return ()=>createFinish(ctx);
  }
  if (id==="bus") {
    const {createBus}=await import("./bus");
    return ()=>createBus(ctx,choose);
  }
  if (id==="cab") {
    const {createCab}=await import("./cab");
    return ()=>createCab(ctx,guest,nav,open);
  }
  if (id==="friend") {
    const {createFriend}=await import("./friend");
    return ()=>createFriend(ctx,guest);
  }
  if (id==="family") {
    const {createFamily}=await import("./family");
    return ()=>createFamily(ctx,guest);
  }
  const [{ensureRoof},{createFridge}]=await Promise.all([import("../monday/roof"),import("./fridge")]);
  const room=await ensureRoof(ctx.g);
  return ()=>createFridge(ctx,guest,room.root,choose,nav);
}
