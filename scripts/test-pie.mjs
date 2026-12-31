// node scripts/test-pie.mjs
// Fresh TS module instances represent tabs sharing one storage origin. The
// chapter ledgers, wallet, story routing, negatives, ray picking and 3D viewer
// are real. No browser, renderer, disk writes or image downloads are needed.
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { after, test } from "node:test";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { transformSync } from "rolldown/utils";

const src=new URL("../src/",import.meta.url);
const doubles={
  "turno/visita/mom.ts":"export const createMom=g=>g.mom",
  "turno/pie/dancers.ts":"export const createDancers=({g})=>g.cast",
  "turno/camera.ts":"export function capture(g){g.captures++;return g.image}",
};
const hooks=registerHooks({
  resolve(id,ctx,next) {
    if (!id.startsWith(".") || !ctx.parentURL?.startsWith(src.href)) return next(id,ctx);
    const url=new URL(/\.(ts|css)$/.test(id)?id:id+".ts",ctx.parentURL);
    url.search=new URL(ctx.parentURL).search;
    return {url:url.href,shortCircuit:true};
  },
  load(url,ctx,next) {
    if (!url.startsWith(src.href)) return next(url,ctx);
    const file=new URL(url), path=file.pathname.slice(src.pathname.length);
    const source=path.endsWith(".css") ? "" : doubles[path] ??
      transformSync(file.pathname,readFileSync(file,"utf8").replaceAll("import.meta.env.BASE_URL","''")).code;
    return {format:"module",source,shortCircuit:true};
  },
});
after(()=>hooks.deregister());

const prefix="cdmx-pie-v1-", frame=prefix+"frame", proof=prefix+"proof", wall=prefix+"window";
const best=prefix+"best", roll=prefix+"market", jade="cdmx-fotoroma-wallet-v1-jade";
const first="data:image/jpeg;base64,/9j/2Q==", second="data:image/jpeg;base64,/9j//gADQf/Z";
const third="data:image/jpeg;base64,/9j//gADQv/Z";
const night=new Set(["night"]), day=new Set();
let serial=0;
async function tab() {
  const suffix=".ts?tab="+ ++serial;
  const load=name=>import(new URL("turno/"+name+suffix,src));
  return {load,...await load("pie/save"),...await load("portfolio/wallet"),...await load("portfolio/next"),
    family:await load("visita/save"),nico:await load("meta/save")};
}
function replace(t,key,value) {
  const prior=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,value});
  t.after(()=>{
    if (prior) Object.defineProperty(globalThis,key,prior);
    else delete globalThis[key];
  });
}
function origin(t,{family="10h",reserved=true,photo=true,sent=false,calm=false}={}) {
  const disk=new Map(), writes=[], reads=[], deny=new Set();
  const store={
    disk,writes,reads,deny,blocked:false,
    getItem(k) {
      if (this.blocked) throw new DOMException("Unavailable","SecurityError");
      reads.push(k);
      return disk.get(k)??null;
    },
    setItem(k,v) {
      if (this.blocked) throw new DOMException("Unavailable","SecurityError");
      if (deny.has(k)) throw new DOMException("No space","QuotaExceededError");
      writes.push(k);
      disk.set(k,String(v));
    },
  };
  const pages={};
  for (const [i,id] of ["vera","lola","tere","studio"].entries())
    pages[id]={pick:i%2,best:i!==3,revision:"paid-"+i};
  disk.set("cdmx-fotoroma-v1",JSON.stringify({pages,lead:"lola"}));
  disk.set("cdmx-turno-v1",JSON.stringify({runs:1,paid:120,bestTime:83}));
  disk.set("cdmx-turno-foto-v1",third);
  disk.set("cdmx-stories-v1",JSON.stringify({seen:true,done:["night"],records:{bestTime:178}}));
  const prior=(id,entries)=>{
    for(const [key,value] of Object.entries(entries)) disk.set("cdmx-"+id+"-v1-"+key,value);
  };
  prior("lunes",{cover:"1",installed:"1",key:"1",wall:"lola",sent:"1",seen:"1"});
  prior("azul",{opened:"1",eye:"wink",shot:"air",jpeg:"air:"+first,sent:"1",paid:"1",reserved:reserved?"1":"0"});
  prior("visita",{current:"tere",tere:family,"window-tere":second});
  if (photo) prior("visita",{"family-tere":"h"+third});
  if (sent) {
    disk.set("cdmx-meta-v1","1");
    disk.set("cdmx-meta-v1-print",second);
  }
  replace(t,"localStorage",store);
  replace(t,"matchMedia",q=>({matches:calm && q.includes("reduced-motion")}));
  // Check attempted writes too, even when the resulting value was identical.
  const permitted=k=>k.startsWith(prefix) || k===jade || k.startsWith("cdmx-visita-v1-") ||
    k==="cdmx-meta-v1" || k==="cdmx-meta-v1-print";
  t.after(()=>assert.deepEqual(writes.filter(k=>!permitted(k)),[]));
  return store;
}
function locks(a,expected) {
  assert.equal(a.nextPie(),expected);
  assert.deepEqual(a.pieActs.filter(a.canPlay),a.pieActs.slice(0,a.pieActs.indexOf(expected)+1));
}
function throughDance(a,score=7,image=first) {
  assert.equal(a.markRoll(),true);
  assert.equal(a.saveDance(score,image),true);
}
function sign(a) {
  assert.deepEqual(a.sign("then","Sol Luna"),{added:260});
}

test("a family JPEG alone, an arrival and a gift do not unlock the market",async t=>{
  const storage=origin(t,{family:"1"});
  const a=await tab();
  const {preparePie}=await a.load("pie/scene");
  assert.deepEqual(a.pieActs,["market","baile","issue","window"]);
  for(const id of [...a.pieActs,"family","night","finish","bogus"]) {
    assert.equal(a.canPlay(id),false);
    await assert.rejects(preparePie({},id),/Locked byline/);
  }
  assert.equal(a.markRoll(),false);
  assert.equal(a.saveDance(13,first),false);
  assert.equal(a.sign("then","Maru"),undefined);
  assert.equal(a.hang(),false);
  assert.deepEqual(storage.writes,[]);
  assert(a.family.give("tere",1));
  assert.equal(a.canPlay("market"),false);
  assert(a.family.keepFamily("tere",first,"wave"));
  assert.equal(a.family.visit().count,1);
  locks(a,"market");
  assert.equal(a.isPie("window"),true);
  for (const id of ["Window",null,"","finish",1]) assert.equal(a.isPie(id),false);
});

test("an old family receipt needs its seat reservation but no retained image or race",async t=>{
  const s=origin(t,{reserved:false,photo:false});
  const a=await tab();
  assert.equal(a.family.visit().count,0);
  assert.equal(a.canPlay("market"),false);
  assert.equal(a.nextStory("en",night).task,"azul");
  s.disk.set("cdmx-azul-v1-reserved","1");
  assert.equal(a.family.familyImage("tere"),undefined);
  assert.equal(a.family.finishAvailable(day),false);
  assert(a.markRoll());
  assert.equal(a.nextStory("es",day).task,"pie");
  assert.equal(a.balance(),1395);
});

test("successive reloads keep every lock, credit $260 only at signature, and never duplicate royalties",async t=>{
  const {disk}=origin(t);
  const previous=new Map(disk);
  let a=await tab();
  const base=a.balance();
  assert.equal(base,875+120+180+220);
  assert.equal(a.issuePay,260);
  locks(a,"market");
  assert.equal(a.bestDance(),-1);
  assert(!a.saveDance(0,first));
  assert(!a.sign("then","Sol"));
  assert(!a.hang());
  assert(a.markRoll());
  a=await tab();
  locks(a,"baile");
  assert(!a.sign("then","Sol"));
  assert(!a.hang());
  assert(a.saveDance(0));
  a=await tab();
  locks(a,"issue");
  assert.equal(a.bestDance(),0);
  assert.equal(a.dancePhoto(),undefined);
  assert(!a.hang());
  assert.equal(a.balance(),base);
  sign(a);
  assert.equal(a.balance(),base+260);
  a=await tab();
  locks(a,"window");
  assert.equal(a.published(),false);
  assert.deepEqual(a.credit(),{lead:"then",name:"Sol Luna"});
  assert.equal(a.balance(),base+260);
  assert(a.hang()); assert(a.hang());
  a=await tab();
  assert(a.published());
  throughDance(a,13,second);
  assert.deepEqual(a.sign("now","Lila"),{added:0});
  assert.deepEqual(a.credit(),{lead:"now",name:"Lila"});
  assert(a.published());
  assert.equal(a.balance(),base+260);
  for(const [k,value] of previous) assert.equal(disk.get(k),value,k);
});

test("score accepts only whole numbers from zero through thirteen and keeps the best",async t=>{
  const {writes}=origin(t);
  const a=await tab();
  assert(a.markRoll());
  for(const bad of [NaN,-1,14,Infinity,2.5,"7",false,null,undefined]) assert(!a.saveDance(bad,first));
  assert.deepEqual(writes,[roll]);
  for(const n of [0,1,5,4,10,13,1]) {
    const old=a.bestDance();
    assert(a.saveDance(n));
    assert.equal(a.bestDance(),Math.max(n,old));
  }
  assert.equal((await tab()).bestDance(),13);
});

test("a lower-scoring retake replaces just the accepted print, with no race or family changes",async t=>{
  const {disk}=origin(t,{sent:true});
  const a=await tab();
  throughDance(a,13,first);
  assert(a.saveDance(2,second));
  assert(a.saveDance(0));
  const b=await tab();
  assert.equal(b.dancePhoto(),second);
  assert.equal(b.bestDance(),13);
  assert.equal(b.family.familyImage("tere"),third);
  assert.equal(b.nico.finishImage(),second);
  assert.equal(disk.get("cdmx-turno-foto-v1"),third);
  assert.equal(b.balance(),1395);
});

test("signatures preserve accents, normalize text and reject empty or forged credits",async t=>{
  origin(t);
  const a=await tab();
  throughDance(a);
  const decorated="  Mari\u0301a \u202e    D’Ávila!  ";
  assert.equal(a.signature(decorated),"María D’Ávila");
  assert.equal(a.signature("𐐀".repeat(25)),"𐐀".repeat(24));
  assert.equal(a.signature("Ana <&> 💫 Ruiz"),"Ana Ruiz");
  for(const bad of ["","  ","\u202e",".._‘’·-","💫","> <","\u0301"]) assert(!a.sign("then",bad));
  for(const lead of ["Then","0","archive",null,1]) assert(!a.sign(lead,"Maru"));
  assert.equal(a.credit(),undefined);
  assert.equal(a.balance(),1395);
  assert.deepEqual(a.sign("now",decorated),{added:260});
  assert.deepEqual((await tab()).credit(),{lead:"now",name:"María D’Ávila"});
});

test("malformed storage cannot publish, grant a royalty or count a partial score",async t=>{
  const {disk}=origin(t);
  const a=await tab();
  disk.set(roll,"yes"); disk.set(wall,"1");
  for(const raw of ["","20","-1","2.2","1e1"," 1","0 ","09","14","NaN"]) {
    disk.set(best,raw); assert.equal(a.bestDance(),-1);
  }
  assert(!a.found());
  locks(a,"market");
  throughDance(a);
  for(const raw of ["","0","0!","1  Ana","0A  B","0Á ","2Mamá","0<script>","1🏙️","1A\u202e","0"+"a".repeat(25)]) {
    disk.set(proof,raw);
    assert.equal(a.credit(),undefined);
    assert.equal(a.published(),false);
    assert.equal(a.balance(),1395);
  }
  locks(a,"issue");
  disk.set(wall,"true"); sign(a);
  assert(!a.published());
});

test("an orphaned byline cannot pay or hang until its market and dance receipts exist",async t=>{
  const {disk}=origin(t);
  const a=await tab();
  disk.set(proof,"1Elena");
  disk.set(wall,"1");
  for(const [market,score] of [["0","13"],["1","14"],["1",""],["0",""]]) {
    disk.set(roll,market); disk.set(best,score);
    assert.equal(a.credit(),undefined);
    assert.equal(a.published(),false);
    assert.equal(a.balance(),1395);
  }
  disk.set(roll,"1"); disk.set(best,"0");
  assert.deepEqual(a.credit(),{lead:"now",name:"Elena"});
  assert(a.published());
  assert.equal(a.balance(),1655);
});

test("malformed, absent and oversized retakes cannot displace a valid negative",async t=>{
  const {disk}=origin(t);
  const a=await tab();
  throughDance(a,1,first);
  const invalid=["","/9j/2Q==","data:image/png;base64,/9j/2Q==","data:image/jpeg;base64,/9j/",
    "data:image/jpeg;base64,/9j/%%%%","data:image/jpeg;base64,/9j/"+"A".repeat(900000)];
  for(const image of invalid) {
    assert(a.saveDance(13,image));
    assert.equal(a.dancePhoto(),first);
    assert.equal(disk.get(frame),first);
  }
  assert.equal(a.bestDance(),13);
  for(const image of invalid) {
    disk.set(frame,image);
    assert.equal(a.dancePhoto(),undefined);
  }
  disk.delete(frame);
  sign(a);
  assert(a.hang());
  assert((await tab()).published());
});

test("a quota failure on a large photo never blocks signing, hanging or a purchase",async t=>{
  const {disk,deny}=origin(t);
  deny.add(frame);
  const a=await tab();
  throughDance(a,9,first);
  assert.equal(a.dancePhoto(),first);
  assert.equal(a.flushIssue(),true);
  assert(a.pieTemporary());
  sign(a); assert(a.hang());
  assert.equal(a.balance(),1655);
  assert(a.buy()); assert.equal(disk.get(jade),"1");
  const b=await tab();
  assert.equal(b.dancePhoto(),undefined);
  assert.equal(b.bestDance(),9);
  assert(b.published());
  assert.equal(b.balance(),1655-950);
  deny.clear();
  assert.equal(a.pieTemporary(),false);
  assert.equal(b.dancePhoto(),first);
  assert.equal(b.balance(),a.balance());
});

test("a blocked proof leaves ownership temporary until the matching earnings commit",async t=>{
  const {disk,deny}=origin(t);
  deny.add(proof);
  const a=await tab();
  throughDance(a);
  sign(a);
  assert.equal(a.flushIssue(),false);
  assert(a.buy()); assert(a.readWallet().owned); assert(a.walletTemporary());
  assert(!disk.has(proof)); assert(!disk.has(jade));
  const other=await tab();
  assert.equal(other.credit(),undefined);
  assert.equal(other.balance(),1395);
  assert(!other.readWallet().owned);
  deny.clear();
  assert(!a.buy()); // Retry the earlier purchase without charging twice.
  assert(!a.pieTemporary()); assert(!a.walletTemporary());
  assert.equal(other.balance(),705);
  assert(other.readWallet().owned);
  assert.equal(other.sign("now","Elena").added,0);
  assert.equal(a.balance(),705);
});

test("storage revocation after loading the prior saves keeps all four acts usable in this tab",async t=>{
  const store=origin(t);
  const a=await tab();
  assert(a.canPlay("market"));
  assert.equal(a.balance(),1395);
  store.blocked=true;
  throughDance(a,13,second); sign(a);
  assert(a.hang());
  assert(a.pieTemporary());
  assert(!a.flushIssue());
  assert.equal(a.balance(),1655);
  assert(a.published());
  assert.equal(a.dancePhoto(),second);
  assert(!store.disk.has(proof));
  store.blocked=false;
  assert(!a.pieTemporary());
  const b=await tab();
  assert(b.published());
  assert.equal(b.bestDance(),13);
  assert.equal(b.dancePhoto(),second);
  assert.equal(b.balance(),1655);
});

test("a failed window receipt reopens only the hanging step on reload",async t=>{
  const {deny}=origin(t);
  deny.add(wall);
  const a=await tab();
  throughDance(a); sign(a); assert(a.hang());
  assert(a.published()); assert(a.pieTemporary());
  const b=await tab();
  locks(b,"window");
  assert(!b.published());
  assert.equal(b.balance(),1655);
  assert.equal(b.nextStory("en",night).title,"The first copy");
  deny.clear();
  assert(!a.pieTemporary());
  assert(b.published());
  assert.equal(b.balance(),1655);
});

test("a delayed first-copy receipt keeps the dedication already printed in another tab",async t=>{
  const {deny,disk,writes}=origin(t);
  const a=await tab(), b=await tab();
  throughDance(a); sign(a);
  deny.add(wall);
  assert(a.hang("mine"));
  assert.equal(a.firstCopy(),"mine");
  assert(a.pieTemporary());
  assert.equal(b.firstCopy(),undefined);
  deny.clear();
  assert(b.hang("grandma"));
  assert.equal(disk.get(wall),"2");
  const committed=writes.length;
  assert(!a.pieTemporary());
  assert.equal(a.firstCopy(),"grandma");
  assert(a.hang("mine"));
  assert.equal(writes.length,committed);
  assert.equal((await tab()).firstCopy(),"grandma");
  assert.equal(a.balance(),1655);
});

test("a sleeping tab cannot overwrite a newer frame, byline or better score on retry",async t=>{
  const {disk,deny,writes}=origin(t);
  const a=await tab(), b=await tab();
  throughDance(a,3,first); sign(a);
  for(const key of [frame,best,proof]) deny.add(key);
  assert(a.saveDance(8,second));
  assert.equal(a.sign("now","Local").added,0);
  assert(a.pieTemporary());
  assert.equal(a.dancePhoto(),second);
  assert.equal(b.dancePhoto(),first);
  deny.clear();
  assert(b.saveDance(13,third));
  assert.equal(b.sign("then","La última").added,0);
  assert(b.hang());
  const committed=writes.length;
  assert(!a.pieTemporary());
  assert.equal(writes.length,committed);
  assert.equal(a.bestDance(),13);
  assert.equal(a.dancePhoto(),third);
  assert.equal(disk.get(frame),third);
  assert.deepEqual(a.credit(),{lead:"then",name:"La última"});
  assert(a.published());
  assert.equal(a.balance(),1655);
  // A new deliberate submission is allowed even after the interrupted retry.
  assert(a.saveDance(0,second));
  assert.equal(b.dancePhoto(),second);
  assert.equal(b.bestDance(),13);
});

test("an offline high score merges with a different tab's fresher photograph",async t=>{
  const {deny}=origin(t);
  const a=await tab(), b=await tab();
  assert(a.markRoll());
  deny.add(best); deny.add(frame);
  assert(a.saveDance(13,second));
  assert(!a.flushIssue());
  deny.clear();
  assert(b.saveDance(4,third));
  sign(b);
  assert(a.flushIssue());
  assert.equal(b.bestDance(),13);
  assert.equal(a.dancePhoto(),third);
  assert.deepEqual(a.credit(),b.credit());
  assert.equal(b.balance(),1655);
});

test("the latest locally accepted retake wins if storage recovers without another author",async t=>{
  const {deny}=origin(t);
  const a=await tab();
  throughDance(a,12,first);
  deny.add(frame);
  assert(a.saveDance(4,second));
  assert(a.saveDance(1,third));
  assert.equal(a.dancePhoto(),third);
  assert.equal((await tab()).dancePhoto(),first);
  deny.clear();
  assert(!a.pieTemporary());
  const b=await tab();
  assert.equal(b.bestDance(),12);
  assert.equal(b.dancePhoto(),third);
});

test("the active Byline replaces Nico's cue until publication, then hands it back",async t=>{
  const {reads}=origin(t);
  const a=await tab();
  assert.equal(a.nextStory("en",day).task,"cine");
  assert.equal(a.nextStory("es",night).task,"finish");
  const check=(badge,es,en,place)=>{
    for(const [lang,title] of [["es",es],["en",en]]) {
      const cue=a.nextStory(lang,night);
      assert.equal(cue.task,"pie");
      assert.equal(cue.badge,badge);
      assert.equal(cue.title,title);
      assert.equal(cue.place,place);
      assert.equal(cue.chapter,lang==="es"?"Pie de foto":"Byline");
    }
  };
  assert(a.markRoll()); check("2/4","Pasito de domingo","Sunday steps","Parque México");
  assert(a.saveDance(0,first)); check("3/4","Dos firmas","Two bylines","CU");
  sign(a); check("4/4","El primer ejemplar","The first copy","Foto Roma");
  reads.length=0;
  assert.equal(a.nextStory("en",day).task,"pie");
  assert.equal(a.balance(),1655);
  assert(!reads.some(k=>k===frame || /photo|jpeg|family-|window-|foto-v1|meta-v1-print/.test(k)));
  assert(a.hang());
  assert.equal(a.nextStory("en",night).task,"finish");
  assert(a.nico.sendFinish(third));
  assert.equal(a.nextStory("es",night).task,"cine");
  assert.equal(a.nico.finishImage(),third);
  assert.equal(a.dancePhoto(),first);
});

test("an active family outing keeps priority and a sent night photo stays sent",async t=>{
  origin(t,{sent:true});
  const a=await tab();
  assert.equal(a.nextStory("en",night).task,"cine");
  throughDance(a);
  assert.equal(a.nextStory("en",night).task,"pie");
  assert(a.family.chooseVisit("lola"));
  assert.equal(a.nextStory("es",night).task,"visita");
  assert.equal(a.nextStory("es",night).place,"Ángel");
  assert(a.canPlay("issue"));
  a.family.arriveAt("lola");
  assert(a.family.give("lola",0));
  assert(a.family.rememberPose("lola","hug"));
  assert.equal(a.nextStory("es",night).task,"pie");
  sign(a); assert(a.hang());
  const b=await tab();
  assert.equal(b.family.visit().count,2);
  assert.equal(b.nextStory("en",night).task,"cine");
  assert.equal(b.nico.finishImage(),second);
});

test("all thirteen dance calls can be hit exactly once, with gaps between input windows",async t=>{
  origin(t);
  const a=await tab(), {sequence,beats,endBeat,lesson,early,late,span,direction,activeAt,callAt}=await a.load("pie/steps");
  const dance=lesson();
  assert.equal(sequence.length,13);
  assert.equal(dance.current(0),undefined);
  assert.equal(activeAt(0),-1);
  for(const [i,step] of sequence.entries()) {
    const at=beats[i];
    assert.equal(activeAt(at),i);
    assert.equal(callAt(at),i);
    assert.equal(dance.current(at).pupil,"rest");
    assert(!dance.give(at-early-.001,step));
    assert(!dance.give(at,step==="left"?"right":"left"));
    assert(dance.give(at,step));
    assert(!dance.give(at,step));
    assert.equal(dance.presses.size,i+1);
    const midway=dance.current(at+.5*span(step));
    assert.equal(midway.move,direction[step]);
    assert.equal(midway.pupil,midway.move);
    assert.equal(midway.phase,.5);
    assert.equal(midway.pupilPhase,.5);
    if(i) assert(beats[i-1]+late<at-early);
  }
  assert.equal(callAt(endBeat),-1);
  assert(!dance.give(endBeat,sequence.at(-1)));
  throughDance(a,dance.presses.size);
  assert.equal(a.bestDance(),13);
});

test("a late dance move starts at the pupil's own beat and a miss does not consume the next cue",async t=>{
  origin(t);
  const a=await tab(), {sequence,beats,lesson,early,late}=await a.load("pie/steps");
  const dance=lesson();
  assert(dance.give(beats[0]-early,sequence[0]));
  assert.equal(dance.current(beats[0]).pupilPhase,0);
  assert(dance.give(beats[1]+late,sequence[1]));
  const state=dance.current(beats[1]+late);
  assert(state.phase>0);
  assert.equal(state.pupilPhase,0);
  assert(!dance.give(beats[2]+late+.001,sequence[2]));
  assert.equal(dance.current(beats[2]+late+.01).pupil,"rest");
  assert(dance.give(beats[3],sequence[3]));
  assert.equal(dance.presses.size,3);
});

test("the six negatives have distinct targets and a circular physical tolerance",async t=>{
  origin(t);
  const a=await tab(), {centre,centred,which}=await a.load("pie/roll");
  for(let i=0;i<6;i++) {
    const {u,v}=centre(i);
    assert.equal(which(u,v),i);
    for(let j=0;j<6;j++) assert.equal(centred(u,v,j),i===j);
    // The lamp is 48 × 32 cm. The same physical displacement should
    // behave identically horizontally, vertically or along a diagonal.
    for(const [cm,expected] of [[4.4,true],[4.6,false]]) {
      assert.equal(centred(u+cm/48,v,i),expected);
      assert.equal(centred(u,v+cm/32,i),expected);
      assert.equal(centred(u-cm*.6/48,v-cm*.8/32,i),expected);
    }
  }
  assert.equal(which(.999,.499),2);
  assert.equal(which(.001,.5),3);
  assert(!centred(NaN,.3,2));
});

// Record drawing commands in place of a browser canvas. The chapter still
// runs its actual loader, contact-sheet layout and print fallback branches.
function paper(t) {
  const pages=[],broken=new Set();
  replace(t,"__ASSET_HASHES__",{"ui/turno-domingo.webp":"archive","ui/turno-cielo.webp":"sky"});
  replace(t,"Path2D",class {});
  replace(t,"Image",class {
    width=960; height=640; naturalWidth=960; naturalHeight=640;
    async decode() { if(broken.has(this.src)) throw Error("Bad local image"); }
  });
  replace(t,"document",{
    createElement(tag) {
      assert.equal(tag,"canvas");
      const images=[],labels=[];
      const ctx={
        arc(){},beginPath(){},clip(){},fill(){},fillRect(){},lineTo(){},moveTo(){},
        quadraticCurveTo(){},rect(){},restore(){},rotate(){},roundRect(){},save(){},
        scale(){},stroke(){},transform(){},translate(){},
        measureText:s=>({width:s.length*19}),
        createLinearGradient:()=>({addColorStop(){}}),
        drawImage(image,...area){images.push({src:image.src,area,filter:this.filter});},
        fillText(text,x,y){labels.push({text,x,y});},
      };
      const canvas={images,labels,getContext:()=>ctx};
      pages.push(canvas);
      return canvas;
    },
  });
  return {pages,broken};
}

test("a missing or undecodable print still gives both photographers equal signed pages",async t=>{
  origin(t);
  const {broken}=paper(t);
  const a=await tab(), {composeIssue}=await a.load("pie/edition");
  throughDance(a);
  sign(a);
  const name=a.credit().name;
  const spread=(lead,lang,image)=>composeIssue({lead,name,image},lang,864);
  const credits=canvas=>canvas.labels.filter(l=>l.text===name || l.text==="Maru Cruz");
  const both=await spread("then","es",first);
  assert.deepEqual([both.width,both.height],[864,576]);
  assert.equal(both.images.length,2);
  assert.equal(both.images[1].src,first);
  assert.deepEqual(credits(both).map(l=>l.text),["Maru Cruz",name]);
  assert.equal(credits(both)[0].y,credits(both)[1].y);
  assert(both.labels.some(l=>l.text==="PIE DE FOTO"));
  broken.add(first);
  for(const missing of [undefined,first]) {
    const partly=await spread("now","en",missing);
    assert.equal(partly.images.length,1);
    assert.deepEqual(credits(partly).map(l=>l.text),[name,"Maru Cruz"]);
    assert(partly.labels.some(l=>l.text==="BYLINE"));
  }
  broken.add(both.images[0].src);
  const illustration=await spread("then","es",first);
  assert.equal(illustration.images.length,0);
  assert.equal(credits(illustration).length,2);
  assert.equal(a.dancePhoto(),first);
  assert(!a.published());
});

class Canvas extends EventTarget {
  rect={left:36,top:51,width:960,height:540};
  getBoundingClientRect(){return this.rect;}
  setPointerCapture(id){this.held=id;}
  hasPointerCapture(id){return this.held===id;}
  releasePointerCapture(id){assert.equal(this.held,id);delete this.held;}
  removeEventListener(type,listener,options) {
    // Node requires a capture object to remove listeners added using true.
    super.removeEventListener(type,listener,options===true?{capture:true}:options);
  }
}
async function desk(t,a,{lang="es",time="noche"}={}) {
  const {pages}=paper(t),canvas=new Canvas(),times=[],actions=[],sounds=[];
  const {preparePie}=await a.load("pie/scene");
  const g={
    renderer:{domElement:canvas},camera:new PerspectiveCamera(58,16/9,.06,400),
    scene:new Scene(),lang,time,paused:false,
    emit(key,value){assert.equal(key,"time");times.push(value);},
    mom:{
      update(dt,...args){this.pose=args.at(-1);},
      dispose(){assert(!this.gone);this.gone=true;},
    },
  };
  const ui={
    draw(next){this.screen=next;this.enabled=true;this.note=next.status;},
    primary(label,enabled=true){this.label=label;this.enabled=enabled;},
    status(note){this.note=note;},
  };
  const ctx={
    g,ui,host:{},text:(es,en)=>g.lang==="es"?es:en,
    sound:{prop:id=>sounds.push(id),click:()=>sounds.push("click"),message:()=>sounds.push("message")},
    begin:(...args)=>actions.push(args),
  };
  const create=await preparePie(ctx,"market");
  const s=create(), sheet=pages[0], light=g.scene.children[0];
  s.update(.02);
  function act(...keys) {
    for(const key of keys) {s.act(key);s.update(.02);}
  }
  // Project physical points onto the same offset client rect as a touch.
  // No test shortcut sets a private answer index or the viewer's position.
  function point(type,{u,v},pointerId=7) {
    const p=light.localToWorld(new Vector3((u-.5)*.48,.024,(v-.5)*.32)).project(g.camera);
    const {left,top,width,height}=canvas.rect;
    assert(Math.abs(p.x)<1 && Math.abs(p.y)<1);
    canvas.dispatchEvent(Object.assign(new Event(type),{
      pointerId,clientX:left+(1+p.x)*width/2,clientY:top+(1-p.y)*height/2,
    }));
    if(type!=="pointerdown" && type!=="pointermove" && canvas.held===pointerId) canvas.releasePointerCapture(pointerId);
  }
  function dispose() {
    s.dispose();
    assert(g.mom.gone);
    assert.equal(canvas.held,undefined);
    for(const event of ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"])
      assert.equal(getEventListeners(canvas,event).length,0,event);
    assert.equal(g.scene.children.length,0);
    assert.deepEqual([sheet.width,sheet.height],[0,0]);
  }
  return {g,canvas,sheet,ui,times,actions,sounds,act,point,dispose,update:s.update};
}

test("the stall needs the heart balloon on 12, then the couple on 13, before crediting the find",async t=>{
  const {writes}=origin(t);
  const a=await tab(), d=await desk(t,a);
  const {sheet,ui,act}=d;
  assert.deepEqual([sheet.width,sheet.height],[1536,1024]);
  assert.equal(sheet.images.length,6);
  assert.match(sheet.images[2].src,/turno-cielo/);
  assert.match(sheet.images[3].src,/turno-domingo/);
  assert(sheet.images.every(i=>i.filter.includes("invert(1)")));
  assert.equal(ui.screen.stage,"stall");
  assert.equal(d.g.time,"dia");
  act("go","go");
  assert.equal(ui.screen.stage,"sky");
  assert.equal(ui.enabled,false);
  assert.match(ui.note,/^10/);
  act("down","go");
  assert.equal(ui.screen.stage,"sky");
  act("up","right","right");
  assert(ui.enabled); assert.match(ui.note,/^12.*✓/);
  act("go","go");
  assert.equal(ui.screen.stage,"pair");
  assert(!ui.enabled);
  act("down","go");
  assert.match(ui.note,/^15/);
  assert(!a.found());
  act("left","left");
  assert(ui.enabled); assert.match(ui.note,/^13.*✓/);
  assert.deepEqual(writes,[]);
  act("go");
  assert.equal(ui.screen.stage,"maru");
  assert(a.found()); assert.deepEqual(writes,[roll]);
  act("go","extra");
  assert.deepEqual(d.actions,[["baile",false]]);
  d.dispose();
  assert.deepEqual(d.times,["dia","noche"]);
});

test("real ray picking survives rotation, an offset viewport, competing touches and a cancelled drag",async t=>{
  origin(t,{calm:true});
  const a=await tab(), d=await desk(t,a,{lang:"en",time:"dia"});
  const {centre}=await a.load("pie/roll");
  d.act("go");
  d.point("pointerdown",centre(1));
  d.point("pointermove",centre(2),8);
  assert(!d.ui.enabled);
  d.point("pointermove",centre(2));
  assert(d.ui.enabled);
  d.point("pointercancel",centre(2));
  d.point("pointermove",centre(0));
  assert(d.ui.enabled);
  d.act("go");
  d.canvas.rect={left:17,top:84,width:384,height:810};
  d.g.camera.aspect=384/810;
  d.update(.016);
  const answer=centre(3);
  d.point("pointerdown",{u:answer.u+.11,v:answer.v});
  assert.match(d.ui.note,/^13/);
  assert(!d.ui.enabled,"right cell, wrong centring");
  d.point("pointermove",answer);
  d.point("pointerup",answer);
  assert(d.ui.enabled);
  d.act("go","go","go");
  assert.deepEqual(d.actions,[["baile",true]]);
  d.dispose();
  assert.deepEqual(d.times,[]);
});

test("hinting, translating, pausing and leaving halfway never auto-solve the puzzle",async t=>{
  const {writes}=origin(t);
  const a=await tab(), d=await desk(t,a);
  const {centre}=await a.load("pie/roll");
  d.act("go","nudge");
  assert.match(d.ui.note,/corazón/);
  d.g.lang="en";
  d.update(.016);
  assert.match(d.ui.note,/heart/);
  d.g.paused=true;
  d.act("go");
  assert.equal(d.ui.screen.stage,"sky");
  d.g.paused=false;
  d.act("go","nudge");
  assert.equal(d.ui.screen.stage,"pair");
  assert(d.ui.enabled);
  d.point("pointerdown",centre(4));
  d.g.time="tarde";
  d.dispose();
  assert.equal(d.g.time,"tarde");
  assert(!a.found());
  assert.deepEqual(writes,[]);
});

async function danceScene(t,a,width=1280,height=720) {
  replace(t,"innerWidth",width);
  replace(t,"innerHeight",height);
  replace(t,"document",{createElement:()=>({
    dataset:{},style:{},append(){},setAttribute(){},remove(){this.gone=true;},
  })});
  const {preparePie}=await a.load("pie/scene");
  const g={
    camera:new PerspectiveCamera(58,width/height,.06,400),lang:"en",time:"noche",
    paused:false,captures:0,image:first,emit(){},on(){},
    cast:{loaded:true,ready(){return this.loaded;},update(){},dispose(){this.gone=true;}},
  };
  const ui={
    root:{querySelector:()=>({prepend(node){ui.score=node;}}),querySelectorAll:()=>[]},
    draw(screen){this.screen=screen;},
    primary(label,enabled){this.enabled=enabled;},
  };
  const actions=[];
  const create=await preparePie({
    g,ui,text:(_,en)=>en,sound:{click(){},message(){}},begin:(...args)=>actions.push(args),
  },"baile");
  const s=create();
  function advance(dt) {s.update(dt);s.afterRender();}
  function shoot(){s.act("go");advance(.016);}
  function dispose() {
    s.dispose();
    assert(ui.score.gone);assert(g.cast.gone);
    assert.equal(g.time,"noche");
  }
  return {g,ui,actions,act:s.act,advance,shoot,dispose};
}

test("a complete silent dance keeps score through retakes and saves only the photograph sent to Inés",async t=>{
  origin(t);
  const a=await tab();
  assert(a.markRoll());
  const {g,ui,actions,act,advance,shoot,dispose}=await danceScene(t,a);
  assert.equal(ui.screen.stage,"foro");
  act("go");
  const hits=[];
  for(let i=0;i<550 && ui.screen.stage==="rhythm";i++) {
    advance(.05);
    const cue=ui.score.dataset.cue;
    if (cue && !ui.score.hidden) { hits.push(cue);act(cue);act(cue); }
  }
  assert.equal(hits.length,13);
  assert.equal(ui.screen.stage,"pose");
  advance(.81); shoot();
  assert.equal(ui.screen.picture,first);
  assert.equal(a.bestDance(),-1);
  act("back");
  g.image=second;
  advance(.81); shoot();
  assert.equal(ui.screen.picture,second);
  assert.equal(a.dancePhoto(),undefined);
  act("go");
  assert.equal(ui.screen.stage,"invitation");
  assert.equal(a.dancePhoto(),second);
  assert.equal(a.bestDance(),13);
  act("extra");
  assert.deepEqual(actions,[["issue",false]]);
  dispose();
});

test("untimed rehearsal waits through pauses and accepts an illustration after repeated failed captures",async t=>{
  origin(t,{calm:true});
  const a=await tab();
  assert(a.markRoll());
  const {g,ui,act,advance,shoot,dispose}=await danceScene(t,a,844,390);
  act("nudge");
  g.paused=true;
  act("left"); advance(10);
  assert.equal(ui.score.dataset.cue,"left");
  g.paused=false;
  for(const expected of ["left","right","up","down"]) {
    assert.equal(ui.score.dataset.cue,expected);
    act(expected); advance(2.5);
  }
  assert.equal(ui.screen.stage,"pose");
  g.image=undefined;
  advance(.75); shoot();
  assert.equal(ui.screen.stage,"pose");
  assert(ui.screen.status);
  shoot();
  assert.equal(ui.screen.stage,"duet");
  assert(!ui.screen.picture);
  act("go");
  assert.equal(a.bestDance(),0);
  assert.equal(a.dancePhoto(),undefined);
  assert(a.canPlay("issue"));
  dispose();
});

test("an early shutter press while waiting for a pose cannot become an automatic photograph",async t=>{
  origin(t);
  const a=await tab();
  assert(a.markRoll());
  const {g,ui,act,advance,shoot,dispose}=await danceScene(t,a);
  act("go"); advance(24); advance(.05);
  assert.equal(ui.screen.stage,"pose");
  assert.equal(ui.enabled,false);
  shoot(); advance(.82);
  assert.equal(g.captures,0);
  assert.equal(ui.screen.stage,"pose");
  assert.equal(ui.enabled,true);
  shoot();
  assert.equal(g.captures,1);
  dispose();
});
