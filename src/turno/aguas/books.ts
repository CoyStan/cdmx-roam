import { CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, type BufferGeometry } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { paintBooks } from "./books-art";
import { Bookshop, crate, stalls } from "./books-model";
import { spots, street } from "./site";
import { bookStreet, bunting } from "./street";

type Choice = "blue" | "gold";
export const crateMarks = {blue:-.56, gold:.56, z:15.10, under:13.30} as const;

/** Called only by the market scene. No city collision discs, global
 * listeners, or changes to Memo's usual Córdoba pitch in the bread run. */
export function createBooks(g: Game) {
  const root=new Group();
  root.position.set(street.x,street.y,street.z);
  root.rotation.y=street.heading;
  root.name="Álvaro Obregón · Libros de Memo";
  root.visible=false;
  const map=new CanvasTexture(paintBooks());
  map.colorSpace=SRGBColorSpace;
  map.anisotropy=4;
  const material=dress(new MeshStandardMaterial({map,vertexColors:true,roughness:.86}));
  const geometry:BufferGeometry[]=[];
  function piece(name:string,shape:BufferGeometry) {
    geometry.push(shape);
    const mesh=new Mesh(shape,material);
    mesh.name=name;
    mesh.receiveShadow=true;
    mesh.castShadow=!g.quality.mobile && g.quality.tier!=="low";
    root.add(mesh);
    return mesh;
  }
  const k=new Bookshop();
  stalls(k);
  bookStreet(k);
  piece("Tianguis · mesas y libreros",k.geometry());
  const flags=piece("Banderines",bunting());
  flags.position.set(2.41,2.39,0);
  flags.castShadow=false;
  const boxes={blue:piece("Novelas firmadas",crate(true)), gold:piece("Historietas originales",crate(false))};
  const shade=contactShadows();
  root.add(shade.mesh);
  g.scene.add(root);

  let time=0, prior: Choice|undefined, progress=-1;
  function update(dt:number,active:boolean,save:Choice|undefined,slide:number) {
    root.visible=active;
    if (!active) return;
    time+=dt;
    flags.rotation.z=reducedMotion() ? .11 : .16+.135*Math.sin(3.7*time)+.072*Math.sin(6.8*time+.54);
    const amount=save ? Math.min(1,Math.max(0,slide)) : 0;
    if (prior===save && progress===amount) return;
    prior=save; progress=amount;
    shade.begin();
    for (const z of spots) {
      shade.put(0,0,z,0,1.79,4.1);
      shade.put(3.65,0,z,0,3.4,4.93);
    }
    for (const key of ["blue","gold"] as const) {
      const t=key===save ? amount : 0;
      // Leave the other box in place. Roll back first, then line up
      // with the clear gap between the legs of the last table.
      const q=Math.max(0,Math.min(1,(t-.15)/.4));
      const x=crateMarks[key]*(1-q*q*(3-2*q));
      const z=crateMarks.z+(crateMarks.under-crateMarks.z)*t;
      boxes[key].position.set(x,0,z);
      shade.put(x,0,z,0,1.065,.81);
    }
  }
  return {
    update,
    dispose() {
      root.removeFromParent();
      for (const shape of geometry) shape.dispose();
      shade.mesh.geometry.dispose();
      shade.mesh.material.dispose();
      shade.mesh.dispose();
      map.dispose();
      material.dispose();
    }
  };
}
