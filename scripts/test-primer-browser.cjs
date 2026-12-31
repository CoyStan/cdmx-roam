// Start the game locally, then run node scripts/test-primer-browser.cjs --url http://127.0.0.1:5199/cdmx-roam/
// Supply --channel chrome for installed Chrome. Pass --out <directory> for compressed evidence.
// One page at a time. No player positions, scores or clocks are changed during an active ride.
"use strict";
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");

const KEY = "cdmx-turno-v1", OLD = "cdmx-stories-v1";
const legacy = JSON.stringify({ seen:true, done:["reforma","taxi"], id:"centro", step:2, records:{ bestTip:55 } });
const origin = { x:907.031, z:1327.183, heading:.364 };
const cases = ["reload","old","free","direct","focus","straight","small","bootContext","context","light","settings","night","keyboard","touch","highTouch","quota","brake","brakeTouch"];
const onPhone = { viewport:{width:390,height:844}, screen:{width:390,height:844},
  locale:"es-MX", isMobile:true, hasTouch:true, deviceScaleFactor:2 };

async function check(browser, url, suite = cases, out) {
  if (out) mkdirSync(out, {recursive:true});
  for (const name of suite) {
    assert(cases.includes(name), "Unknown scenario " + name);
    const phone = ["touch","highTouch","small","quota","brakeTouch"].includes(name);
    const screen = name === "small" ? {width:320,height:568} : name === "quota" ? {width:360,height:840} : onPhone.screen;
    const ctx = await browser.newContext(phone ? {...onPhone,viewport:screen,screen} :
      {viewport:{width:1280,height:720}, locale:"en-US", reducedMotion:name==="free" ? "reduce" : "no-preference"});
    try {
      const p = await ctx.newPage(), errors = [];
      p.setDefaultTimeout(6500);
      p.on("pageerror", e => errors.push(String(e)));
      p.on("console", e => { if (e.type() === "error") errors.push(e.text().slice(0,220)); });
      p.on("response", r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
      const where = new URL(url);
      if (name === "bootContext") await p.addInitScript(() => {
        if (sessionStorage.getItem("lost-once")) return;
        const watch = new MutationObserver(() => {
          const percent = Number.parseInt(document.querySelector(".title .pct")?.textContent,10);
          if (!(percent >= 48 && percent < 90)) return;
          watch.disconnect();
          sessionStorage.setItem("lost-once","1");
          document.querySelector("#view").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
        });
        watch.observe(document, { childList:true, subtree:true });
      });
      if (name === "direct") where.searchParams.set("at","-54,27,2.03");
      if (!["old","free","direct","night","reload","bootContext"].includes(name)) where.searchParams.set("turno","1");
      await p.addInitScript(()=>localStorage.setItem("cdmx-turno-steering","1"));
      if (name === "light" || name === "context" || name === "highTouch") where.searchParams.set("q","high");
      if (name === "highTouch") await p.addInitScript(() => {
        // Check allocations at the GL boundary. The source files are the
        // same 256 × 2048 WebPs regardless of the mobile quality setting.
        const gl = WebGL2RenderingContext.prototype, allocate = gl.texStorage3D;
        window.roadLayers = [];
        gl.texStorage3D = function(target,levels,format,w,h,d) {
          if (target === this.TEXTURE_2D_ARRAY && d === 8 && w === h) window.roadLayers.push(w);
          return allocate.apply(this,arguments);
        };
      });
      if (name === "quota") await p.addInitScript(key => {
        // A real checkpoint near the stop, synthetic elapsed time and quota.
        localStorage.setItem(key, JSON.stringify({runs:0,paid:0,bestTip:0,
          interrupted:{leg:3,metres:866,elapsed:132,bumps:0,parked:true}}));
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k,v) {
          if (k === "cdmx-turno-foto-v1") throw new DOMException("Full", "QuotaExceededError");
          return set.call(this,k,v);
        };
      }, KEY);
      if (name === "night") {
        // Exercise the real follow-on invitation at its starting point.
        where.searchParams.set("at","3660,-701,-1.71");
        await p.addInitScript(key => localStorage.setItem(key,JSON.stringify({runs:1,paid:120,bestTip:35,bestTime:69})),KEY);
      }
      if (name === "old") await p.addInitScript(({key,legacy,origin}) => {
        localStorage.setItem(key,legacy);
        localStorage.setItem("cdmx-walk-v1",JSON.stringify(origin));
        localStorage.setItem("cdmx-time","atardecer");
        localStorage.setItem("cdmx-lang","es");
        localStorage.setItem("cdmx-sound","0");
        localStorage.setItem("cdmx-who","estudiante");
      },{key:OLD,legacy,origin});
      // Deterministic traffic, same browser events and physics as the live game.
      await p.addInitScript(() => {
        let i = 42;
        Math.random = () => ((i=(Math.imul(1664525,i)+1013904223)>>>0)/4294967296);
      });
      const ready = () => p.waitForFunction(() => window.__town?.ready, null, {timeout:100000});
      const shot = async tag => {
        if (out) await p.screenshot({path:join(out,name+"-"+tag+".jpg"), quality:84});
      };
      const click = sel => phone ? p.locator(sel).tap() : p.locator(sel).click();
      const key = k => p.keyboard.press(k);
      const wait = ms => p.waitForTimeout(ms);
      const stage = s => p.locator(".pt[data-stage="+s+"]").waitFor({timeout:15000});
      const data = () => p.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
      const idle = () => p.waitForFunction(() => !document.querySelector(".pt") && !window.__town.g.paused);
      async function checkRoam(walk = false) {
        await idle();
        const [mode, guided, end, active] = await p.evaluate(() => {
          const {g} = window.__town, ui = document.querySelector("#ui");
          return [g.mode,!!(g.bikeGuide || g.missionDrive),ui.classList.contains("turno-end"),ui.classList.contains("turno-on")];
        });
        if (walk) assert.equal(mode,"walk");
        else assert.notEqual(mode,"title");
        assert.deepEqual([guided,end,active],[false,false,false]);
      }
      try {
        await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:35000});
        if (name === "bootContext") {
          const retry = p.getByRole("button",{name:"Reload city"});
          await retry.waitFor({timeout:45000});
          assert(await retry.evaluate(button => button === document.activeElement));
          await p.getByText("Graphics stopped while loading.",{exact:false}).waitFor({timeout:2500});
          assert(!(await p.evaluate(()=>window.__town?.ready)), "boot loss enabled Play");
          assert.equal(await data(),null);
          await shot("restart");
          await Promise.all([p.waitForEvent("domcontentloaded"),key("Enter")]);
        }
        await ready();
        await wait(400); await shot("cover");
        if (name === "bootContext") {
          await key("Enter"); await checkRoam(true);
        } else if (name === "night") {
          await key("Enter"); await checkRoam(true);
          await p.getByText("Photo finish",{exact:false}).first().waitFor();
          await shot("offer");
          await click(".ms-act");
          await p.getByText(/No chilaquiles this time/).first().waitFor({timeout:18000});
          await wait(650); await shot("hello");
          await p.waitForFunction(() => window.__town.g.time === "noche" && window.__town.g.vehicle === "vocho_clasico",null,{timeout:18000});
          await p.locator('.ms[data-state="play"]').waitFor({timeout:12000});
          await p.keyboard.down("w"); await wait(1500); await p.keyboard.up("w"); await shot("race");
          await key("Escape");
          if (!await p.locator(".pause .ms-menu[open]").count()) await click(".pause .ms-menu summary");
          await click(".pause .ms-menu > button:last-child"); await checkRoam();
          assert.equal((await data()).paid,120);
        } else if (name === "old") {
          assert.equal((await p.locator(".title .start").innerText()).toLowerCase(),"continuar");
          assert.match(await p.locator(".title .back").getAttribute("src"),/portada/);
          await click(".title .start");
          await checkRoam(true);
          const [x,z] = await p.evaluate(() => [window.__town.g.focus.x,window.__town.g.focus.z]);
          assert(Math.hypot(x-origin.x,z-origin.z)<1);
          await key("Escape"); await click(".pause .pt-start"); await stage("start");
          await wait(620); await shot("legacy"); await key("q"); await checkRoam();
          const saved = await p.evaluate(k => [k,"cdmx-time","cdmx-lang","cdmx-sound","cdmx-who"].map(a => localStorage.getItem(a)),OLD);
          assert.deepEqual(saved,[legacy,"atardecer","es","0","estudiante"]);
        } else if (name === "direct" || name === "free") {
          if (name === "free") {
            await click(".lang[lang=es]");
            assert.equal(await p.locator(".title .alt-play").isVisible(),false);
            assert.equal(await p.locator(".title .start").innerText(),"Jugar");
            await click(".title .start");
          } else {
            assert.equal(await p.locator(".title .alt-play").isVisible(),false);
            await key("Enter");
          }
          await checkRoam(true); await wait(660);
          const [x,z] = await p.evaluate(() => [window.__town.g.focus.x,window.__town.g.focus.z]);
          const target = name === "direct" ? {x:-54,z:27} : origin;
          assert(Math.hypot(x-target.x,z-target.z)<2);
          assert.equal(await data(),null);
          if (name === "free") assert.equal(await p.locator(".ms:visible").count(),0);
          else {
            // A direct link to Reforma stands at Lola's actual balloon cart.
            // Its local invitation remains, without the old travel tutorial.
            assert.match(await p.locator(".ms:visible").innerText(),/Petal on the loose/i);
            assert.doesNotMatch(await p.locator(".ms-act").innerText(),/go to the angel/i);
          }
          await shot("walk");
        } else {
          if (phone) await click(".title .start"); else await key("Enter");
          if (name==="reload") {
            await checkRoam(true); await key("Escape"); await click(".pause .pt-start");
          }
          await stage(name === "quota" ? "stop" : "start"); await wait(700); await shot("start");
          assert.equal(await p.evaluate(() => window.__town.g.vehicle),"moto");
          if (name === "highTouch") {
            assert.equal(await p.evaluate(() => window.__town.g.quality.tier),"high");
            assert.deepEqual(await p.evaluate(() => window.roadLayers),[256,256]);
          }
          assert.equal((await data()).interrupted.elapsed,name === "quota" ? 132 : 0);
          if (name === "straight") {
            // Even the old opt-in preference must leave every corner to the player.
            // The first right is at z = 1223.36. Brake too late to make
            // the turn, before reaching the shop opposite. Choose our own reset.
            const pose = () => p.evaluate(() => {
              const {focus,heading,speed}=window.__town.g;
              return {x:focus.x,z:focus.z,heading,speed};
            });
            const start = await pose();
            assert.equal(await p.evaluate(()=>localStorage.getItem("cdmx-turno-steering")),"1");
            await p.keyboard.down("w");
            let crossing;
            try {
              await p.waitForFunction(()=>window.__town.g.focus.z<1227,null,{timeout:18000});
              crossing=await pose();
            } finally { await p.keyboard.up("w"); }
            // A guided scooter used to brake down to cornering speed here.
            assert(crossing.speed>17 && Math.cos(crossing.heading-start.heading)>.99,JSON.stringify(crossing));
            await p.keyboard.down("s");
            try { await p.waitForFunction(()=>window.__town.g.speed<2,null,{timeout:6000}); }
            finally { await p.keyboard.up("s"); }
            const reset = p.locator(".pt [data-action=reset]");
            await reset.waitFor({timeout:7000});
            const missed = await pose();
            assert(missed.z<1220 && missed.x<=crossing.x+1,JSON.stringify(missed));
            await shot("missed");
            await key("z");
            await reset.waitFor({state:"hidden"});
            await p.waitForFunction(z=>window.__town.g.focus.z>z+12,missed.z,{timeout:6000});
            await shot("back");
            console.log("Straight on Orizaba",crossing,"missed",missed,"after Z",await pose());
            await key("Escape"); await click(".pause .pt-leave"); await checkRoam();
          } else if (name === "focus") {
            for (const selector of [".bar .view", ".bar .pauseb", ".pt [data-action=skip]"]) {
              await key("Tab");
              assert.equal(await p.evaluate(sel => document.activeElement.matches(sel), selector), true, selector);
            }
            await key("Shift+Tab"); await key("Enter");
            await p.locator(".pause .pt-leave").waitFor();
            assert.equal(await p.locator(".pause .pt-assist").count(),0);
            await key("Escape");
            await key("q"); await checkRoam();
          } else if (name === "brake" || name === "brakeTouch") {
            await p.keyboard.down("w"); await stage("ride"); await wait(880);
            await p.keyboard.up("w");
            await p.evaluate(touch => {
              // Use a single browser task to guarantee a release and new
              // press between two animation frames, even on a fast GPU.
              window.pedal = on => {
                const key = "KeyS", button = document.querySelector(".pad.brake");
                if (touch) button.dispatchEvent(new PointerEvent(on?"pointerdown":"pointerup",
                  {pointerType:"touch",pointerId:807,button:0,cancelable:true,bubbles:true}));
                else window.dispatchEvent(new KeyboardEvent(on?"keydown":"keyup",{code:key,key:"s"}));
              };
              window.pedal(true);
            },phone);
            await p.waitForFunction(() => window.__town.g.speed < .03);
            const before = await p.evaluate(() => window.__town.g.focus.z);
            // A second brake source doesn't count as lifting the pedal.
            await p.keyboard.down("ArrowDown");
            await p.evaluate(() => { window.pedal(false); window.pedal(true); });
            await p.keyboard.up("ArrowDown"); await wait(480);
            assert(Math.abs(await p.evaluate(() => window.__town.g.focus.z) - before) < .08);
            // On narrow screens the opening caption briefly takes the
            // place of the instruments. Check the actual visible readout.
            await p.locator(".speedo .kmh").waitFor({timeout:5200});
            await p.evaluate(() => { window.pedal(false); window.pedal(true); });
            await p.waitForFunction(z => window.__town.g.focus.z > z + .4,before,{timeout:1700});
            const reverse = p.locator(".speedo.reverse .kmh");
            await reverse.waitFor({timeout:900});
            assert.equal(await reverse.evaluate(el => getComputedStyle(el,"::before").content), '"R"');
            await shot("backing");
            await p.evaluate(() => window.pedal(false));
            await click(".bar .pauseb"); await click(".pt-leave"); await checkRoam();
          } else if (name === "small") {
            // Deliberately fit each sequence between two requestAnimationFrames.
            // Synthetic DOM events pin the edge order. The ride below uses CDP.
            const turns = await p.evaluate(() => {
              const input=window.__town.g.input, seen = [];
              const send = (name,phase,id) => document.querySelector(".pad."+name).dispatchEvent(
                new PointerEvent("pointer"+phase,{pointerType:"touch",pointerId:id,bubbles:true,cancelable:true}));
              send("turn-right","down",271);
              send("turn-right","cancel",271);
              seen.push(input.x);
              send("turn-left","down",272); seen.push(input.x);
              send("turn-left","up",272);
              send("gas","down",273);
              send("gas","cancel",273);
              seen.push(input.x);
              send("turn-right","down",274);
              send("gas","down",275);
              send("turn-right","cancel",274);
              seen.push(input.x,window.__town.g.input.gas);
              send("gas","cancel",275);
              return seen;
            });
            assert.deepEqual(turns,[0,-1,0,0,1]);
            const r = await p.locator(".pad.gas").boundingBox();
            const cdp = await ctx.newCDPSession(p);
            await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]});
            await stage("ride"); await wait(580);
            assert(await p.locator(".pt-caption").isVisible());
            await shot("moving");
            await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
            await p.setViewportSize({width:568,height:320}); await wait(970); await shot("wide");
            await click(".bar .pauseb"); await wait(330); await shot("pause");
            await click(".pt-leave"); await checkRoam(); await shot("exit");
            assert(!await p.locator(".pad.drift").isVisible());
          } else if (name === "settings") {
            await p.keyboard.down("w");
            await p.waitForFunction(() => window.__town.g.focus.z < 1280);
            await p.keyboard.up("w"); await key("Escape");
            const previous = (await data()).interrupted;
            assert(previous.elapsed > 0 && previous.metres > 40);
            await click('.pause [aria-label="Jacket"] button:last-child');
            await shot("choices");
            for (const [group,choice] of [["Character","Ponytail"],["Quality","Medium"]]) {
              const button = p.getByRole("group",{name:group,exact:true}).getByRole("button",{name:choice});
              if (await button.getAttribute("aria-pressed") === "true") continue;
              await Promise.all([p.waitForEvent("domcontentloaded",{timeout:30000}),button.click()]);
              await ready(); await wait(350);
              assert.equal((await data()).interrupted.elapsed,previous.elapsed);
              assert.equal(await p.evaluate(()=>localStorage.getItem("cdmx-shirt")),"orange");
              assert.match(await p.locator(".title .back").getAttribute("src"),/turno-coleta/);
              await shot("new-cover"); await key("Enter"); await stage("ride"); await wait(650);
              await shot("new-rider"); await key("Escape");
              assert.equal((await data()).interrupted.elapsed,previous.elapsed);
            }
            await click(".pause .pt-leave"); await checkRoam();
          } else if (name === "reload") {
            await wait(4000);
            await key("Escape");
            assert.equal((await data()).interrupted.elapsed,0);
            await key("Escape");
            await p.keyboard.down("w");
            await p.waitForFunction(() => window.__town.g.focus.z < 1270, null, {timeout:17000});
            await p.keyboard.up("w");
            // No pause or synthetic save. The pagehide handler owns this write.
            await p.reload({waitUntil:"domcontentloaded",timeout:35000}); await ready();
            const resume = (await data()).interrupted;
            assert(resume.elapsed>0 && resume.metres>49, JSON.stringify(resume));
            assert.match(await p.locator(".title .start").innerText(),/^play$/i);
            assert.match(await p.locator(".title .alt-play").innerText(),/resume/i);
            await click(".title .alt-play"); await stage("ride"); await wait(1200);
            const z = await p.evaluate(() => window.__town.g.focus.z);
            assert(z<1290 && z>1240, "Restart on a safe approach, z="+z);
            await key("Escape"); assert.equal((await data()).interrupted.elapsed,resume.elapsed);
            await shot("resumed");
            await click(".pause .pt-leave"); await checkRoam();
            assert.equal((await data()).interrupted,undefined);
            await key("Escape"); await click(".pause .pt-start"); await stage("start");
            await key("q"); await checkRoam();
          } else if (name === "context" || name === "light") {
            await key("v"); await wait(850);
            assert(await p.evaluate(() => window.__town.g.firstPerson));
            if (name === "light") {
              await key("Escape"); await click(".light-mode"); await key("Escape");
              assert(await p.evaluate(() => window.__town.g.lightMode()));
            }
            const ratio = await p.evaluate(() => window.__town.g.renderer.getPixelRatio());
            if (name === "light") assert(ratio <= .75);
            await p.evaluate(() => {
              const gl = window.__town.g.renderer.getContext();
              window.loss = gl.getExtension("WEBGL_lose_context");
              window.loss.loseContext();
            });
            await p.getByText("Graphics paused",{exact:true}).waitFor();
            await key("q");
            await key("v");
            assert(await p.evaluate(()=>window.__town.g.firstPerson && !!document.querySelector(".pt[data-stage]")),
              "a shortcut reached the mission while its canvas was lost");
            await shot("lost");
            await wait(400); await p.evaluate(() => window.loss.restoreContext());
            await p.getByText("Graphics paused",{exact:true}).waitFor({state:"hidden",timeout:45000});
            await p.waitForFunction(() => window.__town.info.calls>0 && !window.__town.g.renderer.getContext().isContextLost(), null,{timeout:30000});
            assert.equal(await p.evaluate(() => window.__town.g.renderer.getPixelRatio()), ratio);
            await p.keyboard.down("w"); await stage("ride"); await wait(1300);
            await p.keyboard.up("w"); await shot("restored");
            assert(await p.evaluate(() => window.__town.g.focus.z<1326));
          } else {
            const cdp = phone && await ctx.newCDPSession(p);
            const action = id => phone ? click(".pt [data-action="+id+"]") :
              key(id==="lead" ? "z" : "e");
            {
              await p.evaluate(() => {
                window.rideImpacts = [];
                const g=window.__town.g;
                g.on("crash",force=>{
                  if(force>.24) window.rideImpacts.push([Math.round(g.focus.x),Math.round(g.focus.z)]);
                });
              });
              const {deliver}=require("./turno-pilot.cjs");
              await deliver(p,phone,shot,name==="keyboard" || name==="touch");
            }
            await p.locator(".pt[data-hint=deliver]").waitFor({timeout:8500});
            await action("deliver"); await stage("handoff"); await wait(580);
            await shot("exchange"); await stage("paid"); await action("frame"); await stage("photo");
            await wait(460); await shot("portrait");
            if (phone) {
              const y = await p.evaluate(() => window.__town.g.camera.quaternion.y);
              const pan = x => [{x,y:320,id:1}];
              await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:pan(161)});
              await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:pan(185)});
              await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
              await wait(140);
              assert.notEqual(await p.evaluate(() => window.__town.g.camera.quaternion.y),y);
            } else {
              const x = await p.evaluate(() => window.__town.g.camera.quaternion.x);
              await key("ArrowUp"); await wait(200);
              assert.notEqual(await p.evaluate(() => window.__town.g.camera.quaternion.x),x);
            }
            await action("snap"); await stage("lead");
            const save = await data();
            assert.equal(save.runs,1); assert.equal(save.interrupted,undefined);
            const impacts = await p.evaluate(()=>window.rideImpacts ?? []);
            console.log("Delivery",save.bestTime,"s, impacts",impacts);
            // A real rider may scrape another vehicle. Check the actual tip tiers.
            if (name === "quota") assert(save.bestTime>105);
            else assert(save.bestTime>0 && save.bestTime<=105);
            const tip = name === "quota" ? 0 : impacts.length ? 20 : 35;
            assert.equal(save.bestTip,tip);
            assert.equal(save.paid,85+tip);
            assert.equal(await p.evaluate(() => !!localStorage.getItem("cdmx-turno-foto-v1")?.startsWith("data:image/jpeg;base64,")), name !== "quota");
            await shot("lead"); await click(".bar .pauseb"); await click(".pt-log summary");
            const proof = p.locator(".pt-proof a");
            await proof.waitFor();
            assert.match(await p.locator(".pt-studio-note").innerText(),/Foto Roma/);
            assert(!await p.locator(".pt-studio").isVisible());
            await wait(280);
            assert.match(await proof.getAttribute("href"), /^data:image\/jpeg;base64,/);
            assert(!(await p.locator(".pt-replay").isVisible()));
            if (name === "quota") {
              assert.match(await proof.innerText(),/antes de salir/i);
              const got = p.waitForEvent("download");
              await proof.tap();
              const file = await got;
              assert.equal(await file.failure(),null);
              assert.equal(file.suggestedFilename(),"Roma-Norte-CDMX.jpg");
            }
            await shot("proof");
            await click(".pt-log summary"); await key("Escape");
            await action("lead"); await checkRoam();
            const contact = p.locator(".badge.pt-routing .pt-contact span");
            await contact.waitFor({timeout:12000});
            assert.match(await contact.innerText(), /Luz · Zócalo/i);
            if (phone) {
              assert(await p.locator(".pad.turn-right").isVisible());
              assert(!await p.locator(".pad.drift").isVisible());
            }
            await wait(850); await shot("next");
            await click(".bar .pauseb"); await click(".pt-log summary");
            await p.locator(".pt-contacts [data-story=centro]").waitFor();
            assert.equal(await p.locator(".pt-contacts .pt-lead").count(),3);
            await click(".pt-studio"); await checkRoam();
            await p.waitForFunction(() => document.querySelector(".badge.pt-routing .pt-contact span")?.textContent === "Foto Roma");
            await shot("studio-route");
            await click(".bar .pauseb");
            await p.locator(".pt-contacts [data-story=centro]").waitFor();
            await click(".pt-contacts [data-story=centro]"); await checkRoam();
            await p.waitForFunction(() => document.querySelector(".badge.pt-routing .pt-contact span")?.textContent === "Nico · Centro");
            await shot("nico");
            await key("Escape"); await click(".pt-replay"); await stage("start");
            await click(".pt [data-action=skip]"); await checkRoam();
            assert.deepEqual(await data(),save);
            if (name === "keyboard" || name === "touch") {
              // Revisit the shop in free roam after the completed ride.
              // Check that the saved JPEG is drawn into the street texture.
              await p.addInitScript(() => {
                const draw = CanvasRenderingContext2D.prototype.drawImage;
                CanvasRenderingContext2D.prototype.drawImage = function(source,...args) {
                  const result = draw.call(this,source,...args);
                  if (source instanceof HTMLImageElement && source.src.startsWith("data:image/jpeg;") &&
                      source.src === localStorage.getItem("cdmx-turno-foto-v1")) window.printed = this.canvas;
                  return result;
                };
              });
              where.searchParams.set("at","889.29,1219.38,-2.914");
              await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:35000});
              await ready(); await click(".title .start"); await checkRoam(true);
              await p.waitForFunction(() => window.printed && window.__town.g.scene
                .getObjectByName("Foto Roma · El vuelo del colibrí")?.material.map.image === window.printed);
              await click(".bar .view"); await wait(850); await shot("studio");
              await click(".bar .pauseb"); await click(".pt-log summary"); await click(".pt-studio");
              await p.getByText(/My photo’s in the window|Mi foto en la vitrina/).first().waitFor();
              await checkRoam(true); await wait(300); await shot("studio-arrival");
              assert(!await p.locator(".badge.pt-routing").isVisible());
              assert.deepEqual(await data(),save);
            }
            console.log(name,save);
          }
        }
        assert.deepEqual(errors,[]);
        console.log("PASS",name);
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
    try { await check(browser, values.url, values.cases?.split(","), values.out); }
    finally { await browser.close(); }
  })().catch(e=>{ console.error(e);process.exitCode=1; });
}
