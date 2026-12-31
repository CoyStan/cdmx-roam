// node scripts/test-visita-browser.cjs --url http://127.0.0.1:5199/cdmx-roam/ --channel chrome --out <directory>
// Add -drive for full-length real traffic, -phone for Spanish touch emulation,
// -fp, -land, -small, -night, -still, -wave, -cancel, -reload or -assist.
// Only chapters 1-4 are seeded. Every fifth-chapter receipt and photograph
// is created by playing with ordinary keyboard, mouse or touch controls.
"use strict";
const {mkdirSync,writeFileSync,readFileSync,existsSync}=require("node:fs");
const {join}=require("node:path");
const {parseArgs}=require("node:util");
const assert=require("node:assert/strict");
const cases=["tere-drive-reload","lola-phone-wave","vera-cancel"],people=["vera","lola","tere"];
const prefix="cdmx-visita-v1-";
function earlier({photos,lead,seed,avatar}) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if (sessionStorage.getItem("visita-before")) return;
  sessionStorage.setItem("visita-before","yes");
  function receipt(name,items) {
    for (const [key,value] of Object.entries(items)) localStorage.setItem("cdmx-"+name+"-v1-"+key,value);
  }
  localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTip:35,bestTime:69}));
  const pages={};
  for (const [i,id] of ["vera","lola","tere","studio"].entries()) {
    const revision="paid-"+i;
    pages[id]={pick:i%2,best:i<3,revision};
    if (photos[id]) localStorage.setItem("cdmx-fotoroma-v1-"+id,revision+"|"+photos[id]);
  }
  if (avatar) localStorage.setItem("cdmx-who",avatar);
  localStorage.setItem("cdmx-fotoroma-v1",JSON.stringify({pages,lead}));
  receipt("lunes",{cover:"1",installed:"1",key:"1",wall:lead,sent:"1",seen:"1"});
  receipt("azul",{opened:"1",eye:"open",shot:"hand",sent:"1",paid:"1",reserved:"1"});
}
async function run(b,url,name,out,seed,prints) {
  const [id,...flags]=name.split("-"),has=k=>flags.includes(k),touch=has("phone");
  assert(people.includes(id)&&flags.every(v=>["drive","phone","land","night","small","fp","still","wave","cancel","reload","assist","all","guest","manual","second"].includes(v)),"Unknown case "+name);
  const [width,height]=has("land")?[844,390]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height};
  const ctx=await b.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",hasTouch:touch,
    isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference"});
  const p=await ctx.newPage(),cdp=touch&&await ctx.newCDPSession(p),errors=[],measures=[],travel=[];
  p.setDefaultTimeout(9000);
  const where=new URL(url);
  where.searchParams.set("qa","1");
  if(!where.searchParams.has("q")) where.searchParams.set("q","medium");
  where.searchParams.set("time",has("night")?"noche":"dia");
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",e=>{if(e.type()==="error") errors.push(e.text().slice(0,540));});
  p.on("response",r=>{if (r.status()>=400) errors.push([r.status(),r.url()]);});
  const wait=ms=>p.waitForTimeout(ms);
  const click=selector=>touch?p.locator(selector).tap():p.locator(selector).click();
  const mo=(action,value)=>".mo-live [data-mo="+action+"]"+(value!==undefined?"[data-value='"+value+"']":"");
  const menu=item=>click(".portfolio [data-monday="+item+"]");
  const press=(key="e",action="go",value)=>touch?click(mo(action,value)):p.keyboard.press(key);
  const cab=(key,action)=>touch?click(".vm-cab [data-cab="+action+"]"):p.keyboard.press(key);
  const read=key=>p.evaluate(key=>localStorage.getItem(key),prefix+key);
  const photo=async(key,offset=0)=>{
    const jpeg=(await read(key))?.slice(offset);
    assert(jpeg?.startsWith("data:image/jpeg;base64,/9j/")&&jpeg.length<900000,"Missing photo "+key);
    if(out)writeFileSync(join(out,name+"-"+key+".jpg"),Buffer.from(jpeg.split(",")[1],"base64"));
    return jpeg;
  };
  const shot=async tag=>{
    measures.push(await p.evaluate(tag=>{
      const {g,info}=window.__town;
      return {tag,position:g.focus.toArray(),camera:g.camera.position.toArray(),fov:g.camera.fov,language:g.lang,
        calls:info.calls,triangles:info.triangles,...g.renderer.info.memory};
    },tag));
    if(out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:88,scale:"css"});
  };
  const stage=async(key,ms=300,tag=key)=>{
    await p.locator(".mo-live[data-stage="+key+"]").waitFor({timeout:30000});
    await wait(ms); await shot(tag);
  };
  const go=p.locator(mo("go"));
  async function load(reload=false) {
    const opt={waitUntil:"domcontentloaded",timeout:35000};
    if(reload)await p.reload(opt);else await p.goto(where.href,opt);
    await p.waitForFunction(()=>window.__town?.ready,null,{timeout:100000});
    await wait(500);
  }
  async function index(expected) {
    await click(".bar .pauseb");await click(".pause .pt-portfolio");
    await p.locator(".portfolio [data-task=visita]").waitFor({timeout:19000});
    assert.equal((await p.locator(".fr-wallet").innerText()).split("$").pop(),"1395");
    await shot("book-"+expected);
    await click("[data-task=visita]");
    await p.locator(".mo-tabs").waitFor();
    assert.equal(await p.locator(".mo-tab[aria-current=true]").getAttribute("data-part"),expected);
    assert.equal(await p.locator(".mo-tab:disabled").count(),4-["bus","cab","friend","family","fridge"].indexOf(expected));
    await shot("menu-"+expected);await menu("jump");
  }
  async function bus() {
    await stage("arrival",510,"steps");await wait(2600);await shot("arrival");
    await press();await stage("luggage",810);
    for(const [key,value] of [["a","case"],["d","flowers"]]) {
      await press(key,"way",value);await wait(260);await shot(value);
      assert.equal(await read("current"),null);
    }
    await press("s","way","lemons"); await stage("wall",850,"choice");
    assert.equal(await p.locator(mo("design")+"[aria-pressed=true]").getAttribute("data-value"),"lola");
    await click(mo("design",id));await wait(240);await shot("selected");
    await press();
  }
  async function depart(at) {
    await stage("cab",680,"start-"+at);
    await p.waitForFunction(()=>window.__town.g.vehicle==="taxi_rosa"&&window.__town.nav.snapshot.route,null,{timeout:14000});
    assert.equal(await read("current"),at);
    const guide=p.locator(".vm-cab [data-cab=guide]");
    assert.equal(await guide.getAttribute("aria-pressed"),"true");
    await cab("r","guide");await wait(120);assert.equal(await guide.getAttribute("aria-pressed"),"false");
    await cab("r","guide");await wait(120);assert.equal(await guide.getAttribute("aria-pressed"),"true");
    if(has("fp")) { await click(".bar .view");await wait(430);await shot("fp"); }
  }
  async function skip() {
    await cab("b","book");await p.locator("[data-monday=skip]").waitFor();
    await shot("options");await menu("skip");
  }
  let pedal,buttons;
  async function input(key) {
    if (pedal===key) return;
    if (pedal) {
      if (touch) await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      else await p.keyboard.up(pedal);
    }
    pedal=key;
    if(key) {
      if(touch)await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[buttons[key]]});
      else await p.keyboard.down(key);
    }
  }
  async function snap(at) {
    if (touch && pedal) {
      const rect=await p.locator(".vm-cab [data-cab=go]").boundingBox();
      const point={id:3,x:rect.x+rect.width/2,y:rect.y+rect.height/2,radiusX:3,radiusY:3,force:.66};
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[buttons[pedal],point]});
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[point]});
    } else await cab("e","go");
    await wait(430);await shot("glimpse-"+at);
    const image=await photo("window-"+at);
    assert.equal(await p.locator(".vm-glimpse img").getAttribute("src"),image);
  }
  async function drive(at) {
    const route=await p.evaluate(()=>{
      const {g,nav}=window.__town;
      window.cabHits=0; g.on("crash",()=>++window.cabHits);
      return {end:nav.snapshot.destination,length:nav.snapshot.route.distanceM};
    });
    assert.equal(route.end.id,"story-foto-taxi-"+at);
    console.log(name,at,Math.round(route.length)+" m");
    if(touch)buttons=await p.evaluate(()=>Object.fromEntries(["gas","brake"].map((cls,i)=>{
      const b=document.querySelector(".pad."+cls),r=b.getBoundingClientRect();
      const x=r.x+r.width/2,y=r.y+r.height/2;
      if(!b.contains(document.elementFromPoint(x,y)))throw Error("Blocked "+cls);
      return [i?"s":"w",{x,y,id:i+1,force:.5,radiusX:3,radiusY:3}];
    })));
    const start=Date.now();
    let last,next=0,nextShot=7,attempt=0,still=0,free=0,brake=false,captured=false;
    await input("w");
    while(Date.now()-start<485000) {
      await wait(70);
      const r=await p.evaluate(()=>{
        const {g,nav,info}=window.__town;
        return {stage:document.querySelector(".vm-cab")?.dataset.stage,car:g.vehicle,x:g.focus.x,z:g.focus.z,
          speed:g.speed,guide:g.taxiGuide?.speed,hits:window.cabHits,remaining:Math.round(nav.snapshot.remainingM),
          version:nav.snapshot.version,fps:info.fps,heap:Math.round(performance.memory?.usedJSHeapSize/1e6)};
      });
      const t=(Date.now()-start)/1000,dt=Math.min(.25,t-(last?.t??0));
      const d=Math.hypot(r.x-route.end.x,r.z-route.end.z);
      const change=r.stage!==last?.stage || r.version!==last?.version;
      assert(r.stage&&r.car==="taxi_rosa","Lost taxi");
      if(change || r.hits!==last?.hits || t>=next) {
        travel.push({t,...r}); next=t+1;
      }
      if(change)console.log(name,r.stage,Math.round(t)+"s",r.remaining+"m",r.hits+" bumps");
      last={t,...r};
      if(r.stage==="stop" && r.speed<1.16) {
        await input();await wait(420);await shot("stop");
        await cab("e","go");return;
      }
      if(!brake && r.remaining<30 && d<Math.max(11.5,r.speed*r.speed/20+7)) {brake=true;await input("s");}
      else if(brake && r.speed<1.15) {
        await input(); await wait(300);
        if(r.stage!=="stop"){await input("w");brake=false;}
      }
      if(touch && t>4 && t<7 && !captured) {await snap(at);captured="first";}
      if(r.remaining<route.length*.63 && r.remaining>150 && captured!==true && r.speed>3) {
        captured=true;await snap(at);
      }
      still=r.speed<1.4 && t>3 && !brake?still+dt:0;
      // Give queued traffic a full light cycle. A rising speed cap alone
      // doesn't mean we're stranded just as the car in front pulls away.
      free=still>0 && (r.guide??Infinity)>=1.5 ? free+dt : 0;
      if((still>44 || free>4)&&await p.locator(".vm-cab [data-cab=recover]").isVisible()) {
        await input();await shot("stuck-"+attempt);
        assert(++attempt<=5,"Too many recoveries");
        await cab("z","recover");await wait(270);await input("w");still=free=0;
      }
      if(t>=nextShot) {await shot("drive-"+Math.round(t)); nextShot=t+26;}
      assert(r.hits<=70,"Many collisions");
    }
    throw Error("Drive timed out "+JSON.stringify(last));
  }
  async function puzzle(at) {
    const first={vera:"pour",lola:"knot",tere:"print"}[at];
    const activity=async(phase,delay=240)=>{
      await p.locator(".mo-live[data-friend="+phase+"]").waitFor({timeout:29000});
      await wait(delay);await shot(at+"-"+phase);
    };
    await activity(first,900);
    const step=async path=>{
      for(const k of path) {
        const code={w:"up",d:"right",a:"left",r:"nudge",s:"down",e:"go"}[k];
        await press(k,code);await wait(112);
      }
    };
    if(at==="vera") {
      await step(has("assist")?"re":"wwwwe");await activity("whisk");
      await step(has("assist")?"r":"ada");
    } else if (at==="lola") await step(has("assist")?"r":"awd");
    else await step(has("assist")?"rr":"aaaaddddddd");
    await wait(290);await shot(at+"-ready");
    await press();await activity("gift",700);
    await press("d","way","1"); await wait(750);await shot(at+"-second");
    if(!has("wave"))await press("a","way","0");
    await press();await activity("thanks",600);
    assert.equal(await read(at),has("wave")?"11":"10");
    await press();
  }
  async function family(at,retake=false) {
    await stage("family",910,at+"-family");
    await p.locator(mo("go")+":enabled").waitFor();
    if(retake) {
      await press();await stage("family-timer",420,"cancel-shot");await press("r","back");
      await stage("family",270,"retry-shot");
    }
    if(has("wave"))await press("b","way","wave");
    await press();await stage("family-timer",1950,at+"-timer");
    await stage("family-print",390,at+"-print");
    const image=await photo("family-"+at,1);
    assert.equal(await read(at),has("wave")?"11w":"10h");
    assert.equal(await p.locator(".mo-card img").getAttribute("src"),image);
    await press();await stage("fridge",1140,at+"-fridge");
    return image;
  }
  async function album(at,frame) {
    await click(mo("wall",at));await stage("magnet",400,at+"-page");
    assert.equal(await p.locator(".vm-pair img").getAttribute("src"),frame);
    const street=await read("window-"+at);
    if(street)assert.equal(await p.locator(".vm-passenger img").getAttribute("src"),street);
    const saved=p.waitForEvent("download");
    await press();
    const file=await saved;
    assert.equal(file.suggestedFilename(),"Foto-Roma-La-Visita-"+at+".jpg");
    if(out)await file.saveAs(join(out,name+"-"+at+"-album.jpg"));
    await press("r","back");await stage("fridge",290,at+"-closed");
    await press();await stage("inside",950,at+"-open");
  }
  try {
    const photos={};
    for(const at of people) {
      const file=prints&&join(prints,(touch?"touch":"keyboard")+"-"+at+".jpg");
      if(file&&existsSync(file))photos[at]="data:image/jpeg;base64,"+readFileSync(file).toString("base64");
    }
    await p.addInitScript(earlier,{photos,lead:"lola",seed,avatar:has("second")?"estudiante":undefined});
    await load();await index("bus");await bus();await depart(id);
    if(has("cancel")) {
      await cab("b","book");await menu("leave");
      await p.waitForFunction(()=>!window.__town.g.taxiGuide&&!document.querySelector(".mo-live,.vm-cab"));
      await index("cab");await depart(id);
    }
    if(has("drive"))await drive(id);
    else {await snap(id);await skip();}
    await puzzle(id);
    if(has("reload")) {
      await stage("family",380,"before-reload");await load(true);await index("family");
    }
    const frame=await family(id,true);
    await album(id,frame);
    if(has("all"))for(const other of people.filter(i=>i!==id)) {
      await press("r","back");await click(mo("wall",other));await press();await depart(other);
      await skip();await puzzle(other);
      const portrait=await family(other);
      await album(other,portrait);
      assert.equal((await read("family-"+id)).slice(1),frame);
    }
    await press("b","next");
    await p.waitForFunction(()=>window.__town.nav.snapshot.destination?.id==="story-night"&&!window.__town.g.selfPortrait&&
      !window.__town.g.taxiGuide&&!window.__town.g.portraitSpace&&!document.querySelector(".mo-live,.vm-cab,.mo-lock,.fr-on,.vm-page"));
    await wait(400);await shot("luz");
    await index("fridge");await stage("fridge",780,"kept");
    await press("z","room");await stage("home",1200);
    await press("b","extra");await stage("fridge",650,"upstairs");
    await press("q","close");await p.waitForFunction(()=>!document.querySelector(".mo-live"));
    await wait(230);await shot("end");
    assert.deepEqual(errors,[]);
    console.log("PASS",name,travel.length?Math.round(travel.at(-1).t)+" s":"express","$1395");
  } catch(e) {
    await shot("failure").catch(()=>{});
    console.error(name,errors,await p.locator(".mo-live,.vm-cab,.portfolio:visible").allInnerTexts().catch(()=>[]));
    throw e;
  } finally {
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({errors,measures,travel},null,1));
    await ctx.close();
  }
}
async function check(b,url,suite=cases,out,seed=42,prints) {
  if(out)mkdirSync(out,{recursive:true});
  for (const name of suite)await run(b,url,name,out,seed,prints);
}
module.exports={check};
if(require.main===module) {
  const {values}=parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},seed:{type:"string"},prints:{type:"string"},cases:{type:"string"}}});
  (async()=>{
    const {chromium}=require("playwright-core");
    const browser=await chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try {await check(browser,values.url,values.cases?.split(","),values.out,Number(values.seed??42),values.prints);}
    finally {await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
