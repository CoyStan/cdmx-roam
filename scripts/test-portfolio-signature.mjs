// Node 22. Each tab has independent receipt caches and a shared local store.
import assert from "node:assert/strict";
import { test } from "node:test";
import { openTab, closeTabs } from "./turno-tab.mjs";

async function tab() {
  const load = openTab("portfolio/");
  return { ...await load("signature"), ...await load("wallet"), ...await load("book") };
}
const receipt="cdmx-fotoroma-luz-v1", jade="cdmx-fotoroma-wallet-v1-jade";
const jpeg="data:image/jpeg;base64,/9j/2Q==", retake="data:image/jpeg;base64,/9j/3Q==";
function setup(t) {
  const data=new Map([["cdmx-turno-v1",JSON.stringify({runs:2,paid:185})]]);
  const storage={
    data,blocked:false,quota:Infinity,
    getItem(k) {
      if (this.blocked) throw new DOMException("Blocked","SecurityError");
      return data.get(k)??null;
    },
    setItem(k,v) {
      if (this.blocked || v.length>this.quota) throw new DOMException("Full","QuotaExceededError");
      data.set(k,v);
    }
  };
  const old=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:storage});
  t.after(()=>old?Object.defineProperty(globalThis,"localStorage",old):delete globalThis.localStorage);
  return storage;
}
function roll(a,image=jpeg) {
  for (const id of a.sequence) a.submit(id,id==="lola"?1:0,false,image,id==="studio"?"tere":undefined);
  return a.readBook().pages.lola;
}
await test("spare key keeps the selected off-window exposure, pose and byline across a retake",async t=>{
  const {data}=setup(t),a=await tab(),page=roll(a);
  data.set("cdmx-pie-v1-market","1"); data.set("cdmx-pie-v1-best","7"); data.set("cdmx-pie-v1-proof","0José de la Luz");
  const before=a.balance();
  assert(a.buy());
  const p=a.signForLuz("lola",page,a.readPrint("lola"));
  assert.equal(p.name,"José de la Luz");
  assert.equal(data.get(jade),"1");
  assert.equal(a.balance(),before-a.price);
  a.submit("lola",0,false,retake);
  data.set("cdmx-pie-v1-proof","1Different name");
  const b=await tab();
  assert.equal(b.readPrint("lola"),retake);
  assert.deepEqual(b.signedPrint(),{id:"lola",pick:1,name:p.name,revision:page.revision,image:jpeg});
  assert(!b.buy());
  assert.equal(b.balance(),before-a.price);
});
await test("a full origin keeps the image in memory and never substitutes a retake for a lost proof",async t=>{
  const disk=setup(t),a=await tab(),page=roll(a);
  assert(a.buy()); disk.quota=120;
  const photo=jpeg.slice(0,-4)+"AAAA".repeat(80)+"2Q==";
  a.signForLuz("lola",page,photo);
  assert(a.signatureTemporary()); assert.equal(a.signedPrint().image,photo);
  assert.equal(JSON.parse(disk.data.get(receipt)).pick,1);
  disk.quota=Infinity;
  a.submit("lola",1,false,retake);
  const b=await tab();
  assert.equal(b.signedPrint().image,undefined);
  assert.equal(b.signedPrint().revision,page.revision);
  assert.equal(a.signedPrint().image,photo);
  assert(!a.signatureTemporary());
  assert.equal(b.signedPrint().image,photo);
});
await test("unavailable payment storage stays session-only until the actual wallet flushes",async t=>{
  const disk=setup(t),a=await tab(),page=roll(a);
  disk.quota=0;
  assert(a.buy()); a.signForLuz("lola",page,jpeg);
  assert(a.walletTemporary()); assert(a.signatureTemporary());
  disk.blocked=true;
  assert.equal(a.signedPrint().image,jpeg);
  disk.blocked=false; disk.quota=Infinity;
  assert(!disk.data.has(receipt));
  assert.equal((await tab()).signedPrint(),undefined);
  assert(!a.buy()); assert(!a.walletTemporary());
  assert.equal(a.signedPrint().pick,1);
  assert.equal((await tab()).signedPrint().image,jpeg);
});
await test("legacy keys have no invented photo, malformed or orphaned receipts never grant ownership",async t=>{
  const {data}=setup(t),a=await tab();
  const page=roll(a,null);
  assert(a.buy()); assert.equal(a.signedPrint(),undefined);
  a.signForLuz("lola",page);
  assert.equal((await tab()).signedPrint().pick,1);
  const good=JSON.parse(data.get(receipt));
  for (const bad of ["bad","x".repeat(73000),...[
    {id:"studio"},{pick:3},{revision:"??"},{name:"<i>"}
  ].map(p=>JSON.stringify({...good,...p}))]){
    data.set(receipt,bad); assert.equal(a.signedPrint(),undefined); assert(a.readWallet().owned);
  }
  data.set(receipt,JSON.stringify({...good,image:"https://example.invalid/"}));
  assert.equal(a.signedPrint().image,undefined);
  data.delete(jade); assert.equal(a.signedPrint(),undefined);
});
await test("a recovering session cannot replace another tab’s paid and signed exposure",async t=>{
  const disk=setup(t),a=await tab(),page=roll(a);
  disk.quota=0;
  assert(a.buy()); a.signForLuz("lola",page,jpeg);
  disk.quota=Infinity;
  const b=await tab();
  assert(b.buy());
  const other=b.signForLuz("tere",b.readBook().pages.tere,b.readPrint("tere"));
  assert.deepEqual(a.signedPrint(),other);
  assert.deepEqual((await tab()).signedPrint(),other);
  assert(!a.signatureTemporary());
  assert.equal(a.balance(),b.balance());
});
await test("oversized frames are reduced from the matching preview before storage",async t=>{
  const {data}=setup(t),a=await tab(),large=jpeg.slice(0,-4)+"AAAA".repeat(32000)+"2Q==";
  const page=roll(a,large);
  const preview={src:large,complete:true,naturalWidth:960,naturalHeight:540};
  let draw;
  const old=globalThis.document;
  globalThis.document={createElement:()=>({
    getContext:()=>({drawImage:(...args)=>{draw=args;}}),
    toDataURL:()=>jpeg,
  })};
  t.after(()=>{if(old) globalThis.document=old;else delete globalThis.document;});
  assert(a.buy()); a.signForLuz("lola",page,large,preview);
  assert.deepEqual(draw,[preview,0,0,600,338]);
  assert(data.get(receipt).length<=72256);
  assert.equal((await tab()).signedPrint().image,jpeg);
});

closeTabs();
