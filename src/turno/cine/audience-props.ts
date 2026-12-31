import { BatchedMesh, Matrix4, type MeshStandardMaterial } from "three";
import { Kit } from "../../world/furniture-models";
import { cap, vochito } from "../doble/cast-props";
import { momHead } from "../visita/mom-head";

const red=0xd1422a, ink=0x173233, cream=0xffeac0, gold=0xffb91e, jade=0x08776d;

// Two admissions still joined at the perforation. Both faces carry the
// same rising sun and serial bars so the story reads from the street too.
function tickets() {
  const k=new Kit();
  for(const s of [-1,1]) {
    const x=s*.061;
    k.box(x,.025,0,.12,.08,.004,s<0?gold:cream);
    for(const f of [-1,1]) {
      const z=.003*f, tone=s<0?red:jade;
      k.box(x,.056,z,.117,.008,.002,tone)
        .box(x,-.006,z,.117,.009,.002,tone)
        .box(x-.039,.02,z,.009,.036,.002,ink)
        .box(x+.039,.02,z,.005,.036,.002,ink)
        .disc(x,.023,.004*f,.022,13,tone,0,f);
      for(let i=0;i<4;i++) k.box(x,.012+.006*i,.005*f,.052-.006*i,.003,.0016,cream);
    }
  }
  for(let i=0;i<6;i++) k.box(0,-.007+i*.013,0,.004,.006,.006,red);
  return k;
}

function popcorn() {
  const k=new Kit(), width=.082;
  k.lathe(0,0,[[0,0],[.057,0],[width,.161],[.086,.16],[.086,.17],[.077,.17],[0,.161]],18,cream);
  for(let i=0;i<9;i++) {
    const a=i*2*Math.PI/9,s=Math.sin(a),c=Math.cos(a);
    k.box(.07*s,.081,.07*c,.022,.158,.004,red,0,a,.153);
  }
  for(let i=0;i<26;i++) {
    const a=i*2.39996, r=.014*Math.sqrt(i);
    k.ball(r*Math.sin(a),.194-r*.37+.006*Math.sin(i*3),r*Math.cos(a),
      .016+.004*Math.cos(i),5,3,[0xffe58b,0xfff5cd,0xe9ac44,0xffca5f][i%4]);
  }
  return k;
}

// A small pair of paper dahlias for Lola. Fit the clips to her right ear
// in the model's rest frame, so they turn with her head rather than the seat.
function flowers() {
  const k=new Kit();
  for(let j=0;j<2;j++) {
    const x=-.091, y=1.779-.036*j,z=.057-.016*j;
    for(let i=0;i<7;i++) {
      const a=i*2*Math.PI/7;
      k.ball(x+.018*Math.cos(a),y+.019*Math.sin(a),z+.008*Math.cos(a),.012,6,4,j?gold:0xf15636);
    }
    k.ball(x,y,z+.008,.012,6,4,cream);
  }
  return k;
}

export function audienceProps(material:MeshStandardMaterial) {
  const parts=[momHead(),cap().geometry(),tickets().geometry(),popcorn().geometry(),flowers().geometry(),vochito().geometry()];
  const batch=new BatchedMesh(parts.length+1,parts.reduce((n,p)=>n+p.attributes.position.count,0),
    parts.reduce((n,p)=>n+p.index!.count,0),material);
  batch.name="Cine Ópera · dos entradas y palomitas";
  batch.frustumCulled=batch.sortObjects=false;
  batch.receiveShadow=true;
  const ids=parts.map(geometry=>{
    const id=batch.addGeometry(geometry);
    geometry.dispose();
    return id;
  });
  const [maru,nico,pair,tub,flower,toy,cup]=[...ids,ids[3]].map(i=>batch.addInstance(i));
  return {
    batch,maru,nico,pair,tub,flower,toy,cup,
    put(index:number,matrix:Matrix4){batch.setMatrixAt(index,matrix);},
    dispose(){batch.removeFromParent();batch.dispose();}
  };
}
