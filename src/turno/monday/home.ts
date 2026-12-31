import { Vector3, type Group } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { clamp } from "../../drive/body";
import type { PortfolioHost } from "../portfolio/bridge";
import { createProofWall } from "../portfolio/signature-wall";
import type { createShiftSound } from "../sound";
import { createFurnishings } from "./furnishings";
import { createGallery, labels } from "./gallery";
import { createLamps } from "./lamps";
import type { Action, Choice, createMondayPanel } from "./panel";
import { moveInside, threshold } from "./room-path";
import { decorate, letterStage, letterStep, replied, temporaryResidency, type Wall } from "./save";
import { booking } from "../azul/save";
import type { createParcel } from "../azul/parcel";
import type { createSeat } from "../azul/seat";
import { visit } from "../visita/save";
import type { createIcebox } from "../visita/icebox";

type Stage = "home" | "wall" | "signature" | "address" | "mom" | "seat";
type Goal = "prints" | "city" | "desk";
const pi=Math.PI;
const stops = {
  prints:{x:7.8,z:-1.76,yaw:pi,pitch:-.025},
  city:{x:1.95,z:-2.56,yaw:-1.33,pitch:.086},
  desk:{x:7.62,z:-2.365,yaw:-.11,pitch:-.48},
};

/** Local first-person movement. The street player and streaming focus
 * stay on the pavement by the shop. No respawn or vehicle is needed
 * when an upstairs visit ends or a different job is accepted. */
export function createHome(g:Game,host:PortfolioHost,ui:ReturnType<typeof createMondayPanel>,
  sound:ReturnType<typeof createShiftSound>,root:Group,end:()=>void,openPackage:()=>void,meetMom:()=>void,fridge:()=>void) {
  const gallery=createGallery(g), room=createFurnishings(g), lamps=createLamps();
  root.add(gallery.root,room.root,lamps.mesh);
  const proof=createProofWall(g);
  if (proof) root.add(proof.root);
  root.updateMatrixWorld(true);
  const p={x:4.1,z:threshold},target=new Vector3();
  const text=(es:string,en:string)=>g.lang==="es"?es:en;
  const {camera,input}=g;
  const touch = document.getElementById("ui")?.classList.contains("fingers") || g.quality.mobile;
  let stage:Stage=letterStage(), goal:Goal|undefined, stopped:Goal|undefined;
  let locale="", selected:Wall=gallery.initial??"cover", saved=gallery.initial;
  let heading=1.596,pitch=-.133,age=0,dim=1,part=0,tour=0;
  const trip=booking();
  const family=trip.reserved ? visit() : undefined;
  const visited=family && Object.values(family.trips).some(stop=>stop.arrived);
  let parcel:ReturnType<typeof createParcel> | undefined, seat:ReturnType<typeof createSeat> | undefined;
  let gift:ReturnType<typeof createIcebox> | undefined;
  let received = replied(), tomorrow = received, dead = false;
  function arrange() {
    if (!tomorrow) return;
    void import("../azul/parcel").then(mod=>{
      if (dead || parcel) return;
      parcel=mod.createParcel(g);
      parcel.reveal(trip.opened ? 1 : 0);
      root.add(parcel.root);
    }).catch(()=>{ /* The story can also be opened from the portfolio. */ });
    if (trip.reserved) void import("../azul/seat").then(mod=>{
      if (dead || seat) return;
      seat=mod.createSeat(g);
      root.add(seat.root);
      if (stage==="home" && !goal) draw();
    }).catch(()=>{});
    if (family?.count) void import("../visita/icebox").then(mod=>{
      if (dead || gift) return;
      gift=mod.createIcebox(g);
      root.add(gift.root);
      if (stage==="home" && !goal) draw();
    }).catch(()=>{});
  }
  arrange();
  if (stage!=="home") {
    const q=stops.prints;
    p.x=q.x; p.z=q.z; heading=q.yaw; pitch=q.pitch; stopped="prints";
  }
  const street=(): Choice=>({action:"close",key:"Q",label:text("Bajar","Downstairs")});
  const again=(): Choice=>({action:"back",key:"Q",label:text("Volver","Back")});
  const ok=(label:string): Choice=>({action:"go",key:"E",strong:true,label});
  function draw() {
    locale=g.lang;
    const tag=text("Mi cuarto","My room");
    if (stage==="home") {
      const detail=stopped==="desk" && seat && visited ? text("La butaquita de mamá, en primera fila.","Mom’s little seat, right in the front row.") :
        stopped==="desk" && seat ? text("Beba dejó algo para tu representante.","Beba left something for your agent.") :
        stopped==="desk" && tomorrow && !trip.opened ? text("Mi primer paquete en esta dirección.","My first parcel at this address.") :
        stopped==="desk" ?
          text("El boleto del camión. Todavía huele al café de la terminal.","My bus ticket. Still smells like coffee from the station.") :
        stopped==="city" ?
          text("Desde aquí se oyen las tazas de la fonda.","I can hear the clink of cups at the fonda from here.") :
        !saved ? text("Una pinza azul para tu primera foto.","One blue clip for your first print.") : "";
      ui.draw({stage,tag,caption:"Foto Roma · Orizaba",text:detail,
        note:age<7&&!goal&&!stopped?(touch?
          text("Izquierda para caminar · Arrastra a la derecha para mirar","Move on the left · Drag on the right to look"):
          text("WASD para caminar · Arrastra para mirar","WASD to walk · Drag to look")):"",
        choices: !goal && received && !trip.opened ? [{action:"blue",key:"Z",label:tomorrow ?
          text("Abrir el paquete de mamá","Open Mom’s parcel") : text("Al día siguiente · Paquete de mamá","Next day · Mom’s parcel")}] :
          !goal && seat ? [{action:"seat",key:"Z",label:text("La butaca de mamá","Mom’s seat")},
            ...gift?[{action:"extra" as const,key:"B" as const,label:text("Mis imanes","My magnets")}]:[]] : [],
        buttons:[ok(saved?text("Cambiar foto","Change print"):text("Colgar foto","Hang print")),
          {action:"room",key:"R",label:stopped==="city"?text("Escritorio","Desk"):text("Azotea","Terrace")},street()]});
    } else if (stage==="seat") {
      ui.draw({stage,tag:text("Fila uno","Front row"),caption:"Beba · Donceles",
        text:visited ? text("Mamá preguntó si había otra para su bolsa de limones.",
          "Mom asked if there was a second seat for her bag of lemons.") :
          text("Para la primera persona que te consiguió chamba.","For the first person who got you work."),
        buttons:[ok(text("Volver al cuarto","Back to my room")),
          {action:"extra",key:"B",label:visited ? text("Volver por mamá","Pick Mom up again") : text("Ir por mamá","Pick up Mom")},street()]});
    } else if (stage==="wall") {
      ui.draw({stage,tag,caption:text("La pinza de Inés","Inés’s clip"),
        text:text("¿Cuál va en medio?","Which one goes in the middle?"),
        choices:gallery.rolls.map(print=>({action:"wall",value:print.id,label:labels[print.id],image:print.src,selected:selected===print.id})),
        buttons:[ok(text("Colgar aquí","Hang here")),
          ...proof?[{action:"extra" as const,key:"Z" as const,label:text("Para Luz","For Luz")}]:[],again()]});
    } else if (stage==="signature" && proof) {
      ui.draw({stage,tag:text("Para Luz","For Luz"),caption:proof.title(),buttons:[again()]});
    } else if (stage==="address") {
      ui.draw({stage,tag:text("Para Mamá","To Mom"),
        text:text("Ya tengo dirección. Foto Roma, en la calle Orizaba. Arriba del local.",
          "I’ve got an address now. Foto Roma on Orizaba. Upstairs over the shop."),
        status:temporaryResidency()?text("Guardado en esta sesión","Saved for this session"):"",
        buttons:[ok(text("Enviar","Send"))]});
    } else {
      ui.draw({stage,tag:text("Mamá","Mom"),
        text:text("Te la mando en el camión de esta noche. Te queda una foto en el rollo.",
          "I’ll put it on tonight’s bus. There’s one shot left on the roll."),
        buttons:[ok(text("Ver la ciudad","See the city")),street()]});
    }
  }
  function stop(at:Goal) {
    goal=undefined; stopped=at;
    const q=stops[at];
    p.x=q.x; p.z=q.z; heading=q.yaw; pitch=q.pitch;
    if (at==="prints") {
      stage="wall"; selected=saved??"cover";
      gallery.preview(selected);
    }
    draw();
  }
  function approach(at:Goal) {
    goal=at; stopped=undefined; age=9;
    part=0; tour=0;
    if (reducedMotion()) stop(at);
    else draw();
  }
  function follow(dt:number) {
    const at=goal!, q=stops[at];
    if (reducedMotion() || (tour+=dt)>6.2) { stop(at); return; }
    // Centre on the door before crossing. This route also keeps the lens
    // clear of the desk when the player starts beside the bed.
    const x=part===0?p.x:q.x, z=part<2?threshold:q.z;
    const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
    const near=Math.hypot(q.x-p.x,q.z-p.z);
    const to=near<1.65 || part===2 ? q.yaw : Math.atan2(dx,dz);
    const turn=Math.atan2(Math.sin(to-heading),Math.cos(to-heading));
    const k=1-Math.exp(-7.5*dt);
    heading+=clamp(turn*k,-dt*3.65,dt*3.65);
    pitch+=((near<1.65?q.pitch:-.11)-pitch)*k;
    if (d<.015) {
      if (part<2) part++;
      else if (Math.abs(turn)<.008) stop(at);
      return;
    }
    const f=Math.min(1,dt*Math.min(2.8,1.2+near)/d);
    moveInside(p,dx*f,dz*f);
  }
  function act(key:Action,value?:string) {
    if (key==="close") return end();
    if (stage==="home") {
      if (key==="go") approach("prints");
      else if (key==="room") approach(stopped==="city"?"desk":"city");
      else if (key==="blue" && received) openPackage();
      else if (key==="seat" && seat) { stage="seat"; draw(); }
      else if (key==="extra" && gift) fridge();
    } else if (stage==="wall") {
      if (key==="wall") {
        const item=gallery.rolls.find(r=>r.id===value);
        if (item) { selected=item.id; gallery.preview(selected); ui.selected(selected); }
      } else if (key==="extra" && proof) {
        stage="signature"; draw();
      } else if (key==="back") {
        gallery.preview(saved); stage="home"; draw();
      } else if (key==="go" && decorate(selected)) {
        const first=!saved;
        saved=selected;
        stage=letterStage();
        if (first) dim=0;
        draw();
        if (!first) ui.status(temporaryResidency()?text("Guardado en esta sesión","Saved for this session"):
          text("Foto colgada","Print hung"));
      }
    } else if (stage==="signature") {
      if (key==="back") { stage="wall"; draw(); }
    } else if (stage==="seat" && key==="extra") meetMom();
    else if (key==="go") {
      if (stage==="address") {
        letterStep("sent"); stage="mom"; sound.message(); draw();
      } else if (stage==="seat") { stage="home"; stop("desk"); }
      else { letterStep("seen"); received=replied(); stage="home"; approach("city"); }
    }
  }
  draw();
  host.clear();
  return {
    moving:()=>stage==="home",act,
    leave() { if (stage==="mom") letterStep("seen"); },
    update(dt:number) {
      if (locale!==g.lang) { proof?.translate(); draw(); }
      if (age<7 && (age+=dt)>=7 && stage==="home") ui.hint("");
      if (stage==="home") {
        const n=Math.hypot(input.x,input.y);
        if (n>.03 || Math.abs(input.lookX)+Math.abs(input.lookY)>.001) {
          if (goal || stopped) {
            goal=stopped=undefined; draw();
          }
          heading-=input.lookX;
          pitch=clamp(pitch-input.lookY,-1.14,.86);
          const s=Math.sin(heading),c=Math.cos(heading),d=dt*(input.run?3.39:2.02)/Math.max(1,n);
          moveInside(p,(input.y*s-input.x*c)*d,(input.y*c+input.x*s)*d);
        } else if (goal) follow(dt);
      }
      input.lookX=input.lookY=input.zoom=0;
      dim=Math.min(1,dim+dt/.84);
      const dip=dim<1&&!reducedMotion()?Math.sin(dim*pi)**2:0;
      gallery.update(dip); lamps.update(dip);
      if (stage==="signature" && proof) return proof.focus();
      if (stage==="seat") {
        camera.position.set(7.431,1.084,-1.373).applyMatrix4(root.matrixWorld);
        target.set(7.501,.883,-.875).applyMatrix4(root.matrixWorld);
        camera.lookAt(target);
        const fov=360/pi*Math.atan(Math.max(.322,.21/camera.aspect));
        if (camera.fov!==fov) { camera.fov=fov; camera.updateProjectionMatrix(); }
        camera.updateMatrixWorld();
        return;
      }
      const wall=stage!=="home" || stopped==="prints";
      const fov=wall?clamp(2*Math.atan(.715/camera.aspect)*180/pi,51,94):camera.aspect<1?76:64;
      if (fov!==camera.fov) { camera.fov=fov; camera.updateProjectionMatrix(); }
      camera.position.set(p.x,1.54,p.z).applyMatrix4(root.matrixWorld);
      target.set(p.x+Math.sin(heading),1.54+Math.tan(pitch),p.z+Math.cos(heading)).applyMatrix4(root.matrixWorld);
      camera.lookAt(target); camera.updateMatrixWorld();
    },
    dispose() {
      dead=true;
      proof?.dispose(); gift?.dispose(); seat?.dispose(); parcel?.dispose();
      host.clear(); gallery.dispose(); room.dispose(); lamps.dispose();
    },
  };
}
