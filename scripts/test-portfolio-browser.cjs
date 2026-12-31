// Start the game locally, then run node scripts/test-portfolio-browser.cjs --url http://127.0.0.1:5199/cdmx-roam/
// Add --channel chrome for the installed browser or --out <directory> for JPEG evidence.
// One live page at a time. The only fixture is a completed first delivery.
"use strict";
const assert = require("node:assert/strict");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");

const cases = ["keyboard","touch"];
const shift = "cdmx-turno-v1", book = "cdmx-fotoroma-v1";
const paidShift = { runs:1, paid:120, bestTip:35, bestTime:69 };
const jobs = ["vera","lola","tere","studio"], fees = [100,150,200,350];
const phoneSize = { width:390, height:844 };

async function check(browser, url, suite = cases, out) {
  if (out) mkdirSync(out,{recursive:true});
  for (const name of suite) {
    assert(cases.includes(name),"Unknown scenario " + name);
    const touch = name === "touch";
    const ctx = await browser.newContext(touch ?
      { viewport:phoneSize, screen:phoneSize, isMobile:true, hasTouch:true, deviceScaleFactor:2, locale:"es-MX" } :
      { viewport:{width:1280,height:720}, locale:"en-US" });
    try {
      const p = await ctx.newPage(), errors = [];
      p.setDefaultTimeout(8500);
      p.on("pageerror",e => errors.push(e.message));
      p.on("console",e => { if (e.type() === "error") errors.push(e.text().slice(0,220)); });
      p.on("response",r => { if (r.status() >= 400) errors.push([r.status(),r.url()]); });
      await p.addInitScript(({shift,paidShift,book}) => {
        // Don't repair an overwritten save on reload.
        if (!sessionStorage.getItem("portfolio-seeded")) {
          localStorage.setItem(shift,JSON.stringify(paidShift));
          sessionStorage.setItem("portfolio-seeded","1");
        }
        // Observe the original draw to the shop texture without changing it.
        const draw = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function(source,...args) {
          const result = draw.call(this,source,...args);
          if (source instanceof HTMLImageElement && source.src.startsWith("data:image/jpeg;")) {
            for (const id of ["vera","lola","tere"]) {
              if (localStorage.getItem(book+"-"+id)?.endsWith("|"+source.src))
                window.studioPrint = { id, canvas:this.canvas };
            }
          }
          return result;
        };
      },{shift,paidShift,book});
      const key = k => p.keyboard.press(k);
      const click = sel => touch ? p.locator(sel).tap() : p.locator(sel).click();
      const shot = async tag => {
        if (out) await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:84});
      };
      const data = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)),book);
      const savedShift = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)),shift);
      const cmd = id => ".fr-finder [data-cmd="+id+"]";
      const press = id => click(cmd(id));
      const task = id => click(".portfolio [data-task="+id+"]");
      const primary = () => touch ? press("primary") : key("e");
      const pause = () => touch ? click(".bar .pauseb") : key("Escape");
      const phase = (id,state) => p.locator(".fr-finder[data-job="+id+"][data-phase="+state+"]").waitFor({timeout:16000});
      const ready = () => p.locator(cmd("primary")+":enabled").waitFor({timeout:32000});
      const toJournal = async () => {
        await pause();
        await click(".pause .pt-portfolio");
        await p.locator(".portfolio .fr-roll").waitFor({timeout:20000});
      };
      const launch = async () => {
        await p.waitForFunction(() => window.__town?.ready,null,{timeout:100000});
        await click(".title .start");
        await p.waitForFunction(() => window.__town.g.mode === "walk" && !window.__town.g.paused);
        assert.equal(await p.evaluate(() => window.__town.g.lang),touch ? "es" : "en");
        await toJournal();
      };
      const clean = async () => {
        await p.waitForFunction(() => {
          const {g} = window.__town;
          return !g.paused && !g.photo && !g.portraitSpace && !g.selfPortrait &&
            !document.querySelector(".fr-finder,.fr-on,.fr-expose,.pause.pf-busy,.sheet:not([hidden])");
        });
        assert.deepEqual(await savedShift(),paidShift);
      };
      // A rendered button can still be unusable behind the HUD, clipped by an
      // ancestor or pushed off screen. Check the actual hit targets.
      const hitTest = async () => {
        const blocked = await p.evaluate(() => {
          const failures = [];
          for (const b of document.querySelectorAll(".fr-finder button:enabled,.bar .pauseb")) {
            const r = b.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
            const top = document.elementFromPoint(x,y);
            if (!b.contains(top) || r.left < -1 || r.right > innerWidth+1 || r.top < -1 || r.bottom > innerHeight+1)
              failures.push([b.dataset.cmd || b.className,top?.className,r.toJSON()]);
          }
          return failures;
        });
        assert.deepEqual(blocked,[],"Overlapping or off-screen controls "+JSON.stringify(blocked));
      };
      const frame = async id => {
        await phase(id,"frame"); await ready();
        assert(await p.evaluate(() => !!window.__town.g.portraitSpace && !window.__town.g.photo));
        assert.equal(await p.locator(".pad:visible,.bar .view:visible,.badge:visible,.ms:visible,.dock:visible").count(),0);
        await hitTest();
      };
      const pick = async side => {
        const direction = side ? "right" : "left";
        if (touch) await press(direction); else await key(side ? "d" : "a");
        await p.locator(cmd(direction)+"[aria-pressed=true]").waitFor();
        await ready();
      };
      const near = async id => {
        await task("near");
        await phase(id,"trip"); await ready();
        await p.waitForFunction(() => {
          const shade = document.querySelector("#ui > .fade");
          return !window.__town.g.paused && (!shade || Number(getComputedStyle(shade).opacity)<.02);
        });
        assert.equal((await data()).active,id);
        await shot(id+"-arrive");
        await primary();
        if (id !== "studio") await frame(id);
      };
      // Inspect the negative itself. An opaque black WebGL readback can still
      // produce a valid-looking JPEG, as can a capture made at the wrong size.
      const review = async (id,tag = id) => {
        await phase(id,"review"); await hitTest();
        const image = p.locator(".fr-negative img");
        const facts = await image.evaluate(async img => {
          await img.decode();
          const c = document.createElement("canvas");
          c.width = c.height = 24;
          const brush = c.getContext("2d");
          brush.drawImage(img,0,0,24,24);
          const pixels = brush.getImageData(0,0,24,24).data;
          let max = 0, min = 255;
          for (let offset=0; offset<pixels.length; offset+=4) {
            const value = (pixels[offset]+pixels[offset+1]+pixels[offset+2])/3;
            max = Math.max(max,value);
            min = Math.min(min,value);
          }
          return [img.naturalWidth,img.naturalHeight,max-min];
        });
        const [w,h,contrast] = facts;
        assert(Math.min(w,h)>120 && Math.max(w,h)<=960 && contrast>30 && (h>w)===touch,JSON.stringify(facts));
        if (touch) assert(Math.abs(w/h-.8)<.008, "Saved photo matches the 4:5 phone finder");
        const shown = await image.boundingBox();
        assert(shown && shown.width > (touch ? 175 : 430),"The proof is large enough to judge");
        const src = await image.getAttribute("src");
        assert(src?.startsWith("data:image/jpeg;base64,/9j/") && src.length<900000);
        await shot(tag+"-review");
        return src;
      };
      const exerciseCamera = async () => {
        const camera = () => p.evaluate(() => {
          const {camera} = window.__town.g;
          return {fov:camera.fov,q:camera.quaternion.toArray()};
        });
        await pause(); await click(".pause .pf-return");
        assert.equal(await p.locator(".portfolio [data-task=near]").count(),0);
        await task("close"); await frame("vera");
        if (!touch) {
          // These shortcuts must not switch into another camera or open
          // the garage over the current one.
          for (const k of ["p","c","Tab"]) await key(k);
          assert(!await p.locator(".sheet:visible").count());
          await p.keyboard.down("w");
          try { assert.equal(await p.evaluate(() => window.__town.g.input.y),0); }
          finally { await p.keyboard.up("w"); }
        }
        const before = await camera();
        if (touch) {
          const cdp = await ctx.newCDPSession(p);
          const drag = (type,x) => cdp.send("Input.dispatchTouchEvent",{
            type,touchPoints:x ? [{x,y:334,id:1}] : [],
          });
          await drag("touchStart",157); await drag("touchMove",195); await drag("touchEnd");
          await cdp.detach();
        } else await key("ArrowUp");
        await p.waitForFunction(q => window.__town.g.camera.quaternion.toArray().some((v,i) =>
          Math.abs(v-q[i])>.001),before.q);
        await press("in");
        await p.waitForFunction(fov => window.__town.g.camera.fov < fov-.25,before.fov);
        await press("centre");
        await p.waitForFunction(({q,fov}) => {
          const {camera:c} = window.__town.g;
          return Math.abs(c.fov-fov)<.01 && c.quaternion.toArray().every((v,i) => Math.abs(v-q[i])<.001);
        },before);
        assert(!await p.evaluate(() => !!document.pointerLockElement));
      };
      try {
        await p.goto(url,{waitUntil:"domcontentloaded",timeout:35000});
        await launch();
        assert.equal(await data(),null);
        assert.match(await p.locator(".portfolio .fr-wallet").innerText(),/\$120/);
        assert.equal(await p.locator(".fr-tile:disabled").count(),3);
        if (!touch) {
          for (const k of ["Tab","Tab","Tab","Shift+Tab","Shift+Tab","Shift+Tab"]) {
            await key(k);
            assert(await p.evaluate(() => !!document.activeElement.closest(".panel.portfolio")));
          }
        }
        await shot("invitation");
        await task("route"); await phase("vera","trip");
        await press("journal"); await task("close"); await phase("vera","trip");
        await press("journal"); await task("leave"); await clean();
        assert.deepEqual(await data(),{pages:{}});
        await toJournal();
        const lead = touch ? "lola" : "tere";
        const choices = touch ? [1,1,0,1] : [0,0,1,0];
        const accepted = {};
        let balance = paidShift.paid;
        for (const [index,id] of jobs.entries()) {
          await p.locator(".fr-tile[data-page="+id+"][aria-current=true]").waitFor();
          assert.equal(await p.locator(".fr-tile:disabled").count(),3-index);
          if (id==="lola" && !touch) {
            await task("route"); await phase(id,"trip");
            await p.locator(".fr-gps b").waitFor();
            await shot("gps");
            const first = await data();
            assert.equal(first.active,id);
            await p.reload({waitUntil:"domcontentloaded",timeout:35000});
            await launch();
            assert.deepEqual(await data(),first);
            assert.equal(await p.locator(".fr-tile[aria-current=true]").getAttribute("data-page"),id);
          }
          await near(id);
          if (id==="studio") {
            await phase(id,"select"); await hitTest();
            assert.equal(await p.locator(".fr-choice img").count(),3);
            await press(lead);
            await p.locator(cmd(lead)+"[aria-pressed=true]").waitFor();
            await shot("window"); await primary(); await frame(id);
            await p.waitForFunction(lead => window.studioPrint?.id === lead && window.__town.g.scene
              .getObjectByName("Foto Roma · El vuelo del colibrí")?.material.map.image === window.studioPrint.canvas,lead);
            assert(await p.evaluate(() => !!window.__town.g.selfPortrait));
            await primary();
            await p.locator(".fr-count").waitFor();
            assert.equal(await p.locator(".fr-lens:disabled").count(),2);
            await primary();
            await p.locator(".fr-count").waitFor({state:"hidden"});
            await frame(id);
          }
          if (id==="vera") {
            await exerciseCamera();
            await pick(1-choices[index]);
            await primary(); await review(id,"discarded");
            if (touch) await press("back"); else await key("q");
            await frame(id);
            assert.deepEqual((await data()).pages,{});
            assert.equal(await p.evaluate(k => localStorage.getItem(k+"-vera"),book),null);
          }
          const side = choices[index];
          await pick(side);
          await p.waitForTimeout(480); await shot(id+"-frame");
          if (id==="tere" && side===1) {
            assert.equal(await p.locator(".fr-finder").getAttribute("data-focus"),"cue");
            await primary();
          }
          if (id!=="studio") {
            await p.locator('.fr-finder[data-focus="ready"] .fr-focus:visible').waitFor({timeout:10000});
          }
          if (!touch && id==="vera") await key("Space");
          else await primary();
          if (id==="studio") { await p.locator(".fr-count").waitFor(); await shot("timer"); }
          const src = await review(id);
          assert.equal((await data()).pages[id],undefined);
          await primary(); await phase(id,"sent"); await hitTest();
          const saved = await data(), page = saved.pages[id];
          assert.equal(saved.active,undefined);
          assert.equal(page.pick,side);
          if (id!=="studio") assert(page.best, "The visible gesture earned the "+id+" bonus");
          const earned = fees[index]+(page.best ? 25 : 0);
          balance += earned;
          assert.equal(await p.locator(".fr-result").innerText(),"+$"+earned);
          const negative = await p.evaluate(k => localStorage.getItem(k),book+"-"+id);
          assert(negative === page.revision+"|"+src,"The accepted print was not the reviewed JPEG");
          assert(!Object.values(accepted).includes(src),"Repeated a different assignment's picture");
          accepted[id] = src;
          if (out) writeFileSync(join(out,name+"-"+id+".jpg"),Buffer.from(src.split(",")[1],"base64"));
          if (id==="studio") {
            assert.equal(saved.lead,lead);
            assert.equal(page.best,false);
            assert.match(await p.locator(".fr-reply").innerText(),touch ? /Lola.*globo/s : /laughing/);
          }
          await shot(id+"-sent");
          await primary(); await p.locator(".portfolio .fr-roll").waitFor();
          assert.equal(await p.locator(".fr-tile img").count(),index+1);
          assert((await p.locator(".fr-wallet").innerText()).includes("$"+balance));
          assert.deepEqual(await savedShift(),paidShift);
          assert(!await p.evaluate(() => !!(window.__town.g.portraitSpace || window.__town.g.selfPortrait)));
          await shot(id+"-book");
        }
        const complete = await data();
        const [poster] = await Promise.all([p.waitForEvent("download",{timeout:20000}),task("print")]);
        assert.equal(await poster.failure(),null);
        assert.equal(poster.suggestedFilename(),"Foto-Roma-CDMX.jpg");
        if (out) await poster.saveAs(join(out,name+"-poster.jpg"));
        const dims = await p.locator(".portfolio a[download='Foto-Roma-CDMX.jpg']").evaluate(async link => {
          const img = new Image();
          img.src = link.href;
          await img.decode();
          return [img.naturalWidth,img.naturalHeight];
        });
        assert.deepEqual(dims,[1200,1500]);
        assert.deepEqual(await data(),complete);
        // A replacement self-portrait can change the featured print. The
        // delivery save, payment and the other three prints survive.
        await near("studio");
        await phase("studio","select"); await press("vera"); await primary();
        await frame("studio"); await pick(1-choices[3]); await primary();
        await phase("studio","review"); await primary(); await phase("studio","sent");
        assert.doesNotMatch(await p.locator(".fr-result").innerText(),/\$/);
        const revised = await data();
        assert.equal(revised.lead,"vera");
        assert.notEqual(revised.pages.studio.revision,complete.pages.studio.revision);
        for (const id of jobs.slice(0,3)) assert.deepEqual(revised.pages[id],complete.pages[id]);
        if (touch) await press("leave"); else await key("q");
        await clean();
        await shot("roam"); await toJournal();
        assert((await p.locator(".fr-wallet").innerText()).includes("$"+balance));
        await click(".portfolio .fr-close"); await clean();
        assert.deepEqual(errors,[]);
        console.log("PASS",name,"4 photos, poster, retake, $"+balance);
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
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
