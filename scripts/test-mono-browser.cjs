// Play El moñito in one fresh profile at a time. The only seeded data
// are earlier jobs. All ribbon progress comes from ordinary player input.
// Default tests the physical knot. -assist uses R and -drive drives the cab.
// -guest revisits it after Tere’s reunion. -drive follows the real streets.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");

function prior({seed,locked,guest}) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if(sessionStorage.getItem("before-mono"))return;
  sessionStorage.setItem("before-mono","yes");
  localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTip:35,bestTime:69}));
  const pages={vera:{pick:0,revision:"paid-0",best:true}};
  if(!locked)pages.lola={pick:1,revision:"paid-1",best:true};
  if(guest){
    // Previous chapters, a developed roll, and Tere’s trip with Mom.
    // This passenger must leave the family cab’s assist preference alone.
    pages.tere={pick:0,revision:"paid-2",best:true};
    pages.studio={pick:1,revision:"paid-3",best:false};
    const prior=(key,entries)=>{
      for(const [id,v] of Object.entries(entries))localStorage.setItem("cdmx-"+key+"-v1-"+id,v);
    };
    prior("lunes",{cover:"1",installed:"1",key:"1",wall:"tere",sent:"1",seen:"1"});
    prior("azul",{opened:"1",eye:"open",shot:"hand",sent:"1",paid:"1",reserved:"1"});
    prior("visita",{current:"tere",tere:"11h"});
    prior("fotoroma-wallet",{"film-best":"1",jade:"1"});
    localStorage.setItem("cdmx-visita-guia","0");
  }
  localStorage.setItem("cdmx-fotoroma-v1",JSON.stringify({pages,lead:guest?"tere":undefined,
    sitting:guest?{pick:0,revision:"paid-2"}:undefined}));
}

const assisted=async({press})=>press("nudge");
// Each fold needs its own pull. Use the physical keyboard on a desktop,
// issue finger trajectories on emulated phones, and check the cloth at rest.
async function foldRibbon({p,touch,cdp,choice,shot,wait}) {
  const path=["left","right","down"];
  if (choice==="print") path.push("down");
  const {width,height}=p.viewportSize(),x=width*.5,y=height*.45;
  const finger=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:x==null?[]:[{x,y,id:1}]});
  const drag=Math.min(143,.21*Math.min(width,height));
  let i=0;
  for (const direction of path) {
    await p.locator(".mo-live[data-pull="+direction+"]").waitFor();
    if (!touch && i===2 && choice==="print") {
      await p.keyboard.down("s");
      try {
        await p.keyboard.down("s");
        assert.equal(await p.locator(".mo-live").getAttribute("data-pull"),"down","Held S must not tighten both loops");
      } finally {await p.keyboard.up("s");}
    } else if (!touch) await p.keyboard.press({left:"a",right:"d",down:"s"}[direction]);
    else {
      const dx=direction==="down"?0:direction==="left"?-drag:drag,dy=direction==="down"?drag:0;
      await finger("touchStart",x,y);
      try {for(let j=1;j<=6;j++) await finger("touchMove",x+dx*j/6,y+dy*j/6);}
      finally {await finger("touchEnd");}
    }
    await wait(270);
    await shot("fold-"+ ++i);
  }
  await p.locator(".mo-live[data-pull=done]").waitFor();
}

async function run(browser,url,name,out,seed,{tie=foldRibbon}={}) {
  const [device,...flags]=name.split("-"),has=f=>flags.includes(f),touch=device==="phone";
  assert(["desk","phone"].includes(device)&&flags.every(f=>[
    "small","land","high","low","still","night","drive","skip","reload","print","mirror","wrong","pause","gps",
    "replay","locked","cancel","guest","assist","portrait",
  ].includes(f))&&[["small","land"],["high","low"],["drive","skip"],["print","mirror"],["guest","locked"]]
    .every(a=>a.filter(has).length<=1),
  "Unknown or conflicting case "+name);
  const [width,height]=has("land")?[568,320]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height},where=new URL(url);
  where.searchParams.set("qa","1");
  where.searchParams.set("time",has("night")?"noche":"dia");
  where.searchParams.set("who",touch?"estudiante":"chavo");
  if(!where.searchParams.has("q")||has("low")||has("high"))
    where.searchParams.set("q",has("high")?"high":has("low")||touch?"low":"medium");
  const ctx=await browser.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",hasTouch:touch,isMobile:touch,
    deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference"});
  const p=await ctx.newPage(),cdp=touch&&await ctx.newCDPSession(p);
  const errors=[],measures=[],issues=[],travel=[];
  let baseline,lock,pedal,buttons;
  const wait=ms=>p.waitForTimeout(ms);
  p.setDefaultTimeout(15000);
  p.on("pageerror",e=>errors.push(e.stack||e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,400));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const receipts=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
    .filter(([k])=>k==="cdmx-visita-guia"||/^cdmx-(turno|fotoroma(-wallet)?|lunes|azul|visita|aguas|pie|doble|cine|stories)-v1/.test(k))));
  const progress=()=>p.evaluate(()=>{
    const record=JSON.parse(localStorage.getItem("cdmx-lazo-v1")??"null");
    return [record?.mark??null,record?.leg==="mono"?null:record?.leg??null];
  });
  const expect=async(knot=null,leg=null)=>assert.deepEqual(await progress(),[knot,leg],"Unexpected bow or checkpoint");
  const tap=sel=>touch?p.locator(sel).tap():p.locator(sel).click();
  const menu=id=>tap(".rm-slip [data-monday="+id+"]");
  const mo=(id="go",value)=>".mo-live [data-mo="+id+"]"+(value?"[data-value="+value+"]":"");
  const cabKey=(key,id)=>touch?tap(".vm-cab [data-cab="+id+"]"):p.keyboard.press(key);
  async function press(id="go",value) {
    const sel=mo(id,value)+":enabled";
    await p.locator(sel).waitFor();
    if(touch)return tap(sel);
    const key=await p.locator(sel).getAttribute("aria-keyshortcuts");
    await p.keyboard.press(key?.toLowerCase()||({go:"e",left:"a",right:"d",nudge:"r",close:"q",next:"b",
      wall:value==="mirror"?"a":"d"})[id]);
  }
  async function shot(tag) {
    const frame=await p.evaluate(tag=>{
      const {g,nav,info}=window.__town,live=document.querySelector(".mo-live"),cab=document.querySelector(".vm-cab"),bad=[];
      for(const el of document.querySelectorAll(".mo-live [data-mo]:enabled,.vm-cab [data-cab]:enabled,.rm-slip button")) {
        const r=el.getBoundingClientRect(),menu=el.closest(".rm-slip");
        if(!r.width||!r.height||getComputedStyle(el).visibility==="hidden"||(g.paused&&!menu))continue;
        if(r.width<43.9||r.height<43.9||r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+1||
          !menu&&(r.top<-.5||r.bottom>innerHeight+.5||!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))))
          bad.push([el.dataset.mo||el.dataset.cab||el.className,el.innerText,r.toJSON()]);
      }
      return {tag,at:performance.now(),stage:live?.dataset.stage,cab:cab?.dataset.stage,
        caption:live?.querySelector(".mo-caption")?.innerText,hint:live?.querySelector(".mo-hint")?.innerText,
        text:live?.innerText,dispatch:document.querySelector(".rm-slip")?.innerText,note:cab?.innerText,
        actor:!!g.selfPortrait,space:!!g.portraitSpace,mode:g.mode,vehicle:g.vehicle,speed:g.speed,
        time:g.time,lang:g.lang,position:g.focus.toArray(),camera:g.camera.position.toArray(),fov:g.camera.fov,
        destination:nav.snapshot.destination?.id,remaining:nav.snapshot.remainingM,route:nav.snapshot.route?.distanceM,
        calls:info.calls,triangles:info.triangles,fps:info.fps,programs:g.renderer.info.programs?.length,
        heap:performance.memory?.usedJSHeapSize,...g.renderer.info.memory,bad};
    },tag);
    measures.push(frame);
    if(frame.bad.length)issues.push([tag,frame.bad]);
    if(out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),scale:"css",quality:87});
    return frame;
  }
  async function stage(id,tag=id,ms=480) {
    await p.locator(".mo-live[data-stage="+id+"]").waitFor({timeout:40000});
    await wait(ms);
    const frame=await shot(tag);
    assert.equal(frame.stage,id);assert(frame.calls>0&&frame.triangles>0);
    return frame;
  }
  async function load(tag) {
    await lock?.dispose();
    const options={waitUntil:"domcontentloaded",timeout:35000};
    if(tag)await p.reload(options);else await p.goto(where.href,options);
    await p.waitForFunction(()=>window.__town?.ready&&__town.g.mode==="walk"&&!__town.g.paused,null,{timeout:100000});
    lock=await p.evaluateHandle(()=>__town.g.lock);
    await wait(600);
    assert.equal((await shot(tag||"start")).lang,touch?"es":"en");
    if(tag)assert.deepEqual(await receipts(),baseline);
    else {baseline=await receipts();await expect();}
  }
  async function book(prefix,paid=false) {
    await tap(".bar .pauseb");await tap(".pause .pt-portfolio");
    const page=".portfolio [data-page=tere]",task=".portfolio [data-task=mono]";
    await p.locator(page).waitFor({timeout:24000});
    const credit=has("locked")?245:has("guest")?590:420;
    assert.equal(Number((await p.locator(".fr-wallet").innerText()).split("$").pop()),credit+(paid?70:0));
    if(has("locked")){
      assert(await p.locator(page).isDisabled());
      assert.equal(await p.locator(task).count(),0);
      await shot(prefix+"locked");return;
    }
    if(await p.locator(page).getAttribute("aria-current")!=="true")await tap(page);
    await p.locator(page+"[aria-current=true]").waitFor();
    await p.locator(task).scrollIntoViewIfNeeded();
    assert.match(await p.locator(task).innerText(),paid?/✓/:/\+\$70/);
    await wait(200);await shot(prefix+"book");
  }
  async function slip(prefix,leg="mono",paid=false) {
    await book(prefix,paid);
    await tap(".portfolio [data-task=mono]");
    await p.locator(".rm-slip [data-monday=jump]").waitFor();
    assert.equal(await p.locator(".rm-slip h2").innerText(),
      ({mono:["El moñito","The little bow"],"mono-cab":["Dos cuadras","Two blocks"],"mono-tie":["El nudo de Tere","Tere’s knot"]})[leg][+!touch]);
    assert.equal(await p.locator(".rm-stand span").innerText(),paid?touch?"Pagado":"Paid":"$70");
    await wait(160);await shot(prefix+"slip");
  }
  async function backOnStreet(tag,walk=true) {
    await p.waitForFunction(({lock,walk})=>{
      const {g,nav}=window.__town;
      return g.lock===lock&&!g.paused&&(!walk||g.mode==="walk")&&!g.taxiGuide&&!g.selfPortrait&&!g.portraitSpace&&
        !g.input.x&&!g.input.y&&!g.input.gas&&!g.input.brake&&
        !nav.snapshot.destination?.id?.includes("mono")&&!document.querySelector(".fr-on,.mo-live,.vm-cab")&&
        !document.querySelector(".rm-slip")?.getClientRects().length;
    },{lock,walk});
    await wait(390);await shot(tag);
    assert.deepEqual(await receipts(),baseline,"Other chapter receipts changed");
  }
  async function findCab(prefix,previous) {
    await slip(prefix,"mono",!!previous);
    if(!previous&&has("gps")){
      await menu("gps");
      assert.equal((await stage("trip","gps")).destination,"story-foto-mono");
      await press("next");
    }else await menu("jump");
    await stage("rm-lola",prefix+"lola",780);
    if(!previous&&has("pause")){
      if(touch)await tap(".bar .pauseb");else await p.keyboard.press("Escape");
      await p.locator(".pause .first.main").waitFor();
      await wait(300);await shot("paused");
      await tap(".pause .first.main");
      await stage("rm-lola","resumed");
    }
    await press();
    const first=await stage("rm-cabs",prefix+"left",620);
    await press("right");
    const second=await stage("rm-cabs",prefix+"right",590);
    // Read the changing clue. Lola may also mention the pattern in a
    // static reminder, or in her feedback after a mistaken selection.
    const dotted=text=>/dots|lunares/i.test(text);
    const field=["hint","caption","text"].find(k=>dotted(first[k])!==dotted(second[k]));
    assert(field,"Exactly one taxi must show the dotted ribbon clue");
    let selected=1;
    async function select(index) {
      if(selected!==index){
        await press(index?"right":"left");
        await wait(590);selected=index;
      }
    }
    const correct=dotted(first[field])?0:1;
    if(!previous&&has("wrong")){
      await select(1-correct);
      await press();
      await stage("rm-cabs","wrong",430);
      await expect(previous);
    }
    await select(correct);
    assert(dotted((await shot(prefix+"chosen"))[field]));
    await press();
    await p.locator(".vm-cab[data-trip=mono]").waitFor({timeout:40000});
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("cdmx-lazo-v1")).cab),correct);
    const location=await p.evaluate(()=>__town.g.focus.x);
    assert(Math.abs(location-(correct?-55.55:-61.81))<2.7,"Driver did not start in the chosen cab at "+location);
  }
  async function depart(prefix,previous) {
    await p.locator(".vm-cab[data-trip=mono]").waitFor({timeout:40000});
    await p.waitForFunction(()=>{
      const {g,nav:{snapshot:s}}=window.__town;
      return g.vehicle==="taxi_rosa"&&s.route&&s.destination?.id==="story-foto-taxi-mono";
    },null,{timeout:22000});
    const frame=await stage("cab",prefix+"cab",680);
    assert.equal(frame.mode,"drive");assert.equal(frame.cab,"start");
    assert(frame.route>3000&&frame.route<3300,"Unexpected distance to Bellas Artes "+frame.route);
    assert.match(frame.note,/Tere.*Bellas Artes/i);
    assert(!await p.locator(".vm-cab [data-cab=go]").isVisible(),"Photo shutter visible on Lola’s ride");
    assert.equal(await p.locator(".vm-glimpse").count(),0);
    await expect(previous,"mono-cab");
    const guide=".vm-cab [data-cab=guide]";
    assert.equal(await p.locator(guide).getAttribute("aria-pressed"),"true");
    if(!previous&&!prefix)for(const state of ["false","true"]){
      await cabKey("r","guide");
      await p.locator(guide+"[aria-pressed="+state+"]").waitFor();
    }
  }
  async function options(action,tag) {
    await cabKey("b","book");
    await p.locator(".rm-slip [data-monday=skip]").waitFor();
    await wait(250);await shot(tag);
    await menu(action);
    await p.locator(".rm-slip").waitFor({state:"hidden"});
  }
  async function pedalDown(key) {
    if(pedal===key)return;
    if(pedal){
      if(touch)await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      else await p.keyboard.up(pedal);
    }
    pedal=key;
    if(!key)return;
    if(touch)await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[buttons[key]]});
    else await p.keyboard.down(key);
  }
  async function drive() {
    const end=await p.evaluate(()=>window.__town.nav.snapshot.destination);
    if(touch)buttons=await p.evaluate(()=>Object.fromEntries(["gas","brake"].map((cls,i)=>{
      const b=document.querySelector(".pad."+cls),r=b.getBoundingClientRect();
      const x=r.x+r.width/2,y=r.y+r.height/2;
      if(!b.contains(document.elementFromPoint(x,y)))throw Error("Blocked "+cls);
      return [i?"s":"w",{x,y,id:i+1,force:.5,radiusX:3,radiusY:3}];
    })));
    const start=Date.now();
    let last,next=0,nextShot=6,attempt=0,still=0,free=0,brake=false;
    await pedalDown("w");
    while(Date.now()-start<485000){
      await wait(70);
      const r=await p.evaluate(()=>{
        const {g,nav,info}=window.__town;
        return {stage:document.querySelector(".vm-cab")?.dataset.stage,car:g.vehicle,x:g.focus.x,z:g.focus.z,
          line:document.querySelector(".vm-cab .pf-call:not([hidden]) span")?.textContent,
          speed:g.speed,guide:g.taxiGuide?.speed,remaining:Math.round(nav.snapshot.remainingM),
          version:nav.snapshot.version,fps:info.fps,heap:Math.round(performance.memory?.usedJSHeapSize/1e6)};
      });
      const t=(Date.now()-start)/1000,dt=Math.min(.25,t-(last?.t??0));
      const gap=Math.hypot(r.x-end.x,r.z-end.z);
      const change=r.stage!==last?.stage||r.version!==last?.version;
      assert(r.stage&&r.car==="taxi_rosa","Lost taxi");
      if(change||t>=next||r.line!==last?.line){travel.push({t,...r});next=t+1;}
      if(change)console.log(name,r.stage,Math.round(t)+"s",r.remaining+"m");
      last={t,...r};
      if(r.stage==="stop"&&Math.abs(r.speed)<1.16){
        await pedalDown();await wait(420);await shot("stop");
        assert(gap<=16,"Outside the Bellas Artes dropoff");
        await cabKey("e","go");
        return;
      }
      if(!brake&&r.remaining<30&&gap<Math.max(11.5,r.speed*r.speed/20+7)){
        brake=true;await pedalDown("s");
      }else if(brake&&r.speed<1.15){
        await pedalDown();await wait(300);await pedalDown("w");brake=false;
      }
      // Leave the queued cars enough time to clear a full signal cycle.
      still=r.speed<1.4&&t>3&&!brake?still+dt:0;
      free=still>0&&(r.guide??Infinity)>=1.5?free+dt:0;
      if((still>44||free>4)&&await p.locator(".vm-cab [data-cab=recover]").isVisible()){
        await pedalDown();await shot("stuck-"+attempt);
        assert(++attempt<=3,"Too many recoveries");
        await cabKey("z","recover");await wait(300);await pedalDown("w");still=free=0;
      }
      if(t>=nextShot&&r.remaining>120){await shot("drive-"+Math.round(t));nextShot=t+32;}
    }
    throw Error("Drive timed out "+JSON.stringify(last));
  }
  async function play(choice,previous,prefix) {
    await findCab(prefix,previous);
    await depart(prefix,previous);
    if(!previous){
      await options("close","options");
      await p.waitForFunction(()=>!__town.g.paused&&__town.g.mode==="drive");
      await expect(null,"mono-cab");
      if(has("cancel")){
        await options("leave","cancel");
        await backOnStreet("abandoned",false);
        await expect(null,"mono-cab");
        await slip("return-","mono-cab");
        await menu("jump");await depart("return-",null);
      }
      if(has("reload")){
        await load("reload-cab");await expect(null,"mono-cab");
        await slip("resume-cab-","mono-cab");
        await menu("jump");await depart("resume-",null);
      }
    }
    if(has("drive")&&!previous)await drive();
    else await options("skip",prefix+"skip");
    await stage("rm-tere",prefix+"tere",730);
    await expect(previous,"mono-tie");
    if(!previous&&has("reload")){
      await load("reload-tie");await expect(null,"mono-tie");
      await slip("resume-tie-","mono-tie");
      await menu("jump");await stage("rm-tere","resume-tere",730);
    }
    await press();await stage("rm-choice",prefix+"choice");
    await press("wall",choice);
    const selected=await p.locator(mo("wall",choice)).getAttribute("aria-pressed");
    if(selected!==null)assert.equal(selected,"true");
    await wait(320);await shot(prefix+choice);
    await press();await stage("rm-tie",prefix+"tie");
    await (has("assist")?assisted:tie)({p,touch,cdp,choice,press,shot:tag=>shot(prefix+tag),wait,stage,mo,tap,prefix});
    await p.locator(mo()+":enabled").waitFor();
    await wait(380);await shot(prefix+"tied");
    await expect(previous,"mono-tie");
    await press();await stage("rm-done",prefix+"done");
    await expect(choice);
    if(has("portrait")){
      await press();
      const finder=".fr-finder[data-job=tere]";
      const photo=cmd=>tap(finder+" [data-cmd="+cmd+"]");
      await p.locator(finder+"[data-phase=trip] [data-cmd=primary]:enabled").first().waitFor();
      if(touch)await photo("primary");else await p.keyboard.press("e");
      await p.locator(finder+"[data-phase=frame]").waitFor();
      await p.waitForFunction(kind=>!!__town.g.scene.getObjectByName("Tere / "+kind),choice);
      await wait(860);await shot(prefix+"portrait");
      if(touch)await photo("back");else await p.keyboard.press("q");
      await p.locator(finder+"[data-phase=trip]").waitFor();
      if(touch) {
        await photo("journal");
        await tap(".portfolio [data-task=leave]");
      } else await p.keyboard.press("q");
      await p.waitForFunction(()=>!__town.g.scene.getObjectByName("Tere / mirror")&&!__town.g.scene.getObjectByName("Tere / print"));
    }else if(touch)await press("close");else await p.keyboard.press("q");
    await backOnStreet(prefix+"street");await expect(choice);
  }
  try {
    await p.addInitScript(prior,{seed,locked:has("locked"),guest:has("guest")});
    await load();
    if(has("locked"))await book("");
    else {
      const first=has("print")?"print":"mirror",other=first==="print"?"mirror":"print";
      await play(first,null,"");
      if(has("reload"))await load("reload-reward");
      await expect(first);
      if(has("replay"))await play(other,first,"again-");
      await book("paid-",true);await expect(has("replay")?other:first);
      assert.deepEqual(await receipts(),baseline);
    }
    assert.deepEqual(errors,[],"Unexpected errors");
    assert.deepEqual(issues,[],"Clipped, blocked or undersized controls");
    console.log(name,"passed",measures.length+" frames");
  }catch(error){
    await shot("failure").catch(()=>{});
    console.error(name,measures.at(-1),errors,issues);
    throw error;
  }finally{
    await pedalDown().catch(()=>{});
    await lock?.dispose().catch(()=>{});
    await ctx.close();
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({measures,issues,errors,travel}));
  }
}

async function check(browser,url,cases,out,seed=42,hooks) {
  if(out)mkdirSync(out,{recursive:true});
  for(const name of cases)await run(browser,url,name,out,seed,hooks);
}
module.exports={check};
