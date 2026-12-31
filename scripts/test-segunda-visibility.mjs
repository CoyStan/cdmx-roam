// node scripts/test-segunda-visibility.mjs
// Project the shipped Vocho from the recorded side-by-side fork approach.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { Mesh, MeshBasicMaterial, Scene, ShaderLib, Vector3 } from "three";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) id += ".ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href)) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { createSightline } = await import("../src/core/camera/visibility.ts");
const { readPack } = await import("../src/core/pack.ts");
hooks.deregister();

function setup() {
  const car = { state: "player", slot: 3, heading: 1.772493, kind: { width: 1.88, length: 4.55, height: 1.47273 } };
  const game = { scene: new Scene(), mode: "drive", focus: new Vector3(1031.05742, 0, 1294.46084),
    camera: { position: new Vector3(1024.37353, 2.71277, 1295.82755) }, collider: { dynamic: [{ owner: car }] } };
  const sight = createSightline(game);
  function material(key) {
    const m = new MeshBasicMaterial(), shader = { ...ShaderLib.basic, uniforms: {} };
    m.customProgramCacheKey = () => key;
    game.scene.add(new Mesh(undefined, m));
    sight.prepareOpaque(game.scene);
    m.onBeforeCompile(shader);
    return shader;
  }
  const vehicle = material("cdmx-vehicle"), lamp = material("cdmx-furniture");
  sight.update();
  return { car, game, sight, vehicle, lamp, span: vehicle.uniforms.uVehicleSpan.value };
}

test("the neighbouring Vocho is fully outside the vehicle cutout at the fork", async () => {
  const { game, vehicle, span } = setup();
  const fetch = globalThis.fetch;
  globalThis.fetch = async path => new Response(readFileSync(new URL("../public/" + path, import.meta.url)));
  const pack = await readPack("vehicles/fleet.bin").finally(() => { globalThis.fetch = fetch; });
  const [first, count] = pack.meta.vocho.lods[0], pos = pack.arrays.pos;
  const eye = game.camera.position, u = vehicle.uniforms.uSubject.value;
  const c = Math.cos(1.647683), s = Math.sin(1.647683);
  let oldCutout = 0;
  for (let i = first; i < first + count; i++) {
    const x = pos[i*3] / 2000, y = pos[i*3+1] / 2000, z = pos[i*3+2] / 2000;
    const dx = 1031.75417 + c*x + s*z - eye.x, dy = y - eye.y, dz = 1296.31357 - s*x + c*z - eye.z;
    const t = (u.x*dx + u.y*dy + u.z*dz) / (u.x*u.x + u.y*u.y + u.z*u.z);
    if (t <= 0 || t >= 1) continue;
    if (Math.hypot(dx - t*u.x, dy - t*u.y, dz - t*u.z) >= 1.6 * (.19 + t*(u.w - .19))) continue;
    oldCutout++;
    const forward = dx*span.x + dz*span.y, side = dz*span.x - dx*span.y;
    assert(side > span.w * forward && forward > 1.55);
  }
  assert(oldCutout > 500);
});

test("both tangent rays follow the car through a slide and side or reverse views", () => {
  const { car, sight, span, game } = setup();
  for (const yaw of [0, .44, -.82, Math.PI/2, Math.PI]) {
    car.heading = yaw;
    sight.update();
    const ray = game.focus.clone().sub(game.camera.position);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 2048; i++) {
      const theta = i*Math.PI/1024;
      const x = car.kind.width * .5 * Math.cos(theta), z = car.kind.length * .5 * Math.sin(theta);
      const dx = ray.x + x*Math.cos(yaw) + z*Math.sin(yaw);
      const dz = ray.z - x*Math.sin(yaw) + z*Math.cos(yaw);
      const slope = (dz*span.x - dx*span.y) / (dx*span.x + dz*span.y);
      lo = Math.min(lo, slope);
      hi = Math.max(hi, slope);
    }
    assert(Math.abs(span.z - lo) < .00001 && Math.abs(span.w - hi) < .00001);
    assert(span.z < 0 && span.w > 0, "a roof crossing the centre still fades");
  }
});

test("the fleet keeps its near-lens override and leaves furniture and other views alone", () => {
  const { vehicle, lamp, sight, game, span } = setup();
  assert.match(vehicle.fragmentShader, /vSeat.w != uDriverSlot/);
  assert.match(vehicle.fragmentShader, /uVehicleSpan.w > 0\.[\s\S]*float nearLens[\s\S]*edge \*= 1\. - nearLens/);
  assert.equal(lamp.uniforms.uSubject, vehicle.uniforms.uSubject);
  assert(!lamp.fragmentShader.includes("uVehicleSpan"));
  game.firstPerson = true;
  sight.update();
  assert.equal(span.w, 0);
  game.firstPerson = false;
  game.camera.position.copy(game.focus).addScalar(.1);
  sight.update();
  assert.equal(span.w, 0);
  game.mode = "walk";
  sight.update();
  assert.equal(span.w, 0);
  assert.equal(lamp.uniforms.uSubject.value.w, .8);
});

test("walking through a moving car's shadow clears one shell, not both lanes", () => {
  const { game, sight, vehicle } = setup();
  game.mode = "walk";
  const eye=game.camera.position;
  eye.set(983,1.5,1628);
  const taxi={state:"ai",slot:24,x:983.49,y:0,z:1629.38,heading:0,
    kind:{width:1.86,height:1.92,length:4.42}};
  game.collider.dynamic.push({owner:taxi},{owner:taxi},{owner:{...taxi,x:986,slot:25}});
  const cover=vehicle.uniforms.uLensCover.value;
  sight.update();assert.deepEqual(cover.toArray(),[24,0]);
  assert.match(vehicle.fragmentShader,/vSeat.w == uLensCover.x/);
  taxi.x+=1;
  sight.update();
  assert.equal(cover.x,24);assert(cover.y>0 && cover.y<1);
  taxi.x-=1;taxi.state="player";
  sight.update();assert.equal(cover.x,-1);
  taxi.state="parked";game.firstPerson=true;
  sight.update();assert.equal(cover.x,-1);
  game.firstPerson=false;eye.y=3.2;
  sight.update();assert.equal(cover.x,-1);
});
