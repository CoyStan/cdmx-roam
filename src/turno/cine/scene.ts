import { reducedMotion } from "../../core/camera/boom";
import type { Desk, Scene } from "../azul/scene";
import { savedCrate } from "../aguas/save";
import { visit } from "../visita/save";
import { credit } from "../pie/save";
import { prepareAudience } from "./audience";
import { playbill, type Bill } from "./bill";
import { projectionBooth } from "./camera";
import { Focus } from "./focus";
import { motor } from "./info";
import { hangPoster } from "./poster";
import { printProgramme } from "./print";
import { projector } from "./projector";
import { Ride } from "./ride";
import { hang, unsaved } from "./save";
import { createStage } from "./stage";
import { aisle, booth, clearRun, space, walkToBooth } from "./street";
import { cinemaControls, type Beat } from "./view";

const length=18;
export async function prepareScreening(ctx:Desk):Promise<()=>Scene> {
  const {g}=ctx, v=visit();
  if (!v.trips.tere.pose) throw Error("Missing photograph");
  const cast=await prepareAudience(g),crate=savedCrate();
  const print:Bill={
    lang:g.lang,cut:"wink",gift:v.trips.tere.gift===1,clean:false,
    editor:credit()?.name,
    style:crate==="blue"?"pencil":crate==="gold"?"colour":"paper",
  };
  return ()=>{
    const cleanup:(()=>void)[]=[];
    try {return screening(ctx,cast,print,cleanup);}
    catch(error) {for(const drop of cleanup.reverse()) drop();throw error;}
  };
}

function screening(ctx:Desk,cast:Awaited<ReturnType<typeof prepareAudience>>,bill:Bill,cleanup:(()=>void)[]):Scene {
  const {g,host,ui,sound,text:t}=ctx;
  const original={firstPerson:g.firstPerson,markRun:g.markRun,selfPortrait:g.selfPortrait,
    portraitSpace:g.portraitSpace,audienceSpace:g.audienceSpace,missionDrive:g.missionDrive};
  const show=projector(g,bill.style);
  cleanup.push(()=>Object.assign(g,original),show.dispose);
  const view=projectionBooth(g),focus=new Focus(bill.style);
  const controls=cinemaControls(ctx,show.stock,focus,bill);
  cleanup.push(controls.dispose);
  // Prepare all fallible geometry before moving the player or taking the
  // lane. The asynchronous imports return a factory, never attached actors.
  const stage=createStage(g,show.film);
  cleanup.push(stage.dispose);
  const people=cast(),actor=g.selfPortrait!;
  g.selfPortrait=original.selfPortrait;g.firstPerson=original.firstPerson;
  cleanup.push(people.dispose);
  let ride=new Ride(),release:ReturnType<typeof clearRun>;
  let beat:Beat="ride",time=0,open=0,dead=false,calm=reducedMotion();
  let walk:ReturnType<typeof walkToBooth>|undefined;
  let removePoster:(()=>void)|undefined;
  cleanup.push(()=>{release?.();removePoster?.();});
  function start() {
    if (!g.mountMoto?.(motor)) throw Error("Missing scooter");
    g.portraitSpace=undefined;
    g.audienceSpace=space;
    g.missionDrive={kind:"cinema"};
    host.clear();host.cancelGlide();
    release?.();release=clearRun(host.fleet);
    show.expose(0);
    cut("ride");
  }
  function installPoster() {
    removePoster?.();removePoster=undefined;
    const print=playbill(bill);
    const detach=hangPoster(g,print);
    removePoster=()=>{detach();print.width=print.height=0;};
  }
  function cut(next:Beat) {
    beat=next;time=0;
    if (next==="focus") {open=1;sound.click();}
    else if (next==="watch") {open=1;show.expose(0);}
    else if (next==="crowd") {
      show.credits(bill);show.motor(0,0);
      sound.prop("aplausos",.94);
    } else if (next==="tickets") sound.click();
    controls.draw(beat,ride,unsaved());
  }
  function join() {
    if (beat!=="walk") return;
    host.clear();host.cancelGlide();g.firstPerson=false;
    g.portraitSpace=space;
    walk=walkToBooth(g);
    cut("aisle");
  }
  function meet() {
    g.markRun=undefined;g.selfPortrait=actor;
    g.emit("mode",booth);host.cancelGlide();
    cut("meet");
  }
  function getOff() {
    if (Math.abs(g.speed)>1.4) return;
    ctx.stepOff?.();
    if (g.mode!=="walk") {
      ui.line(t("Acércate un poco a la banqueta.","Pull in a little closer to the curb."));
      return;
    }
    g.missionDrive=undefined;g.firstPerson=false;
    host.cancelGlide();host.clear();
    cut("walk");
  }
  function confirm() {
    if (beat==="ride" && ride.cue==="park") getOff();
    else if (beat==="walk") join();
    else if (beat==="meet") cut("focus");
    else if (beat==="focus" && focus.ready) cut("watch");
    else if (beat==="watch") cut("crowd");
    else if (beat==="crowd" && time>=2.4) cut("tickets");
    else if (beat==="tickets") {
      bill.clean=ride.clean;
      installPoster();
      hang(bill);
      sound.prop("prensa",1.1);
      cut("poster");
    } else if (beat==="poster") {
      const b=ui.root.querySelector<HTMLButtonElement>("button[data-mo=go]");
      if (b) printProgramme(b,bill);
      else ui.root.querySelector<HTMLAnchorElement>("a[data-monday=save]")?.click();
    }
  }
  const act:Scene["act"]=(key,value)=>{
    if (dead || g.paused) return;
    if (key==="go") return confirm();
    if (key==="back") {
      if (beat==="ride" && ride.cue==="lost") {
        ride=new Ride();start();
      } else if (beat==="crowd" || beat==="tickets" || beat==="poster") {
        removePoster?.();removePoster=undefined;
        cut("watch");
      }
    } else if (beat==="focus") {
      if (key==="nudge") focus.assist();
      if (key==="left" || key==="right") focus.nudge(key==="left"?-1:1);
      controls.updateFocus();
    } else if (beat==="tickets" && key==="wall" && (value==="ticket" || value==="wink" || value==="camera")) {
      bill.cut=value;ui.selected(value);sound.click();
    }
  };
  function update(dt:number) {
    if (g.paused || dead) return;
    time+=dt;calm=reducedMotion();
    const translated=bill.lang!==g.lang;
    if (translated) {
      bill.lang=g.lang;
      if (beat==="poster") installPoster();
      controls.draw(beat,ride,unsaved());
    }
    if (beat==="ride") {
      const {input,focus:p}=g;
      if (g.mode!=="drive" || g.vehicle!=="moto") {
        ctx.end();return;
      }
      ride.step(dt,p.x,p.z,g.heading,g.speed,Math.max(input.y,input.gas)>.14,
        Math.max(-input.y,input.brake)>.14 || input.handbrake);
      show.expose(ride.phase);
      controls.rideView(ride);
      // A gentle stop creates a moment to read the invitation before
      // getting off. No automatic cut on physically pressing the brake.
      if (ride.cue==="park") bill.clean=ride.clean;
    } else if (beat==="walk") {
      const distance=Math.hypot(g.focus.x-aisle.x,g.focus.z-aisle.z);
      ui.follow(aisle.x,1.69,aisle.z,Math.ceil(distance)+" m");
      if (time>.45 && distance<2) join();
    } else if (beat==="aisle") {
      if (calm || !walk || walk(time)) meet();
      else view.walk(g.markRun!.x,g.markRun!.z);
    } else if (beat==="meet") {
      open=Math.min(1,open+dt*1.45);
      if (calm) open=1;
      view.meet();
    } else if (beat==="focus") {
      focus.tick(dt);controls.updateFocus();
      stage.focus(focus.value);
      show.expose(.73,focus.error);
      view.focus();
    } else if (beat==="watch") {
      if (time<=length+.34) show.expose(Math.min(1,time/length));
      else show.credits(bill);
      view.watch(time,calm);
      if (time>=length+3.2) cut("crowd");
    } else if (beat==="crowd") {
      view.meet();
      if (time>=2.4 && (time-dt<2.4 || translated)) ui.primary(t("Ir a la taquilla","Go to the box office"));
    } else if (beat==="tickets") view.tickets();
    else view.poster();
    if (beat==="ride" || beat==="walk" || beat==="aisle") {
      const gap=Math.hypot(g.focus.x-aisle.x,g.focus.z-aisle.z);
      open=calm?Number(gap<30):Math.max(open,Math.min(1,Math.max(0,(42-gap)/20)));
    }
    const speed=beat==="watch"?1:beat==="focus"?.61:0;
    show.motor(dt,speed);
    stage.update(dt,open,speed,calm);
    const reaction=beat==="tickets" || beat==="poster"?"tickets":
      beat==="crowd" || beat==="watch" || beat==="focus"?beat:"meet";
    people.update(dt,reaction,time,calm);
  }
  start();
  return {
    act,update,
    driving:()=>beat==="ride" || beat==="walk",
    dispose() {
      if (dead) return;
      dead=true;
      const here=beat!=="ride" && beat!=="walk" && beat!=="aisle";
      for(const drop of cleanup.reverse()) drop();
      if (here && g.mode==="walk") g.emit("mode",booth);
    },
  };
}
