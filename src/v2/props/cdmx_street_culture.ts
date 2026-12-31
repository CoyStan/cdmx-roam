// Metres, Y up, street face +Z. Install with systems.push(createStreetCulture(context)).
import {
  Color, DataTexture, DoubleSide, Float32BufferAttribute, Group, InstancedMesh,
  LinearFilter, LinearMipmapLinearFilter, MathUtils, Matrix4, MeshStandardMaterial,
  SRGBColorSpace, Vector3, type BufferGeometry,
} from "three";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { halos, jets } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";
import type { V2BuildContext, V2PropPlacement } from "../types";

type Kind = "kiosk" | "cart" | "map" | "mural";
interface Placement extends V2PropPlacement {
  district: string;
  kind: Kind;
  heading: number;
}
const site = (district: string, kind: Kind, lat: number, lon: number, heading: number): Placement =>
  ({ district, kind, lat, lon, heading });

// Scenic anchors on the baked sidewalks, paths and plazas. Headings in radians.
export const STREET_CULTURE_PLACEMENTS: readonly Placement[] = [
  site("Centro", "map", 19.4352468, -99.1428728, 0.0), // Alameda Central, Bellas Artes
  site("Centro", "map", 19.4368726, -99.1453304, 2.939), // Alameda Central, Hidalgo
  site("Centro", "map", 19.4350300, -99.1452733, -0.179), // Alameda Central, Juárez
  site("Centro", "kiosk", 19.4340093, -99.1401961, -1.7), // Madero, near Eje Central
  site("Centro", "cart", 19.4322479, -99.1336520, 1.4), // Zócalo
  site("Centro", "cart", 19.4360145, -99.1439111, 0.9), // Alameda Central
  site("Centro", "mural", 19.4409915, -99.1392340, 0.0), // Plaza Garibaldi
  site("Centro", "mural", 19.4369720, -99.1337473, 1.437), // Santo Domingo
  site("Centro", "mural", 19.4336119, -99.1370812, -0.15), // Madero

  site("Reforma", "map", 19.4236850, -99.1741073, 0.46), // Paseo de la Reforma
  site("Reforma", "map", 19.4263226, -99.1695636, 0.465), // Diana
  site("Reforma", "map", 19.4273161, -99.1666869, -2.68), // Ángel
  site("Reforma", "map", 19.4284723, -99.1649722, 0.46), // Ahuehuete
  site("Reforma", "map", 19.4307305, -99.1594379, -2.773), // Cuauhtémoc
  site("Reforma", "kiosk", 19.4256541, -99.1701828, -2.675), // Paseo de la Reforma
  site("Reforma", "cart", 19.4272529, -99.1679728, -2.294), // Ángel

  site("Roma", "kiosk", 19.4184281, -99.1599141, 0.206), // Álvaro Obregón
  site("Roma", "cart", 19.4193584, -99.1545226, -2.94), // Álvaro Obregón
  site("Roma", "cart", 19.4202436, -99.1658677, -1.05), // Cibeles
  site("Roma", "mural", 19.4230708, -99.1553704, -1.533), // Plaza Romita
  site("Roma", "mural", 19.4216617, -99.1604476, -2.902), // Plaza Río de Janeiro
  site("Roma", "mural", 19.4186900, -99.1579900, -2.93), // Álvaro Obregón

  site("Condesa", "kiosk", 19.4118433, -99.1726118, 2.649), // Fernando Montes de Oca
  site("Condesa", "cart", 19.4116265, -99.1689825, 0.4), // Parque México
  site("Condesa", "cart", 19.4157905, -99.1718593, -0.597), // Parque España
  site("Condesa", "mural", 19.4126472, -99.1699923, -2.006), // Parque México
  site("Condesa", "map", 19.4106600, -99.1693540, 0.735), // Avenida México

  site("Polanco", "map", 19.4314260, -99.1926823, -3.089), // Masaryk
  site("Polanco", "map", 19.4315163, -99.1957591, 3.046), // Masaryk
  site("Polanco", "map", 19.4315705, -99.1890530, -0.022), // Masaryk
  site("Polanco", "map", 19.4317782, -99.1990549, 3.041), // Masaryk
  site("Polanco", "kiosk", 19.4334673, -99.1948637, -1.611), // Alfredo Tennyson
  site("Polanco", "kiosk", 19.4313808, -99.1939016, -3.135), // Masaryk
  site("Polanco", "cart", 19.4296014, -99.1968736, -1.704), // Parque Lincoln

  site("Nápoles", "kiosk", 19.3950426, -99.1737168, -0.229), // Montecito
  site("Nápoles", "cart", 19.3930374, -99.1744979, 2.916), // Filadelfia
  site("Nápoles", "mural", 19.3925135, -99.1746217, 0.349), // Louisiana
  site("Nápoles", "map", 19.3922245, -99.1736025, 0.331), // Arkansas

  site("Coyoacán", "kiosk", 19.3507377, -99.1626289, -1.787), // Aguayo
  site("Coyoacán", "cart", 19.3498977, -99.1641340, 1.355), // Jardín Centenario
  site("Coyoacán", "cart", 19.3491660, -99.1620384, 3.02), // Plaza Hidalgo
  site("Coyoacán", "mural", 19.3501415, -99.1621622, 1.32), // Plaza Hidalgo
  site("Coyoacán", "mural", 19.3494551, -99.1638578, 1.32), // Jardín Centenario
  site("Coyoacán", "mural", 19.3493828, -99.1704495, 3.11), // Plaza Santa Catarina

  site("UNAM", "kiosk", 19.3255187, -99.1748789, 1.289), // Universidad
  site("UNAM", "cart", 19.3324467, -99.1866335, 0.1), // Las Islas
  site("UNAM", "map", 19.3346597, -99.1875194, -1.436), // Circuito Escolar
  site("UNAM", "mural", 19.3323654, -99.1885863, 1.47), // Rectoría
];

const { sin, cos, PI } = Math;
const { METAL, WARM } = CAT;
const green = 0x104936, steel = 0xbacbd0, red = 0xd52626, ink = 0x151d29;
const pink = 0xf00876, cream = 0xfff2cd, gold = 0xffbb23, aqua = 0x02d6be;
type Point = [number, number, number];
type Tile = [x: number, y: number, width: number, height: number];
const directory: Tile = [0,0,160,256], masthead: Tile = [160,0,352,56];
const menu: Tile = [160,56,210,100], painting: Tile = [0,256,512,256];
const cover = (i: number): Tile => [160+44*i,160,44,80];

// Small printed details share one mipmapped sheet. Pixel coordinates start at
// the top left. Build it in memory so the models also work without a DOM.
function printSheet() {
  const data = new Uint8Array(512*512*4);
  function rect(x: number, y: number, w: number, h: number, c: number) {
    for (let j = y; j < y+h; j++) for (let i = x; i < x+w; i++) {
      const p = (j*512+i)*4;
      data[p] = c >> 16;
      data[p+1] = c >> 8;
      data[p+2] = c;
      data[p+3] = 255;
    }
  }
  function dot(x: number, y: number, r: number, c: number) {
    for (let j = -r; j <= r; j++) {
      const w = Math.floor(Math.sqrt(r*r-j*j));
      rect(Math.round(x)-w,Math.round(y)+j,2*w+1,1,c);
    }
  }
  function triangle(x: number, y: number, a: number, b: number, u: number, v: number, c: number) {
    const points = [[x,y],[a,b],[u,v]].sort((p,q) => p[1]-q[1]);
    const [top,mid,base] = points;
    for (let j = top[1]; j < base[1]; j++) {
      const end = j < mid[1] ? top : base;
      const l = Math.round(top[0]+(base[0]-top[0])*(j-top[1])/(base[1]-top[1]));
      const r = Math.round(mid[0]+(end[0]-mid[0])*(j-mid[1])/(end[1]-mid[1]));
      rect(Math.min(l,r),j,Math.abs(l-r)+1,1,c);
    }
  }
  // Five-column sign painter's alphabet, low bit at the top of each stroke.
  const glyphs: Record<string, number[]> = {
    A:[126,9,9,9,126], C:[62,65,65,65,34], D:[127,65,65,65,62], E:[127,73,73,73,65],
    H:[127,8,8,8,127], I:[65,65,127,65,65], L:[127,64,64,64,64], M:[127,2,4,2,127],
    O:[62,65,65,65,62], P:[127,9,9,9,6], R:[127,9,25,41,70], S:[38,73,73,73,50],
    T:[1,1,127,1,1], V:[31,32,64,32,31], X:[99,20,8,20,99], Y:[3,4,120,4,3],
  };
  function text(word: string, x: number, y: number, size: number, color: number) {
    [...word].forEach((letter,i) => glyphs[letter].forEach((bits,j) => {
      for (let k = 0; k < 7; k++) if (bits & (1<<k))
        rect(x+(i*6+j)*size,y+k*size,size,size,color);
    }));
  }

  rect(...masthead,green);
  rect(164,4,344,2,gold);
  rect(164,50,344,2,gold);
  text("PERIODICOS",189,13,5,cream);
  rect(322,8,7,3,cream);
  rect(327,6,5,3,cream);
  rect(...menu,red);
  text("ELOTES",178,67,5,gold);
  text("CAMOTES",204,119,3,cream);
  rect(178,109,175,3,cream);

  for (let i = 0; i < 8; i++) {
    const [x,y,w,h] = cover(i), news = i%4 === 0;
    rect(x,y,w,h,[cream,pink,0x1688bb,gold,cream,0x713cb1,0xff5027,aqua][i]);
    text(["HOY","SOL","VIDA","CDMX"][i%4],x+(i%4 < 2 ? 5 : 10),y+5,i%4 < 2 ? 2 : 1,news ? ink : 0xffffff);
    if (news) {
      rect(x+4,y+22,36,3,red);
      rect(x+4,y+29,21,20,i ? green : ink);
      for (let j = 0; j < 11; j++) rect(x+(j<5 ? 27 : 4),y+30+j*4,j<5 ? 12 : 35,2,ink);
    } else {
      dot(x+21,y+39,16,i%2 ? gold : pink);
      dot(x+23,y+37,10,ink);
      dot(x+20,y+41,8,0xffbf83);
      triangle(x+7,y+68,x+21,y+47,x+37,y+68,i%2 ? aqua : ink);
      for (let j = 0; j < 3; j++) rect(x+3,y+51+j*5,12+j*2,2,cream);
      rect(x+28,y+69,13,6,cream);
    }
  }

  // Two-sided schematic street grid with a park, transfer stops and pin.
  rect(...directory,ink);
  rect(0,0,160,48,pink);
  text("CDMX",12,10,4,0xffffff);
  dot(134,23,15,cream);
  rect(132,21,5,12,ink);
  dot(134,15,3,ink);
  rect(6,55,148,153,0xfff9e7);
  for (let j = 0; j < 9; j++) for (let i = 0; i < 7; i++) {
    const park = i < 3 && j >= 1 && j <= 3 || i > 4 && j > 5;
    rect(9+i*21,58+j*16,17,13,park ? 0x54bb87 : (i+j)%3 ? 0xbfcdd1 : 0x94a9ad);
  }
  rect(89,55,5,153,0x128bbc);
  for (let i = 0; i < 143; i++) rect(7+i,181-Math.floor(i*.76),4,6,pink);
  for (let i = 0; i < 4; i++) {
    dot(91,74+38*i,5,ink);
    dot(91,74+38*i,3,cream);
  }
  triangle(52,123,80,123,66,147,pink);
  dot(66,119,14,pink);
  dot(66,119,6,cream);
  for (const y of [221,239]) {
    triangle(12,y-6,12,y+6,22,y,pink);
    rect(28,y-2,y===221 ? 92 : 67,4,cream);
  }

  // A monarch between flowering agaves, framed with woven diamonds.
  const blue = 0x20245d, orange = 0xff6022;
  rect(...painting,blue);
  for (const y of [270,497]) for (let x = 16; x < 512; x += 32) {
    for (const s of [-1,1]) {
      triangle(x-16,y,x,y+s*12,x+16,y,aqua);
      triangle(x-9,y,x,y+s*7,x+9,y,pink);
    }
    dot(x,y,3,gold);
  }
  dot(256,383,97,pink);
  dot(256,383,85,gold);
  for (const s of [-1,1]) {
    const x = (d: number) => 256+s*d;
    for (let i = -3; i <= 3; i++) {
      const tip = x(182+i*19);
      triangle(x(167),479,x(198),479,tip,365+7*i*i,i%2 ? 0x147d86 : aqua);
      triangle(x(182),479,x(189),479,tip,365+7*i*i,green);
    }
    for (const d of [146,213]) {
      const y = d===146 ? 337 : 363;
      for (let i = 0; i < 8; i++) dot(x(d)+20*cos(i*PI/4),y+20*sin(i*PI/4),10,i%2 ? orange : pink);
      dot(x(d),y,13,gold);
      dot(x(d),y,6,blue);
    }
    triangle(x(0),377,x(119),293,x(97),399,ink);
    triangle(x(0),377,x(97),399,x(0),425,ink);
    dot(x(56),425,45,ink);
    triangle(x(8),380,x(109),307,x(99),350,orange);
    triangle(x(8),386,x(99),355,x(92),388,gold);
    triangle(x(9),393,x(89),394,x(44),444,orange);
    triangle(x(9),400,x(37),448,x(18),442,aqua);
    for (let i = 0; i < 5; i++) {
      dot(x(110-i*3),315+i*17,4,cream);
      dot(x(53+i*10),459-3*i*i,4,cream);
    }
    dot(x(64),414,12,pink);
    dot(x(64),414,6,cream);
    triangle(256,375,x(29),340,x(25),339,ink);
    dot(x(28),339,4,ink);
  }
  dot(256,372,11,ink);
  triangle(245,379,267,379,256,446,ink);
  const sheet = new DataTexture(data,512,512);
  sheet.colorSpace = SRGBColorSpace;
  sheet.generateMipmaps = true;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.needsUpdate = true;
  return sheet;
}

// Kit solids and printed panels share packed colour and normals. Unprinted
// faces have zero UVs. An inset protects each tile against its neighbours.
const PAPER = 13, SCREEN = 14, ART = 15;
class CultureKit extends Kit {
  private uv: number[] = [];
  face(hex: number, cat: number, a: Point, b: Point, c: Point, d?: Point, tile?: Tile) {
    const start = this.pos.length/3;
    const n = new Vector3(...b).sub(new Vector3(...a))
      .cross(new Vector3(...c).sub(new Vector3(...a))).setLength(127);
    const rgb = new Color(hex).toArray().map(t => Math.round(255*Math.sqrt(t)));
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p);
      this.nor.push(n.x,n.y,n.z);
      this.tone.push(...rgb,cat);
    }
    this.idx.push(start,start+1,start+2);
    if (d) this.idx.push(start,start+2,start+3);
    if (tile) {
      const [x,y,w,h] = tile;
      while (this.uv.length < start*2) this.uv.push(0);
      for (const v of [x+2,y+h-2,x+w-2,y+h-2,x+w-2,y+2,x+2,y+2]) this.uv.push(v/512);
    }
  }
  panel(x: number, y: number, z: number, w: number, h: number, tile: Tile, cat: number, side = 1) {
    const l = x-side*w/2, r = x+side*w/2, b = y-h/2, t = y+h/2;
    this.face(0xffffff,cat,[l,b,z],[r,b,z],[r,t,z],[l,t,z],tile);
  }
  override geometry() {
    const g = super.geometry();
    while (this.uv.length < this.pos.length/3*2) this.uv.push(0);
    g.setAttribute("uv",new Float32BufferAttribute(this.uv,2));
    return g;
  }
}

const kioskLamp: Point = [0,1.93,.51], cartLamp: Point = [.18,1.81,-.16];
const chimney: Point = [-.53,1.69,-.16];

function periodicos() {
  const k = new CultureKit();
  k.box(0,1.1,-.24,2.3,2.2,1.04,green,METAL)
    .box(0,.45,.4,2.3,.9,.42,green,METAL)
    .box(0,.92,.5,2.38,.08,.54,0x348369,METAL)
    .box(0,1.55,.29,2.17,1.18,.04,0x1d2b26)
    .box(0,2.22,0,2.56,.065,1.84,0xd1a155,METAL)
    .box(0,2.13,.81,2.52,.28,.16,green,METAL);
  k.panel(0,2.13,.897,2.48,.27,masthead,PAPER);
  k.panel(0,1.86,-.77,2.12,.28,masthead,PAPER,-1);
  for (const s of [-1,1]) k.panel(s*.35,1.08,-.77,.65,.99,cover(s>0 ? 0 : 4),PAPER,-1);
  const arc = (x: number, i: number): Point => [x,2.25+.48*sin(i*PI/12),-.91*cos(i*PI/12)];
  for (let i = 0; i < 12; i++) {
    k.face(i%2 ? 0x1d654d : green,METAL,arc(-1.27,i),arc(-1.27,i+1),arc(1.27,i+1),arc(1.27,i));
    for (const x of [-1.27,1.27]) k.face(green,METAL,[x,2.25,0],arc(x,i),arc(x,i+1));
  }
  // Folded broadsheets on the counter front, two hanging magazine racks
  // flanking the lit service window and another on each shutter.
  for (let i = 0; i < 6; i++) k.panel((i-2.5)*.36,.53,.62,.334,.53,cover(i%2*4),PAPER);
  for (const s of [-1,1]) {
    k.box(s*1.115,1.47,.49,.07,1.08,.43,green,METAL);
    for (let j = 0; j < 2; j++) {
      const y = 1.225+j*.48;
      k.box(s*.72,y+.21,.61,.74,.027,.04,steel,METAL);
      for (let i = 0; i < 3; i++) {
        const tile = cover(i+1+(s>0 ? j : 1-j)*4);
        k.panel(s*(.48+.24*i),y,.637,.22,.4,tile,PAPER);
        const x = s*1.16, z = -.54+i*.313;
        k.face(0xffffff,PAPER,[x,y-.22,z+s*.14],[x,y-.22,z-s*.14],
          [x,y+.22,z-s*.14],[x,y+.22,z+s*.14],tile);
      }
    }
  }
  k.pipe([[0,2.2,.51],kioskLamp],.015,.015,4,ink)
    .ball(...kioskLamp,.087,6,3,0xffdb86,WARM,1.17);
  return k.geometry();
}

function elotes() {
  const k = new CultureKit();
  k.box(0,.62,0,1.42,.61,.78,red,METAL)
    .box(0,.96,0,1.5,.08,.86,steel,METAL)
    .box(.6,.16,0,.072,.32,.072,ink,METAL)
    .pipe([[-.4,.33,-.48],[-.4,.33,.48]],.043,.043,5,steel,METAL)
    .pipe([[.63,.83,-.32],[.98,1.03,-.32],[.98,1.03,.32],[.63,.83,.32]],.027,.027,3,steel,METAL);
  for (const s of [-1,1]) {
    k.panel(.279,.625,s*.399,.769,.414,menu,PAPER,s);
    const rim = (i: number, r: number, z = .477): Point => [-.4+r*cos(i*PI/6),.33+r*sin(i*PI/6),s*z];
    for (let i = 0; i < 12; i++) {
      k.face(ink,0,rim(i,.33),rim(i,.33,.423),rim(i+1,.33,.423),rim(i+1,.33));
      k.face(ink,0,rim(i,.33),rim(i+1,.33),rim(i+1,.279),rim(i,.279));
      if (i%2===0) k.face(steel,METAL,rim(i-.14,.042),rim(i+.14,.042),rim(i+.05,.29),rim(i-.05,.29));
    }
    k.disc(-.4,.33,s*.485,.065,8,red,METAL,s);
  }
  // Oven door and two hot air slots below the flue.
  k.face(ink,METAL,[-.72,.39,-.31],[-.72,.39,.31],[-.72,.86,.31],[-.72,.86,-.31]);
  for (const y of [.5,.59])
    k.face(0xf35a1c,WARM,[-.73,y,-.22],[-.73,y,.22],[-.73,y+.03,.22],[-.73,y+.03,-.22]);
  // Camotero flue, open stockpot, corn in its husks and a clip-on lamp.
  k.lathe(-.53,-.16,[[.09,1],[.07,1.62],[.095,1.63],[.095,chimney[1]]],6,steel,METAL)
    .lathe(-.17,.09,[[.234,1],[.26,1.36],[.28,1.39],[.23,1.39]],8,steel,METAL)
    .lathe(-.17,.09,[[.233,1.37],[0,1.37]],8,0x765326)
    .lathe(.39,.07,[[.193,1],[.24,1.16],[0,1.16]],8,0xe39130);
  for (const i of [-1,0,1]) {
    const x = .39+i*.114, y = 1.55-.08*Math.abs(i);
    k.pipe([[x,1.14,.07],[x+i*.067,y,.07]],.059,.034,5,gold)
      .lathe(x+i*.067,.07,[[.035,y-.009],[0,y+.031]],5,cream);
    for (const s of [-1,1])
      k.face(s>0 ? 0x63ac32 : 0x328344,CAT.LEAF,[x-.047,1.15,.13],[x+.047,1.15,.13],[x+.117*s,y-.06,.14]);
  }
  k.pipe([[.63,1,-.29],[.63,2.03,-.29],[.18,2.03,-.16],cartLamp],.021,.021,3,ink,METAL)
    .lathe(.18,-.16,[[.152,1.86],[.052,1.95],[0,1.95]],6,red,METAL)
    .ball(...cartLamp,.081,6,3,0xffcb69,WARM);
  return k.geometry();
}

function totem() {
  const k = new CultureKit();
  k.box(0,.072,0,1.09,.144,.41,ink,METAL)
    .box(0,1.32,0,.99,2.54,.233,0x11131c,METAL)
    .box(0,2.605,0,1.01,.046,.25,pink,WARM);
  for (const s of [-1,1]) {
    k.panel(0,1.61,s*.124,.88,1.61,directory,SCREEN,s);
    const x = .501*s;
    k.face(pink,WARM,[x,.79,-.055],[x,.79,.055],[x,2.45,.055],[x,2.45,-.055]);
  }
  return k.geometry();
}

function mural() {
  const k = new CultureKit();
  k.box(0,1.22,0,4.4,2.32,.2,0x273367)
    .box(0,2.4,0,4.45,.065,.26,0xe89644);
  for (const s of [-1,1]) {
    k.box(s*1.69,.09,0,.6,.18,.65,0x595967);
    k.panel(0,1.27,.11*s,4.36,2.17,painting,ART,s);
  }
  return k.geometry();
}

export function createStreetCulture(context: V2BuildContext) {
  const group = new Group();
  group.name = "CDMX street culture";
  const clock = { uTime: { value: 0 }, uNight: { value: context.env.uNight.value } };
  const sheet = printSheet();
  const material = dress(new MeshStandardMaterial({ map: sheet, side: DoubleSide }), "street-culture", shader => {
    Object.assign(shader.uniforms,clock);
    const vars = "varying vec3 vPaint; flat varying float vPart, vPalette;";
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone; ${vars}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb*tone.rgb;
        vPart = floor(tone.a*255.+.5);
        vPalette = mod(floor(dot(instanceMatrix[3].xz,vec2(.16,.21))),3.);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      ${vars}`)
      .replace("#include <map_fragment>", `
        vec3 paint = vPaint;
        if (vPart >= ${PAPER}.) paint = texture2D(map,vMapUv).rgb;
        if (vPart == ${ART}.) paint = vPalette < 1. ? paint : vPalette < 2. ? paint.brg : paint.gbr;
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = vPart == ${METAL}. ? .39 : .81;`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = vPart == ${METAL}. ? .36 : 0.;`)
      .replace("#include <emissivemap_fragment>", `
        float dusk = smoothstep(.12,.4,uNight);
        if (vPart == ${WARM}.) totalEmissiveRadiance += paint * (2.6*dusk);
        if (vPart == ${SCREEN}.) totalEmissiveRadiance += paint * (.15+1.15*dusk);
        if (vPart == ${PAPER}.) totalEmissiveRadiance += paint * vec3(.48,.31,.17)*dusk;
        if (vPart == ${ART}.) totalEmissiveRadiance += paint * .09;`);
  });

  function batch(kind: Kind, name: string, build: () => BufferGeometry, bulb?: Point) {
    const sites = STREET_CULTURE_PLACEMENTS.filter(p => p.kind === kind).map(({ lat,lon,heading }) => {
      const { x,z } = context.project(lat,lon);
      const matrix = new Matrix4().makeRotationY(heading).setPosition(x,context.elevation(x,z),z);
      const lamp = bulb && new Vector3(...bulb).applyMatrix4(matrix);
      const vent = kind === "cart" && new Vector3(...chimney).applyMatrix4(matrix);
      return { x,z,matrix,lamp,vent };
    });
    const mesh = new InstancedMesh(build(),material,sites.length);
    mesh.name = name;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh,sites };
  }
  const kiosks = batch("kiosk","Puestos de periódicos",periodicos,kioskLamp);
  const carts = batch("cart","Elotes y camotes",elotes,cartLamp);
  const batches = [kiosks,carts,batch("map","Tótems turísticos",totem),batch("mural","Murales de barrio",mural)];
  const glow = halos(kiosks.sites.length+carts.sites.length), steam = jets(carts.sites.length);
  glow.mesh.name = "Vendor bulbs";
  steam.mesh.name = "Camotero steam";
  for (const effect of [glow,steam]) {
    Object.assign(effect.mesh.material.uniforms,clock);
    group.add(effect.mesh);
  }
  context.game.scene.add(group);

  // Compact the four instance buffers and both effect swarms together.
  // Time and dusk still advance between four-metre camera moves.
  let cx = Infinity, cz = Infinity, radius = 0;
  function update(dt: number, nightFactor: number | Game = context.env.uNight.value) {
    clock.uTime.value += dt;
    clock.uNight.value = typeof nightFactor === "number" ? MathUtils.clamp(nightFactor,0,1) : context.env.uNight.value;
    const { camera,quality } = context.game, { x,z } = camera.position;
    if ((x-cx)**2 + (z-cz)**2 >= 16 || radius !== quality.propRadius) {
      cx = x;
      cz = z;
      radius = quality.propRadius;
      glow.begin();
      steam.begin();
      for (const { mesh,sites } of batches) {
        mesh.count = 0;
        for (const p of sites) {
          if ((p.x-cx)**2 + (p.z-cz)**2 >= radius*radius) continue;
          mesh.setMatrixAt(mesh.count++,p.matrix);
          const { lamp,vent } = p;
          if (lamp) glow.push(lamp.x,lamp.y,lamp.z,.91,1,.55,.18,4);
          if (vent) steam.push(vent.x,vent.y,vent.z,1,.084,0,.084,1.18);
        }
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      glow.end();
      steam.end();
    }
    glow.mesh.visible = clock.uNight.value > .12 && glow.count > 0;
  }
  update(0);
  return {
    name: "streetCulture", group, update,
    dispose() {
      group.removeFromParent();
      for (const { mesh } of batches) {
        mesh.dispose();
        mesh.geometry.dispose();
      }
      material.dispose();
      sheet.dispose();
      for (const { mesh } of [glow,steam]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
