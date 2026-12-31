import type { Lang } from "../../core/types";
import { finale, postcards } from "../../v2/missions/album";
import { stories, type Story } from "../../v2/missions/stories";
import { postcard } from "./edition-cards";
import { type Paper, type Subject, camera, cream, drawing, gold, ink, jade, photographer, red } from "./edition-ink";

export interface DoubleMeta extends Subject {
  lang: Lang;
  second: boolean;
  seconds: number;
  guided: boolean;
}

type Id = Story["id"];
// Nico promised his grandparents the centre page, regardless of play order.
const order: Id[] = ["reforma","centro","taxi","roma","night"];
const stock="#f8eed4", green="#0a3b37";
const sans=(size:number,weight=800)=>weight+" "+size+'px Archivo, Arial, sans-serif';
const pen=(size:number)=>"italic "+size+'px Georgia, "Times New Roman", serif';
const display=(size:number)=>"italic 900 "+size+'px Turno, Archivo, sans-serif';

function page(w:number,h:number) {
  const canvas=document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  const c=canvas.getContext("2d",{alpha:false});
  if (!c) throw new Error("Panorama canvas unavailable");
  return c;
}

function type(c:Paper,value:string,x:number,y:number,width:number,font:string,color=ink,align:CanvasTextAlign="left") {
  c.fillStyle=color; c.font=font; c.textAlign=align; c.fillText(value,x,y,width);
}

function photograph(c:Paper,panorama:HTMLCanvasElement,meta:DoubleMeta,x:number,y:number,w:number,h:number,alreadyDrawn=false) {
  c.drawImage(panorama,x,y,w,h);
  if (meta.second || alreadyDrawn) return;
  // The sweep spans 19.2 × 5.76 metres. The optical axis is 2.02 m
  // above the paving, the chalk cross 7 m to camera right.
  c.save(); c.translate(x+w*(.5+7/19.2),y+h*(.5+2.02/5.76));
  const scale=h/(5.76*125)*(meta.ponytail?.94:1);
  c.scale(scale,scale);
  photographer(c,meta,true);
  c.restore();
}

/** The in-world print owns its own pixels, even after a successful dash.
 * The three exposures remain unmarked for later export and reprints. */
export function annotated(panorama:HTMLCanvasElement,meta:DoubleMeta):HTMLCanvasElement {
  const c=page(panorama.width,panorama.height);
  photograph(c,panorama,meta,0,0,panorama.width,panorama.height);
  return c.canvas;
}

function sign(c:Paper,x:number,y:number,tere:boolean) {
  c.save(); c.translate(x,y); c.rotate(-.051);
  const {line,oval}=drawing(c);
  if (tere) {
    line("M-4 -20Q8 -37 64 -25M33 -23Q8 18 23 9M33 0C64 -14 54 -24 42 -9Q26 14 61 1L70 -14L65 4Q73 -13 83 -11M84 2C119 -11 96 -23 88 -7Q74 17 124 -4",4.6,red);
    line("M30 15Q78 7 125 11",2.5,red);
  } else {
    line("M-9 7C11 5 39 -56 15 -52Q0 -48 37 -4L68 -56Q49 21 79 -2Q73 14 107 -10M116 -24C113 -47 75 0 100 3Q110 6 131 -10C158 -39 121 -40 127 -9C135 15 165 -32 145 -32Q150 -9 189 -24",7,gold);
    oval(85,-29,5,5,gold);
    line("M15 18Q118 5 198 10",4,gold);
  }
  c.restore();
}

function margins(c:Paper,es:boolean) {
  const {shape,line,oval,star}=drawing(c);
  for(const side of [-1,1]) {
    const left=side<0;
    c.save(); c.translate(1500+side*1422,501); c.rotate(side*Math.PI*.5);
    const label=left ? es?"POR EL DESAYUNO":"FOR BREAKFAST" : es?"POR LAS FOTOS":"FOR THE PHOTOS";
    const dye=left ? red : jade;
    type(c,label,0,15,420,sans(38,880),dye,"center");
    line("M-388 0H-351M351 0H388",4,dye);
    for(const x of [-238,238]) star(x,0,13,dye);
    for(const x of [-300,300]) {
      if (left) {
        oval(x,2,19,19,gold);
        shape("M"+(x-25)+" 1h50q-4 25 -25 25q-21 0 -25 -25Z",red,0);
        line("M"+(x-18)+" 10h36",3,cream);
        for(let i=-2;i<=2;i++){
          const a=i*.58;
          line("M"+(x+24*Math.sin(a))+" "+(-24*Math.cos(a))+"l"+8*Math.sin(a)+" "+(-8*Math.cos(a)),4,red);
        }
      } else camera(c,x,0,1,-.09);
    }
    c.restore();
  }
}

function front(c:Paper,panorama:HTMLCanvasElement,meta:DoubleMeta,alreadyDrawn:boolean) {
  const es=meta.lang==="es", title=es?"Doble turno":"Double shift";
  const {line,star,oval}=drawing(c);
  type(c,title,158,87,600,display(104),gold);
  type(c,title,152,81,600,display(104),red);
  type(c,"Monumento a la Revolución",1500,73,1100,sans(54,850),green,"center");
  type(c,"FOTO ROMA    /    CDMX",2840,66,556,sans(37),green,"right");
  for(const side of [-1,1]) {
    const x=1500+side*548;
    star(x,54,23,red); oval(x,54,5,5,gold);
    line("M"+(x+side*49)+" 54h"+(side*105),3,red);
  }
  margins(c,es);
  c.fillStyle="#654b2940"; c.fillRect(144,98,2717,829);
  c.fillStyle="#fffcf4"; c.fillRect(142,93,2716,830);
  // Never put the folds, labels or a texture across someone's face.
  photograph(c,panorama,meta,160,106,2680,804,alreadyDrawn);
  const note=meta.second
    ? es?"Te guardé dos lugares. ¡Y saliste en los dos!":"I saved you two spots. You made it into both!"
    : es?"Te guardé dos lugares. Al segundo llegamos con mi lápiz.":"I saved you two spots. My pencil got you to the second one.";
  c.font=pen(39);
  const width=Math.min(1500,c.measureText(note).width);
  type(c,note,161,963,1500,c.font,ink);
  sign(c,193+width,959,true);
  let record=es?"3 TOMAS     /     14 m":"3 EXPOSURES     /     14 m";
  if (meta.second && !meta.guided && Number.isFinite(meta.seconds) && meta.seconds>0)
    record+="     /     "+meta.seconds.toFixed(2)+" s";
  type(c,record,2839,963,824,sans(34,740),green,"right");
}

/** Lay Nico's notes on the same ruling even if the OS supplies a wider serif. */
function message(c:Paper,body:string) {
  const lines:string[]=[];
  let row="";
  c.font=pen(37);
  for(const word of body.split(" ")) {
    const trial=row?row+" "+word:word;
    if (row && c.measureText(trial).width>518) {
      lines.push(row); row=word;
    } else row=trial;
  }
  lines.push(row);
  const step=Math.min(47,198/lines.length);
  for(let i=0;i<Math.max(3,lines.length);i++) {
    const y=648+step*i;
    c.fillStyle="#4a747841"; c.fillRect(36,y+10,528,2);
    if(i<lines.length) type(c,lines[i],39,y,522,pen(Math.min(37,step*.86)),ink);
  }
}

function reverse(c:Paper,lang:Lang,look:Subject) {
  const {line,star}=drawing(c);
  c.fillStyle=green; c.fillRect(0,980,3000,6);
  for(const [i,id] of order.entries()) {
    const story=stories.find(s=>s.id===id)!;
    const color=[jade,"#274c9e",red,"#a63b20",ink][i];
    c.save(); c.translate(i*600,980);
    type(c,"0"+(i+1),36,64,80,display(53),color);
    line("M123 32L111 63",4,color);
    type(c,story.area.toUpperCase(),142,62,426,sans(36,830),color);
    postcard(c,id,look,35,87);
    type(c,story.title[lang],34,598,532,sans(49,880),color);
    message(c,postcards[id][lang]);
    c.restore();
  }
  c.fillStyle=green; c.fillRect(0,1829,3000,131);
  for(const x of [71,2929]) star(x,1896,27,gold);
  type(c,lang==="es"?"PARA MI ABUELA":"FOR GRANDMA",149,1908,470,sans(42,880),gold);
  type(c,finale[lang],709,1908,1848,pen(44),cream);
  sign(c,2651,1910,false);
}

function fold(c:Paper) {
  // A concertina has alternating mountain and valley folds. Match the
  // notches on the photo side to the centre lines between the postcards.
  for(let i=1;i<5;i++){
    const x=i*600,dir=i%2?1:-1;
    const edge=c.createLinearGradient(x-31*dir,0,x+31*dir,0);
    edge.addColorStop(0,"#4c260000");
    edge.addColorStop(.475,"#4c260017");
    edge.addColorStop(.49,"#4c260056");
    edge.addColorStop(.52,"#fffce090");
    edge.addColorStop(1,"#fffce000");
    c.fillStyle=edge; c.fillRect(x-31,980,62,980);
    c.fillStyle="#4f372b9a";
    c.fillRect(x-1.5,0,3,14); c.fillRect(x-1.5,970,3,10);
  }
  // Deterministic fibres. One pass on the paper only, no second texture.
  let seed=84;
  function grain() {seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296;}
  for(const tone of ["#4f260818","#fffff523"]) {
    c.fillStyle=tone;
    for(let i=0;i<7800;i++) {
      const x=grain()*3000,y=grain()*1960;
      if (x>150 && x<2840 && y>93 && y<913) continue;
      c.fillRect(x,y,1+grain()*5,.75+grain()*2);
    }
  }
}

/** Two 10 × 3.27 inch faces at 300 ppi. Reprints use the already annotated
 * album JPEG, but preserve the pencil ending's inscription and timing. */
export function doubleEdition(panorama:HTMLCanvasElement,meta:DoubleMeta,alreadyDrawn=false):string {
  const c=page(3000,1960);
  try {
    c.imageSmoothingQuality="high";
    c.fillStyle=stock; c.fillRect(0,0,3000,1960);
    front(c,panorama,meta,alreadyDrawn);
    reverse(c,meta.lang,meta);
    fold(c);
    const jpeg=c.canvas.toDataURL("image/jpeg",.93);
    if (!jpeg.startsWith("data:image/jpeg;base64,")) throw new Error("Panorama encoding failed");
    return jpeg;
  } finally {
    c.canvas.width=c.canvas.height=0;
  }
}
