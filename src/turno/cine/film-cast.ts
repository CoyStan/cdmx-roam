import { Ink, tau } from "./film-ink";

// The same punched sun on the ticket, sister's brooch and usher's cap.
function ticket(d:Ink,x:number,y:number,angle:number) {
  const {ink,cream,velvet}=d.p;
  d.at(x,y,1,angle);
  d.shape("M-36 -25H36V-8Q23 0 36 8V25H-36V8Q-23 0 -36 -8Z",cream,ink,4);
  d.shape("M-28 -17H28M-28 17H28M-18 -10V10M18 -10V10","",velvet,3);
  d.sun(0,0,14);
  d.shape("M-14 -34L-22 -49M2 -35V-56M17 -34L25 -48","",ink,6);
  d.shape("M-14 -34L-22 -49M2 -35V-56M17 -34L25 -48","",cream,3);
  d.end();
}

function profile(d:Ink,young:boolean,swing:number,surprise:number,blink:number) {
  const {ink,cream,velvet,blue,gold,skin,shade}=d.p;
  if(young) {
    d.at(-27,0,1,.33+swing*.28);
    d.shape("M-9 -2Q-31 27 -11 64L-2 54L3 68Q10 41 6 1Z",ink);
    d.shape("M-6 14Q-14 29 -9 41","",shade,4);
    d.end();
  } else {
    d.oval(-27,-24,25,26,ink);
    d.curve(-41,-30,-30,-46,-17,-36,4,shade);
    d.shape("M-38 -9Q-20 -37 1 -30L-4 -39Q-32 -38 -38 -9",gold);
  }
  d.shape("M-11 26C-50 18 -39 -38 -5 -41Q32 -44 33 -13L31 -5L43 7L34 10Q35 34 8 34L-4 27Z",skin,ink,3.7);
  d.shape("M-13 22Q-41 20 -37 -12Q-34 -52 9 -43Q32 -42 34 -22Q19 -17 7 -29Q11 -20 18 -18Q7 -16 -3 -21L-6 1L-17 7Z",ink);
  d.curve(-30,-14,-24,-35,-3,-36,3,shade);
  d.oval(-12,6,8,9,skin,ink,2);
  d.dot(-12,16,5.7,gold); d.dot(-13,15,2,cream);
  if(young) {
    d.shape("M-30 -29Q-63 -31 -50 -10L-30 -18Q-28 4 -14 -10Q-10 -19 -30 -29Z",velvet,ink,3);
    d.dot(-29,-22,5,gold);
  }
  d.oval(11,10,8,4,velvet);
  if(d.style!=="paper") d.shape("M5 13L10 6M11 14L16 7M17 13L21 8","",shade,1.5);
  const eye=1-blink;
  d.curve(8,-14-7*surprise,17,-21-8*surprise,26,-16-5*surprise,3.6,ink);
  if(eye>.2) {
    d.oval(19,-5,10,(10+2*surprise)*eye,cream,ink,2.4);
    d.oval(23,-5,5,(8+2*surprise)*eye,ink);
    d.dot(24,-8,1.8,cream);
  } else d.curve(9,-6,18,-1,28,-6,3,ink);
  d.line(11,-9,6,-12,2.7,ink);
  if(surprise>.5) d.oval(26,20,4.4,3+3*surprise,ink);
  else d.curve(18,17,24,24,31,15,3.4,ink);
}

function foot(d:Ink,x:number,y:number,step:number,up:number,far:boolean,sneak:number) {
  const {ink,shade,cream,velvet}=d.p;
  const knee=x+step*.49+up*.69+4;
  d.line(x,2,knee,37-up*.61,19,ink);
  d.line(knee,37-up*.61,x+step,y,14,ink);
  if(!far) {
    d.line(knee+2,42-up*.6,x+step+2,y-4,4,cream);
    d.pin(knee,37-up*.61,5);
  }
  d.at(x+step,y,1,.04+up*.012+sneak*.22);
  d.shape("M-9 -5L6 -6Q13 2 25 2Q34 4 29 12L-10 11Z",far?ink:velvet,ink,3);
  d.line(-7,10,28,11,4,ink);
  d.line(13,5,21,5,2,far?shade:cream);
  d.end();
}

/** Hip origin, walk phase in full strides. A compressed knee and a rolled
 * toe take the weight while the free foot describes its high comic arc. */
export function walker(d:Ink,x:number,floor:number,size:number,young:boolean,step:number,
  sneak:number,brake:number,showTicket=true,give=0) {
  const {ink,cream,skin,velvet,light,blue,gold}=d.p;
  const wave=Math.cos(tau*step),lift=-Math.sin(tau*step);
  const bounce=5*lift*lift-8*sneak+5*brake;
  const bottom=80+bounce;
  const reach=(29+sneak*7)*(1-.69*brake);
  d.at(x,floor-size*(bottom+12),size);
  for(const side of [-1,1]) {
    const up=Math.max(0,lift*side)*(15+27*sneak)*(1-.6*brake);
    const cycle=(step+(side<0?.5:0))%1, stride=cycle<.5?1-4*cycle:wave*side;
    foot(d,8*side,bottom-up-sneak*5,stride*reach,up,side<0,sneak);
  }
  d.at(0,0,1,.038+.13*sneak-.25*brake+.035*wave);
  // Trailing elbow, moving in counterpoint to the raised knee.
  d.line(-9,-62,-49-wave*12,-23,18,ink);
  d.line(-49-wave*12,-23,-38+wave*23,2,14,ink);
  d.oval(-38+wave*23,2,10,11,skin,ink);
  d.shape("M-22 -8L19 -11L35 46Q-4 61 -49 42Q-32 19 -22 -8Z",young?velvet:blue,ink,5);
  d.shape("M-40 36Q0 49 31 39","",cream,4);
  d.shape("M-18 28L-7 2M-1 31L1 7M18 31L12 6","",ink,2);
  if(d.style==="colour") {
    for(let i=-1;i<=1;i++) d.star(i*20-4,24,7,gold,.15*wave);
  } else if(d.style==="pencil") {
    d.shape("M-39 28L-14 0M-39 37L-7 0M-32 38L1 3M-22 38L9 6M-16 39L14 9M-6 41L19 12M1 40L23 16M12 39L25 23","",light,2);
  }
  d.shape("M-16 -81L5 -91L14 -64Q33 -61 23 -36L19 -4L-26 -7L-31 -54Z",young?blue:velvet,ink,4);
  d.shape("M-13 -100H6L8 -77L-2 -65L-16 -81Z",skin,ink,3);
  d.shape("M-29 -74L-17 -85L4 -69L14 -76L23 -56L-5 -46Z",light,ink,3);
  d.shape("M-25 -15L20 -14L20 -5L-27 -7Z",ink);
  d.sun(5,-58,9);
  d.at(-2,-114,young?1.14:1,-.11*sneak-.24*brake+.045*wave);
  profile(d,young,wave,brake,Math.pow(Math.max(0,Math.cos(step*3.7+(young?0:2))),28));
  d.end();
  const bend=wave*(1-brake), ex=-13-bend*13+35*give, ey=-25-9*sneak-9*give;
  let hx=26-bend*20+14*sneak, hy=-22-15*sneak+7*bend;
  if(young) {
    hx=50+6*bend+give*20;
    hy=-67-12*sneak+8*bend+give*16;
  } else {
    hx+=20*brake;hy-=43*brake;
  }
  d.line(-21,-60,ex,ey,22,ink);
  d.line(-21,-60,ex,ey,14,young?blue:velvet);
  d.line(ex,ey,hx,hy,17,ink); d.line(ex,ey,hx,hy,10,skin);
  d.pin(-21,-60,6);d.pin(ex,ey,5);
  if(young && showTicket) ticket(d,hx+20,hy-24,-.2+.105*wave);
  d.oval(hx,hy,12,9,skin,ink,3,-.3);
  d.line(hx-1,hy-4,hx+6,hy-9,5,skin);
  if(!young && sneak>.08) d.line(hx+7,hy-3,hx+21,hy-9-10*brake,6,skin);
  d.end();d.end();
}

// Origin at Memo's nose. The cap and moustache are cut separately so
// the cheeks can rise first, followed a beat later by the salute.
export function usher(d:Ink,x:number,y:number,scale:number,look:number,wink:number,smile:number,nod:number) {
  const {ink,cream,velvet,blue,skin,gold,shade}=d.p;
  d.at(x,y,scale);
  d.shape("M-50 141L-4 139L-15 235Q-17 245 -64 239Q-71 228 -43 224ZM0 143L45 138L49 224Q78 223 76 239L17 242Z",ink);
  d.line(-26,170,-27,217,4,shade);d.line(26,171,32,219,4,shade);
  d.shape("M-33 40L30 40L62 60Q68 96 52 134L63 174Q8 191 -65 171L-54 126L-68 62Z",ink);
  d.shape("M-42 47L0 90L40 48L19 43L-22 41Z",velvet);
  d.shape("M-35 41L-7 65L-16 70L2 87L22 66L15 58L33 41M0 87V175","",gold,3);
  for(const side of [-1,1]) {
    d.at(0,0,1,0,side);
    d.shape("M31 42L71 57L65 72L26 54Z",gold,ink,3);
    d.shape("M40 58L37 67M50 61L47 71M60 65L57 75","",gold,4);
    for(let i=0;i<3;i++) d.dot(21,95+i*27,5,gold);
    d.end();
  }
  d.at(0,0,1,nod);
  d.oval(-52,2,13,16,skin,ink,4);d.oval(52,2,13,16,skin,ink,4);
  d.shape("M-52 -49L51 -48L53 -7Q55 47 10 55Q-32 60 -48 27Z",skin,ink,5);
  d.shape("M-55 -38L-45 -36L-46 9L-54 -6ZM55 -38L45 -36L46 9L54 -6Z",ink);
  d.oval(look*5,32,11+smile*10,3+6*smile,ink);
  if(smile>.35) d.oval(look*5,31,13*smile,3*smile,cream);
  for(const side of [-1,1]) {
    const xx=side*23+look*4, shut=side<0?wink:0;
    const brow=-29-6*smile+7*shut;
    d.curve(xx-14,brow+side*5,xx,brow-6,xx+13,brow-side*5,6,ink);
    if(shut<.84) {
      d.oval(xx,-10,13,14*(1-shut),cream,ink,2.7);
      d.oval(xx+4.7*look,-9,6,9*(1-shut),ink);
      d.dot(xx+4.7*look-1,-13,2,cream);
    } else d.curve(xx-12,-10,xx,-18,xx+12,-8,5,ink);
    d.oval(36*side,10,9,5,velvet);
  }
  d.at(look*5,18,1,.03*look);
  for (const s of [-1,1]) {
    d.at(0,0,1,-s*smile*.18,s);
    d.shape("M-2 -3C20 -23 26 14 47 -6C43 16 14 19 0 5Z",ink);
    d.end();
  }
  d.end();
  d.oval(look*7,5,12,9,skin,ink,3);
  d.shape("M-52 -39L-70 -74Q-15 -97 57 -83L68 -65L52 -38Z",blue,ink,6);
  if(d.style==="pencil") d.shape("M-57 -64L-47 -77M-50 -63L-36 -80M-43 -64L-27 -82M-34 -66L-20 -82M-24 -67L-12 -82M-15 -68L-5 -82M14 -68L25 -83M23 -67L35 -82M32 -65L46 -81M42 -63L54 -79M52 -61L60 -72","",cream,2);
  else if(d.style==="colour") for(const j of [-2,-1,1,2]) d.star(j*23,-71,6,cream,.1*j);
  d.shape("M-54 -58Q-7 -67 55 -57L54 -42H-52Z",gold,ink,3);
  d.shape("M-57 -45Q-4 -50 58 -44Q35 -31 -59 -36Z",ink);
  d.sun(0,-65,15);
  d.end();d.end();
}

export function sleeve(d:Ink,x:number,y:number,ex:number,ey:number,hx:number,hy:number,w:number) {
  const {ink,gold,cream}=d.p;
  d.line(x,y,ex,ey,w,ink);d.line(ex,ey,hx,hy,w*.85,ink);
  const a=Math.atan2(hy-ey,hx-ex);
  d.at(hx,hy,w/32,a);
  d.box(-24,-14,6,28,gold);d.box(-13,-14,3,28,gold);
  d.oval(5,0,15,12,cream,ink,3);
  d.oval(8,-9,8,5,cream,ink,2,-.5);
  d.end();
}
