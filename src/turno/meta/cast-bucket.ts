import { type BufferAttribute, DynamicDrawUsage, Mesh, Sphere, Uint16BufferAttribute, Vector3 } from "three";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

const turquoise = 0x13bfc0, midnight = 0x12375d, silver = 0xc9d9e5, mango = 0xffbc26;
const foam = [0xfff7e3,0xc8faff,0x93c9f1,0xf7ddff], tau = Math.PI*2;
type Point = [number,number,number];

function pail(k: Kit) {
  // The top of the bail is the origin, gripped in Luz's left hand.
  k.lathe(0,0,[[0,-.346],[.121,-.346],[.13,-.34],[.159,-.119],[.16,-.106]],24,turquoise,CAT.GLASS)
    .lathe(0,0,[[.128,-.34],[.133,-.334],[.134,-.32]],24,midnight)
    .lathe(0,0,[[.159,-.129],[.167,-.124],[.167,-.107],[.161,-.102],[.149,-.102]],24,0x9bf6de,CAT.GLASS)
    .lathe(0,0,[[.15,-.11],[0,-.11]],24,foam[1],CAT.GLASS);
  // A checked finish stripe follows the tapered wall of the bucket.
  for (let j=0;j<2;j++) for (let i=0;i<28;i++) {
    const y = -.286+j*.032, a = tau*i/28;
    k.box(Math.sin(a)*(.141+j*.004),y,Math.cos(a)*(.141+j*.004),.033,.032,.006,
      (i+j)%2 ? midnight : 0xfff1c5,CAT.GLASS,a,.126);
  }
  const arc: Point[] = [];
  for (let i=0;i<=14;i++) {
    const a = Math.PI*i/14;
    arc.push([.164*Math.cos(a),-.162+.162*Math.sin(a),0]);
  }
  k.pipe(arc,.0045,.0045,7,silver,CAT.METAL)
    .pipe([[-.045,-.003,0],[.045,-.003,0]],.012,.012,9,mango,CAT.GLASS);
  for (const side of [-1,1])
    k.ball(side*.161,-.162,0,.013,8,4,silver,CAT.METAL);
  for (let i=0;i<19;i++) {
    const a = i*2.39996, r = .127*Math.sqrt(i/18);
    k.ball(r*Math.cos(a),-.082-.021*r/.127,r*Math.sin(a),.033+.01*Math.cos(4*a),7,4,foam[i%4],CAT.GLASS,.84);
  }
  for (let i=0;i<7;i++) {
    const y = -.126-i*.014;
    k.ball(.08+.009*Math.cos(i*3),y,.143,.026-.0027*i,6,4,foam[i%3],CAT.GLASS);
  }
}

function sponge(k: Kit) {
  k.box(0,0,0,.129,.071,.078,mango,CAT.GLASS)
    .box(0,-.032,0,.132,.015,.08,midnight)
    .box(0,.023,0,.131,.018,.079,0xffdf59,CAT.GLASS);
  for (let i=0;i<6;i++) {
    k.disc(.018*i-.046,.011*Math.sin(i*4),.04,i%2 ? .004 : .006,6,0xc5770d,0);
    k.ball(.024*i-.063,.036,.023*Math.cos(i*3),i%2 ? .021 : .012,6,4,foam[i%4],CAT.GLASS);
  }
}

/** One draw for both hand props and the spray. Only the sponge and
 * airborne suds move in bucket space, leaving the pail vertices static. */
export function washKit() {
  const k = new Kit();
  pail(k);
  const start = k.pos.length/3;
  sponge(k);
  const end = k.pos.length/3;
  const drops = Array.from({length:11},(_,i)=>{
    const at = k.pos.length/3, r = i%3 ? .009+.003*(i%4) : .022;
    k.ball(0,0,0,r,7,4,foam[i%4],CAT.GLASS)
      .ball(-r*.32,r*.42,r*.78,r*.24,5,3,0xfffbe9,CAT.WARM);
    return {at,stop:k.pos.length/3};
  });
  const geometry = k.geometry();
  geometry.setIndex(new Uint16BufferAttribute(geometry.index!.array,1));
  const position = (geometry.getAttribute("position") as BufferAttribute).setUsage(DynamicDrawUsage);
  const bind = position.array.slice(start*3);
  geometry.boundingSphere = new Sphere(new Vector3(),1.05);
  const mesh = new Mesh(geometry,furnitureMaterial());
  mesh.name = "Luz · La cubeta de la apuesta";
  mesh.visible = false;
  mesh.receiveShadow = true;
  const delta = new Vector3();
  function move(a: number, b: number, x: number, y: number, z: number, scale=1) {
    for (let i=a;i<b;i++) {
      const n = 3*(i-start);
      position.setXYZ(i,x+bind[n]*scale,y+bind[n+1]*scale,z+bind[n+2]*scale);
    }
  }
  return {
    mesh,
    update(left: Vector3, right: Vector3, heading: number, time: number, joy: number) {
      mesh.visible = true;
      mesh.position.copy(left);
      mesh.rotation.y = heading;
      delta.subVectors(right,left);
      const c = Math.cos(heading), s = Math.sin(heading);
      move(start,end,delta.x*c-delta.z*s-.038,delta.y+.022,delta.x*s+delta.z*c+.034);
      for (let i=0;i<drops.length;i++) {
        const {at,stop} = drops[i];
        // Each clump leaves the foam along a parabola, breaking up as
        // it falls. Split the jets around her face and the lens axis.
        const t = (time*.91+i*.38197)%1, dir = i%2 ? -1 : 1;
        const height = (.24+.044*(i%5))*joy;
        move(at,stop,dir*(.09+t*(.27+.045*(i%4))),-.092+4*t*(1-t)*height,
          .08+.066*Math.sin(i*3.75)+t*.106,joy*Math.min(1,t*9,(1-t)*8));
      }
      position.clearUpdateRanges();
      position.addUpdateRange(start*3,bind.length);
      position.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      mesh.material.dispose();
    },
  };
}
