// CPU replay against the shipped skinned meshes, frame textures and fleet.
// No browser, canvas rasterisation, network listener or GPU is required.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DataTexture, Mesh, PerspectiveCamera, Quaternion, Scene, ShaderLib, Texture, TextureLoader, Vector2, Vector3 } from "three";
import { createServer } from "vite";

globalThis.location = { search: "?q=medium" };
globalThis.matchMedia = () => ({ matches: false });
globalThis.screen = { width: 1280, height: 720 };
globalThis.devicePixelRatio = 1;
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
TextureLoader.prototype.loadAsync = async () => new Texture();
const assets = ["people/chavo.bin", "people/estudiante.bin", "people/clips.bin", "vehicles/fleet.bin",
  "vehicles/color.webp", "vehicles/normal.webp", "vehicles/orm.webp"];
const vite = await createServer({
  configFile: false, cacheDir: join(process.env.TMPDIR || join(homedir(), ".cache"), "vite-primer-rider"),
  define: { __ASSET_HASHES__: JSON.stringify(Object.fromEntries(assets.map(path => [path, "local"]))) },
  optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const load = name => vite.ssrLoadModule("/src/" + name + ".ts");

try {
  const { Clips, JOINT, JOINTS, loadBodies, newPose, peopleMaterials, playerLegs, poseTexture, solve } = await load("life/people");
  const { MOTO } = await load("life/moto");
  const { equipPlayer } = await load("life/player-kit");
  const { courierPalm } = await load("life/handoff");
  const { createRider } = await load("life/rider");
  const { createFleet } = await load("drive/fleet");
  const { registerExtraDrivableVehicles } = await load("v2/vehicles/extra_drivable_vehicles");
  const { env } = await load("core/env");
  const g = {
    mode: "drive", vehicle: "moto", speed: 0, firstPerson: false, photo: false, input: { gas: 0 },
    collider: { floor: () => 0 }, focus: new Vector3(), camera: new PerspectiveCamera(), scene: new Scene(),
    quality: { tier: "medium", mobile: false },
  };
  const clips = await Clips.load(), install = registerExtraDrivableVehicles(), fleet = await createFleet(g);
  install(fleet, g.scene);
  const car = fleet.add("moto", "player"), ai = fleet.add("moto", "ai"), parked = fleet.add("moto", "parked");
  const { createBody, advance } = await load("drive/body");
  const launch = createBody();
  for (let i=0; i<110; i++) advance(launch,car.kind.spec,128/3.6,{throttle:1,brake:0,steer:0,handbrake:false});
  assert(launch.forward > 8 && !launch.drift, "ordinary scooter launch should not trigger a burnout");
  const luz = fleet.add("vocho", "parked");
  luz.tag = "turno-luz";
  luz.x = 13;
  ai.x = 3;
  parked.x = -3;
  const shader = { ...ShaderLib.standard, uniforms: {} };
  const batch = g.scene.getObjectByName("vehicles");
  batch.material.onBeforeCompile(shader);
  const carRows = shader.uniforms.uCar.value.image.data;
  const dt = 1/60;
  env.uNight.value = 1;
  for (const who of ["chavo", "estudiante"]) {
    const { meta: body, geometry } = await loadBodies(who);
    const geo = equipPlayer(geometry(body.lods[0]), body);
    const pose = newPose(), bones = poseTexture(), self = new DataTexture(new Float32Array(16), 4, 1);
    const at = new Float32Array(3 * JOINTS), row = bones.image.data;
    const { material } = peopleMaterials({ shirt: true, bones: { value: bones }, self: { value: self },
      size: { value: new Vector2(3*JOINTS, 1) }, mask: { value: new Texture() } }, false, new Texture());
    const mesh = new Mesh(geo, material), legs = playerLegs(geo, pose, at, row);
    const rider = createRider(g, body, clips.parent, mesh, bones, self, pose, at);
    const render = () => material.onBeforeRender(null, g.scene, g.camera, geo, mesh);
    function tick() {
      env.uTime.value += dt;
      fleet.quads.begin();
      fleet.commit(dt);
      fleet.quads.end();
      render();
      assert(row.every(Number.isFinite));
    }
    function outfit(lod, mode) {
      g.camera.position.z = lod === "lite" ? -12 : -4;
      render();
      const { start, count } = geo.drawRange, parts = new Set(), elbow = new Set();
      assert.deepEqual(geo.drawRange, geo.userData.outfits[lod][mode]);
      for (let i = start; i < start + count; ++i) {
        const index = geo.index.getX(i);
        assert(index < geo.attributes.position.count);
        const kind = geo.attributes.aKind.getX(index);
        parts.add(kind);
        const pos = geo.attributes.position;
        if (kind === 0 && pos.getY(index) > .85 && Math.abs(pos.getX(index) + .32) < .045) elbow.add(index);
      }
      assert(elbow.size >= 25, `${who} ${lod} right sleeve collapsed to ${elbow.size} vertices`);
      assert(!parts.has(7) && !parts.has(8), "phone or backpack on player");
      assert(parts.has(11), "missing camera");
      assert.equal(parts.has(12), mode === "seated", "helmet");
      assert.equal(parts.has(3), mode === "walk", "hair");
    }
    g.mode = "drive";
    g.vehicle = "moto";
    rider.mode();
    for (const [speed, steer, gas, brake] of [[0,0,0,0], [12,0,1,0], [6,-.6,0,1], [6,.6,0,1], [0,.6,0,1]]) {
      g.input.gas = gas;
      Object.assign(car, { speed, steer, brake, heading: speed ? 1.17 : 0, heave: speed ? .026 : 0,
        roll: speed ? -.53*steer : 0, pitch: speed ? .04*(brake-gas) : 0 });
      for (let frame = 0; frame < 75; frame++) tick();
      const angle = Math.max(-MOTO.handleLimit, Math.min(MOTO.handleLimit, steer*MOTO.steeringRatio));
      const bar = new Quaternion().setFromAxisAngle(new Vector3(0,1,0), angle);
      for (const side of [0, 1]) {
        const sign = side ? -1 : 1;
        const grip = new Vector3(sign*MOTO.gripX, MOTO.gripY, MOTO.gripZ - MOTO.barZ);
        const wrist = new Vector3().fromArray(at, (side ? 11 : 7)*3).multiplyScalar(body.scale);
        const palm = new Vector3(sign*.012, -.031, body.woman ? .054 : .064).applyQuaternion(bar).add(wrist);
        grip.applyQuaternion(bar).add(new Vector3(0,0,MOTO.barZ));
        assert(palm.distanceTo(grip) < .005, `${who} hand lost the grip at ${steer}`);
        // Apply the vehicle vertex shader's transformations independently.
        const pivot = new Vector3(0,MOTO.pitchPivot,0);
        grip.sub(pivot).applyAxisAngle(new Vector3(1,0,0),car.pitch).add(pivot);
        grip.applyAxisAngle(new Vector3(0,0,1),car.roll).applyAxisAngle(new Vector3(0,1,0),car.heading);
        grip.y += car.heave;
        palm.applyQuaternion(mesh.quaternion).add(mesh.position);
        assert(palm.distanceTo(grip) < .005, `${who} slipped off the banking chassis`);
        const floor = speed || side ? MOTO.footboard : 0;
        assert(Math.abs(legs.sole(side)*body.scale - floor) < .006, `${who} shoe off the ground or board`);
      }
      assert.equal(carRows[car.slot*28 + 20], -1, "traffic courier visible on player scooter");
      assert.equal(carRows[ai.slot*28 + 20], 0, "traffic courier missing");
      assert.equal(carRows[parked.slot*28 + 20], -1, "parked scooter has a courier");
      assert.equal(luz.lod, 0);
      assert(!luz.blend, "portrait car is dithering");
    }
    for (const lod of ["full", "lite"]) outfit(lod, "seated");
    g.firstPerson = true;
    tick();
    assert.equal(self.image.data[7], 12);
    g.photo = true;
    const frozen = bones.version;
    fleet.commit(0);
    assert.equal(bones.version, frozen);
    assert.equal(self.image.data[7], 4);
    g.firstPerson = g.photo = false;
    g.vehicle = null;
    g.mode = "walk";
    g.heading = 0;
    g.focus.set(.91, 0, .2);
    rider.mode();
    assert.equal(self.image.data[7], 0);
    for (let i = 0; i < 36; i++) {
      clips.sample(body.woman ? "f-wait" : "wait", i, pose);
      solve(body, clips.parent, pose, row, 0, at);
      mesh.position.copy(g.focus);
      rider.walk(dt);
      assert(row.every(Number.isFinite));
    }
    assert(!geo.userData.mounting);
    for (const lod of ["full", "lite"]) outfit(lod, "walk");
    // Check the world-space handle against the wrist in the actual bone row.
    g.handoff = { time: 0 };
    const yAxis = new Vector3(0,1,0), angle = 1.77;
    const handle = new Vector3(-.17,1.12,.478).applyAxisAngle(yAxis,angle).add(g.focus);
    for (const time of [0,.25,.50,.73,.82,1,1.23]) {
      g.handoff.time = time;
      clips.sample(body.woman ? "f-wait" : "wait", time*12, pose);
      solve(body, clips.parent, pose, row, 0, at);
      mesh.position.copy(g.focus);
      mesh.position.y -= .005;
      mesh.rotation.set(0,angle,0);
      rider.walk(dt);
      const palm = courierPalm(g);
      assert(palm && row.every(Number.isFinite));
      const hand = JOINT.foreR + 1;
      const bind = new Vector3().fromArray(body.joints, hand*3).add(new Vector3(-.010,-.049,.049));
      const skin = axis => {
        const i = hand*12 + axis*4;
        return row[i]*bind.x + row[i+1]*bind.y + row[i+2]*bind.z + row[i+3];
      };
      const grip = new Vector3(skin(0),skin(1),skin(2)).multiplyScalar(body.scale)
        .applyQuaternion(mesh.quaternion).add(mesh.position);
      assert(grip.distanceTo(palm) < .001, "bag separated from the rendered wrist");
      if (time >= .5 && time <= .82) assert(palm.distanceTo(handle) < .002, "handoff missed the handle");
      if (time > 1.2) assert(palm.distanceTo(handle) > .4, "arm did not retract");
    }
    g.handoff = undefined;
    assert.equal(courierPalm(g), undefined);
    g.mode = "drive";
    g.vehicle = "moto";
    g.focus.set(0, 0, 0);
    rider.mode();
    tick();
    assert(geo.userData.mounting);
    for (let i = 0; i < 28; i++) tick();
    assert(!geo.userData.mounting);
    assert(mesh.position.distanceTo(g.focus) < .001);
  }
  // The service box and Foto Roma satchel share one geometry. Every
  // triangle must belong to just one rack or it stretches when folded.
  const motoId = car.kind.geometry[0];
  const range = batch.getGeometryRangeAt(motoId);
  const { attributes, index } = batch.geometry;
  const rack = v => Math.min(0, attributes.hub.getX(v));
  let photoVertices = 0, photoIndices = 0, serviceIndices = 0;
  for (let i = range.vertexStart; i < range.vertexStart + range.vertexCount; i++) {
    if (rack(i) === -2) photoVertices++;
  }
  for (let i = range.indexStart; i < range.indexStart + range.indexCount; i += 3) {
    const part = rack(index.getX(i));
    assert.equal(rack(index.getX(i+1)), part);
    assert.equal(rack(index.getX(i+2)), part);
    if (part === -2) photoIndices += 3;
    if (part === -1) serviceIndices += 3;
  }
  assert(photoIndices && serviceIndices, "both scooter racks must be present");
  const stride = Object.values(attributes).reduce((n, attr) => n + attr.itemSize * attr.array.BYTES_PER_ELEMENT, 0);
  const bytes = photoVertices * stride + photoIndices * index.array.BYTES_PER_ELEMENT;
  assert(bytes < 100_000, `camera gear adds ${bytes} bytes to the fleet batch`);

  // Use the real garage and enter/exit handlers. Only the currently
  // tracked scooter should change finish, including while parked.
  fleet.remove(car);
  ai.x = 10;
  const events = new Map();
  let owned = false, delivery = false;
  Object.assign(g, {
    mode: "walk", vehicle: null, heading: 0, chunks: { list: new Map() },
    graph: { around: () => [] },
    collider: { floor: () => 0, dynamic: [], sweep: () => 1, resolve: () => false },
    on(name, fn) { events.set(name, fn); },
    emit(name, value) { events.get(name)?.(value); },
    personalMoto: () => owned && !delivery,
  });
  const { createDriving } = await load("drive/driving");
  await createDriving(g, fleet, { glide: false });
  const spare = [batch.unusedVertexCount, batch.unusedIndexCount];
  const seat = c => carRows[c.slot*28 + 20];
  function check(bike, expected) {
    fleet.quads.begin();
    fleet.commit(dt);
    fleet.quads.end();
    assert.equal(g.deliveryBike(), bike);
    assert.equal(seat(bike), expected);
    assert.equal(batch.getGeometryIdAt(bike.slot), motoId);
    assert.deepEqual([batch.unusedVertexCount, batch.unusedIndexCount], spare);
    assert.equal(seat(parked), -1, "unrelated parked bike changed");
    if (ai.state === "ai") assert.equal(seat(ai), 0, "traffic courier changed");
  }
  g.emit("vehicle", "moto");
  const first = g.deliveryBike();
  check(first, -1);
  g.emit("action");
  assert.equal(first.state, "parked");
  check(first, -1);
  owned = true;
  check(first, -2);
  delivery = true;
  assert(g.mountMoto({ x: 0, z: 0, heading: 0 }));
  check(first, -1);
  delivery = false;
  check(first, -2);
  g.emit("action");
  check(first, -2);
  g.focus.set(ai.x, 0, ai.z);
  g.emit("action");
  assert.equal(ai.state, "player");
  check(ai, -2);
  assert.equal(seat(first), -1, "two bikes kept the camera kit");
  g.emit("vehicle", "vocho");
  assert.equal(g.deliveryBike(), undefined);
  g.emit("vehicle", "moto");
  const replacement = g.deliveryBike();
  assert.notEqual(replacement, ai);
  check(replacement, -2);
  g.emit("action");
  assert.equal(g.mode, "walk");
  g.emit("vehicle", "moto");
  const fromGarage = g.deliveryBike();
  check(fromGarage, -2);
  assert.equal(seat(replacement), -1, "garage left a second camera kit on the street");
  delivery = true;
  check(fromGarage, -1);
  console.log(`Both rider rigs, handoff, garage transfers and Foto Roma switches passed. Camera kit adds ${bytes} packed bytes.`);
} finally {
  await vite.close();
}
