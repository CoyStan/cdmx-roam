// Use one external Chromium instance. desk-wait earns all five cups. For a
// shorter second pass, phone-fast-resume starts from Vera's last checkpoint.
// Only the pre-existing story ledger is seeded. No in-game writes or jumps.
"use strict";
const assert=require("node:assert/strict");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");

const key="cdmx-stories-v1", prior=["centro","reforma","taxi","night"];
const records={bestTime:187,bestTip:65};
const cups=["Frontera","Casa Lamm","Tonalá","Insurgentes","Valladolid"];
const arrows=["w","wa","a","as","s","sd","d","dw"];

// Follow the straight westbound side of Álvaro Obregón. Pick a real WASD
// direction in the live camera frame, looking a few metres ahead for traffic.
// The collider resolves a temporary point, never the player's position.
function observe({from,to,prev,escape}) {
  const {g}=window.__town,{x,y,z}=g.focus,ms=document.querySelector(".ms:not([hidden])");
  const state={x,z,d:Math.hypot(to.x-x,to.z-z),phase:ms?.dataset.state,run:g.input.run,
    here:!!ms?.querySelector(".ms-pour:not([hidden])"),direction:-1};
  if(state.here||state.phase!=="play")return state;
  const view=g.camera.getWorldDirection(g.focus.clone()),yaw=Math.atan2(view.x,view.z);
  const bearing=Math.atan2(to.x-from.x,to.z-from.z),nx=Math.cos(bearing),nz=-Math.sin(bearing);
  const nearby=g.collider.dynamic.filter(c=>Math.abs(c.x-x)<10&&Math.abs(c.z-z)<10);
  let best=-Infinity;
  for(let i=0;i<8;i++){
    const a=yaw+i*Math.PI/4,dx=Math.sin(a),dz=Math.cos(a),u=x+dx*5-to.x,v=z+dz*5-to.z;
    let score=state.d-Math.hypot(u,v)-.82*Math.abs(nx*u+nz*v)+(prev===i?.18:0);
    if(escape)score+=8*escape*(dx*nx+dz*nz);
    for(const c of nearby){
      const h=c.x-x,k=c.z-z,t=Math.min(5,h*dx+k*dz);
      if(t>0&&Math.hypot(h-dx*t,k-dz*t)<c.r+.51){score-=8-t;break;}
    }
    if(score<=best)continue;
    for(const t of [.8,1.65,2.5,3.4,4.25,5]){
      if(g.collider.resolve({x:x+dx*t,z:z+dz*t},.43,y)){score-=9-t;break;}
    }
    if(score>best){best=score;state.direction=i;}
  }
  return state;
}

async function controls(ctx,p,touch){
  if(!touch){
    let held="";
    return async i=>{
      const next=i<0?"":"Shift "+arrows[i].split("").join(" ");
      for(const k of held.split(" "))if(k&&!next.includes(k))await p.keyboard.up(k);
      for(const k of next.split(" "))if(k&&!held.includes(k))await p.keyboard.down(k);
      held=next;
    };
  }
  const client=await ctx.newCDPSession(p);
  const send=(type,touchPoints)=>client.send("Input.dispatchTouchEvent",{type,touchPoints});
  let contacts;
  return async i=>{
    if(i<0){
      if(contacts)await send("touchEnd",[]);
      contacts=undefined;
      return;
    }
    const start=!contacts;
    if(start){
      contacts=await p.evaluate(()=>{
        const b=document.querySelector(".pad.run"),r=b.getBoundingClientRect();
        const run={x:r.left+r.width/2,y:r.top+r.height/2,id:2};
        if(!b.contains(document.elementFromPoint(run.x,run.y)))throw Error("Run is covered");
        for(const py of [.66,.54,.43,.74])for(const px of [.24,.34,.19]){
          const x=px*innerWidth,y=py*innerHeight;
          if(document.elementFromPoint(x,y)===__town.g.renderer.domElement)return {x,y,run};
        }
        throw Error("No free left thumb area");
      });
      await send("touchStart",[{x:contacts.x,y:contacts.y,id:1}]);
    }
    const finger={x:contacts.x-55*Math.sin(i*Math.PI/4),y:contacts.y-55*Math.cos(i*Math.PI/4),id:1};
    await send("touchMove",start?[finger]:[finger,contacts.run]);
    if(start)await send("touchStart",[finger,contacts.run]);
  };
}

async function run(browser,url,name,out){
  const [device,...flags]=name.split("-"),has=f=>flags.includes(f),touch=device==="phone";
  assert(["phone","desk"].includes(device)&&flags.every(f=>["fast","wait","resume","dismiss","small","land","still"].includes(f))&&
    !(has("fast")&&has("wait")),"Unknown case "+name);
  const [width,height]=has("land")?[568,320]:has("small")?[320,568]:touch?[390,844]:[1280,720];
  const viewport={width,height},where=new URL(url),first=has("resume")?4:0;
  where.searchParams.set("qa","1");where.searchParams.set("time","dia");
  if(!where.searchParams.has("q"))where.searchParams.set("q",touch?"low":"medium");
  const ctx=await browser.newContext({viewport,screen:viewport,locale:touch?"es-MX":"en-US",hasTouch:touch,
    isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:has("still")?"reduce":"no-preference"});
  const p=await ctx.newPage(),errors=[],checks=[],legs=[],issues=[];
  p.setDefaultTimeout(12000);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,500));});
  p.on("response",r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const click=b=>touch?b.tap():b.click();
  const ticket=(mode,id="roma")=>p.locator(".ms[data-state="+mode+"][data-story="+id+"]:visible");
  const action=async (b,k="Enter")=>{
    await b.waitFor();
    if(touch||await p.evaluate(()=>document.activeElement?.matches("button,input,select,textarea")))await click(b);
    else await p.keyboard.press(k);
  };
  async function shot(tag,image=true){
    const info=await p.evaluate(tag=>{
      const {g,nav}=__town,r=document.querySelector(".ms:not([hidden])"),bad=[];
      for(const button of document.querySelectorAll(".ms-act,.ms-stop")){
        const b=button.getBoundingClientRect();
        if(!b.width||!b.height)continue;
        if(b.width<43.9||b.height<43.9||b.left<-.5||b.right>innerWidth+.5||b.top<-.5||b.bottom>innerHeight+.5||
          !button.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)))bad.push([button.innerText,b.toJSON()]);
      }
      return {tag,at:performance.now(),position:g.focus.toArray(),lang:g.lang,mode:g.mode,id:r?.dataset.story,state:r?.dataset.state,
        dest:nav.snapshot.destination?.id,label:r?.querySelector("small").textContent,title:r?.querySelector("strong").textContent,
        detail:r?.querySelector(".ms-help").textContent,act:r?.querySelector(".ms-act span").textContent,bad};
    },tag);
    checks.push(info);if(info.bad.length)issues.push([tag,info.bad]);
    if(image&&out)await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:83,scale:"css"});
    return info;
  }
  try{
    await p.addInitScript(({key,save})=>{
      if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(save));
    },{key,save:{seen:true,done:prior,records,...(first?{id:"roma",step:first}:{})}});
    await p.goto(where.href,{waitUntil:"domcontentloaded",timeout:35000});
    await p.waitForFunction(()=>window.__town?.ready&&__town.g.mode==="walk"&&!__town.g.paused,null,{timeout:90000});
    await p.waitForTimeout(540);
    assert.deepEqual((await read()).done,prior);
    await click(p.locator(".bar .pauseb"));
    const menu=p.locator(".pause .ms-menu");
    await menu.waitFor();
    assert.match(await menu.locator("summary").textContent(),/4\/5/);
    assert.equal(await p.locator(".pf-return[data-album=true]:visible").count(),0);
    if(await menu.getAttribute("open")===null)await click(menu.locator("summary"));
    const vera=menu.locator("button").filter({hasText:/Un atole más|One more cup/i});
    assert.equal(await vera.evaluate(b=>b.classList.contains("ms-resume")),!!first);
    await click(vera);
    if(!first){
      await ticket("offer").waitFor({timeout:30000});
      await action(ticket("offer").locator(".ms-act"));
      await action(ticket("opening").locator(".ms-act"));
    }
    await ticket("play").waitFor({timeout:30000});
    const walk=await controls(ctx,p,touch);
    for(let i=first;i<cups.length;i++){
      const saved=await read();
      assert.equal(saved.id,"roma");assert.equal(saved.step,i);
      assert.deepEqual(saved.done.slice().sort(),prior.slice().sort());
      const {from,dest}=await p.evaluate(()=>{
        const {g,nav}=__town;
        return {from:{x:g.focus.x,z:g.focus.z},dest:nav.snapshot.destination};
      });
      // GPS can clear automatically at 30 m. Frontera starts only 16 m away.
      if(i>0)assert.equal(dest?.id,"story-roma-"+i);
      const to=dest||{x:1222,z:871,name:"Frontera"};
      assert.equal(to.name,cups[i]);
      const leg={i,from,to,running:false,escapes:0,meters:0,pours:0},start=Date.now();
      legs.push(leg);
      let prev=-1,old=from,best=Infinity,last=start;
      try{
        while(true){
          const stale=Date.now()-last,escape=stale>2400&&stale%3600>2400?(Math.floor(stale/3600)%2?-1:1):0;
          const s=await p.evaluate(observe,{from,to,prev,escape});
          assert.equal(s.phase,"play","Lost mission while approaching "+to.name);
          leg.last=s;leg.meters+=Math.hypot(s.x-old.x,s.z-old.z);old=s;
          leg.running||=s.run;
          if(s.here)break;
          if(s.d<best-1){best=s.d;last=Date.now();}
          if(stale>18000||Date.now()-start>180000)throw Error("Stalled at "+JSON.stringify(s));
          if(s.direction!==prev){await walk(s.direction);prev=s.direction;if(escape)leg.escapes++;}
          await p.waitForTimeout(150);
        }
      }finally{await walk(-1);}
      leg.ms=Date.now()-start;
      if(i>0){
        assert(leg.running,"Sprint input never engaged");
        assert(leg.meters>=Math.hypot(to.x-from.x,to.z-from.z)-23,"Walk was cut short");
      }
      const pour=ticket("play").locator(".ms-act");
      await pour.waitFor();
      if(i===first||i===4)await shot("cup-"+(i+1));
      const b=await pour.boundingBox();
      // Tap the actual button centre. Avoid locator stability waits between
      // reading the moving needle and committing the pour on a narrow target.
      do{
        await p.waitForFunction(()=>{
          const bar=document.querySelector(".ms-pour:not([hidden]) .ms-track b");
          return bar&&Math.abs(parseFloat(bar.style.left)-50)<4&&document.querySelector(".ms-act:not([hidden])");
        });
        if(touch)await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
        else await p.keyboard.press("Enter");
        leg.pours++;
        if((await read()).step!==i)break;
        await p.waitForTimeout(250);
      }while(leg.pours<3);
      assert.notEqual((await read()).step,i,"Pour failed at "+to.name);
      console.log(name,to.name,Math.round(leg.meters)+" m",leg.pours+" pour(s)");
    }
    const won=ticket("won"),invite=ticket("won","centro");
    await won.waitFor();
    const reward=await shot("reward",!has("fast"));
    assert.equal(reward.lang,touch?"es":"en");
    assert.equal(reward.act,touch?"Postal de Nico":"Nico’s postcard");
    assert.equal(await won.locator(".ms-stop:visible").count(),0);
    if(has("fast"))await action(won.locator(".ms-act"));
    await invite.waitFor({timeout:has("fast")?3800:25000});
    const letter=await shot("invitation");
    if(!has("fast"))assert(letter.at-reward.at>=5400,"Invitation interrupted the reward");
    assert.match(letter.label,/5\/5/);assert.match(letter.detail,/500/);
    assert.equal(letter.title,touch?"La foto de todos":"All together");
    assert.equal(letter.act,touch?"Ir con Nico":"Meet Nico");
    await invite.locator(".ms-stop").waitFor();
    if(has("dismiss")){
      await action(invite.locator(".ms-stop"),"q");
      await invite.waitFor({state:"hidden"});
      assert.equal(await p.locator(".db-letter").count(),0);
      await click(p.locator(".bar .pauseb"));
      await click(p.locator(".pause .pf-return[data-album=true]"));
    }else await action(invite.locator(".ms-act"));
    await p.locator(".portfolio .db-letter").waitFor();
    assert.equal(await p.locator(".db-letter h2").textContent(),touch?"Doble turno":"Double shift");
    for(const id of ["jump","gps"])await p.locator(".db-letter [data-monday="+id+"]").waitFor();
    await p.waitForTimeout(260);await shot("album");
    await click(p.locator(".db-close"));
    await p.waitForFunction(()=>!__town.g.paused&&__town.g.mode==="walk"&&!document.querySelector(".db-letter,.ms[data-state=won]:not([hidden])"));
    const street=await shot("street");
    assert(!street.dest);assert(Math.hypot(street.position[0]-letter.position[0],street.position[2]-letter.position[2])<1);
    const saved=await read();
    assert.deepEqual(saved.done.slice().sort(),[...prior,"roma"].sort());
    assert.deepEqual(saved.records,records);assert(!saved.id&&saved.step===undefined);
    assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
    console.log(name,"Nico invited after",Math.round(letter.at-reward.at)+" ms, five stories saved");
  }catch(e){
    await shot("failure").catch(()=>{});
    console.error(name,e.message.slice(0,320),legs.at(-1),checks.at(-1),errors.slice(-2));
    throw e;
  }finally{
    if(out)writeFileSync(join(out,name+".json"),JSON.stringify({checks,legs,errors,issues}));
    await ctx.close();
  }
}
async function check(browser,url,cases,out){
  if(out)mkdirSync(out,{recursive:true});
  for(const name of cases)await run(browser,url,name,out);
}
module.exports={check,observe,controls};
