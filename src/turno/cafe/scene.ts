import type { Desk, Scene } from "../azul/scene";
import { capture } from "../camera";
import { Brush } from "./brush";
import { hang, keepMug, onHook, type Hook } from "./save";
import { countertop, type Beat } from "./set";
import { brushState, cupView, offerShot } from "./view";

export function prepareCafe(ctx:Desk,open:()=>void):()=>Scene {
  return ()=>atVera(ctx,open);
}

function atVera(ctx:Desk,open:()=>void):Scene {
  const {g,ui,sound}=ctx,canvas=g.renderer.domElement;
  keepMug();
  let receipt=onHook();
  const brush=new Brush(receipt),set=countertop(ctx,brush.art);
  let beat:Beat="hello",hook:Hook=receipt?.hook??"window";
  let dead=false,t=0,angle=0,progress=0,locale=g.lang,poured=false,edited=false;
  let printed=false,photo:string|undefined;
  let pointer=-1,lastX=0,startY=0,tool:"brush"|"turn"|"jug"="turn";
  function draw() {
    locale=g.lang;
    cupView(ctx,beat,brush,hook,!!receipt && !edited,photo);
    if (beat==="paint") brushState(ctx,brush);
  }
  function release(cancel=false) {
    const id=pointer;
    pointer=-1;
    if (id===-1) return;
    if (tool==="brush") {
      if (cancel) {
        brush.cancel();set.repaint();
      } else brush.finish();
      if (!dead) brushState(ctx,brush);
    }
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function cut(next:Beat) {
    release();
    beat=next;
    t=0;
    if (next==="paint") {
      progress=0;printed=poured=false;photo=undefined;edited=true;
    }
    draw();
    set.update(0,next,0,hook,progress,angle,!!receipt);
  }
  function refill() {
    if (beat!=="pour") return;
    cut("filling");
  }
  function changed() {
    ctx.end();
    open();
    ctx.host.notify(ctx.text("Tu taza cambió en otra pestaña. Vuelve con Vera.",
      "Your mug changed in another tab. Visit Vera again."));
  }
  const act:Scene["act"]=(action,value)=>{
    if (dead || g.paused) return;
    if (beat==="paint") {
      if (action==="go") {
        if (!brush.ready) return;
        sound.prop("barro",1.12);
        cut("pour");
        return;
      }
      release();
      if (action==="left" || action==="right") {
        angle+=action==="left"?-.42:.42;
        return;
      }
      if (action==="design") {
        brush.stamp();
        angle=0;
        sound.prop("liston",1.22);
      } else if (action==="back") brush.undo();
      else if (action==="up") brush.paint();
      else return;
      set.repaint();draw();
      return;
    }
    if (action==="design" && (beat==="hello" || beat==="pour" || beat==="place") ||
        action==="extra" && beat==="done") {
      cut("paint");
    } else if (action==="wall" && beat==="place" && (value==="window" || value==="counter")) {
      hook=value;
      draw();
    } else if (action==="go") {
      if (beat==="hello") cut(receipt?"pour":"paint");
      else if (beat==="pour") refill();
      else if (beat==="sip") cut("place");
      else if (beat==="place") {
        const saved=hang(receipt,brush.art,hook);
        if (!saved) return changed();
        receipt=saved;
        sound.prop("barro",.89);
        cut("done");
      }
    }
  };
  function dab(x:number,y:number) {
    const uv=set.pick(x,y);
    if (!uv) {brush.finish();return;}
    const first=!brush.ready;
    if (brush.put(uv.x,uv.y)) {
      set.repaint();
      if (first || brush.full) brushState(ctx,brush);
    }
  }
  function hand(e:PointerEvent) {
    if (g.paused || dead) {release(true);return;}
    e.stopImmediatePropagation();
    if (e.type==="pointerdown") {
      if (pointer!==-1 || e.button!==0 || !e.isPrimary || beat!=="paint" && beat!=="pour") return;
      pointer=e.pointerId;lastX=e.clientX;startY=e.clientY;
      canvas.setPointerCapture(pointer);
      tool=beat==="pour"?"jug":set.pick(lastX,startY)?"brush":"turn";
      if (tool==="brush") dab(lastX,startY);
    } else if (e.pointerId===pointer) {
      if (e.type==="pointermove") {
        if (tool==="turn") angle+=(e.clientX-lastX)*5/Math.min(innerHeight,innerWidth);
        else if (tool==="brush") dab(e.clientX,e.clientY);
        else if (e.clientY-startY>16) refill();
        lastX=e.clientX;
      } else {
        const pour=tool==="jug" && e.type==="pointerup";
        release(e.type!=="pointerup");
        if (pour) refill();
      }
    }
  }
  const events=["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"] as const;
  function update(dt:number) {
    if (dead || g.paused) return;
    if (g.lang!==locale) draw();
    t+=dt;
    if (beat==="filling") {
      progress=Math.min(1,t/2.5);
      if (!poured && progress>=.175) {
        sound.prop("canela",.95);
        poured=true;
      }
      if (progress>=1) return cut("sip");
    }
    set.update(dt,beat,t,hook,progress,angle,!!receipt);
  }
  function afterRender() {
    if (beat!=="sip" || dead || printed || t<.45 || g.paused) return;
    printed=true;
    photo=capture(g,true);
    if (photo) offerShot(ctx,photo);
  }
  function cancel() {release(true);}
  function dispose() {
    if (dead) return;
    dead=true;
    for (const event of events) canvas.removeEventListener(event,hand,true);
    window.removeEventListener("blur",cancel);
    release();
    delete ui.root.dataset.marks;
    delete ui.root.dataset.stamp;
    ui.root.style.removeProperty("--paint");
    photo=undefined;
    set.dispose();
  }
  try {
    for (const event of events) canvas.addEventListener(event,hand,true);
    window.addEventListener("blur",cancel);
    draw();update(0);
  } catch (error) {dispose();throw error;}
  return {act,update,afterRender,dispose};
}
