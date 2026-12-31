import { asset } from "../../core/asset";
import type { Lang } from "../../core/types";
import { bold, dot, type Pen, text, title } from "../visita/postcard-ink";
import { jacket, light, midnight, mint, reforma, sun } from "./edition-art";

type Negative=HTMLImageElement;
const aspect=(image:Negative)=>image.naturalWidth/image.naturalHeight;
const clamp=(a:number,min:number,max:number)=>Math.max(min,Math.min(max,a));

// No zoom or cover crop. The little reflection near the top of the finish
// and both edges of the old Roma negative matter as much as the centre.
function pocket(c:Pen,image:Negative,x:number,y:number,w:number,h:number) {
  const ratio=aspect(image);
  const width=Math.min(w-20,(h-20)*ratio),height=width/ratio;
  const px=x+(w-width)/2,py=y+(h-height)/2;
  c.fillStyle="#203b52"; c.fillRect(x,y,w,h);
  c.fillStyle="#0c2034";
  const across=w-width>78;
  const length=across?h:w;
  const n=Math.floor(length/35);
  if (across||h-height>78) for (let i=0;i<n;i++) {
    const at=(i+.5)*length/n;
    for(const side of [-1,1]) {
      if (across) c.fillRect(x+w/2+side*(w+width)/4-6,y+at-8,12,16);
      else c.fillRect(x+at-8,y+h/2+side*(h+height)/4-6,16,12);
    }
  }
  c.fillStyle="#fff9e8";c.fillRect(px-10,py-10,width+20,height+20);
  c.drawImage(image,px,py,width,height);
}

function tab(c:Pen,x:number,y:number,w:number,h:number,night:boolean,paired:boolean,side=false) {
  const number=night?"02":"01", place=night?"EL ÁNGEL":"ROMA NORTE";
  c.fillStyle=night?mint:sun;c.fillRect(x,y,w,h);
  c.save(); c.translate(x,y);
  if (side) {
    const size=Math.min(144,w*.54);
    text(c,number,w/2,143,w-34,title(size),midnight,"center");
    light(c,w/2,h*.55,Math.min(66,w*.24),night);
    text(c,place,w/2,h-51,w-34,bold(48),midnight,"center");
    c.fillStyle=midnight; c.fillRect(23,h-30,w-46,3);
    for (const edge of [0,w]) dot(c,edge,26,9,midnight);
  } else {
    const s=Math.min(h*.66,86);
    const offset=paired?s*1.44:22;
    if (paired) text(c,number,17,h/2+s*.35,offset-33,title(s),midnight);
    text(c,place,offset,h/2+s*.234,w-offset-115,bold(s*.70),midnight);
    light(c,w-57,h/2,Math.min(37,h*.30),night);
    for (const edge of [0,w]) dot(c,edge,0,9,midnight);
  }
  c.restore();
}

const x=48,y=248,w=1104,h=984,gap=24;

function compose(c:Pen,lang:Lang,finish:Negative,arrival?:Negative) {
  jacket(c,lang==="es");
  c.imageSmoothingQuality="high";
  const paired=!!arrival;
  function sleeve(image:Negative,left:number,top:number,width:number,height:number,night:boolean) {
    const label=clamp(height-(width-20)/aspect(image)-20,112,263);
    pocket(c,image,left,top,width,height-label);
    tab(c,left,top+height-label,width,label,night,paired);
  }
  // Two landscape prints run across the page with alternating filing tabs.
  // Give a pair of phone negatives the full height of the same jacket.
  const end=aspect(finish),start=arrival?aspect(arrival):0;
  if (arrival&&start>=1.12&&end>=1.12) {
    const height=(h-gap)/2;
    for (const [i,image] of [arrival,finish].entries()) {
      const top=y+i*(height+gap);
      const width=clamp((height-20)*aspect(image)+20,w/2,w-208);
      pocket(c,image,i?x:x+w-width,top,width,height);
      tab(c,i?x+width:x,top,w-width,height,!!i,true,true);
    }
  } else if (arrival&&start<1.12&&end<1.12) {
    const width=(w-gap)/2;
    sleeve(arrival,x,y,width,h,false);
    sleeve(finish,x+width+gap,y,width,h,true);
  } else if (arrival) {
    // A change of device, or simply turning the phone between shoots.
    const firstTall=start<end;
    const [tall,wide]=firstTall?[arrival,finish]:[finish,arrival];
    const column=clamp((h-132)*aspect(tall)+20,422,552),short=w-column-gap;
    const row=clamp((short-20)/aspect(wide)+132,365,705);
    const left=firstTall?x+column+gap:x;
    sleeve(tall,firstTall?x:x+short+gap,y,column,h,!firstTall);
    sleeve(wide,left,firstTall?y+h-row:y,short,row,firstTall);
    reforma(c,left,firstTall?y:y+row+gap,short,h-row-gap);
  } else if (end>=1.32) {
    const row=clamp((w-20)/end+132,505,783);
    sleeve(finish,x,y,w,row,true);
    reforma(c,x,y+row+gap,w,h-row-gap);
  } else {
    const column=clamp((h-132)*end+20,449,795);
    sleeve(finish,x,y,column,h,true);
    reforma(c,x+column+gap,y,w-column-gap,h);
  }
}

async function expose(jpeg?:string):Promise<Negative|undefined> {
  if (!jpeg||jpeg.length>900000||!jpeg.startsWith("data:image/jpeg;base64,/9j/")) return;
  const image=new Image();
  try {
    image.src=asset(jpeg);
    await image.decode();
    if (image.naturalWidth>0&&image.naturalHeight>0&&Math.max(image.naturalWidth,image.naturalHeight)<=960)
      return image;
  } catch { /* A damaged opening negative can still yield a solo edition. */ }
  image.removeAttribute("src");
}

/** A 4 × 5 inch print at 400 pixels per inch. Neither source JPEG is changed
 * or saved again. Make the print only on request and release it after export. */
export async function finishEdition(lang:Lang,finish:string,arrival?:string):Promise<string> {
  const end=await expose(finish);
  if (!end) throw new Error("Missing finish photo");
  const canvas=document.createElement("canvas");
  let first:Negative|undefined;
  try {
    first=await expose(arrival);
    canvas.width=1600;canvas.height=2000;
    const c=canvas.getContext("2d",{alpha:false});
    if (!c) throw new Error("Print canvas unavailable");
    c.scale(canvas.width/1200,canvas.height/1500);
    compose(c,lang,end,first);
    const blob=await new Promise<Blob>((resolve,reject)=>{
      canvas.toBlob(b=>{
        if (b?.type==="image/jpeg"&&b.size) resolve(b);
        else reject(new Error("Print encoding failed"));
      },"image/jpeg",.93);
    });
    canvas.width=canvas.height=0;
    return await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result));
      reader.onerror=()=>reject(reader.error);
      reader.onabort=()=>reject(new Error("Print read interrupted"));
      reader.readAsDataURL(blob);
    });
  } finally {
    canvas.width=canvas.height=0;
    first?.removeAttribute("src");
    end.removeAttribute("src");
  }
}
