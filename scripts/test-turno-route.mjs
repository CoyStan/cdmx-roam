// Offline trip on the actual road graph, collider, fleet, fixed-step bike,
// traffic controller and steering assist. Stub only browser image loading.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DataTexture, Mesh, PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from "three";
import { createServer } from "vite";

process.chdir(new URL("..", import.meta.url).pathname);
const tiles = [[1,1], [2,1], [1,2], [2,2]];
const files = ["world/graph.bin", "landmarks/fields.bin", "vehicles/fleet.bin", "people/clips.bin", "people/crowd.bin",
  "people/chavo.bin", "people/estudiante.bin",
  ...tiles.map(([x,z]) => `world/c_${x}_${z}.bin`),
  ...["color","color_m1024","normal","normal_half","orm","orm_half"].map(k => "vehicles/" + k + ".webp"),
  ...["crowd", "crowd_m", "crowd_half", "crowd_m_half"].map(k => "people/" + k + ".webp")];
const vite = await createServer({
  configFile: false, cacheDir: ".cache/test-turno-route", logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
  define: { __ASSET_HASHES__: JSON.stringify(Object.fromEntries(files.map(k => [k, "test"]))) },
});
const load = k => vite.ssrLoadModule("/src/" + k + ".ts");
const gap = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
const random = Math.random;
try {
  globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  TextureLoader.prototype.loadAsync = async () => new Texture();
  const { loadGraph } = await load("core/graph"), { RoadRouter } = await load("core/navigation-router");
  const { OPENING } = await load("core/config");
  const { env } = await load("core/env"), { World } = await load("world/collide"), { readTile } = await load("world/terrain");
  const { createTraffic, trafficReservations } = await load("drive/traffic");
  const { createDriving } = await load("drive/driving"), { createFleet } = await load("drive/fleet");
  const install = (await load("v2/vehicles/extra_drivable_vehicles")).registerExtraDrivableVehicles();
  const nostalgia = (await load("v2/vehicles/cdmx_nostalgia_vehicles")).registerNostalgiaDrivableVehicles();
  const { MOTO_START, CASA_LAMM, TURN_POINTS, DROP_OFF, LUZ_STAND, courierStandAt } = await load("turno/route");
  const { lanePose } = await load("drive/place"), { createCourse, sample, totalMetres } = await load("turno/course");
  const { createEncounter, approachSpeed } = await load("turno/vocho"), { createCustomer } = await load("turno/customer");
  const { cityCrowd, turnoSlot } = await load("life/city-crowd");
  const { customerBlocked } = await load("turno/route");
  const graph = await loadGraph(), collider = new World(), list = new Map();
  const { romaCanopy } = await load("world/roma-canopy");
  await collider.load(JSON.parse(readFileSync("public/landmarks/landmarks.json")).heroes);
  for (const [cx, cz] of tiles) {
    const tile = await readTile({ cx, cz, size: 512 });
    romaCanopy(tile);
    collider.add(tile);
    list.set(cx + "," + cz, tile);
  }
  const start = lanePose({ graph }, MOTO_START.x, MOTO_START.z, 30, MOTO_START.heading);
  assert(gap(start,MOTO_START) < .01 && Math.cos(start.heading-MOTO_START.heading) > .99999);
  const path = new RoadRouter(graph).route(MOTO_START, CASA_LAMM, false);
  assert(Math.abs(path.distanceM - 872.66) < .1);
  const { crossingPaint } = await load("world/roma-crossings");
  const { COVER } = await load("world/ground-shader");
  const bar = crossingPaint(list.get("1,2"), graph).find(b => b.surface === COVER.STOPLINE && gap(b,start) < 3);
  assert(bar && (bar.x-start.x)*bar.dx + (bar.z-start.z)*bar.dz > bar.depth/2 + 1.1,
    "front of the scooter behind the stop bar");
  for (const turn of TURN_POINTS) assert(path.points.some(p => gap(turn,p) < .01 && Math.abs(turn.distanceM-p.distanceM) < .01));
  for (const stand of [LUZ_STAND, courierStandAt(DROP_OFF)]) {
    assert.equal(collider.floor(stand.x, stand.z, .3), .15);
    assert(!collider.resolve({ ...stand }, .5, .15));
  }
  const point = { ...start };
  for (let s = 0; s <= totalMetres; ++s) {
    sample(s, point);
    assert(collider.onRoad(point.x, point.z), "asphalt at " + s);
    assert(!collider.resolve(point, .46, .15), "clearance at " + s);
    if (s > 655 && s < 865) {
      // lanePose avoids spawning within 3 m of a junction. Measure the
      // lateral offset from the real road instead, including crossings.
      const road = graph.nearest(point.x, point.z, 8, e => e.name === "Avenida Álvaro Obregón");
      const right = (point.z-road.z)*Math.sin(point.heading) - (point.x-road.x)*Math.cos(point.heading);
      assert(Math.abs(right - road.edge.lane/2)<.45, "clear of the divider on Álvaro Obregón at "+s);
    }
  }

  async function run(initialSeed, count, wait, title = 0, retry = 0, hz = 20) {
    let seed = initialSeed;
    Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2**32);
    collider.dynamic.length = 0;
    const crashes = [], mobile = count === 24 || count === 36;
    const initial = title ? OPENING : start;
    const dt = 1 / hz;
    const g = {
      graph, collider, chunks: { list, onAdd: [], onRemove: [] }, scene: new Scene(), walkers: [],
      focus: new Vector3(initial.x,0,initial.z), heading: initial.heading, mode: title ? "title" : "walk", speed: 0,
      input: { gas: 0, brake: 0, x: 0, y: 0, zoom: 0, lookX: 0, lookY: 0 },
      camera: new PerspectiveCamera(60, mobile ? 390/844 : 16/9),
      quality: { tier: count === 24 ? "low" : count === 66 ? "high" : "medium", mobile, traffic: count, pedestrians: mobile ? 40 : 128 },
      on() {}, emit(event) {
        if (event !== "crash") return;
        const c = [...fleet.cars].filter(c=>c.state!=="player").sort((a,b)=>gap(a,g.focus)-gap(b,g.focus))[0];
        crashes.push([g.focus.x,g.focus.z,c?.kind.id,c?.x,c?.z,c?.ai?.path[0].edge?.name,c?.ai?.path[0].lane]);
      },
    };
    const fleet = await createFleet(g);
    install(fleet,g.scene);
    nostalgia(fleet,g.scene);
    const driving = await createDriving(g,fleet,{ glide: false }), traffic = await createTraffic(g,fleet);
    // Real traffic has already planned turns when the rider presses Play.
    // The initial lane choices must not survive a newly committed route.
    if (title) {
      g.camera.position.set(initial.x+86,108,initial.z+125);
      g.camera.lookAt(initial.x-125,29,initial.z-150);
      g.camera.updateMatrixWorld();
      for (let t=0; t<title; t+=dt) {
        env.uTime.value = t;
        driving.update(dt);
        traffic.update(dt);
      }
      g.mode = "walk";
    }
    assert(g.mountMoto(MOTO_START));
    const course = createCourse(), scene = createEncounter(g), reserved = trafficReservations.get(fleet);
    assert(scene && !createEncounter(g), "one scripted driver");
    assert(reserved.occupied(924.56,1324.36,true) && reserved.occupied(925.82,1329.90,true));
    const car = reserved.vehicle;
    assert.equal(car.paint.getHexString(), "ff7016");
    let cross = 0, maxError = 0, t = -wait, retried = false;
    for (; t < 100; t += dt) {
      env.uTime.value = t + wait + title;
      const p = course.update(dt, g.focus, g.heading, g.speed, g.input.x);
      maxError = Math.max(maxError,p.lateral);
      if (retry && !retried && p.s > retry) {
        const spot = { ...MOTO_START };
        sample(p.s-12, spot);
        assert(g.mountMoto(spot));
        scene.recover(p.leg,false);
        course.reset();
        retried = true;
        continue;
      }
      g.input.x = p.leg < 3 && p.turnIn < (title ? 26 : 17) && p.turnIn > 1 ? (p.leg ? -1 : 1) : 0;
      const d = gap(g.focus, car);
      g.input.brake = scene.status === "parked" && d < 10 ? 1 : 0;
      g.input.gas = t >= 0 && !g.input.brake ? 1 : 0;
      g.bikeGuide = p.control;
      g.bikeGuide.speed = approachSpeed(p.control.speed, scene.status, d, p.leg, totalMetres-p.s, true);
      driving.update(dt);
      g.camera.updateMatrixWorld();
      traffic.update(dt);
      scene.update(dt);
      if (t < 0) assert.equal(scene.status,"waiting");
      if (!cross && car.x < TURN_POINTS[2].x) cross = gap(car,g.focus);
      assert(collider.onRoad(car.x, car.z), "Vocho on asphalt");
      if (scene.status === "parked" && gap(g.focus,car) < 11 && g.speed < 1.5) break;
    }
    assert.deepEqual(crashes, []);
    assert.equal(retried, !!retry);
    assert(t < 90 && cross > 10 && cross < 29, "visible crossing and handoff in time");
    assert(maxError < 1 && gap(scene.locate(), DROP_OFF) < .01);
    assert.equal(car.state,"parked");
    assert(car.left && car.right);
    const stop = g.focus.clone();
    for (let j=0; j<200; j++) {
      env.uTime.value += dt;
      driving.update(dt);
      traffic.update(dt);
      assert(gap(g.focus, stop) < .3 && gap(car, DROP_OFF) < .01, "passing drivers leave the handoff undisturbed");
    }
    assert.deepEqual(crashes, []);
    fleet.traffic.clear(g.focus.x,g.focus.z,14);
    assert(fleet.cars.has(car), "recovering near the Vocho keeps it in the world");

    if (mobile && !title) {
      const actors = await cityCrowd(g), slot = turnoSlot(g, "luz"), luz = createCustomer(g);
      await Promise.resolve();
      luz.update(dt,car,"waiting");
      assert(!actors.mesh.getVisibleAt(slot));
      const stand = courierStandAt(car);
      assert(customerBlocked(g,stand.x,stand.z,.3));
      luz.update(.7,car,"arrived");
      assert(actors.mesh.getVisibleAt(slot));
      luz.update(.23,car,"handoff");
      assert(!g.scene.getObjectByName("Luz · chilaquiles"));
      luz.update(.27,car,"handoff");
      const bag = g.scene.getObjectByName("Luz · chilaquiles"), reach = bag.position.clone();
      const { createRider } = await load("life/rider"), { courierPalm } = await load("life/handoff");
      const { newPose, poseTexture, solve, loadBodies, JOINTS } = await load("life/people");
      g.mode = "walk";
      g.focus.set(stand.x, .15, stand.z);
      g.handoff = { time: .66 };
      for (const who of ["chavo", "estudiante"]) {
        const { meta: body, geometry } = await loadBodies(who), mesh = new Mesh(geometry(body.lods[0]));
        const bones = poseTexture(), self = new DataTexture(new Float32Array(16),4,1);
        const pose = newPose(), at = new Float32Array(JOINTS*3);
        const rider = createRider(g,body,actors.clips.parent,mesh,bones,self,pose,at);
        actors.clips.sample(body.woman ? "f-wait" : "wait", 8, pose);
        solve(body,actors.clips.parent,pose,bones.image.data,0,at);
        mesh.position.set(stand.x,.145,stand.z);
        mesh.rotation.y = stand.heading;
        rider.walk(dt);
        luz.update(dt,car,"handoff");
        assert(bag.localToWorld(new Vector3(0,0,.024)).distanceTo(courierPalm(g)) < .006, who + " grips the paper handle");
        mesh.geometry.dispose();
        mesh.material.dispose();
        bones.dispose();
        self.dispose();
      }
      g.handoff = undefined;
      for (const state of ["paid","photo","roam"]) {
        for (let j=0; j<20; j++) luz.update(dt, car, state);
        assert(bag.visible && bag.position.y > .65 && bag.position.y < reach.y-.1);
      }
      assert(!customerBlocked(g,stand.x,stand.z,.3) && customerBlocked(g,LUZ_STAND.x,LUZ_STAND.z,.3));
      luz.dispose();
      assert(!customerBlocked(g,LUZ_STAND.x,LUZ_STAND.z,.3));
      assert(!actors.mesh.getVisibleAt(slot) && !bag.parent && actors.mesh.parent === g.scene);
    }
    scene.linger();
    assert(!fleet.pilot && fleet.cars.has(car) && trafficReservations.get(fleet).lanes.length === 1);
    assert(!trafficReservations.get(fleet).giveWay(920,1317));
    scene.dispose();
    scene.dispose();
    assert(!fleet.cars.has(car) && !fleet.pilot && !trafficReservations.has(fleet));
    assert(!collider.dynamic.some(d => d.owner === car));
    const replay = createEncounter(g);
    assert.equal(replay.status, "waiting");
    replay.dispose();
    console.log(`PASS seed ${initialSeed}, ${count} cars, ${hz}Hz, ${title}s title, ${wait}s wait, retry ${retry}m, ${t.toFixed(1)}s ride, ${cross.toFixed(1)}m reveal, ${maxError.toFixed(2)}m max lateral error`);
  }
  await run(11,24,8);
  await run(468,66,16);
  if (process.argv.includes("--stress")) {
    // One game at a time. Exercise a cold launch, pre-existing traffic,
    // recovery on each leg and variable waits before first throttle.
    let failures = 0;
    for (const args of [
      [39,66,1,1], [42,66,2,5], [84,24,0,3], [89,36,8,2],
      [3,66,5,12,69], [24,50,1,4,268], [43,66,4,7,544], [66,66,2,3,735],
      [970,24,0,4,738,30], [489,66,4,2,0,30], [710,50,0,16,411,15], [952,36,18,1,255,15],
    ]) {
      try { await run(...args); }
      catch (e) { failures++; console.error("FAIL",args,e); }
    }
    assert.equal(failures,0);
  }
} finally {
  Math.random = random;
  await vite.close();
}
