type Brush = CanvasRenderingContext2D;
export const art = {
  tile: [4,4,504,504], lemons: [516,4,504,112], coach: [516,124,504,96],
  board: [516,228,240,148], menu: [764,228,256,148],
  shutter: [516,384,328,124], tickets: [852,384,168,124],
} as const;
export type Panel=typeof art[keyof typeof art];

const navy="#102c52",blue="#084592",pool="#16aebd",jade="#006454",aqua="#5fddba";
const cream="#fff4d4",sun="#ffca21",red="#e54428",orange="#fc8425",pink="#ff96a0";
const TAU=2*Math.PI;

function shape(c:Brush,tone:string,path:string) {
  c.fillStyle=tone;
  c.fill(new Path2D(path));
}
function dot(c:Brush,tone:string,x:number,y:number,r:number) {
  c.fillStyle=tone;
  c.beginPath(); c.arc(x,y,r,0,TAU); c.fill();
}
function ribbon(c:Brush,tone:string,path:string,width:number) {
  c.strokeStyle=tone;
  c.lineWidth=width;
  c.stroke(new Path2D(path));
}
function letter(c:Brush,text:string,x:number,y:number,font:string,tone:string,max:number) {
  c.fillStyle=tone;
  c.textAlign="center";
  c.font=font;
  c.fillText(text,x,y,max);
}
function spark(c:Brush,x:number,y:number,r:number,tone:string) {
  c.save(); c.translate(x,y); c.scale(r,r);
  shape(c,tone,"M0 -1L.2 -.24L.82 0L.2 .22L0 1L-.2 .22L-.82 0L-.2 -.24Z");
  c.restore();
}

// The two different lemons on the canvas bag, one whole and one cut.
function lemon(c:Brush,x:number,y:number,r:number,cut:boolean) {
  c.save(); c.translate(x,y); c.scale(r/65,r/65);
  if (cut) {
    dot(c,jade,0,0,70);
    dot(c,"#bbdc39",0,0,65);
    dot(c,cream,0,0,60);
    for (let j=0;j<8;j++) {
      c.rotate(Math.PI/4);
      shape(c,j%2 ? "#f7d72c":"#c1d62d","M-2 -7L-17 -48Q0 -56 17 -48L2 -7Z");
      shape(c,cream,"M4 -37Q6 -25 9 -28Q12 -32 4 -37");
    }
  } else {
    c.rotate(.47);
    shape(c,jade,"M-11 -67L-12 -78Q-3 -91 9 -77L13 -68C88 -45 78 48 14 68L2 81L-13 68C-73 50 -88 -43 -11 -67Z");
    shape(c,"#c6d42d","M-6 -61L-6 -70L5 -70L10 -61C80 -44 65 49 11 62L1 73L-10 62C-66 39 -75 -38 -6 -61Z");
    shape(c,sun,"M-4 -61Q35 -62 46 -14Q56 26 19 55Q-31 65 -46 17Q-64 -36 -4 -61Z");
    shape(c,"#ffea54","M-28 -44Q-3 -65 25 -45Q-2 -36 -20 16Q-47 20 -43 -13Q-43 -33 -28 -44Z");
    dot(c,cream,-22,-29,7); dot(c,cream,-32,-15,3);
    for (let i=0;i<5;i++) dot(c,orange,21+i*3,31-i*8,2);
  }
  c.restore();
}

function leaf(c:Brush,x:number,y:number,a:number,w:number,tone:string) {
  c.save(); c.translate(x,y); c.rotate(a); c.scale(w/90,w/90);
  shape(c,jade,"M0 0Q22 -53 91 -18Q58 25 0 0Z");
  shape(c,tone,"M0 0Q24 -52 91 -18Q38 -28 0 0Z");
  shape(c,cream,"M0 0Q41 -24 85 -19Q42 -20 0 0Z");
  c.restore();
}
function flower(c:Brush,x:number,y:number,r:number) {
  for(let i=0;i<6;i++) {
    const a=i*TAU/6;
    dot(c,i%2?red:pink,x+r*.65*Math.sin(a),y+r*.65*Math.cos(a),r*.42);
  }
  dot(c,sun,x,y,r*.4);
}
function concha(c:Brush,x:number,y:number,a:number,tone:string) {
  c.save(); c.translate(x,y); c.rotate(a);
  dot(c,"#84371e",0,2,35);
  dot(c,orange,0,0,34);
  dot(c,tone,-1,-2,31);
  c.lineCap="round";
  // Curved cuts pressed into the sugar cap of the bun.
  ribbon(c,"#bd5422","M-30 -17Q-16 -7 -22 25M-18 -28Q5 -3 -7 32M-5 -31Q22 -7 8 30M10 -31Q35 -10 22 23M25 -23Q34 -10 31 3",4);
  c.restore();
}

function mural(c:Brush) {
  // The lower left lies behind a real opening. Keep the bag and its two
  // conchas on the right-hand pier, level with a taxi's passenger window.
  shape(c,"#0678b0","M0 115Q156 -52 347 5Q218 38 207 112Q107 247 0 205Z");
  shape(c,"#073773","M12 230Q154 77 276 134Q392 192 509 6V128Q383 290 516 480L320 508L-4 255Z");
  shape(c,pool,"M24 253C187 173 180 52 460 21Q309 82 259 201Q151 255 24 253Z");
  shape(c,"#138886","M347 504Q499 377 316 297Q481 319 497 424L490 504Z");
  ribbon(c,aqua,"M4 150Q52 29 238 66M178 165Q237 24 436 125Q477 148 502 104",7);
  const sprig=(x:number,y:number,a:number,w:number)=>leaf(c,x,y,a,w,(x+y)%2 ? aqua:"#84c544");
  sprig(104,70,-2.48,93); sprig(154,78,-.65,108);
  sprig(191,75,-2.36,74); sprig(83,92,2.61,95);
  sprig(281,97,-1.88,86); sprig(280,94,-.5,106);
  sprig(411,122,-1.02,115); sprig(406,140,.36,109);
  sprig(405,139,2.3,94); sprig(65,170,2.74,78);
  lemon(c,112,129,67,true);
  lemon(c,272,145,68,false);
  flower(c,354,52,24); flower(c,463,114,17); flower(c,54,55,13);
  spark(c,208,146,17,cream); spark(c,42,211,10,sun);
  // A blue swallow descends over the bag. Long forked tail runs down
  // between the wing and the outer border.
  shape(c,cream,"M351 206L380 193Q400 163 420 195Q472 183 478 144Q498 221 447 235L463 304L430 274L412 292L422 240Q398 236 389 215Z");
  shape(c,pool,"M401 212Q457 215 476 171Q480 225 437 226L448 265L431 250L422 262L428 230Z");
  shape(c,sun,"M350 206L380 194L390 210Z");
  dot(c,navy,397,195,4);
  for(const sign of [-1,1]) {
    sprig(418,365,sign>0 ? -.56:-2.37,83);
    sprig(416,434,sign>0 ? .67:2.78,95);
  }
  flower(c,374,286,16); flower(c,470,314,12);
  spark(c,399,252,11,sun); spark(c,386,456,16,cream); spark(c,466,469,10,sun);
  ribbon(c,jade,"M380 377C378 276 469 278 466 383",11);
  ribbon(c,aqua,"M380 377C378 276 469 278 466 383",4);
  concha(c,398,358,.53,cream); concha(c,444,348,-.59,pink);
  shape(c,jade,"M355 365H484L473 447H369Z");
  shape(c,cream,"M361 378H478L469 433H372Z");
  ribbon(c,sun,"M357 374H482M371 439H471",3);
  lemon(c,398,406,18,false); lemon(c,444,405,20,true);
  for(const inset of [7,13]) {
    c.strokeStyle=inset===7 ? sun:cream; c.lineWidth=inset===7 ? 4:2;
    c.strokeRect(inset,inset,504-2*inset,504-2*inset);
  }
  // Individual glazed squares catch different light. Vary them once on
  // the atlas rather than adding geometry or shader noise to the street.
  for(let j=0;j<36;j++) for(let i=0;i<30;i++) {
    const x=i*16.8,y=j*14;
    c.fillStyle="rgba(255,249,209,"+(.038+.034*Math.sin(x*.84+y*6.1))+")";
    c.fillRect(x,y,16.8,14);
    c.fillStyle="#081a415e"; c.fillRect(x,y,16.8,.85); c.fillRect(x,y,.9,14);
    c.fillStyle="#fff7dc52"; c.fillRect(x+1,y+1,15.8,.75);
  }
}

function paleteria(c:Brush) {
  for(const side of [-1,1]) {
    c.save(); c.translate(252+side*195,31);
    shape(c,sun,"M-25 -1L28 -4L25 2L-25 3Z");
    c.restore();
  }
  letter(c,"P A L E T E R Í A",252,30,'bold 24px "Barlow Condensed",sans-serif',cream,237);
  for(const [x,y,tint] of [[255,99,navy],[252,95,cream]] as const) {
    letter(c,"Dos Limones",x,y,"italic 900 82px Georgia,serif",tint,441);
  }
  spark(c,113,26,12,sun); spark(c,391,26,12,sun);
}
function menu(c:Brush) {
  letter(c,"PALETAS",128,31,"900 31px Turno,sans-serif",cream,215);
  const flavors=["LIMÓN","MANGO","FRESA"];
  for(let i=0;i<3;i++) {
    const x=47+81*i;
    c.save(); c.translate(x,78); c.rotate((i-1)*.15);
    c.fillStyle="#d89b62"; c.fillRect(-4,16,8,24);
    shape(c,["#a0d846",sun,pink][i],"M-18 24V-15Q-18 -32 0 -32Q18 -32 18 -15V24Z");
    ribbon(c,cream,"M-10 5V-11Q-10 -21 -4 -21",3);
    c.restore();
    letter(c,flavors[i],x,137,"bold 17px sans-serif",cream,66);
  }
}
function coach(c:Brush) {
  // Repeat the coach's morning star and mountain pass at the ticket office.
  dot(c,red,54,48,42);
  for(let i=0;i<2;i++) {
    c.save(); c.translate(54,36);
    c.rotate(i*Math.PI/4); spark(c,0,0,28,cream); c.restore();
  }
  shape(c,navy,"M13 34Q41 38 56 60Q75 44 94 42Q98 87 56 90Q16 88 13 34Z");
  shape(c,pool,"M17 49Q40 57 64 78Q74 61 95 57Q87 90 53 89Q24 88 17 49Z");
  shape(c,sun,"M19 66Q40 70 51 90Q31 89 19 66Z");
  letter(c,"C A M I O N E S",301,24,"bold 21px sans-serif",red,270);
  letter(c,"LUCERO",301,85,"italic 900 78px Turno,sans-serif",navy,354);
}
function board(c:Brush) {
  letter(c,"SALIDAS",120,32,"bold 26px sans-serif",sun,181);
  c.font='bold 21px "Barlow Condensed",sans-serif';
  for(let j=0;j<3;j++) {
    c.fillStyle=pool; c.fillRect(10,43+j*34,220,1);
    c.fillStyle=cream; c.textAlign="left";
    c.fillText(["PUEBLA","TOLUCA","CUERNAVACA"][j],12,68+j*34,128);
    c.fillStyle=sun; c.textAlign="right";
    c.fillText(["07:10","08:30","10:15"][j],226,68+j*34,76);
  }
}
function shutter(c:Brush) {
  dot(c,sun,98,47,39);
  for(let i=0;i<8;i++) {c.fillStyle=cream; c.fillRect(52,28+i*5,90,1+i*.24);}
  spark(c,98,30,16,cream);
  shape(c,aqua,"M-5 18L44 49L65 42L124 73L175 38L215 46L265 15L332 52V128H-5Z");
  shape(c,jade,"M-5 62L47 55L79 74L122 51L208 84L270 48L332 73V128H-5Z");
  shape(c,navy,"M-5 40Q146 120 332 49V128H-5Z");
  shape(c,red,"M-5 60Q113 136 332 69V86Q134 146 -5 77Z");
  shape(c,pool,"M-5 128V109Q120 132 332 97V128Z");
  for(let i=-4;i<=4;i++) {
    c.save(); c.translate(219,125); c.rotate(i*.26);
    shape(c,i%2 ? jade : aqua,"M0 0Q-13 -40 0 -74Q11 -43 0 0Z");
    c.restore();
  }
  for(let i=0;i<68;i++) {
    c.fillStyle="#1026426b"; c.fillRect(i*4.9,0,.8,124);
    c.fillStyle="#f8fbc545"; c.fillRect(i*4.9+1.8,0,.7,124);
  }
}

export function signs() {
  const canvas=document.createElement("canvas");
  canvas.width=1024; canvas.height=512;
  const c=canvas.getContext("2d",{alpha:false})!;
  function paint(area:Panel,background:string,draw:(c:Brush)=>void) {
    const [x,y,w,h]=area;
    c.save(); c.translate(x,y);
    c.fillStyle=background; c.fillRect(-4,-4,w+8,h+8);
    c.beginPath(); c.rect(0,0,w,h); c.clip();
    draw(c); c.restore();
  }
  paint(art.tile,blue,mural);
  paint(art.lemons,"#ce3529",paleteria);
  paint(art.menu,navy,menu);
  paint(art.coach,cream,coach);
  paint(art.board,"#182833",board);
  paint(art.shutter,cream,shutter);
  paint(art.tickets,navy,c=>{
    letter(c,"BOLETOS",84,112,"900 36px Turno,sans-serif",cream,152);
    shape(c,sun,"M24 36H97V14L144 46L97 76V55H24Z");
  });
  return canvas;
}
