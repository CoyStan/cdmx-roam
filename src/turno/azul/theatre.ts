import { Group } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { airShow } from "./theatre-air";
import { buildCase } from "./theatre-case";
import { handShow } from "./theatre-hand";
import { theatrePrints } from "./theatre-print";
import { Rig } from "./theatre-rig";

type Branch = "air" | "hand";

/** Unparented, +Z toward the audience. The stage floor is .91m above the
 * pavement. Both shows use the same control marks and backstage room. */
export function createTheatre(g:Game,wall:string|undefined,photo:string|undefined,wink=false) {
  const root=new Group();
  root.name="Donceles · Carpa Beba";
  const atlas=theatrePrints(g.quality.mobile||g.quality.tier==="low",wall,photo,wink);
  const rig=new Rig();
  // Air | both | hand. One contiguous range draws either play.
  const fly=airShow(rig), airEnd=rig.idx.length;
  const unfold=buildCase(rig), handStart=rig.idx.length;
  const pass=handShow(rig), show=rig.finish(atlas.map,airEnd,handStart);
  const shade=contactShadows();
  shade.begin(); shade.put(0,0,0,0,2.38,1.17);
  for(const x of [-.696,.696])for(const z of [-.29,.29]) shade.put(x,0,z,0,.21,.167);
  root.add(show.pieces,show.shadows,show.lights,shade.mesh);
  let time=0,age=0,last=-1,previous:Branch|undefined,dead=false;
  function update(dt:number,branch:Branch,x:number,lift:number,beat:number,finale:number) {
    if(dead)return;
    if(beat!==last||previous!==branch) { age=0; last=beat; previous=branch; }
    time+=dt; age+=dt;
    const still=reducedMotion(), reveal=still&&finale>0?1:Math.max(0,Math.min(1,finale));
    if(branch==="air")fly(time,still,x,lift,beat,age,reveal);
    else pass(time,still,x,beat,age,reveal);
    unfold(reveal);
    show.update(branch==="air");
  }
  update(0,"air",-.78,0,0,0);
  return {root,update,dispose(){
    if(dead)return;
    dead=true;
    root.removeFromParent(); root.clear();
    show.dispose(); atlas.dispose();
    shade.mesh.dispose(); shade.mesh.geometry.dispose(); shade.mesh.material.dispose();
  }};
}
