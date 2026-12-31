import {
  BufferAttribute, CanvasTexture, Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

const wood=0x793a30, walnut=0x4d2827, brass=0xcf8842, gold=0xffc65c;
const velvet=0xca2c43, cherry=0x8d1b38, coral=0xf56755, navy=0x17233d;
const lean=.162, backY=160, backZ=53;

// Beba's take-home model, in millimetres. The folding pan is propped part
// way up, with the pivots and return springs visible under the armrests.
function miniature() {
  const k=new Kit(), color=new Color();
  function cushion(x:number,y:number,z:number,w:number,h:number,d:number,r:number,hex:number) {
    const shell=new RoundedBoxGeometry(w,h,d,1,r);
    const p=shell.attributes.position, n=shell.attributes.normal;
    color.setHex(hex);
    for (let i=0;i<p.count;i++) {
      const shade=.91+.12*p.getY(i)/h-.05*n.getZ(i);
      k.idx.push(k.pos.length/3);
      k.pos.push(x+p.getX(i),y+p.getY(i),z+p.getZ(i));
      k.nor.push(n.getX(i)*127,n.getY(i)*127,n.getZ(i)*127);
      k.tone.push(255*Math.sqrt(color.r)*shade,255*Math.sqrt(color.g)*shade,255*Math.sqrt(color.b)*shade,CAT.PLAIN);
    }
    shell.dispose();
  }
  function tilt(y:number,z:number,angle:number,make:()=>void) {
    const start=k.pos.length,c=Math.cos(angle),s=Math.sin(angle);
    make();
    for (let i=start;i<k.pos.length;i+=3) {
      const u=k.pos[i+1]-y,v=k.pos[i+2]-z,a=k.nor[i+1],b=k.nor[i+2];
      k.pos[i+1]=y+u*c-v*s; k.pos[i+2]=z+u*s+v*c;
      k.nor[i+1]=a*c-b*s; k.nor[i+2]=a*s+b*c;
    }
  }
  cushion(0,4,0,164,8,143,3.4,walnut);
  k.box(0,8,0,157,2,135,wood)
   .box(0,5,-71.3,151,1.8,1,brass,CAT.GOLD)
   .pipe([[-64,71,23],[64,71,23]],5.8,5.8,12,navy,CAT.METAL);

  for (const side of [-1,1]) {
    const x=side*67;
    for (const d of [-38,41]) {
      k.box(x,11,d,18,5,31,navy)
       .pipe([[x,12,d],[x,44,d*.65],[x,69,d*.52]],5.2,4.2,7,navy,CAT.METAL)
       .lathe(x,d,[[8,12],[8,15],[5,17]],8,brass,CAT.METAL);
    }
    k.pipe([[x,32,34],[x,99,46],[x,167,56]],5,4,7,navy,CAT.METAL)
     .pipe([[x,68,17],[x,87,-42],[x,112,-47]],4,6,7,brass,CAT.METAL)
     .box(x,82,4,12,55,65,navy)
     .box(x+side*6.4,80,4,2,44,53,wood)
     .box(x,108,-4,15,6,108,brass,CAT.GOLD);
    cushion(x,116,-4,20,13,113,5.4,wood);
    for(const z of [-45,39]) k.ball(x,122,z,1.7,6,3,gold,CAT.GOLD,.6);
    // The pawl has a ring of three brass turns and a visible axle cap.
    const pin=(a:number,b:number,r:number,tone:number)=>{
      k.pipe([[a*side,71,23],[b*side,71,23]],r,r,10,tone,CAT.METAL);
    };
    pin(56,74,9.2,navy);
    for(const a of [56,59,62]) pin(a,a+1.7,10,brass);
    k.ball(74*side,71,23,7,8,4,gold,CAT.GOLD);
  }
  tilt(71,23,.515,()=>{
    cushion(0,69,-20,116,15,100,6,walnut);
    cushion(0,80,-20,114,18,99,8,velvet);
    k.pipe([[-47,78,-69],[47,78,-69]],1.13,1.13,5,coral)
     .box(0,68,-70,32,8,2,brass,CAT.GOLD)
     .box(0,68,-71.25,27,5,1,navy);
    for(const x of [-9,9]) k.disc(x,68,-72,1.3,6,gold,CAT.GOLD,-1);
  });

  tilt(backY,backZ,lean,()=>{
    cushion(0,156,57,139,139,16,7,wood);
    cushion(0,159,48,133,138,13,6,brass);
    cushion(0,159,41,127,134,14,6,cherry);
    for (const x of [-44,-22,0,22,44]) cushion(x,159,35,23,121,18,8,velvet);
    for (const s of [-1,1]) {
      k.pipe([[s*59,104,32],[s*59,209,32],[s*55,218,32],[s*43,221,32],[0,221,32]],1.4,1.4,6,coral);
      for (let y=122;y<221;y+=14) k.ball(s*64,y,39,2,6,4,gold,CAT.GOLD);
    }
    k.disc(0,216,30,11,14,brass,CAT.GOLD,-1)
     .disc(0,216,29.6,9.4,14,navy,CAT.TRIM,-1);
    // Four-point star from the theatre's night sky.
    for(const t of [-1,1]) {
      k.pipe([[0,216,28],[0,216+7*t,28]],2,.36,5,gold,CAT.WARM)
       .pipe([[0,216,28],[6*t,216,28]],2,.36,5,gold,CAT.WARM);
      k.pipe([[0,214,29],[44*t,196,25]],.85,.85,5,brass,CAT.TRIM);
    }
    cushion(0,172,23.6,114,55,3.5,1.5,gold);
    for (const x of [-45,45]) k.disc(x,195,21.3,1.7,8,brass,CAT.GOLD,-1);
  });

  // Chelo's payment came after the parcel. The half saved for Mamá sits
  // beside the folding mechanism on its own pleated wrapper, on the plinth.
  const x=13, z=-54;
  k.box(x,10,-34,55,1.65,35,navy)
   .box(x,20,-29,48,1.4,28,navy,0,0,.88);
  tilt(10,z,-.81,()=>{
    k.box(x,10.7,z+14,54,1.4,29,0x238487);
    for (const side of [-1,1]) for (let i=0;i<6;i++) {
      const u=x+side*28;
      k.box(u,11.5,z+2+i*4.7,9,1,6,i%2 ? gold : 0xfff3c8,CAT.PLAIN,0,i%2 ? -.63 : .63);
    }
    // A pressed, broken half-disc of peanut candy. Keep the cut edge flat
    // and the crumbs separate so it reads at the scale of the tiny seat.
    const top=23, radius=23.5;
    const first=k.pos.length/3;
    k.pos.push(x,top,z); k.nor.push(0,127,0); k.tone.push(255,229,166,CAT.PLAIN);
    for (let j=0;j<=18;j++) {
      const a=Math.PI*j/18, c=Math.cos(a), s=Math.sin(a);
      const u=x+c*radius, v=z+s*radius, n=first+1+j*3;
      k.pos.push(u,top,v,u,top,v,u,11.4,v);
      k.nor.push(0,127,0,c*127,0,s*127,c*127,0,s*127);
      k.tone.push(255,224,163,0,235,185,122,0,207,145,81,0);
      if (j) k.idx.push(first,n,n-3,n-2,n+1,n-1,n-1,n+1,n+2);
    }
    k.box(x,17.2,z,47,11.6,.47,0xe7ac6a);
    for (let i=0;i<19;i++) {
      const a=i*2.4,r=5+(i%6)*3;
      k.ball(x+Math.cos(a)*r,top,z+Math.abs(Math.sin(a))*r,.48+(i%3)*.39,5,3,
        i%3 ? 0xb27742 : 0xfff8cd,CAT.PLAIN,.46);
    }
  });
  for (const [u,v,r] of [[-15,-62,1.6],[-2,-64,1],[36,-61,1.5],[33,-64,1.1]])
    k.ball(u,9+r*.4,v,r,5,3,0xffcf84,CAT.PLAIN,.63);

  const body=k.geometry();
  body.setIndex(new BufferAttribute(new Uint16Array(body.index!.array),1));
  return body;
}

function lettering() {
  const c=document.createElement("canvas");
  c.width=512; c.height=256;
  const pen=c.getContext("2d")!;
  const map=new CanvasTexture(c);
  map.colorSpace=SRGBColorSpace; map.anisotropy=2;
  function paint(es:boolean) {
    const paper=pen.createLinearGradient(0,0,0,256);
    paper.addColorStop(0,"#fff9d9"); paper.addColorStop(1,"#ebc584");
    pen.fillStyle=paper; pen.fillRect(0,0,512,256);
    pen.strokeStyle="#b43834"; pen.lineWidth=5;
    pen.strokeRect(11,11,490,234);
    pen.lineWidth=1.8; pen.strokeRect(18,18,476,220);
    pen.textAlign="center";
    pen.fillStyle="#922235";
    pen.font="900 69px sans-serif";
    pen.fillText(es?"APARTADO":"RESERVED",256,105,424);
    pen.fillStyle="#162944";
    pen.font="900 76px sans-serif";
    pen.fillText(es?"PARA MAMÁ":"FOR MOM",256,202,435);
    pen.fillStyle="#c59145"; pen.fillRect(46,121,420,3);
    map.needsUpdate=true;
  }
  return {map,paint};
}

/** Desk coordinates match the gap between the film cans and the ticket.
 * The memento stays visible on subsequent visits, in the current language. */
export function createSeat(g:Game) {
  const root=new Group();
  root.name="Beba · Fila uno";
  root.position.set(7.501,.7764,-.875);
  root.scale.setScalar(.001);
  const model=new Mesh(miniature(),furnitureMaterial());
  model.name="Beba · La butaca";
  model.castShadow=!g.quality.mobile&&g.quality.tier!=="low";
  model.receiveShadow=true;
  const {map,paint}=lettering();
  const label=new Mesh(new PlaneGeometry(112.8,53.6).rotateY(Math.PI)
    .translate(0,172-backY,21.65-backZ).rotateX(lean).translate(0,backY,backZ),
    dress(new MeshStandardMaterial({map,roughness:.87,emissive:0x705c41,emissiveMap:map})));
  label.name="Beba · Apartado";
  let locale=g.lang;
  paint(locale==="es");
  label.onBeforeRender=()=>{
    if (locale===g.lang) return;
    locale=g.lang;
    paint(locale==="es");
  };
  root.add(model,label);
  return {
    root,
    dispose() {
      root.removeFromParent();
      model.geometry.dispose();
      label.geometry.dispose();
      model.material.dispose();
      label.material.dispose();
      map.dispose();
      map.image.width=map.image.height=0;
    },
  };
}
