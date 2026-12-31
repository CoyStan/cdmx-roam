import { CanvasTexture, SRGBColorSpace } from "three";

// The label and the old sign each get half the height of one small atlas.
// Leave the lower right square white for the moulded, vertex-tinted pieces.
export const ink = {
  post: [8,8,730,494], card: [8,522,730,494],
  face: [756,8,260,132], glass: [758,154,254,254],
  paper: [758,420,254,192], lining: [758,626,254,184],
  cord: [758,826,254,44], badge: [758,884,176,128],
  white: [969,955,2,2],
} as const;
export type Print = typeof ink[keyof typeof ink];

type Pen = CanvasRenderingContext2D;
const navy="#18325c", blue="#2259b0", coral="#c24438", peach="#ef813e", sun="#ffb930", cream="#fff4ce";

// Letter shapes drawn for the child's sign. Keep the shape, especially the
// accent on mamá, independent of font loading and installed handwriting fonts.
const letters:Record<string,[number,string]>={
  F:[55,"M8 77 Q6 38 11 4 L51 8 M8 39 L41 37"],
  O:[63,"M33 6 C-2 -3 -5 78 30 76 C63 74 70 -1 33 6"],
  T:[62,"M4 10 Q30 4 57 5 M32 9 Q30 43 32 77"],
  S:[56,"M50 17 C34 -5 2 5 9 27 C15 42 59 31 48 64 Q30 88 5 65"],
  I:[31,"M2 8 L27 5 M14 7 L13 60 M2 61 L25 59"],
  n:[34,"M3 25 L2 60 C0 37 30 4 27 44 L27 61"],
  f:[25,"M8 62 Q3 -5 23 8 M1 31 L20 29"],
  o:[34,"M18 23 C-2 19 -5 65 16 61 C32 63 36 24 18 23"],
  r:[26,"M3 25 L4 62 Q3 19 23 26"],
  m:[52,"M2 24 L3 60 Q0 22 17 24 Q26 23 23 59 Q24 25 40 23 Q49 24 46 61"],
  e:[33,"M3 42 Q31 44 26 31 C19 14 -2 28 3 48 Q10 69 28 55"],
  s:[28,"M24 28 Q10 17 5 31 C1 42 31 42 22 56 Q16 66 2 56"],
  c:[30,"M26 30 C9 10 -7 50 9 59 Q18 64 26 55"],
  i:[16,"M7 26 L6 59 M7 9 L8 10"],
  a:[36,"M27 33 C22 13 0 27 3 49 Q10 75 28 45 M28 25 L29 60"],
  "á":[36,"M27 33 C22 13 0 27 3 49 Q10 75 28 45 M28 25 L29 60 M14 14 L24 1"],
};
function sign(c:Pen) {
  function crayon(path:string,stroke:string,width:number) {
    const d=new Path2D(path);
    c.strokeStyle=stroke; c.lineWidth=width; c.stroke(d);
    c.save(); c.translate(-1,1.7);
    c.lineWidth=width*.46; c.globalAlpha=.39; c.stroke(d);
    c.translate(2.5,-2); c.lineWidth=.9; c.strokeStyle=cream; c.stroke(d); c.restore();
  }
  function line(text:string,x:number,y:number,scale:number,bold=false) {
    c.save(); c.translate(x,y); c.scale(scale,scale);
    for (const [i,char] of Array.from(text).entries()) {
      if (char===" ") { c.translate(20,0); continue; }
      const [step,d] = letters[char];
      c.save(); c.translate(0,Math.sin(i*8.92)*3);
      c.rotate(.056*Math.cos(i*4.14));
      crayon(d,bold?[coral,blue,"#188271",peach,"#754083"][i]:navy,bold?12:6.7);
      c.restore(); c.translate(step+(bold?10:3),0);
    }
    c.restore();
  }
  c.lineCap="round"; c.lineJoin="round";
  line("FOTOS",42,51,1.05,true);
  crayon("M421 100 L422 100",coral,14);
  line("Informes con",29,189,.955);
  line("mi mamá",69,288,1.34);
  crayon("M54 409 Q180 390 389 409 M102 420 Q154 413 266 417",coral,4);
  crayon("M75 158 C198 161 308 144 383 170",sun,8);
  // The camera on the drawing has the same bright button and yellow flower
  // as the toy it was copied from. Leave a few missed strokes at the edges.
  c.save(); c.translate(557,229); c.rotate(.117);
  const block=new Path2D("M-104 -65 L102 -62 L95 58 L-109 62 Z");
  c.fillStyle="#477bd5"; c.fill(block);
  for (let j=0;j<27;j++) crayon("M"+(-97+j*7.5)+" -55 l-3 "+(109+Math.sin(j)*13),"#2c67c0",6);
  crayon("M-109 -57 L100 -62 L98 59 L-107 62 L-104 -62",navy,7);
  crayon("M-78 -69 L-43 -71",coral,14);
  crayon("M41 -44 L80 -43",cream,15);
  for (const [r,col] of [[47,navy],[40,cream],[33,navy],[16,"#408cb0"],[8,navy]] as const) {
    c.beginPath(); c.ellipse(3,3,r,r*.96,.3,0,Math.PI*2); c.fillStyle=col; c.fill();
  }
  crayon("M-8 -18 L-12 -13",cream,9);
  for (let i=0;i<5;i++) {
    c.save(); c.translate(-73,20); c.rotate(i*1.257);
    crayon("M0 5 L1 13",sun,9); c.restore();
  }
  crayon("M-103 -17 Q-133 -38 -128 6 Q-124 31 -104 14",coral,5);
  c.restore();
  crayon("M478 147 L466 116 M494 141 L497 108 M462 155 L440 140",peach,7);
  crayon("M639 126 C594 88 641 72 641 96 C665 71 677 114 639 126",coral,5);
  crayon("M493 352 Q540 366 629 363 M528 375 Q533 381 582 378",blue,4);
  crayon("M543 410 l14 -6 l3 -15 l7 14 l16 -1 l-12 11 l5 15 l-15 -8 l-14 8 l4 -15 Z",peach,5);
}

function address(c:Pen) {
  c.save(); c.translate(52,201); c.rotate(-.032);
  c.fillStyle="#5531224a"; c.fillRect(2,8,473,249);
  c.fillStyle="#ffedc3"; c.fillRect(0,0,472,249);
  c.lineWidth=2; c.strokeStyle="#ac614d"; c.strokeRect(9,9,454,231);
  c.fillStyle=coral; c.font="bold 22px sans-serif"; c.fillText("PARA",26,39);
  c.fillStyle=navy; c.font="italic 900 63px sans-serif"; c.fillText("FOTO ROMA",26,101,407);
  c.beginPath(); c.arc(445,82,5,0,Math.PI*2); c.fill();
  c.font="italic bold 47px sans-serif"; c.fillText("ORIZABA · ARRIBA",25,171,417);
  c.fillStyle=coral; c.fillRect(29,187,401,3);
  c.strokeStyle=coral; c.lineWidth=5; c.lineJoin="round"; c.lineCap="round";
  c.stroke(new Path2D("M342 225 L339 203 M331 212 L339 202 L349 211 M371 226 L373 203 M362 212 L373 202 L382 214"));
  c.font="italic 22px serif"; c.fillStyle=navy; c.fillText("Con cariño",30,224);
  c.stroke(new Path2D("M165 225 C132 204 159 194 163 210 C178 195 194 209 165 225"));
  c.restore();
  // A tiny original mail stamp with two peaks at dawn.
  c.save(); c.translate(590,29); c.rotate(.077);
  c.fillStyle=cream; c.fillRect(0,0,105,111);
  c.fillStyle="#ddb079";
  for (let i=0;i<10;i++) for (const edge of [0,1]) {
    c.beginPath(); c.arc(i*11+3,edge*111,2.4,0,Math.PI*2); c.fill();
    c.beginPath(); c.arc(edge*105,i*11+6,2.4,0,Math.PI*2); c.fill();
  }
  c.fillStyle="#177376"; c.fillRect(7,7,91,97);
  c.fillStyle=sun; c.beginPath(); c.arc(51,44,22,0,Math.PI*2); c.fill();
  c.fillStyle=navy; c.fill(new Path2D("M8 76 L30 46 L44 57 L68 34 L98 73 L98 104 L8 104 Z"));
  c.fillStyle=cream; c.fill(new Path2D("M54 48 L68 34 L79 48 L68 44 L62 48 Z"));
  c.font="bold 17px sans-serif"; c.fillText("MÉXICO",16,95,77);
  c.restore();
  c.save(); c.globalAlpha=.74; c.strokeStyle=navy; c.lineWidth=3;
  for (let i=0;i<3;i++) {
    c.beginPath(); c.arc(515,84,44+i*5,0,Math.PI*2); c.stroke();
    c.save(); c.translate(0,i*13);
    c.stroke(new Path2D("M560 68 Q588 49 617 67 T681 68")); c.restore();
  }
  c.fillStyle=navy; c.font="bold 21px sans-serif"; c.fillText("CDMX",482,92,68); c.restore();
  // The outside fold and two layers of old gum tape.
  c.fillStyle="#fff5cc2e"; c.fillRect(0,89,730,34); c.fillRect(607,0,49,494);
  c.fillStyle="#6f3b292f"; c.fillRect(0,117,730,3); c.fillRect(653,0,2,494);
}

export function parcelArt() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=1024;
  const c=canvas.getContext("2d")!;
  let seed=317;
  function random() { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
  c.fillStyle="#fff"; c.fillRect(0,0,1024,1024);
  function sheet(crop: Print, a:string,b:string, fibres:number, art?:(context:Pen)=>void) {
    const [x,y,w,h]=crop;
    c.save(); c.translate(x,y);
    const spread=c.createLinearGradient(0,h,w,0); spread.addColorStop(0,a); spread.addColorStop(1,b);
    c.fillStyle=spread; c.fillRect(-5,-5,w+10,h+10);
    art?.(c);
    for (let i=0;i<fibres;i++) {
      c.fillStyle=i%3 ? "#67230b16" : "#fff6c140";
      c.fillRect(random()*w,random()*h,.6+random()*4.4,.6+random()*1.8);
    }
    c.restore();
  }
  sheet(ink.post,"#c58450","#edbf84",3600,address);
  sheet(ink.card,"#ffedc2","#f3d899",4300,pen=>{
    sign(pen);
    pen.fillStyle="#94592b21"; pen.fillRect(349,0,6,494); pen.fillRect(0,274,730,3);
    pen.fillStyle="#fff6d86b"; pen.fillRect(356,0,3,494); pen.fillRect(0,279,730,3);
    for (const x of [40,574]) {
      pen.save(); pen.translate(x,0); pen.rotate(x===40?-.22:.14);
      pen.fillStyle="#cea2527f"; pen.fillRect(0,2,117,29); pen.restore();
    }
  });
  sheet(ink.paper,"#b97b48","#e8b479",960);
  sheet(ink.lining,"#c26b62","#f4ae86",920);
  sheet(ink.face,"#1440aa","#346de2",230,pen=>{
    pen.fillStyle="#e8ecdf"; pen.font="italic bold 19px sans-serif"; pen.fillText("azul",12,58);
    pen.fillStyle=cream; pen.font="bold 13px sans-serif"; pen.fillText("35 mm",194,115);
    for (let j=0;j<6;j++) {
      pen.save(); pen.translate(32,98); pen.rotate(j*Math.PI/3); pen.fillStyle=sun;
      pen.beginPath(); pen.ellipse(0,10,5.4,10,0,0,Math.PI*2); pen.fill(); pen.restore();
    }
    pen.fillStyle=coral; pen.beginPath(); pen.arc(32,98,8,0,Math.PI*2); pen.fill();
  });
  sheet(ink.glass,"#12233b","#000822",0,pen=>{
    for (const [r,tone] of [[120,"#536577"],[116,"#18202f"],[89,"#242d39"],[83,"#8a816a"],[79,"#11162a"]] as const) {
      pen.fillStyle=tone; pen.beginPath(); pen.arc(127,127,r,0,Math.PI*2); pen.fill();
    }
    const glow=pen.createRadialGradient(93,90,1,113,124,73);
    for (const [d,col] of [[0,"#9bf0ff"],[.34,"#23396f"],[.59,"#267489"],[.77,"#292c59"],[1,"#090a19"]] as const)
      glow.addColorStop(d,col);
    pen.fillStyle=glow; pen.beginPath(); pen.arc(127,127,71,0,Math.PI*2); pen.fill();
    pen.fillStyle="#080a16"; pen.fill(new Path2D("M98 99 L133 89 L162 119 L155 151 L120 164 L88 136 Z"));
    pen.fillStyle="#fffcebcc"; pen.fillRect(82,77,24,15); pen.fillRect(111,77,8,15);
    pen.fillStyle="#69dee996"; pen.beginPath(); pen.arc(162,166,10,0,Math.PI*2); pen.fill();
    const inscription=" 35 mm   •   1:8   •   f = 28 mm   •   ";
    pen.translate(127,127); pen.fillStyle=cream; pen.font="bold 15px sans-serif";
    for (const letter of inscription) { pen.fillText(letter,-5,-96); pen.rotate(Math.PI*2/inscription.length); }
  });
  sheet(ink.cord,"#d9bf90","#fff1d2",95,pen=>{
    pen.fillStyle="#ad3830";
    for (let i=-1;i<10;++i) {
      pen.beginPath(); pen.moveTo(i*31,0); pen.lineTo(i*31+14,0);
      pen.lineTo(i*31+32,44); pen.lineTo(i*31+18,44); pen.fill();
    }
  });
  sheet(ink.badge,"#b83f2d","#e66945",156,pen=>{
    pen.fillStyle=cream; pen.lineWidth=4; pen.strokeStyle=cream; pen.strokeRect(7,8,162,112);
    pen.font="bold 33px sans-serif"; pen.fillText("FRÁGIL",19,101,140);
    for (const x of [58,116]) {
      pen.fillRect(x-5,30,10,28); pen.beginPath(); pen.moveTo(x,18); pen.lineTo(x+19,39);
      pen.lineTo(x-19,39); pen.fill();
    }
  });
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace; map.anisotropy=2;
  return map;
}
