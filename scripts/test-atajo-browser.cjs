// After npm run build and npm run preview, run in another terminal with Playwright Chromium installed:
// node scripts/test-atajo-browser.cjs --url http://127.0.0.1:4173/cdmx-roam/ --cases avenue
// Each scenario opens a new isolated profile. Input is via the real controls.
// New profiles cover old saves, corrupt preferences, storage quota and
// a one-shot WebGL fault during startup. The RNG is seeded per page.
"use strict";
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");
const assert = require("node:assert/strict");
const { driver, lap } = require("./atajo-pilot.cjs");
const PREFIX = "cdmx-atajo-v1-deportivo-manual-";
const previous = {seen:true, done:["reforma","taxi"], records:{bestTip:55}};
const DEFAULTS = ["avenue","cut-phone","breaks","old","quota-phone"];
function fixture({seed,name,previous,PREFIX}) {
  Math.random = () => (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  if (!sessionStorage.getItem("before-atajo")) {
    sessionStorage.setItem("before-atajo","1");
    if (name === "steps-small") localStorage.setItem("cdmx-who","estudiante");
    if (name==="old-invalid") {
      localStorage.setItem("cdmx-time","null");
      localStorage.setItem("cdmx-lang","invalid");
    }
    if (name.startsWith("old")) localStorage.setItem("cdmx-stories-v1",JSON.stringify(previous));
    if (name.startsWith("quota")) {
      localStorage.setItem(PREFIX+"avenue","not-a-number");
      localStorage.setItem(PREFIX+"avenue-backup","-1");
    }
  }
  if (name.startsWith("quota")) {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
      if (key.startsWith(PREFIX)) throw new DOMException("Full","QuotaExceededError");
      set.call(this,key,value);
    };
  }
}
async function play(browser, url, name, out, seed) {
  const skip = name.startsWith("skip");
  const both = name === "short-land" || name === "both-small";
  const touch = name.includes("phone") || name.endsWith("small") || name.endsWith("land") || name.endsWith("tablet");
  const screen = name.endsWith("tablet") ? {width:512,height:800} :
    name.endsWith("short-land") ? {width:568,height:320} :
    name.endsWith("land") ? {width:844,height:390} :
    name.endsWith("small") ? {width:320,height:568} : {width:390,height:844};
  const ctx = await browser.newContext({
    ...(touch ? {isMobile:true,hasTouch:true,screen,viewport:screen,deviceScaleFactor:2} :
      {viewport:{width:1280,height:720}}),
    locale:name==="land" || !touch ? "en-US" : "es-MX",
    reducedMotion:name==="small" || name.startsWith("quota") ? "reduce" : "no-preference",
  });
  const p = await ctx.newPage();
  const d = await driver(p,touch);
  const errors = [], warnings = [], report = {name,seed,errors,warnings,rematches:[],runs:[]};
  const shot = async tag => {
    if (out) await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:85,timeout:4500});
  };
  const storage = () => p.evaluate(prefix => {
    const race = Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith(prefix)));
    return {race,early:localStorage.getItem("cdmx-turno-v1"),stories:localStorage.getItem("cdmx-stories-v1")};
  },PREFIX);
  const idle = () => p.evaluate(() => {
    const {x,y,gas,brake,handbrake} = window.__town.g.input;
    return !x && !y && !gas && !brake && !handbrake;
  });
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",msg=>{
    if (msg.type()==="error") errors.push(msg.text());
    else if (msg.type()==="warning") warnings.push(msg.text());
  });
  p.on("response",r=>{if (r.status()>=400) errors.push(r.status()+" "+r.url());});
  const where = new URL(url);
  if (skip) where.searchParams.set("turno","1");
  where.searchParams.set("time",name==="old-invalid" ? "day" : "dia");
  where.searchParams.set("q",touch ? "low" : "high");
  const parked = name === "parking", steps = name.startsWith("steps-");
  if (steps) {
    where.searchParams.set("at","907.031,1327.183,-2.9082");
    where.searchParams.set("qa","1");
  }
  if (parked) {
    // A real garage car starting ~45 metres along the launch lane.
    where.searchParams.set("at","928.7218,1313.9404,1.7770");
    where.searchParams.set("qa","1");
  }
  const ready = () => p.waitForFunction(()=>window.__town?.ready,null,{timeout:100000});
  const pause = () => d.click(".bar .pauseb");
  const old = name.startsWith("old");
  const recovery = name.startsWith("wander"), solo = name.startsWith("quiet-");
  const quiet = async v => p.waitForFunction(want =>
    document.querySelector("#ui").classList.contains("quiet-roam") === want, v, {timeout:1800});
  try {
    await p.addInitScript(fixture,{seed,name,previous,PREFIX});
    const rotate = name.startsWith("rotate-");
    const shader = name === "shader";
    if (shader) await p.addInitScript(()=>{
      const gl = WebGL2RenderingContext.prototype;
      const original = gl.shaderSource;
      gl.shaderSource = function(...args) {
        if (this.canvas.id === "view" && !sessionStorage.getItem("qa-shader") &&
            Number(document.querySelector(".title [aria-valuenow]")?.getAttribute("aria-valuenow")) >= 48) {
          sessionStorage.setItem("qa-shader","1");
          throw new Error("Synthetic shader fault");
        }
        return original.apply(this,args);
      };
    });
    await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:35000});
    if (rotate) {
      await p.waitForFunction(()=>Number(document.querySelector(".title [aria-valuenow]")?.getAttribute("aria-valuenow")) >= 4 &&
        document.querySelector("#view").style.width && !window.__town);
      await p.setViewportSize({width:screen.height,height:screen.width});
      report.rotatedAt = await p.evaluate(()=>document.querySelector(".title [aria-valuenow]")?.getAttribute("aria-valuenow"));
    }
    if (shader) {
      const recover = p.getByRole("button",{name:"Reload city"});
      await recover.waitFor({timeout:45000});
      await p.waitForFunction(()=>document.activeElement?.textContent==="Reload city" && !window.__town);
      await shot("fault");
      assert.equal(errors.length,1);
      assert.match(errors[0],/^Graphics startup failed.*Synthetic shader fault/s);
      report.injected = errors.shift();
      await Promise.all([p.waitForEvent("domcontentloaded"),p.keyboard.press("Enter")]);
    }
    await ready();
    if (name==="old-invalid") {
      assert.deepEqual(await p.evaluate(()=>[__town.g.time,__town.g.lang,localStorage.getItem("cdmx-time"),
        localStorage.getItem("cdmx-lang")]),["atardecer","en","null","invalid"]);
    }
    if (rotate || shader) {
      await shot("ready");
      report.size = await p.evaluate(()=>{
        const {camera,renderer} = window.__town.g;
        const c = renderer.domElement, ratio = renderer.getPixelRatio();
        return {w:innerWidth,h:innerHeight,aspect:camera.aspect,ratio,css:[c.style.width,c.style.height],drawing:[c.width,c.height]};
      });
      const {w,h,aspect,ratio,css,drawing} = report.size;
      if (rotate) assert.deepEqual([w,h],[screen.height,screen.width]);
      assert(Math.abs(aspect-w/h)<1e-5,"stale title camera on rotate");
      assert.deepEqual(css,[w+"px",h+"px"]);
      assert.deepEqual(drawing,[Math.floor(w*ratio),Math.floor(h*ratio)]);
      await d.click(".title .start");
      await p.waitForFunction(()=>window.__town.g.mode==="walk");
      await shot("walk");
      assert.deepEqual(errors,[]);
      console.log("PASS",name,report.rotatedAt,report.size);
      return;
    }
    if (steps) {
      await p.waitForFunction(()=>window.__town.g.mode==="walk");
      await d.wait(850);
      report.jump = await rollJump(p,d,shot);
      assert.deepEqual(errors,[]);
      console.log("PASS",name,report.jump);
      return;
    }
    if (parked) {
      await p.waitForFunction(()=>window.__town.g.mode==="walk");
      await d.key("c");
      await d.click('.ridecard:has-text("Taxi Rosa")');
      await p.waitForFunction(()=>window.__town.g.vehicle==="taxi_rosa");
      report.taxi = await p.evaluate(() => {
        const car = [...__town.fleet.cars].find(c=>c.state==="player");
        return {x:car.x,z:car.z,slot:car.slot};
      });
      assert(Math.hypot(report.taxi.x-928.72,report.taxi.z-1313.94) < 8);
    }
    if (skip) {
      await d.click(".title .start");
      await p.locator(".pt[data-stage=start]").waitFor();
    }
    const t = Date.now();
    if (skip) {
      if (touch) await d.click(".pt [data-action=skip]");
      else await d.key("q");
      await p.locator(".aj-invite").waitFor({timeout:4000});
      assert.equal((await d.read()).car,"moto");
    } else if (!parked) {
      await d.click(".title .start");
      await p.waitForFunction(()=>window.__town.g.mode==="walk");
    }
    await d.wait(940);
    const before = await storage();
    await shot("roam");
    if (!skip && !parked) assert(!await p.locator(".aj-invite").isVisible(),"Free roam starts without a race prompt");
    if (skip && touch) {
      const accessible = await p.locator(".aj-invite").evaluate(btn => {
        const b = btn.getBoundingClientRect();
        if (!b.width || !b.height || b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) return false;
        // Check both the middle and the edges. A nearby story or a pedal
        // can steal part of a target even if a tap at its centre succeeds.
        const primary = [0.1, .5, .9].every(t =>
          btn.contains(document.elementFromPoint(b.left + b.width*t, b.top + b.height/2)));
        return primary && [...document.querySelectorAll(".ms-ticket,.corner,.hud .pad,.bar button,.hud .tools button")].every(other => {
          const r = other.getBoundingClientRect();
          return !r.width || !r.height || r.right<=b.left || r.left>=b.right || r.bottom<=b.top || r.top>=b.bottom;
        });
      });
      assert(accessible, "Race invitation collides with navigation or controls");
    }
    if (recovery || solo) {
      if (touch) {
        await pause();
        if (!await p.locator(".pause .settings").evaluate(el => el.open)) {
          await d.click(".pause .settings summary");
        }
        await d.click('.pause [aria-label="Interfaz en paseo"] button:last-child');
        await shot("setting");
        await d.click(".pause .x");
      } else await d.key("F2");
      await quiet(true);
      await shot("quiet");
      if (solo) {
        await d.click(".hud .pill:visible");
        await p.waitForFunction(()=>window.__town.g.vehicle==="deportivo",null,{timeout:2300});
        report.access = Date.now()-t;
        assert(report.access < 15000);
        await d.wait(750);
        await shot("seat");
        const room = await p.evaluate(()=>{
          const rect = selector=>document.querySelector(selector).getBoundingClientRect();
          return rect(".pad.gas").top-rect(".tools .exit").bottom;
        });
        assert(room>=5,"Exit should clear Gas by a finger gap, got "+room);
        report.solo = await thumbDrive(p,d,shot);
        assert(await idle());
        assert.deepEqual(await storage(),before);
        assert.deepEqual(errors,[]);
        console.log("PASS",name,report.access,report.solo);
        return;
      }
      if (touch) {
        assert(await p.locator(".bar .pauseb").isVisible());
        await pause();
      }
    }
    if (name === "double") {
      await d.key("n");
      await p.locator(".cdmx-radar").waitFor({state:"hidden",timeout:2000});
      await d.key("F2");
      await quiet(true);
    }
    const viaPause = !skip && (old || touch);
    if (viaPause && !await p.locator(".pause .aj-item").isVisible()) { await pause(); await d.wait(390); }
    await d.grid(viaPause ? ".aj-item" : touch ? ".aj-invite" : "j");
    report.access = Date.now()-t;
    assert(report.access<15000, "Car took "+report.access+" ms after free roam");
    await d.wait(600);
    assert.equal((await d.read()).phase,"grid");
    await shot("grid");

    async function rematch(button) {
      const elapsed = button ? await d.grid(button) : await d.retry();
      report.rematches.push(elapsed);
      assert(elapsed<2000, "Resident rematch "+elapsed+"ms");
      await d.wait(220);
      assert(await idle());
      const r = await d.read();
      assert.equal(r.phase,"grid");
      assert.equal(r.timer,"0:00.00");
      assert.equal(r.v,0);
      assert(!r.branch && !r.split);
    }
    async function run(branch,max) {
      const result = await lap(d,branch,{max});
      await d.wait(260);
      await shot(branch+"-"+report.runs.length);
      const words = await p.locator(".aj-result").innerText();
      report.runs.push({...result,branch,words});
      assert(words.includes("Luz"));
      const playerTime = await p.locator(".aj-time").innerText();
      assert.match(playerTime,/Tú|You/);
      assert(playerTime.includes(result.finish),"Timer and photo finish must match");
      const luz = await p.locator(".aj-detail-time").innerText();
      assert.match(luz,/Luz\s+\d+:\d{2}\.\d{2}/);
      const margins = await p.locator(".aj-margins b").allTextContents();
      assert.equal(margins.length,2,"Keep both landmark comparisons on the receipt");
      for (const m of margins) assert.match(m,/^(?:(?:Tú|You|Luz) (?:by|por) (?:\d+\.\d\d s|\d+:\d{2}\.\d\d)|Tie|Empate)$/);
      const cs = stamp => {
        const [,min,sec,frac] = stamp.match(/(\d+):(\d{2})\.(\d\d)/);
        return 6000*Number(min)+100*Number(sec)+Number(frac);
      };
      const gap = cs(result.finish)-cs(luz);
      assert.match(margins[1],gap < 0 ? /^(Tú|You) / : gap > 0 ? /^Luz / : /^(Tie|Empate)$/);
      if (gap) {
        const shown = margins[1].includes(":") ? cs(margins[1]) : Math.round(parseFloat(margins[1].match(/\d+\.\d\d/)[0])*100);
        assert.equal(shown,Math.abs(gap),"Margin must agree with both finish clocks");
      }
      assert(await idle());
      return words;
    }
    if (name.startsWith("roll-")) {
      await rollPedals(p,d,shot);
      await pause();
      await rematch(".aj-restart");
      await d.leave();
      await d.wait(550);
      await checkRoad(p);
      await shot("onward");
      await d.click(".bar .view");
      await d.wait(480);
      await checkRoad(p);
      await shot("dash");
      assert.deepEqual(await storage(),before);
    } else if (parked) {
      const expectTaxi = async stored => {
        await p.waitForFunction(({slot,x,z,stored})=>{
          const {g,fleet}=__town;
          const c=[...fleet.cars].find(c=>c.slot===slot);
          return c?.own && c.kind.id==="taxi_rosa" && c.state==="parked" && c.stored===stored &&
            Math.hypot(c.x-x,c.z-z)<.04 && (stored ? c.lod<0 : c.lod>=0) &&
            g.collider.dynamic.some(d=>d.owner===c)!==stored;
        },{...report.taxi,stored},{timeout:1800});
      };
      await expectTaxi(true);
      await d.set("w"); await d.wait(2760); await d.set();
      assert((await d.read()).v>28,"Taxi blocked launch");
      await rematch();
      await expectTaxi(true);
      await d.leave();
      await expectTaxi(false);
      assert.deepEqual(await storage(),before);
    } else if (skip) {
      assert(!await p.locator(".aj-invite").isVisible());
      assert.equal((await d.read()).car,"deportivo");
      await d.leave();
      assert.deepEqual(await storage(),before);
    } else if (recovery) {
      await quiet(false);
      const at = await d.read();
      await d.set("s");
      await p.locator(".aj-rescue").waitFor({state:"visible",timeout:6500});
      await d.set();
      await shot("wrong");
      const lost = await d.read();
      assert.equal(lost.phase,"lost");
      assert(Math.hypot(lost.x-at.x,lost.z-at.z)>12);
      if (touch) await d.click(".aj-rescue");
      else await d.key("z");
      await p.locator(".aj-rescue").waitFor({state:"hidden",timeout:2500});
      await d.wait(350);
      const restored = await d.read();
      assert.equal(restored.phase,"race");
      assert(Math.hypot(restored.x-at.x,restored.z-at.z)<3);
      assert(restored.timer > lost.timer);
      assert.equal(restored.v,0);
      assert(await idle());
      await shot("restored");
      // Apply torque against a brake on the correct street. Once offered,
      // recovery must survive lifting a thumb to reach the button.
      await d.set("w");
      await d.wait(1070);
      await d.set("w","s");
      await p.locator(".aj-rescue").waitFor({state:"visible",timeout:5500});
      await d.set();
      await d.wait(500);
      const stuck = await d.read();
      assert(stuck.phase==="lost" && stuck.reset && stuck.v<1.8);
      await shot("stuck");
      if (touch) await d.click(".aj-rescue");
      else await d.key("z");
      await p.locator(".aj-rescue").waitFor({state:"hidden",timeout:2500});
      await d.wait(340);
      const backed = await d.read();
      assert(backed.phase==="race" && backed.timer>stuck.timer);
      assert(Math.hypot(backed.x-at.x,backed.z-at.z)<3);
      await d.leave();
      await quiet(true);
      if (touch) {
        assert(await p.locator(".bar .view").isVisible());
        assert(await p.locator(".pad.gas").isVisible());
        const [left,right] = await Promise.all([".tools .horn",".tools .exit"].map(sel=>
          p.locator(sel).boundingBox()));
        assert(left && right && left.x+left.width<screen.width*.29 && right.x>screen.width*.71);
        await d.set("w");
        await d.wait(490);
        await d.set();
        assert((await d.read()).v>2);
      } else {
        await d.key("F2");
        await quiet(false);
        await d.grid("j");
        await d.key("e");
        await p.waitForFunction(()=>window.__town.g.mode==="walk",null,{timeout:3000});
        assert.equal(await p.locator(".aj").count(),0);
        await d.key("c");
        assert.equal((await d.read()).paused,false,"Free-roam Garage keeps traffic moving");
        await d.click('.ridecard:has-text("Taxi Rosa")');
        await p.waitForFunction(()=>window.__town.g.vehicle==="taxi_rosa",null,{timeout:5000});
      }
      assert.deepEqual(await storage(),before);
    } else if (name==="breaks" || name==="small" || name==="land") {
      if (touch) {
        await d.set("w","s","d");
        await d.wait(330);
        const input = await p.evaluate(()=>window.__town.g.input);
        assert(input.gas>.9 && input.brake>.9 && input.x>.9,"three independent contacts");
        await shot("hold");
        assert.equal((await d.read()).phase,"grid","no clock on overlapping pedals at rest");
        await d.cancel();
        await d.wait(180);
        assert(await idle(),"touchcancel must release everything");
      }
      await d.set("w");
      await d.wait(1500);
      assert.equal((await d.read()).phase,"race");
      // Window deactivation should never leave gas or steering stuck.
      await p.evaluate(()=>window.dispatchEvent(new Event("blur")));
      await d.wait(130);
      assert(await idle());
      await d.set();
      if (!(await d.read()).paused) await pause();
      await d.wait(380);
      const a = await d.read();
      assert(a.paused);
      await shot("pause");
      await d.click(".pause .help summary");
      const help = await p.locator(".pause .help").innerText();
      await p.locator(".pause .help").scrollIntoViewIfNeeded();
      await shot("help");
      await d.click(".pause .help summary");
      assert.doesNotMatch(help,/Radio/);
      if (touch) {
        assert.match(help,/Derrape|Drift/);
        assert.match(help,/Freno|Brake/);
      } else {
        assert.match(help,/Reiniciar la carrera|Restart race/);
        assert.match(help,/Salir de la carrera|Leave race/);
        for (const shortcut of ["c","Shift+g","l","Tab"]) {
          await d.key(shortcut);
          assert(await p.locator(".pause .aj-restart").isVisible(),shortcut+" left race Pause");
          assert((await d.read()).paused);
        }
      }
      await d.wait(420);
      const b = await d.read();
      assert.deepEqual([b.timer,b.x,b.z],[a.timer,a.x,a.z]);
      await rematch(".aj-restart");
      if (!touch) {
        for (let i=0;i<12;i++) {
          await d.set("w");
          await d.wait(330);
          await rematch("r");
        }
      }
      await d.set("w");
      await d.wait(820);
      await d.set();
      await d.leave();
      assert.equal((await d.read()).car,"deportivo");
      assert.deepEqual(await storage(),before);
    } else if (old && touch) {
      assert.deepEqual(JSON.parse(before.stories),previous);
      await d.leave();
      assert.deepEqual(await storage(),before);
    } else if (old) {
      assert.deepEqual(JSON.parse(before.stories),previous);
      await d.set("w");
      await d.wait(1480);
      await d.set();
      await p.reload({waitUntil:"domcontentloaded"});
      await ready();
      assert.deepEqual(await storage(),before);
      assert.equal(await p.locator(".aj").count(),0);
      await d.click(".title .start");
      await p.waitForFunction(()=>window.__town.g.mode==="walk");
      await pause();
      await d.click(".pause .pause-more");
      await d.click(".visits-menu summary");
      await d.click('.visits-menu [data-visit="xochimilco"]');
      await d.key("j");
      assert(await p.locator("dialog.visits-host[open]").isVisible(),"J interrupted a visit");
      assert((await d.read()).paused);
      await d.key("Escape");
      assert(await p.locator(".pause .aj-item").isVisible());
      await d.grid("j");
      await d.wait(390);
      await d.leave();
      assert.equal((await d.read()).car,"deportivo");
      assert.deepEqual(await storage(),before);
    } else {
      const branch = name.startsWith("cut") ? "cut" : "avenue";
      const quota = name.startsWith("quota");
      const twice = name.startsWith("double");
      const late = name==="late";
      const words = await run(branch,late ? 18 : twice ? 26 : 35);
      if (late) assert.match(words,/pastries/);
      if (twice) {
        assert.match(words,/Ganó Luz|Luz wins/);
        await rematch();
        const again = await run(branch,35);
        assert.match(again,/Le bajaste|You shaved off/);
      }
      if (both) {
        await rematch();
        await run("cut",33);
        await p.locator(".aj-other").waitFor();
        await shot("both");
        const reachable = await p.locator(".aj-result button:visible").evaluateAll(buttons =>
          buttons.every(el => {
            const {x,y,width,height} = el.getBoundingClientRect();
            return y+height<=innerHeight && x+width<=innerWidth &&
              el.contains(document.elementFromPoint(x+width/2,y+height/2));
          }));
        assert(reachable, "Result buttons must remain visible with two scores");
      }
      const after = await storage();
      assert.equal(after.early,before.early);
      assert.equal(after.stories,before.stories);
      if (quota) {
        assert.match(words,/Esta sesión|This session/);
        assert.deepEqual(after.race,before.race);
      } else {
        const k = PREFIX+branch;
        assert.match(after.race[k],/^[1-9]\d+$/);
        assert.equal(after.race[k],after.race[k+"-backup"]);
        assert.equal(Object.keys(after.race).length,both ? 4 : 2);
      }
      if (twice) {
        assert.match(await p.locator(".aj-lead").innerText(),/Night race|Carrera nocturna/);
        await d.click(".aj-lead");
        await p.locator(".aj").waitFor({state:"detached",timeout:2500});
        await quiet(false);
        await p.locator(".cdmx-radar").waitFor({state:"visible",timeout:2000});
        await p.locator(".pt-contact").waitFor({state:"visible",timeout:3500});
        assert.match(await p.locator(".pt-contact").innerText(),/Zócalo/);
        // The winner may have picked the pin at full speed. With no new
        // input, the car should still brake and wait for the next drive.
        await p.waitForFunction(()=>window.__town.g.speed<.5,null,{timeout:4200});
        await shot("routed");
        await d.set("w");
        await p.waitForFunction(()=>window.__town.g.speed>3,null,{timeout:1500});
        await d.set();
      } else {
        await rematch();
        await shot("again");
        await d.leave();
      }
      assert.equal((await d.read()).car,"deportivo");
      assert.deepEqual(await storage(),after);
      if (name === "avenue") {
        // A race finish alone should count as a save on a fresh profile.
        await p.reload({waitUntil:"domcontentloaded"});
        await ready();
        assert.match(await p.locator(".title .start").innerText(),/Continue/i);
        await shot("return");
        await d.click(".title .start");
        await p.waitForFunction(()=>window.__town.g.mode==="walk");
        assert.deepEqual(await storage(),after);
      }
    }
    await d.wait(440);
    await shot("out");
    assert.deepEqual(errors,[]);
    console.log("PASS",name,report.access,report.rematches,report.runs.map(r=>r.words));
  } catch (err) {
    report.failure = err.stack;
    await shot("failed").catch(()=>{});
    throw err;
  } finally {
    if (out) writeFileSync(join(out,name+".json"),JSON.stringify(report,null,1));
    await d.close().catch(()=>{});
    await ctx.close();
  }
}
// Keep the same two contacts on the glass through a direction change,
// threshold braking, a slide and the catch. CDP's pointer IDs are opaque.
async function touchPads(p) {
  const cdp = await p.context().newCDPSession(p);
  const send = (event,...touchPoints) => cdp.send("Input.dispatchTouchEvent",{type:"touch"+event,touchPoints});
  const at = async (key,id) => {
    const b = await p.locator(".pad."+key).boundingBox();
    assert(b, key+" visible");
    return {x:b.x+b.width/2,y:b.y+b.height/2,id};
  };
  return {cdp,send,at};
}

async function rollJump(p,d,shot) {
  const {cdp,send,at} = await touchPads(p);
  const stick={x:43,y:308,id:11};
  try {
    await p.evaluate(()=>{
      const {g}=window.__town;
      window.leaps=[];
      for (const event of ["jump","land"]) g.on(event,()=>{
        window.leaps.push({event,x:g.focus.x,z:g.focus.z,v:g.speed});
      });
    });
    const run=await at("run",22), jump=await at("jump",22);
    await send("Start",stick);
    await send("Move",{...stick,y:231});
    await send("Start",run);
    await d.wait(1180);
    assert(await p.evaluate(()=>window.__town.g.input.run));
    await send("Move",jump);
    await d.wait(195);
    await shot("jump");
    await d.wait(420);
    const pair=await p.evaluate(()=>window.leaps);
    assert.deepEqual(pair.map(e=>e.event),["jump","land"]);
    const range=Math.hypot(pair[1].x-pair[0].x,pair[1].z-pair[0].z);
    assert(range>3.2 && pair[1].v>7.5, "keep sprint momentum");
    await send("Move",run);
    await d.wait(200);
    assert(await p.evaluate(()=>window.__town.g.input.run && !window.__town.g.input.jump));
    await send("Cancel");
    await d.wait(290);
    assert(await p.evaluate(()=>{
      const {x,y,run,jump}=window.__town.g.input;
      return !x && !y && !run && !jump && window.leaps.length===2;
    }));
    await shot("stop");
    return range;
  } finally {
    await send("Cancel").catch(()=>{});
    await cdp.detach();
  }
}

async function checkRoad(p) {
  const boxes = await p.evaluate(()=>["horn","radio","exit"].map(name=>{
    const el=document.querySelector(".hud .tools ."+name);
    const {x,y,width:w,height:h}=el.getBoundingClientRect();
    const gas=document.querySelector(".hud .pad.gas").getBoundingClientRect();
    return {name,x,y,w,h,gap:gas.top-y-h,blocksRoad:x+w>innerWidth*.36 && x<innerWidth*.64,
      usable:[.1,.5,.9].every(t=>el.contains(document.elementFromPoint(x+t*w,y+h*.5)))};
  }));
  for (const box of boxes)
    assert(box.w>=43 && box.h>=43 && !box.blocksRoad && box.usable && box.gap>=5,JSON.stringify(box));
  if (p.viewportSize().width < 400) {
    assert(boxes[1].x>=p.viewportSize().width*.76,"radio covers the car in portrait");
  }
}

async function thumbDrive(p,d,shot) {
  const {cdp,send,at} = await touchPads(p);
  const origin=await p.evaluate(()=>({x:72,y:innerHeight-76,id:1}));
  const move = x=>send("Move",{...origin,x:origin.x+x});
  const read = ()=>p.evaluate(()=>{
    const {g}=window.__town;
    const {gas,brake,handbrake,x}=g.input;
    return {gas,brake,handbrake,x,heading:g.heading,speed:g.speed};
  });
  try {
    const gas=await at("gas",2),brake=await at("brake",2);
    await send("Start",origin);
    await send("Start",gas);
    await d.wait(830);
    const start=await read();
    assert(start.gas && start.speed>5);
    await move(22);
    await d.wait(120);
    const steer=await read();
    assert(steer.gas && steer.x>.1 && steer.x<.6,"fine steering at speed");
    await shot("steer");
    await move(-22);
    await send("Move",brake);
    await d.wait(80);
    const catchTurn=await read();
    assert(catchTurn.x<-.1 && catchTurn.brake && !catchTurn.gas && !catchTurn.handbrake);
    assert(Math.abs(catchTurn.heading-start.heading)>.01,"steering reached the tyres");
    await send("End",origin);
    await p.waitForFunction(()=>window.__town.g.speed<.7,null,{timeout:2600});
    await send("End",brake);
    await shot("stopped");
    await d.click(".bar .view");
    await d.wait(500);
    await shot("inside");
    await d.click(".tools .exit");
    await p.waitForFunction(()=>window.__town.g.mode==="walk",null,{timeout:3500});
    await shot("street");
    return {start,steer,catchTurn};
  } finally {
    await send("Cancel").catch(()=>{});
    await cdp.detach();
  }
}

async function rollPedals(p,d,shot) {
  const {cdp,send,at} = await touchPads(p);
  const test = async (x,y,slide=false) => {
    // Chromium aligns adjacent touch moves with the next animation frame.
    const actual = await p.evaluate(async ()=> {
      await new Promise(requestAnimationFrame);
      const {x,y,handbrake,gas,brake} = window.__town.g.input;
      return [x||0,y||0,handbrake,gas,brake];
    });
    assert.deepEqual(actual,[x,y,slide,+(y>0),+(y<0)]);
  };
  try {
    const left=await at("turn-left",1), right=await at("turn-right",1);
    const gas=await at("gas",2), slide=await at("drift",2), brake=await at("brake",2);
    await send("Start",left);
    await send("Start",gas);
    await test(-1,1);
    await send("Move",right);
    await test(1,1);
    await send("Move",slide);
    await test(1,0);
    await send("Move",brake);
    await d.wait(107);
    await test(1,-1);
    await shot("braking");
    await send("End",right);
    await test(0,-1);
    await send("Move",slide);
    await d.wait(135);
    await test(0,0,true);
    await send("Move",gas);
    await test(0,1);
    await send("Move",{...gas,y:gas.y-112});
    await test(0,0);
    await send("Move",brake);
    await test(0,-1);
    await send("End",brake);
    await test(0,0);
    // Roll from the tall part of Gas across the top of the two short
    // pedals. Leaving the strip sideways should also let the car coast.
    const top = (await p.locator(".pad.gas").boundingBox()).y + 7;
    for (const y of [top,gas.y]) {
      await send("Start",{...gas,y});
      await test(0,1);
      for (const f of [.36,.46,.56,.66]) {
        await send("Move",{...gas,y,x:gas.x+(brake.x-gas.x)*f});
        await test(0,0);
      }
      await send("Move",{...brake,y});
      await test(0,-1);
      await send("Move",{...brake,y,x:brake.x-59});
      await test(0,0);
      await send("End",brake);
    }
    await send("Start",gas);
    await send("Move",slide);
    await send("Cancel");
    await d.wait(125);
    await test(0,0);
    await send("Start",left);
    await send("Move",right);
    await send("Start",gas);
    await send("Move",brake);
    await d.key("Escape");
    await p.locator(".pause").waitFor({timeout:2200});
    await test(0,0);
    await d.key("Escape");
    await p.locator(".pause").waitFor({state:"hidden",timeout:2200});
    await send("Move",gas);
    await send("Move",left);
    await test(0,0);
  } finally {
    await send("Cancel").catch(()=>{});
    await cdp.detach();
  }
}

async function check(browser,url,suite=DEFAULTS,out,seed=29) {
  if (out) mkdirSync(out,{recursive:true});
  const failures=[];
  for (const name of suite) {
    assert([...DEFAULTS,"small","land","double","cut","avenue-phone","late","wander","wander-phone",
      "skip","skip-small","skip-land","skip-phone","skip-short-land","parking","old-phone","old-small",
      "old-land","old-short-land","old-invalid","short-land","both-small","roll-small","roll-land",
      "roll-short-land","roll-phone","roll-tablet","steps-phone","steps-small","rotate-phone","rotate-land",
      "shader","quiet-phone","quiet-land","quiet-small","quiet-tablet"].includes(name),name);
    try { await play(browser,url,name,out,seed); }
    catch(e) { console.error("FAIL",name,e); failures.push(name); }
  }
  assert.deepEqual(failures,[]);
}
module.exports = {check};
if (require.main===module) {
  const {values} = parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},seed:{type:"string"},cases:{type:"string"}}});
  (async()=>{
    const {chromium}=require("playwright-core");
    const browser=await chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try {await check(browser,values.url,values.cases?.split(","),values.out,Number(values.seed??29));}
    finally {await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
