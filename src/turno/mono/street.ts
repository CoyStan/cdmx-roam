import { Vector3, type Mesh } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import type { Car } from "../../drive/fleet";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import { readBook } from "../portfolio/book";
import { streetDoor } from "../portfolio/street-door";
import { customerSpace } from "../route";
import { knot, nextLeg, type Leg } from "./save";

declare module "../../core/types" {
  interface Game { lolaAtCurb?: boolean }
}

// The two greeting marks in streetSet. Neither the clue nor its matching
// cab belongs on Reforma until the player agrees to help.
const lola={x:-51.49,z:44.32,heading:-.76};
const tere={x:2770.45,z:-801.85,heading:.17};
type Mark=typeof lola;
const distance2=(g:Game,at:Mark)=>(g.focus.x-at.x)**2+(g.focus.z-at.z)**2;

function canTalk(g:Game,at:Mark,y:number) {
  const {x,z}=g.focus,dx=at.x-x,dz=at.z-z,d2=dx*dx+dz*dz;
  if (d2<.01 || d2>6.5**2 || Math.abs(g.focus.y-y)>1.3 || g.collider.sweep(x,z,at.x,at.z,y+1.3)<1) return false;
  // The world sweep checks buildings. A bus pulling between the two
  // people should also interrupt the invitation, a parked scooter shouldn't.
  for (const d of g.collider.dynamic) {
    const t=((d.x-x)*dx+(d.z-z)*dz)/d2;
    if (t<=0 || t>=1 || (d.x-x-t*dx)**2+(d.z-z-t*dz)**2>=d.r*d.r) continue;
    const car=d.owner as Car|undefined;
    if (car?.kind && car.kind.height>1.3 && car.kind.id!=="moto") return false;
  }
  return true;
}

// Resolve all imports before touching the shared portrait slot. Mount
// only from a still-eligible update, including after a slow connection.
async function prepare(g:Game,at:Mark,prepareProp?:(mesh:Mesh)=>void) {
  const [crowd,{createPerformer},foil]=await Promise.all([
    cityCrowd(g),import("../portfolio/performer"),at===lola?import("../portfolio/balloon"):undefined,
  ]);
  const slot=turnoSlot(g,"portrait"), role=at===lola?"lola":"tere";
  if (!crowd.bodies.some(body=>body.id===(role==="lola"?"turista":"dona"))) throw Error("Missing performer");
  return ()=>{
    if (crowd.mesh.getVisibleAt(slot) || customerSpace.has(g) || distance2(g,at)<.8**2) return;
    const {x,z}=at,y=g.collider.floor(x,z,.3);
    if (g.walkers?.some(p=>p.on && (p.x-x)**2+(p.z-z)**2<.8**2) ||
        g.collider.dynamic.some(d=>(d.x-x)**2+(d.z-z)**2<(d.r+.43)**2)) return;
    const petal=foil?.createPetalo(g,prepareProp), actor=createPerformer(g,role);
    const balloon=new Vector3(),space={x,z,r:.48},discs=g.collider.dynamic;
    customerSpace.set(g,space);
    let contact:typeof discs[number]|undefined;
    let age=0,since=0,angle=at.heading,first=true;
    function release() {
      if (!contact || contact.owner!==space) return;
      const i=discs.indexOf(contact);
      if (i>=0) discs.splice(i,1);
      contact=undefined;
    }
    return {
      near:()=>crowd.mesh.getVisibleAt(slot) && canTalk(g,at,y),
      update(dt:number) {
        const d2=distance2(g,at);
        // Traffic reuses the preceding frame's discs. Only reclaim our own.
        if (g.mode==="walk" && d2<7**2) {
          if (contact?.owner!==space) contact={x,z,r:.37,owner:space};
          if (!discs.includes(contact)) discs.push(contact);
        } else release();
        age+=dt;
        since+=dt;
        if (!first && since<(d2>18**2 ? .14 : .04)) return;
        const t=reducedMotion()?0:age;
        const turn=Math.atan2(g.focus.x-x,g.focus.z-z)-at.heading;
        const offset=d2<11**2?Math.max(-.98,Math.min(.98,Math.atan2(Math.sin(turn),Math.cos(turn)))):0;
        angle+=(at.heading+offset-angle)*(first?1:1-Math.exp(-since*3.6));
        first=false;since=0;
        const cue=petal ? .55+.23*Math.sin(1.4*t) : d2<10**2 ? .35+.15*Math.sin(2*t) : 0;
        actor.update(x,y,z,angle,t,cue);
        if (petal) {
          balloon.set(x+1.02+.08*Math.sin(t),y+2.42+.10*cue,z+.16);
          petal.update(actor.hand,balloon,g.camera.position,t);
        }
      },
      dispose() {
        release();
        if (customerSpace.get(g)===space) customerSpace.delete(g);
        petal?.dispose();actor.dispose();
      },
    };
  };
}

type Factory=Awaited<ReturnType<typeof prepare>>;

export function createRibbonStreet(g:Game,root:HTMLElement,busy:()=>boolean,open:(leg:Leg)=>void,
    prepareProp?:(mesh:Mesh)=>void) {
  let leg:Leg|null|undefined, mount:Factory|undefined, actor:ReturnType<Factory>;
  let dead=false,loading=false,serial=0,wait=0;
  const eligible=()=>g.mountTaxi && readBook().pages.lola && !knot()?nextLeg():null;
  const near=()=>!!actor && !busy() && actor.near();
  const door=streetDoor(g,root,"mono",near,()=>{
    const en=g.lang==="en";
    if (leg==="mono-tie") return en?"Give Tere the ribbon":"Darle el listón a Tere";
    if (leg==="mono-cab") return en?"Drive Lola to Tere":"Llevar a Lola con Tere";
    return en?"Talk to Lola":"Hablar con Lola";
  },()=>{if (leg) open(leg);});
  function dismiss() {
    door.hide();
    delete g.lolaAtCurb;
    actor?.dispose();
    actor=mount=leg=undefined;
    loading=false;wait=0;++serial;
  }
  function changed(e:StorageEvent) {
    if (!e.key || e.key==="cdmx-fotoroma-v1" || e.key==="cdmx-lazo-v1") dismiss();
  }
  window.addEventListener("storage",changed);
  function update(dt:number) {
    if (dead) return;
    wait-=dt;
    if (!actor && wait>0) return;
    const radius=actor?48**2:38**2;
    const at=distance2(g,lola)<radius?lola:distance2(g,tere)<radius?tere:undefined;
    if (!at || g.mode==="title" || g.photo || g.handoff || busy() ||
        g.mode==="drive" && (distance2(g,at)<2.3**2 || !actor && Math.abs(g.speed)>7)) {
      if (leg!==undefined) dismiss();
      wait=.15;return;
    }
    // One save lookup per approach, refreshed when another tab changes
    // the book and rechecked immediately before accepting the invitation.
    if (leg===undefined) leg=eligible();
    if (!leg || (leg==="mono-tie")!==(at===tere)) {
      if (actor || mount || loading) dismiss();
      wait=.18;return;
    }
    if (!actor) {
      wait=.12;
      if (!mount) {
        if (loading) return;
        const ticket=++serial;
        loading=true;
        void prepare(g,at,prepareProp).then(create=>{
          if (serial===ticket) mount=create;
        }).catch(()=>{if (serial===ticket) wait=8;})
          .finally(()=>{if (serial===ticket) loading=false;});
        return;
      }
      // Warm on approach. Save the procedural foil for the stop, and
      // give createPerformer its first pose before showing the balloon.
      if (g.mode==="drive" && Math.abs(g.speed)>1.2) return;
      try { actor=mount(); }
      catch { wait=8;return; }
      return;
    }
    actor.update(dt);
    if (g.mode!=="walk") {
      door.hide();delete g.lolaAtCurb;return;
    }
    if (wait>0) return;
    wait=.1;
    if (at===lola && actor.near()) g.lolaAtCurb=true;
    else delete g.lolaAtCurb;
    door.update();
  }
  return {
    update,dismiss,
    offered:(id:Leg)=>id===leg && g.mode==="walk" && near() && eligible()===id,
    dispose() {dead=true;dismiss();door.dispose();window.removeEventListener("storage",changed);},
  };
}
