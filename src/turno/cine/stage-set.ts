import { CAT, Kit } from "../../world/furniture-models";
import { foldingRow } from "./stage-points";

export type Vec = [number,number,number];
export const ink=0x152124, bronze=0x9c5827, brass=0xf5be59, gold=0xffdf87, dark=0x4a2520;
export const cream=0xffe4a7, wood=0xae582b, oak=0xde8b46, teal=0x00666b, jade=0x139287;
const velvet=0x9d1f2e, scarlet=0xdb3a2b, steel=0x909d95;
const metal=CAT.METAL;

// Orient just the additions, preserving Kit's normal and index layout.
function turn(k:Kit,x:number,z:number,yaw:number,add:()=>void) {
  const start=k.pos.length, c=Math.cos(yaw), s=Math.sin(yaw);
  add();
  for(let i=start;i<k.pos.length;i+=3) {
    const a=k.pos[i], b=k.pos[i+2], nx=k.nor[i], nz=k.nor[i+2];
    k.pos[i]=x+c*a+s*b; k.pos[i+2]=z-s*a+c*b;
    k.nor[i]=c*nx+s*nz; k.nor[i+2]=-s*nx+c*nz;
  }
}

// Reclaimed seats, an armrest to each side and a separate padded seat
// over its hinged wooden pan. The ticket on each back is in stage-type.
function reserved(k:Kit,x:number) {
  k.box(x,.355,0,.568,.065,.478,dark)
    .box(x,.413,0,.555,.074,.455,velvet)
    .box(x,.392,-.23,.53,.012,.008,scarlet)
    .box(x,.703,.268,.586,.587,.064,wood,0,0,.102)
    .box(x,.719,.228,.55,.543,.062,velvet,0,0,.102)
    .box(x,.969,.287,.54,.047,.073,dark,0,0,.102)
    .box(x,.872,.324,.344,.116,.018,brass,metal)
    .box(x,.872,.334,.327,.102,.008,dark)
    .box(x,.634,.302,.53,.014,.013,brass,metal);
  for(let j=-2;j<=2;j++) {
    k.box(x+.098*j,.742,.187,.088,.412,.034,j%2 ? 0xb2262c:0xc43030,0,0,.102);
    k.box(x+.091*j,.718+.036*Math.abs(j),.312,.008,.126-.018*Math.abs(j),.008,brass,metal);
  }
  for(const side of [-1,1]) {
    const a=x+.301*side;
    k.box(a,.023,0,.083,.046,.525,ink,metal)
      .box(a,.309,.058,.053,.555,.174,teal,metal,0,.14)
      .box(a,.304,.055,.056,.476,.052,brass,metal,0,.14)
      .box(a,.598,.034,.067,.039,.512,brass,metal)
      .box(a,.635,.032,.083,.041,.523,wood)
      .box(a,.649,.03,.084,.015,.496,oak)
      .pipe([[a,.23,-.01],[a,.574,-.165]],.023,.014,5,ink,metal)
      .pipe([[a,.062,.21],[a,.944,.295]],.021,.023,6,dark)
      .lathe(a,.289,[[.024,.93],[.024,.989],[0,1]],7,brass,metal);
  }
}

function folding(k:Kit,index:number) {
  const tone=[jade,wood,0x3e7a98,0xd69723][index];
  const frame=index%2 ? ink:steel;
  k.box(0,.441,0,.468,.018,.418,tone)
    .box(0,.425,-.186,.46,.026,.043,frame,metal)
    .box(0,.752,.233,.466,.156,.026,tone,0,0,.146)
    .box(0,.803,.257,.418,.012,.009,cream,0,0,.146)
    .box(0,.156,-.11,.46,.02,.023,frame,metal);
  for (const d of [-1,1]) {
    const a=d*.228;
    k.pipe([[a,.01,-.226],[a,.429,.168],[a,.825,.25]],.015,.014,6,frame,metal)
      .pipe([[a*.91,.01,.203],[a*.91,.434,-.18]],.014,.014,6,frame,metal)
      .disc(a*.9,.751,.249,.011,6,brass,metal);
  }
}

function canopy(k:Kit,small:boolean,lights:Vec[]) {
  // The stepped brackets sit under the lowest marquee lip (5.28 m).
  for (const side of [-1,1]) {
    const x=2.84*side;
    k.box(x,.045,0,.122,.09,1.046,ink,metal)
      .box(x,.053,-.265,.379,.092,.376,ink,metal)
      .box(x,.136,-.274,.366,.084,.308,0x9a6740)
      .box(x,.165,-.301,.167,.071,.289,0xb9864b)
      .lathe(x,-.037,[[.048,.073],[.048,2.37],[.033,2.41],[.033,5.064],[0,5.064]],8,teal,metal)
      .pipe([[x,.077,.48],[x,.867,-.037]],.015,.016,6,steel,metal)
      .pipe([[x,.077,-.49],[x,.867,-.037]],.016,.016,6,steel,metal);
    for(const y of [.19,.85,1.295,2.34,4.62,5.02]) {
      k.lathe(x,-.037,[[.054,y-.052],[.055,y-.031],[.055,y+.029],[.046,y+.042]],7,brass,metal);
    }
    k.box(x,4.72,-.033,.112,.112,.114,ink)
      .box(x,4.792,-.033,.16,.032,.153,brass,metal)
      .box(x,4.838,-.033,.118,.056,.116,bronze,metal)
      .box(x,4.91,-.033,.078,.115,.077,brass,metal);
    // The outer festoon ends at a free-standing speaker mast.
    const px=side*3.34,pz=2.01;
    k.box(px,.035,pz,.45,.07,.455,ink,metal)
      .lathe(px,pz,[[.041,.07],[.041,.88],[.024,.94],[.024,3.35],[0,3.35]],8,brass,metal)
      .box(px,.67,pz,.434,.97,.365,ink)
      .box(px,.67,pz,.387,.955,.379,teal)
      .box(px,.67,pz+.196,.34,.855,.021,dark)
      .disc(px,.812,pz+.208,.153,12,bronze,metal)
      .disc(px,.812,pz+.21,.123,12,ink,CAT.PLAIN)
      .disc(px,.812,pz+.215,.042,10,brass,metal);
    for(let i=0;i<5;i++) k.box(px,.339+i*.056,pz+.21,.282,.016,.014,oak);
    festoon([x,5.06,-.03],[px,3.32,pz],.21,4);
  }
  k.pipe([[-2.85,1.313,0],[2.85,1.313,0]],.104,.104,10,teal,metal)
    .pipe([[-2.70,1.345,.022],[2.70,1.345,.022]],.097,.097,10,cream)
    .box(0,1.214,0,5.73,.066,.12,ink,metal);
  festoon([-2.84,5.06,-.03],[2.84,5.06,-.03],.196,11);

  function festoon(a:Vec,b:Vec,sag:number,num:number) {
    const points:Vec[]=[];
    for(let i=0;i<=num+1;i++) {
      const t=i/(num+1),x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),z=a[2]+(b[2]-a[2])*t;
      points.push([x,y,z]);
      if(!i || i>num) continue;
      const drop=i%2?.135:.179;
      k.box(x,y-drop*.31,z,.021,drop*.62,.021,ink)
        .lathe(x,z,[[.044,y-drop+.053],[.031,y-drop+.099],[.016,y-drop+.107]],6,brass,metal)
        .ball(x,y-drop,z,.054,small?6:8,small?4:5,i%2?0xffbf64:0xffe897,CAT.WARM,1.29);
      lights.push([x,y-drop,z]);
    }
    k.pipe(points,.013,.013,5,ink);
  }
}

function tickets(k:Kit) {
  // A ply counter and a hand lever bolted in front of the old brass kiosk.
  const x=4.95, z=2.76;
  k.box(x,.518,z,1.57,.989,.524,teal)
    .box(x,.083,z,1.64,.166,.58,dark)
    .box(x,.968,z,1.67,.079,.583,bronze,metal)
    .box(x,1.016,z,1.7,.048,.62,oak)
    .box(x,.921,z+.275,1.65,.028,.029,cream,CAT.WARM)
    .box(x,.169,z+.279,1.61,.031,.02,brass,metal);
  for(let i=-8;i<=8;i++) {
    k.box(x+i*.09,.516,z+.27,.026,.693,.027,jade);
    if(Math.abs(i)>6) k.box(x+i*.09,.55,z+.292,.021,.704,.018,brass,metal);
  }
  k.box(x,.53,z+.297,1.21,.46,.043,brass,metal)
    .box(x,.53,z+.321,1.17,.415,.016,velvet)
    .box(x+.49,1.07,z,.33,.06,.291,dark)
    .box(x+.49,1.113,z-.017,.257,.05,.216,brass,metal)
    .box(x+.49,1.162,z-.017,.236,.05,.215,teal)
    .box(x+.49,1.21,z-.034,.181,.052,.158,ink)
    .pipe([[x+.492,1.088,z+.1],[x+.492,1.253,z+.095],[x+.523,1.298,z-.003]],.013,.018,6,brass,metal)
    .box(x+.51,1.301,z-.02,.121,.042,.056,scarlet)
    .box(x-.413,1.058,z,.44,.036,.228,dark,0,.04);
  for(let i=-1;i<=1;i++) {
    const a=i*.138;
    k.box(x-.413+a,1.096,z-a*.04,.123,.042,.18,i===0?0x95e3ba:0xfcc664,0,.04)
      .box(x-.413+a,1.12,z+.04-a*.04,.12,.005,.022,velvet,0,.04);
  }
  k.box(x+.037,1.044,z+.192,.21,.008,.10,cream,0,-.15)
    .box(x+.045,1.049,z+.193,.016,.005,.103,scarlet,0,-.15);
}

export function outside(k:Kit,small:boolean,lights:Vec[]) {
  canopy(k,small,lights);
  reserved(k,-.44); reserved(k,.44);
  foldingRow.forEach(([x,z,yaw],i)=>turn(k,x,z,yaw,()=>folding(k,i)));
  tickets(k);
}
