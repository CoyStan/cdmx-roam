// node scripts/test-portfolio-parcels.cjs --url http://127.0.0.1:5199/cdmx-roam/?q=medium --channel chrome --out <dir>
// --cases atole,atole-phone,film,film-phone (default), --seed 42 for traffic.
// Append -fp for first person, -cancel for a short exit test, -reload to
// interrupt the ride and restart it through the book, or -replay for an
// already perfected job. For film, -skip passes the cab and -late waits
// for the next print run on the real clock. Flags combine, e.g. film-phone-fp.
// These are full-length journeys, one context at a time. QA mode exposes
// GPS readings. Steering is the in-game assist, gas and brake are real inputs.
"use strict";
const assert = require("node:assert/strict");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");

const cases = ["atole","atole-phone","film","film-phone"];
const book = "cdmx-fotoroma-v1", wallet = "cdmx-fotoroma-wallet-v1-", shift = "cdmx-turno-v1";
const saved = {runs:1,paid:120,bestTip:35,bestTime:69};
const phone = {width:390,height:844};
const cab = {x:1605.59,z:-243.75};

async function run(browser,where,name,out,seed) {
  const [ride,...flags] = name.split("-"), has = flag => flags.includes(flag);
  const film = ride==="film", touch = has("phone"), id = film ? "studio" : "lola";
  assert((film || ride==="atole") && flags.every(f => ["phone","fp","cancel","reload","replay"].includes(f)
    || film && ["skip","late"].includes(f)), "Unknown case "+name);
  const pages = Object.fromEntries((film ? ["vera","lola","tere"] : ["vera"])
    .map((job,i)=>[job,{pick:i%2,best:true,revision:"paid-"+i}]));
  const best = wallet+ride+"-best";
  const opening = saved.paid + (film ? 525 : 125) + (has("replay") ? film ? 145 : 90 : 0);
  const ctx = await browser.newContext(touch ?
    {viewport:phone,screen:phone,locale:"es-MX",hasTouch:true,isMobile:true,deviceScaleFactor:2} :
    {viewport:{width:1280,height:720},locale:"en-US"});
  const samples = [], errors = [];
  try {
    const p = await ctx.newPage(), cdp = touch && await ctx.newCDPSession(p);
    p.setDefaultTimeout(9000);
    p.on("pageerror", e => errors.push(e.message));
    p.on("console", e => { if (e.type()==="error") errors.push(e.text().slice(0,220)); });
    p.on("response", r => { if (r.status()>=400) errors.push([r.status(),r.url()]); });
    await p.addInitScript(({seed,book,pages,shift,saved,replay,best}) => {
      Math.random = () => ((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
      if (sessionStorage.getItem("parcel-seeded")) return;
      sessionStorage.setItem("parcel-seeded","1");
      localStorage.setItem(shift,JSON.stringify(saved));
      localStorage.setItem(book,JSON.stringify({pages}));
      if (replay) localStorage.setItem(best,"1");
    },{seed,book,pages,shift,saved,replay:has("replay"),best});
    const wait = ms => p.waitForTimeout(ms);
    const shot = async tag => {
      if (out) await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:85,scale:"css"});
    };
    const click = sel => touch ? p.locator(sel).tap() : p.locator(sel).click();
    const task = cmd => click(".portfolio [data-task="+cmd+"]");
    const press = (key,cmd) => touch ? click(".pf-run [data-run="+cmd+"]") : p.keyboard.press(key);
    const get = k => p.evaluate(k=>localStorage.getItem(k),k);
    const current = async () => JSON.parse(await get(book));
    const guide = p.locator(".pf-run [data-run=guide]");
    const cup = p.locator(".pf-atole [role=meter]");
    const stage = s => p.locator(".pf-run[data-stage="+s+"]").waitFor({timeout:24000});
    async function journal(balance) {
      await click(".bar .pauseb"); await click(".pause .pt-portfolio");
      await p.locator(".portfolio [data-task=ride]").waitFor({timeout:18000});
      assert.equal(await p.locator(".fr-tile[aria-current=true]").getAttribute("data-page"),id);
      assert.equal((await p.locator(".fr-wallet").innerText()).split("$").pop(),String(balance));
    }
    async function launch(reload=false) {
      const options = {waitUntil:"domcontentloaded",timeout:35000};
      if (reload) await p.reload(options); else await p.goto(where.href,options);
      await p.waitForFunction(()=>window.__town?.ready,null,{timeout:100000});
      await wait(430); await journal(opening);
      await shot(reload?"restart":"offer"); await task("ride"); await stage("start");
      await p.waitForFunction(()=>window.__town.nav.snapshot.route && window.__town.g.mode==="drive");
      assert.deepEqual(await current(),{pages,active:id});
      assert.equal(await guide.getAttribute("aria-pressed"),String(reload));
      if (!reload) await press("r","guide");
      await wait(660); await stage("start");
      assert.equal(await guide.getAttribute("aria-pressed"),"true");
      assert(!await p.locator(".pf-run [data-run=handoff]").isVisible());
      if (film) assert(!/\d:\d\d/.test(await p.locator(".pf-head small").innerText()));
      else assert.equal(await cup.getAttribute("aria-valuenow"),"100");
      await shot("start");
      // An implicit column used to stretch the phone HUD to the length
      // of Lola's unwrapped message. Exercise it even on a short cancel run.
      if (touch && !reload) {
        const bounds = await p.locator(".pf-run").evaluate(root => {
          const copy = root.cloneNode(true);
          copy.style.visibility = "hidden";
          const call = copy.querySelector(".pf-call");
          call.hidden = false;
          call.querySelector("strong").textContent = "Lola Ríos";
          call.querySelector("span").textContent = "¡Vera no me acepta ni un peso! Dile que el sábado le llevo globos para el puesto.";
          root.after(copy);
          try {
            const hud = copy.getBoundingClientRect(), rect = call.getBoundingClientRect();
            return { left:rect.left-hud.left, right:hud.right-rect.right, overflow:call.scrollWidth-call.clientWidth };
          } finally { copy.remove(); }
        });
        assert(bounds.left>=-.5 && bounds.right>=-.5 && !bounds.overflow,
          "Clipped passenger message "+JSON.stringify(bounds));
      }
    }
    let pedal, buttons;
    async function locatePedals() {
      if (!touch) return;
      buttons = await p.evaluate(()=>Object.fromEntries(["gas","brake"].map((cls,i)=>{
        const b = document.querySelector(".pad."+cls), r = b.getBoundingClientRect();
        const x = r.x+r.width/2, y = r.y+r.height/2;
        if (!b.contains(document.elementFromPoint(x,y))) throw Error("Blocked pedal "+cls);
        return [i ? "s" : "w",{x,y,id:i+1,force:.5,radiusX:3,radiusY:3}];
      })));
    }
    async function input(key) {
      if (pedal===key) return;
      if (pedal) {
        if (touch) await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        else await p.keyboard.up(pedal);
      }
      pedal = key;
      if (key) {
        if (touch) await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[buttons[key]]});
        else await p.keyboard.down(key);
      }
    }
    async function travel() {
      const route = await p.evaluate(()=>{
        const {g,nav} = window.__town;
        window.parcelHits = 0;
        g.on("crash",()=>++window.parcelHits);
        return {lang:g.lang,end:nav.snapshot.destination,length:nav.snapshot.route.distanceM};
      });
      assert.equal(route.lang,touch?"es":"en");
      assert.equal(route.end.id,"story-foto-"+id);
      assert(route.length>(film?2700:1400));
      console.log(name,"GPS",Math.round(route.length),"m");
      await locatePedals();
      let last, sampleAt=-1, shotAt=-1, resets=0, collected=false, sawCab=false, braking=false;
      let still=0, nearShot=false;
      const start = Date.now();
      await input("w");
      while (Date.now()-start<(film?560:396)*1000) {
        await wait(70);
        const r = await p.evaluate(()=>{
          const {g,nav,info} = window.__town, root = document.querySelector(".pf-run");
          const call = root?.querySelector(".pf-call:not([hidden])");
          if (call) {
            const box = call.getBoundingClientRect();
            if (box.left<0 || box.right>innerWidth+.5 || call.scrollWidth>call.clientWidth)
              throw Error("Message outside viewport: "+call.textContent);
          }
          return {stage:root?.dataset.stage,mode:g.mode,x:g.focus.x,z:g.focus.z,speed:g.speed,
            guide:g.bikeGuide?.speed,hits:window.parcelHits,left:Math.round(nav.snapshot.remainingM),
            version:nav.snapshot.version,fps:info.fps,heap:Math.round(performance.memory?.usedJSHeapSize/1e6),
            cargo:root?.querySelector("[role=meter]")?.getAttribute("aria-valuenow") ?? root?.querySelector(".pf-head small").textContent};
        });
        const t = (Date.now()-start)/1000, dt = Math.min(.25,t-(last?.t??0));
        const d = Math.hypot(r.x-route.end.x,r.z-route.end.z), taxi = Math.hypot(r.x-cab.x,r.z-cab.z);
        const change = r.stage!==last?.stage || r.version!==last?.version;
        assert(r.stage && r.mode==="drive","Lost rider or contract");
        if (change || t>=sampleAt || r.hits!==last?.hits) {
          samples.push({t,...r}); sampleAt=t+1;
        }
        if (change) console.log(name,r.stage,Math.round(t)+"s",r.left+"m",r.hits+" contacts",r.cargo);
        last = {t,...r};
        if (r.stage==="pickup" && !sawCab) {
          sawCab = await p.evaluate(()=>[...window.__fleet.cars].some(c=>c.tag==="foto-roma" && c.kind.id==="taxi_rosa"));
        }
        if (r.stage==="collected" && !collected) {
          collected=true;
          await input(); await wait(850); await shot("found"); await input("w"); braking=false;
        }
        if (r.stage==="stop" && r.speed<1.2) {
          await input();
          if (film) { assert(sawCab,"No taxi at Bucareli"); assert.equal(collected,!has("skip")); }
          return;
        }
        const seek = film && !has("skip") && !collected && taxi<120;
        // Leave room for both stopping distance and one frame of input lag.
        const stopping = r.speed*r.speed/20;
        if (!braking && (d<Math.max(13,stopping+8) || seek && taxi<Math.max(11,stopping+7))) {
          braking=true; await input("s");
        } else if (braking && r.speed<1.15) {
          await input(); await wait(340);
          if (r.stage!=="stop" && (!seek || taxi>=15)) { await input("w"); braking=false; }
        }
        still = r.speed<1.45 && t>3 && !braking ? still+dt : 0;
        if (still>(r.guide===0?14:4) && await p.locator(".pf-run [data-run=reset]").isVisible()) {
          await input(); await shot("blocked-"+resets);
          assert(++resets<=6,"Too many road recoveries");
          await press("z","reset"); await wait(260); await input("w"); still=0;
        }
        assert(r.hits<=85,"Too many collisions");
        if (change || t>=shotAt || seek && taxi<52 && !nearShot) {
          if (seek && taxi<52) nearShot=true;
          await shot(r.stage+"-"+Math.round(t*10)); shotAt=t+35;
        }
      }
      throw Error("Journey timed out at "+JSON.stringify(last));
    }
    async function finish() {
      await wait(540); await shot("arrival");
      const clock = p.locator(".pf-head small"), timer = /\d+:\d\d/;
      if (has("late") && timer.test(await clock.innerText())) {
        await p.waitForFunction(()=>!(/\d+:\d\d/.test(document.querySelector(".pf-head small").textContent)),null,
          {polling:500,timeout:385000});
      }
      assert(await p.locator(".pf-run [data-run=handoff]").isEnabled());
      await press("e","handoff"); await stage("paid"); await wait(600); await shot("paid");
      const collected = film && !has("skip");
      const perfect = film ? collected && timer.test(await clock.textContent()) : await cup.getAttribute("aria-valuenow")==="100";
      if (has("late")) assert(!perfect);
      const earned = has("replay") ? 0 : film ? perfect?145:110 : perfect?90:65;
      const title = await p.locator(".pf-receipt h2").innerText();
      assert.equal(title,earned?"+$"+earned:touch?"¡Entregado!":"Delivered!");
      assert.equal(await get(best),perfect||has("replay")?"1":null);
      assert.equal(await get(wallet+ride),perfect||has("replay")?null:"1");
      assert.equal(await p.locator(".pf-loupe").count(),Number(collected));
      if (collected) {
        const select = which => click(".pf-loupe button[data-detail="+which+"]");
        const line = p.locator(".pf-memory span"), original = await line.innerText();
        await select("mirror");
        assert.match(await line.innerText(),touch?/mamá también/:/Mom made/);
        assert.equal(await p.locator("button[data-detail=mirror]").getAttribute("aria-pressed"),"true");
        await shot("mirror"); await select("pair"); assert.equal(await line.innerText(),original);
      }
      await press("e","next");
      const finder = ".fr-finder[data-job="+id+"]";
      await p.locator(finder).waitFor(); await wait(870); await shot("next");
      if (await p.locator(finder).getAttribute("data-phase")==="trip") {
        if (touch) await click(finder+" [data-cmd=primary]"); else await p.keyboard.press("e");
      }
      await p.locator(finder+"[data-phase="+(film?"select":"frame")+"]").waitFor();
      assert.equal(await p.evaluate(()=>window.__town.g.mode),"walk");
      assert.equal(await p.locator(".pf-run,.pf-riding").count(),0);
      await wait(600); await shot("shoot");
      await click(".bar .pauseb"); await click(".pause .pf-return"); await task("leave");
      await journal(opening+earned);
      console.log(name,"payout",earned,"balance",opening+earned);
    }
    try {
      await launch();
      if (has("reload")) {
        await locatePedals(); await input("w"); await stage("ride"); await wait(1000); await input();
        await click(".bar .pauseb"); await click(".pause .pf-return"); await task("close");
        await stage("ride");
        assert.deepEqual(await current(),{pages,active:id});
        await launch(true);
      }
      if (has("fp")) {
        await click(".bar .view"); await wait(450); await shot("first-person");
        assert(await p.evaluate(()=>window.__town.g.firstPerson));
      }
      await press("b","options"); await task("guide"); await task("guide"); await task("close");
      assert.equal(await guide.getAttribute("aria-pressed"),"true");
      if (has("cancel")) {
        await press("b","options"); await task("leave");
        await p.waitForFunction(()=>!window.__town.g.paused && !window.__town.g.bikeGuide && !document.querySelector(".pf-run,.pf-riding"));
        assert.equal(await get(wallet+ride),null);
        assert.equal(await get(best),has("replay")?"1":null);
        await shot("roam");
      } else {
        await travel(); await finish();
      }
      assert.deepEqual(await current(),{pages});
      assert.deepEqual(JSON.parse(await get(shift)),saved);
      assert.deepEqual(errors,[]);
      console.log("PASS",name);
    } catch (error) {
      await input().catch(()=>{});
      console.error(name,errors,await p.locator("body").innerText({timeout:1500}).catch(()=>""));
      await shot("failure").catch(()=>{});
      throw error;
    }
  } finally {
    await ctx.close();
    if (out) writeFileSync(join(out,name+".json"),JSON.stringify({seed,samples,errors}));
  }
}

async function check(browser,url,suite=cases,out,seed=42) {
  const where = new URL(url);
  where.searchParams.set("qa","1");
  if (!where.searchParams.has("q")) where.searchParams.set("q","medium");
  if (!where.searchParams.has("time")) where.searchParams.set("time","dia");
  assert(Number.isSafeInteger(seed),"Expected an integer traffic seed");
  if (out) mkdirSync(out,{recursive:true});
  for (const name of suite) await run(browser,where,name,out,seed);
}
module.exports = {check};
if (require.main === module) {
  const {values} = parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},cases:{type:"string"},seed:{type:"string",default:"42"}}});
  (async()=>{
    const {chromium} = require("playwright-core");
    const browser = await chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try { await check(browser,values.url,values.cases?.split(","),values.out,Number(values.seed)); }
    finally { await browser.close(); }
  })().catch(e => { console.error(e); process.exitCode=1; });
}
