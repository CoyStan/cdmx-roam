// node scripts/test-segunda-night.mjs
// Exercise the real ride, rival and photo lines with a tiny fleet and no
// renderer. The player trace is scripted, not a benchmark of human driving.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { Scene } from "three";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const read = path => readFileSync(new URL("../public/" + path, import.meta.url));
const load = path => import(new URL(path + ".ts", src));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (!id.startsWith(".") || !ctx.parentURL?.startsWith(src.href)) return next(id, ctx);
    if (!/\.(ts|json)$/.test(id)) id += ".ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith("/drive/fleet.ts") ? "export class Car {} export const fleetFor = g => g.fleet"
      : url.endsWith("/drive/driving.ts") ? "export const drive = { peakThrottle:0 }"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { course } = await load("v2/missions/course");
const { createRide } = await load("v2/missions/drive");
const { createLuz } = await load("v2/missions/luz");
const { drive } = await load("drive/driving");
const { createExposures } = await load("v2/missions/exposure");
const { sprint, detour, fare } = await load("v2/missions/rides");
const { World } = await load("world/collide");
const { readTile } = await load("world/terrain");
hooks.deregister();

function game(collider = { dynamic: [], floor: () => 0, resolve: () => false }) {
  const kind = { width: 1.54, length: 4.05, radius: .32,
    discs: [1.19,0,-1.19].map(z => ({ z, r: .8 })) };
  const fleet = {
    cars: new Set(),
    add(id, state) {
      const car = { state, kind, speed: 0, steer: 0, spin: 0, vx: 0, vz: 0 };
      this.cars.add(car);
      return car;
    },
    remove(car) { this.cars.delete(car); },
  };
  return {
    fleet, collider, scene: new Scene(), mode: "drive", vehicle: "vocho_clasico",
    speed: 0, heading: -1.71, focus: { ...sprint.start }, lang: "es", time: "dia",
    input: { gas: 0, brake: 0, y: 0 }, emit() {},
    gridVocho(p) { Object.assign(this.focus, p); this.heading = p.heading; },
  };
}

test("A long read on the grid costs nothing. Either car can lock the chosen road at 195 m", () => {
  for (const playerFirst of [true,false]) {
    const g = game(), ride = createRide(g,sprint,{},() => false);
    for (let attempt = 0; attempt < 2; attempt++) {
      Object.assign(g.focus,sprint.start);
      g.speed = g.input.gas = 0;
      ride.seat();
      ride.start(0);
      const x = ride.rival.x;
      const side = (g.focus.z-ride.rival.z)*Math.sin(g.heading) -
        (g.focus.x-x)*Math.cos(g.heading);
      assert.ok(side>3 && side<3.3, "Keep both Vochos in separate lanes");
      for (let i = 0; i < 6100; i++) {
        g.fleet.pilot(.05);
        assert.equal(ride.update(.05,0),undefined);
      }
      assert.equal(ride.rival.x,x);
      const info = ride.display(0,"↑");
      assert.equal(info.top,"0:00 / 5:00");
      assert.equal(info.action,"Por Belisario");
      assert.ok(info.line.includes("30 s"));
      assert.equal(ride.toggle(),true);
      assert.equal(ride.stop(0),detour);
      g.speed = .1;
      ride.update(.05,0);
      g.fleet.pilot(.05);
      assert.equal(ride.rival.x,x, "an incidental bump started the race");
      if (attempt) drive.peakThrottle = .55;
      else g.input.gas = 1;
      ride.update(.05,0);
      drive.peakThrottle = 0;
      assert.equal(ride.display(0,"↗").action,"Por Tacuba");
      const cue = (direction,distanceM) => ride.display(0,"↗",{direction,distanceM}).detail;
      assert.match(cue("left",53.6), /^← 54 m/);
      assert.match(cue("right",5), /^→ Aquí/);
      assert.match(cue("u-turn",0), /^Da vuelta en U/);
      g.lang = "en";
      assert.match(cue("straight",148), /^↑ 148 m/);
      assert.equal(ride.display(0,"↗").action,"Via Tacuba");
      g.lang = "es";
      course(true).at(194,0,g.focus);
      g.fleet.pilot(.05);
      assert.equal(ride.toggle(),true);
      assert.equal(ride.stop(0),sprint.stops[0]);
      if (playerFirst) course(false).at(196,0,g.focus);
      for (let i = 0; i < (playerFirst ? 1 : 320); i++) g.fleet.pilot(.05);
      assert.equal(ride.toggle(),false);
      assert.equal(ride.display(0,"↑").action,"");
      ride.restore();
      assert.equal(g.time,"dia");
      assert.equal(g.fleet.cars.size + g.scene.children.length,0);
      assert.equal(g.fleet.pilot,undefined);
    }
  }
});

function place(g, mesh, along, side) {
  const dx = Math.sin(mesh.rotation.y), dz = Math.cos(mesh.rotation.y);
  g.focus.x = mesh.position.x + along*dx - side*dz;
  g.focus.z = mesh.position.z + along*dz + side*dx;
}

test("Both exposures sweep the centre, require a clean fast approach and cannot be farmed", () => {
  for (const hz of [15,30,60,120]) for (const step of [1,2]) {
    const g = game(), shots = createExposures(g), [mesh] = g.scene.children;
    const dt = 1/hz;
    for (const [speed,side,clean,hit] of [[20,1.95,true,true],[19,0,true,false],
      [32,-1.95,true,true],[32,2.05,true,false],[30,0,false,false]]) {
      shots.start(step);
      g.speed = speed;
      place(g,mesh,-125,side);
      assert.equal(shots.update(dt,true),false);
      assert.equal(shots.approaching,true);
      shots.suspend();
      assert.equal(mesh.visible,false);
      const cross = forward => {
        place(g,mesh,speed*dt*(forward ? .5 : -.5),side);
        return shots.update(dt,clean);
      };
      assert.equal(cross(false),false);
      assert.equal(cross(true),hit);
      assert.equal(cross(false),false);
      assert.equal(cross(true),false);
    }
    shots.start(step);
    place(g,mesh,-22,0);
    shots.update(dt,true);
    place(g,mesh,1,0);
    assert.equal(shots.update(dt,true),false);
    let disposed = 0;
    for (const o of [mesh.geometry,mesh.material]) o.addEventListener("dispose", () => disposed++);
    shots.dispose();
    assert.equal(disposed,2);
    assert.equal(g.scene.children.length,0);
  }
});

test("The shutter honours mute, stops on suspend and shares one cached sample", async () => {
  const g = game(), shots = createExposures(g), [mesh] = g.scene.children;
  let muted = true, heard = 0, stopped = 0, decoded = 0;
  const noop = () => {};
  const context = {
    currentTime: 0,
    decodeAudioData(data) { assert.ok(data.byteLength > 1000); decoded++; return { duration:.25 }; },
    createGain() {
      return { connect:noop, gain:{ setValueAtTime:noop, linearRampToValueAtTime:noop,
        cancelAndHoldAtTime:noop, setTargetAtTime:noop } };
    },
    createBufferSource() {
      return { connect:noop, playbackRate:{}, start() { heard++; }, stop() { stopped++; } };
    },
  };
  g.soundBus = () => muted ? null : { context, fx:{ context } };
  g.speed = 25;
  const old = globalThis.fetch;
  try {
    globalThis.fetch = async path => new Response(read(path));
    for (const step of [1,2]) {
      shots.start(step);
      muted = false;
      place(g,mesh,-90,0);
      shots.update(.05,true);
      await new Promise(resolve => setImmediate(resolve));
      place(g,mesh,-.65,0);
      shots.update(.05,true);
      muted = step === 2;
      place(g,mesh,.6,0);
      assert.equal(shots.update(.05,true),true);
      shots.suspend();
    }
    assert.deepEqual([decoded,heard,stopped],[1,1,1]);
  } finally { globalThis.fetch = old; shots.dispose(); }
});

test("Luz takes the same physical route regardless of the gap and stays behind a closed road", () => {
  const g = game(), h = game(), a = createLuz(g,() => false), b = createLuz(h,() => false);
  a.launch(); b.launch();
  course(false).at(540,0,h.focus);
  for (let i = 0; i < 400; i++) {
    g.fleet.pilot(.05); h.fleet.pilot(.05);
    assert.equal(a.car.x,b.car.x);
    assert.equal(a.car.z,b.car.z);
  }
  const x = b.car.x;
  h.collider.resolve = () => true;
  for (let i = 0; i < 100; i++) h.fleet.pilot(.05);
  assert.equal(b.car.x,x);
  assert.equal(b.car.speed,0);
  h.collider.resolve = () => false;
  for (let i = 0; i < 30; i++) h.fleet.pilot(.05);
  assert.ok(b.car.speed > 2);
  a.dispose(); b.dispose();
});

function box(state, p, width = 1.76, nose = 2.2, tail = -2.2) {
  const dx = Math.sin(p.heading), dz = Math.cos(p.heading);
  return {
    ...p, state, kind: { width, length: nose-tail, nose, tail }, speed:0, vx:0, vz:0, spinRate:0,
    reach(x,z) {
      const f = (x-p.x)*dx + (z-p.z)*dz, r = (z-p.z)*dx - (x-p.x)*dz;
      return Math.hypot(Math.max(0,Math.abs(r)-width/2),Math.max(0,f-nose,tail-f));
    },
  };
}

test("Luz passes a parallel parked Berlina on Tacuba but stops for its nose across her lane", () => {
  // A left-lane queue puts Luz on the right before the recorded pinch.
  // Keep the last taxi in place to close the escape lane. Use the sedan's
  // actual asymmetric fleet bounds for the body checks, as in Car.reach.
  const road = course(false);
  for (const hz of [15,60]) for (const turn of [0,.4]) {
    const g = game(), luz = createLuz(g,() => false);
    const before = {};
    road.at(860,-1.5,before);
    const taxi = box("ai", {x:2872.2004,z:-1000.507,heading:-1.72075});
    const parked = box("parked", {x:2870.94,z:-1006.34,heading:4.562442+turn},1.90,2.3,-2.475);
    g.fleet.cars.add(box("ai",before)).add(taxi).add(parked);
    luz.launch();
    const c = luz.car;
    let closest = Infinity, stopped = 0;
    for (let i=0; i<70*hz && c.x>2844; i++) {
      const {x,z,heading} = c;
      g.fleet.pilot(1/hz);
      assert.ok(Math.hypot(c.x-x,c.z-z) <= 30.1/hz);
      if (Math.abs(c.x-parked.x)>12) continue;
      if (c.speed<.5) stopped++;
      // Include the swept path between ticks, especially at 15 Hz.
      for (const a of [.25,.5,.75,1]) for (const d of c.kind.discs) {
        const h = heading + a*(c.heading-heading);
        const px = x+a*(c.x-x)+Math.sin(h)*d.z, pz = z+a*(c.z-z)+Math.cos(h)*d.z;
        closest = Math.min(closest,parked.reach(px,pz)-d.r,taxi.reach(px,pz)-d.r);
      }
    }
    assert.ok(closest>=.08 && closest<2, "Clear both cars at "+hz+" Hz, gap "+closest);
    if (turn) {
      assert.ok(c.x>parked.x && c.x<2878 && stopped>2*hz);
      assert.equal(c.speed,0);
    } else {
      assert.ok(c.x<=2844, "Parked car stalled Luz at "+c.x+", "+c.z);
      assert.equal(stopped,0);
    }
    luz.dispose();
  }
});

test("Both itineraries pass the same frames, with clearance on the real tiles and V2 contours", async t => {
  const world = new World(), old = globalThis.fetch;
  const tiles = new Set();
  for (const alternate of [false,true]) {
    const road = course(alternate), p = {};
    for (let s = 0; s <= road.end; s += 10) for (const lane of [-5,0,5]) {
      road.at(s,lane,p);
      tiles.add(Math.floor(p.x/512) + "," + Math.floor(p.z/512));
    }
  }
  try {
    globalThis.fetch = async path => new Response(read(path));
    const { heroes } = JSON.parse(read("landmarks/landmarks.json"));
    await world.load(heroes);
    for (const [id,polygons] of JSON.parse(gunzipSync(read("landmarks/v2-walls.bin")))) {
      for (const polygon of polygons) for (const ring of polygon) {
        for (let i = 0, x = 0, z = 0; i < ring.length; i += 2) {
          ring[i] = (x += ring[i])/1000;
          ring[i+1] = (z += ring[i+1])/1000;
        }
      }
      world.addLandmarkWalls(polygons, heroes.find(h => h.id === id));
    }
    for (const id of tiles) {
      const [cx,cz] = id.split(",").map(Number);
      world.add(await readTile({ cx,cz,size:512 }));
    }
  } finally { globalThis.fetch = old; }

  const g = game(world), shots = createExposures(g), [frame] = g.scene.children;
  for (const [step,s,y] of [[1,1260,2.8],[2,2420,-4.5]]) {
    shots.start(step);
    // Offset lanes use interpolated normals, projection uses segment tangents.
    assert.ok(Math.abs(course(false).project(frame.position) - s) < .1);
    assert.ok(Math.abs(course(true).project(frame.position) - s - 555) < .2);
    const centre = {};
    course(false).at(s,y,centre);
    assert.ok(Math.hypot(centre.x-frame.position.x,centre.z-frame.position.z) < .01);
    for (let x = -2; x <= 2; x += .5) for (let d = -12; d <= 12; d++) {
      place(g,frame,d,x);
      assert.ok(world.onRoad(g.focus.x,g.focus.z));
      assert.ok(world.floor(g.focus.x,g.focus.z,.15) < .06);
      assert.equal(world.resolve(g.focus,.8,.05,.45),false);
    }
  }
  shots.dispose();
  const times = [];
  for (const alternate of [false,true]) {
    const luz = createLuz(g,() => false);
    luz.choose(alternate); luz.launch();
    let t = 0;
    for (; t < 260 && !luz.finished; t += .05) {
      const { x,z } = luz.car;
      g.fleet.pilot(.05);
      assert.ok(Math.hypot(x-luz.car.x,z-luz.car.z) < 1.75);
      assert.ok(luz.car.y < .06, "Luz mounted the curb after " + t + " seconds");
    }
    assert.ok(luz.finished);
    times.push(t);
    luz.dispose();
  }
  assert.ok(Math.abs(times[1] - times[0] - 30) < .5);

  await t.test("Luz waits behind traffic at the Congreso steps and continues down Allende", () => {
    const road = course(true), stop = {};
    road.at(1175,1.5,stop);
    for (const hz of [20,60]) {
      const taxi = box("ai",stop);
      g.fleet.cars.add(taxi);
      const luz = createLuz(g,() => false);
      luz.choose(true);
      luz.launch();
      let queue = 0, waited = false;
      for (let i = 0; i < 110*hz; i++) {
        const s = road.project(luz.car);
        if (s>1285) break;
        if (s>1160 && ++queue === hz*6) g.fleet.cars.delete(taxi);
        if (g.fleet.cars.has(taxi) && s>1160 && luz.car.speed<.2) waited = true;
        g.fleet.pilot(1/hz);
        if (s>1160 && s<1175) assert.ok(luz.car.y<.06,"Vocho mounted the steps");
      }
      assert.ok(waited,"wait for the taxi at "+hz+" Hz");
      assert.ok(road.project(luz.car)>1285,"stranded at Congreso at "+hz+" Hz");
      luz.dispose();
    }
  });
});

// Follow the authored lines. Simulate a close pass by moving a car from
// ahead of the player's nose to beyond the rear bumper at relative speed.
function run({ alternate = false, speed = 25, passes = 0, latePasses = 0, jam = false, takePhotos = true } = {}) {
  const g = game(), records = {}, road = course(alternate);
  const ride = createRide(g,sprint,records,() => false);
  if (jam) g.collider.resolve = () => true;
  ride.seat(); ride.start(0);
  if (alternate) ride.toggle();
  g.speed = speed;
  g.input.gas = 1;
  const cars = Array.from({ length: passes + latePasses }, () => ({ state: "ai", kind: { width: 1.7, length: 4 }, speed: 10 }));
  const [mesh] = g.scene.children;
  let count = 0, step = 0, ticks = 0;
  const dt = .05;
  for (; ticks < 6000 && step < 5; ticks++) {
    const s = (ticks+1)*speed*dt;
    const main = s - (alternate ? 555 : 0);
    const lane = takePhotos && Math.abs(main-1260) < 150 ? 2.8 :
      takePhotos && Math.abs(main-2420) < 150 ? -4.5 : 0;
    road.at(s,lane,g.focus);
    g.heading = g.focus.heading;
    const second = Math.floor(ticks*dt);
    const passing = second >= 120 ? passes + second - 120 : second - 3;
    const car = second<120 && passing>=passes ? undefined : cars[passing];
    g.collider.dynamic.length = 0;
    if (car) {
      car.heading = g.heading;
      const d = 2 - (ticks%20)*dt*(speed-car.speed);
      car.x = g.focus.x+d*Math.sin(g.heading)-2.5*Math.cos(g.heading);
      car.z = g.focus.z+d*Math.cos(g.heading)+2.5*Math.sin(g.heading);
      g.collider.dynamic.push({ owner: car });
    }
    g.fleet.pilot(dt);
    const visible = mesh.visible;
    const status = ride.update(dt,step);
    if (visible && !mesh.visible && takePhotos) {
      const spanish = ride.display(step,"↑");
      assert.match(spanish.detail,/Foto −2 s/);
      g.lang = "en";
      assert.match(ride.display(step,"↑").detail,/Photo −2 s/);
      g.lang = "es";
      count++;
    }
    if (status) {
      assert.equal(status,"next");
      if (++step < 5) ride.start(step);
    }
  }
  assert.equal(step,5);
  assert.equal(records.bestTime,undefined);
  ride.finish();
  assert(!g.scene.children.includes(mesh), "The finished ticket must release the frame");
  // Later traffic can use the slots freed by missed photos.
  const credits = Math.min(8,Math.min(6,passes)+count+latePasses)*2;
  assert.ok(Math.abs(records.bestTime - (ticks*dt - credits - (alternate ? 30 : 0))) < .001);
  const score = ride.score(), ending = ride.ending();
  g.lang = "en";
  assert.match(ride.score(),/ · Best /);
  assert.notEqual(ride.ending(),ending);
  ride.restore();
  return { score, ending, count };
}

test("Five stops, optional shots, shared 16 second cap, medals and truthful endings", () => {
  const won = run();
  assert.match(won.score,/^Oro /);
  assert.match(won.ending,/placa/);
  assert.equal(won.count,2);
  assert.equal(run({ alternate:true, passes:7 }).count,2);
  assert.equal(run({ passes:9 }).count,2);
  assert.equal(run({ takePhotos:false }).count,0);
  assert.equal(run({ passes:8, takePhotos:false, latePasses:3 }).count,0);
  assert.equal(run({ passes:7, latePasses:2 }).count,2);
  assert.match(run({ speed:20, jam:true }).score,/^Plata /);
  assert.match(run({ speed:20, passes:7 }).score,/^Bronce /);
  // Her measured 167.8 s on an empty Tacuba puts a 23.98 m/s car
  // ahead by less than a bumper. Back off by .01 m/s and she wins.
  const closeLoss = run({ speed:23.97 }), closeWin = run({ speed:23.98 });
  assert.match(closeLoss.ending,/Te gané por una defensa/);
  assert.match(closeWin.ending,/Me ganaste por una defensa/);
});

test("Unrelated Taxi Rosa rides keep their existing tip, car and stop rules", () => {
  const g = game(), records = {}, ride = createRide(g,fare,records,() => false);
  g.vehicle = "taxi_rosa";
  ride.seat(); ride.start(0);
  Object.assign(g.focus,fare.stops[0]);
  assert.equal(ride.update(.46,0),"next");
  assert.equal(records.tip,50);
  assert.equal(g.scene.children.length,0);
  ride.restore();
});
