import type { Game } from "../../core/types";
import { createCup } from "./cup";
import { printGlaze } from "./glaze";
import type { Hook, Mug } from "./save";
import { CAFE_HOOKS } from "./site";

export function onPeg(cup:ReturnType<typeof createCup>,hook:Hook) {
  const peg=CAFE_HOOKS[hook],root=cup.root;
  root.rotation.set(0,0,1.08);
  root.position.copy(cup.handle).applyQuaternion(root.quaternion).negate();
  root.position.x+=peg.x;root.position.y+=peg.y;root.position.z+=peg.z;
}
export function displayCup(g:Game,mug:Mug) {
  const art=printGlaze(mug);
  const cup=createCup(g,art,true);
  cup.root.name="La de Siempre · "+mug.hook;
  onPeg(cup,mug.hook);
  return {root:cup.root,dispose() {
    cup.dispose();
    art.width=art.height=0;
  }};
}
