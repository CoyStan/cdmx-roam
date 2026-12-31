// A Playwright rider. Read only the game state. Real key presses or touch
// events steer, lift, honk, brake and come to a stop. No production imports.
"use strict";
const assert = require("node:assert/strict");
const {driver} = require("./atajo-pilot.cjs");

// Independently measured centre lines. The short first segment is the kink
// in Orizaba before Zacatecas. Three right-angle turns follow.
const streets = [[922.735,1327.97],[914.26,1292.23],[897.5,1223.65],
  [1145.24,1172.78],[1079.67,899.53],[801.9,957.18]];
const bearing = (a,b) => Math.atan2(b[0]-a[0],b[1]-a[1]);
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));

async function deliver(p, phone, shot, exchange) {
  const d=await driver(p,phone), until=Date.now()+120000;
  let leg=0, turning=false, last, yaw=0, called=0, answered=false;
  const seen = new Set();
  const read = () => p.evaluate(() => {
    const {g}=window.__town, panel=document.querySelector(".pt");
    const car=g.collider.dynamic.find(d=>d.owner?.tag==="turno-luz")?.owner;
    return {x:g.focus.x,z:g.focus.z,h:g.heading,v:g.speed,t:performance.now(),
      stage:panel?.dataset.stage,hint:panel?.dataset.hint,auto:!!g.bikeGuide,
      hand:!!document.querySelector(".pt-honk"),message:document.querySelector(".pt-message p")?.textContent,
      gap:car ? Math.hypot(car.x-g.focus.x,car.z-g.focus.z) : 1000,
      lead:car?.speed ?? 0, s:g.missionDrive?.metres};
  });
  const snap = async id => { if(!seen.has(id)){seen.add(id);await shot(id);} };
  let data;
  try {
    while(Date.now()<until) {
      const r=await read();
      assert(!r.auto);
      if (!data && r.stage==="stop") leg=4; // Restored near the final curb.
      data=r;
      if (r.hint==="deliver") {
        await d.set();
        if (exchange) assert(answered,"missed Luz's reply");
        return;
      }
      if(last && r.t-last.t>9) {
        yaw = .5*yaw+.5*wrap(r.h-last.h)*1000/(r.t-last.t);
        last=r;
      } else if (!last) last=r;
      const a=streets[leg],b=streets[leg+1],h=bearing(a,b);
      const dx=b[0]-r.x,dz=b[1]-r.z;
      const distance=dx*Math.sin(h)+dz*Math.cos(h);
      const side=dz*Math.sin(h)-dx*Math.cos(h);
      const angle=wrap(r.h-h);
      if (leg<4 && distance<(leg===0?1.5:6.6) && Math.abs(side)<8) {
        turning=leg!==0; leg++;
        console.log("turno",leg,Math.round(r.v*3.6),"km/h",side.toFixed(1),"m");
        continue;
      }
      if (turning && Math.abs(angle)<.2) turning=false;
      const look=Math.max(4.8,4+r.v*.28);
      const error=angle + Math.atan(side/look) + yaw*.075;
      const steer=turning ? Math.sign(angle) : Math.abs(error) > .028 ? Math.sign(error) : 0;
      let speed=turning ? 8 : 21;
      if (leg>0 && leg<4) speed=Math.min(speed,Math.sqrt(64+15*Math.max(0,distance-13)));
      if (leg===4) {
        speed=Math.min(speed,Math.sqrt(3+13*Math.max(0,distance-10)));
        if (r.stage==="stop" && r.gap<10) speed=0;
        else if (r.gap<50) speed=Math.min(speed, Math.max(3,r.lead+.82*(r.gap-13)));
      }
      const gas=r.v<speed-.22, brake=r.v>speed+.98 || !speed;
      if (r.hand && !called && exchange) { await snap("beep"); called=Date.now(); }
      const now=Date.now();
      const since=now-called;
      const honk=called && (since<130 || since>420 && since<560);
      if (called && /salsa/i.test(r.message)) {
        answered=true; await snap("reply");
      }
      await d.set(brake?"s":gas?"w":"",steer>0?"d":steer<0?"a":"",honk?"h":"");
      if (leg===2 && distance<175 && distance>130 && !steer) await snap("first-turn");
      if (leg===4 && !turning && !steer) await snap("chase");
      if (r.s===undefined && r.stage!=="start" && (Math.abs(side)>8 || Math.abs(angle)>2.3))
        throw Error("Off the delivery route "+JSON.stringify({leg,r}));
      await d.wait(18);
    }
    throw Error("Delivery timeout "+JSON.stringify({leg,data}));
  } finally { await d.close(); }
}
module.exports={deliver};
