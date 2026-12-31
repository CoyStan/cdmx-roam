// CPU-only checks of Lola's photo prop. No WebGL surface or asset fetches.
import assert from "node:assert/strict";
import { Raycaster, Scene, Vector3 } from "three";
import { createServer } from "vite";

const motion = { matches: false };
globalThis.location = { search: "?q=medium" };
globalThis.matchMedia = q => q.includes("reduced-motion") ? motion : { matches: false };
const vite = await createServer({
  configFile: false, cacheDir: ".cache/vite-portfolio-balloon", logLevel: "error",
  optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
const { createPetalo } = await vite.ssrLoadModule("/src/turno/portfolio/balloon.ts").finally(() => vite.close());
const g = { scene: new Scene(), quality: { tier: "medium", mobile: false } };
let prop;
const balloon = createPetalo(g, mesh => { prop = mesh; });
assert.equal(g.scene.children.length, 1);
assert.equal(prop, g.scene.children[0]);
assert(!prop.visible);

const { geometry, material } = prop, { position, tone } = geometry.attributes;
const tris = geometry.index.count / 3;
assert(tris <= 3000, String(tris));
const center = new Vector3(-42, 2.31, 26);
const hand = new Vector3(-42.53, 1.11, 26.15), eye = new Vector3(-42, 1.46, 23.5);
for (const t of [0, 1.5, 4.8, 6.1]) {
  eye.x = center.x + 3*Math.sin(t);
  eye.z = center.z + 3*Math.cos(t);
  const saved = hand.clone();
  balloon.update(hand, center, eye, t);
  assert(prop.visible && prop.position.equals(center) && hand.equals(saved));
  prop.updateMatrixWorld();
  assert(prop.getWorldDirection(new Vector3()).dot(eye.clone().sub(center).setY(0).normalize()) > .99);
  // Only update the tether. Four points around each end ring must still
  // be attached to the valve and to the moving hand in world space.
  assert.equal(position.updateRanges.length, 1);
  const { start, count } = position.updateRanges[0];
  assert.equal(start+count, position.array.length);
  assert(count * Float32Array.BYTES_PER_ELEMENT < 1600);
  const first = start/3;
  const ring = i => {
    const p = new Vector3();
    for (let j = 0; j < 4; j++) p.add(new Vector3().fromBufferAttribute(position, i+j));
    return p.multiplyScalar(.25);
  };
  assert(ring(first).distanceTo(new Vector3(0,-.555,0)) < .0001);
  assert(prop.localToWorld(ring(position.count - 5)).distanceTo(hand) < .0001);
  const box = { l: 0, r: 0, top: 0, bottom: 0 };
  for (let i=0; i<first; i++) {
    box.l = Math.min(box.l, position.getX(i));
    box.r = Math.max(box.r, position.getX(i));
    box.bottom = Math.min(box.bottom, position.getY(i));
    box.top = Math.max(box.top, position.getY(i));
  }
  assert(box.l < -.37 && box.r > .37 && box.r-box.l <= .85);
  assert(box.top-box.bottom >= .77 && box.top-box.bottom <= .88);
  hand.x += .16;
}

// First intersection with each printed feature must be the ink, not the
// balloon skin. This catches the common flat-decal clipping regression.
for (const [x,y] of [[-.12,-.006],[.12,-.006],[0,-.099]]) {
  const origin = prop.localToWorld(new Vector3(x,y,1));
  const ray = new Raycaster(origin, prop.getWorldDirection(new Vector3()).negate());
  const hit = ray.intersectObject(prop, false)[0];
  assert(hit && tone.getX(hit.face.a) < .23, `visible ink at ${x}, ${y}`);
}
motion.matches = true;
balloon.update(hand, center, eye, 2);
const still = prop.quaternion.clone();
balloon.update(hand, center, eye, 8);
assert(prop.quaternion.equals(still));
let released = 0;
for (const object of [geometry, material]) object.addEventListener("dispose", () => released++);
balloon.dispose();
balloon.dispose();
balloon.update(hand, center, eye, 0);
assert.equal(g.scene.children.length, 0);
assert.equal(released, 2);
console.log("PASS Pétalo", tris, "triangles, one mesh, bounded tether and cleanup");
