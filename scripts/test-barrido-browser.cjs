// Borrow one Chromium instance. Every case earns the original portrait
// through the real resumed delivery. -drive rides all of Álvaro Obregón.
// The shorter cases remount at PARK, but still park and expose by hand.
// -replay reloads and reshoots via Pause. Pair it with -pass for the $30 upgrade.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const START={x:794.2179,z:959.5403},PARK={x:49.8565,z:1118.1639,heading:-1.3578};
const LENS={x:43.5957,z:1127.0588};
const gap=([x,,z],to=PARK)=>Math.hypot(x-to.x,z-to.z);
const live=".br-run[data-stage=live]";

function checkpoint(seed) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if(sessionStorage.getItem("resumed-barrido"))return;
  sessionStorage.setItem("resumed-barrido","yes");
  localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:0,paid:0,bestTip:0,
    interrupted:{leg:3,metres:866,elapsed:57,bumps:0,parked:true}}));
}

function receipts() {
  const value=key=>localStorage.getItem("cdmx-"+key);
  return {shift:value("turno-v1"),portrait:value("turno-foto-v1"),stories:value("stories-v1"),
    book:value("fotoroma-v1"),steering:value("turno-steering"),print:value("barrido-print-v1"),
    base:value("fotoroma-wallet-v1-barrido"),sharp:value("fotoroma-wallet-v1-barrido-best")};
}

// Read back the actual mounted JPEG at a small sampling resolution. A
// present but black WebGL canvas must not count as a delivered print.
async function negative() {
  const img=new Image();
  img.src=localStorage.getItem("cdmx-barrido-print-v1");
  await img.decode();
  const c=document.createElement("canvas").getContext("2d");
  c.drawImage(img,0,0,64,48);
  const pixels=c.getImageData(0,0,64,48).data;
  let lo=255,hi=0,orange=0;
  for(let i=0;i<pixels.length;i+=4){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
    lo=Math.min(lo,r,g,b);hi=Math.max(hi,r,g,b);
    if(r>85&&r>g*1.22&&g>b*1.13)orange++;
  }
  return {w:img.naturalWidth,h:img.naturalHeight,range:hi-lo,orange};
}

function inspect(tag) {
  const {g,nav,info}=window.__town,ui=document.querySelector("#ui");
  const run=ui.querySelector(".br-run"),sheet=ui.querySelector(".br-options"),cam=g.camera;
  const aim=cam.getWorldDirection(g.focus.clone()),bad=[],targets=[];
  const selectors=".br-options button,.br-run [data-br],.br-run a,.pt [data-action=barrido],.portfolio [data-task=barrido]";
  for(const el of ui.querySelectorAll(selectors)) {
    const r=el.getBoundingClientRect(),panel=el.closest(".portfolio")?.getBoundingClientRect();
    if(!r.width||!r.height||getComputedStyle(el).visibility==="hidden"||g.paused&&!panel&&!sheet?.contains(el))continue;
    const id=el.dataset.br||el.dataset.action||el.dataset.task||el.className;
    const x=r.left+r.width/2,y=r.top+r.height/2;
    const under=document.elementFromPoint(x,y);
    const hit=!el.disabled&&(!panel||y>=Math.max(0,panel.top)&&y<=Math.min(innerHeight,panel.bottom));
    targets.push({id,rect:[r.x,r.y,r.width,r.height].map(Math.round)});
    if(r.width<43.9||r.height<43.9||r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+2||
      !panel&&(r.top<-.5||r.bottom>innerHeight+.5)||hit&&!el.contains(under))
      bad.push({id,rect:r.toJSON(),label:el.innerText,under:under?.className});
  }
  const data=run?.dataset,frame=g.scene.getObjectByName("La de Siempre · Para Vera");
  return {tag,at:performance.now(),skin:ui.className,stage:data?.stage,lens:data?.lens,beat:Number(data?.beat),
    grade:data?.grade,guide:data?.guide,text:run?.innerText,note:sheet?.innerText,mode:g.mode,vehicle:g.vehicle,
    position:g.focus.toArray(),speed:g.speed,heading:g.heading,lang:g.lang,time:g.time,paused:g.paused,
    camera:cam.position.toArray(),yaw:Math.atan2(aim.x,aim.z),fov:cam.fov,portrait:g.portraitSpace,
    guideSpeed:g.bikeGuide?.speed,route:nav?.snapshot.route?.distanceM,destination:nav?.snapshot.destination?.id,
    contact:ui.querySelector(".badge.pt-routing .pt-contact span")?.textContent,
    frame:frame&&[frame.material.map.image.width,frame.material.map.image.height],
    mount:frame?.getWorldPosition(g.focus.clone()).project(cam).toArray(),
    fps:info.fps,calls:info.calls,triangles:info.triangles,heap:performance.memory?.usedJSHeapSize,
    ...g.renderer.info.memory,targets,bad};
}

async function run(browser,url,name,out,seed) {
  const [device,...flags]=name.split("-"),has=f=>flags.includes(f),touch=device==="phone";
  const manual=has("manual"),fixed=has("still")||has("fixed");
  assert(["desk","desktop","phone"].includes(device)&&flags.every(f=>[
    "small","land","high","low","still","fixed","night","drive","skip","manual","assist","track",
    "pause","cancel","race","roam","book","again","miss","pass","fast","timeout","reset","pony","replay",
  ].includes(f))&&[["small","land"],["high","low"],["drive","skip"],["race","roam","book","cancel"],
    ["cancel","replay"],["manual","assist","track","still","fixed"]].every(group=>group.filter(has).length<=1),
  "Unknown or conflicting case "+name);
  const [width,height]=has("land")?[568,320]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height},where=new URL(url);
  // qa, at, only and cam bypass the title and real handoff.
  for(const flag of ["qa","at","only","cam","turno"])where.searchParams.delete(flag);
  if(!where.searchParams.has("q")||has("low")||has("high"))
    where.searchParams.set("q",has("high")?"high":has("low")||touch?"low":"medium");
  if(has("night"))where.searchParams.set("time","noche");
  if(has("pony"))where.searchParams.set("who","estudiante");
  const ctx=await browser.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",hasTouch:touch,
    isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:fixed?"reduce":"no-preference"});
  const p=await ctx.newPage(),cdp=touch&&await ctx.newCDPSession(p);
  const errors=[],issues=[],measures=[],travel=[],takes=[],sales=[];
  const wait=t=>p.waitForTimeout(t);
  let lock,baseline,pedal,earned,photo,drive,replay=false;
  p.setDefaultTimeout(20000);
  p.on("pageerror",e=>errors.push(e.stack||e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,500));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const tap=sel=>touch?p.locator(sel).tap():p.locator(sel).click();
  const br=(id="go")=>".br-run [data-br="+id+"]";
  const finger=(type,point)=>cdp.send("Input.dispatchTouchEvent",{type,
    touchPoints:point?[{...point,id:1,force:.55,radiusX:3,radiusY:3}]:[]});

  async function shot(tag) {
    if(replay)tag="replay-"+tag;
    const frame=await p.evaluate(inspect,tag);
    measures.push(frame);
    if(frame.bad.length)issues.push([tag,frame.bad]);
    if(out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:86,scale:"css"});
    return frame;
  }
  async function stage(id,tag=id,delay=290) {
    await p.locator(".br-run[data-stage="+id+"]").waitFor({timeout:36000});
    if(delay)await wait(delay);
    const frame=await shot(tag);
    assert.equal(frame.stage,id);
    assert(!frame.paused&&frame.calls>0&&frame.triangles>0,"No active world behind "+tag);
    return frame;
  }
  async function press(id="go") {
    const sel=br(id)+":enabled";
    await p.locator(sel).waitFor();
    if(touch)return tap(sel);
    const key=await p.locator(sel).getAttribute("aria-keyshortcuts")||
      ({go:"E",assist:"R",again:"R",back:"Q",leave:"Q",race:"Z",book:"E"})[id];
    if(key)await p.keyboard.press(key.toLowerCase());else await tap(sel);
  }
  async function point(sel) {
    return p.locator(sel).evaluate(el=>{
      const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(!el.contains(document.elementFromPoint(x,y)))throw Error("Blocked "+el.className);
      return {x,y};
    });
  }
  async function hold(key) {
    if(pedal===key)return;
    if(pedal) {
      if(touch)await finger("touchEnd");
      else await p.keyboard.up(pedal);
    }
    pedal=key;
    if(!key)return;
    if(touch)await finger("touchStart",await point(key==="w"?".pad.gas":".pad.brake"));
    else await p.keyboard.down(key);
  }
  async function enterCity() {
    const options={waitUntil:"domcontentloaded",timeout:40000};
    if(replay) {
      await lock.dispose();
      await p.reload(options);
    } else {
      await p.addInitScript(checkpoint,seed);
      await p.goto(where.href,options);
    }
    await p.waitForFunction(()=>window.__town?.ready,null,{timeout:100000});
    lock=await p.evaluateHandle(()=>window.__town.g.lock);
    await p.locator(".title .start").waitFor();
    await wait(450);
    if(touch)await tap(".title .start");else await p.keyboard.press("Enter");
  }
  async function handoff() {
    const action=async id=>{
      const sel=".pt [data-action="+id+"]";
      await p.locator(sel).waitFor();
      if(touch)await tap(sel);else await p.keyboard.press("e");
    };
    await enterCity();
    await p.locator(".pt[data-stage]").waitFor({timeout:30000});
    await wait(540);
    try {
      await hold("w");
      await p.locator(".pt[data-hint=brake],.pt[data-hint=deliver]").waitFor({timeout:29000});
      await hold("s");
      await p.locator(".pt[data-hint=deliver]").waitFor({timeout:10000});
    } finally {await hold();}
    await action("deliver");
    await p.locator(".pt[data-stage=paid]").waitFor();
    await action("frame");await wait(520);await action("snap");
    await p.locator(".pt[data-stage=lead] [data-action=barrido]").waitFor();
    await wait(670);
    const lead=await shot("lead");
    assert.equal(lead.lang,touch?"es":"en");
    baseline=await p.evaluate(receipts);
    const shift=JSON.parse(baseline.shift);
    assert(shift.runs===1&&shift.paid>=85&&!shift.interrupted);
    assert.match(baseline.portrait,/^data:image\/jpeg;base64,\/9j\//);
    assert(!baseline.print&&!baseline.base&&!baseline.sharp);
    await action("barrido");
  }
  async function reshoot() {
    await press("leave");
    await street("before-reload");
    replay=true;
    await enterCity();
    await p.waitForFunction(()=>window.__town.g.mode!=="title");
    await street("after-reload");
    await tap(".bar .pauseb");
    const log=p.locator(".pause .pt-log");
    if(!await log.evaluate(el=>el.open))await tap(".pause .pt-log summary");
    const again=".pause .pt-log .pt-motion";
    await p.locator(again).scrollIntoViewIfNeeded();
    await shot("invitation");
    await tap(again);
    await route();
    await expose("sharp","upgrade");
    await post("sharp");
  }
  async function route() {
    await p.waitForFunction(()=>{
      const g=window.__town.g,run=document.querySelector(".br-run");
      return g.mode==="drive"&&g.vehicle==="moto"&&run?.dataset.stage==="ride"&&
        /\d+\s*m/.test(run.querySelector(".br-heading span")?.textContent);
    },null,{timeout:41000});
    const first=await stage("ride");
    assert.equal(first.mode,"drive");assert.equal(first.vehicle,"moto");
    assert(gap(first.position,START)<12&&Math.abs(gap(first.position)-761)<16,"Wrong departure lane");
    assert.equal(first.guide,"on");
    if(first.destination)assert.equal(first.destination,"story-foto-barrido-park");
    assert(await p.locator(".pt[data-stage]").isHidden(),"First shift still owns the screen");
    const initial=await location();
    assert.match(initial.hint,/7\d\d\s*m/i,"Missing GPS distance to Vera");
    if(has("reset")&&!replay){
      // The recovery prompt only appears if a started ride has stalled.
      try {
        await hold("w");
        await p.waitForFunction(()=>window.__town.g.speed>4);
        await hold("s");
        await p.waitForFunction(()=>window.__town.g.speed<.9);
      } finally {await hold();}
      await p.locator(br("reset")).waitFor({timeout:34000});
      await shot("stopped");
      await press("reset");
      await p.locator(br("reset")).waitFor({state:"hidden"});
      await wait(720);
      await shot("back-on-route");
    }
    const full=has("drive")&&!replay,start=Date.now();
    const trip={full,metres:0,peak:0,seconds:0};
    if(replay)drive.replay=trip;else drive=trip;
    let last=has("reset")?await location():initial,next=.5,stale=0,best=last.d,braking=false;
    travel.push({...last,t:0,replay});
    const signs=[575,330,95];
    try {
      await hold("w");
      while(true) {
        await wait(85);
        const r=await location(),t=(Date.now()-start)/1000;
        assert(r.stage==="ride"&&r.vehicle==="moto","Lost the bike on Álvaro Obregón");
        const step=Math.hypot(last.position[0]-r.position[0],last.position[2]-r.position[2]);
        trip.metres+=step;
        trip.seconds=t;
        trip.peak=Math.max(trip.peak,r.speed);
        if(t>=next||r.call!==last.call||r.guide!==last.guide) {
          travel.push({...r,t});
          next=t+.5;
        }
        if(r.d<best-.8){best=r.d;stale=t;}
        if(t-stale>24||t>280)throw Error("Guided ride stalled: "+JSON.stringify(r));
        if(full&&step>35)throw Error("Unexpected shortcut in full ride: "+step.toFixed(1)+" m");
        last=r;
        if(!full&&trip.metres>7) {
          await hold();
          assert(await p.evaluate(pose=>window.__town.g.mountMoto(pose),PARK),"Cannot remount at PARK");
          break;
        }
        if(r.d<17.7&&r.speed<1.25)break;
        if(!braking&&r.d<Math.max(11,r.speed*r.speed/20+6)) {
          await hold("s");braking=true;
        } else if(braking&&r.speed<1.05) {
          await hold("w");braking=false;
        }
        if(full&&signs.length&&r.d<signs[0]) {
          const marker=signs.shift();
          console.log(name,"Álvaro Obregón",Math.round(r.d)+" m remaining",Math.round(t)+" s");
          await shot("ride-"+marker);
        }
      }
    } finally {await hold();}
    if(full)assert(trip.metres>=735&&trip.metres<850&&trip.peak>7,"Unexpected distance "+trip.metres);
    await p.locator(br()+":enabled").waitFor({timeout:24000});
    await p.waitForFunction(()=>window.__town.g.chunks.list.has("0,2"),null,{timeout:30000});
    const parked=await stage("ride","parked",390);
    assert(gap(parked.position)<18&&parked.speed<=1.45,"Camera offered outside parking zone");
    travel.push({...await location(),t:(Date.now()-start)/1000});
    await press();
    const ready=await stage("ready","ready",680);
    assert.equal(ready.mode,"walk");
    assert.equal(ready.lens,fixed?"fixed":"free");
    assert(gap(ready.camera,LENS)<.15&&ready.portrait,"Viewfinder missing from the median");
    assert.equal(await p.locator(br("assist")).isVisible(),!fixed);
  }
  async function uncommitted() {
    const actual=await p.evaluate(receipts),expected=earned||baseline;
    for(const key of Object.keys(expected))assert(actual[key]===expected[key],"Changed "+key+" before posting");
  }
  async function options(action,tag) {
    await tap(".bar .pauseb");
    await tap(".pause .pf-return");
    const sheet=p.locator(".br-options");
    await sheet.waitFor();
    const before=await shot(tag+"-options");
    assert(before.paused);
    const button=sheet.locator(action==="leave"?"[data-br=leave]":".first");
    if(touch)await button.tap();else await button.click();
    await sheet.waitFor({state:"hidden"});
    await p.waitForFunction(()=>!window.__town.g.paused);
    return before;
  }
  async function location() {
    const state=await p.evaluate(()=>{
      const {g,info,nav}=window.__town,run=document.querySelector(".br-run");
      return {stage:run?.dataset.stage,vehicle:g.vehicle,position:g.focus.toArray(),heading:g.heading,
        speed:g.speed,fps:info.fps,guide:run?.dataset.guide,limit:g.bikeGuide?.speed,steer:g.bikeGuide?.steer,
        hint:run?.querySelector(".br-heading span")?.textContent,call:run?.querySelector(".br-call")?.textContent,
        remaining:nav?.snapshot.remainingM,brake:g.input.brake,gas:Math.max(g.input.y,g.input.gas),
        memory:Math.round(performance.memory?.usedJSHeapSize/1e6)};
    });
    return {...state,d:gap(state.position)};
  }
  async function beat(n) {
    const handle=await p.waitForFunction(n=>{
      const run=document.querySelector(".br-run");
      if(run?.dataset.stage!=="live")return {ended:true};
      const t=Number(run.dataset.beat);
      if(t<n)return;
      const {g}=window.__town,v=g.camera.getWorldDirection(g.focus.clone());
      return {beat:t,yaw:Math.atan2(v.x,v.z),target:run.querySelector(".br-lens")?.dataset.seen};
    },n,{timeout:26000});
    const r=await handle.jsonValue();
    await handle.dispose();
    assert(!r.ended,"Pass ended before "+n+" tenths");
    return r;
  }
  async function pan(take,expose,button) {
    // Use the game's frame clock, never a wall-clock 500 ms keypress. The
    // simulation can slow down considerably on a high-quality mobile run.
    if(!touch) {
      take.pan=await beat(27);
      await p.keyboard.down("a");
      try {await expose();}finally{await p.keyboard.up("a");}
      return;
    }
    const start=await p.evaluate(()=>{
      const canvas=window.__town.g.renderer.domElement;
      for(const y of [.48,.35,.63]) {
        if([.24,.5,.74].every(x=>document.elementFromPoint(x*innerWidth,y*innerHeight)===canvas))
          return {x:.74*innerWidth,y:y*innerHeight};
      }
      throw Error("No clear area across the viewfinder");
    });
    const span=Math.max(.8,Math.min(1.9,width/height));
    const pixels=Math.min(width,height*1.9)*.29/(2*(.348+.12*(span-.8)));
    // Release the shutter with the other thumb. Lifting the pan finger
    // first would stop tracking between the last movement and the photo.
    const two=(type,i)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:[
      {x:start.x-pixels*i/10,y:start.y,id:1},{...button,id:2},
    ]});
    await beat(24);
    await finger("touchStart",start);
    try {
      await two("touchStart",0);
      take.pan=await beat(27);
      for(let i=0;i<10;i++) {
        if(i%2===0)await beat(27+i/2);
        else await wait(45);
        await two("touchMove",i+1);
      }
      let aim=await beat(32);
      // Keep following a little farther if the final coalesced touch
      // landed between frames and the reticle hasn't gone green yet.
      for(let i=11;aim.target!=="lock"&&aim.beat<=33&&i<=13;i++) {
        await two("touchMove",i);
        await p.evaluate(()=>new Promise(requestAnimationFrame));
        aim=await beat(32);
      }
      take.exposure=aim;
      await finger("touchEnd");
    } catch(error) {await finger("touchCancel").catch(()=>{});throw error;}
  }
  async function expose(kind,tag) {
    const finder=p.locator(".br-run:is([data-stage=ready],[data-stage=live])");
    await finder.waitFor();
    const mode=fixed?"fixed":manual||kind==="miss"||kind==="pass"?"free":"track";
    if(!fixed&&(await finder.getAttribute("data-lens"))!==mode) {
      await press("assist");
      await p.locator(".br-run[data-lens="+mode+"]").waitFor();
      assert.equal(await p.locator(br("assist")).getAttribute("aria-pressed"),String(mode==="track"));
      await shot(tag+"-"+mode);
    }
    if(await finder.getAttribute("data-stage")==="ready")await press();
    await p.locator(live).waitFor();
    const take={tag,mode};
    takes.push(take);
    take.start=await beat(2);
    const button=touch?await point(br()):null;
    if(kind==="timeout") {
      await beat(41);await shot(tag+"-late");
      await p.locator(".br-run[data-stage=ready]").waitFor({timeout:30000});
      await uncommitted();
      return;
    }
    if(kind!=="miss") {
      await beat(21);
      await shot(tag+"-live");
    }
    const fire=async()=>{
      take.exposure=await beat(kind==="miss"?9:kind==="pass"?28:32);
      if(touch)await p.touchscreen.tap(button.x,button.y);
      else await p.keyboard.press("e");
    };
    if(manual&&kind==="sharp")await pan(take,fire,button);
    else await fire();
    const review=await stage("review",tag+"-review");
    assert.equal(review.grade,kind,"Unexpected "+mode+" take: "+JSON.stringify(take));
    if(kind==="sharp"){
      const turn=Math.abs(take.exposure.yaw-take.start.yaw);
      assert(fixed?turn<.01:turn>.15&&turn<.45,"Unexpected camera movement "+turn);
    }
    const print=p.locator(".br-run .br-print img"),save=p.locator(".br-run .br-save");
    await print.waitFor();
    assert(await print.evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
    assert.equal(await save.isVisible(),kind!=="miss");
    if(kind!=="miss") {
      assert.equal(await save.getAttribute("download"),"Luz-La-de-Siempre.jpg");
      assert(await p.evaluate(()=>document.querySelector(".br-print img").src===document.querySelector(".br-save").href));
    }
    await uncommitted();
  }

  async function mounted(old=null) {
    const result=await p.waitForFunction(old=>{
      const frame=window.__town.g.scene.getObjectByName("La de Siempre · Para Vera");
      if(frame?.visible&&frame.uuid!==old&&frame.parent.visible&&frame.material.map.image.width>0)
        return frame.uuid;
    },old,{timeout:36000});
    const id=await result.jsonValue();
    await result.dispose();
    return id;
  }
  async function post(kind) {
    const chosen=await p.locator(".br-print img").getAttribute("src");
    const old=replay?await mounted():null;
    await press();
    const posted=await stage("posted","posted",680);
    const prior=earned?.sharp?125:earned?.base?95:0;
    const paid=Math.max(0,(kind==="sharp"?125:95)-prior);
    if(paid)assert(posted.text.includes("+$"+paid),"Wrong printed fee "+posted.text);
    else assert.match(posted.text,/Nueva copia|New print/);
    earned=await p.evaluate(receipts);
    for(const k of ["shift","portrait","book","stories","steering"])
      assert(earned[k]===baseline[k],"Posting changed "+k);
    assert.equal(earned.sharp,kind==="sharp"?"1":null);
    assert.equal(earned.base,kind==="pass"||prior===95?"1":null);
    assert.match(earned.print,/^data:image\/jpeg;base64,\/9j\//);
    assert(earned.print===chosen&&chosen!==baseline.portrait,"Vera did not receive the selected exposure");
    assert(await p.locator(".br-save").getAttribute("href")===chosen);
    photo=await p.evaluate(negative);
    assert(Math.max(photo.w,photo.h)<=960&&photo.range>40,"Empty or oversized image");
    const ratio=Math.min(1.9,Math.max(.8,width/height));
    assert(Math.abs(photo.w/photo.h-ratio)<.02,"The finder and saved negative have different crops");
    sales.push({kind,paid,photo});
    if(out)writeFileSync(join(out,name+(replay?"-replay":"")+"-print.jpg"),Buffer.from(chosen.split(",")[1],"base64"));
    await mounted(old);
    const wall=await shot("framed");
    assert(wall.frame?.[1]>0);
    assert(wall.mount.every(v=>Math.abs(v)<=1),"Framed print outside the camera view");
  }
  async function street(tag) {
    await p.waitForFunction(lock=>{
      const g=window.__town.g;
      return g.lock===lock&&!g.paused&&!g.photo&&!g.handoff&&!g.portraitSpace&&!g.audienceSpace&&!g.bikeGuide&&
        !g.input.gas&&!g.input.brake&&!g.input.x&&!g.input.y&&!g.input.lookX&&!g.input.lookY&&
        !document.querySelector(".br-run,.br-on,.br-options,.turno-on,.turno-end,.pt[data-stage]")&&
        !g.collider.dynamic.some(c=>c.owner?.tag==="turno-luz")&&g.canRecover?.();
    },lock);
    await wait(320);
    const last=await shot(tag);
    assert(gap(last.camera,LENS)>.5,"Street camera still on tripod");
    const actual=await p.evaluate(receipts),expected=earned||baseline;
    for(const k of Object.keys(expected))assert(expected[k]===actual[k],"Unexpected change to "+k+" after "+tag);
    assert.equal(await p.locator(".bar .pauseb").isVisible(),true);
    return last;
  }
  async function finish() {
    if(has("race")) {
      await press("race");
      const cue=p.locator(".badge.pt-routing .pt-contact span");
      await cue.waitFor();
      assert.match(await cue.innerText(),/Luz.*Zócalo/i);
      const last=await street("race");
      if(last.destination)assert.equal(last.destination,"story-night");
    } else if(has("roam")) {
      await press("leave");
      await street("roam");
    } else {
      await press("book");
      const balance=p.locator(".portfolio .fr-wallet");
      await balance.waitFor();
      const amount=JSON.parse(baseline.shift).paid+(earned.sharp?125:95);
      assert((await balance.innerText()).includes("$"+amount),"Fee missing from Foto Roma");
      await wait(210);await shot("book");
      await tap(".portfolio .fr-close");
      await street("outside");
    }
  }

  try {
    await handoff();
    await route();
    if(has("pause")||has("cancel")) {
      await press();
      await beat(8);
      const frozen=await options("resume","live");
      const after=await beat(frozen.beat);
      assert(after.beat-frozen.beat<=5,"Pass advanced during Pause");
      if(has("cancel")) {
        await options("leave","cancel");
        await street("canceled");
        await uncommitted();
      }
    }
    if(!has("cancel")) {
      if(has("timeout"))await expose("timeout","timeout");
      if(!has("fast")||has("miss")||has("pause")) {
        await expose("miss","miss");
        await press();
      }
      if(has("again")) {
        await expose("sharp","discard");
        await press("again");
      }
      const kind=has("pass")?"pass":"sharp";
      await expose(kind,"take");
      await post(kind);
      if(has("replay"))await reshoot();
      await finish();
    }
    assert.deepEqual(errors,[],"Browser errors in El barrido");
    assert.deepEqual(issues,[],"Clipped, blocked or undersized Barrido controls");
    console.log(name,"PASS El barrido",drive.full?Math.round(drive.metres)+" m ridden":"PARK shortcut",
      earned?.sharp?"+$125":earned?.base?"+$95":"cancelled",measures.length+" frames");
  } catch(error) {
    await hold().catch(()=>{});
    await shot("failure").catch(()=>{});
    console.error(name,error.message.slice(0,350),measures.at(-1),travel.at(-1),takes,errors,issues);
    throw error;
  } finally {
    await lock?.dispose().catch(()=>{});
    await ctx.close();
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({name,seed,drive,travel,takes,photo,sales,
      fee:earned?.sharp?125:earned?.base?95:0,measures,issues,errors}));
  }
}

async function check(browser,url,cases=["desk","phone-small","desk-manual","phone-land-still"],out,seed=42) {
  if(out)mkdirSync(out,{recursive:true});
  for(const name of cases)await run(browser,url,name,out,seed);
}
module.exports={check};
