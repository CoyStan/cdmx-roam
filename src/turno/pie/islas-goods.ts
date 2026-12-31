import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";
import { CAT, Kit } from "../../world/furniture-models";
import { press } from "./islas-print";

type Art=typeof press[keyof typeof press];
type Point=[number,number,number];
const wood=0xad613c,pine=0xeab77d,ink=0x172339,metal=0x8c9691;
const blue=0x1d43bf,sea=0x138479,cream=0xffefcc,gold=0xffcc32,red=0xee4529;
const flat=-Math.PI/2;
export const height=.775;

class Fair extends Kit {
  pages:number[]=[];
  private uvs:number[]=[];
  private paper:number[]=[];

  print(crop:Art,x:number,y:number,z:number,w:number,h:number,pitch=0,folds=0) {
    const [u,v,du,dv]=crop,steps=folds?28:1;
    for(let n=0;n<=steps;n++) {
      const t=n/steps,edge=folds*(.5+.5*Math.sin(8*Math.PI*t));
      const j=this.paper.length/3;
      for(const k of [1,0]) {
        const dy=h*(.5-k)-k*edge*.54;
        this.paper.push(x+w*(t-.5),y+dy*Math.cos(pitch),z+dy*Math.sin(pitch)+edge);
        this.uvs.push((u+du*t)/1024,(v+dv*k)/768);
      }
      if(n)this.pages.push(j-2,j,j+1,j-2,j+1,j-1);
    }
  }
  prints() {
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(this.paper,3));
    g.setAttribute("uv",new Float32BufferAttribute(this.uvs,2));
    g.setIndex(this.pages);g.computeVertexNormals();
    return g;
  }
  place(x:number,y:number,z:number,yaw:number,draw:()=>void) {
    const a=this.pos.length,b=this.paper.length,c=Math.cos(yaw),s=Math.sin(yaw);
    draw();
    const rotate=(p:number[],start:number,translate:boolean)=>{
      for(let i=start;i<p.length;i+=3) {
        const dx=p[i],dz=p[i+2];
        p[i]=c*dx+s*dz+(translate?x:0);
        p[i+2]=c*dz-s*dx+(translate?z:0);
        if(translate)p[i+1]+=y;
      }
    };
    rotate(this.pos,a,true);rotate(this.nor,a,false);rotate(this.paper,b,true);
  }

  // A light hem and a shaded underside on the same curved parasol.
  cloth(a:Point,b:Point,c:Point,d:Point,hex:number) {
    const color=new Color(hex),base=new Vector3(...a);
    const normal=new Vector3(...b).sub(base).cross(new Vector3(...c).sub(base)).setLength(127);
    for(const side of [-1,1]) {
      const first=this.pos.length/3,tone=normal.y*side<0 ? 210:255;
      for(const p of [a,b,c,d]) {
        this.pos.push(...p);
        this.nor.push(normal.x*side,normal.y*side,normal.z*side);
        this.tone.push(tone*Math.sqrt(color.r),tone*Math.sqrt(color.g),tone*Math.sqrt(color.b),0);
      }
      this.idx.push(first,first+1,first+2,first,first+2,first+3);
    }
  }
}

function shade(k:Fair) {
  k.lathe(0,0,[[.2,0],[.2,.047],[.07,.093],[.033,.14]],12,ink)
    .lathe(0,0,[[.027,.1],[.021,2.71],[0,2.71]],9,metal,CAT.METAL)
    .lathe(0,0,[[.05,2.655],[.042,2.731],[0,2.747]],10,gold);
  for(let i=0;i<12;i++) {
    const tint=[blue,cream,red,cream][i%4];
    const p=(t:number,r:number,y:number):Point=>{
      const a=(i+t)*Math.PI/6;
      return [Math.cos(a)*r,y,Math.sin(a)*r];
    };
    k.pipe([[0,1.99,0],p(0,.63,2.485),p(0,1.19,2.143)],.009,.006,5,pine);
    for(let j=0;j<3;j++) {
      const a=j/3,b=(j+1)/3;
      const mid=(t:number)=>p(t,.64,2.50+.03*Math.sin(t*Math.PI));
      const edge=(t:number)=>p(t,1.2,2.155+.017*Math.sin(t*Math.PI));
      const hem=(t:number)=>p(t,1.204,2.105-.064*Math.sin(t*Math.PI));
      k.cloth(p(a,.032,2.683),mid(a),mid(b),p(b,.032,2.683),tint);
      k.cloth(mid(a),edge(a),edge(b),mid(b),tint);
      k.cloth(edge(a),hem(a),hem(b),edge(b),tint);
    }
  }
}

function chair(k:Fair,color:number) {
  for(const x of [-.214,.214]) {
    k.pipe([[x,.014,.22],[x,.41,-.15],[x,.799,-.25]],.015,.015,6,metal,CAT.METAL)
      .pipe([[x,.014,-.23],[x,.427,.181]],.015,.015,6,metal,CAT.METAL)
      .box(x,.018,.22,.037,.036,.047,ink).box(x,.018,-.23,.037,.036,.047,ink);
  }
  k.box(0,.427,0,.445,.035,.399,color)
    .box(0,.72,-.227,.468,.162,.035,color,0,0,-.213)
    .box(0,.805,-.248,.469,.012,.034,cream)
    .pipe([[-.214,.233,.013],[.214,.233,.013]],.012,.012,6,metal,CAT.METAL);
}

function table(k:Fair) {
  for(const x of [-.781,.781]) {
    for(const s of [-1,1]) {
      k.pipe([[x,.018,.341*s],[x,.363,0],[x,.729,-.329*s]],.022,.022,6,sea,CAT.METAL)
       .box(x,.02,.341*s,.066,.039,.073,ink);
    }
    k.box(x,.722,0,.062,.033,.745,metal,CAT.METAL);
  }
  k.pipe([[-.81,.363,0],[.81,.363,0]],.021,.021,8,metal,CAT.METAL)
   .box(0,.754,0,1.96,.039,.82,wood)
   .box(0,.756,.403,1.96,.018,.016,pine)
   .box(0,.483,.417,1.855,.46,.009,blue);
  k.print(press.desk,0,height,0,1.958,.819,flat);
  k.print(press.banner,0,.486,.425,1.848,.45,0,.014);
  for(const x of [-.868,-.31,.319,.853]) {
    k.box(x,.739,.433,.052,.063,.036,blue)
     .pipe([[x-.014,.746,.446],[x-.026,.785,.449],[x+.026,.785,.449],[x+.014,.746,.446]],.003,.003,4,metal,CAT.METAL);
  }
}

function rack(k:Fair) {
  for(const x of [-.331,.331]) {
    k.box(x,.824,-.017,.034,1.657,.044,wood,0,0,-.163)
     .box(x,.562,-.113,.033,1.156,.045,wood,0,0,.24);
  }
  k.box(0,1.34,-.115,.6,.709,.021,pine,0,0,-.163);
  k.print(press.fair,0,1.342,-.101,.50,.676,-.163);
  for(let row=0;row<2;row++) {
    const y=.305+.341*row,z=.084-.053*row;
    k.box(0,y,z,.742,.026,.18,wood);
    for(let i=0;i<3;i++) {
      const x=(i-1)*.211;
      k.box(x,y+.163,z,.202,.292,.026,cream,0,0,-.195);
      k.print([press.metro,press.issue,press.bird,press.clay][(i+row*2)%4],x,y+.164,z+.016,.199,.287,-.195);
    }
    k.box(0,y+.036,z+.083,.731,.052,.026,sea);
  }
  k.box(0,.279,.194,.36,.129,.035,red);
  k.print(press.sign,0,.279,.214,.351,.124);
}

function stack(k:Fair,cover:Art,n:number) {
  for(let i=0;i<n;i++) {
    const a=Math.sin(i*2)*.041;
    k.box(0,.014+.03*i,0,.224,.028,.292,i%2?cream:0xf7d599,0,a)
     .box(-.108,.014+i*.03,.108*a,.009,.029,.294,i%2?red:blue,0,a);
  }
  k.place(0,.03*n,0,.041*Math.sin((n-1)*2),()=>k.print(cover,0,0,0,.222,.292,flat));
}

function onPress(k:Fair) {
  // Keep the cutting mat and reader's reach clear for the two-page proof.
  k.place(-.607,height,.147,.095,()=>stack(k,press.clay,3));
  k.place(.651,height,.145,-.16,()=>stack(k,press.issue,4));
  k.place(.679,height,-.213,-.25,()=>{
    k.box(0,.016,0,.337,.032,.167,wood)
      .box(0,.208,-.014,.292,.376,.027,blue,0,0,-.22)
      .box(0,.037,.067,.335,.021,.022,pine);
    k.print(press.issue,0,.208,.003,.28,.368,-.22);
  });
  // Inés brought the painted pencil pot and a blue binder clip from the fair.
  k.place(-.744,height,-.203,0,()=>{
    k.lathe(0,0,[[.049,0],[.061,.041],[.067,.119],[.062,.136],[.05,.132],[.05,.049],[0,.048]],13,cream)
     .lathe(0,0,[[.06,.04],[.063,.061],[.065,.079]],13,blue)
     .lathe(0,0,[[.067,.116],[.063,.135]],13,blue)
     .pipe([[-.052,.11,0],[-.096,.113,0],[-.119,.087,0],[-.109,.055,0],[-.05,.049,0]],.009,.009,6,cream);
    for(let i=0;i<6;i++) {
      const a=i*1.89,x=Math.cos(a),z=Math.sin(a),y=.225+.031*(i%3);
      k.pipe([[x*.014,.06,z*.014],[x*.068,y,z*.068]],.006,.006,6,[red,ink,sea,gold,blue,cream][i])
       .pipe([[x*.068,y,z*.068],[x*.074,y+.023,z*.074]],.006,.0007,6,pine);
    }
  });
  k.place(-.534,height,-.19,.265,()=>{
    k.box(0,.012,0,.139,.023,.101,ink).box(0,.025,0,.124,.005,.086,red)
     .box(.03,.035,0,.075,.016,.054,pine)
     .lathe(.03,0,[[.025,.043],[.013,.065],[.022,.087],[.021,.097],[0,.102]],9,wood);
  });
  k.pipe([[-.881,.784,.28],[-.855,.784,.073]],.009,.009,7,blue)
   .pipe([[-.858,.784,.104],[-.85,.784,.071]],.01,.01,7,metal,CAT.METAL);
}

function picnic(k:Fair) {
  k.box(0,.008,0,1.741,.013,1.504,cream);
  k.print(press.picnic,0,.016,0,1.74,1.502,flat);
  k.place(-.21,.017,-.258,-.11,()=>{
    k.box(0,.022,0,.67,.044,.39,wood);
    for(const s of [-1,1]) {
      k.box(.32*s,.151,0,.031,.298,.397,pine);
      for(const y of [.083,.209])k.box(0,y,s*.193,.671,.092,.03,wood);
    }
    for(let i=0;i<8;i++) {
      k.box(.068*(i-3.5),.205,0,.059,.322,.237,[blue,red,cream,gold][i%4],0,0,-.04);
    }
  });
  k.place(.416,.017,.21,.56,()=>stack(k,press.bird,2));
  k.place(-.24,.017,.345,-.28,()=>stack(k,press.metro,1));
}

export function islasGoods() {
  const k=new Fair();
  table(k);
  k.place(-2.04,0,-.695,0,()=>shade(k));
  k.place(-1.427,0,-.38,-.32,()=>chair(k,red));
  k.place(-2.49,0,-.054,.63,()=>chair(k,blue));
  k.place(1.616,0,-.31,-.24,()=>rack(k));
  k.place(3.106,0,.021,-.19,()=>picnic(k));
  const far=k.idx.length,farPrints=k.pages.length;
  onPress(k);
  return {wood:k.geometry(),paper:k.prints(),far,farPrints};
}
