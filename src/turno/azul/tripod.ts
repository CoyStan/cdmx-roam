import { CylinderGeometry, Mesh, MeshStandardMaterial, Vector3 } from "three";
import type { Desk } from "./scene";
import { createGuest } from "../monday/actors";
import { Kit } from "../../world/furniture-models";
import { furnitureMaterial } from "../../world/furniture-material";
import { createIllusion } from "./illusion";
import { lens } from "./scene";
import type { Way } from "./save";

const X=3558, Z=-1132.01, Y=1.17;
const wall=3545.08, height=4.76;
const slope=(height-Y)/(X-wall);
const distance=1.8, up=new Vector3(0,1,0);

// A paper facsimile for devices that temporarily cannot stream the
// landmark. Maintain the same sightline, size and near-to-far parallax.
function study() {
  const k=new Kit();
  k.box(0,0,0,.65,.48,.04,0xf4bb66)
    .pipe([[-.32,.225,.023],[0,-.035,.03],[.32,.225,.023]],.014,.014,6,0xa5461d)
    .disc(0,-.02,.041,.065,12,0xc63826,0)
    .box(0,-2.44,-.09,.045,4.62,.045,0x172e5d);
  const model=new Mesh(k.geometry(),furnitureMaterial());
  model.name="Chelo · Estudio en cartón";
  model.position.set(wall,height,Z);
  model.rotation.set(Math.atan(slope),Math.PI/2,0,"YXZ");
  return model;
}

export function createTripod(ctx:Desk) {
  const {g}=ctx,{camera}=g;
  const holder=createGuest(g,"chelo",ctx.host.prepareProp), toy=createIllusion(g);
  const rod=new Mesh(new CylinderGeometry(.0025,.004,1,7),new MeshStandardMaterial({color:0x38313c}));
  const end=new Vector3(), axis=new Vector3();
  rod.name="Chelo · Varilla";
  toy.root.position.set(X-distance,Y+distance*slope,Z);
  toy.root.rotation.set(Math.atan(slope),Math.PI/2,0,"YXZ");
  toy.root.updateMatrixWorld(true);
  end.set(-.24,-.35,0).applyMatrix4(toy.root.matrixWorld);
  const x=3555.68;
  let age=0,check=0,visible=false,paper:ReturnType<typeof study>|undefined;
  g.scene.add(toy.root,rod);
  return {
    update(dt:number,way:Way,rail:number) {
      age+=dt;
      if (!visible && (check-=dt)<=0) {
        check=.18;
        visible=!!g.scene.getObjectByName("Plaza de Santo Domingo")?.visible;
        if (!visible && !paper && age>2) {
          paper=study();
          g.scene.add(paper);
        }
        if (paper) paper.visible=!visible;
      }
      // Both pieces lie on the same world-space ray at rail zero.
      // The lens pivots on the letter while the near cutout crosses it.
      camera.position.set(X,Y,Z+.29*rail);
      camera.lookAt(wall,height,Z);
      lens(g,360/Math.PI*Math.atan(Math.max(.236,.232/camera.aspect)));
      const z=Z+(camera.aspect<.97?.413:.55);
      const y=g.collider.floor(x,z,.2,true);
      holder.update(dt,x,y,z,1.94,"offer");
      toy.update(way,rail===0);
      rod.visible=holder.ready();
      if (rod.visible) {
        axis.subVectors(end,holder.hand);
        rod.position.copy(holder.hand).lerp(end,.5);
        rod.scale.y=axis.length()+.004;
        rod.quaternion.setFromUnitVectors(up,axis.normalize());
      }
      return age>.44 && (visible || !!paper);
    },
    dispose() {
      rod.removeFromParent(); rod.geometry.dispose(); rod.material.dispose();
      if (paper) { paper.removeFromParent(); paper.geometry.dispose(); paper.material.dispose(); }
      holder.dispose(); toy.dispose();
    },
  };
}
