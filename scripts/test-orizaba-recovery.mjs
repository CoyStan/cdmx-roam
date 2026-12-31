// node scripts/test-orizaba-recovery.mjs
// Exercise the real loader lifecycle with controlled frames, requests and
// context events. Real Three textures, no browser or GPU.
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { after, test } from "node:test";
import { setImmediate as flush } from "node:timers/promises";
import { transformSync } from "rolldown/utils";
import { SRGBColorSpace, Texture, TextureLoader } from "three";

const file=new URL("../src/core/orizaba.ts",import.meta.url);
const hooks=registerHooks({
  resolve(id,ctx,next) {
    if (id==="./asset" && ctx.parentURL?.startsWith(file.href))
      return {url:"data:text/javascript,export const asset=path=>path",shortCircuit:true};
    return next(id,ctx);
  },
  load(url,ctx,next) {
    if (!url.startsWith(file.href)) return next(url,ctx);
    const source=transformSync(file.pathname,readFileSync(file,"utf8")).code;
    return {format:"module",shortCircuit:true,source};
  },
});
after(()=>hooks.deregister());

let serial=0;
async function setup(t,mobile=false) {
  const {afterStreetFrame,scans}=await import(file.href+"?test="+ ++serial);
  const frames=[],marks=[],files=[],textures=[],disposed=[],decoded=[],uploaded=[],globals=new Map();
  let now=0;
  function replace(name,value) {
    if (!globals.has(name)) globals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
    if (value===undefined) delete globalThis[name];
    else Object.defineProperty(globalThis,name,{value,configurable:true});
  }
  t.after(()=>{
    for(const [name,old] of globals)
      if (old) Object.defineProperty(globalThis,name,old);
      else delete globalThis[name];
  });
  replace("performance",{now:()=>now,mark:name=>marks.push(name)});
  replace("requestAnimationFrame",fn=>frames.push(fn));
  replace("createImageBitmap",undefined);
  const domElement=new EventTarget();
  const renderer={
    domElement,getContext:()=>({isContextLost:()=>p.lost}),
    initTexture(map) { uploaded.push(map);p.upload?.(map); },
  };
  const p={
    scans,files,textures,disposed,decoded,uploaded,frames,marks,domElement,lost:false,replace,open:new Set(),
    play:()=>afterStreetFrame(renderer,mobile),
    async tick(n=1,ms=16) {
      for (let i=0;i<n;i++) {
        now+=ms;
        for (const fn of frames.splice(0)) fn(now);
        await flush();
      }
    },
    texture(path) {
      const map=new Texture({path,async decode(){ decoded.push(path); }});
      map.needsUpdate=true;
      map.addEventListener("dispose",()=>disposed.push(map));
      textures.push(map);
      return map;
    },
    fallback() {
      assert.equal(scans.uScans.value,0);
      assert.equal(scans.uDColor.value,null);
      assert.equal(scans.uDRelief.value,null);
    },
  };
  t.mock.method(TextureLoader.prototype,"loadAsync",async path=>{
    files.push(path);
    return p.request?p.request(path):p.texture(path);
  });
  t.after(()=>{
    assert.equal(getEventListeners(domElement,"webglcontextlost").length,0);
    assert.equal(frames.length,0);
    scans.uDColor.value?.dispose();scans.uDRelief.value?.dispose();
    assert.equal(p.open.size,0,"bitmap left open");
    assert.deepEqual(new Set(disposed),new Set(textures));
    assert.equal(disposed.length,textures.length);
  });
  return p;
}

for (const mobile of [false,true]) test("Upload one map per frame on "+(mobile?"phone":"desktop"),async t=>{
  const p=await setup(t,mobile);
  p.play();p.play();await p.tick();
  assert.equal(p.files.length,0);
  await p.tick();
  assert.deepEqual(p.files,["surfaces","relief"].map(name=>"orizaba/"+name+(mobile?"-1024":"")+".webp"));
  assert.equal(p.uploaded.length,0);
  p.play();await p.tick();
  assert.deepEqual(p.uploaded,[p.textures[0]]);
  p.fallback();
  await p.tick();
  assert.equal(p.scans.uScans.value,1);
  assert.equal(p.scans.uDColor.value.colorSpace,SRGBColorSpace);
  assert.equal(p.scans.uDRelief.value,p.textures[1]);
  assert(p.uploaded.every(t=>!t.flipY && t.anisotropy===4));
  assert.deepEqual(p.marks,["orizaba-play-frame","orizaba-after-frame","orizaba-ready"]);
  // Installed maps keep both sources available for Three's context restore.
  p.domElement.dispatchEvent(new Event("webglcontextlost"));
  p.domElement.dispatchEvent(new Event("webglcontextrestored"));
  p.play();
  assert.deepEqual(p.decoded,p.files);
  assert.equal(p.disposed.length,0);
});

test("A partial GPU upload rolls back both maps and retries only twice with backoff",async t=>{
  const p=await setup(t);
  p.upload=()=>{ if (p.uploaded.length%2===0) throw Error("upload"); };
  for (const [n,delay] of [5000,20000,60000].entries()) {
    p.play();await p.tick(4);
    p.fallback();
    assert.equal(p.disposed.length,(n+1)*2);
    await p.tick(1,delay-1);
    p.play();assert.equal(p.frames.length,0);
    await p.tick(1,1);
  }
  p.play();await p.tick(6);
  assert.equal(p.files.length,6);
});

test("A failed request cannot strand its late sibling or overwrite a successful retry",async t=>{
  const p=await setup(t), late=Promise.withResolvers();
  p.request=path=>path.includes("relief")?Promise.reject(Error("offline")):late.promise;
  p.play();await p.tick(2);
  p.fallback();
  delete p.request;
  await p.tick(1,5000);
  p.play();await p.tick(4);
  const active=p.scans.uDColor.value;
  assert.equal(active,p.textures[0]);
  const old=p.texture("late");
  late.resolve(old);await flush();
  assert.deepEqual(p.disposed,[old]);
  assert.equal(p.scans.uDColor.value,active);
});

test("A loss and restore between uploads invalidates even an apparently healthy context",async t=>{
  const p=await setup(t);
  p.play();await p.tick(3);
  assert.equal(p.uploaded.length,1);
  p.domElement.dispatchEvent(new Event("webglcontextlost"));
  p.domElement.dispatchEvent(new Event("webglcontextrestored"));
  await p.tick();
  p.fallback();
  assert.equal(p.uploaded.length,1);
  assert.equal(p.disposed.length,2);
  p.play();await p.tick(4);
  assert.equal(p.scans.uScans.value,1);
  assert.equal(p.scans.uDColor.value,p.textures[2]);
});

test("A silently lost context during the last upload never publishes a broken pair",async t=>{
  const p=await setup(t);
  p.upload=()=>{ if (p.uploaded.length===2) p.lost=true; };
  p.play();await p.tick(4);
  p.fallback();
  assert.equal(p.disposed.length,2);
  p.lost=false;
  p.play();await p.tick(4);
  assert.equal(p.scans.uScans.value,1);
});

function blobSupport(p) {
  const requests=[];
  p.replace("fetch",async path=>{
    requests.push(path);
    const blob=new Blob([path],{type:"image/webp"});
    return {ok:true,blob:async()=>blob};
  });
  p.replace("createImageBitmap",async (blob,options)=>{
    assert(blob instanceof Blob);
    assert.deepEqual(options,{premultiplyAlpha:"none",colorSpaceConversion:"none"});
    const path=await blob.text();
    if (p.rejectDecode?.(path)) throw Error("unsupported bitmap options");
    if (p.delayDecode) await p.delayDecode(path);
    const bitmap={path,close(){assert(p.open.delete(bitmap),"bitmap closed twice");}};
    p.open.add(bitmap);
    return bitmap;
  });
  return requests;
}

test("Blob decoding retains the active pair but closes both sources on a partial upload failure",async t=>{
  const p=await setup(t), requests=blobSupport(p);
  p.upload=()=>{ if (p.uploaded.length===2) throw Error("GPU rejected second map"); };
  p.play();await p.tick(2);
  assert.deepEqual(requests,["orizaba/surfaces.webp","orizaba/relief.webp"]);
  assert.equal(p.open.size,2);
  await p.tick(2);
  p.fallback();
  assert.equal(p.open.size,0);
  await p.tick(1,5000);
  p.play();await p.tick(4);
  assert.equal(p.scans.uScans.value,1);
  assert.equal(p.open.size,2);
  assert.equal(p.files.length,0,"no duplicate image element decode");
  assert(p.uploaded.every(t=>t instanceof Texture && t.version>0 && !t.flipY && t.anisotropy===4));
});

test("Only the unsupported bitmap falls back to an HTML image at phone resolution",async t=>{
  const p=await setup(t,true), requests=blobSupport(p);
  p.rejectDecode=path=>path.includes("relief");
  p.play();await p.tick(4);
  assert.equal(p.scans.uScans.value,1);
  assert.deepEqual(requests,["orizaba/surfaces-1024.webp","orizaba/relief-1024.webp"]);
  assert.deepEqual(p.files,["orizaba/relief-1024.webp"]);
  assert.deepEqual(p.decoded,p.files);
  assert.equal(p.open.size,1);
});

test("A failed HTTP response releases its bitmap sibling without another network path",async t=>{
  const p=await setup(t);
  blobSupport(p);
  const fetch=globalThis.fetch;
  p.replace("fetch",async path=>path.includes("relief")?{ok:false,status:503}:fetch(path));
  p.play();await p.tick(3);
  p.fallback();
  assert.equal(p.open.size,0);
  assert.equal(p.files.length,0);
  assert.equal(p.uploaded.length,0);
});

test("A context reset during bitmap decode drops both old sources before retrying",async t=>{
  const p=await setup(t), held=Promise.withResolvers();
  blobSupport(p);
  p.delayDecode=path=>path.includes("relief")?held.promise:undefined;
  p.play();await p.tick(2);
  assert.equal(p.open.size,1);
  p.domElement.dispatchEvent(new Event("webglcontextlost"));
  p.domElement.dispatchEvent(new Event("webglcontextrestored"));
  held.resolve();await flush();
  p.fallback();
  assert.equal(p.open.size,0);
  assert.equal(p.uploaded.length,0);
  p.play();await p.tick(4);
  assert.equal(p.open.size,2);
  assert.equal(p.scans.uScans.value,1);
});
