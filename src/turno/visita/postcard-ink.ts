import type { Lang } from "../../core/types";
import type { PrintId } from "./save";

export type Pen=CanvasRenderingContext2D;
export const navy="#16334b", ivory="#fff7df", marigold="#ffbb32";
export const dyes={
  vera:{ink:"#ae4329",wash:"#ffcf94"},
  lola:{ink:"#a52d62",wash:"#ffc7c1"},
  tere:{ink:"#354e99",wash:"#cadaef"},
};
export function fill(c:Pen,color:string,d:string) {
  c.fillStyle=color; c.fill(new Path2D(d));
}
function draw(c:Pen,color:string,w:number,d:string) {
  c.strokeStyle=color; c.lineWidth=w; c.stroke(new Path2D(d));
}
export function dot(c:Pen,x:number,y:number,r:number,color:string) {
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
export function text(c:Pen,message:string,x:number,y:number,max:number,font:string,color:string,align:CanvasTextAlign="left") {
  c.fillStyle=color; c.textAlign=align; c.font=font; c.fillText(message,x,y,max);
}
export const bold=(size:number)=>'700 '+size+'px "Barlow Condensed",sans-serif';
export const title=(size:number)=>'italic 900 '+size+'px Turno,"Barlow Condensed",sans-serif';

export function star(c:Pen,x:number,y:number,r:number,ink:string) {
  c.save();
  c.translate(x,y); c.scale(r/56,r/56);
  fill(c,ink,"M0 -56L10 -17L41 -34L24 -5L56 0L22 9L40 32L9 18L0 56L-10 18L-40 32L-23 7L-56 0L-22 -10L-40 -36L-9 -18Z");
  c.restore();
}

// A tiny period travel poster on the ticket. The same Sierra, star,
// varnished red stripe and four folding panes as the coach on Lafragua.
function coach(c:Pen) {
  const red="#ea4925",pool="#5dd0bb", mountain="#086c70";
  c.fillStyle="#83d9cf"; c.fillRect(0,0,444,187);
  dot(c,302,78,76,marigold);
  star(c,307,39,23,ivory);
  fill(c,mountain,"M0 50L57 59L121 31L197 68L301 87L375 69L444 86V173H0Z");
  fill(c,ivory,"M81 48L121 31L163 51L128 44L121 50L113 43Z");
  fill(c,navy,"M0 85L40 65L167 83L307 74L444 102V187H0Z");
  fill(c,pool,"M0 159L444 129V152L0 173Z");
  fill(c,red,"M0 170L444 150V158L0 174Z");
  fill(c,navy,"M42 153V88Q44 74 65 71L363 56Q384 57 391 69L408 113V150Z");
  fill(c,ivory,"M40 144V83Q40 71 60 70L362 53Q383 53 391 68L405 112V144Z");
  fill(c,navy,"M46 83L382 65L394 101L46 115Z");
  for(let j=0;j<9;j++) {
    c.save(); c.translate(52+j*30,87-j*1.48);
    fill(c,j%3===1?pool:mountain,"M0 0L26 -1V22L0 23Z");
    fill(c,ivory,"M2 0L9 0L5 12L8 22L3 22Z");
    c.restore();
  }
  fill(c,navy,"M324 76L361 75V143H324Z");
  for(let j=0;j<4;j++) {
    c.fillStyle=pool;
    c.fillRect(326+j*9,82,6,26);
    c.fillRect(326+j*9,111,6,22);
  }
  fill(c,pool,"M363 72L381 70L390 98L363 99Z");
  fill(c,red,"M39 118Q97 91 168 125Q242 153 324 120V128Q223 163 122 124Q86 110 39 134Z");
  fill(c,mountain,"M39 138Q72 113 138 134L218 146H39Z");
  fill(c,red,"M361 119L404 123V135L361 127Z");
  star(c,194,120,12,red);
  for(const x of [98,283]) {
    dot(c,x,144,23,navy); dot(c,x,144,13,ivory); dot(c,x,144,7,mountain);
  }
  c.fillStyle=ivory; c.fillRect(385,124,15,5);
  c.fillStyle=marigold; c.fillRect(52,127,5,4);
}

export function ticket(c:Pen,x:number,y:number,width:number) {
  c.save(); c.translate(x,y); c.rotate(.022);
  c.scale(width/758,width/758); c.translate(-379,-170);
  const card="M0 0H514A15 15 0 0 0 544 0H758V340H544A15 15 0 0 0 514 340H0Z";
  c.shadowColor="#533e3463"; c.shadowBlur=17; c.shadowOffsetY=12;
  fill(c,ivory,card);
  c.shadowColor="transparent";
  draw(c,"#b78150",2,card);
  fill(c,navy,"M20 18H505V318H20Z");
  text(c,"Camiones Lucero",42,72,354,title(52),ivory);
  star(c,453,49,29,marigold);
  c.save(); c.translate(40,87); coach(c); c.restore();
  text(c,"CIUDAD DE MÉXICO",42,306,278,bold(30),ivory);
  text(c,"07   /   CDMX",480,306,144,bold(26),marigold,"right");
  c.fillStyle="#946647";
  for(let j=23;j<315;j+=14) c.fillRect(528,j,3,8);
  c.fillStyle="#e74929"; c.fillRect(556,18,182,51);
  text(c,"REFORMA",647,56,145,title(38),ivory,"center");
  text(c,"CDMX",647,129,181,title(55),navy,"center");
  text(c,"LUCERO",648,169,157,bold(31),navy,"center");
  // Punched and cancelled rather than barcoded with any account data.
  dot(c,650,223,31,"#ba845e"); dot(c,651,227,29,"#efd6a8");
  draw(c,"#e74929",9,"M576 254L716 195");
  text(c,"N.º  0 0 7",647,307,150,'bold 29px monospace',navy,"center");
  c.restore();
}

// A different ink block for each item the player actually took home.
function giftMark(c:Pen,id:PrintId,gift:0|1,ink:string,paper:string) {
  if (id==="vera" && gift===0) {
    fill(c,ink,"M-45 -53H43V57H-45Z");
    fill(c,paper,"M-39 -47H37V51H-39Z");
    fill(c,ink,"M-30 -35H29V-23H-30Z");
    for(let i=0;i<4;i++) {
      dot(c,-26,-9+i*14,3,ink); c.fillStyle=ink; c.fillRect(-17,-11+i*14,38+i%2*9,4);
    }
    star(c,32,37,18,ink);
  } else if (id==="vera") {
    draw(c,ink,11,"M21 -22Q70 -35 58 -3Q50 17 19 20");
    fill(c,ink,"M-58 -29Q-48 -18 -53 -4Q-62 20 -39 52H14Q37 23 28 -4Q21 -21 33 -29Z");
    draw(c,ink,6,"M-27 -43Q-37 -52 -27 -64M-7 -43Q-16 -52 -7 -64");
    for(let i=0;i<6;i++) dot(c,-12+13*Math.cos(i*Math.PI/3),9+13*Math.sin(i*Math.PI/3),6,paper);
    dot(c,-12,9,5,paper);
  } else if (id==="lola" && gift===0) {
    fill(c,ink,"M0 -14C-71 -97 -96 23 -13 8L-47 45L-25 40L-17 60L0 18L16 59L25 43L44 45L14 7C96 23 71 -97 0 -14Z");
    fill(c,paper,"M-12 -7Q-61 -44 -47 -5Q-40 4 -12 -7M12 -7Q61 -44 47 -5Q40 4 12 -7");
    dot(c,0,-4,13,paper); dot(c,0,-4,8,ink);
  } else if (id==="lola") {
    draw(c,ink,7,"M0 -34Q23 -62 0 -65Q-23 -62 0 -34");
    for(const s of [-1,1]) {
      c.save(); c.scale(s,1);
      draw(c,ink,9,"M36 7L59 -17M40 7L65 3M41 10L61 23");
      c.restore();
    }
    fill(c,ink,"M-45 5C-42 -39 42 -39 45 5C43 45 -42 45 -45 5Z");
    dot(c,0,42,16,ink); dot(c,-21,3,5,paper); dot(c,21,3,5,paper);
    draw(c,paper,4,"M-8 12Q0 21 8 12");
  } else if (gift===0) {
    fill(c,ink,"M-55 -40H55V43H-55Z");
    fill(c,paper,"M-49 -34H49V37H-49Z");
    for(const x of [-18,18]) {
      dot(c,x,-9,11,ink);
      c.fillStyle=ink;c.fillRect(x-14,4,28,24);
    }
    for(let i=0;i<4;i++) {
      c.fillStyle=ink;c.fillRect(-43+i*3,-16+i*12,37,3); c.fillRect(6-i*3,-7+i*10,34,3);
    }
  } else {
    fill(c,ink,"M-63 -37H63V-11A11 11 0 0 0 63 11V37H-63V11A11 11 0 0 0 -63 -11Z");
    text(c,"FILA 7",0,10,90,bold(37),paper,"center");
  }
}

export function stamp(c:Pen,x:number,y:number,r:number,id:PrintId,gift:0|1) {
  c.save(); c.translate(x,y); c.rotate(-.145); c.scale(r/112,r/112);
  const {ink,wash}=dyes[id];
  for (let i=0;i<30;i++) {
    const a=i*2*Math.PI/30;
    dot(c,101*Math.sin(a),101*Math.cos(a),12,ink);
  }
  dot(c,0,0,103,ink); dot(c,0,0,97,wash); dot(c,0,0,90,ink);dot(c,0,0,84,ivory);
  for(let i=0;i<32;i++) {
    const a=i*Math.PI/16;
    dot(c,75*Math.sin(a),75*Math.cos(a),i%4===0?3:1.5,ink);
  }
  giftMark(c,id,gift,ink,ivory);
  c.restore();
}

// One continuous blue fountain-pen signature. No handwriting font is needed.
export function sign(c:Pen,x:number,y:number,w:number,lang:Lang) {
  c.save(); c.translate(x,y); c.rotate(-.065); c.scale(w/291,w/291);
  const pen="#315393";
  c.lineCap="round"; c.lineJoin="round";
  draw(c,pen,6,"M-9 0C-1 7 18 5 27 -13C60 -87 45 -100 36 -68L15 6Q53 -55 77 -65L56 1Q94 -56 111 -64Q72 20 106 3");
  if (lang==="es") {
    draw(c,pen,6,"M106 3C113 -30 144 -43 138 -23C131 -8 103 19 110 0M141 -30Q119 31 158 -5L173 -30L163 1Q192 -45 195 -32L186 0Q221 -48 220 -29C201 21 222 0 232 -7C251 -57 276 -28 252 -7Q226 23 232 -7M268 -35Q244 15 286 -4M260 -51L282 -70");
  } else {
    draw(c,pen,6,"M106 3C113 -43 165 -49 141 -7C123 27 101 5 124 -23Q133 -32 166 -11L181 -31L171 4Q210 -49 212 -32L199 1Q247 -53 241 -30Q216 21 277 -1");
  }
  draw(c,pen,3,"M21 24Q198 3 298 23L150 28");
  c.restore();
}
