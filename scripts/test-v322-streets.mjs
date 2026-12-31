// node scripts/test-v322-streets.mjs http://127.0.0.1:5199/cdmx-roam/ out [chrome]
// Pass --baseline to record the same observations without the density assertions.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const streets = {
  opening: null,
  jalapa: [603.924,679.016,-3.033],
  morelia: [1300.891,661.391,.111],
  cordoba: [994.325,1122.383,-3.052],
  colima: [958.093,757.141,-1.467],
  guanajuato: [818.325,1139.16,1.907],
  frontera: [1227.988,804.443,-2.782],
  lopez: [2641.85,-310.416,-.255],
  veracruz: [2739.536,-1118.413,1.489],
  tacuba: [3000.028,-975.396,-1.856],
  regina: [3531.655,-53.114,1.563],
  tonala: [547.723,1042.038,.116],
  donceles: [3129.69,-1052.539,1.549],
};
function measure() {
  const {g} = window.__town, {focus, camera} = g;
  const ranges = [20,25,40,70,120];
  const point = focus.clone();
  function count(actors) {
    const all = ranges.map(()=>0), view = all.slice();
    let nearest = Infinity;
    for (const p of actors) {
      const d = Math.hypot(p.x-focus.x,p.z-focus.z);
      nearest = Math.min(nearest,d);
      point.set(p.x,p.y+.94,p.z).project(camera);
      const visible = Math.abs(point.x)<1 && Math.abs(point.y)<1 && Math.abs(point.z)<1 &&
        g.collider.sweep(camera.position.x,camera.position.z,p.x,p.z,p.y+1.2) >= .99;
      ranges.forEach((r,i)=>{ if(d<=r){ all[i]++; if(visible)view[i]++; } });
    }
    return {all,view,nearest};
  }
  const people = g.walkers.filter(p=>p.on);
  const cars = [...window.__fleet.cars].filter(c=>!c.ghost);
  return {ranges,at:focus.toArray(),people:count(people),total:people.length,cap:g.walkers.length,
    errands:people.filter(p=>p.chore).map(p=>p.chore),
    roles:people.filter(p=>Math.hypot(p.x-focus.x,p.z-focus.z)<25).map(p=>p.role),
    cars:count(cars),moving:count(cars.filter(c=>Math.abs(c.speed)>.25)),parked:count(cars.filter(c=>c.state==="parked"))};
}

export async function sample(browser,base,out,baseline=false) {
  mkdirSync(out,{recursive:true});
  const rows=[];
  for(const phone of [false,true]) {
    const device=phone?"phone":"desktop";
    const ctx=await browser.newContext(phone?{viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,locale:"es-MX"}:{viewport:{width:1280,height:720},locale:"en-US"});
    try {
      const page=await ctx.newPage(), errors=[];
      page.setDefaultTimeout(90000);
      page.on("pageerror",e=>errors.push(e.message));
      await page.addInitScript(()=>{localStorage.clear();let s=20261227;Math.random=()=>((s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296)});
      for(const time of ["dia","noche"]) {
        await page.goto(base+"?qa=1&q="+(phone?"medium":"high")+"&time="+time,{waitUntil:"domcontentloaded"});
        await page.waitForFunction(()=>window.__town?.ready);
        assert.equal(await page.evaluate(()=>window.__town.g.quality.mobile),phone);
        for(const [street,at] of Object.entries(streets)) {
          if(at) await page.evaluate(([x,z,heading])=>new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error("Travel timeout")),30000);
            const {g}=window.__town;
            g.on("teleport",p=>{if(p.x===x && p.z===z){clearTimeout(timer);resolve()}});
            g.emit("teleport",{x,z,heading,id:"test",es:"",en:"",sub:""});
          }),at);
          await page.evaluate(()=>new Promise(done=>{
            let n=82;function frame(){if(--n)requestAnimationFrame(frame);else done()}requestAnimationFrame(frame);
          }));
          const row={device,time,street,...await page.evaluate(measure)};
          assert(row.total<=row.cap && row.cap<=(phone?40:92));
          if(at)assert(Math.hypot(row.at[0]-at[0],row.at[2]-at[1])<2,street);
          rows.push(row);
          console.log(device,time,street,row.people.all[1],row.people.view[1],row.moving.all[2],row.parked.all[2]);
          if(time==="dia")await page.screenshot({path:resolve(out,device+"-"+street+".jpg"),quality:91});
          writeFileSync(resolve(out,"counts.json"),JSON.stringify(rows,null,1));
        }
      }
      assert.deepEqual(errors,[]);
    } finally {await ctx.close()}
  }
  if(!baseline)for(const device of ["desktop","phone"]){
    const day=rows.filter(r=>r.device===device && r.time==="dia"), night=rows.filter(r=>r.device===device && r.time==="noche");
    const sum=(list,key)=>list.reduce((n,r)=>n+r.people[key][1],0);
    const [lo,hi]=device==="phone"?[5,8]:[8,12];
    assert(day.filter(r=>r.people.all[1]>=lo&&r.people.all[1]<=hi).length>=11,device+" street density");
    assert(day[0].people.nearest<10 && day[0].parked.all[2]>0,device+" opening");
    assert(sum(day,"view")>sum(day,"all")*.5,device+" in view");
    assert(sum(night,"all")<sum(day,"all")*.8,device+" night");
  }
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const [base,out,channel]=process.argv.slice(2);
  const browser=await chromium.launch({channel:channel==="chrome"?channel:undefined});
  try{await sample(browser,base,out,process.argv.includes("--baseline"))}finally{await browser.close()}
}
