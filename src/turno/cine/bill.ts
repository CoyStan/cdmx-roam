import type { Lang } from "../../core/types";
import { drawFilm, type FilmStyle } from "./film";
import { sleeve, usher, walker } from "./film-cast";
import { camera } from "./film-stage";
import { Ink, tau } from "./film-ink";
import { label, signature, title } from "./bill-type";

export type Bill={
  style:FilmStyle;
  cut:"ticket"|"wink"|"camera";
  clean:boolean;
  gift:boolean;
  lang:Lang;
  editor?:string;
};

const stock="#ffe9b8", red="#b42d21", dark="#172d34", honey="#ffb737", pen="#283b8f";
const frames={ticket:.17,wink:.729,camera:.867};
function sheet(width:number,height:number) {
  const page=document.createElement("canvas");
  page.width=width;page.height=height;
  return page;
}
function print(page:HTMLCanvasElement,b:Bill) {
  // The export is read back immediately. Keep these short-lived sheets
  // on the CPU so replaying a print cannot switch GPU raster paths.
  const c=page.getContext("2d",{alpha:false,willReadFrequently:true})!;
  c.lineJoin=c.lineCap="round";
  const d=new Ink(c,b.style);
  d.box(0,0,page.width,page.height,stock);
  return d;
}

function copy(b:Bill) {
  const en=b.lang==="en";
  return {
    venue:en?"OUTSIDE CINE ÓPERA":"FRENTE AL CINE ÓPERA",
    series:en?"KEEP IT ROLLING":"FUNCIÓN CORRIDA",
    names:en?"Grandma · Maru Cruz · Uncle Memo":"Abuela · Maru Cruz · Tío Memo",
    lead:en?"TWO ON":"DOS",
    tail:en?"ONE TICKET":"CON UNO",
    art:b.style==="paper"?(en?"Paper puppets":"Títeres de papel"):(en?"Drawings":"Dibujos"),
    artists:b.style==="paper"?"Beba":en?"The kids of Santo Domingo":"Niñas y niños de Santo Domingo",
  };
}

// A little scalloped ink seal on the clean print only.
function seal(d:Ink,x:number,y:number,r:number,en:boolean) {
  d.at(x,y,r/100,-.17);
  for(let j=0;j<24;j++) d.dot(90*Math.sin(tau*j/24),90*Math.cos(tau*j/24),13,red);
  d.dot(0,0,94,red);d.dot(0,0,87,stock);d.dot(0,0,82,red);
  d.star(0,-57,12,honey);d.star(0,57,12,honey);
  label(d,en?"PERFECT":"TOMA",0,-4,128,37,stock,900);
  label(d,en?"TAKE":"PERFECTA",0,31,135,32,stock,900);
  d.end();
}

function wings(d:Ink,x:number,y:number,w:number,colour:string) {
  for(const side of [-1,1]) {
    d.at(x,y,1,0,side);
    for(let j=-2;j<=2;j++) d.box(w-Math.abs(j)*6,j*8-2,36+6*Math.abs(j),4,colour);
    d.end();
  }
}

// The lobby poster uses a larger cutout of the chosen scene. Faces and
// the title stay legible when reduced to a door in the street view.
function portrait(d:Ink,cut:Bill["cut"]) {
  const {c,p}=d;
  c.save();c.beginPath();c.rect(16,292,480,330);c.clip();
  d.box(16,292,480,330,p.sky);
  for(let i=0;i<19;i++) {
    d.at(255,535,1,i*tau/19);
    d.shape("M0 0L-31 -357H31Z",p.light); d.end();
  }
  if(cut==="wink") {
    usher(d,304,515,2.39,-.43,1,1,-.13);
    for(const [w,col] of [[22,p.ink],[15,p.velvet],[4,p.gold]] as const)
      d.curve(86,437,193,672,485,691,w,col);
    sleeve(d,187,628,96,567,87,442,63);
    d.star(123,388,26,p.cream,.24);
    d.star(67,362,14,p.ink,-.14);
  } else if(cut==="ticket") {
    walker(d,349,713,1.50,false,.71,.13,0);
    walker(d,123,700,1.26,true,.43,.23,0);
    d.star(68,363,22,p.cream,.26);d.star(108,326,9,p.ink);
  } else {
    walker(d,166,741,1.56,true,.18,.06,0,false,.89);
    camera(d,312,486,1.63,-.15);
    d.star(380,387,39,p.ink,.24);d.star(380,387,27,p.cream,.24);
    d.star(444,426,16,p.cream,-.23);
  }
  c.restore();
}

export function playbill(b:Bill):HTMLCanvasElement {
  const page=sheet(512,768), d=print(page,b), t=copy(b), en=b.lang==="en";
  d.box(8,8,496,752,dark);
  d.box(16,56,480,236,stock);
  wings(d,256,32,136,honey);
  label(d,t.series,256,41,225,23,stock,870);
  title(d,t.lead,en?88:113,70,en?334:284,105,red,dark);
  title(d,t.tail,36,190,437,85,dark,honey);
  for(const s of [-1,1]) {
    d.at(256,0,1,0,s);
    d.star(204,122,en?16:25,red);
    d.star(204,84,6,dark);d.star(204,160,6,dark);d.end();
  }
  portrait(d,b.cut);
  d.box(16,619,480,48,honey);
  label(d,t.names,b.gift?267:256,652,b.gift?380:430,25,dark,820);
  label(d,t.venue,256,706,448,30,stock,890);
  wings(d,256,733,98,honey);
  label(d,b.editor??"SAN RAFAEL",256,741,175,22,honey,810);
  if(b.clean) seal(d,443,565,44,en);
  if(b.gift) {
    // Two cancellation punches, in the same stock as the named pair.
    for(const x of [32,52]) d.dot(x,644,6,red);
  }
  patina(d);
  return page;
}

function stub(d:Ink,b:Bill,second:boolean) {
  const en=b.lang==="en", fill=second?honey:stock;
  d.at(1513,second?681:30);
  d.box(17,0,480,574,dark);d.box(23,6,468,562,fill);
  d.box(33,16,448,73,dark);
  label(d,"CINE ÓPERA",257,68,371,53,fill,900);
  label(d,en?"SAN RAFAEL  /  ROW 07":"SAN RAFAEL  /  FILA 07",257,140,407,33,dark,710);
  label(d,second?"05":"04",257,342,330,242,red,900);
  for(const x of [62,452]) d.star(x,254,16,dark);
  for(let x=56;x<466;x+=21) d.box(x,379,12,3,dark);
  signature(d,second,96,497,1.25,b.gift?pen:dark);
  if(b.gift) {
    d.at(449,486,.72,-.28);
    d.shape("M0 19Q-35 -10 -17 -19Q-6 -22 0 -10Q8 -25 20 -17Q35 -4 0 19",red);
    d.end();
  }
  d.end();
}

function pair(d:Ink,b:Bill) {
  const {c}=d;
  d.box(1496,0,552,1300,honey);
  d.box(1496,0,552,671,stock);
  stub(d,b,false);
  stub(d,b,true);
  // Only the seat pair is torn apart. Keep the long edge perforated
  // for tearing both away from the programme after the screening.
  c.beginPath();
  for(let i=0;i<=80;i++) {
    const x=1496+i*7, y=662-i*.56+((i*47)%13)-6;
    if(i) c.lineTo(x,y); else c.moveTo(x,y);
  }
  c.strokeStyle=dark;c.lineWidth=12;c.stroke();
  c.lineTo(2056,672);c.lineTo(1496,672);c.closePath();
  c.fillStyle=honey;c.fill();
  for(let j=0;j<52;j++) d.dot(1496,12+j*25,5,dark);
}

function patina(d:Ink) {
  const c=d.c;
  c.save();c.scale(c.canvas.width/800,c.canvas.height/450);
  new Ink(c,"paper").surface();
  c.restore();
}

export function programme(b:Bill):HTMLCanvasElement {
  const page=sheet(2048,1300), d=print(page,b), t=copy(b), en=b.lang==="en";
  d.box(0,0,1496,90,dark);
  label(d,t.series,49,64,554,50,honey,900,"left");
  label(d,t.venue,1441,62,760,42,stock,740,"right");
  title(d,t.lead+" "+t.tail,55,117,1371,180,red,dark);
  const still=sheet(1376,774);
  drawFilm(still.getContext("2d",{alpha:false,willReadFrequently:true})!,frames[b.cut],b.style);
  d.box(53,326,1390,788,dark);
  d.c.drawImage(still,60,333);
  still.width=still.height=0;
  d.star(81,1163,20,red);
  label(d,t.names,123,1184,b.gift?904:1250,b.gift?58:64,dark,880,"left");
  if(b.gift) {
    d.at(1246,1176,1,-.04);
    d.c.fillStyle=pen;d.c.textAlign="center";
    d.c.font="italic bold 33px Georgia,serif";
    d.c.fillText(en?"Two tickets this time.":"Esta vez, dos boletos.",0,0,355);
    d.curve(-136,12,23,1,187,15,3,pen);
    d.end();
  }
  d.box(57,1208,1376,3,red);
  const credits=[
    [en?"Editing":"Montaje",b.editor??"Lente de la Roma",60,434],
    [en?"Projection":"Proyección","Beto",536,261],
    [t.art,t.artists,835,600],
  ] as const;
  for(const [role,name,x,w] of credits) {
    d.c.font="650 32px Archivo,Arial,sans-serif";
    const offset=Math.min(w*.72,d.c.measureText(role).width+28);
    label(d,role,x,1265,offset-24,32,red,650,"left");
    label(d,name,x+offset,1265,w-offset,36,dark,850,"left");
  }
  pair(d,b);
  if(b.clean) seal(d,1497,645,93,en);
  patina(d);
  return page;
}
