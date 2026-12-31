// Offline trip through the production router and fixed-step scooter. Only
// the asset URL and fetch have local stand-ins. Traffic fixtures are scripted.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const load = name => import(new URL(name + ".ts", src));
const hooks = registerHooks({
  resolve(id, context, next) {
    if (!id.startsWith(".") || !context.parentURL?.startsWith(src.href)) return next(id, context);
    const url = new URL(id, context.parentURL);
    if (!url.pathname.endsWith(".json")) url.pathname += ".ts";
    return { url: url.href, shortCircuit: true };
  },
  load(url, context, next) {
    if (url.endsWith("/scripts/region.json"))
      return { format: "module", source: "export default " + readFileSync(new URL(url), "utf8"), shortCircuit: true };
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/route-driver.ts")) return next(url, context);
    const file = new URL(url);
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { format: "module", source, shortCircuit: true };
  },
});
const { createTestDriver } = await import("./route-driver.ts");
const { createCup } = await load("turno/portfolio/atole");
const { RoadRouter } = await load("core/navigation-router");
const { loadGraph } = await load("core/graph");
const { advance, createBody, clamp, STEP } = await load("drive/body");
hooks.deregister();
const fetch = globalThis.fetch;
globalThis.fetch = async path => new Response(readFileSync(new URL("../public/" + path, import.meta.url)));
const graph = await loadGraph().finally(() => { globalThis.fetch = fetch; });
const router = new RoadRouter(graph);

const spec = {
  motorcycle: true, wheelbase: 1.395, wheelRadius: .235, reverseKmh: 10,
  accel: 11.6, brake: 14.9, steerLow: 42 * Math.PI / 180, steerHigh: 4.4 * Math.PI / 180,
  yawResponse: 14.1, cornering: 1.4, grip: 9.6, driftGrip: 2.1, driftYaw: 1.15,
  suspension: { frequency: 12.2, damping: .68, pitch: .007, roll: -.017, bounce: .009 },
};
const atole = router.route({ x: 922.48, z: 1326.85 }, { x: -39, z: 31 }, false);
const film = router.route({ x: 2772.6, z: -808.14 }, { x: 889.52, z: 1219.4 }, false);

// Same centreline projection as Navigator.track. Keep this test independent
// of the route worker, browser and game loop.
function track(nav, pos) {
  let best = Infinity;
  const points = nav.route.points;
  for (let i = 0; i+1 < points.length; i++) {
    const a = points[i], b = points[i+1], dx = b.x-a.x, dz = b.z-a.z;
    const f = clamp(((pos.x-a.x)*dx+(pos.z-a.z)*dz)/(dx*dx+dz*dz), 0, 1);
    const err = (pos.x-a.x-dx*f)**2 + (pos.z-a.z-dz*f)**2;
    if (err < best) {
      best = err;
      nav.segment = i;
      nav.progressM = a.distanceM + f*(b.distanceM-a.distanceM);
    }
  }
  return Math.sqrt(best);
}

function simulate(body, input, guide, dt) {
  const ease = r => 1 - Math.exp(-dt*r);
  const excess = body.forward-guide.speed;
  const gas = guide.speed <= .01 ? 0 : body.forward > 0 ? clamp(.1-excess*.55, 0, 1) : 1;
  const brake = excess > .3 ? clamp(excess*.28, 0, .86) : 0;
  input.throttle += (gas-input.throttle)*ease(gas > input.throttle ? 6 : 14);
  input.brake += (brake-input.brake)*ease(brake > input.brake ? 11 : 20);
  if (gas < .02 && input.throttle < .05) input.throttle = 0;
  if (brake < .02 && input.brake < .05) input.brake = 0;
  const unwind = Math.abs(guide.steer) < Math.abs(input.steer) || guide.steer*input.steer < 0;
  input.steer += (guide.steer-input.steer)*ease(unwind ? 28 : 9);
  for (let j = 0; j < Math.round(dt / STEP); j++) advance(body,spec,128/3.6,input);
}

function run(route, hz) {
  const nav = { status: "active", route };
  const [a,b] = route.points;
  const body = createBody(a.x, a.z, Math.atan2(b.x-a.x, b.z-a.z));
  const help = createTestDriver(graph), cup = createCup();
  const input = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  const dt = 1/hz;
  let peak = 0, peakAt = 0, cruise = 0, slowest = Infinity;
  for (let i = 0; i < hz*450; i++) {
    const gap = track(nav, body);
    if (gap > peak) { peak = gap; peakAt = nav.progressM; }
    if (route.distanceM-nav.progressM < 3) {
      console.log(hz + " Hz, " + route.distanceM.toFixed(0) + " m in " + (i/hz).toFixed(1)
        + " s, max centreline gap " + peak.toFixed(2) + " m at " + peakAt.toFixed(0) + " m, cup " + cup.percent + "%");
      assert.ok(peak < 5, "stayed on the route");
      assert.ok(cruise >= 16 && slowest <= 8);
      assert.ok(cup.intact());
      return;
    }
    const speed = Math.hypot(body.vx,body.vz);
    const guide = help.update(nav, body.x, body.z, body.heading, speed, 0);
    assert.ok(guide, "lost guide at " + nav.progressM + " m, position " + body.x + ", " + body.z);
    assert.ok(Math.abs(guide.steer) <= 1 && guide.speed <= 16.5 && guide.speed >= 5.99);
    cruise = Math.max(cruise, speed);
    slowest = Math.min(slowest, guide.speed);
    simulate(body,input,guide,dt);
    cup.step(dt, Math.hypot(body.vx,body.vz), body.heading, body.roll);
  }
  assert.fail("did not finish at " + nav.progressM + " m");
}

const street = { points:[{x:0,z:0,distanceM:0},{x:0,z:260,distanceM:260}], distanceM:260 };
const twoLanes = { nearest: () => ({ dx:0,dz:1, edge: { fwd:2,back:0,lane:3.2 } }) };
const car = (x,z,speed = 0,heading = 0) => ({
  x,z,speed,heading,state:"ai",kind:{ length:4.4,width:1.94,nose:2.2,tail:-2.2 },
});
function trafficRide(hz, roads, cars, tick) {
  const help = createTestDriver(roads), cup = createCup();
  const nav = { status:"active", route:street };
  const body = createBody(roads ? -1.6 : 0, 10, 0);
  body.vz = body.forward = 16.6;
  const input = { steer:0, throttle:.02, brake:0, handbrake:false };
  let left = body.x;
  for (let i = 0; i < hz*13; i++) {
    tick?.(body,i/hz,cars);
    nav.progressM = body.z;
    const guide = help.update(nav,body.x,body.z,body.heading,body.forward,0,cars);
    assert.ok(guide);
    simulate(body,input,guide,1/hz);
    left = Math.max(left,body.x);
    cup.step(1/hz,body.forward,body.heading,body.roll);
    for (const c of cars) {
      const cos = Math.cos(c.heading), sin = Math.sin(c.heading);
      c.x += sin*c.speed/hz; c.z += cos*c.speed/hz;
      const dx = body.x-c.x, dz = body.z-c.z;
      assert.ok(Math.abs(dx*cos-dz*sin)>1.6 || Math.abs(dx*sin+dz*cos)>3.4,
        "clearance at " + i/hz + " s, " + body.x + ", " + body.z);
    }
  }
  assert.ok(cup.intact());
  return { body, left };
}

for (const hz of [20,60]) {
  test("atole to the Ángel at " + hz + " Hz", () => run(atole,hz));
  test("negative to Foto Roma at " + hz + " Hz", () => run(film,hz));
  test("hold behind a queue, then follow at " + hz + " Hz", () => {
    const {body,left} = trafficRide(hz,twoLanes,[car(-1.6,48),car(1.6,47)],(b,t,cars) => {
      if (t === 8) {
        assert.ok(b.forward < .05 && b.z > 36);
        for (const c of cars) c.speed = 8;
      }
    });
    assert.ok(body.z > 66 && left < -1.5);
  });
  test("pass only with a free adjacent lane and merge back at " + hz + " Hz", () => {
    const {body,left} = trafficRide(hz,twoLanes,[car(-1.6,48,5)]);
    assert.ok(left > 1 && body.x < -1.4 && body.z > 160);
  });
  test("yield to crossing traffic at " + hz + " Hz", () => {
    const {body} = trafficRide(hz,undefined,[car(13,37,8,-Math.PI/2)]);
    assert.ok(body.z > 140);
  });
}

test("manual steering wins, reverse and off-route headings never trigger a J-turn", () => {
  const route = { points: [{x:0,z:0,distanceM:0}, {x:0,z:60,distanceM:60}, {x:80,z:60,distanceM:140}], distanceM:140 };
  const nav = { status:"active", route, progressM:56, segment:0 };
  const help = createTestDriver();
  const manual = help.update(nav, 0,56,0,8,.75);
  assert.ok(manual && !manual.corner && manual.steer === .75);
  assert.ok(help.update(nav,0,56,0,8,0).steer < 0);
  assert.equal(help.update(nav,0,56,Math.PI,8,0), undefined);
  assert.equal(help.update(nav,45,56,0,8,0), undefined);
  assert.equal(help.update({...nav,status:"pending"},0,56,0,8,0), undefined);
  assert.equal(help.update({...nav,walkingM:20},0,56,0,8,0), undefined);
});

test("wait for a car on the shoulder at launch and release when the lane clears", () => {
  const help = createTestDriver();
  const nav = { status:"active", route:street, progressM:10 };
  const vocho = car(0,7,8);
  assert.equal(help.update(nav,-3.2,10,0,.3,0,[vocho]).speed, 0);
  assert.equal(help.update(nav,-3.2,10,0,.3,.75,[vocho]).steer, .75);
  assert.ok(help.update(nav,-3.2,10,0,.3,.75,[vocho]).speed > 0);
  vocho.z = 24;
  assert.ok(help.update(nav,-3.2,10,0,.3,0,[vocho]).speed > 0);
});

test("a one-lane road, player vehicle or ghost cannot trigger an automatic pass", () => {
  const help = createTestDriver();
  const nav = { status:"active", route:street, progressM:10 };
  const blocker = car(0,39);
  assert.equal(help.update(nav,0,10,0,16,0,[blocker]).steer, 0);
  assert.ok(help.update(nav,0,10,0,16,0,[blocker]).speed < 16);
  const ignore = [{...blocker,state:"player"},{...blocker,ghost:true}];
  assert.equal(help.update(nav,0,10,0,16,0,ignore).speed, 16.5);
});
