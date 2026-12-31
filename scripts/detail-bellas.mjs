// node scripts/detail-bellas.mjs
// Work in the palace's local metres (+Z faces the plaza). Always start with the
// project's undecorated near mesh, even on a second run after a fresh city bake.
import { updateLandmarkCount } from "./update-landmark-count.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression } from "@gltf-transform/extensions";
import { compactPrimitive } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const file = "public/landmarks/palacio_bellas_artes.glb";
const source = readFileSync(file.replace("public/", "art/base/"));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({
  "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder,
});
const doc = await io.readBinary(source);
const parts = doc.getRoot().listMeshes()[0].listPrimitives();
const stats = () => ({
  vertices: parts.reduce((n, p) => n + p.getAttribute("POSITION").getCount(), 0),
  triangles: parts.reduce((n, p) => n + p.getIndices().getCount() / 3, 0),
});
const before = stats();
const both = [-1, 1];

// Recover closed, axis-aligned masonry blocks. Match all six rectangles so
// neither open arches nor tapered capitals can occlude other parts of the mesh.
function solidBlocks(part) {
  const pos = part.getAttribute("POSITION"), index = part.getIndices().getArray();
  const axes = [0, 1, 2], planes = new Map(), boxes = [];
  for (let i = 0; i < index.length; i += 3) {
    const tri = [0, 1, 2].map(j => pos.getElement(index[i + j], []));
    const lo = axes.map(j => Math.min(...tri.map(p => p[j])));
    const hi = axes.map(j => Math.max(...tri.map(p => p[j])));
    const axis = axes.find(j => lo[j] === hi[j]);
    if (axis === undefined || tri.some(p => p.some((v, j) => v !== lo[j] && v !== hi[j]))) continue;
    // Two complementary triangles share the diagonal midpoint.
    const mid = axes.map(j => lo[j] + hi[j]);
    const corner = tri.find((p, k) => !tri.some((q, l) => l !== k && axes.every(j => p[j] + q[j] === mid[j])));
    if (!corner) continue;
    const sign = part.getAttribute("NORMAL").getElement(index[i], [])[axis];
    const key = [sign, ...lo, ...hi].join();
    const face = planes.get(key);
    if (!face) planes.set(key, { lo, hi, axis, corner });
    else if (axes.every(j => corner[j] + face.corner[j] === mid[j])) face.full = true;
  }
  const caps = [...planes.values()].filter(f => f.full && f.axis === 1);
  for (const { lo } of caps) for (const { hi, lo: other } of caps) {
    if (hi[1] <= Math.max(6, lo[1]) || lo[0] !== other[0] || lo[2] !== other[2]) continue;
    const closed = axes.every(j => {
      const a = [...hi], b = [...lo];
      a[j] = lo[j]; b[j] = hi[j];
      return planes.get([-1, ...lo, ...a].join())?.full && planes.get([1, ...b, ...hi].join())?.full;
    });
    if (closed) boxes.push({ lo, hi });
  }
  return boxes;
}
const blocks = solidBlocks(parts.find(p => p.getMaterial().getName() === "masonry"));
for (const part of parts) {
  const position = part.getAttribute("POSITION"), index = part.getIndices(), keep = [];
  const xyz = Array.from({ length: position.getCount() }, (_, i) => position.getElement(i, []));
  const faces = index.getArray();
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i], b = faces[i + 1], c = faces[i + 2];
    const p = xyz[a], q = xyz[b], r = xyz[c];
    // Keep the complete six metre collision band, in source order. Above it
    // remove only faces inside one block or capped against it from outside.
    if (Math.min(p[1], q[1], r[1]) > 6) {
      const normal = part.getAttribute("NORMAL").getElement(a, []);
      const buried = blocks.some(({ lo, hi }) => {
        for (let j = 0; j < 3; j++) {
          const min = Math.min(p[j], q[j], r[j]), max = Math.max(p[j], q[j], r[j]);
          if (min < lo[j] || max > hi[j]) return false;
          if (min === max && ((min === lo[j] && normal[j] <= 0) || (max === hi[j] && normal[j] >= 0))) return false;
        }
        return true;
      });
      if (buried) continue;
    }
    keep.push(a, b, c);
  }
  index.setArray(new Uint16Array(keep));
  compactPrimitive(part);
}
const removed = before.triangles - stats().triangles;

// Reuse the two existing vertex streams and the hero shader's linear byte colours.
function batch(name) {
  const part = parts.find(p => p.getMaterial().getName() === name);
  const data = { POSITION: [], NORMAL: [], COLOR_0: [], _PANEL: [] }, indices = [], lookup = new Map();
  const base = part.getAttribute("POSITION").getCount();
  return {
    vertex(xyz, normal, rgb, panel) {
      const p = xyz.map(x => Math.round(x * 512) / 512);
      const key = [...p, ...normal, rgb, panel].join();
      if (lookup.has(key)) return lookup.get(key);
      const i = base + lookup.size;
      lookup.set(key, i);
      data.POSITION.push(...p);
      data.NORMAL.push(...normal);
      data.COLOR_0.push(rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255);
      data._PANEL.push(panel);
      return i;
    },
    indices,
    finish() {
      for (const [name, values] of Object.entries(data)) {
        const a = part.getAttribute(name), old = a.getArray();
        a.setArray(new old.constructor([...old, ...values]));
      }
      const index = part.getIndices();
      index.setArray(new Uint16Array([...index.getArray(), ...indices]));
    },
  };
}
const bronze = batch("bronze"), marble = batch("masonry");
const patina = 0x0f1914, umber = 0x110d08, brass = 0x64401b, rim = 0xac7133;
const recess = 0x1d1712, ash = 0x5a4c3b, cream = 0xb6a790, white = 0xefe6d0;

// One frame per opening. u runs to the viewer's right, d out from the glazing.
// Use shared edged strips for the inlay and folded planes for carved stone.
function frame(x, z, side = 0) {
  function facet(batch, color, points) {
    const [[a, b, c], [u, v, w], [i, j, k]] = points;
    const nx = (v-b)*(k-c) - (w-c)*(j-b), ny = (w-c)*(i-a) - (u-a)*(k-c), nz = (u-a)*(j-b) - (v-b)*(i-a);
    const length = Math.hypot(nx, ny, nz);
    if (!length) throw new Error("Degenerate ornament facet");
    const scale = (nz < 0 ? -1 : 1) / length;
    const normal = (side ? [side * nz, ny, -side * nx] : [nx, ny, nz]).map(n => n * scale);
    // Keep daylight and floodlighting consistent with existing stone above
    // the collision band. Use rough non-solid (-5) for low relief and grilles
    // so that only the original walls/doors collide with player and camera.
    const panel = batch === marble && points.every(p => p[1] > 6) ? 0 : -5;
    const ids = points.map(([u, y, d, tint]) => batch.vertex(
      side ? [x + side * d, y, z - side * u] : [x + u, y, z + d], normal, tint ?? color, panel));
    if (nz < 0) ids.reverse();
    for (let i = 2; i < ids.length; i++) batch.indices.push(ids[0], ids[i - 1], ids[i]);
  }
  function bar(left, bottom, right, top, d, color = brass, edge = umber) {
    facet(bronze, color, [[left,bottom,d,edge], [right,bottom,d], [right,top,d], [left,top,d,edge]]);
  }
  function ribbon(d, path, color = brass, shade = umber) {
    let previous;
    path.forEach(([u,y,width], i) => {
      const [l,b] = path[Math.max(0, i-1)], [r,t] = path[Math.min(i+1, path.length-1)];
      const f = width / (2 * Math.hypot(r-l,t-b)), dx = (t-b)*f, dy = (l-r)*f;
      const pair = [[u-dx,y-dy,d,shade], [u+dx,y+dy,d,color]];
      if (previous) facet(bronze, color, [...previous, pair[1], pair[0]]);
      previous = pair;
    });
  }
  function leaf(u, y, w, h, d, color = rim) {
    const edge = color === patina ? umber : brass;
    facet(bronze, color, [[u-w,y,d,edge], [u,y-h,d,umber], [u+w,y,d,edge], [u,y+h,d]]);
  }
  return { bar, ribbon, leaf, stone: (...points) => facet(marble, cream, points) };
}

// The two long ribs divide each sash into three lights. At the transom the
// stems curve back on themselves and open into the petals of the fanlight.
function windowBay(f, r, sill, spring, front) {
  const { bar, ribbon, leaf, stone } = f;
  const low = sill < 6, y = spring - .17, h = r * .86;
  const foot = sill + (low ? .89 : 1.23);
  for (const s of both) {
    const u = s * r;
    if (front) {
      ribbon(.055, [[.34*u,sill,.145], [.34*u,y-.64,.13], [.24*u,y-.24,.14],
        [.26*u,y+.14,.15], [.53*u,y+.33*h,.11], [.865*u,spring+.51*h,.09]]);
    } else {
      ribbon(.055, [[.34*u,sill,.17], [.34*u,y-.25,.16], [.24*u,y+.18,.14], [.86*u,spring+.525*h,.12]]);
    }
    // The thick, splayed jamb turns into the wall behind a dark inner lip.
    stone([u*.89,sill,.015,recess], [u*.89,spring,.015,recess],
      [u+s*.05,spring,.22,cream], [u+s*.05,sill,.22,ash]);
    if (front) {
      ribbon(.09, [[.92*u,y-.08,.08], [.64*u,y-.43,.11], [.33*u,y-.59,.125],
        [.10*u,y-.45,.1], [.05*u,y,.09], [.32*u,y+.43*h,.11], [.488*u,spring+.875*h,.09]], rim);
      // Under the lower lights the bronze kick plates have a raised lozenge.
      if (low) {
        bar(Math.min(.4*u,.87*u),sill+.11,Math.max(.4*u,.87*u),foot-.1,.05,patina,umber);
        leaf(.635*u, sill+.45, r*.18, .29, .085, brass);
      }
    }
  }
  bar(-r,foot-.09,r,foot+.07,.13);
  bar(-r,y-.08,r,y+.08,.13,rim);
  if (!low) bar(-r,foot+2.39,r,foot+2.49,.115,brass);
  if (front) {
    bar(-.059,low ? sill : foot,.059,y-.3,.043,brass);
    leaf(0,y+.075,.16*r,h*.58,.16);
    leaf(0,y+.075,.076*r,h*.33,.186,patina);
  } else leaf(0,y+.07,.14*r,h*.55,.15);
}

for (const s of both) {
  const corner = frame(s*25.8,38.4);
  windowBay(corner,1.655,.91,5.277,true);
  windowBay(corner,1.35,9.17,16.609,true);
  for (const u of [14.44,19.87]) {
    const arcade = frame(s*u,35.051);
    windowBay(arcade,2.175,1.01,5.449,true);
    windowBay(arcade,1.845,9.29,16.232,true);
  }
  for (const z of [31.4,26.4,17.125,12.375,7.625,2.875]) {
    const side = frame(s*(z>20 ? 33.328 : 31.604),z,s);
    windowBay(side,1.315,1.31,5.53,false);
    windowBay(side,1.32,9.35,16.805,false);
  }
  const end = frame(s*30.039,22,s);
  windowBay(end,1.3,1.18,5.553,false);
  windowBay(end,1.33,9.05,15.957,false);
}

// A row of paired doors below the semicircular balcony. Lay out the upper
// branching ribs to land on the actual six chords of the polygonal arch.
{
  const { bar, ribbon, leaf } = frame(0,37.93);
  for (let i = -2; i <= 2; i++) {
    const u = 2.4*i;
    bar(u-1.2,.83,u+1.2,1.53,.05,patina,umber);
    bar(u-.063,1.53,u+.063,3.92,.053);
    bar(u-1.18,1.49,u+1.18,1.61,.09,rim);
    for (const s of both) {
      leaf(u+s*.58,1.2,.43,.25,.082);
      ribbon(.085,[[u+s*.14,2.12,.095],[u+s*.14,2.65,.095],[u+s*.75,3.12,.1],[u+s*.93,3.93,.125]],rim);
    }
    bar(u-1.18,3.75,u+1.18,3.96,.08);
  }
  for (let i = -5; i <= 5; i += 2) bar(i*1.2-.125,.83,i*1.2+.125,3.96,.148,brass,patina);
  for (const s of both) {
    for (const [u,top] of [[1.56,8.12],[3.13,7.83],[4.28,6.83],[5.42,5.85],[5.72,4.85]]) {
      ribbon(.058,[[0,3.93,.22],[s*u*.36,3.93+(top-3.93)*.38,.13],[s*u,top,.09]]);
    }
    ribbon(.1,[[0,4,.19],[s*.72,4.8,.16],[s*1.31,5.22,.14],[s*2.29,5.29,.12],
      [s*3.46,4.88,.16],[s*4.55,4.95,.13],[s*5.51,5.54,.08]],rim);
    ribbon(.14,[[s*1.3,3.9,.12],[s*1.75,4.52,.14],[s*2.6,4.71,.1],[s*3.13,4.39,.14],[s*3.2,3.9,.13]]);
  }
  leaf(0,4.67,.7,1.35,.165);
  leaf(0,4.74,.35,.86,.19,patina);
  // Pair the edges of the doors with the bronze glazing bars behind the
  // upper colonnade. The existing large sunburst sits on the top rail.
  for (const y of [11.25,14.53,17.83]) bar(-6.13,y,6.13,y+.13,.18,brass,patina);
  for (let i = -3; i <= 3; i++) {
    const u = i*1.76;
    bar(u-.054,9.33,u+.054,18.68,.145,brass,patina);
    leaf(u,17.87,.23,.51,.215);
  }
  // Repeat the fan, in miniature, over each colonnade.
  for (const s of both) {
    const fan = frame(s*17.28,38.04);
    for (let i=1; i<8; i++) {
      const a = Math.PI*i/8;
      fan.ribbon(.14,[[0,20.84,.17],[3*Math.cos(a),20.84+2.17*Math.sin(a),.101]]);
    }
    fan.leaf(0,21.04,.53,.59,.2);
  }
}

// Carved leaves over the window keystones.
// A centre ridge and the darker underside give the relief a silhouette in
// oblique light without modelling a hidden back face.
function palmette({ stone }, u, y, d, width, height) {
  const p = (x, h, depth, color) => [u+x*width, y+h*height, d+depth*width, color];
  for (const s of both) {
    const foot = p(0,0,0,recess), joint = p(.27*s,.24,.09,recess), spine = p(0,.61,.48,white);
    const tip = p(.33*s,.89,.14,ash);
    stone(foot,joint,spine);
    stone(joint,tip,spine);
    stone(spine,tip,p(0,1,.16,cream));
    const wing = p(s,.94,.11,cream);
    stone(joint,p(.77*s,.42,0,recess),wing);
    stone(joint,wing,p(.52*s,.63,.32,white));
    stone(p(.52*s,.63,.32,cream),wing,p(.65*s,1,0,recess));
  }
}
for (const s of both) {
  const wing = frame(s*25.8,38.4);
  palmette(wing,0,6.47,.22,.92,1.54);
  palmette(wing,0,17.55,.22,1.05,1.89);
  // Project a rolled course below the sill and undercut the lintel.
  for (const [f,half,y,d] of [[wing,2.41,8.69,.19], [frame(s*17.35,38.39),6.63,19.72,.18]]) {
    f.stone([-half,y-.31,-.06,recess], [half,y-.31,-.06,recess], [half,y,d,ash], [-half,y,d,ash]);
    f.stone([-half,y,d,cream], [half,y,d,cream], [half,y+.14,d+.04,white], [-half,y+.14,d+.04,white]);
  }
  for (const x of [14.44,19.87]) palmette(frame(s*x,35.05),0,17.59,.23,.71,.94);
  for (const z of [31.4,26.4,17.125,12.375,7.625,2.875]) {
    const side = frame(s*(z>20 ? 33.328 : 31.604),z,s);
    palmette(side,0,6.53,.22,.6,.95);
    palmette(side,0,17.72,.22,.78,1.01);
  }
}

// Darken the recessed mouldings of the existing arcade. These shaded
// faces sit closer than a mobile shadow texel to the projecting limestone.
const walls = parts.find(p => p.getMaterial().getName() === "masonry");
const colors = walls.getAttribute("COLOR_0").getArray();
for (let i = 0; i < colors.length; i += 4) {
  const [x, y, z] = walls.getAttribute("POSITION").getElement(i / 4, []);
  if (colors[i] === 134 && y > 5 && y < 21 && (z >= 35 || (Math.abs(x) > 30 && z > 0))) {
    colors.set([71, 60, 47], i);
  }
}
bronze.finish();
marble.finish();
// Keep float attributes throughout. Discard only sub-0.013° normal noise to
// compress repeated facets better. Positions and the pivot stay exact.
for (const part of parts) {
  const n = part.getAttribute("NORMAL").getArray();
  for (let i = 0; i < n.length; i++) n[i] = Math.round(n[i] * 4096) / 4096;
}
doc.createExtension(EXTMeshoptCompression).setRequired(true);
const output = await io.writeBinary(doc);
writeFileSync(file, output);
updateLandmarkCount(file, stats().triangles);
console.log({ before: { ...before, bytes: source.length }, after: { ...stats(), bytes: output.length },
  removed, bronze: bronze.indices.length / 3, marble: marble.indices.length / 3 });
