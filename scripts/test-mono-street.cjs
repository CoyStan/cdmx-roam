// One page on the caller's Chromium. Seed the earlier photos, then
// approach the real character. Only QA travel and GPS relocate the player.
// Keyboard and touch take the invitations, accept the chase and leave.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");

const lola={x:-56.9,z:45.34,heading:1.76};
const tere={x:2771.1,z:-798.86,heading:-2.93};
const approach={x:-68.2,z:48.92,heading:1.81};
const chase={x:-42,z:26,heading:2};
const far={x:-133,z:84,heading:1.85};
const nico={x:2722,z:-847,heading:.44};
const invite="#ui .mono-door[data-street=mono]:not([hidden])";
const oldOffer=".ms[data-story=reforma][data-state=offer]:not([hidden])";

function seedStreet({seed,flags}) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const has=flag=>flags.includes(flag);
  const store=(key,data)=>localStorage.setItem("cdmx-"+key+"-v1",JSON.stringify(data));
  if(!has("old"))store("turno",{runs:1,bestTip:35,bestTime:68,paid:120});
  const pages={vera:{revision:"vera-1",pick:0,best:true}};
  if(!has("locked"))pages.lola={revision:"lola-1",pick:1,best:false};
  store("fotoroma",{pages});
  store("stories",{seen:true,done:has("past")?["roma","reforma"]:["roma"],records:{bestTip:61}});
  if(has("cab"))store("lazo",{rev:1,leg:"mono-cab",cab:0});
  if(has("tie"))store("lazo",{rev:2,leg:"mono-tie",cab:1});
  if(has("done"))store("lazo",{rev:3,leg:"mono",cab:1,mark:"print"});
}

function saves() {
  return Object.fromEntries(Object.entries(localStorage).filter(([k])=>
    /^cdmx-(turno|stories|lazo|fotoroma|fotoroma-wallet|visita|aguas)-v1/.test(k)));
}

// Track the actual resources held by each actor, including the unlabelled
// root of Pétalo's sample ribbon and the single-instance foot shadow. Street
// geometry streams around us, so a global geometry count is unreliable.
function watchArt() {
  const {scene}=window.__town.g,roots=[],assets=new Map();
  function watch(asset,name) {
    if(!asset||assets.has(asset))return;
    assets.set(asset,name);
    asset.addEventListener("dispose",()=>assets.delete(asset));
  }
  for(const node of scene.children) {
    let name=node.name;
    if(name==="Calle · sombra de contacto") {
      const a=node.instanceMatrix.array;
      if(Math.hypot(a[12]+51.49,a[14]-44.32)>.05&&Math.hypot(a[12]-2770.45,a[14]+801.85)>.05)continue;
    } else if(name!=="Lola · Pétalo"&&!name.startsWith("Tere / ")) {
      if(!node.children.some(child=>child.name.startsWith("El moñito · ")))continue;
      name="Pétalo · lazo";
    }
    roots.push({node,name});
    node.traverse(o=>{
      if(!o.isMesh)return;
      watch(o.geometry,name+" geometry");
      watch(o.material,name+" material");
      if(o.name.startsWith("El moñito · "))watch(o.material.map,name+" cloth");
      if(o.parent?.name==="Para Tere, de Lola")watch(o.material.map,name+" print");
    });
  }
  return {names:roots.map(r=>r.name),state:()=>({
    attached:roots.filter(r=>r.node.parent).map(r=>r.name),undisposed:[...assets.values()],
  })};
}

function inspect(tag) {
  const {g,nav,info}=window.__town,ui=document.querySelector("#ui");
  const sel=".pill[data-street]:not([hidden])",door=ui.querySelector(".mono-door:not([hidden])");
  const ms=ui.querySelector(".ms:not([hidden])"),live=ui.querySelector(".mo-live");
  const count=Math.min(g.quality.mobile?40:128,g.quality.pedestrians);
  const slot=count+(g.quality.mobile||g.quality.tier==="low"?0:2)+2;
  const actor=!!g.scene.getObjectByName("crowd")?.getVisibleAt(slot);
  const balloon=g.scene.children.filter(o=>o.name==="Lola · Pétalo");
  const discs=g.collider.dynamic;
  const contacts=discs.filter(c=>c.r===.37 && (Math.hypot(c.x+51.49,c.z-44.32)<.02 ||
    Math.hypot(c.x-2770.45,c.z+801.85)<.02));
  const bad=[];
  if(door&&!g.paused) {
    const r=door.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    if(r.width<43.9||r.height<43.9||r.x<-.5||r.right>innerWidth+.5||r.y<-.5||r.bottom>innerHeight+.5||
      !door.contains(hit)||door.scrollWidth>door.clientWidth+2)bad.push([r.toJSON(),hit?.className]);
    if(ms||ui.querySelectorAll(sel).length!==1)bad.push("Competing invitations");
  }
  return {tag,at:performance.now(),lang:g.lang,mode:g.mode,skin:ui.className,position:g.focus.toArray(),
    camera:g.camera.position.toArray(),vehicle:g.vehicle,story:ms?.dataset.story,state:ms?.dataset.state,
    caption:door?.innerText,stage:live?.dataset.stage,leg:live?.dataset.mono,claim:!!g.lolaAtCurb,
    actor,petals:balloon.length,contacts:contacts.length,portraits:!!g.portraitSpace,
    cabs:new Set(discs.filter(c=>c.owner?.tag==="foto-roma").map(c=>c.owner)).size,
    destination:nav.snapshot.destination?.id,route:nav.snapshot.remainingM,
    calls:info.calls,triangles:info.triangles,fps:info.fps,...g.renderer.info.memory,bad};
}

async function run(browser,url,name,out,seed) {
  const [device,...flags]=name.split("-"),has=f=>flags.includes(f),touch=device==="phone";
  assert(["desk","phone"].includes(device)&&flags.every(f=>[
    "small","land","low","high","night","still","old","past","priority","cab","tie","done","locked","stale",
  ].includes(f))&&[["small","land"],["low","high"],["priority","cab","tie","locked","done","stale"]]
    .every(group=>group.filter(has).length<=1),"Unknown or conflicting case "+name);
  const tie=has("tie"),cab=has("cab"),place=tie?tere:has("priority")?approach:lola;
  const [width,height]=has("land")?[568,320]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height},where=new URL(url);
  for(const k of ["cam","only","turno"])where.searchParams.delete(k);
  where.searchParams.set("qa","1");
  where.searchParams.set("at",[place.x,place.z,place.heading].join(","));
  where.searchParams.set("time",has("night")?"noche":"dia");
  where.searchParams.set("q",has("high")?"high":touch||has("low")?"low":"medium");
  const ctx=await browser.newContext({viewport,screen:viewport,hasTouch:touch,isMobile:touch,
    locale:touch?"es-MX":"en-US",deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference"});
  const p=await ctx.newPage(),frames=[],issues=[],errors=[],art=[];
  let baseline,lock,watch;
  const wait=ms=>p.waitForTimeout(ms),tap=selector=>touch?p.locator(selector).tap():p.locator(selector).click();
  p.setDefaultTimeout(19000);
  p.on("pageerror",e=>errors.push(e.stack||e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,400));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  async function shot(tag) {
    const frame=await p.evaluate(inspect,tag);
    frames.push(frame);
    if(frame.bad.length)issues.push([tag,frame.bad]);
    if(out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),scale:"css",quality:84});
    return frame;
  }
  async function observe(tag) {
    watch=await p.evaluateHandle(watchArt);
    const names=await watch.evaluate(w=>w.names);
    art.push({tag,names});
    assert.equal(names.filter(s=>s==="Calle · sombra de contacto").length,1,"Expected one actor shadow");
    assert.equal(names.filter(s=>s==="Lola · Pétalo").length,tie?0:1,"Missing or duplicate balloon");
    assert.equal(names.filter(s=>s.startsWith("Tere / ")).length,tag==="conversation"?2:0);
  }
  async function released() {
    const state=await watch.evaluate(w=>w.state());
    art.at(-1).after=state;
    await watch.dispose();watch=undefined;
    assert.deepEqual(state,{attached:[],undisposed:[]},"Geometry or material leak after "+art.at(-1).tag);
  }
  async function unchanged() {
    assert.deepEqual(await p.evaluate(saves),baseline,"Unexpected change to saved jobs");
  }
  async function move(point) {
    await p.evaluate(point=>window.__town.g.emit("teleport",{...point,id:"qa-curb",onFoot:true,
      es:"Banqueta",en:"Sidewalk",sub:""}),point);
    await p.waitForFunction(({x,z})=>{
      const {g}=window.__town;
      return g.mode==="walk"&&Math.hypot(g.focus.x-x,g.focus.z-z)<8&&g.canRecover?.();
    },point,{timeout:41000});
    await wait(540);
  }
  async function free() {
    await p.waitForFunction(lock=>{
      const {g}=window.__town;
      return g.lock===lock&&!g.paused&&!g.photo&&!g.missionDrive&&!g.portraitSpace&&!g.audienceSpace&&
        !g.collider.dynamic.some(d=>d.owner?.tag==="foto-roma")&&g.canRecover?.()&&
        !document.querySelector(".mo-live,.rm-slip,.vm-cab,.mo-on,.mo-lock");
    },lock);
  }
  async function legacy() {
    await p.locator(oldOffer).waitFor();
    if(has("priority")) {
      await p.evaluate(point=>window.__town.nav.setDestination({...point,id:"story-reforma",name:"Lola · Reforma"}),chase);
      await p.waitForFunction(()=>window.__town.nav.snapshot.destination?.id==="story-reforma");
    }
    const before=await shot("balloon-offer");
    assert(!before.caption&&!before.claim);
    if(has("priority"))assert.equal(before.destination,"story-reforma");
    if(touch)await tap(oldOffer+" .ms-act");else await p.keyboard.press("Enter");
    await p.locator(".ms[data-story=reforma][data-state=opening]").waitFor();
    await wait(280);
    const opening=await shot("balloon-chase");
    assert(!opening.caption&&!opening.claim&&!opening.petals,"Street invitation persisted over the chase");
    await tap(".bar .pauseb");
    if(!await p.locator(".pause .ms-menu[open]").count())await tap(".pause .ms-menu summary");
    await tap(".pause .ms-menu > button:last-child");
    await free();
    await unchanged();
  }
  async function curb(tag) {
    await p.locator(invite).waitFor({timeout:38000});
    await wait(360);
    const frame=await shot(tag);
    assert(frame.actor&&frame.mode==="walk"&&!frame.portraits&&!frame.stage&&!frame.cabs);
    assert.equal(frame.claim,!tie);
    assert.equal(frame.contacts,1,"Missing or duplicated pedestrian contact");
    assert.equal(frame.petals,tie?0:1);
    assert.equal(frame.lang,touch?"es":"en");
    assert.match(frame.caption,tie?/Tere/:/Lola/);
    assert.equal(await p.locator(invite).getAttribute("aria-keyshortcuts"),"Z");
    await unchanged();
    await observe(tag);
  }
  async function inactive(tag) {
    await wait(670);
    const frame=await shot(tag);
    assert(!frame.caption&&!frame.claim&&!frame.petals&&!frame.actor&&!frame.contacts&&!frame.stage&&!frame.cabs,
      "Street actor or mission state survived "+tag);
    await unchanged();
    return frame;
  }
  async function talk() {
    // Preserve the player's own destination through the optional favour.
    await p.evaluate(()=>window.__town.nav.setDestination({id:"foto-roma",name:"Foto Roma",x:890.26,z:1217.34}));
    await curb("curb");
    if(!touch) {
      await p.keyboard.press("Shift+z");
      assert(await p.locator(invite).isVisible(),"A modified Z started the scene");
    }
    if(touch)await tap(invite);else await p.keyboard.press("z");
    const stage=tie?"rm-tere":cab?"cab":"rm-lola";
    await p.locator(".mo-live[data-stage="+stage+"]").waitFor({timeout:46000});
    if(cab)await p.waitForFunction(()=>window.__town.nav.snapshot.destination?.id==="story-foto-taxi-mono");
    await wait(510);
    const frame=await shot("conversation");
    assert(!frame.claim&&!frame.caption&&!frame.story,"Two jobs visible at once");
    assert.equal(frame.leg,tie?"mono-tie":cab?"mono-cab":"mono");
    assert.equal((await p.locator(".rm-slip").count()),0,"A walk-up should skip the dispatch menu");
    await unchanged();await released();
    if(cab) {
      assert.equal(frame.vehicle,"taxi_rosa");
      assert(Math.abs(frame.position[0]+61.81)<2.7,"Wrong cab after a checkpoint");
      if(touch)await tap(".vm-cab [data-cab=book]");else await p.keyboard.press("b");
      await tap(".rm-slip [data-monday=leave]");
    } else {
      assert(frame.actor&&frame.portraits);
      await observe("conversation");
      if(touch)await tap(".mo-live [data-mo=close]");else await p.keyboard.press("q");
    }
    await free();
    if(!cab)await released();
    assert.equal(await p.evaluate(()=>window.__town.nav.snapshot.destination?.id),"foto-roma","Lost custom GPS");
    await unchanged();
    if(!cab)await curb("return");
    await move(tie?nico:far);
    if(!cab)await released();
    await inactive("away");
    if(tie)await p.locator(".ms[data-story=centro][data-state=offer]:not([hidden])").waitFor();
    if(!tie&&!has("priority")&&!cab) {
      await move(chase);
      await legacy();
    }
  }

  try {
    await p.addInitScript(seedStreet,{seed,flags});
    await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:41000});
    await p.waitForFunction(()=>window.__town?.ready&&window.__town.g.mode==="walk"&&!window.__town.g.paused,
      null,{timeout:100000});
    lock=await p.evaluateHandle(()=>window.__town.g.lock);
    baseline=await p.evaluate(saves);
    await wait(540);
    if(has("priority")) {await legacy();await move(lola);}
    if(has("stale")) {
      await curb("before-stale");
      // Simulate another tab's completion without launching another world.
      const next=JSON.stringify({rev:4,leg:"mono",cab:0,mark:"mirror"});
      await p.evaluate(newValue=>{
        const key="cdmx-lazo-v1",oldValue=localStorage.getItem(key);
        localStorage.setItem(key,newValue);
        dispatchEvent(new StorageEvent("storage",{key,newValue,oldValue,storageArea:localStorage}));
      },next);
      baseline["cdmx-lazo-v1"]=next;
      await released();
    }
    if(has("done")||has("locked")||has("stale")) {
      await p.locator(oldOffer).waitFor();
      await p.keyboard.press("z");
      const f=await inactive("ineligible");
      assert.equal(f.story,"reforma");
    } else await talk();
    assert.deepEqual(issues,[],"Clipped invitation or competing offers");
    assert.deepEqual(errors,[],"Street encounter browser errors");
    console.log(name,"PASS El moñito on foot",frames.length+" frames",art.length+" sets released");
  } catch(error) {
    await shot("failure").catch(()=>{});
    console.error(name,error.message.slice(0,450),frames.at(-1),art,issues,errors);
    throw error;
  } finally {
    await watch?.dispose().catch(()=>{});
    await lock?.dispose().catch(()=>{});
    await ctx.close();
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({name,seed,frames,art,errors,issues}));
  }
}

async function check(browser,url,cases=["desk-priority","phone-small","desk-cab","phone-land-tie","desk-stale"],out,seed=42) {
  if(out)mkdirSync(out,{recursive:true});
  for(const name of cases)await run(browser,url,name,out,seed);
}
module.exports={check};
