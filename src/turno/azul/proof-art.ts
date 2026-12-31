import type { Lang } from "../../core/types";
import type { Way } from "./save";

type Pen = CanvasRenderingContext2D;
const navy="#0e315b", blue="#154ca5", orange="#e74e26", cream="#fff0cc", sun="#ffc749";
const headline=(size:number)=>`italic 900 ${size}px Turno,sans-serif`;
const label=(size:number)=>`600 ${size}px "Barlow Condensed",sans-serif`;

function fill(c:Pen,ink:string,d:string) {
  c.fillStyle=ink;
  c.fill(new Path2D(d));
}
function disc(c:Pen,x:number,y:number,r:number,ink:string) {
  c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fillStyle=ink; c.fill();
}
function star(c:Pen,x:number,y:number,s:number,ink:string) {
  c.save(); c.translate(x,y); c.scale(s,s);
  fill(c,ink,"M0 -1Q.09 -.09 .83 0Q.09 .09 0 1Q-.09 .09 -.83 0Q-.09 -.09 0 -1Z");
  c.restore();
}

// A second impression of the lens moves only if Chelo's orange plate did.
function eye(c:Pen,x:number,y:number,wink:boolean,dark:boolean) {
  const tint=dark?navy:cream;
  disc(c,x,y,33,tint); disc(c,x,y,27,dark?cream:navy);
  disc(c,x+(wink?9:0),y,21,orange); disc(c,x+(wink?9:0),y,13,blue);
  star(c,x,y,10,cream);
}

// Original cut-paper substitute for a negative lost to a storage limit or
// unavailable canvas capture. One folded letter, with the player's chosen
// ending. Its seal sits on the centre of the same frame as the real shot.
function cutPaper(c:Pen,way:Way) {
  const sky=c.createLinearGradient(0,0,0,750);
  sky.addColorStop(0,"#5cc4ce"); sky.addColorStop(.48,"#a5ddd5"); sky.addColorStop(1,"#ffbf70");
  c.fillStyle=sky; c.fillRect(0,0,960,750);
  disc(c,618,214,174,"#ffe090");
  fill(c,"#fff5d1","M0 133H273Q268 112 237 115Q211 39 147 100Q102 78 74 124H0Z"+
    "M768 196H960V164H938Q917 121 861 172Q804 144 768 196Z");
  // A roofline and arcade of the Portal de los Evangelistas.
  fill(c,"#ac5756","M0 273H60V238H183V252H262V220H390V249H597V236H743V283H880V243H960V654H0Z");
  c.fillStyle="#813e4c"; c.fillRect(0,310,960,320);
  for (let i=-1;i<9;i++) {
    const x=121*i+12;
    c.save(); c.translate(x,0);
    c.fillStyle="#eb8e5f"; c.fillRect(0,336,121,285);
    fill(c,"#59304e","M9 620V471A51 51 0 0 1 111 471V620Z");
    fill(c,"#2c3151","M21 620V489A46 46 0 0 1 110 473V620Z");
    c.fillStyle="#ffc57e"; c.fillRect(-2,456,26,11); c.fillRect(-2,328,126,10);
    c.fillRect(21,286,73,8); c.fillStyle="#693348"; c.fillRect(26,286,63,29);
    c.restore();
  }
  c.fillStyle="#ffca7f"; c.fillRect(0,620,960,130);
  fill(c,navy,"M60 654Q480 578 900 654L883 719Q480 779 77 719Z");
  fill(c,"#3e8994","M71 654Q498 595 890 654Q482 701 71 654Z");
  // A distant bronze silhouette and its stone plinth.
  fill(c,"#264e5d","M367 580L396 349L370 321Q357 257 434 233L441 200Q392 145 454 111"+
    "Q493 92 514 140L513 162L531 190L514 192Q513 228 478 215L493 240Q551 243 562 279L539 359L576 579Z");
  disc(c,421,156,24,"#264e5d");
  fill(c,"#366e70","M449 235L461 292L495 239L553 264L513 307L419 286Z"+
    "M454 342L388 582H444L483 361L475 567H547L500 335Z");
  fill(c,"#102d45","M351 548H609V573H636V609H656V657H305V608H326V573H351Z");
  c.fillStyle="#789894"; c.fillRect(324,574,312,5); c.fillRect(305,606,351,8);
  if (way==="air") {
    for (const side of [-1,1]) {
      c.save(); c.translate(480,375); c.scale(side,1);
      fill(c,navy,"M32 17L85 -162L328 -315L269 -207L204 -153L286 -172L190 -56L128 -18L162 -8L65 35Z");
      fill(c,blue,"M28 25L90 -162L328 -315L121 -125L58 10L286 -172L185 -65L83 24Z");
      fill(c,"#5da2ea","M58 11L112 -139L306 -295L155 -111Z");
      fill(c,cream,"M56 11L119 -118L294 -282L121 -103ZM90 5L202 -66L145 -20Z");
      fill(c,"#2c66c0","M41 19L152 164L79 117L31 171L18 31Z");
      star(c,120,-87,23,sun); disc(c,161,-155,6,cream);
      c.restore();
    }
  }
  fill(c,cream,"M384 312L574 315L576 438L384 435Z");
  fill(c,"#f4be72","M384 435L477 356L576 438Z");
  fill(c,orange,"M384 312L480 370L574 315V328L480 389L384 326Z");
  disc(c,480,375,20,"#bb3641"); star(c,480,375,13,sun);
  if (way==="hand") {
    // A cuff and an open, ink-stained palm reach across the basin.
    fill(c,"#ac4333","M919 750L809 533L713 463L640 407L601 334C587 300 550 316 556 350"+
      "L571 424L542 436L424 428L373 401C339 389 322 420 353 447C316 448 326 492 379 508"+
      "C349 523 381 555 429 565Q407 607 535 625L620 649L719 750Z");
    fill(c,"#f29964","M894 750L799 542L696 465L633 417L590 333Q566 307 565 351L586 431"+
      "L547 447L420 438L371 409Q338 401 353 431L414 467L510 481L403 474L357 454"+
      "C324 453 345 486 395 500L486 522L421 516L386 513Q361 531 425 552L511 566L447 564"+
      "Q409 589 532 616L629 640L727 750Z");
    fill(c,"#ffd392","M594 456L486 451L586 472L687 526ZM471 532L524 558L595 562Z");
    fill(c,blue,"M566 355Q554 326 579 329L592 354L578 364ZM352 420Q345 399 370 410L384 419L373 430Z");
    for (const [x,y,r] of [[418,470,4],[411,463,9],[535,574,8],[550,578,3],[590,406,6]])
      disc(c,x,y,r,blue);
    fill(c,navy,"M829 525L589 690L629 750H960V660Z");
    fill(c,blue,"M858 549L621 711L642 750H960V672Z");
    fill(c,sun,"M821 534L593 689L601 707L835 545Z");
    disc(c,730,709,17,cream);
  }
  star(c,127,197,30,cream); star(c,835,112,18,cream);
}

export function cardFront(c:Pen,way:Way,lang:Lang,wink:boolean,still?:HTMLImageElement,second=false) {
  const field=second?sun:navy, face=second?navy:cream, accent=second?orange:sun;
  c.save();
  c.fillStyle=field; c.fillRect(0,0,1350,750);
  c.save(); c.translate(390,0);
  c.beginPath(); c.rect(0,0,960,750); c.clip();
  if (still) {
    const w=still.naturalWidth, h=still.naturalHeight;
    // Preserve the whole central gesture, horizontally ±30% of the short
    // edge. The envelope is the optical centre in both phone orientations.
    const sw=Math.min(w,h*960/750), sh=Math.min(h,w*750/960);
    c.imageSmoothingQuality="high";
    c.drawImage(still,(w-sw)/2,(h-sh)/2,sw,sh,0,0,960,750);
  } else cutPaper(c,way);
  c.restore();
  c.fillStyle=cream; c.fillRect(381,0,9,750);
  eye(c,71,79,wink,second);
  c.fillStyle=face; c.font=headline(43); c.fillText("FOTO ROMA",121,94,225);
  c.fillStyle=accent; c.fillRect(39,141,306,5);
  const es=lang==="es";
  const title=way==="air" ? (es?["POR","AIRE"]:["BY","AIR"]) : (es?["EN","PROPIA","MANO"]:["BY","HAND"]);
  const size=title.length===2?144:105, top=title.length===2?319:267;
  c.fillStyle=face; c.font=headline(size);
  title.forEach((line,i)=>c.fillText(line,34,top+i*size*.94,310));
  c.fillStyle=accent; c.fillRect(40,548,310,5);
  c.fillStyle=face; c.font=label(44); c.fillText("SANTO DOMINGO",40,624,307);
  c.font=label(33); c.fillText(es?"CIUDAD DE MÉXICO":"MEXICO CITY",41,674,270);
  star(c,331,662,17,accent);
  c.restore();
}

function halfCandy(c:Pen) {
  c.save(); c.translate(269,1982); c.rotate(-.146);
  fill(c,"#a9d6ce","M-119 38L-134 12L-117 -3L-124 -34L-99 -40L-90 -67L-58 -66L-25 -88L8 -82"+
    "L35 -99L57 -83L92 -82L100 -56L121 -41L115 -11L140 14L124 36L57 48L0 42L-54 55Z");
  fill(c,"#247e85","M-110 18L-133 12L-113 5ZM-90 -31L-118 -31L-92 -19ZM-63 -62L-84 -61L-65 -48Z"+
    "M-38 -77L-24 -71L-16 -85ZM94 -43L91 -72L76 -58ZM115 -13L95 -2L124 4Z");
  fill(c,"#b96132","M-100 22C-89 -88 82 -97 97 11L93 39L-99 44Z");
  fill(c,"#f1b65f","M-99 18C-89 -90 89 -96 96 11L91 25L76 21L61 26L38 21L14 27L-9 18L-21 23L-42 20L-69 30L-99 22Z");
  fill(c,"#ffe09c","M-87 7C-48 -94 64 -57 77 -27C45 -44 -44 -56 -87 7Z");
  for (let i=0;i<34;i++) {
    const a=i*2.399, x=Math.cos(a)*(15+i*1.88), y=10-Math.abs(Math.sin(a))*(9+1.43*i);
    c.save(); c.translate(x,y); c.rotate(a); c.beginPath();
    c.ellipse(0,0,i%3+3,2.4,0,0,2*Math.PI);
    c.fillStyle=i%3 ? "#d67f39":"#ffebbb"; c.fill(); c.restore();
  }
  for (const [x,y,r] of [[-19,62,7],[10,63,3],[93,67,5],[-106,73,4],[112,59,5]])
    disc(c,x,y,r,"#dd903f");
  c.restore();
}

function dedication(c:Pen,es:boolean) {
  // Pencil on the offcut. The words have their own hand-drawn loops and
  // accent so the keepsake is printable with no external type service.
  const note=es ?
    "M0 68Q12 43 19 9M6 17C61 -9 63 38 13 41"+
    "M71 40C53 23 35 74 59 62L73 43Q66 73 85 55L90 35L88 50Q105 25 111 37"+
    "M140 38C122 22 103 73 128 60L141 41Q134 71 152 56"+
    "M184 36L179 64Q207 13 199 58Q221 19 220 45L220 59Q224 65 236 55"+
    "M266 38C242 24 223 73 253 61L265 44Q258 75 277 53"+
    "M285 35L280 62Q307 14 301 59Q321 19 320 47Q318 68 335 53"+
    "M365 37C343 21 324 77 352 60L366 39Q360 79 385 53M352 26L369 11"+
    "M174 76Q291 66 360 72" :
    "M9 67Q14 44 23 8M7 15Q36 8 62 11M9 41L44 35"+
    "M56 37C35 53 49 77 68 58Q82 31 56 37M90 36L82 61Q106 25 112 39"+
    "M143 69L165 9L175 55L210 7L200 64"+
    "M228 37C205 54 220 78 240 56Q254 30 228 37"+
    "M261 36L256 65Q286 14 278 60Q299 18 299 46Q298 70 316 53"+
    "M139 77Q228 66 311 72";
  c.save(); c.translate(459,1910); c.scale(1.44,1.36); c.rotate(-.027);
  c.lineJoin=c.lineCap="round"; c.strokeStyle="#424d61"; c.lineWidth=3.4; c.stroke(new Path2D(note));
  c.translate(1.4,1.4); c.lineWidth=.9; c.strokeStyle="#414d6c94"; c.stroke(new Path2D(note));
  c.translate(es?414:344,47); c.strokeStyle=orange; c.lineWidth=4.6;
  c.stroke(new Path2D("M4 17C-37 -12 -3 -21 2 -4C20 -26 35 -7 4 17Z"));
  c.restore();
  c.fillStyle=navy; c.font=label(43);
  c.fillText(es?"Gracias por guardarme la cámara.":"Thanks for keeping my camera safe.",459,2055,765);
}

// Two complete strips at 1:1 source resolution. Front and back face the
// same way up when folded along the vertical spine. All marks are outside
// the finished rectangles, including the dashed indicators for the fold.
export function sheetArt(c:Pen,lang:Lang,way:Way,wink:boolean,back:HTMLCanvasElement,shot?:HTMLImageElement) {
  const es=lang==="es";
  c.fillStyle="#fffcf3"; c.fillRect(0,0,3000,2120);
  c.fillStyle=navy; c.font=headline(92);
  c.fillText(es?"La última del rollo":"The last frame",146,146,1070);
  c.fillStyle=orange; c.font=label(37);
  c.fillText("FOTO ROMA   /   ORIZABA, ROMA NORTE",152,200);
  c.save(); c.textAlign="right"; c.fillStyle=navy;
  c.font=label(47); c.fillText(es?"Recorta las dos tiras por las marcas.":"Cut out the two strips at the crop marks.",2848,121,1020);
  c.font=label(41); c.fillText(es?"Dobla por el centro, con las imágenes hacia fuera.":"Fold each strip in half with the artwork facing out.",2848,181,1020);
  c.restore();

  for (const top of [253,1117]) {
    c.save(); c.translate(150,top);
    cardFront(c,way,lang,wink,shot,top>1000);
    c.drawImage(back,1350,0);
    c.restore();
    c.fillStyle=navy;
    for (const [x,s] of [[150,-1],[2850,1]]) for (const [y,t] of [[top,-1],[top+750,1]]) {
      c.fillRect(x+s*11,y-1.5,s*39,3);
      c.fillRect(x-1.5,y+t*11,3,t*30);
    }
    c.fillStyle=orange;
    for(const [y,side] of [[top,-1],[top+750,1]]) {
      for (let i=0;i<3;i++) c.fillRect(1498,y+side*(15+i*13),4,side*7);
      c.beginPath(); c.moveTo(1500,y+side*5);
      c.lineTo(1491,y+side*16); c.lineTo(1509,y+side*16); c.fill();
    }
  }
  c.save(); c.textAlign="center"; c.fillStyle=orange; c.font=label(37);
  c.fillText(es?"DOBLEZ":"FOLD",1500,165);
  c.restore();
  halfCandy(c); dedication(c,es);
  c.textAlign="right"; c.fillStyle=navy; c.font=headline(54);
  c.fillText("Impresos Chelo",2849,1984);
  c.font=label(37);
  c.fillText("PORTAL DE LOS EVANGELISTAS    /    SANTO DOMINGO, CDMX",2849,2043,982);
}
