// node scripts/test-night-drive.cjs --url http://127.0.0.1:5199/cdmx-roam/ --channel chrome --out <directory>
// --cases tacuba-fp,belisario-phone-still. One real-time race per fresh context.
// -fp starts inside the Vocho and changes to chase on a later straight.
// -still requests reduced motion. -phone drives with two touch contacts and
// taps View with a third. Add -land and/or -small for compact phone layouts.
// No changes to the page after the initial save. Play through the pause menu,
// accept Luz's invitation, drive and read the game's actual result and record.
"use strict";
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {parseArgs}=require("node:util");
const assert=require("node:assert/strict");
const {race,createPilot}=require("./night-pilot.cjs");
const cases=["tacuba","belisario-phone"];

function earlier(seed) {
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  if (sessionStorage.getItem("before-night")) return;
  sessionStorage.setItem("before-night","yes");
  function receipt(name,items) {
    for (const [key,value] of Object.entries(items)) localStorage.setItem("cdmx-"+name+"-v1-"+key,value);
  }
  const lead="vera",pages={};
  for (const [i,id] of ["vera","lola","tere","studio"].entries())
    pages[id]={pick:i%2,best:i<3,revision:"paid-"+i};
  localStorage.setItem("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTip:35,bestTime:69}));
  localStorage.setItem("cdmx-fotoroma-v1",JSON.stringify({pages,lead}));
  receipt("lunes",{cover:"1",installed:"1",key:"1",wall:lead,sent:"1",seen:"1"});
  receipt("azul",{opened:"1",eye:"open",shot:"hand",sent:"1",paid:"1",reserved:"1"});
  receipt("visita",{current:lead,vera:"10h"});
}

// Keep the steering thumb down and move it around its original canvas
// contact. Brake/gas use a second finger. No artificial gamepad events.
async function controls(ctx,p,touch) {
  let steer=0,pedal=0;
  if (!touch) {
    const turn=n=>n>0?"d":"a",gas=n=>n>0?"w":"s";
    return async(next=0,drive=0)=>{
      if (steer!==next && steer) await p.keyboard.up(turn(steer));
      if (pedal!==drive && pedal) await p.keyboard.up(gas(pedal));
      if (steer!==next && next) await p.keyboard.down(turn(next));
      if (pedal!==drive && drive) await p.keyboard.down(gas(drive));
      steer=next; pedal=drive;
    };
  }
  const cdp=await ctx.newCDPSession(p);
  const {stick,gas,brake,view}=await p.evaluate(()=>{
    function point(cls) {
      const b=document.querySelector(".pad."+cls),r=b.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      if (!r.width || !b.contains(document.elementFromPoint(x,y))) throw Error("Blocked pedal "+cls);
      return {x,y,id:2};
    }
    const b=document.querySelector(".bar > .view"),r=b.getBoundingClientRect();
    const view={x:r.left+r.width/2,y:r.top+r.height/2,id:3};
    if (r.width<44||r.height<44||r.right>innerWidth||r.bottom>innerHeight||
        !b.contains(document.elementFromPoint(view.x,view.y))) throw Error("Unreachable View button");
    for (const other of document.querySelectorAll(".bar > .pauseb,.ms > .ms-act,.hud > .objective,.tools button")) {
      const o=other.getBoundingClientRect();
      if (o.width&&o.height&&o.left<r.right&&r.left<o.right&&o.top<r.bottom&&r.top<o.bottom)
        throw Error("View overlaps "+other.className);
    }
    for (const y of [innerHeight-83,innerHeight-156,innerHeight*.65]) {
      const x=77;
      if (document.elementFromPoint(x,y)===window.__town.g.renderer.domElement)
        return {stick:{x,y,id:1},gas:point("gas"),brake:point("brake"),view};
    }
    throw Error("No steering area on the canvas");
  });
  const send=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
  let thumb=stick,held=false,miss=0;
  const fingers=n=>n?[thumb,n>0?gas:brake]:[thumb];
  const input=async(next,drive,feedback)=>{
    const mismatch=held&&feedback&&(Math.round(feedback.steering)!==steer||feedback.pedal!==pedal);
    miss=mismatch?miss+1:0;
    if (next===undefined||miss>=3) {
      if (held) await send("touchEnd",[]);
      held=false;thumb=stick;steer=pedal=miss=0;
      if (next===undefined) return;
    }
    if (!held) {await send("touchStart",[thumb]);held=true;}
    if (next!==steer) {
      thumb={...stick,x:stick.x+54*next};
      await send("touchMove",fingers(pedal));
      steer=next;
    }
    if (pedal!==drive) {
      // Release only the changed contact. The joystick must stay down.
      if (pedal) await send("touchEnd",[pedal>0?gas:brake]);
      if (drive) await send("touchStart",fingers(drive));
      pedal=drive;
    }
  };
  input.view=async()=>{
    const contacts=held?fingers(pedal):[];
    await send("touchStart",[...contacts,view]);
    await send("touchEnd",[view]);
    const after=await p.evaluate(()=>{
      const {g}=window.__town;
      return {pressed:document.querySelector(".bar > .view")?.getAttribute("aria-pressed"),
        first:g.firstPerson,thumb:!!document.querySelector(".stick.on"),gas:g.input.gas,brake:g.input.brake};
    });
    assert.equal(after.pressed,String(after.first));
    assert.equal(after.thumb,held,"Camera press lost the steering contact");
    assert.equal(after.gas,Number(pedal===1),"Camera press changed gas");
    assert.equal(after.brake,Number(pedal===-1),"Camera press changed brake");
    return after;
  };
  return input;
}

// Read the QA view at most once per rendered frame. Never call host actions,
// the navigator or vehicle methods. Nearby car discs share an owner.
function frame() {
  return new Promise(resolve=>requestAnimationFrame(now=>{
    const {g,nav,info,fleet}=window.__town,{x,z}=g.focus;
    const ticket=document.querySelector(".ms");
    const layer=document.querySelector(".ms-pins"),luz=layer?.querySelector("b");
    const markers=g.scene.children.find(o=>o.name==="CDMX · Misiones");
    const [,ring,arch]=markers?.children??[];
    const cab=g.scene.children.find(o=>o.name==="Vocho · interior");
    const viewfinder=g.scene.children.find(o=>o.name==="Foto de llegada · Encuadre"&&o.visible);
    const eye=g.camera.position;
    const to=nav.snapshot.destination,other=[];
    let prev;
    for (const {owner:c} of g.collider.dynamic) {
      if (!c?.kind || prev===c || c.state==="player" || c.ghost) continue;
      prev=c;
      if (Math.abs(x-c.x)>55 || Math.abs(z-c.z)>55) continue;
      other.push({x:c.x,z:c.z,heading:c.heading,speed:c.speed,width:c.kind.width,length:c.kind.length,luz:c.tag==="luz"});
    }
    // Keep actual rival movement separate from the rounded gap on the
    // ticket. Record nearby obstacles during a stop for repro after a long run.
    let competitor;
    if (fleet?.pilot) for (const c of fleet.cars) if (c.tag==="luz") {
      competitor={x:c.x,z:c.z,heading:c.heading,v:c.speed};
      if (c.speed<.5) {
        const near=competitor.near=[];
        for (const b of fleet.cars) if (c!==b && Math.abs(c.x-b.x)<8 && Math.abs(c.z-b.z)<8)
          near.push([b.kind.id,b.state,b.x,b.z,b.heading,b.speed]);
      }
      break;
    }
    const turn=nav.snapshot.nextTurn;
    resolve({now,x,z,heading:g.heading,speed:g.speed,steering:g.input.x,pedal:g.input.y,other,competitor,turn,
      frameCenter:viewfinder ? [viewfinder.position.x,viewfinder.position.z] : undefined,
      frameDistance:viewfinder ? Math.hypot(x-viewfinder.position.x,z-viewfinder.position.z) : undefined,
      firstPerson:g.firstPerson,cabin:!!cab?.visible,wheel:cab?.visible?cab.children[1]?.rotation.z:0,
      offset:Math.hypot(eye.x-x,eye.z-z),height:eye.y-g.focus.y,fov:g.camera.fov,
      state:ticket?.hidden?"hidden":ticket?.dataset.state,copy:ticket?.querySelector(".ms-copy")?.textContent,
      objective:document.querySelector(".hud .objective")?.textContent||"",
      id:to?.id,name:to?.name,marker:markers?.visible&&ring?.visible?[ring.position.x,ring.position.z]:null,
      arch:!!(markers?.visible&&arch?.visible),rival:!!(luz&&!layer.hidden&&!luz.hidden&&luz.textContent==="L"),
      calls:info.calls,triangles:info.triangles,heap:performance.memory?.usedJSHeapSize});
  }));
}

async function run(browser,url,name,out,seed) {
  const [route,...flags]=name.split("-"),touch=flags.includes("phone"),alt=route==="belisario";
  const fp=flags.includes("fp"),still=flags.includes("still");
  const land=flags.includes("land"),small=flags.includes("small");
  assert((alt||route==="tacuba")&&flags.every(f=>["phone","fp","still","land","small"].includes(f))&&
    (touch||!land&&!small),"Unknown case "+name);
  const {road,gates,start}=await race(alt),pilot=createPilot(road);
  const [w,h]=small?[320,568]:[390,844];
  const viewport=touch?{width:land?h:w,height:land?w:h}:{width:1280,height:720};
  const ctx=await browser.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",
    hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:still?"reduce":"no-preference"});
  const p=await ctx.newPage(),where=new URL(url),errors=[],travel=[],checks=[];
  where.searchParams.set("qa","1");
  where.searchParams.set("time","dia");
  if (!where.searchParams.has("q")) where.searchParams.set("q","medium");
  p.setDefaultTimeout(12000);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",e=>{if(e.type()==="error") errors.push(e.text().slice(0,540));});
  p.on("response",r=>{if (r.status()>=400) errors.push([r.status(),r.url()]);});
  const click=el=>touch?el.tap():el.click();
  const shot=async tag=>{
    if (out) await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:84,scale:"css"});
  };
  const ticket=phase=>p.locator(".ms:not([hidden])[data-state="+phase+"]");
  // Enter is the story action for V2. KeyE here would leave the car.
  const advance=async phase=>{
    const button=ticket(phase).locator(".ms-act");
    await button.waitFor();
    if (touch || await p.evaluate(()=>document.activeElement?.matches("button,input,select,textarea"))) await click(button);
    else await p.keyboard.press("Enter");
  };
  const receipts=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)
    .filter(([k])=>/^cdmx-(turno|fotoroma|lunes|azul|visita)-v1/.test(k))));
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("cdmx-stories-v1")||"{}"));
  const camera={fp,still,viewport,seconds:0,frames:0,maxWheel:0,turned:false,chase:false,steadyFrames:0,shots:[],taps:[]};
  let drive,result,failure,photo=Promise.resolve();
  async function switchView(first) {
    if (touch) {
      const press=await drive.view();
      assert.equal(press.first,first,"View did not switch exactly once");
      camera.taps.push(press);
    } else await p.keyboard.press("v");
  }
  // At most one encode in flight. Keep reading the road while taking pictures.
  function capture(tag,t) {
    camera.shots.push({t,tag});
    photo=photo.then(()=>shot(tag)).catch(e=>errors.push(e.message));
  }
  try {
    await p.addInitScript(earlier,seed);
    await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:35000});
    await p.waitForFunction(()=>window.__town?.ready,null,{timeout:100000});
    assert.equal(await p.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),still);
    await p.waitForTimeout(500);
    const before=await receipts();
    assert.equal(before["cdmx-visita-v1-vera"],"10h");
    assert.equal((await read()).records?.bestTime,undefined);
    await click(p.locator(".bar .pauseb"));
    const menu=p.locator(".pause .ms-menu");
    await menu.waitFor();
    if (await menu.getAttribute("open")===null) await click(menu.locator("summary"));
    await click(menu.locator("button").filter({hasText:/Zócalo/i}));
    // Smaller screens deliberately omit the decorative character medallion.
    await ticket("offer").locator(".ms-face[data-id=night]").waitFor({state:"attached",timeout:30000});
    await ticket("offer").locator(".ms-act").waitFor();
    await shot("offer");
    await advance("offer");
    await ticket("opening").waitFor({timeout:30000});
    await p.waitForFunction(()=>{const {g}=window.__town;return g.mode==="drive"&&g.vehicle==="vocho_clasico"&&g.time==="noche";});
    const grid=await p.evaluate(()=>{const {g}=window.__town;return {x:g.focus.x,z:g.focus.z,lang:g.lang};});
    assert(Math.hypot(grid.x-start.x,grid.z-start.z)<8,"Car did not reach the grid");
    assert.equal(grid.lang,touch?"es":"en");
    const berth={};
    road.at(0,1.5,berth);
    assert(Math.hypot(grid.x-berth.x,grid.z-berth.z)<.1, "Night launch must use the right lane");
    await shot("grid");
    if (await ticket("opening").isVisible()) await advance("opening");
    await ticket("play").locator(".ms-act").filter({hasText:"Belisario"}).waitFor();
    if (alt) await advance("play");
    await p.waitForFunction(first=>window.__town.nav.snapshot.destination?.name===first&&
      document.querySelector(".hud .objective")?.textContent.includes(first),gates[0].name);
    const saved=await read();
    assert.equal(saved.id,"night");assert.equal(saved.step,0);
    assert.equal(await ticket("play").getAttribute("data-story"),"night");
    const waiting=await p.evaluate(frame);
    await p.waitForTimeout(1210);
    const beforeGas=await p.evaluate(frame);
    assert.equal(beforeGas.speed,0,"Night start must wait for gas");
    assert(Math.hypot(beforeGas.x-waiting.x,beforeGas.z-waiting.z)<.01);
    assert.match(beforeGas.objective,/0:00\s*\/\s*5:00/,"No time penalty while reading the route");
    drive=await controls(ctx,p,touch);
    if (fp||touch) {
      // With both thumbs down, tap the same control the player sees next
      // to the fork selector. Lift both thumbs before the interior loads.
      if (touch) await drive(0,1);
      await switchView(true);
      if (touch) await drive();
      await p.waitForFunction(()=>{
        const {g}=window.__town;
        return g.firstPerson&&g.scene.children.some(o=>o.name==="Vocho · interior"&&o.visible)&&
          document.querySelector(".bar .view")?.getAttribute("aria-pressed")==="true";
      });
      if (!fp) {
        await shot("cockpit-check");
        await switchView(false);
        await p.waitForFunction(()=>!window.__town.g.firstPerson&&
          !window.__town.g.scene.children.some(o=>o.name==="Vocho · interior"&&o.visible));
      }
    }
    await shot("route");
    if (!touch) {
      // The garage used to suspend Luz and the race clock while the
      // Vocho could still coast, even through a checkpoint.
      await drive(0,1);
      await p.waitForFunction(()=>window.__town.g.speed>3);
      await p.keyboard.press("c");
      await drive();
      await p.locator(".garage").waitFor();
      const pose=()=>p.evaluate(()=>{
        const {g}=window.__town;
        return [g.paused,g.focus.x,g.focus.z,g.speed,g.input.gas];
      });
      const parked=await pose();
      assert(parked[0] && parked[3]>2 && !parked[4],"Garage must freeze a moving car and clear gas");
      await p.waitForTimeout(420);
      assert.deepEqual(await pose(),parked);
      await p.keyboard.press("Escape");
      assert(!(await pose())[0]);
    }
    const frames=new Set(), snaps=new Set();
    let last,t0,sample=-1,arch=false,turn=false,gas=false,brake=false,prevTime=0,credit=0;
    let heading,switched,launch=false,bend=false,exit=false,avenue=false;
    const deadline=Date.now()+550000;
    for (;;) {
      assert(Date.now()<deadline,"Race exceeded wall time");
      const f=await p.evaluate(frame);
      t0??=f.now;
      if (f.state==="won") break;
      assert.equal(f.state,"play",f.state+" "+f.copy);
      const t=(f.now-t0)/1000,dt=Math.min(.15,(f.now-(last??f.now-33))/1000);
      last=f.now;
      const cmd=pilot({...f,dt});
      await drive(cmd.steer,cmd.pedal,f);
      turn||=Math.abs(f.steering)>.7; gas||=f.pedal>.7; brake||=f.pedal<-.7;
      if (fp&&switched===undefined) {
        assert(f.firstPerson&&f.cabin&&f.offset<1&&f.height>.45&&f.height<2.35,
          "Lost first-person view at "+t.toFixed(1)+" s");
        heading??=f.heading;
        camera.seconds=t;
        camera.frames++;
        camera.maxWheel=Math.max(camera.maxWheel,Math.abs(f.wheel));
        const yaw=Math.abs(Math.atan2(Math.sin(f.heading-heading),Math.cos(f.heading-heading)));
        camera.turned||=f.speed>4&&yaw>.42&&Math.abs(f.wheel)>.09;
        if (!launch&&cmd.s>28) {launch=true;capture("cockpit-launch",t);}
        if (!bend&&cmd.s>76&&Math.abs(f.wheel)>.19) {bend=true;capture("cockpit-bend",t);}
        if (!exit&&cmd.s>198) {exit=true;capture("cockpit-exit",t);}
        if (!avenue&&t>=45&&Math.abs(cmd.turn)<.09) {avenue=true;capture("cockpit-45s",t);}
        if (t>=120&&cmd.s>2050&&f.speed>10&&Math.abs(cmd.turn)<.04) {
          await switchView(false);
          switched=t;
          console.log(name,"chase after",Math.round(t),"s in cockpit");
        }
      } else if (!fp||t-switched>.5) {
        assert(!f.firstPerson&&!f.cabin,"Chase camera left the cockpit visible");
        if (!camera.chase&&f.offset>3) {
          camera.chase=true;
          if (fp) capture("chase",t);
        }
      }
      if (still&&t-(switched??0)>8&&f.speed>15) {
        const expected=f.firstPerson?70:touch?65:58;
        assert(Math.abs(f.fov-expected)<.25,"Unexpected speed zoom with reduced motion: "+f.fov);
        camera.steadyFrames++;
      }
      if (f.frameDistance<65 && !frames.has(f.id)) {
        frames.add(f.id);
        capture("frame-"+frames.size,t);
        console.log(name,"photo",frames.size,f.name,Math.round(f.speed*3.6),"km/h",f.copy);
      }
      if (/(?:Photo|Foto)\s+−[24] s/.test(f.objective)) snaps.add(f.id);
      const clock=f.objective.match(/(\d+):(\d\d)\s*\/\s*5:00/);
      if (clock) {
        const seconds=60*Number(clock[1])+Number(clock[2]);
        credit=Math.max(credit,prevTime-seconds);
        prevTime=seconds;
      }
      // A checkpoint changes the route one frame before the new ring
      // and objective. Wait until all three agree, then record it once.
      const index=checks.length,gate=gates[index];
      const match=gate&&f.id==="story-night-"+index&&f.name===gate.name&&f.marker&&
        f.marker[0]===gate.x&&f.marker[1]===gate.z&&f.objective.includes(gate.name);
      if (match) {
        assert(clock,"Missing race clock");
        if (!index) assert(f.rival,"Missing Luz radar marker");
        checks.push({t,id:f.id,name:f.name,marker:f.marker,rival:f.rival,objective:f.objective});
        console.log(name,"target",index+1,f.name,clock[0],"wall",Math.round(t));
      }
      if (match||t>=sample) {
        const {other,copy,now,...pose}=f;
        travel.push({t,...pose,cmd,traffic:other.length});
        sample=t+1;
      }
      if (match&&index>0) capture("gate-"+(index+1),t);
      if (f.arch&&!arch) {arch=true;capture("arch",t);}
    }
    await drive();drive=undefined;
    await photo;
    const score=await ticket("won").locator(".ms-help").innerText();
    await shot("finish");
    const final=await read(),record=final.records?.bestTime;
    result={score,record,credit,arch,gas,brake,turn,final,frames:[...frames],snaps:[...snaps]};
    assert.equal(await p.evaluate(()=>window.__town.g.scene.children.filter(o=>o.name==="Foto de llegada · Encuadre").length),0,
      "Night finish releases the viewfinder");
    assert.deepEqual(result.frames,["story-night-1","story-night-2"],"Not all photo lanes were available");
    assert.equal(checks.length,5,"Not all five navigation markers matched");
    assert(arch&&gas&&brake&&turn,"Missing finish arch or input evidence");
    assert(camera.chase,"Missing external chase view");
    if (fp) assert(camera.seconds>=60&&camera.turned&&camera.maxWheel>.19,
      "Missing first-person duration or steering evidence");
    if (still) assert(camera.steadyFrames>0,"No reduced-motion samples at speed");
    if (alt) assert(credit>=28,"Belisario credit not applied");
    assert(final.done?.includes("night")&&!final.id,"Race not recorded as complete");
    assert(Number.isFinite(record)&&record>0&&record<300,"Missing valid time");
    const medal=score.match(/^(Gold|Silver|Bronze|Oro|Plata|Bronce) (\d+):(\d\d)\.(\d) · (Best|Récord) (\d+):(\d\d)\.(\d)$/);
    assert(medal,"Unexpected medal or time "+score);
    const tenths=i=>600*Number(medal[i])+10*Number(medal[i+1])+Number(medal[i+2]);
    assert.equal(tenths(2),Math.floor((record+.0001)*10));
    assert.equal(tenths(6),tenths(2),"First record should equal the result");
    assert.equal(medal[5],touch?"Récord":"Best");
    const loss=/^Bron/.test(medal[1]);
    if (!loss) assert.equal(/^(Gold|Oro)$/.test(medal[1]),record<195);
    await advance("won");
    await p.waitForFunction(()=>window.__town.g.time==="dia"&&
      !document.querySelector(".ms:not([hidden])[data-state=won]"));
    await shot("roam");
    assert.deepEqual(await receipts(),before);
    assert.deepEqual(errors,[]);
    console.log("PASS",name,loss?"Luz first":"player first",score);
  } catch(e) {
    failure=String(e.stack??e);
    await drive?.().catch(()=>{});
    await photo;
    await shot("failure").catch(()=>{});
    console.error(name,errors,travel.at(-1),await p.locator(".ms:visible,.objective:visible").allInnerTexts().catch(()=>[]));
    throw e;
  } finally {
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({name,seed,errors,failure,checks,camera,result,travel},null,1));
    await ctx.close();
  }
}
async function check(browser,url,suite=cases,out,seed=42) {
  if (out) mkdirSync(out,{recursive:true});
  for (const name of suite) await run(browser,url,name,out,seed);
}
module.exports={check,frame,controls};
if (require.main===module) {
  const {values}=parseArgs({options:{url:{type:"string",default:"http://127.0.0.1:5199/cdmx-roam/"},
    channel:{type:"string"},out:{type:"string"},seed:{type:"string"},cases:{type:"string"}}});
  (async()=>{
    const {chromium}=require("playwright-core");
    const browser=await chromium.launch({channel:values.channel,args:["--enable-gpu","--mute-audio"]});
    try {await check(browser,values.url,values.cases?.split(","),values.out,Number(values.seed??42));}
    finally {await browser.close();}
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
