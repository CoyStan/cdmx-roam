// node scripts/test-aguas.mjs
// Real pull model, street measurements and ledgers. Separate module instances
// stand in for tabs sharing one origin. No renderer, DOM or files written.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { after, test } from "node:test";
import { transformSync } from "rolldown/utils";

const src=new URL("../src/",import.meta.url);
const hooks=registerHooks({
  resolve(id,ctx,next) {
    if (!id.startsWith(".") || !ctx.parentURL?.startsWith(src.href)) return next(id,ctx);
    const url=new URL(id.endsWith(".ts")?id:id+".ts",ctx.parentURL);
    url.search=new URL(ctx.parentURL).search;
    return {url:url.href,shortCircuit:true};
  },
  load(url,ctx,next) {
    if (!url.startsWith(src.href)) return next(url,ctx);
    const file=new URL(url);
    const source=transformSync(file.pathname,readFileSync(file,"utf8")).code;
    return {format:"module",shortCircuit:true,source};
  },
});
after(()=>hooks.deregister());
const load=(path,tab=0)=>import(new URL("turno/"+path+".ts?tab="+tab,src));
const {pull,rollSeconds}=await load("aguas/pull");
const {spots,tarp}=await load("aguas/site");
const rates=[15,24,30,50,60,90,120], tables=[0,1,2];
const taps={left:[-.09,0],right:[.09,0],up:[0,.145],down:[0,-.145]};
const zAt=(table,run)=>spots[table]+tarp.reach*(2*run-1);

// Drive the same physical corner that the two hands grasp. Check clearance
// in metres, independently of any progress thresholds in the controls.
function rig(table,hz,guided=false) {
  const {state:s,shift,tick,assist}=pull(table,guided);
  const dt=1/hz, label="stall "+(table+1)+" at "+hz+" Hz";
  const cues=new Set();
  let time=0, nextTap=0, crossed=0;
  function frame(step=dt) {
    const before=s.run, x=s.sway, y=s.level, clean=s.clean;
    tick(step);
    time+=step;
    assert.ok(s.run>=before && s.run<=1,label+" moved backwards or ran off the counter");
    assert.ok(Math.abs(s.sway)<=.38 && s.level>=.995 && s.level<=1.75,label+" hands left reach");
    assert.ok(Math.abs(s.gust)<=1 && Math.abs(s.wind)<=1,label+" invalid wind");
    if (!clean) assert(!s.clean,label+" reset the score in mid-pull");
    if (!s.hooked) assert.ok(s.run-before<=step/rollSeconds[table]+1e-8,label+" skipped ahead");
    const distance=Math.hypot(s.sway-x,s.level-y);
    // An abrupt drag can change the target by a metre. Hands still ease
    // toward it. Only the final few centimetres may snap into the eyelets.
    assert.ok(distance<=(s.hooked?.095:9*step)+1e-6,label+" discontinuous hand placement");
    const z=zAt(table,s.run);
    if (table===1 && Math.abs(z-7.20)<=.24) {
      crossed++;
      assert.ok(s.level>=1.44,label+" struck the tall display at "+z);
    }
    if (table===2 && Math.abs(z-11.60)<=.09) {
      crossed++;
      assert.ok(s.level<=1.17 && Math.abs(s.sway)<=.04,label+" struck the hood at "+z);
    }
  }
  function keys(interval=.34) {
    if (time<nextTap || !taps[s.ask]) return;
    cues.add(s.ask);
    shift(...taps[s.ask]);
    nextTap=time+interval;
  }
  function finish(control=()=>{}) {
    for (let i=0;i<hz*22 && !s.hooked;i++) {
      control();
      frame();
    }
    assert.ok(s.hooked,label+" stalled on "+s.ask+" at "+s.run);
    assert.deepEqual([s.run,s.sway,s.level,s.paused],[1,0,tarp.height,false],label);
    if (table!==0) assert(crossed>=6,label+" skipped the obstacle");
    const copy={...s};
    shift(.5,-.6); assist(); tick(2);
    assert.deepEqual(s,copy,label+" moved after fastening");
  }
  return {s,assist,shift,frame,keys,finish,cues,dt,label};
}

for (const table of tables) {
  test("stall "+(table+1)+" can be fastened cleanly using only the prompted direction taps",()=>{
    for (const hz of rates) for (const interval of [.24,.34,.5]) {
      const r=rig(table,hz);
      r.finish(()=>r.keys(interval));
      assert.ok(r.s.clean && !r.s.snag && !r.s.guided,r.label);
      assert(r.cues.has(table===0?"left":"right"),r.label);
      if (table!==0) assert(r.cues.has("up") && r.cues.has("down"),r.label);
      if (table===2) assert(r.cues.has("left"),"the gust should reverse at the last stall");
    }
  });

  test("stall "+(table+1)+" takes gradual drags and automatic assistance at 15–120 Hz",()=>{
    for (const hz of rates) {
      const hand=rig(table,hz), {s}=hand;
      hand.finish(()=>{
        const height=table===1 && s.run<.62 ? 1.50 : table===2 && s.run<.53 ? 1.09 : tarp.height;
        hand.shift(s.sway*hand.dt*5,(height-s.level)*hand.dt*5);
      });
      assert(s.clean && !s.guided,hand.label);
      const auto=rig(table,hz,true);
      auto.finish(()=>auto.shift(1,-1));
      assert(!auto.s.clean && !auto.s.snag && auto.s.guided,auto.label);
    }
  });

  test("stall "+(table+1)+" waits without input, then allows either kind of recovery",()=>{
    for (const hz of rates) for (const help of [false,true]) {
      const r=rig(table,hz), {s}=r;
      for (let i=0;i<14*hz;i++) r.frame();
      assert.ok(s.paused && !s.hooked && !s.clean && s.snag,r.label);
      assert(taps[s.ask],r.label+" gave no way to recover");
      const stopped=s.run;
      if (table===0) assert(stopped>.9 && stopped<1);
      if (table===1) assert(zAt(table,stopped)<7.2-.24);
      if (table===2) assert(zAt(table,stopped)<11.6-.16);
      for (let i=0;i<hz;i++) r.frame();
      assert.equal(s.run,stopped);
      if (help) r.assist();
      r.finish(()=>{ if (!help) r.keys(); });
      assert(!s.clean && s.snag,r.label);
    }
  });
}

test("assistance can hand back to manual taps on either side of each obstacle and the final gust",()=>{
  for (const table of tables) for (const hz of [15,60,120]) {
    for (const at of [.01,.18,.29,.32,.36,.4,.56,.65,.8,.95]) {
      const r=rig(table,hz,true);
      r.finish(()=>{
        if (r.s.run>=at && r.s.guided) r.assist();
        if (!r.s.guided) r.keys();
      });
      assert(!r.s.clean && !r.s.guided,r.label);
    }
  }
});

test("switching from a diagonal drag to taps at the tall bin cannot strand the player in an up/down loop",()=>{
  for (const hz of rates) {
    const r=rig(1,hz);
    // The first tap lifts the handles above the bin but slightly past the
    // ideal height. The remaining obstacle is the sideways displacement.
    r.shift(-.35,.35);
    for (let i=0;i<5*hz;i++) r.frame();
    assert(r.s.paused && r.s.snag);
    r.finish(()=>r.keys(.45));
    assert(r.cues.has("right") && !r.s.clean && !r.s.guided,r.label);
  }
});

test("a conflicting drag just after gaining clearance cannot jam the leading edge into a book or beam",()=>{
  for (const hz of rates) for (const table of [1,2]) for (const direction of [-1,1]) {
    const r=rig(table,hz,true);
    let pulled=false;
    r.finish(()=>{
      const z=zAt(table,r.s.run);
      const inside=table===1 ? z>6.83 && z<7.51 : z>11.31 && z<11.74;
      if (inside===r.s.guided) r.assist();
      if (inside) { r.shift(direction*2,table===1?-2:2); pulled=true; }
    });
    assert(pulled && r.s.guided);
  }
});

test("a suspended frame cannot clear a gate, consume a snag timeout or move unfiltered hands",()=>{
  for (const table of tables) {
    const r=rig(table,60), {s}=r;
    const before={...s};
    r.frame(0);
    assert.deepEqual(s,before);
    for (const duration of [-1,NaN,-Infinity]) {
      const a=pull(table);
      a.tick(duration);
      assert.deepEqual(a.state,before);
    }
    r.shift(NaN,1); r.shift(-1,Infinity);
    const reference=pull(table);
    reference.tick(1/60); r.frame();
    assert.deepEqual(s,reference.state);
    const old=s.run;
    r.frame(600);
    assert.ok(s.run-old<=.084/rollSeconds[table]);
    for (let i=0;i<900 && !s.paused;i++) r.frame();
    assert(s.paused && !s.snag && s.clean);
    const waiting=s.run;
    r.frame(600);
    assert.equal(s.run,waiting);
    assert(!s.snag && s.clean);
    r.assist();
    r.finish();
  }
});

const prefix="cdmx-aguas-v1-", crate=prefix+"crate", clean=prefix+"clean", sunday=prefix+"sunday";
const shift="cdmx-turno-v1", book="cdmx-fotoroma-v1";
const print="data:image/jpeg;base64,/9j/2Q==";
let serial=0;
async function tab() {
  const id=++serial;
  const {balance}=await load("portfolio/wallet",id);
  return {...await load("aguas/save",id),...await load("aguas/info",id),balance,
    studio:await load("portfolio/book",id),ride:await load("save",id)};
}
function origin(t,{paid=true,vera=true}={}) {
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const disk=new Map(), writes=[], deny=new Set();
  if (paid) disk.set(shift,JSON.stringify({runs:1,paid:120,bestTip:35}));
  if (vera) disk.set(book,JSON.stringify({pages:{vera:{pick:0,best:true,revision:"old"}}}));
  const storage={
    disk,deny,writes,blocked:false,
    getItem(key) {
      if (this.blocked) throw new DOMException("Unavailable","SecurityError");
      return disk.get(key)??null;
    },
    setItem(key,value) {
      if (this.blocked) throw new DOMException("Unavailable","SecurityError");
      if (deny.has(key)) throw new DOMException("No space","QuotaExceededError");
      writes.push(key);
      disk.set(key,String(value));
    },
  };
  Object.defineProperty(globalThis,"localStorage",{value:storage,configurable:true});
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,"localStorage",previous);
    else delete globalThis.localStorage;
    const allowed=[crate,clean,sunday,book,book+"-vera",shift];
    assert.deepEqual(writes.filter(key=>!allowed.includes(key)),[],"an unrelated ledger changed");
  });
  return storage;
}

test("only a completed shift opens the row, even with a Vera print and a Sunday receipt",async t=>{
  const {disk,writes}=origin(t,{paid:false});
  const a=await tab();
  disk.set(crate,"gold"); disk.set(sunday,"gold");
  for (const raw of ["","{","null",'{"runs":-1}','{"runs":"1"}',
    '{"paid":85,"runs":0,"interrupted":{"leg":2,"elapsed":51}}']) {
    disk.set(shift,raw);
    assert(!a.available("books") && !a.available("sunday") && !a.comic());
    assert(!a.shelter("blue",2) && !a.acceptComic("gold"));
  }
  assert.deepEqual(writes,[]);
  disk.delete(shift);
  a.ride.pay(0,112);
  assert(a.available("books") && a.available("sunday") && a.comic());
  assert.equal(a.balance(),210);
  assert.equal(a.savedCrate(),"gold");
  for (const word of ["books","sunday"]) assert(a.isAguas(word));
  for (const word of ["Books","market","sun","",null]) {
    assert(!a.isAguas(word));
    assert(!a.available(word));
  }
});

test("the saved crate can wait for Vera, and a lost JPEG does not revoke the resulting Sunday",async t=>{
  const {disk}=origin(t,{vera:false});
  const a=await tab();
  a.studio.assign("vera");
  assert(a.available("books") && !a.available("sunday"));
  assert(a.shelter("blue",0));
  assert.equal(a.personalBest(),0);
  assert(!a.acceptComic("blue") && !a.comic());
  const b=await tab();
  assert.equal(b.nextAguas(),"books");
  assert.match(b.aguasLetter("books").es,/Vera/);
  assert.match(b.aguasLetter("books").en,/Vera/);
  assert.equal(b.studio.submit("vera",1,true,print).added,125);
  assert.equal(a.nextAguas(),"sunday");
  assert(a.available("sunday"));
  assert.equal(a.aguasSite("sunday").id,"story-foto-cordoba");
  disk.delete(book+"-vera");
  const c=await tab();
  assert(!c.studio.readPrint("vera"));
  assert(c.available("sunday") && !c.comic());
  assert(c.acceptComic("blue") && c.comic());
  assert.equal(c.balance(),245);
});

test("a malformed receipt, invalid score or orphaned image cannot authorize a Sunday",async t=>{
  const {disk,writes}=origin(t);
  const a=await tab();
  disk.set(clean,"3"); disk.set(sunday,"blue");
  for (const name of ["", "BLUE", "gold ", "false", "1", "__proto__"]) {
    disk.set(crate,name);
    assert.equal(a.savedCrate(),undefined);
    assert.equal(a.personalBest(),0);
    assert(!a.available("sunday") && !a.comic());
    assert(!a.shelter(name,2));
  }
  for (const score of [true,null,undefined,"2",1.1,4,-1,NaN,Infinity]) assert(!a.shelter("gold",score));
  assert.deepEqual(writes,[]);
  disk.set(crate,"gold");
  assert(!a.comic() && !a.acceptComic("blue"));
  for (const score of ["","-1","2.0","02","4","3 ","NaN"]) {
    disk.set(clean,score);
    assert.equal(a.personalBest(),0);
  }
  disk.set(book,JSON.stringify({pages:{vera:{pick:4,revision:"bad"}}}));
  disk.set(book+"-vera","old|"+print);
  assert(!a.available("sunday") && !a.acceptComic("gold"));
  assert.deepEqual(writes,[]);
});

for (const selected of ["blue","gold"]) test(selected+" stays on its original route through assists, a perfect replay and a repeat collection",async t=>{
  const {disk,writes,deny}=origin(t);
  const other=selected==="blue"?"gold":"blue", a=await tab();
  assert(!a.available("sunday") && !a.acceptComic(selected));
  const start=a.balance();
  const cleanCount=help=>tables.filter(i=>{
    const r=rig(i,30,i===help);
    r.finish(()=>r.keys());
    return r.s.clean;
  }).length;
  assert(a.shelter(selected,cleanCount(1)));
  assert.equal(a.personalBest(),2);
  assert(!a.comic() && !a.acceptComic(other));
  assert.equal(a.aguasSite("sunday").id,selected==="blue"?"story-foto-cordoba":"story-foto-domingo");
  assert(a.acceptComic(selected));
  const b=await tab();
  assert(b.comic() && b.shelter(other,cleanCount(-1)));
  assert.equal(b.personalBest(),3);
  assert.equal(b.savedCrate(),selected);
  assert.equal(b.balance(),start);
  const completed=writes.length;
  for (const key of [crate,clean,sunday]) deny.add(key);
  assert(b.shelter(other,1));
  assert(b.acceptComic(selected));
  assert(!b.acceptComic(other));
  assert(!b.suspended(),"acknowledging a printed comic should not start a pending save");
  assert.deepEqual([disk.get(crate),disk.get(clean),disk.get(sunday)],[selected,"3",selected]);
  assert.equal(writes.length,completed);
  assert.equal(a.balance(),start);
});

test("a blocked crate keeps its comic local until both can be committed in order",async t=>{
  const {disk,deny,writes}=origin(t);
  const a=await tab();
  deny.add(crate);
  assert(a.shelter("blue",2) && a.acceptComic("blue"));
  assert(a.comic() && a.suspended());
  assert(!disk.has(crate) && !disk.has(sunday));
  const b=await tab();
  assert(!b.savedCrate() && !b.comic() && !b.available("sunday"));
  assert.equal(b.personalBest(),0);
  deny.clear();
  assert(!a.suspended());
  assert.deepEqual(writes.filter(k=>k!==clean),[crate,sunday]);
  assert(b.comic());
  assert.equal(b.savedCrate(),"blue");
  assert.equal(b.personalBest(),2);
  assert.equal(b.balance(),a.balance());
});

test("an offline choice loses to the first committed crate without leaking its comic to the other route",async t=>{
  const {disk,deny}=origin(t);
  const a=await tab(), b=await tab();
  deny.add(crate); deny.add(clean);
  assert(a.shelter("blue",3) && a.acceptComic("blue"));
  assert(a.suspended() && a.comic());
  assert.equal(a.savedCrate(),"blue");
  assert(!disk.has(sunday));
  deny.clear();
  assert(b.shelter("gold",1));
  assert.equal(b.personalBest(),1);
  assert(!a.suspended());
  assert.equal(a.savedCrate(),"gold");
  assert.equal(b.personalBest(),3);
  assert(!a.comic() && !b.comic());
  assert(!disk.has(sunday));
  assert(!a.acceptComic("blue"));
  assert(a.acceptComic("gold") && b.comic());
  assert.equal(a.aguasSite("sunday").id,"story-foto-domingo");
  assert.equal(a.balance(),245);
});

test("a stale score and comic cannot downgrade the route and higher score already committed elsewhere",async t=>{
  const {disk,deny,writes}=origin(t);
  const a=await tab(), b=await tab();
  deny.add(crate); deny.add(clean);
  assert(a.shelter("gold",1) && a.acceptComic("gold"));
  assert(a.suspended() && a.comic());
  deny.clear();
  assert(b.shelter("blue",3) && b.acceptComic("blue"));
  const committed=writes.length;
  assert(!a.suspended());
  assert.equal(a.savedCrate(),"blue");
  assert.equal(a.personalBest(),3);
  assert(a.comic());
  assert.equal(writes.length,committed);
  assert.equal(disk.get(sunday),"blue");
  assert.equal(a.balance(),b.balance());
});

test("a quota failure on Sunday only keeps the story and personal best on reload",async t=>{
  const {disk,deny,writes}=origin(t);
  const a=await tab();
  assert(a.shelter("gold",2));
  deny.add(sunday);
  assert(a.acceptComic("gold") && a.suspended() && a.comic());
  assert(!disk.has(sunday));
  const b=await tab();
  assert.equal(b.nextAguas(),"sunday");
  assert.equal(b.personalBest(),2);
  assert(!b.comic());
  assert(!b.acceptComic("blue"));
  deny.clear();
  assert(b.acceptComic("gold"));
  const count=writes.length;
  deny.add(sunday);
  assert(!a.suspended() && a.comic());
  assert.equal(writes.length,count);
  assert.equal(a.balance(),245);
});

test("a private session retains progress and merges its best result after storage is restored",async t=>{
  const s=origin(t), a=await tab();
  assert(a.available("books"));
  assert.equal(a.balance(),245);
  s.blocked=true;
  assert(a.shelter("blue",0));
  assert(a.shelter("gold",2));
  assert(a.shelter("blue",1));
  assert.equal(a.savedCrate(),"blue");
  assert.equal(a.personalBest(),2);
  assert(!a.acceptComic("gold") && a.acceptComic("blue") && a.comic());
  assert(a.suspended());
  assert.equal(a.balance(),245);
  assert.deepEqual(s.writes,[]);
  s.blocked=false;
  assert(!a.suspended());
  const b=await tab();
  assert(b.comic());
  assert.equal(b.savedCrate(),"blue");
  assert.equal(b.personalBest(),2);
  assert.equal(b.balance(),245);
});
