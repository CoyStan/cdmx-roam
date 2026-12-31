// Starts with the same complete family visit as the night epilogue.
// Every step after that uses the public controls in a real WebGL browser.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {earlier,size}=require("./test-meta-browser.cjs");
const prefix="cdmx-pie-v1-", shelf="Foto Roma · El primer ejemplar";
const arrow={left:"a",right:"d",up:"w",down:"s"};

async function run(b,url,name,out,seed) {
  const [device,...flags]=name.split("-"), has=flag=>flags.includes(flag);
  const touch=device==="phone", small=has("small"), calm=has("still"), silent=calm||has("mute");
  const [width,height]=has("land")?[844,390]:small?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height}, page=new URL(url), time=has("night")?"noche":"atardecer";
  page.searchParams.set("qa","1"); page.searchParams.set("time",time);
  const ctx=await b.newContext({viewport,screen:viewport,hasTouch:touch,isMobile:touch,
    deviceScaleFactor:touch?2:1,locale:touch?"es-MX":"en-US",reducedMotion:calm?"reduce":"no-preference",
    acceptDownloads:true});
  const p=await ctx.newPage(), errors=[], measures=[];
  p.setDefaultTimeout(12500);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",e=>{if(e.type()==="error")errors.push(e.text().slice(0,580));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const file=tag=>out&&join(out,name+"-"+tag+".jpg");
  const wait=ms=>p.waitForTimeout(ms);
  const tap=selector=>touch?p.locator(selector).tap():p.locator(selector).click();
  const button=(act="go")=>".mo-live button[data-mo="+act+"]";
  const key=(k="e",a="go")=>touch?tap(button(a)):p.keyboard.press(k);
  const read=k=>p.evaluate(k=>localStorage.getItem(k),prefix+k);
  const part=k=>".portfolio [data-part="+k+"]";
  const saved=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
    .filter(([k])=>/^cdmx-(stories|turno|fotoroma|lunes|azul|visita|meta|time)(-|$)/.test(k))));
  async function shot(tag) {
    measures.push(await p.evaluate(tag=>{
      const {g,info}=window.__town;
      return {tag,stage:document.querySelector(".mo-live")?.dataset.stage,time:g.time,language:g.lang,
        actor:!!g.selfPortrait,position:g.focus.toArray(),camera:g.camera.position.toArray(),fov:g.camera.fov,
        calls:info.calls,triangles:info.triangles,heap:performance.memory?.usedJSHeapSize,...g.renderer.info.memory};
    },tag));
    if(out)await p.screenshot({path:file(tag),quality:90,scale:"css"});
  }
  async function stage(id,tag=id,ms=410) {
    await p.locator(".mo-live[data-stage="+id+"]").waitFor({timeout:35000});
    await wait(ms);await shot(tag);
    const blocked=await p.locator(".mo-live [data-mo]:enabled:visible").evaluateAll(nodes=>nodes.filter(b=>{
      const r=b.getBoundingClientRect();
      return !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(b=>b.dataset.mo));
    assert.deepEqual(blocked,[],"Blocked control in "+tag+" "+blocked);
  }
  async function start(reload=false) {
    const opts={waitUntil:"domcontentloaded",timeout:35000};
    if(reload)await p.reload(opts); else await p.goto(page.href,opts);
    await p.waitForFunction(()=>window.__town?.ready,null,{timeout:90000});
    await p.waitForFunction(()=>window.__town.g.mode==="walk"&&!window.__town.g.paused);
    await wait(370);
  }
  async function book(id,balance=1395,again=false) {
    await tap(".bar .pauseb");await tap(".pause .pt-portfolio");
    await p.locator(".portfolio [data-page=studio][aria-current=true]").waitFor({timeout:19000});
    assert.equal((await p.locator(".portfolio .fr-wallet").innerText()).split("$").pop(),String(balance));
    await shot("book-"+id);
    await tap(".portfolio [data-task=pie]");
    await p.locator(part(id)+"[aria-current=true]").waitFor();
    if(id==="market")assert(await p.locator(part("baile")).isDisabled());
    await shot("menu-"+id);
    if(again) {await tap(part("issue"));await p.locator(part("issue")+"[aria-current=true]").waitFor();}
    await tap(".portfolio [data-monday=jump]");
  }
  async function street(tag) {
    await p.waitForFunction(time=>{
      const {g}=window.__town;
      return !g.paused && !g.selfPortrait && g.time===time && g.mode==="walk" &&
        !g.portraitSpace && !g.photo && !document.querySelector(".mo-live,.mo-lock,.mo-on,.fr-on") &&
        !g.scene.getObjectByName("Mesa de luz · Segunda Toma") && !g.scene.getObjectByName("Banqueta · Prueba de imprenta");
    },time);
    await wait(360);await shot(tag);
  }
  async function clickFrame(n) {
    const [x,y]=await p.evaluate(n=>{
      const {g}=window.__town,table=g.scene.getObjectByName("Mesa de luz · Segunda Toma");
      const xyz=table.position.clone().set(((n%3+.5)/3-.5)*.48,.024,(n<3?-.27:.23)*.32);
      table.localToWorld(xyz).project(g.camera);
      return [innerWidth*(.5+xyz.x*.5),innerHeight*(.5-xyz.y*.5)];
    },n);
    if(touch)await p.touchscreen.tap(x,y);
    else {await p.mouse.move(width*.5,height*.5);await p.mouse.down();await p.mouse.move(x,y,{steps:7});await p.mouse.up();}
    await p.locator(button()+":enabled").waitFor();
  }
  async function market() {
    await book("market");await stage("stall","stall",1120);
    await key();await stage("sky");
    assert(await p.locator(button()).isDisabled());
    if(has("assist"))await key("r","nudge"); else await clickFrame(2);
    await wait(400);await shot("heart");await key();await stage("pair");
    if(has("assist"))await key("r","nudge");
    else if(!touch)await key("d","right");
    else await clickFrame(3);
    await wait(400);await shot("dance");await key();await stage("maru");
    assert.equal(await read("market"),"1");
    await key();await stage("forito");
    if(has("reload")) { await key("q","close");await street("early");await start(true);await book("baile"); }
    else if(has("gps")) {
      await key("b","extra");await stage("trip");
      await p.waitForFunction(()=>window.__town.nav.snapshot.destination?.id==="story-foto-baile");
      assert.equal(await p.evaluate(()=>window.__town.nav.snapshot.destination.z),1743.55);
      await key("b","next");
    } else await key();
    console.log(name,"found roll");
  }
  async function dance() {
    await stage("foro","foro",1230);
    const easy=calm||has("assist");
    if(easy) await key("r","nudge"); else await key();
    await stage("rhythm","count",410);
    let score=0;
    for(let i=0;i<(easy?4:13);i++) {
      const cue=p.locator(".pie-meter[data-cue]:not([data-cue=''])");
      await cue.waitFor({timeout:6000});
      const step=await cue.getAttribute("data-cue");
      if(i===0 || i===3 || i===4 || i===6)await shot("call-"+i);
      if(has("pause") && i===2) {
        await tap(".bar .pauseb");await wait(1210);
        await tap(".pause .first.main");await wait(80);
        assert.equal(await cue.getAttribute("data-cue"),step);
      }
      if(!has("miss") || i%3!==1) {
        await key(arrow[step],step);score++;
      }
      await p.waitForFunction(n=>!document.querySelector(".pie-meter")?.dataset.cue||
        document.querySelector(".pie-meter")?.dataset.cue!==n,step,{timeout:3300});
      if(i===4 || i===1){await wait(easy?360:705);await shot("step-"+i);}
    }
    await stage("pose","pose",1100);
    if(!easy)assert((await p.locator(".mo-caption").innerText()).includes(score+"/13"));
    assert.equal(await read("best"),null);
    if(has("retake")) {
      await key("z","way");await wait(890);await key();await stage("duet","step-print");
      await key("r","back"); await stage("pose","retake",820);
      await key("z","way");await wait(890);
    }
    await key(); await stage("duet");
    const jpeg=await p.locator(".mo-card img").getAttribute("src");
    assert(jpeg.startsWith("data:image/jpeg;base64,/9j/"));
    if(out)writeFileSync(file("raw"),Buffer.from(jpeg.split(",")[1],"base64"));
    await key();await stage("invitation");
    assert.equal(await read("best"),String(easy?0:score));
    assert(await read("frame")===jpeg);
    if(has("lost")) await p.evaluate(k=>localStorage.removeItem(k),prefix+"frame");
    await key();
    console.log(name,"dance",score);
  }
  async function layout(tag="") {
    await stage("islas",tag+"islas",1050);await key();await stage("maru-name",tag+"mom",820);
    await key();await stage("layout",tag+"layout",620);
    const field=p.locator(".pie-proof input");
    const who=touch?"Sofía Montes":"Renata Rodríguez de Díaz";
    if(!touch) {
      await field.click();await field.fill("");await p.keyboard.type("Romo Marea");
      assert.equal(await field.inputValue(),"Romo Marea");
    }
    await field.fill(who);await field.press("Enter");
    await wait(340);await shot(tag+"alias");
    const which=touch||tag?"then":"now";
    if(touch)await tap(button("design")+"[data-value=now]");
    else await p.keyboard.press("d");
    await wait(425);await shot(tag+"blue");
    if(which==="then") {if(touch)await tap(button("design")+"[data-value=then]");else await p.keyboard.press("a");}
    await wait(340);await key();await stage("signed",tag+"signed",660);
    assert.equal(await read("proof"),(which==="then"?"0":"1")+who);
    assert.equal(await read("window"),tag?(touch?"2":"1"):null);
    await key();console.log(name,"signed",who);
  }
  async function windowCopy() {
    await stage("change","change",820);
    if(touch)await tap(button("way")+"[data-value=grandma]");
    await key();await stage("published","published",960);
    await p.waitForFunction(obj=>window.__town.g.scene.getObjectByName(obj)?.visible,shelf);
    assert.equal(await read("window"),touch?"2":"1");
    await key();await stage("shelf","shelf",710);
    const [d]=await Promise.all([p.waitForEvent("download",{timeout:18000}),key()]);
    assert.equal(d.suggestedFilename(),"Foto-Roma-Banqueta-13.jpg");
    const chunks=[]; for await(const block of await d.createReadStream())chunks.push(block);
    const bytes=Buffer.concat(chunks);assert.deepEqual(size(bytes),[2160,1440]);
    if(out)writeFileSync(file("print"),bytes); await d.delete();
    await key("q","close");await street("end");
    assert(await p.evaluate(obj=>!!window.__town.g.scene.getObjectByName(obj)?.visible,shelf));
  }
  try {
    await p.addInitScript(earlier,{seed,gate:true});
    if(silent)await p.addInitScript(()=>localStorage.setItem("cdmx-sound","0"));
    await start();
    const before=await saved();
    await market();await dance();await layout();await windowCopy();
    if(has("reload")) {
      await start(true);
      assert.equal(await p.evaluate(obj=>!!window.__town.g.scene.getObjectByName(obj)?.visible,shelf),false);
      if(touch) await tap(".cdmx-radar");else await p.keyboard.press("Shift+g");
      await tap('.atlas-place[data-place="foto-roma"] .card');
      await tap(".atlas-target .atlas-go");
      await p.waitForFunction(obj=>window.__town.g.scene.getObjectByName(obj)?.visible,shelf);
      await p.waitForFunction(()=>!window.__town.g.paused && document.querySelector(".fr-door:not([hidden])"));
      await shot("return");
      await book("window",1655,true);await layout("again-");
      await stage("published","reprint",940);await key("q","close");await street("last");
    }
    assert.deepEqual(await saved(),before,"Older ledgers changed");
    assert.equal(await p.evaluate(()=>localStorage.getItem("cdmx-sound")),silent?"0":null);
    assert.deepEqual(errors,[]);
    console.log("PASS",name,"Banqueta #13");
  } catch(e) {
    await shot("failure").catch(()=>{});
    console.error(name,errors,await p.locator(".mo-live,.portfolio:visible,.pause:visible").allInnerTexts().catch(()=>[]));throw e;
  } finally {
    await ctx.close(); if(out)writeFileSync(join(out,name+".json"),JSON.stringify({errors,measures},null,1));
  }
}
async function check(browser,url,suite=["desk-reload-retake","phone-gps","phone-still-small"],out,seed=42) {
  if(out)mkdirSync(out,{recursive:true});
  for(const id of suite)await run(browser,url,id,out,seed);
}
module.exports={check};
