import type { Lang } from "../../core/types";
import { jobs, line } from "../portfolio/copy";
import { familyNames, stops } from "./info";
import { bold, dot, dyes, fill, ivory, marigold, navy, type Pen, sign, stamp, star, text, ticket, title } from "./postcard-ink";
import type { PrintId, Trip } from "./save";
import { memories } from "./stories";

const keepsakes={
  vera:[line("Receta de Vera","Vera’s recipe"),line("Jarrito de barro","Clay mug")],
  lola:[line("Moño de Pétalo","Petal’s bow"),line("Ajolotito","Tiny axolotl")],
  tere:[line("Dos manchitas","Two little blurs"),line("Boleto de cine","Movie ticket")],
};
const sequence={vera:"01",lola:"02",tere:"03"};
const quotation={vera:4,lola:3,tere:1};
const paper="#fff1d3",graphite="#665c55";
type Area=[x:number,y:number,w:number,h:number];

function page(c:Pen,id:PrintId,lang:Lang) {
  const {ink}=dyes[id];
  c.fillStyle=paper; c.fillRect(0,0,2400,1800);
  // A stitched linen album and four small brass eyelets. The paper grain
  // is stable between reprints and uses no offscreen bitmap.
  let seed=72;
  function grain() { seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296; }
  c.fillStyle="#66381815";
  for(let i=0;i<5900;i++) c.fillRect(grain()*2400,grain()*1800,grain()*7+1,grain()*1.5+.8);
  c.fillStyle=navy;c.fillRect(0,0,103,1800);
  c.fillStyle=ink;c.fillRect(103,0,15,1800);
  c.fillStyle="#87511619"; c.fillRect(118,0,14,1800);
  c.fillStyle=ivory;
  for(let j=12;j<1800;j+=26) c.fillRect(89,j,3,12);
  for(const y of [175,574,1226,1625]) {
    dot(c,51,y,24,"#ab6434"); dot(c,51,y-1,22,marigold);
    dot(c,51,y-3,16,ivory); dot(c,51,y,14,"#132030");
  }
  star(c,254,149,76,ink); dot(c,254,149,23,marigold);
  text(c,lang==="es"?"La visita":"The visit",354,210,646,title(166),navy);
  const place=jobs[id];
  text(c,"LAFRAGUA",1091,119,259,bold(36),graphite);
  text(c,place.area.toUpperCase(),1945,119,372,bold(36),graphite,"right");
  c.fillStyle=ink; c.fillRect(1108,146,819,7);
  for(const x of [1108,1928]) {
    dot(c,x,150,18,ink); dot(c,x,150,10,paper);
  }
  star(c,1517,149,24,ink);
  text(c,"CDMX",1091,216,177,bold(42),navy);
  text(c,place.contact,1945,217,470,title(53),ink,"right");
  c.fillStyle=navy;c.fillRect(2032,58,3,170);
  text(c,"FOTO ROMA",2319,100,217,bold(38),navy,"right");
  text(c,sequence[id],2313,218,207,title(126),ink,"right");
  c.fillStyle="#70584a65"; c.fillRect(182,265,2141,3);
}

// The white margin belongs to the print. Tape, ink and captions stay
// outside its image plane, including for portrait and ultrawide originals.
function photograph(c:Pen,photo:HTMLImageElement,area:Area,label:string,main:boolean) {
  const [x,y,width,height]=area;
  const pad=main?29:20, foot=main?83:66;
  const fit=Math.min((width-pad*2)/photo.naturalWidth,(height-pad-foot)/photo.naturalHeight);
  const iw=photo.naturalWidth*fit, ih=photo.naturalHeight*fit, w=iw+pad*2,h=ih+pad+foot;
  c.save(); c.translate(x+width/2,y+height/2); c.rotate(main?-.029:.046);
  c.translate(-w/2,-h/2);
  c.shadowBlur=19; c.shadowOffsetX=5;c.shadowOffsetY=14; c.shadowColor="#51372053";
  c.fillStyle="#fffdfa";c.fillRect(0,0,w,h);
  c.shadowColor="transparent";
  c.drawImage(photo,pad,pad,iw,ih);
  text(c,label,w/2,h-foot*.315,w-2*pad,'italic '+(main?43:33)+'px Georgia,serif',navy,"center");
  // Two short pieces of translucent tape with torn ends.
  for(const side of [-1,1]) {
    const a=Math.min(w*.205,main?138:87),t=main?21:14;
    c.save();c.translate(w/2+w*side*.267,1);c.rotate(side*.029);
    c.scale(a/100,t/20);
    fill(c,"#f9bd56af","M-100 -20H100L96 -12L101 -7L98 0L100 7L97 15L100 20H-100L-97 11L-101 3L-98 -6Z");
    c.fillStyle="#fff8d677";c.fillRect(-91,-12,184,3);
    c.restore();
  }
  c.restore();
}

// An empty paper pocket is honest when storage has lost a negative.
function pocket(c:Pen,[x,y,w,h]:Area,label:string) {
  c.save(); c.translate(x+w/2,y+h/2);
  const a=w*.429,b=h*.38;
  c.fillStyle="#936c4015";c.fillRect(-a,-b,2*a,2*b);
  for(const f of [-1,1])for(const g of [-1,1]) {
    c.save();c.scale(f,g);c.translate(-a,-b);fill(c,navy,"M-10 -10H78L-10 78Z");c.restore();
  }
  star(c,0,-56,38,marigold);
  text(c,label,0,48,a*1.7,"italic 52px Georgia,serif",graphite,"center");
  c.restore();
}

function note(c:Pen,id:PrintId,lang:Lang,[x,y,w,h]:Area) {
  const message=memories[id][quotation[id]].message[lang], ink=dyes[id].ink;
  c.save();c.translate(x,y);c.rotate(-.009);
  text(c,"“",0,141,103,"bold 164px Georgia,serif",ink);
  const size=w>1150?52:45, leading=size*1.29, width=w-132;
  c.font="italic "+size+"px Georgia,serif";
  const lines:string[]=[];
  let row="";
  for(const word of message.split(" ")) {
    const next=row?row+" "+word:word;
    if (row && c.measureText(next).width>width) { lines.push(row);row=word; }
    else row=next;
  }
  lines.push(row);
  const step=Math.min(leading,(h-93)/lines.length);
  for(let i=0;i<lines.length;i++) {
    const base=step*(i+1);
    c.fillStyle="#31539344"; c.fillRect(105,base+13,width,2);
    text(c,lines[i],105,base,width,"italic "+size+"px Georgia,serif",navy);
  }
  sign(c,w-327,h-28,270,lang);
  c.restore();
}

/** One 4:3 landscape album leaf. A tall family picture takes the full
 * height and moves the handwritten memory to the facing column. */
export function album(c:Pen,id:PrintId,lang:Lang,trip:Trip,portrait?:HTMLImageElement,other?:HTMLImageElement,window=false) {
  const wide=!portrait || portrait.naturalWidth/portrait.naturalHeight>=1.23;
  const first:Area=wide?[185,326,1400,914]:[182,344,984,1318];
  const second:Area=wide?[1654,349,641,590]:[1234,355,661,556];
  const {ink,wash}=dyes[id],gift=trip.gift??0;
  const es=lang==="es";
  page(c,id,lang);
  // Printed sunbursts on the mounting paper peek through behind the
  // corners of the photographs. The individual leaves have matching inks.
  const slim=portrait && portrait.naturalWidth/portrait.naturalHeight<.68;
  if (slim) {
    c.fillStyle=wash;
    c.fillRect(first[0]+24,first[1]+102,first[2]-48,first[3]-204);
    star(c,first[0]+62,first[1]+first[3]-149,76,ink);
    star(c,first[0]+first[2]-36,first[1]+132,43,marigold);
  }
  const cx=second[0]+second[2]/2,cy=second[1]+second[3]/2;
  dot(c,cx,cy,276,marigold);
  c.fillStyle=paper;
  for(let j=0;j<9;j++) c.fillRect(cx-280,cy+j*29,560,4+j*1.5);
  const label=(es?"Mamá y yo":"Mom and me")+"   ·   "+stops[id][lang];
  if (portrait) photograph(c,portrait,first,label,true);
  else pocket(c,first,es?"Aquí, contigo.":"Right here, with you.");
  if (other) photograph(c,other,second,window ?
    (es?"Mamá":"Mom")+"   ·   "+familyNames.cab[lang] : jobs[id].title[lang],false);
  else pocket(c,second,jobs[id].contact);
  const stampX=wide?1779:2127,stampY=wide?1120:548;
  stamp(c,stampX,stampY,wide?125:138,id,gift);
  const a=wide?1938:2127,b=wide?1097:765,align=wide?"left":"center";
  text(c,es?"DE RECUERDO":"KEEPSAKE",a,b,319,bold(32),graphite,align);
  text(c,keepsakes[id][gift][lang],a,b+65,wide?383:361,title(54),ink,align);
  if(wide) {
    note(c,id,lang,[197,1324,1384,346]);
    ticket(c,1976,1500,684);
  } else {
    note(c,id,lang,[1227,968,1071,325]);
    ticket(c,1769,1533,804);
  }
}
