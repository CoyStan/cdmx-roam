import { detailedStreets } from "../../core/env";
import { room } from "./recesses";
import type { ChunkArrays } from "../../core/types";
import { hash } from "../../world/facade-style";
import { CAT } from "../../world/furniture-models";
import { brass, cream, iron, oak, Piece, LAMP, PRINT, ROOM, shutter, label, type Tile } from "./batch";

// Same order as the cells in bake-facades.mjs. The walk-up counter and the
// night opening depend on the merchandise, never on the sign variant.
const paints = [0x813323, 0x225d4d, 0x156587, 0xa7284d, 0x29483c, 0x672f34, 0xad3021, 0x254065, 0x244f5e, 0x217148, 0x374770, 0x803728];
const menus = [
  [5, 10, 3, 6, 5, 7, 11, 1, 0, 4], // Centro
  [4, 5, 1, 7, 10, 4, 8, 9, 11, 3, 0, 2], // Roma
  [4, 8, 1, 7, 9, 5, 10, 11], // Condesa and Hipódromo
  [4, 8, 9, 4, 7, 5, 11, 6, 2], // Reforma and Juárez
  [2, 3, 6, 0, 11, 7, 1, 8, 9],
  [4, 7, 10, 9, 5, 8, 1],
];
export const late = (id: number) => [2, 4, 6, 7, 11].includes(id);
export const early = (id: number) => [0, 8, 9].includes(id);
export type Front = {
  x: number;
  z: number;
  a: number;
  w: number;
  h: number;
  seed: number;
  zone: number;
  bay: number;
  id: number;
  alt: number;
};
// Detail tiles can be rebuilt in any order. Replace the previous edge record
// on re-entry. The arrays and their storefronts expire together on unload.
export const fronts = new WeakMap<ChunkArrays, Map<number, Front[]>>();
// Facade detail is compiled after the loading screen. Keep the older signs
// if this optional layer is absent, and outside the target districts.
const chunks = new WeakMap<ChunkArrays, boolean>();
export let frontVersion = 0;
export function registerShops(c: { x: number; z: number; data: ChunkArrays }) {
  chunks.set(c.data, Math.abs(c.x - 3885) < 750 && Math.abs(c.z + 1925) < 730);
}
export function shopEdge(
  d: ChunkArrays,
  b: number,
  edge: number,
  len: number,
  height: number,
  f: { x: number; z: number; rx: number; rz: number; fx: number; fz: number },
) {
  if (len < 3.4 || height < 2.95 || d.bb[edge] > 2) return false;
  const morelos = chunks.get(d);
  const zone = d.bf[b] & 1 ? 3 : d.bz[b];
  if (morelos === undefined || (zone > 3 && !(morelos && zone === 4))) return false;
  let map = fronts.get(d);
  if (!map) fronts.set(d, (map = new Map()));
  const seed = d.bs[b],
    slots = Math.max(1, Math.round(len / (zone === 3 ? 6.3 : 5.4)));
  const w = len / slots,
    row: Front[] = [];
  // Two sides of a corner used to replay the same row. Key the mix to the
  // wall's origin on the baked 2 cm grid, independent of tile build order.
  const fixed = zone === 4 || (zone === 1 && (seed === 38185 || seed === 5603 || seed === 9007));
  const mix = fixed ? seed : seed ^ (Math.round(f.x * 50) << 16) ^ Math.round(f.z * 50);
  const menu = menus[zone];
  for (let bay = 0; bay < slots; bay++) {
    const t = (bay + 0.5) * w;
    const pick = Math.floor(hash(mix, 84 + bay) * menu.length);
    let id = menu[pick];
    // Pick another local trade if this one is already in the last three bays.
    if (!fixed) for (let j = 1; j < menu.length; j++) {
      if (row[bay - 1]?.id !== id && row[bay - 2]?.id !== id && row[bay - 3]?.id !== id) break;
      id = menu[(pick + j) % menu.length];
    }
    // Preserve the trades on the audited blocks, independent of building
    // indices (which changed when the footprints were clipped).
    if (zone === 1 && seed === 38185) id = [0, 7, 4][bay % 3];
    if (zone === 1 && seed === 5603) id = bay === 0 ? 1 : 3;
    if (zone === 1 && seed === 9007) id = bay === 0 ? 4 : 5;
    if (zone === 4 && seed === 40137) id = [6, 3, 11, 2][bay % 4];
    if (zone === 4 && seed === 3667) id = 2;
    if (row.at(-1)?.id === id) id = (id + 5) % 12;
    row.push({
      x: f.x + f.rx * t,
      z: f.z + f.rz * t,
      a: Math.atan2(f.fx, f.fz),
      w,
      h: height,
      seed,
      zone,
      bay,
      id,
      alt: hash(mix, 71 + bay) < 0.5 ? 0 : 1,
    });
  }
  map.set(edge, row);
  frontVersion++;
  return true;
}

export function plant(p: Piece, x: number, y: number, z: number, flower: boolean) {
  p.lathe(
    x,
    z,
    [
      [0.125, y],
      [0.19, y + 0.31],
      [0.2, y + 0.36],
      [0, y + 0.36],
    ],
    8,
    flower ? 0x739596 : 0xad5036,
  );
  for (let j = 0; j < 8; j++) {
    const t = j * 2.4,
      u = x + 0.18 * Math.sin(t),
      v = z + 0.15 * Math.cos(t),
      h = y + 0.59 + 0.17 * Math.sin(j * 3.6);
    p.pipe(
      [
        [x, y + 0.32, z],
        [u, h, v],
      ],
      0.048,
      0.014,
      4,
      j % 2 ? 0x537e44 : 0x7e9b49,
    );
    if (flower) p.ball(u, h, v, 0.083, 6, 4, [0xff6969, 0xf9ba30, 0xe9498c, 0xfff4e0][j % 4]);
  }
}

// The empty corner of calle is also the default UV for solid Kit geometry.
// Use a single face for painted joinery, reserving boxes for projecting trim.
const solid: Tile = [1856, 1960, 8, 8];
const amber = 0xffc36b, clay = 0xb74e2c, jade = 0x428981;

// Projecting trade signs read along the pavement. Cut the emblem from that
// shop's own window. Turn the two printed faces outwards, keeping +Y up.
function blade(p: Piece, x: number, tile: Tile, color: number) {
  p.box(x, 3.49, 0.63, 0.075, 0.06, 1.05, iron)
    .box(x, 3.13, 0.76, 0.105, 0.68, 0.72, color);
  for (const side of [-1, 1]) {
    const start = p.pos.length;
    p.panel(0, 3.13, 0, 0.62, 0.58, tile);
    for (let j = start; j < p.pos.length; j += 3) {
      p.pos[j + 2] = 0.76 - side * p.pos[j];
      p.pos[j] = x + side * 0.061;
      p.nor[j] = 127 * side;
      p.nor[j + 2] = 0;
    }
  }
}

// The batch retracts the entire canopy when a shop closes.
// The lowest hem clears 2.1 m above the pavement at the minimum awning scale.
function awning(id: number, color: number) {
  const p = new Piece();
  const striped = id === 0 || id === 1 || id === 9;
  const scallop = id === 1 || id === 7;
  const n = striped ? (id === 9 ? 5 : 9) : 1;
  const span = id === 4 || id === 7 ? 4.68 : 4.48;
  const out = id === 6 ? 0.83 : id === 4 ? 1.29 : 1.1;
  const rise = id === 6 ? 0 : scallop ? 0.19 : 0.29;
  const y = 2.78 - rise, reach = out - 0.15;
  for (let j = 0; j < n; j++) {
    const x = ((j + 0.5) / n - 0.5) * span;
    const cloth = j % 2 === 0 ? color : id === 9 ? 0xffcb5c : id === 1 ? 0xffd4bd : cream;
    p.box(x, y + rise / 2, out - reach / 2, span / n, 0.054, Math.hypot(reach, rise), cloth, 0, 0, Math.atan2(rise, reach))
      .box(x, y - 0.078, out, span / n, 0.17, 0.047, cloth);
  }
  if (scallop) {
    // Bury the upper half of each scallop in the valance, below the name.
    const lobes = id === 1 ? n * 2 : 19;
    for (let j = 0; j < lobes; j++) {
      const x = ((j + 0.5) / lobes - 0.5) * span;
      p.disc(x, y - 0.14, out - 0.01, span / (2 * lobes), 8, id === 1 && (j & 2) ? 0xffd4bd : color, 0);
    }
  }
  if (!striped) p.box(0, y - 0.147, out + 0.024, span, 0.031, 0.018, amber);
  if (id === 6 || id === 4) {
    for (let i = -3; i <= 3; i++) p.disc(i * 0.58, y - 0.063, out + 0.035, 0.036, 6, amber, LAMP);
  }
  for (const sign of [-1, 1]) {
    const x = sign * (span / 2 - 0.08);
    p.pipe([[x, 2.28, 0.14], [x, y - 0.02, out - 0.03]], 0.021, 0.021, 4, iron);
  }
  return p;
}

// Walk-up counters use the existing contact strip (front edge at 0.397 m).
// Only late trades keep their goods outside the rolling shutter at night.
function counter(p: Piece, id: number, c: number, alt: number, u: number, v: number) {
  p.box(c, 0.95, 0.203, 3.51, 0.10, 0.37, alt ? oak : cream)
    .box(c, 0.845, 0.11, 3.45, 0.11, 0.11, paints[id])
    .panel(c, 0.936, 0.397, 3.48, 0.026, solid, 0, brass);
  if (id === 9) {
    // Vitroleros of jamaica, mango and lime, kept behind the blind.
    for (let j = 0; j < 3; j++) {
      const x = c - 1.14 + 0.51 * j;
      p.panel(x, 1.28, 0.108, 0.417, 0.56, solid, 0, 0xcde8db)
        .panel(x, 1.25, 0.12, 0.368, 0.46, solid, ROOM, [0xb82850, 0xffa530, 0x90bd54][j])
        .panel(x - 0.12, 1.32, 0.13, 0.037, 0.33, solid, 0, cream)
        .box(x, 1.59, 0.112, 0.33, 0.065, 0.10, iron);
    }
  } else {
    // Bring the illustrated menu forward so it stays clear of the stock.
    p.box(c - 0.74, 1.83, 0.10, 1.33, 0.84, 0.076, oak)
      .panel(c - 0.74, 1.83, 0.15, 1.28, 0.79, [u + 74, v + 65, 151, 94], PRINT);
  }
  if (id === 4) {
    // Espresso machine, brass rail and a row of demitasses.
    p.box(c + 0.7, 1.29, 0.21, 1.11, 0.58, 0.25, iron, CAT.METAL)
      .panel(c + 0.7, 1.29, 0.344, 1.08, 0.56, [u + 288, v + 126, 143, 70], ROOM);
    for (let j = 0; j < 4; j++) p.lathe(c + 0.34 + j * 0.23, 0.22, [[0.06, 1.58], [0.084, 1.715], [0, 1.715]], 6, cream);
    p.lathe(c - 1.06, 0.23, [[0.105, 1], [0.14, 1.23], [0.072, 1.32], [0, 1.32]], 7, jade);
  } else if (id === 6) {
    // Red and green salsas, limes and a stack of plates beside the trompo.
    for (let j = 0; j < 3; j++) {
      const x = c - 1.19 + j * 0.42;
      p.lathe(x, 0.225, [[0.087, 1], [0.148, 1.15], [0, 1.15]], 7, cream)
        .lathe(x, 0.225, [[0.13, 1.154], [0, 1.18]], 7, [0xc33014, 0x67932e, 0xb4c941][j]);
    }
    p.lathe(c + 1.28, 0.226, [[0.153, 1], [0.16, 1.19], [0, 1.19]], 7, cream);
  } else if (id === 11) {
    // Lidded clay cazuelas with glazed bands and handles.
    for (let j = 0; j < 3; j++) {
      const x = c + 0.08 + j * 0.53;
      p.lathe(x, 0.23, [[0.105, 1], [0.16, 1.15], [0.143, 1.25], [0.037, 1.31], [0, 1.35]], 7, j === 1 ? jade : clay)
        .box(x, 1.2, 0.23, 0.436, 0.053, 0.065, oak)
        .panel(x, 1.15, 0.395, 0.245, 0.037, solid, 0, cream);
    }
  }
}

// Merchandise behind glass stays inside the shutter plane at z = 0.18.
function windowDisplay(p: Piece, id: number, c: number, side: number, u: number, v: number) {
  if (id === 1) {
    // Three bunches in the same buckets used by sidewalk contact tests.
    for (let j = -1; j <= 1; j++) {
      const x = c + j * 0.69, h = j === 0 ? 0.98 : 0.78;
      p.lathe(x, 0.32, [[0.115, 0.02], [0.181, 0.4], [0.19, 0.45], [0, 0.45]], 7, j === 0 ? clay : 0x7b9a9b);
      for (let k = -2; k <= 2; k++) {
        const a = x + 0.115 * k, b = h - Math.abs(k) * 0.061, z = k % 2 ? 0.39 : 0.29;
        p.pipe([[x, 0.42, 0.32], [a, b, z]], 0.027, 0.045, 3, 0x588245)
          .ball(a, b, z, 0.108, 5, 3, [0xff6980, 0xffbc32, 0xf9dfec][j + 1]);
      }
    }
  } else if (id === 2 || id === 8) {
    const x = c - side * 1.19;
    p.box(c, 1.405, 0.102, 0.051, 2.36, 0.091, iron)
      .box(c, 2.22, 0.114, 3.52, 0.042, 0.104, iron);
    if (id === 2) {
      // Detergent packs on the folding shelf.
      p.box(x, 0.581, 0.117, 0.95, 0.067, 0.10, cream);
      for (let j = 0; j < 3; j++)
        p.box(x - 0.279 + 0.28 * j, 0.803, 0.103, 0.23, 0.38, 0.091, [jade, amber, clay][j])
          .disc(x - 0.279 + 0.28 * j, 0.80, 0.154, 0.081, 8, cream, PRINT);
    }
  } else {
    const x = c - side * 0.99;
    p.box(x, 0.559, 0.119, 1.36, 0.076, id === 7 ? 0.22 : 0.105, oak);
    if (id === 5) {
      for (let j = 0; j < 4; j++) {
        const a = x - 0.23 + (j % 2) * 0.07;
        p.box(a, 0.665 + j * 0.136, 0.108, 0.76, 0.134, 0.093, [jade, clay, brass, iron][j])
          .panel(a + 0.037, 0.665 + j * 0.136, 0.162, 0.68, 0.091, solid, 0, cream);
      }
      p.panel(x + 0.426, 0.861, 0.141, 0.37, 0.528, [u + 49, v + 59, 48, 57], ROOM);
    } else if (id === 7) {
      // Scored domes of vanilla, chocolate and pink conchas.
      for (let j = 0; j < 4; j++) {
        const a = x - 0.483 + j * 0.322;
        p.ball(a, 0.69, 0.068, 0.155, 8, 4, [0xeaa65c, 0xb86a30, 0xee9988, 0xffbe6a][j], PRINT, 0.73)
          .pipe([[a - 0.104, 0.716, 0.178], [a, 0.765, 0.189], [a + 0.104, 0.716, 0.178]], 0.012, 0.012, 3, cream);
      }
    } else {
      for (let j = -1; j <= 1; j++) {
        const a = x + j * 0.419, h = j === 0 ? 1.27 : 1.06;
        p.box(a, (h + 0.597) / 2, 0.106, 0.32, h - 0.597, 0.088, j === 0 ? jade : clay)
          .panel(a, (h + 0.597) / 2, 0.16, 0.314, h - 0.605, id === 3 ? [u + 40 + (j + 1) * 55, v + 65, 39, 51] : [u + 90 + (j + 1) * 55, v + 67, 50, 49], ROOM);
      }
    }
  }
}

// The parent batch mirrors the door, positions the shutter and registers
// contacts using this 5 m bay. Keep the window centre and depth in sync.
export function shopModels(models: Map<string, Piece>) {
  const masa = new Piece();
  for (let j = 0; j < 3; j++) {
    const x = 0.49 + j * 0.365;
    // Stacks of corn tortillas in shallow terracotta dishes.
    masa.lathe(x, 0.225, [[0.114, 1], [0.159, 1.055], [0, 1.055]], 7, clay)
      .lathe(x, 0.225, [[0.134, 1.055], [0.13, 1.18 + j * 0.055], [0, 1.18 + j * 0.055]], 8, 0xffda84);
  }
  models.set("masa", masa);
  // Shaded counters get a canopy instead of a hanging sign. These are
  // source rectangles relative to each trade's 512 px cell in calle.
  const motifs: Partial<Record<number, Tile>> = {
    2: [46, 154, 92, 92], 3: [32, 62, 55, 56], 5: [69, 56, 70, 67],
    8: [23, 137, 106, 106], 10: [90, 65, 50, 52], 11: [300, 126, 78, 78],
  };
  for (let i = 0; i < paints.length; i++) {
    const color = paints[i], u = (i % 4) * 512, v = Math.floor(i / 4) * 512;
    const walkup = [0, 4, 6, 9, 11].includes(i);
    const motif = motifs[i];
    for (let variant = 0; variant < (detailedStreets && i !== 7 ? 4 : 2); variant++) {
      const alt = variant % 2, deep = variant >= 2;
      const p = new Piece(), side = alt ? 1 : -1, dx = 1.79 * side, c = -0.59 * side;
      const trim = i === 2 || i === 8 ? iron : alt ? oak : brass;
      const jamb = alt ? cream : color;
      if (deep) room(p,i,side,jamb,[u+3,v+3,506,314]);
      else {
        // The floor caption sits above the sill, including at oblique angles.
        p.panel(0, 1.8, 0.032, 5, 3.6, solid, 0, color)
          .panel(c, 1.418, 0.054, 3.5, 2.35, [u + 3, v + 3, 506, 314], ROOM)
          .box(0, 0.101, 0.107, 4.94, 0.202, 0.199, 0x574038)
          .box(c, 0.22, 0.126, 3.5, 0.048, 0.18, trim)
          .box(0, 2.69, 0.136, 4.86, 0.18, 0.194, iron);
        for (const x of [-2.41, 2.41, side * 1.21]) p.box(x, 1.40, 0.096, 0.15, 2.80, 0.178, jamb);

        // Keep price boards out of the glass crop. The tiled food counters
        // continue across the foot of the door under a dark reflection.
        const tiled = walkup && i !== 9;
        const glass = tiled ? 10 : i === 8 ? 38 : 210;
        p.panel(dx, 1.36, 0.058, 1.06, 2.44, solid, 0, iron)
          .panel(dx, 1.671, 0.085, 0.873, 1.44, [u + glass, v + 28, tiled ? 54 : 118, 221], 0, 0x7d919d)
          .panel(dx, 0.556, 0.089, 0.87, 0.66, solid, 0, alt ? color : oak)
          .panel(dx, 0.556, 0.102, 0.747, 0.526, solid, 0, alt ? oak : color)
          .panel(dx, 0.264, 0.114, 0.82, 0.042, solid, CAT.METAL, brass)
          .box(dx - side * 0.343, 1.18, 0.137, 0.052, 0.417, 0.082, brass, CAT.METAL)
          .box(dx, 2.151, 0.102, 0.917, 0.047, 0.065, trim);
        if (tiled) p.panel(dx, 1.023, 0.098, 0.873, 0.145, [u + 109, v + 220, 150, 28], 0);
      }
      // Late trades have a light over the entrance and a brighter fascia.
      const openLate = late(i);
      if (openLate) {
        p.box(dx, 2.49, 0.166, 0.68, 0.073, 0.18, trim)
          .panel(dx, 2.486, 0.266, 0.596, 0.046, solid, LAMP, amber);
      }
      p.box(0, 3.172, 0.128, 4.85, 0.799, 0.169, jamb)
        .panel(0, 3.17, 0.222, 4.79, 0.782, [u + 3, v + 327 + alt * 92, 506, 82], openLate && !alt ? ROOM : PRINT);
      if (motif) {
        p.box(0, 3.558, 0.188, 4.94, 0.08, 0.264, trim);
        blade(p, side * 2.25, [u + motif[0], v + motif[1], motif[2], motif[3]], color);
      }
      if (walkup) counter(p, i, c, alt, u, v);
      else windowDisplay(p, i, c, side, u, v);
      if (i === 4 || i === 5 || i === 10) plant(p, c + side * 1.48, 0, 0.32, false);
      models.set((deep ? "deep" : "shop") + i + "." + alt, p);
    }
    if (!motif) models.set("awning" + i, awning(i, color));
  }
  const threshold = new Piece();
  for (let u = 0; u < 6; u++)
    threshold.box(-2.083 + u * 0.833, 0.008, 0.492, 0.829, 0.022, 0.963, [0xa88e77, 0xb59c82, 0xb39a80][u % 3]);
  threshold.box(0, 0.009, 1, 4.998, 0.023, 0.06, 0x655a50);
  models.set("threshold", threshold);
  if (detailedStreets) models.set("slats", new Piece().panel(0,-.5,0,3.52,1,solid,17,0x899492).box(0,-1,0,3.54,.036,.07,iron));
  models.set("shutter", new Piece().panel(0, -0.5, 0, 3.52, 1, shutter, 0, 0x9dadad).box(0, -1, 0, 3.54, 0.036, 0.07, iron));
  for (let j = 0; j < 2; j++)
    models.set(
      "poster" + j,
      new Piece().panel(0, 0, 0, 0.84, 0.25, label(8 + j), PRINT).panel(0.05, -0.39, 0.004, 0.65, 0.45, [j * 248 + 3, 1875, 242, 170]),
    );
}
