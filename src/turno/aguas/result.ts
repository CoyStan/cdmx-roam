import { CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { resultPrints } from "./result-art";
import { cordoba, orizaba } from "./result-model";
import { rewardFrame, rewardSites } from "./result-sites";

type Pick=keyof typeof rewardFrame;

declare module "../../core/types" {
  interface Game {
    sundayBlocked?(x:number,z:number,r:number):boolean;
    sundayHost?: {x:number;z:number};
  }
}

// A narrow footprint along the shopfront, leaving the caller, readers
// and the original bread cart in their existing walkable spaces.
function contacts(g:Game,picked:Pick) {
  const {x,z,heading}=rewardFrame[picked],s=Math.sin(heading),c=Math.cos(heading);
  const list=g.collider.dynamic,owner={},discs:typeof list=[];
  const spots=picked==="blue"?
    [[-.794,-1.144,.329],[1.33,-.266,.353],[1.29,-1.152,.267],
      [1.96,-.545,.577],[2.523,-.545,.577],[3.071,-.545,.577],[3.331,-.545,.466]]:
    [[2.179,.361,.451],[2.71,.361,.452],[3.234,.361,.45],[3.543,.361,.389],[3.876,.702,.129]];
  const marks=spots.map(([u,v,r])=>({x:x+c*u+s*v,z:z+c*v-s*u,r}));
  // The crowd's pathfinder runs after cars have reused the transient
  // contacts. Keep a separate predicate while the installation is up.
  function occupied(px:number,pz:number,r:number) {
    if(Math.abs(px-x)>4.4+r || Math.abs(pz-z)>4.4+r)return false;
    for(const m of marks)if((px-m.x)**2+(pz-m.z)**2<(r+m.r)**2)return true;
    return false;
  }
  let active=false,published=false;
  return (near:boolean,visible:boolean)=>{
    if(visible!==published) {
      if(visible) {
        g.sundayBlocked=occupied;
        g.sundayHost=rewardSites[picked];
      } else if(g.sundayBlocked===occupied) {
        delete g.sundayBlocked;
        delete g.sundayHost;
      }
      published=visible;
    }
    if(near) {
      // Traffic may have reclaimed a prefix of last frame's contacts.
      if(discs[0]?.owner===owner&&list.includes(discs[0]))return;
      for(let i=0;i<marks.length;i++) {
        if(discs[i]?.owner!==owner)discs[i]={...marks[i],owner};
        list.push(discs[i]);
      }
    } else if(active) {
      for(let i=list.length-1;i>=0;i--)if(list[i].owner===owner)list.splice(i,1);
    }
    active=near;
  };
}

function putUp(g:Game,picked:Pick) {
  const {x,y,z,heading}=rewardFrame[picked],root=new Group();
  const blue=picked==="blue",small=g.quality.mobile||g.quality.tier==="low";
  const {set,moving,far}=blue?cordoba():orizaba();
  const canvas=resultPrints(blue,small),map=new CanvasTexture(canvas);
  map.name="La otra esquina";map.anisotropy=small?2:4;map.colorSpace=SRGBColorSpace;
  const material=dress(new MeshStandardMaterial({map,vertexColors:true,roughness:.86}),
    "otra-esquina",shader=>{
      // Keep ink dark after sunset. All unprinted parts sample white
      // beneath their vertex colours, so tint the light with both.
      shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",
        "totalEmissiveRadiance+=diffuseColor.rgb*(.075+.32*uNight);");
    });
  root.name="La otra esquina · "+(blue?"Libros de Memo":"Domingo de historietas");
  root.position.set(x,y,z);root.rotation.y=heading;
  root.updateMatrix();root.matrixAutoUpdate=false;
  const stand=new Mesh(set,material);
  stand.receiveShadow=true;
  root.add(stand);
  const parts=moving.map(({x,y,z,shape})=>{
    const mesh=new Mesh(shape,material);
    mesh.position.set(x,y,z);root.add(mesh);
    return mesh;
  });
  const shade=contactShadows();
  shade.begin();
  if(blue) {
    shade.put(-.793,0,-1.144,0,1.003,.76);
    shade.put(2.265,0,-.41,0,3.72,1.43);
    for(const u of [2.155,3.046])shade.put(u,0,-.78,0,.925,.78);
  } else {
    shade.put(2.881,0,.395,0,2.763,1.35);
    shade.put(3.885,0,.712,0,.55,.46);
  }
  root.add(shade.mesh);g.scene.add(root);
  const block=contacts(g,picked);
  let time=.4;
  return {
    update(dt:number,d2:number) {
      const close=d2<34*34;
      root.visible=d2<96*96;
      block(d2<14*14,root.visible);
      if(!root.visible)return;
      shade.mesh.visible=d2<45*45;
      set.setDrawRange(0,close?Infinity:far);
      const calm=reducedMotion();
      if(close&&!calm)time+=dt;
      for(let i=0;i<parts.length;i++) {
        const part=parts[i];
        part.visible=close||!blue;
        if(blue) {
          const t=time*(i?6.8:5.3)+3*i;
          part.rotation.y=calm?0:.14*Math.sin(t)+.083*Math.sin(t*1.71);
        } else {
          part.rotation.x=calm||!close?-.08:-.082+.078*Math.sin(time*2.25)+.033*Math.sin(time*4.22);
        }
      }
    },
    dispose() {
      block(false,false);
      root.removeFromParent();
      shade.mesh.dispose();shade.mesh.geometry.dispose();shade.mesh.material.dispose();
      for(const {shape} of moving)shape.dispose();
      set.dispose();map.dispose();material.dispose();
      canvas.width=canvas.height=0;
    },
  };
}

/** The saved outcome follows the block's lifetime, independent of Memo's
 * conversation. Keep a little hysteresis when riding around its edge. */
export function createResult(g:Game,picked:Pick) {
  const {x,z}=rewardFrame[picked],tile=picked==="blue"?"1,1":"1,2";
  let shop:ReturnType<typeof putUp>|undefined,disposed=false;
  function update(dt:number) {
    if(disposed)return;
    const d2=(g.focus.x-x)**2+(g.focus.z-z)**2;
    if(d2>128*128||!g.chunks.list.has(tile)) {
      if(shop) { shop.dispose();shop=undefined; }
      return;
    }
    if(!shop&&d2<96*96)shop=putUp(g,picked);
    shop?.update(dt,d2);
  }
  update(0);
  return {update,dispose(){
    disposed=true;shop?.dispose();shop=undefined;
  }};
}
