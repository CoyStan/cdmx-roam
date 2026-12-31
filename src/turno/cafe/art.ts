/** Hand-painted slip for Vera’s jarritos. Coordinates are on the 1024 × 384
 * unrolled wall. The white marks are cuts through the pigment to the clay. */
export type Motif = "pan" | "colibri" | "petalo";
type Brush = CanvasRenderingContext2D;
const ivory = "#ffedc8", chalk = "#fff9df", jade = "#0a6259", pine = "#10433e";
const red = "#c63824", gold = "#ffb227", indigo = "#243e78", mint = "#7cdbb6";
const aspect = 138 / 192;

function paint(c: Brush, pigment: string, path: string) {
  c.fillStyle = pigment;
  c.fill(new Path2D(path));
}

function scratch(c: Brush, pigment: string, width: number, path: string) {
  c.strokeStyle = pigment;
  c.lineWidth = width;
  c.stroke(new Path2D(path));
}

function dot(c: Brush, pigment: string, x: number, y: number, rx: number, ry = rx, turn = 0) {
  const spot = new Path2D();
  spot.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  c.fillStyle = pigment;
  c.fill(spot);
}

function spark(c: Brush, pigment: string, x: number, y: number, r: number, turn = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(r / 20, r / 20);
  paint(c, pigment, "M0 -23Q4 -3 19 0Q4 3 0 23Q-4 4 -19 0Q-4 -4 0 -23");
  c.restore();
}

// The two borders start on the same potter’s wheel. Their repeat is
// exactly 1/16 of a revolution, even on a half-resolution thumbnail.
function border(c: Brush, motif: Motif | "blank", lower: boolean) {
  c.save();
  if (lower) { c.translate(0, 384); c.scale(1, -1); }
  const band = motif === "pan" ? pine : motif === "colibri" ? jade : indigo;
  c.fillStyle = motif === "blank" ? jade : band;
  c.fillRect(0, 5, 1024, motif === "blank" ? 5 : 22);
  c.fillStyle = motif === "petalo" ? red : "#cb6824";
  c.fillRect(0, motif === "blank" ? 14 : 30, 1024, 3);
  if (motif !== "blank") for (let i = 0; i < 16; i++) {
    const odd = (i % 2 === 1) !== lower;
    c.save();
    c.translate(32 + 64 * i, 16);
    c.scale(aspect, 1);
    c.rotate([.02, -.03, -.015, .04][i % 4]);
    if (motif === "pan") {
      // The half-sun on Beto’s paper bag, with two ears of wheat.
      paint(c, band, "M-20 5Q0 39 20 5");
      paint(c, odd ? gold : "#f47641", "M-13 -6Q-12 15 0 17Q13 14 14 -6Q0 -1 -13 -6");
      dot(c, ivory, 0, 5, 4.5);
      paint(c, ivory, "M-39 -6Q-23 -8 -17 6Q-34 9 -39 -6M39 -6Q24 -8 18 6Q35 8 39 -6");
    } else if (motif === "colibri") {
      paint(c, band, "M-11 6Q-10 20 0 27Q12 18 12 5");
      paint(c, odd ? "#ddc6ff" : mint, "M0 19Q-15 -1 0 -8Q15 -1 0 19");
      paint(c, ivory, "M-34 4Q-30 -11 -9 0Q-14 11 -34 4M11 0Q29 -11 34 4Q13 10 11 0");
      dot(c, gold, 0, -1, 3);
    } else {
      dot(c, band, 0, 8, 13, 15);
      spark(c, odd ? "#ff99b8" : gold, 0, 5, 13);
      for (const s of [-1, 1]) {
        dot(c, ivory, 22 * s, -2, 4.3);
        dot(c, "#ff99b8", 35 * s, 4, 3.1);
      }
    }
    c.restore();
  }
  c.restore();
}

/** The full band between y=45 and y=339 stays clear for the player. */
export function paintGround(ctx: Brush, motif: Motif | "blank"): void {
  ctx.save();
  ctx.fillStyle = ivory;
  ctx.fillRect(0, 0, 1024, 384);
  border(ctx, motif, false);
  border(ctx, motif, true);
  ctx.restore();
}

function wheat(c: Brush) {
  scratch(c, pine, 5, "M-9 70Q4 51 0 -30");
  paint(c, jade, "M-3 59Q-34 35 -36 -2Q-12 17 -3 59M0 44Q21 19 32 10Q20 42 0 44");
  scratch(c, ivory, 2, "M-10 43L-29 13M7 38L26 20");
  for (let j = 0; j < 4; j++) {
    for (const s of [-1, 1]) {
      c.save();
      c.translate(0, 26 - j * 17 - (s === 1 ? 6 : 0));
      c.scale(s * (1 - j * .08), 1);
      paint(c, j === 2 ? "#d96a20" : "#b94418", "M0 0Q4 -20 23 -27Q19 -6 0 0");
      paint(c, gold, "M2 -3Q5 -17 22 -26Q11 -10 2 -3");
      c.restore();
    }
  }
  paint(c, "#c35222", "M0 -44Q-12 -58 1 -78Q12 -60 0 -44");
  scratch(c, gold, 3, "M-1 -52L0 -67");
}

function bolillo(c: Brush) {
  // A crescent above the first batch, three wisps escaping the score.
  paint(c, "#194963", "M-88 55C-157 -11 -99 -134 0 -116Q-91 -87 -43 -9L-31 20Z");
  paint(c, jade, "M-103 -11Q-105 -74 -43 -99Q-99 -70 -87 -18Z");
  spark(c, red, -30, -87, 11, -.18);
  spark(c, gold, -124, -35, 17);
  dot(c, gold, -82, -63, 5);
  scratch(c, red, 4, "M-18 -51C-34 -71 4 -76 -12 -95M8 -69Q-8 -84 16 -100Q27 -107 19 -121M35 -80Q23 -92 39 -104");
  c.save();
  c.translate(81, 64);
  c.rotate(.9);
  wheat(c);
  c.restore();
  c.save();
  c.rotate(-.49);
  // Dark rolled ends, a caramelised underside and the raised lip of crust.
  paint(c, "#753219", "M-142 -3Q-121 -6 -112 -25C-94 -65 -58 -65 -1 -70Q90 -78 112 -24Q118 -8 135 -6Q145 -5 138 7Q117 13 109 29C89 67 45 72 -8 70C-64 69 -101 59 -113 27Q-118 12 -137 8Q-147 4 -142 -3");
  paint(c, "#c5561d", "M-136 1Q-111 -9 -101 -31C-77 -76 79 -82 105 -22L131 1Q112 9 101 28Q83 76 -37 60Q-99 55 -109 20Z");
  paint(c, "#f18a29", "M-126 1Q-107 -8 -97 -27C-71 -78 82 -72 100 -22L118 -4L101 9C70 56 -36 57 -85 35L-91 30L-103 22Z");
  paint(c, gold, "M-106 -6Q-98 -35 -72 -44Q13 -85 87 -34L102 -17L88 -23Q74 4 54 19L37 12L-41 38Q-88 37 -106 -6");
  paint(c, "#a0411a", "M-110 -2C-69 -5 -76 -33 -47 -32Q-33 -44 -23 -39Q-9 -48 3 -43Q20 -53 39 -37Q58 -44 74 -21Q90 -15 109 -16C75 -8 31 20 -24 15Q-96 15 -110 -2");
  paint(c, "#ffdfa0", "M-99 0L-87 -5Q-71 -7 -59 -19L-47 -18L-33 -29L-21 -27Q-9 -39 14 -32Q39 -32 56 -24L67 -14L89 -15Q25 15 -21 11Q-80 13 -99 0");
  paint(c, chalk, "M-81 0Q-56 2 -49 -10L-44 -9L-20 -22L-26 -11Q-2 -26 10 -21L19 -16L22 -23L58 -15Q30 0 -4 -2L-25 6Z");
  paint(c, "#ffcd69", "M-92 8Q-35 20 25 6Q82 -10 93 -11Q-10 40 -92 8");
  scratch(c, chalk, 3.7, "M-89 -26Q-65 -49 -23 -54M-12 -55L-3 -56M39 -52Q69 -45 82 -32M-75 31Q-62 41 -33 43");
  scratch(c, "#b74d19", 3, "M-95 -6Q-77 -12 -67 -31M-64 15L-49 27M-39 18Q-18 28 -14 42M21 15Q38 24 39 35M55 1Q71 4 77 16M86 -8L95 -3");
  for (const [x,y] of [[-81,-24],[-72,-31],[-63,-35],[-15,-47],[40,-42],[7,27],[16,31],[18,22],[-5,35],[-75,20],[70,-13]])
    dot(c, ivory, x, y, 3.4, 1.9, -.34);
  c.restore();
  paint(c, pine, "M-76 100Q-8 118 33 97Q3 126 -76 100");
  dot(c, red, -26, 121, 5);
}

// Downturned bells and a pair of folded lips, in the purple of the
// jacarandas outside the café. Turn a bell to meet the bird’s beak.
function jacaranda(c: Brush, x: number, y: number, angle: number, scale = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
  paint(c, "#49367a", "M-3 -1Q-8 1 -9 8Q-9 21 -22 26C-31 36 -24 43 -15 42Q-9 56 2 48Q11 57 16 46Q32 45 22 30Q9 24 7 7Q5 0 -3 -1");
  paint(c, "#8360cd", "M-5 2Q-3 22 -19 28L-23 34Q-11 32 -6 41L8 42L15 35L20 37Q3 21 4 2");
  paint(c, "#c4a3ff", "M-2 5C-2 25 -15 29 -14 36L-5 34L-3 42Q5 33 12 37Q-2 24 1 8");
  scratch(c, ivory, 3.3, "M-1 19Q-2 29 2 38");
  dot(c, gold, 1, 41, 4.8);
  c.restore();
}

function cluster(c: Brush) {
  scratch(c, pine, 4.5, "M9 74Q-28 8 12 -60M-4 20Q-14 -7 -23 -15M-4 14Q4 -14 22 -27");
  paint(c, jade, "M-1 54Q-33 53 -41 20Q-19 34 -1 54M-5 43Q20 30 37 40Q17 38 -5 54M1 -34Q-26 -35 -24 -62Q-3 -55 1 -34");
  scratch(c, mint, 2.6, "M-5 -39L-18 -51M-32 32L-14 47");
  jacaranda(c, 11, -61, -.73, .82);
  jacaranda(c, 23, -25, -.18, .91);
  jacaranda(c, -21, -15, .55, .79);
  jacaranda(c, -5, 7, -.15, .99);
  dot(c, gold, -33, -31, 5.3);
  dot(c, red, 30, 56, 4);
}

function colibri(c: Brush) {
  // The same bird that hovers in the last frame on the wall of Foto Roma.
  const blue = "#112f53", blueGreen = "#007a78", bright = "#17b39e", ruby = "#c42143";
  dot(c, gold, 6, -9, 88, 90, -.2);
  paint(c, "#f38527", "M-71 -54Q-5 -140 76 -64L62 -41Q-3 -117 -71 -54");
  // A high back wing and divided tail, each with an unpainted quill.
  paint(c, blue, "M24 -2C-7 -27 -41 -97 -28 -133Q6 -106 25 -69Q30 -89 32 -109Q60 -70 44 -23Z");
  paint(c, blueGreen, "M17 -35Q-19 -95 -22 -117Q4 -99 17 -35M27 -40L33 -89Q48 -57 27 -40");
  paint(c, ivory, "M16 -46Q-8 -78 -12 -104Q14 -64 16 -46");
  paint(c, blue, "M63 23Q83 65 131 108Q101 110 68 84L90 128Q36 109 15 44Z");
  paint(c, blueGreen, "M55 40Q77 85 112 103Q68 85 55 40M43 47Q55 93 75 115Q45 90 43 47");
  scratch(c, ivory, 2.6, "M55 61L97 94M40 73L66 106");
  // The bill, crown, cheek and throat share one sweeping contour.
  paint(c, blue, "M-132 -10L-72 -38C-69 -73 -26 -81 -9 -49Q32 -33 56 -3Q72 24 67 66Q22 72 -11 54Q-51 30 -62 -25L-132 -5Z");
  paint(c, blueGreen, "M-18 0Q30 36 53 27L59 54Q23 47 -18 0");
  scratch(c, mint, 2.7, "M25 26L39 32M36 24L49 28");
  paint(c, bright, "M-67 -36Q-61 -70 -29 -58Q-11 -50 12 -17L-32 0Q-39 -33 -67 -36");
  paint(c, mint, "M-58 -49Q-45 -65 -23 -49Q-41 -55 -58 -49");
  paint(c, ivory, "M-64 -31Q-38 -23 -14 -43Q-17 -18 -40 -15Q-23 20 52 56Q-19 57 -55 -19Z");
  paint(c, ruby, "M-56 -24Q-36 -10 -13 -21Q-16 2 -36 12Q-48 1 -56 -24");
  paint(c, "#fa5661", "M-44 -14L-20 -14L-34 3Z");
  dot(c, chalk, -50, -42, 11, 10);
  dot(c, blue, -51, -42, 7.8);
  dot(c, chalk, -53, -44, 2.7);
  // A calligraphic sweep out to the wingtip, cut back into three vanes.
  paint(c, blue, "M-5 -4C24 -63 85 -72 134 -115Q133 -73 94 -48L126 -60Q116 -23 78 -13L104 -14Q78 27 18 13Q6 11 -5 -4");
  paint(c, bright, "M3 -3Q36 -54 122 -98Q101 -55 31 -26Q69 -37 111 -49Q84 -16 44 -11L86 -7Q51 19 3 -3");
  paint(c, mint, "M7 -4Q53 -49 95 -78L106 -80Q51 -29 7 -4");
  scratch(c, ivory, 3.3, "M25 -12Q62 -26 82 -34M25 -4Q51 2 67 -5M-120 -12L-82 -29");
  dot(c, gold, 11, -3, 5);
  c.save();
  c.translate(-95, 65);
  c.rotate(-.64);
  c.scale(.76, .76);
  cluster(c);
  c.restore();
  jacaranda(c, -134, 43, -2.93, .93);
  spark(c, red, -82, -92, 17);
  spark(c, jade, -20, 92, 13, .2);
  dot(c, "#7350b5", -42, 104, 6);
  dot(c, red, 114, 27, 6);
}

function bow(c: Brush) {
  const dark = "#8f1641", coral = "#ea3527";
  paint(c, dark, "M-6 0L-32 30L-16 27L-12 39L0 7L23 32L24 22L40 22L12 -2");
  paint(c, coral, "M-3 1L-23 25L-15 23L-12 30L0 5L20 25L21 18L32 19L7 -2");
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    paint(c, dark, "M-2 -4C27 -24 46 -25 50 -17Q60 0 48 18Q44 26 3 8");
    paint(c, coral, "M2 0Q38 -23 45 -15Q56 -7 45 15Q42 22 2 4");
    paint(c, dark, "M3 1Q24 -6 31 1Q21 5 3 1");
    dot(c, chalk, 37, -9, 4.1);
    dot(c, chalk, 41, 7, 4.1);
    dot(c, chalk, 24, 6, 3.4);
    c.restore();
  }
  dot(c, dark, 0, 1, 14, 12);
  dot(c, coral, 0, 0, 10, 9);
  dot(c, chalk, 0, -3, 3);
}

function petalo(c: Brush) {
  const seam = "#972056", rose = "#e41e69", pink = "#ff99bc", petal = "#ffabc4", ink = "#271934";
  // Tether, fins and the pointed foil valve. The left hand waves, the tail
  // pokes out beside the right foot just as it does at the Ángel.
  scratch(c, indigo, 4, "M0 113C22 130 45 112 33 104Q21 97 25 115Q32 132 61 119");
  paint(c, seam, "M-6 94L-10 119H12L7 94M14 78Q102 83 102 22C131 46 115 85 89 93Q43 110 14 87");
  paint(c, rose, "M34 87Q96 87 105 35Q129 89 34 95");
  paint(c, pink, "M48 89Q90 82 106 51Q98 79 48 94");
  paint(c, seam, "M-38 18L-73 6Q-89 -1 -84 10Q-97 7 -87 19Q-99 22 -87 28L-45 55M33 27L72 39Q90 38 80 50Q93 56 77 60Q81 73 63 64L29 53");
  paint(c, pink, "M-35 25Q-69 14 -78 8L-71 18L-84 15L-75 23L-83 25L-40 48M32 33L76 43L68 52L79 54L65 55L72 62L32 49");
  dot(c, seam, 0, 48, 51, 62);
  dot(c, pink, 0, 47, 45, 56);
  dot(c, ivory, -3, 55, 31, 39, .15);
  for (const s of [-1, 1]) {
    dot(c, seam, s * 37, 91, 22, 17, -.33 * s);
    dot(c, pink, s * 37, 90, 17, 13, -.33 * s);
    for (const [x, y, turn] of [[91,-95,-.84],[106,-56,-.09],[98,-17,.45]]) {
      c.save();
      c.translate(s * x, y);
      c.rotate(s * turn);
      dot(c, seam, 0, 0, 38, 17.5);
      dot(c, rose, 0, -.5, 34, 13);
      paint(c, pink, "M-27 -1Q2 -10 27 0Q-7 -1 -27 4");
      dot(c, chalk, 12 * s, -3, 6.5, 1.8, -.14);
      c.restore();
    }
  }
  dot(c, seam, 0, -51, 86, 74, -.04);
  dot(c, petal, 0, -53, 80, 68, -.04);
  paint(c, "#fb7eaa", "M-72 -27Q-6 29 74 -27C58 26 -48 33 -72 -27");
  for (const s of [-1,1]) {
    dot(c, ink, s * 39, -49, 12, 14);
    dot(c, chalk, s * 39 - 3, -54, 4.2);
    dot(c, chalk, s * 39 + 4, -43, 2);
    dot(c, "#fb477e", s * 49, -27, 12, 6.7);
    dot(c, "#ffbfbb", s * 50, -29, 4, 2);
  }
  scratch(c, ink, 5.3, "M-20 -33Q-2 -10 20 -34");
  scratch(c, chalk, 7.5, "M-58 -77Q-47 -95 -25 -99");
  dot(c, chalk, -12, -101, 5, 3.9);
  c.save();
  c.translate(-5, 27);
  c.rotate(-.12);
  bow(c);
  c.restore();
  spark(c, gold, -100, 75, 21, -.21);
  spark(c, indigo, 136, 15, 13, .15);
  dot(c, indigo, -78, 100, 5);
  dot(c, gold, 86, 110, 6);
}

function stars(c: Brush) {
  scratch(c, "#347e85", 3.4, "M-23 -37L14 -59L-11 9L29 27L-8 65");
  spark(c, "#d82262", -24, -37, 14);
  spark(c, gold, 14, -59, 16, .1);
  spark(c, indigo, -10, 8, 26, -.25);
  dot(c, ivory, -10, 8, 4);
  dot(c, jade, 28, 27, 7);
  spark(c, red, -8, 65, 14);
}

/** Place the big picture opposite the seam. Between the sprigs and the
 * small mark on the back there is room for a name on either side. */
export function paintEmblem(ctx: Brush, motif: Motif): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.translate(512, 192);
  ctx.scale(aspect, 1);
  const sprig = motif === "pan" ? wheat : motif === "colibri" ? cluster : stars;
  if (motif === "pan") bolillo(ctx);
  else if (motif === "colibri") colibri(ctx);
  else petalo(ctx);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 212, side * -6);
    ctx.scale(side, 1);
    ctx.rotate(side === 1 ? .28 : .46);
    sprig(ctx);
    ctx.restore();
    ctx.save();
    ctx.translate(side * 512 / aspect, 0);
    if (motif === "petalo") {
      ctx.scale(1.35, 1.35);
      bow(ctx);
    } else {
      dot(ctx, motif === "pan" ? red : indigo, 0, 0, 49);
      dot(ctx, ivory, 0, 0, 41);
      dot(ctx, motif === "pan" ? gold : jade, 0, 0, 30);
      spark(ctx, ivory, 0, 0, 22);
    }
    ctx.restore();
    ctx.save();
    ctx.translate(side * (motif === "petalo" ? 590 : 600), 0);
    ctx.scale(side * .83, .83);
    ctx.rotate(.48);
    sprig(ctx);
    ctx.restore();
  }
  ctx.restore();
}
