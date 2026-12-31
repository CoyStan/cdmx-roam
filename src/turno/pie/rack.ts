import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from "three";
import { dress, env } from "../../core/env";
import type { Game } from "../../core/types";
import { CAT, Kit } from "../../world/furniture-models";
import { furnitureMaterial } from "../../world/furniture-material";
import { editions, sheet } from "./rack-art";
import { rackFrame } from "./rack-site";

export { rackFrame } from "./rack-site";

const navy=0x102e3c, iron=0x10202a, jade=0x067972, enamel=0x116365;
const brass=0xda9534, gold=0xffb73a, paper=0xffefcd, pine=0x935733, red=0xd83628;
const metal=CAT.METAL;

function rack() {
  const k=new Kit();
  const pos:number[]=[],uv:number[]=[],indices:number[]=[];
  function print(x:number,y:number,z:number,w:number,h:number,[u,v,du,dv]:readonly number[],pitch=0) {
    const i=pos.length/3;
    for(const [a,b] of [[0,1],[1,1],[1,0],[0,0]]) {
      const dy=(.5-b)*h;
      pos.push(x+(a-.5)*w,y+Math.cos(pitch)*dy,z+Math.sin(pitch)*dy);
      uv.push((u+a*du)/1024,(v+b*dv)/768);
    }
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  // The street plate sits between the climbing vine and the narrow window.
  // All heights are relative to the magazine's centre, 1.34 m above ground.
  k.box(0,-.319,-.231,1.069,1.874,.324,enamel)
   .box(0,-1.292,-.245,1.023,.096,.313,iron)
   .box(0,-1.243,-.217,1.073,.042,.369,brass,metal)
   .box(0,-1.047,-.067,1.057,.355,.052,red)
   .box(0,-1.017,-.038,.915,.214,.021,0xb52920)
   .box(0,-1.017,-.023,.871,.175,.016,red);
  for(const side of [-1,1]) {
    k.box(side*.524,-.307,-.183,.058,1.859,.399,jade)
     .box(side*.505,-.017,.016,.018,.706,.018,brass,metal)
     .box(side*.522,-.985,.019,.025,.455,.017,navy)
     .box(side*.467,-1.04,-.021,.027,.19,.023,brass,metal);
    for(const y of [-1.121,-.967]) k.disc(.468*side,y,-.006,.011,6,gold,metal);
  }
  // Small corrugated canopy, porcelain sign and an under-shelf tube,
  // just below the building's existing Foto Roma fascia.
  k.box(0,.694,-.124,1.217,.049,.571,red,0,0,.1)
   .box(0,.658,.151,1.226,.062,.029,navy)
   .box(0,.63,.16,1.227,.017,.026,gold,metal)
   .box(0,.527,-.061,1.136,.221,.263,navy)
   .box(0,.445,.071,1.132,.014,.014,brass,metal)
   .box(0,.407,-.142,1.135,.034,.472,navy)
   .box(0,.377,.042,.826,.024,.038,0xffe7bd,CAT.WARM);
  for(let j=-5;j<=5;j++) k.box(j*.109,.717,-.119,.011,.018,.553,0xb52c1a,0,0,.1);
  print(0,.53,.076,1.065,.133,sheet.masthead);
  // Opening the two covers lifts the paper slightly away from the backing
  // at the shoulders. Use shared ribs so highlights travel across the bend.
  const tilt=-.066, [u,v,w,h]=sheet.spread;
  k.box(0,.006,-.078,.962,.689,.044,iron)
   .box(0,.004,-.041,.868,.603,.025,pine,0,0,tilt)
   .box(0,.001,-.021,.821,.552,.018,0xd8b88b,0,0,tilt)
   .box(0,0,-.009,.815,.546,.014,paper,0,0,tilt);
  for(let j=0;j<=24;j++) {
    const i=pos.length/3,t=j/24,d=Math.abs(2*t-1),lift=.064*d*(1-d);
    for (const a of [1,0]) {
      const y=(.5-a)*.54;
      pos.push((t-.5)*.81,y*Math.cos(tilt),lift+y*Math.sin(tilt));
      uv.push((u+t*w)/1024,(v+a*h)/768);
    }
    if (j) indices.push(i-2,i,i+1,i-2,i+1,i-1);
  }
  for(const side of [-1,1]) {
    const x=side*.439;
    k.box(x,.008,-.006,.026,.548,.021,brass,metal)
     .box(x,.297,-.018,.079,.022,.036,brass,metal)
     .box(x,-.292,.004,.079,.025,.041,brass,metal);
    for(const y of [-.215,.219]) k.disc(x,y,.007,.009,7,gold,metal);
  }
  k.box(0,-.323,-.024,1.109,.042,.217,pine)
   .box(0,-.317,.082,1.111,.04,.018,brass,metal)
   .box(0,-.39,-.03,1.113,.097,.153,red);
  print(0,-.388,.051,1.044,.063,sheet.strip);
  // Four neighbouring magazines, and a fresh bundle of Banqueta. A lip,
  // two hoops and a pair of bent rods hold the copies just above the base.
  k.box(0,-.639,-.059,1.051,.386,.054,navy)
   .box(0,-.826,-.109,1.123,.056,.428,jade)
   .box(0,-.841,.105,1.129,.037,.019,brass,metal);
  for(let j=0;j<5;j++) {
    const x=(j-2)*.196, featured=j===2;
    const height=featured ? .255:.225;
    const pitch=featured ? -.097:-.153;
    const z=featured ? .026:.007, y=-.798+height*.5;
    k.box(x,y,z-.022,height*.75+.003,height+.002,.038,paper,0,0,pitch)
     .box(x,y,z-.009,height*.75+.004,height+.003,.004,0xd4b18e,0,0,pitch);
    print(x,y,z,height*.75,height,sheet.covers[j],pitch);
  }
  for(const x of [-.497,-.099,.099,.497])
    k.pipe([[x,-.807,.072],[x,-.746,.072],[x,-.746,-.052]],.006,.006,5,brass,metal);
  k.pipe([[-.534,-.747,.077],[.534,-.747,.077]],.008,.008,6,brass,metal);
  // The first customer came with change. Leave two pesos on the shelf.
  for(const x of [.321,.358]) k.lathe(x,.049,[[.015,-.302],[.015,-.298],[0,-.298]],9,brass,metal);
  const pages=new BufferGeometry();
  pages.setAttribute("position",new Float32BufferAttribute(pos,3));
  pages.setAttribute("uv",new Float32BufferAttribute(uv,2));
  pages.setIndex(indices);
  pages.computeVertexNormals();
  return {frame:k.geometry(),pages};
}

/** Copies the supplied 3:2 issue once. The caller retains its source canvas. */
export function createRack(g:Game,image:HTMLCanvasElement) {
  const {x,y,z,heading}=rackFrame;
  const {frame,pages}=rack();
  const small=g.quality.mobile || g.quality.tier==="low";
  const canvas=editions(image,small), map=new CanvasTexture(canvas);
  map.name="Foto Roma · Ejemplares de muestra";
  map.colorSpace=SRGBColorSpace;
  map.flipY=false;
  map.anisotropy=small ? 2:4;
  const paint=dress(new MeshStandardMaterial({map,emissiveMap:map,emissive:0xfff4e1,roughness:.91}));
  const root=new Group(),housing=new Mesh(frame,furnitureMaterial()),prints=new Mesh(pages,paint);
  root.name="Foto Roma · El primer ejemplar";
  root.position.set(x,y,z);
  root.rotation.y=heading;
  housing.receiveShadow=true;
  root.add(housing,prints);
  for(const o of [root,housing,prints]) {
    o.updateMatrix();
    o.matrixAutoUpdate=false;
  }
  g.scene.add(root);
  // The shallow cabinet sits flush to the wall. Keep walkers in front of
  // the wire basket and leave the rest of this broad pavement open.
  const c=Math.cos(heading),s=Math.sin(heading);
  const owner={},list=g.collider.dynamic,discs:Game["collider"]["dynamic"]=[];
  let near=false,disposed=false;
  function clear() {
    if (!near) return;
    for(let i=list.length-1;i>=0;i--) if (list[i].owner===owner) list.splice(i,1);
    near=false;
  }
  function update(_dt:number) {
    if (disposed) return;
    root.visible=g.chunks.list.has("1,2");
    paint.emissiveIntensity=.154+.56*env.uNight.value;
    if (!root.visible || (g.focus.x-x)**2+(g.focus.z-z)**2>12**2) return clear();
    near=true;
    // Traffic sometimes reuses these entries before rebuilding the list.
    if (discs[0]?.owner===owner && list.includes(discs[0])) return;
    for(let i=0;i<3;i++) {
      const u=(i-1)*.366;
      if (discs[i]?.owner!==owner) discs[i]={x:x+c*u-s*.17,z:z-s*u-c*.17,r:.272,owner};
      list.push(discs[i]);
    }
  }
  update(0);
  return {update,dispose() {
    if (disposed) return;
    disposed=true;
    clear();
    root.removeFromParent();
    frame.dispose(); pages.dispose();
    housing.material.dispose(); paint.dispose();
    map.dispose();
    canvas.width=canvas.height=0;
  }};
}
