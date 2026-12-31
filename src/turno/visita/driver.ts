import type { Navigator } from "../../core/navigation";
import { drive } from "../../drive/driving";
import { lanePose, type Pose } from "../../drive/place";
import type { Desk, Scene } from "../azul/scene";
import { createGuidance } from "../guidance";
import { line, type Line } from "../portfolio/copy";
import { cabHud, type CabAction, type Ride } from "./cab-hud";

type Beat={message:Line;seconds?:number};
type Trip={
  id:string; pickup:Pose; goal:Pose; place:Line; speaker:Line;
  ready:Line; arrived:Line; restart:Line;
  story:{
    opening:Line;
    tick(dt:number,remaining:number|undefined,queuedFor:number,busy:boolean):Beat|undefined;
  };
  reserve?():{update(dt:number):void;release():void};
  photo?:{
    last?:string;
    take(note?:Line):{image?:string;reply?:Beat};
    dispose():void;
  };
};

/** One driver owns the taxi, navigation, recovery, input and approach.
 * Each passenger provides their story and any extras for this trip. */
export function driveTaxi(ctx:Desk,nav:Navigator,open:()=>void,arrive:()=>void,trip:Trip):Scene {
  const {g,host,text}=ctx, {goal,story,photo}=trip;
  const destination="story-foto-taxi-"+trip.id;
  const previous=g.missionDrive, fleet=host.fleet;
  const v:Ride={near:false,slow:true,started:false,stuck:false,gap:Infinity,line:"",shown:false};
  const portraitSpace=g.portraitSpace;
  g.portraitSpace=undefined;
  if (!g.mountTaxi?.(trip.pickup)) {
    g.portraitSpace=portraitSpace;
    throw new Error("Taxi rosa unavailable");
  }
  host.clear();
  g.missionDrive={kind:"taxi"};
  const paint=createGuidance(g);
  const screen=cabHud(ctx,trip,nav,act,!!photo);
  const start=trip.reserve?.();
  let note:Line|undefined,wait=0,hold=0,show=0,cooldown=0,shutter=0;
  let dead=false,finished=false,pending=false,queuedFor=0;
  function message(line:Line,seconds=7) {
    note=line;
    hold=seconds;
  }
  function route() {
    nav.setDestination({...goal,id:destination,name:trip.place[g.lang]});
  }
  function reset() {
    nav.update(g.focus.x,g.focus.z,g.heading,0);
    route();
  }
  reset();
  if (photo?.last) { screen.preview(photo.last); show=4.5; }
  const distance=()=>Math.hypot(goal.x-g.focus.x,goal.z-g.focus.z);
  function finish() {
    if (dead || finished || g.paused) return;
    finished=true;
    g.missionDrive=undefined;
    arrive();
  }
  function recover() {
    if (cooldown>0 || Math.abs(g.speed)>4.2 || v.near) return;
    const {route:plan,segment}=nav.snapshot;
    const a=plan?.points[segment], b=plan?.points[segment+1];
    const heading=a && b ? Math.atan2(b.x-a.x,b.z-a.z) : g.heading;
    const safe=lanePose(g,g.focus.x,g.focus.z,39,heading,fleet?.kinds.taxi_rosa?.discs);
    if (safe && g.mountTaxi?.(safe)) {
      host.clear(); queuedFor=wait=0; cooldown=2;
      v.stuck=false; reset();
    } else message(line("Vamos despacito. Atrás hay espacio.","Easy. There’s room to back up."),4);
  }
  function act(key:CabAction) {
    if (dead || finished || g.paused) return;
    if (key==="book") return open();
    if (key==="recover") recover();
    if (key!=="go") return;
    if (v.near) {
      if (v.started && distance()<=16 && Math.abs(g.speed)<1.42) finish();
    } else if (photo && shutter<=0 && !pending) pending=true;
  }
  function update(dt:number) {
    if (dead || finished || g.paused) return;
    const speed=Math.abs(g.speed);
    start?.update(dt);
    v.gap=distance();
    v.near=v.gap<=(v.near?16:12);
    v.slow=speed<1.4;
    // A tap can end between frames. Backing out starts the trip too,
    // but a bump from traffic should leave the passenger waiting.
    if (!v.started && speed>.05 &&
        (drive.reversing || drive.peakThrottle>.05 || g.input.gas>.05 || g.input.y>.05)) {
      v.started=true;
      message(story.opening);
    }
    const gps=nav.snapshot;
    if (!v.near && gps.destination?.id!==destination) route();
    // Aim only at the destination until the new street grid is available.
    paint.update(gps.progressM,gps.nextTurn?.distanceM??Infinity,!!gps.route && !v.near,goal,gps.route??undefined);
    if (shutter>0) shutter-=dt;
    if (cooldown>0) cooldown-=dt;
    if (show>0) show-=dt;
    if (hold>0 && !v.stuck) hold-=dt;
    v.shown=show>0;
    // An intentional stop leaves room for the passenger to talk. Offer
    // recovery only when the driver is pressing the gas but going nowhere.
    const stopped=speed<1.2 && v.started && !v.near;
    const pulling=g.input.gas>.05 || g.input.y>.05;
    queuedFor=stopped && !pulling ? queuedFor+dt : 0;
    wait=stopped && pulling ? wait+dt : 0;
    v.stuck=cooldown<=0 && wait>=3;
    if (hold<=0) note=undefined;
    const beat=v.started && story.tick(dt,gps.route?gps.remainingM:undefined,queuedFor,!!note||pending||v.near||v.stuck);
    if (beat) message(beat.message,beat.seconds??8);
    v.line=v.near ? v.slow ? trip.arrived[g.lang] :
      text("Aquí está bien. Frena junto a la marca.","Right here. Brake by the marker.") :
      v.stuck ? trip.restart[g.lang] : !v.started ? trip.ready[g.lang] :
        note?.[g.lang]??"";
    screen.render(v);
  }
  return {
    driving:()=>true,skipRide:finish,update,
    act() {},
    hotkey(key) {
      if (key==="KeyE") act("go");
      else if (key==="KeyB") act("book");
      else if (key==="KeyZ") act("recover");
      else return false;
      return true;
    },
    afterRender() {
      if (!photo || !pending || dead || finished || g.paused) return;
      pending=false; shutter=.75;
      paint.hide();
      const {image,reply}=photo.take(note);
      if (image) { screen.preview(image); show=6; }
      if (reply) message(reply.message,reply.seconds);
    },
    dispose() {
      if (dead) return;
      dead=true;
      screen.dispose(); paint.dispose(); photo?.dispose(); start?.release();
      g.missionDrive=previous; nav.clearRoute();
      host.clear();
    },
  };
}
