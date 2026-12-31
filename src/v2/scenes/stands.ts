import { Color, Triangle, Vector3 } from "three";
import { CAT } from "../../world/furniture-models";
import { Piece, LAMP, ROOM, label, postcard, iron, oak, brass, cream } from "./batch";

export const stops = [
  {
    x: -32.2,
    z: 23.25,
    a: -1.4,
    action: ["Amarrar el listón", "Tie the ribbon"],
    reply: ["¡Ya quedó el ajolote!", "The axolotl is safe!"],
  },
  {
    x: 3633.29,
    z: -576.99,
    a: -0.405,
    action: ["Colgar la postal", "Hang the postcard"],
    reply: ["¡Salieron los dos gatos!", "Both cats made it into the picture!"],
  },
  {
    x: 1280.86,
    z: 892.12,
    a: -1.56,
    action: ["Servir un atole", "Pour a cup of atole"],
    reply: ["¡Uno de guayaba para el librero!", "A guava atole for the bookseller!"],
  },
  {
    x: 3875.41,
    z: -1909.1,
    a: 2.65,
    action: ["Acomodar las telas", "Lay out the fabric"],
    reply: ["Listo, ya quedó libre el paso.", "All clear. Thanks for the hand!"],
  },
];
const coral = 0xe33f58,
  aqua = 0x19888a,
  gold = 0xf4b431,
  navy = 0x19529a,
  berry = 0x902443,
  teal = 0x154e57;

type Point = [number, number, number];

// Paper and fabric need an underside, too. Keep both faces in the opaque batch.
function fold(p: Piece, color: number, a: Point, b: Point, c: Point) {
  const normal = Triangle.getNormal(new Vector3(...a), new Vector3(...b), new Vector3(...c), new Vector3());
  const rgb = new Color(color).toArray().map((v) => Math.round(Math.sqrt(v) * 255));
  for (const side of [1, -1]) {
    const start = p.pos.length / 3;
    p.pos.push(...a, ...b, ...c);
    for (let j = 0; j < 3; j++) {
      p.nor.push(normal.x * side * 127, normal.y * side * 127, normal.z * side * 127);
      p.tone.push(...rgb, 0);
    }
    p.idx.push(start, start + 1, start + 2);
  }
}

function balloons() {
  const p = new Piece();
  // Enamel pushcart with two large wheels, a handle and paper pinwheels.
  p.box(0, 0.62, 0, 1.86, 0.57, 0.7, berry)
    .box(0, 0.93, 0, 2, 0.08, 0.85, cream)
    .box(0, 0.88, 0, 1.92, 0.05, 0.75, aqua)
    .box(0, 0.35, 0, 1.92, 0.05, 0.75, gold);
  for (const s of [-1, 1]) {
    const x = 0.78 * s;
    p.box(x, 0.25, 0, 0.065, 0.2, 0.68, iron);
    for (const z of [-1, 1]) {
      p.disc(x, 0.255, z * 0.37, 0.255, 14, iron, 0, z)
        .disc(x, 0.255, z * 0.38, 0.191, 12, cream, 0, z)
        .disc(x, 0.255, z * 0.39, 0.132, 10, aqua, 0, z)
        .disc(x, 0.255, z * 0.4, 0.05, 8, gold, 0, z);
    }
  }
  p.pipe([[0.95, 0.84, -0.28], [1.16, 0.99, -0.28], [1.16, 0.99, 0.28], [0.95, 0.84, 0.28]], 0.025, 0.025, 5, iron);
  for (let j = 0; j < 2; j++) {
    const x = -0.83 + j * 0.39, y = 1.23 + j * 0.15;
    p.pipe([[x, 0.96, 0.19], [x, y, 0.19]], 0.015, 0.015, 4, oak);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + j * 0.5, s = Math.sin(a), c = Math.cos(a);
      const tip: Point = [x + 0.21 * c, y + 0.21 * s, 0.19];
      fold(p, [aqua, gold, coral, navy][k], [x, y, 0.23], tip, [x + 0.11 * (c - s), y + 0.11 * (s + c), 0.26]);
      fold(p, cream, [x, y, 0.23], tip, [x + 0.06 * (s + c), y + 0.06 * (s - c), 0.19]);
    }
    p.disc(x, y, 0.25, 0.037, 7, gold, 0);
  }
  const bunch = [
    [-0.78, 1.92, -0.12, gold], [-1.06, 2.41, 0.05, coral], [-0.49, 2.44, 0, aqua],
    [-0.8, 2.82, -0.25, 0x9662bc], [-0.88, 2.92, 0.24, 0x54bcd9], [-0.32, 3.01, 0, gold],
    [-0.65, 3.45, -0.02, coral],
  ];
  for (const [x, y, z, color] of bunch) {
    p.pipe([[-0.66, 0.97, -0.09], [x, y - 0.3, z]], 0.009, 0.006, 3, cream)
      .lathe(x, z, [[0.046, y - 0.36], [0.014, y - 0.315]], 5, color)
      .ball(x, y, z, 0.265, 9, 6, color, CAT.METAL, 1.23);
  }
  for (let j = 0; j < 3; j++) {
    const x = 0.28 + j * 0.25;
    p.lathe(x, 0.1, [[0.103, 0.97], [0.103, 1.12], [0, 1.12]], 8, [aqua, gold, coral][j])
      .lathe(x, 0.1, [[0.107, 1.07], [0.107, 1.1]], 8, cream);
  }
  return p;
}

function postcards() {
  const p = new Piece();
  p.box(0, 2.242, -0.1, 2.13, 0.085, 0.49, brass)
    .box(0, 2.32, -0.12, 1.92, 0.08, 0.44, teal);
  // The framed board sits on folding legs. Leave the fourth brass clip free.
  p.box(0, 1.59, -0.24, 1.95, 1.28, 0.1, teal)
    .box(0, 0.91, 0, 2.07, 0.09, 0.84, oak)
    .box(0, 0.855, 0, 1.98, 0.05, 0.79, brass)
    .box(0, 0.29, -0.29, 1.84, 0.095, 0.09, oak);
  for (const s of [-1, 1]) {
    p.box(0.95 * s, 1.56, -0.225, 0.094, 1.36, 0.18, oak);
    for (const side of [-1, 1]) p.box(0.84 * s, 0.45, 0, 0.084, 1.07, 0.085, oak, 0, 0, side * 0.61);
    p.disc(0.84 * s, 0.45, 0.084, 0.05, 8, brass, CAT.METAL);
    p.pipe([[0, 2.74, -0.18], [1.12 * s, 2.33, -0.18]], 0.064, 0.064, 4, oak);
  }
  for (let k = 0; k < 4; k++) {
    const x = (k % 2) * 0.85 - 0.425, y = 1.876 - Math.floor(k / 2) * 0.578;
    p.box(x, y, -0.16, 0.774, 0.54, 0.07, k === 3 ? iron : brass);
    if (k !== 3) p.panel(x, y, -0.12, 0.727, 0.496, postcard(k), ROOM);
    p.box(x, y + 0.24, -0.074, 0.058, 0.095, 0.046, brass);
  }
  for (let k = 0; k < 3; k++) {
    const x = -0.32 + k * 0.32, h = 0.084 + (k % 2) * 0.042;
    p.box(x, 0.956 + h / 2, 0.21, 0.286, h, 0.26, cream)
      .box(x, 0.966 + h, 0.21, 0.29, 0.016, 0.267, [aqua, coral, gold][k])
      .panel(x, 0.67, 0.22, 0.324, 0.229, postcard(2 - k));
  }
  p.box(0, 0.687, 0.18, 1.11, 0.308, 0.065, teal).box(0, 0.535, 0.204, 1.16, 0.05, 0.105, brass);
  return p;
}

function atole() {
  const p = new Piece();
  // An offset market umbrella. The crown, vent and fluted skirt share a mast.
  p.pipe([[0.81, 0.94, -0.29], [0.81, 2.31, -0.29], [0, 2.67, 0], [0, 2.91, 0]], 0.035, 0.03, 6, iron)
    .ball(0, 2.92, 0, 0.077, 7, 4, gold);
  const edge = (k: number, h: number): Point => {
    const a = k * Math.PI / 5;
    return [1.44 * Math.cos(a), h, 1.1 * Math.sin(a)];
  };
  for (let k = 0; k < 10; k++) {
    const color = k % 2 ? 0xd23b28 : 0xffa722, a = edge(k, 2.29), b = edge(k + 1, 2.29);
    fold(p, color, [0, 2.83, 0], a, b);
    fold(p, color, a, b, [(a[0] + b[0]) / 2, 2.105, (a[2] + b[2]) / 2]);
    p.pipe([[0, 2.79, 0], a], 0.017, 0.012, 3, cream);
  }
  p.pipe([[0, 2.55, 0.54], [0, 2.07, 0.54]], 0.009, 0.009, 4, iron)
    .ball(0, 2.03, 0.54, 0.077, 6, 4, 0xffdc86, LAMP)
    .lathe(0, 0, [[0.4, 2.725], [0.04, 2.89]], 10, 0x99223b)
    .box(0, 0.5, 0, 1.9, 0.84, 0.735, 0x923324)
    .box(0, 0.91, 0, 2.045, 0.09, 0.86, 0xd4d4c2, CAT.METAL)
    .box(0, 0.22, 0, 1.93, 0.17, 0.757, cream);
  for (const x of [-0.79, 0.79]) p.box(x, 0.061, 0, 0.13, 0.122, 0.67, iron);
  for (let k = -5; k <= 5; k++)
    p.disc(0.17 * k, 0.222, 0.384, 0.079, 4, k % 2 ? aqua : berry, 0);
  // A glazed olla de barro, a metal stockpot and a stack of enamel cups.
  p.lathe(-0.408, 0, [[0.195, 0.954], [0.302, 1.106], [0.294, 1.21], [0.223, 1.32], [0.25, 1.366]], 12, 0xc45931)
    .lathe(-0.408, 0, [[0.306, 1.124], [0.301, 1.193]], 12, cream)
    .lathe(-0.408, 0, [[0.242, 1.32], [0.258, 1.371], [0.216, 1.371], [0.217, 1.321]], 12, 0x783522)
    .lathe(-0.408, 0, [[0.22, 1.336], [0, 1.336]], 12, 0xfcc982)
    .lathe(0.38, 0, [[0.21, 0.955], [0.25, 1.01], [0.25, 1.32], [0.273, 1.35], [0.233, 1.35], [0.228, 1.31]], 12, 0xb8bfbc, CAT.METAL)
    .lathe(0.38, 0, [[0.235, 1.322], [0, 1.322]], 12, 0xb17545);
  for (const s of [-1, 1]) {
    const x = -0.408 + s * 0.246;
    p.pipe([[x, 1.297, 0], [x + s * 0.108, 1.33, 0], [x + s * 0.114, 1.22, 0], [x, 1.16, 0]], 0.027, 0.027, 5, 0x81391d)
      .box(0.38 + s * 0.29, 1.25, 0, 0.125, 0.048, 0.129, iron);
  }
  for (let k = 0; k < 4; k++) {
    const y = 0.955 + k * 0.066;
    p.lathe(0.818, 0.22, [[0.068, y], [0.083, y + 0.145]], 8, cream)
      .lathe(0.818, 0.22, [[0.085, y + 0.125], [0.087, y + 0.154], [0, y + 0.154]], 8, aqua);
  }
  // The bookseller's crate and the paper stack under the served cup are fixed.
  p.box(1.43, 0.325, 0.24, 0.73, 0.65, 0.56, oak)
    .panel(1.43, 0.424, 0.527, 0.72, 0.183, label(10))
    .box(1.43, 0.917, 0.24, 0.62, 0.044, 0.37, teal)
    .box(1.43, 0.949, 0.24, 0.55, 0.02, 0.35, cream);
  for (let k = 0; k < 6; k++) p.box(1.13 + k * 0.12, 0.774, 0.24, 0.106, 0.247, 0.31, [aqua, coral, cream, gold][k % 4]);
  return p;
}

function textiles() {
  const p = new Piece();
  p.box(0, 0.472, 0, 1.91, 0.94, 0.73, navy)
    .box(0, 0.923, 0, 2.038, 0.066, 0.86, oak)
    .box(0, 2.302, 0, 2.31, 0.064, 1.52, navy, 0, 0, 0.145)
    .box(0, 2.148, 0.747, 2.32, 0.116, 0.064, aqua)
    .box(0, 2.094, 0.749, 2.32, 0.033, 0.072, gold);
  for (const s of [-1, 1]) {
    p.box(0.947 * s, 1.653, -0.319, 0.059, 1.468, 0.063, iron)
      .pipe([[0.947 * s, 1.76, -0.319], [0.947 * s, 2.2, 0.725]], 0.029, 0.029, 4, iron);
    // Hanging samples frame the seller without hiding their face.
    const x = s * 0.706;
    p.box(x, 1.91, -0.307, 0.405, 0.896, 0.03, s === 1 ? aqua : berry);
    for (const y of [1.54, 2.17]) p.box(x, y, -0.286, 0.406, 0.048, 0.022, gold);
    p.disc(x, 1.85, -0.28, 0.18, 4, cream, 0).disc(x, 1.85, -0.273, 0.096, 4, coral, 0);
    for (let j = -2; j <= 2; j++) p.pipe([[x + j * 0.08, 1.48, -0.307], [x + j * 0.08, 1.38, -0.3]], 0.011, 0.018, 4, cream);
  }
  for (let j = 0; j < 5; j++) {
    const x = -0.79 + j * 0.172, h = 1.37 + 0.17 * (j % 2);
    p.lathe(x, 0.098, [[0.086, 0.956], [0.086, h], [0.033, h]], 8, [gold, aqua, cream, coral, navy][j])
      .lathe(x, 0.098, [[0.032, h - 0.01], [0.032, h + 0.047], [0, h + 0.047]], 6, oak);
  }
  p.box(0.5, 1.008, 0.073, 0.76, 0.105, 0.562, aqua);
  for (let j = 0; j < 8; j++) {
    const x = (j - 3.5) * 0.239;
    fold(p, [coral, cream, aqua, gold][j % 4], [x - 0.115, 2.083, 0.75], [x + 0.115, 2.083, 0.75], [x, 1.934, 0.75]);
  }
  return p;
}

function cat(color: number) {
  const p = new Piece().ball(0, 0.186, 0, 0.129, 8, 5, color, 0, 1.43).ball(0, 0.379, 0.052, 0.134, 9, 6, color);
  for (const s of [-1, 1]) {
    p.pipe(
      [
        [s * 0.077, 0.443, 0.057],
        [s * 0.109, 0.565, 0.058],
      ],
      0.061,
      0.006,
      5,
      color,
    )
      .disc(s * 0.056, 0.396, 0.178, 0.022, 8, 0xffda67, 0)
      .disc(s * 0.056, 0.396, 0.182, 0.01, 5, iron, 0)
      .ball(s * 0.065, 0.047, 0.105, 0.055, 6, 4, cream)
      .pipe([[s * 0.026, 0.349, 0.184], [s * 0.159, 0.333, 0.155]], 0.004, 0.002, 3, cream);
  }
  p.lathe(0, 0, [[0.126, 0.25], [0.116, 0.29]], 8, color === iron ? coral : aqua);
  p.ball(0, 0.35, 0.185, 0.017, 5, 4, coral).pipe(
    [
      [0, 0.05, -0.09],
      [0.16, 0.04, -0.17],
      [0.28, 0.13, -0.17],
      [0.3, 0.27, -0.135],
      [0.25, 0.31, -0.102],
    ],
    0.034,
    0.018,
    6,
    color,
  );
  return p;
}

// Mounts are local to each stall. Keep the before and after artwork on the
// same frame, high above the cats and off to the side of the hanging rug.
export const signs = [
  { x: 0, y: 0.658, z: 0.389, width: 1.57 },
  { x: 0, y: 2.53, z: 0.113, width: 1.69 },
  { x: 0, y: 0.594, z: 0.403, width: 1.79 },
  { x: -0.394, y: 0.634, z: 0.401, width: 1.04 },
];

export function standModels(models: Map<string, Piece>) {
  [balloons, postcards, atole, textiles].forEach((create, i) => {
    const { width } = signs[i];
    for (const done of [0, 1]) {
      const height = width * 0.244;
      const board = new Piece()
        .box(0, 0, 0, width + 0.04, height + 0.04, 0.05, i === 1 ? oak : brass)
        .panel(0, 0, 0.03, width, height, label(i * 2 + done), ROOM);
      if (i === 0 && done) {
        for (const side of [-1, 1]) {
          const tie: Point = [0.53, 0.52, -0.26];
          fold(board, coral, tie, [0.53 + 0.17 * side, 0.63, -0.23], [0.53 + 0.16 * side, 0.48, -0.23]);
          fold(board, berry, tie, [0.53 + 0.07 * side, 0.35, -0.17], [0.53 + 0.14 * side, 0.38, -0.17]);
        }
        board.ball(0.53, 0.52, -0.25, 0.05, 6, 4, gold);
      }
      models.set("board" + i + done, board);
    }
    models.set("cart" + i, create());
  });
  const ax = new Piece();
  ax.ball(0, 0, 0, 0.477, 16, 10, 0xff7489, 0, 0.8)
    .ball(0, -0.39, -0.05, 0.24, 10, 6, coral, 0, 1.15)
    .ball(0, -0.36, 0.084, 0.169, 9, 5, 0xffb4ac);
  for (const s of [-1, 1]) {
    ax.ball(s * 0.2, 0.005, 0.415, 0.053, 7, 5, 0x392338)
      .ball(s * 0.186, 0.023, 0.46, 0.016, 5, 3, cream)
      .ball(s * 0.285, -0.07, 0.355, 0.061, 8, 4, coral, 0, 0.51)
      .ball(s * 0.306, -0.224, 0.097, 0.082, 7, 4, 0xff8290);
    for (let j = -1; j <= 1; j++)
      ax.pipe(
        [
          [s * 0.34, j * 0.116, -0.02],
          [s * 0.65, j * 0.325, 0.052],
        ],
        0.058,
        0.111,
        7,
        coral,
      ).ball(s * 0.65, j * 0.325, 0.052, 0.11, 7, 4, 0xe23a65);
  }
  ax.pipe(
    [
      [-0.094, -0.055, 0.466],
      [0, -0.096, 0.47],
      [0.094, -0.055, 0.466],
    ],
    0.014,
    0.014,
    5,
    iron,
  );
  models.set("axolotl", ax);
  models.set(
    "ribbon",
    new Piece().pipe(
      [
        [0, 0, 0],
        [0.041, 0.18, -0.03],
        [-0.045, 0.43, 0],
        [0.032, 0.78, 0.04],
        [0, 1, 0],
      ],
      0.019,
      0.01,
      5,
      0xffcf77,
    ),
  );
  models.set("card", new Piece().panel(0, 0, 0, 0.727, 0.496, postcard(3), ROOM));
  models.set("tabby", cat(0xd27634));
  models.set("black", cat(iron));
  models.set(
    "cup",
    new Piece()
      .lathe(
        0,
        0,
        [
          [0.07, 0],
          [0.105, 0.245],
          [0, 0.245],
        ],
        10,
        0xd96c39,
      )
      .lathe(
        0,
        0,
        [
          [0.104, 0.17],
          [0.107, 0.205],
        ],
        10,
        cream,
      )
      .lathe(
        0,
        0,
        [
          [0.094, 0.248],
          [0, 0.248],
        ],
        10,
        0xe1af75,
      ),
  );

  models.set(
    "ladle",
    new Piece()
      .lathe(0, 0, [[0, -0.086], [0.071, -0.051], [0.088, 0], [0, 0]], 9, 0xbfc9c9, CAT.METAL)
      .pipe([[0.049, -0.051, 0], [0.252, 0.334, -0.115]], 0.014, 0.024, 5, oak)
      .lathe(0, 0, [[0.079, 0.003], [0, 0.003]], 9, 0xffcf77),
  );
  models.set(
    "bundle",
    new Piece()
      .box(0, 0.093, 0, 0.716, 0.186, 0.456, coral)
      .box(0, 0.204, 0, 0.66, 0.061, 0.441, gold)
      .box(-0.15, 0.133, 0, 0.064, 0.276, 0.46, cream),
  );
  const rug = new Piece()
    .box(0, -0.013, -0.09, 0.713, 0.031, 0.21, coral)
    .box(0, -0.25, 0, 0.713, 0.503, 0.048, coral);
  for (let j = 0; j < 7; j++) rug.box(0, -0.033 - j * 0.07, 0.027, 0.715, j % 3 ? 0.012 : 0.043, 0.01, j % 3 ? cream : gold);
  for (let k = -1; k <= 1; k++) {
    rug.disc(k * 0.235, -0.25, 0.038, 0.11, 4, teal, 0)
      .disc(k * 0.235, -0.25, 0.041, 0.064, 4, cream, 0);
  }
  for (let k = -4; k <= 4; k++)
    rug.pipe([[k * 0.08, -0.498, 0], [k * 0.08, -0.592, 0.02]], 0.011, 0.018, 4, cream);
  models.set("rug", rug);
  models.set(
    "bulb",
    new Piece()
      .pipe(
        [
          [0, 0.262, 0],
          [0, 0.04, 0],
        ],
        0.01,
        0.01,
        4,
        iron,
      )
      .lathe(
        0,
        0,
        [
          [0.129, -0.016],
          [0.043, 0.085],
          [0, 0.085],
        ],
        9,
        brass,
      )
      .ball(0, -0.033, 0, 0.071, 6, 4, 0xffdc86, LAMP),
  );
}
