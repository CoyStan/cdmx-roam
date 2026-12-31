// node scripts/test-cine.mjs
// Real chapter and story ledgers. Each tab gets independent module state
// over a shared origin. No browser, artwork generation or files written.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { after, test } from "node:test";
import { transformSync } from "rolldown/utils";

const src=new URL("../src/",import.meta.url);
const hooks=registerHooks({
  resolve(id,ctx,next) {
    if (!id.startsWith(".") || !ctx.parentURL?.startsWith(src.href)) return next(id,ctx);
    const url=new URL(/\.(ts|css|json)$/.test(id)?id:id+".ts",ctx.parentURL);
    url.search=new URL(ctx.parentURL).search;
    return {url:url.href,shortCircuit:true};
  },
  load(url,ctx,next) {
    if (!url.startsWith(src.href)) return next(url,ctx);
    const file=new URL(url);
    const source=file.pathname.endsWith(".css")?"":
      file.pathname.endsWith(".json")?"export default "+readFileSync(file,"utf8"):
      transformSync(file.pathname,readFileSync(file,"utf8")).code;
    return {format:"module",shortCircuit:true,source};
  },
});
after(()=>hooks.deregister());
const load=(path,tab=0)=>import(new URL("turno/"+path+".ts?tab="+tab,src));
let serial=0;
const tab=()=>load("cine/save",++serial);
const key="cdmx-cine-v1", visit="cdmx-visita-v1-";
const first={style:"paper",cut:"ticket",clean:false,gift:true};
const perfect={style:"colour",cut:"wink",clean:true,gift:false};
const final={style:"pencil",cut:"camera",clean:false,gift:false};
const saved=(bill,best=bill.clean)=>({...bill,best});

function replace(t,name,value) {
  const previous=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value,configurable:true});
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,name,previous);
    else delete globalThis[name];
  });
}

function origin(t) {
  const disk=new Map(), writes=[];
  const store={
    disk,writes,full:false,blocked:false,
    getItem(k) {
      if (this.blocked) throw new DOMException("Private","SecurityError");
      return disk.get(k)??null;
    },
    setItem(k,v) {
      if (this.blocked) throw new DOMException("Private","SecurityError");
      if (this.full) throw new DOMException("Full","QuotaExceededError");
      writes.push(k);
      disk.set(k,String(v));
    },
  };
  replace(t,"localStorage",store);
  t.after(()=>{
    assert.deepEqual(writes.filter(k=>k!==key),[],"unrelated receipt changed");
  });
  return store;
}

test("Every film, cut, gift and clean result survives reload and both print languages",async t=>{
  const {disk,writes}=origin(t), a=await tab(), b=await tab();
  assert.equal(a.reel(),undefined);
  assert.equal(b.reprint("es"),undefined);
  assert.equal(a.unsaved(),false);
  for (const style of ["paper","colour","pencil"]) for (const cut of ["ticket","wink","camera"])
    for (const clean of [false,true]) for (const gift of [false,true]) {
      disk.clear();
      const bill={style,cut,clean,gift};
      assert.equal(a.hang({...bill,lang:"en",best:true,extra:123}),true);
      assert.equal(a.unsaved(),false);
      assert.deepEqual(JSON.parse(disk.get(key)),saved(bill));
      assert.deepEqual(b.reel(),saved(bill));
      const print=b.reprint("es");
      assert.deepEqual(print,{...bill,lang:"es"});
      print.style="damaged";
      assert.deepEqual(a.reprint("en"),{...bill,lang:"en"});
      assert.deepEqual(b.reprint("es"),{...bill,lang:"es"});
    }
  assert.equal(writes.length,36,"viewing a reprint must not write a second receipt");
  assert.deepEqual((await tab()).reel(),saved({style:"pencil",cut:"camera",clean:true,gift:true}));
});

test("Film credits freeze the magazine byline and discard invalid or directional names",async t=>{
  const {disk}=origin(t), a=await tab();
  const credited={...first,editor:"Pía S. Torres"};
  assert(a.hang(credited));
  assert.deepEqual((await tab()).reprint("es"),{...credited,lang:"es"});
  for (const editor of ["<b>G</b>","A\u202eB","M".repeat(25),"-","",["Pía"]]) {
    disk.set(key,JSON.stringify({...saved(first),editor}));
    assert.deepEqual(a.reprint("en"),{...first,lang:"en"});
  }
});

test("The last cut wins while the best clean take survives replay in another tab",async t=>{
  origin(t);
  const a=await tab(), b=await tab();
  assert.equal(a.hang(first),true);
  assert.deepEqual(b.reel(),saved(first));
  assert.equal(a.hang(perfect),true);
  assert.equal(b.hang(final),true);
  assert.deepEqual(a.reel(),saved(final,true));
  assert.deepEqual((await tab()).reprint("en"),{...final,lang:"en"});
});

test("Invalid receipts and malformed choices leave the previous bytes untouched",async t=>{
  const {disk,writes}=origin(t), a=await tab();
  const bad=[{style:""},{style:"PAPER"},{style:1},{cut:"all"},{cut:null},{cut:["wink"]},
    {clean:1},{clean:"yes"},{clean:undefined},{gift:"true"},{gift:0},{gift:undefined}];
  const good=saved(first);
  for (const raw of ["","{","null","123","false","[]","{}",
    JSON.stringify({...good,extra:"x".repeat(240)}),
    ...[...bad,{best:1},{best:null},{best:undefined}].map(change=>JSON.stringify({...good,...change}))]) {
    disk.set(key,raw);
    assert.equal(a.reel(),undefined,raw);
    assert.equal(a.reprint("en"),undefined);
    assert.equal(disk.get(key),raw);
  }
  const raw=JSON.stringify({...perfect,best:false,lang:"es",name:"old"});
  disk.set(key,raw);
  assert.deepEqual(a.reel(),saved(perfect),"a clean cut implies a personal best");
  for (const change of bad) {
    assert.equal(a.hang({...first,...change}),false);
    assert.equal(a.unsaved(),false);
    assert.deepEqual(a.reprint("es"),{...perfect,lang:"es"});
    assert.equal(disk.get(key),raw);
  }
  assert.equal(writes.length,0);
  disk.set(key,"{");
  assert.equal(a.hang(first),true);
  assert.deepEqual(JSON.parse(disk.get(key)),good);
});

test("Out of quota, print this screening now and retry the same receipt once",async t=>{
  const s=origin(t), a=await tab();
  a.hang(first);
  s.full=true;
  assert.equal(a.hang(perfect),false);
  assert.equal(a.unsaved(),true);
  assert.deepEqual(a.reprint("es"),{...perfect,lang:"es"});
  assert.deepEqual((await tab()).reel(),saved(first));
  assert.deepEqual(a.reel(),saved(perfect));
  s.full=false;
  assert.deepEqual(a.reprint("en"),{...perfect,lang:"en"});
  assert.equal(a.unsaved(),false);
  assert.deepEqual((await tab()).reel(),saved(perfect));
  assert.equal(s.writes.length,2);
});

test("Back-to-back offline screenings save only the newest cut and retain the clean score",async t=>{
  const s=origin(t), a=await tab();
  s.full=true;
  assert.equal(a.hang(perfect),false);
  assert.equal(a.hang(final),false);
  assert.equal(a.unsaved(),true);
  assert.deepEqual(a.reprint("es"),{...final,lang:"es"});
  assert.equal(s.disk.has(key),false);
  s.full=false;
  assert.deepEqual(a.reel(),saved(final,true));
  assert.deepEqual((await tab()).reel(),saved(final,true));
  assert.equal(a.unsaved(),false);
  assert.equal(s.writes.length,1);
});

test("A cold private session prints locally and a warm one retains its last read",async t=>{
  const s=origin(t), a=await tab();
  s.blocked=true;
  assert.equal(a.reel(),undefined);
  assert.equal(a.hang(first),false);
  assert.equal(a.unsaved(),true);
  assert.deepEqual(a.reprint("en"),{...first,lang:"en"});
  s.blocked=false;
  assert.deepEqual(a.reel(),saved(first));
  assert.equal(a.unsaved(),false);
  s.blocked=true;
  assert.deepEqual(a.reel(),saved(first));
  assert.equal((await tab()).reel(),undefined);
  assert.equal(s.writes.length,1);
});

test("Another tab's valid screening wins over a stale retry, including a cold private tab",async t=>{
  const s=origin(t), a=await tab(), b=await tab(), cold=await tab();
  a.hang(first);
  s.full=true;
  assert.equal(a.hang(final),false);
  s.blocked=true;
  assert.equal(cold.hang(final),false);
  s.full=s.blocked=false;
  assert.equal(b.hang(perfect),true);
  for (const tab of [a,cold]) {
    assert.equal(tab.unsaved(),true);
    assert.deepEqual(tab.reel(),saved(perfect));
    assert.equal(tab.unsaved(),false);
    assert.deepEqual(tab.reprint("es"),{...perfect,lang:"es"});
  }
  assert.equal(s.writes.length,2,"a stale retry overwrote a newer cut");
});

for (const competing of [false,true]) {
  test("Immediate replay after "+(competing?"adopting another tab's":"writing a pending")+" receipt keeps the explicit cut",async t=>{
    const s=origin(t), a=await tab(), b=await tab();
    assert.equal(a.hang(first),true);
    s.full=true;
    assert.equal(a.hang(perfect),false);
    s.full=false;
    if (competing) assert.equal(b.hang({...perfect,gift:true}),true);
    // Deliberately no read here. hang itself must reconcile with the newest
    // bytes before choosing whether a second writer preempted this request.
    assert.equal(a.hang(final),true);
    assert.equal(a.unsaved(),false);
    assert.deepEqual(b.reel(),saved(final,true));
    assert.deepEqual((await tab()).reprint("es"),{...final,lang:"es"});
  });
}

test("Only Tere's finished visit cues the cinema and the race epilogue keeps priority",async t=>{
  const s=origin(t), id=++serial, a=await load("cine/save",id);
  const {nextStory}=await load("portfolio/next",id);
  const {balance}=await load("portfolio/wallet",id);
  const {cineName,filmName}=await load("cine/info",id);
  const pages={};
  for (const [i,contact] of ["vera","lola","tere","studio"].entries())
    pages[contact]={pick:i%2,best:i<3,revision:"paid-"+i};
  const put=(chapter,data)=>{
    for (const [k,v] of Object.entries(data)) s.disk.set("cdmx-"+chapter+"-v1-"+k,v);
  };
  s.disk.set("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTip:35}));
  s.disk.set("cdmx-fotoroma-v1",JSON.stringify({pages,lead:"lola"}));
  put("lunes",{cover:"1",installed:"1",key:"1",wall:"lola",sent:"1",seen:"1"});
  put("azul",{opened:"1",eye:"open",shot:"hand",sent:"1",paid:"1",reserved:"1"});
  put("visita",{current:"vera",vera:"10h"});
  const cue=(lang="es",race=false)=>nextStory(lang,new Set(race?["night"]:[]));
  assert.notEqual(cue().task,"cine");
  put("visita",{current:"tere",tere:"11"});
  assert.notEqual(cue().task,"cine");
  s.disk.set(visit+"tere","11w");
  s.disk.set(key,"broken");
  for (const lang of ["es","en"]) {
    const story=cue(lang);
    assert.equal(story.task,"cine");
    assert.equal(story.title,cineName[lang]);
    assert.equal(story.chapter,filmName[lang]);
    assert.equal(story.from,"Tere");
    assert.equal(story.place,"San Rafael");
    assert.equal(cue(lang,true).task,"finish");
  }
  s.disk.set("cdmx-meta-v1","1");
  assert.equal(cue("en",true).task,"cine");
  const money=balance(), before=new Map(s.disk);
  s.full=true;
  assert.equal(a.hang(perfect),false);
  assert.notEqual(cue().task,"cine","a locally displayed premiere should leave the queue");
  s.full=false;
  assert.notEqual(cue("en",true).task,"cine");
  assert.equal(a.unsaved(),false);
  assert.equal(balance(),money);
  for (const [k,v] of before) if (k!==key) assert.equal(s.disk.get(k),v);
  // Later gift/pose choices must not rewrite the souvenir.
  s.disk.set(visit+"tere","10h");
  assert.deepEqual((await tab()).reprint("en"),{...perfect,lang:"en"});
});

// Exercise the real ticket and journal input handlers. The stand-in only
// collects elements and focus changes, leaving visual checks to the browser.
test("Invitation, GPS, replay and pause actions respect ticket state in both languages",async t=>{
  const s=origin(t), id=++serial, a=await load("cine/save",id);
  replace(t,"matchMedia",()=>({matches:false}));
  const {drawTicket}=await load("cine/menu",id);
  const nodes=[], moves=[];
  let focused;
  const createElement=tag=>{
    const node={
      tag,children:[],dataset:{},isConnected:true,
      setAttribute(k,v) { this[k]=v; },
      append(...kids) { this.children.push(...kids); },
      get childElementCount() { return this.children.length; },
      querySelector(sel) { return this.children.find(child=>child.className?.split(" ").includes(sel.slice(1))); },
      closest() { return null; },
      blur() { focused=undefined; },
      focus() { focused=this; },
      click(detail=0) { this.onclick({detail}); },
    };
    nodes.push(node);
    return node;
  };
  replace(t,"document",{createElement});
  function open(lang,run) {
    nodes.length=0;
    focused=undefined;
    const panel={replaceChildren(...kids){this.children=kids;}};
    drawTicket(panel,lang,()=>moves.push("close"),jump=>moves.push(jump?"travel":"route"),run);
    const entries=nodes.filter(n=>n.dataset.monday);
    assert.equal(panel.children[0].tag,"article");
    assert.equal(focused,entries[0]);
    return {
      keys:entries.map(n=>n.dataset.monday),
      action:Object.fromEntries(entries.map(n=>[n.dataset.monday,n])),
      status:nodes.find(n=>n.role==="status").textContent||"",
      close:nodes.find(n=>n.className==="fc-close"),
    };
  }
  const fresh=open("es");
  assert.deepEqual(fresh.keys,["jump","gps"]);
  assert.equal(fresh.close["aria-label"],"Cerrar");
  fresh.action.jump.click();
  fresh.action.gps.click(1);
  assert.deepEqual(moves,["travel"],"ignore the last control's compatibility click");
  fresh.action.gps.onpointerdown();
  fresh.action.gps.click(1);
  fresh.close.click();
  assert.deepEqual(moves,["travel","route","close"]);
  s.full=true;
  assert.equal(a.hang(first),false);
  const replay=open("en");
  assert.deepEqual(replay.keys,["jump","gps","programme"]);
  assert.equal(replay.close["aria-label"],"Close");
  assert.match(replay.status,/save/i);
  replay.action.jump.click();
  s.full=false;
  const running={leave:()=>moves.push("leave"),jump:()=>moves.push("jump")};
  const pause=open("es",running);
  assert.deepEqual(pause.keys,["close","jump","leave"]);
  pause.action.close.click();
  pause.action.jump.click();
  const playing=open("en",{leave:running.leave});
  assert.deepEqual(playing.keys,["close","leave"]);
  playing.action.leave.click();
  assert.deepEqual(moves.slice(3),["travel","close","jump","leave"]);
  assert.equal(open("es").status,"");
  assert.deepEqual((await tab()).reel(),saved(first));
  assert.equal(s.writes.length,1);
});

const rates=[15,24,30,50,60,90,120];
const {Ride,lane,along,offset,endMark}=await load("cine/ride");
const {Focus}=await load("cine/focus");
const {motor}=await load("cine/info");
const near=(value,target,tol=1e-7)=>assert(Math.abs(value-target)<=tol,value+" differs from "+target);

test("The guide follows Serapio Rendón and rescues a rider on either side of the lane",()=>{
  assert.deepEqual(lane(0),motor);
  near(lane(endMark).x,931.72,.15);
  near(lane(endMark).z,-1474.07,.15);
  for (const metres of [-4,0,12,24,47,65,endMark,87]) for (const side of [-6,-1,0,1,6]) {
    const p=lane(metres,side);
    near(along(p.x,p.z),metres);
    near(offset(p.x,p.z),side);
    const ride=new Ride();
    ride.step(1/60,p.x,p.z,p.heading,8,true,false);
    if (Math.abs(side)>4.7 || metres< -3 || metres>endMark+10) {
      assert.equal(ride.cue,"lost");
      assert.equal(ride.missed,true);
      assert.equal(ride.guide.speed,0);
      assert.equal(ride.guide.steer,0);
    } else {
      assert.equal(ride.missed,false);
      if (side) assert(ride.guide.steer*side<0,"steer back towards the centre");
      else near(ride.guide.steer,0);
      assert(Math.abs(ride.guide.steer)<=1);
      assert.equal(ride.guide.corner,false,"always allow the player's own steering");
    }
  }
});

function sample(ride,metres,{dt=1/30,speed=8,gas=false,brake=false,angle=0}={}) {
  const p=lane(metres);
  ride.step(dt,p.x,p.z,p.heading+angle,speed,gas,brake);
  return ride.cue;
}

test("Waiting, a slow coast and a short obstruction do not count as losing the route",()=>{
  const ride=new Ride();
  for (let i=0;i<900;i++) sample(ride,0,{dt:1/15,speed:0});
  assert.equal(ride.cue,"start");
  assert.equal(ride.phase,0);
  assert.equal(ride.missed,false);
  assert.equal(sample(ride,29,{speed:1.5}),"again");
  for (let i=0;i<85;i++) sample(ride,29,{gas:true,speed:0});
  assert.equal(ride.missed,false);
  sample(ride,29,{speed:0});
  for (let i=0;i<95;i++) sample(ride,29,{gas:true,speed:0});
  assert.equal(ride.cue,"lost");
  assert.equal(ride.missed,true);
  assert.equal(sample(ride,69,{speed:0}),"park");
  assert.equal(ride.clean,false);
  assert.equal(sample(new Ride(),18,{angle:Math.PI}),"lost");
});

test("Idling, reversing and repeating the same short coast cannot farm a clean ride",()=>{
  const ride=new Ride();
  sample(ride,22.2,{gas:true});
  for (let i=0;i<25;i++) {
    for (let j=1;j<=15;j++) sample(ride,22.2+j*.25);
    for (let j=15;j>=0;j--) sample(ride,22.2+j*.25,{speed:-8});
    sample(ride,22.2,{speed:0});
  }
  near(ride.quiet,3.75);
  sample(ride,41,{brake:true});
  assert.equal(ride.braked,false);
  sample(ride,69,{brake:true});
  assert.equal(ride.braked,true);
  assert.equal(sample(ride,71,{speed:0}),"park");
  assert.equal(ride.clean,false);
  const jump=new Ride();
  sample(jump,36);
  assert(jump.quiet<.4,"only one real timestep can count after a warp");
});

// Feed the actual scooter body at its fixed physics rate using the same
// guide, speed limiter and easing as drive/driving.ts. No GPU or traffic.
async function rideModel() {
  const {advance,clamp,createBody,STEP}=await load("../drive/body");
  const {EXTRA_DRIVABLE_VEHICLES}=await load("../v2/vehicles/extra_drivable_vehicles");
  const scooter=EXTRA_DRIVABLE_VEHICLES.find(v=>v.id==="moto");
  const ease=(rate,dt)=>1-Math.exp(-rate*dt);
  return (hz,{side=0,angle=0,mode="manual"}={})=>{
    const start=lane(0,side), body=createBody(start.x,start.z,start.heading+angle);
    const ride=new Ride(), cues=new Set(), dt=1/hz;
    const input={throttle:0,brake:0,steer:0,handbrake:false};
    let rest=0;
    for (let i=0;i<hz*20;i++) {
      const {metres:d,guide}=ride;
      const coast=mode==="cues"?ride.cue==="hush":mode!=="rush" && d>=22 && d<38;
      const stop=mode==="cues"?ride.cue==="brake":mode!=="auto" && d>=68;
      const throttle=!coast && !stop;
      let gas=Number(throttle && guide.speed>.01),brake=Number(stop);
      if (body.forward>0) {
        const excess=body.forward-guide.speed;
        gas*=clamp(.1-excess*.55,0,1);
        if (excess>.3) brake=Math.max(brake,clamp(excess*.28,0,.86));
      }
      input.throttle+=(gas-input.throttle)*ease(gas>input.throttle?6:14,dt);
      if (gas<.02 && input.throttle<.05) input.throttle=0;
      input.brake+=(brake-input.brake)*ease(brake>input.brake?11:20,dt);
      if (brake<.02 && input.brake<.05) input.brake=0;
      const unwind=Math.abs(guide.steer)<Math.abs(input.steer) || guide.steer*input.steer<0;
      input.steer+=(guide.steer-input.steer)*ease(unwind?28:9,dt);
      rest+=dt;
      while (rest>=STEP) {
        rest-=STEP;
        advance(body,scooter.spec,scooter.topKmh/3.6,input);
      }
      ride.step(dt,body.x,body.z,body.heading,body.forward,throttle,stop);
      cues.add(ride.cue);
      assert(ride.phase>=0 && ride.phase<=1);
      assert(Number.isFinite(ride.guide.steer));
      if (ride.cue==="lost" || ride.cue==="park") break;
    }
    const context=JSON.stringify({hz,mode,side,angle,d:ride.metres,quiet:ride.quiet,braked:ride.braked,cues:[...cues]});
    assert.equal(ride.cue,"park",context);
    assert(ride.metres>=66 && ride.metres<=endMark+3,context);
    assert(Math.abs(offset(body.x,body.z))<.25,context);
    assert.equal(ride.missed,false,context);
    return {ride,cues:[...cues],context};
  };
}

test("A real scooter can earn the clean take from the prompts or timed controls at 15–120 Hz",async()=>{
  const rideAt=await rideModel();
  for (const hz of rates) for (const mode of ["manual","cues"]) for (const side of [-1.2,0,1.2]) {
    const {ride,cues,context}=rideAt(hz,{side,angle:side*.065,mode});
    assert.deepEqual(cues,["start","gas","hush","again","brake","park"],context);
    assert(ride.quiet>=9 && ride.quiet<=22,context);
    assert.equal(ride.clean,true,context);
  }
});

test("Skipping the coast or relying on the guide to slow down still reaches the screening",async()=>{
  const rideAt=await rideModel();
  for (const hz of rates) for (const mode of ["rush","auto"]) {
    const {ride,context}=rideAt(hz,{mode});
    assert.equal(ride.clean,false,context);
    if (mode==="rush") assert.equal(ride.quiet,0);
    else assert.equal(ride.braked,false);
  }
});

test("Holding the throttle at the arrival mark while waiting to dismount never counts as stuck",async()=>{
  const rideAt=await rideModel();
  for (const hz of rates) for (const mode of ["auto","manual"]) {
    const {ride,context}=rideAt(hz,{mode});
    const clean=ride.clean;
    // With gas still held, the guide cuts the engine at the end of the lane.
    // Give the rider more than twice the normal stall timeout to find Exit.
    for (let i=0;i<hz*7;i++)
      assert.equal(sample(ride,endMark+.1,{dt:1/hz,speed:0,gas:true}),"park",context);
    assert.equal(ride.guide.speed,0);
    assert.equal(ride.clean,clean,context);
    assert.equal(ride.missed,false);
  }
});

for (const style of ["paper","pencil","colour"]) {
  test("The "+style+" print comes into focus with discrete taps, dragging or assistance",()=>{
    for (const hz of rates) for (const control of ["tap","drag","assist"]) {
      const focus=new Focus(style);
      assert.equal(focus.ready,false);
      assert.equal(focus.aligned,false);
      assert.equal(focus.helped,false);
      if (control==="tap") {
        for (let i=0;i<12 && !focus.aligned;i++) focus.nudge(-Math.sign(focus.error));
      } else if (control==="drag") focus.turn(focus.target-.037);
      else focus.assist();
      assert.equal(focus.aligned,true,control);
      assert.equal(focus.helped,control==="assist");
      const frames=Math.ceil(.24*hz);
      for (let i=0;i<frames-1;i++) focus.tick(1/hz);
      assert.equal(focus.ready,false,"hold the mark before exposing");
      focus.tick(1/hz);
      // Twelve 50 Hz ticks can sum to 0.23999999999999996 seconds.
      if (!focus.ready && frames/hz===.24) focus.tick(1/hz);
      assert.equal(focus.ready,true,hz+" Hz "+control);
      focus.turn(1);
      assert.equal(focus.ready,false,"leaving the mark resets the hold");
      focus.assist();
      near(focus.error,0);
      focus.tick(30);
      focus.tick(-7);
      assert.equal(focus.ready,false,"a resumed tab cannot jump straight through the hold");
      focus.tick(.1);
      focus.tick(.05);
      assert.equal(focus.ready,true);
      for (const bad of [NaN,Infinity,-Infinity]) focus.turn(bad);
      near(focus.error,0);
      focus.turn(-45);
      assert.equal(focus.value,0);
      focus.turn(45);
      assert.equal(focus.value,1);
    }
  });
}
