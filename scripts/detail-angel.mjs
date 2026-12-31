// node scripts/detail-angel.mjs — rebuild just the street model from the original
// checked-in GLB. Use an immutable source so successive runs never stack relief.
import assert from "node:assert/strict";
import { updateLandmarkCount } from "./update-landmark-count.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { compactPrimitive } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const file = "public/landmarks/angel_independencia.glb";
const original = readFileSync(file.replace("public/", "art/base/"));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({
  "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder,
});
const doc = await io.readBinary(original);
const parts = doc.getRoot().listMeshes()[0].listPrimitives();
const [stone, bronze] = parts;
function bounds(primitives) {
  const positions = primitives.map(p => p.getAttribute("POSITION"));
  return [0, 1, 2].map(axis => [
    Math.min(...positions.map(a => a.getMin([])[axis])),
    Math.max(...positions.map(a => a.getMax([])[axis])),
  ]);
}
const originalBounds = bounds(parts);
const tint = (c, f) => c.map(v => Math.max(0, Math.min(255, Math.round(v * f))));
const mix = (a, b, u) => a.map((v, i) => v + u * (b[i] - v));
const pi = Math.PI;

// Keep the material slots and the game's linear RGBA + surface code layout.
// Geometry is authored in metres in the frame of each wall, +Z facing out.
function edit(part, panel) {
  const attribute = name => part.getAttribute(name).getArray();
  const p = [...attribute("POSITION")], n = [...attribute("NORMAL")];
  const c = [...attribute("COLOR_0")], k = [...attribute("_PANEL")];
  const indices = part.getIndices().getArray(), faces = [];
  const point = i => p.slice(i * 3, i * 3 + 3);
  const normal = i => n.slice(i * 3, i * 3 + 3);
  function face(points, color, top = color) {
    const [a, b, d] = points, [x, y, z] = b.map((v, i) => v - a[i]), [u, v, w] = d.map((v, i) => v - a[i]);
    const cross = [y * w - z * v, z * u - x * w, x * v - y * u], len = Math.hypot(...cross);
    assert(len > 1e-7);
    const dir = cross.map(q => q / len), start = k.length;
    points.forEach((q, i) => {
      p.push(...q.map(v => Math.round(v * 4096) / 4096));
      n.push(...dir); c.push(...(i < 2 ? color : top), 255); k.push(panel);
      if (i > 1) faces.push(start, start + i - 1, start + i);
    });
  }
  function finish() {
    for (const [name, data] of Object.entries({ POSITION: p, NORMAL: n, COLOR_0: c, _PANEL: k })) {
      part.getAttribute(name).setArray(new (attribute(name).constructor)(data));
    }
    assert(k.length < 65536);
    part.getIndices().setArray(new Uint16Array(faces));
    compactPrimitive(part);
  }
  return { point, normal, c, k, indices, faces, face, finish };
}

const rock = edit(stone, 0), metal = edit(bronze, 2);
const lime = [155, 135, 108], shade = [55, 43, 32], joint = [24, 20, 16];
const patina = [13, 26, 21], aged = [48, 32, 17], brass = [126, 72, 25], gilt = [205, 128, 40];

// The first 23 octagons are the stairs, followed by the four foundation
// courses. Split only vertical faces, interpolating directly on the old edge.
// A flush mortar joint cannot snag the walker or fight a second surface.
function course(row, side, a, b, height) {
  const length = Math.hypot(a[0] - b[0], a[2] - b[2]);
  const blocks = Math.max(3, Math.round(length / 2.55)) + (row % 2);
  const seam = .029 / length;
  const front = (l, r, color, base) => {
    const left = mix(a, b, l), right = mix(a, b, r);
    assert(left[0] * (left[2] - right[2]) + left[2] * (right[0] - left[0]) > 0, "inward riser");
    rock.face([left, right, [right[0], height, right[2]], [left[0], height, left[2]]], base, color);
  };
  const pigments = [[119, 101, 83], [135, 114, 92], [112, 98, 86], [126, 110, 95], [142, 122, 98]];
  const plinth = [shade, lime, [90, 73, 57], [179, 161, 132]];
  let left = 0;
  for (let i = 0; i < blocks; i++) {
    const end = i === blocks - 1 ? 1 : (i + 1 + .13 * Math.sin(row * 11 + side * 5 + i * 21)) / blocks;
    const pigment = pigments[(7 * row + side + 3 * i) % pigments.length];
    const color = row >= 23 ? tint(plinth[row - 23], pigment[0] / 126) : tint(pigment, row % 3 ? 1 : .78);
    front(left, end, color, tint(color, .46));
    if (end < 1) front(end, end + seam, tint(joint, 1.7), joint);
    left = end + seam;
  }
}

const { indices, point, normal } = rock;
for (let row = 0; row < 27; row++) {
  let side = 0;
  for (let i = row * 84; i < (row + 1) * 84; i += 3) {
    const id = indices[i];
    if (normal(id)[1] !== 0) {
      rock.faces.push(...indices.subarray(i, i + 3));
      continue;
    }
    const a = point(id), b = point(indices[i + 2]), height = point(indices[i + 1])[1];
    assert(a[1] === b[1] && height > a[1]);
    course(row, side++, b, a, height);
    i += 3; // paired triangle of this riser
  }
  assert.equal(side, 8);
}
rock.faces.push(...indices.subarray(27 * 84));

// Use the grain and diffuse response of cut stone in place of polished
// cladding. Restore the four seated corner allegories as weathered bronze.
for (let i = 0; i < stone.getAttribute("_PANEL").getCount(); i++) {
  const [x, y, z] = point(i), r = Math.hypot(x, z), up = normal(i)[1];
  if (y > 13.38) continue;
  const red = rock.c[4 * i];
  let rgb;
  rock.k[i] = 0;
  if (y <= 3.68 && i < 23 * 48) rgb = tint(lime, .88 + .05 * Math.cos(41 * y));
  else if (r > 5.5 && y >= 5.54 && (red === 219 || (red === 119 && y > 8.3))) {
    rock.k[i] = 2;
    rgb = tint(mix([5, 16, 14], [55, 31, 13], .38 + .38 * up), .86 + .22 * Math.sin(7 * y + x + z));
  } else if (red === 181 && y > 5.37 && y < 7.09 && Math.min(Math.abs(x), Math.abs(z)) < 2.12) {
    rock.k[i] = 2;
    rgb = patina;
  } else {
    if (y >= 5.03 && y <= 10.59 && (red === 119 || red === 181)) rock.k[i] = -3;
    rgb = ({ 64: shade, 119: [102, 84, 67], 181: lime, 186: [182, 165, 138], 219: [210, 199, 177] })[red];
    if (y > 4.46 && y < 4.99 && red === 119 && r > 6) rgb = [90, 71, 50];
    rgb = tint(rgb, up < -.4 ? .55 : up > .6 ? 1.04 : .92);
  }
  rock.c.splice(4 * i, 3, ...rgb);
}

// The old thin bars stop short of the gate. Replace them and the short
// strokes on the three tablets, leaving the lion, staffs and shaft intact.
let removed = 0;
for (let i = 0; i < metal.indices.length; i += 3) {
  const tri = metal.indices.subarray(i, i + 3);
  if (tri.every(j => {
    const [x, y, z] = metal.point(j);
    const depth = Math.max(Math.abs(x), Math.abs(z));
    return y > 5.38 && y < 7.04 && depth > 5.87 && depth < 5.98 && Math.min(Math.abs(x), Math.abs(z)) < 1.8;
  })) removed++;
  else metal.faces.push(...tri);
}
assert.equal(removed, (3 * 20 + 15) * 12);

// Faces of a shallow casting. All outer edges return into the supporting
// stone or bronze, including the sides of the narrow bars and leaf tips.
function wall(angle) {
  const cs = Math.cos(angle), sn = Math.sin(angle);
  const world = ([x, y, z]) => [x * cs + z * sn, y, z * cs - x * sn];
  function bevel(part, outer, inner, dark, light) {
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length;
      part.face([outer[i], outer[j], inner[j], inner[i]].map(world), dark, light);
    }
  }
  const rectangle = (x, y, z, w, h) => [
    [x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z],
    [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z],
  ];
  function block(part, x, y, z, w, h, depth, cut, color) {
    const front = rectangle(x, y, z + depth, w - 2 * cut, h - 2 * cut);
    bevel(part, rectangle(x, y, z, w, h), front, tint(color, .38), color);
    part.face(front.map(world), tint(color, .7), tint(color, 1.15));
  }
  function frame(y, z, w, h, color, width) {
    const ring = (inset, d) => rectangle(0, y, z + d, w - inset * 2, h - inset * 2);
    const crown = ring(.35 * width, .05);
    bevel(metal, ring(0, 0), crown, aged, color);
    bevel(metal, crown, ring(width, 0), color, patina);
  }
  // Faceted lozenges have two catching edges and no detached back plate.
  function leaf(x, y, z, dx, dy, width, color) {
    const s = width / Math.hypot(dx, dy);
    const a = [x, y, z], b = [x + dx, y + dy, z], mid = mix(a, b, .49);
    const l = [mid[0] - dy * s, mid[1] + dx * s, z], r = [mid[0] + dy * s, mid[1] - dx * s, z];
    mid[2] += .065;
    const rim = [a, r, b, l];
    for (let i = 0; i < 4; i++) metal.face([rim[i], rim[(i + 1) % 4], mid].map(world), tint(color, i < 2 ? .52 : .84), tint(color, 1.3));
  }
  function rosette(y, z, radius, tips) {
    const ring = (r, d) => Array.from({ length: tips * 2 }, (_, i) => {
      const a = i * pi / tips;
      return [radius * r * Math.cos(a), y + radius * r * Math.sin(a), z + d];
    });
    const rim = ring(.94, .09), field = ring(.85, .071);
    bevel(metal, ring(1, 0), rim, patina, brass);
    bevel(metal, rim, field, gilt, aged);
    metal.face(field.map(world), [6, 13, 11], patina);
    for (let i = 0; i < tips; i++) {
      const a = i * 2 * pi / tips, dx = radius * Math.cos(a), dy = radius * Math.sin(a);
      leaf(.09 * dx, y + .09 * dy, z + .064, .76 * dx, .76 * dy, radius * .12, i % 2 ? brass : gilt);
    }
    const heart = ring(.23, .127);
    bevel(metal, ring(.32, .064), heart, aged, gilt);
    metal.face(heart.map(world), brass, gilt);
  }
  return { block, frame, leaf, rosette };
}

for (let i = 0; i < 4; i++) {
  const { block, frame, leaf, rosette } = wall(i * pi / 2);
  // Dark drip line, projecting cornice, squared dentils and fluted piers.
  block(rock, 0, 7.50, 5.66, 4.5, .27, .38, .045, [110, 87, 64]);
  block(rock, 0, 7.66, 5.98, 4.46, .14, .19, .03, lime);
  for (let j = -6; j <= 6; j++) block(rock, j * .33, 7.48, 6.02, .194, .245, .125, .012, [171, 146, 108]);
  for (const sign of [-1, 1]) {
    const x = sign * 2.51;
    block(rock, x, 7.28, 5.97, .57, .154, .115, .032, lime);
    block(rock, x, 5.41, 5.97, .54, .13, .115, .028, lime);
    for (const offset of [-.119, 0, .119]) block(rock, x + offset, 6.33, 5.985, .081, 1.67, .038, .017, [120, 97, 71]);
  }

  const gate = i === 2;
  frame(6.23, 5.86, 4.19, 1.69, brass, .097);
  if (gate) {
    for (let j = -7; j <= 7; j++) block(metal, j * .25, 6.23, 5.86, .067, 1.52, .109, .014, aged);
    for (const sign of [-1, 1]) {
      block(metal, 0, 6.23 + sign * .55, 5.942, 3.57, .092, .045, .012, brass);
      for (let j = -6; j <= 6; j += 2) {
        leaf(j * .25, 6.23 + sign * .456, 5.961, 0, sign * .188, .062, gilt);
      }
    }
    block(metal, 0, 6.23, 5.858, 3.55, 1.09, .122, .04, [7, 16, 13]);
    rosette(6.23, 5.949, .7, 12);
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const x = .52 + j * .181, y = 5.86 + .014 * j * j;
        leaf(sign * x, y, 5.972, sign * .26, .06 + .03 * j, .072, brass);
        leaf(sign * (x + .05), y, 5.972, sign * .02, .26, .07, gilt);
      }
    }
  } else {
    // A wreath cast directly onto each side tablet.
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        const x = .31 + j * .195, y = 5.88 + .012 * j * j;
        leaf(sign * x, y, 5.868, sign * .32, .06 + .025 * j, .077, aged);
        leaf(sign * (x + .07), y, 5.868, sign * .028, .29, .068, brass);
      }
    }
    rosette(6.30, 5.866, .435, 8);
  }
  const corner = wall((i + .5) * pi / 2);
  corner.frame(4.725, 8.319, 2.98, .44, brass, .075);
  for (let j = -3; j <= 3; j++) corner.leaf(.38 * j, 4.58, 8.317, 0, .29, .13, aged);
}

// On Reforma's other approach, the lion stands on a rectangular pedestal.
const lion = wall(0);
lion.block(rock, 0, 3.76, 9.30, 3.27, .21, .105, .03, shade);
lion.block(metal, 0, 4.335, 9.30, 2.87, .92, .05, .037, patina);
lion.frame(4.335, 9.339, 2.78, .82, brass, .061);
lion.rosette(4.335, 9.34, .33, 8);
for (const sign of [-1, 1]) {
  for (let j = 0; j < 4; j++) {
    const x = .31 + j * .205, y = 4.14 + .025 * j * j;
    lion.leaf(sign * x, y, 9.34, sign * .25, .03 + .03 * j, .055, brass);
    lion.leaf(sign * x, y, 9.34, sign * .016, .22, .058, gilt);
  }
}

rock.finish();
metal.finish();
// Octahedral normals keep the extra detail small. Positions stay Float32.
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const encoded = await io.writeBinary(doc);
const result = await io.readBinary(encoded);
const primitives = result.getRoot().listMeshes()[0].listPrimitives();
const stats = primitives.map(p => ({
  name: p.getMaterial().getName(), vertices: p.getAttribute("POSITION").getCount(), tris: p.getIndices().getCount() / 3,
}));
const triangles = stats.reduce((sum, p) => sum + p.tris, 0);
assert.deepEqual(bounds(primitives), originalBounds);
assert.deepEqual(stats.map(s => s.name), parts.map(p => p.getMaterial().getName()));
assert(triangles <= 22000 && encoded.length <= 300000, "near model detail budget exceeded");
console.table(stats);
console.log("Bytes", encoded.length, "triangles", triangles);
writeFileSync(file, encoded);
updateLandmarkCount(file, triangles);
