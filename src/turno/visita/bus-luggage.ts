import { Box3, Mesh, Raycaster, Vector2 } from "three";
import type { Game } from "../../core/types";
import { CAT } from "../../world/furniture-models";
import { furnitureMaterial } from "../../world/furniture-material";
import { Coach, type Point, chrome, ink, ivory, navy, sides, sun } from "./coach-model";

export const bags=["case","lemons","flowers"] as const;
export type Bag=typeof bags[number];

function caseOnWheels() {
  const k=new Coach(), paint=0xc8383c, dark=0x741c35, raised=0xe64f43;
  // The two shells round off into the central zipper.
  function ring(z:number,w:number,h:number) {
    const points:Point[]=[];
    for(let i=0;i<4;i++) for(let j=0;j<=3;j++) {
      const a=Math.PI*(i+j/3)/2;
      points.push([(i===0||i===3?w:-w)+.043*Math.cos(a),.355+(i<2?h:-h)+.043*Math.sin(a),z]);
    }
    return points;
  }
  for(const s of sides) {
    const shell=[ring(0,.171,.241),ring(s*.021,.171,.241),ring(s*.104,.167,.237),ring(s*.129,.146,.216)];
    for(let i=0;i<16;i++) {
      const next=(i+1)%16;
      for(let j=0;j<3;j++) {
        const a=shell[j],b=shell[j+1],axis=i<3||i>=15?1:i<7?2:i<11?-1:-2;
        k.surface([a[i],a[next],b[next],b[i]],axis,j===0?ink:j===1?paint:raised,CAT.TRIM);
      }
      k.surface([shell[3][i],shell[3][next],[0,.355,s*.129]],3*s,paint);
    }
    k.box(s*.081,.745,-.094,.023,.237,.018,chrome,CAT.METAL)
     .box(s*.081,.647,-.094,.038,.056,.034,ink,CAT.TRIM);
    for(const f of sides) {
      k.box(s*.154,.071,f*.072,.068,.06,.05,dark,CAT.TRIM)
       .ball(s*.154,.035,f*.072,.035,8,5,ink,CAT.TRIM);
    }
  }
  for(let j=-2;j<=2;j++) {
    k.box(j*.067,.355,.137,.034,.458,.019,raised)
     .box(j*.067+.019,.355,.135,.006,.453,.013,dark);
  }
  k.box(0,.865,-.094,.219,.036,.039,ink,CAT.TRIM)
   .box(0,.883,-.094,.079,.007,.024,chrome,CAT.METAL)
   .box(0,.635,0,.235,.045,.051,ink,CAT.TRIM)
   .pipe([[-.12,.632,0],[-.079,.689,0],[.079,.689,0],[.12,.632,0]],.011,.011,6,dark)
   .box(0,.512,.148,.099,.053,.018,navy,CAT.TRIM)
   .box(0,.512,.16,.075,.012,.01,sun,CAT.METAL);
  // A paper claim stub looped over the carry handle.
  k.pipe([[.085,.675,.002],[.114,.659,.1],[.135,.589,.161]],.005,.005,5,ivory)
   .box(.135,.539,.16,.066,.121,.009,0x89e6dc);
  for(let j=0;j<5;j++) k.box(.135,.511+j*.007,.166,.052,.003,.004,ink);
  return k.geometry();
}

function lemon(k:Coach,x:number,y:number,r:number,cut:boolean) {
  const leaf=(a:number,b:number,c:number,d:number)=>{
    k.surface([[x,y+r*.72,.119],[x+a,y+r+b,.119],[x+c,y+r+d,.119],[x+a*.51,y+r+.012,.119]],3,0x168252);
  };
  leaf(.021,-.015,.065,.022);
  leaf(-.023,-.012,-.049,.034);
  k.disc(x,y,.116,r,16,0x366833,CAT.TRIM)
   .disc(x,y,.118,r*.92,16,cut ? 0xffffd5:0xc4df22,CAT.PLAIN);
  if (cut) {
    for(let i=0;i<8;i++) {
      const p=(j:number,f:number):Point=>[x+r*f*Math.cos(j*Math.PI/4),y+r*f*Math.sin(j*Math.PI/4),.12];
      k.surface([p(i+.45,.1),p(i+.08,.78),p(i+.51,.81),p(i+.92,.78)],3,i%2?0xb5d638:0xe5eb41);
    }
  } else {
    k.disc(x+r*.091,y+r*.11,.12,r*.812,13,0xffda25,CAT.PLAIN)
     .disc(x-r*.235,y+r*.475,.122,r*.177,8,0xfffcaa,CAT.PLAIN);
  }
}

function flower(k:Coach,x:number,y:number,r:number) {
  k.surface([[x,y,.114],[x+.012,y-.062,.114],[x+.049,y-.079,.114],[x+.036,y-.034,.114]],3,0x1e926c);
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    k.disc(x+r*.63*Math.cos(a),y+r*.63*Math.sin(a),.116+i*.0005,r*.4,9,i%2?0xff7061:0xef305c,CAT.PLAIN);
  }
  k.disc(x,y,.121,r*.341,10,0xffc53d,CAT.TRIM);
}

// Twin woven market bags. Distinguish by silhouette, the fruit and flower
// shapes, and the placement on the sidewalk, even without colour or text.
function tote(fruit:boolean) {
  const k=new Coach();
  const trim=fruit?0x006658:0x57223e, cloth=fruit?0x24b7a4:0xd94657, pattern=fruit?0xffdf66:0xff9d5b;
  const w=fruit ? .266 : .223, h=fruit ? .403 : .455;
  const front=fruit?ivory:0x222652;
  for(const s of sides) {
    const z=s*.111;
    k.surface([[-w+.051,0,z],[w-.051,0,z],[w,h,z],[-w,h,z]],3*s,front,CAT.TRIM);
    k.surface([[-w+.051,0,z],[w-.051,0,z],[w,h,z],[-w,h,z]],-3*s,trim,CAT.TRIM);
    k.surface([[s*(w-.051),0,-.111],[s*(w-.051),0,.111],[s*w,h,.111],[s*w,h,-.111]],s,cloth);
    k.surface([[s*(w-.051),0,-.111],[s*(w-.051),0,.111],[s*w,h,.111],[s*w,h,-.111]],-s,trim);
    k.box(0,h,z,2*w+.009,.052,.016,trim)
     .box(0,h-.015,z*1.07,2*w,.011,.009,pattern)
     .box(s*w,h,0,.011,.052,.224,trim)
     .box(0,.036,z,2*w-.08,.068,.013,cloth)
     .box(0,.038,z*1.055,2*w-.079,.016,.009,pattern);
    for(const dir of sides) {
      k.pipe([[dir*(w-.051),.003,z],[dir*w,h,z]],.007,.008,4,cloth)
       .box(dir*.105,h-.018,z*1.096,.03,.055,.014,cloth)
       .disc(dir*.105,h-.02,z*1.18,.008,7,sun,CAT.GOLD,s);
    }
    const handle:Point[]=[];
    for(let i=0;i<=14;i++) {
      const a=i*Math.PI/14;
      handle.push([.105*Math.cos(a),h+.014+Math.sin(a)*(fruit ? .183 : .133),z-.043*s*Math.sin(a)]);
    }
    k.pipe(handle,.014,.014,7,cloth,CAT.TRIM);
  }
  k.box(0,.051,0,2*w-.091,.097,.219,trim);
  // The bags contain folded cloth. Their contents remain a surprise.
  k.box(0,h-.101,0,2*w-.061,.104,.211,trim)
   .box(.028,h-.055,-.016,w*1.32,.088,.165,0xc69366,CAT.TRIM,-.09,.19)
   .box(.027,h-.031,-.018,w*.99,.074,.159,ivory,CAT.TRIM,-.1,.165);
  for (let j=0;j<16;j++) k.box((j/15-.5)*(2*w-.045),h+.006,.121,.012,.011,.003,pattern);
  if (fruit) {
    lemon(k,-.15,.174,.058,false);
    lemon(k,.15,.238,.066,false);
    lemon(k,-.018,.233,.084,true);
    for(const x of [-.113,.108]) k.disc(x,.11,.116,.012,6,cloth,CAT.PLAIN);
  } else {
    flower(k,-.114,.19,.055); flower(k,.105,.198,.057); flower(k,-.003,.29,.079);
  }
  return k.geometry();
}

export function createLuggage(g:Game) {
  const material=furnitureMaterial();
  const models=[caseOnWheels(),tote(true),tote(false)].map((geometry,i)=>{
    const m=new Mesh(geometry,material);
    m.name=["Equipaje · maleta","Mandado · limones","Mandado · flores"][i];
    m.receiveShadow=true;
    m.castShadow=!g.quality.mobile&&g.quality.tier!=="low";
    m.rotation.y=[.19,-.038,-.155][i];
    return m;
  });
  const bounds=new Box3(), ray=new Raycaster(), ndc=new Vector2();
  function hit(e:PointerEvent) {
    const box=g.renderer.domElement.getBoundingClientRect();
    if (!box.width || !box.height) return;
    ndc.set(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height);
    ray.setFromCamera(ndc,g.camera);
    // A forgiving hit area includes the space inside the handles.
    for(let i=0;i<models.length;i++) {
      if (ray.ray.intersectsBox(bounds.setFromObject(models[i]).expandByScalar(.032))) return bags[i];
    }
  }
  return {models,hit,dispose(){
    for(const m of models) { m.removeFromParent(); m.geometry.dispose(); }
    material.dispose();
  }};
}
