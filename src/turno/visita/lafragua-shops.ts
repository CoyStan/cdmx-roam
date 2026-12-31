import { BufferGeometry, Float32BufferAttribute } from "three";
import { CAT, Kit } from "../../world/furniture-models";
import { art } from "./lafragua-art";

const cream=0xf9eac2, navy=0x112e4a, brass=0xd79142, sun=0xfbad18, iron=0x213034;
const red=0xcb3923, blue=0x0b438b, jade=0x007760, teal=0x22a5a5;

export const corner={x:1484.74,z:-843.72};

// Each frontage is drawn in its own elevation, in metres above the road.
// Turn the two runs into one set of solids and one set of painted faces.
class Shop extends Kit {
  prints:number[]=[];
  uv:number[]=[];
  indices:number[]=[];
  private solidAt=0;
  private paintAt=0;

  panel(x:number,y:number,z:number,w:number,h:number,
        [u,v,du,dv]:readonly number[],side=0) {
    const i=this.prints.length/3;
    for(const [a,b] of [[0,1],[1,1],[1,0],[0,0]]) {
      const d=(a-.5)*w;
      this.prints.push(x+(side ? 0:d),y+(.5-b)*h,z-side*d);
      this.uv.push((u+du*a)/1024,(v+dv*b)/512);
    }
    this.indices.push(i,i+1,i+2,i,i+2,i+3);
  }

  mount(x:number,z:number,dx:number,dz:number) {
    const l=Math.hypot(dx,dz),c=dx/l,s=-dz/l;
    const turn=(p:number[],from:number,normal=false)=>{
      for(let j=from;j<p.length;j+=3) {
        const u=p[j],v=p[j+2];
        p[j]=c*u+s*v+(normal?0:x-corner.x);
        p[j+2]=c*v-s*u+(normal?0:z-corner.z);
      }
    };
    turn(this.pos,this.solidAt); turn(this.nor,this.solidAt,true);
    turn(this.prints,this.paintAt);
    this.solidAt=this.pos.length; this.paintAt=this.prints.length;
  }
}

function vitrolero(k:Shop,x:number,hue:number) {
  k.lathe(x,.255,[[.117,1.09],[.13,1.13],[.13,1.39],[.098,1.49]],9,hue,CAT.GLASS)
   .lathe(x,.255,[[.098,1.49],[.109,1.53],[.085,1.54],[.085,1.58]],9,0xade1db,CAT.GLASS)
   .lathe(x,.255,[[.105,1.56],[.11,1.61],[0,1.62]],9,cream,CAT.METAL)
   .box(x-.044,1.29,.379,.018,.219,.015,0xbfeae6,CAT.GLASS)
   .box(x,1.63,.255,.07,.03,.06,brass,CAT.METAL);
}

function paleteria(k:Shop) {
  // First bay of the residential tower, south edge of block 40. The
  // concrete ledge projects 35 cm at y=4.16–4.44. Carry the painting onto
  // the lip instead of letting the original cornice cut through the art.
  const tile=(lo:number,hi:number,out:number)=>{
    const [u,v,w,h]=art.tile;
    k.box(3.08,(lo+hi)/2,(out-.012)/2,6,hi-lo,out-.012,blue);
    k.panel(3.08,(lo+hi)/2,out,6,hi-lo,[u,v+h*(7.32-hi)/7.2,w,h*(hi-lo)/7.2]);
  };
  tile(.12,4.12,.088);
  tile(4.12,4.48,.405);
  tile(4.48,7.32,.088);
  k.box(3.08,7.36,.097,6.03,.084,.195,cream)
   .box(3.08,4.49,.213,6.03,.049,.426,brass,CAT.METAL)
   .box(3.08,.176,.08,6.03,.16,.16,navy);

  // Folding service hatch with a shaded interior, rim lights and a shelf
  // of fruit waters. The only projections below head height are flush
  // against the building, shallower than a standard street-shop threshold.
  k.box(2.24,1.565,.101,4.055,2.815,.046,navy)
   .box(2.24,.58,.135,3.87,.825,.12,teal)
   .box(2.24,.289,.203,3.86,.093,.03,cream)
   .box(2.24,.377,.208,3.86,.022,.03,sun);
  for(let j=0;j<14;j++) k.box(.456+j*.277,.658,.202,.028,.51,.035,jade);
  for(const x of [.289,4.18]) {
    k.box(x,1.56,.176,.116,2.8,.206,cream)
     .box(x,1.62,.289,.04,2.68,.028,sun,CAT.METAL);
  }
  k.box(2.24,1.034,.202,4.04,.11,.357,cream)
   .box(2.24,1.018,.385,4.07,.048,.02,brass,CAT.METAL)
   .box(1.335,1.816,.162,1.716,1.054,.07,brass)
   .box(3.21,1.789,.143,1.798,1.26,.023,0x285366,CAT.GLASS);
  k.panel(1.335,1.816,.21,1.625,.95,art.menu);
  for(let j=0;j<3;j++) {
    const x=2.643+j*.54;
    vitrolero(k,x,[0xc62d58,0xf69717,0x9ad228][j]);
    k.box(x,1.825,.199,.475,.059,.093,cream)
     .box(x,1.898,.243,.206,.105,.033,[0xdf375d,sun,0x81c74a][j]);
  }
  for(const x of [.79,2.24,3.69]) {
    k.box(x,2.59,.22,.025,.39,.026,iron)
     .lathe(x,.22,[[.143,2.369],[.055,2.495],[0,2.5]],8,brass,CAT.METAL)
     .ball(x,2.369,.22,.075,6,3,0xffd677,CAT.WARM);
  }
  // Enamel lettering and a scalloped striped canvas on folding braces.
  k.box(2.24,3.535,.197,4.052,.987,.236,red)
   .box(2.24,4.027,.191,4.083,.056,.285,cream)
   .box(2.24,3.042,.191,4.083,.051,.285,cream);
  k.panel(2.24,3.535,.331,4,.894,art.lemons);
  for(const x of [.303,4.177])
    k.pipe([[x,2.272,.19],[x,2.681,.921]],.019,.019,5,brass,CAT.METAL);
  const w=4.087/11;
  for(let j=-5;j<=5;j++) {
    const x=2.24+j*w, col=j%2 ? sun:cream;
    k.box(x,2.815,.545,w,.048,.852,col,0,0,.31)
     .box(x,2.622,.945,w,.154,.046,col)
     .disc(x,2.568,.952,w*.5,10,col,CAT.PLAIN);
  }
}

function taquilla(k:Shop) {
  // Two successive garage shutters in bay 27. Keep the original apartment
  // doors, glass blocks and slight gap to the taller building exposed.
  const x=-4.78;
  k.box(x,1.257,.069,5.65,2.259,.138,navy)
   .box(x,.511,.114,5.475,.757,.165,jade)
   .box(x,.687,.204,5.47,.118,.04,cream)
   .box(x,.573,.205,5.47,.057,.04,red);
  for(let j=0;j<3;j++) {
    const a=x-1.927+j*1.048;
    k.box(a,1.641,.157,1.014,1.41,.038,j%2 ? 0x295560:0x214559,CAT.GLASS)
     .box(a,2.127,.192,.954,.044,.03,cream)
     .box(a-.508,1.651,.193,.069,1.437,.062,brass,CAT.METAL)
     .box(a,2.229,.19,.852,.082,.029,0xffcd88,CAT.WARM);
    if(j!==1) {
      k.disc(a,1.607,.193,.137,12,brass,CAT.METAL);
      k.disc(a,1.607,.201,.101,12,iron,CAT.PLAIN);
      k.box(a,1.045,.228,.479,.137,.084,navy)
       .box(a,.956,.222,.741,.072,.34,brass,CAT.METAL);
    } else {
      k.box(a,1.579,.202,.653,.861,.031,cream);
      k.panel(a,1.579,.229,.57,.792,[art.shutter[0]+53,art.shutter[1],90,124]);
    }
  }
  k.box(x+1.692,1.612,.165,1.789,1.22,.155,cream)
   .box(x,2.856,.152,5.63,1.009,.304,red)
   .box(x,3.4,.225,5.731,.112,.45,navy)
   .box(x,2.35,.18,5.68,.07,.36,brass,CAT.METAL)
   .box(x,.897,.174,5.52,.065,.348,cream);
  for(const d of [-2.738,2.738]) k.box(x+d,1.226,.144,.156,2.236,.25,red);
  k.panel(x+1.692,1.612,.256,1.68,1.076,art.board);
  k.panel(x,2.856,.316,5.501,.925,art.coach);
  // Painted by the same hand as the coach. Continue the mountains on
  // the next shutter, under the lock rail.
  k.panel(x-10.25,1.541,.039,5.509,2.809,art.shutter);
  k.box(x-10.25,1.339,.054,5.536,.067,.04,iron,CAT.METAL)
   .box(x-10.25,1.352,.082,.214,.187,.071,brass,CAT.METAL);
  // The arrow points into the sales window from either side of the sign.
  k.box(-.725,3.174,.521,.099,.075,1.042,navy)
   .box(-.725,2.791,.609,.094,.64,.844,sun);
  k.panel(-.665,2.791,.609,.8,.59,art.tickets,1);
  const [u,v,w,h]=art.tickets;
  k.panel(-.785,2.791+.59/6,.609,.8,.59*2/3,[u+w,v,-w,h*2/3],-1);
  k.panel(-.785,2.791-.59/3,.609,.8,.59/3,[u,v+h*2/3,w,h/3],-1);
}

export function shops() {
  const k=new Shop();
  paleteria(k);
  k.mount(corner.x,corner.z,5.90,-36.74);
  taquilla(k);
  k.mount(1484.72,-843.58,7.88,-50.64);
  const panels=new BufferGeometry();
  panels.setAttribute("position",new Float32BufferAttribute(k.prints,3));
  panels.setAttribute("uv",new Float32BufferAttribute(k.uv,2));
  panels.setIndex(k.indices);
  panels.computeVertexNormals();
  return {frames:k.geometry(),panels};
}
