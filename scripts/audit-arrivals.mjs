// Offline view audit. From the project root with Node 22+, run
// node scripts/audit-arrivals.mjs > results.jsonl
// --solve proposes replacements on nearby sidewalk/plaza triangles.
// Share is the fraction of the whole view occupied by visible landmark
// samples. Blocked is the obscured fraction of its projected silhouette.
// Wall is nearest camera-space depth in the central 24% x 28% (cap 100 m).
// Buildings are solid, including glazing. Tree risk is a separate heuristic.
// Inspect flagged views in-game for furniture, vehicles and architectural detail.
// --probe id lists every walkable spot near one landmark, best first, even
// when none passes the solver; --at "x,z;x,z" adds spots of your own.
// Trunk is the smallest angle (rad) between the centre of the view and a
// tree in the first 70 m.
import { createServer } from "vite";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "meshoptimizer";
import * as T from "three";
import assert from "node:assert/strict";

const json = (name) => JSON.parse(readFileSync("public/" + name));
globalThis.fetch = async (path) =>
  new Response(readFileSync("public/" + path.split("?")[0].replace(/^\/cdmx-roam\//, "")));
globalThis.location = { search: "" };
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
const { loadV2Packs, playableArea } = await vite.ssrLoadModule("/src/v2/loadV2Packs.ts");
const { World, LIFT } = await vite.ssrLoadModule("/src/world/collide.ts");
const { readPack } = await vite.ssrLoadModule("/src/core/pack.ts");
const { createBoom } = await vite.ssrLoadModule("/src/core/camera/boom.ts");
const index = json("world/world.json"),
  inside = playableArea(index);
const heroes = json("landmarks/landmarks.json").heroes.filter((h) => inside(h.x, h.z));
const world = new World(),
  game = { quality: { mobile: true }, chunks: { onAdd: [] }, collider: world, scene: new T.Scene() };
await world.load(heroes);
const { sites, entries, context } = await loadV2Packs(game, heroes, inside);
await vite.close();
assert.equal(sites.length, 250);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = [],
  tiles = [],
  round = (n) => +n.toFixed(3);
const views = JSON.parse(readFileSync("src/core/viewpoints.json"));
assert.ok(Object.keys(views).every((id) => sites.some((s) => s.id === id)));
for (const s of sites) {
  const e = entries.get(s.id),
    h = heroes.find((h) => h.id === s.id);
  let group;
  if (e) {
    const obj = e.spec.build(T, context);
    group = obj.group ?? obj;
    group.rotation.y = e.mount.rotation_rad;
    group.position.set(e.x, e.mount.world_pivot.y, e.z);
  } else {
    const bytes = readFileSync("public/landmarks/" + s.id + ".glb");
    group = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), ""))
      .scene;
    group.position.set(h.x, LIFT, h.z);
    group.rotation.y = (-h.heading * Math.PI) / 180;
  }
  world.addLandmarkSurfaces(group, e?.pack ?? "", e?.contours ?? [], h);
  const tris = [],
    p = new T.Vector3(),
    m = new T.Matrix4(),
    box = new T.Box3();
  group.traverseVisible((o) => {
    if (!o.isMesh) return;
    const {
      index,
      attributes: { position },
    } = o.geometry;
    for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(i, m);
        m.premultiply(o.matrixWorld);
      } else m.copy(o.matrixWorld);
      for (let j = 0; j < (index?.count ?? position.count); j++) {
        p.fromBufferAttribute(position, index ? index.getX(j) : j).applyMatrix4(m);
        box.expandByPoint(p);
        tris.push(p.x, p.y, p.z);
      }
    }
  });
  models.push({ s, box, tris: new Float32Array(tris) });
}
console.error("Mounted", models.length);
for (const [cx, cz] of index.chunks) {
  const x = (cx + 0.5) * 512,
    z = (cz + 0.5) * 512;
  if (!sites.some((s) => Math.abs(s.x - x) < 580 && Math.abs(s.z - z) < 580)) continue;
  const { arrays: data } = await readPack("world/c_" + cx + "_" + cz + ".bin");
  world.add({ cx, cz, x, z, data });
  const { gp, gi, gm, pk, pp, ps, bn, bv, be, bh, bb } = data,
    paths = [],
    trees = [],
    walls = [];
  for (let i = 0; i < gi.length; i += 3)
    if ([1, 4, 6].includes(gm[gi[i]])) {
      const center = (k) => round((gp[2 * gi[i] + k] + gp[2 * gi[i + 1] + k] + gp[2 * gi[i + 2] + k]) / 150);
      paths.push({ x: round(x + center(0)), z: round(z + center(1)) });
    }
  for (let i = 0; i < pk.length; i++)
    if (pk[i] < 5) trees.push([x + pp[2 * i] / 50, z + pp[2 * i + 1] / 50, (ps[i] * [12, 12, 24, 17, 16][pk[i]]) / 100]);
  for (let i = 0, j = 0; i < bn.length; i++) {
    for (let a = j; a < j + bn[i]; a++)
      if (be[a]) {
        const b = a + 1 === j + bn[i] ? j : a + 1;
        walls.push([
          x + bv[2 * a] / 50,
          z + bv[2 * a + 1] / 50,
          x + bv[2 * b] / 50,
          z + bv[2 * b + 1] / 50,
          Math.max(0, bb[a] / 10 - 1.3),
          bh[i] / 10,
        ]);
      }
    j += bn[i];
  }
  tiles.push({ x, z, paths, trees, walls });
}
console.error("Indexed", tiles.length);

// Inverse-depth rasterizer. Measure the projected landmark alone, then
// mask samples behind other buildings. Clip triangles crossing the lens.
function raster(cam, w, h) {
  const m = cam.matrixWorldInverse.elements,
    f = (0.5 * h) / Math.tan((cam.fov * Math.PI) / 360);
  const front = new Float32Array(w * h),
    back = new Float32Array(w * h);
  const X = new Float64Array(4),
    Y = X.slice(),
    Z = X.slice();
  function draw(a, b, c, out) {
    const x = X[a],
      y = Y[a],
      u = X[b] - x,
      v = Y[b] - y,
      s = X[c] - x,
      t = Y[c] - y,
      det = u * t - v * s;
    if (!det) return;
    const x0 = Math.max(0, Math.ceil(Math.min(x, X[b], X[c]))),
      x1 = Math.min(w - 1, Math.max(x, X[b], X[c]));
    const y0 = Math.max(0, Math.ceil(Math.min(y, Y[b], Y[c]))),
      y1 = Math.min(h - 1, Math.max(y, Y[b], Y[c]));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const l = ((i - x) * t - (j - y) * s) / det,
          r = ((j - y) * u - (i - x) * v) / det;
        if (l < 0 || r < 0 || l + r > 1) continue;
        const k = j * w + i;
        out[k] = Math.max(out[k], Z[a] + l * (Z[b] - Z[a]) + r * (Z[c] - Z[a]));
      }
  }
  const xd = (x, y, z) => m[0] * x + m[4] * y + m[8] * z + m[12],
    yd = (x, y, z) => m[1] * x + m[5] * y + m[9] * z + m[13],
    zd = (x, y, z) => -(m[2] * x + m[6] * y + m[10] * z + m[14]);
  function project(tris, target = false) {
    const out = target ? front : back;
    for (let i = 0; i < tris.length; i += 9) {
      let n = 0,
        ax = tris[i + 6],
        ay = tris[i + 7],
        az = tris[i + 8],
        A = zd(ax, ay, az);
      for (let j = i; j < i + 9; j += 3) {
        const x = tris[j],
          y = tris[j + 1],
          z = tris[j + 2],
          B = zd(x, y, z);
        if (A > 0.25 !== B > 0.25) {
          const t = (0.25 - A) / (B - A),
            a = ax + (x - ax) * t,
            b = ay + (y - ay) * t,
            c = az + (z - az) * t;
          X[n] = (w - 1) / 2 + f * 4 * xd(a, b, c);
          Y[n] = (h - 1) / 2 + f * 4 * yd(a, b, c);
          Z[n++] = 4;
        }
        if (B > 0.25) {
          X[n] = (w - 1) / 2 + (f * xd(x, y, z)) / B;
          Y[n] = (h - 1) / 2 + (f * yd(x, y, z)) / B;
          Z[n++] = 1 / B;
        }
        ax = x;
        ay = y;
        az = z;
        A = B;
      }
      if (n >= 3) draw(0, 1, 2, out);
      if (n === 4) draw(0, 2, 3, out);
    }
  }
  function read() {
    let all = 0,
      visible = 0,
      center = 0,
      wall = 100;
    for (let i = 0; i < w * h; i++) {
      const mid = Math.abs((i % w) - w / 2) < w * 0.12 && Math.abs(Math.floor(i / w) - h / 2) < h * 0.14;
      if (mid) wall = Math.min(wall, 1 / Math.max(front[i], back[i]));
      if (!front[i]) continue;
      all++;
      if (front[i] < back[i] - 0.00001) continue;
      visible++;
      if (mid) center++;
    }
    return {
      share: round(visible / (w * h)),
      blocked: round(all ? 1 - visible / all : 1),
      wall: round(wall),
      center: round(center / ((2 * Math.ceil(w * 0.12) - 1) * (2 * Math.ceil(h * 0.14) - 1))),
    };
  }
  return { project, read };
}
const pitches = {
  torre_latinoamericana: 0.64,
  torre_mayor: 0.67,
  castillo_chapultepec: 0.03,
  torre_miyana_polanco: 0.74,
};

const solve = process.argv.includes("--solve"),
  probe = process.argv.includes("--probe") ? process.argv[process.argv.indexOf("--probe") + 1] : "";
for (const model of models) {
  const { s, box, tris } = model;
  if (probe && s.id !== probe) continue;

  const dist = (p) => Math.hypot(s.x - p.x, s.z - p.z);
  const nearby = tiles.filter((t) => Math.abs(t.x - s.x) < 540 && Math.abs(t.z - s.z) < 540);
  const point = s.approach_point;
  const trees = nearby
    .flatMap((t) => t.trees)
    .filter(([x, z]) => dist({ x, z }) < 175 || (probe ? dist({ x, z }) < 330 : Math.hypot(x - point.x, z - point.z) < 80));
  const walls = [];
  for (const t of nearby)
    for (const [x, z, u, v, l, h] of t.walls) {
      if (
        Math.min(x, u) > s.x + 210 ||
        Math.max(x, u) < s.x - 210 ||
        Math.min(z, v) > s.z + 210 ||
        Math.max(z, v) < s.z - 210
      )
        continue;
      walls.push(x, l, z, x, h, z, u, l, v, u, l, v, x, h, z, u, h, v);
    }
  const blocks = new Float32Array(walls),
    others = models.filter((o) => o !== model && o.box.distanceToPoint(new T.Vector3(s.x, 1, s.z)) < 225);
  function assess(p, phone = false) {
    const aspect = phone ? 390 / 844 : 16 / 9,
      d = dist(p),
      fx = (s.x - p.x) / d,
      fz = (s.z - p.z) / d;
    const pitch = pitches[s.id] ?? Math.min(0.24, Math.max(0.09, Math.atan2(13, d)));
    const focus = new T.Vector3(p.x, world.floor(p.x, p.z, 0.15), p.z);
    const camera = new T.PerspectiveCamera(phone ? 68 : 60, aspect, 0.25, 90000);
    // Initial third-person shoulder and boom, matching player.shoot.
    const desired = Math.min(0.546, 3.9 * aspect * 0.19);
    const beside = world.sweep(p.x, p.z, p.x - fz * desired * 1.5, p.z + fx * desired * 1.5, focus.y + 1.5);
    const off = desired * Math.min(1, Math.max(0, beside * 1.5 - 0.4)),
      aim = new T.Vector3(p.x - fz * off, focus.y + 1.62, p.z + fx * off);
    const eye = aim
      .clone()
      .sub(new T.Vector3(fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch)).multiplyScalar(3.9));
    const boom = createBoom({ camera, collider: world, focus })(eye, 1.3, 0.016, true);
    const arm = Math.min(1, Math.max(0, (boom * 3.9 - 0.25) / 2.35));
    const close = 1 - arm * arm * (3 - 2 * arm);
    aim.lerp(new T.Vector3(p.x + 0.45 * fx, focus.y + 1.22, p.z + 0.45 * fz), close);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    const r = raster(camera, phone ? 26 : 64, phone ? 56 : 36);
    r.project(tris, true);
    r.project(blocks);
    const frustum = new T.Frustum().setFromProjectionMatrix(
      camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse),
    );
    for (const other of others) if (frustum.intersectsBox(other.box)) r.project(other.tris);
    let tree = 0,
      trunk = 9;
    for (const [tx, tz, h] of trees) {
      const x = tx - p.x,
        z = tz - p.z,
        l = x * fx + z * fz;
      if (l < -4 || l > d) continue;
      const offset = Math.abs(x * fz - z * fx + off);
      if (offset < 0.7 || (offset < 0.18 * h && l > 0 && l < 22 && h * 0.36 < 2 + l * 0.36)) tree++;
      if (l > 1 && l < 70) trunk = Math.min(trunk, offset / l);
    }
    return { ...r.read(), boom: round(boom), tree, trunk: round(trunk) };
  }
  const poor = (a) =>
    a.wall < 10 || a.share > 0.67 || a.share < 0.018 || a.blocked > 0.23 || a.boom < 0.72 || a.center < 0.05;
  const desktop = assess(point),
    phone = assess(point, true);
  if (views[s.id]) {
    assert.deepEqual(point, views[s.id]);
    assert.ok(inside(point.x, point.z, 10), s.id);
    assert.ok(!world.resolve({ ...point }, 0.32, world.floor(point.x, point.z, 0.15)), s.id);
  }
  const bad = poor(desktop) || phone.share > 0.81 || phone.blocked > 0.32 || phone.wall < 8 || phone.share < 0.025;
  let best,
    score = Infinity;
  if (solve && bad) {
    const target = Math.min(
      70,
      Math.max(24, box.max.y * 0.85 + 15, Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) * 0.54),
    );
    const choices = nearby.flatMap((t) => t.paths).filter((p) => dist(p) >= 12 && dist(p) < 74);
    const occupied = new Set();
    choices.sort((a, b) => Math.abs(dist(a) - target) - Math.abs(dist(b) - target));
    let n = 0;
    for (const p of choices) {
      const key = Math.round(p.x / 8) + "," + Math.round(p.z / 8);
      if (
        occupied.has(key) ||
        world.resolve({ ...p }, 0.85, 0.15) ||
        world.onRoad(p.x, p.z) ||
        !inside(p.x, p.z, 12) ||
        world.floor(p.x, p.z, 0.15) > 0.55
      )
        continue;
      occupied.add(key);
      const d = dist(p),
        ax = (s.x - p.x) / d,
        az = (s.z - p.z) / d;
      if (
        world.sweep(p.x, p.z, p.x + ax * 10, p.z + az * 10, 1.6) < 1 ||
        world.sweep(p.x, p.z, p.x - ax * 4, p.z - az * 4, 1.6) < 1
      )
        continue;
      if (++n > 60) break;
      const a = assess(p);
      if (poor(a) || a.tree || a.blocked > 0.14 || a.boom < 0.94) continue;
      const b = assess(p, true);
      if (b.share > 0.8 || b.share < 0.05 || b.blocked > 0.18 || b.center < 0.12 || b.tree) continue;
      const value =
        Math.abs(a.share - 0.23) +
        Math.abs(b.share - 0.44) * 0.55 +
        a.blocked +
        b.blocked +
        0.15 * (1 - Math.min(1, a.center)) +
        0.002 * Math.abs(d - target) +
        0.0005 * Math.hypot(p.x - point.x, p.z - point.z);
      if (value < score) {
        score = value;
        best = { p, a, b };
      }
      if (score < 0.09) break;
    }
  }
  console.log(JSON.stringify({ id: s.id, point, desktop, phone, bad, best }));
  if (probe) {
    const seen = new Set(),
      rows = [];
    for (const p of nearby.flatMap((t) => t.paths).filter((p) => dist(p) >= 12 && dist(p) < 320)) {
      const key = Math.round(p.x / 4) + "," + Math.round(p.z / 4);
      if (
        seen.has(key) ||
        world.resolve({ ...p }, 0.85, 0.15) ||
        world.onRoad(p.x, p.z) ||
        !inside(p.x, p.z, 12) ||
        world.floor(p.x, p.z, 0.15) > 0.55
      )
        continue;
      seen.add(key);
      const a = assess(p);
      if (a.share < 0.018 || a.boom < 0.9) continue;
      rows.push({ p, d: round(dist(p)), moved: round(Math.hypot(p.x - point.x, p.z - point.z)), desktop: a, phone: assess(p, true) });
    }
    for (const row of rows) console.log(JSON.stringify(row));
    const own = process.argv.includes("--at") ? process.argv[process.argv.indexOf("--at") + 1].split(";") : [];
    for (const [x, z] of own.map((p) => p.split(",").map(Number))) {
      const p = { x, z };
      console.log(
        JSON.stringify({
          at: p,
          d: round(dist(p)),
          blockedSpot: world.resolve({ ...p }, 0.45, 0.15),
          road: world.onRoad(x, z),
          floor: round(world.floor(x, z, 0.15)),
          desktop: assess(p),
          phone: assess(p, true),
        }),
      );
    }
  }
}
