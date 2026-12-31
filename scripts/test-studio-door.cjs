// node scripts/test-studio-door.cjs --channel chrome --url http://127.0.0.1:5199/cdmx-roam/ --cases desk,phone,locked --out <dir>
// Receipts only, never photos. The QA bridge observes the street and transfers.
"use strict";
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {parseArgs}=require("node:util");
const assert=require("node:assert/strict");
const mark={x:890.26,z:1217.34,heading:-2.914};
const place='.atlas-place[data-place="foto-roma"]',door='.fr-door[data-street=studio]';
const upstairs=".portfolio [data-task=upstairs]";
async function run(browser,url,name,out) {
  assert(/^(locked|(desk|phone)(-locked)?)$/.test(name),"Unknown case "+name);
  const touch=name.startsWith("phone"),locked=name.includes("locked");
  const viewport=touch?{width:390,height:844}:{width:1280,height:720};
  const context=await browser.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",
    isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1,reducedMotion:touch?"reduce":"no-preference"});
  const p=await context.newPage(),errors=[],measures=[];
  p.setDefaultTimeout(12000);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",e=>{if(e.type()==="error")errors.push(e.text().slice(0,500));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const click=selector=>touch?p.locator(selector).tap():p.locator(selector).click();
  const wait=selector=>p.locator(selector).waitFor({timeout:24000});
  const state=()=>p.evaluate(()=>{
    const {g,nav}=window.__town;
    return {point:g.focus.toArray(),heading:g.heading,mode:g.mode,vehicle:g.vehicle,time:g.time,fp:g.firstPerson,
      target:nav.snapshot.destination?.id??null,transfers:window.studioTrips.slice()};
  });
  async function shot(tag) {
    measures.push({tag,...await state()});
    if(out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:85,scale:"css"});
  }
  async function atlas() {
    if(touch)await click(".cdmx-radar"); else await p.keyboard.press("Shift+g");
    await wait(".sheet.atlas .cards .atlas-place:first-child .card");
  }
  async function gps() {
    await p.waitForFunction(()=>!window.__town.g.paused && window.__town.nav.snapshot.status==="active");
    const target=await p.evaluate(()=>window.__town.nav.snapshot.destination);
    assert.deepEqual(target,{id:"foto-roma",x:mark.x,z:mark.z,name:"Foto Roma"});
    assert.deepEqual((await state()).transfers,[],"Asking for GPS moved the player");
    await wait(".pt-contact");
    assert.match(await p.locator(".pt-contact").innerText(),/Foto Roma/i);
  }
  async function book(page,hasKey=false) {
    await wait(door);
    if(touch)await click(door); else await p.keyboard.press("e");
    await wait('.portfolio [data-page="'+page+'"][aria-current=true]');
    assert(await p.locator(door).isHidden());
    assert.equal(await p.locator(upstairs).count(),Number(hasKey));
    assert.equal(await p.locator(".portfolio .fr-paper img").count(),0);
  }
  const close=async()=>{await click(".portfolio .fr-close");await wait(door);};
  try {
    const where=new URL(url);
    where.searchParams.set("qa","1");where.searchParams.set("time","dia");
    if(!where.searchParams.has("q"))where.searchParams.set("q","medium");
    if(locked)where.searchParams.set("at",[mark.x,mark.z,mark.heading].join(","));
    else {
      where.searchParams.delete("at");
      await p.addInitScript(()=>localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTip:35,bestTime:69})));
    }
    await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:35000});
    await p.waitForFunction(()=>window.__town?.ready && window.__town.g.mode==="walk" && !window.__town.g.paused,null,{timeout:100000});
    await p.evaluate(()=>{
      window.studioTrips=[];
      window.__town.g.on("teleport",p=>window.studioTrips.push({id:p.id,onFoot:p.onFoot}));
    });
    assert.equal(await p.evaluate(()=>window.__town.g.lang),touch?"es":"en");
    assert(await p.evaluate(()=>!localStorage.getItem("cdmx-turno-foto-v1")&&!localStorage.getItem("cdmx-fotoroma-v1")));
    if(locked) {
      await p.waitForTimeout(650);
      const [x,,z]=(await state()).point;
      assert(Math.hypot(x-mark.x,z-mark.z)<.1);
      assert(await p.locator(door).isHidden());
      await p.keyboard.press("e");await p.waitForTimeout(200);
      assert(await p.locator(".panel.portfolio").isHidden());
      await shot("locked");await atlas();
      assert.equal(await p.locator(place).count(),0);
    } else {
      await click(".bar .pauseb");await click(".pause .pt-log summary");await wait(".pt-studio");
      assert(await p.locator(".pt-proof").isHidden());
      assert.match(await p.locator(".pt-studio").innerText(),touch?/Ir a Foto Roma/i:/Go to Foto Roma/i);
      await click(".pt-studio");await gps();await shot("gps");
      await atlas();await click(".atlas .gps-cancel");
      await p.waitForFunction(()=>!window.__town.nav.snapshot.destination);
      await p.locator(place+" .card").scrollIntoViewIfNeeded();
      await wait(place+" .card .atlas-sign svg");await shot("atlas");
      await click(place+" .gps-route");await gps();
      if(!touch) {
        await p.keyboard.press("c");
        await p.locator(".garage .ridecard").filter({has:p.getByText("Moto",{exact:true})}).click();
        await p.waitForFunction(()=>window.__town.g.mode==="drive" && window.__town.g.vehicle==="moto");
      }
      await atlas();await click(place+" .card");
      await wait(".atlas-target .atlas-go");
      assert.equal(await p.locator(".atlas-target b").innerText(),"Foto Roma");
      assert.deepEqual((await state()).transfers,[],"Previewing the studio moved the player");
      assert.equal((await state()).target,"foto-roma","Preview replaced the active route");
      await shot("preview");await click(".atlas-target .atlas-go");
      await wait(door);await p.waitForTimeout(350);
      const before=await state(),[x,y,z]=before.point;
      assert.deepEqual(before.transfers,[{id:"foto-roma",onFoot:true}]);
      assert(Math.hypot(x-mark.x,z-mark.z)<.1 && Math.abs(y-.15)<.1 && Math.abs(before.heading-mark.heading)<.03,"Wrong pavement or heading");
      assert.equal(before.target,null);assert.equal(before.mode,"walk");assert.equal(before.vehicle,null);
      if(!touch)assert.equal(await p.evaluate(()=>window.__town.g.deliveryBike()?.state),"parked");
      assert.equal(await p.locator(".dock .pill:visible").count(),1);
      assert(await p.locator(door).evaluate(b=>{
        const r=b.getBoundingClientRect();
        return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),"Studio prompt covered");
      const lock=await p.evaluateHandle(()=>window.__town.g.lock);
      await shot("street");await book("vera");await shot("first");await close();
      // An active assignment owns the street action even while standing at the same door.
      await book("vera");await click(".portfolio [data-task=route]");
      await wait(".fr-finder[data-job=vera][data-phase=trip]");await p.waitForTimeout(260);
      assert(await p.locator(door).isHidden());
      if(touch) {
        await click(".fr-finder [data-cmd=journal]");await click(".portfolio [data-task=leave]");
      } else await p.keyboard.press("q");
      await wait(door);
      if(!touch) {
        await p.keyboard.press("p");await p.waitForFunction(()=>window.__town.g.photo);
        assert(await p.locator(door).isHidden());
        await p.keyboard.press("p");await wait(door);
      }
      await p.evaluate(()=>{
        const pages={};
        for(const [i,id] of ["vera","lola","tere","studio"].entries())pages[id]={pick:i%2,best:i<3,revision:"paid-"+i};
        localStorage.setItem("cdmx-fotoroma-v1",JSON.stringify({pages,lead:"vera"}));
        localStorage.setItem("cdmx-lunes-v1-cover","1");localStorage.setItem("cdmx-lunes-v1-installed","1");
      });
      await book("studio");await close(); // The exhibition alone is not the room key.
      await p.evaluate(()=>{
        for(const [key,value] of Object.entries({key:"1",wall:"vera",sent:"1",seen:"1"}))localStorage.setItem("cdmx-lunes-v1-"+key,value);
      });
      await click(".bar .pauseb");assert(await p.locator(door).isHidden());
      await click(".pause .pt-portfolio");await wait(".portfolio .fr-mast");
      assert.equal(await p.locator(upstairs).count(),0,"Pause bypassed the physical entrance");
      await close();await book("studio",true);await shot("key");await click(upstairs);
      await wait(".mo-live[data-stage=home]");await p.waitForTimeout(750);await shot("room");
      assert(await p.locator(door).isHidden());
      assert.deepEqual((await state()).transfers,before.transfers);
      if(touch)await click(".mo-live [data-mo=close]");else await p.keyboard.press("q");
      await wait(door);
      await p.waitForFunction(lock=>{
        const {g}=window.__town;
        return !g.paused && !g.photo && !g.portraitSpace && g.lock===lock && !document.querySelector(".mo-live,.mo-home,.mo-on,.fr-on");
      },lock);
      await p.waitForTimeout(350);
      assert.deepEqual(await state(),before,"Street state changed during a visit");
      await shot("back");
    }
    assert.deepEqual(errors,[]);
    console.log("PASS",name,"Foto Roma",locked?"locked":"round trip");
  } catch(e) {
    await shot("failure").catch(()=>{});
    console.error(name,errors,measures.at(-1));
    throw e;
  } finally {
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({measures,errors},null,1));
    await context.close();
  }
}
async function check(browser,url,cases=["desk","phone"],out) {
  if(out)mkdirSync(out,{recursive:true});
  for(const name of cases)await run(browser,url,name,out);
}
module.exports={check};
if(require.main===module) {
  const {values}=parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},cases:{type:"string"}}});
  (async()=>{
    const browser=await require("playwright-core").chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try {await check(browser,values.url,values.cases?.split(","),values.out);}
    finally {await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
