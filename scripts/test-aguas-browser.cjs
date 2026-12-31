// check(browser, url, cases, out, seed) reuses one Playwright browser. Only
// earlier chapters are seeded. All fair, weather and Sunday events are live.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {earlier,size}=require("./test-meta-browser.cjs");
const cases=["desk-blue","phone-gold-assist","phone-land-still-blue","desk-gold-early"];
const keys={go:"e",close:"q",nudge:"r",back:"r",next:"b",extra:"b",left:"a",right:"d",up:"w",down:"s"};
const books="Álvaro Obregón · Libros de Memo", tarp="Álvaro Obregón · Lonas de Memo";
const reward={blue:"La otra esquina · Libros de Memo",gold:"La otra esquina · Domingo de historietas"};

function firstShift({seed}) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if(!sessionStorage.getItem("paid-shift")) {
    sessionStorage.setItem("paid-shift","yes");
    localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTip:35,bestTime:69}));
  }
}

// Compare the actual print in the 3D street atlas, the preview and the full
// download. Different raster sizes and JPEG compression allow small errors.
async function comparePrint(root) {
  const surface=window.__town.g.scene.getObjectByName(root).children[0].material.map.image;
  const preview=document.querySelector(".mo-card img"), full=new Image();
  full.src=document.querySelector(".mo-live a[download]").href;
  await Promise.all([preview.decode(),full.decode()]);
  const canvas=document.createElement("canvas"), n=48, side=n*4;
  canvas.width=canvas.height=side;
  const c=canvas.getContext("2d",{willReadFrequently:true});
  c.imageSmoothingQuality="high";
  function sample(image,start=0,width=image.naturalWidth) {
    // WebGL drivers sometimes sample a single tap from the street's
    // canvas when drawing at 1/10 scale, exaggerating every pen stroke.
    // Average each 4 × 4 block ourselves on a common intermediate grid.
    c.drawImage(image,start,start,width,width,0,0,side,side);
    const pixels=c.getImageData(0,0,side,side).data, mean=new Float32Array(n*n*4);
    for(let y=0;y<side;y++)for(let x=0;x<side;x++) {
      const a=4*(y*side+x), b=4*((y>>2)*n+(x>>2));
      for(let i=0;i<3;i++) mean[b+i]+=pixels[a+i]/16;
    }
    return mean;
  }
  const original=sample(full), scale=surface.width/512;
  function difference(copy) {
    let error=0;
    for(let i=0;i<original.length;i++)if(i%4!==3)error+=Math.abs(copy[i]-original[i]);
    return error/(n*n*3);
  }
  // Paper and ruled lines in the redrawn version, cyan halftone in the original.
  let red=0;
  for(let y=10;y<15;y++)for(let x=3;x<6;x++)red+=original[(y*n+x)*4];
  return {preview:difference(sample(preview)),street:difference(sample(surface,3*scale,250*scale)),red:red/15};
}

async function run(browser,url,name,out,seed) {
  const [device,...flags]=name.split("-"), has=f=>flags.includes(f);
  assert(["desk","phone"].includes(device)&&flags.every(f=>
    ["blue","gold","assist","still","early","land","small","cancel","reload","gps","pause","mute","night","replay","walkin"].includes(f)) &&
    !(has("blue")&&has("gold")),"Unknown case "+name);
  const touch=device==="phone", early=has("early"), guided=has("assist"), silent=has("still")||has("mute");
  const crate=has("gold")?"gold":"blue", other=crate==="gold"?"blue":"gold";
  const [width,height]=has("land")?[844,390]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height}, route=new URL(url), time=has("night")?"noche":"atardecer";
  route.searchParams.set("qa","1");route.searchParams.set("time",time);
  if(!route.searchParams.has("q"))route.searchParams.set("q",touch?"low":"medium");
  const ctx=await browser.newContext({viewport,screen:viewport,hasTouch:touch,isMobile:touch,
    deviceScaleFactor:touch?2:1,locale:touch?"es-MX":"en-US",acceptDownloads:true,
    reducedMotion:has("still")?"reduce":"no-preference"});
  const p=await ctx.newPage(), measures=[], errors=[], sounds=new Set(), presses=[];
  p.setDefaultTimeout(12500);
  p.on("pageerror",e=>errors.push(e.stack||e.message));
  p.on("console",e=>{if(e.type()==="error")errors.push(e.text().slice(0,580));});
  p.on("response",r=>{
    if(r.status()>=400)errors.push([r.status(),r.url()]);
    const sound=/\/ui\/turno-(lona|lluvia)\.mp3/.exec(r.url());
    if(sound)sounds.add(sound[1]);
  });
  const file=tag=>out&&join(out,name+"-"+tag+".jpg");
  const wait=ms=>p.waitForTimeout(ms);
  const tap=s=>touch?p.locator(s).tap():p.locator(s).click();
  const button=id=>".mo-live button[data-mo="+id+"]";
  const press=(id="go")=>touch?tap(button(id)):p.keyboard.press(keys[id]);
  const read=key=>p.evaluate(key=>localStorage.getItem("cdmx-aguas-v1-"+key),key);
  const ledger=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
    .filter(([k])=>/^cdmx-(stories|turno|fotoroma|lunes|azul|visita|meta|pie|time|sound)(-|$)/.test(k))));
  const visible=obj=>p.evaluate(obj=>!!window.__town.g.scene.getObjectByName(obj)?.visible,obj);
  const weather=()=>p.evaluate(()=>window.__town.weather.getMode());
  let initialWeather,previous,score,print,failed;
  async function shot(tag) {
    const m=await p.evaluate(tag=>{
      const {g,info,weather,nav}=window.__town, meter=document.querySelector(".aw-message");
      const rain=g.scene.getObjectByName("CDMX weather")?.material.uniforms;
      return {tag,stage:document.querySelector(".mo-live")?.dataset.stage,
        text:document.querySelector(".mo-caption")?.innerText,ask:meter?.dataset.ask,
        caption:document.querySelector(".mo-caption>span")?.textContent,
        progress:meter?.querySelector("i")?.style.transform,weather:weather.getMode(),
        rain:rain?.rain.value&&rain.strength.value,destination:nav.snapshot.destination?.id,
        time:g.time,lang:g.lang,actor:!!g.selfPortrait,space:!!g.portraitSpace,first:g.firstPerson,
        position:g.focus.toArray(),camera:g.camera.position.toArray(),fov:g.camera.fov,
        crate:localStorage.getItem("cdmx-aguas-v1-crate"),comic:localStorage.getItem("cdmx-aguas-v1-sunday"),
        calls:info.calls,triangles:info.triangles,ms:info.ms,fps:info.fps,programs:g.renderer.info.programs?.length,
        heap:performance.memory?.usedJSHeapSize,...g.renderer.info.memory};
    },tag);
    measures.push(m);
    if(out)await p.screenshot({path:file(tag),quality:82,scale:"css"});
    return m;
  }
  async function controls(tag) {
    const blocked=await p.locator(".mo-live [data-mo]:enabled:visible").evaluateAll(nodes=>nodes.filter(b=>{
      const r=b.getBoundingClientRect();
      return !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(b=>b.dataset.mo));
    assert.deepEqual(blocked,[],"Blocked controls in "+tag+" "+blocked);
  }
  async function stage(id,tag=id,ms=390) {
    await p.locator(".mo-live[data-stage="+id+"]").waitFor({timeout:35000});
    await wait(ms);
    const m=await shot(tag);
    assert.equal(m.stage,id,tag);
    assert(m.calls>0&&m.triangles>0,"Empty WebGL frame at "+tag);
    await controls(tag);
    return m;
  }
  async function start(reload=false) {
    await previous?.dispose();
    const opts={waitUntil:"domcontentloaded",timeout:35000};
    if(reload)await p.reload(opts);else await p.goto(route.href,opts);
    await p.waitForFunction(()=>window.__town?.ready,null,{timeout:90000});
    await p.waitForFunction(()=>window.__town.g.mode==="walk"&&!window.__town.g.paused);
    previous=await p.evaluateHandle(()=>window.__town.g.lock);
    await wait(420);
    const m=await shot(reload?"reloaded":"start");
    assert.equal(m.time,time);assert.equal(m.lang,touch?"es":"en");
    assert(m.calls>0&&m.triangles>0,"No WebGL frame");
    return m;
  }
  async function street(tag) {
    await p.waitForFunction(({time,previous})=>{
      const {g}=window.__town;
      return !g.paused&&!g.selfPortrait&&!g.portraitSpace&&!g.photo&&g.lock===previous&&g.time===time&&g.mode==="walk"&&
        !document.querySelector(".mo-live,.mo-lock,.mo-on,.fr-on,.aw-message");
    },{time,previous});
    await wait(390);
    const m=await shot(tag);
    assert.equal(m.weather,initialWeather);
    assert.equal(m.first,measures[0].first);
    assert.equal(m.rain,undefined,"Weather mesh leaked into free roam");
  }
  async function gps(part) {
    await stage("trip","gps-"+part);
    const id="story-foto-"+(part==="books"?"aguas":crate==="blue"?"cordoba":"domingo");
    await p.waitForFunction(id=>window.__town.nav.snapshot.destination?.id===id,id);
    assert.equal(await weather(),initialWeather);
    await press("next");
  }
  async function menu(part,tag,travel="jump") {
    await tap(".bar .pauseb");await tap(".pause .pt-portfolio");
    const tile=".portfolio .fr-tile[data-page=vera]",tab=k=>".portfolio [data-part="+k+"]";
    await p.locator(tile).waitFor({timeout:19000});
    assert.equal((await p.locator(".portfolio .fr-wallet").innerText()).split("$").pop(),early?"120":"1395");
    if(await p.locator(tile).getAttribute("aria-current")!=="true")await tap(tile);
    await p.locator(tile+"[aria-current=true]").waitFor();
    await shot(tag+"-vera");await tap(".portfolio [data-task=aguas]");
    await p.locator(tab(part)+"[aria-current=true]").waitFor();
    assert.equal(await p.locator(tab("sunday")).isDisabled(),part==="books");
    for(const [id,receipt] of [["books","crate"],["sunday","sunday"]])
      assert.equal((await p.locator(tab(id)).innerText()).includes("✓"),!!await read(receipt));
    await shot(tag+"-menu");
    if(travel==="inspect")return;
    await tap(".portfolio [data-monday="+travel+"]");
    if(travel==="gps")await gps(part);
  }
  async function hello(tag) {
    const m=await stage("hello",tag,1040);
    assert(m.actor&&m.space&&!m.first);
    assert.equal(m.weather,initialWeather);
    assert(await visible(books)&&await visible(tarp));
    await p.waitForFunction(()=>window.__town.g.scene.getObjectByName("Memo · lentes y lápiz")?.visible);
  }
  const meter=()=>p.evaluate(()=>{
    const bar=document.querySelector(".aw-message");
    const text=document.querySelector(".mo-caption strong")?.innerText||"";
    const target=document.querySelector(".mo-choices .aw-target");
    return {stage:document.querySelector(".mo-live")?.dataset.stage,
      table:Number(/0([123])\s*\/\s*03/.exec(text)?.[1]),
      run:Number(bar?.querySelector("i")?.style.transform.match(/scaleX\((.+)\)/)?.[1]),
      ask:bar?.dataset.ask,target:target?.dataset.mo,snag:bar?.classList.contains("aw-snag"),
      guided:document.querySelector(".mo-choices button")?.disabled};
  });
  async function pause() {
    await tap(".bar .pauseb");
    await p.waitForFunction(()=>window.__town.g.paused);
    const before=await meter();
    await wait(550);await shot("pause");
    assert.deepEqual(await meter(),before,"Pull advanced while paused");
    await tap(".pause .first.main");
    await p.waitForFunction(()=>!window.__town.g.paused);
  }
  async function cancel() {
    await press("nudge");
    await p.waitForFunction(()=>window.__town.weather.getMode()==="rain",{},{timeout:34000});
    const m=await stage("pull","cancel-rain",480);
    assert(m.rain>0);
    await press("close");await street("cancelled");
    for(const key of ["crate","clean","sunday"])assert.equal(await read(key),null);
    await menu("books","retry");await hello("retry");
  }
  async function pull(practice=false) {
    const auto=practice||guided, tag=practice?"practice-":"";
    await press(auto?"nudge":"go");
    let clean=0;
    for(let table=1;table<=3;table++) {
      const id=tag+"table-"+table;
      await stage("pull",id,115);
      const first=await meter();
      assert.equal(first.table,table);assert.equal(first.guided,auto);
      if(!practice&&has("pause")&&table===1)await pause();
      let takeover=!practice&&auto&&table===1;
      if(takeover) {
        await press("nudge");assert.equal((await meter()).guided,false);await shot("manual");
      }
      const limit=Date.now()+45000;
      let crossing=false,rain=false,lastPress=0;
      for(;;) {
        const m=await meter();
        if(m.stage!=="pull")break;
        assert(Date.now()<limit,"Stuck at "+id+" "+JSON.stringify(m));
        assert.equal(m.table,table);assert(m.run>=0&&m.run<=1);
        assert.equal(m.guided,auto&&!takeover);
        if(table===2&&m.run>.23&&!rain) {
          const shower=await shot(tag+"shower");rain=true;
          assert.equal(shower.weather,"rain");assert(shower.rain>0);
        }
        if(!crossing&&m.run>[0,.55,.46,.36][table]) {
          await shot(id+"-crossing");crossing=true;
        }
        if(!m.guided&&m.ask!=="hold"&&m.ask!=="hook"&&Date.now()-lastPress>270) {
          assert.equal(m.target,m.ask,"HUD and highlighted direction disagree");
          assert(["left","right","up","down"].includes(m.ask));
          if(touch)await tap(button(m.ask));else await press(m.ask);
          lastPress=Date.now();presses.push(m);
          await shot(id+"-"+String(presses.length).padStart(2,"0")+"-"+m.ask);
          if(takeover) {
            await press("nudge");assert((await meter()).guided);
            await shot("guided");takeover=false;
          }
        }
        await wait(68);
      }
      assert(crossing&&!takeover&&(table!==2||rain));
      const hook=await stage("lock",id+"-lock",20);
      if(/First try|A la primera/.test(hook.text))clean++;
      await stage("walk",id+"-walk",365);
    }
    if(auto)assert.equal(clean,0);
    else assert.deepEqual([...new Set(presses.map(m=>m.ask))].sort(),["down","left","right","up"]);
    return clean;
  }
  async function choose(selection,practice=false) {
    const tag=practice?"practice-":"", way=c=>button("way")+"[data-value="+c+"]";
    const m=await stage("choice",tag+"choice");
    assert.equal(m.weather,"rain");
    assert.equal(await read("crate"),practice?crate:null);
    for(const color of [selection==="gold"?"blue":"gold",selection]) {
      if(touch)await tap(way(color));else await p.keyboard.press(color==="blue"?"a":"d");
      await p.locator(way(color)+"[aria-pressed=true]").waitFor();
      await shot(tag+"crate-"+color);
    }
    await press();
    const sliding=await stage("slide",tag+"slide",315);
    assert.equal(sliding.crate,practice?crate:null,"Crate committed mid-slide");
    const done=await stage("bye",tag+"bye");
    const count=Number(/([0-3])\s*\/\s*3/.exec(done.text)?.[1]);
    assert.equal(count,practice?0:score,"Clean count disagrees with three hook results");
    assert.equal(Number(await read("clean")),score);
    assert.equal(await read("crate"),crate,"The original choice must survive practice");
    const boxes=await p.evaluate(books=>{
      const root=window.__town.g.scene.getObjectByName(books);
      return {blue:root.getObjectByName("Novelas firmadas").position.toArray(),
        gold:root.getObjectByName("Historietas originales").position.toArray()};
    },books);
    // A left-hand crate reaches the center from negative X (-0).
    assert.deepEqual(boxes[selection].map(x=>x+0),[0,0,13.3]);
    assert.deepEqual(boxes[selection==="blue"?"gold":"blue"],[selection==="blue"?.56:-.56,0,15.1]);
  }
  async function drawing() {
    const image=p.locator(".mo-card img");
    await image.waitFor();
    const preview=await image.evaluate(img=>img.src);
    assert.deepEqual(size(Buffer.from(preview.split(",")[1],"base64")),[768,768]);
    const [download]=await Promise.all([p.waitForEvent("download",{timeout:18000}),press()]);
    try {
      assert.equal(download.suggestedFilename(),"Foto-Roma-La-otra-esquina.jpg");
      const chunks=[];for await(const block of await download.createReadStream())chunks.push(block);
      const bytes=Buffer.concat(chunks);
      assert.deepEqual(size(bytes),[1536,1536]);
      if(out)writeFileSync(file("print"),bytes);
      const link=await p.locator(".mo-live a[download]").evaluate(a=>a.href);
      assert(Buffer.from(link.split(",")[1],"base64").equals(bytes),"Download does not match Save link");
      print=await p.evaluate(comparePrint,reward[crate]);
      assert(print.preview<12&&print.street<18,"Artwork mismatch "+JSON.stringify(print));
      assert(crate==="blue"?print.red>175:print.red<155,"Unexpected print palette "+JSON.stringify(print));
      await shot("download");
    } finally { await download.delete(); }
  }
  async function sunday(again=false) {
    const tag=again?"again-":"";
    await p.waitForFunction(obj=>window.__town.g.scene.getObjectByName(obj)?.visible,reward[crate],{timeout:35000});
    const m=await stage("sunday",tag+"sunday",950);
    // Sunday reserves the group portrait just like the book market.
    assert.equal(m.weather,initialWeather);assert(m.actor&&m.space&&!m.first);
    assert.equal(m.caption,crate==="blue"?"Córdoba · Durango":"Fonda La Roma");
    assert(!await visible(reward[other])&&!await visible(tarp));
    await press();await stage("inside",tag+"inside",710);
    await press();await stage("last-page",tag+"last-page");
    assert.equal(await read("sunday"),again?crate:null);
    await press();await stage("drawing",tag+"drawing");
    assert.equal(await read("sunday"),crate);
    if(!again)await drawing();
  }
  try {
    await p.addInitScript(early?firstShift:earlier,{seed,gate:true});
    if(silent)await p.addInitScript(()=>{
      if(sessionStorage.getItem("muted-before"))return;
      sessionStorage.setItem("muted-before","yes");localStorage.setItem("cdmx-sound","0");
    });
    initialWeather=(await start()).weather;
    const before=await ledger();
    assert.equal(initialWeather,"clear");
    for(const key of ["crate","clean","sunday"])assert.equal(await read(key),null);
    await menu("books","fair",has("gps")?"gps":"jump");await hello("hello");
    if(has("cancel"))await cancel();
    score=await pull();await choose(crate);
    assert.equal(await read("sunday"),null);
    if(early) {
      assert.equal(await p.locator(button("extra")).count(),0);
      await press();await street("early");
      if(has("reload"))await start(true);
      await menu("books","held","inspect");
      assert.equal(await read("sunday"),null);
    } else {
      if(has("gps")||name==="desk-blue") { await press("extra");await gps("sunday"); }
      else await press();
      await sunday();
      if(has("replay")) {
        await press("back");await hello("practice");
        await pull(true);await choose(other,true);
        assert.equal(await read("sunday"),crate);
      }
      await press("close");await street("return");
      if(!has("replay"))assert(await visible(reward[crate]));
      if(has("walkin")) {
        const door=".sunday-door[data-street=sunday]";
        await p.locator(door).waitFor();
        await shot("walkin");
        if(touch)await tap(door);else await p.keyboard.press("z");
        await sunday(true);
        await press("close");await street("outside");
        assert(await visible(reward[crate]));
      }
      if(has("reload")) {
        await start(true);
        assert(!await visible(reward[crate]));
        await menu("sunday","after-reload");await sunday(true);
        await press("close");await street("end");
      }
      await menu("sunday","complete","inspect");
    }
    assert.equal(await read("crate"),crate);
    assert.equal(Number(await read("clean")),score);
    assert.deepEqual(await ledger(),before,"Protected saves changed");
    assert.equal(await p.evaluate(()=>localStorage.getItem("cdmx-sound")),silent?"0":null);
    if(silent)assert.deepEqual([...sounds],[]);
    assert.deepEqual(errors,[]);
    console.log("PASS",name,score+"/3",presses.length,"presses",print||"Sunday locked");
  } catch(e) {
    failed=e.stack||String(e);
    await shot("failure").catch(()=>{});
    console.error(name,errors,measures.at(-1),await p.locator(".mo-live,.portfolio:visible,.pause:visible").allInnerTexts().catch(()=>[]));
    throw e;
  } finally {
    await ctx.close();
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({name,seed,score,print,sounds:[...sounds],errors,failed,presses,measures},null,1));
  }
}
async function check(browser,url,suite=cases,out,seed=42) {
  if(out)mkdirSync(out,{recursive:true});
  for(const name of suite)await run(browser,url,name,out,seed);
}
module.exports={check};
