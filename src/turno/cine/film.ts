import { ease, Ink, tau, type FilmStyle } from "./film-ink";
import { sleeve, usher, walker } from "./film-cast";
import { camera, exterior, foyer, scooter, seats } from "./film-stage";

export type { FilmStyle };

function post(d:Ink,x:number,y:number) {
  const {ink,gold,cream}=d.p;
  d.line(x,y,x,398,15,ink);d.line(x-2,y,x-2,398,6,gold);
  d.oval(x,398,27,8,gold,ink,4);d.dot(x,y,17,ink);
  d.dot(x,y,13,gold);d.dot(x-4,y-5,4,cream);
}
function rope(d:Ink,x:number,y:number,ex:number,ey:number,dip:number) {
  const {ink,velvet,gold}=d.p;
  for(const [w,col] of [[21,ink],[14,velvet]] as const)
    d.curve(x,y,(x+ex)*.5,(y+ey)*.5+dip,ex,ey,w,col);
  d.curve(x,y-4,(x+ex)*.5,(y+ey)*.5+dip-4,ex,ey-4,2,gold);
}

function arrival(d:Ink,t:number) {
  const {ink}=d.p, run=190*(.5*t+.5*t*t);
  exterior(d,t*4);
  const mx=351+run, kid=145+run*1.1;
  post(d,696,279);
  rope(d,696,279,890,277,94);
  d.oval(mx,402,93,11,ink); d.oval(kid,407,68,9,ink);
  walker(d,mx,401,1.22,false,run/142+.08,0,0);
  walker(d,kid,406,.88,true,run/98+.35,0,0);
}

function aisle(d:Ink,t:number) {
  const {ink,gold}=d.p, stop=ease((t-.77)/.155), peek=ease((t-.68)/.23);
  const pace=(t<.77?t:.77+.16*(1-Math.exp(-6.25*(t-.77))))*1.16;
  const mx=264+145*pace-18*stop, kid=103+142*pace;
  foyer(d,18*pace);
  d.oval(mx,395,73,9,ink);d.oval(kid,405,63,9,ink);
  walker(d,mx,394,1.06,false,pace*1.34,.93,stop);
  walker(d,kid,404,.79,true,pace*1.8+.21,.98,stop);
  const x=612-30*peek, y=159+4*Math.sin(9*t);
  d.oval(x,399,98,11,ink);
  usher(d,x,y,1,1-2*peek,0,0,.04-.17*peek);
  sleeve(d,x+48,y+68,x+86,y+123,x+46,y+128,32);
  sleeve(d,x-51,y+68,x-79,y+125-43*peek,x-40-48*peek,y+144-92*peek,32);
  post(d,484,280);post(d,719,274);
  rope(d,484,280,719,274,88);
  if(stop>0) for(let i=0;i<3;i++)
    d.star(mx+39*i-20,80-15*(i%2),stop*(7+5*(i%2)),i%2?gold:ink,.24*t);
}

function admission(d:Ink,t:number) {
  const {ink,cream,velvet,gold}=d.p;
  const grin=ease((t-.12)/.52), lift=ease((t-.23)/.66);
  const wink=ease((t-.24)/.22)*(1-.12*ease((t-.8)/.2));
  foyer(d,8);
  d.shape("M430 208L210 0H699L596 224Z",gold);
  walker(d,222+24*lift,434,.86,false,.46+.36*lift,.09,.82*(1-grin));
  walker(d,95+9*lift,433,.65,true,.12+.2*lift,.14,.9*(1-grin));
  const x=551-13*grin, y=205+8*grin+3*Math.sin(t*tau);
  usher(d,x,y,2.04,-.8+.42*grin,wink,grin,-.126*grin);
  const hx=300+57*lift, hy=334-208*lift;
  post(d,300,337);post(d,720,354);
  rope(d,hx,hy,720,354,103+133*lift);
  sleeve(d,426,344,360-46*lift,408-139*lift,hx,hy,64);
  d.dot(hx,hy,12,ink);d.dot(hx,hy,8,gold);
  if(wink>.3) {
    d.at(302,136-48*grin,wink,-.21);
    d.shape("M0 21Q-33 -5 -20 -16Q-11 -25 0 -12Q12 -26 22 -16Q36 -1 0 21Z",velvet,ink,3);
    d.shape("M-16 -9Q-13 -14 -9 -11","",cream,3);
    d.end();
    d.star(270,106,9*wink,ink,.43);
    d.star(465,169,9*wink,cream);
  }
}

function gift(d:Ink,t:number) {
  const {ink,cream,gold}=d.p;
  const hand=ease((t-.18)/.63), free=ease((t-.72)/.28);
  foyer(d,0);
  walker(d,110,444,1.18,false,.24+t*.1,0,0);
  walker(d,246,419,1,true,.12+.08*t,.03,0,false,hand);
  const x=615-45*hand;
  usher(d,x,125+26*hand,1.22,-1,.04,.83,.055-.12*hand);
  sleeve(d,x+61,207+26*hand,x+98,284,x+54,319,38);
  const cx=432-101*hand,cy=171+81*hand;
  sleeve(d,x-58,207+26*hand,518-60*hand,233+30*hand,cx+39+117*free,cy-9-64*free,38);
  seats(d);
  camera(d,cx,cy,.99,.2*(1-hand)-.055*hand);
  d.star(cx+45,cy-34,7+10*hand,gold,.1);
  d.star(cx+67,cy-49,5+6*hand,ink,.4);
  d.star(394,268,8+3*Math.sin(t*tau),cream);
  d.star(500,268,8-3*Math.sin(t*tau),cream);
}

function home(d:Ink,t:number) {
  const {ink,blue,light,gold,cream,velvet}=d.p;
  exterior(d,t*5);
  // Neighbours in the foyer step out from behind the doors.
  for(let j=0;j<8;j++) {
    const a=1.63*j+t*tau, h=Math.sin(a)*4;
    d.at(86+j*90+Math.cos(a)*3,303+h-20*(j%2),.84+.15*(j%3));
    d.shape("M-27 84L-30 36Q-31 12 1 11Q29 14 29 40L32 84Z",j%2?blue:velvet,ink,4);
    d.dot(0,0,22,ink); d.oval(2,4,15,16,light);
    d.oval(-5,1,2,3,ink); d.oval(8,1,2,3,ink);d.curve(-3,10,1,15,7,10,2,ink);
    d.oval(-3,-13,19,8,ink,"",2,-.3);
    if(j%2) d.dot(-15,-18,10,ink);
    const x=(j%2?1:-1)*(38+10*Math.cos(a));
    d.line(x*.46,30,x,-11+h,11,ink);d.dot(x,h-11,8,gold);
    d.end();
  }
  const pull=1-ease(t/.86), x=602+197*pull;
  d.oval(358,406,273,17,ink);
  usher(d,406,251+4*Math.sin(6*t),.64,-.68,ease((t-.73)/.19),1,-.1);
  sleeve(d,373,296,337,289,333,269,21);
  sleeve(d,438,296,469,278,467+14*Math.sin(t*tau),240,21);
  walker(d,139,407,.96,false,.2+.13*t,0,0);
  walker(d,252,414,.81,true,.16+.07*t,.15,0,false,.08);
  camera(d,304,282+3*Math.sin(5*t),.73,-.1*t);
  d.star(342,249,10+10*ease(t),cream,.3*t);
  d.oval(x,412,140,12,ink);
  scooter(d,x,378,.99,pull*5.8);
}

function stock(d:Ink,t:number) {
  const {ink,light,cream}=d.p;
  // Registration marks, tooth holes and a narrow printed edge, never a
  // strobing frame line. Only the perforations advance with the transport.
  for(const s of [-1,1]) {
    d.at(s<0?800:0,0,1,0,s);
    d.box(0,0,33,450,ink);d.box(35,0,2,450,ink);
    for(let i=-1;i<11;i++) {
      const y=i*45+((t*180)%45);
      d.at(6,y);
      d.shape("M3 0H17Q20 0 20 3V12Q20 15 17 15H3Q0 15 0 12V3Q0 0 3 0",light);
      d.box(2,1,16,2,cream);
      d.end();
    }
    d.end();
  }
}

/** One opaque, deterministic exposure. The rider supplies the projector
 * position. Stalling, braking or reprinting never advances a clock here. */
export function drawFilm(c:CanvasRenderingContext2D,phase:number,style:FilmStyle) {
  const d=new Ink(c,style), t=Number.isFinite(phase)?Math.max(0,Math.min(1,phase)):0;
  c.save();
  c.setTransform(c.canvas.width/800,0,0,c.canvas.height/450,0,0);
  c.lineJoin="round"; c.lineCap="round"; c.globalAlpha=1; c.globalCompositeOperation="source-over";
  if(t<.28) arrival(d,t/.28);
  else if(t<.59) aisle(d,(t-.28)/.31);
  else if(t<.78) admission(d,(t-.59)/.19);
  else if(t<.885) gift(d,(t-.78)/.105);
  else home(d,(t-.885)/.115);
  d.surface();
  stock(d,t);
  c.restore();
}
