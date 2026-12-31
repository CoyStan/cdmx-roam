// Metres, local origin at pavement level, street face towards +Z.
// scatterStreetLife(context) installs the pack. Individual factories return
// indexed Kit geometry for use in the same batch or with streetLifeMaterial().
import { BatchedMesh, Color, DoubleSide, Matrix4, Vector3, type BufferGeometry } from "three";
import { CAT, Kit } from "../../world/furniture-models";
import { furnitureMaterial, halos, jets } from "../../world/furniture-material";
import type { V2BuildContext, V2PropPlacement } from "../types";

const steel = 0xb9c8ce, ink = 0x202831, ivory = 0xfff4dc, red = 0xe52532, orange = 0xff671b;
const { METAL, WARM, LEAF, GLASS } = CAT;
const { sin, cos, PI } = Math;
type Point = [number, number, number];

// Single sheets for cloth, lettering, tyres and glazing. Use the same packed
// normal and gamma-2 tone attributes as Kit so all the solids share one draw.
class StreetKit extends Kit {
  private color = new Color();
  face(hex: number, cat: number, a: Point, b: Point, c: Point, d?: Point) {
    const start = this.pos.length / 3;
    const n = new Vector3().subVectors(new Vector3(...b), new Vector3(...a))
      .cross(new Vector3().subVectors(new Vector3(...c), new Vector3(...a))).setLength(127);
    const rgb = this.color.setHex(hex).toArray().map(v => Math.round(255 * Math.sqrt(v)));
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.tone.push(...rgb, cat);
    }
    this.idx.push(start, start + 1, start + 2);
    if (d) this.idx.push(start, start + 2, start + 3);
  }
  panel(x: number, y: number, z: number, w: number, h: number, color: number, cat = 0) {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2;
    this.face(color, cat, [l, b, z], [r, b, z], [r, t, z], [l, t, z]);
  }
  // Each continuous vertical stroke is one quad, no font or texture loads.
  label(word: string, x: number, y: number, z: number, width: number, height: number, color = ivory, cat: number = WARM) {
    const dx = width / (word.length * 6 - 1), dy = height / 7;
    [...word].forEach((letter, i) => {
      if (letter === " ") return;
      font[letter].forEach((bits, col) => {
        for (let row = 0; row < 7; row++) {
          if (!(bits & (1 << row))) continue;
          const first = row;
          while (bits & (1 << (row + 1))) row++;
          this.panel(x - width / 2 + (i * 6 + col + .5) * dx, y + (3 - (first + row) / 2) * dy,
            z, dx, (row - first + 1) * dy, color, cat);
        }
      });
    });
  }
}

// Column masks with bit zero at the cap height.
const font: Record<string, number[]> = {
  A: [126, 9, 9, 9, 126], B: [127, 73, 73, 73, 54], C: [62, 65, 65, 65, 34], D: [127, 65, 65, 34, 28],
  E: [127, 73, 73, 73, 65], F: [127, 9, 9, 9, 1], G: [62, 65, 73, 73, 122], H: [127, 8, 8, 8, 127],
  I: [65, 65, 127, 65, 65], L: [127, 64, 64, 64, 64], M: [127, 2, 12, 2, 127], N: [127, 4, 8, 16, 127],
  O: [62, 65, 65, 65, 62], P: [127, 9, 9, 9, 6], R: [127, 9, 25, 41, 70], S: [38, 73, 73, 73, 50],
  T: [1, 1, 127, 1, 1], U: [63, 64, 64, 64, 63], V: [31, 32, 64, 32, 31], Y: [3, 4, 120, 4, 3], Z: [97, 81, 73, 69, 67],
  "1":[0, 66, 127, 64, 0], "7":[1, 113, 9, 5, 3],
};

export function streetLifeMaterial() {
  const m = furnitureMaterial();
  m.side = DoubleSide;
  // Hash only the glass. It stays in the opaque batch without sorting panes.
  m.alphaHash = true;
  const dressFurniture = m.onBeforeCompile;
  m.onBeforeCompile = (s, renderer) => {
    dressFurniture.call(m, s, renderer);
    s.fragmentShader = s.fragmentShader.replace("#include <alphahash_fragment>", `
      if (vCat == ${GLASS}.) {
        diffuseColor.a = .24;
        #include <alphahash_fragment>
      }`);
  };
  m.customProgramCacheKey = () => "cdmx-street-life";
  return m;
}

export function createTacoStand() {
  const k = new StreetKit();
  for (const x of [-1.32, 1.32]) for (const z of [-.89, .65])
    k.box(x, 1.2, z, .045, 2.4, .045, steel, METAL);
  // Pitched lona and cut valance.
  for (let i = 0; i < 11; i++) {
    const l = -1.54 + i * .28, r = l + .28, color = i % 2 ? ivory : red;
    for (const z of [-1.12, .91]) {
      k.face(color, 0, [l, 2.38, z], [r, 2.38, z], [r, 2.77, -.1], [l, 2.77, -.1]);
      k.panel(l + .14, 2.31, z, .28, .14, color);
      k.face(color, 0, [l, 2.24, z], [l+.14, 2.18, z], [r, 2.24, z]);
    }
  }
  k.box(0, .48, .14, 2.56, .94, .82, 0x809399, METAL)
    .box(0, .99, .14, 2.73, .09, .99, steel, METAL);
  k.panel(0, .56, .557, 2.46, .52, 0xa51b1a);
  k.label("TACOS", 0, .56, .565, 1.44, .29);
  // Radiant grill, layered adobo, pineapple and its spiky crown.
  k.box(.86, 1.47, -.21, .55, .83, .11, ink, METAL)
    .panel(.86, 1.47, -.14, .42, .74, 0xff5812, WARM);
  k.lathe(.86, .17, [[.27, 1.04], [.29, 1.1], [0, 1.1]], 8, steel, METAL)
    .pipe([[.86, 1.1, .17], [.86, 2.1, .17]], .018, .018, 4, steel, METAL);
  const radii = [.095, .145, .162, .217, .242, .21, .13];
  for (let i = 0; i < 6; i++)
    k.lathe(.86, .17, [[radii[i], 1.14+i*.115], [radii[i+1], 1.14+(i+1)*.115]], 7,
      [0xcb4013, 0xff8422, 0xe25112][i%3], WARM);
  k.lathe(.86, .17, [[.087, 1.83], [.123, 1.94], [.075, 2.04], [0, 2.04]], 6, 0xffc838, WARM);
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3;
    k.face(0x517d32, LEAF, [.8, 2.02, .17], [.92, 2.02, .17], [.86+.16*cos(a), 2.19, .17+.16*sin(a)]);
  }
  for (const x of [-.95, -.17]) {
    k.box(x, .52, 1.03, .4, .085, .4, red);
    for (const a of [-1, 1]) for (const b of [-1, 1])
      k.pipe([[x+a*.18, 0, 1.03+b*.18], [x+a*.13, .49, 1.03+b*.13]], .033, .04, 3, red);
  }
  for (const [x, c] of [[-.88, 0x66a631], [-.55, 0xdf3821], [-.22, ivory]])
    k.lathe(x, .38, [[.087, 1.03], [.12, 1.16], [0, 1.16]], 5, c);
  k.pipe([[-.45, 2.56, .45], [-.45, 2.09, .45]], .012, .012, 3, ink)
    .ball(-.45, 2.05, .45, .09, 6, 3, 0xffd690, WARM, 1.28);
  return k.geometry();
}

export function createNewsstand() {
  const k = new StreetKit(), green = 0x115440, edge = 0x288364;
  k.box(0, 1.13, -.16, 2.2, 2.26, 1.1, green, METAL)
    .box(0, .14, -.11, 2.28, .28, 1.25, 0x173b33, METAL);
  // Rolled sheet roof, with end caps and brass edging.
  const arc = (x: number, i: number): Point => [x, 2.23+.46*sin(i*PI/10), -.86*cos(i*PI/10)];
  for (let i = 0; i < 10; i++) {
    k.face(i%2 ? green : 0x19694f, METAL, arc(-1.24, i), arc(1.24, i), arc(1.24, i+1), arc(-1.24, i+1));
    for (const x of [-1.24, 1.24]) k.face(green, METAL, [x, 2.23, 0], arc(x, i), arc(x, i+1));
  }
  k.box(0, 2.23, 0, 2.49, .07, 1.74, 0xc79952, METAL)
    .box(0, 2.08, .75, 2.45, .26, .16, green, METAL)
    .box(0, 1.943, .73, 2.27, .028, .1, 0xffdf9c, WARM);
  k.label("REVISTAS", 0, 2.08, .836, 1.58, .16);
  k.panel(0, 1.12, .4, 2.1, 1.65, 0x0d2a27);
  const covers = [0xf55336, 0x1593b8, 0xebbf26, 0x9e315e, 0xfcf4de, 0x36649e, 0x5eb573];
  for (let row = 0; row < 4; row++) {
    const y = .51 + row*.4;
    k.box(0, y-.18, .54, 2.13, .055, .32, edge, METAL);
    for (let i = 0; i < 8; i++) {
      const x = (i-3.5)*.253, n = (i+row*3)%7;
      k.panel(x, y, .58, .229, .34, covers[n]);
      k.panel(x, y+.107, .588, .19, .05, n===4 ? ink : ivory);
      k.panel(x+(i%2 ? .028 : -.026), y-.036, .588, .112, .135, covers[(n+3)%7]);
      k.panel(x, y-.127, .59, .18, .012, ivory);
    }
  }
  for (const x of [-1.075, 1.075]) k.box(x, 1.09, .47, .08, 1.8, .2, edge, METAL);
  return k.geometry();
}

const stations = {
  Insurgentes: ["INSURGENTES", 0xe74b91],
  "Bellas Artes": ["BELLAS ARTES", 0x0874bb],
  "Zócalo": ["ZOCALO", 0x0874bb],
  Polanco: ["POLANCO", 0xf17823],
  "Coyoacán": ["COYOACAN", 0x939a31],
  Universidad: ["UNIVERSIDAD", 0x939a31],
  Chilpancingo: ["CHILPANCINGO", 0x98643e],
} as const;
export type MetroStation = keyof typeof stations;

// Original geometric station tiles, paired with the orange Metro monogram.
// Coordinates below are in the tile's own 16 by 16 grid, Y up.
function stationTile(k: StreetKit, station: MetroStation) {
  const point = (x: number, y: number): Point => [-1.3+(x-8)*.045, 2.75+(y-8)*.045, 1.678];
  const bar = (x: number, y: number, w: number, h: number) =>
    k.panel(...point(x+w/2, y+h/2), w*.045, h*.045, ivory, WARM);
  const tri = (a: number, b: number, c: number, d: number, e: number, f: number) =>
    k.face(ivory, WARM, point(a, b), point(c, d), point(e, f));
  switch (station) {
    case "Insurgentes": // Bell and clapper
      bar(7, 12, 2, 2); bar(5, 5, 6, 7); bar(3, 4, 10, 1); bar(7, 2, 2, 2);
      tri(3, 5, 5, 5, 5, 11); tri(11, 5, 13, 5, 11, 11); break;
    case "Bellas Artes": // Dome over the colonnade
      bar(7, 12, 2, 2); tri(3, 9, 13, 9, 8, 14); bar(2, 8, 12, 1); bar(2, 2, 12, 1);
      for (const x of [3, 6, 9, 12]) bar(x, 3, 1, 5);
      break;
    case "Zócalo": // Flag and stepped plinth
      bar(2, 2, 12, 1); bar(4, 3, 8, 1); bar(6, 4, 4, 1); bar(7, 5, 1, 9);
      bar(8, 10, 3, 4); bar(11, 9, 3, 4); break;
    case "Polanco": // Clock tower
      bar(4, 2, 8, 1); bar(6, 3, 4, 5); bar(4, 8, 8, 1); bar(4, 12, 8, 1);
      bar(4, 9, 1, 3); bar(11, 9, 1, 3); bar(7, 10, 1, 2); bar(8, 10, 2, 1); tri(4, 13, 12, 13, 8, 15); break;
    case "Coyoacán": // Howling coyote
      tri(2, 2, 10, 2, 8, 11); tri(6, 7, 10, 4, 13, 12); tri(7, 8, 6, 14, 10, 10);
      tri(10, 10, 14, 14, 13, 10); tri(2, 2, 1, 8, 5, 4); break;
    case "Universidad": // Open book
      for (const x of [2, 9]) {
        bar(x, 5, 5, 7); tri(x, 5, x+5, 5, x===2 ? 7 : 9, 3);
        tri(x, 12, x+5, 12, x===2 ? 2 : 14, 14);
      }
      bar(7, 2, 2, 1); break;
    case "Chilpancingo": // Wasp with paired triangular wings
      bar(6, 4, 4, 2); bar(6, 7, 4, 2); bar(7, 10, 2, 2);
      tri(6, 3, 10, 3, 8, 1); tri(5, 6, 1, 12, 5, 10); tri(11, 6, 15, 12, 11, 10);
      tri(7, 12, 5, 15, 8, 12); tri(8, 12, 11, 15, 9, 12); break;
  }
}

export function createMetroEntrance(station: MetroStation) {
  const k = new StreetKit(), [name, line] = stations[station];
  // A short flight rises from the pavement to a dark landing. No terrain cut.
  for (let i = 0; i < 5; i++) {
    const h = .095*(i+1), z = 1.65-i*.31;
    k.box(.23, h/2, z, 2.04, h, .31, 0x858d94)
      .panel(.23, h-.015, z+.157, 2, .027, 0xf7bb35);
  }
  k.box(.23, .235, -.78, 2.04, .47, 2.07, 0x454c57)
    .box(.23, 1.49, -1.75, 2.07, 2.12, .14, 0x161d27)
    .box(.23, 2.67, 0, 2.72, .3, 3.92, ink, METAL)
    .box(.23, 2.85, 0, 2.75, .09, 3.96, line, WARM)
    .box(.23, 2.498, 1.21, 1.78, .045, .1, ivory, WARM);
  k.label(name, .23, 2.67, 1.968, Math.min(2.42, name.length*.22), .205);
  if (station==="Zócalo" || station==="Coyoacán") {
    const x = .23 + (station==="Zócalo" ? -1.5 : 2.5)*.22;
    k.face(ivory, WARM, [x-.026, 2.785, 1.968], [x+.01, 2.812, 1.968], [x+.05, 2.812, 1.968]);
  }
  for (const x of [-.83, 1.29]) {
    k.box(x, .44, -.01, .13, .88, 3.68, 0x686d72)
      .box(x, 1.67, -1.63, .14, 1.75, .14, steel, METAL)
      .box(x, 1.67, 1.44, .12, 1.75, .12, steel, METAL)
      .pipe([[x, .86, 1.8], [x, 1.32, .26], [x, 1.32, -1.65]], .04, .04, 6, steel, METAL);
  }
  k.box(-1.3, 1.26, 1.56, .165, 2.52, .165, ink, METAL)
    .box(-1.3, 2.75, 1.56, .82, .82, .21, line, WARM)
    .box(-1.3, 3.61, 1.56, .82, .82, .21, orange, WARM);
  stationTile(k, station);
  for (let i = 0; i < 3; i++) {
    const x = -1.61+i*.216;
    k.panel(x+.047, 3.6, 1.678, .094, .49, ivory, WARM);
    k.panel(x+.1, 3.855, 1.678, .17, .06, ivory, WARM);
    k.face(ivory, WARM, [x+.093, 3.825, 1.678], [x+.216, 3.68, 1.678], [x+.185, 3.825, 1.678]);
  }
  k.panel(-1.005, 3.535, 1.678, .084, .36, ivory, WARM);
  return k.geometry();
}

export function createMetrobusShelter(route: "Reforma" | "Insurgentes" = "Reforma") {
  const k = new StreetKit(), crimson = 0x9c1230;
  k.box(0, 2.76, 0, 5.85, .2, 1.85, crimson, METAL)
    .box(0, 2.59, .82, 5.84, .31, .18, crimson, METAL)
    .box(0, 2.648, .32, 4.9, .025, .16, ivory, WARM);
  k.label(route==="Reforma" ? "MB  L7 REFORMA" : "MB  L1 INSURGENTES", 0, 2.59, .919, 4.46, .214);
  for (const x of [-2.7, -.9, .9, 2.7]) {
    k.box(x, 1.34, -.68, .105, 2.68, .14, crimson, METAL)
      .pipe([[x, 2.11, -.68], [x, 2.62, .58]], .086, .05, 4, crimson, METAL);
  }
  for (const x of [-1.8, 0, 1.8]) {
    k.panel(x, 1.34, -.68, 1.71, 2.34, 0x89c9dd, GLASS);
    k.panel(x, 1.22, -.662, 1.71, .11, red, WARM);
    k.panel(x, 1.22, -.698, 1.71, .11, red, WARM);
  }
  for (const x of [-1.9, .25]) k.box(x, .23, -.16, .095, .46, .38, steel, METAL);
  k.box(-.825, .49, -.16, 3, .085, .45, steel, METAL)
    .box(1.81, 1.5, -.53, 1.05, 1.72, .12, ink, METAL);
  k.panel(1.81, 1.5, -.46, .94, 1.61, ivory, WARM);
  k.label(route==="Reforma" ? "L7" : "L1", 1.81, 2.06, -.45, .53, .26, crimson, 0);
  k.panel(1.56, 1.32, -.45, .045, .99, crimson);
  for (let i = 0; i < 6; i++) {
    k.disc(1.56, .86+i*.183, -.44, .048, 6, ink, 0);
    k.panel(1.92, .86+i*.183, -.44, .42-(i%3)*.076, .03, ink);
  }
  return k.geometry();
}

// A low-poly hoop in the bike's own plane, with an open centre.
function wheel(k: StreetKit, x: number, y: number, z: number, r: number, angle: number) {
  const at = (i: number, radius: number): Point => {
    const a = i*PI/6, dx = cos(a)*radius;
    return [x+dx*cos(angle), y+sin(a)*radius, z-dx*sin(angle)];
  };
  for (let i = 0; i < 12; i++)
    k.face(ink, 0, at(i, r), at(i+1, r), at(i+1, r-.045), at(i, r-.045));
  for (let i = 0; i < 6; i+=2) {
    const [a, b] = [at(i, r-.04), at(i+6, r-.04)];
    k.face(steel, METAL, a, b, [x+.014*cos(angle), y+.012, z-.014*sin(angle)]);
  }
}

export function createEcobiciStation() {
  const k = new StreetKit(), angle = 1.05;
  k.box(0, .045, -.65, 4.15, .09, .22, steel, METAL);
  for (const x of [-1.62, -.54, .54, 1.62]) {
    const p = (along: number, h: number, side=0): Point =>
      [x+along*cos(angle)+side*sin(angle), h, -along*sin(angle)+side*cos(angle)];
    k.box(...p(.75, .35), .15, .63, .15, ink, METAL);
    const [dx, dy, dz] = p(.75, .59);
    k.panel(dx, dy, dz+.078, .14, .09, red);
    for (const along of [-.53, .53]) wheel(k, ...p(along, .33), .33, angle);
    k.pipe([p(-.53, .33), p(-.17, .74), p(-.05, .3), p(-.53, .33)], .028, .028, 3, red, METAL)
      .pipe([p(-.05, .3), p(.38, .75), p(.53, .33)], .052, .027, 3, red, METAL)
      .pipe([p(-.17, .74), p(-.205, .89)], .023, .023, 3, steel, METAL)
      .box(...p(-.205, .91), .23, .065, .16, ink, 0, angle)
      .pipe([p(.38, .75), p(.34, 1.01)], .025, .025, 3, ink)
      .pipe([p(.34, 1.01, -.26), p(.34, 1.01, .26)], .028, .028, 3, ink)
      .box(...p(.556, .806), .28, .18, .33, red, METAL, angle);
    for (const s of [-.043, .043])
      k.face(red, METAL, p(-.81, .47, s), p(-.57, .68, s), p(-.27, .55, s), p(-.53, .4, s));
  }
  return k.geometry();
}

export function createTamalesCart() {
  const k = new StreetKit(), enamel = 0x147f78;
  for (const z of [-.42, .42]) wheel(k, -.36, .33, z, .33, 0);
  k.box(0, .61, 0, 1.36, .6, .77, enamel, METAL)
    .box(0, .94, 0, 1.46, .075, .87, steel, METAL)
    .box(.56, .17, 0, .07, .34, .07, ink, METAL)
    .pipe([[-.36, .33, -.45], [-.36, .33, .45]], .036, .036, 5, steel, METAL);
  k.panel(.14, .63, .394, .96, .36, 0xa83026);
  k.label("TAMALES", .14, .63, .403, .86, .17);
  // Lidded vaporera, two handles, basket of corn and a clip-on lamp.
  k.lathe(-.32, 0, [[.275, .975], [.295, 1.44], [.31, 1.46], [.31, 1.49], [0, 1.54]], 10, steel, METAL)
    .lathe(-.32, 0, [[.058, 1.54], [.058, 1.59], [0, 1.59]], 6, ink);
  for (const s of [-1, 1]) {
    k.box(-.32, 1.37, s*.316, .17, .038, .105, ink)
      .pipe([[.63, .81, s*.32], [.92, 1, s*.32]], .027, .027, 4, steel, METAL);
  }
  k.pipe([[.92, 1, -.32], [.92, 1, .32]], .031, .031, 4, ink)
    .lathe(.34, .03, [[.185, .97], [.24, 1.18], [0, 1.18]], 8, 0xb66a2e);
  for (let i = 0; i < 5; i++) {
    const a = i*2*PI/5, x = .34+.12*cos(a), z = .03+.12*sin(a);
    k.pipe([[x, 1.16, z], [x+.044*cos(a), 1.31+.055*(i%2), z+.044*sin(a)]], .057, .021, 5, 0xffca36);
    k.face(0x68a346, LEAF, [x-.05, 1.16, z], [x+.05, 1.16, z], [x+.14*cos(a), 1.36, z+.14*sin(a)]);
  }
  k.pipe([[.62, .96, -.32], [.62, 1.93, -.32], [.18, 1.93, -.32], [.18, 1.8, -.32]], .022, .022, 4, ink)
    .lathe(.18, -.32, [[.145, 1.76], [.046, 1.84], [0, 1.84]], 7, red, METAL)
    .ball(.18, 1.73, -.32, .078, 6, 3, 0xffce8c, WARM);
  return k.geometry();
}

export function createFlowerPlanter() {
  const k = new StreetKit();
  k.lathe(0, 0, [[.28, 0], [.29, .09], [.405, .49], [.44, .51], [.44, .61], [.374, .61]], 12, 0xbc5b38)
    .lathe(0, 0, [[.375, .6], [0, .6]], 12, 0x482b24)
    .lathe(0, 0, [[.36, .32], [.372, .36]], 12, 0xf6be71);
  // Overlapping lanceolate leaves, some trailing over the terracotta rim.
  for (let i = 0; i < 24; i++) {
    const a = i*2.4, x = cos(a), z = sin(a), r = .31+.08*(i%4);
    const base: Point = [.1*x, .58, .1*z], tip: Point = [r*x, 1.44-r*1.5, r*z];
    const l: Point = [.29*x-.09*z, .85, .29*z+.09*x], b: Point = [.29*x+.09*z, .85, .29*z-.09*x];
    k.face(i%2 ? 0x397243 : 0x669739, LEAF, base, l, tip);
    k.face(0x488640, LEAF, base, tip, b);
  }
  for (let i = 0; i < 12; i++) {
    const a = i*2.4, r = .095+.023*i, x = r*cos(a), z = r*sin(a), h = 1.07+.085*sin(i*4);
    k.pipe([[x, .62, z], [x, h, z]], .013, .01, 3, 0x427637, LEAF)
      .ball(x, h, z, .099, 5, 3, [0xf24466, 0xff9314, 0xffca30][i%3], LEAF, .84);
  }
  return k.geometry();
}

export const streetLifeFactories = {
  tacos: createTacoStand,
  revistas: createNewsstand,
  ecobici: createEcobiciStation,
  tamales: createTamalesCart,
  planter: createFlowerPlanter,
  metrobusReforma: () => createMetrobusShelter("Reforma"),
  metrobusInsurgentes: () => createMetrobusShelter("Insurgentes"),
  metroInsurgentes: () => createMetroEntrance("Insurgentes"),
  metroBellasArtes: () => createMetroEntrance("Bellas Artes"),
  metroZocalo: () => createMetroEntrance("Zócalo"),
  metroPolanco: () => createMetroEntrance("Polanco"),
  metroCoyoacan: () => createMetroEntrance("Coyoacán"),
  metroUniversidad: () => createMetroEntrance("Universidad"),
  metroChilpancingo: () => createMetroEntrance("Chilpancingo"),
};

export type StreetLifeKind = keyof typeof streetLifeFactories;
export interface StreetLifePlacement extends V2PropPlacement {
  kind: StreetLifeKind;
  district?: string;
}

const site = (district: string, kind: StreetLifeKind, lat: number, lon: number, heading: number): StreetLifePlacement =>
  ({ district, kind, lat, lon, heading });

// WGS84 street anchors from the local OSM extract, adjusted onto clear pavement
// in the city bake. These are scenic placements, not a directory of vendors.
export const STREET_LIFE_PLACEMENTS: readonly StreetLifePlacement[] = [
  site("Reforma", "metrobusReforma", 19.4263948, -99.168592, 3.602), // Avenida Paseo de la Reforma
  site("Reforma", "metrobusReforma", 19.4245702, -99.1724689, 3.6), // Avenida Paseo de la Reforma
  site("Reforma", "metrobusReforma", 19.4291227, -99.1628099, 3.6), // Avenida Paseo de la Reforma
  site("Reforma", "ecobici", 19.4264851, -99.1679823, 2.586), // Avenida Paseo de la Reforma
  site("Reforma", "planter", 19.4266568, -99.1690016, -2.676), // Avenida Paseo de la Reforma
  site("Reforma", "planter", 19.4281471, -99.1656771, 0.46), // Avenida Paseo de la Reforma
  site("Reforma", "tacos", 19.4254554, -99.1665821, 0.462), // Calle Hamburgo
  site("Reforma", "revistas", 19.4277407, -99.1678204, 3.35), // Avenida Paseo de la Reforma
  site("Reforma", "tamales", 19.4266839, -99.1694017, 0.465), // Avenida Paseo de la Reforma

  site("Roma", "metroInsurgentes", 19.4238435, -99.1634007, -1.976), // Glorieta de los Insurgentes
  site("Roma", "metrobusInsurgentes", 19.4165764, -99.1652009, 1.28), // Avenida Insurgentes Sur
  site("Roma", "ecobici", 19.4188616, -99.1571327, -2.936), // Avenida Álvaro Obregón
  site("Roma", "planter", 19.4188797, -99.1558848, 3.331), // Avenida Álvaro Obregón
  site("Roma", "planter", 19.4168022, -99.1593236, -2.931), // Calle Guanajuato
  site("Roma", "tacos", 19.418699, -99.1567612, 3.348), // Avenida Álvaro Obregón
  site("Roma", "revistas", 19.4193313, -99.1551228, 0.18), // Avenida Álvaro Obregón
  site("Roma", "tamales", 19.4180126, -99.1584758, 1.786), // Calle Córdoba

  site("Condesa", "metroChilpancingo", 19.4060479, -99.168176, 1.619), // Avenida Baja California
  site("Condesa", "metrobusInsurgentes", 19.4133066, -99.1662582, 1.28), // Avenida Insurgentes Sur
  site("Condesa", "ecobici", 19.4112923, -99.1698113, 2.843), // Calle Michoacán
  site("Condesa", "planter", 19.4118704, -99.1698017, 5.985), // Calle Michoacán
  site("Condesa", "tacos", 19.4115994, -99.1715259, 0.013), // Calle Michoacán
  site("Condesa", "revistas", 19.4114458, -99.1712877, 4.277), // Avenida Amsterdam
  site("Condesa", "tamales", 19.4115, -99.1712306, 3.12), // Calle Michoacán

  site("Centro", "metroBellasArtes", 19.4360372, -99.1420175, 2.989), // Paseo Peatonal Ángela Peralta
  site("Centro", "metroZocalo", 19.4321936, -99.1326499, -0.144), // Plaza de la Constitución
  site("Centro", "ecobici", 19.4337293, -99.1350999, -1.7), // Calle de la Palma
  site("Centro", "tacos", 19.4327538, -99.1350237, 6.145),
  site("Centro", "revistas", 19.4321486, -99.1343855, 0.864), // Calle 5 de Febrero
  site("Centro", "tamales", 19.435861, -99.1404723, 4.575), // Avenida Lázaro Cárdenas

  site("Polanco", "metroPolanco", 19.4337654, -99.1913773, 6.185), // Avenida Horacio
  site("Polanco", "planter", 19.4312092, -99.1916821, 0.71), // Calle Isaac Newton
  site("Polanco", "ecobici", 19.4359694, -99.1915297, 1.46), // Calle Temístocles
  site("Polanco", "tacos", 19.4337112, -99.1908438, 6.216), // Avenida Horacio
  site("Polanco", "revistas", 19.4316066, -99.1906914, 6.261), // Avenida Presidente Masaryk

  site("Coyoacán", "metroCoyoacan", 19.3614233, -99.1710115, 2.71), // Avenida Universidad
  site("Coyoacán", "ecobici", 19.3617213, -99.1714116, 2.241), // Privada José Martín Mendalde
  site("Coyoacán", "tacos", 19.3482537, -99.1633053, 4.478), // Calle Felipe Carrillo Puerto
  site("Coyoacán", "tamales", 19.3488589, -99.1618097, 4.463), // Calle Caballocalco
  site("Coyoacán", "planter", 19.3469259, -99.163953, -0.274), // Calle San Gregorio

  site("WTC", "metrobusInsurgentes", 19.3933174, -99.1727642, 1.27), // Avenida Insurgentes Sur
  site("WTC", "ecobici", 19.3939226, -99.171583, 6.053), // Calle Luz Saviñón
  site("WTC", "revistas", 19.394871, -99.1729071, 6.052), // Calle Montecito
  site("WTC", "tamales", 19.3927213, -99.1731643, 2.916), // Calle Filadelfia

  site("UNAM", "metroUniversidad", 19.3238476, -99.1742026, -1.65), // Avenida Doctor Antonio Delfín Madrigal
  site("UNAM", "tacos", 19.3247057, -99.1747551, 4.592), // Calle Escolar
  site("UNAM", "tamales", 19.3238838, -99.1757172, 4.176), // Circuito de la Investigación Científica
  site("UNAM", "revistas", 19.3246606, -99.1737453, 1.471), // Avenida Doctor Antonio Delfín Madrigal
];

// All effect positions are local to their model. Swarm shaders take world
// positions, so transform these once with the same matrix as the solid.
const effects: Partial<Record<StreetLifeKind, Point>> = {
  tacos: [-.45, 2.05, .45],
  revistas: [0, 1.94, .74],
  tamales: [.18, 1.73, -.32],
  metrobusReforma: [0, 2.59, .94],
  metrobusInsurgentes: [0, 2.59, .94],
};

/**
 * Add the whole pack or any subset to the game. A single BatchedMesh holds
 * the opaque models, with one shared halo draw and one steam draw. Both use
 * the city clock directly. Call dispose() before replacing the layout.
 */
export function scatterStreetLife(context: V2BuildContext, placements: readonly StreetLifePlacement[] = STREET_LIFE_PLACEMENTS) {
  const { scene } = context.game;
  const models = new Map<StreetLifeKind, BufferGeometry>();
  let vertices = 0, indices = 0;
  for (const { kind } of placements) {
    if (models.has(kind)) continue;
    const geometry = streetLifeFactories[kind]();
    models.set(kind, geometry);
    vertices += geometry.getAttribute("position").count;
    indices += geometry.getIndex()!.count;
  }
  const count = Math.max(placements.length, 1);
  const batch = new BatchedMesh(count, vertices, indices, streetLifeMaterial());
  batch.name = "CDMX street life";
  batch.castShadow = batch.receiveShadow = true;
  batch.sortObjects = false;
  batch.visible = placements.length > 0;
  const ids = new Map<StreetLifeKind, number>();
  for (const [kind, geometry] of models) {
    ids.set(kind, batch.addGeometry(geometry));
    geometry.dispose();
  }

  const glow = halos(count), steam = jets(count);
  const matrix = new Matrix4(), stretch = new Vector3();
  const instances = placements.map(({ kind, lat, lon, heading = 0, scale = 1 }) => {
    const { x, z } = context.project(lat, lon);
    const id = batch.addInstance(ids.get(kind)!);
    matrix.makeRotationY(heading).scale(stretch.setScalar(scale)).setPosition(x, context.elevation(x, z), z);
    batch.setMatrixAt(id, matrix);
    const light = effects[kind] ?? (kind.startsWith("metro") ? [-1.3, 3.61, 1.68] as const : null);
    const lamp = light && new Vector3(...light).applyMatrix4(matrix);
    const pot = kind === "tamales" ? new Vector3(-.32, 1.54, 0).applyMatrix4(matrix) : null;
    return { id, x, z, lamp, pot, scale, size: (kind === "tacos" ? 1.32 : .86) * scale };
  });

  // A static installation works on its own. The V2 system loop also prunes
  // distant instances and steam when the camera moves or quality changes.
  function refresh(cx: number, cz: number, radius: number) {
    glow.begin();
    steam.begin();
    for (const { id, x, z, lamp, pot, size, scale } of instances) {
      const d2 = (x-cx)**2 + (z-cz)**2;
      const visible = d2 < radius*radius;
      batch.setVisibleAt(id, visible);
      if (!visible) continue;
      if (lamp) glow.push(lamp.x, lamp.y, lamp.z, size, 1, .56, .23, 4);
      if (pot && (radius === Infinity || d2 < 80*80))
        steam.push(pot.x, pot.y, pot.z, 1, .23*scale, 0, .23*scale, .84*scale);
    }
    glow.end();
    steam.end();
  }
  refresh(0, 0, Infinity);
  scene.add(batch, glow.mesh, steam.mesh);
  let cx = Infinity, cz = Infinity, radius = 0;
  return {
    name: "streetLife",
    batch,
    update() {
      const { camera, quality } = context.game;
      const { x, z } = camera.position;
      if ((x-cx)**2 + (z-cz)**2 < 16 && radius === quality.propRadius) return;
      cx = x;
      cz = z;
      radius = quality.propRadius;
      refresh(cx, cz, radius);
    },
    dispose() {
      scene.remove(batch, glow.mesh, steam.mesh);
      batch.dispose();
      batch.material.dispose();
      for (const swarm of [glow, steam]) {
        swarm.mesh.geometry.dispose();
        swarm.mesh.material.dispose();
      }
    },
  };
}
