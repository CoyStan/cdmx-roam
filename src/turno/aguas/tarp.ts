import { DynamicDrawUsage, Group, Mesh, Sphere, Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";
import { cloth, spindle } from "./cloth";
import { fabric } from "./cloth-art";
import { spots, street, tarp } from "./site";

const brass=0xecad45, navy=0x132e4a, amber=0x965524, steel=0x9ca89d;

function hardware() {
  const k=new Kit(),seams:number[]=[];
  const h=spindle.y;
  for(const center of spots) {
    const z=center-tarp.reach;
    for(const s of [-1,1]) {
      // Turn the spindle cheeks about the timber roller's horizontal axle.
      const first=k.pos.length;
      k.lathe(0,0,[[.068,.699],[.071,.708],[.068,.718],[.026,.718]],10,navy,CAT.METAL)
       .lathe(0,0,[[.026,.718],[.022,.731],[0,.731]],8,brass,CAT.METAL);
      for(let i=first;i<k.pos.length;i+=3) {
        const x=k.pos[i],nx=k.nor[i];
        k.pos[i]=s*k.pos[i+1]; k.pos[i+1]=h-s*x; k.pos[i+2]+=z+spindle.offset;
        k.nor[i]=s*k.nor[i+1]; k.nor[i+1]=-s*nx;
      }
      k.pipe([[.721*s,h,z+spindle.offset],[tarp.half*s,h,z]],.016,.016,6,steel,CAT.METAL);
    }
  }
  // Each brass eye is centred on the player's palm, and engages with the
  // open hook beneath it when the edge is released. Both eyes move as one.
  for(const center of spots) {
    const z=center-tarp.reach;
    seams.push(k.pos.length);
    for(const s of [-1,1]) {
      const x=s*tarp.half;
      const y=tarp.height;
      k.box(x-s*.038,y-.003,z-.011,.091,.009,.047,navy)
       .box(x-s*.049,tarp.height+.003,z-.018,.055,.006,.013,amber)
       .lathe(x,z,[[.034,y-.008],[.034,y+.005],[.029,y+.01],[.018,y+.01],[.018,y-.008]],10,brass,CAT.METAL);
    }
  }
  seams.push(k.pos.length);
  const geometry=k.geometry();
  geometry.boundingSphere=new Sphere(new Vector3(0,1.25,spots[1]),7);
  const attr=geometry.getAttribute("position");
  const rest=attr.array.slice();
  if ("setUsage" in attr) attr.setUsage(DynamicDrawUsage);
  function place(i:number,run:number,sway:number,level:number) {
    for(let p=seams[i];p<seams[i+1];p+=3) {
      attr.array[p]=rest[p]+sway;
      attr.array[p+1]=rest[p+1]+level-tarp.height;
      attr.array[p+2]=rest[p+2]+run*2*tarp.reach;
    }
    attr.needsUpdate=true;
  }
  return {geometry,place};
}

/** Two opaque draws for all three stalls. Only the current sheet changes
 * shape each tick. Previous stalls stay fastened until an explicit replay. */
export function createTarps(g:Game) {
  const small=g.quality.mobile || g.quality.tier==="low",calm=reducedMotion();
  const parts=hardware(), fabricMesh=cloth(small), print=fabric(small,calm);
  const root=new Group();
  root.name="Álvaro Obregón · Lonas de Memo";
  root.position.set(street.x,street.y,street.z);
  root.rotation.y=street.heading;
  const canvas=new Mesh(fabricMesh.geometry,print.material);
  const fixings=new Mesh(parts.geometry,furnitureMaterial());
  canvas.receiveShadow=fixings.receiveShadow=true;
  canvas.castShadow=!small && g.quality.tier==="high";
  root.add(canvas,fixings);
  for(const o of [root,canvas,fixings]) {
    o.updateMatrix();
    o.matrixAutoUpdate=false;
  }
  g.scene.add(root);
  const states=new Int8Array(spots.length).fill(-1);
  let dead=false,time=0;
  function update(dt:number,table:number,run:number,sway:number,level:number,gust:number) {
    if (dead) return;
    if (!g.paused && !calm) time+=Math.max(0,Math.min(.12,dt));
    print.tick(time);
    let lo:number=spots.length,hi=-1;
    for(let i=0;i<spots.length;i++) {
      const active=i===table;
      const state=active ? 2:Number(i<table);
      if (!active && states[i]===state) continue;
      const t=active ? Math.max(0,Math.min(1,run)):state;
      const shift=active ? sway:0, y=active ? level:tarp.height;
      const air=active && !calm ? gust:0;
      fabricMesh.deform(i,t,shift,y,air,active?time:0,active);
      parts.place(i,t,shift,y);
      states[i]=state;
      lo=Math.min(lo,i); hi=i;
    }
    if (hi>=lo) fabricMesh.upload(lo,hi);
  }
  update(0,-1,0,0,tarp.height,0);
  return {update,dispose() {
    if (dead) return;
    dead=true; root.removeFromParent();
    fabricMesh.geometry.dispose(); print.dispose();
    parts.geometry.dispose(); fixings.material.dispose();
  }};
}
