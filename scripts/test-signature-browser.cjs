// node scripts/test-signature-browser.cjs --url <game> --channel chrome --out <dir>
// Cases desk, phone, desk-legacy. Also phone-small, phone-land, desk-quota.
// Only the completed book and upstairs key are seeded. Both exposures, the
// purchase, the retake and the wall inspection use ordinary game controls.
"use strict";
const assert = require("node:assert/strict");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");
const defaults=["desk","phone","desk-legacy"];
const book="cdmx-fotoroma-v1", jade="cdmx-fotoroma-wallet-v1-jade", proof="cdmx-fotoroma-luz-v1";
const group="Foto Roma · Para Luz";

function fixture({book,jade,proof,legacy,quota,seed}) {
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // A one-step draw to 18x18 aliases building edges differently on the GPU
  // for a JPEG and a canvas. Average every pixel of each cell instead.
  window.sampleProof=(source,aspect)=>{
    let canvas=source;
    if(!aspect) {
      canvas=document.createElement("canvas");
      canvas.width=source.naturalWidth; canvas.height=source.naturalHeight;
      canvas.getContext("2d").drawImage(source,0,0);
    }
    const w=aspect?Math.min(594,365*aspect):630, h=aspect?w/aspect:560;
    const width=Math.round(w*canvas.width/630), height=Math.round(h*canvas.height/560);
    const left=Math.round((canvas.width-width)/2);
    const top=aspect?Math.round((18+(365-h)/2)*canvas.height/560):0;
    const bytes=canvas.getContext("2d").getImageData(left,top,width,height).data;
    const sample=[];
    for(let j=0;j<18;j++) for(let i=0;i<18;i++) {
      const x0=Math.round(i*width/18),x1=Math.round((i+1)*width/18);
      const y0=Math.round(j*height/18),y1=Math.round((j+1)*height/18);
      let r=0,g=0,b=0;
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) {
        const k=4*(y*width+x);
        r+=bytes[k]; g+=bytes[k+1]; b+=bytes[k+2];
      }
      const n=(x1-x0)*(y1-y0);
      sample.push(r/n,g/n,b/n);
    }
    return sample;
  };
  if (quota) {
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k===proof && JSON.parse(v).image) throw new DOMException("Full","QuotaExceededError");
      return set.call(this,k,v);
    };
  }
  if (sessionStorage.signatureSeed) return;
  sessionStorage.signatureSeed="1";
  const pages=Object.fromEntries(["vera","lola","tere","studio"].map((id,i)=>
    [id,{pick:0,best:i<3,revision:"older-"+id}]));
  localStorage.setItem(book,JSON.stringify({pages,lead:"tere"}));
  localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTime:69,bestTip:35}));
  for(const k of ["cover","installed","key"]) localStorage.setItem("cdmx-lunes-v1-"+k,"1");
  if(legacy) localStorage.setItem(jade,"1");
}

async function run(browser,url,name,out,seed) {
  const [device,...flags]=name.split("-"), touch=device==="phone", legacy=flags.includes("legacy"), quota=flags.includes("quota");
  assert(["desk","phone"].includes(device) && flags.every(f=>["legacy","quota","small","land"].includes(f)) &&
    !(legacy && quota),"Unknown case "+name);
  const [width,height]=flags.includes("small")?[320,568]:flags.includes("land")?[568,320]:touch?[390,844]:[1280,720];
  const viewport={width,height}, where=new URL(url);
  where.searchParams.set("qa","1");
  const ctx=await browser.newContext({viewport,screen:viewport,hasTouch:touch,isMobile:touch,
    locale:touch?"es-MX":"en-US",deviceScaleFactor:touch?2:1,reducedMotion:touch?"reduce":"no-preference"});
  const errors=[];
  try {
    const p=await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",e=>{if(e.type()==="error") errors.push(e.text().slice(0,180));});
    p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
    await p.addInitScript(fixture,{book,jade,proof,legacy,quota,seed});
    const loc=s=>p.locator(s);
    const click=s=>touch?loc(s).tap():loc(s).click();
    const key=k=>p.keyboard.press(k);
    const storage=k=>p.evaluate(k=>localStorage.getItem(k),k);
    const shot=async tag=>{
      if(out) await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:90,scale:"css"});
    };
    const task=id=>click(".portfolio [data-task="+id+"]");
    const page=id=>click(".portfolio [data-page="+id+"]");
    const phase=id=>loc(".fr-finder[data-job=lola][data-phase="+id+"]").waitFor({timeout:26000});
    const cmd=id=>".fr-finder [data-cmd="+id+"]";
    const primary=()=>touch?click(cmd("primary")):key("e");
    const stage=id=>loc(".mo-live[data-stage="+id+"]").waitFor({timeout:28000});
    const press=(action,k)=>touch?click(".mo-live [data-mo="+action+"]"):key(k);
    const signedTitle=touch?"Lola y Pétalo":"Lola and Petal";
    let original;
    async function journal(balance) {
      await loc(".portfolio .fr-roll").waitFor({timeout:24000});
      assert.equal((await loc(".portfolio .fr-wallet").innerText()).split("$").pop(),String(balance));
      assert.equal(await loc(".fr-tile[aria-current=true]").getAttribute("data-page"),"studio");
    }
    async function enter(reload=false) {
      const options={waitUntil:"domcontentloaded",timeout:45000};
      if(reload) await p.reload(options); else await p.goto(where.href,options);
      await p.waitForFunction(()=>window.__town?.ready && __town.g.mode==="walk" && !__town.g.paused,null,{timeout:100000});
      assert.equal(await p.evaluate(()=>__town.g.lang),touch?"es":"en");
      if(touch) await click(".bar .pauseb"); else await key("Escape");
      await click(".pause .pt-portfolio");
      await journal(legacy||reload?225:1175);
    }
    async function expose(side) {
      await page("lola"); await task("near"); await phase("trip");
      await loc(cmd("primary")+":enabled").waitFor({timeout:35000});
      await p.waitForFunction(()=>!__town.g.paused && +getComputedStyle(document.querySelector("#ui > .fade")).opacity<.02);
      await primary(); await phase("frame");
      await loc(cmd("primary")+":enabled").waitFor();
      const pose=side?"right":"left";
      if(touch) await click(cmd(pose)); else await key(side?"d":"a");
      await loc(cmd(pose)+"[aria-pressed=true]").waitFor();
      await loc(cmd("primary")+":enabled").waitFor();
      await primary(); await phase("review");
      const photo=await loc(".fr-negative img").evaluate(async image=>{
        await image.decode();
        return {src:image.src,aspect:image.naturalWidth/image.naturalHeight,
          min:Math.min(image.naturalWidth,image.naturalHeight),sample:window.sampleProof(image)};
      });
      assert(photo.src.startsWith("data:image/jpeg;base64,/9j/") && photo.min>120);
      assert(Math.max(...photo.sample)-Math.min(...photo.sample)>35,"Empty exposure");
      await shot(side?"original":"retake");
      await primary(); await phase("sent");
      const pageInfo=JSON.parse(await storage(book)).pages.lola;
      assert.equal(pageInfo.pick,side);
      assert((await storage(book+"-lola"))===pageInfo.revision+"|"+photo.src,"Wrong photo accepted");
      await primary(); await journal(side?1175:225);
      return {revision:pageInfo.revision,aspect:photo.aspect,sample:photo.sample};
    }
    async function inspect(wall,tag,sleeve=false) {
      if(!wall) {
        await loc(".fr-proof canvas").waitFor();
        assert.match(await loc(".fr-proof .fr-note span").innerText(),touch?/¡Lola y Pétalo!/:/Lola and Petal!/);
      }
      const {aspect,sample}=original;
      const handle=await p.waitForFunction(({wall,group,aspect,sample,sleeve})=>{
        const g=__town.g;
        const print=wall && g.scene.getObjectByName(group)?.children[0];
        const paper=wall?print?.material.map.image:document.querySelector(".fr-proof canvas");
        if(!paper?.width) return;
        if(print) {
          // Check all four physical corners, not just a detached canvas.
          const v=g.camera.position.clone();
          for(const x of [-.27,.27]) for(const y of [-.24,.24]){
            v.set(x,y,0).applyMatrix4(print.matrixWorld).project(g.camera);
            if(Math.abs(v.x)>=1 || Math.abs(v.y)>=1 || Math.abs(v.z)>=1) return;
          }
        }
        // The pink Lola sleeve is the placeholder until image.decode() resolves,
        // and the final illustration only after a quota-limited reload.
        const rgb=paper.getContext("2d").getImageData(paper.width*.08,paper.height*.08,1,1).data;
        const illustrated=rgb[0]===182 && rgb[1]===49 && rgb[2]===85;
        if(illustrated!==sleeve) return;
        const pixels=window.sampleProof(paper,aspect);
        const difference=pixels.reduce((sum,n,i)=>sum+Math.abs(n-sample[i]),0)/sample.length;
        return {label:paper.getAttribute("aria-label"),difference:Math.round(difference*10)/10};
      },{wall,group,aspect,sample,sleeve},{timeout:16000,polling:150});
      const {label,difference}=await handle.jsonValue(); await handle.dispose();
      if(!sleeve) assert(difference<=14,tag+" mean RGB delta "+difference+" versus the signed exposure");
      assert(label.startsWith(signedTitle+". "));
      assert(label.includes(touch?"Para Luz,":"For Luz,"));
      assert(label.endsWith("Lente de la Roma"));
      await shot(tag);
      console.log(name,tag,sleeve?"illustrated sleeve":"mean pixel delta "+difference);
    }
    async function upstairs() {
      await task("monday");
      await loc(".mo-tab[data-part=home][aria-current=true]").waitFor();
      await click(".portfolio [data-monday=jump]");
      await stage("home"); await press("go","e"); await stage("wall");
      const zoom=loc(".mo-live [data-mo=extra]");
      if(legacy) {
        assert.equal(await zoom.count(),0);
        assert(!await p.evaluate(group=>!!__town.g.scene.getObjectByName(group),group));
        await shot("legacy-wall");
      } else {
        assert.equal(await zoom.getAttribute("aria-keyshortcuts"),"Z");
        await click(".mo-choices [data-value=lola]");
        await press("extra","z"); await stage("signature");
        await inspect(true,"wall",quota);
        await press("back","q"); await stage("wall");
        assert.equal(await loc(".mo-choices [aria-pressed=true]").getAttribute("data-value"),"lola");
      }
      await press("back","q"); await stage("home"); await press("close","q");
      await p.waitForFunction(group=>!__town.g.paused && !document.querySelector(".mo-live") &&
        !__town.g.scene.getObjectByName(group),group);
      assert.equal(await storage("cdmx-lunes-v1-wall"),null);
    }
    try {
      await enter();
      assert.equal(await storage(proof),null);
      assert.equal(await loc("[data-task=signature]").count(),0);
      if (legacy) {
        assert.equal(await storage(jade),"1");
        assert.equal(await loc("[data-task=keys],[data-task=buy]").count(),0);
        assert(await loc("[data-task=summon]").isEnabled());
        await shot("legacy"); await upstairs();
        assert.equal(await storage(proof),null);
      } else {
        original=await expose(1);
        await task("keys");
        assert.equal(await loc(".fr-dedicate [aria-pressed=true]").getAttribute("data-sign"),"tere");
        await click(".fr-dedicate [data-sign=lola]");
        assert.equal(await loc(".fr-dedicate [aria-pressed=true]").getAttribute("aria-label"),signedTitle);
        await loc(".fr-paper img").evaluate(img=>img.decode());
        await shot("choice"); await task("buy");
        await inspect(false,"purchase");
        assert.equal(await storage(jade),"1");
        const raw=await storage(proof), stamp=JSON.parse(raw);
        assert.equal(stamp.id,"lola"); assert.equal(stamp.pick,1); assert.equal(stamp.revision,original.revision);
        assert.equal(stamp.name,"Lente de la Roma");
        if(quota) assert.equal(stamp.image,undefined);
        else assert(stamp.image?.startsWith("data:image/jpeg;base64,/9j/") && stamp.image.length<=72000);
        await click(".fr-proof .fr-commands .fr-plain"); await journal(225);
        const replacement=await expose(0);
        assert.notEqual(replacement.revision,original.revision);
        assert(replacement.sample.some((v,i)=>Math.abs(v-original.sample[i])>35),"Identical retake");
        assert(await storage(proof)===raw,"Retaking changed the signed copy");
        await task("signature"); await inspect(false,"after-retake");
        await enter(true); await task("signature"); await inspect(false,"reopened",quota);
        await click(".fr-proof .fr-commands .fr-plain"); await journal(225);
        await upstairs();
        assert(await storage(proof)===raw,"Inspecting the proof modified its receipt");
      }
      assert.equal(await storage(jade),"1");
      assert(await p.evaluate(()=>__town.g.personalMoto?.()));
      assert.deepEqual(errors,[]);
      console.log("PASS",name,"signed copy and wallet");
    } catch(error) {
      await shot("failure").catch(()=>{});
      console.error(name,errors,await loc("body").innerText({timeout:1200}).catch(()=>""));
      throw error;
    }
  } finally {await ctx.close();}
}

async function check(browser,url,cases=defaults,out,seed=42) {
  if(out) mkdirSync(out,{recursive:true});
  for(const name of cases) await run(browser,url,name,out,seed);
}
module.exports={check};
if(require.main===module){
  const {values}=parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},cases:{type:"string"},seed:{type:"string"}}});
  (async()=>{
    const {chromium}=require("playwright-core");
    const browser=await chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try{await check(browser,values.url,values.cases?.split(","),values.out,Number(values.seed??42));}
    finally{await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
