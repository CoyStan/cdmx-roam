// node scripts/detail-catedral.mjs
// Work from the unmodified near mesh even on subsequent runs. Coordinates are
// metres in its local frame, with +Z facing the Zócalo. Colors are linear bytes.
import { updateLandmarkCount } from "./update-landmark-count.mjs";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const file = "public/landmarks/catedral_metropolitana.glb";
const original = readFileSync(file.replace("public/", "art/base/"));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.readBinary(original);
const mesh = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const pos = mesh.getAttribute("POSITION"), normal = mesh.getAttribute("NORMAL");
const color = mesh.getAttribute("COLOR_0"), panel = mesh.getAttribute("_PANEL"), index = mesh.getIndices();
const xyz = [...pos.getArray()], normals = [...normal.getArray()], rgba = [...color.getArray()];
const codes = [...panel.getArray()], faces = [...index.getArray()];
const { sin, cos, PI, hypot } = Math;
const shade = (rgb, f) => rgb.map(c => Math.round(c * f));
const stone = [77, 63, 50], edge = [125, 106, 84], joint = [23, 18, 15], recess = [12, 10, 9];
const wood = [25, 10, 6], oak = [45, 18, 9], iron = [9, 7, 6], bronze = [110, 56, 16];
const PLAIN = 0, COURSED = -3, ORNAMENT = -5; // Grainy, non-solid appliqué. Never a step or camera wall.

// The old polished finish gives the stone a moving mirror highlight. Let the
// existing masonry shader supply grain, beds and roughness instead. Keep the
// bells, clock, glazing, tile, and ironwork in the original material palette.
for (let i = 0; i < codes.length; i++) {
  const [x, y, z] = xyz.slice(3 * i, 3 * i + 3);
  const [, ny, nz] = normals.slice(3 * i, 3 * i + 3);
  const pigment = rgba[4 * i], tower = Math.abs(Math.abs(x + 14) - 22.4) < 7.5 && z > 45;
  let rgb;
  if (pigment === 63 || pigment === 115 || pigment === 163) {
    const wall = codes[i] === 0;
    const shaft = !wall && pigment === 115 && z > 61 && z < 62.2 && y < 27;
    codes[i] = wall || (tower && y < 19 && pigment === 63) ? COURSED : PLAIN;
    rgb = pigment === 163 ? edge : pigment === 63 ? [39, 31, 25] : wall ? [56, 46, 38] : stone;
    const rain = Math.round(1.2 * sin(1.8 * x + z) + 1.5 * cos(.54 * z - x * .61)) / 24;
    const wear = y < 1.6 ? .64 : y < 3 ? .84 : 1;
    const shelter = ny < -.5 ? .56 : ny > .5 ? 1.07 : shaft ? .79 + .22 * nz : 1;
    rgb = shade(rgb, (1 + rain) * wear * shelter);
  } else if (z > 55 && z < 61 && y < 11 && (pigment === 23 || pigment === 34)) {
    codes[i] = PLAIN;
    rgb = shade(pigment === 23 ? iron : wood, y < 1 ? .6 : .88 + .12 * sin(x * 4));
  }
  if (rgb) rgba.splice(4 * i, 3, ...rgb);
}

// One indexed primitive throughout. Join successive CCW contours, with the
// outer edge sunk into its backing. Rounded bevel normals share the rim vertices.
function vertex(x, y, z, nx, ny, nz, rgb, code) {
  const n = hypot(nx, ny, nz);
  xyz.push(x, y, z);
  normals.push(nx / n, ny / n, nz / n);
  rgba.push(...rgb, 255);
  codes.push(code);
  return codes.length - 1;
}
function bridge(a, b, count) {
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    faces.push(a + i, a + j, b + i, b + i, a + j, b + j);
  }
}
const square = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
const circle = n => Array.from({ length: n }, (_, i) => [cos(i * 2 * PI / n), sin(i * 2 * PI / n)]);
const scale = (shape, w, h) => shape.map(([u, v]) => [u * w, v * h]);

// Each profile entry is [footprint, height above backing, pigment, slope].
// A zero footprint closes a motif at its high point. Otherwise leave the
// middle open for the original recessed field (windows, door panels).
function relief(x, y, z, profile, code = PLAIN) {
  const count = profile[0][0].length;
  let last;
  for (const [shape, dz, rgb, slope = 0] of profile) {
    const start = codes.length;
    if (!shape) {
      vertex(x, y, z + dz, 0, 0, 1, rgb, code);
      for (let i = 0; i < count; i++) faces.push(last + i, last + (i + 1) % count, start);
      return;
    }
    for (const [u, v] of shape) {
      const s = slope / hypot(u, v);
      vertex(x + u, y + v, z + dz, s * u, s * v, 1, rgb, code);
    }
    if (last !== undefined) bridge(last, start, count);
    last = start;
  }
}
function frame(x, y, z, w, h, lip, depth, trim, code) {
  const inset = d => scale(square, w / 2 - d, h / 2 - d);
  relief(x, y, z, [
    [inset(0), -.02, recess, 2], [inset(lip * .34), depth, trim, .25],
    [inset(lip * .64), depth, shade(trim, .78), -.2], [inset(lip), -.02, recess, -2],
  ], code);
}
function block(x, y, z, w, h, depth, rgb, code) {
  const bevel = Math.min(w, h) * .14;
  relief(x, y, z, [
    [scale(square, w / 2, h / 2), -.025, joint, 1],
    [scale(square, w / 2 - bevel, h / 2 - bevel), depth, rgb],
    [null, depth + .018, shade(rgb, 1.06)],
  ], code);
}
function flower(x, y, z, r, petals, rgb, code, rise = 0) {
  const rays = circle(2 * petals);
  const lobes = (a, b) => rays.map(([u, v], i) => {
    const length = r * (i % 2 ? b : a);
    return [u * length, v * length];
  });
  relief(x, y, z, [
    [lobes(1, .59), -.025, recess, 1.2], [lobes(.82, .45), rise + r * .13, rgb, .6],
    [lobes(.27, .23), rise + r * .19, shade(rgb, .42), -.4], [null, rise + r * .35, shade(rgb, 1.25)],
  ], code);
}

// Individual voussoirs and the radial panels in the oak tympanum. Splay
// each piece towards the extrados. The narrow gaps expose the old arch.
function wedge(x, y, z, a, b, inner, outer, depth, rgb, code) {
  const part = inset => {
    const r = inner + inset, R = outer - inset;
    const u = a + inset / outer, v = b - inset / outer;
    return [[r * cos(u), r * sin(u)], [R * cos(u), R * sin(u)],
      [R * cos(v), R * sin(v)], [r * cos(v), r * sin(v)]];
  };
  const start = codes.length;
  for (const [u, v] of part(0)) vertex(x + u, y + v, z - (code === PLAIN ? .54 : .035), 0, 0, 1, recess, code);
  for (const [u, v] of part(.042)) vertex(x + u, y + v, z + depth, 0, 0, 1, rgb, code);
  bridge(start, start + 4, 4);
  faces.push(start + 4, start + 5, start + 6, start + 4, start + 6, start + 7);
}

function portal(x, spring, z, r, large) {
  const rim = z + .48;
  const n = large ? 15 : 11;
  for (let i = 0; i < n; i++) {
    const key = i === (n - 1) / 2;
    const tint = key ? edge : shade(stone, 1.08 + .16 * cos(i * 2.67));
    wedge(x, spring, rim, i * PI / n + .004, (i + 1) * PI / n - .004,
      r - (key ? .26 : .17), r + (key ? .74 : .49), key ? .34 : .145, tint, PLAIN);
  }
  for (let i = 0; i < 9; i++) {
    wedge(x, spring, z, i * PI / 9 + .012, (i + 1) * PI / 9 - .012,
      r * .17, r * .91, .085, shade(oak, .72 + .14 * cos(i * 2.2)), ORNAMENT);
  }
  block(x, spring - .075, z, r * 2, .19, .075, oak, ORNAMENT);
  flower(x, spring, z, r * .31, 8, bronze, ORNAMENT, .115);

  // Fit the fielded leaves within the original door, leaving the existing
  // centre stile and shadow line clear. A pair of pulls sets pedestrian scale.
  const pitch = (spring - .5) / 3;
  for (const side of [-1, 1]) {
    const cx = x + side * r * .49;
    for (let i = 0; i < 3; i++) {
      const cy = .265 + pitch * (i + .5);
      frame(cx, cy, z + .037, r * .76, pitch - .23, .145, .087, oak, ORNAMENT);
      const diamond = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      relief(cx, cy, z + .037, [
        [scale(diamond, .27 * r, pitch * .31), -.015, iron],
        [scale(diamond, .235 * r, pitch * .27), .070, oak, .38],
        [null, .135, wood],
      ], ORNAMENT);
    }
    const boss = circle(8);
    relief(x + side * .164, 1.48, z, [
      [scale(boss, .114, .16), -.025, iron, 1], [scale(boss, .095, .12), .145, bronze, 1.4],
      [null, .205, [160, 94, 32]],
    ], ORNAMENT);
    // Each return runs back through the jamb.
    const jamb = x + side * (r + .18);
    const h = (spring - .64) / 5;
    for (let i = 0; i < 5; i++) {
      block(jamb, .42 + (i + .5) * h, rim, .35, h - .025, .083, shade(stone, 1 + .1 * sin(i * 2 + x)), ORNAMENT);
    }
  }
}

// Fill the gaps beneath the existing plinths down to pavement. These inset
// skirts have no top face and stay within the old footprint.
function skirt(x, z, w, d, h) {
  const start = codes.length;
  for (const y of [0, h]) {
    for (const [u, v] of square) {
      vertex(x + u * w / 2, y, z - v * d / 2, u, 0, -v, y ? joint : recess, ORNAMENT);
    }
  }
  bridge(start, start + 4, 4);
}
for (const sign of [-1, 1]) {
  for (const dx of [4.845, 7.98, 14.16]) skirt(-14 + sign * dx, 61.52, 2.77, 1.4, .29);
  for (const dx of [5.82, 8.18]) skirt(20.4 + sign * dx, 55.77, 1.48, 1.48, .16);
}
portal(-14, 7.835, 60.92, 2.505, true);
for (const x of [-25.07, -2.93]) portal(x, 6.45, 60.92, 1.89, false);
portal(20.4, 5.975, 55.25, 2.125, false);

// Carve the roundels on the existing blank tablets. A dark ring under the
// flower and a light raised fillet keep the petals legible across the plaza.
function roundel(x, y, z, r, petals) {
  const shape = circle(2 * petals), ring = size => scale(shape, r * size, r * size);
  relief(x, y, z, [
    [ring(1), -.19, joint, 1], [ring(.9), .155, edge, .4],
    [ring(.81), .16, stone, -.4], [ring(.75), -.19, recess, -1],
  ]);
  flower(x, y, z, r * .74, petals, edge);
}
roundel(-14, 19.173, 61.45, 2.38, 10);
for (const x of [-25.07, -2.93]) roundel(x, 14.246, 61.45, 1.64, 8);
roundel(20.4, 12.3, 55.68, 1.94, 8);
roundel(20.4, 19.09, 55.68, 1.42, 6);

// A flared neck and shadow bead under the square abacus on each of the
// paired shafts. Both ends are inside solid stone.
function capital(x, top) {
  let last;
  for (const [h, radius, rgb, ny] of [
    [-.82, .34, joint, -1], [-.66, .68, edge, -.35], [-.52, .63, joint, .35], [.04, .74, stone, -.28],
  ]) {
    const start = codes.length;
    for (let i = 0; i < 8; i++) {
      const u = sin(i * PI / 4), v = cos(i * PI / 4);
      vertex(x + u * radius, top + h, 61.52 + v * radius, u, ny, v, rgb, PLAIN);
    }
    if (last !== undefined) bridge(last, start, 8);
    last = start;
  }
}
for (const sign of [-1, 1]) {
  for (const dx of [4.15, 5.54]) for (const y of [12.88, 26.28]) capital(-14 + sign * dx, y);
  for (const dx of [7.285, 8.675, 13.465, 14.855]) capital(-14 + sign * dx, 9.6);
}

// Window reveals, projecting cornices, carved tablets, and the paired
// impost blocks at the spring of each belfry arch.
for (const x of [-36.4, 8.4]) {
  for (const y of [4.05, 7.81, 11.57, 15.33]) {
    const code = y < 6 ? ORNAMENT : PLAIN;
    frame(x, y, 60.15, 1.78, 2.36, .41, .23, stone, code);
    block(x, y - 1.23, 60.15, 2.15, .23, .38, edge, code);
    block(x, y + 1.21, 60.15, 2.04, .28, .31, edge, code);
    block(x, y + 1.11, 60.15, .46, .73, .4, stone, code);
  }
  frame(x, 20.93, 60.58, 6.14, 3.12, .29, .18, edge, PLAIN);
  flower(x, 20.93, 60.58, 1.22, 8, edge, PLAIN);
  for (const side of [-1, 1]) {
    block(x + side * 1.85, 20.93, 60.58, 1.07, .32, .12, stone, PLAIN);
    for (const [y, z, dx] of [[32.04, 59.54, 2.02], [48.6, 58.775, 1.91]]) {
      block(x + side * dx, y, z, 1.27, .35, .4, edge, PLAIN);
    }
  }
  for (const [y, z, r] of [[32.04, 59.54, 1.32], [48.6, 58.775, 1.43]]) {
    for (let i = 0; i < 9; i++) {
      wedge(x, y, z, i * PI / 9, (i + 1) * PI / 9,
        r, r + (i === 4 ? .83 : .45), i === 4 ? .49 : .32, i % 2 ? stone : edge, PLAIN);
    }
  }
}

// Filter normals only. The original float positions and 16-bit indices stay
// exact, including the entire ground-level collision mesh.
assert(codes.length < 65536, "The near mesh uses 16-bit indices.");
// World.addLandmarkSurfaces considers faces up to 6 m above ground,
// including the 13 cm pavement lift. Keep every new solid above that cut.
for (let i = pos.getCount(); i < codes.length; i++) {
  assert(codes[i] === ORNAMENT || xyz[i * 3 + 1] + .13 > 6, "Detail entered the collision layer.");
}
for (let i = pos.getCount() * 3; i < xyz.length; i++) xyz[i] = Math.round(xyz[i] * 1024) / 1024;
console.log("Before", pos.getCount(), "vertices,", index.getCount() / 3, "triangles,", original.length, "bytes");
pos.setArray(Float32Array.from(xyz));
normal.setArray(Float32Array.from(normals));
panel.setArray(Float32Array.from(codes));
color.setArray(Uint8Array.from(rgba));
index.setArray(Uint16Array.from(faces));
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const output = await io.writeBinary(doc);
console.log("After ", pos.getCount(), "vertices,", index.getCount() / 3, "triangles,", output.length, "bytes");
writeFileSync(file, output);
updateLandmarkCount(file, index.getCount() / 3);
