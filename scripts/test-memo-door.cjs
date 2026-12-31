// Normal title and the last real checkpoint. The test only seeds the
// interrupted shift. Steering, payment, GPS, reception and the crate are live.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");

const invite=".hud .dock [data-street=memo]";
const mount=".hud .dock .pill:not([data-street])";
const objects=["Álvaro Obregón · Libros de Memo","Álvaro Obregón · Lonas de Memo","Memo · lentes y lápiz"];
const site={x:801.62751,z:951.72221,heading:1.77642465};
const luz={x:798.81379036,z:955.373644};
const keys={close:"q",nudge:"r",go:"e"};

async function run(browser,url,name,out,seed) {
  assert(["desk","phone"].includes(name),"Unknown Memo case "+name);
  const touch=name==="phone", viewport=touch?{width:390,height:844}:{width:1280,height:720};
  const ctx=await browser.newContext({viewport,screen:viewport,isMobile:touch,hasTouch:touch,
    deviceScaleFactor:touch?2:1,locale:touch?"es-MX":"en-US"});
  const p=await ctx.newPage(), errors=[], measures=[];
  let failure;
  p.setDefaultTimeout(15000);
  p.on("pageerror",e=>errors.push(e.stack||e.message));
  p.on("console",e=>{if(e.type()==="error")errors.push(e.text().slice(0,460));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const wait=ms=>p.waitForTimeout(ms);
  const press=key=>p.keyboard.press(key);
  const tap=selector=>touch?p.locator(selector).tap():p.locator(selector).click();
  const show=(sel,timeout=18000)=>p.locator(sel).waitFor({timeout});
  const shift=id=>show(".pt[data-stage="+id+"]");
  const act=(id,key="e")=>touch?tap(".pt [data-action="+id+"]"):press(key);
  const mo=id=>".mo-live [data-mo="+id+"]";
  const stage=(id,timeout=32000)=>show(".mo-live[data-stage="+id+"]",timeout);
  const control=id=>touch?tap(mo(id)):press(keys[id]);
  const free=()=>p.waitForFunction(()=>{
    const {g}=window.__town;
    return !g.paused&&g.mode==="walk"&&!g.missionDrive&&!g.selfPortrait&&!g.portraitSpace&&!g.photo&&
      !document.querySelector(".pt,.mo-live,.mo-lock,.mo-on,.fr-on,.aw-message");
  });
  const shot=async tag=>{
    const m=await p.evaluate(({tag,objects,site,luz,invite})=>{
      const {g,info}=window.__town, {x,z}=g.focus, moto=g.deliveryBike?.();
      const dx=x-site.x,dz=z-site.z,c=Math.cos(site.heading),s=Math.sin(site.heading);
      const visible=selector=>!!document.querySelector(selector)?.getClientRects().length;
      return {tag,mode:g.mode,lang:g.lang,point:g.focus.toArray(),heading:g.heading,u:c*dx-s*dz,v:s*dx+c*dz,
        luz:Math.hypot(x-luz.x,z-luz.z),mount:moto?.reach(x,z),action:g.action?.vehicleId,
        stage:document.querySelector(".mo-live,.pt")?.dataset.stage,invite:visible(invite),
        cue:document.querySelector(".pt-contact:not([hidden])")?.innerText,
        dock:document.querySelector(".hud .dock")?.innerText,contacts:!!g.bookFairBlocked,
        actor:!!g.selfPortrait,paused:g.paused,
        art:objects.map(id=>g.scene.getObjectsByProperty("name",id).filter(o=>o.visible).length),
        shift:JSON.parse(localStorage.getItem("cdmx-turno-v1")),crate:localStorage.getItem("cdmx-aguas-v1-crate"),
        trips:window.memoTrips?.slice(),calls:info.calls,ms:info.ms,fps:info.fps,
        loads:window.memoLong?.filter(t=>t[0]>=window.memoSince),...g.renderer.info.memory};
    },{tag,objects,site,luz,invite});
    measures.push(m);
    if(out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),scale:"css",quality:86});
    return m;
  };
  async function reachable(sel) {
    await show(sel);
    assert(await p.locator(sel).evaluate(b=>{
      const r=b.getBoundingClientRect();
      return r.height>=44 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
        b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),"Unreachable button "+sel);
  }
  async function street(tag) {
    await free();
    await reachable(invite);
    await wait(245);
    const m=await shot(tag);
    assert.equal(m.lang,touch?"es":"en");
    assert.equal(m.mode,"walk");assert(m.contacts&&!m.actor&&m.invite);
    assert.deepEqual(m.art,[1,1,1],"Missing or duplicated market art");
    assert.deepEqual(m.trips,[],"Doorstep teleported the courier");
    assert.equal(m.crate,null);assert(m.calls>0);
    assert.equal(await p.locator(invite+" span").innerText(),touch?"Ayudar a Memo":"Help Memo");
    assert.equal(await p.locator(invite).getAttribute("aria-keyshortcuts"),"Z");
    if(m.mount<3) {
      assert.equal(m.action,"moto","A nearby scooter lost the E action");
      await reachable(mount);
      assert.equal((await p.locator(mount+" kbd").textContent()).trim(),"E");
    }
    return m;
  }
  async function hello(tag) {
    if(touch)await tap(invite);else await press("z");
    await stage("hello");await wait(830);
    const m=await shot(tag);
    assert(!m.contacts&&m.actor&&!m.invite);
    assert.deepEqual(m.art,[1,1,1],"The street and active actors overlap");
    assert.deepEqual(m.trips,[],"Local invitation should open in place");
    assert.equal(m.mode,"walk");assert.equal(m.crate,null);
  }
  async function resume() {
    const where=new URL(url);
    // qa/at would bypass both Continue and the production handoff.
    for(const key of ["qa","at","cam","only","turno"])where.searchParams.delete(key);
    await p.addInitScript(seed=>{
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      if(!localStorage.getItem("cdmx-turno-v1"))localStorage.setItem("cdmx-turno-v1",JSON.stringify({
        runs:0,paid:0,bestTip:0,interrupted:{leg:3,metres:866,elapsed:132,bumps:0,parked:true}}));
      window.memoLong=[];
      if(PerformanceObserver.supportedEntryTypes.includes("longtask"))new PerformanceObserver(list=>{
        for(const e of list.getEntries())window.memoLong.push([Math.round(e.startTime),Math.round(e.duration)]);
      }).observe({type:"longtask"});
    },seed);
    await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:35000});
    await p.waitForFunction(()=>window.__town?.ready,null,{timeout:100000});
    await show(".title .start");
    if(touch)await tap(".title .start");else await press("Enter");
    await shift("stop");await wait(700);
    const before=await shot("checkpoint");
    assert.equal(before.mode,"drive");assert.equal(before.shift.runs,0);assert(!before.invite);
    assert.deepEqual(before.art,[0,0,0]);
    const cdp=touch&&await ctx.newCDPSession(p);
    const hold=async (key,on)=>{
      if(!touch)return p.keyboard[on?"down":"up"](key);
      const point=await p.locator(key==="w"?".pad.gas":".pad.brake").evaluate(b=>{
        const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,id:1,force:.5};
      });
      await cdp.send("Input.dispatchTouchEvent",{type:on?"touchStart":"touchEnd",touchPoints:on?[point]:[]});
    };
    await hold("w",true);
    await show(".pt[data-hint=brake],.pt[data-hint=deliver]",48000);
    await hold("w",false);await hold("s",true);
    await show(".pt[data-hint=deliver]");await hold("s",false);
    await act("deliver");await shift("handoff");await wait(570);await shot("exchange");
    await shift("paid");await wait(390);
    const paid=await shot("paid");
    assert.equal(paid.shift.runs,1);assert.equal(paid.shift.paid,85);assert.equal(paid.shift.interrupted,undefined);
    assert(!paid.invite&&!paid.contacts);assert.deepEqual(paid.art,[0,0,0]);
    if(!touch) {
      await act("frame");await shift("photo");await wait(350);await shot("portrait");
      await act("snap");await shift("lead");
      assert(await p.evaluate(()=>localStorage.getItem("cdmx-turno-foto-v1")?.startsWith("data:image/jpeg;base64,")));
    }
    await p.evaluate(()=>{
      window.memoSince=performance.now();window.memoTrips=[];
      window.__town.g.on("teleport",p=>window.memoTrips.push(p.id));
    });
    await act("roam","q");await free();await shot("dismount");
  }
  async function pauseAndGps() {
    await tap(".bar .pauseb");await show(".pause .first.main");
    await press("z");await wait(300);
    const paused=await shot("paused");
    assert(paused.paused);assert(await p.locator(".pause .first.main").isVisible());
    assert.equal(await p.locator(".mo-live").count(),0);
    await tap(".pause .pt-log summary");await tap(".pause .pt-studio");
    await show(".pt-contact:not([hidden])");
    await p.locator(invite).waitFor({state:"hidden"});
    await press("z");await wait(350);
    const gps=await shot("gps");
    assert.match(gps.cue,/Foto Roma/i);assert(!gps.paused&&!gps.invite&&!gps.actor);
    assert.equal(await p.locator(".mo-live").count(),0);
    if(touch)await tap(".cdmx-radar");else await press("Shift+g");
    await tap(".atlas .gps-cancel");
    await p.locator(".atlas .gps-cancel").waitFor({state:"hidden"});
    await tap(".atlas .head .x");await street("gps-cleared");
  }
  async function curb() {
    // Use actual walking input. Pass the front wheel before crossing the
    // remaining half lane to the stretch of pavement opposite the fair.
    const before=await shot("back-at-scooter");
    if(before.u>=-4.5)return;
    const walk=async (key,goal)=>{
      await p.keyboard.down(key);
      try {
        await p.waitForFunction(({site,key,goal})=>{
          const {x,z}=window.__town.g.focus, dx=x-site.x,dz=z-site.z;
          const c=Math.cos(site.heading),s=Math.sin(site.heading);
          return key==="w"?s*dx+c*dz<=goal:c*dx-s*dz>=goal;
        },{site,key,goal},{timeout:4800});
      } finally { await p.keyboard.up(key); }
      await wait(270);
    };
    await walk("w",before.v-1.92);await walk("d",-3.56);
    const m=await street("curb");
    assert(m.u>=-4.5&&m.u<=-1,"Missed the fair-side pavement");
  }
  async function finish() {
    await control("nudge");await stage("pull");
    await p.locator(".mo-choices button:disabled").first().waitFor();
    await shot("guided");
    await stage("choice",110000);
    const crate=touch?"gold":"blue";
    const choose=mo("way")+"[data-value="+crate+"]";
    if(touch)await tap(choose);else await press("a");
    await show(choose+"[aria-pressed=true]");
    await shot("choice");await control("go");await stage("bye");await wait(340);
    assert.equal((await shot("receipt")).crate,crate);
    await control("go");await free();await wait(1350);
    await press("z");await wait(400);
    const done=await shot("resolved");
    assert.equal(done.crate,crate);assert.equal(done.mode,"walk");assert(!done.paused);
    assert(!done.invite&&!done.actor&&!done.contacts);assert.deepEqual(done.art,[0,0,0]);
    assert.deepEqual(done.trips,[]);assert.equal(done.shift.runs,1);assert.equal(done.shift.paid,85);
    assert.equal(await p.locator(".mo-live").count(),0);
  }
  try {
    await resume();
    const end=await street("invitation");
    assert(end.luz<16,"Not at the first handoff");assert(end.mount<3,"Dismount should leave the scooter in reach");
    await pauseAndGps();await hello("hello");
    await control("close");await street("cancelled");
    if(!touch)await curb();
    await hello("retry");await finish();
    assert.deepEqual(errors,[]);console.log("PASS Memo",name,"dismount",end.u,end.v,"Luz",end.luz);
  } catch(e) {
    failure=e.stack||String(e);await shot("failure").catch(()=>{});
    console.error(name,errors,measures.at(-1));throw e;
  } finally {
    await ctx.close();
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({name,seed,errors,failure,measures},null,1));
  }
}
async function check(browser,url,cases=["desk","phone"],out,seed=42) {
  if(out)mkdirSync(out,{recursive:true});
  for(const name of cases)await run(browser,url,name,out,seed);
}
module.exports={check};
