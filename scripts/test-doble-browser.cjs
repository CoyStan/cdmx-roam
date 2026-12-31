// Use a single external Playwright browser against the built game. Only
// the five earlier story receipts are seeded. Save, run, print and retake
// all go through the same buttons as a player.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {size}=require("./test-meta-browser.cjs");

function previous({legacy,locked,seed,quota}) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if (quota) {
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v) {
      if (k.startsWith("cdmx-doble-")) throw new DOMException("quota","QuotaExceededError");
      return set.call(this,k,v);
    };
  }
  if (sessionStorage.getItem("before-doble")) return;
  sessionStorage.setItem("before-doble","1");
  const done=["centro","reforma","roma","taxi","night"];
  if (locked) done.pop();
  localStorage.setItem("cdmx-stories-v1",JSON.stringify({seen:true,done}));
  if (!legacy) localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTip:35,bestTime:69}));
}

async function run(b,url,name,out,seed) {
  const [device,...flags]=name.split("-"),touch=device==="phone",has=f=>flags.includes(f);
  assert(["desk","phone"].includes(device)&&flags.every(f=>
    ["assist","small","still","cancel","land","reload","dusk","night","legacy","locked","late","pause","orange",
      "gps","replay","high","quota","first"].includes(f)),"Unknown case "+name);
  const [width,height]=has("land")?[568,320]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height}, route=new URL(url);
  for (const [k,v] of Object.entries({qa:"1",time:has("night")?"noche":has("dusk")?"atardecer":"dia",
    who:touch?"estudiante":"chavo",shirt:has("orange")?"orange":"graphite"})) route.searchParams.set(k,v);
  if (!route.searchParams.has("q")) route.searchParams.set("q",has("high")?"high":touch?"low":"medium");
  const ctx=await b.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",hasTouch:touch,
    isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference",acceptDownloads:true});
  const p=await ctx.newPage(),errors=[],measures=[],overflows=[];
  let baseline,oldLock;
  p.setDefaultTimeout(12000);
  p.on("pageerror",e=>errors.push(e.stack||e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,640));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const file=tag=>join(out,name+"-"+tag+".jpg");
  const wait=ms=>p.waitForTimeout(ms);
  const tap=s=>touch?p.locator(s).tap():p.locator(s).click();
  const button=id=>".mo-live button[data-mo="+id+"]";
  const press=(id="go")=>touch?tap(button(id)):p.keyboard.press(({go:"e",close:"q",nudge:"r",back:"r",next:"b"})[id]);
  const menu=id=>tap(".portfolio [data-monday="+id+"]");
  const previousData=()=>p.evaluate(()=>[localStorage.getItem("cdmx-stories-v1"),localStorage.getItem("cdmx-turno-v1")]);
  async function shot(tag) {
    const m=await p.evaluate(tag=>{
      const {g,info,nav}=window.__town;
      const issues=[];
      for(const node of document.querySelectorAll(".mo-live [data-mo]:enabled,.mo-live .db-zoom,.mo-live a,.db-letter button")) {
        const r=node.getBoundingClientRect();
        if (!r.width||!r.height) continue;
        if (r.width<43.9||r.height<43.9||r.left<-.5||r.right>innerWidth+.5||node.scrollWidth>node.clientWidth+1||
          !node.closest(".db-letter")&&(r.top<-.5||r.bottom>innerHeight+.5||!node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))) {
          issues.push([node.innerText,r.toJSON()]);
        }
      }
      return {tag,stage:document.querySelector(".mo-live")?.dataset.stage,text:document.querySelector(".mo-caption")?.innerText,
        issues,elapsed:document.querySelector(".db-clock b")?.innerText,destination:nav.snapshot.destination?.id,
        time:g.time,lang:g.lang,actor:!!g.selfPortrait,space:!!g.portraitSpace,runner:g.markRun,first:g.firstPerson,
        position:g.focus.toArray(),camera:g.camera.position.toArray(),fov:g.camera.fov,
        calls:info.calls,triangles:info.triangles,ms:info.ms,fps:info.fps,programs:g.renderer.info.programs?.length,
        heap:performance.memory?.usedJSHeapSize,...g.renderer.info.memory};
    },tag);
    if(m.issues.length)overflows.push([tag,m.issues]);
    measures.push(m);
    if (out) await p.screenshot({path:file(tag),quality:86,scale:"css"});
    return m;
  }
  async function stage(id,tag=id,ms=240) {
    await p.locator(".mo-live[data-stage="+id+"]").waitFor({timeout:30000});
    await wait(ms);
    const m=await shot(tag);
    assert.equal(m.stage,id,tag);assert(m.calls>0&&m.triangles>0);
    return m;
  }
  async function start(reload=false) {
    await oldLock?.dispose();
    const opts={waitUntil:"domcontentloaded",timeout:35000};
    if(reload)await p.reload(opts);else await p.goto(route.href,opts);
    await p.waitForFunction(()=>window.__town?.ready&&__town.g.mode==="walk"&&!__town.g.paused,null,{timeout:90000});
    if(has("first")) {await tap(".bar .view"); await p.waitForFunction(()=>__town.g.firstPerson);}
    oldLock=await p.evaluateHandle(()=>__town.g.lock);
    baseline=await previousData();
    await wait(740);await shot(reload?"reloaded":"start");
  }
  async function street(tag) {
    await p.waitForFunction(({lock,fp})=>{
      const {g}=window.__town;
      return !g.paused&&g.lock===lock&&!g.selfPortrait&&!g.markRun&&!g.markChest&&!g.portraitSpace&&g.firstPerson===fp&&
        !g.scene.getObjectByName("Doble turno · Panorámica")&&!document.querySelector(".mo-live,.fr-on,.db-viewer");
    },{lock:oldLock,fp:has("first")});
    await wait(250);await shot(tag);
    assert.deepEqual(await previousData(),baseline,"Story ledger changed");
  }
  async function album(tag) {
    await tap(".bar .pauseb");
    await p.locator(".pause .first").first().waitFor();
    await wait(170);await shot(tag+"-pause");
    if(has("locked")) {
      assert.equal(await p.locator(".pf-return[data-album=true]:visible").count(),0);
      return;
    }
    await tap(".pause .pf-return[data-album=true]");
    await p.locator(".db-letter").waitFor();
    await wait(280);await shot(tag+"-album");
  }
  async function go(gps=false) {
    if (gps) {
      await menu("gps");
      const m=await stage("trip","trip",610);
      assert.equal(m.destination,"story-foto-doble");
      await press("next");
    } else await menu("jump");
    const m=await stage("db-hello","brass",610);
    assert(m.actor&&m.space&&!m.first);
    await wait(1050);await shot("tere");
    await press();await pose();
  }
  async function pose(prefix="") {
    await stage("db-pose",prefix+"pose",570);
    await p.locator(button("go")+":enabled").waitFor();
  }
  async function download(action,tag) {
    const [download]=await Promise.all([p.waitForEvent("download",{timeout:14000}),action()]);
    try {
      const blocks=[]; for await(const b of await download.createReadStream())blocks.push(b);
      const data=Buffer.concat(blocks);assert.deepEqual(size(data),[3000,1960]);
      if (out)writeFileSync(file(tag),data);
    } finally {await download.delete();}
  }
  async function play({late=false,guided=false,prefix=""}={}) {
    if (guided) await press("nudge");
    await press();
    const a=await stage("db-dash",prefix+"run",960);assert(a.runner);
    if(has("pause")&&!prefix) {
      await tap(".bar .pauseb");
      const frozen=await p.locator(".db-clock b").textContent();
      await wait(540);await shot("held");
      assert.equal(await p.locator(".db-clock b").textContent(),frozen);
      await tap(".pause .first.main");
    }
    if(!late) {
      await p.locator(button("go")+":enabled").waitFor();
      if(guided) await wait(6400);
      await shot(prefix+"reach"); await press();
      await p.waitForFunction(()=>__town.g.scene.getObjectByName("Doble turno · Cámara azul")?.visible);
      await wait(350); await shot(prefix+"back");
      await p.locator(button("go")+":enabled").waitFor();
      await shot(prefix+"mark");await press();
    }
    await stage("db-finish",prefix+"finish",400);
    await stage("db-print",prefix+"print",380);
    assert.equal(await p.locator(".db-viewer canvas").count(),1);
    const data=await p.evaluate(()=>document.querySelector(".db-viewer canvas").toDataURL("image/jpeg",.9).split(",")[1]);
    if(out)writeFileSync(file(prefix+"panorama"),Buffer.from(data,"base64"));
    await tap(".db-zoom");await wait(170);await shot(prefix+"left");
    const viewer=p.locator(".db-viewer");
    const box=await viewer.boundingBox(),y=Math.round(box.y+box.height/2);
    const x=Math.round(box.x+box.width*.77),span=Math.round(box.width*.54);
    if(touch) {
      const client=await ctx.newCDPSession(p);
      const move=(type,px)=>client.send("Input.dispatchTouchEvent",{type,touchPoints:px?[{x:px,y}]:[]});
      try {
        await move("touchStart",x);
        for(let f=1;f<=5;f++)await move("touchMove",Math.round(x-span*f/5));
        await move("touchEnd");
      } finally {await client.detach()}
    } else {
      await p.mouse.move(x,y);await p.mouse.down();
      await p.mouse.move(x-span,y,{steps:5});await p.mouse.up();
    }
    const drag=await viewer.evaluate(el=>[el.scrollLeft,el.scrollWidth-el.clientWidth]);
    assert(drag[0]>=Math.min(span,drag[1])*.8,"Drag inside the negative "+drag.join("/"));
    for(let i=0;i<5;i++)await p.keyboard.press("ArrowRight");
    assert(await viewer.evaluate(el=>el.scrollWidth-el.clientWidth-el.scrollLeft<2));
    await shot(prefix+"right");await tap(".db-zoom");
    await download(()=>press(),prefix+"foldout");
    const key=late?"sketch":"sprint";
    if (!has("quota")) {
      const take=await p.evaluate(key=>JSON.parse(localStorage.getItem("cdmx-doble-v1-"+key)),key);
      assert.equal(take.second,!late);assert.equal(take.guided,guided);
      assert.equal(take.ponytail,touch);assert.equal(take.orange,has("orange"));
    }
    await shot(prefix+"done");
  }
  try {
    await p.addInitScript(previous,{legacy:has("legacy"),locked:has("locked"),quota:has("quota"),seed});
    await start();await album("first");
    if(!has("locked")) {
      await go(has("gps"));
      if (has("cancel")) {
        await press();await stage("db-dash","quit");await press("close");await street("cancelled");
        await album("second");await go();
      }
      await play({late:has("late"),guided:has("assist")});
      if (has("replay")) {
        await press("back");await pose("repeat-");await play({late:!has("late"),prefix:"repeat-"});
      }
      await press("close");await street("end");
      if (has("reload"))await start(true);
      await album("saved");
      assert.equal(await p.locator(".db-negative").count(),has("replay")?2:1);
      await download(()=>menu(has("late")?"sketch":"sprint"),"reprint");
    }
    assert.deepEqual(errors,[]);assert.deepEqual(overflows,[]);
    console.log(name,measures.length+" frames, no overflow, ledger intact");
  } catch(e) {
    if(!p.isClosed())await shot("failure").catch(()=>{});
    console.error(name,e.message.slice(0,450),errors.slice(-2),JSON.stringify(overflows.slice(0,3)).slice(0,500));
    throw e;
  } finally {
    if (out)writeFileSync(join(out,name+".json"),JSON.stringify({measures,errors,overflows}));
    await ctx.close();
  }
}
async function check(browser,url,cases,out,seed=42) {
  if (out) mkdirSync(out,{recursive:true});
  for (const name of cases) await run(browser,url,name,out,seed);
}
module.exports={check};
