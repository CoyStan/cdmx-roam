import { Mesh, Vector3 } from "three";
import type { Game } from "../../core/types";
import type { Crowd } from "../../life/crowd";
import { JOINT } from "../../life/people";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

type Point = [number, number, number];
const ink = 0x172a68, silk = 0x2351bc, sky = 0x509aff, gold = 0xffbd38, cream = 0xffefc8;
const tau = Math.PI*2;

function vertex(k: Kit, p: Point, n: Point, color: number) {
  const i = k.pos.length/3;
  const length = 127/Math.hypot(...n);
  k.pos.push(...p);
  k.nor.push(n[0]*length,n[1]*length,n[2]*length);
  k.tone.push(color>>16,(color>>8)&255,color&255,CAT.PLAIN);
  return i;
}

// The turned-up hem sits above the eyebrows and drops behind the ears.
// The upward sweep, short pleats and printed stars all travel with the silk.
function wrap(k: Kit) {
  const ring = 32;
  function stitch(a: number, arc: number, tuck: number, color: number) {
    const s = Math.sin(a), c = Math.cos(a), h = Math.sin(arc), radial = Math.cos(arc);
    const hem = 1.491 + .036*c + .022*Math.max(0,c)**4 + .012*Math.sin(2*a);
    const fold = .0028*Math.cos(7*a-3*arc) + .0016*Math.sin(12*a+arc);
    const x = (.108+tuck+fold)*s*radial + .009*h;
    const y = hem + (1.658-hem)*h;
    const z = .061 + (.126+tuck+fold)*c*radial - .012*h;
    return vertex(k,[x,y,z],[s*radial,h-.11*c*radial,c*radial],color);
  }
  // Extra rows on either side of a crease keep the printed selvedge sharp.
  const folds = [
    [0,-.033,ink],[.006,-.005,ink],[.042,.002,sky],[.058,.004,cream],
    [.083,.004,cream],[.103,.004,silk],[.22,.007,ink],[.35,.007,silk],
    [.384,.007,gold],[.409,.006,gold],[.444,.005,ink],[.475,-.002,ink],
    [.565,.006,sky],[.68,.004,silk],[.75,-.002,ink],[.83,.002,silk],
    [1.01,.007,0x3762c0],[1.19,0,ink],[1.36,0,silk],[Math.PI/2,0,silk],
  ];
  const start = k.pos.length/3;
  for (const [j,[arc,tuck,color]] of folds.entries()) {
    for (let i=0;i<ring;i++) {
      const n=stitch(i*tau/ring,arc,tuck,color);
      const next=start+j*ring+(i+1)%ring;
      if (j) k.idx.push(n-ring,next-ring,n,n,next-ring,next);
    }
  }
  for (let i=0;i<24;i++) {
    const a=i*tau/24, color=i%2 ? gold : cream;
    const centre=stitch(a,.219,.010,color);
    for (let j=0;j<=8;j++) {
      const r=j%2 ? .033 : i%2 ? .054 : .099;
      const v=stitch(a+r*Math.cos(j*tau/8),.219+r*Math.sin(j*tau/8),.010,color);
      if (j) k.idx.push(centre,v-1,v);
    }
  }
}

// Two loose, tapered ends tied just above the right temple. The centre
// ridge catches more light than the return folds along either edge.
function knot(k: Kit) {
  for (const side of [-1,1]) {
    const rows = [[0,.004,ink],[.25,.018,silk],[.55,.022,sky],[.71,.018,silk],
      [.76,.017,cream],[.82,.014,cream],[.86,.012,ink],[1,.001,silk]];
    for (const [i,[t,w,color]] of rows.entries()) for (let j=-1;j<=1;j++) {
      const x=.072 + (side>0 ? .079 : -.022)*t + j*w*(side>0 ? -.37 : .95);
      const y=1.601 + (side>0 ? .016 : .052)*t + .021*Math.sin(t*Math.PI) + j*w*(side>0 ? .93 : .26);
      const z=.153 - (side>0 ? .031 : .019)*t + .012*Math.sin(t*Math.PI) - Math.abs(j)*w*.47;
      const n=vertex(k,[x,y,z],[.27,j*.36,1],color);
      if (i && j>-1) k.idx.push(n-4,n-3,n,n-4,n,n-1);
    }
  }
  k.ball(.074,1.601,.152,.024,10,6,silk,0,.83)
    .pipe([[.079,1.585,.157],[.082,1.592,.172],[.075,1.609,.175],[.067,1.618,.16]],.004,.003,6,gold);
}

function scarf() {
  const k = new Kit();
  wrap(k);
  knot(k);
  for (const s of [-1,1]) {
    k.ball(s*.076,1.458,.072,.006,7,4,gold,CAT.METAL)
      .pipe([[s*.076,1.458,.072],[s*.079,1.441,.074]],.002,.002,5,gold,CAT.METAL)
      .ball(s*.079,1.438,.074,.009,8,5,gold,CAT.METAL,1.22)
      .ball(s*.079,1.437,.079,.006,7,4,0x21b5c4,0,1.27);
  }
  return k;
}

function butterflies() {
  const k=new Kit();
  // Fold each wing towards the viewer, with enamel inlaid inside a
  // brass rim. One little butterfly trails the other up the fringe.
  function pin(x: number,y: number,z: number,size: number,turn: number) {
    const c=Math.cos(turn), s=Math.sin(turn);
    function point(u: number,v: number,lift: number): Point {
      const dx=size*(u*c-v*s), dy=size*(u*s+v*c);
      return [x+dx,y+dy,z+.5*dx-.32*dy+lift*size];
    }
    for (const sign of [-1,1]) {
      const wing=[[0,.08],[.67,.75],[1,.77],[.96,.26],[.65,-.01],[.79,-.43],[.5,-.68],[.21,-.55],[0,-.12]];
      for (const inset of [0,1]) {
        const color=inset ? sky : gold;
        const n: Point=[-.48-sign*.25,.26,1];
        const centre=vertex(k,point(sign*.37,0,.105+.054*inset),n,color);
        for(let j=0;j<=wing.length;j++) {
          const [a,b]=wing[j%wing.length];
          const u=inset ? .72*a+.105 : a;
          const p=vertex(k,point(sign*u,b*(inset ? .72 : 1),u*.28+.054*inset),n,color);
          if(j)k.idx.push(centre,p-1,p);
        }
      }
    }
    k.pipe([point(0,-.41,.12),point(0,.37,.12)],size*.097,size*.116,6,cream,CAT.METAL);
  }
  pin(-.072,1.716,.161,.029,-.29);
  pin(-.031,1.747,.158,.021,.27);
  return k;
}

// Sample the four points of the head basis, preserving the exact blended
// transform (including body scale). The geometry stays immutable on the GPU.
function headpiece(g: Game,crowd: Crowd,slot: number,k: Kit,name: string,prepareProp?: (m: Mesh) => void) {
  const mesh = new Mesh(k.geometry(),furnitureMaterial());
  mesh.name=name;
  mesh.visible=false;
  mesh.receiveShadow=true;
  mesh.matrixAutoUpdate=false;
  prepareProp?.(mesh);
  g.scene.add(mesh);
  const p=new Vector3(), o=new Vector3(), a=new Vector3(), b=new Vector3(), c=new Vector3();
  let disposed=false;
  return {
    update(_x: number,_y: number,_z: number,visible: boolean) {
      if (disposed) return;
      mesh.visible=visible;
      if (!visible) return;
      crowd.attachment(slot,JOINT.head,p.set(0,0,0),o);
      crowd.attachment(slot,JOINT.head,p.set(1,0,0),a).sub(o);
      crowd.attachment(slot,JOINT.head,p.set(0,1,0),b).sub(o);
      crowd.attachment(slot,JOINT.head,p.set(0,0,1),c).sub(o);
      mesh.matrix.makeBasis(a,b,c).setPosition(o);
      mesh.matrixWorldNeedsUpdate=true;
    },
    dispose() {
      if (disposed) return;
      disposed=true;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}

export function createScarf(g: Game,crowd: Crowd,slot: number,prepareProp?: (m: Mesh) => void) {
  return headpiece(g,crowd,slot,scarf(),"Chelo · pañuelo de estrellas",prepareProp);
}
export function createClips(g: Game,crowd: Crowd,slot: number,prepareProp?: (m: Mesh) => void) {
  return headpiece(g,crowd,slot,butterflies(),"Beba · pasadores de mariposa",prepareProp);
}
