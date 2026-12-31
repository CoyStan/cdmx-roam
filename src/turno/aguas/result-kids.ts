import { Bookshop, cream, gold, ink, pink, red, teal, wood } from "./books-model";
import { comic } from "./result-art";

const sides=[-1,1],denim=0x2d4177,white=0xfff6dc;
const tones=[0xc87951,0xe7a378],hair=[0x241d27,0x44252a];

// The pose pivots at the elbow. The nib stays on the page no matter
// how wide the child's stroke gets. Opposite hands pin the paper down.
function pencil(i:number,side:number) {
  const k=new Bookshop(),skin=tones[i],x=-side*.113,tint=i?red:teal;
  k.pipe([[0,0,0],[x,.012,.138]],.035,.028,7,skin)
    .ball(x,.012,.141,.034,8,5,skin,0,.88);
  k.pipe([[x-.021*side,-.051,.19],[x+.052*side,.105,.064]],.006,.007,6,tint)
    .pipe([[x-.021*side,-.051,.19],[x-.028*side,-.063,.20]],.006,.001,6,ink)
    .pipe([[x+.052*side,.105,.064],[x+.058*side,.118,.054]],.008,.007,6,pink);
  return k.geometry();
}

function head(k:Bookshop,x:number,i:number) {
  const skin=tones[i],dark=hair[i],y=1.023,z=-.592;
  k.ball(x,y,z,.119,12,8,skin,0,1.093)
    .ball(x,y+.052,z-.024,.131,12,7,dark,0,.94);
  for(const s of sides) {
    k.ball(x+s*.111,y-.021,z,.028,6,5,skin,0,1.15)
      .ball(x+s*.039,y-.036,z+.104,.009,5,4,dark,0,1.25)
      .pipe([[x+s*.022,y-.004,z+.117],[x+s*.051,y-.007,z+.108]],.005,.006,5,dark)
      .ball(x+s*.091,y+.065,z+.047,.041,7,5,dark,0,1.182);
    if(!i) {
      k.ball(x+s*.102,y+.119,z-.049,.047,7,5,gold)
        .ball(x+s*.127,y+.136,z-.052,.055,8,5,dark)
        .ball(x+s*.135,y+.099,z-.068,.041,6,4,dark,0,1.19);
    }
  }
  k.ball(x,y-.057,z+.105,.013,6,4,skin)
    .pipe([[x-.022,y-.073,z+.093],[x,y-.08,z+.092],[x+.021,y-.072,z+.093]],.003,.004,4,0x943e3a);
  for(let j=-2;j<=2;j++)k.ball(x+.033*j,y+.072+.007*j,z+.074-.008*j*j,.043,7,4,dark,0,1.2);
  if(i)for(let j=0;j<3;j++)k.ball(x-.032*j,y+.129+.01*j,z+.028,.049,7,4,dark);
}

export function drawingLesson(k:Bookshop,i:number) {
  const x=i===0?2.155:3.046,side=i===0?-1:1;
  const tint=i?teal:pink,skin=tones[i];
  const z=-.776;
  for(const s of sides) {
    for(const t of sides)k.box(x+s*.16,.177,z+t*.148,.039,.354,.039,wood);
    const knee=x+.087*s;
    k.pipe([[knee,.41,z],[knee,.417,z+.237],[knee,.152,z+.212]],.074,.045,7,denim)
      .box(knee,.129,z+.241,.112,.069,.178,tint)
      .box(knee,.091,z+.241,.117,.022,.18,white);
  }
  const shirt=k.pos.length;
  k.lathe(x,z,[[0,.418],[.138,.424],[.127,.753],[.119,.798],[.078,.832],[0,.837]],10,tint);
  for(let j=shirt;j<k.pos.length;j+=3) {
    k.pos[j+2]+=.194*(k.pos[j+1]-.418);
    k.nor[j+1]=Math.max(-127,Math.min(127,k.nor[j+1]-.194*k.nor[j+2]));
  }
  k.box(x,.35,z,.415,.04,.38,red)
    .pipe([[x,.808,z+.084],[x,.928,z+.141]],.061,.058,7,skin)
    .ball(x,.827,z+.079,.095,7,4,cream,0,.37);
  head(k,x,i);
  k.box(x,.662,-.273,.294,.003,.361,white)
    .panel(x,.665,-.273,.268,.337,comic(i?4:0),0,Math.PI/2);
  for(const s of sides) {
    const elbow=x+s*.161;
    k.pipe([[x+s*.099,.801,z+.077],[elbow,.744,-.586]],.063,.048,7,tint)
      .pipe([[elbow,.744,-.586],[elbow,.728,-.472]],.046,.035,7,skin)
      .ball(elbow,.728,-.472,.035,7,4,skin);
    if(s!==side) {
      k.pipe([[elbow,.728,-.472],[x+s*.13,.704,-.328]],.035,.028,7,skin)
        .pipe([[x+s*.136,.706,-.354],[x+s*.132,.705,-.339]],.031,.031,7,gold)
        .ball(x+s*.12,.687,-.308,.036,7,4,skin,0,.65);
    }
  }
  return {x:x+.161*side,y:.728,z:-.472,shape:pencil(i,side)};
}
