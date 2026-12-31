import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import type { Vec } from "./stage-set";

// One little sheet of printed matter. The two saved seats have torn
// stubs, a different serial and a name written on the back.
export function typeplate(small:boolean) {
  const page=document.createElement("canvas");
  page.width=512; page.height=256;
  const c=page.getContext("2d",{alpha:false})!;
  const paper="#ffedb9",gold="#ffbf51",wine="#741722",ink="#232626";
  c.fillStyle=wine; c.fillRect(0,0,512,256);
  c.lineWidth=4; c.strokeStyle=gold; c.strokeRect(8,8,496,156);
  c.textAlign="center"; c.fillStyle=paper;
  c.font="870 81px Archivo, Arial, sans-serif";
  c.fillText("BOLETOS",256,105,401);
  for(const side of [-1,1]) {
    c.save();
    c.translate(256,86); c.scale(side,1);
    c.fillStyle=gold;
    for(let i=-2;i<=2;i++) c.fillRect(211+Math.abs(i)*5,-4+i*12,24-5*Math.abs(i),7);
    c.fillRect(10,43,134,3); c.fillRect(10,-47,134,3);
    c.restore();
  }
  for(const y of [40,130]) {
    c.save(); c.translate(256,y); c.rotate(Math.PI/4); c.fillRect(-5,-5,10,10); c.restore();
  }
  c.textAlign="left";
  for(let i=0;i<2;i++) {
    c.save(); c.translate(i*256,176);
    c.fillStyle=i?paper:"#ffcb73"; c.fillRect(0,0,256,80);
    c.strokeStyle=wine; c.lineWidth=3; c.strokeRect(5,5,246,70);
    c.setLineDash([5,5]); c.beginPath(); c.moveTo(64,0); c.lineTo(64,80); c.stroke();
    for(let y=7;y<80;y+=12) {
      c.fillStyle=ink; c.fillRect(2,y,6,6); c.fillRect(248,y,6,6);
    }
    c.fillStyle=wine; c.font="850 26px Archivo, Arial, sans-serif"; c.fillText(i?"05":"04",18,50);
    c.fillStyle=ink; c.font="italic bold 52px Georgia,serif"; c.rotate(-.046);
    c.fillText(i?"Maru":"Tere",88,63,147);
    c.restore();
  }
  const pos:number[]=[],uv:number[]=[],idx:number[]=[];
  function panel(center:Vec,w:number,h:number,v:number,u:number,sw:number,sh:number) {
    const first=pos.length/3;
    const [x,y,z]=center;
    for(const [dx,dy] of [[0,0],[1,0],[1,1],[0,1]]) {
      pos.push(x+w*(dx-.5),y+h*(dy-.5),z);
      uv.push((u+sw*dx)/512,1-(v+sh*(1-dy))/256);
    }
    idx.push(first,first+1,first+2,first,first+2,first+3);
  }
  panel([4.95,.53,3.092],1.159,.404,2,2,508,168);
  for (const side of [-1,1]) panel([side*.44,.872,3.69],.314,.095,178,side<0?2:258,252,76);
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uv,2)); geo.setIndex(idx);
  const map=new CanvasTexture(page);
  map.colorSpace=SRGBColorSpace; map.anisotropy=small?1:3;
  const mesh=new Mesh(geo,new MeshBasicMaterial({map,color:0xfff5de,toneMapped:false}));
  mesh.name="Ópera · Boletos y butacas";
  return {mesh,dispose() {
    mesh.material.dispose(); geo.dispose(); map.dispose(); page.width=page.height=0;
  }};
}
