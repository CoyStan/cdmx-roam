// Run with Node 22. Each tab gets the real visit, Monday and theatre
// ledgers. Only the storage device, renderers and road simulator are doubles.
// scripts/test-taxi-guide.mjs exercises the actual road graph and car.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const root = new URL("../src/", import.meta.url);
const doubles = {
  "core/env.ts": "export const dress=()=>{},env={},HAZE_PARS=''",
  "drive/driving.ts": "export const drive = {peakThrottle:0,reversing:false}",
  "drive/place.ts": "export const lanePose = (g,x,z,r,heading) => ({x,z,heading})",
  "drive/traffic.ts": "export const trafficReservations=new WeakMap(); export const reserveTaxiParking = f => { f.held=true; return ()=>{ f.held=false }; }",
  "turno/guidance.ts": "export const createGuidance = () => ({update(){},hide(){},dispose(){}})",
  "turno/sound.ts": "export const createShiftSound=()=>({update(){},message(){},dispose(){}})",
  "turno/portfolio/atole.ts": "export const createAtole=()=>({update(){},dispose(){}})",
  "turno/portfolio/balloon.ts": "export const createPetalo=()=>{}",
  "turno/portfolio/envelope.ts": "export const createEnvelope=()=>({dispose(){}})",
  "turno/portfolio/parcel-hud.ts": "export const createParcelHud=g=>({render(v){g.parcel={...v}},dispose(){}})",
  "turno/portfolio/performer.ts": "export const createPerformer=()=>{}",
  "turno/visita/cab-hud.ts": "export const cabHud = c => ({render(v){c.ride={...v}},preview(p){c.preview=p},dispose(){}})",
  "turno/visita/window.ts": "export const passengerView = g => ({expose:()=>g.photo,dispose(){}})",
  "turno/visita/bus-luggage.ts": 'export const bags=["case","lemons","flowers"]',
  "turno/visita/bus-street.ts": "export const busStreet = () => ({update(){},wrong(){},dispose(){}})",
  "turno/visita/friend-frame.ts": "export const createFriendFrame = c => ({hold(g){c.preview=g},update(){},dispose(){}})",
  "turno/visita/friend-art.ts": "export const createHandwork = () => ({hidden(){},pour(){},whisk(){},tie(){},scan(){},dispose(){}})",
  "turno/visita/family-camera.ts": "export const familyCamera = c => ({update(){},ready:()=>c.actorsReady!==false,dispose(){}})",
  "turno/camera.ts": "export const capture = g => g.photo",
};
const hooks = registerHooks({
  resolve(id, context, next) {
    if (!context.parentURL?.startsWith(root.href) || !id.startsWith(".")) return next(id, context);
    const file = new URL(id.endsWith(".css") ? id : id + ".ts", context.parentURL);
    file.search = new URL(context.parentURL).search;
    return { url: file.href, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.startsWith(root.href)) return next(url, context);
    const file = new URL(url), id = file.pathname.slice(root.pathname.length);
    const source = id.endsWith(".css") ? "" :
      doubles[id] ?? transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { format: "module", source, shortCircuit: true };
  },
});
let sequence = 0;
async function tab() {
  const suffix = ".ts?tab=" + ++sequence;
  const load = path => import(new URL("turno/" + path + suffix, root));
  return {
    ...await load("visita/save"), load, room: await load("monday/save"),
    blue: await load("azul/save"), book: await load("portfolio/book"),
  };
}
const prefix = "cdmx-visita-v1-";
const first = "data:image/jpeg;base64,/9j/2Q==", second = "data:image/jpeg;base64,/9j//gADQf/Z";
function origin(t) {
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const disk = new Map([["cdmx-turno-v1", JSON.stringify({ runs: 3, paid: 255 })], ["cdmx-turno-foto-v1", second]]);
  const prior = new Map(disk);
  const storage = {
    disk, blocked: false, deny: new Set(),
    getItem(k) {
      if (this.blocked) throw new DOMException("Blocked", "SecurityError");
      return disk.get(k) ?? null;
    },
    setItem(k,v) {
      if (this.blocked) throw new DOMException("Blocked", "SecurityError");
      if (this.deny.has(k)) throw new DOMException("Full", "QuotaExceededError");
      disk.set(k, String(v));
    },
  };
  Object.defineProperty(globalThis,"localStorage",{configurable:true, value:storage});
  t.after(() => {
    if (old) Object.defineProperty(globalThis,"localStorage",old);
    else delete globalThis.localStorage;
    for (const [key,value] of prior) assert.equal(disk.get(key),value,"preserve " + key);
  });
  return storage;
}
function reserve({room,blue,book}, takeSeat=true) {
  for (const id of book.sequence)
    assert(book.submit(id,0,false,first,id==="studio" ? "lola" : undefined));
  assert.equal(room.sendCover(2,second),180);
  assert(room.hangShow()); assert(room.takeKey()); assert(room.decorate("studio"));
  room.letterStep("sent"); room.letterStep("seen");
  blue.openCase(); blue.printEye("wink"); blue.expose("air",first); blue.leaveCards();
  assert.equal(blue.playShow("air"),220);
  if (takeSeat) blue.reserveSeat();
}

await test("only a reserved seat unlocks the visit and each receipt checks its prerequisites", async t => {
  const {disk} = origin(t), a = await tab();
  assert.deepEqual(a.familyActs,["bus","cab","friend","family","fridge"]);
  for (const stage of a.familyActs) assert(a.isFamily(stage));
  for (const invalid of [null,"","home","bus ","__proto__"]) assert(!a.isFamily(invalid));
  reserve(a,false);
  const before = new Map(disk);
  assert(!a.chooseVisit("vera"));
  a.arriveAt("vera");
  assert(!a.give("vera",1));
  assert(!a.keepWindow("vera",first));
  assert(!a.keepFamily("vera",first,"hug"));
  assert.deepEqual(disk,before);
  a.blue.reserveSeat();
  for (const invalid of ["studio","__proto__",undefined,"lola "]) {
    assert(!a.chooseVisit(invalid));
    a.arriveAt(invalid);
    assert(!a.keepWindow(invalid,first));
    assert(!a.give(invalid,0));
    assert(!a.keepFamily(invalid,first,"wave"));
    assert(!disk.has(prefix+invalid));
  }
  assert.equal(a.nextFamily(),"bus");
  assert(a.chooseVisit("vera"));
  assert(!a.give("vera",0));
  a.arriveAt("vera");
  for (const value of [-1,2,"0",null]) assert(!a.give("vera",value));
  assert(!a.keepFamily("vera",first,"hug"));
  assert(a.give("vera",0));
  assert(!a.keepFamily("vera",first,"smile"));
  for (const image of ["","data:image/jpeg;base64,/9j/","data:image/png;base64,/9j/2Q==",
    "https://invalid.example/image.jpg",first+"a".repeat(900000)]) {
    assert(!a.keepFamily("vera",image,"hug"));
    assert(!a.keepWindow("vera",image));
  }
  assert.equal(a.nextFamily(),"family");
  assert.equal(a.visit().count,0);
});

await test("resume every step, choose the zero gift, complete three visits and replace one portrait", async t => {
  const {disk} = origin(t), a = await tab();
  reserve(a);
  const before = new Map(disk);
  for (const [index,id] of a.book.prints.entries()) {
    const gift = index%2, pose = gift ? "wave" : "hug";
    assert(a.chooseVisit(id));
    const b = await tab();
    assert.equal(b.nextFamily(),"cab");
    assert(b.keepWindow(id,second));
    assert.equal(b.nextFamily(),"cab","window prints do not advance the story");
    b.arriveAt(id);
    const c = await tab();
    assert.equal(c.nextFamily(),"friend");
    assert(c.give(id,gift));
    const d = await tab();
    assert.equal(d.nextFamily(),"family");
    assert(d.keepFamily(id,first,pose));
    const e = await tab();
    assert.equal(e.nextFamily(),"fridge");
    assert.equal(e.visit().count,index+1);
    assert.deepEqual(e.visit().trips[id],{arrived:true,gift,pose});
    assert.equal(e.familyImage(id),first);
    assert.equal(e.windowImage(id),second);
  }
  a.chooseVisit("vera"); a.arriveAt("vera");
  assert(a.give("vera",1));
  assert.equal(a.familyImage("vera"),first,"changing a souvenir preserves the portrait");
  assert(a.keepFamily("vera",second,"wave"));
  const b = await tab();
  assert.equal(b.visit().count,3);
  assert.equal(b.familyImage("vera"),second);
  assert.equal(b.familyImage("vera","hug"),undefined);
  assert.equal(b.familyImage("lola"),first);
  assert.equal(b.familyImage("tere"),first);
  for (const [key,value] of before) assert.equal(disk.get(key),value,"leave previous chapters intact");
});

await test("invalid markers and photos cannot masquerade as a finished visit", async t => {
  const {disk} = origin(t), a = await tab();
  reserve(a);
  disk.set(prefix+"current","__proto__");
  assert.equal(a.nextFamily(),"bus");
  a.chooseVisit("lola");
  for (const bad of ["","0","1h","12h","11x","1 0h","10h1"]) {
    disk.set(prefix+"lola",bad);
    assert.equal(a.nextFamily(),"cab");
    assert.equal(a.visit().count,0);
  }
  disk.set(prefix+"lola","10h");
  disk.set(prefix+"family-lola","w"+first);
  disk.set(prefix+"window-lola","https://invalid.example/print.jpg");
  assert.equal(a.familyImage("lola"),undefined);
  assert.equal(a.windowImage("lola"),undefined);
  assert.equal(a.nextFamily(),"fridge","a missing image leaves the small receipt playable");
  disk.delete("cdmx-azul-v1-reserved");
  assert.equal(a.visit().count,0);
  assert.equal(a.nextFamily(),"bus");
});

await test("a blocked tab keeps both photos and progress locally until access returns", async t => {
  const store = origin(t), a = await tab();
  reserve(a);
  assert(a.blue.booking().reserved);
  const before = new Map(store.disk);
  store.blocked=true;
  assert(a.chooseVisit("tere"));
  assert(a.keepWindow("tere",first));
  a.arriveAt("tere"); assert(a.give("tere",1));
  assert(a.keepFamily("tere",second,"wave"));
  assert(a.visitTemporary());
  assert.equal(a.nextFamily(),"fridge");
  assert.equal(a.familyImage("tere"),second);
  assert.deepEqual(store.disk,before);
  const b = await tab();
  assert.equal(b.nextFamily(),"bus");
  store.blocked=false;
  assert(!a.visitTemporary());
  assert.equal(b.nextFamily(),"fridge");
  assert.equal(b.windowImage("tere"),first);
  assert.equal(b.familyImage("tere"),second);
});

await test("photo quota and switching tabs cannot send a receipt to the wrong contact", async t => {
  const store = origin(t), a = await tab();
  reserve(a);
  const b = await tab();
  a.chooseVisit("lola"); b.chooseVisit("vera");
  for (const part of ["family-lola","window-lola"]) store.deny.add(prefix+part);
  a.arriveAt("lola"); assert(a.give("lola",0));
  assert(a.keepWindow("lola",first));
  assert(a.keepFamily("lola",second,"hug"));
  assert(a.visitTemporary());
  assert.equal(b.nextFamily(),"cab");
  assert.equal(b.visit().count,1);
  assert(!b.visit().trips.vera.arrived);
  assert.equal(b.familyImage("lola"),undefined);
  assert.equal(b.windowImage("lola"),undefined);
  store.deny.clear();
  assert(!a.visitTemporary());
  assert.equal(b.windowImage("lola"),first);
  assert.equal(b.familyImage("lola"),second);
});

await test("an older tab retrying an arrival cannot erase a newer portrait", async t => {
  const store = origin(t), a = await tab();
  reserve(a); a.chooseVisit("vera");
  const b = await tab();
  store.deny.add(prefix+"vera");
  a.arriveAt("vera");
  assert(a.visitTemporary());
  store.deny.clear();
  b.arriveAt("vera"); b.give("vera",1); b.keepFamily("vera",second,"wave");
  assert.equal(b.nextFamily(),"fridge");
  assert(!a.visitTemporary());
  assert.equal(b.nextFamily(),"fridge");
  assert.equal(b.familyImage("vera"),second);
});

await test("an out-of-space tab cannot replace another tab’s retake in the same pose", async t => {
  const store = origin(t), a = await tab();
  reserve(a); a.chooseVisit("tere"); a.arriveAt("tere"); a.give("tere",0);
  const b = await tab();
  store.deny.add(prefix+"family-tere"); store.deny.add(prefix+"window-tere");
  assert(a.keepFamily("tere",first,"hug"));
  assert(a.keepWindow("tere",first));
  assert(a.visitTemporary());
  store.deny.clear();
  assert(b.keepFamily("tere",second,"hug"));
  assert(b.keepWindow("tere",second));
  assert(!a.visitTemporary());
  for (const session of [a,b,await tab()]) {
    assert.equal(session.familyImage("tere"),second);
    assert.equal(session.windowImage("tere"),second);
    assert.equal(session.visit().count,1);
  }
});

// Exercise the live actions published by each scene. A missing shortcut,
// a disabled primary action or a wrongly typed choice fails the flow.
class Canvas extends EventTarget {
  setPointerCapture() {}
  removeEventListener(type,listener,options) {
    // Node 22 requires a capture object when removing a capture listener.
    super.removeEventListener(type,listener,options===true ? {capture:true} : options);
  }
}
function desk(lang="es") {
  const snapshot = {segment:0, progressM:0, remainingM:1400, route:{points:[{x:1,z:0},{x:0,z:0}]}};
  const nav = {
    snapshot, update(){},
    setDestination(place) { snapshot.destination=place; },
    clearRoute() { delete snapshot.destination; },
  };
  const g = {
    lang, paused:false, speed:0, focus:{}, input:{x:0,y:0,gas:0}, mounts:0, photo:first,
    renderer:{domElement:new Canvas()},
    mountTaxi(mark) {
      this.focus={x:mark.x,z:mark.z};
      this.heading=mark.heading;
      this.mounts++;
      return true;
    },
  };
  const ui = {
    root:{dataset:{}},line(s){this.speech=s},hint(s){this.note=s},status(){},selected(){},
    draw(screen) { this.screen=screen; this.enabled=true; },
    primary(label,enabled=true) { this.enabled=enabled; },
    press(scene,keys) {
      for (const key of keys) {
        const choices = [...this.screen.buttons,...(this.screen.choices??[])];
        const btn = choices.find(b=>b.key===key);
        assert(btn, "missing " + key + " in " + this.screen.stage);
        if (!btn.strong || this.enabled) scene.act(btn.action,btn.value);
      }
    },
  };
  const transitions=[];
  return {
    g,nav,ui,transitions,host:{fleet:{kinds:{},cars:new Set()},clear(){},completed:()=>new Set()},
    sound:{prop(){},click(){},message(){}}, text:(es,en)=>g.lang==="es" ? es : en,
    begin:(id,jump)=>transitions.push([id,jump]), end:()=>transitions.push(["roam"]),
  };
}

for (const job of ["taxi","studio","lola"]) {
  await test(job + " starts on a buffered tap or reverse but ignores a stationary press and a bump", async t => {
    origin(t);
    const a=await tab(), {drive}=await a.load("../drive/driving");
    const {createCab}=await a.load("visita/cab"), {createCourier}=await a.load("portfolio/courier");
    const {locations}=await a.load("portfolio/locations");
    const taxi=job==="taxi", dt=1/15;
    for (const reverse of [false,true]) {
      const c=desk(), {g,nav,host}=c;
      g.mountMoto=g.mountTaxi;
      g.focus={...locations[job==="studio"?"tere":"vera"]};
      host.cancelGlide=()=>{};
      const ride=taxi ? createCab(c,"vera",nav,()=>{}) : createCourier(g,nav,host,job,()=>{},assert.fail);
      if (!taxi) ride.begin();
      const started=()=>taxi ? c.ride.started : g.parcel.underway;
      drive.peakThrottle=.55;
      ride.update(dt);
      assert(!started(),"pressed while stationary");
      drive.peakThrottle=0;
      g.speed=2;
      ride.update(dt);
      assert(!started(),"rolling without throttle");
      g.input.brake=1;
      ride.update(dt);
      assert(!started(),"braking a rolling vehicle is not reverse");
      g.input.brake=0;
      if (job==="studio") assert.equal(g.parcel.clock,360);

      // A complete press and release fits between 15 Hz frames. Only the
      // fixed-step telemetry remembers it by the time the scene runs.
      g.speed=taxi ? .093 : .156;
      drive.reversing=reverse;
      drive.peakThrottle=reverse ? 0 : .55;
      ride.update(dt);
      assert(started(),reverse ? "backed out" : "tapped gas");
      if (job==="studio") assert.equal(g.parcel.clock,360-dt);
      drive.peakThrottle=0;
      drive.reversing=false;
      g.speed=0;
      for (let i=0;i<48;i++) ride.update(dt);
      assert(!(taxi ? c.ride : g.parcel).stuck,"no recovery message at a normal stop");
      g.input.gas=1;
      for (let i=0;i<48;i++) ride.update(dt);
      assert((taxi ? c.ride : g.parcel).stuck,"recovery available if the gas cannot move us");
      ride.dispose();
    }
  });
}

await test("the luggage clue, selected print and taxi completion all refer to the same visit", async t => {
  origin(t);
  const a = await tab(), c = desk(), {g,ui,nav} = c;
  reserve(a);
  const {createBus} = await a.load("visita/bus");
  const {createCab} = await a.load("visita/cab");
  const {pickup,stops} = await a.load("visita/info");
  const chosen=[];
  const bus = createBus(c,id=>{ chosen.push(id); a.chooseVisit(id); });
  ui.press(bus,"EAD");
  assert.equal(ui.root.dataset.bus,"luggage","both wrong bags are retryable");
  assert.equal(a.visit().current,undefined);
  ui.press(bus,"S");
  assert.equal(ui.root.dataset.bus,"prints");
  assert.equal(ui.screen.choices[0].value,"lola","the print in the window comes first");
  ui.press(bus,ui.screen.choices.find(b=>b.value==="vera").key);
  g.lang="en"; bus.update(.02);
  ui.press(bus,"EE");
  assert.deepEqual(chosen,["vera"]);
  bus.dispose();
  assert.equal(a.nextFamily(),"cab");

  const cab = createCab(c,"vera",nav,()=>{});
  assert.equal(cab.driving(),true);
  assert.equal(g.focus.x,pickup.x);
  assert.equal(g.focus.z,pickup.z);
  assert.equal(nav.snapshot.destination.id,"story-foto-taxi-vera");
  assert(c.host.fleet.held);
  g.speed=2; cab.update(.02);
  assert(!c.ride.started,"rolling alone is not intentional acceleration");
  g.input.gas=1; cab.update(.02);
  assert(c.ride.started);
  assert.equal(cab.hotkey("KeyR"),false);
  cab.update(.02);
  assert.equal(g.missionDrive.kind,"taxi");
  assert.equal(g.taxiGuide,undefined);
  cab.hotkey("KeyE");
  g.paused=true;
  cab.afterRender(); cab.skipRide();
  assert.equal(a.windowImage("vera"),undefined);
  assert.equal(a.nextFamily(),"cab");
  g.paused=false; cab.afterRender();
  assert.equal(a.windowImage("vera"),first);
  g.photo=second; cab.hotkey("KeyE"); cab.afterRender();
  assert.equal(a.windowImage("vera"),first,"the shutter has a cooldown");
  nav.clearRoute(); g.speed=0;
  for (let i=0;i<41;i++) cab.update(.1);
  assert.equal(nav.snapshot.destination.id,"story-foto-taxi-vera");
  assert(c.ride.stuck);
  cab.hotkey("KeyZ"); cab.hotkey("KeyZ");
  assert.equal(g.mounts,2,"a recovery has its own cooldown");
  g.focus={...stops.vera}; g.speed=8;
  cab.update(.02); cab.hotkey("KeyE");
  assert(!g.taxiGuide,"the driver controls the final approach");
  assert.deepEqual(c.transitions,[],"brake before introducing Mom");
  g.speed=0; cab.update(.02); cab.hotkey("KeyE");
  assert.deepEqual(c.transitions,[["friend",true]]);
  assert.equal(a.nextFamily(),"friend");
  cab.dispose();
  assert(!c.host.fleet.held); assert(!nav.snapshot.destination);
  assert.equal(g.missionDrive,undefined);
  cab.skipRide(); assert.equal(c.transitions.length,1);
});

await test("Mom waits out the light, keeps her story and only mentions the queue once", async t => {
  origin(t);
  const a=await tab(), {createCab}=await a.load("visita/cab");
  for (const [id,clue] of [["vera","atole"],["lola","Ángel"],["tere","estreno"]]) {
    const c=desk(), {g,nav}=c, gps=nav.snapshot;
    gps.remainingM=3000;
    const ride=createCab(c,id,nav,()=>{});
    const tick=n=>{ for (let i=0;i<n;i++) ride.update(.1); };
    g.input.gas=1; g.speed=5; tick(100);
    g.speed=0; tick(25);
    g.input.gas=0; tick(65);
    assert(!c.ride.line,"pressing the gas doesn't count toward seven seconds in traffic");
    g.speed=5; g.input.gas=1;
    gps.remainingM=130;
    tick(1);
    const story=c.ride.line;
    assert(story);
    g.speed=0; g.input.gas=0;
    tick(72);
    assert.equal(c.ride.line,story,"the anecdote keeps its full eight seconds");
    gps.remainingM=3000; tick(10);
    assert(c.ride.line.includes(clue),id+" has a personal aside");
    g.lang="en"; tick(1);
    assert.match(c.ride.line,/Traffic|line will move/);
    tick(168);
    assert(!c.ride.stuck && !c.ride.line,"25 seconds of amber and red are normal");
    g.input.gas=1; tick(5);
    assert(!c.ride.stuck,"no prompt while the queue starts rolling");
    g.speed=4; tick(10);
    g.input.gas=0; g.speed=0; tick(80);
    assert(!c.ride.line,"no repeat at the next light");
    g.input.gas=1; tick(32);
    assert(c.ride.stuck,"a persistent blockage still offers recenter");
    ride.dispose();
  }
});

await test("a six-minute ride keeps the bakery story in order and remembers the window photo",async t=>{
  origin(t);
  const a=await tab(),{createCab}=await a.load("visita/cab"),{memories}=await a.load("visita/stories");
  reserve(a);a.chooseVisit("vera");
  // Rounded elapsed seconds and remaining metres from the original Lafragua
  // to Orizaba playthrough in clear42. Equal distances are red lights.
  const trace=[[0,2983],[32,2637],[58,2200],[91,1760],[97,1724],[118,1724],[141,1562],[166,1562],
    [185,1377],[196,1377],[213,1260],[232,1120],[269,967],[277,967],[298,830],[340,355],[380,12]];
  for(const [hz,lang,shot] of [[15,"es","none"],[60,"en","now"],[24,"es","prior"]]){
    const c=desk(lang),{g,nav}=c, ride=createCab(c,"vera",nav,()=>{}),gps=nav.snapshot;
    const heard=[],script=memories.vera.map(m=>m.message[lang]);
    let previous="";
    g.input.gas=1;
    for(let i=1;i<trace.length;i++){
      const [time,ahead]=trace[i-1],[end,after]=trace[i];
      g.speed=(ahead-after)/(end-time);g.input.gas=g.speed?1:0;
      for(let frame=time*hz;frame<end*hz;frame++){
        const at=frame/hz;
        gps.remainingM=ahead-g.speed*(at-time);
        if(shot==="now"&&at===43){ride.hotkey("KeyE");ride.afterRender();}
        ride.update(1/hz);
        const text=c.ride.line;
        if(text&&text!==previous)heard.push({text,at,remaining:gps.remainingM});
        previous=text;
      }
    }
    const lines=heard.map(m=>m.text);
    assert.deepEqual(lines.filter(text=>script.includes(text)),script);
    assert(lines.some(s=>/segunda concha|dunked the second/.test(s)));
    assert.equal(lines.filter(s=>/ventanilla|Through My Window/.test(s)).length,shot==="none"?0:1);
    assert.equal(lines.filter(s=>/Me dormí|I slept/.test(s)).length,shot==="none"?1:0);
    if(shot==="prior")assert.match(lines[0],/del otro viaje/);
    assert.equal(heard.at(-1).text,script.at(-1));
    assert(heard.at(-1).remaining<=355,"save the recipe swap for the approach");
    assert(heard.find(m=>m.text===script[3]).remaining>1260,"a long light can advance the story");
    for(let i=1;i<heard.length;i++)assert(heard[i].at-heard[i-1].at<70,"long silence after "+heard[i-1].text);
    assert(!c.ride.stuck);
    ride.dispose();
  }
});

await test("clear roads keep the short tellings, even after pausing or losing navigation",async t=>{
  origin(t);
  const a=await tab(),{createCab}=await a.load("visita/cab"),{memories}=await a.load("visita/stories");
  for(const [id,distance] of [["vera",2983],["lola",1800],["tere",1450]]){
    const c=desk("en"),{g,nav}=c,ride=createCab(c,id,nav,()=>{}),gps=nav.snapshot;
    const lines=[],road=gps.route;
    let last="";
    g.input.gas=1;g.speed=16;
    for(let step=0;step*.8<distance;step++){
      gps.remainingM=distance-step*.8;
      if(step===460){
        g.paused=true;
        for(let n=0;n<500;n++)ride.update(.05);
        g.paused=false;gps.route=undefined;
        ride.update(.05);
        gps.route=road;
      }
      ride.update(.05);
      if(c.ride.line&&c.ride.line!==last)lines.push(c.ride.line);
      last=c.ride.line;
    }
    assert.deepEqual(lines.slice(1),memories[id].map(m=>m.message.en));
    ride.dispose();
  }
});

await test("Lola’s balloon and Memo’s wink only return after their setups on long rides",async t=>{
  origin(t);
  const a=await tab(),{cabStory,memories}=await a.load("visita/stories");
  for(const [id,clue] of [["lola","hold still"],["tere","wink"]]){
    const story=cabStory(id,false),route=memories[id];
    let hold=7;
    const heard=[];
    function travel(seconds,m,queued=false){
      for(let frame=0;frame<seconds*20;frame++){
        const beat=story.tick(.05,m,queued?frame/20:0,(hold-=.05)>0);
        if(beat){heard.push(beat.message.en);hold=beat.seconds??8;}
      }
    }
    travel(15,route[0].remaining+200);
    for(let i=0;i<3;i++)travel(35,route[i].remaining-10);
    assert.deepEqual(heard,route.slice(0,3).map(m=>m.message.en));
    travel(10,route[2].remaining-10);
    assert(heard.at(-1).includes(clue));
    // A missed turn and a long light must not repeat a setup or bring the
    // closing line forward before we are on the approach again.
    travel(25,route[1].remaining,true);
    travel(20,route[3].remaining+5,true);
    assert.equal(heard.length,5);
    travel(20,route[3].remaining-1);
    assert.equal(heard.at(-1),route[3].message.en);
    assert.equal(heard.length,6);
  }
});

await test("a canceled taxi cannot save a delayed window shot and a deliberate skip is separate", async t => {
  origin(t);
  const a = await tab(), c = desk();
  reserve(a); a.chooseVisit("tere");
  const {createCab} = await a.load("visita/cab");
  const canceled = createCab(c,"tere",c.nav,()=>{});
  canceled.hotkey("KeyE");
  canceled.dispose(); canceled.afterRender();
  assert.equal(a.windowImage("tere"),undefined);
  assert.equal(a.nextFamily(),"cab");
  const another = createCab(c,"tere",c.nav,()=>{});
  another.skipRide();
  assert.equal(a.nextFamily(),"friend");
  assert.equal(a.visit().count,0);
  another.dispose();
});

for (const [id,keys,assisted] of [
  ["vera","WWWWEADAE","RERE"],
  ["lola","AWDE","RE"],
  ["tere","AAAADDDDDDDE","RRE"],
]) {
  await test(id + " supports both keepsakes, both portraits, replay, assistance and a canceled timer", async t => {
    origin(t);
    const a = await tab();
    reserve(a); a.chooseVisit(id); a.arriveAt(id);
    const {createFriend} = await a.load("visita/friend");
    const {createFamily} = await a.load("visita/family");
    for (const gift of [0,1]) {
      const c = desk(gift ? "en" : "es"), {g,ui} = c;
      const friend = createFriend(c,id);
      if (id==="vera") {
        ui.press(friend,"E");
        assert.equal(ui.root.dataset.friend,"pour","an empty jar cannot advance");
      }
      ui.press(friend,gift ? assisted : keys);
      assert.equal(ui.root.dataset.friend,"gift");
      ui.press(friend,gift ? "AD" : "DA");
      g.lang=gift ? "es" : "en";
      friend.update(.02);
      assert.equal(c.preview,gift);
      assert.equal(a.visit().trips[id].gift,gift ? 0 : undefined,"preview is not a commit");
      ui.press(friend,"EE");
      assert.deepEqual(c.transitions,[["family",true]]);
      assert.equal(a.visit().trips[id].gift,gift);
      friend.dispose();

      const family = createFamily(c,id);
      family.update(.02);
      ui.press(family,gift ? "BE" : "ZE");
      assert.equal(ui.screen.stage,"family-timer");
      family.update(1); ui.press(family,"R"); family.afterRender();
      assert.equal(a.familyImage(id),gift ? first : undefined);
      ui.press(family,"E");
      g.photo=gift ? second : first;
      family.update(3.1);
      assert.equal(a.familyImage(id),gift ? first : undefined,"capture waits for render");
      family.afterRender();
      assert.equal(ui.screen.stage,"family-print");
      ui.press(family,"E");
      assert.deepEqual(c.transitions[1],["fridge",true]);
      assert.equal(a.visit().trips[id].pose,gift ? "wave" : "hug");
      assert.equal(a.familyImage(id),g.photo);
      assert.equal(a.visit().count,1);
      family.dispose();

      const replay = createFriend(c,id);
      ui.press(replay,assisted + (gift ? "A" : "D") + "Q");
      replay.dispose();
      assert.deepEqual(c.transitions[2],["roam"]);
      assert.equal(a.visit().trips[id].gift,gift);
      assert.equal(a.familyImage(id),g.photo);
    }
  });
}

await test("Tere remembers the film delivery independently of the wedding, even after skipping the drive", async t => {
  origin(t);
  const a = await tab();
  reserve(a); a.chooseVisit("tere"); a.arriveAt("tere");
  const wallet = await a.load("portfolio/wallet");
  const {createFriend} = await a.load("visita/friend");
  for (const bonus of [false,true]) {
    assert.equal(wallet.earn("film",bonus).wallet.rides.film.bonus,bonus);
    for (const wedding of [false,true]) {
      const c = desk(wedding ? "es" : "en"), {ui} = c;
      c.host.completed=()=>new Set(wedding ? ["taxi"] : []);
      const scene=createFriend(c,"tere");
      assert.equal(ui.speech.includes("Foto Roma"),bonus);
      ui.press(scene,"R");
      assert.equal(/boda|wedding/.test(ui.speech),wedding);
      assert.equal(/mamá|Mom/.test(ui.note),bonus);
      ui.press(scene,"R");
      assert.match(ui.speech,/espejo|mirror/);
      assert.equal(/Mucho gusto|pleasure to meet/.test(ui.note),bonus);
      ui.press(scene,"EDE");
      assert.match(ui.screen.text,/Memo/);
      scene.dispose();
    }
  }
});

await test("a missing portrait actor offers retry and skip only after nine seconds of active play", async t => {
  origin(t);
  const a = await tab();
  reserve(a); a.chooseVisit("vera"); a.arriveAt("vera"); a.give("vera",0);
  const {createFamily} = await a.load("visita/family");
  for (const path of ["retry","late actor","skip"]) {
    const c = desk(), {g,ui} = c;
    c.actorsReady=false;
    const family = createFamily(c,"vera");
    const canSkip = () => ui.screen.buttons.some(b=>b.action==="extra");
    g.paused=true; family.update(12); g.paused=false;
    family.update(8.95);
    assert(!ui.enabled); assert(!canSkip());
    family.act("extra");
    assert.equal(a.nextFamily(),"family");
    family.update(.1);
    assert(ui.enabled); assert(canSkip());
    if (path==="retry") {
      ui.press(family,"E");
      assert.deepEqual(c.transitions,[["family",true]]);
    } else if (path==="late actor") {
      c.actorsReady=true; family.update(.02);
      assert(!canSkip());
      ui.press(family,"E");
      assert.equal(ui.screen.stage,"family-timer");
    } else {
      ui.press(family,"BR");
      assert.deepEqual(c.transitions,[["fridge",true]]);
      assert.equal(a.visit().trips.vera.pose,"wave");
      assert.equal(a.familyImage("vera"),undefined);
      assert.equal(a.nextFamily(),"fridge");
    }
    family.dispose();
  }
});

await test("a failed camera can still mark a pose after a gift, without a fake print", async t => {
  origin(t);
  const a = await tab(), c = desk();
  reserve(a); a.chooseVisit("lola"); a.arriveAt("lola");
  assert(!a.rememberPose("lola","hug"));
  assert(a.give("lola",1)); assert(!a.rememberPose("lola","unknown"));
  const {createFamily} = await a.load("visita/family");
  c.g.photo=undefined;
  const family = createFamily(c,"lola");
  family.update(.02); c.ui.press(family,"BE");
  family.update(3.1); family.afterRender();
  assert.equal(a.nextFamily(),"family");
  c.ui.press(family,"R");
  assert.equal(a.nextFamily(),"fridge");
  assert.equal(a.familyImage("lola"),undefined);
  assert.equal(a.visit().trips.lola.pose,"wave");
  family.dispose();
});

await test("pointer strokes can mix with keys, reverse direction and cross clues in a single flick", async t => {
  origin(t);
  const a = await tab(), c = desk(), {ui,g} = c;
  reserve(a);
  const {createFriend} = await a.load("visita/friend");
  for (const [key,value] of [["innerWidth",390],["innerHeight",844]]) {
    const previous = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{
      if (previous) Object.defineProperty(globalThis,key,previous);
      else delete globalThis[key];
    });
  }
  const canvas = g.renderer.domElement;
  function swipe(dx,dy) {
    for (const type of ["pointerdown","pointermove","pointerup"]) {
      const origin=type==="pointerdown";
      canvas.dispatchEvent(Object.assign(new Event(type),{
        pointerId:1,clientX:origin ? 160 : 160+dx,clientY:origin ? 340 : 340-dy,
      }));
    }
  }
  for (const id of a.book.prints) {
    a.chooseVisit(id); a.arriveAt(id);
    const scene=createFriend(c,id);
    if (id==="vera") {
      // Halfway between two keyboard increments after a short touch drag.
      swipe(0,46.5);
      assert(!ui.enabled);
      ui.press(scene,"W");
      assert(ui.enabled);
      ui.press(scene,"E");
      swipe(-72,0); swipe(62,0); swipe(-50,0);
    } else if (id==="lola") {
      swipe(75,0); swipe(-60,0); ui.press(scene,"W"); swipe(68,0);
    } else {
      swipe(-135,0); swipe(176,0);
    }
    ui.press(scene,"E");
    assert.equal(ui.root.dataset.friend,"gift");
    scene.dispose();
    assert.equal(a.nextFamily(),"friend");
  }
});

hooks.deregister();
