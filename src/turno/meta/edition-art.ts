import { bold, dot, fill, type Pen, text, title } from "../visita/postcard-ink";

export const midnight="#142641", paper="#fff1ce", tangerine="#ed5227", sun="#ffbc38", mint="#77dfca";
const teal="#197278", ivory="#fffbed", vermilion="#bc361e";

// Nico's postcard says the Ángel grew wheels. Luz drew her own version
// on the envelope. The wing, fenders and hubcaps share the same three inks.
function fly(c:Pen) {
  c.save(); c.translate(890,59); c.rotate(-.09); c.scale(.91,.91);
  for (let i=0;i<3;i++) {
    c.fillStyle=i===1?teal:vermilion;
    c.fillRect(i%2?0:15,104+i*14,71-i*7,6);
  }
  fill(c,midnight,"M50 125L57 99Q77 80 96 72C119 26 186 21 217 79Q260 82 269 125L250 132H61Z");
  fill(c,tangerine,"M61 119Q67 96 105 79C127 32 184 29 210 86Q251 88 260 120H246V125H83V119Z");
  fill(c,midnight,"M100 88Q118 48 157 48Q188 48 208 88Z");
  fill(c,mint,"M117 81Q131 58 154 56V81ZM161 56Q182 57 197 81H161Z");
  fill(c,ivory,"M168 76L178 62L184 66L176 76Z");
  c.fillStyle=midnight; c.fillRect(154,94,16,5); c.fillRect(252,118,23,9);
  c.fillStyle=sun; c.fillRect(66,99,187,4);
  for (const x of [99,220]) {
    dot(c,x,125,31,midnight); dot(c,x,125,25,paper);
    dot(c,x,127,22,midnight); dot(c,x,127,12,mint);
    dot(c,x+3,124,6,ivory);
  }
  dot(c,254,102,11,midnight); dot(c,254,102,7,sun);
  fill(c,midnight,"M136 99C94 104 59 98 47 72L59 71Q35 61 27 40L45 41Q22 22 19 2C88 8 117 31 136 99Z");
  fill(c,sun,"M126 89Q84 94 62 79L94 77Q61 73 42 49L80 53Q47 42 31 12Q103 25 126 89Z");
  fill(c,ivory,"M43 19Q89 28 109 65Q85 36 54 31Z");
  fill(c,teal,"M239 20L245 39L263 44L245 49L239 69L233 49L215 44L233 39ZM266 8L269 18L278 21L269 24L266 34L263 24L254 21L263 18Z");
  c.restore();
}

function signature(c:Pen) {
  c.save(); c.translate(911,1409); c.rotate(-.095);
  c.lineCap=c.lineJoin="round";
  c.strokeStyle="#255396"; c.lineWidth=8;
  c.stroke(new Path2D("M6 -43C63 -4 121 -120 71 -84C45 -64 42 13 1 8Q-10 -2 38 -1T97 9"+
    "M99 -44C60 30 104 2 130 -44Q94 28 147 -15Q164 -39 154 -40M152 -39Q189 -52 206 -42L149 1Q181 -10 192 -1T225 -16"));
  c.lineWidth=4;
  c.stroke(new Path2D("M12 25Q83 12 231 27L141 32"));
  c.restore();
}

export function jacket(c:Pen,es:boolean) {
  c.fillStyle=paper;c.fillRect(0,0,1200,1500);
  for (let i=0;i<4;i++) dot(c,69,52,23-i*5,[midnight,sun,midnight,paper][i]);
  text(c,"FOTO ROMA   /   CDMX",107,66,286,bold(39),midnight);
  text(c,"ZÓCALO",438,64,102,bold(30),midnight);
  c.fillStyle=teal; c.fillRect(558,50,169,5);
  for (const x of [558,727]) { dot(c,x,52,10,teal);dot(c,x,52,4,paper); }
  fill(c,teal,"M632 40L651 52L632 65H622L640 52L622 40Z");
  text(c,"EL ÁNGEL",746,64,122,bold(30),midnight);
  const name=es?"FOTO DE LLEGADA":"PHOTO FINISH";
  text(c,name,43,190,823,title(es?137:147),tangerine);
  text(c,name,43,184,823,title(es?137:147),midnight);
  fly(c);
  c.fillStyle=midnight;c.fillRect(0,220,1200,1040);
  c.fillStyle=tangerine;c.fillRect(0,213,600,7);
  c.fillStyle=mint;c.fillRect(600,213,600,7);
  // Two rows of chequered ink along the flap, clear of the originals.
  for(let i=0;i<14;i++) {
    c.fillStyle=midnight;
    c.fillRect(49+i*13,1291+i%2*13,13,13);
  }
  c.fillStyle=midnight;c.fillRect(231,1302,922,4);
  text(c,es?"Para Nico":"For Nico",47,1418,285,title(82),vermilion);
  text(c,es?"¿Ya viste quién salió en el espejo?":"See who’s in the mirror?",360,1410,497,
    "italic 700 48px Turno, sans-serif",midnight);
  signature(c);
}

// Same punched sun on the morning sleeve and crescent on the night one.
export function light(c:Pen,x:number,y:number,r:number,night:boolean) {
  c.save();c.translate(x,y);c.scale(r/50,r/50);
  if (night) {
    fill(c,midnight,"M-8 -44A46 46 0 1 0 43 15A39 39 0 0 1 -8 -44Z");
    fill(c,midnight,"M21 -48L26 -32L42 -27L26 -22L21 -5L16 -22L0 -27L16 -32Z");
  } else {
    dot(c,0,0,26,midnight);
    c.fillStyle=midnight;
    for (let i=0;i<12;i++) {c.fillRect(-4,33,8,16);c.rotate(Math.PI/6);}
  }
  c.restore();
}

// A relief print in the space left by unlike negatives or a solo print.
// Draw the roofline to the actual width, the monument to the actual height.
export function reforma(c:Pen,x:number,y:number,w:number,h:number) {
  c.save(); c.translate(x,y);
  c.beginPath();c.rect(0,0,w,h);c.clip();
  c.fillStyle=teal;c.fillRect(0,0,w,h);
  const k=Math.min(w/333,h/416), axis=w*.5;
  dot(c,axis,156*k,142*k,sun);
  for (let j=0;j<2;j++) {
    const step=j?64:48,count=Math.ceil(w/step);
    for (let i=0;i<count;i++) {
      const top=h*(j?.84:.68)+Math.sin(i*11+j)*h*.077;
      c.fillStyle=j?midnight:"#164a5a";
      c.fillRect(i*step,top,step+1,h-top);
      c.fillRect(i*step+10,top-h*.025,14,h*.03);
      c.fillStyle=j?sun:mint;
      for(let a=0;a<3;a++) if ((a+i+j)%3) c.fillRect(i*step+9+a*12,top+10,6,8);
    }
  }
  for(const side of [-1,1]) {
    for (const [i,v] of [.21,.42,.63].entries()) {
      c.save(); c.translate(axis+side*w*(.34+.06*(i%2)),h*v);
      const size=Math.min(k,.95);
      c.scale(size,size);
      fill(c,ivory,"M0 -19L4 -4L17 0L4 4L0 19L-4 4L-17 0L-4 -4Z");
      c.restore();
    }
  }
  // Victory holds a laurel above the column. Extend the shaft into the
  // foreground rather than stretching her silhouette on a narrow sheet.
  c.translate(axis,0);c.scale(k,k);
  const bottom=h/k;
  c.fillStyle=midnight;c.fillRect(-25,191,50,bottom);
  c.fillStyle=paper;c.fillRect(-16,203,15,bottom-240);
  c.fillStyle=tangerine;c.fillRect(4,203,7,bottom-240);
  fill(c,midnight,"M-40 168H40V182H31L26 197H-26L-31 182H-40ZM-22 163L-8 121L-10 89L-21 80L-52 71L-87 48L-67 77L-95 66L-64 92L-83 87Q-51 121 -17 107L-35 142L-21 135L-31 163Z");
  fill(c,midnight,"M4 112Q51 115 82 69L61 77L95 44L66 58L86 27L35 66L11 80L-12 88L-11 118L-29 165H24L9 133L28 142Z");
  dot(c,0,74,11,midnight);
  c.lineWidth=7;c.strokeStyle=midnight;
  c.stroke(new Path2D("M7 92L26 68L21 45M-1 93L-38 117"));
  c.beginPath();c.arc(21,34,13,0,2*Math.PI);c.stroke();
  c.fillStyle=midnight;
  c.fillRect(-42,bottom-47,84,22);c.fillRect(-64,bottom-25,128,25);
  c.restore();
}
