import type { Navigator } from "../../core/navigation";
import type { Game, Place } from "../../core/types";
import { lanePose } from "../../drive/place";
import { sprint } from "../../v2/missions/rides";
import { holdShop } from "../cafe/street";
import { createGuidance } from "../guidance";
import type { PortfolioHost } from "../portfolio/bridge";
import { createRoadGuide } from "../portfolio/guide";
import { sellSweep, walletTemporary } from "../portfolio/wallet";
import { createShiftSound } from "../sound";
import { createSweepHud, type Frame, type Action } from "./hud";
import { createLens, type Lens } from "./lens";
import { mountPrint } from "./print";
import { PARK, START } from "./site";

const start: Place = {...START, id:"story-foto-barrido",es:"El barrido",en:"The panning shot",sub:"Álvaro Obregón"};
const goal = {...PARK,id:"story-foto-barrido-park",name:"La de Siempre"};

export function createSweep(g:Game,nav:Navigator,host:PortfolioHost,open:()=>void,end:(book?:boolean)=>void) {
  const route=nav.snapshot.destination, guide=g.bikeGuide, before=g.lock;
  const marks=createGuidance(g), road=createRoadGuide(g.graph), sound=createShiftSound(g,true);
  const view:Frame={stage:"ride",loading:true,near:false,slow:true,guided:true,distance:761,alert:"",stuck:false,
    beat:0,grade:"miss",mode:"free",locked:false,target:false,shooting:false,added:0,temporary:false};
  try { view.guided=localStorage.getItem("cdmx-turno-steering")!=="0"; } catch { /* temporary ride */ }
  const hud=createSweepHud(g,act), canvas=g.renderer.domElement;
  let disposed=false, dismounting=false, left=false, age=0, started=false;
  let stalled=0, alertTime=0, pointer=-1, oldX=0, waiting=0;
  let lens:Lens|undefined, shop:ReturnType<typeof holdShop>|undefined;
  const dist=(at: {x:number;z:number})=>Math.hypot(at.x-g.focus.x,at.z-g.focus.z);
  const lock: NonNullable<Game["lock"]> = (event, detail) => {
    if (before?.(event,detail)) return true;
    if (event==="teleport") {
      const dest=(detail as Place)?.id;
      return dest!=="city-limit" && (!view.loading || dest!==start.id);
    }
    if (event==="photo" && detail!==false) {g.photo=false;return true;}
    return event==="vehicle" || event==="action" && !dismounting;
  };
  const alert=(message:Frame["alert"],seconds=4)=>{
    view.alert=message;
    alertTime=seconds;
    if (message) sound.message();
  };
  const remove=()=>{
    if (pointer>=0 && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer=-1;
    lens?.release();
  };
  const drag=(e:PointerEvent)=>{
    if (!lens || g.paused || view.stage!=="live" || view.shooting) return;
    if (e.type==="pointerdown") {
      if (pointer>=0 || e.button!==0) return;
      pointer=e.pointerId;
      oldX=e.clientX;
      try { canvas.setPointerCapture(pointer); }
      catch { pointer=-1; return; }
    } else if (e.pointerId!==pointer) return;
    else if (e.type==="pointermove") {
      lens.drag((e.clientX-oldX)/Math.min(canvas.clientWidth,1.9*canvas.clientHeight));
      oldX=e.clientX;
    } else if (e.type==="pointerup") {
      // Consume the last part of a fast swipe in the next camera tick,
      // even if a whole gesture was delivered between two frames.
      if (oldX!==e.clientX) lens.drag((e.clientX-oldX)/Math.min(canvas.clientWidth,1.9*canvas.clientHeight));
      pointer=-1;
    } else remove();
    e.stopImmediatePropagation();
  };
  const gestures=["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"] as const;
  const release=(e:KeyboardEvent)=>{
    if (e.code==="ArrowLeft" || e.code==="KeyA") lens?.hold("left",false);
    if (e.code==="ArrowRight" || e.code==="KeyD") lens?.hold("right",false);
  };
  function fail() {
    end();
    host.notify(g.lang==="es"?"La moto no llegó. Reintenta en Primer turno.":"No scooter available. Try again in First shift.");
  }
  function startRide() {
    if (disposed || !view.loading) return;
    host.clear(); host.cancelGlide();
    if (!g.mountMoto?.(START)) return fail();
    nav.update(g.focus.x,g.focus.z,g.heading,0);
    nav.setDestination(goal);
    view.loading=false;
    alert("early",5);
    hud.render(view);
  }
  function begin() {
    g.lock=lock;
    window.addEventListener("keyup",release,true);
    window.addEventListener("blur",remove);
    for (const gesture of gestures) canvas.addEventListener(gesture,drag,true);
    host.clear();
    nav.clearRoute();
    hud.render(view);
    if (dist(START)<=50) startRide();
    else g.emit("teleport",start);
  }
  function reset() {
    if (view.loading || view.near || !view.stuck || Math.abs(g.speed)>5) return;
    // Stay on this carriageway. On the divided avenue a naïve nearest
    // lane on the opposite side can send the rider back to Orizaba.
    const spot=lanePose(g,g.focus.x,g.focus.z,32,PARK.heading,host.fleet?.kinds.moto?.discs);
    if (!spot || !g.mountMoto?.(spot)) return;
    stalled=0; view.stuck=false;
    host.clear();host.cancelGlide();
    nav.update(g.focus.x,g.focus.z,g.heading,0);
    nav.setDestination(goal);
  }
  function setCamera() {
    if (!view.slow || !view.near || view.loading || dist(PARK)>18 || Math.abs(g.speed)>1.45) return;
    // The final few metres are a cut from braking to the median, just
    // as the first portrait moves us from the scooter to Luz's mark.
    host.clear();
    if (g.mode==="drive") {
      if (!g.mountMoto?.(PARK)) return fail();
      dismounting=true;
      try {g.emit("action");} finally {dismounting=false;}
    }
    if (g.mode!=="walk") {alert("blocked");return;}
    g.releasePointer?.();
    host.cancelGlide();
    nav.clearRoute();marks.hide();
    g.bikeGuide=undefined;
    shop=holdShop(g,host.prepareProp);
    lens=createLens(g);
    prepare();
  }
  function prepare(note:Frame["alert"]="") {
    if (!lens) return;
    remove();lens.park();
    view.stage="ready";
    view.mode=lens.mode();
    view.shooting=view.locked=view.target=false;
    view.grade="miss";view.negative=undefined;
    view.beat=0;
    alert(note);
    lens.update(0);
  }
  function again() {
    if (!lens) return;
    if (!lens.start()) return prepare("empty");
    view.stage="live"; view.beat=0;
    view.negative=undefined;
    view.shooting=view.locked=view.target=false;
    alert("");
    sound.prop("vochito");
  }
  function print() {
    if (!view.negative || view.grade==="miss" || !lens) return;
    view.added=sellSweep(view.grade==="sharp");
    view.temporary=!mountPrint(view.negative);
    view.unpaid=walletTemporary();
    view.stage="posted";
    sound.prop("prensa");
    nav.clearRoute();
    showOnWall();
  }
  function showOnWall() {
    // Measured against the wooden surround in cafe/gallery-frame.ts.
    const camera=g.camera;
    camera.position.set(34.63332238,1.568,1109.35612308);
    camera.lookAt(34.04879572,1.513,1108.05627018);
    const fov=360/Math.PI*Math.atan(Math.max(.76,1.13/camera.aspect)/(2*1.426));
    if (camera.fov!==fov) {camera.fov=fov;camera.updateProjectionMatrix();}
  }
  function act(key:Action) {
    if (disposed || g.paused || view.shooting) return;
    const stage=view.stage;
    if (key==="leave") return end();
    if (key==="book" && stage==="posted") return end(true);
    if (key==="race" && stage==="posted") {
      end();
      nav.setDestination({...sprint.start,id:"story-"+sprint.id,name:"Luz · Zócalo"});
      return;
    }
    if (key==="assist" && !view.loading) {
      if (stage==="ride") {
        view.guided=!view.guided;
        if (!view.guided) g.bikeGuide=undefined;
      } else if (stage==="ready" || stage==="live") {
        lens?.toggle();
        view.mode=lens?.mode() ?? "free";
      }
    }
    if (stage==="ride" && key==="reset") reset();
    if (stage==="review" && key==="again") prepare();
    if (key==="go") {
      if (stage==="ride") setCamera();
      else if (stage==="ready") again();
      else if (stage==="live" && lens?.expose()) {
        remove();
        view.shooting=true;
        sound.click();
      }
      else if (stage==="review") {
        if (view.grade==="miss") prepare("retry");
        else print();
      }
    }
    if (!disposed) hud.render(view);
  }
  const stop={speed:0,steer:0,corner:false};
  function ride(dt:number) {
    if (view.loading) {
      if ((waiting+=dt)>18) fail();
      return;
    }
    const speed=Math.abs(g.speed);
    if (speed>.4) started=true;
    if (started) age+=dt;
    const d=dist(PARK);
    view.near=d<=18;
    view.slow=speed<=1.45;
    if (!left && d<155) {left=true;alert("late",5);}
    const gps=nav.snapshot;
    if (!view.near && gps.destination?.id!==goal.id) nav.setDestination(goal);
    view.distance=gps.status==="active" && gps.route ? Math.max(d,gps.route.distanceM-gps.progressM) : d;
    marks.update(gps.progressM,gps.nextTurn?.distanceM ?? Infinity,!!gps.route && !view.near,PARK,gps.route??undefined);
    const assisted=view.guided && road.update(gps,g.focus.x,g.focus.z,g.heading,g.speed,g.input.x,host.fleet?.cars);
    // Let the player keep a hand on the gas all the way to the mark.
    // Once GPS arrives it can drop the route before the bike stops.
    g.bikeGuide=assisted || (view.guided && view.near ? stop : undefined);
    if (g.bikeGuide) g.bikeGuide.speed=Math.min(g.bikeGuide.speed,Math.sqrt(8*Math.max(0,d-8)));
    stalled=age>.3 && speed<1.4 && !view.near ? stalled+dt : 0;
    view.stuck=stalled> (assisted && !assisted.speed ? 8 : 3.2);
  }
  function update(dt:number) {
    if (disposed || g.paused) return;
    sound.update(dt);
    if ((alertTime-=dt)<=0) view.alert="";
    if (view.stage==="ride") ride(dt);
    else if (lens) {
      if (view.stage==="posted") showOnWall();
      else {
        lens.update(dt);
        if (view.stage==="live") {
          view.beat=Math.floor(lens.time()*10);
          view.locked=lens.locked();
          view.target=lens.ready();
          if (!view.shooting && lens.done()) prepare("retry");
        }
      }
      shop?.update(dt);
    }
    if (!disposed) hud.render(view);
  }
  function afterRender() {
    if (!view.shooting || !lens || g.paused) return;
    const shot=lens.afterRender();
    if (!shot) return;
    view.shooting=false;
    if (shot.image) {
      view.grade=shot.grade;
      view.negative=shot.image;
      view.stage="review";
      lens.park();
    } else prepare("failed");
    hud.render(view);
  }
  function key(e:KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || g.paused) return;
    if (e.code==="Tab") { e.stopImmediatePropagation(); return; }
    if (e.code==="Space" && e.target instanceof HTMLButtonElement) return;
    const aim=view.stage!=="ride";
    if (!["KeyE","KeyB","KeyR","KeyZ","KeyG","KeyT","KeyP","KeyC","KeyL","KeyN","KeyQ"].includes(e.code) &&
        !(aim && ["KeyV","KeyA","KeyD","KeyW","KeyS","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code))) return;
    if (!aim && e.code==="KeyQ" && /^[wasd]$/i.test(e.key)) return;
    e.stopImmediatePropagation();e.preventDefault();
    if (e.repeat) return;
    if (e.code==="KeyQ") act("leave");
    if (e.code==="KeyE") act(view.stage==="posted"?"book":"go");
    if (e.code==="KeyR") act(view.stage==="review"?"again":"assist");
    if (e.code==="KeyZ") act(view.stage==="posted"?"race":"reset");
    if (e.code==="KeyB" && !view.shooting) {remove();open();}
    if (view.stage==="live") {
      if (e.code==="ArrowLeft" || e.code==="KeyA") lens?.hold("left",true);
      if (e.code==="ArrowRight" || e.code==="KeyD") lens?.hold("right",true);
    }
  }
  return {
    begin,update,afterRender,key,
    framing:()=>view.stage!=="ride",
    arrived(place:Place) {if (place?.id===start.id) startRide();},
    pause:remove,
    dispose() {
      if (disposed) return;
      disposed=true;
      if (g.lock===lock) g.lock=before;
      remove();
      for (const gesture of gestures) canvas.removeEventListener(gesture,drag,true);
      window.removeEventListener("keyup",release,true);
      window.removeEventListener("blur",remove);
      lens?.dispose();shop?.dispose();
      hud.dispose();marks.dispose();sound.dispose();
      host.clear();host.cancelGlide();
      g.bikeGuide=guide;
      if (route) nav.setDestination(route);else nav.clearRoute();
    },
  };
}
