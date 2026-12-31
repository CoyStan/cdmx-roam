// check(browser,url,cases,out,seed) reuses an external Chromium. Prior receipts
// are the only game data supplied. Ride, projection, choices, print and replay
// go through ordinary keyboard or touch controls, one showing at a time.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {size}=require("./test-meta-browser.cjs");

function earlier({seed,gift,crate,locked}){
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if(sessionStorage.getItem("before-cine"))return;
  sessionStorage.setItem("before-cine","yes");
  const save=(key,v)=>localStorage.setItem("cdmx-"+key+"-v1",JSON.stringify(v));
  function receipts(key,entries){
    for(const [id,v] of Object.entries(entries))localStorage.setItem("cdmx-"+key+"-v1-"+id,v);
  }
  save("turno",{runs:1,paid:120,bestTip:35,bestTime:69});
  const pages={};
  for(const [i,id] of ["vera","lola","tere","studio"].entries())pages[id]={pick:i%2,best:i<3,revision:"paid-"+i};
  save("fotoroma",{pages,lead:"tere"});
  receipts("lunes",{cover:"1",installed:"1",key:"1",wall:"tere",sent:"1",seen:"1"});
  receipts("azul",{opened:"1",eye:"open",shot:"hand",sent:"1",paid:"1",reserved:"1"});
  receipts("visita",{current:"tere",tere:"1"+Number(gift)+(locked?"":"h")});
  if(crate)receipts("aguas",{crate,clean:"2"});
}

async function run(browser,url,name,out,seed){
  const [device,...flags]=name.split("-"),has=f=>flags.includes(f),touch=device==="phone";
  assert(["desk","phone"].includes(device)&&flags.every(f=>["small","land","high","low","still","night","gps","walk",
    "locked","paper","blue","gold","gift","ticket","wink","camera","assist","skip","replay","reload","cancel","pause","rush"].includes(f))&&
    [["blue","gold","paper"],["ticket","wink","camera"],["high","low"]].every(a=>a.filter(has).length<=1),"Unknown case "+name);
  const crate=has("blue")?"blue":has("gold")?"gold":undefined, gift=has("gift")||crate==="blue";
  const style=crate==="blue"?"pencil":crate==="gold"?"colour":"paper";
  const cut=has("camera")?"camera":has("wink")?"wink":"ticket",target={pencil:34,colour:57,paper:68}[style];
  const recut={ticket:"wink",wink:"camera",camera:"ticket"}[cut],clean=!has("rush");
  const [width,height]=has("land")?[568,320]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height},where=new URL(url);
  where.searchParams.set("qa","1");where.searchParams.set("time",has("night")?"noche":"dia");
  where.searchParams.set("who",touch?"estudiante":"chavo");
  if(!where.searchParams.has("q")||has("low")||has("high"))
    where.searchParams.set("q",has("high")?"high":has("low")||touch?"low":"medium");
  const ctx=await browser.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",hasTouch:touch,isMobile:touch,
    deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference",acceptDownloads:true});
  const p=await ctx.newPage(),cdp=touch&&await ctx.newCDPSession(p),errors=[],measures=[],overflows=[],receipts=[];
  let baseline,lock;
  p.setDefaultTimeout(12500);
  p.on("pageerror",e=>errors.push(e.stack||e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,540));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const saved=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
    .filter(([k])=>/^cdmx-(stories|turno|fotoroma|lunes|azul|visita|aguas|pie|doble)-v1/.test(k))));
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("cdmx-cine-v1")));
  const wait=ms=>p.waitForTimeout(ms),file=tag=>join(out,name+"-"+tag+".jpg");
  const tap=selector=>touch?p.locator(selector).tap():p.locator(selector).click();
  const menu=id=>tap(".fc-ticket [data-monday="+id+"]");
  const button=(id="go",value)=>".mo-live [data-mo="+id+"]"+(value?"[data-value="+value+"]":"");
  const enabled=(id="go",value)=>p.locator(button(id,value)+":not(:disabled)").waitFor();
  async function press(id="go",value){
    await enabled(id,value);
    if(touch)return tap(button(id,value));
    const key=await p.locator(button(id,value)).getAttribute("aria-keyshortcuts");
    await p.keyboard.press(key?.toLowerCase()||({go:"e",close:"q",next:"b",back:"r",nudge:"r",wall:
      {ticket:"a",wink:"w",camera:"d"}[value]})[id]);
  }
  const finger=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:x==null?[]:[{x,y,id:1}]});

  async function shot(tag){
    const record=await p.evaluate(tag=>{
      const {g,nav,info}=__town,live=document.querySelector(".mo-live"),issues=[];
      // The projected frame is 5.12 × 2.88 m inside the cloth. Read the
      // actual camera and texture version, with no pixel readback or repaint.
      const sheet=g.scene.getObjectByName("Ópera · Manta de proyección");
      let film;
      if(sheet?.visible){
        const uniforms=sheet.material.uniforms,texture=uniforms.uReel.value;
        const corners=[];
        for(const x of [-2.56,2.56])for(const y of [-1.44,1.44])
          corners.push(g.focus.clone().set(x,y,0).applyMatrix4(sheet.matrixWorld).project(g.camera).toArray());
        film={version:texture.version,width:texture.image.width,light:uniforms.uLight.value,corners};
      }
      for(const el of document.querySelectorAll(".mo-live [data-mo]:enabled,.mo-live a,.fc-ticket button,.fc-wheel")){
        const r=el.getBoundingClientRect();
        if(!r.width||!r.height||getComputedStyle(el).visibility==="hidden")continue;
        const menu=el.closest(".fc-ticket");
        if(g.paused&&!menu)continue;
        if(r.width<43.9||r.height<43.9||r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+1||
          !menu&&(r.top<-.5||r.bottom>innerHeight+.5||!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))))
          issues.push([el.dataset.mo||el.className,el.innerText,r.toJSON()]);
      }
      return {tag,at:performance.now(),stage:live?.dataset.stage,cue:live?.dataset.cue,text:live?.innerText,
        value:document.querySelector(".fc-wheel")?.value,mode:g.mode,speed:g.speed,vehicle:g.vehicle,time:g.time,lang:g.lang,
        destination:nav.snapshot.destination?.id,position:g.focus.toArray(),camera:g.camera.position.toArray(),fov:g.camera.fov,
        film,actor:!!g.selfPortrait,space:!!g.portraitSpace,set:!!g.scene.getObjectByName("Función corrida · Cine Ópera"),
        poster:!!g.scene.getObjectByName("Ópera · Aquí se proyectó"),first:g.firstPerson,issues,
        calls:info.calls,triangles:info.triangles,fps:info.fps,ms:info.ms,programs:g.renderer.info.programs?.length,
        heap:performance.memory?.usedJSHeapSize,...g.renderer.info.memory};
    },tag);
    measures.push(record);if(record.issues.length)overflows.push([tag,record.issues]);
    if(out)await p.screenshot({path:file(tag),scale:"css",quality:86});
    return record;
  }
  async function stage(id,tag=id,delay=300){
    await p.locator(".mo-live[data-stage="+id+"]").waitFor({timeout:40000});
    await wait(delay);const frame=await shot(tag);
    assert.equal(frame.stage,id);assert(frame.calls>0&&frame.triangles>0);
    return frame;
  }
  async function load(reload=false){
    await lock?.dispose();
    const opts={waitUntil:"domcontentloaded",timeout:35000};
    if(reload)await p.reload(opts);else await p.goto(where.href,opts);
    await p.waitForFunction(()=>window.__town?.ready&&__town.g.mode==="walk"&&!__town.g.paused,null,{timeout:100000});
    lock=await p.evaluateHandle(()=>__town.g.lock);
    await wait(650);
    const start=await shot(reload?"reload":"start");
    assert.equal(start.lang,touch?"es":"en");
    if(!reload){baseline=await saved();assert.equal(await read(),null);}
    else assert.deepEqual(await saved(),baseline);
  }
  async function ticket(prefix=""){
    await tap(".bar .pauseb");await tap(".pause .pt-portfolio");
    const studio=p.locator(".portfolio [data-page=studio]");
    await studio.waitFor({timeout:22000});
    if(await studio.getAttribute("aria-current")!=="true")await tap(".portfolio [data-page=studio]");
    await wait(280);await shot(prefix+"book");
    const cine=".portfolio [data-task=cine]";
    if(has("locked")){assert.equal(await p.locator(cine).count(),0);return;}
    await tap(cine);
    await p.locator(".fc-ticket [data-monday=jump]").waitFor();
    assert.equal(await p.locator(".fc-ticket h2").textContent(),touch?"Función corrida":"Keep it rolling");
    await wait(250);await shot(prefix+"ticket");
  }
  async function ride(prefix=""){
    if(has("gps")){
      await menu("gps");
      assert.equal((await stage("trip",prefix+"gps",560)).destination,"story-foto-cine");
      await press("next");
    }else await menu("jump");
    const start=await stage("fc-ride",prefix+"ride",1100);
    assert.equal(start.mode,"drive");
    async function pedal(pad,to,photo){
      const key=pad==="gas"?"w":"s";
      if(touch){
        const point=await p.locator(".pad."+pad).evaluate(b=>{
          const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
          if(!b.contains(document.elementFromPoint(x,y)))throw Error(b.className+" covered");
          return {x,y};
        });
        await finger("touchStart",point.x,point.y);
      }else await p.keyboard.down(key);
      try{
        if(photo){await wait(pad==="gas"?640:150);await shot(prefix+photo);}
        await cue(to);
      }finally{if(touch)await finger("touchEnd");else await p.keyboard.up(key);}
    }
    async function cue(to){
      await p.waitForFunction(to=>{
        const d=document.querySelector(".mo-live")?.dataset;
        return d?.cue===to||d?.cue==="lost"||d?.stage!=="fc-ride";
      },to,{timeout:20000});
      assert.equal(await p.locator(".mo-live").getAttribute("data-cue"),to);
    }
    if(clean){
      await pedal("gas","hush","speed");
      await shot(prefix+"hush");await cue("again");
      await pedal("gas","brake","again");
    }else await pedal("gas","brake","rushing");
    await pedal("brake","park","braking");
    await enabled();await shot(prefix+"park");
    await press();
    const walking=await stage("fc-walk",prefix+"walk",560);
    assert.equal(walking.mode,"walk");
    assert(!walking.space,"Free walking requires the portrait camera to release the rider");
    if(has("walk"))await approach();else await press();
    // A very close dismount or an obstructed aisle can cut straight to Tere.
    await p.locator(".mo-live:is([data-stage=fc-aisle],[data-stage=fc-meet])").waitFor();
    if(await p.locator(".mo-live[data-stage=fc-aisle]").count())await shot(prefix+"approach");
    const greeting=await stage("fc-meet",prefix+"meet",810);
    assert.match(greeting.text,gift?/dos boletos|both tickets/i:/el final|the ending/i);
  }
  async function approach(){
    // street.ts, stagePoint(.87,0,6.02). Movement retains the avatar's
    // dismount heading even when the camera cuts to the projection booth.
    const yaw=await p.evaluate(()=>__town.g.heading);
    const anchor=touch&&await p.evaluate(()=>{
      for(const py of [.6,.45,.7])for(const px of [.26,.34,.19]){
        const x=px*innerWidth,y=py*innerHeight;
        if(document.elementFromPoint(x,y)===__town.g.renderer.domElement)return {x,y};
      }
      throw Error("No clear canvas for the left thumb");
    });
    let keys="",min=Infinity;
    if(touch)await finger("touchStart",anchor.x,anchor.y);
    try{
      for(let i=0;i<65;i++){
        const {x,z,stage}=await p.evaluate(()=>({x:__town.g.focus.x,z:__town.g.focus.z,
          stage:document.querySelector(".mo-live")?.dataset.stage}));
        const dx=926.456-x,dz=-1472.084-z;
        min=Math.min(min,Math.hypot(dx,dz));
        if(min<.8||stage!=="fc-walk")break;
        const a=Math.atan2(dx,dz)-yaw;
        if(touch)await finger("touchMove",anchor.x-52*Math.sin(a),anchor.y-52*Math.cos(a));
        else{
          const next=["w","wa","a","as","s","sd","d","dw"][Math.round(a*4/Math.PI)&7];
          for(const k of keys)if(!next.includes(k))await p.keyboard.up(k);
          for(const k of next)if(!keys.includes(k))await p.keyboard.down(k);
          keys=next;
        }
        await wait(125);
      }
    }finally{if(touch)await finger("touchEnd");else for(const k of keys)await p.keyboard.up(k);}
    await wait(200);
    assert(min<2.5,"Did not reach the projection booth, closest "+min.toFixed(1)+" m");
    if(await p.locator(".mo-live[data-stage=fc-walk]").count())await press();
  }
  async function focus(){
    await press();
    const opening=await stage("fc-focus","split",480);
    const wheel=p.locator("input.fc-wheel[type=range],.fc-wheel input[type=range]");
    const start=style==="pencil"?82:18;
    assert.equal(+await wheel.inputValue(),start);
    assert(opening.set&&opening.actor);
    assert.equal(await p.locator(button()).isEnabled(),false,"Can start before the split is aligned");
    if(has("pause")){
      if(touch)await tap(".bar .pauseb");
      else {
        await wheel.focus();
        await p.keyboard.press("ArrowRight");
        assert.equal(+await wheel.inputValue(),start+1);
        await p.keyboard.press("ArrowLeft");
        await p.keyboard.press("Escape");
      }
      await p.locator(".pause .first").first().waitFor();
      await wait(420);await shot("paused");await tap(".pause .first.main");
      assert.equal(+await wheel.inputValue(),start);
    }
    if(has("assist"))await press("nudge");
    else if(touch){
      // Move the native range thumb, with a correction for CSS thumb sizes.
      const b=await wheel.boundingBox(),x=v=>b.x+12+(b.width-24)*v/100,y=b.y+b.height/2;
      await finger("touchStart",x(start),y);
      try{
        for(let n=1;n<=6;n++)await finger("touchMove",x(start+(target-start)*n/6),y);
      }finally{await finger("touchEnd");}
      const value=+await wheel.inputValue();
      assert((value-start)*(target-start)>0,"Range drag did not move toward focus");
      if(Math.abs(value-target)>4)await p.touchscreen.tap(x(2*target-value),y);
    }else{
      for(let i=0;i<Math.round(Math.abs(target-start)/5);i++)await p.keyboard.press(target>start?"d":"a");
    }
    // UI reflection can lag a physical keyboard event until the next
    // draw. Read the settled dial before testing the 240 ms hold.
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
    assert(Math.abs(+await wheel.inputValue()-target)<=4,"The lens did not align");
    await enabled();await shot("focus");
    assert.equal(await read(),null);
    await press();
  }
  async function show(replay=false){
    const prefix=replay?"again-":"",start=Date.now();
    const opened=await stage("fc-watch",prefix+"watch",450);
    assert(opened.set&&opened.actor);
    if(replay||has("skip"))await press();
    else{
      let version=opened.film?.version;
      for(const [seconds,tag] of [[3.1,"marquee"],[6.8,"aisle"],[12.9,"wink"],[15.2,"gift"],[17.15,"home"],[19.1,"credits"]]){
        await wait(Math.max(0,start+seconds*1000-Date.now()));
        const item=await shot(tag);
        assert.equal(item.stage,"fc-watch","Reel ended early at "+tag);
        assert(item.film?.light>0&&item.film.version>version,"Projection stopped at "+tag);
        assert(item.film.corners.every(c=>c.every(v=>Math.abs(v)<=1.001)),"Projection clipped at "+tag);
        version=item.film.version;
      }
    }
    const audience=await stage("fc-crowd",prefix+"audience",100);
    assert(audience.set&&audience.actor&&audience.mode==="walk");
    if(!replay&&!has("skip"))assert(audience.at-opened.at>16300,"Film stopped before the last shot");
    await wait(1430);await shot(prefix+"maru");
    await enabled();await shot(prefix+"reaction");
    await press();
    await stage("fc-tickets",prefix+"booth",700);
    const selected=replay?recut:cut;
    for(const pick of [selected==="ticket"?"wink":"ticket",selected]){
      await press("wall",pick);
      await p.locator(button("wall",pick)+"[aria-pressed=true]").waitFor();
    }
    await wait(250);await shot(prefix+"choice");
    assert.deepEqual(await read(),replay?receipts[0]:null,"Unconfirmed choices changed the saved poster");
    await press();
    const poster=await stage("fc-poster",prefix+"poster",540);
    assert(poster.poster,"Missing hanging poster");
    receipts.push(await read());
  }
  async function print(action,tag){
    const [download]=await Promise.all([p.waitForEvent("download",{timeout:18000}),action()]);
    try{
      const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
      const data=Buffer.concat(chunks);
      assert.deepEqual(size(data),[2048,1300]);
      if(out)writeFileSync(file(tag),data);
      return data;
    }finally{await download.delete();}
  }
  async function exit(tag){
    await press("close");
    await p.waitForFunction(lock=>{
      const {g}=__town,i=g.input;
      return g.lock===lock&&!g.paused&&g.mode==="walk"&&!g.selfPortrait&&!g.portraitSpace&&!g.audienceSpace&&!g.markRun&&!g.missionDrive&&
        !i.x&&!i.y&&!i.gas&&!i.brake&&!document.querySelector(".mo-live,.fr-on,.fc-ticket")&&
        !g.scene.getObjectByName("Función corrida · Cine Ópera")&&!g.scene.getObjectByName("Cine Ópera · rebozo de Maru");
    },lock);
    if(tag==="street")await p.waitForFunction(()=>!!__town.g.scene.getObjectByName("Ópera · Aquí se proyectó"));
    await wait(440);await shot(tag);
    assert.deepEqual(await saved(),baseline,"Earlier receipts changed");
  }
  try{
    await p.addInitScript(earlier,{seed,crate,gift,locked:has("locked")});
    await load();await ticket();
    if(!has("locked")){
      await ride();
      if(has("cancel")){
        await exit("cancel");assert.equal(await read(),null);
        await ticket("retry-");await ride("retry-");
      }
      await focus();await show();
      let proof=await print(()=>press(),"programme");
      if(has("replay")){
        await press("back");await show(true);
        const second=await print(()=>press(),"recut");
        assert(!proof.equals(second),"The replacement frame never made it to print");
        proof=second;
      }
      await exit("street");
      if(has("reload"))await load(true);
      await ticket("saved-");
      const copy=await print(()=>menu("programme"),"reprint");
      assert(proof.equals(copy),"Saved programme differs from the chosen frame");
      assert.deepEqual(await saved(),baseline);
      for(const [i,r] of receipts.entries())assert.deepEqual(r,{style,cut:i?recut:cut,gift,clean,best:clean});
    }
    assert.deepEqual(errors,[]);assert.deepEqual(overflows,[]);
    console.log(name,measures.length+" frames",has("locked")?"locked":style+" "+cut+(clean?" clean":" rushed")+", reprint identical");
  }catch(error){
    await shot("failure").catch(()=>{});
    console.error(name,error.message.slice(0,360),measures.at(-1),errors.slice(-2),overflows.slice(-2));
    throw error;
  }finally{
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({measures,receipts,errors,overflows}));
    await ctx.close();
  }
}
async function check(browser,url,cases,out,seed=42){
  if(out)mkdirSync(out,{recursive:true});
  for(const name of cases)await run(browser,url,name,out,seed);
}
module.exports={check};
