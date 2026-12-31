// Playwright test driver for the longer trips. Observe a GPS line (or
// the straight boulevard between two known marks). Send physical keys
// and touch points. No app import, position edits or control injection.
"use strict";
const {driver} = require("./atajo-pilot.cjs");

async function roadPilot(page,touch,line) {
  // Both the mission taxi and the bike display paired direction pads.
  const d = await driver(page,touch);
  const read = await page.evaluateHandle(line => {
    const {g,nav,fleet} = window.__town;
    const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
    const bike = g.vehicle === "moto";
    let prev=g.heading, last=performance.now(), yaw=0, held=0;
    // A stopped driver can be yielding to our turn. Check the actual
    // body of the vehicle, since its projected width across our old
    // heading can cover both sides of a perfectly usable gap.
    function gap(h,delta) {
      const curve=Math.max(-.20,Math.min(.20,delta*.36));
      const hx=Math.sin(h), hz=Math.cos(h);
      for (const c of fleet.cars) {
        if (c.stored || c.ghost || c.state==="player") continue;
        const dx=c.x-g.focus.x, dz=c.z-g.focus.z, s=dx*hx+dz*hz;
        if (s < -1 || s>13 || Math.abs(dz*hx-dx*hz)>9) continue;
        if (s>0 && c.speed>.6 && Math.abs(Math.cos(c.heading-h))<.8) return false;
        const reach=bike?2.8:4.5;
        for(let d=bike?.7:1.55;d<reach;d+=.35) {
          const bearing=h+curve*d*.5;
          if (c.reach(g.focus.x+d*Math.sin(bearing),g.focus.z+d*Math.cos(bearing))<(bike?.54:1.13)) return false;
        }
      }
      return true;
    }
    function point(distance) {
      if (line) {
        const [a,b] = line, h=Math.atan2(b.x-a.x,b.z-a.z);
        const dx=Math.sin(h), dz=Math.cos(h);
        const left=Math.max(0,(b.x-g.focus.x)*dx+(b.z-g.focus.z)*dz-distance);
        return {x:b.x-left*dx,z:b.z-left*dz};
      }
      const {route,progressM,destination}=nav.snapshot;
      if (!route?.points.length) return destination;
      const pts=route.points, s=Math.min(route.distanceM,progressM+distance);
      let i=1;
      while (i<pts.length-1 && pts[i].distanceM<s) ++i;
      const a=pts[i-1],b=pts[i], f=(s-a.distanceM)/(b.distanceM-a.distanceM||1);
      const dx=b.x-a.x, dz=b.z-a.z, len=Math.hypot(dx,dz)||1;
      const hit=g.graph.nearest((a.x+b.x)/2,(a.z+b.z)/2,1,e=>e.cls<=5);
      let side=0;
      if (hit) {
        const e=hit.edge, lanes=dx*hit.dx+dz*hit.dz>0?e.fwd:e.back;
        if (lanes) side=((e.fwd+e.back)/2-lanes+(e.fwd&&e.back?0:Math.floor(lanes/2))+.5)*e.lane;
      }
      return {x:a.x+f*dx-side*dz/len,z:a.z+f*dz+side*dx/len};
    }
    return () => {
      const v=g.speed, h=g.heading, now=performance.now();
      if (now-last>9) {
        yaw=.48*yaw+.52*wrap(h-prev)*1000/(now-last);
        prev=h; last=now;
      }
      const look=(bike?4.4:5.6)+v*.32, target=point(look), next=point(look+12);
      if (!target || !next) return {pedal:"",turn:"",limit:0};
      const aim=Math.atan2(target.x-g.focus.x,target.z-g.focus.z);
      const bend=Math.abs(wrap(aim-Math.atan2(next.x-target.x,next.z-target.z)));
      const error=wrap(h-aim)+yaw*(bike?.095:.12);
      const turn=Math.abs(error)<.032?"":error>0?"d":"a";
      let limit = Math.max(bike?6.5:5,16-11*Math.max(bend,Math.abs(error)));
      // Look through the windshield before applying the accelerator.
      const hx=Math.sin(h), hz=Math.cos(h);
      if (fleet) for (const c of fleet.cars) {
        if (c.stored || c.ghost || c.state==="player") continue;
        const dx=c.x-g.focus.x, dz=c.z-g.focus.z, s=dx*hx+dz*hz;
        if (s<=0 || s>32) continue;
        const a=c.heading-h, side=dz*hx-dx*hz;
        const width=Math.abs(Math.cos(a))*c.kind.width+Math.abs(Math.sin(a))*c.kind.length;
        if (Math.abs(side) > width*.5 + (bike?.57:1)) continue;
        const ahead=Math.max(0,Math.cos(a)*c.speed);
        limit=Math.min(limit,Math.max(0,ahead+.85*(s-c.kind.length*.5-(bike?3:4.6))));
      }
      if (v>=1.5 || limit>2.4) held=0;
      else if (!held) held=now;
      if (held && now-held>1800 && fleet && gap(h,wrap(aim-h))) limit=2.6;
      return {turn,limit,pedal:v<limit-.22?"w":v>limit+.85?"s":""};
    };
  },line);
  return {
    async step() {
      const {turn,pedal,limit}=await read.evaluate(get=>get());
      await d.set(pedal,turn);
      return limit;
    },
    release:()=>d.set(),
    brake:()=>d.set('s'),
    async close() { await d.close(); await read.dispose(); },
  };
}
module.exports={roadPilot};
