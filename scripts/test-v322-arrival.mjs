// Run against the production build on loopback, with the same Playwright
// page settings as the street replay. Exercise touch, keyboard and old saves.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";

export async function checkArrival(browser,base) {
  for (const phone of [true,false]) {
    const context=await browser.newContext(phone?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:"es-MX"}:{viewport:{width:1280,height:720},locale:"en-US"});
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(85000);
    const ready=async()=>{await page.waitForFunction(()=>window.__town?.ready)};
    const position=async(x,z)=>page.waitForFunction(([x,z])=>Math.hypot(window.__town.g.focus.x-x,window.__town.g.focus.z-z)<2,[x,z],{timeout:15000});
    try {
      await page.goto(base+"?qa=1&q=medium");
      await ready();
      await position(907.031,1327.183);
      const button=page.locator(".ms-ticket .ms-act");
      // Free roam no longer sends a new player across town. Check Lola's
      // original invitation by travelling to her actual cart at the Ángel.
      assert(!await button.isVisible());
      assert.equal(await page.evaluate(()=>localStorage.getItem("cdmx-stories-v1")),null);
      await page.evaluate(()=>window.__town.g.emit("teleport",{id:"angel",x:-42,z:26,heading:2.03,
        es:"Ángel de la Independencia",en:"Angel of Independence",sub:"Reforma"}));
      await position(-42,26);
      await button.waitFor();
      assert.match(await button.innerText(),phone?/Jugar/i:/Start/i);
      assert.match(await page.innerText(".ms-ticket strong"),phone?/Pétalo/i:/Petal on the loose/i);
      assert.match(await page.innerText(".ms-ticket"),phone?/globo/i:/balloon/i);
      if(phone)await button.tap();else await page.keyboard.press("Enter");
      await position(-42,26);
      await page.waitForFunction(()=>document.querySelector('[data-state="opening"] .ms-ticket'));
      if(phone)await button.tap();else await page.keyboard.press("Enter");
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem("cdmx-stories-v1")).id==="reforma");
      const checkpoint={seen:true,done:["reforma"],id:"centro",step:1};
      await page.evaluate(data=>localStorage.setItem("cdmx-stories-v1",JSON.stringify(data)),checkpoint);
      await page.reload();
      await ready();
      await position(-54,27);
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem("cdmx-stories-v1"))),checkpoint);
      await page.evaluate(()=>localStorage.setItem("cdmx-walk-v1",JSON.stringify({x:958.093,z:757.141,heading:-1.467})));
      await page.reload();await ready();await position(958.093,757.141);
      assert.deepEqual(errors,[]);
      console.log("PASS",phone?"touch":"keyboard","Lola, Ángel, old checkpoint, walk save");
    }finally{await context.close()}
  }
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const browser=await chromium.launch({channel:process.argv[3]==="chrome"?"chrome":undefined});
  try{await checkArrival(browser,process.argv[2])}finally{await browser.close()}
}
