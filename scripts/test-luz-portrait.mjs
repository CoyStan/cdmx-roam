// Project the shipped crowd rig, paper bag and Vocho into the same crop as
// the saved JPEG. No WebGL context or browser process needed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Matrix4, Object3D, PerspectiveCamera, Scene, Texture, TextureLoader, Vector3 } from "three";
import { createServer } from "vite";

const files = ["landmarks/fields.bin", "world/c_1_1.bin", "people/clips.bin", "people/crowd.bin",
  "people/crowd.webp", "people/crowd_m.webp", "vehicles/fleet.bin"];
const motion = { matches: false };
globalThis.matchMedia = () => motion;
globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
TextureLoader.prototype.loadAsync = async () => new Texture();
const vite = await createServer({
  configFile: false, cacheDir: join(process.env.TMPDIR || ".cache", "vite-luz-portrait"),
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
  define: { __ASSET_HASHES__: JSON.stringify(Object.fromEntries(files.map(path => [path, "test"]))) },
});
const load = name => vite.ssrLoadModule("/src/" + name + ".ts");
try {
  const { DROP_OFF: car, LUZ_STAND: luz } = await load("turno/route");
  const { readTile } = await load("world/terrain"), { World } = await load("world/collide");
  const { readPack } = await load("core/pack");
  const { cityCrowd, turnoSlot } = await load("life/city-crowd");
  const { Contacts } = await load("life/crowd");
  const { createCustomer } = await load("turno/customer"), { shiftCamera } = await load("turno/camera");
  const { JOINT, loadBodies } = await load("life/people");
  const collider = new World();
  await collider.load(JSON.parse(readFileSync("public/landmarks/landmarks.json")).heroes);
  collider.add(await readTile({cx:1, cz:1, size:512}));
  const handlers = {};
  const canvas = {
    addEventListener(name, fn) { handlers[name] = fn; },
    removeEventListener(name) { delete handlers[name]; },
    setPointerCapture() {}, hasPointerCapture() { return false; },
  };
  function drag(dx, dy) {
    const e = { clientX:160, clientY:240, pointerId:1, stopImmediatePropagation() {} };
    handlers.pointerdown({ ...e, type:"pointerdown" });
    handlers.pointermove({ ...e, type:"pointermove", clientX:160+dx, clientY:240+dy });
    handlers.pointerup({ ...e, type:"pointerup" });
  }
  const camera = new PerspectiveCamera(55, 320/568, .05, 500);
  const prior = { x:0, z:0, radiusSq:1 };
  const g = { scene:new Scene(), camera, collider, mode:"walk", focus:new Vector3(),
    quality:{tier:"high",mobile:false,pedestrians:2}, renderer:{domElement:canvas},
    audienceSpace:{...luz, radiusSq:5.6**2}, portraitSpace:prior };
  const crowd = await cityCrowd(g), slot = turnoSlot(g, "luz");
  const body = crowd.bodies.find(b => b.id === "estudiante");
  const customer = createCustomer(g);
  const courier = new Object3D(), shadows = Contacts.of(g.scene);
  courier.name = "player";
  g.scene.add(courier);
  const { geometry } = await loadBodies("crowd"), geo = geometry(body.lods[0]);
  const { aKind, aJoint, aWeight, position } = geo.attributes;
  const { meta, arrays } = await readPack("vehicles/fleet.bin");
  const [start, n] = meta.vocho.lods[0], vehicle = [];
  const c = Math.cos(car.heading), s = Math.sin(car.heading), y = collider.floor(car.x, car.z, .15);
  for (let i=start*3; i<(start+n)*3; i+=3) {
    const x = arrays.pos[i]/2000, z = arrays.pos[i+2]/2000;
    vehicle.push(new Vector3(car.x+c*x+s*z, y+arrays.pos[i+1]/2000, car.z-s*x+c*z));
  }
  const p = new Vector3(), joint = new Vector3();
  const handle = new Vector3(), matrix = new Matrix4();
  const anchor = (j, z=0) => {
    p.fromArray(body.joints, j*3);
    p.z += z;
    return crowd.attachment(slot, j, p, new Vector3());
  };
  function sample(points, bag) {
    for (let i=0; i<position.count; i++) {
      if (aKind.getX(i) === 7 || aKind.getX(i) === 8) continue; // hidden accessories
      p.fromBufferAttribute(position, i);
      const v = new Vector3();
      for (let j=0; j<4; j++) {
        const w = aWeight.getComponent(i,j);
        if (w) v.addScaledVector(crowd.attachment(slot, aJoint.getComponent(i,j), p, joint), w);
      }
      points.push(v);
    }
    bag.updateMatrixWorld();
    const hand = JOINT.foreL+1;
    p.fromArray(body.joints, hand*3).add(handle.set(.01,-.049,.049));
    crowd.attachment(slot, hand, p, joint);
    handle.set(-.024,0,-.024).applyMatrix4(bag.matrixWorld);
    assert(handle.distanceTo(joint)<.002, "the paper loop escaped her hand");
    const smile = g.scene.getObjectByName("Luz · Primer turno");
    crowd.attachment(slot, JOINT.head, p.set(0,1.383,.141), joint);
    assert(smile.visible && p.set(0,0,.141).applyMatrix4(smile.matrix).distanceTo(joint)<.001, "smile slipped");
    const shade = g.scene.getObjectByName("Calle · sombra de contacto");
    assert.equal(shade.count, 3);
    for (const [i,foot] of [JOINT.footL,JOINT.footR].entries()) {
      shade.getMatrixAt(i+1, matrix);
      const sole = anchor(foot,.044);
      p.setFromMatrixPosition(matrix);
      assert(Math.hypot(p.x-sole.x,p.z-sole.z)<.003 && Math.abs(p.y-.162)<.001, "shoe contact");
    }
    const paper = bag.geometry.attributes.position;
    for (let i=0; i<paper.count; i++) points.push(new Vector3().fromBufferAttribute(paper,i).applyMatrix4(bag.matrixWorld));
  }
  function bounds(points) {
    const crop = Math.max(1, .8/camera.aspect);
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const v of points) {
      p.copy(v).project(camera);
      left = Math.min(left,p.x); right = Math.max(right,p.x);
      bottom = Math.min(bottom,p.y*crop); top = Math.max(top,p.y*crop);
    }
    assert(Math.max(-left,right,-bottom,top) < .99, "clipped print "+JSON.stringify({left,right,bottom,top}));
    return {left,right,bottom,top};
  }

  for (const blocked of [false, true]) {
    g.arrivals = { occupied: () => blocked };
    const shot = shiftCamera(g);
    g.handoff = {time:.6};
    courier.visible = true;
    shadows.set(0,luz.x,.15,luz.z,.95);
    shot.beginPortrait();
    shot.exchange(car,.6);
    customer.update(.016, car, "handoff");
    const bag = g.scene.getObjectByName("Luz · chilaquiles");
    assert(bag.visible && courier.visible && g.portraitSpace === prior, "keep the courier visible during the exchange");
    assert(!g.scene.getObjectByName("Luz · Primer turno"));
    g.handoff = undefined;
    shot.portrait(car,0,false);
    const first = camera.position.clone();
    shot.portrait(car,1,false);
    assert.equal(g.portraitSpace, g.audienceSpace);
    const eye = camera.position.clone(), actor = [];
    assert(first.distanceTo(eye)<.001, "no travel through the car on a blocked exchange");
    assert.equal(collider.sweep(eye.x,eye.z,luz.x,luz.z,eye.y), 1);
    assert.equal(collider.sweep(eye.x,eye.z,car.x,car.z,eye.y), 1);
    let wrist, ankle;
    for (const [i,dt] of [.11,.36,0,.68,.42,3.4,9].entries()) {
      customer.update(dt, car, i<2 ? "paid" : "photo");
      shadows.mesh.getMatrixAt(0,matrix);
      assert(!courier.visible && matrix.elements[13]<0, "stale courier or shadow on the first portrait frame");
      sample(actor,bag);
      const palm = anchor(JOINT.foreR+1), foot = anchor(JOINT.footL), head = anchor(JOINT.head);
      const gaze = anchor(JOINT.head,1).sub(head);
      assert(gaze.angleTo(eye.clone().sub(head)) < .11, "look at the lens");
      if (i) assert(palm.y > head.y-.18 && foot.distanceTo(ankle)<.003, "hand up, feet planted");
      if (!dt) assert(palm.distanceTo(wrist)<.001, "the finder restarted the wave");
      wrist = palm; ankle = foot;
    }
    motion.matches = true;
    customer.update(.1, car, "photo");
    const still = anchor(JOINT.foreR+1);
    customer.update(1.17, car, "photo");
    assert(still.distanceTo(anchor(JOINT.foreR+1)) < .0001, "reduced motion");
    motion.matches = false;
    shot.dispose();
    for (const [w,h] of [[320,568],[320,748],[390,844],[320,400],[640,650],[768,590],[1280,720],[844,390],[1680,650]]) {
      camera.aspect = w/h;
      camera.updateProjectionMatrix();
      const view = shiftCamera(g);
      view.beginPortrait();
      let centre;
      for (const [dx,dy] of [[0,0],[24,0],[450,240],[0,-480],[-450,0],[0,480]]) {
        if (dx || dy) drag(dx,dy);
        view.portrait(car,1,true);
        camera.updateMatrixWorld();
        const person = bounds(actor), vocho = bounds(vehicle);
        assert(person.right < vocho.left, "bag and bumper overlap");
        assert(eye.distanceTo(camera.position)<.001, "drag moved the tripod");
        if (dx === 24) assert(person.left > centre, "right drag should move Luz right");
        if (!dx && !dy) {
          centre = person.left;
          if (w===320 && h===568) {
            const pixels = Math.round(200*(person.top-person.bottom));
            assert(pixels >= (blocked ? 105 : 145));
            console.log(blocked ? "Fallback" : "Casa Lamm", pixels, "px tall in 320 × 400");
          }
          const original = camera.quaternion.clone();
          view.frameKey("ArrowUp");
          view.portrait(car,1,true);
          assert(camera.quaternion.angleTo(original)>.001, "keyboard framing");
          view.frameKey("ArrowDown");
        }
      }
      view.dispose();
      assert.equal(g.portraitSpace, prior);
      assert.deepEqual(Object.keys(handlers), []);
    }
    if (!blocked) {
      collider.dynamic.push({x:eye.x,z:eye.z,r:.26,owner:{}});
      const extra = shiftCamera(g);
      extra.beginPortrait();
      extra.portrait(car,1,true);
      const safe = camera.position.clone();
      assert(safe.distanceTo(eye)>1, "avoid the parked bike");
      collider.dynamic.pop();
      extra.portrait(car,1,true);
      assert(camera.position.distanceTo(safe)<.001, "keep the chosen camera when the path clears");
      extra.dispose();
    }
    customer.update(.016,car,"roam");
    assert(!g.scene.getObjectByName("Luz · Primer turno"), "release the close-up on returning to the street");
  }
  customer.dispose();
  geo.dispose();
  console.log("Handoff, portrait, reduced motion, camera drag and restoration passed.");
} finally { await vite.close(); }
