import { CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from "three";
import { dress, env } from "../../core/env";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { mercadoFrame } from "./comonfort";
import { rotulos } from "./mercado-art";
import { puestos } from "./mercado-puestos";

export { mercadoFrame, mercadoSite } from "./comonfort";

// Only the two long counters and the tripod need floor contacts. The traffic
// pool can reclaim entries every tick. Keep their coordinates separately.
function counters(g:Game) {
  const {x,z,heading}=mercadoFrame, c=Math.cos(heading), s=Math.sin(heading);
  const owner={}, list=g.collider.dynamic, discs:Game["collider"]["dynamic"]=[];
  const spots=[
    [-1.6,-.08,.41],[-.84,0,.49],[-.28,0,.49],[.28,0,.49],[.84,0,.49],
    [1.54,-.09,.51],[2.18,-.09,.51],[2.82,-.09,.51],[3.46,-.09,.51],
  ].map(([u,v,r])=>({x:x+c*u+s*v,z:z+c*v-s*u,r}));
  let near=false;
  return (enabled:boolean)=>{
    if (!enabled) {
      if (near) for (let i=list.length-1;i>=0;i--) if (list[i].owner===owner) list.splice(i,1);
      near=false;
      return;
    }
    near=true;
    if (discs[0]?.owner===owner && list.includes(discs[0])) return;
    for(let i=0;i<spots.length;i++) {
      if (discs[i]?.owner!==owner) discs[i]={...spots[i],owner};
      list.push(discs[i]);
    }
  };
}

export function createMercado(g:Game) {
  const {x,y,z,heading}=mercadoFrame;
  const root=new Group();
  root.name="Tianguis de La Lagunilla · Segunda Toma";
  root.position.set(x,y-.92,z);
  root.rotation.y=heading;
  const {goods,prints,far}=puestos();
  const metal=new Mesh(goods,furnitureMaterial());
  const canvas=rotulos(), map=new CanvasTexture(canvas);
  map.name="La Lagunilla · Rótulos, paño y portadas";
  map.colorSpace=SRGBColorSpace;
  map.flipY=false;
  map.anisotropy=g.quality.mobile || g.quality.tier==="low" ? 2:4;
  const paint=dress(new MeshStandardMaterial({
    map, emissiveMap:map, emissive:0xffecd1, roughness:.84,
  }));
  const letters=new Mesh(prints,paint);
  letters.receiveShadow=metal.receiveShadow=true;
  const shade=contactShadows();
  shade.begin();
  shade.put(-1.6,0,-.08,0,.98,.98);
  shade.put(0,0,0,0,3.16,1.48);
  shade.put(2.5,0,-.09,0,3.4,1.48);
  root.add(metal,letters,shade.mesh);
  for(const o of [root,metal,letters,shade.mesh]) {
    o.updateMatrix();
    o.matrixAutoUpdate=false;
  }
  g.scene.add(root);
  const contact=counters(g);
  let disposed=false;
  function update(_dt:number) {
    if (disposed) return;
    const d2=(g.focus.x-x)**2+(g.focus.z-z)**2;
    root.visible=g.chunks.list.has("6,-4");
    contact(root.visible && d2<16*16);
    if (!root.visible) return;
    paint.emissiveIntensity=.075+.41*env.uNight.value;
    goods.setDrawRange(0,d2<32*32 ? Infinity:far);
    shade.mesh.visible=d2<46*46;
  }
  update(0);
  return {
    update,
    dispose() {
      if (disposed) return;
      disposed=true;
      contact(false);
      root.removeFromParent();
      shade.mesh.dispose();
      shade.mesh.material.dispose();
      shade.mesh.geometry.dispose();
      goods.dispose();
      prints.dispose();
      metal.material.dispose();
      paint.dispose();
      map.dispose();
      canvas.width=canvas.height=0;
    },
  };
}
