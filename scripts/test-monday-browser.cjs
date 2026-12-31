// node scripts/test-monday-browser.cjs --url http://127.0.0.1:5199/cdmx-roam/ --channel chrome --out <dir>
// --cases desk,phone runs both full stories, sequentially. Suffixes:
// -reload after the cover, -letters reloads before/after Mom's reply,
// -later goes downstairs after reading, -still for reduced motion, -night or -dusk,
// -small or -land for viewport sizes, -bare to omit prior JPEGs.
// -bike summons an owned jade scooter and takes the GPS travel shortcut from it.
// -table stops at print, -show, -keys and -home start at later milestones.
// Example: --cases desk-reload,phone-small-home-bare,phone-land-table,phone-show-bike
// QA mode starts free roam. Travel goes through the book's regular buttons.
// The garden path uses the real walking controller and no game-state writes.
"use strict";
const assert = require("node:assert/strict");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");

const cases = ["desk","phone"], acts = ["table","show","keys","home"];
const album = "cdmx-fotoroma-v1", first = "cdmx-turno-v1", monday = "cdmx-lunes-v1-";
const jade = "cdmx-fotoroma-wallet-v1-jade";
const jobs = ["vera","lola","tere","studio"];
const shift = {runs:1,paid:120,bestTip:35,bestTime:69};
const book = {pages:Object.fromEntries(jobs.map((id,i)=>[id,{pick:i%2,best:i<3,revision:"shot-"+i}])), lead:"lola"};
const waypoints = [[444,8575],[479,8584],[521,8645],[531.95,8656.48]];

// Small, visibly different test prints. No asset directory or prior run needed.
function fixture({first,shift,album,book,monday,index,bare,phone,owned}) {
  let seed=42;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if (sessionStorage.getItem("monday-seeded")) return;
  sessionStorage.setItem("monday-seeded","1");
  localStorage.setItem(first,JSON.stringify(shift));
  localStorage.setItem(album,JSON.stringify(book));
  if (owned) localStorage.setItem(owned,"1");
  if (!bare) {
    const canvas = document.createElement("canvas");
    canvas.width = phone ? 333 : 720;
    canvas.height = phone ? 720 : 405;
    const c = canvas.getContext("2d");
    Object.entries(book.pages).forEach(([id,page],i)=>{
      const w=canvas.width, h=canvas.height;
      c.fillStyle=["#cb6630","#0b9682","#be3175","#2c457a"][i];
      c.fillRect(0,0,w,h); c.strokeStyle=c.fillStyle="#fff2ce"; c.lineWidth=8;
      c.strokeRect(20,20,w-40,h-40);
      c.textAlign="center"; c.font="bold 42px sans-serif";
      c.fillText(id.toUpperCase(),w/2,h*.25);
      c.fillText("0"+(i+1),w/2,h*.82);
      localStorage.setItem(album+"-"+id,page.revision+"|"+canvas.toDataURL("image/jpeg",.82));
    });
    canvas.width=canvas.height=0;
  }
  ["cover","installed","key"].slice(0,index).forEach(k=>localStorage.setItem(monday+k,"1"));
}

async function run(browser,url,name,out) {
  const [device,...flags] = name.split("-"), has = flag=>flags.includes(flag);
  assert(["desk","phone"].includes(device) && flags.every(f=>[...acts,"night","dusk","bare","still","reload","letters","later","land","small","bike"].includes(f)),
    "Unknown case "+name);
  const touch = device==="phone", part = acts.find(has) ?? "table", start = acts.indexOf(part);
  const size = has("land")?[844,390]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const [width,height] = size, viewport = {width,height};
  const ctx = await browser.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",
    hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference"});
  const errors = [], log = [];
  try {
    const p = await ctx.newPage(), cdp = touch && await ctx.newCDPSession(p);
    p.setDefaultTimeout(9000);
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",e=>{if (e.type()==="error") errors.push(e.text().slice(0,440));});
    p.on("response",r=>{if (r.status()>=400) errors.push([r.status(),r.url()]);});
    await p.addInitScript(fixture,{first,shift,album,book,monday,index:start,bare:has("bare"),phone:touch,owned:has("bike") && jade});
    const where = new URL(url);
    where.searchParams.set("qa","1");
    if (!where.searchParams.has("q")) where.searchParams.set("q","medium");
    where.searchParams.set("time",has("night")?"noche":has("dusk")?"atardecer":"dia");
    const wait = ms=>p.waitForTimeout(ms);
    const click = s=>touch?p.locator(s).tap():p.locator(s).click();
    const command = k=>".mo-live [data-mo="+k+"]";
    const press = (k="e",cmd="go")=>touch?click(command(cmd)):p.keyboard.press(k);
    const menu = cmd=>click(".portfolio [data-monday="+cmd+"]");
    const storage = key=>p.evaluate(k=>localStorage.getItem(k),key);
    const receipt = part=>storage(monday+part);
    const finger = (type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,
      touchPoints:x===undefined?[]:[{x,y,id:1,radiusX:3,radiusY:3,force:.62}]});
    const position = ()=>p.evaluate(()=>{
      const {g}=window.__town, d=g.camera.getWorldDirection(g.focus.clone());
      return {x:g.focus.x,z:g.focus.z,cam:g.camera.position.toArray(),h:Math.atan2(d.x,d.z),
        stage:document.querySelector(".mo-live")?.dataset.stage,ready:!!document.querySelector(".mo-live [data-mo=go]")};
    });
    const shot = async tag=>{
      if (!out) return;
      log.push({tag,...await position(),...await p.evaluate(()=>{
        const {info}=window.__town;
        return {calls:info.calls,triangles:info.triangles};
      })});
      await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:87,scale:"css"});
    };
    const stage = async (value,ms=260,tag=value)=>{
      await p.locator(".mo-live[data-stage="+value+"]").waitFor({timeout:26000});
      await wait(ms); await shot(tag);
    };
    let freeRoamLock;
    async function enter(reload=false) {
      const options = {waitUntil:"domcontentloaded",timeout:35000};
      if (reload) await p.reload(options); else await p.goto(where.href,options);
      await p.waitForFunction(()=>window.__town?.ready,null,{timeout:100000});
      await p.waitForFunction(()=>window.__town.g.mode==="walk" && !window.__town.g.paused);
      assert.equal(await p.evaluate(()=>window.__town.g.lang),touch?"es":"en");
      // Other stories install their input guards at boot. Leaving this
      // assignment must restore that function, including after a reload.
      freeRoamLock=await p.evaluateHandle(()=>window.__town.g.lock);
    }
    async function portfolio(index) {
      await click(".bar .pauseb"); await click(".pause .pt-portfolio");
      const action = ".portfolio [data-task=monday]";
      await p.locator(action).waitFor({timeout:18000});
      const balance = (index?1175:995) - (has("bike")?950:0);
      assert.equal((await p.locator(".fr-wallet").innerText()).split("$").pop(),String(balance));
      assert.match(await p.locator(action).innerText(),touch?/Lunes/:/Monday/);
    }
    async function open(index,tag="menu") {
      await portfolio(index);
      await click(".portfolio [data-task=monday]"); await p.locator(".mo-tabs").waitFor();
      assert.equal(await p.locator(".mo-tab[aria-current=true]").getAttribute("data-part"),acts[index]);
      assert.equal(await p.locator(".mo-tab:disabled").count(),3-index);
      await shot(tag);
    }
    async function arriveByBike() {
      await portfolio(start);
      await click(".portfolio [data-task=summon]");
      await p.waitForFunction(()=>{
        const {g}=window.__town;
        return !g.paused && g.mode==="drive" && g.vehicle==="moto" && g.personalMoto?.() &&
          g.deliveryBike?.()?.state==="player" && document.querySelector("#ui.moto-pads[data-mode=drive]") !== null;
      });
      const slot=await p.evaluate(()=>window.__town.g.deliveryBike().slot);
      await wait(820); await shot("jade");
      await open(start);
      await menu("gps"); await stage("trip",500,"bike-gps");
      assert.equal(await p.locator(command("next")).getAttribute("aria-keyshortcuts"),"B");
      assert(await p.locator(command("extra")).isVisible(),"Expected Get off while riding");
      const destination=part==="show"?"story-foto-lunes-coyotes":"story-foto-lunes-roma";
      await p.waitForFunction(id=>window.__town.nav.snapshot.destination?.id===id,destination);
      assert(await p.evaluate(()=>window.__town.g.mode==="drive" && window.__town.g.vehicle==="moto"));
      await press("b","next");
      const expected={table:"table",show:"meet",keys:"key",home:"home"}[part];
      await stage(expected,220,"bike-arrival");
      const state=await p.evaluate(()=>{
        const {g,nav}=window.__town, bike=g.deliveryBike?.();
        return {
          mode:g.mode,vehicle:g.vehicle,leaving:g.action?.kind==="exit",owned:g.personalMoto?.(),
          riding:!!document.querySelector("#ui.moto-pads,#ui[data-mode=drive]"),route:nav.snapshot.destination,
          bike:bike?.state,slot:bike?.slot,x:g.focus.x,z:g.focus.z
        };
      });
      const {x,z,...arrival}=state;
      assert.deepEqual(arrival,{mode:"walk",vehicle:null,leaving:false,owned:true,riding:false,
        route:null,bike:"parked",slot},"Travel left a stale drive or active route");
      const [tx,tz]=part==="show"?[429.8,8566.8]:[889.52,1219.4];
      assert(Math.hypot(x-tx,z-tz)<5,"Expected the player at the walking mark");
    }
    async function street() {
      await p.waitForFunction(original=>{
        const {g}=window.__town;
        return !g.paused && g.lock===original && !g.portraitSpace && !g.photo && g.mode==="walk" &&
          !document.querySelector(".mo-live,.mo-on,.mo-home,.mo-lock,.fr-on") &&
          !["Inés · La firma","Orizaba · Mi primera pared","Foto Roma · La primera noche","Inés · Azulejos de Coyoacán"]
            .some(n=>g.scene.getObjectByName(n));
      },freeRoamLock);
    }
    async function shoot(replay=false) {
      const which = value=>".mo-live [data-mo=design][data-value='"+value+"']";
      await stage("table",replay?550:2750,replay?"retake":"table");
      assert(await p.locator(command("go")).isDisabled());
      assert.equal(await p.locator(".mo-gauge").getAttribute("aria-valuenow"),"0");
      assert.match(await p.locator(".mo-gauge").innerText(),touch?/reflejo/:/Glare/);
      await click(which(2));
      assert.equal(await p.locator(which(2)).getAttribute("aria-pressed"),"true");
      await wait(320); await shot(replay?"replacement":"bandstand");
      if (!replay) await click(which(1));
      if (touch) {
        const x=width*.5,y=height*.5;
        await finger("touchStart",x,y);
        for (let i=1;i<=6;++i) await finger("touchMove",x-.046*i*Math.min(width,height),y);
        await finger("touchEnd");
      } else for (let i=0;i<3;++i) await p.keyboard.press("d");
      await p.locator(".mo-gauge.mo-clear").waitFor();
      assert(Number(await p.locator(".mo-gauge").getAttribute("aria-valuenow"))>=80);
      assert(await p.locator(command("go")).isEnabled());
      // After the altitude-dependent near plane has had a chance to update,
      // check the actual mesh in view space. Even a clipped tile can yield
      // a perfectly valid square JPEG of the sky.
      const clipping = await p.evaluate(async()=>{
        for (let i=0;i<4;i++) await new Promise(resolve=>requestAnimationFrame(resolve));
        const {g}=window.__town, table=g.scene.getObjectByName("Inés · La firma");
        const z=table.getWorldPosition(g.focus.clone()).applyMatrix4(g.camera.matrixWorldInverse).z;
        return {z,near:g.camera.near,far:g.camera.far,visible:table.visible};
      });
      assert(clipping.visible && clipping.z < -clipping.near && clipping.z > -clipping.far,
        "Tile is outside the camera depth range "+JSON.stringify(clipping));
      if (!replay) {
        await shot("clear"); await press(); await stage("proof",250,"discard");
        await press("q","back"); await p.locator(".mo-gauge.mo-clear").waitFor();
        assert.equal(await receipt("cover"),null);
        assert.equal(await receipt("jpeg"),null);
      }
      await press(); await stage("proof",320,replay?"reproof":"proof");
      const proof = p.locator(".mo-card img");
      const jpeg = await proof.getAttribute("src");
      assert(jpeg.startsWith("data:image/jpeg;base64,/9j/") && jpeg.length<500000);
      assert(await proof.evaluate(async img=>{
        await img.decode();
        const c=document.createElement("canvas"); c.width=c.height=24;
        const brush=c.getContext("2d");
        brush.drawImage(img,0,0,24,24);
        const values=brush.getImageData(0,0,24,24).data.filter((_,i)=>i%4!==3);
        return img.naturalWidth===img.naturalHeight && img.naturalWidth<=640 && img.naturalWidth>96 &&
          Math.max(...values)-Math.min(...values)>50;
      }),"Expected a rendered square catalog cover");
      await press(); await stage("cover",320,replay?"updated":"cover");
      const design=replay?"2":"1";
      assert.equal(await receipt("cover"),design);
      assert(await receipt("jpeg")===design+jpeg,"Saved cover did not match its proof");
      assert.equal((await p.locator(".mo-caption strong").innerText()).includes("+$180"),!replay);
      if (out) writeFileSync(join(out,name+(replay?"-updated":"-cover")+"-photo.jpg"),Buffer.from(jpeg.split(",")[1],"base64"));
      const [file] = await Promise.all([p.waitForEvent("download"),click(command("print"))]);
      const link=p.locator('.mo-buttons a[data-monday=save]');
      const size=await link.evaluate(async node=>{
        const img=new Image(); img.src=node.href; await img.decode();
        return [img.naturalWidth,img.naturalHeight];
      });
      assert.deepEqual(size,[1200,1500]);
      if (out) await file.saveAs(join(out,name+(replay?"-new":"")+"-catalog.jpg"));
      await file.delete();
    }
    async function walk() {
      const x=width*.21,y=height*.68, start=Date.now();
      let tick=0,next=0,done=false;
      const first=await position();
      assert(Math.hypot(first.x-429.8,first.z-8566.8)<5);
      assert(!first.ready);
      if (touch) { await finger("touchStart",x,y); await finger("touchMove",x,y-54); }
      else { await p.keyboard.down("w"); await p.keyboard.down("Shift"); }
      try {
        for (const [wx,wz] of waypoints) {
          let last=Infinity;
          while (!done && Date.now()-start<106000) {
            const r=await position(),dx=wx-r.x,dz=wz-r.z,d=Math.hypot(dx,dz);
            assert.equal(r.stage,"walk");
            if (r.ready) {done=true;break;}
            if (d<2.4 || d<5 && d>last+.02) break;
            const delta=r.h-Math.atan2(dx,dz),angle=Math.atan2(Math.sin(delta),Math.cos(delta));
            if (touch) await finger("touchMove",x+64*Math.sin(angle),y-64*Math.cos(angle));
            else if (Math.abs(angle)>.046) {
              const limit=width*.36, move=Math.max(-limit,Math.min(limit,angle/.00336));
              await p.mouse.move(width/2,height/2); await p.mouse.down();
              await p.mouse.move(width/2+move,height/2,{steps:3}); await p.mouse.up();
            }
            if (Date.now()>next) { await shot("garden-"+tick++); next=Date.now()+7600; }
            await wait(115); last=d;
          }
        }
      } finally {
        if (touch) await finger("touchEnd");
        else { await p.keyboard.up("w"); await p.keyboard.up("Shift"); }
      }
      await p.locator(command("go")).waitFor(); await wait(540); await shot("arrive");
      const end=await position();
      assert(Math.hypot(end.x-531.95,end.z-8656.48)<7.5);
      console.log(name,"Garden walk",((Date.now()-start)/1000).toFixed(1)+"s");
    }
    async function exhibit() {
      await stage("meet",810);
      assert.match(await p.locator(".mo-caption p").innerText(),touch?/portada/:/cover stars/);
      await press(); await stage("walk",820); await walk();
      await press(); await stage("pin",610);
      if (touch) await click("[data-peg='0']"); else await p.keyboard.press("a");
      await p.locator("[data-peg='0']").waitFor({state:"hidden"});
      assert.match(await p.locator(".mo-feedback").innerText(),touch?/otro lado/:/other side/);
      assert.equal(await receipt("installed"),null);
      await shot("wrong");
      if (touch) await click("[data-peg='1']"); else await p.keyboard.press("d");
      await stage("invite",870);
      assert.equal(await receipt("installed"),"1");
      assert.equal(await receipt("key"),null);
      await press("e","next");
    }
    const chosen = has("bare")?"cover":"lola";
    async function resumeLetter(at) {
      if (!has("letters")) return;
      await enter(true); await open(3,"menu-"+at); await menu("jump");
      await stage(at,330,"resume-"+at);
      assert.equal(await receipt("wall"),chosen);
    }
    async function verifyWall() {
      assert.equal(await p.locator(".mo-choices [aria-pressed=true]").getAttribute("data-value"),chosen);
      if (has("bare")) return;
      // The turquoise test print must also reach the real in-world board.
      await p.waitForFunction(()=>{
        const gallery=window.__town.g.scene.getObjectByName("Orizaba · Mi primera pared");
        const canvas=gallery?.children[0].material.map.image;
        if (!canvas) return false;
        const [r,g,b]=canvas.getContext("2d").getImageData(canvas.width*.5,canvas.height*.47,1,1).data;
        return r<32 && g>130 && b>110 && g>b;
      });
    }
    async function home() {
      await stage("home",1100);
      const before=await position();
      if (touch) {
        await finger("touchStart",width*.2,height*.62);
        await finger("touchMove",width*.2,height*.62-55);
      } else await p.keyboard.down("w");
      await wait(1560);
      if (touch) await finger("touchEnd"); else await p.keyboard.up("w");
      await wait(340); await shot("inside");
      const after=await position();
      assert(Math.hypot(after.cam[0]-before.cam[0],after.cam[2]-before.cam[2])>1);
      assert(Math.hypot(after.x-before.x,after.z-before.z)<.1,"The street player moved upstairs");
      await press(); await stage("wall",540);
      assert.equal(await p.locator(".mo-choices [data-mo=wall]").count(),has("bare")?1:5);
      if (!has("bare")) await click(".mo-live [data-mo=wall][data-value=lola]");
      await verifyWall(); await shot("selected");
      assert.equal(await receipt("wall"),null);
      await press(); await stage("address",390);
      assert.equal(await receipt("wall"),chosen);
      await resumeLetter("address");
      assert.equal(await receipt("sent"),null);
      await press(); await stage("mom",740);
      await resumeLetter("mom");
      assert.equal(await receipt("sent"),"1");
      assert.equal(await receipt("seen"),null);
      assert.match(await p.locator(".mo-caption p").innerText(),touch?/foto en el rollo/:/one shot left/);
      if (has("later")) {
        await press("q","close"); await street(); await open(3,"later"); await menu("jump");
        await stage("home",650,"visit"); await press("r","room");
      } else await press();
      assert.equal(await receipt("seen"),"1");
      await p.getByText(touch?/tazas de la fonda/:/clink of cups/).first().waitFor();
      await stage("home",360,"terrace"); await press("r","room");
      const nextDay = has("later");
      const deskText = nextDay ? (touch?/primer paquete/:/first parcel/) : (touch?/boleto del camión/:/bus ticket/);
      await p.getByText(deskText).first().waitFor();
      await shot("desk"); await press("q","close"); await street();
      await wait(610); await shot("street");
      if (has("letters")) await enter(true);
      await open(3,"residence"); await menu("jump");
      await stage("home",450,"return");
      assert.match(await p.locator(command("go")).innerText(),touch?/Cambiar foto/:/Change print/);
      await press(); await stage("wall",350,"kept"); await verifyWall();
      if (!has("bare")) await click(".mo-live [data-mo=wall][data-value=vera]");
      await press("q","back"); await stage("home",240,"cancel-preview");
      assert.equal(await receipt("wall"),chosen);
      await press("q","close"); await street();
    }
    try {
      await enter();
      if (has("bike")) await arriveByBike();
      else {
        await open(start);
        if (!start) {
          await menu("gps"); await stage("trip");
          await press("q","close"); await street();
          assert.equal(await receipt("cover"),null);
          await open(0,"resume");
        }
        await menu("jump");
      }
      if (!start) {
        await shoot();
        if (has("table")) { await press("q","close"); await street(); }
        else if (has("reload")) { await enter(true); await open(1,"reload"); await menu("jump"); }
        else await press("e","next");
      }
      if (!has("table")) {
        if (start<=1) await exhibit();
        if (start<=2) {
          await stage("key",1500); await press(); await stage("lease");
          assert.equal(await receipt("key"),"1"); await press();
        }
        await home();
        if (!start) {
          await open(3,"replay");
          await click(".mo-tab[data-part=table]"); await menu("jump"); await shoot(true);
          await press("q","close"); await street();
        }
        assert.equal(await receipt("wall"),chosen);
        await open(3,"final");
      }
      assert.deepEqual(JSON.parse(await storage(first)),shift);
      assert.deepEqual(JSON.parse(await storage(album)),book);
      if (has("bike")) assert.equal(await storage(jade),"1");
      assert.deepEqual(errors,[]);
      console.log("PASS",name);
    } catch (error) {
      console.error(name,errors,await p.locator("body").innerText({timeout:1500}).catch(()=>""));
      await shot("failure").catch(()=>{});
      throw error;
    }
  } finally {
    await ctx.close();
    if (out) writeFileSync(join(out,name+".json"),JSON.stringify({log,errors}));
  }
}

async function check(browser,url,suite=cases,out) {
  if (out) mkdirSync(out,{recursive:true});
  for (const name of suite) await run(browser,url,name,out);
}
module.exports={check};
if (require.main===module) {
  const {values}=parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},cases:{type:"string"}}});
  (async()=>{
    const {chromium}=require("playwright-core");
    const browser=await chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try { await check(browser,values.url,values.cases?.split(","),values.out); }
    finally { await browser.close(); }
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
