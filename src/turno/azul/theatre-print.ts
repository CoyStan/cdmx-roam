import { asset } from "../../core/asset";
import { CanvasTexture, SRGBColorSpace } from "three";

export const crops = {
  sky:[4,4,1016,520], title:[4,532,780,110], credit:[4,654,554,102],
  photo:[4,769,422,248], wall:[436,769,256,248], cuff:[705,771,311,246],
  side:[799,532,213,218], eye:[579,651,108,108],
} as const;
const navy="#122742", ink="#122035", nectarine="#ff8b44", gold="#ffcf62", paper="#fff0c8", red="#b82f38";
type Brush=CanvasRenderingContext2D;

function star(c:Brush,x:number,y:number,r:number,col:string) {
  c.fillStyle=col; c.beginPath();
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4, d=i%2?.26*r:r;
    c.lineTo(x+Math.sin(a)*d*.81,y+Math.cos(a)*d);
  }
  c.closePath();c.fill();
}
function dot(c:Brush,x:number,y:number,r:number,col:string) {
  c.fillStyle=col; c.beginPath(); c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function rectangle(c:Brush,x:number,y:number,w:number,h:number,col:string) {
  c.fillStyle=col; c.fillRect(x,y,w,h);
}

// A hand-cut evening skyline. The lit windows, rooftop tanks and television
// mast stay on the back cloth. The room in front has its own working shutters.
function paintTown(c:Brush,w:number,h:number) {
  const sky=c.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,"#171e48");sky.addColorStop(.47,"#365895");
  sky.addColorStop(.79,"#b07081");sky.addColorStop(1,nectarine);
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  let seed=394;
  function rand(){seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296;}
  for(let i=0;i<108;i++) {
    const x=rand()*w,y=rand()*346;
    if(i%9)dot(c,x,y,.72+rand()*1.25,"#ffefb9c6");
    else star(c,x,y,4+rand()*5,paper);
  }
  const moon=c.createRadialGradient(468,101,24,468,101,108);
  moon.addColorStop(0,"#ffb86390"); moon.addColorStop(1,"#ffb86300");
  c.fillStyle=moon;c.fillRect(354,0,217,214);
  dot(c,468,101,39,gold);dot(c,482,89,34,"#2d406d");
  star(c,505,112,9,paper);
  for (let i=0;i<3;i++) {
    const y=329+i*47;
    c.fillStyle=["#805c80","#564c74","#203459"][i];c.beginPath();
    c.moveTo(0,h);
    for(let j=0;j<=52;j++){
      const x=j*20;
      c.lineTo(x,y-53*Math.sin(x/109+i*3)-16*rand()-Math.max(0,62-Math.abs(x-810)*.9));
    }
    c.lineTo(w,h);c.fill();
  }
  // The stepped tower and copper-lit spire, seen from the apartment.
  rectangle(c,498,274,45,168,"#293968");
  for(let j=0;j<23;j++)rectangle(c,501,278+j*5.4,j%4?38:24,2,"#c58264");
  for(let j=0;j<4;j++)rectangle(c,498+4*j,274-j*9,45-8*j,10,"#283865");
  rectangle(c,518,194,4,55,navy); dot(c,520,194,3,"#ff9471");
  for(const [j,col] of ["#293559","#192846",ink].entries()) {
    for(let x=-9;x<w;){
      const width=35+rand()*47,y=355+51*j+rand()*65;
      rectangle(c,x,y,width,h-y,col);
      rectangle(c,x-2,y,width+4,4,"#5d4460");
      if(rand()>.52){
        rectangle(c,x+8,y-16,19,16,col);
        rectangle(c,x+10,y-19,15,4,col);
        rectangle(c,x+7,y-3,21,3,"#0f2841");
      }
      for(let u=0;u<4;u++)for(let v=0;v<3;v++)
        if(rand()>.45)rectangle(c,x+6+u*(width-6)/4,y+11+v*17,5+rand()*3,8,rand()>.5?"#c88054":"#e4a557");
      x+=width;
    }
  }
  for(let i=0;i<2800;i++)rectangle(c,rand()*w,rand()*h,1.3,2.3,i%2?"#fff4d018":"#120d1820");
}

function sign(c:Brush,w:number,h:number,credit=false) {
  rectangle(c,0,0,w,h,credit?paper:navy);
  for(const side of [-1,1]) {
    const x=w/2+side*(w/2-62);
    star(c,x,h/2,30,credit?red:gold);
    star(c,x+side*32,h/2,10,credit?navy:paper);
    for(const d of [-1,1])rectangle(c,17,h/2+d*(h/2-9),w-34,2.7,credit?red:gold);
  }
  c.textAlign="center"; c.textBaseline="middle";
  c.font=credit?"bold 61px Georgia, serif":"900 84px Georgia, serif";
  const title=credit?"FOTO ROMA":"CARPA BEBA";
  if(!credit){c.fillStyle=red;c.fillText(title,w*.5+3,h*.53+4,w-186);}
  c.fillStyle=credit?navy:paper;c.fillText(title,w*.5,h*.53,w-186);
}

// One shared print atlas. A paper emblem is always available, even if the
// exposure was only saved as a story choice or a JPEG can't be decoded.
export function theatrePrints(low:boolean,wall?:string,photo?:string,wink=false) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=low?768:1024;
  const c=canvas.getContext("2d",{alpha:false})!;
  c.scale(canvas.width/1024,canvas.height/1024);
  function panel(id:keyof typeof crops,paint:(c:Brush,w:number,h:number)=>void) {
    const [x,y,w,h]=crops[id];
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
    paint(c,w,h);c.restore();
  }
  panel("sky",paintTown);
  panel("title",sign);
  panel("credit",(c,w,h)=>sign(c,w,h,true));
  panel("eye",(c,w,h)=>{
    // Match the two plates from Chelo's press. Just the orange ring moves,
    // by the same fraction of the lens as the registration on the card.
    rectangle(c,0,0,w,h,"#076b70");
    dot(c,54,54,51,gold); dot(c,54,54,48,paper);
    c.translate(54,58);
    c.scale(.322,.322);
    const cobalt="#114185";
    rectangle(c,-121,-88,242,177,cobalt);
    rectangle(c,-41,-120,82,34,cobalt);
    rectangle(c,-94,-108,28,13,cobalt);
    rectangle(c,71,-72,33,16,paper);
    dot(c,0,0,84,paper);
    dot(c,0,0,77,cobalt); dot(c,0,0,61,paper);
    dot(c,wink?18:0,0,51,"#df4f1e");dot(c,wink?18:0,0,31,paper);
    star(c,0,0,26,cobalt);
  });
  panel("cuff",(c,w,h)=>{
    rectangle(c,0,0,w,h,navy);
    for(let j=0;j<9;j++)for(let i=0;i<9;i++) {
      const x=19+i*34+(j%2)*17,y=j*31;
      star(c,x,y,7,j%2?gold:"#4ba6c2");
    }
    dot(c,w/2,h/2,79,gold);dot(c,w/2,h/2,73,navy);
    dot(c,w/2,h/2,57,gold);dot(c,w/2+17,h/2-12,53,navy);
    star(c,w*.57,h*.5,27,paper);
  });
  panel("side",(c,w,h)=>{
    rectangle(c,0,0,w,h,"#076b70");
    for(let i=0;i<15;i++){
      c.save();c.translate(w/2,h/2);c.rotate(i*2*Math.PI/15);
      rectangle(c,-5,38,10,54,gold);
      c.restore();
    }
    dot(c,w/2,h/2,47,red);star(c,w/2,h/2,36,paper);
  });
  function plate(id:"wall"|"photo",image?:HTMLImageElement) {
    panel(id,(c,w,h)=>{
      rectangle(c,0,0,w,h,paper);
      const m=12;
      if(image) {
        const a=Math.min((w-2*m)/image.naturalWidth,(h-2*m)/image.naturalHeight);
        const iw=image.naturalWidth*a,ih=image.naturalHeight*a;
        c.drawImage(image,(w-iw)/2,(h-ih)/2,iw,ih);
      } else {
        rectangle(c,m,m,w-2*m,h-2*m,"#245898");
        rectangle(c,w/2-77,h/2-42,154,97,paper);
        rectangle(c,w/2-34,h/2-59,68,19,paper);
        dot(c,w/2,h/2+4,42,navy);dot(c,w/2,h/2+4,29,gold);
        dot(c,w/2,h/2+4,20,navy);star(c,w/2-5,h/2-1,10,paper);
        star(c,w*.83,h*.21,20,gold);
      }
    });
  }
  plate("wall");plate("photo");
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  let dead=false;
  async function load(id:"wall"|"photo",src?:string) {
    if(!src?.startsWith("data:image/"))return;
    const image=new Image();
    image.src=asset(src);
    await image.decode();
    if(!dead && image.naturalWidth && image.naturalHeight) {
      plate(id,image);map.needsUpdate=true;
    }
  }
  void Promise.allSettled([load("wall",wall),load("photo",photo)]);
  return {map,dispose(){dead=true;map.dispose();canvas.width=canvas.height=0;}};
}
