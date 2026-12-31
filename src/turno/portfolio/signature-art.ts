import { asset } from "../../core/asset";
import type { Lang } from "../../core/types";
import { jobs } from "./copy";
import type { Signature } from "./signature";

type Pen = CanvasRenderingContext2D;
const blue="#174584", green="#0c4847", paper="#fff5d9", gold="#ffc23d", red="#bf4028";
const lines = {
  vera: [
    ["El primer atole va por mi cuenta.", "First round of atole’s on me."],
    ["La próxima llanta la cambio yo.", "Next time I’ll change the tire."],
  ],
  lola: [
    ["Que no se nos vaya Pétalo.", "Let’s hold on to Petal."],
    ["La próxima salimos tú y yo.", "Next time we’re in the picture too."],
  ],
  tere: [
    ["Me debes una clase de estacionamiento.", "You owe me a parking lesson."],
    ["Todavía me estoy riendo.", "I’m still laughing."],
  ],
};

export function inscription(s:Signature, lang:Lang) {
  return (lang==="es"?"Para Luz, ":"For Luz, ")+lines[s.id][s.pick][lang==="es"?0:1]+" — "+s.name;
}
function stroke(c:Pen,path:string,colour:string,w:number) {
  c.strokeStyle=colour; c.lineWidth=w; c.stroke(new Path2D(path));
}
function fill(c:Pen,path:string,colour:string) {
  c.fillStyle=colour; c.fill(new Path2D(path));
}
function disc(c:Pen,x:number,y:number,r:number,colour:string) {
  c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fillStyle=colour; c.fill();
}

// The lab kept an illustrated sleeve for negatives missing from an old album.
function sleeve(c:Pen, s:Signature, lang:Lang) {
  const shade=s.id==="lola"?"#b63155":s.id==="tere"?"#174960":"#08655b";
  c.fillStyle=shade; c.fillRect(18,18,594,365);
  c.save();
  c.translate(315,165);
  disc(c,0,0,119,gold);
  for (let i=0;i<18;i++) {
    c.rotate(Math.PI/9);
    stroke(c,"M0 130V142",paper,3);
  }
  if (s.id==="vera") {
    fill(c,"M-81 3H69L53 95H-63Z",paper);
    stroke(c,"M60 20C129-2 108 77 59 65",paper,16);
    stroke(c,"M-77 25H61 M-63 74H53",blue,8);
    if (s.pick) {
      fill(c,"M-79-48H-59Q-69-109-13-98Q46-105 53-48H77V-37H-79Z",green);
      fill(c,"M-8-16Q-38-39-53-9L-68-15Q-50 15-8-3Q23 15 52-13L36-10Q11-38-8-16Z",green);
    } else for (const x of [-39,0,39]) {
      c.save(); c.translate(x,0);
      stroke(c,"M-6-14C21-38-24-48 1-77",green,11); c.restore();
    }
  } else if (s.id==="lola") {
    c.save(); c.translate(s.pick?47:0,-28);
    stroke(c,"M0 48Q-33 76 3 112",green,5);
    for (let i=0;i<6;i++) { disc(c,0,-39,29,"#eb517a"); c.rotate(Math.PI/3); }
    disc(c,0,0,26,paper); disc(c,-9,-3,3,green); disc(c,9,-3,3,green);
    stroke(c,"M-7 6Q0 13 8 5",green,3); c.restore();
    if (s.pick) {
      fill(c,"M-123 26Q-120-58-60-35L-5 13L-23 21Q-9 82-54 90L-38 136H-139Z",green);
      stroke(c,"M-97 9Q-62-53-25 11",red,12);
      disc(c,-70,52,10,gold);
    }
  } else if (s.pick) {
    disc(c,0,1,88,paper); disc(c,49,-65,43,paper); disc(c,-65,55,17,red); disc(c,70,52,17,red);
    for (const x of [-39,39]) {
      disc(c,x,0,35,green); disc(c,x,0,27,paper);
      stroke(c,"M"+(x-14)+" 2q14 -17 28 0",green,6);
    }
    stroke(c,"M-6 0H6",green,9);
    fill(c,"M-33 42Q0 46 32 40Q9 104-33 42Z",red);
  } else {
    fill(c,"M-158 66V19Q-143 4-106 2L-75-48H51L87 0Q160-5 165 29V66Z",paper);
    fill(c,"M-159 32H164V63H-159Z","#dc476a");
    fill(c,"M-89-1L-65-37H-20V-1ZM-8-37H44L70-1H-8Z",green);
    fill(c,"M-41-67H17V-48H-41Z",red);
    for (const x of [-94,102]) {disc(c,x,65,34,green); disc(c,x,65,15,paper);}
  }
  c.restore();
  c.fillStyle=paper; c.textAlign="center"; c.font="italic 700 39px Georgia,serif";
  c.fillText(jobs[s.id].choices[s.pick][lang],315,359,530);
}

function paint(c:Pen,s:Signature,lang:Lang,img?:HTMLImageElement) {
  c.save();
  c.scale(c.canvas.width/630,c.canvas.height/560);
  c.lineCap="round"; c.lineJoin="round"; c.fillStyle=paper; c.fillRect(0,0,630,560);
  if (img?.naturalWidth && img.naturalHeight) {
    const k=Math.min(594/img.naturalWidth,365/img.naturalHeight);
    const w=k*img.naturalWidth,h=k*img.naturalHeight;
    c.fillStyle="#123b3c"; c.fillRect(18,18,594,365);
    c.drawImage(img,(630-w)/2,18+(365-h)/2,w,h);
    if (w<508) {
      for (const x of [30,588]) for(let y=33;y<367;y+=30) {
        c.fillStyle="#dccb9a"; c.fillRect(x,y,12,17);
      }
    }
  } else sleeve(c,s,lang);
  c.translate(24,395); c.rotate(-.021);
  c.textAlign="left"; c.fillStyle=blue; c.font="italic 700 38px Georgia,serif";
  c.fillText(lang==="es"?"Para":"For",2,39,85);
  // A big looped L on the white margin, written in one sweep of a fountain pen.
  c.save(); c.translate(lang==="es"?97:75,1);
  stroke(c,"M4 22C35 4 39-13 30-8C21-4 16 27 10 33S-4 38 5 34C20 26 37 47 60 40 M42 16Q33 51 57 18Q45 43 69 28L77 17L92 16L70 36Q96 28 89 41 M104 32L99 43",blue,4);
  c.restore();
  c.font="italic 600 30px Georgia,serif"; c.fillText(lines[s.id][s.pick][lang==="es"?0:1],3,83,568);
  c.save(); c.translate(68,125); c.rotate(.08);
  stroke(c,"M-61-17H61V17H-61Z",red,2.8);
  c.fillStyle=red; c.font="800 19px Archivo,sans-serif"; c.textAlign="center";
  c.fillText("FOTO ROMA",0,6,107);
  c.restore();
  c.fillStyle=red; c.font="700 19px monospace"; c.fillText("P/A",146,132);
  c.fillStyle=blue; c.textAlign="right"; c.font="italic 700 35px Georgia,serif";
  c.fillText(s.name,575,135,368);
  stroke(c,"M280 148Q438 129 574 142L520 147",blue,2.7);
  c.restore();
}

// The same print face is used in the book and on the upstairs wall.
// A late image decode cannot write into a released texture or an expired page.
export function makeProof(s:Signature, lang:Lang, width:number, ready?:()=>void) {
  const canvas=document.createElement("canvas");
  canvas.width=width; canvas.height=Math.round(width*8/9);
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",jobs[s.id].choices[s.pick][lang]+". "+inscription(s,lang));
  const c=canvas.getContext("2d",{alpha:false})!;
  paint(c,s,lang);
  if (s.image) {
    const image=new Image();
    image.src=asset(s.image);
    void image.decode().then(()=>{
      if (!canvas.width || !canvas.height || (!ready && !canvas.isConnected)) return;
      paint(c,s,lang,image); ready?.();
    }).catch(()=>{ /* Keep the illustrated sleeve and real inscription. */ });
  }
  return canvas;
}
