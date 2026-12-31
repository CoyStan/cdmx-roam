import { CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from "three";
import { dress, env } from "../../core/env";
import type { Game } from "../../core/types";
import { furnitureMaterial } from "../../world/furniture-material";
import { signs } from "./lafragua-art";
import { corner, shops } from "./lafragua-shops";

/** Two opaque draws. Keep the physical shops in the city whether or not
 * Mom is in the passenger seat. The caller owns the proximity check. */
export function createLafragua(g:Game) {
  const canvas=signs(), map=new CanvasTexture(canvas);
  map.name="Lafragua · Rótulos y azulejos";
  map.colorSpace=SRGBColorSpace;
  map.flipY=false;
  map.anisotropy=g.quality.mobile || g.quality.tier==="low" ? 2:4;
  const {frames,panels}=shops();
  const fittings=new Mesh(frames,furnitureMaterial());
  const paint=dress(new MeshStandardMaterial({
    map, emissiveMap:map, emissive:0xffefd3, roughness:.7,
  }));
  const tiles=new Mesh(panels,paint);
  const root=new Group();
  root.name="Lafragua · Dos Limones y Camiones Lucero";
  root.position.set(corner.x,0,corner.z);
  fittings.receiveShadow=tiles.receiveShadow=true;
  root.add(fittings,tiles);
  for(const item of [root,fittings,tiles]) {
    item.updateMatrix();
    item.matrixAutoUpdate=false;
  }
  g.scene.add(root);
  let dead=false;
  function update(_dt:number) {
    if (dead) return;
    root.visible=g.chunks.list.has("2,-2");
    if (root.visible) paint.emissiveIntensity=.033+.28*env.uNight.value;
  }
  update(0);
  return {
    update,
    dispose() {
      if (dead) return;
      dead=true;
      root.removeFromParent();
      frames.dispose();
      panels.dispose();
      fittings.material.dispose();
      paint.dispose();
      map.dispose();
      canvas.width=canvas.height=0;
    },
  };
}
