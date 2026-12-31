import { CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from "three";
import { dress, env } from "../../core/env";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { height, islasGoods } from "./islas-goods";
import { printStock } from "./islas-print";
import { islasFrame } from "./unam";

export { islasFrame, islasSite, islasSpeaker } from "./unam";

// The blanket stays walkable. The trestles, chairs, parasol, book rack
// and crate have solid footprints. Traffic rebuilds this pool each frame.
function footprints(g:Game) {
  const {x,z,heading}=islasFrame,s=Math.sin(heading),c=Math.cos(heading);
  const owner={},list=g.collider.dynamic,contacts:typeof list=[];
  const marks=[
    [-.68,0,.422],[-.23,0,.403],[.23,0,.403],[.68,0,.422],
    [-1.427,-.38,.314],[-2.04,-.695,.203],[-2.49,-.054,.314],
    [1.425,-.36,.307],[1.812,-.261,.307],[2.951,-.274,.333],
  ].map(([u,v,r])=>({x:x+u*c+v*s,z:z+v*c-u*s,r}));
  let near=false;
  return (enabled:boolean)=>{
    if(!enabled) {
      if(near)for(let i=list.length-1;i>=0;i--)if(list[i].owner===owner)list.splice(i,1);
    } else if(!near || contacts[0]?.owner!==owner || !list.includes(contacts[0])) {
      for(let i=0;i<marks.length;i++) {
        if(contacts[i]?.owner!==owner)contacts[i]={...marks[i],owner};
        list.push(contacts[i]);
      }
    }
    near=enabled;
  };
}

export function createIslas(g:Game) {
  const {x,y,z,heading}=islasFrame,root=new Group();
  root.name="Banqueta #13 · Feria de fanzines, Las Islas";
  root.position.set(x,y-height,z);
  root.rotation.y=heading;
  const {wood,paper,far,farPrints}=islasGoods();
  const stand=new Mesh(wood,furnitureMaterial());
  const stock=printStock(),map=new CanvasTexture(stock);
  map.name="Banqueta · Portadas y mantas";
  map.flipY=false;
  map.colorSpace=SRGBColorSpace;
  map.anisotropy=g.quality.mobile||g.quality.tier==="low"?2:4;
  const paint=dress(new MeshStandardMaterial({map,emissiveMap:map,emissive:0xfff5e8,roughness:.89}));
  const zines=new Mesh(paper,paint);
  stand.receiveShadow=zines.receiveShadow=true;
  const shade=contactShadows();
  shade.begin();
  shade.put(0,0,0,0,2.79,1.23);
  shade.put(-1.427,0,-.38,-.32,.87,.92);
  shade.put(-2.49,0,-.054,.63,.84,.92);
  shade.put(-2.04,0,-.695,0,.62,.62);
  shade.put(-2.14,0,-.57,0,2.66,2.52);
  shade.put(1.616,0,-.31,-.24,1.15,.88);
  shade.put(2.951,.016,-.274,-.3,1.13,.724);
  root.add(stand,zines,shade.mesh);
  for(const part of [root,stand,zines,shade.mesh]) {
    part.updateMatrix();
    part.matrixAutoUpdate=false;
  }
  g.scene.add(root);
  const contact=footprints(g);
  let disposed=false;
  function update(_dt:number) {
    if(disposed)return;
    const d2=(g.focus.x-x)**2+(g.focus.z-z)**2;
    root.visible=d2<120*120 && g.chunks.list.has("-5,20");
    contact(root.visible && d2<14*14);
    if(!root.visible)return;
    paint.emissiveIntensity=.095+.4*env.uNight.value;
    shade.mesh.visible=d2<48*48;
    wood.setDrawRange(0,d2<25*25?Infinity:far);
    paper.setDrawRange(0,d2<25*25?Infinity:farPrints);
  }
  update(0);
  return {update,dispose(){
    if(disposed)return;
    disposed=true;
    contact(false);
    root.removeFromParent();
    shade.mesh.dispose();
    shade.mesh.material.dispose();
    shade.mesh.geometry.dispose();
    wood.dispose();paper.dispose();
    stand.material.dispose();paint.dispose();map.dispose();
    stock.width=stock.height=0;
  }};
}
