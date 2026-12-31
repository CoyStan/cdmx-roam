import { avatar, orangeJacket } from "../../core/config";

type Brush=CanvasRenderingContext2D;
const ink="#211c3b",cream="#fff0c6",gold="#ffca27",pink="#e23d70",aqua="#38cabc",red="#df4224";
const tau=Math.PI*2;

export function pen(c:Brush,blue:boolean) {
  const line=blue?"#293964":ink;
  function shape(d:string,color?:string,width=4,stroke=line) {
    const p=new Path2D(d);
    if(color) { c.fillStyle=color;c.fill(p); }
    if(width) { c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p); }
  }
  function oval(x:number,y:number,w:number,h:number,tint:string,width=0,stroke=line) {
    c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
    c.fillStyle=tint;c.fill();
    if(width) { c.lineWidth=width;c.strokeStyle=stroke;c.stroke(); }
  }
  function type(word:string,x:number,y:number,w:number,h:number,tint:string,outline=0) {
    c.save();c.translate(x,y);c.textAlign="left";c.textBaseline="alphabetic";
    c.font="900 "+h+"px Turno, Impact, Arial, sans-serif";
    c.scale(w/Math.max(1,c.measureText(word).width),1);
    if(outline) { c.strokeStyle=line;c.lineWidth=outline;c.strokeText(word,0,0); }
    c.fillStyle=tint;c.fillText(word,0,0);
    c.restore();
  }
  return {shape,oval,type,line};
}

function photographers(c:Brush,blue:boolean) {
  const {shape,oval,line}=pen(c,blue);
  const face=blue?"#ffc99a":"#ffa564",shadow=blue?"#e38762":"#d3654e";
  const jacket=orangeJacket?"#eb6428":blue?"#65759b":"#40465f";
  // Low camera, overshirt, the large forelock of the player on foot.
  if(avatar==="estudiante") {
    shape("M76 149Q42 158 43 211Q47 242 23 250Q38 258 50 254L38 279Q80 294 107 236Z",line);
    shape("M64 174Q52 222 76 243M48 240Q52 255 44 269",undefined,3,"#867594");
  }
  shape("M93 228L142 219 146 258 113 299 74 262Z",face,6);
  shape("M86 243Q124 266 143 238L142 216 105 219Z",shadow,0);
  shape("M69 248Q20 253 8 311L-10 463H194L184 322Q182 273 144 251L116 275Z",jacket,7);
  shape("M81 254Q114 278 145 253L152 393 111 390Z",cream);
  shape("M81 245L57 267 84 272 74 293 116 348Z M147 246L151 331 164 280 152 276 163 266Z",jacket);
  shape("M56 267L86 348M161 277L131 352",undefined,7);
  c.save();c.translate(96,364);c.rotate(.14);
  shape("M-39 -24H-21L-17 -32H5L9 -24H36V21H-39Z",line);
  shape("M-36 -21H33V-12H-36Z",cream,0);
  oval(3,0,18,18,cream);oval(3,0,14,14,line);oval(8,-4,4,4,aqua);
  oval(-26,0,4,4,gold);c.restore();
  // Look to the side. A raised brow, rain in the hair, a grin.
  shape("M61 157Q81 109 151 134Q184 142 177 191L191 206 174 210Q168 250 136 246Q98 242 79 209Q64 220 55 199Q49 188 63 181Z",face,6);
  shape("M74 205Q94 208 94 173L132 147 76 152Z M86 211Q114 234 151 242Q115 253 86 211",shadow,0);
  const long=avatar==="estudiante";
  shape(long ?
    "M81 194Q74 175 53 182Q40 124 91 115Q154 90 186 140L154 136Q133 165 91 172L98 207Z":
    "M78 194Q70 174 56 184Q39 163 56 144L41 136 74 133Q59 122 75 102Q91 125 137 109L167 101 158 117 191 114Q184 152 120 152L98 147Q106 161 83 170L88 194Z",line);
  shape("M69 153Q83 128 121 130M104 143Q136 143 157 128",undefined,4,"#78728f");
  shape("M108 173Q121 162 134 167M153 164L166 166",undefined,6);
  oval(126,185,5,8,line);oval(162,182,4,7,line);
  oval(104,199,11,5,shadow);
  shape("M127 211Q142 219 159 208Q144 239 127 211Z",cream,3);
  shape("M53 301Q29 319 76 338L154 331 155 299 82 306",jacket,6);
  shape("M142 299L168 294 176 331 151 337Z",jacket);
  oval(155,314,3.5,3.5,gold);
  // Memo on the far side, still wearing his glasses and grease pencil.
  shape("M256 329Q244 253 286 222L364 216Q435 223 455 318Z",blue?"#8dc4e7":"#297cba",7);
  shape("M296 223L307 268 321 240 342 258 359 226 345 215Z",cream);
  shape("M321 242V285M368 256L406 253 408 274",undefined,3);
  shape("M274 159Q284 114 342 124Q383 131 380 166Q398 162 393 180Q389 197 376 195Q367 233 332 232Q288 236 276 202L258 191 270 181Z",face,6);
  shape("M368 170Q384 231 317 229Q359 223 354 180Z",shadow,0);
  shape("M266 149Q254 139 272 128Q265 106 294 110Q309 86 332 106Q359 91 361 116Q395 99 384 129Q402 144 380 169L365 182 358 147Q321 123 266 149Z","#fff7da",5);
  shape("M286 138Q316 114 331 127M355 126Q376 122 376 137",undefined,3,"#8390b3");
  shape("M348 173L393 151 406 151 395 158 352 179Z",gold,2);
  for(const x of [283,331]) {
    oval(x,171,19,16,cream,5,"#94213c");oval(x-4,173,4,6,line);
  }
  shape("M302 169Q309 164 312 169M349 165L375 162",undefined,4,"#94213c");
  shape("M303 205Q314 222 331 206",undefined,5);
  shape("M286 204Q303 185 311 195Q321 184 342 203Q324 211 312 202Q299 209 286 204Z",cream,3);
  shape("M381 256Q394 284 377 282L326 258 347 231 387 241","#2e84bf",5);
}

function corners(c:Brush,blue:boolean) {
  const {shape,oval,line}=pen(c,blue);
  const face=blue?"#ffc99a":"#ffa564";
  // The same red stripes, navy binding, gold stitching and brass eyelets
  // as the physical prop. Both thumbs close over the edge of the sheet.
  shape("M177 301L328 238 496 248 496 491 9 491Z",cream,6);
  for(const d of [
    "M181 303L206 292 113 484H34Z",
    "M227 284L252 273 236 484H161Z",
    "M273 265L295 255 352 484H287Z",
    "M316 246L334 243 472 484H402Z",
    "M359 243L389 244 500 363V443Z",
  ])shape(d,blue?"#f36b53":red,0);
  shape("M16 475L174 297 328 232 490 241 490 258 330 249 184 312 43 488Z",line,3);
  c.setLineDash([5,5]);
  shape("M28 477L179 305 329 241 478 250",undefined,2,gold);c.setLineDash([]);
  for(const [x,y] of [[183,305],[330,241]]) {
    oval(x,y,11,11,gold,3);oval(x,y,5,5,line);
  }
  shape("M165 299Q172 281 193 278Q212 273 214 287L212 300Q207 308 200 300L197 293 191 303Q206 310 195 317Q180 323 172 325Z",face,5);
  shape("M342 236Q324 215 307 225Q285 238 298 249L309 260Q318 266 320 256L313 246 321 242Q333 257 339 251Z",face,4);
  shape("M198 269L195 249 M211 273L223 251 M219 279L237 269",undefined,4);
  // The masked alley cat from the children's paperbacks has borrowed
  // a dry spot on the page. A tiny drawing inside their drawing.
  c.save();c.translate(366,376);c.rotate(.13);c.scale(.91,.91);
  shape("M-103 -18L-80 -34 -76 -66 -53 -60 -33 -84 -12 -66 11 -89 27 -66 62 -81 62 -52 89 -47 75 -19 101 2 72 16 83 42 47 45 42 66 12 57 -19 67 -26 49 -63 62 -62 33 -93 25 -70 5Z",gold,4);
  shape("M-47 -46L-18 -29H19L49 -51 46 1Q1 54 -44 3Z",line,3);
  shape("M-48 -19H49L41 -1H-43Z",pink,0);
  for(const x of [-18,18])oval(x,-11,6,7,cream);
  oval(0,3,6,4,gold);
  shape("M-66 -1L-34 5 -64 10M66 -1L34 5 64 10",undefined,3);
  c.restore();
}

/** Shared between the print hanging in the street and the take-home comic. */
export function drawCorner(c:Brush,x:number,y:number,w:number,h:number,blue:boolean) {
  const {type,shape,oval,line}=pen(c,blue);
  c.save();c.translate(x,y);c.scale(w/480,h/480);
  c.lineJoin=c.lineCap="round";
  c.fillStyle=blue?"#fff8dc":cream;c.fillRect(0,0,480,480);
  c.save();c.beginPath();c.rect(17,82,446,379);c.clip();
  c.fillStyle=blue?"#fff8dc":"#53c0d7";c.fillRect(0,0,480,480);
  if(blue) {
    for(let j=0;j<23;j++) { c.fillStyle="#9bbdda";c.fillRect(0,90+18*j,480,1); }
    c.fillStyle="#e59a97";c.fillRect(46,0,2,480);
  } else {
    for(let j=0;j<26;j++)for(let i=0;i<46;i++)oval(14+i*10+5*(j%2),84+j*10,1.55,1.55,"#257caa");
  }
  for(const [i,color] of [pink,gold,aqua].entries()) {
    c.beginPath();c.arc(242,261,208-i*18,Math.PI,tau);c.strokeStyle=color;c.lineWidth=18;c.stroke();
  }
  for(let j=0;j<19;j++) {
    const base=238+((j*19)%73),a=24*j;
    c.fillStyle=blue?"#b1c6d1":"#4660a1";c.fillRect(a,base,24,130);
    for(const dx of [4,15]) { c.fillStyle=j%2?gold:cream;c.fillRect(a+dx,base+10,5,11); }
  }
  for(let i=0;i<30;i++) {
    const a=(i*97)%480,b=78+(i*31)%245;
    shape("M"+a+" "+b+"l-10 17",undefined,2.3,blue?"#6996cf":cream);
  }
  photographers(c,blue);corners(c,blue);
  if(blue) {
    // Wax pencil streaks and a dry second pass of the outline.
    for(let j=0;j<334;j++) {
      const a=(79*j)%501,b=82+(53*j)%379;
      shape("M"+a+" "+b+"l23 -11",undefined,.6+(j%4)*.56,"#fff5c955");
    }
  }
  c.restore();
  c.strokeStyle=line;c.lineWidth=6;c.strokeRect(17,82,446,379);
  shape("M14 18L466 11 464 76 14 80Z",blue?"#2059ae":red,5);
  c.save();c.transform(1,-.013,-.096,1,0,0);
  type("LA",35,44,55,29,gold);type("OTRA",33,70,59,30,cream);
  type("ESQUINA",106,72,336,61,line,5);
  type("ESQUINA",103,68,336,61,gold);
  c.restore();
  c.restore();
}
