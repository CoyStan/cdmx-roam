// check(browser, url, cases, out, seed, openingPath) shares the caller's
// Playwright instance. Only desk uses an optional real opening negative.
// Seeding never writes the epilogue, including on the saved-print reload.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,readFileSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");

const cases=["desk","phone-assist","phone-small-still","desk-cancel","phone-land"];
const key="cdmx-meta-v1", print=key+"-print", jpeg="data:image/jpeg;base64,";

function earlier({seed,opening,gate}) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if (sessionStorage.getItem("meta-before")) return;
  sessionStorage.setItem("meta-before","yes");
  const set=(name,value)=>localStorage.setItem("cdmx-"+name+"-v1",JSON.stringify(value));
  const receipts=(name,list)=>{
    for(const [k,v] of Object.entries(list)) localStorage.setItem("cdmx-"+name+"-v1-"+k,v);
  };
  set("turno",{runs:1,paid:120,bestTip:35,bestTime:69});
  if (opening) localStorage.setItem("cdmx-turno-foto-v1",opening);
  set("stories",{seen:true,done:gate?["centro"]:["centro","night"],records:{bestTime:154.8,bestTip:35}});
  const pages={};
  for(const [i,id] of ["vera","lola","tere","studio"].entries())
    pages[id]={pick:i%2,best:i<3,revision:"paid-"+i};
  set("fotoroma",{pages,lead:"lola"});
  receipts("lunes",{cover:"1",installed:"1",key:"1",wall:"lola",sent:"1",seen:"1"});
  receipts("azul",{opened:"1",eye:"open",shot:"hand",sent:"1",paid:"1",reserved:"1"});
  receipts("visita",{current:"lola",lola:"11w"});
}

// Inspect the original bytes, without a second decode or a canvas re-encode.
function size(bytes) {
  assert.equal(bytes.readUInt16BE(0),0xffd8,"Not a JPEG");
  assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9,"Truncated JPEG");
  for(let i=2;i+9<bytes.length;) {
    assert.equal(bytes[i++],255,"Invalid JPEG segment");
    while(bytes[i]===255) i++;
    const tag=bytes[i++];
    if([192,193,194].includes(tag)) return [bytes.readUInt16BE(i+5),bytes.readUInt16BE(i+3)];
    if(tag===218) break;
    const length=bytes.readUInt16BE(i);
    assert(length>=2,"Invalid JPEG segment length");
    i+=length;
  }
  throw Error("Missing JPEG dimensions");
}

async function run(b,url,name,out,seed,openingPath) {
  const [device,...flags]=name.split("-"),has=f=>flags.includes(f);
  assert(["desk","phone"].includes(device)&&flags.every(f=>
    ["assist","small","still","cancel","land","reload","dusk","night","gate"].includes(f)),"Unknown case "+name);
  const touch=device==="phone", gate=name==="desk" || has("gate");
  const [width,height]=has("land")?[844,390]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height}, where=new URL(url);
  where.searchParams.set("qa","1");
  if(!where.searchParams.has("q")) where.searchParams.set("q",has("small")?"low":"medium");
  const time=has("night")?"noche":has("dusk")||has("land")?"atardecer":"dia";
  where.searchParams.set("time",time);
  let opening;
  if(name==="desk" && openingPath) {
    const bytes=readFileSync(openingPath);
    assert(Math.max(...size(bytes))<=960,"Use the actual opening negative, up to 960 px");
    opening=jpeg+bytes.toString("base64");
    assert(opening.length<=900000);
  }
  const ctx=await b.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",hasTouch:touch,
    isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference",acceptDownloads:true});
  const p=await ctx.newPage(),errors=[],measures=[];
  let previous,protectedSave;
  p.setDefaultTimeout(11000);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",e=>{if(e.type()==="error") errors.push(e.text().slice(0,540));});
  p.on("response",r=>{if(r.status()>=400) errors.push([r.status(),r.url()]);});
  const wait=ms=>p.waitForTimeout(ms);
  const click=selector=>touch?p.locator(selector).tap():p.locator(selector).click();
  const control=action=>".mo-live [data-mo="+action+"]";
  const press=(k="e",action="go")=>touch?click(control(action)):p.keyboard.press(k);
  const menu=action=>click(".portfolio [data-monday="+action+"]");
  const read=k=>p.evaluate(k=>localStorage.getItem(k),k);
  const go=p.locator(control("go"));
  const save=(tag,bytes)=>{if(out)writeFileSync(join(out,name+"-"+tag+".jpg"),bytes);};
  async function shot(tag) {
    measures.push(await p.evaluate(tag=>{
      const {g,info}=window.__town;
      return {tag,time:g.time,stage:document.querySelector(".mo-live")?.dataset.stage,
        position:g.focus.toArray(),camera:g.camera.position.toArray(),fov:g.camera.fov,language:g.lang,
        calls:info.calls,triangles:info.triangles,...g.renderer.info.memory};
    },tag));
    if(out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:88,scale:"css"});
  }
  async function stage(id,tag=id,ms=330) {
    await p.locator(".mo-live[data-stage="+id+"]").waitFor({timeout:32000});
    await wait(ms);
    assert.equal(await p.locator(".mo-live").getAttribute("data-stage"),id);
    await shot(tag);
    if(touch) {
      const blocked=await p.locator(".mo-live [data-mo]:enabled:visible").evaluateAll(nodes=>nodes.filter(node=>{
        const r=node.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
        return !node.contains(document.elementFromPoint(x,y));
      }).map(node=>node.dataset.mo));
      assert.deepEqual(blocked,[],"Blocked touch controls in "+tag+": "+blocked.join(", "));
    }
  }
  async function load(reload=false) {
    await previous?.dispose();
    const opt={waitUntil:"domcontentloaded",timeout:35000};
    if(reload)await p.reload(opt);else await p.goto(where.href,opt);
    await p.waitForFunction(()=>window.__town?.ready,null,{timeout:100000});
    await p.waitForFunction(()=>window.__town.g.mode==="walk"&&!window.__town.g.paused);
    await wait(360);
    previous=await p.evaluateHandle(()=>window.__town.g.lock);
    assert.deepEqual(await p.evaluate(()=>[window.__town.g.time,window.__town.g.lang,
      matchMedia("(prefers-reduced-motion: reduce)").matches]),[time,touch?"es":"en",has("still")]);
  }
  const snapshot=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
    .filter(([k])=>/^cdmx-(stories|turno|fotoroma|lunes|azul|visita|time)(-|$)/.test(k)&&k!=="cdmx-turno-foto-v1")));
  async function kept(expected=null) {
    assert.equal(await read(key),expected?"1":null,"Send receipt changed early");
    assert(await read(print)===expected,"Finish negative changed before sending");
    assert(await read("cdmx-turno-foto-v1")===(opening??null),"Opening negative changed");
    assert.deepEqual(await snapshot(),protectedSave,"The epilogue changed another receipt or a time preference");
  }
  async function street(tag,expected=null) {
    await p.waitForFunction(({previous,time})=>{
      const {g}=window.__town;
      return !g.paused && g.mode==="walk" && g.time===time && g.lock===previous &&
        !g.selfPortrait && !g.portraitSpace && !g.photo && !g.missionDrive &&
        !document.querySelector(".mo-live,.mo-lock,.mo-on,.mo-home,.fr-on") &&
        !["Foto de llegada · retrovisor","Luz · Sonrisa de llegada","Luz · La cubeta de la apuesta"]
          .some(n=>g.scene.getObjectByName(n));
    },{previous,time});
    await wait(260);await shot(tag);await kept(expected);
  }
  async function book(tag,available=true) {
    await click(".bar .pauseb");await click(".pause .pt-portfolio");
    await p.locator(".portfolio [data-page=studio][aria-current=true]").waitFor({timeout:19000});
    assert.equal((await p.locator(".portfolio .fr-wallet").innerText()).split("$").pop(),"1395");
    const finish=p.locator(".portfolio [data-task=finish]");
    assert.equal(await finish.count(),available?1:0,"Unexpected unlock at "+tag);
    await wait(280);await shot("book-"+tag);
    if(!available) {
      assert(await p.locator(".portfolio [data-task=visita]").isVisible(),"Visit must remain available");
      await click(".portfolio [data-task=visita]");
      await p.locator(".portfolio .mo-tabs").waitFor();
      assert.equal(await p.locator(".portfolio [data-part=finish]").count(),0);
      assert.equal(await p.locator(".portfolio .mo-tab[aria-current=true]").getAttribute("data-part"),
        tag==="no-race"?"fridge":"family");
      await shot("menu-"+tag);
      await click(".portfolio .fr-close");
      await p.waitForFunction(()=>!window.__town.g.paused);
      return;
    }
    await click(".portfolio [data-task=finish]");
    await p.locator(".portfolio [data-part=finish][aria-current=true]").waitFor();
    if(tag==="replay") {
      const src=await p.locator(".portfolio .mo-index img").getAttribute("src");
      assert(src===await read(print),"Replay thumbnail is not Nico’s accepted print");
    }
    await shot("menu-"+tag);
    await menu("jump");
  }
  async function gates() {
    // The race ledger is cached at boot. Reload once after adding the
    // race, leaving only the gift (no family portrait yet) on file.
    await book("no-race",false);
    await p.evaluate(()=>{
      const race=JSON.parse(localStorage.getItem("cdmx-stories-v1"));
      race.done.push("night");
      localStorage.setItem("cdmx-stories-v1",JSON.stringify(race));
      localStorage.setItem("cdmx-visita-v1-lola","11");
    });
    await load(true);await book("no-pose",false);
    await p.evaluate(()=>localStorage.setItem("cdmx-visita-v1-lola","11w"));
    assert.equal(await read(key),null);assert.equal(await read(print),null);
  }
  async function mirror(tag) {
    await stage("mirror",tag,850);
    await p.waitForFunction(()=>{
      const {g}=window.__town;
      return g.time==="noche" && g.selfPortrait && g.portraitSpace &&
        g.scene.getObjectByName("Foto de llegada · retrovisor")?.visible;
    });
    assert(await go.isDisabled(),"An off-centre mirror must not expose a frame");
    if(!touch) {
      await p.keyboard.press("e");await wait(120);
      assert.equal(await p.locator(".mo-live").getAttribute("data-stage"),"mirror");
    }
  }
  async function take(tag,assist) {
    if(assist)await press("r","nudge");
    else {
      // Compare the physical mount with the camera, so a broken left
      // control cannot pass just because the shutter is still disabled.
      const turn=({start,undo})=>{
        const {g}=window.__town;
        const frame=g.scene.getObjectByName("Foto de llegada · retrovisor");
        const angle=g.camera.quaternion.clone().invert().multiply(frame.quaternion).y;
        if(start===undefined)return angle;
        return (Math.abs(angle-start)<.001)===undo;
      };
      const start=await p.evaluate(turn,{});
      await press("d","right");
      await p.waitForFunction(turn,{start,undo:false});
      await shot(tag+"-right");
      await press("a","left");
      await p.waitForFunction(turn,{start,undo:true});
      assert(await go.isDisabled(),"Undo failed");
      for(let i=0;i<5;i++) { await press("d","right");await wait(95); }
    }
    await p.locator(control("go")+":enabled").waitFor({timeout:15000});
    await wait(310);await shot(tag+"-aligned");
    await press();await stage("proof",tag+"-proof");
    const proof=p.locator(".mo-live img[src^='data:image/jpeg']");
    await proof.first().waitFor();
    const images=await proof.evaluateAll(nodes=>nodes.map(img=>img.src));
    const raw=images.find(src=>src!==opening);
    assert(raw?.startsWith(jpeg+"/9j/")&&raw.length<900000,"Missing proof");
    const bytes=Buffer.from(raw.slice(jpeg.length),"base64"),[w,h]=size(bytes);
    assert(Math.max(w,h)<=960 && Math.min(w,h)>80 && (w>h)===(width>height),"Invalid photo size "+w+"×"+h);
    save(tag+"-raw",bytes);
    return raw;
  }
  async function edition() {
    const [file]=await Promise.all([p.waitForEvent("download",{timeout:20000}),press("b","extra")]);
    assert.equal(file.suggestedFilename(),"Foto-Roma-Nico.jpg");
    const pieces=[];
    for await(const chunk of await file.createReadStream()) pieces.push(chunk);
    const bytes=Buffer.concat(pieces);
    assert.deepEqual(size(bytes),[1600,2000],"Expected the full 4×5 print");
    save("print",bytes);await file.delete();
    await shot("download");
  }
  async function nico(tag,raw) {
    await stage("nico",tag);
    const received=p.locator(".mo-live .mo-card img");
    await received.waitFor();
    assert(await received.getAttribute("src")===raw,"Nico received the wrong frame");
    assert.equal(await p.locator(".mo-live .mo-caption strong").innerText(),"Nico");
    assert.equal(await p.evaluate(()=>!!window.__town.g.scene.getObjectByName("Foto de llegada · retrovisor")),false);
    await kept(raw);
  }
  try {
    await p.addInitScript(earlier,{seed,opening,gate});
    await load();
    if(gate)await gates();
    protectedSave=await snapshot();
    await kept();
    if(has("cancel")) {
      await book("cancel");await mirror("cancel-mirror");
      await take("cancel",true);await kept();
      await press("q","close");await street("cancelled");
      await book("pause");await mirror("pause-mirror");
      await click(".bar .pauseb");await p.locator(".pause .pf-return").waitFor();
      await shot("paused");await click(".pause .pf-return");
      await p.locator(".portfolio [data-monday=leave]").waitFor();
      await shot("options");await menu("leave");await street("left");
    }
    await book("finish");await mirror("mirror");
    if(name==="desk" || has("assist")) {
      await take("trial",has("assist"));await kept();
      await press("r","back");await stage("mirror","retake");
    }
    const raw=await take("finish",has("assist") || name==="desk");
    await kept();await p.locator(control("go")+":enabled").waitFor();await press();await nico("nico",raw);
    await edition();await kept(raw);
    await press();await street("accepted",raw);
    if(name==="desk" || has("reload"))await load(true);
    await book("replay");await nico("replay",raw);
    await press("r","back");await stage("mirror","again");
    await kept(raw);
    await press("q","close");await street("end",raw);
    assert.deepEqual(errors,[]);
    console.log("PASS",name,opening?"paired":"solo",time,"$1395");
  } catch(error) {
    await shot("failure").catch(()=>{});
    console.error(name,errors,await p.locator(".mo-live,.portfolio:visible,.pause:visible").allInnerTexts().catch(()=>[]));
    throw error;
  } finally {
    await ctx.close();
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({errors,measures},null,1));
  }
}

async function check(browser,url,suite=cases,out,seed=42,openingPath=process.env.META_OPENING) {
  if(out)mkdirSync(out,{recursive:true});
  for(const name of suite)await run(browser,url,name,out,seed,openingPath);
}
module.exports={check,earlier,size};
