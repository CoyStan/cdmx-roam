import { BatchedMesh, Matrix4, Mesh } from "three";
import type { Game } from "../../core/types";
import { LIFT } from "../../world/collide";
import { heroMaterial } from "../../world/landmarks";
import { frontGeometry } from "./palacio-front";

// Match the metre grid and heading of palacio_bellas_artes.glb and its
// skyline sibling. The camera on Juárez can frame either one at this range.
const x=2772.52, z=-941.15;

export function createPalacio(g:Game) {
  const {geometry,detailed,skyline}=frontGeometry();
  const relief=new Mesh(geometry,heroMaterial());
  relief.name="Palacio · Fachada de Juárez";
  relief.position.set(x,LIFT,z);
  relief.rotation.y=-8.6*Math.PI/180;
  relief.updateMatrix();
  relief.matrixAutoUpdate=false;
  relief.receiveShadow=true;
  relief.visible=false;
  g.scene.add(relief);
  const transform=new Matrix4();
  let batch:BatchedMesh|undefined, slot=-1, retry=0, dead=false;

  // The skyline may still be streaming after a jump to the plaza. Slots
  // are recycled under memory pressure. Recheck the cached transform before
  // showing a single piece of the relief, even during a close-up swap.
  function matches(index:number) {
    if (!batch) return;
    try { batch.getMatrixAt(index,transform); }
    catch { return; } // A deleted slot inside a sparsely populated batch.
    const e=transform.elements;
    return Math.abs(e[12]-x)<.01 && Math.abs(e[14]-z)<.01;
  }
  return {
    update(dt:number) {
      if (dead) return;
      if (!batch?.parent || slot<0 || !matches(slot)) {
        slot=-1;
        relief.visible=false;
        if ((retry-=dt)>0) return;
        retry=.18;
        const model=g.scene.getObjectByName("landmarks");
        if (!(model instanceof BatchedMesh)) return;
        batch=model;
        for (let i=0,found=0;found<model.instanceCount && i<model.maxInstanceCount;i++) {
          const match=matches(i);
          if (match===undefined) continue;
          found++;
          if (match) { slot=i; break; }
        }
        if (slot<0) return;
      }
      // For this landmark the loaded proxy hides only when its detail
      // model takes over. The latter includes its own doors and grilles.
      relief.visible=batch.visible;
      geometry.setDrawRange(0,batch.getVisibleAt(slot) ? skyline : detailed);
    },
    dispose() {
      if (dead) return;
      dead=true;
      relief.removeFromParent();
      geometry.dispose();
      relief.material.dispose();
      batch=undefined;
    },
  };
}
