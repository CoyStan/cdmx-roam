// node scripts/test-barrido.mjs (Node 22). The street geometry and actual
// fleet have their own test-barrido-site.mjs. Here the real car, camera,
// shutter and ledgers run without a browser, GL context or image fixtures.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { after, test } from "node:test";
import { transformSync } from "rolldown/utils";
import { PerspectiveCamera, Vector3 } from "three";

const src = new URL("../src/", import.meta.url);
const load = (id, suffix = "") => import(new URL(id + ".ts" + suffix, src));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (!id.startsWith(".") || !ctx.parentURL?.startsWith(src.href)) return next(id, ctx);
    const url = new URL(id + ".ts", ctx.parentURL);
    url.search = new URL(ctx.parentURL).search;
    return { url:url.href, shortCircuit:true };
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href)) return next(url, ctx);
    const file = new URL(url);
    const source = file.pathname.endsWith("/drive/fleet.ts") ? "export const fleetFor = g => g.fleet" :
      file.pathname.endsWith("/drive/traffic.ts") ? "export const trafficReservations = new WeakMap()" :
      transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { format:"module", shortCircuit:true, source };
  },
});
function install(t, key, value) {
  const old = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {configurable:true, value});
  t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
}
const motion = {matches:false};
install({after}, "matchMedia", () => motion);
after(() => hooks.deregister());
const {openShutter} = await load("turno/barrido/shutter");
const {createLens, gradeShot, viewScale} = await load("turno/barrido/lens");
const {passAt, SWEEP_AT} = await load("turno/barrido/car");
const {LENS} = await load("turno/barrido/site");
const {trafficReservations} = await load("drive/traffic");
const jpeg = "data:image/jpeg;base64,/9j/2Q==";
const wide = {width:2560,height:1080}, tall = {width:720,height:1600};

function canvas(t) {
  const log = {draws:[], sheets:[], fault:""};
  install(t, "document", {
    createElement(type) {
      assert.equal(type, "canvas");
      const ctx = {
        drawImage(source, ...crop) {
          if (log.fault === "draw") throw Error("Lost context");
          log.draws.push({source,crop,alpha:this.globalAlpha});
        },
      };
      const sheet = {
        getContext:() => log.fault === "context" ? null : ctx,
        toDataURL(type) {
          if (log.fault === "encode") throw Error("Tainted");
          return type === "image/jpeg" && log.fault !== "empty" ? jpeg : "data:,";
        },
      };
      log.sheets.push(sheet);
      return sheet;
    },
  });
  t.after(() => assert(log.sheets.every(s => !s.width && !s.height), "canvas retained"));
  return log;
}

test("exposure centres the visible crop, weights distinct frames and limits slow captures", t => {
  const log = canvas(t), shutter = openShutter(false);
  for (const time of [0,0,.02,.04]) assert.equal(shutter.frame(wide,time),undefined);
  assert.equal(shutter.frame(wide,.06),jpeg);
  assert.equal(log.draws.length,4);
  assert.deepEqual(log.draws[0].crop,[254,0,2052,1080,0,0,960,505]);
  assert.equal(log.draws[0].alpha,1);
  for (let i=1;i<4;i++) assert(log.draws[i].alpha>0 && log.draws[i].alpha<log.draws[i-1].alpha);
  assert.equal(openShutter(true).frame(tall,1),jpeg);
  assert.deepEqual(log.draws.at(-1).crop,[0,350,720,900,0,0,720,900]);
  const slow = openShutter(false);
  slow.frame(tall,1);
  assert.equal(slow.frame(tall,1.1),jpeg);
  assert.equal(log.draws.length,6);
});

test("final shutter closes even on a single frame, a clamped clock or a failed render", t => {
  const log = canvas(t);
  assert.equal(openShutter(false).frame(tall,5.25,true),jpeg);
  for (const start of [5.22,5.25]) {
    const s = openShutter(false);
    assert.equal(s.frame(tall,start),undefined);
    assert.equal(s.frame(tall,5.25,true),jpeg);
  }
  const pending = openShutter(false);
  pending.frame(tall,0);
  pending.dispose();
  assert.equal(openShutter(false).frame({width:0,height:0},0),"");
  for (const fault of ["draw","encode","context","empty"]) {
    log.fault = fault;
    assert.equal(openShutter(true).frame(tall,0),"");
  }
});

test("composition, timing and matching the pan all contribute to the sale", () => {
  const w = viewScale(16/9).halfWidth;
  assert.equal(gradeShot(SWEEP_AT,0,w,.6,0,false),"sharp");
  assert.equal(gradeShot(SWEEP_AT,0,w,0,0,false),"pass");
  assert.equal(gradeShot(SWEEP_AT,0,w,.6,.5,false),"pass");
  assert.equal(gradeShot(SWEEP_AT,0,w,0,0,true),"sharp");
  assert.equal(gradeShot(SWEEP_AT+.8,0,w,.6,0,false),"pass");
  assert.equal(gradeShot(SWEEP_AT+1.9,0,w,.6,0,false),"miss");
  assert.equal(gradeShot(SWEEP_AT,Math.PI,w,.6,0,false),"miss");
});

function camera(t, source, fixed=false, traffic=false) {
  motion.matches = fixed;
  const before = {}, cars = new Set();
  const priorMask = () => false;
  const fleet = {
    traffic, omitFromShot:priorMask,
    add() {
      const car = {kind:{radius:.3,spec:{wheelbase:2.4,suspension:{roll:.02,pitch:.03}}}};
      cars.add(car);
      return car;
    },
    remove(car) { assert(cars.delete(car)); },
  };
  const g = {fleet, camera:new PerspectiveCamera(57,source.width/source.height),
    collider:{floor:()=>0,dynamic:[]},renderer:{domElement:source},portraitSpace:before};
  const lens = createLens(g);
  t.after(() => {
    lens.dispose();
    assert.equal(g.portraitSpace,before);
    assert.equal(g.camera.fov,57);
    assert.equal(cars.size,0);
    assert.equal(fleet.omitFromShot,priorMask);
    assert(!fleet.pilot && !trafficReservations.has(fleet));
  });
  function tick(dt=.02) {
    if (fleet.traffic) fleet.pilot(dt);
    lens.update(dt);
  }
  return {g,lens,tick};
}

for (const mode of ["keys","drag","track","fixed"]) test("real pan across launch and exposure using "+mode, t => {
  canvas(t);
  const fixed = mode==="fixed", source = mode==="drag" || fixed ? tall : wide;
  const {g,lens,tick} = camera(t,source,fixed,mode==="track");
  if (fixed || mode==="track") lens.toggle();
  assert.equal(lens.mode(),fixed ? "fixed" : mode==="track" ? "track" : "free");
  assert(lens.start());
  tick(0);
  const first = g.camera.quaternion.clone();
  g.paused = true;
  tick();
  assert.equal(lens.time(),0);
  g.paused = false;
  for (let i=0;i<160;i++) {
    if (i===135) lens.hold("left",mode==="keys" || fixed);
    if (mode==="drag" && i>=135) lens.drag(-.0168);
    tick();
  }
  const at = passAt(SWEEP_AT), ray = g.camera.getWorldDirection(new Vector3());
  assert(Math.abs(lens.time()-SWEEP_AT)<.001);
  assert(g.camera.position.distanceTo(new Vector3(LENS.x,LENS.y,LENS.z))<.001);
  assert(ray.dot(new Vector3(at.x-LENS.x,0,at.z-LENS.z).normalize())>.999);
  if (fixed) assert(first.angleTo(g.camera.quaternion)<.001);
  assert(lens.ready() && lens.locked());
  assert.equal(lens.expose(),"sharp");
  assert.equal(lens.expose(),undefined);
  lens.release();
  let result;
  for (let i=0;i<14 && !result;i++) { tick(); result = lens.afterRender(); }
  assert.deepEqual(result,{image:jpeg,grade:"sharp"});
  assert.equal(lens.afterRender(),undefined);
  lens.park();
  assert(!g.fleet.pilot && !trafficReservations.has(g.fleet));
});

test("shutter in the final update yields a miss and immediately permits another lap", t => {
  canvas(t);
  const {lens,tick} = camera(t,tall);
  assert(lens.start());
  for (let i=0;i<104;i++) tick(.05);
  tick(.04);
  assert(!lens.done());
  assert.equal(lens.expose(),"miss");
  tick(.02);
  assert(lens.done());
  assert.equal(lens.afterRender()?.grade,"miss");
  assert(lens.start());
  assert.equal(lens.time(),0);
});

test("a busy lane can be retried and cancelling mid-exposure restores the prior mask", t => {
  const log = canvas(t), {g,lens,tick} = camera(t,tall);
  const mask = g.fleet.omitFromShot;
  const prior = {};
  trafficReservations.set(g.fleet,prior);
  assert(!lens.start());
  assert.equal(trafficReservations.get(g.fleet),prior);
  trafficReservations.delete(g.fleet);
  assert(lens.start());
  tick();
  lens.expose();
  assert.equal(lens.afterRender(),undefined);
  assert(log.sheets[0].width>0);
  lens.dispose();
  assert.equal(log.sheets[0].width,0);
  assert.equal(g.fleet.omitFromShot,mask);
  assert.equal(lens.afterRender(),undefined);
});

// Each tab has isolated module-level caches but shares the origin's disk.
let serial=0;
async function tab() {
  const suffix = "?tab="+ ++serial;
  return {...await load("turno/portfolio/wallet",suffix), ...await load("turno/barrido/print",suffix),
    book:await load("turno/portfolio/book",suffix)};
}
const shift = "cdmx-turno-v1", receipt = "cdmx-fotoroma-wallet-v1-barrido";
function origin(t) {
  const disk = new Map([["cdmx-turno-foto-v1","original portrait"],[shift,JSON.stringify({runs:1,paid:85})]]);
  const store = {
    disk,blocked:false,full:false,
    getItem(id) {
      if (this.blocked) throw new DOMException("Blocked","SecurityError");
      return disk.get(id) ?? null;
    },
    setItem(id,value) {
      if (this.blocked || this.full) throw new DOMException("Full","QuotaExceededError");
      disk.set(id,String(value));
    },
  };
  install(t,"localStorage",store);
  install(t,"window",new EventTarget());
  t.after(() => assert.equal(disk.get("cdmx-turno-foto-v1"),"original portrait"));
  return store;
}

test("the receipt requires a finished shift, pays only the upgrade and survives stale replays", async t => {
  const {disk} = origin(t), a = await tab(), b = await tab();
  const paid = disk.get(shift);
  disk.delete(shift);
  assert.equal(a.sellSweep(true),0);
  assert.equal(a.sweepFee(),0);
  disk.set(shift,paid);
  assert.equal(a.sellSweep("sharp"),0);
  assert.equal(b.balance(),85);
  assert.equal(a.sellSweep(false),95);
  assert.equal(a.sellSweep(false),0);
  assert.equal(b.sellSweep(true),30);
  assert.equal(a.sellSweep(false),0);
  assert.equal(a.sellSweep(true),0);
  assert.equal(a.sweepFee(),125);
  assert.equal((await tab()).balance(),210);
  assert.equal(disk.get(shift),paid);
});

test("a completed legacy shift without its amount unlocks and credits the same fee", async t => {
  const {disk} = origin(t), a = await tab();
  disk.set(shift,JSON.stringify({runs:1}));
  assert.equal(a.balance(),0);
  assert.equal(a.sellSweep(false),95);
  assert.equal((await tab()).balance(),95);
  assert.equal(a.sellSweep(true),30);
  assert.equal(a.balance(),125);
  assert.deepEqual(JSON.parse(disk.get(shift)),{runs:1});
});

test("a blocked stale sale cannot displace another tab’s better receipt", async t => {
  const store = origin(t), a = await tab(), b = await tab();
  assert.equal(a.balance(),85);
  store.blocked=true;
  assert.equal(a.sellSweep(false),95);
  assert.equal(a.balance(),180);
  assert(a.walletTemporary());
  store.blocked=false;
  assert.equal(b.sellSweep(true),125);
  assert.equal(a.sweepFee(),125);
  assert(!a.walletTemporary());
  assert(!store.disk.has(receipt));
  assert.equal(a.balance(),210);
});

test("a provisional sale cannot persist the scooter expense before the income", async t => {
  const store = origin(t), a = await tab();
  for (const id of a.book.sequence) assert(a.book.submit(id,0,false,jpeg,id==="studio"?"vera":undefined));
  assert.equal(a.balance(),885);
  assert(!a.buy());
  store.full=true;
  assert.equal(a.sellSweep(false),95);
  assert(a.buy());
  assert.equal(a.balance(),30);
  assert(a.walletTemporary());
  assert.equal((await tab()).balance(),885);
  store.full=false;
  assert(!a.walletTemporary());
  const b = await tab();
  assert(b.readWallet().owned);
  assert.equal(b.balance(),30);
  assert.equal(b.sellSweep(true),30);
  assert.equal(b.balance(),60);
});

test("a full print slot keeps the local photo until another tab changes the wall", async t => {
  const store = origin(t), a = await tab(), b = await tab();
  let updates=0;
  window.addEventListener("cdmx-barrido",() => updates++);
  assert(!a.mountPrint("bad data"));
  assert(!a.mountPrint(jpeg+"x".repeat(900000)));
  assert.equal(updates,0);
  assert(a.mountPrint(jpeg));
  const local = jpeg.replace("2Q","1Q"), remote = jpeg.replace("2Q","3Q");
  store.full=true;
  assert(!a.mountPrint(local));
  assert(a.printTemporary());
  assert.equal(a.mountedPrint(),local);
  assert.equal(b.mountedPrint(),jpeg);
  store.full=false;
  assert(b.mountPrint(remote));
  assert.equal(a.mountedPrint(),remote);
  assert(!a.printTemporary());
  assert.equal(updates,3);
  store.disk.set(a.sweepKey,"data:text/html,corrupt");
  assert.equal((await tab()).mountedPrint(),undefined);
});
