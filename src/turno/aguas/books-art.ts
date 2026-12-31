type Brush = CanvasRenderingContext2D;
export type Rect = [number,number,number,number];
export const sign = (i: number): Rect => [i<4 ? 0 : 256,(i%4)*64,256,64];
export const cover = (i: number): Rect => [64*(i%8),256+84*Math.floor(i/8),64,84];
export const price: Rect = [256,192,112,64], pass: Rect = [368,192,112,64];

const navy = "#142641", cream = "#fff1c9", gold = "#ffbf30", ink = "#382032";
const pink = "#df3662", red = "#c73526", sky = "#59bee2", teal = "#00645e";
const titles = [
  "Paseos","ROMA","Flores","NOCHE","Pájaros","EL LAGO","METRO","LA CALLE",
  "Vuelta","LA LUZ","AZOTEA","Sin mapa","BRUMA","EL SOL","Pasaje","La señal",
  "¡ZAS!","AJOLOTE","BICHO","¡PUM!","TITO","BIGOTES","¡TAC!","TINA",
];
const jackets = [teal,pink,red,navy,sky,gold,cream,"#654189"];

function circle(c: Brush,x: number,y: number,r: number,color: string) {
  c.fillStyle = color;
  c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
}
function label(c: Brush,word: string,x: number,y: number,w: number,size: number,color: string,serif=false) {
  c.fillStyle=color;
  c.font=serif ? "italic bold "+size+"px Georgia,serif" : "900 "+size+"px Arial,sans-serif";
  c.fillText(word,x,y,w);
}
function jacket(c: Brush,i: number) {
  const ground = jackets[(i*5+Math.floor(i/8)*3)%8];
  const light = ground===cream || ground===sky || ground===gold;
  const tint = light ? ink : cream;
  c.fillStyle=ground; c.fillRect(0,0,64,84);
  c.fillStyle=ink; c.fillRect(2,0,2,84);
  if (i<16) {
    const sun = i%2 ? red : gold;
    circle(c,34,39,17,light ? navy : sun);
    if (i%3===0) {
      c.fillStyle=tint;
      for (let n=0;n<7;n++) c.fillRect(10+7*n,66-((n*17+i)%31),5,9+((n*17+i)%31));
    } else if (i%3===1) {
      c.fillStyle=light ? red : cream;
      c.fill(new Path2D("M9 63L25 41L32 53L44 31L62 63Z"));
      c.fillStyle=light ? teal : navy;
      c.fillRect(9,63,53,12);
    } else {
      c.fillStyle=tint;
      c.fill(new Path2D("M7 28Q21 30 32 41Q43 28 58 27L34 49L30 65L27 48Z"));
    }
    label(c,titles[i],34,19,51,16,tint,i%2===0);
    if (i>=8) {
      c.strokeStyle=tint; c.lineWidth=1.8;
      c.stroke(new Path2D("M12 70Q19 47 17 70Q21 56 27 68Q31 74 42 62M20 74L51 67"));
    }
  } else {
    // Masked alley animals, drawn in the children's own ink colours.
    c.fillStyle=cream;
    c.fill(new Path2D("M8 27L22 31L25 20L35 28L50 19L51 34L63 39L54 49L60 71L42 66L30 79L22 67L7 72L11 49Z"));
    c.fillStyle=ink; c.fill(new Path2D("M14 32L27 39H42L53 31L51 56Q32 76 16 56Z"));
    c.fillStyle=i%2 ? pink : teal; c.fillRect(14,44,39,9);
    for (const x of [25,41]) circle(c,x,48,4,cream);
    circle(c,33,55,3,gold);
    label(c,titles[i],34,20,52,21,tint);
  }
}

/** One sheet for all three tables, the side stalls and both crates.
 * The plain wooden and enamel parts sample the white square at 496,224. */
export function paintBooks() {
  const canvas = document.createElement("canvas");
  canvas.width=canvas.height=512;
  const c=canvas.getContext("2d",{alpha:false})!;
  c.fillStyle="#fff"; c.fillRect(0,0,512,512); c.textAlign="center";
  const words = ["LIBROS DE MEMO","LIBROS DE VIEJO","NOVELAS","HISTORIETAS","FIRMADOS","ORIGINALES"];
  const grounds = [red,teal,navy,pink,"#154e9d",gold];
  for (let i=0;i<words.length;i++) {
    const [x,y]=sign(i), fg=i===5 ? ink : cream;
    c.save(); c.translate(x,y);
    c.fillStyle=grounds[i]; c.fillRect(0,0,256,64);
    c.strokeStyle=i===5 ? ink : gold;
    c.lineWidth=2; c.strokeRect(6,6,244,52);
    c.transform(1,0,-.075,1,2,0);
    label(c,words[i],130,47,224,42,ink);
    label(c,words[i],128,45,224,42,fg);
    c.restore();
  }
  c.fillStyle=ink; c.fillRect(256,128,256,64);
  for (let j=0,x=256; x<512; j++) {
    const w=Math.min(8+(j*11)%9,512-x), h=43+(j*7)%20;
    c.fillStyle=jackets[(j*3)%8]; c.fillRect(x,192-h,w-1,h);
    c.fillStyle=j%3 ? cream : ink;
    for (const line of [197-h,201-h,185]) c.fillRect(x,line,w-1,2);
    c.fillRect(x+w*.36,207-h,w*.25,14);
    x+=w;
  }
  for (const [i,rect] of [price,pass].entries()) {
    const [x,y,w,h]=rect;
    c.fillStyle=i ? gold : cream; c.fillRect(x,y,w,h);
    label(c,i ? "¡Pásele!" : "$20",x+w*.5,y+44,w-12,i ? 34 : 48,red,true);
    c.fillStyle=ink; c.fillRect(x+12,y+50,w-25,3);
  }
  for (let i=0;i<24;i++) {
    const [x,y]=cover(i);
    c.save(); c.translate(x,y);
    jacket(c,i);
    c.restore();
  }
  return canvas;
}
