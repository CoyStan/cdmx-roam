// Run with a Chromium instance and a local game URL. Inspect the actual three-dimensional
// texture uploads, including the one after a simulated GPU reset. No pixel buffers are pinned.
"use strict";
const assert = require("node:assert/strict");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

function instrument(size) {
  const calls = [], refs = new Set(), gl = WebGL2RenderingContext.prototype;
  const born = new WeakMap(), stale = {};
  let generation=0;
  window.addEventListener("webglcontextrestored",()=>generation++,true);
  for(const type of ["Texture","Framebuffer","Renderbuffer","Buffer","VertexArray","Program","Shader"]) {
    const create=gl["create"+type], destroy=gl["delete"+type];
    gl["create"+type]=function(...args){
      const resource=create.apply(this,args);
      if(resource) born.set(resource,generation);
      return resource;
    };
    gl["delete"+type]=function(resource) {
      if (born.has(resource) && born.get(resource)!==generation)
        stale[type]??=new Error("Old "+type).stack;
      return destroy.call(this,resource);
    };
  }
  const prev = gl.texSubImage3D;
  gl.texSubImage3D = function(...args) {
    const r = prev.apply(this, args);
    const [target, level,,,, w, h, n,,, pixels] = args;
    if (target === gl.TEXTURE_2D_ARRAY && !level && w === size && h === size && n === 8) {
      if (!ArrayBuffer.isView(pixels) || pixels.byteLength !== w*h*n*4) throw Error("Missing street pixels");
      const words = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.byteLength >>> 2);
      let hash = 0x811c9dc5;
      for (let i=0; i<words.length; i++) hash=Math.imul(hash ^ words[i], 0x01000193);
      calls.push({w,h,n,hash:hash>>>0});
      refs.add(new WeakRef(pixels.buffer));
    }
    return r;
  };
  window.groundProbe = () => ({
    calls, stale, retained:[...new Set([...refs].map(ref=>ref.deref()))].reduce((s,buffer)=>s+(buffer?.byteLength||0),0),
    transfers:performance.getEntriesByType("resource").filter(e=>e.name.includes("/ground/")).length,
    draws:window.__town.info.calls,
  });
}

async function check(browser, raw, cases=["desk-high","desk-medium","phone-high"], out) {
  if (out) mkdirSync(out,{recursive:true});
  for (const name of cases) {
    const phone = name.startsWith("phone"), tier = name.split("-")[1], size = phone ? 256 : tier==="high" ? 1024 : 512;
    const viewport = phone ? {width:390,height:844} : {width:1280,height:720};
    const ctx = await browser.newContext({viewport,screen:viewport,deviceScaleFactor:phone?2:1,
      locale:"en-US",isMobile:phone,hasTouch:phone});
    const p = await ctx.newPage(), dev = await ctx.newCDPSession(p);
    const failures=[], records=[];
    p.on("pageerror",e=>failures.push(e.message));
    p.on("console",m=>{if (m.type()==="error" || /INVALID_(ENUM|VALUE|OPERATION)|OUT_OF_MEMORY/.test(m.text())) failures.push(m.text());});
    const record = async tag => {
      await p.waitForTimeout(1000);
      if(out) await p.screenshot({path:join(out,name+"-"+tag+".jpg"),quality:87});
      await dev.send("HeapProfiler.collectGarbage");
      const heap=await dev.send("Runtime.getHeapUsage");
      const probe=await p.evaluate(()=>window.groundProbe());
      records.push({tag,heap,...probe});
      console.log(name,tag,"MiB backing / streets",...( [heap.backingStorageSize,probe.retained].map(n=>(n/1048576).toFixed(2)) ),probe.calls.slice(-2).map(v=>v.hash));
      assert(probe.draws>0);
      return probe;
    };
    try {
      const url=new URL(raw); url.searchParams.set("q",tier);
      await p.addInitScript(instrument,size);
      await p.goto(url.href,{waitUntil:"domcontentloaded"});
      await p.waitForFunction(()=>window.__town?.ready,null,{timeout:90000});
      if (phone) await p.locator(".title .start").tap();
      else await p.keyboard.press("Enter");
      await p.waitForTimeout(1900);
      const before=await record("play");
      assert.equal(before.calls.length,2);
      assert.notEqual(before.calls[0].hash,before.calls[1].hash);
      const passes = name.includes("twice") ? 2 : 1;
      for (let i=1; i<=passes; i++) {
        // Fail if a reset requires re-downloading either atlas.
        if (i===1) await p.route("**/ground/**",route=>route.abort());
        await p.evaluate(()=>{
          window.loss=window.__town.g.renderer.getContext().getExtension("WEBGL_lose_context");
          window.loss.loseContext();
        });
        const status=p.getByText("Graphics paused",{exact:true});
        await status.waitFor();
        await p.waitForTimeout(450);
        await p.evaluate(()=>window.loss.restoreContext());
        await status.waitFor({state:"hidden",timeout:60000});
        await p.waitForFunction(n=>window.groundProbe().calls.length>=n && window.__town.info.calls>0,2*(i+1),{timeout:40000});
        const after=await record("restore"+i);
        assert.deepEqual(after.calls.slice(2*i),before.calls,"Both street textures return byte for byte");
        assert.equal(after.transfers,before.transfers,"Local compressed sources survive context loss");
      }
      console.log(name,"warnings and errors",failures.length, Object.keys(records.at(-1).stale));
      if (!name.includes("baseline")) {
        assert.deepEqual(failures,[]);
        for (const r of records) assert.equal(r.retained,0,"Released CPU texture buffers after "+r.tag);
      }
    } finally {
      if(out)writeFileSync(join(out,name+".json"),JSON.stringify({name,records,failures}));
      await ctx.close();
    }
  }
}
module.exports={check};
