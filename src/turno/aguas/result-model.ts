import { Bookshop, blue, both, cream, gold, ink, pink, red, teal, walnut, wood } from "./books-model";
import { comic, print } from "./result-art";
import { drawingLesson } from "./result-kids";

const tin=0x94938b,navy=0x132f69,pine=0xe3ac62,flat=Math.PI/2;

function frame(k:Bookshop,x:number,z:number) {
  k.box(x,1.46,z-.045,.882,.882,.068,walnut)
    .box(x,1.46,z-.016,.84,.84,.023,gold)
    .panel(x,1.46,z,.811,.811,print.corner,0);
  for(const s of both) {
    k.box(x+.334*s,.922,z-.055,.045,.369,.049,walnut)
      .box(x+.334*s,1.88,z-.012,.067,.079,.049,ink)
      .box(x+.334*s,1.92,z,.033,.052,.012,tin);
  }
}

function pencilTin(k:Bookshop,x:number,z:number) {
  k.lathe(x,z,[[.047,.658],[.054,.769],[.049,.774],[0,.756]],10,red)
    .lathe(x,z,[[.053,.707],[.054,.714]],10,cream);
  for(let i=0;i<8;i++) {
    const dx=.046*Math.cos(2.4*i),dz=.046*Math.sin(2.4*i),y=.818+.013*(i%4);
    k.pipe([[x+dx*.5,.745,z+dz*.5],[x+dx,y,z+dz]],.007,.006,5,[gold,blue,pink,ink][i%4])
      .pipe([[x+dx,y,z+dz],[x+1.1*dx,y+.013,z+1.1*dz]],.006,.001,5,pine);
  }
}

function roof(k:Bookshop) {
  // Cantilever the left corner. It clears the rounded kerb and the
  // striped Pan dulce trolley at the old pitch (0,0), roof and all.
  for(const x of [-1.075,3.47]) {
    k.box(x,1.416,-1.264,.074,2.832,.074,ink)
      .box(x,.039,-1.264,.204,.078,.204,navy)
      .pipe([[x,1.95,-1.257],[x,2.578,.504]],.02,.021,6,tin)
      .pipe([[x,2.834,-1.34],[x,2.55,.87]],.029,.032,6,ink);
  }
  const left=-1.22,width=4.84;
  k.box(1.2,2.701,-.234,width,.055,2.277,blue,0,0,.128)
    .box(1.2,2.358,.887,width,.425,.052,navy)
    .panel(1.2,2.356,.919,2.725,.391,print.sign,0);
  // Look straight up from the aisle. The children have pasted the
  // redrawn pages inside the new roof, safe even if it rains again.
  const pitch=-flat-.128;
  k.panel(1.2,2.665,-.239,1.76,1.76,print.corner,0,pitch);
  for(const s of both) {
    k.panel(1.2+1.476*s,2.665,-.239,.851,1.088,comic(s<0?1:3),0,pitch);
  }
  for(let i=0;i<16;i++) {
    const x=left+(i+.5)*width/16;
    k.box(x,2.737,-.225,.019,.012,2.267,0x327ac9,0,0,.128)
      .disc(x,2.158,.889,.151,11,gold,0)
      .disc(x,2.162,.891,.14,11,blue,0);
    if(i<3||i>12)k.box(x,2.357,.922,.217,.42,.016,i%2?blue:0x2978ca);
    k.disc(x,2.09,.894,.019,7,gold,0);
  }
  for(const x of [-1.075,3.47]) {
    k.box(x,2.736,-.226,.106,.023,2.304,gold,0,0,.128);
    for(let i=0;i<4;i++)k.box(x,1.805+.036*i,-1.265,.079,.019,.082,i%2?cream:red);
  }
}

function exchange(k:Bookshop) {
  // A narrow swap shelf, bolted to the rear upright behind the cart.
  const x=-.777;
  k.box(x,.922,-1.291,.613,1.844,.076,teal)
    .box(x,1.708,-1.233,.583,.204,.042,wood)
    .panel(x,1.708,-1.207,.567,.18,print.trade,0);
  for(const s of both)k.box(x+.281*s,.807,-1.135,.04,1.614,.334,walnut);
  for(let i=0;i<4;i++) {
    const y=.09+i*.376;
    k.box(x,y,-1.135,.594,.04,.369,wood)
      .box(x,y-.022,-.97,.6,.032,.028,gold);
    if(i%2) {
      for(let j=0;j<12;j++) {
        const tint=[ink,gold,pink,blue,teal,red][(j*5+i)%6],h=.21+.096*Math.sin(j*13+i*7)**2;
        const u=x+(j-5.5)*.043;
        k.box(u,y+.02+h/2,-1.117,.041,h,.229,tint)
          .box(u,y+h,-1.001,.038,.012,.005,cream);
      }
    } else for(const s of both)for(let j=0;j<5;j++) {
      const yaw=.08*Math.cos(j*4+i*7+s),u=x+.127*s,t=y+.042+.046*j;
      k.box(u,t,-1.1,.215,.039,.253,cream,0,yaw)
        .box(u,t+.022,-1.1,.222,.007,.261,[pink,teal,gold,red,blue][(i+j)%5],0,yaw);
    }
  }
}

export function cordoba() {
  const k=new Bookshop();
  roof(k);
  exchange(k);
  // One loaded bookshelf and an open aisle to the left so delivery
  // runners heading from Córdoba to Durango can still cut the corner.
  k.box(2.235,.996,-1.252,2.477,1.992,.201,walnut);
  for(let j=0;j<6;j++) {
    const y=.219+j*.311;
    k.box(2.227,y-.145,-1.151,2.477,.038,.205,wood)
      .panel(2.227,y,-1.145,2.401,.256,print.shelf,0);
  }
  k.box(2.25,.624,-.254,2.55,.067,.635,wood)
    .box(2.25,.541,.013,2.52,.128,.059,navy)
    .box(2.25,.489,.05,2.5,.024,.016,gold)
    .box(1.37,.73,-.25,.8,.145,.573,pine);
  for(const x of [1.042,3.462])for(const z of [-.504,.002])k.box(x,.311,z,.067,.622,.067,walnut);
  frame(k,1.36,-.14);
  k.box(2.846,1.637,-1.074,1.166,.339,.056,gold)
    .panel(2.846,1.637,-1.042,1.133,.323,print.placard,0);
  const far=k.idx.length;
  pencilTin(k,2.608,-.248);
  for(let i=0;i<5;i++) {
    const h=.801+.036*i,a=Math.sin(i+3)*.138;
    k.box(1.36,h,-.139,.218,.032,.192,cream,0,a)
      .box(1.36,h+.017,-.139,.228,.006,.21,[red,blue,teal][i%3],0,a);
  }
  for(const s of both) {
    k.box(2.617+s*.136,.667,-.203,.015,.015,.138,s>0?red:teal,0,s*.55)
      .ball(2.617+s*.136,.667,-.203,.009,5,3,cream);
  }
  for(let i=0;i<4;i++) {
    const x=1.238+i*.294;
    k.box(x,.413,.062,.248,.321,.006,pine)
      .panel(x,.413,.068,.231,.303,comic([1,2,3,5][i]),0)
      .box(x,.569,.065,.031,.075,.032,i%2?red:blue);
  }
  const moving=[drawingLesson(k,0),drawingLesson(k,1)];
  return {set:k.geometry(),moving,far};
}

function flags() {
  const k=new Bookshop(),cord:[number,number,number][]=[];
  const sag=(x:number)=>-.143*(1-x*x/1.1556);
  for(let i=0;i<15;i++) {
    const x=(i-7)*1.075/7;
    cord.push([x,sag(x),0]);
  }
  k.pipe(cord,.009,.009,5,ink);
  for(let i=0;i<6;i++) {
    const x=(i-2.5)*.331,y=sag(x),height=.398+.022*Math.sin(i*21);
    const pitch=.112*Math.sin(i*4),mid=-height*.5;
    const cy=y+mid*Math.cos(pitch),cz=-mid*Math.sin(pitch);
    k.box(x,cy,cz,.307,height,.008,cream,0,0,-pitch)
      .panel(x,cy,cz+.006,.301,height-.008,comic(i),0,pitch)
      .panel(x,cy,cz-.006,.299,height-.008,comic(i),Math.PI,-pitch)
      .box(x,y,.001,.034,.094,.029,i%2?gold:teal)
      .box(x,y,.019,.035,.018,.011,ink);
  }
  return {x:2.809,y:2.805,z:1.037,shape:k.geometry()};
}

function sewing(k:Bookshop) {
  // The original striped lona, now patched. Half of it is still on
  // the roll. The rest is pulled flat over the lip of the counter.
  k.box(2.395,.875,.613,.959,.054,.451,red)
    .box(2.395,.667,.824,.965,.458,.039,red)
    .panel(2.395,.667,.849,.946,.445,print.patch,0)
    .box(2.395,.448,.835,.973,.026,.038,navy)
    .box(2.395,.473,.857,.963,.012,.009,gold);
  for(let i=0;i<9;i++) {
    const x=1.913+i*.107,color=i%2?cream:red;
    k.box(x+.054,.902,.573,.108,.011,.39,color)
      .pipe([[x,.985,.343],[x+.107,.985,.343]],.107,.107,10,color);
  }
  for(const x of [1.913,2.876]) {
    k.pipe([[x-.047,.985,.343],[x+.047,.985,.343]],.031,.031,7,walnut);
  }
  // Wound cotton, a loose end and brass scissors.
  k.lathe(3.18,.668,[[.04,.86],[.041,.99],[0,.99]],8,pine)
    .lathe(3.18,.668,[[.041,.874],[.041,.968]],10,gold);
  k.pipe([[3.18,.917,.703],[3.168,.857,.715],[2.951,.86,.7],[2.759,.908,.762]],.0026,.003,4,gold);
  for(const s of both) {
    const loop:[number,number,number][]=[];
    for(let i=0;i<=8;i++)loop.push([3.397+.024*Math.cos(i*Math.PI/4),.861,.641+s*.031+.023*Math.sin(i*Math.PI/4)]);
    k.pipe(loop,.005,.005,5,gold)
      .pipe([[3.37,.862,.641+s*.026],[3.235,.865,.641-s*.039]],.009,.003,5,tin);
  }
}

export function orizaba() {
  const k=new Bookshop();
  // The left clip fastens to the right-hand valance of Fonda La Roma.
  // Leave the menu, Vera's camera axis, the bread and the steam untouched.
  k.box(1.735,2.85,1.031,.048,.396,.057,ink)
    .box(3.885,1.527,.712,.07,3.054,.07,ink)
    .box(3.885,.059,.712,.23,.118,.23,navy)
    .pipe([[3.885,2.379,.717],[3.885,2.89,1.03],[3.885,3.094,1.03]],.027,.027,6,ink)
    .box(2.81,3.052,1.04,2.264,.364,.057,gold)
    .panel(2.81,3.052,1.073,2.237,.327,print.sign,0)
    .panel(2.81,3.052,1.007,2.237,.327,print.sign,Math.PI);
  k.box(2.815,.807,.35,1.905,.083,.876,wood)
    .box(2.815,.463,.714,1.851,.589,.052,teal)
    .box(2.815,.212,.743,1.844,.033,.022,gold)
    .panel(3.291,.525,.746,.787,.223,print.placard,0);
  for(const x of [1.932,3.712])for(const z of [.024,.671])k.box(x,.407,z,.065,.812,.066,walnut);
  frame(k,2.93,.25);
  const far=k.idx.length;
  sewing(k);
  for(let i=0;i<4;i++) {
    const h=.861+i*.022;
    k.box(3.54,h,.375,.211,.021,.267,cream).box(3.54,h+.011,.375,.219,.003,.273,i%2?pink:gold);
  }
  k.panel(3.54,.941,.375,.216,.271,comic(1),0,flat);
  return {set:k.geometry(),moving:[flags()],far};
}
