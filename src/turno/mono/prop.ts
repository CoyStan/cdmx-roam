import { Group, Mesh, MeshStandardMaterial, TorusGeometry, Vector3 } from "three";
import type { Car } from "../../drive/fleet";
import type { Game } from "../../core/types";
import { keepsakePrint } from "./print";
import { makeRibbon, type Thread } from "./ribbon";
import type { Knot } from "./save";

// Out from the passenger window is the cab's local -X, the front is +Z.
// The frame's axes are those of a photograph seen from the pavement.
export type TaxiMark=Pick<Car,"x"|"y"|"z"|"heading">;
export function atWindow(car:TaxiMark,target:Vector3,along:number,y:number,out:number) {
  const s=Math.sin(car.heading),c=Math.cos(car.heading);
  return target.set(car.x+along*s-out*c,car.y+y,car.z+along*c+out*s);
}

/** Anchor the loops on the actual taxi mirror, or pass the tails through
 * an eyelet in the print clipped to the passenger window. */
export function adorn(g:Game,car:TaxiMark,kind:Knot,tone:Thread="coral",small=false) {
  const root=new Group(), ribbon=makeRibbon(tone,small);
  const paper=kind==="print"?keepsakePrint():undefined;
  // Taxi vertices around the outside edge of the mirror are .962–.978 m
  // from centre, .562–.678 m forward and 1.01–1.10 m above the road.
  const width=paper ? .117 : .337;
  root.name="Tere / "+kind;
  root.rotation.y=car.heading-Math.PI/2;
  atWindow(car,root.position,paper ? .026 : .614,paper ? 1.107 : 1.055,paper ? .871 : 1.016);
  ribbon.root.scale.setScalar(width);
  const loop=new Mesh(new TorusGeometry(paper ? .011 : .064,paper ? .0027 : .009,6,24),
    new MeshStandardMaterial({color:tone==="coral"?0xb82321:0x234699,roughness:.78}));
  if(paper) {
    root.add(paper.root);
    ribbon.root.position.set(.126,.083,.002+.16*width);
    loop.position.set(.126,.083,.011);
    loop.rotation.y=Math.PI/2;
  } else {
    loop.position.set(0,.002,-.061);
    loop.rotation.y=Math.PI/2;
  }
  root.add(loop,ribbon.root);
  g.scene.add(root);
  return {root,ribbon,width,dispose() {
    root.removeFromParent();
    loop.material.dispose();loop.geometry.dispose();
    paper?.dispose();ribbon.dispose();
  }};
}
