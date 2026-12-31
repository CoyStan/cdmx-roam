import { Ink } from "./film-ink";

// Riveted brass, pleated curtains, then the two fluted figures from the
// street model of Cine Ópera. The canopy carries lights rather than type.
function muse(d:Ink,x:number) {
  const {ink,light,wall,cream,shade,gold}=d.p;
  d.at(x,0);
  d.shape("M-47 281V43H-36V31H-26V20H26V31H36V43H47V281Z",wall,ink,5);
  d.box(-34,51,68,190,shade);
  for(let j=-4;j<=4;j++) d.line(0,117,j*7,65+j*j*1.86,3,light);
  d.shape("M-11 146L-25 222H25L10 146L21 122L10 111H-10L-21 122Z",light,ink,3);
  d.shape("M-15 125L-28 107L-19 93M15 125L28 107L19 93M-13 217L-4 159M13 217L4 159","",cream,5);
  d.oval(0,101,11,15,cream,ink,3);
  d.box(-31,225,62,6,gold);d.end();
}

export function exterior(d:Ink,time:number) {
  const {ink,blue,sky,light,cream,wall,shade,velvet,gold}=d.p;
  d.box(0,0,800,450,blue);
  d.shape("M87 244L34 22L217 195L319 0L453 220L721 0L646 200L800 115V388H0Z",sky);
  for(let i=0;i<14;i++) d.star(54+(i*177)%698,14+i*67%124,4+i%3*3,cream,.08*Math.cos(time+i));
  d.shape("M0 201H50V135H121V156H685V97H735V156H800V365H0Z",ink);
  for(let j=0;j<5;j++) {
    d.box(74,149+j*23,18,8,gold);
    d.box(710,113+j*23,10,10,cream);
  }
  d.shape("M179 327V55Q400 -10 621 55V327Z",light,ink,6);
  for(let j=-12;j<=12;j++) {
    const x=400+j*14;
    d.line(x,32+j*j*.12,x,165,6,wall);
  }
  for(let j=-3;j<=3;j++) {
    const top=7+Math.abs(j)*7;
    d.box(390+j*17,top,20,47-top,ink);d.box(393+j*17,top+4,13,45-top,gold);
  }
  for(let i=-6;i<=6;i++) {
    const a=i*.225;
    d.line(400+32*Math.sin(a),132-32*Math.cos(a),400+108*Math.sin(a),132-73*Math.cos(a),6,shade);
  }
  d.sun(400,129,32);
  d.shape("M206 116Q400 160 594 116V202H206Z",ink);
  for(let i=-10;i<=10;i++) d.box(397+i*17,146-i*i*.14,5,42,i%2?blue:gold);
  muse(d,169); muse(d,631);
  d.box(100,243,600,145,light);
  for(let j=-4;j<=4;j++) {
    d.box(375+j*58,248,50,123,wall);d.box(378+j*58,253,43,62,cream);
  }
  d.shape("M165 164Q400 185 635 164L666 229Q400 264 134 229Z",velvet,ink,6);
  for(const y of [173,216,233]) {
    const half=y===173?221:y===216?241:265;
    d.curve(400-half,y,400,y+27,400+half,y,12,ink);
    for(let i=-15;i<=15;i++) {
      // A soft moving pool of light. No hard on/off cuts in the bulbs.
      const heat=.5+.5*Math.cos(i*.57-time);
      d.dot(400+half*i/15,y+13.5*(1-i*i/225),2.5+1.65*heat,gold);
      if(heat>.45) d.dot(400+half*i/15,y+13.5*(1-i*i/225),2*heat,cream);
    }
  }
  for(let i=-3;i<=3;i++) d.star(400+54*i,207-i*i*.67,i?8:16,cream);
  d.box(0,371,800,79,shade);
  d.oval(400,398,363,35,wall);
}

export function foyer(d:Ink,move:number) {
  const {ink,shade,wall,light,cream,blue,gold,velvet}=d.p;
  d.box(0,0,800,450,wall);
  d.shape("M0 0H800V175L417 336L0 231Z",shade);
  d.at(-move,0);
  d.shape("M-16 358V88Q400 -120 842 88V358Z",light,ink,7);
  d.shape("M49 342V112Q410 -75 778 112V342Z","",wall,8);
  d.shape("M357 0H468L767 389L84 394Z",cream);
  for(let i=0;i<2;i++) {
    d.at(i?810:8,0,1,0,i?-1:1);
    d.shape("M0 0H210Q193 89 84 193Q132 296 113 399H0Z",velvet,ink,6);
    d.shape("M72 0Q71 72 53 180Q55 287 77 391M142 0Q116 115 67 182Q104 319 92 388","",shade,13);
    d.shape("M0 167L93 182L89 207L0 197Z",gold,ink,4);
    d.line(89,198,109,250,6,ink);d.oval(111,249,9,16,gold,ink,3);
    d.end();
  }
  d.end();
  d.box(0,351,800,99,shade);
  d.box(0,352,800,6,gold);
  for(let i=-5;i<=5;i++) d.line(400+i*64-move,359,400+i*118-move,456,3,wall);
  d.box(0,386,800,3,wall);
  d.box(0,421,800,5,blue);
}

export function seats(d:Ink) {
  const {velvet,ink,gold,cream,shade}=d.p;
  for(const x of [389,505]) {
    d.at(x,359);
    d.shape("M-40 55L-49 -32Q-54 -78 0 -78Q54 -78 49 -32L40 55Z",velvet,ink,7);
    d.shape("M-41 -18Q-47 -68 0 -68Q47 -68 41 -18","",gold,4);
    d.sun(0,-42,13);
    d.shape("M-47 7Q0 -8 47 7L55 40Q0 54 -55 40Z",shade,ink,6);
    d.curve(-48,14,0,4,48,14,5,velvet);
    for(const side of [-1,1]) {
      d.line(48*side,12,44*side,66,11,ink);
      d.line(50*side,-5,55*side,21,17,ink);
      d.dot(55*side,20,5,cream);
    }
    d.end();
  }
}

export function camera(d:Ink,x:number,y:number,size:number,angle:number) {
  const {ink,cream,gold,camera,velvet}=d.p;
  d.at(x,y,size,angle);
  d.curve(-41,-2,-53,98,40,0,5,ink);
  d.curve(-41,-2,-53,98,40,0,2,velvet);
  d.box(-31,-34,18,9,ink);
  d.shape("M-44 -27H44V26H-44Z",camera,ink,5);
  d.box(-41,-25,82,10,cream);
  d.box(18,-24,15,7,ink);
  d.dot(2,3,22,ink);d.dot(2,3,17,gold);d.dot(2,3,13,ink);
  d.star(6,-2,7,cream);
  d.end();
}

export function scooter(d:Ink,x:number,y:number,scale:number,spin:number) {
  const {ink,cream,gold,velvet,blue,sky}=d.p;
  d.at(x,y,scale);
  for(const u of [-85,81]) {
    d.dot(u,0,34,ink);d.dot(u,0,22,cream);d.dot(u,0,13,blue);
    d.line(u-13*Math.cos(spin),-13*Math.sin(spin),u+13*Math.cos(spin),13*Math.sin(spin),4,ink);
  }
  d.shape("M-124 -12Q-108 -58 -76 -38Q-91 -71 -72 -97L-49 -78Q-42 -64 -56 -18L5 -18L18 -66L99 -62L124 -14L27 -4L10 -2L-66 -2Q-77 -31 -124 -12Z",blue,ink,6);
  d.shape("M-87 -48L-81 -89L-65 -88L-66 -41ZM28 -47L87 -46L99 -31L16 -31Z",sky);
  d.shape("M7 -74Q18 -84 103 -76L95 -61H14ZM-91 -86Q-109 -116 -79 -113L-52 -95L-65 -80Z",ink);
  d.line(-62,-91,-37,-95,9,ink);
  d.line(-62,-91,-47,-119,5,ink);d.oval(-44,-122,12,7,cream,ink,3);
  d.oval(-91,-101,8,13,gold,ink,3);d.dot(111,-33,8,velvet);
  d.sun(55,-37,16);
  d.end();
}
