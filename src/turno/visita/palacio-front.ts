import { Relief, type Point } from "./palacio-stone";

const stone=0xc7b9a5, cream=0xeadcc2, grey=0x98897a, shade=0x64544b, deep=0x403933;
const bronze=0x886c49, gilt=0xbc9663, iron=0x2d312f, both=[-1,1];
const {sin,cos,PI}=Math;

// The name is incised into the semicircle around the tympanum, not
// printed on a billboard. These strokes also work offline without fonts.
const capitals: Record<string,string>={
  P:"00063645443303", A:"002640 1232", L:"060040", C:"4536160501103041",
  I:"1610 0626 0020", O:"100105163645413010", D:"00062645412000",
  E:"46060040 0333", B:"00063645443303 3342413000",
  S:"453616050413334241301001", R:"00063645443303 2340", T:"0646 2620",
};

function name(k:Relief) {
  const text="PALACIO DE BELLAS ARTES";
  for (const [i,ch] of [...text].entries()) {
    if (ch===" ") continue;
    const angle=(i-(text.length-1)/2)*.124;
    function point(x:number,y:number):Point {
      const u=(x-(ch==="I" ? 1 : 2))*.104, v=5.43+(y-3)*.145;
      return [sin(angle)*v+cos(angle)*u,19.14+cos(angle)*v-sin(angle)*u,38.56];
    }
    for (const path of capitals[ch].split(" ")) for (let j=2;j<path.length;j+=2) {
      const a=point(+path[j-2],+path[j-1]), b=point(+path[j],+path[j+1]);
      if (a[0]!==b[0] || a[1]!==b[1]) k.line(a,b,.122,deep);
    }
  }
}

// A shallow relief of Harmony between the two groups on the pediment.
// Each fold turns towards or away from the afternoon light.
function harmony(k:Relief) {
  k.arc(0,19.14,38.27,0,4.66,shade,16);
  k.arc(0,19.14,38.31,4.49,4.76,grey,16,.999,.12);
  k.arc(0,19.14,38.43,4.76,6.31,stone,22);
  k.arc(0,19.14,38.46,6.24,6.51,shade,22);
  k.arc(0,19.14,38.9,6.52,6.84,grey,18,1,.08);
  k.arc(0,19.14,38.98,6.84,7.62,stone,18);
  k.arc(0,19.14,38.99,7.62,7.94,shade,18,1,.11);
  k.arc(0,19.14,39.1,7.94,8.16,grey,18);
  for (let i=-12;i<=12;i++) {
    const a=i*.123;
    const p=(r:number,t:number):Point=>[r*sin(t),19.14+r*cos(t),39.17];
    k.line(p(7.67,a),p(7.98,a),.17,cream);
    if (!(i%3)) {
      k.face(grey,p(6.91,a),p(7.17,a-.046),p(7.55,a),p(7.17,a+.046));
      k.face(cream,p(7.08,a),p(7.19,a-.023),p(7.39,a),p(7.19,a+.023));
    }
  }
  name(k);
  for (const s of both) {
    const p=(x:number,h:number,d=0):Point=>[s*x,19.14+h,38.39+d];
    for (let i=0;i<4;i++) {
      const tip=p(1.9+i*.62,3.26-i*.64), next=p(1.64+i*.57,2.85-i*.56,.16);
      k.face(i%2 ? grey : stone,p(.32,1.37,.22),next,tip);
      k.face(0x847669,p(.32,1.37,.22),p(1.33+i*.45,2.21-i*.46),next);
    }
    k.face(grey,p(.03,.23,.42),p(1.04,.42,.25),p(.38,2.14,.46));
    k.face(cream,p(.03,.23,.42),p(.38,2.14,.46),p(0,2.41,.73));
    k.face(stone,p(.38,1.95,.46),p(.68,2.89,.28),p(0,3.17,.6),p(0,2.41,.73));
    k.line(p(.49,2.82,.47),p(1.18,2.22,.52),.23,stone);
    k.line(p(1.18,2.22,.52),p(1.81,2.43,.39),.18,cream);
    k.face(stone,p(1.12,.22,.22),p(2.21,1.18,.39),p(3.86,.43,.11));
    k.face(0xb1a393,p(1.12,.22,.22),p(1.68,1.3,.13),p(2.21,1.18,.39));
  }
  for (const [x,h,r] of [[0,3.44,.37],[-1.85,1.63,.29],[1.85,1.63,.29]]) {
    for (let i=0;i<7;i++) {
      const rim=(t:number):Point=>[x+r*sin(t),19.14+h+r*1.25*cos(t),38.86];
      k.face(i<3 ? stone : cream,[x,19.14+h,39.11],rim(i*2*PI/7),rim((i+1)*2*PI/7));
    }
  }
  k.panel(0,19.03,38.845,12.82,.36,shade);
  k.panel(0,19.21,38.91,12.9,.17,cream);
}

function pilaster(k:Relief,x:number,z:number,base:number,top:number,w:number) {
  const half=w/2;
  k.panel(x,(base+top)/2,z,w,top-base,stone);
  for (const s of both) {
    const u=x+s*half;
    k.face(s>0 ? grey : cream,[u,base,z],[u,top,z],[u-.22*s,top,z+.225],[u-.22*s,base,z+.225]);
    k.panel(u+.015*s,(base+top)/2,z+.02,.088,top-base,shade);
  }
  for (let y=base+1;y<top-.28;y+=1.13) k.panel(x,y,z+.034,w-.39,.044,grey);
  for (const [y,span,h,color] of [[base,w+.18,.23,grey],[base+.25,w+.12,.18,cream],
    [top-.49,w+.09,.14,shade],[top-.25,w+.17,.31,grey],[top,w+.33,.19,cream]]) {
    k.panel(x,y,z+.256,span,h,color);
  }
}

function cornice(k:Relief,x:number,z:number,y:number,w:number) {
  const l=x-w/2,r=x+w/2;
  k.face(grey,[l,y-.51,z-.17],[r,y-.51,z-.17],[r,y-.38,z+.07],[l,y-.38,z+.07]);
  k.panel(x,y,z,w,.75,grey);
  k.panel(x,y-.29,z+.07,w,.19,shade);
  k.panel(x,y+.27,z+.14,w+.11,.24,cream);
  const n=Math.floor(w/.59);
  for (let i=0;i<n;i++) k.panel(x+(i-(n-1)/2)*w/n,y-.039,z+.106,.24,.32,stone);
}

function wing(k:Relief,s:number) {
  const x=s*25.8;
  pilaster(k,s*9.17,38.31,.89,7.68,2.82);
  pilaster(k,s*9.07,38.31,8.49,18.88,2.55);
  pilaster(k,s*30.5,33.98,.87,7.61,2.85);
  pilaster(k,s*30.6,33.98,8.55,18.82,2.43);
  cornice(k,s*17.35,38.42,8.05,13.75);
  cornice(k,s*17.35,38.63,19.53,13.96);
  cornice(k,s*30.8,34.22,8.01,5.16);
  cornice(k,s*30.8,34.22,19.53,5.07);
  for (const d of both) {
    const u=x+2.05*d;
    k.panel(u,3.09,38.43,.52,4.38,stone);
    k.panel(u-.295*d,3.09,38.47,.11,4.38,shade);
    k.panel(u,5.25,38.63,.8,.29,grey);
    k.panel(u,5.44,38.7,.91,.15,cream);
    k.panel(x+d*1.75,13.43,38.46,.46,8.1,stone);
  }
  k.arc(x,5.28,38.53,1.65,1.88,shade,10,.86,.095);
  k.arc(x,5.28,38.64,1.88,2.28,stone,10,.86);
  k.arc(x,5.28,38.74,2.28,2.4,grey,10,.86,.17);
  k.arc(x,16.61,38.61,1.34,1.64,grey,10,.86,.12);
  for (const h of [7.26,18.19]) {
    k.face(grey,[x-.32,h+.46,39.07],[x,h-.46,39.19],[x+.32,h+.46,39.07]);
    k.face(cream,[x-.22,h+.34,39.13],[x,h-.26,39.26],[x+.22,h+.34,39.13]);
  }
  cornice(k,x,38.86,8.08,4.73);
  cornice(k,x,38.75,19.64,4.92);
  // Recessed lintels above the two lights between each pair of columns.
  k.panel(s*17.2,18.24,35.31,11.17,.47,shade);
  k.panel(s*17.2,8.88,35.32,11.12,.41,grey);
  k.panel(s*17.2,15.14,35.32,10.32,.34,grey);
  for (const j of [11.94,12.94,21.37,22.38]) {
    k.panel(s*j,18.12,37.93,.935,.16,grey);
    k.panel(s*j,18.27,37.98,1.045,.11,shade);
    k.panel(s*j,18.42,38.04,1.16,.18,cream);
  }
}

// Follow the eight facets of the actual 8.61 m balcony. Leave the carved
// railing on the detailed model intact when the city switches levels.
function balcony(k:Relief,rail:boolean) {
  for (let i=-4;i<4;i++) {
    function p(t:number,y:number,d=0):Point {
      const a=i*PI/12,b=a+PI/12,r=8.61+d;
      return [r*((1-t)*sin(a)+t*sin(b)),y,37.46+r*((1-t)*cos(a)+t*cos(b))];
    }
    if (!rail) {
      k.face(shade,p(0,8.42,-.09),p(1,8.42,-.09),p(1,8.66,.12),p(0,8.66,.12));
      k.face(grey,p(0,8.67,.1),p(1,8.67,.1),p(1,8.86,.1),p(0,8.86,.1));
    } else {
      k.face(stone,p(0,9.06,-.22),p(1,9.06,-.22),p(1,10.05,-.22),p(0,10.05,-.22));
      k.face(grey,p(0,9.91,-.12),p(1,9.91,-.12),p(1,10.11,-.12),p(0,10.11,-.12));
      k.line(p(.08,9.16,-.11),p(.08,9.95,-.11),.19,cream);
      k.line(p(.19,9.79,-.095),p(.56,9.35,-.095),.118,shade);
      k.line(p(.56,9.35,-.095),p(.92,9.79,-.095),.118,shade);
    }
  }
}

// The close-up GLB already carries its own handmade grilles. Supply these
// larger mullions and fan lights only when the skyline mesh is in use.
function grille(k:Relief,x:number,z:number,base:number,spring:number,r:number) {
  k.panel(x,(base+spring)/2,z,1.96*r,spring-base,0x445050,-1);
  k.arc(x,spring,z,0,r*.974,0x343a39,8,.85);
  for (const d of both) {
    k.panel(x+d*r*.92,(base+spring)/2,z+.064,.155,spring-base,iron);
    k.panel(x+d*r*.31,(base+spring)/2,z+.071,.146,spring-base,bronze);
    k.line([x,spring-.12,z+.079],[x+d*r*.69,spring+.52*r,z+.079],.14,bronze);
  }
  for (const y of [base+.71,spring-.13]) k.panel(x,y,z+.099,r*1.91,.132,bronze);
  k.panel(x,spring+.21*r,z+.12,.119,.68*r,gilt);
}

export function frontGeometry() {
  const k=new Relief();
  harmony(k);
  for (const s of both) wing(k,s);
  balcony(k,false);
  k.panel(0,14.88,38.69,12.26,.48,grey);
  k.panel(0,15.24,38.71,12.43,.26,cream);
  for (const s of both) {
    pilaster(k,s*2.19,38.57,10.09,14.61,.68);
    k.panel(s*2.21,17.12,38.49,.62,3.44,stone);
  }
  const detailed=k.count;
  for (const s of both) {
    grille(k,s*25.8,38.47,.91,5.277,1.655);
    grille(k,s*25.8,38.47,9.17,16.609,1.35);
    for (const x of [14.44,19.87]) {
      grille(k,s*x,35.125,1.01,5.449,2.175);
      grille(k,s*x,35.125,9.29,16.232,1.845);
    }
  }
  for (let i=-2;i<=2;i++) {
    k.panel(2.4*i,2.47,38.04,2.3,3.29,0x403f37,-1);
    k.panel(2.4*i,2.47,38.13,.13,3.29,bronze);
  }
  k.panel(0,4.13,38.15,11.97,.18,bronze);
  balcony(k,true);
  const geometry=k.geometry();
  return {geometry,detailed,skyline:k.count};
}
