import { Mesh, Vector3 } from "three";
import type { Crowd } from "../life/crowd";
import { JOINT } from "../life/people";
import { furnitureMaterial } from "../world/furniture-material";
import { CAT, Kit } from "../world/furniture-models";

// The original estudiante face on the pedestrian sheet has a closed
// mouth. Fit the inside of the smile against that rig's lip contour.
export function createLuzSmile(name: string) {
  const k = new Kit();
  const bands = [[-.007,0xb23744],[-.005,0x461726],[-.001,0x461726],
    [.0004,0xffead3],[.004,0xffead3],[.0055,0x9c3841]];
  for (const [j,[gap,color]] of bands.entries()) for (let i=0;i<=12;i++) {
    const u = i/6-1, x = .027*u, y = gap*(1-u*u)+.007*u*u;
    const t = Math.abs(u), z = .141-.014*t*t*(3-2*t);
    const n = k.pos.length/3;
    k.pos.push(x,y,z);
    k.nor.push(64*u,0,106);
    k.tone.push(color>>16,(color>>8)&255,color&255,CAT.GLASS);
    if (i && j) k.idx.push(n-14,n-13,n,n-14,n,n-1);
  }
  const mesh = new Mesh(k.geometry(),furnitureMaterial());
  mesh.name = name;
  mesh.matrixAutoUpdate = mesh.visible = false;
  const p = new Vector3(), o = new Vector3(), u = new Vector3(), v = new Vector3(), w = new Vector3();
  function update(crowd: Crowd, slot: number, joy: number) {
    mesh.visible = joy>.06;
    if (!mesh.visible) return;
    const y = 1.383;
    crowd.attachment(slot,JOINT.head,p.set(0,y,0),o);
    crowd.attachment(slot,JOINT.head,p.set(1,y,0),u).sub(o);
    crowd.attachment(slot,JOINT.head,p.set(0,y+1,0),v).sub(o).multiplyScalar(joy);
    crowd.attachment(slot,JOINT.head,p.set(0,y,1),w).sub(o);
    mesh.matrix.makeBasis(u,v,w).setPosition(o);
    mesh.matrixWorldNeedsUpdate = true;
  }
  function dispose() {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  return {mesh,update,dispose};
}
