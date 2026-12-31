import { Euler, Matrix4, Mesh, Vector3 } from "three";
import type { Game } from "../../core/types";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import { JOINT, linear } from "../../life/people";
import { LAUGH, MOM } from "../../life/wardrobe";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { createGuest } from "../monday/actors";
import { momRebozo } from "../visita/mom-rebozo";
import { seatedMaru } from "./audience-pose";
import { audienceProps } from "./audience-props";
import { stageActors, stagePoint, stageSeats, stageYaw } from "./stage-points";

type Beat="meet"|"focus"|"watch"|"crowd"|"tickets";
type Mark=typeof stageActors.maru;
const current=new WeakMap<Game,()=>void>();
const seller=(x:number,yaw:number):Mark=>({...stagePoint(x,0,2.08),seat:0,heading:stageYaw+yaw});
const hostTere=seller(4.50,.10), hostMaru=seller(5.31,-.59);
const counter={...stagePoint(4.05,0,3.78),heading:stageYaw+Math.PI-.56};
const ease=(n:number)=>n<0?0:n>1?1:n*n*(3-2*n);

// The sit takes are rooted at the feet. Blend a different amount of the
// upright pose for each build, then move the root forward so the back
// of the trousers rests on the .45 m cushion. These marks were measured
// on the weighted vertices in crowd.bin, not on the skeleton alone.
const residents=[
  // slot, rig, shirt, trousers, trim, flags, hair, complexion, scale, forward, blend
  ["groupTere","dona",0xffecd4,0x32325f,0,LAUGH,1.302,1.04,.994,.244,.17],
  ["mom","dona",0xe45a30,0x176165,0,MOM,1,1.025,1.018,.20,.13],
  ["groupNico","chavo",0xfa9e31,0x24465a,0,0,.55,1.01,1,.247,.068],
  ["groupLola","turista",0x079f9c,0x345484,0xffb933,0,.66,.999,.94,.22,.126],
  ["groupLuz","estudiante",0xecab03,0x344463,0x94202a,0,.43,.953,1,.214,.107],
  ["groupBeto","taquero",0xf0c458,0x183333,0xac4338,0,1,1,1,0,0],
] as const;

/** Wait for the shared pedestrian pack before claiming any slots. The
 * chapter can cancel a trip while this is pending without creating props. */
export async function prepareAudience(g:Game) {
  const crowd=await cityCrowd(g);
  const cast=residents.map(([role,body,top,bottom,trim,flags,hair,skin,scale,forward,blend])=>{
    const slot=turnoSlot(g,role), who=crowd.bodies.findIndex(b=>b.id===body);
    if(who<0 || slot>=crowd.size) throw Error("Cine Ópera · "+body);
    const rig=crowd.bodies[who];
    function palm(j:number,side:number) {
      return new Vector3().fromArray(rig.joints,3*j).add(new Vector3(side*.01,-.049,.057));
    }
    return {slot,who,top:linear(top),bottom:linear(bottom),trim:linear(trim),flags,hair,skin,size:rig.scale*scale,
      forward,blend,left:palm(JOINT.foreL+1,1),right:palm(JOINT.foreR+1,-1)};
  });
  const [tere,maru,nico,lola,luz,beto]=cast;
  type Neighbor=typeof tere;
  return ()=>{
    current.get(g)?.();
    const prior=g.selfPortrait, first=g.firstPerson;
    const player={...stageActors.player,wave:false,time:1};
    const material=furnitureMaterial(), props=audienceProps(material), shade=contactShadows();
    const cloth=momRebozo(), shawl=new Mesh(cloth.geometry,material);
    shawl.name="Cine Ópera · rebozo de Maru";
    shawl.receiveShadow=true;
    props.batch.castShadow=!g.quality.mobile&&g.quality.tier==="high";
    const p=new Vector3(),o=new Vector3(),x=new Vector3(),y=new Vector3(),z=new Vector3(),other=new Vector3();
    const m=new Matrix4(),hip=new Matrix4(),chest=new Matrix4(),angles=new Euler(0,0,0,"YXZ");
    const lap=new Matrix4().makeTranslation(0,.673,.329)
      .multiply(new Matrix4().makeRotationX(-1.29)).multiply(new Matrix4().makeTranslation(0,-.805,-.19));
    let dead=false,age=0,elapsed=0,priorBeat:Beat|undefined,still=false,operatorReady=false,lastSample=0;
    let projectionist:ReturnType<typeof createGuest>|undefined, rig:ReturnType<typeof seatedMaru>;

    function place(actor:Neighbor,at:Mark,turn=0,forward:number=actor.forward) {
      const h=at.heading+turn,s=Math.sin(h),c=Math.cos(h);
      crowd.place(actor.slot,at.x+s*forward,at.y,at.z+c*forward,h,actor.size,0,true);
      // The stage already shades the chair feet. Add just the two shoes
      // in front of it, or a full contact patch under someone standing.
      const d=at.seat?.411:0;
      shade.put(at.x+s*d,at.y,at.z+c*d,h,at.seat?.68:.82,at.seat?.36:.61);
    }
    function seat(actor:Neighbor,at:Mark,t:number,gesture:"wave"|"laugh",phase:number,turn=0) {
      place(actor,at,turn);
      crowd.pose(actor.slot,"sit",t*crowd.clip(actor.who,"sit").fps,
        gesture,crowd.clip(actor.who,gesture).n*phase,actor.blend);
    }
    // These are the final, interpolated half-float bones used by the
    // actual crowd shader, including the actor's size and world transform.
    function basis(actor:Neighbor,joint:number,dest:Matrix4,relative=false) {
      crowd.attachment(actor.slot,joint,p.set(0,0,0),o);
      crowd.attachment(actor.slot,joint,p.set(1,0,0),x).sub(o);
      crowd.attachment(actor.slot,joint,p.set(0,1,0),y).sub(o);
      crowd.attachment(actor.slot,joint,p.set(0,0,1),z).sub(o);
      if(relative) o.sub(shawl.position);
      return dest.makeBasis(x,y,z).setPosition(o);
    }
    function hands(actor:Neighbor) {
      crowd.attachment(actor.slot,JOINT.foreL+1,actor.left,p);
      crowd.attachment(actor.slot,JOINT.foreR+1,actor.right,other);
      p.lerp(other,.5);
    }
    function propsFor(t:number,booth:boolean,lift:number) {
      props.put(props.nico,basis(nico,JOINT.head,m));
      props.put(props.flower,basis(lola,JOINT.head,m));
      props.put(props.maru,basis(maru,JOINT.head,m));
      const at=booth?hostMaru:stageActors.maru;
      shawl.position.set(at.x,at.y,at.z);
      basis(maru,JOINT.spine3,chest,true);
      if(booth) basis(maru,JOINT.pelvis,hip,true);
      else hip.makeRotationY(at.heading).multiply(lap);
      cloth.drape(hip,chest,booth?1:0);
      crowd.attachment(maru.slot,JOINT.foreL+1,maru.left,p);
      const h=at.heading;
      p.x+=.035*Math.sin(h);p.z+=.035*Math.cos(h);
      angles.set(booth?-.19:-.86+.77*lift,h+(booth?.38:-.21*lift),-.11+.045*Math.sin(t*2.2));
      props.put(props.pair,m.makeRotationFromEuler(angles).setPosition(p));
      hands(nico);
      props.put(props.tub,m.makeRotationY(stageSeats[1].heading).setPosition(p));
      hands(luz);p.y+=.031;
      props.put(props.toy,m.makeRotationY(stageSeats[0].heading-.26).setPosition(p));
      crowd.attachment(beto.slot,JOINT.foreL+1,beto.left,p);
      const a=stageActors.right.heading;
      p.x+=.077*Math.cos(a);p.z-=.077*Math.sin(a);p.y-=.072;
      props.put(props.cup,m.makeRotationY(a).setPosition(p));
    }

    function update(dt:number,beat:Beat,time:number,calm:boolean) {
      if(dead) return;
      age+=dt; elapsed+=dt;
      // The film itself owns the close-up. Reserve the skinning uploads
      // for the reaction cuts and sample the audience at cinema cadence.
      const ready=!!projectionist?.ready();
      if(priorBeat===beat&&calm===still&&ready===operatorReady&&(calm||elapsed<1/24)) return;
      const changed=priorBeat!==beat;
      priorBeat=beat;still=calm;operatorReady=ready;
      const t=calm?.7:age,booth=beat==="tickets",coda=beat==="crowd",hello=beat==="meet";
      const a=calm?2:time;
      // The usher waves the pair through at the end of reel three. Maru
      // keeps her own tickets on her lap until the reverse shot.
      const memory=beat==="watch"?ease((time-10.8)/1.7)*(1-ease((time-14.8)/1.6)):0;
      const lift=coda?ease((a-.38)/.91):0;
      const turn=hello?.72:coda?ease((a-.12)/.96):.52*memory;
      const joy=booth?.98:coda?.54+.46*lift:.35+.41*memory+.06*Math.sin(t*2.3);
      const who=booth?counter:stageActors.player;
      player.x=who.x;player.z=who.z;
      player.heading=who.heading-(hello?.81:coda?.63*turn:0);
      player.time=calm?1.6:age+1;
      player.wave=coda&&a>.75&&a<2.75;
      shade.begin();
      if(booth) {
        place(tere,hostTere,0,0);place(maru,hostMaru,0,0);
        crowd.pose(tere.slot,"laugh",crowd.clip(tere.who,"laugh").n*(.83+.13*Math.sin(8*t)),"wait",t,0);
        crowd.pose(maru.slot,"receive",crowd.clip(maru.who,"receive").n*(.49+.037*Math.sin(t*2)),"idle",t,0);
      } else {
        seat(tere,stageActors.tere,t,"laugh",joy,-.06-.10*turn);
        if(rig) {
          place(maru,stageActors.maru,0,0);
          rig.update(t,turn,lift,joy);
        } else seat(maru,stageActors.maru,t+.4,"wave",.08,.13+.2*turn);
      }
      crowd.self[tere.slot*16+12]=joy;
      crowd.self[maru.slot*16+12]=joy;
      seat(nico,stageSeats[1],t+.36,"wave",coda?.37:0,-.14*memory);
      seat(lola,stageSeats[3],t*.74,"wave",coda?.48+.07*Math.sin(t*4):0);
      seat(luz,stageSeats[0],t*.63+.23,"laugh",.27*joy);
      place(beto,stageActors.right);
      const wave=coda?Math.min(.94,.06+.42*a):0;
      crowd.pose(beto.slot,"wave",wave*crowd.clip(beto.who,"wave").n,"idle",t*7,coda?0:1);
      const op=stageActors.operator;
      projectionist?.update(age-lastSample,op.x,op.y,op.z,op.heading,coda?"wave":"idle");
      lastSample=age;
      elapsed=changed?0:elapsed%(1/24);
      crowd.flush();
      propsFor(t,booth,lift);
    }
    function dispose() {
      if(dead) return;
      dead=true;
      current.delete(g);
      if(g.selfPortrait===player) g.selfPortrait=prior;
      g.firstPerson=first;
      for(const actor of cast) crowd.mesh.setVisibleAt(actor.slot,false);
      rig?.dispose();projectionist?.dispose();
      props.dispose();shawl.removeFromParent();cloth.geometry.dispose();material.dispose();
      shade.mesh.removeFromParent();shade.mesh.geometry.dispose();shade.mesh.material.dispose();shade.mesh.dispose();
    }
    try {
      for(const actor of cast) {
        const {slot,who,top,bottom,trim,flags,hair,skin}=actor;
        crowd.dress(slot,who,top,bottom,trim,flags,hair,skin);
      }
      rig=seatedMaru(crowd,g.renderer.domElement,maru.slot,maru.who,maru.size);
      projectionist=createGuest(g,"ines");
      g.firstPerson=false;
      g.selfPortrait=player;
      g.scene.add(props.batch,shawl,shade.mesh);
      current.set(g,dispose);
      return {update,dispose};
    } catch(error) {
      dispose();
      throw error;
    }
  };
}
