import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace, TubeGeometry, Vector3,
} from "three";

type Pen=CanvasRenderingContext2D;
const cream="#ffebc5", milk="#fff6dc", ink="#283442", green="#194b51", gold="#f8ad41";
const rose="#dc3674", blush="#ff78a0", wine="#8d3053";
function shape(c:Pen,d:string,colour:string) {
  c.fillStyle=colour;c.fill(new Path2D(d));
}
function line(c:Pen,d:string,colour:string,w:number) {
  c.strokeStyle=colour;c.lineWidth=w;c.stroke(new Path2D(d));
}
function dot(c:Pen,x:number,y:number,r:number,colour:string) {
  c.fillStyle=colour;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
}
function rect(c:Pen,x:number,y:number,w:number,h:number,colour:string) {
  c.fillStyle=colour;c.fillRect(x,y,w,h);
}

// The two little cupolas, copper ribs and great glazed arch of Bellas Artes.
function palace(c:Pen) {
  const stone="#e5b98d",window="#386069",shadow="#9f7568";
  rect(c,0,0,600,395,"#5ba1ab");
  shape(c,"M0 146Q49 99 161 118Q187 84 228 99Q271 68 335 101L600 75V326H0Z","#a0c6bb");
  shape(c,"M164 67Q170 48 207 52Q226 23 254 47Q264 40 281 57H339L259 67Z M467 90Q507 64 536 78Q570 33 600 53V91Z",cream);
  line(c,"M121 84H230M218 76H290M474 98H576","#ffe1a2",3);
  rect(c,228,202,372,66,stone);
  rect(c,253,152,303,103,cream);
  for(const x of [279,524]) {
    dot(c,x,159,24,gold);rect(c,x-29,159,58,48,cream);
    line(c,"M"+x+" 135v-7",green,2);
    dot(c,x,152,13,window);rect(c,x-14,153,28,12,cream);
  }
  c.save();c.translate(402,0);
  line(c,"M0 52V28 M-7 41H7",green,3);
  dot(c,0,30,3,gold);
  shape(c,"M-16 54L-10 40Q0 34 10 40L16 54Z",cream);
  shape(c,"M-79 134Q-72 62-14 48H14Q72 62 79 134Z","#ce572d");
  shape(c,"M-73 109Q-61 61-14 48H14Q54 62 68 107Q0 91-73 109Z",gold);
  shape(c,"M-63 88Q-43 52-14 48H9Q-16 56-29 78Z","#ffdc7e");
  for(const k of [-1,-.53,0,.53,1]) {
    line(c,"M"+(k*11)+" 49Q"+(k*55)+" 64 "+(k*67)+" 130","#754e3d",2.8);
  }
  rect(c,-86,125,172,119,stone);
  rect(c,-82,130,164,111,cream);
  rect(c,-87,122,174,7,milk);
  for(const s of [-1,1]) {
    c.save();c.scale(s,1);
    rect(c,74,154,87,87,cream);
    rect(c,70,153,94,6,milk);
    rect(c,70,199,94,6,stone);
    for(const x of [89,112,135]) {
      rect(c,x,172,14,24,window);dot(c,x+7,172,7,window);
      rect(c,x,218,15,27,shadow);dot(c,x+7.5,218,7.5,shadow);
      rect(c,x-7,161,3,37,stone);
    }
    rect(c,61,139,10,102,stone);rect(c,57,136,7,107,milk);
    rect(c,73,142,4,97,stone);
    c.restore();
  }
  shape(c,"M-56 249V158A56 56 0 0 1 56 158V249Z",milk);
  shape(c,"M-46 247V158A46 46 0 0 1 46 158V247Z",window);
  shape(c,"M-42 190L1 113Q21 117 27 125L-8 190Z","#658388");
  for(let x=-32;x<=32;x+=16)rect(c,x,116+.009*x*x,3,109,ink);
  rect(c,-51,194,101,8,cream);
  rect(c,-47,203,95,5,stone);
  c.restore();
  // Jacaranda shade on the near side of the avenue.
  for(const [x,y,r] of [[15,72,72],[111,16,60],[45,149,47],[17,204,54],[574,191,39]]) {
    dot(c,x,y,r,green);
    for(let i=0;i<14;i++)dot(c,x+r*.8*Math.cos(i*3.7),y+r*.8*Math.sin(i*3.7),r*(.15+.11*(i%3)),
      ["#614666","#a87089","#92678a","#355962"][i%4]);
  }
  line(c,"M0 33Q49 64 72 161M17 77L131 26M7 125L52 89",ink,10);
  line(c,"M8 44L46 77M65 56L93 45","#c89394",3);
}

function taxi(c:Pen) {
  // The cab sweeps out of frame. A sliver of its front door catches the sun.
  shape(c,"M0 327L235 303L339 227Q358 215 431 214L600 216V397H0Z",rose);
  shape(c,"M229 317L350 228L556 224L576 328Z",ink);
  shape(c,"M256 309L351 235H404L362 314Z M394 313L431 235H545L555 320Z","#305866");
  shape(c,"M272 300L355 239L390 238L369 259Q328 261 272 300Z M435 236H540L546 260L417 280Z","#7da4a2");
  shape(c,"M465 240H491L443 309H417Z M509 239H517L464 314H455Z","#a2c3af");
  line(c,"M198 318L337 227Q361 210 558 218L598 219",blush,9);
  line(c,"M296 258L342 225Q369 214 489 216",milk,3);
  line(c,"M403 229L367 316M429 230L393 316M548 231L560 320",rose,6);
  line(c,"M276 315L598 329",ink,7);
  line(c,"M263 316L598 330",cream,2);
  shape(c,"M288 357L600 374V397H254Z",cream);
  line(c,"M280 363L582 381",milk,5);
  line(c,"M378 328L371 398M562 331L571 398",wine,2);
  line(c,"M488 345L532 347",wine,8);
  line(c,"M490 343L530 345",cream,3);
  // Hand-lettered roof lamp.
  shape(c,"M461 219L471 189L533 190L542 219Z",ink);
  shape(c,"M464 215L473 191H530L535 215Z","#ffd887");
  line(c,"M479 197H489M484 197V209M492 209L497 197L502 209M494 205H501M506 197L514 209M506 209L514 197M521 197V209",ink,3);

  // Lola is a fingertip high, with her camera pressed to one eye.
  line(c,"M424 324L403 305L382 305",ink,13);
  line(c,"M424 321L403 303",blush,4);
  c.save();c.translate(366,284);c.rotate(-.081);
  const glass="M-40-20Q-10-29 36-21Q52-19 48 4Q45 22 35 23Q0 28-39 19Q-57 14-48-9Q-46-17-40-20Z";
  line(c,glass,ink,12);line(c,glass,cream,5);shape(c,glass,"#83b5af");
  shape(c,"M-32 18Q-23 5-10 5Q7 4 15 21L-5 22Z","#087d78");
  line(c,"M-22 14L9 17",milk,2);
  dot(c,-13,-14,8,"#8c4635");dot(c,-9,-5,13,"#743739");dot(c,-7,-3,10,"#ef985e");
  shape(c,"M-18-4Q-8-4-5-13L1-8L-7-17L-20-12Z","#763735");
  dot(c,-2,-5,1.5,ink);
  line(c,"M-6 1Q-4 4-1 1",milk,1.8);
  rect(c,-28,-9,20,14,ink);dot(c,-18,-2,5,cream);dot(c,-18,-2,3,ink);
  dot(c,-28,-2,3,"#ffb768");
  line(c,"M19-17L7 6M27-17L20-4",milk,2);
  c.restore();
}

function portrait(c:Pen) {
  const skin="#d77a4e",lit="#f5ad70",shade="#9c493d",hair="#38333b",silver="#bfafa4";
  // Her shoulder has just come up as she turns towards the photographer.
  shape(c,"M-15 401L12 348Q29 314 93 305L142 267L203 265L289 310Q327 326 343 397Z","#474664");
  shape(c,"M-8 399L34 336Q64 315 112 299L211 270L278 311Q312 321 325 403Z",cream);
  shape(c,"M74 399Q89 361 122 316L101 300L44 323L26 404Z","#c78c68");
  shape(c,"M102 272L127 225L196 250L208 294L243 310Q203 370 122 323L92 305Z",skin);
  shape(c,"M110 281L133 236L190 258L202 296L224 301Q184 328 150 303Z",shade);
  shape(c,"M84 295Q143 352 224 301L254 322Q186 375 93 320Z",ink);
  line(c,"M88 302Q160 363 236 313",gold,3);
  line(c,"M102 320Q159 364 210 340",milk,6);
  shape(c,"M-4 396L9 338L62 308L94 300L134 398Z",green);
  for(let i=0;i<4;i++)line(c,"M"+(29+18*i)+" 329l17 71",i%2?gold:"#45978c",5);
  shape(c,"M269 304Q272 345 239 398H288Q318 346 269 304Z","#b87460");

  c.save();c.translate(164,202);c.rotate(-.198);
  // Two displaced wisps at the edges mimic movement during the exposure.
  line(c,"M-116 21Q-168-144-2-131M-140-42Q-122-97-83-115","#e3af92",5);
  shape(c,"M-66 75Q-129 60-113 11Q-143-25-106-58Q-112-102-62-110Q-20-153 34-111Q91-115 87-58Q117-34 84 25L52 13L-28 23L-16 93Q-61 104-81 74Z",hair);
  shape(c,"M-108-30Q-128-77-61-105Q-7-137 37-104Q-42-84-53-36L-74 31L-89 7Q-97-40-78-58Q-100-47-108-30Z","#74636b");
  shape(c,"M-95-62Q-32-144 24-106Q-15-103-56-59Q-77-41-79 7Q-90-38-45-83Z",silver);
  line(c,"M-111-47Q-87-98-30-108M-102 33Q-96 54-73 57M60-96Q94-80 85-53",silver,3);
  // A sunlit cheek against the shaded side of her face.
  shape(c,"M-61-23Q-58-91 15-86Q84-92 83-24Q79-9 91 12Q90 54 62 75Q42 98 17 93Q-14 88-50 48Q-84 36-61-23Z",skin);
  shape(c,"M-27-22Q-3-61 31-78Q70-88 79-41Q81-22 77-13L88 14Q90 52 55 74Q20 100 1 63Q-30 36-27-22Z",lit);
  shape(c,"M-83-21Q-42-136 56-95Q89-96 86-33Q57-43 45-77Q6-23-59-20L-57 8L-74 9Z",hair);
  shape(c,"M-71-23Q-33-100 40-90Q1-48-71-23Z",silver);
  line(c,"M-63-15Q6-33 45-76M-80-24Q-53-89 20-94","#e7ccb1",3);
  line(c,"M-14-71Q11-84 31-87M-34-49Q-7-56 8-70","#756169",4);
  dot(c,-57,16,18,skin);
  line(c,"M-63 18Q-66 1-53 13L-53 23",shade,4);
  dot(c,-58,33,6,milk);
  line(c,"M-65 36C-87 63-35 64-52 36",gold,5);
  line(c,"M-68 42Q-70 50-62 52",milk,2);
  // Closed eyes, lifted brows and creases converging at each cheek.
  line(c,"M-24-20Q-8-36 9-24M45-27Q61-39 75-29",hair,6);
  line(c,"M-24 0Q-5-17 12-1M48-4Q62-18 75-7",hair,6);
  line(c,"M-26 2L-37-2M-25 6L-34 9M76-4L82-10M-11-39Q2-47 19-44",shade,2.5);
  shape(c,"M-35 17Q-14 1 5 14Q-7 30-35 17ZM60 11Q71 1 84 7Q83 14 62 16Z","#e37454");
  line(c,"M33-13Q34 1 45 8Q45 14 32 13",shade,3.8);
  line(c,"M34 3L37 7",cream,3);
  shape(c,"M-8 24Q22 36 67 17Q54 69 29 64Q8 58-8 24Z","#ad413c");
  shape(c,"M-4 27Q27 33 65 19Q53 54 31 57Q12 52-4 27Z","#572636");
  shape(c,"M2 29Q34 33 62 22L53 32Q39 40 10 37Z",milk);
  shape(c,"M20 51Q31 43 46 49Q34 60 20 51Z","#ee7371");
  line(c,"M-13 21Q-20 32-5 44M66 17Q74 21 69 31M27 71Q39 74 48 67",shade,2.4);
  c.restore();

  // Fingers brought up to the collar, still below her chin.
  shape(c,"M310 404L261 341L245 334L204 335Q196 329 210 324L234 319L215 316Q205 312 214 307L242 306L227 300Q210 292 223 287L255 297L245 287Q229 274 241 273Q283 297 286 311L299 330L340 397Z",lit);
  shape(c,"M222 334L251 325L278 331L325 400L306 401L260 344Z",skin);
  line(c,"M248 296L266 304M240 305L257 310M234 318L252 318",shade,2.8);
  line(c,"M273 356L303 336",gold,9);
  line(c,"M279 354L297 341",milk,3);
}

// A single pencil line, independent of locally installed script fonts.
function dedication(c:Pen) {
  c.save();c.translate(146,421);c.rotate(-.021);
  line(c,"M0 0L9-23M3-17C27-40 32-11 5-12 M35-10C30-18 19 1 26 0Q32-1 36-12Q30 4 40-2L46-12L43-2Q50-15 55-11 M68-11Q64-15 58-7Q52 2 60 0L69-11Q63 5 77-3 M88-19Q96-24 122-23 M106-22Q104-19 98 1 M112-5Q124-9 119-13Q114-14 110-4Q110 4 126-3L130-11L128-2Q136-15 140-11 M142-5Q158-13 149-13Q144-13 141-4Q142 5 156-3M159-3L156 5 M193-11Q187-16 181-4Q181 5 193-9L201-24L190-2Q189 2 198 0 M202-5Q218-13 210-13Q203-12 201-2Q204 3 217-2 M227-3Q239-10 243-23Q236-29 232-6L228 0Q237-3 245 0 M257-10Q255-16 249-9Q241 4 252-1Q260-6 256-11Q256-5 265-8 M263-3Q282-23 274-23Q269-22 262-3Q262 2 272-2 M288-10Q284-17 277-6Q273 5 282-1L290-12Q284 5 300-2","#85634d",2);
  c.restore();
}

function exposure() {
  const frame=document.createElement("canvas");
  frame.width=600;frame.height=436;
  const c=frame.getContext("2d",{alpha:false})!;
  c.lineCap="round";c.lineJoin="round";
  rect(c,0,0,600,436,"#f7e7c3");
  rect(c,3,3,594,430,"#fff1d1");
  rect(c,12,12,576,378,"#e1c49b");
  c.save();c.beginPath();c.rect(14,14,572,374);c.clip();
  palace(c);taxi(c);portrait(c);
  c.restore();
  dedication(c);
  // Pressed linen reinforcement for the ribbon, centred at (.126,.083).
  dot(c,552,52,17,"#93674a");dot(c,552,51,16,milk);
  dot(c,552,52,11,"#e3bb7c");dot(c,552,53,9,cream);
  dot(c,552,52,6,"#8f643f");dot(c,552,51,5,"#604c41");
  // Sparse dust, reproducible from the same negative.
  let seed=40273;
  c.globalAlpha=.17;
  for(const colour of [milk,"#694939"]) {
    c.fillStyle=colour;
    for(let i=0;i<1100;i++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      c.fillRect((seed>>>16)%600,(seed&65535)%436,i%5?1:2,1);
    }
  }
  const map=new CanvasTexture(frame);
  map.colorSpace=SRGBColorSpace;map.anisotropy=2;
  return map;
}

function paper() {
  // One thin curled sheet. Both sides share a texture, with the reverse
  // sampling clean paper from the left margin rather than mirrored ink.
  const xyz:number[]=[],uv:number[]=[],faces:number[]=[];
  for(const back of [false,true]) for(let i=0;i<=6;i++)for(let j=0;j<=12;j++) {
    const u=j/6-1,v=i/3-1;
    const z=.0012*u*u-.00065*u*v+.0025*Math.min(v,0)**2*(.6-.55*u);
    xyz.push(.15*u,.109*v,z);
    uv.push(back?.012:j/12,i/6);
    if (i && j) {
      const a=xyz.length/3-1,b=a-14;
      if (back) faces.push(b,a,b+1,b,a-1,a);
      else faces.push(b,b+1,a,b,a,a-1);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(xyz,3));
  geometry.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  return geometry;
}

export function keepsakePrint() {
  const root=new Group(),map=exposure();
  const sheet=new Mesh(paper(),new MeshBasicMaterial({map,toneMapped:false}));
  // One continuous brass wire passes over the top edge and behind the print.
  const wire=new CatmullRomCurve3([
    [-.004,.099,.0016],[-.004,.11,.0016],[0,.114,.0016],[.004,.11,.0016],
    [.004,.093,.0016],[0,.089,.0016],[-.007,.094,.0016],[-.007,.111,.0016],
    [-.006,.119,0],[0,.121,-.001],[.007,.118,-.002],[.007,.09,-.002],
  ].map(([x,y,z])=>new Vector3(x,y,z)));
  const clip=new Mesh(new TubeGeometry(wire,44,.0012,6),
    new MeshStandardMaterial({color:0xffb235,roughness:.4,metalness:.38,emissive:0x71370d}));
  root.name="Para Tere, de Lola";
  root.add(sheet,clip);
  return {root,dispose() {
    sheet.geometry.dispose();sheet.material.dispose();map.dispose();
    clip.geometry.dispose();clip.material.dispose();
  }};
}
