// Pass an existing Playwright browser. Isolated, deterministic local saves.
// The only game setup is arrival and a single signed delivery receipt.
const {mkdirSync,writeFileSync}=require("node:fs"), {join}=require("node:path");
const assert=require("node:assert/strict");
async function check(browser,url,cases=["desk","phone","phone-small","phone-land"],out,seed=42) {
 if(out) mkdirSync(out,{recursive:true});
 for(const name of cases) {
   const mobile=name.startsWith("phone"), after=!name.includes("fresh"), land=name.includes("land");
   const [width,height]=land?[844,390]:name.includes("small")?[320,568]:mobile?[390,844]:[1280,720];
   const viewport={width,height};
   const ctx=await browser.newContext({viewport,screen:viewport,isMobile:mobile,hasTouch:mobile,
     reducedMotion:name.includes("small")?"reduce":"no-preference", deviceScaleFactor:mobile?2:1,locale:mobile?"es-MX":"en-US"});
   const p=await ctx.newPage(),errors=[],frames=[],issues=[];
   p.setDefaultTimeout(15000);
   p.on("pageerror",e=>errors.push(String(e)));
   p.on("console",e=>{if(e.type()==="error")errors.push(e.text().slice(0,500))});
   const tap=selector=>mobile?p.locator(selector).tap():p.locator(selector).click();
   const visible=selector=>p.locator(selector).waitFor({state:'visible'});
   const delay=ms=>p.waitForTimeout(ms);
   const shot=async tag=>{
     await delay(260);
     const state=await p.evaluate(()=>{
       const sel=s=>document.querySelector(s),rect=n=>{let {x,y,width:w,height:h}=n.getBoundingClientRect();return [x,y,w,h].map(Math.round)};
       const current=sel('dialog[open]')??sel('.sheet:not([hidden])');
       if(!current)return {label:"game"};
       const box=current.querySelector(".side,.pause")??current;
       const items=Array.from(box.querySelectorAll('button,summary,input,select,.cap,.card,.opt,.story-actions,.pp-site,.pp-card,.head'));
       const clipped=items.filter(n=>n.offsetWidth&&n.scrollWidth>n.clientWidth+3).map(n=>[n.className,n.innerText.slice(0,36),n.scrollWidth-n.clientWidth]);
       return {label:box.className,box:rect(box),clip:clipped.slice(0,7),focused:document.activeElement.className,
         map:current.querySelector(".chart")?rect(sel(".chart")):null,overflow:box.scrollWidth-box.clientWidth};
     });
     frames.push({tag,...state});
     if(state.overflow>3 || state.clip?.length) issues.push([tag,state.clip,state.overflow]);
     if(out) await p.screenshot({path:join(out,name+'-'+tag+'.jpg'),quality:89,scale:'css'});
   };
   try{
     await p.addInitScript(({after,seed})=>{
       Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
       if(after) localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:1,bestTip:35,paid:120,bestTime:69}));
     },{after,seed});
     await p.goto(url,{waitUntil:"domcontentloaded"});
     await p.locator(".title.live .start").waitFor({timeout:85000});await tap(".title.live .start");
     await visible(".bar .pauseb");await delay(1100);
     await tap(".bar .pauseb");await visible(".pause .first");await shot("pause");
     if(!after){
       assert(await p.locator(".pause-more").isHidden(),"Side jobs appeared during Primer turno");
       const assist=p.locator(".pt-assist"), initial=await assist.getAttribute("aria-checked");
       await tap(".pt-assist");await shot("shift");
       assert.notEqual(await assist.getAttribute("aria-checked"),initial);
       await tap(".pt-assist");await tap(".pause .first");await tap(".pt [data-action=skip]");await delay(380);await tap(".bar .pauseb");
     }
     const more=p.locator(".pause-more"), outings=p.locator(".pause-outings");
     assert.equal(await more.getAttribute("aria-expanded"),"false");
     assert.equal(await more.innerText(),mobile?"Más actividades":"More activities");
     assert(await outings.isHidden());
     for (const selector of [".pause-atlas",".pause-garage",".pause-photo",".passport-entry",".tour-launch",".ms-menu summary"]) {
       assert(await p.locator(".pause "+selector).isVisible(),selector+" missing from Pause");
     }
     if(mobile)await more.tap();
     else { await more.focus();await p.keyboard.press("Enter"); }
     assert.equal(await more.getAttribute("aria-expanded"),"true");
     for(const entry of [".pan-menu",".mosaic-menu",".bici-menu",".visits-menu summary",".roam-menu summary"]) {
       assert(await outings.locator(entry).isVisible(),entry+" not available");
     }
     assert(await outings.getByRole("button",{name:/^Fierro viejo/}).isVisible());
     await outings.scrollIntoViewIfNeeded();await shot("activities");
     if(mobile)await more.tap();
     else { await p.keyboard.press("Tab");assert(await outings.locator(":focus").count());
       await p.keyboard.press("Shift+Tab");assert(await more.evaluate(b=>b===document.activeElement));await p.keyboard.press("Space"); }
     assert(await outings.isHidden());
     assert.equal(await more.getAttribute("aria-expanded"),"false");
     if(mobile){
       const open=await p.locator(".pause .settings").evaluate(el=>el.open);
       if(!open)await tap(".pause .settings summary");
       await p.locator(".pause .settings .opt").last().scrollIntoViewIfNeeded();await shot("settings");
     }
     await tap(".pause-atlas");await visible(".atlas .missions");await delay(440);
     await shot("map");
     assert.equal(await p.locator(".atlas-place").count(),12+Number(after));
     await tap(".atlas .missions");await visible(".story-panel");await shot("stories");
     if(await p.locator(".story-strip > .rb").last().isVisible()){
       await tap(".story-strip > .rb:last-child");await shot("story-next");
     }
     await tap(".atlas .destinations");await visible(".atlas .journal-toggle");
     await p.locator(".atlas-place").last().scrollIntoViewIfNeeded();await shot("index");
     await tap(".atlas .journal-toggle");await visible(".cdmx-passport[open] .pp-results");await shot("passport");
     const search=p.locator(".cdmx-passport .pp-tools input");await search.fill("chapultepec");await shot("passport-filter");
     assert(await p.locator(".pp-site").count()>0);
     await tap(".cdmx-passport header .rb");await delay(280);await shot("exit");
     assert.equal(await p.locator("dialog[open],.sheet:not([hidden])").count(),0);
     assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("cdmx-turno-v1")||"{}").runs||0),Number(after));
     assert.deepEqual(errors,[]);
     console.log(name,frames.length,'frames, overflow findings',JSON.stringify(issues).slice(0,350));
   }catch(error){await shot("failure").catch(()=>{});throw error}
   finally{if(out)writeFileSync(join(out,name+'.json'),JSON.stringify({frames,issues,errors},null,1));await ctx.close()}
 }
}
module.exports={check};
