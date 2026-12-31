import { CAT, Kit } from "../../world/furniture-models";
import { CAFE_HOOKS, CAFE_TABLE } from "./site";

const green = 0x146055, pine = 0x0c3d38, teal = 0x137e70;
const maize = 0xf9ab2a, ivory = 0xffedc7, red = 0xba4122, clay = 0xb95531;
const brass = 0xe5a44e, wood = 0x9b4a29, chocolate = 0x56261a, iron = 0x302922;
const { TRIM, GOLD, LEAF, WARM, GLASS, METAL } = CAT;

function joinery(p: Kit) {
  // The centre door, shop window and service hatch share one painted
  // wood frame. The wall stays behind the backs of all three openings.
  p.box(0, 1.44, .054, 6.4, 2.88, .102, pine);
  for (const [x,w] of [[-3.132,.136],[-.789,.159],[.27,.226],[3.136,.13]]) {
    p.box(x, 1.337, .142, w, 2.674, .284, green, TRIM)
      .box(x, 1.363, .294, w*.64, 2.61, .026, teal, TRIM)
      .box(x, .126, .162, w+.022, .252, .324, pine, TRIM);
  }
  p.box(0, 2.517, .152, 6.4, .431, .296, green, TRIM)
    .box(0, 2.317, .175, 6.42, .074, .365, pine, TRIM)
    .box(0, 2.277, .322, 6.42, .026, .074, maize);

  // Tiled breast wall and the ledge on the left. The projecting sill
  // is shallow enough for somebody to work at the table in front.
  p.box(-1.966, .358, .19, 2.206, .716, .19, pine)
    .box(-1.966, .742, .263, 2.296, .078, .422, ivory, TRIM)
    .box(-1.966, .686, .413, 2.254, .031, .057, red);
  for (const x of [-2.366, -1.098]) p.box(x, 1.518, .146, .057, 1.531, .071, green, TRIM);
  p.box(-1.966, 1.918, .148, 2.204, .052, .082, teal, TRIM)
    .box(-1.966, 1.689, .242, 2.223, .113, .243, wood, TRIM)
    .box(-1.966, 1.638, .362, 2.208, .021, .031, brass, GOLD);

  // A narrow painted door, kick plate and a curved pull handle.
  p.box(-.276, 1.122, .122, .868, 2.244, .038, teal)
    .box(-.276, .357, .183, .866, .714, .132, green, TRIM)
    .box(-.276, .369, .255, .694, .511, .027, pine)
    .box(-.276, .372, .27, .622, .452, .021, teal, TRIM)
    .box(-.276, .062, .249, .856, .108, .048, brass, GOLD)
    .box(-.276, .029, .207, 1.03, .058, .463, 0xbaa98b)
    .box(-.276, .752, .198, .856, .076, .137, green, TRIM)
    .box(-.276, 1.918, .188, .856, .056, .086, green, TRIM);
  for (const x of [-.655,.105]) p.box(x, 1.51, .197, .109, 1.54, .113, green, TRIM);
  p.pipe([[.103,.905,.242],[.103,.917,.353],[.103,1.202,.353],[.103,1.217,.242]], .019,.019,7,brass,GOLD);

  // Counter with a stone worktop, bread shelf and chalkboard.
  p.box(1.727, .435, .419, 2.698, .87, .687, pine)
    .box(1.727, .884, .478, 2.831, .092, .792, ivory, TRIM)
    .box(1.727, .854, .866, 2.827, .028, .031, clay)
    .box(1.727, .058, .433, 2.772, .116, .72, green)
    .box(1.727, 1.692, .34, 2.68, .113, .493, wood, TRIM)
    .box(1.727, 1.643, .583, 2.68, .022, .04, brass, GOLD)
    .box(2.352, 2.005, .301, 1.005, .647, .104, chocolate, TRIM);
  for (const x of [.41, 3.04]) {
    p.box(x, 1.592, .466, .067, 1.334, .083, green, TRIM)
      .box(x, 1.461, .292, .062, .437, .054, green, TRIM, 0, -.85);
  }
}

function canopy(p: Kit) {
  // Narrow enamel cap below the tower's existing concrete ledge.
  p.box(0, 3.326, .21, 6.402, .974, .414, pine)
    .box(0, 3.82, .247, 6.48, .064, .524, red, TRIM)
    .box(0, 2.86, .237, 6.48, .062, .495, red, TRIM);
  for (const x of [-3.16, 3.16]) p.box(x, 3.33, .416, .037, .927, .04, maize);
  // Scallops alternate along the woven awning. Two bent stays leave
  // all of Vera's workspace and the pedestrian lane free.
  const width = 6.46/17;
  for (let i = -8; i <= 8; i++) {
    const color = i%2 ? ivory : maize, x = i*width;
    p.box(x, 2.726, .694, width, .039, 1.326, color, TRIM, 0, .282)
      .box(x, 2.449, 1.321, width, .223, .048, color, TRIM)
      .disc(x, 2.381, 1.347, width*.5, 18, pine, TRIM)
      .disc(x, 2.383, 1.35, width*.468, 18, color, TRIM)
      .disc(x, 2.382, 1.294, width*.5, 14, color, TRIM, -1);
  }
  p.box(0, 2.56, 1.345, 6.47, .035, .052, pine);
  for (const x of [-3.095, 3.095]) {
    p.pipe([[x,2.021,.28],[x,2.038,.454],[x,2.486,1.18],[x,2.486,1.313]],.021,.022,6,green,METAL);
    p.box(x, 2.692, .71, .043, .058, 1.268, green, METAL, 0, .282);
  }
  // Round, two-sided hanging blade visible from approaching traffic.
  p.box(2.945, 3.637, 1.27, .069, .059, 1.768, pine, METAL)
    .box(2.945, 3.366, .445, .13, .638, .06, pine, METAL)
    .pipe([[2.945,3.218,.47],[2.945,3.612,1.141]], .023, .023, 6, pine, METAL)
    .pipe([[2.904,3.048,1.714],[2.986,3.048,1.714]], .37, .37, 28, red, TRIM);
  for (const z of [1.564,1.864]) p.box(2.945, 3.497, z, .024, .226, .033, brass, GOLD);
}

// The rectangular table and the pot remain solid at street distance.
// Keep the centre of the top bare apart from the worn painter's board.
function bench(p: Kit) {
  const { x, y, z } = CAFE_TABLE;
  p.box(x, y-.046, z, 1.44, .079, .807, wood, TRIM)
    .box(x, y-.011, z, .852, .016, .648, 0xc08d59, TRIM)
    .box(x, .65, z, 1.34, .126, .705, red, TRIM);
  for (const side of [-1,1]) {
    for (const end of [-1,1]) {
      const px = x+side*.607, pz = z+end*.297;
      p.box(px, .34, pz, .079, .68, .079, green, TRIM)
        .box(px, .041, pz, .097, .082, .097, iron);
    }
    p.box(x+side*.607, .212, z, .052, .065, .54, green, TRIM);
  }
  p.box(x, .199, z, 1.214, .05, .066, green, TRIM)
    .box(x, .668, z+.36, .436, .083, .024, clay)
    .disc(x, .665, z+.383, .027, 8, brass, GOLD);
  p.lathe(3.02,1.097, [[.161,0],[.222,.293],[.245,.295],[.245,.37],[.196,.37],[.196,.337],[0,.337]], 12, clay)
    .lathe(3.02,1.097, [[.246,.317],[.246,.337]],12,ivory,TRIM);
}

function pegs(p: Kit) {
  for (const { x, y, z } of Object.values(CAFE_HOOKS)) {
    const start = z-.24;
    p.box(x, y+.084, start, .067, .159, .054, chocolate)
      .pipe([[x,y+.067,start],[x,y-.012,start+.04],[x,y-.012,z-.024],
        [x,y-.012,z+.027],[x,y+.009,z+.049],[x,y+.039,z+.051]],
        .012, .012, 8, brass, GOLD)
      .ball(x, y+.04, z+.051, .019, 8, 4, maize, GOLD);
  }
}

function lamps(p: Kit) {
  for (const x of [-2.72,-1.365,.798,1.475]) {
    p.box(x, 2.497, .349, .018, .65, .018, iron)
      .lathe(x, .349, [[.146,2.037],[.151,2.06],[.047,2.154],[.034,2.192],[0,2.192]], 10, red, TRIM)
      .lathe(x, .349, [[.148,2.03],[.149,2.048]], 10, brass, GOLD)
      .ball(x, 2.026, .349, .068, 7, 4, 0xffcd7c, WARM, 1.13);
  }
}

function tools(p: Kit) {
  const {x,y,z} = CAFE_TABLE;
  // Enamel pot of used brushes. Three little wells of pigment line
  // the right edge. The pad stays free for the player's own cup.
  const px = x-.535, pz = z-.093;
  p.lathe(px,pz, [[.052,y-.005],[.062,y+.146],[.071,y+.158],[.061,y+.162],[.05,y+.142],[0,y+.133]], 10, ivory, TRIM)
    .lathe(px,pz, [[.071,y+.146],[.072,y+.158]], 10, teal, TRIM);
  for (let i = -2; i <= 2; i++) {
    const u = px+i*.043, v = pz+.048*Math.cos(i*3), h = y+.273+Math.sin(i*2)*.044;
    p.pipe([[px+.012*i,y+.125,pz],[u,h,v]], .0064,.0068,5,wood)
      .pipe([[u,h,v],[u+i*.005,h+.031,v]], .008,.007,5,brass,METAL)
      .pipe([[u+i*.005,h+.031,v],[u+i*.011,h+.071,v]], .012,.004,5,i%2 ? red : pine);
  }
  for (let i = -1; i <= 1; i++) {
    const u = x+.546, v = z+i*.156;
    p.lathe(u,v, [[.042,y-.006],[.062,y+.034],[.057,y+.041],[.048,y+.033]], 9, ivory,TRIM)
      .lathe(u,v, [[.052,y+.035],[0,y+.035]], 9,[red,teal,maize][i+1],GLASS);
  }
  for (let i = 0; i < 3; i++) p.box(x-.534, y+.006+i*.013, z+.211, .17,.014,.196, i===1 ? green : ivory, TRIM,.082*i);
}

export const OLLA = { x: 2.39, y: 1.286, z: .646 };
function atole(p: Kit) {
  const { x, y, z } = OLLA;
  p.lathe(x,z, [[.148,.93],[.205,1.028],[.213,1.16],[.163,1.267],[.194,y],[.19,y+.022],[.164,y+.022],[.153,y]], 16, 0x984321, GLASS)
    .lathe(x,z, [[.157,y+.001],[0,y+.001]], 16, 0xe8a66b, TRIM)
    .lathe(x,z, [[.196,y],[.195,y+.022]], 16, 0xeb8031, TRIM)
    .lathe(x,z, [[.209,1.073],[.211,1.091]],16,ivory,TRIM)
    .pipe([[x+.041,y,z],[x+.146,y+.244,z-.05]],.012,.019,6,chocolate);
  for (const side of [-1,1]) p.pipe([[x+.169*side,1.218,z],[x+.248*side,1.233,z],
    [x+.265*side,1.15,z],[x+.193*side,1.124,z]],.024,.027,6,clay,TRIM);
  // Cinnamon, vanilla and chocolate sit under the lamp by the order rail.
  for (let i = 0; i < 3; i++) {
    const u = .67+i*.255, h = 1.7485;
    p.lathe(u, .358, [[.079,h],[.084,h+.119],[.067,h+.167],[0,h+.167]], 9,
      [0xa74216,0xefaf5d,0x5f231b][i], GLASS)
      .lathe(u, .358, [[.077,h+.165],[.076,h+.197],[0,h+.197]], 9, ivory, TRIM)
      .box(u,h+.073,.441,.103,.05,.013,ivory);
  }
}

function conchas(p: Kit) {
  // Vera keeps a tray for Don Beto, with scored sugar crusts on top.
  p.box(1.293, .955, .572, 1.18, .049, .491, chocolate, TRIM)
    .box(1.293, .98, .572, 1.16,.013,.478,ivory,TRIM);
  for (let i = 0; i < 8; i++) {
    const x = .889+(i%4)*.269, z = i<4 ? .459 : .692;
    const frosting = [0xffe6b0,0xff8f81,0x8d391f][(i+(i<4?0:1))%3];
    p.ball(x,1.032,z,.111,9,4,0xe68b39,0,.52)
      .ball(x,1.05,z,.099,8,4,frosting,TRIM,.482);
    for (let j = -1; j <= 1; j++) {
      const u = x+j*.046;
      p.pipe([[u-.019,1.069,z+.078],[u+.004,1.102-j*j*.008,z+.016],
        [u+.004,1.093-j*j*.006,z-.047],[u-.017,1.071,z-.075]],.004,.004,4,wood);
    }
  }
}

function plants(p: Kit) {
  // Variegated leaves spilling over the sill on the quiet side.
  p.lathe(-2.852,.276, [[.087,.781],[.125,1.012],[.138,1.021],[.138,1.069],[0,1.069]], 10, clay)
    .lathe(-2.852,.276, [[.14,1.026],[.14,1.045]],10,ivory,TRIM);
  for (let i = 0; i < 11; i++) {
    const u = -2.85+.217*Math.sin(i*2.41), v = .32+.107*Math.cos(i*2.41);
    const h = 1.344-i*.026;
    p.pipe([[-2.852,1.06,.276],[u,h,v],[u,h-.087,v+.06]],.013,.008,4,0x48702f,LEAF)
      .ball(u,h-.092,v+.073,.048,5,3,i%2 ? 0x46804a : 0x85a331,LEAF,1.91);
  }
  // Cempasúchil in a clay pot at the street end of the counter.
  for (let i = 0; i < 12; i++) {
    const u = 3.02+.237*Math.sin(i*2.41), v = 1.097+.182*Math.cos(i*2.41);
    const h = .55+.272*(i%5)/4;
    p.pipe([[3.02,.334,1.097],[u,h,v]],.015,.009,4,0x4d7738,LEAF)
      .ball(u,h-.116,v,.078,5,3,i%2 ? 0x3c6729 : 0x729839,LEAF,1.51);
    for (let j = 0; j < 4; j++) p.ball(u+.033*Math.cos(j*1.57),h+.028*Math.sin(j*1.57),v,.05,5,3,
      j%2 ? maize : 0xff7812,TRIM);
  }
}

// Keep the main silhouette, table and pots in the prefix of a single mesh.
// Change only its draw range when the small countertop props become legible.
export function cafeGeometry() {
  const p = new Kit();
  joinery(p);
  canopy(p);
  bench(p);
  lamps(p);
  const street = p.idx.length;
  pegs(p);
  atole(p);
  conchas(p);
  plants(p);
  tools(p);
  return { geometry: p.geometry(), street };
}
