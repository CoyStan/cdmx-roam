// node scripts/test-portfolio-garage.cjs --url http://127.0.0.1:5199/cdmx-roam/ --channel chrome --out <dir>
// Exercise an old album with intact receipts and missing JPEGs. The two
// profiles run serially. Every vehicle and camera change uses player input.
"use strict";
const assert = require("node:assert/strict");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");

const scenarios = ["desktop","touch"];
const wallet = "cdmx-fotoroma-wallet-v1-";
const shift = "cdmx-turno-v1", book = "cdmx-fotoroma-v1";
const delivery = {runs:1,paid:120,bestTip:35,bestTime:69};
const pages = Object.fromEntries(["vera","lola","tere","studio"].map((id,i) =>
  [id,{pick:i%2,best:false,revision:"missing-"+id}]));
const album = {pages,lead:"tere"};

async function check(browser,url,suite=scenarios,out) {
  if (out) mkdirSync(out,{recursive:true});
  for (const name of suite) {
    assert(scenarios.includes(name),"Unknown scenario "+name);
    const phone = name==="touch", screen = {width:390,height:844};
    const ctx = await browser.newContext(phone ?
      {viewport:screen,screen,hasTouch:true,isMobile:true,deviceScaleFactor:2,locale:"es-MX"} :
      {viewport:{width:1280,height:720},locale:"en-US"});
    try {
      const p = await ctx.newPage(), errors = [];
      p.setDefaultTimeout(8500);
      p.on("pageerror", e => errors.push(e.message));
      p.on("console", e => { if (e.type()==="error") errors.push(e.text().slice(0,220)); });
      p.on("response", r => { if (r.status()>=400) errors.push([r.status(),r.url()]); });
      await p.addInitScript(({shift,delivery,book,album}) => {
        if (sessionStorage.getItem("garage-seeded")) return;
        sessionStorage.setItem("garage-seeded","1");
        localStorage.setItem(shift,JSON.stringify(delivery));
        localStorage.setItem(book,JSON.stringify(album));
      },{shift,delivery,book,album});
      const click = s => phone ? p.locator(s).tap() : p.locator(s).click();
      const task = k => click(".portfolio [data-task="+k+"]");
      const pause = () => phone ? click(".bar .pauseb") : p.keyboard.press("Escape");
      const shot = async tag => {
        if (out) await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:89});
      };
      const receipt = key => p.evaluate(k => localStorage.getItem(k),wallet+key);
      async function enter(reload=false) {
        const options = {waitUntil:"domcontentloaded",timeout:35000};
        if (reload) await p.reload(options);
        else await p.goto(url,options);
        await p.waitForFunction(() => window.__town?.ready,null,{timeout:100000});
        await click(".title .start");
        await p.waitForFunction(() => window.__town.g.mode==="walk" && !window.__town.g.paused);
        assert.equal(await p.evaluate(() => window.__town.g.lang),phone?"es":"en");
      }
      const verify = async money => {
        const text = await p.locator(".portfolio .fr-wallet").innerText();
        assert.equal(text.replace(/\s+/g," "),(phone?"Saldo":"Balance")+" $"+money);
      };
      async function open(money) {
        await pause(); await click(".pause .pt-portfolio");
        await p.locator(".portfolio .fr-roll").waitFor({timeout:20000});
        assert.equal(await p.locator(".portfolio .fr-tile img,.portfolio [data-task=print]").count(),0);
        await verify(money);
        if (money===35) assert.equal(await p.locator(".portfolio [data-task=keys],.portfolio [data-task=buy]").count(),0);
      }
      // Read the live material's seven RGBA texels per vehicle. The sixth
      // carries the painted case and rider flag for this exact fleet slot.
      async function bike(personal=true) {
        const handle = await p.waitForFunction(personal => {
          const {g} = window.__town, rider = g.deliveryBike?.();
          if (g.paused || g.mode!=="drive" || g.vehicle!=="moto" || rider?.state!=="player" ||
            g.personalMoto?.() !== personal || rider.lod!==0) return;
          const batch = g.scene.getObjectByName("vehicles");
          const data = g.renderer.properties.get(batch.material).uniforms?.uCar?.value.image.data;
          if (batch.getVisibleAt(rider.slot) && data?.[28*rider.slot+20] === (personal?-2:-1)) return {slot:rider.slot};
        },personal,{timeout:15000});
        const {slot} = await handle.jsonValue();
        await handle.dispose();
        return slot;
      }
      try {
        await enter(); await open(920); await task("keys");
        const buy = p.locator(".portfolio [data-task=buy]");
        assert(await buy.isDisabled());
        assert.match(await p.locator(".fr-details").innerText(),phone ? /Te faltan \$30/ : /You need another \$30/);
        await shot("short"); await click(".portfolio .fr-close");
        await p.waitForFunction(() => !window.__town.g.paused);
        assert(await p.evaluate(() => window.__town.g.mode==="walk" && !window.__town.g.personalMoto()));
        assert.equal(await receipt("jade"),null);
        await shot("roam");
        // Seed the base fare only, once. All subsequent writes belong to play.
        await p.evaluate(k => localStorage.setItem(k,"1"),wallet+"atole");
        await enter(true); await open(985); await task("keys");
        assert(await buy.isEnabled()); assert.match(await buy.innerText(),/\$950/);
        // The window shows Tere. Sign a different print for Luz, and make
        // sure her reply recognises both the chosen page and its saved pose.
        const signed = p.locator('.portfolio [data-sign][aria-pressed="true"]');
        assert.equal(await signed.getAttribute("data-sign"),"tere");
        assert.equal(await p.locator(".portfolio [data-sign]:enabled").count(),3);
        await click('.portfolio [data-sign="lola"]');
        assert.equal(await signed.getAttribute("data-sign"),"lola");
        const print = phone ? "Lola y Pétalo" : "Lola and Petal";
        assert.equal(await signed.getAttribute("aria-label"),print);
        assert((await p.locator(".portfolio .fr-signing").innerText()).endsWith(print));
        await shot("offer"); await task("buy"); await verify(35);
        assert.match(await p.locator(".portfolio .fr-note span").innerText(),
          phone ? /¡Lola y Pétalo! Le llevo una copia/ : /Lola and Petal! I’ll make her a copy/);
        assert.match(await p.locator(".portfolio .fr-signed").innerText(),phone ? /Para Luz/i : /For Luz/i);
        assert.equal(await receipt("jade"),"1");
        await shot("paid"); await task("summon");
        const slot = await bike();
        await p.waitForTimeout(1150); await shot("jade");
        if (phone) {
          const cdp = await ctx.newCDPSession(p);
          const drag = (type,x) => cdp.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y:384,id:1}]:[]});
          await drag("touchStart",326); await drag("touchMove",90); await drag("touchEnd");
          await cdp.detach();
        } else {
          await p.mouse.move(851,360); await p.mouse.down();
          await p.mouse.move(494,360,{steps:12}); await p.mouse.up();
          for (let i=0; i<4; i++) await p.mouse.wheel(0,-100);
        }
        await p.waitForTimeout(880); await shot("satchel");
        await open(35); await task("summon"); assert.equal(await bike(),slot);
        await enter(true);
        assert.equal(await receipt("jade"),"1");
        assert(await p.evaluate(()=>window.__town.g.personalMoto?.()));
        await open(35); await shot("owned"); await task("summon");
        const after = await bike();
        await pause();
        if (!await p.locator(".pt-log[open]").count()) await click(".pt-log summary");
        await click(".pt-replay");
        await p.locator(".pt[data-stage=start]").waitFor({timeout:24000});
        assert.equal(await bike(false),after);
        await p.waitForTimeout(1650); await shot("ahorita");
        await click(".pt [data-action=skip]");
        assert.equal(await bike(),after);
        await p.waitForTimeout(750); await shot("restored");
        await open(35);
        assert.equal(await receipt("jade"),"1"); assert.equal(await receipt("atole"),"1");
        assert.equal(await receipt("atole-best"),null);
        const saved = await p.evaluate(keys => keys.map(k=>JSON.parse(localStorage.getItem(k))),[shift,book]);
        assert.deepEqual(saved,[delivery,album]);
        assert.deepEqual(errors,[]);
        console.log("PASS",name,"$920 → $985 → $35, jade → Ahorita → jade");
      } catch (error) {
        console.error(name,errors,await p.locator("body").innerText({timeout:1500}).catch(()=>""));
        await shot("failure").catch(()=>{});
        throw error;
      }
    } finally { await ctx.close(); }
  }
}

module.exports = {check};
if (require.main === module) {
  const {values} = parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},cases:{type:"string"}}});
  (async()=>{
    const {chromium} = require("playwright-core");
    const browser = await chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try { await check(browser,values.url,values.cases?.split(","),values.out); }
    finally { await browser.close(); }
  })().catch(e => { console.error(e); process.exitCode=1; });
}
