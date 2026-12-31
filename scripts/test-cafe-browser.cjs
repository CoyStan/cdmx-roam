// One page at a time on the caller's Chromium. "desk" and "phone-small"
// start in Foto Roma, "-old" starts at the door with only an old postcard,
// and "-roma" earns the invitation by playing the five stops on foot.
// No mug, paint, GPS result or storefront is injected into the game.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {controls,observe}=require("./test-album-invite.cjs");
const approach="33.898,1111.423,-2.8032";
const cafeID="story-foto-cafe";
const door="#ui .cafe-door:not([hidden])";

function seedEarlier({seed,old,roma,locked}) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if(sessionStorage.getItem("before-cafe"))return;
  sessionStorage.setItem("before-cafe","yes");
  const save=(key,data)=>localStorage.setItem("cdmx-"+key+"-v1",JSON.stringify(data));
  if(old){save("stories",{done:["roma"]});return;}
  save("stories",{seen:true,done:roma||locked?["centro"]:["centro","roma"],records:{bestTip:63}});
  save("turno",{runs:1,paid:120,bestTip:35,bestTime:69});
  // Valid, deliberately different JPEGs let us catch an accidental overwrite
  // of either the first shift portrait or a previous paid assignment.
  const c=document.createElement("canvas"),ctx=c.getContext("2d");
  c.width=360;c.height=240;
  ctx.scale(5,5);
  function print(colour) {
    ctx.fillStyle=colour;ctx.fillRect(0,0,72,48);
    ctx.fillStyle="#ffe898";ctx.fillRect(24,13,24,22);
    return c.toDataURL("image/jpeg",.85);
  }
  localStorage.setItem("cdmx-turno-foto-v1",print("#b33728"));
  save("fotoroma",{pages:{vera:{revision:"paid-1",pick:0,best:true}}});
  localStorage.setItem("cdmx-fotoroma-v1-vera","paid-1|"+print("#136254"));
}

// Street furniture appends discs before the player reads them. Traffic
// recycles those entries in the same tick. Sample what the walker actually
// sees during iteration and immediately restore the native array iterator.
async function tableContacts() {
  const {g}=window.__town, list=g.collider.dynamic, iterator=list[Symbol.iterator];
  const prior=Object.getOwnPropertyDescriptor(list,Symbol.iterator);
  let hits=[];
  Object.defineProperty(list,Symbol.iterator,{configurable:true,value:function() {
    if(!g.paused && g.mode==="walk" && !g.portraitSpace) {
      const table=this.filter(c=>Math.abs(c.r-.396)<1e-5 && Math.hypot(c.x-31.41,c.z-1109.61)<.57);
      if(table.length>hits.length)hits=table.map(({x,z,r})=>({x,z,r}));
    }
    return iterator.call(this);
  }});
  try {
    for(let n=0;n<6 && hits.length<4;n++)await new Promise(requestAnimationFrame);
  } finally {
    if(prior)Object.defineProperty(list,Symbol.iterator,prior);
    else delete list[Symbol.iterator];
  }
  return hits;
}

// Sample the texture bound to the actual paint mesh. A reopened editor,
// the small streamed copy, and a canceled edit can be compared separately.
function glaze() {
  const mesh=window.__town.g.scene.getObjectByName("Jarrito · Esmalte");
  const source=mesh.material.map.image,thumb=document.createElement("canvas");
  thumb.width=128;thumb.height=48;
  const c=thumb.getContext("2d");
  c.drawImage(source,0,0,128,48);
  return Array.from(c.getImageData(0,0,128,48).data);
}
const distance=(a,b)=>a.reduce((n,v,i)=>n+Math.abs(v-b[i]),0)/a.length;

// A short wave across the front of the lathed pot. Use projected metres
// rather than a fixed screen point so the same brush travels on both lenses.
function brushPath() {
  const {g}=window.__town,mesh=g.scene.getObjectByName("Jarrito · Esmalte");
  const canvas=g.renderer.domElement,rect=canvas.getBoundingClientRect();
  return Array.from({length:17},(_,i)=>{
    const a=(i-8)*.064, h=.0625+.009*Math.sin(i*Math.PI/4);
    const point=g.focus.clone().set(.059*Math.sin(a),h,.059*Math.cos(a));
    mesh.localToWorld(point).project(g.camera);
    const x=rect.left+(1+point.x)*rect.width/2,y=rect.top+(1-point.y)*rect.height/2;
    if(document.elementFromPoint(x,y)!==canvas)throw Error("Obstructed paint surface at "+x+", "+y);
    return {x,y};
  });
}

async function paint(p,cdp) {
  const [first,...path]=await p.evaluate(brushPath);
  const finger=(type,where)=>cdp.send("Input.dispatchTouchEvent",{
    type,touchPoints:where?[{...where,id:1,force:.65,radiusX:3,radiusY:3}]:[],
  });
  if(cdp)await finger("touchStart",first);
  else {await p.mouse.move(first.x,first.y);await p.mouse.down();}
  try {
    for(const pt of path) {
      if(cdp)await finger("touchMove",pt);
      else await p.mouse.move(pt.x,pt.y);
    }
  } finally {
    if(cdp)await finger("touchEnd");
    else await p.mouse.up();
  }
}

// Optional long pass. Reuse the album test's physical-key / touch walker,
// take directions from the live GPS and pour against the moving needle.
async function round(ctx,p,touch,tap,shot,legs) {
  const story=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("cdmx-stories-v1")));
  const ticket=phase=>".ms[data-story=roma][data-state="+phase+"]";
  const stops=["Frontera","Casa Lamm","Tonalá","Insurgentes","Valladolid"];
  await tap(".bar .pauseb");
  const menu=p.locator(".pause .ms-menu");
  if(await menu.getAttribute("open")===null)await tap(".pause .ms-menu summary");
  const link=menu.locator("button").filter({hasText:/Un atole más|One more cup/i});
  if(touch)await link.tap();else await link.click();
  await tap(ticket("offer")+" .ms-act");
  await tap(ticket("opening")+" .ms-act");
  await p.locator(ticket("play")).waitFor();
  const walk=await controls(ctx,p,touch);
  for(const [step,name] of stops.entries()) {
    assert.equal((await story()).step,step);
    const {from,to}=await p.evaluate(()=>{
      const {g,nav}=window.__town;
      return {from:{x:g.focus.x,z:g.focus.z},to:nav.snapshot.destination??{name:"Frontera",x:1222,z:871}};
    });
    assert.equal(to.name,name);
    const leg={from,to,tries:0},start=Date.now();
    legs.push(leg);
    let prev=-1,last=start,best=Infinity;
    try {
      while(true) {
        const stale=Date.now()-last,escape=stale%3600>2400?(Math.floor(stale/3600)%2?-1:1):0;
        const state=leg.last=await p.evaluate(observe,{from,to,prev,escape});
        assert.equal(state.phase,"play");
        if(state.here)break;
        if(state.d<best-1){best=state.d;last=Date.now();}
        assert(stale<18000 && Date.now()-start<180000,"Stuck walking to "+name);
        if(prev!==state.direction){prev=state.direction;await walk(prev);}
        await p.waitForTimeout(145);
      }
    } finally {await walk(-1);}
    const pour=p.locator(ticket("play")+" .ms-act");
    await pour.waitFor();
    if(!step||step===4)await shot("stop-"+step);
    const box=await pour.boundingBox();
    do {
      await p.waitForFunction(()=>{
        const b=document.querySelector(".ms-pour:not([hidden]) .ms-track b");
        return b && Math.abs(parseFloat(b.style.left)-50)<4 && document.querySelector(".ms-act:not([hidden])");
      });
      if(touch)await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
      else await p.keyboard.press("Enter");
      leg.tries++;
      if((await story()).step!==step)break;
      await p.waitForTimeout(240);
    } while(leg.tries<3);
    assert.notEqual((await story()).step,step,"Failed pour at "+name);
    console.log("Vera",name,leg.tries+" pour(s)");
  }
  await p.locator(ticket("won")).waitFor();
  assert.deepEqual((await story()).done.sort(),["centro","roma"]);
  await shot("invitation");
  const invite=p.locator(".ms[data-state=won] .ms-act").filter({hasText:/Visit Vera|Ir con Vera/i});
  if(touch)await invite.tap();else await invite.click();
}

async function run(browser,url,name,out,seed) {
  const [kind,...flags]=name.split("-"),has=f=>flags.includes(f),touch=kind==="phone";
  const old=has("old")||has("legacy"),roma=has("roma"),locked=has("locked");
  assert(["desk","phone"].includes(kind)&&flags.every(f=>[
    "old","legacy","roma","locked","high","low","night","still","small","land",
  ].includes(f))&&[old,roma,locked].filter(Boolean).length<=1,"Unknown café case "+name);
  const [width,height]=has("land")?[568,320]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height},where=new URL(url);
  where.searchParams.set("qa","1");
  where.searchParams.set("time",has("night")?"noche":"dia");
  if(!where.searchParams.has("q")||has("low")||has("high"))
    where.searchParams.set("q",has("high")?"high":has("low")||touch?"low":"medium");
  if(old||locked)where.searchParams.set("at",approach);
  else where.searchParams.delete("at");
  const ctx=await browser.newContext({viewport,screen:viewport,isMobile:touch,hasTouch:touch,
    deviceScaleFactor:touch?2:1,locale:touch?"es-MX":"en-US",reducedMotion:has("still")?"reduce":"no-preference"});
  const p=await ctx.newPage(),cdp=touch&&await ctx.newCDPSession(p);
  const errors=[],issues=[],measures=[],legs=[],contacts=[];
  const wait=ms=>p.waitForTimeout(ms);
  p.setDefaultTimeout(18000);
  p.on("pageerror",e=>errors.push(e.stack||e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,440));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const tap=sel=>touch?p.locator(sel).tap():p.locator(sel).click();
  const menu=id=>tap(".cf-paper [data-monday="+id+"]");
  const mo=(action="go",value)=>".mo-live [data-mo="+action+"]"+(value?"[data-value="+value+"]":"");
  const receipts=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
    .filter(([k])=>/^cdmx-(turno(-foto)?|fotoroma(-wallet|-luz)?|stories|lazo|lunes|visita|azul|cine|doble|aguas|pie)-v1\b/.test(k))));
  const mug=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("cdmx-taza-v1")));
  const sample=async()=>{
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    return p.evaluate(glaze);
  };
  let baseline,lock;
  async function press(action="go",value) {
    const sel=mo(action,value)+":enabled";
    await p.locator(sel).waitFor();
    if(touch)return tap(sel);
    const key=await p.locator(sel).getAttribute("aria-keyshortcuts");
    assert(key,"No keyboard shortcut on "+sel);
    await p.keyboard.press(key.toLowerCase());
  }
  async function shot(tag) {
    const frame=await p.evaluate(tag=>{
      const {g,info,nav}=window.__town,ui=document.querySelector("#ui"),live=ui.querySelector(".mo-live");
      const paper=ui.querySelector(".cf-paper"),bad=[],targets=[];
      const selectors=".cf-paper button,.mo-live [data-mo],.cf-photo,.cafe-door,[data-task=cafe],.ms[data-story=roma]:not([hidden]) button";
      for(const el of ui.querySelectorAll(selectors)) {
        const r=el.getBoundingClientRect(),sheet=el.closest(".portfolio")?.getBoundingClientRect();
        if(!r.width||!r.height||getComputedStyle(el).visibility==="hidden"||g.paused&&!sheet)continue;
        const id=el.dataset.mo||el.dataset.monday||el.dataset.task||el.className;
        const x=r.left+r.width/2,y=r.top+r.height/2;
        const actionable=!el.disabled && (!sheet || y>Math.max(0,sheet.top) && y<Math.min(innerHeight,sheet.bottom));
        const under=document.elementFromPoint(x,y);
        targets.push({id,rect:[r.x,r.y,r.width,r.height].map(Math.round)});
        if(r.width<43.9||r.height<43.9||r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+2||
          !sheet&&(r.top<-.5||r.bottom>innerHeight+.5)||actionable&&!el.contains(under))
          bad.push({id,text:el.innerText,rect:r.toJSON(),under:under?.className});
      }
      const mesh=g.scene.getObjectByName("Jarrito · Esmalte");
      return {tag,at:performance.now(),stage:live?.dataset.stage,skin:ui.className,cafe:live?.dataset.cafe,
        stock:live&&getComputedStyle(live).getPropertyValue("--mo-stock").trim(),
        stamp:live?.dataset.stamp,marks:live?.dataset.marks,
        text:live?.innerText,note:paper?.innerText,mode:g.mode,lang:g.lang,time:g.time,paused:g.paused,
        mug:mesh?.parent?.name,position:g.focus.toArray(),camera:g.camera.position.toArray(),fov:g.camera.fov,
        stream:g.scene.getObjectByName("Hilo de atole")?.geometry.drawRange.count,
        milk:g.scene.getObjectByName("Atole de canela")?.parent?.position.y,
        destination:nav.snapshot.destination?.id,route:nav.snapshot.route?.distanceM,
        fps:info.fps,calls:info.calls,triangles:info.triangles,heap:performance.memory?.usedJSHeapSize,
        ...g.renderer.info.memory,targets,bad};
    },tag);
    measures.push(frame);
    if(frame.bad.length)issues.push([tag,frame.bad]);
    if(out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:86,scale:"css"});
    return frame;
  }
  async function stage(beat,tag=beat,ms=330) {
    const id=beat==="trip"?beat:"cf-"+beat;
    await p.locator(".mo-live[data-stage="+id+"]").waitFor({timeout:40000});
    if(ms)await wait(ms);
    const frame=await shot(tag);
    assert.equal(frame.stage,id);
    assert.match(frame.skin,/\bfr-on\b/);
    assert.match(frame.skin,/\bmo-on\b/);
    assert.equal(/\bmo-lock\b/.test(frame.skin),beat!=="trip");
    if(beat!=="trip") {
      assert.equal(frame.cafe,"cafe");
      assert.equal(frame.stock,"#feeeca","Café skin missing");
    }
    assert(!frame.paused && frame.calls>0 && frame.triangles>0);
    return frame;
  }
  async function load(reload=false) {
    await lock?.dispose();
    const options={waitUntil:"domcontentloaded",timeout:35000};
    if(reload) {
      // QA disables walk-coordinate saving. Reload at Vera's front step.
      where.searchParams.set("at",approach);
      if(p.url()===where.href)await p.reload(options);
      else await p.goto(where.href,options);
    } else await p.goto(where.href,options);
    await p.waitForFunction(()=>window.__town?.ready&&__town.g.mode==="walk"&&!__town.g.paused,null,{timeout:100000});
    lock=await p.evaluateHandle(()=>window.__town.g.lock);
    await wait(590);
    assert.equal((await shot(reload?"reload":"arrival")).lang,touch?"es":"en");
    if(reload)assert.deepEqual(await receipts(),baseline);
    else {
      baseline=await receipts();
      if(old)assert.deepEqual(Object.keys(baseline),["cdmx-stories-v1"]);
      else assert(baseline["cdmx-fotoroma-v1-vera"]&&baseline["cdmx-turno-foto-v1"]);
      assert.equal(await mug(),null);
    }
  }
  async function book(tag) {
    await tap(".bar .pauseb");await tap(".pause .pt-portfolio");
    const tab=".portfolio [data-page=vera]",task=".portfolio [data-task=cafe]";
    await p.locator(tab).waitFor({timeout:28000});
    if(await p.locator(tab).getAttribute("aria-current")!=="true")await tap(tab);
    await p.locator(tab+"[aria-current=true]").waitFor();
    assert.equal(await p.locator(".portfolio .fr-paper img").getAttribute("src"),
      baseline["cdmx-fotoroma-v1-vera"].split("|")[1],"Vera’s portrait changed on the page");
    if(locked) {
      assert.equal(await p.locator(task).count(),0);
      await shot("locked-book");return;
    }
    await p.locator(task).scrollIntoViewIfNeeded();
    await wait(180);await shot(tag+"book");
    await tap(task);
    await p.locator(".cf-paper [data-monday=gps]").waitFor();
    assert.equal(await p.locator(".cf-paper h2").textContent(),"La de Siempre");
    await wait(200);await shot(tag+"note");
  }
  async function street(tag,saved,near=true) {
    await p.waitForFunction(lock=>{
      const {g,nav}=window.__town;
      return g.mode==="walk"&&!g.paused&&!g.photo&&!g.portraitSpace&&!g.selfPortrait&&g.lock===lock&&
        !g.input.gas&&!g.input.brake&&!g.input.x&&!g.input.y&&nav.snapshot.destination?.id!=="story-foto-cafe"&&
        !document.querySelector(".fr-on,.mo-live,.mo-on,.mo-lock,.cf-paper")&&
        !g.scene.getObjectByName("La de Siempre · Jarrito")&&!g.scene.getObjectByName("La de Siempre · Servir");
    },lock);
    if(near) {
      await p.locator(door).waitFor({timeout:24000});
      const table=await p.evaluate(tableContacts);
      contacts.push({tag,table});
      assert.equal(table.length,4,"Missing or duplicate table contacts on foot");
      if(saved) {
        await p.waitForFunction(hook=>!!window.__town.g.scene.getObjectByName("La de Siempre · "+hook)?.visible,saved.hook);
        // A stale name and an unchanged texture could still mask both pegs
        // sharing the same physical location. Measure the handle at the peg.
        const peg=await p.evaluate(()=>{
          const {g}=window.__town,shop=g.scene.getObjectByName("La de Siempre");
          const cups=shop.children.filter(c=>c.getObjectByName("Jarrito · Esmalte"));
          return cups.map(c=>shop.worldToLocal(c.localToWorld(g.focus.clone().set(.095628,.084453,0))).toArray());
        });
        assert.equal(peg.length,1,"Expected a single hanging cup");
        const xyz=saved.hook==="window"?[-1.49,1.54,.53]:[1.52,1.55,.78];
        assert(peg[0].every((v,i)=>Math.abs(v-xyz[i])<.003),"Mug is off its "+saved.hook+" peg");
        contacts.at(-1).peg=peg[0];
      }
    }
    await wait(230);
    const frame=await shot(tag);
    if(near&&saved)assert.equal(frame.mug,"La de Siempre · "+saved.hook);
    assert.deepEqual(await mug(),saved,"Mug changed outside the hook confirmation");
    assert.deepEqual(await receipts(),baseline,"Other chapter progress changed");
  }
  async function enter(tag) {
    await p.locator(door).waitFor();
    assert.equal(await p.locator(door).getAttribute("aria-keyshortcuts"),"Z");
    if(touch)await tap(door);else await p.keyboard.press("z");
    await stage("hello",tag);
    assert(await p.locator(door).isHidden());
  }
  async function options(action,prefix="") {
    if(touch) {
      await tap(".bar .pauseb");
      await tap(".pause .pf-return");
    } else await p.keyboard.press("b");
    await p.locator(".cf-paper [data-monday=leave]").waitFor();
    assert.equal(await p.locator(".cf-paper [data-monday=gps]").count(),0);
    await wait(190);await shot(prefix+"options-"+action);
    await menu(action);
    await p.locator(".cf-paper").waitFor({state:"hidden"});
  }
  async function draw() {
    await press();await stage("paint","blank");
    const go=p.locator(mo()),live=p.locator(".mo-live");
    assert(await go.isDisabled(),"Blank cup could be submitted");
    const blank=await sample(),art=[];
    for(const id of ["pan","colibri","petalo","blank"]) {
      await press("design");
      const current=await sample();
      assert.equal(await live.getAttribute("data-stamp"),id);
      if(id==="blank")assert(distance(blank,current)<.04,"Stamp cycle did not clear");
      else {
        assert(distance(blank,current)>1 && art.every(other=>distance(other,current)>1),"Duplicate motif "+id);
        art.push(current);await shot(id);
      }
      assert.equal(await go.isEnabled(),id!=="blank");
    }
    await press("up");
    await paint(p,cdp);
    assert(await go.isEnabled(),"Brush missed the mug");
    assert(Number(await live.getAttribute("data-marks"))>0);
    assert(distance(blank,await sample())>.05,"Pointer did not paint the mesh");
    await press("back");
    assert(await go.isDisabled());
    assert.equal(await live.getAttribute("data-marks"),"0");
    assert(distance(blank,await sample())<.04,"Undo left stray marks");
    await press("left");await wait(260);await shot("turn");
    await press("right");await wait(350);
    await press("design");await press("design");
    await paint(p,cdp);
    const painted=await sample();
    assert(distance(art[1],painted)>.05,"No brush marks on the hummingbird");
    await shot("drawing");
    assert.equal(await mug(),null);
    await press();
    return painted;
  }
  async function serve(hook,prior) {
    await stage("pour",hook+"-pour");
    await press();
    await p.locator(".mo-live[data-stage=cf-filling]").waitFor();
    await p.waitForFunction(()=>{
      const {scene}=window.__town.g;
      return scene.getObjectByName("Hilo de atole")?.geometry.drawRange.count>0&&
        scene.getObjectByName("Atole de canela")?.parent?.position.y>.042;
    },null,{timeout:25000});
    const stream=await stage("filling",hook+"-stream",0);
    assert(stream.stream>0&&stream.milk>0);
    const print=p.locator(".mo-live[data-stage=cf-sip] .cf-photo");
    await print.waitFor({timeout:35000});
    const full=await stage("sip",hook+"-sip",120);
    assert(full.milk>stream.milk,"Atole did not rise");
    full.jpeg=await print.evaluate(async a=>{
      const image=new Image();
      image.src=a.href;
      await image.decode();
      const c=document.createElement("canvas").getContext("2d");
      c.drawImage(image,0,0,24,24);
      const rgb=c.getImageData(0,0,24,24).data.filter((_,i)=>i%4!==3);
      return {name:a.download,jpeg:a.href.startsWith("data:image/jpeg;base64,"),
        width:image.naturalWidth,height:image.naturalHeight,range:Math.max(...rgb)-Math.min(...rgb)};
    });
    assert.equal(full.jpeg.name,"Foto-Roma-La-de-Siempre.jpg");
    assert(full.jpeg.jpeg&&full.jpeg.width>0&&full.jpeg.height>0&&Math.max(full.jpeg.width,full.jpeg.height)<=960);
    assert(full.jpeg.range>20,"Atole photo is blank");
    await press();await stage("place",hook+"-place");
    await press("wall",hook);
    const button=p.locator(mo("wall",hook));
    if(await button.getAttribute("aria-pressed")!==null)assert.equal(await button.getAttribute("aria-pressed"),"true");
    assert.deepEqual(await mug(),prior,"Moving the preview committed a hook");
    await press();await stage("done",hook+"-done");
    const saved=await mug();
    assert.equal(saved.hook,hook);assert.equal(saved.rev,(prior?.rev??0)+1);
    assert.equal(saved.stamp,"colibri");
    assert(saved.marks.some(m=>m.ink===1&&m.dots.length>=3),"Missing pointer stroke in saved glaze");
    if(prior)assert.deepEqual(saved.marks,prior.marks,"Rehanging changed the drawing");
    return saved;
  }
  try {
    await p.addInitScript(seedEarlier,{seed,old,roma,locked});
    await load();
    if(locked) {
      await p.waitForFunction(()=>!!window.__town.g.scene.getObjectByName("La de Siempre")?.visible);
      await wait(420);
      assert.equal(await p.locator(door).count(),0);
      await book("");assert.equal(await mug(),null);
    } else {
      if(old) {
        await street("old-door",null);
        await enter("hello");
      } else if(roma) {
        await round(ctx,p,touch,tap,shot,legs);
        const after=await receipts();
        assert.deepEqual(after,{...baseline,"cdmx-stories-v1":after["cdmx-stories-v1"]});
        baseline=after;
        await stage("hello");
      } else {
        await book("");
        await menu("gps");
        await p.waitForFunction(id=>window.__town.nav.snapshot.destination?.id===id,cafeID);
        assert.equal((await stage("trip","gps")).destination,cafeID);
        await press("close");await street("canceled",null,false);
        await book("retry-");
        await menu("gps");
        await p.locator(mo("next")).waitFor();
        await press("next");
        await stage("hello");
      }
      await wait(2000);await shot("vera");
      const painted=await draw();
      const first=await serve("window",null);
      await press("extra");await stage("paint","repaint");
      assert(distance(painted,await sample())<.04,"Repaint did not open the saved drawing");
      await press("design");await press("back");
      assert(distance(painted,await sample())<.04,"Stamp undo erased the previous brushwork");
      await press("back");await press("design");
      const revision=await sample();
      assert(distance(painted,revision)>1);
      await options("close");
      await stage("paint","resume");
      assert(distance(revision,await sample())<.04,"Pause discarded the unfinished design");
      await options("leave");
      await street("window",first);
      const windowArt=await sample();
      await load(true);
      await street("loaded-window",first);
      assert(distance(windowArt,await sample())<.04,"Reload changed the street mug");
      await enter("welcome-back");
      await press("design");await stage("paint","old-art");
      assert(distance(painted,await sample())<.04,"Reload did not recover the original brushwork");
      await press("design");await paint(p,cdp);
      if(touch)await options("leave","discard-");
      else await p.keyboard.press("q");
      await street("discard",first);
      assert(distance(windowArt,await sample())<.04,"Canceled edit changed the hanging mug");
      await enter("regular");
      await press();
      const second=await serve("counter",first);
      await press("close");await street("counter",second);
      assert(distance(windowArt,await sample())<.04,"Moving the cup changed its artwork");
      if(!old) {
        await book("saved-");
        assert.match(await p.locator(".cf-paper p").textContent(),/barra|counter/i);
        await menu("jump");await stage("hello","journal-return");
        await press("close");await street("final",second);
      }
    }
    assert.deepEqual(errors,[],"Café browser errors");
    assert.deepEqual(issues,[],"Café clipped, blocked or undersized targets");
    console.log(name,"PASS La de Siempre",measures.length+" frames");
  } catch(error) {
    await shot("failure").catch(()=>{});
    console.error(name,error.message.slice(0,300),measures.at(-1),errors,issues);
    throw error;
  } finally {
    await lock?.dispose().catch(()=>{});
    await ctx.close();
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({name,seed,measures,contacts,legs,issues,errors}));
  }
}

async function check(browser,url,cases=["desk","phone-small","desk-old"],out,seed=42) {
  if(out)mkdirSync(out,{recursive:true});
  for(const name of cases)await run(browser,url,name,out,seed);
}
module.exports={check};
