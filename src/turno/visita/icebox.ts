import { Group, Mesh, Uint16BufferAttribute } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { furnitureMaterial } from "../../world/furniture-material";
import type { Kit } from "../../world/furniture-models";
import { magnets } from "./icebox-art";
import { cabinet, door } from "./icebox-model";

/** Roof-local coordinates. The desk is viewed from negative Z. The
 * little fridge's origin is at its feet, just in front of the mug. */
export function createIcebox(g: Game) {
  const root = new Group(), hinge = new Group(), leaf = new Group();
  root.name = "Mamá · El primer refri";
  root.position.set(8.50,.777,-1.088);
  root.rotation.y = Math.PI;
  root.updateMatrix();
  const material = furnitureMaterial();
  function part(k: Kit, name: string) {
    const geometry = k.geometry();
    geometry.setIndex(new Uint16BufferAttribute(geometry.index!.array,1));
    const mesh = new Mesh(geometry,material);
    mesh.name = name;
    mesh.castShadow = !g.quality.mobile && g.quality.tier!=="low";
    mesh.receiveShadow = true;
    return mesh;
  }
  const enamel = door(), photos = magnets(enamel);
  const body = part(cabinet(),"Cariño · Esmalte y recuerdos");
  const panel = part(enamel,"Cariño · Puerta");
  for (const point of Object.values(photos.centres)) point.applyMatrix4(root.matrix);
  hinge.position.set(.168,0,.081);
  leaf.position.copy(hinge.position).negate();
  leaf.add(panel,photos.mesh);
  hinge.add(leaf);
  root.add(body,hinge);

  let t = 0, disposed = false;
  return {
    root, centres:photos.centres,
    update(dt: number, open: boolean) {
      if (disposed || t===(open?1:0)) return;
      t = reducedMotion() ? Number(open) : Math.min(1,Math.max(0,t+(open?1:-1)*dt/.69));
      hinge.rotation.y = 2.14*t*t*(3-2*t);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      body.geometry.dispose();
      panel.geometry.dispose();
      photos.dispose();
      material.dispose();
    },
  };
}
