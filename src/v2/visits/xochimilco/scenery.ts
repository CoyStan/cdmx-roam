import { Model } from "../../landmarks/sur_iconos";

type Point = [number, number, number];
const { sin, cos, PI } = Math;
const paint = 7, sky = 9;
const marigold = 0xffa213, cream = 0xffebbf, pink = 0xeb2167, jade = 0x008876, wood = 0x75422d;

function flowers(k: Model, x: number, y: number, z: number, r: number) {
  k.lathe(x, z, [[r*.68,y],[r,y+r],[r*.92,y+r*1.16],[0,y+r*1.16]], 9, 0xb95831)
    .lathe(x, z, [[r,y+r*.7],[r*1.04,y+r*.94]], 9, cream, paint);
  for (let j = 0; j < 9; j++) {
    const a = j * 2.4, w = r * Math.sqrt(j/9);
    k.ball(x+w*sin(a), y+r*(1.82-.052*j), z+w*cos(a), .45*r, 5, 3, [marigold,cream,pink,0xff5a14][j%4], paint);
  }
}

export function dressBoat(k: Model) {
  // Flowers and the coiled painter on the upturned bow.
  flowers(k, 8.04, .72, 2.64, .26);
  for (let i = 0; i < 4; i++) {
    const points: Point[] = [];
    for (let j = 0; j <= 15; j++) {
      const a = j * PI * 2/15;
      points.push([6.76 + (.16 + i*.04)*cos(a), .81 + .04*sin(a), 3 + (.14 + i*.04)*sin(a)]);
    }
    k.pipe(points, .022, .022, 4, cream);
  }

  // The pole pivots in the extended hand, on the open-water side of the stern.
  const x = 8.14, z = -6.25, skin = 0x9e5432, shirt = 0x109aa0;
  for (const s of [-1,1]) {
    k.pipe([[x,1.53,z],[x+s*.09,1.1,z+.09],[x+s*.2,.73,z+s*.2]], .118, .084, 6, 0x233754);
    k.ball(x+s*.2, .74, z+s*.2+.03, .114, 6, 3, wood, 0, .64);
  }
  k.lathe(x,z,[[.19,1.42],[.24,1.95],[.1,2.04]], 8, shirt)
    .pipe([[x-.17,1.9,z],[x-.21,1.66,z+.14],[x+.04,1.6,z+.22]], .09,.064,6,shirt)
    .pipe([[x+.16,1.9,z],[x+.41,1.76,z],[8.84,1.91,z]], .09,.062,6,shirt)
    .ball(x,2.12,z,.158,7,5,skin,0,1.19)
    .lathe(x,z,[[0,2.22],[.315,2.23],[.32,2.26],[.18,2.28],[.14,2.42],[0,2.43]], 12, 0xf5bd68)
    .lathe(x,z,[[.18,2.28],[.17,2.33]], 12, pink, paint);
}

export function makePole() {
  const k = new Model();
  k.lathe(0,0,[[.037,-1.88],[.033,1.36],[0,1.36]], 7, 0xa56632)
    .lathe(0,0,[[.041,-.21],[.04,.31]], 7, 0xf0b760)
    .ball(0,0,0,.089,6,4,0x9e5432);
  return k.geometry();
}

function horizon(k: Model) {
  // Distant folded silhouettes and a sky gradient enclose the model, including
  // the view from the deck. All surfaces share the landing's only material.
  const n = 80;
  for (let j = 0; j < n; j++) {
    const point = (i: number, r: number, y: number): Point => [r*sin(2*PI*i/n), y, r*cos(2*PI*i/n)];
    const ridge = (i: number, d: number) => {
      const a = i*2*PI/n;
      return point(i, d ? 61 : 48, (d ? 12 : 6) + 2*sin(4*a+d) + 1.8*cos(8*a+3*d) + sin(17*a));
    };
    for (const d of [0,1]) k.face(d ? 0x7b9ca1 : 0x547f73, 11+d,
      point(j, d ? 61 : 48, -1), ridge(j,d), ridge(j+1,d), point(j+1,d ? 61 : 48,-1));
    const a = point(j, 78, 24), b = point(j+1, 78, 24);
    k.face(cream, sky, point(j,78,0), a, b, point(j+1,78,0));
    k.face(cream, sky, a, [0,79,0], b);
  }
}

function market(k: Model, x: number, color: number) {
  const z = -13.2;
  for (const s of [-1,1]) {
    k.box(x+s*1.75,1.97,z,.13,3,.13,wood);
    flowers(k,x+s*1.42,1.37,z+.31,.32);
  }
  k.box(x,.93,z,3.9,.9,1,wood).box(x,1.32,z,4,.12,1.2,cream);
  for (let i = 0; i < 9; i++) {
    const c = i%2 ? cream : color, u = x+(i-4)*.48;
    k.box(u,3.31,z,.48,.1,2.92,c,paint,0,.21)
      .box(u,2.88,z+1.41,.48,.32,.07,c,paint);
  }
}

function lily(k: Model, x: number, z: number, r: number, tone: number) {
  // Each patch drifts as a unit. Its surface code is also the motion phase.
  const phase = 13 + Math.floor(31 * Math.abs(sin(x*54)));
  k.lathe(x,z,[[r,.183],[0,.183]], 9, 0x589439, phase);
  for (let i = 0; i < 7; i++) {
    const a = i * 2*PI/7;
    const tip = (w: number, h: number, d: number): Point => [x+w*r*sin(a+d),.19+h*r,z+w*r*cos(a+d)];
    const p = tip(0,0,0), l = tip(.35,.09,-.48), q = tip(.68,.36,0), b = tip(.35,.09,.48);
    k.face(tone,phase,p,l,q,b);
    k.face(tone,phase,b,q,l,p);
  }
  k.ball(x,.19+r*.17,z,r*.22,5,3,marigold,phase);
}

// A white heron perches on a low branch above the far lily pads.
function heron(k: Model) {
  const x = 8.7, z = 13.29, white = 0xfff9e8, bill = 0xf89c25;
  k.pipe([[x-1,.1,z-.2],[x,.38,z],[x+1,.19,z+.17],[x+1.38,.08,z+.32]],.1,.16,7,wood)
    .pipe([[x+.67,.26,z+.13],[x+1,.48,z+.07],[x+1.2,.61,z+.11]],.06,.015,5,wood);
  for (const s of [-1,1]) {
    const u = x+s*.06, v = z+s*.08;
    k.pipe([[u-.09,.48,v-.02],[u,.48,v],[u+.05,.69,v],[u,.94,v]],.018,.02,5,0x3f4133);
  }
  k.ball(x,1,z,.22,9,5,white,0,.84)
    .pipe([[x,1.04,z],[x+.2,1.06,z],[x+.51,.91,z]],.17,.018,8,0xd6e2df)
    .pipe([[x-.08,.95,z],[x-.24,1.12,z],[x-.2,1.24,z],[x-.09,1.44,z],[x-.12,1.55,z],[x-.22,1.59,z]],
      .1,.05,8,white)
    .ball(x-.23,1.58,z,.096,8,5,white,0,.9)
    .pipe([[x-.28,1.58,z],[x-.59,1.54,z]],.046,.002,6,bill,paint);
  for (const s of [-1,1]) k.ball(x-.26,1.61,z+s*.086,.018,5,3,0x212a31);
}

export function addBanks(k: Model) {
  horizon(k);
  heron(k);
  for (const s of [-1,1]) {
    k.box(0,.02,s*31,80,.7,26,0x517139);
    k.box(s*33,.04,0,14,.71,36,0x5f7837);
    if (s < 0) k.box(0,.13,-17.5,52,.35,1,0x69823e);
  }
  // Back row of shop awnings and a run of cut paper on the landing.
  for (let i = 0; i < 5; i++) market(k, i*7-14, [jade,0xff7330,pink,jade,0xde3e22][i]);
  for (let i = 0; i < 30; i++) {
    const x = i-14.5, t = (i%10+.5)/10, y = 5.56-3.4*t*(1-t);
    const c = [pink,marigold,jade,0xe84825,0x6d56b8][i%5];
    k.box(x,y-.32,-9,.74,.6,.024,c,paint);
    k.disc(x,y-.33,-8.97,.13,6,cream,paint);
    for (const d of [-1,1]) k.disc(x+d*.24,y-.47,-8.97,.082,4,cream,paint);
  }
  // Soft rounded crowns below the landmark's tall ahuejotes, with gaps
  // between the trunks and flowers trailing down the far bank.
  for (let i = 0; i < 56; i++) {
    const a = i*PI/28, x = 32*sin(a)+1.6*cos(13*i), z = 23*cos(a)+2*sin(i);
    const r = 2.1 + .95*sin(i*2.32), h = 3.7+r*1.13+1.6*cos(i*2.5);
    k.pipe([[x,.3,z],[x+.31,h,z]],.33,.15,5,0x665039);
    for (let j = 0; j < 3; j++) {
      const color = i%9 === 4 ? [0x835395,0xb379ab,0xbb98cf] : [0x204e37,0x386337,0x649340];
      k.ball(x+1.41*sin(j*2+i),h+r*.38*(j-1),z+1.4*cos(j*2+i),r,7,4,color[j],0,1.18);
    }
    k.ball(x,1,z,3,6,3,0x365c36,0,.82);
  }
  for (let i = 0; i < 54; i++) {
    const x = i-26.5, z = 16.46 + .66*cos(2.35*i);
    k.ball(x,.77,z,1+.29*sin(i),7,3,i%2 ? 0x385c36 : 0x57853b,0,.83);
    if (i%7 < 4) for (let j = 0; j < 5; j++) {
      const u = x+.34*cos(j*2), y = 1.23+.22*sin(j*2);
      k.pipe([[u-.06,.55,z-.41],[u,y,z-.69]],.027,.018,3,0x578433)
        .ball(u,y,z-.69,.15,5,3,i%7 < 2 ? pink : marigold,paint);
    }
  }
  for (let i = 0; i < 35; i++) {
    lily(k, 7.4 + 9*sin(i*4.2), 11.75 + 1.23*cos(i*2.1), .16+.055*sin(i), i%3 ? 0xff559c : cream);
  }
  for (let i = 0; i < 14; i++) {
    const s = i%2 ? -1 : 1;
    lily(k, 7.5 + s*(2.65+.43*sin(i*8)), 4.6 + i*.37, .18+.055*cos(i), i%3 ? cream : 0xff62b4);
  }
}
