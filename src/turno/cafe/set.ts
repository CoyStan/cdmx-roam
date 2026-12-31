import { MathUtils, Raycaster, Vector2, Vector3, type Intersection } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { contactShadows } from "../../v2/scenes/shadows";
import { lens, type Desk } from "../azul/scene";
import { createCup } from "./cup";
import { workbench } from "./glaze";
import { createPour } from "./pour";
import { onPeg } from "./rack";
import type { Hook, Painting } from "./save";
import { CAFE_HOOKS, CAFE_TABLE } from "./site";
import { holdShop } from "./street";
import { createVera } from "./vera";

export type Beat="hello"|"paint"|"pour"|"filling"|"sip"|"place"|"done";
const table={...CAFE_TABLE,y:CAFE_TABLE.y-.00285};
const clamp=(v:number)=>MathUtils.clamp(v,0,1);
const ease=(v:number)=>v*v*(3-2*v);

export function countertop({g,host}:Desk,art:Painting) {
  const {camera}=g;
  const surface=workbench(art);
  const shop=holdShop(g,host.prepareProp,true);
  const cup=createCup(g,surface.texture),jug=createPour(g);
  const actor=createVera(g);
  const shade=contactShadows();
  shade.begin();
  shade.put(table.x,table.y-.0115,table.z,0,.165,.156);
  shade.put(table.x+.005,table.y-.0114,table.z,0,.095,.095);
  shade.mesh.name="La de Siempre · cerco de taza";
  jug.root.position.copy(table);
  shop.root.add(cup.root,jug.root,shade.mesh);
  const eye=new Vector3(),aim=new Vector3(),end=new Vector3(),ray=new Raycaster(),ndc=new Vector2();
  const hits:Intersection[]=[];
  let dirty=false,dead=false,age=0,rot=0;

  function shot(fov:number) {
    camera.position.copy(shop.root.localToWorld(eye));
    camera.lookAt(shop.root.localToWorld(aim));
    lens(g,fov);
  }

  function frame(beat:Beat,t:number,calm:boolean,hook:Hook) {
    const aspect=camera.aspect;
    const narrow=aspect<.82, short=innerHeight<470;
    if (beat==="hello") {
      // Begin on the painted sign, then settle at the counter.
      const a=calm?1:ease(clamp((t-.55)/1.5));
      if (narrow) {
        eye.set(-8.2,1.53,4.25).lerp(aim.set(-1.6,1.68,4.5),a);
        aim.set(-.70,1.55,.43).lerp(end.set(.54,1.22,1.2),a);
      } else {
        eye.set(-1.1,1.64,6.41).lerp(aim.set(-1.07,1.56,4.12),a);
        aim.set(.08,1.78,.15).lerp(end.set(.46,1.15,1.05),a);
      }
      shot((narrow?59:53)-a*11);
    } else if (beat==="place" || beat==="done") {
      const peg=CAFE_HOOKS[hook],side=hook==="window"?1:-1;
      const z=beat==="place"?.84:.62;
      eye.set(peg.x+.126*side,peg.y-.039,peg.z+z);
      aim.set(peg.x-.03,peg.y-(short?.129:.09),peg.z);
      shot(2*Math.atan(Math.max(short?.47:beat==="place"?.42:.31,.31/aspect)/(2*z))*180/Math.PI);
    } else if (beat==="pour" || beat==="filling") {
      eye.set(narrow?-.01:-.003,.343,.557).add(table);
      aim.set(narrow?.025:.032,short?.085:.102,0).add(table);
      shot(Math.max(36,2*Math.atan(.198/aspect)*180/Math.PI));
    } else {
      const sip=beat==="sip",closer=!calm && sip ? .024*ease(clamp(t/.4)):0;
      eye.set(.002,sip?.286:.112,.506-closer).add(table);
      // Keep room for the handle whichever side is facing the lens.
      aim.set(.021*Math.cos(rot),sip?.074:short?.038:.057,0).add(table);
      const h=Math.max(short?.265:.212,(sip?.219:.208)/aspect);
      shot(2*Math.atan(h/(2*eye.distanceTo(aim)))*180/Math.PI);
    }
  }

  // Ray-test the actual lathed clay. Avoid table, handle and lip scribbles,
  // and stay aligned with the current lens even after a screen rotation.
  function pick(x:number,y:number) {
    const rect=g.renderer.domElement.getBoundingClientRect();
    ndc.set((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height);
    ray.setFromCamera(ndc,camera);
    hits.length=0;
    ray.intersectObject(cup.trim,false,hits);
    ray.intersectObject(cup.paint,false,hits);
    return hits[0]?.object===cup.paint?hits[0].uv:undefined;
  }
  function update(dt:number,beat:Beat,t:number,hook:Hook,progress:number,angle:number,previous:boolean) {
    if (dead) return;
    const calm=reducedMotion();
    age+=dt;
    if (dirty) {
      surface.repaint();cup.refresh();dirty=false;
    }
    const peg=beat==="place" || beat==="done" || previous && beat==="hello";
    const serving=beat==="pour" || beat==="filling";
    let fill=beat==="sip"?1:0;
    if (serving) {
      jug.root.visible=progress<1;
      fill=jug.sample(progress);
    } else jug.root.visible=false;
    shade.mesh.visible=!peg;
    if (peg) onPeg(cup,hook);
    else {
      rot=calm || !dt ? angle : rot+(angle-rot)*(1-Math.exp(-18*dt));
      cup.root.position.copy(table);
      cup.root.rotation.set(0,rot,0);
    }
    actor.update(age,beat==="hello"?ease(clamp((age-2.35)/.74)):0);
    cup.update(dt,fill);
    cup.root.updateWorldMatrix(true,true);
    frame(beat,t,calm,hook);
    shop.update(dt);
  }
  function dispose() {
    if (dead) return;
    dead=true;
    actor.dispose();
    jug.dispose();cup.dispose();
    surface.dispose();
    shade.mesh.removeFromParent();
    shade.mesh.dispose();shade.mesh.geometry.dispose();shade.mesh.material.dispose();
    shop.dispose();
  }
  return {pick,update,dispose,repaint:()=>{dirty=true;}};
}
