// A single uninterrupted desktop playthrough. Allow ~24 minutes.
// The QA URL exposes read-only probes and skips the title screen. No fixture
// alters the save, player, traffic, clock, mission or checkpoint state.
"use strict";
const { mkdirSync, appendFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");
const assert = require("node:assert/strict");
const { driver, lap } = require("./atajo-pilot.cjs");
const { controls, frame } = require("./test-night-drive.cjs");
const { race, createPilot } = require("./night-pilot.cjs");

function observe(seed) {
  Math.random = () => (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const meter=window.sessionMeter={playing:0,moving:0,frames:0,distance:0,stalls:0,top:0};
  let last;
  requestAnimationFrame(function tick(t) {
    const g=window.__town?.g;
    if (g && !g.paused && g.mode!=="title" && document.visibilityState==="visible" && last) {
      const dt=Math.min(250,t-last);
      meter.frames++;
      meter.playing+=dt;
      if (t-last>100) meter.stalls++;
      const v=g.speed;
      if (v>1) meter.moving+=dt;
      meter.distance+=v*dt*.001;
      meter.top=Math.max(meter.top,v*3.6);
    }
    last=t;
    requestAnimationFrame(tick);
  });
}

function inspect() {
  const {g,info,fleet} = window.__town;
  const materials=new Set();
  let meshes=0;
  g.scene.traverse(obj=>{
    if (obj.isMesh) meshes++;
    if (obj.material) {
      if (Array.isArray(obj.material)) for (const m of obj.material) materials.add(m);
      else materials.add(obj.material);
    }
  });
  const vehicles={};
  for (const c of fleet.cars) {
    const key=c.tag||c.state;
    vehicles[key]=(vehicles[key]||0)+1;
  }
  return {
    origin:performance.timeOrigin,...window.sessionMeter,
    chunks:g.chunks.list.size,meshes,materials:materials.size,...g.renderer.info.memory,
    programs:g.renderer.info.programs?.length,calls:info.calls,triangles:info.triangles,
    vehicles,players:[...fleet.cars].filter(c=>c.state==="player").length,
    owned:[...fleet.cars].filter(c=>c.own).length,mode:g.mode,vehicle:g.vehicle,
    hasPilot:!!fleet.pilot,paused:g.paused,phase:document.querySelector(".aj")?.dataset.phase,
    contexts:g.renderer.getContext().isContextLost(),sound:g.soundBus?.()?.context.state,
  };
}

async function session(browser,url,out,seed,smoke) {
  const ctx=await browser.newContext({locale:"en-US",viewport:{width:1280,height:720}});
  const p=await ctx.newPage(), cdp=await ctx.newCDPSession(p);
  const d=await driver(p,false), {click,key,wait,set}=d;
  p.setDefaultTimeout(12000);
  const audio=new Map();
  cdp.on("WebAudio.audioNodeCreated",({node})=>audio.set(node.nodeId,node.nodeType));
  cdp.on("WebAudio.audioNodeWillBeDestroyed",e=>audio.delete(e.nodeId));
  const audioSupport=await cdp.send("WebAudio.enable").then(()=>true,()=>false);
  const errors=[],warnings=[],samples=[],laps=[],events=[],misses=[];
  const started=Date.now();
  const report={seed,smoke,errors,warnings,samples,laps,events,misses,audioSupport};
  const file=tag=>join(out,"session-"+tag);
  const save=()=>{if (out) writeFileSync(file("report.json"),JSON.stringify(report,null,1));};
  function log(note,detail) {
    const t=(Date.now()-started)*.001;
    events.push({t,note,detail});
    const text=Math.round(t)+"s "+note+" "+(detail??"");
    console.log(text);
    if (out) appendFileSync(file("events.log"),text+"\n");
  }
  const shot=async tag=>{if (out) await p.screenshot({path:file(tag+".jpg"),quality:82,timeout:5000});};
  const at=selector=>p.locator(selector).waitFor({timeout:24000});
  const when=(fn,timeout=22000)=>p.waitForFunction(fn,null,{timeout});
  const free=()=>when(()=>!window.__town.g.paused&&!document.querySelector(".pt,.fr-finder,.aj,.sheet:not([hidden])"));
  const read=k=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)||"null"),k);
  async function sample(tag,collect=false) {
    // Collect only when stationary. Heap comparisons use like-for-like
    // checkpoints. Timing runs use separate pages without this probe.
    if (collect) {
      await wait(550);
      await cdp.send("HeapProfiler.collectGarbage");
      await wait(260);
    }
    const heap=await cdp.send("Runtime.getHeapUsage");
    const dom=await cdp.send("Memory.getDOMCounters");
    const data=await p.evaluate(inspect);
    const types={};
    for (const t of audio.values()) types[t]=(types[t]||0)+1;
    const entry={tag,collect,heapMiB:+(heap.usedSize/1048576).toFixed(1),
      ...dom,...data,audio:audio.size,types};
    samples.push(entry);
    log(tag,[Math.round(data.playing/1000)+"s",entry.heapMiB+" MiB",data.materials+" mats",
      dom.jsEventListeners+" listeners",audio.size+" sounds",data.textures+" textures"].join(" · "));
    save();
    assert.equal(data.origin,samples[0].origin,"Unexpected reload");
    assert(!data.contexts,"Lost WebGL context");
    assert(data.players<=1);
    assert.deepEqual(errors,[]);
    return entry;
  }
  p.on("pageerror",e=>errors.push(String(e)));
  p.on("console",m=>{
    if (m.type()==="error") errors.push(m.text().slice(0,420));
    if (m.type()==="warning" && warnings.length<30) warnings.push(m.text().slice(0,240));
  });
  p.on("response",r=>{if (r.status()>=400) errors.push(r.status()+" "+r.url());});

  async function delivery(again=false) {
    log("Primer Turno",again?"replay":"first ride");
    await key("Escape");
    if (again) {
      if (!await p.locator(".pt-log").evaluate(b=>b.open)) await click(".pt-log summary");
      await click(".pt-replay");
    } else await click(".pause .pt-start");
    const stage=s=>at(".pt[data-stage="+s+"]");
    await stage("start");
    await wait(720);
    if (again) { await key("v"); await wait(480); }
    await set("w");
    let turns=0,reset=0,tap=0,braked=0,handed=false;
    const start=Date.now();
    while (Date.now()-start<132000) {
      const {hint,x,z,v,paused,lost}=await p.evaluate(()=>{
        const {g}=window.__town,pt=document.querySelector(".pt");
        return {hint:pt?.dataset.hint,x:g.focus.x,z:g.focus.z,v:g.speed,paused:g.paused,
          lost:!!pt?.querySelector("[data-action=reset]:not([hidden])")};
      });
      const t=Date.now()-start;
      assert(!paused);
      if (hint==="deliver") {
        await set();await wait(280);
        await key("e");handed=true;break;
      }
      if (tap && t-tap>390) {await set("w");tap=0;}
      if ((hint==="right"||hint==="left") && !tap) {
        await set("w",hint==="right"?"d":"a");
        tap=t;
        turns++;
      }
      if (hint==="brake" && !braked && Math.hypot(x-801.9,z-957.18)<v*v/25+10.1) {
        await set("s");braked=t;
      }
      if (braked && v<.45 && t-braked>850) {await set("w");braked=0;}
      if (lost && t>3000) {
        log("Returning to delivery route",x+","+z);
        assert(++reset<=2);
        await set();await key("z");await wait(850);
        await set("w");braked=tap=0;
      }
      await wait(85);
    }
    assert(handed);
    await stage("paid");await key("e");await stage("photo");
    await wait(430);await key("e");await stage("lead");await wait(350);
    const data=await read("cdmx-turno-v1");
    assert(Number.isFinite(data.paid)&&data.paid>=85);
    assert(await p.evaluate(()=>localStorage.getItem("cdmx-turno-foto-v1")?.startsWith("data:image/jpeg;")));
    log("Luz portrait",JSON.stringify({turns,reset,...data}));
    await shot("luz-"+data.runs);
    await key(data.runs===1 ? "q" : "z");await free();
    if (data.runs===1) {
      await p.locator(".aj-invite").waitFor({timeout:3000});
      await wait(490);
      await shot("luz-offer");
    } else assert(!await p.locator(".aj-invite").isVisible(), "Race offer obscured a chosen route");
    if ((await d.read()).first) await key("v");
    await wait(700);
    await sample("After delivery "+data.runs);
  }

  async function assignment(id) {
    log("Foto Roma",id);
    await key("Escape");await click(".pause .pt-portfolio");
    const task=job=>click(".portfolio [data-task="+job+"]");
    const phase=label=>at(".fr-finder[data-job="+id+"][data-phase="+label+"]");
    const ready=()=>at(".fr-finder [data-cmd=primary]:enabled");
    await at(".fr-tile[data-page="+id+"][aria-current=true]");
    await task("near");await phase("trip");await ready();
    await when(()=>{const cover=document.querySelector("#ui > .fade");
      return !window.__town.g.paused && (!cover || Number(getComputedStyle(cover).opacity)<.02);});
    await key("e");await phase("frame");await ready();
    await key("a");await ready();
    await at(".fr-finder[data-focus=ready] .fr-focus:visible");
    await key("e");await phase("review");
    const proof=await p.locator(".fr-negative img").getAttribute("src");
    assert(proof?.startsWith("data:image/jpeg;base64,/9j/"));
    await shot("proof-"+id);
    await key("e");await phase("sent");
    const page=(await read("cdmx-fotoroma-v1")).pages[id];
    assert(page?.revision);
    assert(await p.evaluate(({id,proof,revision})=>localStorage.getItem("cdmx-fotoroma-v1-"+id)===revision+"|"+proof,
      {id,proof,revision:page.revision}));
    await key("e");await at(".portfolio .fr-roll");await click(".portfolio .fr-close");await free();
    await sample("After "+id);
  }

  async function night(alternate) {
    log("Photo finish",alternate?"Belisario":"Tacuba");
    const {road}=await race(alternate),pilot=createPilot(road);
    await key("Escape");
    const menu=p.locator(".pause .ms-menu");
    if (await menu.getAttribute("open")===null) await menu.locator("summary").click();
    await menu.locator("button").filter({hasText:/Zócalo/i}).click();
    const action=s=>p.locator(".ms:not([hidden])[data-state="+s+"] .ms-act");
    await action("offer").click({timeout:30000});
    await action("opening").click({timeout:30000});
    await action("play").filter({hasText:"Belisario"}).waitFor();
    if (alternate) await action("play").click();
    const drive=await controls(ctx,p,false);
    const end=Date.now()+490000;
    let prev,gate,stops=0,lastSample=-Infinity;
    const progress=[];
    let rival;
    const saveNight=()=>{if(out)writeFileSync(file((alternate?"belisario":"tacuba")+"-trace.json"),JSON.stringify(progress));};
    try {
      while (Date.now()<end) {
        const f=await p.evaluate(frame);
        if (f.state==="won") break;
        if (f.state==="failed") {
          await shot("night-fail");
          throw Error("Night race abandoned or timed out "+f.copy);
        }
        if (f.id && f.id!==gate) {
          log("Gate "+(++stops),f.name);
          gate=f.id;
          saveNight();
        }
        if (f.now-lastSample>=1000) {
          lastSample=f.now;
          const {now,x,z,speed,competitor,objective,turn}=f;
          progress.push({now,x,z,speed,competitor,objective,turn});
          if (competitor) {
            if (!rival || Math.hypot(rival.x-competitor.x,rival.z-competitor.z)>1) rival={now,...competitor};
            if (now-rival.now>10000 && !rival.logged) {
              log("Luz stopped for 10 seconds",JSON.stringify(competitor));
              rival.logged=true;
            }
          }
        }
        const u=pilot({...f,dt:Math.min(.15,(f.now-(prev??f.now-33))/1000)});
        prev=f.now;
        await drive(u.steer,u.pedal,f);
      }
    } finally {saveNight();await drive();}
    await action("won").waitFor();await shot(alternate?"belisario":"tacuba");
    const story=await read("cdmx-stories-v1");
    assert(story.done.includes("night") && story.records.bestTime>0);
    await action("won").click();
    await when(()=>window.__town.g.time==="dia"&&!document.querySelector(".ms:not([hidden])[data-state=won]"));
    await free();
    await sample("After night race",true);
  }

  async function driveBlock(label) {
    await free();
    log("Free drive",label);
    await key("F2");await at("#ui.quiet-roam");
    if ((await p.evaluate(()=>window.__town.g.mode))==="walk") {
      await key("e");
      await when(()=>window.__town.g.mode==="drive",3500);
    }
    const here=await d.read();
    await set("w");await wait(1120);await set("w","a");await wait(160);
    await set("w");await wait(740);await set("w","d");await wait(170);
    await set("w");await wait(760);await set("s");await wait(520);await set();
    const moved=await d.read();
    assert(Math.hypot(moved.x-here.x,moved.z-here.z)>2,"Car never left its bay");
    await shot("block-"+label);
    await key("F2");await wait(450);
    await sample("Free drive "+label);
  }
  async function start() {
    const t=await d.grid("j");
    await wait(520);
    const row=await d.read();
    assert.equal(row.timer,"0:00.00");
    assert.equal(row.v,0);
    log("Grid",t+" ms");
  }
  async function repeat(n) {
    const before=await sample("Grid before "+n,true);
    let longest=0;
    for(let i=0;i<n;i++) {
      await set("w",i%2?"a":"d");await wait(360);
      longest=Math.max(longest,await d.retry());
      await wait(120);
      const r=await d.read();
      assert(!r.paused && r.v===0 && r.timer==="0:00.00" && r.phase==="grid");
      assert(await p.evaluate(()=>{
        const {x,y,gas,brake,handbrake}=window.__town.g.input;
        return !x && !y && !gas && !brake && !handbrake;
      }));
    }
    assert(longest<2000);
    log("Slowest rematch",longest+" ms");
    const after=await sample("Grid after "+n,true);
    assert.equal(after.players,1);
    assert.equal(before.vehicles["atajo-luz"],1);
    assert.equal(after.vehicles["atajo-luz"],1);
    assert(after.owned<=before.owned+1,"Retry spawned more cars");
    assert(after.jsEventListeners<before.jsEventListeners+28,"Listeners grew during retries");
  }
  async function challenge(branch,max,fp=false) {
    if ((await d.read()).first!==fp) {await key("v");await wait(320);}
    for(let i=0;i<3;i++) {
      try {
        const result=await lap(d,branch,{max});
        const words=await p.locator(".aj-result").innerText();
        laps.push({branch,max,fp,...result,words});
        log("Lap "+branch,words.split("\n").slice(0,3).join(" · "));
        if (laps.length<=3) await shot("race-"+laps.length);
        await sample("Finish "+laps.length);
        return;
      } catch (error) {
        if(!/Missed a gate|Race timeout|Passed finish/.test(error.message)||i===2) throw error;
        log("Pilot needs a retry",error.message);
        misses.push(error.message);
        await shot("miss-"+misses.length);
        await d.retry();await wait(400);max=30;
      }
    }
  }

  try {
    await p.addInitScript(observe,seed);
    const where=new URL(url);
    where.searchParams.set("qa","1");where.searchParams.set("time","dia");
    where.searchParams.set("q","medium");
    await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:40000});
    await when(()=>window.__town?.ready,110000);
    await wait(1200);
    await sample("Opening");
    assert.equal(await read("cdmx-turno-v1"),null);
    await driveBlock("bakery");
    await delivery();
    await assignment("vera");
    await start();
    await repeat(12);
    await challenge("cut",33);
    await d.retry();await challenge("avenue",29,true);
    await d.leave();await free();
    assert.equal((await sample("After the challenge",true)).hasPilot,false);
    if (!smoke) {
      await night(false);
      await assignment("lola");
      await delivery(true);
      await start();
      await repeat(20);
      await challenge("avenue",35);
      await d.leave();await free();
      await driveBlock("Orizaba");
      await assignment("tere");
      await night(true);
      // Alternate both roads, change cameras, experiment with throttle and
      // rematch across repeated route changes until 20 minutes of active play.
      await start();
      const runs=[[26,"avenue"],[29,"cut"],[35,"cut"],[34,"avenue"],[23,"avenue"],[31,"cut"]];
      for (let n=0;;n++) {
        assert(n<20,"Time source did not progress");
        const [speed,branch]=runs[n%runs.length];
        await challenge(branch,speed,n%3===1);
        if (samples.at(-1).playing>=1200000) break;
        await d.retry();
      }
      await d.leave();await free();
      const shifted=await read("cdmx-turno-v1");
      assert.equal(shifted.runs,2);
      assert(shifted.paid<=240 && shifted.paid>=170,"Unexpected duplication");
      const book=await read("cdmx-fotoroma-v1");
      for(const id of ["vera","lola","tere"]) assert(book.pages[id]?.revision);
      assert((await read("cdmx-stories-v1")).done.includes("night"));
    }
    await start();await repeat(10);await d.leave();await free();await wait(740);
    const end=await sample("Final free roam",true);
    assert(!end.vehicles["atajo-luz"] && !end.vehicles["atajo-market"]);
    assert.equal(end.hasPilot,false);
    assert(!end.paused && !end.phase && end.mode==="drive");
    assert.equal(end.players,1);
    if(!smoke)assert(end.playing>=1200000 && end.moving>=850000);
    await shot("final");
    assert.deepEqual(errors,[]);
    log("PASS",Math.round(end.playing*.001)+"s of active play");
    report.success=true;
  } catch(e) {
    report.failure=e.stack;
    log("FAILED",e.message);
    await set().catch(()=>{});
    await shot("failed").catch(()=>{});
    throw e;
  } finally {
    save();
    await d.close().catch(()=>{});
    await ctx.close();
  }
}

async function check(browser,url,suite=["mixed"],out,seed=29) {
  if(out) mkdirSync(out,{recursive:true});
  assert(suite.length===1 && ["mixed","smoke"].includes(suite[0]));
  await session(browser,url,out,seed,suite[0]==="smoke");
}
module.exports={check};
if (require.main===module) {
  const {values}=parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},seed:{type:"string"},smoke:{type:"boolean"}}});
  (async()=>{
    const {chromium}=require("playwright-core");
    const browser=await chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try {await check(browser,values.url,[values.smoke?"smoke":"mixed"],values.out,Number(values.seed??29));}
    finally {await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
