// node scripts/test-azul-browser.cjs --url http://127.0.0.1:5199/cdmx-roam/ --channel chrome --out <directory>
// --cases desk-reload,phone runs both stories sequentially. desk starts with
// the bird, phone with the sleeve. Each also plays the other show. Suffixes:
// -air or -hand selects the first trick, -reload tests both interruptions,
// -direct skips the short walk, -still, -small, -land and -night adjust the view.
// Seed only the earlier chapters. All Azul progress, including the photograph,
// comes from the game's own keyboard, mouse and touch controls.
"use strict";
const assert = require("node:assert/strict");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");

const cases = ["desk-reload","phone"], acts = ["parcel","press","last","theatre"];
const shift = "cdmx-turno-v1", album = "cdmx-fotoroma-v1", monday = "cdmx-lunes-v1-", azul = "cdmx-azul-v1-";
const delivery = {runs:1,paid:120,bestTip:35,bestTime:69};
const pages = Object.fromEntries(["vera","lola","tere","studio"].map((id,i)=>[id,{pick:i%2,best:i<3,revision:"print-"+i}]));
const book = {pages,lead:"lola"}, home = {cover:"1",installed:"1",key:"1",wall:"lola",sent:"1",seen:"1"};
const props = ["Azul · Con cariño","Chelo · Cortesía de la casa","Portales de Santo Domingo · Dos tintas",
  "Chelo · La última del rollo","Chelo · Varilla","Chelo · Estudio en cartón","Donceles · Carpa Beba",
  "Beba · Fila uno","Orizaba · Mi primera pared","Foto Roma · La primera noche"];

function previousChapters({shift,delivery,album,book,monday,home}) {
  if (sessionStorage.getItem("azul-seeded")) return;
  sessionStorage.setItem("azul-seeded","1");
  localStorage.setItem(shift,JSON.stringify(delivery));
  localStorage.setItem(album,JSON.stringify(book));
  for (const [k,value] of Object.entries(home)) localStorage.setItem(monday+k,value);
  // A distinctive test print, with an unobstructed turquoise centre, hung
  // above Foto Roma. Check that Beba really borrows it for her window.
  const c=document.createElement("canvas");
  c.width=720; c.height=405;
  const brush=c.getContext("2d");
  brush.fillStyle="#0b9682"; brush.fillRect(0,0,720,405);
  brush.strokeStyle=brush.fillStyle="#fff0ce"; brush.lineWidth=8;
  brush.strokeRect(22,22,676,361); brush.font="bold 48px sans-serif"; brush.fillText("LOLA",64,100);
  localStorage.setItem(album+"-lola",book.pages.lola.revision+"|"+c.toDataURL("image/jpeg",.82));
  c.width=c.height=0;
}

async function run(browser,url,name,out) {
  const [device,...flags]=name.split("-"), has=f=>flags.includes(f), touch=device==="phone";
  assert(["desk","phone"].includes(device) && flags.every(f=>["air","hand","reload","still","night","land","small","direct"].includes(f)),
    "Unknown case "+name);
  const branch=has("hand") || touch&&!has("air") ? "hand" : "air";
  const other=branch==="air"?"hand":"air", eye=branch==="air"?"wink":"open";
  const [width,height]=has("small")?[320,568]:has("land")?[844,390]:touch?[390,844]:[1280,720];
  const viewport={width,height};
  const ctx=await browser.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",
    hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference"});
  const errors=[], measures=[];
  try {
    const p=await ctx.newPage(), cdp=touch&&await ctx.newCDPSession(p);
    p.setDefaultTimeout(9000);
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",e=>{if(e.type()==="error") errors.push(e.text().slice(0,480));});
    p.on("response",r=>{if(r.status()>=400) errors.push([r.status(),r.url()]);});
    await p.addInitScript(previousChapters,{shift,delivery,album,book,monday,home});
    const where=new URL(url);
    where.searchParams.set("qa","1");
    if (!where.searchParams.has("q")) where.searchParams.set("q","medium");
    where.searchParams.set("time",has("night")?"noche":"dia");
    const wait=ms=>p.waitForTimeout(ms);
    const get=k=>p.evaluate(k=>localStorage.getItem(k),k);
    const receipt=k=>get(azul+k);
    const click=s=>touch?p.locator(s).tap():p.locator(s).click();
    const cmd=action=>".mo-live [data-mo="+action+"]";
    const press=(key="e",action="go")=>touch?click(cmd(action)):p.keyboard.press(key);
    const menu=key=>click(".portfolio [data-monday="+key+"]");
    const picture=p.locator(".mo-live .mo-card img"), go=p.locator(cmd("go"));
    const line=p.locator(".mo-caption p"), title=p.locator(".mo-caption strong");
    const shot=async tag=>{
      if (!out) return;
      measures.push(await p.evaluate(tag=>{
        const {g,info}=window.__town;
        return {tag,position:g.focus.toArray(),camera:g.camera.position.toArray(),calls:info.calls,
          triangles:info.triangles,...g.renderer.info.memory};
      },tag));
      await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:86,scale:"css"});
    };
    const stage=async (value,ms=300,tag=value)=>{
      await p.locator(".mo-live[data-stage="+value+"]").waitFor({timeout:26000});
      await wait(ms); await shot(tag);
    };
    const next=async (phase,ms)=>{ await press(); await stage(phase,ms); };
    const finger=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,
      touchPoints:x===undefined?[]:[{x,y,id:1,radiusX:3,radiusY:3,force:.6}]});
    async function drag(dx,dy) {
      const x=width*.47,y=height*.5, scale=Math.min(width,height);
      await finger("touchStart",x,y);
      for (let i=1;i<=6;i++) await finger("touchMove",x+dx*scale*i/6,y-dy*scale*i/6);
      await finger("touchEnd");
    }
    let original, negative;
    async function launch(reload=false) {
      const options={waitUntil:"domcontentloaded",timeout:35000};
      if (reload) await p.reload(options); else await p.goto(where.href,options);
      await p.waitForFunction(()=>window.__town?.ready && window.__town.g.mode==="walk" && !window.__town.g.paused,
        null,{timeout:100000});
      assert.equal(await p.evaluate(()=>window.__town.g.lang),touch?"es":"en");
      original=await p.evaluateHandle(()=>window.__town.g.lock);
    }
    async function street() {
      await press("q","close");
      await p.waitForFunction(({original,props})=>{
        const {g}=window.__town;
        return !g.paused && g.mode==="walk" && g.lock===original && !g.portraitSpace && !g.photo &&
          !document.querySelector(".mo-live,.mo-on,.mo-home,.mo-lock,.fr-on,.az-cue") &&
          !props.some(n=>g.scene.getObjectByName(n));
      },{original,props});
    }
    async function portfolio(paid=false) {
      await click(".bar .pauseb"); await click(".pause .pt-portfolio");
      await p.locator(".portfolio [data-task=azul]").waitFor({timeout:18000});
      assert.equal((await p.locator(".fr-wallet").innerText()).split("$").pop(),paid?"1395":"1175");
    }
    async function index(part,paid=false) {
      await portfolio(paid);
      await click(".portfolio [data-task=azul]"); await p.locator(".mo-tabs").waitFor();
      assert.match(await p.locator(".fr-wallet").innerText(),touch?/cámara azul/:/Blue camera/);
      assert.equal(await p.locator(".mo-tab[aria-current=true]").getAttribute("data-part"),part);
      assert.equal(await p.locator(".mo-tab:disabled").count(),3-acts.indexOf(part));
      if (negative) assert(await p.locator(".mo-index img").getAttribute("src")===negative,"Album changed the last frame");
    }
    async function parcel() {
      assert.equal(await receipt("opened"),null);
      if (touch) {
        await portfolio(); await click(".portfolio [data-task=monday]"); await menu("jump");
        await stage("home",660,"delivery");
        assert.equal(await p.locator(cmd("seat")).count(),0);
        await press("z","blue");
      } else {
        await index("parcel"); await shot("menu"); await menu("jump");
      }
      await stage("parcel",730);
      assert(await p.evaluate(()=>!!window.__town.g.scene.getObjectByName("Azul · Con cariño")));
      if (touch) await drag(.17,0); else await press();
      await stage("knot",550);
      if (touch) await drag(0,.16); else await press();
      await stage("lid",1400); await next("deposit");
      assert.match(await line.innerText(),touch?/mazapán/:/peanut candy/);
      assert.equal(await receipt("opened"),null);
      await next("manager"); assert.equal(await receipt("opened"),"1");
      if (touch) await press();
      else {
        await press("b","extra"); await stage("trip",520,"press-gps");
        await p.waitForFunction(()=>window.__town.nav.snapshot.destination?.id==="story-foto-azul-tinta");
        await press("b","next");
      }
    }
    async function twoInks() {
      await stage("chelo",800); await next("ink",670);
      // Read the active press uniform after the renderer has recalculated
      // the high-altitude near plane. The slide starts left of the blue eye.
      const pressMesh=()=>p.evaluate(()=>{
        const {g}=window.__town, mesh=g.scene.getObjectByName("Portales de Santo Domingo · Dos tintas");
        const z=mesh.getWorldPosition(g.focus.clone()).applyMatrix4(g.camera.matrixWorldInverse).z;
        return {visible:mesh.visible&&z < -g.camera.near && z > -g.camera.far,motion:mesh.material.uniforms.uMotion.value.toArray()};
      });
      const before=await pressMesh();
      assert(before.visible && before.motion[0]<0);
      if (touch) await drag(.36/2.6,0);
      else for (let i=0;i<4;i++) await p.keyboard.press("ArrowRight");
      await p.getByText(touch?/marcas coinciden/:/marks line up/).first().waitFor();
      await next("inked",400);
      assert.match(await line.innerText(),touch?/abrió el ojo/:/woke it up/);
      assert.equal((await pressMesh()).motion[3],1);
      assert.equal(await receipt("eye"),null);
      await press("r","back"); await stage("ink",220,"second-proof");
      await press("a","left");
      if (eye==="open") await press("r","nudge");
      await press(); await stage("inked",390,eye);
      if (eye==="wink") assert.match(await line.innerText(),touch?/echando el ojo/:/checking me out/);
      await next("promise",920);
      assert.equal(await receipt("eye"),eye);
      assert(await p.evaluate(()=>!window.__town.g.scene.getObjectByName("Portales de Santo Domingo · Dos tintas")));
    }
    async function fountain() {
      if (has("direct")) return press("b","extra");
      await next("trip",760);
      await p.locator(".mo-follow").waitFor();
      const x=width*.21,y=height*.64, started=Date.now();
      if (touch) { await finger("touchStart",x,y); await finger("touchMove",x,y-54); }
      else await p.keyboard.down("w");
      try {
        for (const [wx,wz] of [[3552,-1141.5],[3558,-1132.01]]) {
          while (Date.now()-started<30000) {
            const r=await p.evaluate(()=>{
              const {g}=window.__town, d=g.camera.getWorldDirection(g.focus.clone());
              return {x:g.focus.x,z:g.focus.z,h:Math.atan2(d.x,d.z),ready:!!document.querySelector(".mo-live [data-mo=go]")};
            });
            const dx=wx-r.x,dz=wz-r.z;
            if (r.ready || Math.hypot(dx,dz)<1.75) break;
            const a=r.h-Math.atan2(dx,dz), bearing=Math.atan2(Math.sin(a),Math.cos(a));
            if (touch) await finger("touchMove",x+58*Math.sin(bearing),y-58*Math.cos(bearing));
            else if (Math.abs(bearing)>.044) {
              const move=Math.min(width*.37,Math.max(-width*.37,bearing/.00336));
              await p.mouse.move(width/2,height/2); await p.mouse.down();
              await p.mouse.move(width/2+move,height/2,{steps:3}); await p.mouse.up();
            }
            await wait(110);
          }
        }
      } finally {
        if (touch) await finger("touchEnd"); else await p.keyboard.up("w");
      }
      await go.waitFor(); await wait(330); await shot("fountain");
      assert(await p.evaluate(()=>{const {x,z}=window.__town.g.focus;return Math.hypot(x-3558,z+1132.01)<6;}));
      await press();
    }
    async function cards(selector) {
      const [file]=await Promise.all([p.waitForEvent("download",{timeout:22000}),click(selector)]);
      assert.equal(await file.failure(),null);
      assert.equal(file.suggestedFilename(),"Foto-Roma-Tarjetas-Santo-Domingo.jpg");
      if (out) await file.saveAs(join(out,name+"-cards.jpg"));
      await file.delete();
      const dimensions=await p.locator("a[data-monday=save]").evaluate(async link=>{
        const image=new Image(); image.src=link.href; await image.decode();
        return [image.naturalWidth,image.naturalHeight];
      });
      assert.deepEqual(dimensions,[3000,2120]);
    }
    async function checkRoll() {
      assert.equal(await receipt("shot"),branch);
      assert(await receipt("jpeg")===branch+":"+negative,"Original exposure was replaced");
      assert.equal(await receipt("eye"),eye);
    }
    async function lastFrame() {
      await stage("aim",800);
      assert(await go.isDisabled());
      const select=async way=>{
        const button=cmd("way")+"[data-value="+way+"]";
        if (touch) await click(button); else await p.keyboard.press(way==="air"?"z":"b");
        assert.equal(await p.locator(button).getAttribute("aria-pressed"),"true");
      };
      await select(other); await select(branch);
      if (touch) await drag(.8/3.1,0);
      else for (let i=0;i<4;i++) await p.keyboard.press("d");
      await p.locator(cmd("go")+":enabled").waitFor();
      await wait(390); await shot("aligned-"+branch);
      assert.equal(await receipt("shot"),null);
      await next("sleeve");
      const encoded=await receipt("jpeg");
      assert(encoded?.startsWith(branch+":data:image/jpeg;base64,/9j/"));
      negative=encoded.slice(branch.length+1);
      if (out) writeFileSync(join(out,name+"-exposure.jpg"),Buffer.from(negative.split(",")[1],"base64"));
      if (has("reload")) {
        await launch(true); await index("last"); await menu("jump"); await stage("sleeve",370,"develop");
      }
      await checkRoll(); assert.equal(await receipt("sent"),null);
      await next("copy",600);
      assert(await picture.getAttribute("src")===negative,"Chelo's print differs from the saved image");
      assert(await picture.evaluate(async img=>{
        await img.decode();
        const canvas=document.createElement("canvas"); canvas.width=canvas.height=24;
        const c=canvas.getContext("2d"); c.drawImage(img,0,0,24,24);
        const v=c.getImageData(0,0,24,24).data.filter((_,i)=>i%4!==3);
        return Math.max(img.naturalWidth,img.naturalHeight)<=960 && Math.max(...v)-Math.min(...v)>50;
      }));
      await press("b","extra"); await wait(230); await shot("reverse");
      assert(await picture.getAttribute("src")!==negative);
      await press("b","extra"); assert(await picture.getAttribute("src")===negative);
      await next("forty");
      if (!touch) await cards(cmd("card"));
      await next("ring");
      assert.equal(await receipt("sent"),"1");
      assert.equal(await receipt("paid"),null);
      await next("theatre",1120);
    }
    async function perform(way,encore=false) {
      const bird=way==="air";
      await stage("play",730,way+"-intro");
      const range=await p.evaluate(()=>window.__town.g.scene.getObjectByName("Beba · teatrino").geometry.drawRange.start);
      assert.equal(range===0,bird,"Theatre rig drew the wrong branch");
      // Works in both full and reduced quality atlases. The wall and the
      // camera's last exposure occupy different regions on this same map.
      await p.waitForFunction(()=>{
        const c=window.__town.g.scene.getObjectByName("Beba · teatrino").material.uniforms.uPrint.value.image;
        const [r,g,b]=c.getContext("2d").getImageData(564*c.width/1024,893*c.height/1024,1,1).data;
        return r<30 && g>130 && b>110 && g>b;
      });
      for (let beat=0;beat<4;beat++) {
        assert((await title.innerText()).includes((beat+1)+"/4"));
        if (!beat) {
          await press("a","left"); assert(await go.isDisabled());
          await press("d","right");
        } else {
          assert(await go.isDisabled());
          if (encore) await press("r","nudge");
          else if (touch) {
            const dx=[0,.43,.59,.52][beat], dy=bird?[0,.62,-.91,.57][beat]:0;
            await drag(dx/3.3,dy/7);
          } else {
            for (let j=0;j<(beat===1?2:3);j++) await p.keyboard.press("ArrowRight");
            if (bird) for (let j=0;j<(beat===2?3:2);j++) await p.keyboard.press(beat===2?"ArrowDown":"ArrowUp");
          }
        }
        await p.locator(".az-cue.aligned").waitFor();
        assert(await go.isEnabled());
        await wait(470); await shot(way+"-"+(beat+1)); await press();
      }
      await stage("curtain",has("still")?120:1050,way+"-curtain");
    }
    async function show() {
      assert.equal(await p.locator(cmd("way")).count(),0);
      await press(); await perform(branch);
      await stage("agent",510); assert.match(await title.innerText(),/\+\$220/);
      assert.equal(await receipt("paid"),"1");
      assert.equal(await receipt("reserved"),null);
      if (has("reload")) {
        await launch(true); await index("theatre",true); await menu("jump");
        await stage("agent",390,"restored");
        assert.doesNotMatch(await title.innerText(),/\$/);
      }
      await next("cut"); await next("half");
      assert.match(await line.innerText(),touch?/mi mitad/:/my half/);
      assert.equal(await receipt("reserved"),null);
      await next("reserved");
      assert.equal(await receipt("reserved"),"1");
      assert.equal(await receipt("encore"),null);
      await press("r","extra"); await perform(other,true); await stage("reserved",480,"encore");
      assert.equal(await receipt("encore"),"1");
      await checkRoll();
      await next("home",630);
      await p.locator(cmd("seat")).waitFor();
      await press("z","seat"); await stage("seat",610);
      assert.match(await line.innerText(),touch?/consiguió chamba/:/got you work/);
      assert(await p.evaluate(()=>{
        const {g}=window.__town, seat=g.scene.getObjectByName("Beba · La butaca");
        const point=seat.getWorldPosition(g.focus.clone()).project(g.camera);
        return seat.visible && Math.abs(point.x)<1 && Math.abs(point.y)<1 && Math.abs(point.z)<1 &&
          !!g.scene.getObjectByName("Beba · Apartado") && !g.scene.getObjectByName("Donceles · Carpa Beba");
      }),"Reserved seat was missing or outside the camera");
      await press(); await stage("home",320,"desk");
      await street();
    }
    async function rehearse() {
      await index("theatre",true); await shot("finished");
      if (touch) await cards(".portfolio [data-monday=cards]");
      await click(".mo-tab[data-part=last]"); await menu("jump");
      await stage("copy",520,"archive");
      assert(await picture.getAttribute("src")===negative);
      await press("r","back"); await stage("aim",770,"rehearse");
      assert.match(await title.innerText(),touch?/sin rollo/:/No film/);
      assert.equal(await p.locator(cmd("way")+"[aria-pressed=true]").getAttribute("data-value"),other);
      await press("r","nudge"); await p.locator(cmd("go")+":enabled").waitFor();
      await next("copy");
      assert(await picture.getAttribute("src")===negative,"Rehearsal changed the print");
      await checkRoll(); await street(); await portfolio(true);
      assert.deepEqual(JSON.parse(await get(shift)),delivery);
      assert.deepEqual(JSON.parse(await get(album)),book);
      for (const [key,value] of Object.entries(home)) assert.equal(await get(monday+key),value);
    }
    try {
      await launch(); await parcel(); await twoInks(); await fountain();
      await lastFrame(); await show(); await rehearse();
      assert.deepEqual(errors,[]);
      console.log("PASS",name,eye,branch,"→",other,"one exposure, $1175 → $1395");
    } catch (error) {
      console.error(name,errors,await p.locator("body").innerText({timeout:1500}).catch(()=>""));
      await shot("failure").catch(()=>{});
      throw error;
    }
  } finally {
    await ctx.close();
    if (out) writeFileSync(join(out,name+".json"),JSON.stringify({errors,measures}));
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
