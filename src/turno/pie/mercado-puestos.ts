import { BufferGeometry, Float32BufferAttribute } from "three";
import { CAT, Kit } from "../../world/furniture-models";
import { art } from "./mercado-art";

const ink=0x102d36, black=0x191b21, jade=0x00786c, coral=0xd1432c;
const milk=0xffe7bc, sun=0xffb13a, blue=0x365876, chrome=0xc8ced0;
const wood=0x804022, pine=0xc57a3c, brass=0xe7a344, copper=0xaa5a32;
const metal=CAT.METAL, pi=Math.PI, flat=-pi/2;

class Market extends Kit {
  private prints:number[]=[];
  private uvs:number[]=[];
  private faces:number[]=[];
  panel(x:number,y:number,z:number,w:number,h:number,
        [u,v,du,dv]:readonly number[],yaw=0,pitch=0) {
    const i=this.prints.length/3,c=Math.cos(yaw),s=Math.sin(yaw);
    for(const [a,b] of [[0,1],[1,1],[1,0],[0,0]]) {
      const dx=(a-.5)*w,dy=(.5-b)*h,dz=Math.sin(pitch)*dy;
      this.prints.push(x+c*dx+s*dz,y+Math.cos(pitch)*dy,z+c*dz-s*dx);
      this.uvs.push((u+a*du)/1024,(v+b*dv)/512);
    }
    this.faces.push(i,i+1,i+2,i,i+2,i+3);
  }
  artwork() {
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(this.prints,3));
    g.setAttribute("uv",new Float32BufferAttribute(this.uvs,2));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    return g;
  }
  // Stage a complete object at an angle without individual scene nodes.
  turn(x:number,y:number,z:number,yaw:number,draw:()=>void) {
    const first=this.pos.length, c=Math.cos(yaw),s=Math.sin(yaw);
    draw();
    for(let i=first;i<this.pos.length;i+=3) {
      const a=this.pos[i],b=this.pos[i+2],n=this.nor[i],m=this.nor[i+2];
      this.pos[i]=x+c*a+s*b;
      this.pos[i+1]+=y;
      this.pos[i+2]=z+c*b-s*a;
      this.nor[i]=c*n+s*m;
      this.nor[i+2]=c*m-s*n;
    }
  }
}

function roof(k:Market) {
  // Hang both awnings off the market's valance, setting the adjacent
  // pitches at slightly different heights. Leave the vendor bay open.
  for(const x of [-1.19,1.19,3.76]) {
    const h=x>2 ? 2.33:2.49;
    k.box(x,h/2,.47,.046,h,.046,ink,metal)
     .box(x,.056,.47,.112,.112,.112,black)
     .pipe([[x,h-.38,.47],[x,h+.036,-.04]],.017,.017,4,chrome,metal)
     .pipe([[x,h,.61],[x,h+.18,-1.46]],.021,.021,5,chrome,metal);
  }
  for(const x of [-1.19,1.19]) {
    k.box(x,1.322,-1.35,.047,2.644,.047,ink,metal)
     .box(x,2.504,.06,.047,.083,1.133,brass,metal,0,.092);
  }
  k.box(0,2.595,-.36,2.485,.041,2.12,jade,0,0,.084)
   .box(0,2.483,.702,2.488,.119,.042,ink)
   .box(0,2.434,.722,2.49,.031,.023,sun)
   .box(0,2.225,.697,2.286,.441,.052,ink)
   .box(0,2.013,.706,2.308,.033,.062,copper,metal);
  k.panel(0,2.224,.73,2.213,.394,art.camera);
  for(const side of [-1,1]) {
    k.box(side*1.198,2.591,-.36,.064,.056,2.12,sun,0,0,.084);
    for(const y of [2.064,2.39]) k.disc(side*1.087,y,.735,.011,7,brass,metal);
  }
  // Street-facing buy-back board, visible on the way up Comonfort.
  k.box(-1.19,1.921,-.542,.056,.745,.667,ink)
   .box(-1.19,2.278,-.444,.048,.033,1.792,chrome,metal)
   .box(-1.19,1.568,-.444,.048,.033,1.792,ink,metal);
  k.panel(-1.222,1.921,-.542,.624,.708,art.repair,-pi/2);
  // Lacquer-red striped tarp, folded down at the front.
  for(let j=0;j<11;j++) {
    const x=1.358+j*.237, tint=j%3===1 ? milk:coral;
    k.box(x,2.435,-.448,.237,.038,2.03,tint,0,0,.077)
     .box(x,2.306,.563,.237,.117,.032,tint)
     .disc(x,2.245,.569,.1185,8,tint,0);
  }
  k.box(2.505,2.028,.437,1.383,.507,.039,ink)
   .box(2.505,2.046,.409,2.5,.028,.03,chrome,metal)
   .box(3.76,1.227,-1.35,.044,2.454,.044,ink,metal)
   .box(1.286,2.13,-1.35,4.962,.033,.039,ink,metal);
  k.panel(2.505,2.028,.461,1.35,.485,art.discs);
  for(const x of [-.978,.69,1.64,3.238]) {
    const y=x<1 ? 1.818:1.894;
    k.pipe([[x,2.13,-1.35],[x,y,-1.35]],.009,.009,4,black)
     .lathe(x,-1.35,[[.087,y],[.026,y+.075],[.026,y+.1],[0,y+.105]],7,copper,metal)
     .ball(x,y-.011,-1.35,.051,6,3,0xffdd9b,CAT.WARM);
  }
}

function counters(k:Market) {
  // Clearance around the scene's removable viewer is at least .72 × .54 m.
  // Put the printed cloth exactly at y=.92 and recess the board beneath it.
  k.box(0,.854,0,2.193,.118,.982,wood)
   .box(0,.898,0,2.195,.033,.984,0x6d2940)
   .box(0,.466,.453,2.142,.766,.03,0x025a58)
   .box(0,.115,.47,2.147,.053,.026,sun)
   .box(0,.677,.47,2.145,.21,.024,ink);
  k.panel(0,.92,0,2.18,.972,art.cloth,0,flat);
  k.panel(0,.676,.485,2.12,.177,art.film);
  for(const x of [-1,1]) for(const z of [-.402,.402]) {
    k.box(x,.41,z,.084,.82,.078,wood)
     .box(x,.055,z,.095,.11,.084,brass,metal);
  }
  for(let j=-4;j<=4;j++) {
    const x=j*.205;
    k.box(x,.348,.477,.065,.406,.022,j%2 ? jade:0x0e6b63)
     .box(x,.193,.489,.066,.021,.017,coral);
  }
  k.box(2.5,.752,-.09,2.34,.085,.923,wood)
   .box(2.5,.796,-.09,2.359,.034,.938,pine)
   .box(2.5,.49,.272,2.25,.536,.047,0xa73324)
   .box(2.5,.265,.289,2.257,.046,.033,milk);
  for(const x of [1.445,3.545]) for(const z of [-.467,.217])
    k.box(x,.379,z,.092,.758,.092,ink,metal);
}

function platters(k:Market) {
  // Lids of two record boxes, with a row of LPs in front.
  for(const side of [-1,1]) {
    const x=side<0 ? 1.68:3.33, sleeve=side<0 ? art.salsa:art.bolero;
    k.box(x,.945,-.062,.526,.264,.72,wood)
     .box(x,1.059,-.053,.389,.427,.452,ink)
     .box(x,1.173,-.39,.216,.268,.035,pine)
     .box(x,1.482,-.389,.501,.501,.049,ink);
    k.panel(x,1.482,-.36,.457,.457,sleeve);
    for(let i=0;i<3;i++) k.box(x,.865+i*.083,.309,.531,.065,.035,pine);
    k.box(x,.928,.33,.205,.067,.02,brass,metal)
     .box(x,.934,.342,.122,.032,.013,ink);
    for(let j=0;j<6;j++)
      k.box(x+(j%2 ? .017:0),1.111+.026*(j%3),.226-j*.095,.422,.349,.043,[sun,blue,milk,coral,black,jade][j]);
    k.disc(x,1.133,.252,.156,14,black,0)
     .disc(x,1.133,.256,.062,10,side<0 ? coral:sun,0);
  }
  // Keep the gramophone's trumpet in silhouette when travelling past.
  k.box(2.49,.944,-.083,.688,.26,.583,wood)
   .box(2.49,.864,-.083,.714,.056,.611,brass,metal)
   .box(2.49,1.083,-.083,.72,.063,.615,copper)
   .lathe(2.487,-.037,[[.237,1.114],[.237,1.137],[0,1.137]],14,black)
   .pipe([[2.321,1.1,-.247],[2.321,1.38,-.247],[2.445,1.475,-.152]],.034,.057,7,brass,metal);
  k.turn(2.445,1.475,-.152,-.33,()=>{
    // Turn the brass back on itself at the rolled lip so the bell has a
    // hollow throat when seen from the street as well as from above.
    const start=k.pos.length;
    k.lathe(0,0,[[.056,0],[.072,.158],[.138,.251],[.24,.306],[.245,.32],[.233,.326]],12,brass,metal)
     .lathe(0,0,[[.233,.326],[.125,.26],[.061,.159],[.049,.072]],12,copper,metal)
     .lathe(0,0,[[.049,.072],[0,.071]],12,black);
    const c=Math.cos(1.405),s=Math.sin(1.405);
    for(const a of [k.pos,k.nor]) for(let i=start;i<a.length;i+=3) {
      const y=a[i+1],z=a[i+2];
      a[i+1]=y*c-z*s;
      a[i+2]=y*s+z*c;
    }
  });
}

function lamp(k:Market) {
  k.lathe(.777,-.297,[[.109,.92],[.109,.952],[.034,.988]],10,jade,metal)
   .pipe([[.777,.976,-.297],[.896,1.325,-.297],[.67,1.539,-.197]],.015,.014,6,brass,metal)
   .disc(.896,1.325,-.274,.028,7,brass,metal)
   .lathe(.67,-.197,[[.132,1.382],[.082,1.489],[.043,1.501],[.038,1.565],[0,1.566]],10,jade,metal)
   .lathe(.67,-.197,[[0,1.38],[.137,1.38],[.137,1.399]],10,brass,metal)
   .ball(.67,1.379,-.197,.057,8,4,0xffdda1,CAT.WARM);
}

function glass(k:Market,x:number,y:number,z:number,r:number,deep:number) {
  k.pipe([[x,y,z],[x,y,z+deep]],r,r*.93,10,black,metal)
   .disc(x,y,z+deep,r,12,brass,metal)
   .disc(x,y,z+deep+.002,r*.84,12,ink,CAT.GLASS)
   .disc(x-r*.32,y+r*.37,z+deep+.003,r*.16,6,0xbcf5ed,CAT.GLASS);
}

// Folding mahogany view camera with pleated leather bellows.
function bellows(k:Market) {
  k.box(0,.021,0,.28,.042,.331,wood)
   .box(0,.153,-.131,.272,.299,.046,pine)
   .box(0,.154,-.019,.206,.21,.201,black)
   .box(0,.154,.107,.225,.247,.05,pine)
   .box(0,.162,.134,.169,.173,.012,wood);
  for(const side of [-1,1]) {
    k.box(.125*side,.041,0,.018,.025,.337,brass,metal)
     .box(.117*side,.172,.095,.019,.281,.02,brass,metal)
     .disc(.084*side,.26,.136,.011,6,brass,metal);
  }
  for(let j=0;j<6;j++) k.box(0,.154,-.096+j*.032,.222,.229,.012,0x512332);
  glass(k,0,.162,.14,.059,.089);
}

function tripod(k:Market) {
  k.turn(-1.606,1.252,-.075,-.5,()=>bellows(k));
  for(let i=0;i<3;i++) {
    const x=Math.sin(i*2*pi/3), z=Math.cos(i*2*pi/3);
    k.pipe([[-1.606+x*.32,0,-.075+z*.32],[-1.606+x*.049,1.221,-.075+z*.049]],.021,.036,5,pine)
     .pipe([[-1.606+x*.197,.574,-.075+z*.197],[-1.606+x*.185,.631,-.075+z*.185]],.037,.037,5,brass,metal);
  }
  k.lathe(-1.606,-.075,[[.134,1.205],[.134,1.252],[0,1.252]],8,black,metal);
}

function tabletop(k:Market) {
  k.turn(-.79,.92,-.03,.403,()=>bellows(k));
  // Twin-lens reflex on a well-travelled leather case.
  k.turn(.831,.92,.061,-.41,()=>{
    k.box(0,.044,0,.262,.088,.192,wood)
     .box(0,.08,0,.269,.019,.201,copper)
     .box(0,.057,.105,.049,.031,.014,brass,metal)
     .box(0,.197,0,.143,.215,.121,black)
     .box(0,.302,0,.148,.013,.123,chrome,metal)
     .box(0,.193,.06,.13,.205,.014,chrome,metal)
     .box(0,.194,.07,.117,.196,.01,ink);
    for(const y of [.147,.241]) glass(k,0,y,.076,.044,.029);
    k.pipe([[.066,.185,.011],[.093,.185,.011]],.029,.029,8,black,metal);
  });
  // One silver rangefinder and an ochre half-frame compact. Keep the
  // barrels clear of the borrowed lightbox.
  for(const side of [-1,1]) {
    k.turn(side<0 ? -.48:.53,.92,side<0 ? .156:.083,-side*.282,()=>{
      k.box(0,.051,0,.184,.102,.075,side<0 ? black:coral)
       .box(0,.101,0,.185,.026,.076,chrome,metal)
       .box(0,.006,0,.184,.012,.077,chrome,metal)
       .box(.051,.098,.04,.037,.023,.008,ink,CAT.GLASS)
       .lathe(-.067,0,[[.017,.113],[.017,.128],[0,.128]],7,chrome,metal);
      glass(k,-.006,.052,.038,.043,.05);
    });
  }
  // Film and an old proof picked out for a regular on Sunday.
  k.box(-.458,.966,-.232,.102,.092,.092,sun,0,.17)
   .box(-.557,.955,-.264,.062,.07,.062,black,0,-.15);
  k.panel(-.458,1.014,-.232,.098,.082,art.rolls,.17,flat);
  k.panel(-.453,.924,-.119,.153,.071,art.tag,-.16,flat);
  for(const [x,z] of [[.518,-.264],[.591,-.302],[.594,-.237]]) {
    k.lathe(x,z,[[.029,.92],[.029,1.001],[0,1.001]],8,black)
     .lathe(x,z,[[.03,.927],[.03,.991]],8,x<.55 ? coral:sun)
     .lathe(x,z,[[.013,1],[.013,1.009],[0,1.009]],6,chrome,metal);
  }
}

export function puestos() {
  const k=new Market();
  roof(k);
  counters(k);
  platters(k);
  tripod(k);
  lamp(k);
  const far=k.idx.length;
  tabletop(k);
  return { goods:k.geometry(), prints:k.artwork(), far };
}
