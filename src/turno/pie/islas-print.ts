import { blueCamera, masthead } from "./edition-art";

type Brush=CanvasRenderingContext2D;
const cream="#fff6df",ink="#151c2f",blue="#153ab1",red="#dd3d26",gold="#ffdc55",aqua="#8ddccb";
const tau=Math.PI*2;
export const press={
  banner:[6,6,1012,239], issue:[6,260,192,256], clay:[210,260,192,256],
  metro:[414,260,192,256], bird:[618,260,192,256], fair:[822,260,192,256],
  desk:[6,539,510,216], picnic:[530,539,242,216], sign:[788,539,230,98],
} as const;

function disk(c:Brush,x:number,y:number,r:number,tint:string) {
  c.fillStyle=tint;
  c.beginPath();c.arc(x,y,r,0,tau);c.fill();
}
function type(c:Brush,word:string,x:number,y:number,w:number,h:number,tint:string,italic=false) {
  c.save();
  c.fillStyle=tint;
  c.font=(italic?"italic bold ":"900 ")+h+(italic?"px Georgia,serif":"px Arial,sans-serif");
  c.translate(x,y);
  c.scale(w/Math.max(1,c.measureText(word).width),1);
  c.fillText(word,0,0);
  c.restore();
}

/** The same pocket issue can sit beside the finished spread in the shop. */
export function drawCover(c:Brush,x:number,y:number,w:number,h:number) {
  c.save();
  c.translate(x,y);c.scale(w/192,h/256);
  c.textAlign="left";c.textBaseline="alphabetic";
  c.beginPath();c.rect(0,0,192,256);c.clip();
  c.fillStyle=gold;c.fillRect(0,0,192,256);
  disk(c,54,114,75,"#ff7b40");
  for(const [u,v] of [[20,82],[157,58],[174,176],[24,183]]) {
    for(let j=0;j<5;j++)disk(c,u+15*(j-2),v+5*Math.sin(3*j),9+3*(j%2),cream);
  }
  c.save();c.translate(96,123);c.scale(.79,.79);
  blueCamera(c,0,0,-.25);
  c.restore();
  masthead(c,9,12,174,ink,red,cream);
  c.translate(-12,205);c.rotate(-.082);
  c.fillStyle=ink;c.fillRect(0,0,246,66);
  for(let i=0;i<6;i++) {
    for(let j=0;j<2;j++) {
      const a=40*i+4,b=8+24*j;
      c.fillStyle=(i+j)%2?blue:"#467bd1";c.fillRect(a,b,36,21);
      for(let k=0;k<4;k++)disk(c,a+5+8*k,b+15-3*Math.sin(i+j+k),4,cream);
    }
    c.fillStyle=cream;
    for(let j=0;j<3;j++)for(const z of [2,56])c.fillRect(4+i*40+j*13,z,6,3);
  }
  c.restore();
}

/** One sheet for the banner, local zines, cutting mat and woven picnic cloth. */
export function printStock() {
  const page=document.createElement("canvas");
  page.width=1024;page.height=768;
  const c=page.getContext("2d")!;
  const fill=(x:number,y:number,w:number,h:number,color:string)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h);
  };
  fill(0,0,1024,768,cream);
  fill(0,0,1024,251,blue);
  masthead(c,52,47,927,cream,gold,ink);
  fill(52,205,360,5,"#ff7444");fill(603,205,372,5,"#ff7444");
  type(c,"C D M X",442,219,131,32,cream);
  for(let j=0;j<72;j++)for(const y of [17,233])fill(12+14*j,y,8,1,"#e1e6ff82");
  drawCover(c,...press.issue);
  function tile(area:readonly number[],base:string,draw:()=>void) {
    const [x,y,w,h]=area;
    c.save();c.translate(x,y);
    fill(-3,-3,w+6,h+6,base);
    c.beginPath();c.rect(0,0,w,h);c.clip();
    draw();c.restore();
  }
  tile(press.clay,cream,()=>{
    type(c,"Patio",7,67,178,83,red,true);
    disk(c,96,162,82,red);
    fill(61,92,70,64,blue);
    disk(c,96,167,62,blue);
    fill(45,219,102,10,blue);
    for(let j=0;j<13;j++)for(const y of [148,187])disk(c,46+j*8,y+9*Math.cos(j*.88),4,cream);
    fill(54,91,84,10,gold);
  });
  tile(press.metro,red,()=>{
    type(c,"LÍNEA",11,58,170,55,cream);
    type(c,"UNO",10,114,171,59,gold);
    for(let i=-2;i<4;i++) {
      c.save();c.translate(i*59,138);c.rotate(.48);
      fill(0,-17,28,208,ink);
      for(let j=0;j<4;j++)fill(6,1+j*37,16,21,cream);
      c.restore();
    }
  });
  tile(press.bird,aqua,()=>{
    disk(c,127,84,61,gold);
    c.fillStyle=ink;
    c.fill(new Path2D("M10 19L91 108L174 44L127 127L180 134L125 150L54 203L76 135Z"));
    type(c,"AIRE",9,241,174,54,blue);
  });
  tile(press.fair,blue,()=>{
    type(c,"FERIA",11,49,171,51,cream);
    type(c,"DE",11,94,67,51,cream);
    fill(92,71,89,7,gold);fill(112,85,67,7,gold);
    type(c,"FAN",7,157,177,77,gold);
    type(c,"ZINES",10,211,171,63,gold);
    type(c,"LAS ISLAS    /    CU",10,244,172,22,cream);
  });
  tile(press.desk,"#edb778",()=>{
    for(let j=0;j<94;j++)fill(214+219*Math.sin(j*4),j*2.36,100+61*Math.cos(j),1,"#923c1b2a");
    // Trim marks avoid the printable centre of the signing mat.
    fill(136,27,238,162,"#17695f");
    for(let j=0;j<22;j++)fill(140+11*j,31,1,154,"#c3efca72");
    for(let j=0;j<15;j++)fill(140,31+11*j,230,1,"#c3efca72");
    fill(151,42,208,132,"#206c61");
  });
  tile(press.picnic,cream,()=>{
    for(let j=0;j<11;j++) {
      fill(23*j,0,11,216,"#f34421a0");
      fill(0,22*j,242,11,"#f34421a0");
    }
    for(const i of [3,9,229,234])fill(i,0,3,216,red);
  });
  tile(press.sign,gold,()=>{
    type(c,"¡TRUEQUE!",9,69,212,61,ink);
    fill(22,79,184,5,red);
  });
  return page;
}
