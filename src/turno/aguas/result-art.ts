import type { Rect } from "./books-art";
import { drawCorner, pen } from "./rainbow";

type Brush=CanvasRenderingContext2D;
const ink="#231d3b",gold="#ffce28",red="#de482c",blue="#124faf",cream="#fff1c7",pink="#e73374",jade="#008678";
const colors=[pink,blue,jade,red,ink,gold];
export const print:Record<"corner"|"sign"|"placard"|"shelf"|"patch"|"trade",Rect>={
  corner:[3,3,250,250],sign:[4,270,504,72],placard:[262,4,246,70],
  shelf:[3,456,506,54],patch:[263,81,224,116],trade:[263,202,180,57],
};
export const comic=(i:number):Rect=>[6+84*i,348,80,102];

// The masked cat on the market paperbacks has five friends. On Córdoba
// the pages are new drawings in pencil on exercise paper from the stall.
function issue(c:Brush,i:number,notebook:boolean) {
  const {type,shape,oval,line}=pen(c,notebook);
  const [x,y,w,h]=comic(i);
  c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
  const spot=colors[i],back=notebook?cream:spot;
  c.fillStyle=back;c.fillRect(0,0,w,h);
  if(notebook) {
    c.fillStyle="#abc3d8";for(let row=0;row<11;row++)c.fillRect(0,9*row,80,.7);
    c.fillStyle="#db7e7e";c.fillRect(12,0,1,102);
  }
  c.strokeStyle=notebook?line:cream;c.lineWidth=1.4;c.strokeRect(5,5,70,92);
  c.save();c.translate(40,60);c.rotate(i%2?.087:-.075);
  if(!notebook)shape("M-21 -29L-13 -20 0 -29 8 -18 22 -29 22 -13 36 -12 25 0 36 12 21 12 26 29 7 20 -3 33 -10 21 -27 30 -21 13 -36 8 -24 -2 -35 -15 -19 -16Z",i===5?cream:gold,2);
  if(i===1||i===4) {
    // Ajolote or a dark newt, with a curl of tail behind the mask.
    const body=i===1?"#f89796":"#2c487a",gills=i===1?pink:jade;
    shape("M-8 4Q-7 27 18 13Q30 28 2 26Q-16 21 -13 0Z",body,2);
    for(const s of [-1,1])for(const dy of [-12,0,12])
      shape("M"+15*s+" -3l"+12*s+" "+dy,undefined,4,gills);
    oval(0,-3,19,15,body,2);
    shape("M-19 -10H19V-1H-19Z",line,0);
    for(const x of [-10,10])oval(x,-5,2.9,3.6,cream);
    shape("M-4 4Q0 7 5 3",undefined,2,i===1?line:cream);
  } else if(i===2||i===5) {
    // A winged torta and a concha escaping the breakfast counter.
    for(const s of [-1,1]) {
      c.save();c.scale(s,1);
      shape("M8 -8Q20 -7 30 -26Q35 -19 27 -9L34 -13Q31 1 13 3Z",cream,2);
      c.restore();
    }
    if(i===2) {
      oval(0,4,19,9,"#e17b29",2);
      shape("M-21 3L-19 -5 18 -3 21 4Z",jade,2);
      shape("M-20 -4Q-17 -25 17 -13L21 -4Z",gold,2);
    } else {
      oval(0,-1,17,15,pink,2);
      shape("M-14 -5Q1 -20 15 -5M-12 2Q0 -9 12 2M-10 9Q0 2 10 9",undefined,3,cream);
    }
    shape("M-17 15L-27 23M14 15L6 24",undefined,2);
  } else {
    const mask=i===0?pink:jade;
    shape("M-20 -21L-7 -13H7L20 -22 18 5Q0 29 -18 5Z",line,2);
    shape("M-20 -9H20V2H-20Z",mask,0);
    for(const a of [-9,9])oval(a,-4,3,4,cream);
    oval(0,4,3,2.2,gold);
    shape("M-28 0L-12 4 -26 8M28 0L12 4 26 8",undefined,2);
    if(i===3)shape("M-6 8L-12 18 0 13 12 18 6 8Z",cream,1);
  }
  c.restore();
  const label=["¡ZAS!","AJOLOTE","TITO","BIGOTES","TINA","¡PUM!"][i];
  type(label,9,28,61,23,notebook?line:cream,notebook?0:3);
  c.restore();
}

export function resultPrints(notebook:boolean,small:boolean) {
  const canvas=document.createElement("canvas"),ratio=small?1.5:2;
  canvas.width=canvas.height=ratio*512;
  const c=canvas.getContext("2d",{alpha:false})!,{type,oval,shape}=pen(c,false);
  c.scale(ratio,ratio);c.lineCap=c.lineJoin="round";
  c.fillStyle="#ffffff";c.fillRect(0,0,512,512);
  drawCorner(c,...print.corner,notebook);
  for(let i=0;i<6;i++)issue(c,i,notebook);
  const accent=notebook?blue:red;
  c.save();c.translate(4,270);
  c.fillStyle=accent;c.fillRect(0,0,504,72);
  c.strokeStyle=gold;c.lineWidth=2.3;c.strokeRect(6,6,492,60);
  for(const x of [32,472]) {
    c.save();c.translate(x,36);
    shape("M0 -17L5 -6 17 -5 8 3 11 15 0 10 -11 15 -8 3 -17 -5 -5 -6Z",gold,2);
    oval(0,0,3,3,cream);c.restore();
  }
  const word=notebook?"LIBROS DE MEMO":"DOMINGO DE HISTORIETAS";
  c.transform(1,0,-.088,1,4,0);
  type(word,62,57,380,53,ink,3);type(word,60,54,380,53,cream);c.restore();
  c.fillStyle=gold;c.fillRect(...print.placard);
  c.strokeStyle=ink;c.strokeRect(268,10,234,58);
  type(notebook?"AQUÍ SE DIBUJA":"PASA LA HOJA",276,51,214,37,ink);

  // Contrasting stitches on a denim scrap over Memo's old lona.
  c.save();c.translate(263,81);c.fillStyle=red;c.fillRect(0,0,224,116);
  c.fillStyle=cream;for(let i=0;i<4;i++)c.fillRect(8+54*i,0,23,116);
  shape("M73 11L176 20 166 104 64 92Z",ink,0);
  c.setLineDash([6,4]);shape("M81 19L167 27 159 96 72 86Z",undefined,2.5,cream);c.setLineDash([]);
  for(let i=0;i<6;i++) {
    const x=87+12*i;
    shape("M"+x+" 38l-4 29m-5 -14l19 -6",undefined,2.3,gold);
  }
  c.restore();
  c.fillStyle=jade;c.fillRect(...print.trade);
  c.strokeStyle=cream;c.lineWidth=1.5;c.strokeRect(268,207,170,47);
  type("TRUEQUE",276,244,154,37,cream);
  c.fillStyle=ink;c.fillRect(...print.shelf);
  for(let x=6,j=0;x<500;j++) {
    const h=32+j*11%19,w=8+j*3%7;
    c.fillStyle=colors[j*5%6];c.fillRect(x,509-h,w-1,h);
    c.fillStyle=cream;c.fillRect(x+1,512-h,w-3,1);c.fillRect(x+1,517-h,w-3,2);
    c.fillRect(x+3,521-h,w-6,h*.32);c.fillRect(x+2,502,w-5,3);x+=w;
  }
  return canvas;
}
