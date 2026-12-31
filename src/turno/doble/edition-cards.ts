import type { Story } from "../../v2/missions/stories";
import { type Paper, type Subject, blue, cream, drawing, gold, ink, jade, mango,
  photographer, red, rose, sitter, skin } from "./edition-ink";

type Id = Story["id"];
const mint="#9fe1c6", bubble="#ffa7bc", plum="#642a54", ginger="#e68b32";

function at(c:Paper,x:number,y:number,size:number,turn:number,paint:()=>void) {
  c.save(); c.translate(x,y); c.rotate(turn); c.scale(size,size);
  paint(); c.restore();
}

function petal(c:Paper) {
  const {shape,oval,line}=drawing(c);
  shape("M11 119C85 170 66 61 91 94Q112 174 24 172L9 164Z",rose,5,plum);
  line("M25 154Q77 169 82 116",8,bubble);
  oval(0,109,51,65,bubble,5,plum);
  oval(-5,117,35,45,cream);
  shape("M-10 183L-4 166H7L14 182Z",rose,4,plum);
  for(const side of [-1,1]) {
    c.save(); c.scale(side,1);
    shape("M69 -27C137 -152 170 -73 102 -31C192 -65 188 1 112 4C189 14 166 70 92 36Z",rose,5,plum);
    line("M99 -42L123 -70M113 -14L144 -26M117 20L141 31",6,bubble);
    shape("M42 73Q67 95 75 71Q92 72 81 93Q65 120 40 104M28 137Q65 129 57 153Q49 167 39 151",bubble,4,plum);
    c.restore();
  }
  shape("M-108 9C-111 -101 85 -119 107 -11C135 92 -100 109 -108 9Z",bubble,6,plum);
  line("M-78 -28Q-58 -57 -30 -57M-16 -61H-12",9,cream);
  for(const s of [-1,1]) {
    oval(52*s,1,15,17,ink);
    oval(52*s-5,-5,5,5,cream);
    oval(64*s,26,17,8,rose);
  }
  line("M-26 23Q0 56 25 20",6,plum);
}

function reforma(c:Paper,look:Subject) {
  const {shape,line,oval,star}=drawing(c);
  oval(381,109,107,107,gold);
  shape("M0 225L42 207L56 348L83 318L111 175L195 190V362L214 339L249 227L275 240L297 370L347 265L381 265L417 171L504 119L530 217V452H0Z","#51bcb2",0);
  line("M121 349L142 229M153 311L164 215M433 313L471 185M485 248L501 188",10,mint);
  shape("M0 340Q81 262 153 365Q225 342 259 412Q338 332 387 356Q468 249 530 298V448H0Z",jade,0);
  line("M178 311Q236 269 259 351C295 412 303 263 371 240",5,ink);
  line("M177 305C247 294 244 406 367 318",6,cream);
  at(c,104,106,1.18,-.33,()=>petal(c));
  at(c,392,141,.58,.21,()=>petal(c));
  shape("M263 352Q205 280 198 333Q190 365 257 352Q325 285 323 327Q320 362 263 352Z",gold,5);
  line("M261 352Q226 358 205 395M264 352L314 396",9,gold);
  at(c,388,455,.69,.14,()=>photographer(c,look,true));
  for (const [x,y,r] of [[282,39,22],[30,296,22],[183,392,18],[285,229,18],[496,76,15]]) star(x,y,r);
}

/** Bellas Artes appears in two drawings, first in a viewfinder and
 * then behind Tere and her husband when they revisit their portrait. */
function palace(c:Paper) {
  const {shape,line,oval}=drawing(c);
  shape("M-152 71L-149 28H-133V10H-95V26H-65V-8H64V21H111V6H140V33H151V91H-151Z",cream,4);
  shape("M-65 -7Q-66 -65 -6 -77L-6 -93H6L7 -77Q67 -74 70 -7Z",gold,4);
  shape("M-48 -8Q-45 -55 0 -76Q-20 -42 -12 -8M7 -8Q18 -54 2 -77Q48 -60 52 -8Z",mango,0);
  line("M-72 -7H76M0 -93L0 -104",6);
  oval(0,-102,5,6,ink);
  shape("M-51 90L-51 52Q0 -23 51 52V90Z",blue,4);
  for(const side of [-1,1]) for(let i=0;i<3;i++){
    const x=(78+24*i)*side;
    line("M"+x+" 42V77",7);
  }
}

function cat(c:Paper,orange:boolean) {
  const {shape,line,oval}=drawing(c);
  const coat=orange?ginger:cream;
  shape("M-43 14L-46 -36L-22 -21Q5 -28 17 -21L45 -41L43 15Q3 63 -43 14Z",coat,5);
  shape("M-38 -24L-37 -9L-28 -16M35 -27L37 -14L28 -17",rose,0);
  for(const x of [-19,18]){
    oval(x,1,8,9,jade,3);
    oval(x,1,2,7,ink); oval(x-2,-2,2,2,cream);
  }
  line("M-42 10L-61 6M-40 16L-62 20M40 10L61 5M39 16L63 20",3);
  line("M-14 -19L-10 -12M0 -21V-13M13 -20L10 -13",5,orange?red:"#7c6558");
  shape("M-5 9L0 15L5 9Z",rose,2);
  line("M-10 17Q-5 23 0 15Q4 23 10 17",3);
}

function centro(c:Paper,look:Subject) {
  const {shape,line,oval,star}=drawing(c);
  // Four contact prints, in the order of Nico's scavenger hunt.
  for(let i=0;i<4;i++) {
    at(c,144+(i%2)*242,i<2?117:329,1,[-.072,.05,.053,-.069][i],()=>{
      shape("M-122 -98H119V104H-122Z",cream,4);
      c.save();
      c.beginPath(); c.rect(-110,-86,218,170); c.clip();
      c.fillStyle=[mint,"#789cde",gold,"#f89471"][i]; c.fillRect(-110,-86,218,170);
      if (i===0) {
        at(c,0,12,.82,0,()=>palace(c));
        at(c,55,44,.69,-.25,()=>cat(c,false));
      } else if(i===1) {
        for(let x=-104;x<110;x+=33) for(let y=-80;y<84;y+=33) {
          oval(x,y,13,13,cream);star(x,y,12,blue);
        }
        shape("M-72 75V-46H64V75Z",jade,7,ink);
        line("M-80 -48H75",9,cream);
        at(c,-5,18,1.02,.08,()=>cat(c,false));
        line("M-89 59H91",14,cream);
      } else if(i===2) {
        shape("M-124 76V-24L-73 -55L-26 -30L-8 -12L57 -53L120 -24V91Z",red,4);
        shape("M-107 34Q-79 -53 -33 29L-37 76H-107Z",ink,5,cream);
        line("M-70 -73V-44M-81 -64H-61",5);
        at(c,-65,50,1.1,.17,()=>cat(c,true));
        at(c,53,116,.78,.04,()=>photographer(c,look));
      } else {
        for(const x of [-73,67])at(c,x,-27,.78,0,()=>{
          shape("M-32 67L-25 -9L-17 -25H-9V-46H9V-25H17L26 -9L31 69Z",cream,5);
          line("M-25 -10H25M0 0V32M0 -60V-48M-9 -55H9",6);
        });
        shape("M-57 63V-3L0 -29L56 -2V69Z",cream,4);
        at(c,-47,46,.90,-.08,()=>cat(c,false));
        at(c,41,46,.90,.18,()=>cat(c,true));
      }
      c.restore();
      if (i===3) shape("M121 40Q96 39 97 62Q71 56 72 77Q51 69 42 105L122 106Z","#426abd",0);
      if (i===3) line("M121 40Q96 39 97 62Q71 56 72 77Q51 69 42 105",4);
    });
  }
  for(const [x,y] of [[65,20],[374,213],[259,419]])at(c,x,y,1,-.13,()=>{
    shape("M-31 -15H29L25 -9L31 2L25 13H-28L-34 2Z","#ffc547df",0);
  });
}

function wedding(c:Paper,look:Subject) {
  const {shape,oval,line,star}=drawing(c);
  oval(266,153,177,177,"#ffdf83");
  at(c,256,147,1.12,0,()=>palace(c));
  for(const [x,y,r] of [[51,74,24],[88,147,13],[405,63,14],[458,113,24]]) star(x,y,r);
  // Her cream dress and his old tie. The original photograph was a blur.
  at(c,184,211,1,-.075,()=>{
    shape("M-112 177Q-112 67 -43 46H56Q93 54 113 151Z",cream,7);
    oval(-60,-80,33,30,"#d1cdd3",5);
    oval(0,-18,88,84,"#ded8d7",6);
    shape("M-63 -12Q-74 70 -4 69Q68 69 66 -15Q26 -15 -7 -58Q-21 -20 -63 -12Z",skin,5);
    line("M-69 -22Q-43 -39 -31 -62M8 -75Q26 -42 62 -34",5,"#9d8a99");
    line("M-34 3Q-20 -10 -9 3M17 2Q30 -11 43 0",5);
    oval(-42,21,11,7,rose);oval(46,19,11,7,rose);
    shape("M-16 23Q5 31 26 19Q11 60 -16 23Z",red,4);
    line("M-8 27Q2 31 16 25",5,cream);
    for(const x of [-66,64]) oval(x,24,8,12,gold,4);
    shape("M-45 65Q-4 98 37 63Q21 127 -45 65Z",jade,4);
  });
  at(c,348,200,1,.1,()=>{
    shape("M-81 176L-94 97Q-85 66 -38 54L30 51Q106 60 107 149Z","#404167",6);
    shape("M-49 68L8 149L39 58Z",cream,5);
    shape("M-14 77L11 74L6 90L27 132L12 155L-10 131L-4 91Z",red,4);
    line("M-3 105L9 100M-1 123L15 113",4,gold);
    oval(0,-4,80,81,"#b6acb6",6);
    shape("M-65 -20Q-58 -78 1 -76Q57 -72 56 -17L60 15Q48 74 -12 62Q-70 55 -65 -20Z","#bb6c47",5);
    line("M-78 -2L-46 -6M-2 -5L8 -5M42 -9H67",5);
    for(const x of [-25,26]) {
      oval(x,-3,21,18,"#ffc484",5);
      line("M"+(x-10)+" 0q9 -10 17 -1",4);
    }
    shape("M-7 19Q-28 7 -41 31Q-19 43 -6 29Q5 44 27 32Q19 7 -7 19Z","#f7e4ce",4);
    line("M-16 40Q-7 47 6 39",4);
  });
  // Taxi at the curb with a small portrait in the driver's window.
  shape("M-7 439V351L77 338L139 287H231L291 351L351 352L376 419L237 439Z",rose,6);
  shape("M93 345L142 296H224L264 347Z",mint,4);
  at(c,178,319,.77,-.04,()=>sitter(c,look));
  shape("M35 349L353 349L369 412H14Z",rose,0);
  line("M92 347L270 350",5);
  line("M0 365L350 368",12,cream);
  for(const x of [76,288]) {oval(x,419,36,37,ink);oval(x,416,16,16,cream);}
  shape("M-4 416H34V446H-4ZM322 416H391V449H322Z",cream,4);
  at(c,447,370,1,-.16,()=>{
    oval(0,0,70,70,red,6); oval(0,0,57,57,"#b0372a",3,gold);
    // Fifty in their album, lettered in the same gold as her earrings.
    line("M-4 -28H-35L-36 -4C6 -27 5 47 -40 22M22 -29C-1 -29 -1 31 22 30C45 28 46 -28 22 -29Z",10,cream);
  });
}

function roma(c:Paper,look:Subject) {
  const {shape,line,oval,star}=drawing(c);
  // Vera's new shop key, suspended in the steam over a painted jarrito.
  for(let i=0;i<8;i++) {
    const x=i*69-15;
    shape("M"+x+" -7h69v33q-32 50 -69 0Z",i%2?rose:cream,4);
  }
  oval(141,191,119,116,"#4fb9a3");
  for(const [x,y,r] of [[46,82,11],[463,95,23],[328,160,14],[209,107,12]]) star(x,y,r);
  at(c,402,188,1.62,-.14,()=>sitter(c,look));
  shape("M-3 276L533 264V453H-3Z",cream,5);
  for(let i=0;i<10;i++) for(let j=0;j<4;j++) {
    if ((i+j)%2===0) c.fillStyle="#fa8d74";
    else c.fillStyle="#ffdfb8";
    c.fillRect(i*54,278+j*47,54,47);
  }
  // A real ring in the wash, including the broken edge and the drips.
  oval(437,361,74,61,"#9d381f2e",8,"#ab46247a");
  line("M382 325Q445 264 504 339M380 401Q412 427 460 419",7,"#88371e8a");
  for(const [x,y,r] of [[359,285,7],[379,297,10],[445,357,9],[348,274,4],[474,323,5]]) oval(x,y,r,r,"#88371e72");
  // Stick cinnamon, with the seam along the bark.
  at(c,419,374,1,-.37,()=>{
    for(const y of [-15,9]) {
      shape("M-84 "+(y-9)+"h153q23 8 0 18h-153Z","#994022",4);
      line("M-69 "+(y-2)+"h130",4,"#ec8b42");
      oval(-83,y,9,10,mango,4);
    }
    line("M-6 -31L-2 27M3 -29L5 27",5,cream);
  });
  oval(182,406,168,23,"#a54e2e");
  shape("M254 246C379 161 400 331 263 364L246 326C347 319 344 225 268 279Z",mango,6);
  shape("M42 215C99 282 -4 376 124 411Q179 428 245 403C327 371 245 276 289 215Z","#c5542d",6);
  shape("M63 293Q163 328 271 293L277 352Q168 396 58 354Z",jade,4);
  line("M65 280Q152 316 268 280M73 369Q158 405 268 370",6,gold);
  for(const [x,y,r] of [[98,334,8],[168,343,13],[237,333,9]]) {
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      oval(x+Math.cos(a)*r*1.4,y+Math.sin(a)*r*1.4,r*.7,r*.72,cream);
    }
    oval(x,y,r*.8,r*.8,gold);
  }
  oval(166,210,134,38,gold,6); oval(165,209,121,27,"#f4b877",4);
  line("M78 211Q128 194 196 203",7,cream);
  line("M136 208C203 188 63 137 153 105Q180 98 171 72M195 213C267 187 215 161 246 130Q269 97 337 121",10,cream);
  at(c,275,97,1,.6,()=>{
    shape("M-57 -8H76V11H65V28H49V13H32V22H20V10H-57Z",gold,5);
    oval(-53,0,32,33,gold,5);oval(-55,-1,14,14,jade,4);
  });
}

function night(c:Paper,look:Subject) {
  const {shape,line,oval,star}=drawing(c);
  oval(261,187,166,159,"#be5574");
  for(let i=0;i<11;i++){
    const x=i*52-10,y=120+(i*73)%119;
    c.fillStyle=i%2?blue:"#18417d"; c.fillRect(x,y,57,273);
    for(let j=0;j<4;j++){c.fillStyle=j%2?mint:gold; c.fillRect(x+18+(i+j)%2*11,y+20+j*24,13,7);}
  }
  for(const [x,y,r] of [[41,90,14],[478,56,20],[424,176,12],[61,212,16],[214,41,7],[351,84,8]]) star(x,y,r,gold);
  // Nico's sight gag. The Ángel has traded its column for Luz's wheels.
  at(c,263,127,.85,-.085,()=>{
    for(const s of [-1,1]){
      c.save(); c.scale(s,1);
      shape("M14 18Q38 -118 233 -89Q202 -59 138 -53L195 -52Q170 -30 101 -22L152 -21Q116 7 66 7L102 12Q88 34 34 46Z",gold,7);
      line("M43 -5Q81 -53 181 -76M62 -5L123 -33M73 9L96 5",6,cream);
      c.restore();
    }
    shape("M-21 8L-67 -63L-85 -55L-41 38L-68 127H58L30 15L77 -31L62 -41L22 -3Z",gold,6);
    line("M-33 105L-10 53M13 105L2 38",6,mango);
    oval(0,-24,25,31,gold,5);
    shape("M-21 -42Q-3 -73 35 -39L59 -33Q37 -20 20 -28L2 -43Z",cream,4);
    line("M-15 -22L-12 -21M-8 -10Q-2 -5 3 -11",4);
    oval(-87,-88,34,33,"#aa5472",15,gold);
    line("M-98 -116L-114 -104M-72 -61L-64 -72",5,cream);
  });
  shape("M0 358L530 303V449H0Z",ink,0);
  line("M0 406L524 362M369 424L527 411",5,cream);
  at(c,246,300,1,-.081,()=>{
    for(const x of [-126,139]) {
      oval(x,68,58,60,ink,4,cream);oval(x,68,42,43,cream);
      oval(x,68,33,32,"#3e5271");oval(x,68,19,20,gold,4);
      line("M"+(x-11)+" 67q-1 -8 9 -10",5,cream);
    }
    shape("M-214 49Q-209 2 -141 -12Q-104 -119 6 -110Q111 -101 146 -14Q238 -11 211 68L186 77Q169 -8 94 40L85 72H-64Q-76 -11 -154 15Q-179 30 -183 70L-207 72Z",mango,7);
    shape("M-112 -17Q-82 -86 -4 -86L-11 -16ZM9 -86Q81 -79 115 -20L7 -17Z",mint,6);
    c.save(); c.beginPath(); c.rect(-106,-103,98,87); c.clip();
    at(c,-57,-47,1.16,-.1,()=>sitter(c,look)); c.restore();
    line("M-111 -16L-8 -15M-32 1L-15 1",5);
    line("M26 -72L52 -47M32 -51L50 -34",7,cream);
    oval(-192,6,19,13,gold,4); oval(203,17,12,15,rose,4);
    line("M-224 55H-192M183 57H222M-50 55H63",9,cream);
    line("M216 -30L282 -36M233 -8L294 -8M232 24L291 23",6,gold);
  });
}

const scenes:Record<Id,(c:Paper,look:Subject)=>void>={reforma,centro,taxi:wedding,roma,night};
const washes:Record<Id,string>={reforma:mint,centro:"#426abd",taxi:"#ee8e81",roma:jade,night:ink};

export function postcard(c:Paper,id:Id,look:Subject,x:number,y:number) {
  c.save(); c.translate(x,y);
  c.beginPath(); c.rect(0,0,530,448); c.clip();
  c.fillStyle=washes[id]; c.fillRect(0,0,530,448);
  scenes[id](c,look);
  c.restore();
}
