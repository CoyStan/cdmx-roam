import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color,
  CylinderGeometry, DynamicDrawUsage, Group, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry,
  TorusGeometry, TubeGeometry, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { ink, parcelArt, type Print } from "./parcel-art";

type Point = [number,number,number];
const pi = Math.PI;
const white=0xffffff, cut=0xad7144, fold=0x87522f, kraft=0xe3ac76, oat=0xffdfaa;
const blue=0x2151c2, dark=0x112657, black=0x182232, silver=0xccc8b8, yellow=0xfabb31;
const ramp=(a:number,b:number,t:number)=>{
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
};

// Millimetres relative to the journal. All the fixed surfaces of each
// articulated part share one indexed mesh, including print and paint.
class Batch {
  position:number[]=[];
  normal:number[]=[];
  uv:number[]=[];
  color:number[]=[];
  index:number[]=[];
  frame?: Matrix4;
  private paint=new Color();
  add(shape:BufferGeometry,hex:number,crop:Print=ink.white) {
    if (this.frame) shape.applyMatrix4(this.frame);
    const {position:p,normal:n,uv}=shape.attributes;
    const first=this.position.length/3, [x,y,w,h]=crop, c=this.paint.setHex(hex);
    const r=Math.round(c.r*255),g=Math.round(c.g*255),b=Math.round(c.b*255);
    for (let i=0;i<p.count;i++) {
      this.position.push(p.getX(i),p.getY(i),p.getZ(i));
      this.normal.push(n.getX(i),n.getY(i),n.getZ(i));
      this.uv.push((x+w*uv.getX(i))/1024,1-(y+h*(1-uv.getY(i)))/1024);
      this.color.push(r,g,b);
    }
    const idx=shape.index;
    for (let i=0;i<(idx?.count??p.count);i++) this.index.push(first+(idx?idx.getX(i):i));
    shape.dispose();
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,r=0) {
    const shape=r ? new RoundedBoxGeometry(w,h,d,r>6?3:1,r) : new BoxGeometry(w,h,d);
    this.add(shape.translate(x,y,z),tint);
  }
  face(x:number,y:number,z:number,w:number,h:number,side:"up"|"down"|"front",crop:Print,tint=white) {
    const p=new PlaneGeometry(w,h);
    if (side!=="front") p.rotateX(side==="up"?-pi/2:pi/2);
    this.add(p.rotateY(pi).translate(x,y,z),tint,crop);
  }
  wire(points:Point[],segments:number,r:number,hex:number) {
    const path=new CatmullRomCurve3(points.map(p=>new Vector3(...p)));
    this.add(new TubeGeometry(path,segments,r,6),hex);
  }
  build() {
    const g=new BufferGeometry();
    g.setAttribute("position",new BufferAttribute(new Float32Array(this.position),3));
    g.setAttribute("normal",new BufferAttribute(new Float32Array(this.normal),3));
    g.setAttribute("uv",new BufferAttribute(new Float32Array(this.uv),2));
    g.setAttribute("color",new BufferAttribute(new Uint8Array(this.color),3,true));
    g.setIndex(this.index);
    return g;
  }
}

function childhood(k:Batch) {
  // Flat-backed point-and-shoot with a moulded grip. The glass is pointed
  // up at the person undoing the box, supported by the folds in the tissue.
  k.frame=new Matrix4().makeRotationY(-.087).multiply(new Matrix4().makeRotationX(1.245));
  k.frame.setPosition(2,46,-11);
  k.box(0,0,2,170,87,34,dark,12);
  k.box(0,0,-4,169,86,31,blue,11);
  k.box(0,0,7.5,170,86,3.5,0x0d2141,1.7);
  k.face(0,0,-19.62,148,70,"front",ink.face);
  k.box(78,-1,-7,13,66,33,0x17378b,6);
  for (let i=-4;i<=4;i++)
    k.box(78,i*5.6-4,-23.6,8,2.2,1.7,0x2853aa,.8);
  // The worn shutter, a yellow film winder, a counter and three scratches
  // on the lower left corner are preserved in the picture on the lid.
  k.add(new CylinderGeometry(12,13,4,18).translate(53,43,0),dark);
  k.add(new CylinderGeometry(10,11,5,18).translate(53,46.5,0),0xfe5435);
  k.add(new CylinderGeometry(7,8,1,18).translate(53,49,0),0xf97742);
  k.add(new CylinderGeometry(11,11,5,18).translate(-53,44,1),black);
  k.add(new CylinderGeometry(9,10,3,18).translate(-53,47,1),yellow);
  k.box(-53,48.55,1,2,.8,13,dark);
  k.box(-27,43.5,1,16,1.5,12,dark);
  k.box(-27,44.4,1,12,.7,9,0xffe6a7);
  k.box(-27,44.9,1,1.75,.45,6,black);
  for (let i=0;i<3;i++)
    k.add(new BoxGeometry(1.1,6+i*2,1).rotateZ(-.55).translate(-68-i*2,-33,-18.9),0x88a2d4);
  // Flash reflector, viewfinder, meter and a recessed rewind switch.
  k.box(-50,22,-19,43,21,4,dark,1.75);
  k.box(-50,22,-21.2,38,17,2,0xc7d5e1,.8);
  for (let i=0;i<9;i++) k.box(-66+i*4,22,-22.38,1.7,14,.38,0xfff8d9);
  k.box(-50,24,-22.65,36,2,.3,white);
  k.box(2,25,-20,23,13,4,black,1.8);
  k.box(2,25,-22,16,9,1,0x486575,.4);
  k.box(6,27,-22.6,6,1.5,.28,0xb8e4eb);
  k.box(40,25,-20,26,14,3.7,dark,1.6);
  k.box(45,25,-22,12,8,2,0xf69b28,.9);
  for (const a of [-15.8,18]) {
    k.add(new CylinderGeometry(3.4,3.4,2,12).rotateX(pi/2).translate(a,25,-20.5),black);
    k.add(new CircleGeometry(1.9,10).rotateY(pi).translate(a,25,-21.6),a<0?0xf77339:0x78c7d3);
  }

  // Projecting lens barrel, fine fluting, a brass hairline and a real
  // recess for the iris. Keep the bright rectangular glint on the glass.
  const y=-10;
  function ring(r:number,r2:number,near:number,far:number,color:number) {
    k.add(new CylinderGeometry(r,r2,far-near,32).rotateX(-pi/2).translate(0,y,-(near+far)*.5),color);
  }
  ring(30.4,32,18,22,dark);
  ring(28.2,29.1,22,25,silver);
  ring(26,26.5,25,35,black);
  for (let i=0;i<32;i++) {
    const a=i*pi/16;
    k.add(new BoxGeometry(1.7,1.4,7.2).translate(0,26.2,0).rotateZ(a).translate(0,y,-30),0x465067);
  }
  ring(25,26.8,35,37.6,yellow);
  ring(24,25,37.6,39.2,black);
  k.add(new CircleGeometry(23.6,36).rotateY(pi).translate(0,y,-39.4),white,ink.glass);
  k.add(new TorusGeometry(23.5,1.13,5,28).translate(0,y,-39.7),0x303642);
  k.add(new TorusGeometry(15.8,.68,5,24).translate(0,y,-39.85),0x626b7a);
  k.box(86,0,0,6,12,9,silver,2);
  k.frame=undefined;
  k.wire([[88,48,-4],[102,44,-8],[100,39,-18],[89,35,-5]],14,1.36,0x172c45);
  const strap:Point[]=[[100,40,-15],[125,55,-16],[130,58,-39],[104,34,-62],
    [61,40,-78],[31,45,-82],[19,42,-79],[16,35,-72],[26,23,-64],
    [78,20,-62],[97,29,-41],[100,40,-15]];
  k.wire(strap,46,3.8,0x16407b);
  k.wire(strap.map(([x,y,z]):Point=>[x,y+3.2,z-1]),46,1.08,0xf9be4b);
  k.box(101,39,-18,12,10,13,black,2);
}

function lining(k:Batch) {
  // The supporting plane follows the camera back. Ridges, with alternating
  // patches of dyed tissue in the light, rise only at the edges of the tray.
  const sheet=new PlaneGeometry(294,197,38,27).rotateX(-pi/2);
  const p=sheet.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i);
    const side=ramp(83,149,Math.abs(x)), edge=ramp(45,100,Math.abs(z+6));
    const raised=Math.max(side,edge);
    const bed=Math.max(8,Math.min(47,26+.331*(z+11)));
    const crease=9*Math.cos(.27*x+.093*z)+8*Math.sin(.216*z+.052*x)+6*Math.sin(i*89.6);
    p.setY(i,bed+(55-bed)*raised+(.07+.82*raised)*crease);
  }
  sheet.computeVertexNormals();
  const first=k.color.length;
  k.add(sheet,white,ink.lining);
  for (let i=0;i<p.count;i++) {
    const x=Math.abs(p.getX(i)),z=Math.abs(p.getZ(i)+11);
    const shadow=1-.54*(1-ramp(77,105,x))*(1-ramp(38,60,z));
    const edge=1-.45*ramp(122,149,x)-.26*ramp(86,109,z);
    for (let n=0;n<3;n++) k.color[first+3*i+n]*=shadow*edge;
  }
}

function tray() {
  const k=new Batch();
  k.box(0,2.5,0,304,5,207,cut);
  k.box(0,48,101,304,94,5,cut);
  k.box(0,48,-101,304,94,5,kraft);
  k.face(0,48,-103.7,303,92,"front",ink.paper);
  k.face(104,46,-104,53,38,"front",ink.badge);
  for (const s of [-1,1]) {
    k.box(s*149.5,48,0,5,94,200,kraft);
    k.box(s*146,47,0,2,92,184,cut);
    k.box(s*139,48,-96,13,93,5,fold);
    k.box(s*134,48,-94,15,93,4,kraft);
    k.box(s*146,94,0,1.8,1.8,192,fold);
    k.box(s*148,46,-104,6,90,1,cut);
  }
  k.box(0,94,-101,294,2,4.7,cut);
  k.box(0,95,-102,294,1.3,1.4,oat);
  // A corrugated edge facing the person opening the lid.
  for (let i=-33;i<=33;i++) k.box(i*4.32,95,-100,2.15,.7,2,fold);
  lining(k);
  childhood(k);
  return k.build();
}

function cover() {
  const k=new Batch();
  // The hinge is along the folded back edge. The little front return wraps
  // the outside of the box in the closed pose and rides up with the lid.
  k.box(0,1,-104,310,4,211,cut);
  k.box(0,-9.6,-209,310,24,3.3,kraft);
  k.box(0,-20.6,-209.5,309,2,4.1,cut);
  k.face(0,3.12,-104,308,208,"up",ink.post);
  k.face(0,-1.14,-104,306,202,"down",ink.paper);
  k.box(0,-1.98,-104.1,270,1.2,183,0xac7a48);
  k.face(0,-2.73,-104,269,182,"down",ink.card);
  k.box(0,-1,-4,304,2,6,fold);
  k.box(0,-1.42,-6.8,296,1.9,1.9,oat);
  return k.build();
}

function flap(side:number) {
  const k=new Batch();
  k.box(-side*36,0,0,72,2.7,184,cut);
  k.face(-side*36,1.48,0,71,182,"up",ink.paper);
  k.face(-side*36,-1.48,0,71,182,"down",ink.paper);
  k.box(-side*4,1.5,0,2,.5,181,fold);
  k.box(-side*59,1.51,0,9,.46,182,kraft);
  return k.build();
}

// Pull the two loops loose first. Each length of twine then slips back over
// its own edge of the box. Sampling along the original tube keeps the cord
// round right up to the corner. All arrays are reused, including on rewind.
function tie() {
  const k=new Batch();
  const knot:Point=[-80,107,32];
  const step=7;
  const strands:{first:number;count:number;start:number;bow:boolean}[]=[];
  function part(points:Point[], count:number, start:number, bow=false) {
    strands.push({first:k.position.length/3,count,start,bow});
    const path=new CatmullRomCurve3(points.map(p=>new Vector3(...p)));
    k.add(new TubeGeometry(path,count,bow?1.7:1.55,step-1),white,ink.cord);
  }
  for (const s of [-1,1]) {
    part([[151*s,1,32],[154*s,7,32],[156*s,74,32],[157*s,100,32],[153*s,105,32],
      [135*s,105,32],[(135*s-80)/2,105.3,32],knot],44,s<0?.073:.091);
    const edge=s<0?-110:107;
    part([[-80,1,s*103],[-80,7,s*106],[-80,71,edge],[-80,101,edge],[-80,107,edge-s*6],
      [-80,107,edge-s*23],knot],38,s<0?.116:.103);
  }
  const wrap=k.index.length;
  part([knot,[-96,113,49],[-119,111,58],[-124,107,45],[-110,107,39],knot],28,0,true);
  part([knot,[-68,121,23],[-56,112,2],[-64,107,-2],[-77,109,8],knot],28,0,true);
  part([knot,[-93,110,13],[-109,106,-28],[-112,106,-61],[-118,107,-80]],20,0,true);
  part([knot,[-58,117,57],[-40,106,62],[-12,106,87]],18,0,true);
  part([[-76,108,40],[-73,114,31],[-81,117,27],[-87,113,34],[-82,106,35]],14,0,true);
  const geometry=k.build();
  const pos=geometry.getAttribute("position") as BufferAttribute;
  pos.setUsage(DynamicDrawUsage);
  const normal=geometry.getAttribute("normal") as BufferAttribute;
  normal.setUsage(DynamicDrawUsage);
  const original=pos.array.slice(),normals=normal.array.slice();
  const all=geometry.index!.count;
  function pull(t:number) {
    const loose=ramp(0,.113,t);
    geometry.setDrawRange(0,loose<1 ? all : wrap);
    for (const {first,count,start,bow} of strands) {
      if (bow && loose>=1) continue;
      const slip=ramp(start,.306,t), slack=6*Math.sin(pi*slip);
      for (let i=0;i<=count;i++) {
        const u=i/count,offset=i*(1-.983*slip);
        const j=Math.min(count-1,Math.floor(offset)), f=offset-j;
        for (let face=0;face<step;face++) {
          const p=first+i*step+face;
          const a=3*(first+j*step+face), b=a+3*step;
          const at=p*3;
          if (bow) {
            pos.setXYZ(p,knot[0]+(original[at]-knot[0])*(1-loose)-12*loose,
              knot[1]+(original[at+1]-knot[1])*(1-loose)+19*loose,
              knot[2]+(original[at+2]-knot[2])*(1-loose)-39*loose);
          } else {
            for (let c=0;c<3;c++) {
              const k=a+c;
              pos.array[at+c]=original[k]+(original[b+c]-original[k])*f;
              normal.array[at+c]=normals[k]+(normals[b+c]-normals[k])*f;
            }
            pos.array[at+1]+=slack*u*u;
          }
        }
      }
    }
    pos.needsUpdate=normal.needsUpdate=true;
  }
  return {geometry,pull};
}

/** Attach to the same shell group as createFurnishings. The carton rests
 * on the open journal whose two highest creases sit 46 mm above the desk. */
export function createParcel(g:Game) {
  const root=new Group(), map=parcelArt(), cord=tie();
  root.name="Azul · Con cariño";
  root.position.set(7.871,.8226,-.934);
  root.scale.setScalar(.001);
  const material=dress(new MeshStandardMaterial({map,vertexColors:true,roughness:.78}),
    "azul-carton",s=>{
      // A little bounce from the reading light keeps the sign legible at
      // night without adding a point light to every street in the scene.
      s.fragmentShader=s.fragmentShader.replace("#include <lights_fragment_begin>",`
        totalEmissiveRadiance += diffuseColor.rgb * (.095 + .38*uNight);
        #include <lights_fragment_begin>`);
    });
  const parts:Mesh[]=[];
  function piece(name:string,geometry:BufferGeometry,x=0,y=0,z=0) {
    const mesh=new Mesh(geometry,material);
    mesh.name=name;
    mesh.position.set(x,y,z);
    mesh.castShadow=!g.quality.mobile&&g.quality.tier!=="low";
    mesh.receiveShadow=true;
    parts.push(mesh); root.add(mesh);
    return mesh;
  }
  piece("La camarita",tray());
  const lid=piece("El letrero",cover(),0,100,103);
  const left=piece("Solapa izquierda",flap(1),147,94);
  const right=piece("Solapa derecha",flap(-1),-147,94);
  const string=piece("El moño",cord.geometry);
  let previous=-1;
  function reveal(value:number) {
    const t=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
    if (previous===t) return;
    previous=t;
    string.visible=t<.306;
    if (string.visible) cord.pull(t);
    lid.rotation.x=2.002*ramp(.28,.91,t);
    left.rotation.z=-2.37*ramp(.624,.925,t);
    right.rotation.z=2.43*ramp(.681,1,t);
  }
  reveal(0);
  return {
    root,
    reveal,
    dispose() {
      root.removeFromParent();
      for (const mesh of parts) mesh.geometry.dispose();
      material.dispose();
      map.dispose();
      map.image.width=map.image.height=0;
    },
  };
}
