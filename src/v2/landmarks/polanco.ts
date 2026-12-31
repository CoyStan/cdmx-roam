import type { BufferGeometry, MeshStandardMaterial, MeshStandardMaterialParameters, Texture } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress } from "../../core/env.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Point = [number, number, number];
const tau = Math.PI * 2;
const sides = [-1, 1];

// Static parts are baked into local metres. Keep one draw per finish, including
// small details such as window bars, clock hands and individual roof lights.
function workshop(T: Three, name: string) {
  const group = new T.Group();
  group.name = name;
  const batches = new Map<MeshStandardMaterial, BufferGeometry[]>();
  function finish(label: string, color: number, options: MeshStandardMaterialParameters = {}, wash = false) {
    const m = new T.MeshStandardMaterial({ name: label, color, roughness: 0.74, ...options });
    // Use the city's continuous dusk transition without adding scene-wide lights.
    return dress(m, wash ? "polanco-uplights" : "polanco", (s) => {
      s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", `
        #include <emissivemap_fragment>
        totalEmissiveRadiance *= uNight;
        ${wash ? `
          float heightRatio = vMapUv.y / 4.0;
          float d = abs(fract(vMapUv.x) - .5);
          float beam = d / (.042 + .44 * heightRatio);
          float wash = (.16 + 1.55 * exp(-beam * beam)) * exp(-3.4 * heightRatio);
          totalEmissiveRadiance += diffuseColor.rgb * uNight * (vec3(1.,.84,.67) * wash + vec3(.08,.115,.2));
        ` : ""}
      `);
    });
  }
  function add(m: MeshStandardMaterial, g: BufferGeometry) {
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m)!.push(g);
  }
  function box(m: MeshStandardMaterial, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    const g = new T.BoxGeometry(w, h, d);
    if (m.map) {
      // Metre-scaled courses stay aligned across openings and projecting slabs.
      const { position: p, normal: n, uv } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        const u = n.getX(i) ? p.getZ(i) + z : p.getX(i) + x;
        const v = n.getY(i) ? p.getZ(i) + z : p.getY(i) + y;
        uv.setXY(i, u / 8, v / 8);
      }
    }
    add(m, g.rotateY(yaw).translate(x, y, z));
  }
  function cylinder(m: MeshStandardMaterial, x: number, y: number, z: number, r: number, h: number, segments = 16) {
    add(m, new T.CylinderGeometry(r, r, h, segments).translate(x, y, z));
  }
  function face(m: MeshStandardMaterial, points: Point[]) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(points.flat(), 3));
    const gable = points.every(p => p[2] === points[0][2]);
    g.setAttribute("uv", new T.Float32BufferAttribute(points.flatMap(([x,y,z]) => gable ? [x / 8, y / 8] : [z / 8, y / 8]), 2));
    g.setIndex(points.length === 4 ? [0,1,2, 0,2,3] : [0,1,2]);
    g.computeVertexNormals();
    add(m, g);
  }
  function lettering(label: string, x: number, y: number, z: number, width: number, ink: string) {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.font = "bold 102px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;
    ctx.fillText(label, 512, 68, 1000);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const sign = finish(label, 0xffffff, { map, alphaTest: 0.4, emissiveMap: map, emissive: 0xffdfba, emissiveIntensity: 0.64 });
    add(sign, new T.PlaneGeometry(width, width / 8).translate(x, y, z));
  }
  function build(yaw: number) {
    for (const [material, parts] of batches) {
      const geo = parts.length === 1 ? parts[0] : mergeGeometries(parts);
      if (parts.length > 1) for (const part of parts) part.dispose();
      const mesh = new T.Mesh(geo, material);
      mesh.name = material.name;
      mesh.receiveShadow = mesh.castShadow = true;
      group.add(mesh);
    }
    group.rotation.y = yaw;
    return { group };
  }
  return { finish, add, box, cylinder, face, lettering, build };
}

// Use the same texels for CanvasTexture and for headless geometry checks.
function tile(T: Three, size: number, pixels: Uint8ClampedArray, color = true): Texture {
  const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const ctx = canvas?.getContext("2d");
  let map: Texture;
  if (canvas && ctx) {
    canvas.width = canvas.height = size;
    const image = ctx.createImageData(size, size);
    image.data.set(pixels);
    ctx.putImageData(image, 0, 0);
    map = new T.CanvasTexture(canvas);
  } else {
    map = new T.DataTexture(new Uint8Array(pixels.buffer), size, size);
  }
  map.flipY = false;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  if (color) map.colorSpace = T.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

function hash(i: number) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function aluminum(T: Three) {
  const size = 512, length = size * size * 4;
  const albedo = new Uint8ClampedArray(length), relief = new Uint8ClampedArray(length), rough = new Uint8ClampedArray(length);
  // Two offset lattices form a seamless sheet of 16 x 18 hexagons. Fold the
  // coordinates into the nearest cell, then bevel its six edges analytically.
  const pitch = Math.sqrt(3) / 2;
  const seeds = Array.from({ length: 16 * 18 }, (_, i) => hash(i));
  for (let y = 0, p = 0; y < size; y++) for (let x = 0; x < size; x++, p += 4) {
    const u = (x + 0.5) * 16 / size, v = (y + 0.5) * 18 / size;
    let row = Math.round(v / 2) * 2, col = Math.round(u);
    const odd = 2 * Math.floor(v / 2) + 1, shifted = Math.floor(u) + 0.5;
    if ((u - shifted) ** 2 + 0.75 * (v - odd) ** 2 < (u - col) ** 2 + 0.75 * (v - row) ** 2) {
      row = odd;
      col = shifted;
    }
    const dx = u - col, dy = (v - row) * pitch;
    const edge = 0.5 - Math.max(Math.abs(dx), Math.abs(dx) * 0.5 + Math.abs(dy) * pitch);
    const seed = seeds[(row % 18) * 16 + Math.floor(col) % 16];
    const bevel = Math.min(1, edge * 23);
    const silver = (192 + 53 * seed + 17 * dy + 12 * dx) * (0.3 + 0.7 * bevel);
    albedo[p] = silver * 0.96;
    albedo[p + 1] = silver * 0.986;
    albedo[p + 2] = silver;
    relief[p] = relief[p + 1] = relief[p + 2] = bevel * (195 + 40 * seed + 25 * dx);
    rough[p] = rough[p + 1] = rough[p + 2] = 48 + 54 * seed + (1 - bevel) * 105;
    albedo[p + 3] = relief[p + 3] = rough[p + 3] = 255;
  }
  return { map: tile(T, size, albedo), bumpMap: tile(T, size, relief, false), roughnessMap: tile(T, size, rough, false) };
}

function soumaya(T: Three) {
  const { finish, add, box, lettering, build } = workshop(T, "Museo Soumaya");
  const skin = finish("Hexagonal aluminum", 0xffffff, { ...aluminum(T), metalness: 0.81, roughness: 1, bumpScale: 0.155 }, true);
  const stone = finish("Plaza", 0xc9bfb1);
  const basalt = finish("Basalt podium", 0x504e4b);
  const glass = finish("Vestibule", 0x31434a, { metalness: 0.52, roughness: 0.15, emissive: 0xffcb88, emissiveIntensity: 0.7 });
  const trim = finish("Satin metal", 0xd3d8da, { metalness: 0.64, roughness: 0.36 });
  const lamp = finish("Recessed uplights", 0xffefd2, { emissive: 0xffdfad, emissiveIntensity: 3 });

  // Each horizontal section is a rounded rectangle. The two axes pinch at
  // different heights and the low, flared skirt rotates into the square crown.
  const n = 96, levels = 40;
  function ring(t: number) {
    const angle = 0.68 * t - 0.12, c = Math.cos(angle), s = Math.sin(angle);
    const rx = 19 + 15 * (1 - t) ** 4 + 11 * t ** 2.8;
    const rz = 15 + 9 * (1 - t) ** 3.4 + 9.5 * t ** 3.8;
    const power = 3.7 + 3.3 * t ** 3;
    return Array.from({ length: n }, (_, i) => {
      const a = tau * i / n, u = Math.cos(a), v = Math.sin(a);
      const k = (Math.abs(u) ** power + Math.abs(v) ** power) ** (-1 / power);
      const x = rx * u * k, z = rz * v * k;
      return new T.Vector3(x * c - z * s + 4 * Math.sin(t * Math.PI), 6.4 + 39 * t, x * s + z * c - 2 * t);
    });
  }
  const rings = Array.from({ length: levels + 1 }, (_, i) => ring(i / levels));
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  const run = [0], fixtures: Point[] = [];
  for (let j = 1; j <= levels; j++) {
    const distance = rings[j].reduce((sum, p, i) => sum + p.distanceTo(rings[j - 1][i]), 0);
    run.push(run[j - 1] + distance / n);
  }
  for (const [j, row] of rings.entries()) {
    const lengths = [0];
    row.forEach((p, i) => lengths.push(lengths[i] + p.distanceTo(row[(i + 1) % n])));
    if (j === 0) {
      // Half-way through each UV repeat is the axis of a light beam.
      for (let k = 0; k < 12; k++) {
        const distance = (k + 0.5) * lengths[n] / 12;
        const i = lengths.findIndex(v => v > distance) - 1;
        const p = row[i].clone().lerp(row[(i + 1) % n], (distance - lengths[i]) / (lengths[i + 1] - lengths[i]));
        fixtures.push([p.x * 1.025, 0.33, p.z * 1.025]);
      }
    }
    for (let i = 0; i <= n; i++) {
      positions.push(...row[i % n].toArray());
      uv.push(12 * lengths[i] / lengths[n], 4 * run[j] / run[levels]);
      if (j && i) {
        const k = j * (n + 1) + i;
        indices.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1);
      }
    }
  }
  const shell = new T.BufferGeometry();
  shell.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  shell.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  shell.setIndex(indices);
  shell.computeVertexNormals();
  // The seam needs two UVs but just one shading normal.
  const normals = shell.attributes.normal;
  for (let i = 0; i < normals.count; i += n + 1) {
    const normal = new T.Vector3().fromBufferAttribute(normals, i).add(new T.Vector3().fromBufferAttribute(normals, i + n)).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
    normals.setXYZ(i + n, normal.x, normal.y, normal.z);
  }
  add(skin, shell);
  const base = rings[0], top = rings[levels];
  function cap(row: typeof base, center: Point, m: MeshStandardMaterial, up: boolean) {
    const g = new T.BufferGeometry(), points = [center, ...row.map(p => p.toArray())];
    g.setAttribute("position", new T.Float32BufferAttribute(points.flat(), 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(points.flatMap(([x,,z]) => [x,z]), 2));
    g.setIndex(row.flatMap((_, i) => {
      const next = (i + 1) % n + 1;
      return up ? [0, next, i + 1] : [0, i + 1, next];
    }));
    g.computeVertexNormals();
    add(m, g);
  }
  cap(top, [0, 47.3, -2], trim, true);
  cap(base, [0, 6.4, 0], basalt, false);
  box(basalt, 0, 47.34, -2, 4, 0.32, 4, -0.56);
  box(trim, 0, 47.57, -2, 3.8, 0.16, 3.8, -0.56);
  // Recess the podium behind the metal lip. Bring the steps to the glass.
  box(stone, 0, 0.14, 1.5, 75, 0.28, 65);
  box(basalt, 0, 3.33, 0, 53, 6.1, 35, 0.12);
  box(glass, 0, 4.76, 18, 19, 3.28, 8);
  for (let i = -5; i <= 5; i++) box(trim, i * 1.86, 4.76, 22.06, 0.09, 3.27, 0.13);
  box(trim, 0, 5.93, 22.12, 19, 0.1, 0.16);
  for (let i = 0; i < 16; i++) box(stone, 0, 0.37 + i * 0.18, 25.6 - i * 0.29, 32 - i * 0.44, 0.18, 16.2 - i * 0.58);
  for (const [x,y,z] of fixtures) {
    const onSteps = z > 18 && Math.abs(x) < 12;
    box(lamp, x, onSteps ? 3.21 : y, onSteps ? Math.min(z, 24.45) : z, 0.7, 0.1, 0.7);
  }
  box(basalt, 0, 6.02, 22.26, 10, 0.75, 0.3);
  lettering("MUSEO SOUMAYA", 0, 6.02, 22.43, 6.4, "#fcf7e9");
  return build(0.72);
}

function travertine(T: Three) {
  const size = 512, pixels = new Uint8ClampedArray(size * size * 4);
  const blocks = Array.from({ length: 32 }, (_, i) => 234 + 10 * hash(i));
  const veins = Array.from({ length: size }, (_, x) => 1.3 * Math.sin(tau * x / size));
  let pore = 0;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const block = (x >> 7) + 4 * (y >> 6);
    const band = Math.sin(y * 0.21 + veins[x] + 7 * block);
    if (x % 4 === 0) pore = hash((x >> 2) + 128 * y) < 0.045 ? 25 : 0;
    const tone = blocks[block] + 4 * band - pore - (x % 128 && y % 64 ? 0 : 54);
    pixels[i] = tone;
    pixels[i + 1] = tone - 8;
    pixels[i + 2] = tone - 21;
    pixels[i + 3] = 255;
  }
  return tile(T, size, pixels);
}

function jumex(T: Three) {
  const { finish, add, box, cylinder, face, lettering, build } = workshop(T, "Museo Jumex");
  const stone = finish("Travertine", 0xffffff, { map: travertine(T), emissive: 0xffe0b6, emissiveIntensity: 0.105 });
  const concrete = finish("Concrete", 0xc8c1b7);
  const glass = finish("Lobby glass", 0x354749, { metalness: 0.45, roughness: 0.13, emissive: 0xffbe75, emissiveIntensity: 0.9 });
  const skylight = finish("Roof glazing", 0x86a2ab, { metalness: 0.51, roughness: 0.19, emissive: 0xffdfae, emissiveIntensity: 0.4 });
  const metal = finish("Bronze frames", 0x574f45, { metalness: 0.62, roughness: 0.33 });
  const light = finish("Soffit lighting", 0xfff5d8, { emissive: 0xffcf8d, emissiveIntensity: 2.4 });

  box(concrete, 0, 0.18, 2, 51, 0.36, 45);
  box(stone, 0, 0.52, 1, 46, 0.32, 36);
  box(stone, 0, 0.44, 19.3, 36, 0.16, 0.6);
  // Exposed pilotis support the deep loggia above the recessed lobby.
  box(glass, 0, 2.84, -1, 31, 4.32, 17);
  for (const s of sides) {
    for (let i = -7; i <= 7; i++) box(metal, i * 2.04, 2.84, -1 + s * 8.51, 0.08, 4.32, 0.14);
    for (let i = -4; i <= 4; i++) box(metal, s * 15.51, 2.84, i * 2 - 1, 0.14, 4.32, 0.08);
    for (let i = -2; i <= 2; i++) cylinder(concrete, i * 8.5, 2.84, s * 10.8, 0.62, 4.32, 24);
    cylinder(concrete, s * 17, 2.84, 0, 0.62, 4.32, 24);
    box(light, 0, 4.94, s * 10, 33, 0.1, 0.18);
  }
  box(metal, 0, 4.02, 7.6, 6.1, 0.12, 0.2);
  for (const x of [-1.84, -0.2, 0.2, 1.84]) box(metal, x, 1.92, 7.72, 0.06, 0.85, 0.08);
  box(stone, 0, 6.45, 0, 40, 2.9, 26);
  box(glass, 0, 10.5, -0.7, 31, 5.2, 15);
  for (const s of sides) {
    for (const end of sides) box(stone, end * 17, 10.5, s * 9, 6, 5.2, 8);
    box(stone, s * 16, 10.5, 0, 3, 5.2, 10);
    for (let i = -7; i <= 7; i++) box(metal, 1.94 * i, 10.5, -0.7 + s * 7.53, 0.095, 5.2, 0.15);
    for (let i = -35; i <= 35; i++) box(metal, i * 0.39, 8.42, s * 12.74, 0.038, 1.04, 0.038);
    box(metal, 0, 8.96, s * 12.74, 28, 0.075, 0.075);
    box(light, 0, 13.04, s * 8.65, 27, 0.1, 0.2);
  }
  box(stone, 0, 15.35, 0, 40, 4.5, 26);
  box(metal, 0, 17.68, 0, 39.88, 0.16, 25.88);
  box(stone, 0, 21.38, 0, 40.4, 7.24, 26.4);
  // Four solid gable ends with long, west-facing glazed roof slopes.
  for (let i = 0; i < 4; i++) {
    const x = (i - 2) * 10.1, ridge = x + 3.6, end = x + 10.1;
    for (const s of sides) {
      const z = s * 13.2;
      const triangle: Point[] = [[x,25,z], [end,25,z], [ridge,30,z]];
      face(stone, s > 0 ? triangle : triangle.reverse());
    }
    face(stone, [[ridge,30,13.2], [end,25,13.2], [end,25,-13.2], [ridge,30,-13.2]]);
    face(skylight, [[x,25,13.2], [ridge,30,13.2], [ridge,30,-13.2], [x,25,-13.2]]);
    for (let j = -6; j <= 6; j++) {
      add(concrete, new T.BoxGeometry(Math.hypot(3.6,5), 0.15, Math.abs(j) === 6 ? 0.52 : 0.1)
        .rotateZ(Math.atan2(5,3.6)).translate(x + 1.8, 27.53, j * 2.15));
    }
    box(concrete, ridge, 30, 0, 0.23, 0.15, 26.42);
  }
  lettering("MUSEO JUMEX", -13.5, 6.35, 13.03, 10, "#242121");
  return build(-0.37);
}

function lincoln(T: Three) {
  const { finish, add, box, cylinder, face, build } = workshop(T, "Parque Lincoln");
  const stucco = finish("Ivory stucco", 0xf1e7d0, { emissive: 0xffdfad, emissiveIntensity: 0.13 });
  const clay = finish("Clay tile", 0xa34f37);
  const bronze = finish("Blackened bronze", 0x282725, { metalness: 0.48, roughness: 0.38 });
  const opal = finish("Opal glass", 0xfff2da, { emissive: 0xffda93, emissiveIntensity: 1.2 });
  let dial = opal;
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#fffae9";
      ctx.fillRect(0, 0, 512, 512);
      ctx.translate(256, 256);
      ctx.fillStyle = "#322a23";
      ctx.font = "bold 39px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const hour of ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"]) {
        ctx.fillText(hour, 0, -220);
        ctx.rotate(tau / 12);
      }
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      dial = finish("Roman dial", 0xffffff, { map, emissiveMap: map, emissive: 0xffda93, emissiveIntensity: 1.2 });
    }
  }
  const pavement = finish("Cantera", 0xbead99);
  const wood = finish("Cedar", 0x72503d);
  const green = finish("Park foliage", 0x426034);
  const lime = finish("New growth", 0x738644);
  const ripples = new Uint8ClampedArray(128 * 128 * 4);
  for (let i = 0; i < 128 * 128; i++) {
    const u = tau * (i % 128) / 128, v = tau * Math.floor(i / 128) / 128;
    const level = 127 + 53 * Math.sin(7 * v + Math.sin(3 * u)) + 31 * Math.cos(4 * u + 9 * v);
    ripples.set([level, level, level, 255], i * 4);
  }
  const water = finish("Reflecting pools", 0x235955, {
    roughness: 0.105, metalness: 0.48, bumpMap: tile(T,128,ripples,false), bumpScale: 0.065, envMapIntensity: 1.25,
  });
  box(pavement, 0, 0.12, 0, 84, 0.24, 32);
  // Gallery and projecting balcony under the two tiled hip roofs.
  box(stucco, 0, 3.34, 0, 10, 6.2, 8);
  box(stucco, 0, 14.2, 0, 5.7, 14, 5.7);
  box(stucco, 0, 3.83, 0, 10.6, 0.32, 9.25);
  box(stucco, 0, 6.42, 0, 11.7, 0.3, 9.7);
  for (const s of sides) {
    box(bronze, 0, 1.95, s * 4.03, 2.3, 3.42, 0.12);
    box(stucco, 0, 1.88, s * 4.12, 0.09, 3.28, 0.11);
    for (const x of [-3.4, 3.4]) {
      for (const y of [2, 5.25]) {
        box(bronze, x, y, s * 4.03, 1.15, 1.8, 0.1);
        box(stucco, x, y, s * 4.1, 0.07, 1.8, 0.08);
      }
    }
    box(stucco, 0, 4.46, s * 4.52, 10.55, 0.94, 0.2);
    for (let x = -2; x <= 2; x++) {
      box(stucco, x * 1.15, 20.91, s * 3.21, 0.28, 0.42, 1.05);
      box(stucco, s * 3.21, 20.91, x * 1.15, 1.05, 0.42, 0.28);
    }
  }
  function hip(y: number, w: number, d: number, h: number, inner: number) {
    const low: Point[] = [[-w,y,d], [w,y,d], [w,y,-d], [-w,y,-d]];
    const high: Point[] = low.map(([x,,z]) => [Math.sign(x) * inner, y + h, Math.sign(z) * inner]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(clay, [low[i], low[j], high[j], high[i]]);
    }
    face(clay, high);
  }
  hip(6.56, 5.95, 4.95, 1.56, 2.73);
  box(stucco, 0, 21.21, 0, 7.9, 0.23, 7.9);
  hip(21.32, 4, 4, 1.22, 0.27);
  cylinder(bronze, 0, 22.88, 0, 0.09, 0.7);
  // Four working-size dials. The raised hands show 10:10 on every face.
  for (let i = 0; i < 4; i++) {
    const angle = i * tau / 4;
    const clock = (m: MeshStandardMaterial, g: BufferGeometry, depth: number) =>
      add(m, g.translate(0, 16.8, depth).rotateY(angle));
    clock(bronze, new T.CircleGeometry(1.89, 48), 2.87);
    clock(dial, new T.CircleGeometry(1.76, 48), 2.89);
    clock(bronze, new T.RingGeometry(1.29, 1.32, 48), 2.91);
    for (let j = 0; j < 12; j++) {
      const quarter = j % 3 === 0;
      clock(bronze, new T.BoxGeometry(quarter ? 0.09 : 0.05, quarter ? 0.19 : 0.11, 0.045)
        .translate(0, 1.18, 0).rotateZ(j * tau / 12), 2.93);
    }
    clock(bronze, new T.BoxGeometry(0.125, 1.16, 0.05).translate(0, 0.37, 0).rotateZ(11 * tau / 72), 2.96);
    clock(bronze, new T.BoxGeometry(0.088, 1.47, 0.05).translate(0, 0.51, 0).rotateZ(-tau / 6), 3.02);
    clock(bronze, new T.CircleGeometry(0.16, 12), 3.055);
  }
  // Two basins with stone coping, miniature sailboats, shaded seats and lamps.
  for (const s of sides) {
    const x = s * 23;
    box(water, x, 0.29, 0, 29, 0.1, 14);
    for (const k of sides) {
      box(pavement, x, 0.37, k * 7.22, 29.94, 0.28, 0.46);
      box(pavement, x + k * 14.72, 0.37, 0, 0.46, 0.28, 14);
      box(green, x, 0.46, k * 13.6, 34, 0.47, 4.8);
      for (const offset of [-9, 0, 9]) {
        const bx = x + offset;
        box(wood, bx, 0.7, k * 10.18, 2.75, 0.13, 0.63);
        box(wood, bx, 1.07, k * 10.45, 2.75, 0.47, 0.13);
        for (const leg of sides) box(bronze, bx + leg, 0.44, k * 10.18, 0.14, 0.42, 0.57);
        cylinder(bronze, bx + 2, 2.07, k * 10.18, 0.08, 3.7, 8);
        add(opal, new T.SphereGeometry(0.29, 8, 5).translate(bx + 2, 4.03, k * 10.18));
      }
      for (let j = 0; j < 5; j++) {
        const tx = x + 7.1 * (j - 2), tz = k * 13.7, h = 5 + 3 * hash(tx + tz);
        cylinder(wood, tx, h / 2, tz, 0.26, h, 8);
        for (let l = 0; l < 3; l++) {
          const a = tau * l / 3 + j;
          add(l === 1 ? lime : green, new T.IcosahedronGeometry(1)
            .rotateY(a).scale(2.85, 2.5 + hash(tx + l), 2.6)
            .translate(tx + 1.53 * Math.cos(a), h + l * 0.76, tz + 1.5 * Math.sin(a)));
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      const bx = x + i * 4.2 - 5, z = s * [1.8, -2.3, -0.6][i];
      box(wood, bx, 0.43, z, 1.16, 0.2, 0.39);
      box(bronze, bx, 1.06, z, 0.04, 1.27, 0.04);
      const sail: Point[] = [[bx,0.64,z], [bx + 0.5,0.64,z], [bx,1.66,z]];
      face(stucco, sail);
      face(stucco, sail.reverse());
    }
  }
  return build(0.18);
}

function antara(T: Three) {
  const { finish, add, box, cylinder, build } = workshop(T, "Torre Antara");
  const steel = finish("Aluminum fins", 0xc2c9cd, { metalness: 0.48, roughness: 0.36 });
  const stone = finish("Limestone", 0xd4cdbf);
  const frame = finish("Graphite spandrels", 0x253942, { metalness: 0.54, roughness: 0.3 });
  const light = finish("Recessed strips", 0xfff2d5, { emissive: 0xffdfa3, emissiveIntensity: 2 });
  const lobby = finish("Retail glazing", 0x2f474d, { roughness: 0.14, metalness: 0.55, emissive: 0xffc683, emissiveIntensity: 0.73 });
  const panes = [0x24465a, 0x365c70, 0x426b80, 0x527685].map((color, i) =>
    finish(["Blue glass", "Tinted glass", "Warm offices", "Cool offices"][i], color, {
      metalness: 0.59, roughness: 0.13 + 0.025 * i, emissive: i === 2 ? 0xffd08a : 0xc9e8ff,
      emissiveIntensity: [0, 0.04, 1.07, 0.66][i],
    }));
  box(stone, 0, 0.16, 0, 58, 0.32, 39);
  box(lobby, 0, 5.16, 0, 38, 9.68, 18);
  for (const y of [5.25, 9.85]) {
    box(stone, 0, y, 0, 48, 0.5, 26);
    box(light, 0, y - 0.31, 0, 47.6, 0.12, 25.6);
  }
  for (const s of sides) {
    for (let i = -3; i <= 3; i++) cylinder(stone, i * 7, 5.1, s * 11.6, 0.44, 9.7);
    for (let i = -9; i <= 9; i++) box(frame, i * 2, 5.1, s * 9, 0.1, 9.6, 0.18);
    for (let i = -4; i <= 4; i++) box(frame, s * 19, 5.1, i * 2, 0.18, 9.6, 0.1);
  }
  box(steel, 0, 4.77, 13.1, 16, 0.27, 7.5);
  for (const x of [-7.5, 7.5]) cylinder(frame, x, 2.5, 16, 0.16, 4.42);

  const floors = 13, rise = 3.95, height = rise * floors, roof = 10 + height;
  // A full-height dark backing hides the gaps between the panes at grazing angles.
  box(frame, 0, 10 + height / 2, 0, 43.93, height, 21.93);
  for (let floor = 0; floor <= floors; floor++) {
    const y = 10 + floor * rise;
    box(steel, 0, y + 0.22, 0, 45.6, 0.44, 23.6);
    if (floor < floors) box(frame, 0, y + 0.67, 0, 44.12, 0.46, 22.12);
  }
  for (let side = 0; side < 4; side++) {
    const a = side * tau / 4, count = side % 2 ? 11 : 22, z = side % 2 ? 22 : 11;
    const bay = (m: MeshStandardMaterial, g: BufferGeometry, x: number, y: number, offset: number) =>
      add(m, g.translate(x, y, z + offset).rotateY(a));
    for (let i = 0; i <= count; i++) {
      const x = 2 * i - count;
      bay(frame, new T.BoxGeometry(0.11, height, 0.16), x, 10 + height / 2, 0.05);
      if (i === count) break;
      for (let floor = 0; floor < floors; floor++) {
        const key = 1000 * side + 32 * floor, y = 10 + floor * rise;
        const suite = hash(key + Math.floor(i / 3)), blind = hash(4651 + key + i);
        const index = suite < 0.54 || blind < 0.12 ? (blind > 0.6 ? 1 : 0) : (suite > 0.81 ? 3 : 2);
        bay(panes[index], new T.PlaneGeometry(1.97, rise - 0.9), x + 1, y + (rise + 0.9) / 2, 0);
      }
    }
    // Projecting portal frames rise past the curtain wall to form the open crown.
    const spans = side % 2 ? 2 : 4;
    for (let i = 0; i < spans; i++) {
      const center = (i + 0.5) * count * 2 / spans - count;
      const top = roof + (i % 2 ? 3.45 : 4.4);
      for (const s of sides) {
        const x = center + 4.33 * s;
        bay(steel, new T.BoxGeometry(0.61, top - 10, 1.14), x, (top + 10) / 2, 0.63);
        if (i % 2 === 0) bay(light, new T.BoxGeometry(0.11, top - 12, 0.08), x, (top + 10) / 2, 1.22);
      }
      bay(steel, new T.BoxGeometry(9.27, 0.61, 3.44), center, top, -0.52);
    }
  }
  box(frame, 0, roof + 1.9, 0, 39, 3, 17);
  for (let i = 0; i < 7; i++) box(steel, 0, roof + 0.6 + i * 0.44, 0, 39.4, 0.09, 17.4);
  for (let x = -12; x <= 12; x += 6) {
    box(steel, x, roof + 3.88, 0, 4.9, 1, 6);
    cylinder(frame, x, roof + 4.46, 0, 1.97, 0.22, 20);
  }
  return build(0.19);
}

export const landmarks = [
  { id: "museo_soumaya", replaces: "museo_soumaya", name: "Museo Soumaya", district: "Polanco", lat: 19.4407, lon: -99.2047, radius: 51, build: soumaya },
  { id: "museo_jumex", replaces: "museo_jumex", name: "Museo Jumex", district: "Polanco", lat: 19.4408, lon: -99.2035, radius: 36, build: jumex },
  { id: "parque_lincoln_reloj", replaces: "parque_lincoln_reloj", name: "Parque Lincoln", district: "Polanco", lat: 19.4310, lon: -99.1982, radius: 46, build: lincoln },
  { id: "antara_polanco", replaces: "antara_polanco", name: "Torre Antara", district: "Polanco", lat: 19.4391, lon: -99.2033, radius: 36, build: antara },
] satisfies V2LandmarkSpec[];

export default landmarks;
