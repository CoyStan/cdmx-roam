// One opaque atlas for both puestos. All type and the two imaginary record
// sleeves are drawn locally. Coordinates include a gutter for distant mips.
export const art={
  camera:[5,5,653,126], cloth:[5,141,653,298], film:[5,452,653,53],
  discs:[673,5,346,125], repair:[674,143,163,185], salsa:[852,143,164,164],
  bolero:[674,343,163,162], tag:[852,323,164,81], rolls:[852,420,164,84],
} as const;

const ink="#102e35", coral="#db4328", sunny="#ffb02f", cream="#ffe8b6", green="#04796b";
type Ctx=CanvasRenderingContext2D;

function cloth(c:Ctx) {
  // Weave and worn yarn, pool from the gooseneck lamp, contact marks under
  // the cameras. Keep the centre quiet for the illuminated slide viewer.
  const [x,y,w,h]=art.cloth;
  c.save();
  c.translate(x,y);
  c.fillStyle="#572039"; c.fillRect(-5,-5,w+10,h+10);
  for(const side of [-1,1]) {
    c.save();
    if (side===1) { c.translate(w,0); c.scale(-1,1); }
    let u=4;
    for(const [a,b] of [[6,ink],[11,green],[3,sunny],[8,coral],[2,cream],[5,ink],[26,green],[4,ink],[3,coral],[2,cream],[2,ink],[4,sunny]] as const) {
      c.fillStyle=b; c.fillRect(u,-3,a,h+6); u+=a;
    }
    for(let j=0;j<10;j++) {
      const v=j*30+13;
      c.fillStyle=cream;
      for(let i=-3;i<=3;i++) {
        const d=(4-Math.abs(i))*2.7;
        c.fillRect(48-d,v+i*3.8,d*2,3.85);
      }
      c.fillStyle=coral; c.fillRect(44,v-4,8,8);
    }
    c.restore();
  }
  for(let j=0;j<h;j+=3) {
    c.fillStyle="#fff4cd18"; c.fillRect(-4,j,w+8,1);
    c.fillStyle="#1b000d26"; c.fillRect(-4,j+1,w+8,1);
  }
  for(let j=0;j<w;j+=4) {
    c.fillStyle="#17020c1a"; c.fillRect(j,-4,1,h+8);
    c.fillStyle="#ffc38899"; c.fillRect(j,h-6,2,1);
  }
  const pool=c.createRadialGradient(480,135,8,480,135,231);
  pool.addColorStop(0,"#ffbd5b67"); pool.addColorStop(1,"#ffbd5b00");
  c.fillStyle=pool; c.fillRect(0,0,w,h);
  for (const [u,v,du,dv] of [[-.79,-.03,77,81],[-.48,.156,39,32],[.53,.083,49,43],[.825,.03,59,65],[.65,-.28,75,29],[-.445,-.238,42,38]]) {
    c.save();
    c.translate((u/2.18+.5)*w,(v/.972+.5)*h);
    c.scale(du,dv);
    const shade=c.createRadialGradient(0,0,.24,0,0,1);
    shade.addColorStop(0,"#130f19ca"); shade.addColorStop(1,"#180b1300");
    c.fillStyle=shade; c.fillRect(-1,-1,2,2);
    c.restore();
  }
  c.restore();
}

export function rotulos() {
  const canvas=document.createElement("canvas");
  canvas.width=1024; canvas.height=512;
  const c=canvas.getContext("2d")!;
  const rect=(x:number,y:number,w:number,h:number,fill:string)=>{
    c.fillStyle=fill; c.fillRect(x,y,w,h);
  };
  const disc=(x:number,y:number,r:number,fill:string)=>{
    c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fillStyle=fill; c.fill();
  };
  const star=(x:number,y:number,r:number,fill:string,n=4)=>{
    c.beginPath();
    for(let j=0;j<n*2;j++) {
      const a=j*Math.PI/n, d=j%2 ? .32*r:r;
      c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
    }
    c.closePath(); c.fillStyle=fill; c.fill();
  };
  function type(s:string,x:number,y:number,w:number,size:number,fill:string,font="900 1px Arial, sans-serif") {
    c.save();
    c.font=font.replace("1px",size+"px");
    c.textBaseline="middle";
    c.translate(x,y);
    c.scale(w/Math.max(1,c.measureText(s).width),1);
    c.fillStyle=fill; c.fillText(s,0,0);
    c.restore();
  }
  rect(0,0,1024,512,ink);
  rect(0,0,663,136,cream);
  rect(8,8,647,7,coral); rect(8,121,647,7,coral);
  rect(17,36,96,67,ink); rect(28,30,22,10,ink); rect(21,40,88,12,green);
  rect(90,42,14,8,cream); disc(62,70,34,cream); disc(62,70,29,coral);
  disc(62,70,22,ink); star(56,63,16,cream); star(88,30,18,sunny);
  c.save(); c.transform(1,0,-.094,1,5,0);
  type("SEGUNDA",129,61,287,76,sunny); type("SEGUNDA",126,57,287,76,ink);
  type("TOMA",438,61,205,76,ink); type("TOMA",435,57,205,76,coral);
  c.restore();
  type("C Á M A R A S    ✦    L E N T E S    ✦    R E P A R A C I Ó N",140,104,492,20,green);
  cloth(c);

  rect(668,0,356,135,coral); rect(676,8,340,119,ink);
  disc(730,68,48,sunny); disc(730,68,40,ink); disc(730,68,21,coral);
  disc(730,68,4,cream); star(757,39,19,cream);
  type("DISCOS",789,36,209,39,sunny);
  type("Del Sol",785,88,208,67,cream,"italic bold 1px Georgia,serif");
  rect(669,138,173,195,sunny); rect(678,147,155,177,coral);
  type("COMPRO",687,174,136,35,cream); type("CÁMARAS",687,213,136,35,cream);
  rect(684,236,143,81,ink);
  type("AUNQUE",691,256,128,26,sunny); type("NO SIRVAN",691,289,128,30,cream);

  // A dancing trumpet and the silhouette of a couple on an orange moon.
  rect(847,138,174,174,green); disc(939,237,64,coral);
  c.save(); c.translate(872,258); c.rotate(-.39);
  rect(0,-5,92,11,sunny); rect(18,-25,6,39,cream); rect(30,-25,6,39,cream); rect(42,-25,6,39,cream);
  c.beginPath(); c.moveTo(65,0); c.lineTo(116,-39); c.lineTo(116,39); c.closePath(); c.fillStyle=sunny; c.fill();
  c.restore();
  star(988,172,23,sunny,7);
  type("EL PREGÓN",862,168,111,33,cream);
  type("ORQUESTA  LA  PERLA",865,289,139,15,cream);
  rect(669,338,173,172,"#294e74"); disc(748,422,60,sunny);
  for(const s of [-1,1]) {
    disc(751+s*17,426+s*8,19,ink);
    disc(753+s*35,484+s*8,50,ink);
  }
  type("Dos lunas",682,371,145,32,cream,"italic bold 1px Georgia,serif");
  type("T R Í O   A Z U L",693,488,121,14,cream);
  rect(848,319,172,89,cream); disc(863,336,6,ink);
  type("APARTADA",873,353,132,29,coral);
  type("Hasta el domingo",867,386,137,18,ink,"italic bold 1px Georgia,serif");
  rect(848,416,172,92,sunny); rect(852,476,164,28,green);
  type("35 mm",862,448,147,50,ink); type("36  EXP.",874,492,122,21,cream);

  // A strip of old negatives across the counter skirt.
  for(let i=0;i<65;i++) for(const y of [453,499]) rect(10+i*10,y,5,5,cream);
  for(let i=0;i<11;i++) {
    const x=10+59*i;
    rect(x,462,54,33,i%2 ? "#dfb08b":"#ba8062");
    disc(x+15+2*(i%7),473,7,cream);
    for(let j=0;j<5;j++) {
      const h=6+((i*7+j*5)%16);
      rect(x+10*j,495-h,13,h,"#673e39");
    }
  }
  // Painted enamel chips, deterministic across visits.
  let seed=716;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<1800;i++) {
    const x=rand()*1024, y=rand()*512;
    rect(x,y,rand()*3+.5,rand()+.4,i%2 ? "#fff2bf3c":"#3110164c");
  }
  return canvas;
}
