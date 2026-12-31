"use strict";

// The runner reads exactly the curves, limits and checkpoints used by Luz.
// These source modules contain no runtime imports. Keep them in Node so
// nothing is installed on the game page or its update loop.
async function readSource(name) {
  const {readFileSync}=require("node:fs");
  const {join}=require("node:path");
  // The Windows browser host reads the same checkout as Linux. Use
  // Node 22's type erasure to avoid a platform-specific native addon.
  const {stripTypeScriptTypes}=require("node:module");
  const path=join(__dirname,"../src",name+".ts");
  const source=readFileSync(path,"utf8");
  const code=process.features.typescript ? stripTypeScriptTypes(source) :
    require("rolldown/utils").transformSync(path,source).code;
  return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
}
async function race(alternate) {
  const {course}=await readSource("v2/missions/course");
  const {sprint,detour}=await readSource("v2/missions/rides");
  return {road:course(alternate), start:sprint.start, gates:[alternate ? detour : sprint.stops[0],...sprint.stops.slice(1)]};
}
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Prefer the right track through Centro. Estimate the gap at each possible
// passing line, including the side of cars already level with the driver.
// The two narrow sections of Belisario have fixed street furniture.
function traffic(road) {
  const detour=road.end>4400,point={};
  let lane=1.15;
  return function plan(s,car,base) {
    const narrow=detour&&(s>645&&s<745||s>1210&&s<1290);
    const keepRight=detour&&s>1110&&s<1180;
    let preferred=keepRight?1.45:narrow?0:1.15;
    // Aim just inside the visible frame when traffic leaves a gap.
    // Follow its surveyed street, even on the longer Belisario line.
    if (car.frameCenter) {
      const [x,z]=car.frameCenter;
      road.at(road.project({x,z}),0,point);
      const offset=(z-point.z)*Math.sin(point.heading)-(x-point.x)*Math.cos(point.heading);
      preferred=offset-Math.sign(offset)*.7;
    }
    const lines=s<18?[1.15,2.2,2.95]:keepRight?[1.45,1.05]:
      narrow?[-.85,0,.95]:[preferred,-1.5,1.5,0,-2.18,2.25];
    if (s>=18&&s<73) lines.push(2.95);
    const options=lines.map(y=>({y,limit:base,cost:.52*Math.abs(y-lane)+(car.frameCenter ? 1.35 : .26)*Math.abs(y-preferred)}));
    for (const c of car.other||[]) {
      const pos=road.project(c),d=pos-s;
      const half=c.length/2+2;
      if (d< -half-3||d>48) continue;
      road.at(pos,0,point);
      const side=(c.z-point.z)*Math.sin(point.heading)-(c.x-point.x)*Math.cos(point.heading);
      const angle=point.heading-c.heading;
      const ahead=c.speed*Math.cos(angle),across=Math.sin(angle);
      const extra=Math.abs(across)*c.length*.45;
      if (Math.abs(side)>5+extra) continue;
      const buffer=c.width/2+.98+extra;
      for (const o of options) {
        const gap=Math.abs(side-o.y)-buffer;
        if (gap>.25) continue;
        if (d<half+.5) {
          if (gap<0) o.cost+=20+Math.min(1,-gap)*14;
          continue;
        }
        if (gap>=0) {o.cost+=.45;continue;}
        const metres=Math.max(0,d-half-2-car.speed*.22);
        const safe=Math.sqrt(Math.max(0,ahead)**2+12*metres);
        o.limit=Math.min(o.limit,safe);
        if (ahead<base-1) o.cost+=(1-d/60)*3;
      }
    }
    let best=-Infinity,velocity=base;
    for (const o of options) {
      const score=o.limit-o.cost;
      if (score>best) {best=score;lane=o.y;velocity=o.limit;}
    }
    return {lane,velocity};
  };
}

// Feedback for four digital buttons. Aim along the road and release the
// steering just before the heading catches up, allowing for yaw inertia.
function createPilot(road) {
  let last, yaw=0, lane=1.15, rethink=0, plan, blocked=0,reverse=0;
  const choose=traffic(road);
  const here={},aim={},probe={};
  return function control(car) {
    const {x,z,heading,speed}=car;
    const s=road.project(car);
    const limit=road.at(s,0,here);
    const h=here.heading,sn=Math.sin(h),cs=Math.cos(h);
    const side=(z-here.z)*sn-(x-here.x)*cs;
    let dt=clamp(car.dt || .04,.006,.18);
    // A slow rendering frame can be longer than the 50 ms simulation cap.
    if (last&&speed>4) dt=clamp(Math.hypot(x-last.x,z-last.z)/speed,.006,.18);
    if (last) yaw+= (clamp(wrap(last.heading-heading)/dt,-1.8,1.8)-yaw)*Math.min(1,dt*18);
    last=car;
    if (!plan || (rethink-=dt)<=0) {
      plan=choose(s,car,Math.min(26,limit));
      rethink=.11;
    }
    const step=dt*clamp(speed*.39,1.5,4.8);
    lane+=clamp(plan.lane-lane,-step,step);
    const look=clamp(2.8+.52*speed,5.6,18);
    const ahead=road.at(s+look,lane,aim);
    const soon=road.at(s+Math.max(2,speed*.17),lane,probe);
    const bearing=Math.atan2(aim.x-x,aim.z-z);
    const turn=wrap(heading-bearing);
    const error=turn-yaw*(.095+.35*dt);
    const steer=Math.abs(error)>.011 ? Math.sign(error) : 0;
    let target=Math.min(26,limit,soon,Math.sqrt(ahead*ahead+11*look),plan.velocity);
    if (Math.abs(side-lane)>2.6 || Math.abs(turn)>.55) target=Math.min(target,9);
    blocked=speed<1.25&&s>4?blocked+dt:0;
    if (blocked>2.3) {reverse=.85;blocked=0;}
    if ((reverse-=dt)>0) return {s,lane,side,target:0,steer:0,pedal:-1,turn};
    const pedal=speed<target-.25 ? 1 : speed>target+.7 ? -1 : 0;
    return {s,lane,side,target,steer,pedal,turn};
  };
}
module.exports={race,createPilot,readSource};
