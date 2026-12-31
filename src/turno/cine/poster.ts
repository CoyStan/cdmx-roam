import { CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { wetness } from "../../sky/wet";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";
import { stagePoster } from "./stage-points";

function bracket(w:number,h:number) {
  const k=new Kit(),m=CAT.METAL, bronze=0x875236, gilt=0xdda451, wood=0x57291e, black=0x281c1a;
  // Two short straps through the centre upright support the flat board
  // independently of the bowed glass on either side of the mullion.
  for(const y of [-.433,.433]) {
    k.box(0,y,-.038,.154,.071,.036,bronze,m)
      .box(0,y,-.031,.68,.037,.019,black,m);
  }
  k.box(0,0,-.021,w+.096,h+.058,.024,wood)
    .box(0,0,-.009,w+.046,h+.031,.008,black)
    .box(0,-h/2-.017,.001,w+.102,.027,.048,gilt,m);
  for(const s of [-1,1]) {
    const x=s*(w/2+.032);
    k.box(x,0,-.019,.034,h+.044,.044,bronze,m)
      .box(x,0,.003,.009,h+.024,.007,gilt,m)
      .box(.264*s,h/2,.011,.049,.021,.013,gilt,m)
      .disc(.264*s,h/2,.02,.006,7,black,m);
    for(const y of [-.584,.584]) k.disc(x,y,.008,.008,7,gilt,m);
  }
  // A hooded strip of light below two steps of aged brass.
  k.box(0,h/2+.024,.017,w+.131,.041,.097,bronze,m)
    .box(0,h/2+.057,.002,w+.073,.026,.064,gilt,m)
    .box(0,h/2+.011,.064,w+.15,.018,.011,gilt,m)
    .box(0,h/2+.001,.048,w-.024,.008,.024,0xffd492,CAT.WARM);
  return k.geometry();
}

/** A front-facing paper print left on the locked ticket window after
 * the screening. Its slight curl is static. Weather uses the city clock
 * and wetness uniforms, with no new listener or frame callback. */
export function hangPoster(g:Game,canvas:HTMLCanvasElement):()=>void {
  const {x,y,z,heading,width:w,height:h}=stagePoster;
  const low=g.quality.mobile || g.quality.tier==="low";
  const map=new CanvasTexture(canvas);
  map.name="Ópera · Cartelera";
  map.colorSpace=SRGBColorSpace;
  map.anisotropy=low?2:4;
  const sheet=new PlaneGeometry(w,h,low?8:14,low?10:18);
  const p=sheet.getAttribute("position"),uv=sheet.getAttribute("uv");
  for(let i=0;i<p.count;i++) {
    const u=uv.getX(i), v=uv.getY(i);
    const curl=Math.max(0,(u-.68)/.32)*Math.max(0,1-v*5);
    const ripple=Math.sin(Math.PI*v)*Math.sin(13*u+3*v);
    p.setZ(i,.0018*ripple+.009*curl*curl);
    p.setY(i,p.getY(i)+.004*curl);
  }
  sheet.computeVertexNormals();
  const paper=dress(new MeshStandardMaterial({
    map,roughness:.87,emissive:0xffeed8,emissiveMap:map,
  }),"opera-print",shader=>{
    shader.uniforms.uWetness=wetness;
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nuniform float uWetness;")
      .replace("#include <emissivemap_fragment>",`
        #include <emissivemap_fragment>
        float spill=smoothstep(.04,.74,uNight);
        totalEmissiveRadiance*=(.17+.44*spill+.085*uWetness)*(.81+.33*vMapUv.y);
        // Only the loose hem catches spray under the deep canopy.
        float damp=uWetness*(1.-smoothstep(.0,.125,vMapUv.y));
        diffuseColor.rgb*=1.-.17*damp;
        roughnessFactor-=.24*damp;
      `);
  });
  const holder=new Mesh(bracket(w,h),furnitureMaterial());
  const print=new Mesh(sheet,paper),root=new Group();
  root.name="Ópera · Aquí se proyectó";
  root.position.set(x,y,z); root.rotation.y=heading;
  print.receiveShadow=holder.receiveShadow=true;
  root.add(holder,print);
  for(const node of [root,holder,print]) {
    node.updateMatrix(); node.matrixAutoUpdate=false;
  }
  g.scene.add(root);
  let closed=false;
  return ()=>{
    if (closed) return;
    closed=true;
    root.removeFromParent();
    holder.geometry.dispose(); holder.material.dispose();
    sheet.dispose(); paper.dispose(); map.dispose();
    // The caller retains the canvas to print another copy.
  };
}
