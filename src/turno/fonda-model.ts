import { CAT, Kit } from "../world/furniture-models";

// One opaque mesh, in metres. +Z faces the rider. The two painted panels
// fit over the valance and enamel counter in a separate shared texture.
const red = 0x94202a, gold = 0xe3a940, cream = 0xffe9c6, jade = 0x155450;
const iron = 0x3a3835, tin = 0xc5c2b4, wood = 0xa55933, dark = 0x532921;
const { METAL, TRIM, WARM, LEAF } = CAT;

function cart(p: Kit) {
  // Folded steel legs and service counter, with a low shelf behind the cook.
  for (const x of [-1.47, 1.47]) {
    for (const z of [-.58, .59]) {
      p.box(x, 1.38, z, .049, 2.76, .049, tin, METAL)
        .box(x, .038, z, .085, .076, .085, iron, TRIM);
    }
    p.box(x, .55, 0, .049, .72, 1.18, jade, METAL);
    p.box(x, 2.23, 0, .048, .049, 1.25, tin, METAL);
    p.pipe([[x, 1.85, .59], [x, 2.41, .95]], .018, .018, 5, tin, METAL);
  }
  p.box(0, .50, .416, 2.94, .74, .60, jade, METAL)
    .box(0, .50, .717, 2.68, .618, .025, gold)
    .box(0, .88, .424, 3.12, .075, .732, tin, METAL)
    .box(0, .505, -.572, 2.92, .745, .072, jade)
    .box(0, .87, -.54, 2.99, .085, .213, wood)
    .box(0, .16, .717, 2.97, .052, .026, tin, METAL);
  // The back canvas keeps out the morning breeze and silhouettes the wave.
  p.box(0, 1.338, -.592, 2.9, .924, .026, 0xf4dba3)
    .box(0, 1.796, -.592, 2.91, .034, .042, wood)
    .box(0, 1.154, -.575, 2.9, .52, .015, jade)
    .box(0, 1.407, -.565, 2.9, .018, .016, gold);
  for (const h of [1.62, 1.69]) p.box(0, h, -.574, 2.9, .022, .012, red);
  for (const u of [-1.407, 1.407]) {
    for (const y of [.25, .49, .73]) p.disc(u, y, .729, .027, 6, gold, METAL);
  }
  // Enamel coffee cups on the drop shelf.
  for (let i = 0; i < 5; i++) {
    const x = .61 + i*.148, h = .98 + (i%2)*.073;
    p.lathe(x, -.50, [[.046, .91], [.055, h], [.045, h + .006], [0, h - .018]], 7, i%2 ? red : cream, METAL);
  }
}

function awning(p: Kit) {
  // Rolled shelter cloth with slim seams and scalloped, ochre-bound hems.
  p.box(0, 2.978, .064, 3.6, .06, 1.90, red, TRIM, 0, .142)
    .box(0, 2.421, .975, 3.60, .905, .056, red, TRIM);
  for (const u of [-1.766, 1.766]) {
    p.box(u, 2.575, .058, .045, .751, 1.84, red, TRIM, 0, .142)
      .box(u, 2.211, .03, .051, .037, 1.86, gold, TRIM, 0, .142);
  }
  for (let i = 0; i < 10; i++) {
    const u = (i - 4.5)*.36;
    p.box(u, 3.011, .071, .013, .015, 1.9, 0xb9483c, TRIM, 0, .142);
    p.disc(u, 2.028, .972, .178, 14, gold, TRIM)
      .disc(u, 2.033, .976, .166, 14, red, TRIM);
  }
  // A string of bulbs above the cook. The tiny hot surfaces illuminate
  // themselves, without adding point lights or a second lighting pass.
  for (const x of [-1.24, -.77, .77, 1.24]) {
    const h = 1.713 + Math.abs(x)*.073;
    p.pipe([[x, 3.01, -.24], [x, h, -.24]], .008, .008, 4, iron);
    p.ball(x, h, -.24, .052, 6, 4, 0xffdb96, WARM, 1.27);
  }
}

function breakfast(p: Kit) {
  // Two ribbed vitroleros. Leave room above the agua for a ladle.
  for (let i = 0; i < 2; i++) {
    const x = -1.237 + i*.339, z = .406;
    p.lathe(x, z, [[.125, .918], [.151, .966], [.151, 1.249], [.12, 1.31], [.119, 1.353], [0, 1.353]],
      11, i ? 0x8f1243 : 0xffb72b, CAT.GLASS)
      .lathe(x, z, [[.126, 1.332], [.132, 1.369], [0, 1.381]], 11, i ? cream : red, TRIM)
      .pipe([[x+.03, 1.36, z], [x+.086, 1.483, z]], .013, .019, 5, cream);
    for (const y of [.985, 1.13, 1.238]) p.lathe(x, z, [[.156, y], [.155, y+.015]], 11, i ? 0xc45574 : 0xffdb75);
  }
  // A cazuela of salsa roja and a smaller pot of café de olla.
  p.box(-.179, .951, .411, .851, .07, .46, iron, METAL);
  p.lathe(-.348, .402, [[.128, .983], [.22, 1.104], [.23, 1.14], [.202, 1.143], [.192, 1.113], [0, 1.11]], 14, wood, TRIM)
    .lathe(-.348, .402, [[.2, 1.119], [0, 1.119]], 14, 0xc63614, CAT.GLASS)
    .pipe([[-.331, 1.111, .387], [-.354, 1.164, .212], [-.343, 1.12, .154]], .022, .015, 5, dark);
  for (const s of [-1, 1]) p.box(-.348 + s*.239, 1.088, .402, .087, .042, .082, wood);
  p.lathe(.075, .455, [[.121, .98], [.149, 1.018], [.145, 1.259], [.15, 1.278], [.13, 1.287], [.118, 1.235], [0, 1.23]], 11, tin, METAL)
    .lathe(.075, .455, [[.13, 1.238], [0, 1.238]], 11, dark)
    .box(.264, 1.183, .455, .125, .034, .061, iron, TRIM);
  for (let i = 0; i < 3; i++) {
    const x = .046 + .14*i;
    p.lathe(x, .694, [[.049, .916], [.052, 1.07], [.016, 1.09], [.007, 1.154], [0, 1.157]], 7,
      [0xe66022, 0x729943, cream][i], TRIM);
  }
  // Conchas with contrasting sugar crusts on two enamel trays.
  for (let t = 0; t < 2; t++) {
    const h = .953 + t*.215;
    p.box(.888, h, .427, .931, .055, .501, wood)
      .box(.888, h+.028, .427, .92, .017, .503, cream);
    for (let i = 0; i < 8; i++) {
      const x = .565 + (i%4)*.217, z = i<4 ? .314 : .551;
      p.ball(x, h+.075, z, .102, 7, 4, 0xdf8d34, 0, .522)
        .ball(x, h+.098, z, .087, 7, 3, [cream, 0x904a32, 0xf98c98][(i+t)%3], 0, .456);
    }
  }
  for (const x of [.433, 1.342]) p.box(x, 1.054, .406, .029, .229, .36, wood);
}

function flowers(p: Kit) {
  // Bougainvillea and yellow flowers flank the near side of the counter.
  const x = 1.4, z = .897;
  p.lathe(x, z, [[.153, 0], [.222, .359], [.245, .368], [.245, .422], [.205, .422], [0, .393]], 11, 0xa85336)
    .lathe(x, z, [[.221, .334], [.225, .35]], 11, cream);
  for (let i = 0; i < 13; i++) {
    const a = i*2.4, r = .092 + i*.013;
    const u = x + Math.sin(a)*r, v = z + Math.cos(a)*r, y = .864 - i*.024;
    p.pipe([[x, .395, z], [u, y, v]], .014, .008, 4, 0x426d31, LEAF)
      .ball(u, y-.105, v, .085, 6, 3, i%2 ? 0x6f9327 : 0x276539, LEAF, .98);
    const petals = [0xffb300, 0xff2758, 0xff5b99][i%3];
    for (let k = 0; k < 4; k++) {
      const a = i + k*Math.PI/2;
      p.ball(u + .04*Math.cos(a), y + .036*Math.sin(a), v, .049, 5, 3, petals, WARM);
    }
    p.ball(u, y, v+.04, .027, 5, 3, 0xffdb4c, WARM);
  }
}

export function fondaGeometry() {
  const p = new Kit();
  cart(p);
  awning(p);
  breakfast(p);
  flowers(p);
  return p.geometry();
}
