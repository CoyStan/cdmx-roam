// node scripts/test-meta.mjs
// Independent tabs use the actual chapter saves, story cues, input bridge,
// epilogue and frame timing. Stand-ins cover the canvas, cast and download.
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const root = new URL("../src/", import.meta.url);
const doubles = {
  "turno/camera.ts": "export const capture=g=>{g.captures++; return g.image;}",
  "turno/visita/mom.ts": "export const createMom=g=>g.actor('mom')",
  "turno/visita/icebox.ts": "export const createIcebox=g=>g.actor('fridge')",
  "turno/monday/furnishings.ts": "export const createFurnishings=g=>g.actor('room')",
  "turno/monday/lamps.ts": "export const createLamps=()=>({dispose(){}})",
  "turno/meta/cast.ts": `
    export const finishMark={heading:0}, atFinish=(x,z)=>({x,z});
    export const createFinishCast=({g})=>g.actor("cast");`,
  "turno/meta/mirror.ts": "export const createFinishMirror=({g})=>g.actor('mirror')",
  "turno/meta/edition.ts": `
    export const press={runs:[]};
    export async function finishEdition(...args) {
      press.runs.push(args);
      await press.hold;
      if (press.broken) throw Error("Encoder unavailable");
      return "print-"+press.runs.length;
    }`,
  "turno/portfolio/journal.ts": `
    export const thumbnail=()=>({});
    export const download=(src,name,label)=>({
      src,name,label,clicks:0,click(){this.clicks++},focus(){this.focused=true}
    });`,
};
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (!ctx.parentURL?.startsWith(root.href) || !id.startsWith(".")) return next(id,ctx);
    const file = new URL(id.endsWith(".css") ? id : id+".ts",ctx.parentURL);
    file.search = new URL(ctx.parentURL).search;
    return {url:file.href,shortCircuit:true};
  },
  load(url, ctx, next) {
    if (!url.startsWith(root.href)) return next(url,ctx);
    const file = new URL(url), id = file.pathname.slice(root.pathname.length);
    const source = id.endsWith(".css") ? "" : doubles[id] ?? transformSync(file.pathname,readFileSync(file,"utf8")).code;
    return {format:"module",source,shortCircuit:true};
  },
});

const key="cdmx-meta-v1", print=key+"-print", opening="cdmx-turno-foto-v1";
const first="data:image/jpeg;base64,/9j/2Q==", second="data:image/jpeg;base64,/9j//gADQf/Z";
const third="data:image/jpeg;base64,/9j//gADQv/Z";
const race=new Set(["night"]);
let serial=0;
async function tab() {
  const suffix=".ts?tab="+ ++serial;
  const load=name=>import(new URL("turno/"+name+suffix,root));
  return {
    load, ...await load("meta/save"), ...await load("visita/save"), ...await load("portfolio/next"),
    ...await load("meta/scene"), ...await load("portfolio/wallet"),
  };
}
function replace(t,name,value) {
  const old=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{configurable:true,value});
  t.after(()=>{
    if (old) Object.defineProperty(globalThis,name,old);
    else delete globalThis[name];
  });
}
function origin(t,{photo=true,pose=true,calm=false}={}) {
  const disk=new Map(), writes=[];
  const store={
    disk,writes,blocked:false,deny:new Set(),
    getItem(k) {
      if(this.blocked)throw new DOMException("Private","SecurityError");
      return disk.get(k)??null;
    },
    setItem(k,v) {
      if(this.blocked)throw new DOMException("Private","SecurityError");
      if(this.deny.has(k))throw new DOMException("Full","QuotaExceededError");
      writes.push(k);
      disk.set(k,String(v));
    },
  };
  const pages={};
  for(const [i,id] of ["vera","lola","tere","studio"].entries())
    pages[id]={pick:i%2,best:i<3,revision:"paid-"+i};
  disk.set("cdmx-fotoroma-v1",JSON.stringify({pages,lead:"lola"}));
  disk.set("cdmx-stories-v1",JSON.stringify({seen:true,done:["night"],records:{bestTime:178}}));
  disk.set("cdmx-turno-v1",JSON.stringify({runs:1,paid:120}));
  if(photo)disk.set(opening,third);
  function prior(chapter,values) {
    for(const [k,v] of Object.entries(values))disk.set("cdmx-"+chapter+"-v1-"+k,v);
  }
  prior("lunes",{cover:"1",installed:"1",key:"1",wall:"lola",sent:"1",seen:"1"});
  prior("azul",{opened:"1",eye:"open",shot:"hand",sent:"1",paid:"1",reserved:"1"});
  if(pose)prior("visita",{current:"tere",tere:"10h","family-tere":"h"+third,"window-tere":second});
  const before=new Map(disk);
  replace(t,"localStorage",store);
  replace(t,"matchMedia",query=>({matches:calm && query.includes("reduced-motion")}));
  replace(t,"innerWidth",390);
  replace(t,"innerHeight",844);
  t.after(()=>{
    for(const [k,v] of before) assert.equal(disk.get(k),v,"preserve "+k);
    for(const k of writes) assert([key,print].includes(k)||k.startsWith("cdmx-visita-v1-"),"unexpected write "+k);
  });
  return store;
}

class Canvas extends EventTarget {
  setPointerCapture(id) {this.held=id;}
  hasPointerCapture(id) {return this.held===id;}
  releasePointerCapture(id) {assert.equal(this.held,id);delete this.held;}
  removeEventListener(type,listener,options) {
    // Node requires a capture object to remove listeners registered with true.
    super.removeEventListener(type,listener,options===true ? {capture:true}:options);
  }
  send(type,x,id=1) {
    this.dispatchEvent(Object.assign(new Event(type),{pointerId:id,clientX:x,clientY:300}));
    if(type!=="pointerdown" && type!=="pointermove" && this.held===id)this.releasePointerCapture(id);
  }
}

function desk({lang="es",time="dia",done=race}={}) {
  const canvas=new Canvas(), opened=[], closed=[], times=[], transitions=[];
  const g={
    lang,time,captures:0,paused:false,image:first,castReady:true,momReady:true,
    collider:{floor:()=>.15},renderer:{domElement:canvas},
    emit(k,v){assert.equal(k,"time");times.push(v);},
    actor(id) {
      opened.push(id);
      let disposed=false;
      return {
        ready:()=>!disposed&&g[id+"Ready"],
        update(dt,...args) {
          assert(!disposed,"updated disposed "+id);
          if(id==="mirror")g.yaw=args[0];
          if(id==="cast")g.joy=args[0];
          if(id==="mom")g.pose=args.at(-1);
        },
        dispose(){assert(!disposed,"double dispose "+id);disposed=true;closed.push(id);},
      };
    },
  };
  const ui={
    root:{querySelector(selector){return selector==="[data-mo=extra]"?ui.button:ui.link;}},
    remove(){
      if(ui.button)ui.button.isConnected=false;
      ui.button=ui.link=undefined;
    },
    draw(screen) {
      ui.remove();
      ui.screen=screen;ui.enabled=true;ui.notice=screen.status;
      if(screen.choices?.some(b=>b.action==="extra"))ui.button={
        isConnected:true,disabled:false,replaceWith(link){ui.link=link;this.isConnected=false;},
      };
    },
    primary(label,enabled=true){ui.label=label;ui.enabled=enabled;},
    hint(text){ui.hintText=text;},status(text){ui.notice=text;},
  };
  const sound={
    snaps:0,posts:0,alignments:0,
    click(){this.snaps++},message(){this.posts++},prop(){this.alignments++},
  };
  const d={
    g,ui,sound,canvas,opened,closed,times,transitions,host:{completed:()=>done},
    text:(es,en)=>g.lang==="es"?es:en,
    begin(id,jump){transitions.push([id,jump]);},
    end(){transitions.push(["roam"]);d.dispose();},
    dispose(){d.scene.dispose();ui.remove();},
    open(a){d.scene=a.createFinish(d);return d;},
    press(keys) {
      for(const key of keys) {
        const controls=[...ui.screen.buttons,...(ui.screen.choices??[])];
        const choice=controls.find(b=>b.key===key);
        assert(choice,"missing "+key+" at "+ui.screen.stage);
        if(g.paused || choice.strong&&!ui.enabled)continue;
        // The host owns the same exit action across all chapters.
        if(choice.action==="close") d.end();
        else d.scene.act(choice.action);
      }
    },
    frame(dt=.02) {d.scene.update(dt);d.scene.afterRender();},
    proof(photo=first) {
      g.image=photo;
      d.frame(.55);d.press("RE");d.frame(.58);
      assert.equal(ui.screen.stage,"proof");assert.equal(ui.screen.picture,photo);
    },
    clean() {
      assert.deepEqual([...closed].sort(),[...opened].sort());
      for(const event of ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"])
        assert.equal(getEventListeners(canvas,event).length,0,"leaked "+event);
      assert.equal(canvas.held,undefined);
    },
  };
  return d;
}

await test("both the race and a pose are required, in either order, with no image prerequisite",async t=>{
  origin(t,{pose:false,photo:false});
  const a=await tab(), none=new Set(["taxi","centro"]),d=desk();
  assert(a.isFamily("finish"));
  assert(!a.finishAvailable(race));
  assert.throws(()=>d.open(a),/unavailable/);
  assert.deepEqual(d.opened,[]);assert.deepEqual(d.times,[]);
  assert.equal(a.nextStory("en",race).task,"visita");
  assert(a.chooseVisit("vera"));a.arriveAt("vera");assert(a.give("vera",0));
  assert(!a.finishAvailable(race));
  assert(a.rememberPose("vera","wave"));
  assert.equal(a.familyImage("vera"),undefined);
  assert(!a.finishAvailable(none));assert(a.finishAvailable(race));
  assert.throws(()=>desk({done:none}).open(a),/unavailable/);
  assert.equal(a.nextStory("es",none).task,"visita");
  for(const lang of ["es","en"]) {
    const cue=a.nextStory(lang,race);
    assert.equal(cue.task,"finish");assert.equal(cue.from,"Luz");
    assert.match(cue.title,/Nico/);assert.match(cue.info,lang==="es"?/mamá/:/mom/);
  }
  const {sprint}=await a.load("../v2/missions/rides"), {familySite}=await a.load("visita/info");
  const site=familySite("finish","vera"), end=sprint.stops.at(-1);
  assert.deepEqual([site.x,site.z],[end.x,end.z]);
  assert(a.chooseVisit("lola"));
  assert.equal(a.nextFamily(),"cab");
  assert(a.finishAvailable(race),"Tere or Lola can be in progress after another portrait");
  assert.equal(a.nextStory("en",race).task,"visita","keep the in-progress trip first");
  d.open(a);d.press("Q");d.clean();
});

await test("invalid or unacknowledged negatives never unlock a received print",async t=>{
  const {disk,writes}=origin(t),a=await tab();
  disk.set(print,first);
  for(const invalid of ["","true"," 1","0"]) {
    disk.set(key,invalid);
    assert(!a.sent());assert.equal(a.finishImage(),undefined);
  }
  disk.set(key,"1");
  for(const image of ["",null,undefined,"data:image/jpeg;base64,/9j/","https://example.invalid/print.jpg",
    "data:image/png;base64,/9j/2Q==",first.padEnd(900000,"a")]) {
    if(image==null)disk.delete(print);else disk.set(print,image);
    assert(!a.sendFinish(image));
    assert.equal(a.finishImage(),undefined);
  }
  assert.deepEqual(writes,[]);
  assert(a.sent());
  assert.equal(a.nextStory("en",race).task,"cine");
  const d=desk().open(a);
  assert.equal(d.ui.screen.stage,"mirror","a missing negative allows another shot");
  d.press("Q");d.clean();
});

await test("private storage keeps a session proof and writes the small receipt first on recovery",async t=>{
  const store=origin(t),a=await tab(),b=await tab();
  const luz=async tab=>(await tab.load("visita/info")).hello("finish","tere",tab.visit());
  const promise=await luz(a);
  assert.match(promise.es,/prometí/);assert.match(promise.en,/promised/);
  store.blocked=true;
  assert(a.sendFinish(first));assert(a.sent());assert(a.flushFinish());
  const replay=await luz(a);
  assert.match(replay.es,/espejo/);assert.match(replay.en,/mirror/);
  assert.deepEqual(await luz(b),promise);
  assert.equal(a.finishImage(),first);
  assert(!b.sent());assert.equal(b.finishImage(),undefined);
  assert.deepEqual(store.writes,[]);
  store.blocked=false;store.deny.add(key);
  assert(a.flushFinish());assert(!store.disk.has(print));
  store.deny.delete(key);store.deny.add(print);
  assert(a.flushFinish());
  assert.deepEqual(store.writes,[key]);
  assert.equal(a.finishImage(),first);assert(b.sent());assert.equal(b.finishImage(),undefined);
  assert.deepEqual(await luz(b),replay,"the receipt alone is enough for Luz to remember");
  store.deny.clear();
  assert(!a.flushFinish());assert(!a.flushFinish());
  assert.deepEqual(store.writes,[key,print]);
  assert.equal(b.finishImage(),first);
});

await test("the fridge remembers Nico, the magazine dedication and the screening without a stored JPEG",async t=>{
  const store=origin(t),a=await tab();
  const {createFridge}=await a.load("visita/fridge");
  replace(t,"document",{createElement:()=>({append(){},replaceChildren(){},remove(){}})});
  const screens=[desk({lang:"en"}),desk({lang:"es"})];
  for(const d of screens){
    d.ui.root.append=()=>{};
    d.scene=createFridge(d,"tere",{add(){},updateMatrixWorld(){}},assert.fail,{});
    d.scene.act("wall","vera"); // Empty slot must not invent a visit.
    d.press("RE");
    assert.match(d.ui.screen.text,/Tere/);
    assert.match(d.ui.screen.text,/Nico/);
    assert.doesNotMatch(d.ui.screen.text,/Vera/);
  }
  store.deny.add(print);
  assert(a.sendFinish(first));assert(!store.disk.has(print));
  for(const [k,v] of Object.entries({market:"1",best:"10",proof:"0Ava",window:"2"}))
    store.disk.set("cdmx-pie-v1-"+k,v);
  store.disk.set("cdmx-cine-v1",JSON.stringify({style:"paper",cut:"wink",clean:false,gift:false,best:false}));
  for(const d of screens){
    const {lang}=d.g;
    d.press("RE");
    assert.match(d.ui.screen.text,lang==="es"?/espejo/:/mirror/);
    assert.match(d.ui.screen.text,lang==="es"?/abuela/:/Grandma/);
    assert.match(d.ui.screen.text,/Ópera/);assert.match(d.ui.screen.text,/Banqueta/);
    d.press("B");assert.deepEqual(d.transitions,[["finish",true]]);
    d.dispose();d.clean();
  }
});

await test("a deferred retake cannot replace a newer photo sent from another tab",async t=>{
  const store=origin(t),a=await tab(),b=await tab();
  assert(a.sendFinish(first));
  store.deny.add(print);
  assert(a.sendFinish(second));assert(a.flushFinish());
  assert.equal(a.finishImage(),second);assert.equal(b.finishImage(),first);
  store.deny.clear();assert(b.sendFinish(third));
  const total=store.writes.length;
  assert(!a.flushFinish());assert.equal(store.writes.length,total);
  for (const tabState of [a,b,await tab()])assert.equal(tabState.finishImage(),third);
});

await test("a refused print keeps the old disk copy and an unsent third proof cannot replace the new session copy",async t=>{
  const store=origin(t),a=await tab();
  assert(a.sendFinish(first));
  store.deny.add(print);
  const d=desk().open(a);
  d.press("R");d.proof(second);d.press("E");
  assert.equal(a.finishImage(),second);
  const reader=await tab();
  assert.equal(reader.finishImage(),first);
  d.press("R");d.proof(third);d.press("Q");d.clean();
  assert.equal(a.finishImage(),second);
  assert.equal(reader.finishImage(),first);
  store.deny.clear();
  assert(!a.flushFinish());
  assert.equal(reader.finishImage(),second);
  assert.equal(reader.nextStory("es",race).task,"cine");
});

await test("manual alignment waits for both actors, the pose, and one unpaused render",async t=>{
  const {writes}=origin(t),a=await tab(),d=desk().open(a),{g,ui,scene,sound}=d;
  assert.equal(g.time,"noche");assert.deepEqual(d.times,["noche"]);
  assert.match(ui.hintText,/derecha/);assert(!ui.enabled);
  d.frame(.01);assert.equal(g.yaw,.5);
  d.press("DA");d.frame(.01);assert.equal(g.yaw,.5);
  d.press("DDDDD");d.frame(.1);
  assert.equal(g.yaw,0);assert.equal(g.pose,"pose");assert(!ui.enabled);
  scene.act("go");d.frame(.13);assert.equal(g.captures,0);
  g.castReady=false;d.frame(.6);
  scene.act("go");d.frame(.6);assert(!ui.enabled);
  g.castReady=true;g.momReady=false;g.lang="en";d.frame(.1);
  assert.match(ui.screen.tag,/Mom/);
  scene.act("go");d.frame(.6);assert(!ui.enabled);
  g.momReady=true;d.frame(.02);
  assert(ui.enabled);assert.equal(g.captures,0,"a disabled shutter is never queued");
  d.press("E");
  for(const action of ["go","right","left","go"])scene.act(action);
  d.frame(.24);assert(!ui.enabled);
  g.paused=true;d.frame(12);assert.equal(g.captures,0);
  g.paused=false;d.frame(.22);
  assert.equal(g.captures,0);assert.equal(g.yaw,0);
  scene.update(.05);assert.equal(g.captures,0);
  g.paused=true;scene.afterRender();assert.equal(g.captures,0);
  g.paused=false;scene.afterRender();scene.afterRender();
  assert.equal(g.captures,1);assert.equal(sound.snaps,1);assert.equal(sound.posts,0);
  assert.equal(ui.screen.stage,"proof");assert.equal(ui.screen.picture,first);
  assert.deepEqual(d.closed,["mirror"]);assert.deepEqual(writes,[]);
  d.press("Q");d.clean();
  assert.equal(g.time,"dia");assert.deepEqual(d.times,["noche","dia"]);
  assert(!a.sent());
});

await test("a paused timer is free, a missing actor offers retry and a late arrival re-enables alignment",async t=>{
  const {writes}=origin(t),a=await tab();
  for(const choice of ["retry","arrive"]) {
    const d=desk({lang:"en"}).open(a),{g,ui}=d;
    g.momReady=false;d.press("R");d.frame(8.9);
    assert(!ui.enabled);
    g.paused=true;d.frame(12);assert(!ui.enabled);g.paused=false;
    d.frame(.12);assert(ui.enabled);assert.match(ui.label,/Retry/);
    if(choice==="retry") {
      d.press("E");assert.deepEqual(d.transitions,[["finish",true]]);
      assert.equal(g.captures,0);
    } else {
      g.momReady=true;d.frame(.01);
      assert(ui.enabled);assert.match(ui.label,/Take photo/);
      d.press("E");d.frame(.55);assert.equal(ui.screen.stage,"proof");
    }
    d.dispose();d.clean();
  }
  assert.deepEqual(writes,[]);
});

await test("a cast interruption during the shutter hold still leaves a functional retry",async t=>{
  origin(t);
  const a=await tab(),d=desk({lang:"en"}).open(a);
  d.frame(.55);d.press("RE");d.frame(.12);
  d.g.castReady=false;
  for(let i=0;i<182;i++)d.frame(.05);
  assert.equal(d.g.captures,0);assert(!a.sent());
  assert(d.ui.enabled);assert.match(d.ui.label,/Retry/);
  d.press("E");
  assert.deepEqual(d.transitions,[["finish",true]]);
  d.dispose();d.clean();
});

await test("a brief interruption discards the held shutter before the actors return",async t=>{
  origin(t);
  const a=await tab(),d=desk().open(a);
  d.frame(.6);d.press("RE");d.frame(.35);
  d.g.momReady=false;d.frame(.07);assert(!d.ui.enabled);
  d.g.momReady=true;d.frame(.5);
  assert.equal(d.g.captures,0);assert(d.ui.enabled);
  d.press("E");d.frame(.14);assert.equal(d.g.captures,0);
  d.frame(.4);assert.equal(d.ui.screen.stage,"proof");assert.equal(d.g.captures,1);
  d.press("Q");d.clean();
});

await test("the real touch bridge ignores extra fingers, clamps both edges and releases a live drag on cancel",async t=>{
  origin(t);
  const a=await tab(),d=desk().open(a),{canvas,g,ui}=d;
  d.frame(.5);
  canvas.send("pointerdown",50);
  canvas.send("pointermove",350,2);d.frame();
  assert.equal(g.yaw,.5);
  canvas.send("pointermove",360);d.frame();
  assert.equal(g.yaw,-.58);assert.match(ui.hintText,/izquierda/);assert(!ui.enabled);
  canvas.send("pointermove",5);d.frame();
  assert.equal(g.yaw,.58);
  canvas.send("pointercancel",5);canvas.send("pointermove",240);d.frame();
  assert.equal(g.yaw,.58);
  canvas.send("pointerdown",44);canvas.send("pointermove",203);d.frame();
  assert(ui.enabled);assert(Math.abs(g.yaw)<.004);
  d.press("E");canvas.send("pointermove",328);d.frame(.14);
  assert.equal(g.yaw,0,"freeze the reflection while holding a pose");
  d.press("Q");d.clean();d.frame(.72);
  assert.equal(g.captures,0);assert(!a.sent());
  assert.deepEqual(d.transitions,[["roam"]]);
});

await test("reduced motion settles the pose immediately and exposes only on a subsequent frame",async t=>{
  origin(t,{calm:true});
  const a=await tab(),d=desk().open(a);
  d.frame(.5);d.press("R");d.frame(.001);
  assert.equal(d.g.joy,1);assert.equal(d.g.yaw,0);
  d.press("E");d.frame(.015);assert.equal(d.g.captures,0);
  d.frame(.02);assert.equal(d.g.captures,1);
  assert.equal(d.ui.screen.stage,"proof");
  d.press("R");d.frame(.01);
  assert.equal(d.g.joy,0);assert.equal(d.g.yaw,.5);
  assert(!d.ui.enabled);assert(!a.sent());
  d.press("Q");d.clean();
});

await test("a failed capture can be retried, and malformed proofs never become a saved photo",async t=>{
  const {writes}=origin(t),a=await tab(),d=desk({lang:"en"}).open(a);
  d.g.image=undefined;d.frame(.6);d.press("RE");d.frame(.5);
  assert.equal(d.ui.screen.stage,"mirror");assert(d.ui.enabled);
  assert.match(d.ui.hintText,/Again/);assert.equal(d.sound.snaps,0);
  d.g.image="data:image/jpeg;base64,not-a-photo";
  d.press("E");d.frame(.5);
  assert.equal(d.ui.screen.stage,"mirror");assert.deepEqual(writes,[]);
  assert(d.ui.enabled);assert.match(d.ui.hintText,/Again/);assert.equal(d.sound.snaps,0);
  d.proof(second);d.press("E");
  assert.equal(a.finishImage(),second);assert.equal(d.sound.posts,1);
  d.press("E");d.clean();
});

await test("the proof stays private through retakes, then one send archives it without touching the wallet",async t=>{
  const {disk,writes}=origin(t),a=await tab(),d=desk({time:"atardecer"});
  const {prepareVisit}=await a.load("visita/scene");
  const create=await prepareVisit(d,"finish","tere");
  assert.deepEqual(d.opened,[],"lazy loading alone must not change the scene");
  d.scene=create();
  const before=new Map(disk),balance=a.balance();
  assert.equal(balance,1395);
  d.proof();d.press("R");d.proof(second);
  assert(!a.sent());assert.equal(a.finishImage(),undefined);
  assert.deepEqual(disk,before);
  d.press("E");
  assert.equal(d.ui.screen.stage,"nico");assert.equal(d.ui.screen.picture,second);
  assert.equal(d.sound.posts,1);assert.equal(a.finishImage(),second);
  assert.equal(a.nextStory("es",race).task,"cine");
  d.g.lang="en";d.frame();
  assert.equal(d.ui.screen.tag,"Nico");assert.match(d.ui.screen.caption,/received/);
  d.press("E");d.clean();d.scene.act("go");d.frame(1);
  assert.deepEqual(d.transitions,[["roam"]]);
  assert.deepEqual(d.times,["noche","atardecer"]);
  assert.deepEqual(writes,[key,print]);assert.equal(a.balance(),balance);
  const b=await tab(),replay=desk({time:"noche"}).open(b);
  assert.equal(replay.ui.screen.stage,"nico");assert.equal(replay.ui.screen.picture,second);
  assert(!replay.opened.includes("mirror"));assert.equal(replay.sound.posts,0);
  replay.press("R");replay.proof();replay.press("Q");replay.clean();
  assert.deepEqual(replay.times,[],"night is already selected");
  assert.deepEqual(writes,[key,print]);
  assert.equal((await tab()).finishImage(),second);
  const replace=desk().open(b);
  replace.press("R");replace.proof(first);replace.press("EE");replace.clean();
  assert.equal(a.finishImage(),first);assert.equal(a.balance(),balance);
  assert.equal(a.visit().count,1);assert.equal(a.familyImage("tere"),third);
  for(const [k,v] of before)assert.equal(disk.get(k),v);
});

await test("an external time change survives cancellation and a late render cannot submit",async t=>{
  const {writes}=origin(t),a=await tab(),d=desk().open(a);
  d.frame(.52);d.press("RE");d.scene.update(.54);
  d.g.time="atardecer";d.press("Q");
  d.scene.afterRender();d.scene.act("go");d.frame(.52);d.clean();
  assert.equal(d.g.time,"atardecer");assert.deepEqual(d.times,["noche"]);
  assert.equal(d.g.captures,0);assert.deepEqual(writes,[]);
});

const settle=()=>new Promise(resolve=>setImmediate(resolve));
for(const photo of [true,false]) {
  await test("Nico’s "+(photo?"paired":"solo")+" edition survives a failed export and can download twice",async t=>{
    const store=origin(t,{photo}),a=await tab(),d=desk().open(a);
    const {press}=await a.load("meta/edition");
    store.deny.add(print);
    d.proof(second);d.press("E");
    assert(a.sent());assert(a.flushFinish());
    assert.match(d.ui.notice,/sesión/);assert.equal(d.ui.screen.picture,second);
    press.broken=true;d.press("BB");await settle();
    assert.equal(press.runs.length,1,"only one export can run");
    assert(!d.ui.button.disabled);assert(!d.ui.link);
    assert.match(d.ui.notice,/nuevo/);
    press.broken=false;store.deny.clear();
    d.press("B");await settle();
    assert.deepEqual(press.runs[1],["es",second,photo?third:undefined]);
    assert.equal(d.ui.link.name,"Nico");assert.equal(d.ui.link.src,"print-2");
    assert.equal(d.ui.link.clicks,1);assert(d.ui.link.focused);
    d.press("B");assert.equal(d.ui.link.clicks,2);assert.equal(press.runs.length,2);
    assert.equal(store.disk.get(print),second);assert.equal(d.ui.notice,"");
    d.press("E");d.clean();
    assert.equal((await tab()).finishImage(),second);
  });
}

await test("a delayed export cannot download after retake or departure",async t=>{
  origin(t);
  const a=await tab(),{press}=await a.load("meta/edition");
  assert(a.sendFinish(first));
  for(const action of ["R","E"]) {
    const d=desk().open(a);
    let finish;
    press.hold=new Promise(resolve=>{finish=resolve;});
    const before=press.runs.length;
    d.press("B");await settle();
    assert.equal(press.runs.length,before+1);
    d.press(action);finish();await settle();
    assert(!d.ui.link);assert.equal(a.finishImage(),first);
    if(action==="R")d.press("Q");
    d.clean();
  }
});

hooks.deregister();
