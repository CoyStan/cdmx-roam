// Exercise the production HUD and input object. Inject TouchEvents separately
// from pointer events to reproduce iOS dropping the matching pointer release.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";

export async function checkTouch(browser, base) {
  assert(["127.0.0.1","localhost"].includes(new URL(base).hostname));
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:"es-MX"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"?qa=1&q=low&only=player,driving&at=-54,27,2.03",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__town?.ready,null,{timeout:125000});
  const cdp=await page.context().newCDPSession(page);
  const fingers=(type,...touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type:"touch"+type,touchPoints});
  for (const drive of [false,true]) {
    if (drive) {
      await page.evaluate(()=>__town.g.emit("vehicle","taxi_rosa"));
      await page.waitForFunction(()=>__town.g.mode==="drive");
    }
    for (const [width,height] of [[390,844],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(400);
      const failed=await page.evaluate(async drive=>{
        const {g}=__town,i=g.input,canvas=g.renderer.domElement;
        const failures=[];
        const check=(ok,label)=>{if(!ok)failures.push(label)};
        const event=(el,type,pointerId,x=30,y=90)=>el.dispatchEvent(new PointerEvent("pointer"+type,
          {bubbles:true,pointerId,pointerType:"touch",clientX:x,clientY:y,cancelable:true}));
        const touch=(target,identifier,x=30)=>new Touch({target,identifier,clientX:x,clientY:90});
        const contacts=(type,...touches)=>window.dispatchEvent(new TouchEvent("touch"+type,
          {touches,changedTouches:type==="start"?touches.slice(-1):[],bubbles:true}));
        const reset=()=>window.dispatchEvent(new Event("blur"));
        const stick=()=>{event(canvas,"down",31);contacts("start",touch(canvas,91));event(canvas,"move",31,96)};
        let horn=false;
        g.on("horn",on=>horn=on);
        const inputs=drive?{gas:()=>i.gas,brake:()=>i.brake,drift:()=>i.handbrake,horn:()=>horn}:{run:()=>i.run,jump:()=>i.jump};
        for(const [key,read] of Object.entries(inputs)){
          const b=document.querySelector(key==="horn"?".hud .horn":".pad."+key);
          const lit=()=>b.classList.contains(key==="run"?"on":"down");
          const start=(id=32)=>{
            event(b,"down",id);
            contacts("start",touch(canvas,91),touch(b.lastElementChild||b,92));
          };
          for (const end of ["end","cancel","start","empty"]){
            reset();stick();start();
            check(read()&&lit(),key+" press");
            contacts(end==="empty"?"end":end,...(end==="empty"?[]:[touch(canvas,91)]));
            check(!read()&&!lit(),key+" missing up "+end);
            check(end==="empty"?i.x===0:i.x>.8,key+" independent stick "+end);
          }
          reset();stick();start();start(33);
          event(b,"up",32);
          check(read()&&lit(),key+" stale release");
          event(b,"up",33);
          check(!read()&&!lit(),key+" takeover");
          reset();stick();start();event(b,"up",32);
          check(!read()&&!lit(),key+" short tap");
          reset();stick();b.click();start(0);
          await new Promise(done=>setTimeout(done,220));
          check(read()&&lit(),key+" pointer zero while click expires");
          reset();
          for(const type of ["visibilitychange","orientationchange","blur","pagehide","pause","sheet","mode"]){
            stick();start();
            if(type==="visibilitychange") document.dispatchEvent(new Event(type));
            else if(type==="pagehide")window.dispatchEvent(new PageTransitionEvent(type,{persisted:true}));
            else if(["pause","sheet","mode"].includes(type))g.emit(type,type==="sheet"?"garage":undefined);
            else window.dispatchEvent(new Event(type));
            check(!read()&&!lit()&&!i.x,key+" "+type);
            reset();
          }
        }
        const right=innerWidth-35;
        stick();event(canvas,"down",42,right);contacts("start",touch(canvas,91),touch(canvas,109,right));
        contacts("end",touch(canvas,109,right));
        event(canvas,"move",31,70);
        check(i.x===0,"stale joystick with camera");
        event(canvas,"move",42,right-20);check(i.lookX!==0,"camera survived");
        reset();stick();event(canvas,"down",42,right);contacts("start",touch(canvas,91),touch(canvas,109,right));
        contacts("end",touch(canvas,91));event(canvas,"move",42,right-20);
        check(!i.lookX&&i.x>.8,"stale camera with joystick");
        reset();
        stick();event(canvas,"down",58);contacts("start",touch(canvas,308));
        event(canvas,"up",31);event(canvas,"move",58,96);
        check(i.x>.8,"joystick takeover without prior touchend");reset();
        event(canvas,"down",42,right);contacts("start",touch(canvas,109,right));
        event(canvas,"down",43,right);contacts("start",touch(canvas,110,right));
        event(canvas,"up",42);event(canvas,"move",43,right-20);
        check(i.lookX!==0,"camera takeover without prior touchend");reset();
        const tap=document.createElement("button");
        document.querySelector(".hud").append(tap);let clicks=0;tap.onclick=()=>clicks++;
        event(tap,"down",48);contacts("start",touch(tap,134));contacts("end");event(tap,"up",48);
        check(!clicks,"stale HUD tap");tap.remove();reset();
        return failures;
      },drive);
      errors.push(...failed.map(e=>[width,height,e]));
      console.log(width,height,drive?"drive":"walk",JSON.stringify(failed));
      if(!drive)continue;
      const box=await page.locator(".pad.gas").boundingBox();
      const pedal={x:box.x+box.width/2,y:box.y+box.height/2,id:2};
      const origin={x:48,y:height*.64,id:1},steer={...origin,x:105};
      await fingers("Start",origin);await fingers("Move",steer);await fingers("Start",steer,pedal);
      await fingers("Move",steer,{...pedal,x:width*.6,y:height*.48});
      await page.waitForTimeout(10100);
      const state=await page.evaluate(()=>[__town.g.input.x,__town.g.input.gas,document.querySelector(".gas").classList.contains("down")]);
      if(!(state[0]>.7&&state[1]===1&&state[2]))errors.push([width,"10 s hold after drag",state]);
      await fingers("End");
      if(!await page.evaluate(()=>!__town.g.input.x&&!__town.g.input.gas))errors.push([width,"release"]);
    }
  }
  await page.close();
  console.log("failed",errors.length);
  assert.deepEqual(errors,[]);
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const browser=await chromium.launch();
  try{await checkTouch(browser,process.argv[2])}finally{await browser.close()}
}
