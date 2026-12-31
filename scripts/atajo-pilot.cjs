// Real keyboard / DevTools touch events only. No route, timing or transform
// setters. Street tangents are measured independently of the game's gates.
"use strict";
const assert = require("node:assert/strict");
const start = [885,1324.707], fork = [1041.79,1291.886];
const home = [[1353.035,1564.244],[995.399,1637.888],[930.1,1361]];
const routes = {
  avenue: [start,[1381.547,1222.526],...home],
  cut: [start,fork,[1091.498,1506.11],[1362.556,1448.574],...home],
};
const heading = (a,b) => Math.atan2(b[0]-a[0],b[1]-a[1]);
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
const pads = {w:"gas",a:"turn-left",s:"brake",d:"turn-right",Space:"drift",h:"horn"};

async function driver(page, touch) {
  const cdp = touch && await page.context().newCDPSession(page);
  const pressed = new Map();
  const click = selector => page.locator(selector)[touch ? "tap" : "click"]({timeout:6500});
  const wait = ms => page.waitForTimeout(ms);
  const key = code => page.keyboard.press(code);
  const read = () => page.evaluate(() => {
    const { g } = window.__town;
    const panel = document.querySelector(".aj");
    return {
      x:g.focus.x, z:g.focus.z, h:g.heading, v:g.speed, first:g.firstPerson, car:g.vehicle,
      paused:g.paused, t:performance.now(), phase:panel?.dataset.phase, branch:panel?.dataset.route,
      timer:panel?.querySelector("time")?.textContent, reset:!!panel?.querySelector(".aj-rescue:not([hidden])"),
      split:panel?.querySelector(".aj-cross:not([hidden])")?.textContent,
    };
  });
  async function set(...keys) {
    for (const [k,point] of pressed) if (!keys.includes(k)) {
      if (touch) await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[point]});
      else await page.keyboard.up(k);
      pressed.delete(k);
    }
    for (const k of keys) if (k && !pressed.has(k)) {
      if (!touch) { await page.keyboard.down(k); pressed.set(k,null); continue; }
      const pad = await page.locator(k==="h" ? ".tools .horn" : ".pad."+pads[k]).boundingBox({timeout:1300});
      if (!pad && (await read()).phase === "finish") return;
      assert(pad, "Missing touch pedal "+k);
      const point = {x:pad.x+pad.width/2,y:pad.y+pad.height/2,
        id:2+Object.keys(pads).indexOf(k),radiusX:2,radiusY:2,force:.7};
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
      pressed.set(k,point);
    }
  }
  async function cancel() {
    if (!touch) return set();
    if (pressed.size) await cdp.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
    pressed.clear();
  }
  async function grid(button) {
    await set();
    const before = Date.now();
    if (button.startsWith(".")) await click(button);
    else await key(button);
    await page.waitForFunction(() => window.__town.g.vehicle === "deportivo" &&
      !window.__town.g.paused && document.querySelector(".aj[data-phase=grid]") &&
      window.__town.g.speed < .06, null, {timeout:20000});
    return Date.now()-before;
  }
  async function leave() {
    await set();
    const r = await read();
    if (touch) await click(r.phase === "finish" ? ".aj-roam" : ".aj-exit");
    else await key("q");
    await page.locator(".aj").waitFor({state:"detached",timeout:3000});
  }
  return {read,set,wait,click,key,cancel,grid,leave,touch,
    retry:() => grid(touch ? ".aj-retry" : "r"),
    async close() { await set(); if (cdp) await cdp.detach(); },
  };
}

// Two deliberate lane changes between the fruit stalls, referenced to the
// actual kerb line. Cut callers skip this section entirely.
function throughMarket(p,look) {
  const a = 1.772175, mx = Math.sin(a), mz = Math.cos(a);
  const dx = p.x-fork[0], dz = p.z-fork[1];
  const s = Math.hypot(fork[0]-start[0],fork[1]-start[1]) + dx*mx + dz*mz;
  if (s<150 || s>=460) return;
  function ease(from,to) {
    const t = clamp((s+look+p.v*.02-from)/(to-from),0,1);
    return t*t*(3-2*t);
  }
  const lane = -.4 + 3.38*ease(192,284) - 5.96*ease(328,365) + 2.98*ease(389,444);
  return {s,side:dx*mz-dz*mx+lane};
}

async function lap(d, branch, {max=35, weave=true, observe, startLeg=0, timeout=95000}={}) {
  const path = routes[branch], deadline = Date.now()+timeout;
  let leg = startLeg, swinging = false, exiting = false, last, split;
  const turns = [];
  try {
    while (Date.now()<deadline) {
      const r = await d.read();
      if (r.split) split = r.split;
      if (r.phase === "finish") {
        assert.equal(r.branch,branch);
        assert(split, "The crossing split was never shown");
        return {turns,split,finish:r.timer};
      }
      assert(r.phase && !r.paused && r.car === "deportivo", "Lost driver or mission");
      assert(!r.reset, "Missed a gate on "+branch+", leg "+leg+" near "+Math.round(r.x)+","+Math.round(r.z));
      const dt = last ? (r.t-last.t)*.001 : 0;
      const yaw = dt>.008 ? wrap(r.h-last.h)/dt : 0;
      if (!last || dt>.008) last=r;
      const a = path[leg], b = path[leg+1], c = path[leg+2];
      const h = heading(a,b), upcoming = c ? wrap(heading(b,c)-h) : 0;
      const mx = Math.sin(h), mz = Math.cos(h);
      const along = (b[0]-r.x)*mx+(b[1]-r.z)*mz, side = (r.x-b[0])*mz-(r.z-b[1])*mx;
      const angle = wrap(r.h-h), lead = clamp(r.v*.54,6,25);
      const market = weave && leg===0 && branch==="avenue" && throughMarket(r,lead);
      const error = angle+clamp(Math.atan((market ? market.side : side)/lead),-.66,.66);
      const cornerSpeed = 11.6;
      const entry = clamp(cornerSpeed**2/17.2*Math.tan(Math.abs(upcoming)/2)+cornerSpeed*.14,1,19);
      if (c && along<entry && Math.abs(side)<16) {
        turns.push([leg,r.v,side,r.t]);
        ++leg;
        swinging=exiting=true;
        continue;
      }
      if (!c && along < -12) throw Error("Passed finish without a flag on "+branch);
      if (swinging && Math.abs(angle)<.24) swinging=false;
      if (exiting && !swinging && Math.abs(angle)<.22 && Math.abs(side)<4.5) exiting=false;
      let limit = max;
      if (market && market.s<389) limit = Math.min(limit,Math.sqrt(26**2+30*Math.max(0,287-market.s)));
      if (c) limit = Math.min(limit,Math.sqrt(cornerSpeed**2+33.6*Math.max(0,along-entry-clamp(r.v*.17,1,12))));
      if (swinging || exiting) limit = Math.min(limit,cornerSpeed+(swinging ? 0 : 2));
      const correction = error+yaw*.11;
      const steer = swinging ? Math.sign(angle) : Math.abs(correction)>.025 ? Math.sign(correction) : 0;
      await d.set(r.v<limit-.22 ? "w" : r.v>limit+1 ? "s" : "",steer===1 ? "d" : steer===-1 ? "a" : "");
      if (observe) await observe(r,leg,along);
      await d.wait(22);
    }
    throw Error("Race timeout on "+branch);
  } finally { await d.set(); }
}
module.exports = {driver,lap};
