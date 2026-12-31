import { BatchedMesh, Matrix4, Vector3, type Mesh } from "three";
import type { Game } from "../../core/types";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import { JOINT, linear } from "../../life/people";
import { BEBA, LAUGH } from "../../life/wardrobe";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { createPetalo } from "../portfolio/balloon";
import { atole, bread, cap, carrier, cat, postcard, vochito } from "./cast-props";
import { embrace } from "./cast-embrace";
import { face, spot } from "./marks";

type Beat="hello"|"pose"|"dash"|"finish"|"print";
const current=new WeakMap<Game,()=>void>();
const wrist=JOINT.foreL+1;
const people=[
  // Reserved slot, fitted body, u, v, turn, shirt, trousers, trim,
  // styling, hair, complexion, proportion and shoulder width.
  ["groupLuz","estudiante",-5.76,.19,-.44,0xecab03,0x344463,0x94202a,0,.43,.953,1,1],
  ["groupLola","turista",-2.42,.32,.09,0x079f9c,0x345484,0xffb933,0,.66,.999,.94,1.02],
  ["groupTere","dona",-.339,.14,.106,0xffecd4,0x32325f,0,LAUGH,1.302,1.04,.994,1],
  ["groupNico","chavo",.332,.035,-.15,0xfa9e31,0x24465a,0,0,.55,1.01,1,1],
  ["groupVera","ejecutiva",2.39,-.24,-.36,0x058880,0x55213d,0xf14854,BEBA,.59,.916,1,1],
  ["groupBeto","taquero",5.76,.18,.21,0xf0c458,0x183333,0xac4338,0,1,1,1,1],
] as const;

// One small batch for the rigid accessories. Use the existing city material,
// with no extra atlas. Only Pétalo needs a deforming ribbon of her own.
function accessories() {
  const parts=[vochito(),cap(),atole(),bread(),carrier(),cat(false),cat(true),postcard()];
  const material=furnitureMaterial();
  const batch=new BatchedMesh(parts.length,parts.reduce((n,k)=>n+k.pos.length/3,0),
    parts.reduce((n,k)=>n+k.idx.length,0),material);
  batch.name="Doble turno · recuerdos de familia";
  batch.frustumCulled=batch.sortObjects=false;
  const ids=parts.map(part=>{
    const geo=part.geometry();
    const id=batch.addInstance(batch.addGeometry(geo));
    geo.dispose();
    return id;
  });
  const [toy,hat,cup,bag,basket,miga,bolillo,card]=ids;
  return {batch,toy,hat,cup,bag,basket,miga,bolillo,card,dispose() {
    batch.removeFromParent(); batch.dispose(); material.dispose();
  }};
}

/** Await only immutable resources. If the visit is cancelled while the
 * crowd loads, no slot, accessory, or shadow has entered the scene yet. */
export async function prepareCast(g:Game,prepareProp?:(mesh:Mesh)=>void) {
  const crowd=await cityCrowd(g);
  const cast=people.map(([name,body,u,v,yaw,top,bottom,trim,flags,hair,skin,scale,width])=>{
    const who=crowd.bodies.findIndex(b=>b.id===body), slot=turnoSlot(g,name);
    if (who<0 || slot>=crowd.size) throw new Error("Doble turno · "+body);
    const bind=new Vector3().fromArray(crowd.bodies[who].joints,3*wrist);
    bind.x+=.01; bind.y-=body==="turista" ? .06 : .049;
    bind.z+=body==="turista" ? .066 : .049;
    return {slot,who,u,v,yaw,top:linear(top),bottom:linear(bottom),trim:linear(trim),flags,hair,skin,
      scale:crowd.bodies[who].scale*scale,width,bind};
  });
  return ()=>{
    current.get(g)?.();
    const guests=cast.map(person=>{
      const mark=spot(person.u,person.v), {slot,who,top,bottom,trim,flags,hair,skin}=person;
      crowd.dress(slot,who,top,bottom,trim,flags,hair,skin);
      return {...person,...mark,heading:face+person.yaw,y:NaN,hand:new Vector3()};
    });
    const [luz,lola,tere,nico,vera,beto]=guests;
    const set=accessories(), {batch}=set;
    const petal=createPetalo(g,prepareProp), shade=contactShadows();
    const carrierAt=spot(0,-.38), hug=embrace(crowd,g.renderer.domElement,tere,nico);
    const cardHand=nico.bind.clone(), toyHand=luz.bind.clone();
    cardHand.x*=-1; toyHand.x*=-1;
    const sx=Math.cos(face), sz=-Math.sin(face);
    const balloon=new Vector3(), eye=new Vector3(), p=new Vector3(), o=new Vector3();
    const a=new Vector3(), b=new Vector3(), c=new Vector3(), m=new Matrix4();
    const tilt=new Matrix4().makeRotationZ(-.126);
    let age=0, joy=0, dead=false, floor=NaN, lastTime=-1, lastJoy=-1;
    batch.castShadow=!g.quality.mobile && g.quality.tier!=="low";
    batch.receiveShadow=true;
    prepareProp?.(batch);
    g.scene.add(batch,shade.mesh);
    current.set(g,dispose);

    function place() {
      let moved=false;
      for (const guest of guests) {
        const {slot,x,z,heading,scale,width}=guest;
        const y=g.collider.floor(x,z,.15,true);
        if (guest.y!==y) { guest.y=y; moved=true; }
        crowd.place(slot,x,y,z,heading,scale,0,true,width);
      }
      const h=g.collider.floor(carrierAt.x,carrierAt.z,.15,true);
      if (moved || h!==floor) {
        floor=h;
        shade.begin();
        for (const {x,y,z,heading} of guests) shade.put(x,y,z,heading,.81,.57);
        shade.put(carrierAt.x,h,carrierAt.z,face,.92,.61);
        batch.setMatrixAt(set.basket,m.makeRotationY(face).setPosition(carrierAt.x,h,carrierAt.z));
        return true;
      }
      return false;
    }

    function update(dt:number,beat:Beat,time:number,calm:boolean) {
      if (dead) return;
      const posing=beat==="finish" || beat==="print";
      const energy=beat==="hello" ? .14 : beat==="pose" ? .52 : posing ? 1 : .82;
      if (beat!=="print") age+=dt;
      const t=calm ? .74 : age;
      joy+= (energy-joy)*(calm || dt<=0 ? 1 : 1-Math.exp(-dt*6));
      if (Math.abs(joy-energy)<.001) joy=energy;
      // A developed print and reduced-motion poses can be completely still.
      // Skip the accessory matrices, ribbon and live pose uploads until a cut.
      if (!place() && t===lastTime && joy===lastJoy) return;
      lastTime=t; lastJoy=joy;
      const pulse=.5+.5*Math.sin(t*9+.6*Math.sin(t*2.2));
      // Different hands tell each story. The middle pair turn toward one
      // another while the outer pair frame the shot with a wave and a toast.
      const idle=(actor:typeof luz,pace:number)=>t*pace*crowd.clip(actor.who,"idle").fps;
      crowd.pose(luz.slot,"talk",1.6+joy*3.8+1.25*Math.sin(t*2),"idle",0,0);
      crowd.pose(lola.slot,"wave",1.55+1.41*joy+.26*Math.sin(t*2.1),"idle",0,0);
      const laugh=.42+joy*.46+(.08+.04*joy)*pulse;
      crowd.pose(nico.slot,"talk",3.8+1.73*Math.sin(t*1.65)+.55*joy,"idle",0,0);
      if (hug) hug.update(t,laugh);
      else crowd.pose(tere.slot,"laugh",8*laugh,"idle",0,0);
      crowd.self[tere.slot*16+12]=Math.min(1,.68+joy*.45)*(.93+.07*pulse);
      crowd.pose(vera.slot,"receive",2.78+.2*Math.sin(2.3*t),"idle",idle(vera,.69),.41-.34*joy);
      // Scrub the raised wave directly. Blending with a downturned idle
      // wrist can collapse the forearm halfway through its swing.
      const wave=calm || beat!=="hello" ? 1 : Math.min(1,time/1.2);
      crowd.pose(beto.slot,"wave",wave*(6.87+1.95*Math.sin(t*2.8+.5)),"idle",0,0);
      crowd.flush();
      for (const actor of guests) if (actor!==tere)
        crowd.attachment(actor.slot,wrist,actor.bind,actor.hand);

      // Rest the toy across both hands. Keep the mug level, and let
      // the cap and glasses follow the full head transform.
      crowd.attachment(luz.slot,JOINT.foreR+1,toyHand,o);
      p.lerpVectors(luz.hand,o,.5); p.y+=.035;
      batch.setMatrixAt(set.toy,m.makeRotationY(face-.27).multiply(tilt).setPosition(p));
      batch.setMatrixAt(set.cup,m.makeRotationY(vera.heading).setPosition(vera.hand));
      batch.setMatrixAt(set.bag,m.makeRotationY(beto.heading+.06*Math.sin(t*2)).setPosition(beto.hand));
      crowd.attachment(nico.slot,JOINT.head,p.set(0,0,0),o);
      crowd.attachment(nico.slot,JOINT.head,p.set(1,0,0),a).sub(o);
      crowd.attachment(nico.slot,JOINT.head,p.set(0,1,0),b).sub(o);
      crowd.attachment(nico.slot,JOINT.head,p.set(0,0,1),c).sub(o);
      batch.setMatrixAt(set.hat,m.makeBasis(a,b,c).setPosition(o));
      crowd.attachment(nico.slot,JOINT.foreR+1,cardHand,o);
      a.subVectors(nico.hand,o).normalize();
      c.set(-a.z,0,a.x).normalize();
      b.crossVectors(c,a);
      // The left fingertips curl farther than the right. Lay the card
      // across the fingertips, leaving its printed face unobstructed.
      p.lerpVectors(nico.hand,o,.5).addScaledVector(c,.08).addScaledVector(b,.056);
      a.addScaledVector(c,-.35).normalize();
      c.crossVectors(a,b);
      batch.setMatrixAt(set.card,m.makeBasis(a,b,c).setPosition(p));

      const drift=.495+.023*Math.sin(t*1.19);
      balloon.set(lola.x+sx*drift,lola.y+2.19+.05*Math.sin(t*1.73),lola.z+sz*drift);
      eye.set(balloon.x-sz,balloon.y,balloon.z+sx);
      petal.update(lola.hand,balloon,eye,t);

      for(const sign of [-1,1]) {
        const x=carrierAt.x+sx*.135*sign-sz*.078, z=carrierAt.z+sz*.135*sign+sx*.078;
        const glance=Math.sin(t*(sign<0 ? 1.53 : 1.16)+sign);
        m.makeRotationY(face-.16*sign+.24*glance).setPosition(x,floor+.396+.013*glance,z);
        batch.setMatrixAt(sign<0 ? set.miga : set.bolillo,m);
      }
    }

    function dispose() {
      if (dead) return;
      dead=true;
      current.delete(g);
      for(const {slot} of guests) crowd.mesh.setVisibleAt(slot,false);
      hug?.dispose(); petal.dispose(); set.dispose();
      shade.mesh.removeFromParent(); shade.mesh.dispose(); shade.mesh.geometry.dispose(); shade.mesh.material.dispose();
    }
    return {update,dispose};
  };
}
