// Reuse the baked catalog keys so the V2 registry can substitute these models by id.
// Local metres, +Z south. The caller owns the map translation and pavement lift.
import { Color, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress } from "../../core/env.ts";
import { CAT, Kit } from "../../world/furniture-models.ts";

type Three = typeof import("three");
const PI = Math.PI, sides = [-1, 1];
const iron = 0x302e32, glass = 0x294050, gold = 0xd8a448, cream = 0xffedc5, basalt = 0x584e4b;
const LAVA = 13, MARBLE = 14;

// Flat inlays and tracery share the same gamma-2 tone and indexed layout as Kit.
class Masonry extends Kit {
  private tint = new Color();
  panel(x: number, y: number, w: number, h: number, z: number, hex: number, cat = 0) {
    this.strip(x - w / 2, y - h / 2, y + h / 2, x + w / 2, y - h / 2, y + h / 2, z, hex, cat);
  }
  strip(x0: number, bottom0: number, top0: number, x1: number, bottom1: number, top1: number, z: number, hex: number, cat = 0) {
    const i = this.pos.length / 3, c = this.tint.setHex(hex);
    const tone = [c.r, c.g, c.b].map(v => Math.round(Math.sqrt(v) * 255));
    this.pos.push(x0, bottom0, z, x1, bottom1, z, x1, top1, z, x0, top0, z);
    for (let j = 0; j < 4; j++) { this.nor.push(0, 0, 127); this.tone.push(...tone, cat); }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
}

// One material per monument. Ground lighting follows the same dusk uniform as
// the baked heroes, without adding per-lamp shadow passes to the city.
function monument(T: Three, name: string, heading: number) {
  const group = new T.Group();
  group.name = name;
  group.rotation.y = -heading * PI / 180;
  const material = dress(new T.MeshStandardMaterial({ roughness: 0.8 }), "centro-extra", s => {
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone; varying vec4 vStone; varying vec3 vLocal;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vStone = vec4(tone.rgb * tone.rgb, tone.a * 255.); vLocal = position;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec4 vStone; varying vec3 vLocal;
      float fleck(vec3 p) { p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace("#include <color_fragment>", `
        float kind = floor(vStone.a + .5), h = max(0., vLocal.y);
        vec3 stone = vStone.rgb, glow = vec3(1., .72, .44) * (.14 + .46 * exp(-.11 * h));
        float polish = .82, metal = 0.;
        if (kind == ${LAVA}.) {
          vec3 block = vLocal * vec3(1.4, 2.8, 1.4);
          block.xz += .5 * mod(floor(block.y), 2.);
          float seam = smoothstep(.39, .49, abs(fract(block.y) - .5));
          float detail = 1. - smoothstep(.2, 1.3, length(fwidth(block)));
          stone *= 1. + detail * (.55 * (fleck(floor(block)) - .5) - seam * .32);
          float beam = pow(max(0., cos((abs(vLocal.x) - 9.) * .65)), 4.);
          glow = vec3(1., .40, .105) * (.45 + 5.5 * beam * exp(-h * .19));
        } else if (kind == ${MARBLE}.) {
          polish = .43;
          glow = vec3(1., .87, .69) * (.33 + .48 * exp(-h * .21));
        } else if (kind == ${CAT.GOLD}. || kind == ${CAT.METAL}.) {
          polish = .34; metal = .62;
        } else if (kind == ${CAT.GLOBE}.) {
          glow = vec3(4., 2.4, .84);
        } else if (kind == ${CAT.GLASS}.) {
          polish = .15; metal = .28; glow = vec3(1.2, .46, .09);
        }
        diffuseColor.rgb = stone;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = polish;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += stone * glow * uNight;");
  });
  const parts: BufferGeometry[] = [];
  function add(k: Kit, x = 0, z = 0, yaw = 0) {
    const geometry = k.geometry();
    if (yaw) geometry.rotateY(yaw);
    if (x || z) geometry.translate(x, 0, z);
    parts.push(geometry);
  }
  function finish(dx = 0) {
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
    if (parts.length > 1) for (const part of parts) part.dispose();
    if (dx) geometry.translate(dx, 0, 0);
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { group };
  }
  return { group, add, finish };
}

function temploMayor(T: Three) {
  // The twin flights face west. The surviving sanctuaries are low, broken
  // enclosures, with fragments of red and blue stucco on the inner courses.
  const { add, finish } = monument(T, "Templo Mayor", 97.5);
  const k = new Kit(), rock = [0x645753, 0x75625a, 0x534b48, 0x887568, 0x6a615c];
  k.box(0, .15, 0, 64, .3, 54, 0x907b64, LAVA);
  k.box(0, .44, -1, 55, .28, 42, basalt, LAVA);
  for (let i = 0; i < 4; i++) {
    const w = 47 - i * 5, d = 27 - i * 5, y = .58 + i * 1.5;
    k.box(0, y + .68, -6, w, 1.36, d, rock[i], LAVA);
    k.box(0, y + 1.42, -6, w + .38, .16, d + .38, 0x9a8070, LAVA);
    // Uneven exposed facing stones around the cut edges.
    for (const side of sides) {
      for (let j = 0; j < w; j++) {
        const x = j - (w - 1) / 2;
        if (side === 1 && Math.abs(Math.abs(x) - 9) < 5) continue;
        k.box(x, y + 1.09, -6 + side * d / 2, .96, .43 + .07 * (j % 4), .33, rock[(j * 3 + i) % 5], LAVA);
      }
      for (let j = 0; j < d; j++)
        k.box(side * w / 2, y + .32, j - 5.5 - d / 2, .3, .58, .96, rock[(j + i) % 5], LAVA);
    }
  }
  for (const side of sides) {
    const x = side * 9, paint = side < 0 ? 0x487d83 : 0xa8462e;
    for (let j = 0; j < 24; j++)
      k.box(x, .58 + (j + 1) * .125, 16.55 - j * .72, 7.5, (j + 1) * .25, .72, j % 4 ? 0x988274 : 0x827065, LAVA);
    for (const edge of sides) {
      const a = x + edge * 4.12;
      k.box(a, 3.68, 8.27, .82, .64, 18.34, 0xaf9583, LAVA, 0, Math.atan2(6, 17.28));
      // Serpent heads at the foot of the balustrades.
      k.box(a, 1.12, 17.08, 1.38, 1.08, 1.86, rock[1], LAVA);
      k.box(a, 1.28, 18.1, 1.21, .45, 1.08, 0xa48b77, LAVA);
      k.box(a, .76, 18.1, 1.18, .23, 1.02, rock[3], LAVA);
      for (const sign of sides) k.box(a + sign * .4, 1.05, 18.42, .2, .45, .2, cream);
      k.box(x + edge * 5.5, 7.04, -6.3, .85, .92, 8.7, basalt, LAVA);
      k.box(x + edge * 4, 7.15, -2.3, 3.65, 1.14, 1, paint, LAVA);
    }
    for (let j = 0; j < 12; j++) {
      const h = .8 + ((j * 7 + side + 1) % 5) * .36;
      k.box(x + j - 5.5, 6.58 + h / 2, -10.5, .98, h, 1.16, rock[j % 5], LAVA);
    }
    k.box(x, 6.83, -6, 4.3, .5, 2.6, paint, LAVA);
    // Lower walls outline the older temple phases on either side of the cut.
    for (let j = 0; j < 7; j++) {
      const a = side * (19 + j % 3 * 2.4), z = 10 + j * 1.65;
      k.box(a, .93, z, 4 + j % 3, .7, 1.05, rock[j % 5], LAVA);
    }
    for (let j = 0; j < 16; j++) {
      const h = .58 + (j * 3 % 7) * .18;
      k.box(side * 26, .58 + h / 2, j * 1.95 - 19, 1.5, h, 1.9, rock[j % 5], LAVA);
    }
  }
  k.lathe(0, 14, [[3.2, .58], [3.2, .97], [2.9, 1.12], [0, 1.12]], 18, 0xaa7053, LAVA);
  // Recessed amber uplights in the forecourt and behind the sanctuaries.
  for (const x of [-19, -9, 9, 19]) for (const z of [-20.3, 19.5]) {
    k.lathe(x, z, [[.44, .58], [.42, .75], [.29, .75]], 8, iron, CAT.METAL);
    k.lathe(x, z, [[.29, .75], [0, .78]], 8, 0xffb55e, CAT.GLOBE);
  }
  // Raised visitor route on steel piers around three sides of the excavation.
  function bridge(x: number, z: number, length: number, turn: number) {
    const path = new Kit();
    path.box(0, 1.54, 0, length, .22, 2.5, 0x92715a);
    for (const side of sides) {
      const entry = turn === 0 && side === 1;
      for (const dir of entry ? sides : [0]) {
        const span = entry ? length / 2 - 2 : length;
        path.box(dir * 16, 2.7, side * 1.15, span, .08, .08, iron, CAT.METAL);
        path.box(dir * 16, 2.15, side * 1.15, span, .045, .045, iron, CAT.METAL);
      }
      for (let j = 0; j <= length / 2; j++) {
        const a = j * 2 - length / 2;
        if (!entry || a !== 0) path.box(a, 1.5, side * 1.15, .1, 2.4, .1, iron);
      }
    }
    add(path, x, z, turn);
  }
  for (let j = 0; j < 7; j++)
    k.box(0, .3 + .095 * (7 - j), 24.44 + j * .38, 4, .19 * (7 - j), .38, 0x92715a);
  bridge(0, 23, 60, 0);
  for (const s of sides) bridge(28.75 * s, -1.25, 46, PI / 2);
  add(k);
  return finish();
}

// Two intersecting circular arcs form the pointed head. The nested bands
// leave the dark reveal visible beyond the glazing.
function lancet(k: Masonry, x: number, base: number, spring: number, r: number, z: number, frame: number, pane = glass) {
  const rise = (u: number) => spring + r * Math.sqrt(Math.max(0, 2.25 - (.5 + Math.abs(u)) ** 2));
  for (let i = 0; i < 8; i++) {
    const u = i / 4 - 1, a = x + r * u, b = a + r / 4, y = rise(u), t = rise(u + .25);
    k.strip(a, base, y, b, base, t, z, pane, CAT.GLASS);
    k.strip(a, y, y + .31, b, t, t + .31, z + .1, i === 3 || i === 4 ? cream : frame);
  }
  for (const s of sides) k.panel(x + s * (r + .11), (base + spring + .31) / 2, .22, spring - base + .31, z + .1, frame);
  k.panel(x, spring, 2 * r, .11, z + .05, gold, CAT.GOLD);
  k.panel(x, (base + spring) / 2, .09, spring - base, z + .05, iron);
}

function palacioPostal(T: Three) {
  const { add, finish } = monument(T, "Palacio Postal", 9);
  const k = new Kit(), limestone = 0xefd3a0, trim = 0xc69d6b, copper = 0x41766a;
  k.box(0, 10.75, 0, 40, 21.5, 54, limestone);
  for (const [y, h, over, color] of [
    [.56, 1.12, .5, trim], [6.62, .36, .75, cream], [7, .32, .42, trim],
    [13.6, .48, .86, cream], [14.17, .65, .5, trim], [20.8, .45, .75, trim],
    [21.32, .6, 1, cream], [21.82, .43, 1.12, copper],
  ]) k.box(0, y, 0, 40 + over * 2, h, 54 + over * 2, color);
  // Ridged glazed roof over the central sorting hall.
  k.box(0, 22.15, 0, 19, .5, 32, trim);
  for (const s of sides) {
    const end = new Masonry();
    end.strip(-9, 22.32, 22.44, 0, 22.32, 25, 0, 0x638b90, CAT.GLASS);
    end.strip(0, 22.32, 25, 9, 22.32, 22.44, 0, 0x638b90, CAT.GLASS);
    add(end, 0, s * 15.48, s < 0 ? PI : 0);
    k.box(s * 4.5, 23.675, 0, 31, .24, 9.4, 0x638b90, CAT.GLASS, PI / 2, s * Math.atan2(2.65, 9));
    for (let i = -7; i <= 7; i++)
      k.pipe([[0, 25, i * 2], [s * 9, 22.35, i * 2]], .1, .1, 4, copper, CAT.METAL);
  }
  for (let i = 0; i < 4; i++) {
    const wall = new Masonry(), bays = i % 2 ? 9 : 7, width = i % 2 ? 54 : 40;
    const step = width / bays, yaw = i * PI / 2, offset = i % 2 ? 20 : 27;
    for (let j = 0; j < bays; j++) {
      if ((i === 0 && j === 0) || (i === 3 && j === bays - 1)) continue;
      const x = step * (j - (bays - 1) / 2);
      lancet(wall, x, 1.22, 4.05, 1.34, .065, trim);
      lancet(wall, x, 7.32, 10.4, 1.82, .065, cream);
      // Paired upper loggia openings and their slender dividing shaft.
      for (const s of sides) lancet(wall, x + s * 1.08, 14.7, 17.93, .84, .065, cream);
      wall.lathe(x, .34, [[.24, 14.5], [.15, 14.9], [.15, 17.75], [.31, 18.1]], 6, cream);
      wall.box(x, 14.6, .43, 4.56, .21, .88, cream);
      for (const s of sides) {
        wall.box(x + s * 2.15, 16.31, .24, .28, 3.25, .57, cream);
        wall.box(x + s * 2.15, 17.97, .27, .5, .25, .67, trim);
      }
      wall.disc(x, 19.45, .15, .38, 8, copper, CAT.METAL, 1);
      wall.box(x, 22.53, .16, 1.16, 1.04, .96, limestone);
      wall.lathe(x, .16, [[.68, 23.05], [.56, 23.39], [0, 24.23]], 4, copper, CAT.METAL, PI / 4);
      const p = x - step / 2 + .23;
      wall.box(p, 10.98, .13, .45, 19.59, .57, cream);
      for (const y of [6.18, 13.08, 20.28]) wall.box(p, y, .34, .86, .4, .86, trim);
    }
    wall.box(0, 22.57, 0, width, .18, .32, copper, CAT.METAL);
    add(wall, Math.sin(yaw) * offset, Math.cos(yaw) * offset, yaw);
  }
  // Faceted corner pavilion with a southwest entrance, gilded sconces and clock.
  const x = -17, z = 24, yaw = -PI / 4;
  k.lathe(x, z, [[6.55, 0], [6.55, 1], [6.3, 1.34], [6.3, 22], [6.6, 22.6], [6.6, 24.1], [0, 24.1]], 8, limestone, CAT.PLAIN, PI / 8);
  for (const y of [6.8, 13.72, 20.95, 24.16])
    k.lathe(x, z, [[6.3, y - .38], [6.87, y], [6.87, y + .22], [6.3, y + .32]], 8, cream, CAT.PLAIN, PI / 8);
  k.lathe(x, z, [[6.78, 24.32], [5.62, 25.45], [4.5, 25.6], [4, 26.22], [0, 26.22]], 8, copper, CAT.METAL, PI / 8);
  k.lathe(x, z, [[.39, 26.22], [.17, 27.3], [0, 28.55]], 8, gold, CAT.GOLD);
  for (let j = -1; j <= 1; j++) {
    const face = new Masonry(), a = yaw + j * PI / 4;
    lancet(face, 0, j === 0 ? .05 : 1.4, 3.72, 1.76, .08, cream, j ? glass : 0x573324);
    lancet(face, 0, 7.43, 10.37, 1.86, .08, cream);
    lancet(face, 0, 14.38, 17.45, 1.8, .08, cream);
    if (!j) {
      face.disc(0, 22.71, .74, 1.45, 24, gold, CAT.GOLD);
      face.disc(0, 22.71, .76, 1.22, 24, cream, CAT.PLAIN);
      for (let tick = 0; tick < 12; tick++)
        face.disc(Math.sin(tick * PI / 6) * 1.02, 22.71 + Math.cos(tick * PI / 6) * 1.02, .78, .08, 5, iron, CAT.PLAIN);
      face.pipe([[-.47, 23.14, .8], [0, 22.71, .8], [.7, 23.23, .8]], .07, .07, 5, iron);
      for (const s of sides) {
        face.box(s * 2.16, 3.22, .63, .18, .18, 1.3, gold, CAT.GOLD);
        face.lathe(s * 2.16, 1.26, [[.13, 3.14], [.44, 3.51], [.34, 3.66]], 8, gold, CAT.GOLD);
        face.ball(s * 2.16, 4.1, 1.26, .43, 8, 5, 0xffe8aa, CAT.GLOBE, 1.4);
        face.lathe(s * 2.16, 1.26, [[.47, 4.5], [.16, 4.76], [0, 5.08]], 8, gold, CAT.GOLD);
      }
    }
    add(face, x + Math.sin(a) * 6.05, z + Math.cos(a) * 6.05, a);
  }
  add(k);
  // Clear the western edge of the Minería field at the baked anchor.
  return finish(-4.2);
}

// Four glazed squares per repeat. Cobalt petals, ochre centres and corner
// fans meet across the grout. Use the same pixels for headless geometry tools.
function talavera(T: Three) {
  const n = 256, pixels = new Uint8Array(n * n * 4);
  const ivory = 0xfff9e9, cobalt = 0x133a88, azure = 0x2877bd;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i % 128 + .5) / 64 - 1, v = (j % 128 + .5) / 64 - 1;
    const r = Math.hypot(u, v), corner = Math.hypot(1 - Math.abs(u), 1 - Math.abs(v));
    const phase = (i < 128) === (j < 128) ? PI : 0;
    const petals = .54 + .27 * Math.cos(4 * Math.atan2(v, u) + phase);
    const edge = Math.max(Math.abs(u), Math.abs(v));
    let color = ivory;
    if (r < petals) color = r < petals * .51 ? azure : r < petals * .78 ? ivory : cobalt;
    if (r < .19) color = r < .115 ? 0xd39a40 : cobalt;
    if (corner < .53) color = corner < .19 ? cobalt : corner < .32 ? ivory : azure;
    if (edge > .9) color = edge > .975 ? 0xc0bba7 : cobalt;
    pixels.set([color >> 16, color >> 8 & 255, color & 255, 255], 4 * (i + n * j));
  }
  const canvas = typeof document === "undefined" ? undefined : document.createElement("canvas");
  const ctx = canvas?.getContext("2d");
  let map: import("three").Texture;
  if (canvas && ctx) {
    canvas.width = canvas.height = n;
    const tile = ctx.createImageData(n, n);
    tile.data.set(pixels);
    ctx.putImageData(tile, 0, 0);
    map = new T.CanvasTexture(canvas);
  } else {
    map = new T.DataTexture(pixels, n, n);
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
  }
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return dress(new T.MeshStandardMaterial({ map, roughness: .29 }), "centro-talavera", s => {
    s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>",
      "totalEmissiveRadiance += diffuseColor.rgb * vec3(.34, .28, .23) * uNight;");
  });
}

function azulejos(T: Three) {
  const { group, add, finish } = monument(T, "Casa de los Azulejos", 9);
  const k = new Kit(), tile = talavera(T), stone = 0xa27968, pale = 0xdcbba0, wood = 0x4e2b22;
  // East of the pin to keep the western balconies clear of Edificio Guardiola.
  const cx = 8.35, cz = -1.8;
  const facades: BufferGeometry[] = [];
  k.box(0, 7.03, 0, 22, 14.06, 48, stone);
  for (const [y, h, over, color] of [
    [.53, 1.06, .25, stone], [6.49, .32, .38, pale], [6.75, .17, .27, stone],
    [13.6, .3, .38, pale], [13.88, .29, .54, stone], [14.19, .34, .7, pale],
  ]) k.box(0, y, 0, 22 + 2 * over, h, 48 + 2 * over, color);
  for (const a of sides) for (const b of sides) {
    for (let j = 0; j < 14; j++)
      k.box(a * 10.82, 1.5 + j * .88, b * 23.82, j % 2 ? .98 : .79, .85, j % 2 ? .79 : .98, pale);
  }
  add(k, cx, cz);
  for (let i = 0; i < 4; i++) {
    const wall = new Masonry(), bays = i % 2 ? 9 : 5, width = i % 2 ? 48 : 22, yaw = i * PI / 2;
    const offset = i % 2 ? 11 : 24, x0 = cx + Math.sin(yaw) * offset, z0 = cz + Math.cos(yaw) * offset;
    const face = new T.PlaneGeometry(width, 12.6), uv = face.getAttribute("uv");
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * Math.round(width / 1.4), uv.getY(j) * 9);
    facades.push(face.rotateY(yaw).translate(x0 + .025 * Math.sin(yaw), 7.3, z0 + .025 * Math.cos(yaw)));
    wall.box(0, 14.74, 0, width, .78, .42, stone);
    wall.box(0, 15.18, 0, width + .15, .18, .59, pale);
    for (let j = 0; j < bays; j++) {
      const x = (j - (bays - 1) / 2) * width / bays;
      const portal = x === 0 && i !== 1, r = portal ? 1.45 : .96;
      wall.panel(x, 3.35, 2 * r, 4.15, .07, portal ? wood : glass, portal ? CAT.PLAIN : CAT.GLASS);
      wall.panel(x, 9.39, 1.96, 4.72, .07, glass, CAT.GLASS);
      for (const y of [3.4, 9.39]) {
        wall.panel(x, y, .115, y < 5 ? 4.14 : 4.72, .11, wood);
        wall.panel(x, y + 1, y < 5 ? 2 * r : 1.96, .12, .12, wood);
      }
      for (const s of sides) {
        wall.box(x + s * 1.13, 9.42, .15, .32, 4.95, .37, pale);
        wall.box(x + s * (r + .18), 3.37, .16, .38, 4.38, .4, stone);
      }
      wall.box(x, 5.6, .19, 2 * r + .95, .39, .46, pale);
      wall.box(x, 11.94, .21, 2.86, .42, .52, pale);
      wall.box(x, 12.22, .25, 3.21, .19, .67, stone);
      wall.disc(x, 12.44, .45, .36, 8, pale, CAT.PLAIN);
      // Cast-iron balcony cages with projecting stone corbels.
      wall.box(x, 7, .59, 2.97, .27, 1.33, pale);
      for (const s of sides) {
        wall.box(x + s * 1.08, 6.69, .55, .26, .41, .82, stone);
        wall.box(x + s * 1.38, 8.17, .67, .08, .08, 1.06, iron, CAT.METAL);
      }
      for (const y of [7.28, 8.17]) wall.box(x, y, 1.2, 2.85, .087, .084, iron, CAT.METAL);
      for (let b = -5; b <= 5; b++)
        wall.pipe([[x + b * .276, 7.12, 1.2], [x + b * .276, 8.15, 1.2]], .037, .037, 4, iron, CAT.METAL);
      if (portal) {
        wall.box(x, 2.68, .34, r * 2, 5.36, .25, wood);
        wall.box(x, 2.65, .48, .11, 5.3, .06, gold, CAT.GOLD);
        for (const s of sides) {
          const a = x + s * 1.75;
          wall.lathe(a, .47, [[.4, 0], [.4, .74], [.27, 1.16], [.25, 4.8], [.43, 5.22], [.43, 5.58]], 8, pale);
          wall.ball(x + s * .82, 5.84, .51, .42, 7, 4, stone, CAT.PLAIN, .76);
          for (const y of [1.47, 3.83]) wall.panel(x + s * .71, y, 1.05, 1.89, .48, 0x754135);
          wall.disc(x + s * .26, 2.41, .51, .1, 8, gold, CAT.GOLD);
        }
        wall.ball(x, 6.01, .52, .51, 8, 5, pale, CAT.PLAIN, 1.16);
      }
      const p = x - width / (2 * bays) + .24;
      wall.lathe(p, 0, [[.4, 15.23], [.4, 15.57], [.21, 15.72], [.37, 16.08], [0, 16.83]], 6, pale);
    }
    add(wall, x0, z0, yaw);
  }
  const tiles = new T.Mesh(mergeGeometries(facades), tile);
  for (const part of facades) part.dispose();
  tiles.receiveShadow = true;
  group.add(tiles);
  return finish();
}

function hemiciclo(T: Three) {
  const { add, finish } = monument(T, "Hemiciclo a Juárez", 8.6);
  const k = new Masonry(), white = 0xfffdf5, shadow = 0xd4d1c9, vein = 0xebe8e1;
  // Sweep the section from west to east. The same centre sets the column
  // axes, the stylobate and the projecting cornice above the open bays.
  function arc(profile: [number, number][], color: number) {
    const paint = new Color(color).toArray().map(v => Math.round(255 * Math.sqrt(v)));
    for (let j = 1; j < profile.length; j++) {
      const [r0, y0] = profile[j - 1], [r1, y1] = profile[j];
      const length = Math.hypot(y1 - y0, r1 - r0), nr = (y1 - y0) / length, ny = (r0 - r1) / length;
      for (let i = 0; i <= 36; i++) {
        const a = PI * (i / 36 - .5), x = Math.sin(a), z = -Math.cos(a), p = k.pos.length / 3;
        k.pos.push(x * r0, y0, 6 + z * r0, x * r1, y1, 6 + z * r1);
        for (let t = 0; t < 2; t++) {
          k.nor.push(127 * x * nr, 127 * ny, 127 * z * nr);
          k.tone.push(...paint, MARBLE);
        }
        if (i && r0) k.idx.push(p - 2, p - 1, p);
        if (i && r1) k.idx.push(p, p - 1, p + 1);
      }
    }
  }
  arc([[18, 0], [18, .26], [17.5, .26], [17.5, .52], [17, .52], [17, .78], [16.5, .78], [16.5, 1.04], [0, 1.04]], vein);
  arc([[15.6, 1.04], [15.6, 2.4], [12.4, 2.4], [12.4, 1.04]], shadow);
  arc([[15.8, 2.4], [15.8, 2.67], [12.2, 2.67], [12.2, 2.4]], white);
  arc([[15.2, 9.66], [15.2, 11.05], [12.8, 11.05], [12.8, 9.66], [15.2, 9.66]], vein);
  arc([[15.2, 11.05], [15.63, 11.4], [15.63, 11.73], [12.37, 11.73], [12.37, 11.4], [12.8, 11.05]], white);
  for (let j = 0; j < 4; j++)
    k.box(0, .13 + j * .26, 7.01 - j * .25, 35.96 - j, .26, 2.04 - j * .5, vein, MARBLE);
  for (const s of sides) {
    for (let j = 0; j < 6; j++) {
      const a = s * (.265 + j * .243), x = 14 * Math.sin(a), z = 6 - 14 * Math.cos(a);
      k.box(x, 2.84, z, 1.89, .34, 1.89, white, MARBLE, -a);
      k.lathe(x, z, [[.9, 3.01], [.9, 3.21], [.76, 3.35], [.62, 8.89],
        [.73, 9.01], [.73, 9.14], [.97, 9.39]], 16, white, MARBLE);
      k.box(x, 9.52, z, 1.96, .28, 1.96, white, MARBLE, -a);
      for (let n = 0; n < 12; n++) {
        const dx = Math.sin(n * PI / 6), dz = Math.cos(n * PI / 6);
        k.pipe([[x + dx * .75, 3.35, z + dz * .75], [x + dx * .61, 8.89, z + dz * .61]], .041, .034, 4, vein, MARBLE);
      }
      k.box(x, 10.36, z, .71, 1.16, 2.54, white, MARBLE, -a);
      k.box(x, 11.89, z, 1.45, .32, 1.54, white, MARBLE, -a);
    }
    const end = s * 14;
    k.box(end, 2, 6.36, 3.72, 1.92, 1.55, white, MARBLE);
    k.box(end, 10.67, 6.1, 3.38, 2.14, 1.42, white, MARBLE);
    k.lathe(end, 6, [[.82, 11.74], [.63, 12.08], [.93, 12.64], [.98, 12.89], [0, 12.89]], 12, white, MARBLE);
  }
  // Dedicatory plinth, gilt wreath and reclining lions.
  for (const [y, w, h, d, color] of [
    [1.55, 10, 1.02, 7, shadow], [2.31, 9.5, .5, 6.5, white],
    [3.26, 8.9, 1.4, 6, vein], [4.2, 9.28, .48, 6.37, white],
    [7.85, 7.38, 6.82, 5.26, vein], [11.54, 8.13, .56, 5.87, white],
    [12.07, 7.48, .5, 5.52, shadow], [12.55, 7.86, .46, 5.79, white],
  ]) k.box(0, y, -6.28, w, h, d, color, MARBLE);
  for (const s of sides) {
    k.box(s * 3.39, 7.84, -3.57, .65, 6.8, .42, white, MARBLE);
    const x = s * 2.4;
    k.box(x, 2.41, -1.94, 3.94, .62, 2.85, white, MARBLE);
    k.pipe([[s * 3.88, 3.24, -2], [s * 1.73, 3.36, -2]], .56, .69, 10, white, MARBLE);
    k.ball(s * 3.63, 3.26, -2, .62, 8, 5, vein, MARBLE);
    k.ball(s * 1.68, 3.83, -1.88, .82, 9, 6, shadow, MARBLE, 1.14);
    k.ball(s * 1.62, 3.92, -1.39, .59, 8, 5, white, MARBLE);
    k.ball(s * 1.58, 3.73, -.95, .33, 7, 4, vein, MARBLE, .74);
    for (const offset of sides)
      k.pipe([[s * 1.74 + offset * .38, 3.21, -1.9], [s * 1.74 + offset * .38, 2.94, -.78]], .27, .21, 7, white, MARBLE);
    for (let i = 0; i < 14; i++) {
      const a = i * .205, x = s * Math.sin(a), y = -Math.cos(a);
      k.pipe([[1.67 * x, 7.93 + 1.87 * y, -3.52], [1.99 * x - .43 * s * y, 7.93 + 2.22 * y + .43 * s * x, -3.52]], .17, .025, 6, gold, CAT.GOLD);
    }
  }
  // The short gilt dedication fits inside the wreath without a font atlas.
  const letters = [
    [[[1, 4], [1, 1], [.5, 0], [0, .7]]],
    [[[0, 4], [0, .8], [.5, 0], [1, .8], [1, 4]]],
    [[[0, 0], [.5, 4], [1, 0]], [[.22, 1.6], [.78, 1.6]], [[.45, 4.55], [.8, 5.4]]],
    [[[0, 0], [0, 4], [.8, 4], [1, 3], [.8, 2], [0, 2]], [[.45, 2], [1, 0]]],
    [[[1, 4], [0, 4], [0, 0], [1, 0]], [[0, 2], [.85, 2]]],
    [[[0, 4], [1, 4], [0, 0], [1, 0]]],
  ];
  letters.forEach((letter, i) => {
    for (const stroke of letter)
      k.pipe(stroke.map(([x, y]) => [(i - 2.5) * .44 + (x - .5) * .29, 7.55 + .17 * y, -3.61]), .036, .036, 5, gold, CAT.GOLD);
  });
  // Juárez seated between two allegorical figures lifting the crown.
  k.box(0, 13.46, -6.42, 1.96, 1.36, 1.54, vein, MARBLE);
  k.box(0, 14.45, -7.09, 2.03, 3.34, .34, white, MARBLE);
  k.lathe(0, -6.21, [[.84, 14.06], [.66, 15.18], [.84, 15.93], [.32, 16.2]], 10, white, MARBLE);
  k.ball(0, 16.61, -6.04, .5, 10, 7, white, MARBLE, 1.22);
  for (const s of sides) {
    k.pipe([[s * .4, 14.24, -6.12], [s * .49, 14.15, -4.91], [s * .51, 13, -4.66]], .43, .26, 8, white, MARBLE);
    k.pipe([[s * .67, 15.82, -6.19], [s * .94, 14.87, -5.93], [s * .54, 14.67, -5.19]], .27, .17, 8, vein, MARBLE);
    k.ball(s * .52, 12.98, -4.49, .38, 7, 4, vein, MARBLE, .59);
    const x = s * 2.42;
    k.lathe(x, -6.23, [[.98, 12.78], [.76, 13.31], [.44, 15.07], [.61, 15.72], [.23, 16.01]], 9, white, MARBLE);
    k.ball(x - .13 * s, 16.35, -6.2, .43, 9, 6, white, MARBLE, 1.25);
    k.pipe([[x + s * .44, 15.69, -6.12], [x + s * .88, 14.87, -6.16], [x + s * .73, 14.1, -5.81]], .22, .12, 7, vein, MARBLE);
    k.pipe([[x - s * .46, 15.68, -6.08], [s * 1.5, 16.51, -6], [s * .57, 17.43, -6]], .21, .13, 7, white, MARBLE);
  }
  k.lathe(0, -6, [[.67, 17.38], [.72, 17.6], [.48, 17.6], [.48, 17.38]], 16, gold, CAT.GOLD);
  add(k);
  return finish();
}

const district = "Centro Histórico";
export const landmarks = [
  { id: "templo_mayor", replaces: "templo_mayor", name: "Templo Mayor", district, lat: 19.4349, lon: -99.1319, radius: 42, build: temploMayor },
  { id: "palacio_postal", replaces: "palacio_postal", name: "Palacio Postal", district, lat: 19.4357, lon: -99.1404, radius: 41, build: palacioPostal },
  { id: "casa_de_los_azulejos", replaces: "casa_de_los_azulejos", name: "Casa de los Azulejos", district, lat: 19.4343, lon: -99.1402, radius: 34, build: azulejos },
  { id: "hemiciclo_juarez", replaces: "hemiciclo_juarez", name: "Hemiciclo a Juárez", district, lat: 19.4355, lon: -99.1440, radius: 20, build: hemiciclo },
];
export default landmarks;
