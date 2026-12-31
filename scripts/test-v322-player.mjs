// Production, local only. Pass the base URL and an evidence directory.
// Keep all four outcomes on a baseline run, even if the first test fails.
import { chromium } from "playwright";
import { bench } from "./bench.mjs";
import { mkdirSync,writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import assert from "node:assert/strict";

export async function checkPlayer(browser,base,out) {
  assert(["127.0.0.1","localhost"].includes(new URL(base).hostname));
  mkdirSync(out,{recursive:true});
  const results={},errors=[];
  const check=async(name,fn)=>{
    try{results[name]=await fn();console.log(name,results[name])}
    catch(e){results[name]={failure:String(e),ok:false};console.error(name,e)}
    writeFileSync(join(out,"checks.json"),JSON.stringify(results,null,2));
  };
  await check("graphics",async()=>{
    const output=[];
    for(const software of [false,true]){
      const page=await browser.newPage({locale:software?"es-MX":"en-US"});
      try{
        await page.addInitScript(software=>{
          if(software){
            const p=WebGL2RenderingContext.prototype, original=p.getParameter;
            p.getParameter=function(k){return k===37446?"ANGLE (SwiftShader)":original.call(this,k)};
          }else{
            const p=HTMLCanvasElement.prototype,original=p.getContext;
            p.getContext=function(type,...a){return type==="webgl2"?null:original.call(this,type,...a)};
          }
        },software);
        await page.goto(base,{waitUntil:"domcontentloaded"});
        await page.locator("[role=alert]").first().waitFor({timeout:4500}).catch(()=>{});
        output.push((await page.locator("body").innerText()).slice(0,240));
      }finally{await page.close()}
    }
    return {output,ok:/WebGL 2/.test(output[0])&&/aceleración/.test(output[1])};
  });
  for(const phone of [false,true]){
    const ctx=await browser.newContext(phone?
      {viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:"es-MX",deviceScaleFactor:2}:
      {viewport:{width:1152,height:720},locale:"en-US",deviceScaleFactor:2});
    try{
      const page=await ctx.newPage(), key=page.keyboard;
      page.setDefaultTimeout(15000);
      page.on("pageerror",e=>errors.push(e.message));
      page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,420))});
      await page.addInitScript(bench);
      await page.addInitScript(()=>{let i=17;Math.random=()=>((i=(Math.imul(1664525,i)+1013904223)>>>0)/4294967296)});
      await page.goto(base+"?qa=1&dyn=1&time=dia&q="+(phone?"medium":"high")+"&at=-54,27,2.03",{waitUntil:"domcontentloaded"});
      await page.waitForFunction(()=>window.__town?.ready,null,{timeout:125000});
      const wait=n=>page.evaluate(n=>new Promise(done=>{function step(){if(--n)requestAnimationFrame(step);else done()}requestAnimationFrame(step)}),n);
      const shot=async name=>page.screenshot({type:"jpeg",quality:91,path:join(out,name+".jpg")});
      const go=async(x,z,heading)=>{await page.evaluate(([x,z,heading])=>new Promise((ok,fail)=>{
        const {g}=window.__town,t=setTimeout(()=>fail(Error("travel")),20000);
        g.on("teleport",p=>{if(p.id==="probe"){clearTimeout(t);ok()}});
        g.emit("teleport",{id:"probe",es:"",en:"",sub:"",x,z,heading});
      }),[x,z,heading]);await wait(80)};
      const pause=async()=>{await key.press("Escape");await page.locator(".pause:visible").waitFor()};
      const resume=async()=>{if(await page.locator(".pause:visible").count())await page.locator(".pause .first").click()};
      await wait(95);
      await key.press("q");
      if(!phone){
        await check("laptop",async()=>{
          const pixels=()=>page.evaluate(()=>{const {g}=window.__town;return [g.renderer.domElement.width,g.renderer.domElement.height,g.renderer.getPixelRatio(),g.quality.reuseShadows??false]});
          const start=await pixels();
          // Inject long frame intervals into the real renderer's governor.
          await page.evaluate(()=>{__bench.hold(true,65);__bench.draw=false});
          await page.waitForTimeout(200);
          await page.evaluate(()=>{for(let i=0;i<590;i++)__bench.advance();__bench.draw=true;__bench.advance();__bench.hold(false)});
          const slow=await pixels();
          await pause();await shot("laptop");
          const light=page.locator(".pause .light-mode"),manual=await light.isVisible();
          if(manual)await light.click();
          const chosen=await pixels();
          if(manual)await light.click();
          await resume();
          return {start,slow,manual,chosen,ok:manual&&slow[2]<1&&slow[3]&&chosen[2]<=1};
        });
        await check("edge",async()=>{
          const side=await page.evaluate(()=>window.__town.g.collider.limits.sides.filter(s=>s.nx===-1).sort((a,b)=>Math.abs(a.z+1925)-Math.abs(b.z+1925))[0]);
          await go(side.x-19,-1951,Math.PI/2);
          await key.down("w");await wait(10);await key.up("w");
          await shot("edge");
          const state=await page.evaluate(()=>{
            const {g}=window.__town,limits=g.collider.limits;
            let escaped=0,turned=0,manual=0;
            for(const s of limits.sides)for(const speed of [1.5,7.2,15,45,85]){
              const car=speed>8,p={x:s.x+s.nx*11,z:s.z+s.nz*11},q={x:s.x-s.nx*5,z:s.z-s.nz*5};
              if(car) {
                const {x,z}=p;
                if(limits.warnDriver(p,-s.nx*speed,-s.nz*speed)===undefined && p.x===x && p.z===z)manual++;
              } else if(limits.steer(p,-s.nx*speed,-s.nz*speed,.05))turned++;
              limits.constrain(q,10,p);
              if(!limits.contains(q.x,q.z,9.99))escaped++;
            }
            return {sides:limits.sides.length,escaped,turned,manual,works:g.scene.getObjectByName("street closure")?.visible??false};
          });
          return {...state,side,ok:state.works&&!state.escaped&&state.turned===2*state.sides&&state.manual===3*state.sides};
        });
        await check("escape",async()=>{
          await go(-2849.9,158.06,-.03);
          await wait(85);await shot("trap");
          await key.down("w");
          await page.evaluate(()=>{__bench.hold(true,50);__bench.draw=false});
          await page.waitForTimeout(150);
          await page.evaluate(()=>{for(let i=0;i<115;i++)__bench.advance();__bench.draw=true;__bench.advance();__bench.hold(false)});
          await key.up("w");
          const offered=await page.locator(".rescue").isVisible();
          await shot("offer");
          await pause();await shot("pause");
          const action=page.locator(".pause .back-to-street");
          if(!await action.isVisible()){await resume();return {ok:false,reason:"no street recovery"}}
          await action.click();
          await page.waitForFunction(()=>!__town.g.paused&&Math.hypot(__town.g.focus.x+2849.9,__town.g.focus.z-158.06)>8);
          await wait(80);await shot("outside");
          const info=await page.evaluate(()=>{
            const {g}=window.__town,{x,y,z}=g.focus,road=g.graph.nearest(x,z,40,e=>e.cls<=5);
            return {x,y,z,road:road?.distance,half:road?.edge.half,blocked:g.collider.resolve({x,z},.32,y)};
          });
          return {...info,offered,ok:offered&&!info.blocked&&info.road<info.half+4};
        });
        await go(-54,27,2.03);
      }
      await check(phone?"touch":"keyboard",async()=>{
        await key.press("c");
        const card=page.locator(".ridecard").filter({hasText:/Taxi Rosa/i}).first();
        if(phone)await card.tap();else await card.click();
        await page.waitForFunction(()=>__town.g.mode==="drive");await wait(22);
        // Pedal labels stay available after the old steering banner is gone.
        const brakeLabel=await page.locator(".pad.brake span").textContent();
        assert.equal(await page.locator(".notice.steer-hint").count(),0);
        await shot(phone?"pedals":"drive");
        const input=()=>page.evaluate(()=>{const {input:i}=__town.g;return [i.gas,i.brake,Math.round(i.x*10)]});
        if(!phone){
          const keys=[];
          for(const k of ["w","s","ArrowUp","ArrowDown","a","d","ArrowLeft","ArrowRight"]){
            await key.down(k);keys.push(await input());await key.up(k);assert.deepEqual(await input(),[0,0,0]);
          }
          await key.down("w");await page.evaluate(()=>window.dispatchEvent(new Event("blur")));assert.deepEqual(await input(),[0,0,0]);await key.up("w");
          await pause();await page.locator(".pause .seg button").filter({hasText:"Español"}).click();await resume();
          const layout=await page.evaluate(()=>{
            const samples=[];
            for(const [code,key]of [["KeyW","z"],["KeyZ","W"],["","S"],["","ArrowUp"],["KeyS","S"]]){
              for(const type of ["keydown","keyup"]){
                window.dispatchEvent(new KeyboardEvent(type,{code,key,bubbles:true,modifierCapsLock:true}));
                const i=__town.g.input;samples.push([i.gas,i.brake]);
              }
            }
            return samples;
          });
          return {keys,brakeLabel,layout,ok:/brake/i.test(brakeLabel)&&JSON.stringify(keys)===JSON.stringify([[1,0,0],[0,1,0],[1,0,0],[0,1,0],[0,0,-10],[0,0,10],[0,0,-10],[0,0,10]])&&
            JSON.stringify(layout)===JSON.stringify([[1,0],[0,0],[1,0],[0,0],[0,1],[0,0],[1,0],[0,0],[0,1],[0,0]])};
        }
        const session=await ctx.newCDPSession(page);
        const fingers=(type,...touchPoints)=>session.send("Input.dispatchTouchEvent",{type,touchPoints});
        for(const [width,height]of [[390,844],[568,320],[844,390],[320,568]]){
          await page.setViewportSize({width,height});await wait(12);
          if(await page.locator(".hud .radio").isVisible())await page.locator(".hud .radio").tap();
          for(const pedal of ["gas","brake"]){
            const p=await page.locator(".pad."+pedal).boundingBox();assert(p&&p.width>=40);
            const stick=await page.locator(".hud > .ghost").boundingBox();
            assert(stick,"Missing steering pad at "+width+"×"+height);
            const hold={x:p.x+p.width/2,y:p.y+p.height/2,id:2};
            const left={x:stick.x+stick.width/2,y:stick.y+stick.height/2,id:1};
            await fingers("touchStart",left);
            await fingers("touchMove",{...left,x:left.x+40});
            await fingers("touchStart",hold);
            await wait(2);
            const [gas,brake,x]=await input();
            assert.equal(pedal==="gas"?gas:brake,1);
            assert(x>0,JSON.stringify({width,height,pedal,left,gas,brake,x}));
            await fingers("touchEnd");assert.deepEqual(await input(),[0,0,0]);
          }
        }
        // Some WebViews provide implicit touch capture but throw on explicit capture.
        const fallback=await page.evaluate(()=>{
          const b=document.querySelector(".pad.gas");b.setPointerCapture=()=>{throw new DOMException("capture")};
          b.dispatchEvent(new PointerEvent("pointerdown",{pointerType:"touch",pointerId:44,bubbles:true}));
          const held=__town.g.input.gas;
          window.dispatchEvent(new PointerEvent("pointerup",{pointerType:"touch",pointerId:44,bubbles:true}));
          return [held,__town.g.input.gas];
        });
        return {fallback,brakeLabel,ok:/freno/i.test(brakeLabel)&&fallback[0]===1&&fallback[1]===0};
      });
    }finally{await ctx.close()}
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(Object.keys(results).filter(k=>!results[k].ok),[]);
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const browser=await chromium.launch();
  try{await checkPlayer(browser,process.argv[2],process.argv[3])}finally{await browser.close()}
}
