import { Mesh, Uint16BufferAttribute, Vector3 } from "three";
import type { Game } from "../../core/types";
import type { Crowd } from "../../life/crowd";
import { JOINT, JOINTS, linear, newPose, type LivePose } from "../../life/people";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

function readingGlasses() {
  const k=new Kit(), cherry=0x6d2524, gold=0xe7ae53;
  for (const side of [-1,1]) {
    const rim:[number,number,number][]=[];
    for (let i=0;i<=16;i++) {
      const x=.028*Math.cos(i*Math.PI/8);
      rim.push([side*(.034+x),1.513+.021*Math.sin(i*Math.PI/8),.142-.31*x]);
    }
    k.pipe(rim,.0033,.0033,5,cherry)
     .pipe([[side*.06,1.519,.135],[side*.075,1.52,.112],[side*.085,1.505,.015]],.004,.003,5,cherry)
     .ball(side*.063,1.52,.135,.0042,6,3,gold,CAT.GOLD);
  }
  k.pipe([[-.008,1.518,.151],[0,1.522,.152],[.008,1.518,.151]],.0026,.0026,5,gold,CAT.GOLD);
  // Yellow grease pencil tucked above the right ear for marking prices.
  k.pipe([[-.09,1.501,-.071],[-.092,1.528,.075]],.0046,.0046,6,0xffb727)
   .pipe([[-.092,1.528,.075],[-.092,1.531,.091]],.0046,.0008,6,0xffd89d)
   .pipe([[-.09,1.501,-.071],[-.09,1.499,-.082]],.0048,.0048,6,0xff5c66);
  const geo=k.geometry();
  geo.setIndex(new Uint16BufferAttribute(geo.index!.array,1));
  const mesh=new Mesh(geo,furnitureMaterial());
  mesh.matrixAutoUpdate=false;
  mesh.visible=false;
  mesh.name="Memo · lentes y lápiz";
  return mesh;
}

export function createMemo(g: Game, crowd:Crowd, slot:number, prepareProp?:(m:Mesh)=>void) {
  const who=crowd.bodies.findIndex(b=>b.id==="don");
  if (who<0) return;
  const body=crowd.bodies[who], size=body.scale;
  // The blue of the bookseller's cart on Córdoba in the pan run.
  crowd.dress(slot,who,linear(0x308bcc),linear(0x5d4841),[0,0,0],0,.79,1.02);
  const spare=crowd.bodies.findIndex(b=>b.id==="dona");
  const pose=newPose(), at=new Float32Array(JOINTS*3), row=new Float32Array(JOINTS*12);
  const frames=readingGlasses(), shade=contactShadows();
  prepareProp?.(frames);
  g.scene.add(frames,shade.mesh);
  let writer=crowd.livePose(slot,g.renderer.domElement,spare);
  const p=new Vector3(), o=new Vector3(), u=new Vector3(), v=new Vector3(), w=new Vector3();
  return {
    place(x:number,z:number,y:number,heading:number,draw:LivePose) {
      if (writer) {
        draw(body,crowd.clips.parent,size,pose,row,at);
        writer.write(row);
      } else crowd.pose(slot,"wait",0,"wait",0,0);
      crowd.place(slot,x,y,z,heading,size,0,true);
      crowd.attachment(slot,JOINT.head,p.set(0,0,0),o);
      crowd.attachment(slot,JOINT.head,p.set(1,0,0),u).sub(o);
      crowd.attachment(slot,JOINT.head,p.set(0,1,0),v).sub(o);
      crowd.attachment(slot,JOINT.head,p.set(0,0,1),w).sub(o);
      frames.matrix.makeBasis(u,v,w).setPosition(o);
      frames.matrixWorldNeedsUpdate=frames.visible=true;
      crowd.flush();
      shade.begin();
      shade.put(x,y,z,heading,.81,.65);
    },
    dispose() {
      writer?.dispose(); writer=undefined;
      crowd.mesh.setVisibleAt(slot,false);
      frames.removeFromParent(); frames.geometry.dispose(); frames.material.dispose();
      shade.mesh.removeFromParent(); shade.mesh.dispose();
      shade.mesh.geometry.dispose(); shade.mesh.material.dispose();
    },
  };
}
