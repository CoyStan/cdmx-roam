import type { Navigator } from "../../core/navigation";
import type { Desk, Scene } from "../azul/scene";
import { createRibbonCab } from "./ride";
import { checkpoint, tie, trip, type Knot, type Leg } from "./save";
import { streetSet, type Beat } from "./set";
import { Threading } from "./thread";
import { drawRibbon } from "./view";

export function prepareRibbon(ctx:Desk,id:Leg,nav:Navigator,open:()=>void,photograph:()=>void):()=>Scene {
  function changed() {
    ctx.end();
    open();
    ctx.host.notify(ctx.text("El viaje cambió en otra pestaña. Revisa la foto 03.",
      "This trip changed in another tab. Check photo 03."));
  }
  return ()=>{
    const prior=trip();
    if (prior.leg!==id) return {act(){},update:changed,dispose(){}};
    if(id==="mono-cab") {
      return createRibbonCab(ctx,nav,open,()=>{
        if (!checkpoint("mono-tie",prior)) return changed();
        ctx.begin("mono-tie",true);
      },prior.cab);
    }
    return curb(ctx,id==="mono",photograph,prior,changed);
  };
}

function curb(ctx:Desk,angel:boolean,photograph:()=>void,prior:ReturnType<typeof trip>,changed:()=>void):Scene {
  const {g,ui,sound}=ctx,canvas=g.renderer.domElement;
  const correct=Math.random()<.5?0:1;
  const set=streetSet(ctx,angel,correct);
  let beat:Beat=angel?"lola":"tere",choice:Knot=prior.mark??"mirror",fold=new Threading(choice);
  let wrong=false,selected=0,time=0,lang=g.lang,dead=false,paid=0;
  let pointer=-1,origin=0,turned=false;
  function draw() {
    lang=g.lang;
    drawRibbon(ctx,beat,selected,selected===correct,wrong,choice,fold,paid);
  }
  function cut(next:Beat) {
    beat=next;
    time=0;
    draw();
  }
  function pulled() {
    sound.prop("liston",.91+.09*fold.phase);
    draw();
  }
  function choose(index:number) {
    if (selected!==index || wrong) {selected=index;wrong=false;draw();}
  }
  const act:Scene["act"]=(action,value)=>{
    if(dead || g.paused) return;
    if (action==="go") {
      if (beat==="lola") cut("cabs");
      else if (beat==="cabs") {
        if (selected!==correct) {
          wrong=true;
          draw();
        } else {
          sound.prop("llave");
          if (!checkpoint("mono-cab",prior,correct)) return changed();
          ctx.begin("mono-cab",true);
        }
      } else if (beat==="tere") cut("choice");
      else if (beat==="choice") {
        fold=new Threading(choice);
        cut("tie");
      } else if (beat==="tie" && fold.ready) {
        const amount=tie(choice,prior);
        if (amount===undefined) return changed();
        paid=amount;
        cut("done");
        g.playCue?.("success");
      } else if (beat==="done") {
        ctx.end();
        photograph();
      }
    } else if (beat==="cabs" && (action==="left" || action==="right")) {
      choose(action==="left"?0:1);
    } else if (beat==="choice" && action==="wall" && (value==="mirror" || value==="print")) {
      choice=value;
      draw();
    } else if (beat==="tie" && !fold.ready) {
      if (action==="nudge") {fold.help();pulled();}
      else if ((action==="left" || action==="right" || action==="down") && fold.press(action)) pulled();
    }
  };
  function release() {
    const was=pointer;
    pointer=-1;
    if(was>=0 && canvas.hasPointerCapture(was)) canvas.releasePointerCapture(was);
  }
  function hand(e:PointerEvent) {
    if (g.paused || dead) {release();fold.cancel();return;}
    e.stopImmediatePropagation();
    if (e.type==="pointerdown") {
      if (pointer>=0 || !e.isPrimary || e.button!==0) return;
      pointer=e.pointerId;origin=e.clientX;turned=false;
      canvas.setPointerCapture(pointer);
      if (beat==="tie") fold.take(origin,e.clientY);
    } else if (e.pointerId===pointer) {
      if(e.type==="pointermove") {
        const span=Math.min(innerWidth,innerHeight);
        if(beat==="tie" && fold.pull(e.clientX,e.clientY,span)) pulled();
        if((beat==="cabs" || beat==="choice") && !turned && Math.abs(e.clientX-origin)>Math.min(52,span*.11)) {
          // Swipe the picture left to bring the taxi to its right into view.
          turned=true;
          if(beat==="cabs") choose(e.clientX<origin?1:0);
          else act("wall",e.clientX<origin?"print":"mirror");
        }
      } else {
        release();
        if (e.type!=="pointerup") fold.cancel();
        else if (beat==="tie" && fold.release()) pulled();
      }
    }
  }
  const events=["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"] as const;
  function update(dt:number) {
    if(dead || g.paused) return;
    if(lang!==g.lang) draw();
    time+=dt;
    set.update(dt,time,beat,selected,choice,fold.left,fold.right,fold.tight);
  }
  function dispose() {
    if(dead) return;
    dead=true;
    for(const event of events) canvas.removeEventListener(event,hand,true);
    release();
    delete ui.root.dataset.pull;
    set.dispose();
  }
  try {
    for(const event of events) canvas.addEventListener(event,hand,true);
    draw();update(0);
  } catch(error) {dispose();throw error;}
  return {act,update,dispose};
}
