import { BufferAttribute, Color, Group, Mesh } from "three";
import type { Game } from "../../core/types";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

type Point = [number, number, number];
const lime = 0xf4ebd6, shadow = 0xcfc0a5, teal = 0x0c5856, light = 0x32847a, dark = 0x10383e;
const blue = 0x204d81, saffron = 0xe9a030, brass = 0xe8ab52, iron = 0x364444;
const tau = Math.PI*2;

// Small coloured facets in the same vertex layout and light response as
// the rest of the street. No transparent leaves or additional texture maps.
class Roof extends Kit {
  private ink = new Color();
  private pigments = new Map<number, Point>();
  private rgb(hex: number) {
    let rgb = this.pigments.get(hex);
    if (!rgb) {
      const c = this.ink.setHex(hex);
      rgb = [Math.round(Math.sqrt(c.r)*255),Math.round(Math.sqrt(c.g)*255),Math.round(Math.sqrt(c.b)*255)];
      this.pigments.set(hex,rgb);
    }
    return rgb;
  }
  // Size the two scratch buffers for the fixed tile and plant counts.
  // The final GPU attributes only retain the occupied ranges.
  private vertices = 0;
  private indices = 0;
  private points: Float32Array;
  private normals: Int8Array;
  private colors: Uint8Array;
  private triangles: Uint16Array;
  constructor(capacity: number) {
    super();
    this.points = new Float32Array(capacity*3);
    this.normals = new Int8Array(capacity*4);
    this.colors = new Uint8Array(capacity*4);
    this.triangles = new Uint16Array(capacity*1.5);
  }
  private seed = 11672;
  random() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  pick(palette: number[]) { return palette[Math.floor(this.random()*palette.length)]; }
  // Most of the casita is orthogonal. Emit the common eight corners once
  // and reserve the full transformation path for the turned fittings.
  override box(x: number, y: number, z: number, w: number, h: number, d: number,
    hex: number, kind = 0, ry = 0, rx = 0) {
    if (ry || rx) return super.box(x,y,z,w,h,d,hex,kind,ry,rx);
    const l=x-w/2, r=x+w/2, b=y-h/2, t=y+h/2, f=z+d/2, a=z-d/2;
    const lb: Point=[l,b,f], rb: Point=[r,b,f], lt: Point=[l,t,f], rt: Point=[r,t,f];
    const lb2: Point=[l,b,a], rb2: Point=[r,b,a], lt2: Point=[l,t,a], rt2: Point=[r,t,a];
    this.face([lb,rb,rt,lt],hex,kind);
    this.face([rb2,lb2,lt2,rt2],hex,kind);
    this.face([lt,rt,rt2,lt2],hex,kind);
    this.face([lb2,rb2,rb,lb],hex,kind);
    this.face([lb2,lb,lt,lt2],hex,kind);
    this.face([rb,rb2,rt2,rt],hex,kind);
    return this;
  }
  override geometry() {
    const g = super.geometry();
    // Pipes, pots and curved surfaces arrive from the shared Kit. Join them
    // to the locally packed planar faces in the same draw call.
    const n = this.vertices, count = n + g.attributes.position.count;
    const p = new Float32Array(count*3), norm = new Int8Array(count*4), tone = new Uint8Array(count*4);
    const kit = g.index!;
    const idx = new Uint16Array(this.indices+kit.count);
    p.set(this.points.subarray(0,n*3)); p.set(g.attributes.position.array,n*3);
    norm.set(this.normals.subarray(0,n*4)); norm.set(g.attributes.normal.array,n*4);
    tone.set(this.colors.subarray(0,n*4)); tone.set(g.attributes.tone.array,n*4);
    idx.set(this.triangles.subarray(0,this.indices));
    for (let i=0; i<kit.count; ++i) idx[this.indices+i] = n+kit.array[i];
    g.setIndex(new BufferAttribute(idx,1));
    g.setAttribute("position",new BufferAttribute(p,3));
    g.setAttribute("normal",new BufferAttribute(norm,4,true));
    g.setAttribute("tone",new BufferAttribute(tone,4,true));
    return g;
  }
  face(points: Point[], hex: number, kind: number = CAT.PLAIN, both = false) {
    const [a,b,c] = points, u = b[0]-a[0], v = b[1]-a[1], w = b[2]-a[2];
    const dx = c[0]-a[0], dy = c[1]-a[1], dz = c[2]-a[2];
    const x = v*dz-w*dy, y = w*dx-u*dz, z = u*dy-v*dx, length = Math.sqrt(x*x+y*y+z*z);
    if (!length) return;
    const rgb = this.rgb(hex), r = rgb[0], g = rgb[1], b0 = rgb[2];
    for (let sign=1; sign >= (both ? -1 : 1); sign-=2) {
      const first = this.vertices, scale = sign*127/length;
      if ((first+points.length)*3>this.points.length) throw new RangeError("Foto Roma facet buffer full");
      for (let j=0; j<points.length; ++j) {
        const point = points[j], v = this.vertices++, i = v*3, p = v*4;
        this.points[i]=point[0]; this.points[i+1]=point[1]; this.points[i+2]=point[2];
        this.normals[p]=x*scale; this.normals[p+1]=y*scale; this.normals[p+2]=z*scale;
        this.colors[p]=r; this.colors[p+1]=g; this.colors[p+2]=b0; this.colors[p+3]=kind;
      }
      for (let j=2; j<points.length; ++j) {
        this.triangles[this.indices++]=first;
        this.triangles[this.indices++]=first+(sign===1?j-1:j);
        this.triangles[this.indices++]=first+(sign===1?j:j-1);
      }
    }
  }
}

function tiles(k: Roof) {
  const clay = [0xc2704a,0xcf7d59,0xc77553,0xc07049,0xc97148,0xba6b4e,0xc87950,0xd07d56];
  const x0 = .20, z0 = -4.34, w = 11.92/36, d = 4.14/12;
  k.box(6.16,-.022,-2.27,11.92,.032,4.14,0x89604d);
  for (let i=0; i<36; ++i) for (let j=0; j<12; ++j) {
    const x = x0+(i+.5)*w, z = z0+(j+.5)*d;
    const frame = (inset: number, y: number): Point[] => {
      const u = w*.5-inset, v = d*.5-inset;
      return [[x-u,y,z-v],[x-u,y,z+v],[x+u,y,z+v],[x+u,y,z-v]];
    };
    const rim = frame(.003,-.006), top = frame(.009+k.random()*.003,0);
    const edge = i===0 || j===0 || i===35 || j===11;
    const hue = edge ? 0x9f5239 : k.pick(clay);
    k.face(top,hue);
    for (let side=0; side<4; side++) {
      const b = (side+1)%4;
      k.face([rim[side],rim[b],top[b],top[side]],hue);
    }
    // Hand-set blue and cream diamonds run around the terrace. A handful
    // of exposed chips show the lighter clay beneath the fired surface.
    if ((i===0 || i===15) && j>0 && j<11 || (j===0 || j===11) && i<16) {
      const diamond = (s: number,y: number): Point[] => [[x-s,y,z],[x,y,z+s],[x+s,y,z],[x,y,z-s]];
      k.face(diamond(.124,.002),lime,CAT.TRIM);
      k.face(diamond(.099,.004),blue,CAT.TRIM);
      k.face(diamond(.041,.006),saffron,CAT.TRIM);
    } else if (k.random()<.16) {
      const x1 = x+w*.5-.019, z1 = z+d*(k.random()-.5)*.58;
      k.face([[x1,.001,z1],[x1-.014,.001,z1-.012],[x1-.029,.001,z1+.022]],0xe0a878);
    }
  }
}

// Wall-local coordinates run to camera right, up and towards the terrace
// or the street. Windows are actual openings. Light can reach the prints.
function facade(k: Roof, street: boolean) {
  function box(l: number,r: number,b: number,t: number,inset: number,out: number,hex: number,cat = 0) {
    const x = (l+r)/2, y = (t+b)/2, z = (inset+out)/2;
    if (street) k.box(x,y,-.31+z,r-l,t-b,out-inset,hex,cat);
    else k.box(5.56-z,y,x,out-inset,t-b,r-l,hex,cat);
  }
  function bay(l: number,r: number,top: number) {
    box(l,r,-.01,top,-.13,0,lime);
    box(l,r,0,.86,.001,.018,blue);
    box(l,r,.86,.906,.001,.018,saffron);
    box(l,r,.906,.93,.001,.015,teal);
    box(l,r,0,.117,-.151,-.13,teal);
    box(l,r,.117,.133,-.151,-.13,light);
  }
  const lo=1.11, hi=2.22;
  function window(l: number,r: number) {
    bay(l,r,lo);
    box(l,r,hi,2.62,-.13,0,lime);
    box(l-.049,r+.049,lo-.075,lo,-.16,.093,shadow);
    box(l-.07,r+.07,lo-.03,lo+.021,-.166,.119,0xfaf3d2);
    box(l-.07,r+.07,hi+.04,hi+.101,-.005,.06,0xe1d5b9);
    for (const x of [l+.028,r-.028]) box(x-.028,x+.028,lo+.021,hi,-.106,.02,teal);
    for (const y of [lo+.05,hi-.029]) box(l+.056,r-.056,y-.029,y+.029,-.106,.02,teal);
    box(l+.056,r-.056,1.9,1.948,-.099,.029,dark);
    box(l+.056,r-.056,1.939,1.961,-.112,.022,light);
    const count = street ? 4 : 2;
    for (let i=1; i<count; i++) {
      const x = l+(r-l)*i/count;
      box(x-.014,x+.014,1.955,hi-.058,-.071,-.018,teal);
      if (!(i%2)) box(x-.022,x+.022,lo+.079,1.9,-.094,.01,teal);
    }
    // Pivoting fanlights, shaded on the underside of the concrete hood.
    for (const y of [1.995,2.063,2.131]) box(l+.061,r-.061,y,y+.022,-.082,.032,0x517b76,CAT.METAL);
    for (const x of [l+.075,r-.075])
      box(x-.01,x+.01,1.22,1.307,-.128,-.1,brass,CAT.GOLD);
    if (street) {
      box(l-.08,r+.08,1.306,1.334,.069,.103,iron,CAT.METAL);
      for (let x=l-.06; x<r+.07; x+=.18) box(x-.008,x+.008,lo+.021,1.306,.079,.094,iron,CAT.METAL);
    }
  }
  if (street) {
    bay(5.69,6.39,2.62); window(6.39,8.32);
    bay(8.32,9.19,2.62); window(9.19,11.21);
    bay(11.21,11.93,2.62);
    for (const x of [5.622,11.996]) {
      box(x-.069,x+.069,0,.86,.001,.019,blue);
      box(x-.069,x+.069,.86,.906,.001,.019,saffron);
      box(x-.069,x+.069,.906,.93,.001,.015,teal);
    }
    box(5.52,12.1,2.41,2.465,.001,.036,saffron);
    box(5.52,12.1,2.47,2.56,.001,.059,teal);
    return;
  }
  bay(-4.24,-3.99,2.62); window(-3.99,-3.18); bay(-3.18,-2.96,2.62);
  bay(-1.52,-1.35,2.62); window(-1.35,-.55); bay(-.55,-.31,2.62);
  for (const side of [-2.94,-1.54]) {
    box(side-.02,side+.02,-.01,2.19,-.147,.024,dark);
    box(side-.049,side+.049,.015,2.19,.024,.058,teal);
    box(side-.045,side+.045,.001,2.252,-.155,-.13,teal);
    box(side-.033,side+.033,2.193,2.252,-.158,-.155,saffron);
    box(side-.053,side+.053,0,.25,.058,.066,light);
    box(side-.019,side+.019,.248,2.19,.058,.067,light);
  }
  box(-2.96,-1.52,2.19,2.62,-.13,0,lime);
  box(-3.006,-1.474,2.19,2.295,-.149,.063,teal);
  box(-2.895,-1.585,2.19,2.252,-.155,-.149,teal);
  box(-3.09,-1.39,2.295,2.336,-.017,.092,saffron);
  box(-3.018,-1.462,2.336,2.37,-.018,.062,blue);
  // A fluted canopy shades the tile landing.
  box(-3.17,-1.31,2.44,2.474,0,.72,0xf2d391);
  for (let i=0; i<16; i++) {
    const z = -3.135+i*.119;
    box(z-.019,z+.019,2.412,2.44,0,.72,0xd39a53);
  }
  for (const z of [-3.07,-1.41]) {
    box(z-.018,z+.018,2.365,2.414,-.025,.71,teal,CAT.METAL);
    k.pipe([[5.53,2.09,z],[5.04,2.381,z]],.019,.019,6,teal,CAT.METAL);
  }
  box(-3.19,-1.29,2.392,2.48,.708,.737,blue);
  box(-3.19,-1.29,2.408,2.434,.738,.744,saffron);
}

function structure(k: Roof) {
  facade(k,false); facade(k,true);
  // Solid photo wall on the north side. A clerestory at the far end lends
  // the sleeping alcove a band of cool light without breaking up the gallery.
  k.box(8.81,1.31,-4.175,6.24,2.62,.13,lime)
   .box(11.995,1.31,-2.275,.13,2.62,3.93,lime)
   .box(8.81,.06,-4.099,6.24,.12,.022,teal)
   .box(11.918,.06,-2.275,.024,.12,3.67,teal)
   .box(10.68,2.073,-4.098,1.62,.51,.025,shadow)
   .box(10.68,2.073,-4.08,1.565,.458,.021,dark);
  for (let i=0; i<7; i++) for (let j=0; j<2; j++) {
    const x = 10.02+i*.22, y = 1.962+j*.22;
    k.box(x,y,-4.058,.204,.204,.038,0x547675,CAT.GLASS)
     .box(x,y,-4.034,.173,.173,.014,k.pick([0x9fbeb5,0x97afa5,0xb8cec8]),CAT.GLASS)
     .box(x,y+.069,-4.025,.134,.013,.004,0xe2e3ca,CAT.GLASS);
  }
  // Concrete cap with a projecting cornice and ochre drip line.
  k.box(8.77,2.704,-2.28,6.884,.168,4.29,shadow)
   .box(8.77,2.811,-2.28,6.95,.052,4.356,0xfdf3de)
   .box(8.77,2.759,-2.28,6.904,.05,4.31,blue)
   .box(8.77,2.852,-2.28,6.76,.03,4.1,0xa25143)
   .box(5.447,2.556,-2.28,.228,.118,4.127,teal)
   .box(5.437,2.517,-2.28,.258,.044,4.149,saffron);
  for (let j=0; j<17; j++) {
    k.box(5.455,2.596,-4.19+j*.239,.193,.092,.062,0xf8e6bc);
  }
  // Paired joists cast lines of shade across the plaster ceiling.
  for (const x of [6.27,8.745,11.32]) k.box(x,2.587,-2.27,.115,.066,3.667,0xd7cab1);
  // Blue and yellow ceramic flowers between the street windows.
  for (const y of [1.245,1.485,1.725,1.965]) {
    const x=8.754;
    k.box(x,y,-.298,.225,.225,.029,blue)
     .disc(x,y,-.282,.09,10,lime,CAT.TRIM)
     .disc(x,y,-.278,.061,8,teal,CAT.TRIM)
     .disc(x,y,-.275,.032,8,saffron,CAT.TRIM);
  }

  // The studio's old blue tinaco now feeds the sinks from the new roof.
  const x=10.87, z=-3.065, y=3.09, ink=0x21394f, lip=0x365471;
  for (const dx of [-.48,.48]) k.box(x+dx,2.953,z,.19,.18,1.31,shadow);
  k.box(x,3.052,z,1.45,.076,1.36,0xa3a096);
  k.lathe(x,z,[[.495,y],[.58,y+.098],[.58,y+.29],[.557,y+.33],[.58,y+.36],[.58,y+.82],
    [.557,y+.85],[.58,y+.88],[.58,y+1.045],[.32,y+1.24],[.23,y+1.26]],16,0x224b6d);
  for (const h of [.13,.35,.78,1.01]) k.lathe(x,z,[[.58,y+h],[.596,y+h+.013],[.596,y+h+.036],[.58,y+h+.046]],16,lip);
  k.lathe(x,z,[[.25,y+1.25],[.25,y+1.33],[.19,y+1.344],[0,y+1.344]],16,ink)
   .pipe([[11.53,2.865,z],[11.53,4.08,z],[11.47,4.17,z],[11.286,4.18,z]],.028,.028,7,0xc5c5af)
   .pipe([[10.83,3.31,-3.49],[10.83,3.31,-3.78],[10.83,3.25,-3.86],[10.83,2.85,-3.86]],.032,.032,7,0xc5c5af)
   .box(11.53,3.52,z,.102,.09,.1,teal,CAT.METAL);
}

function washingLine(k: Roof) {
  // The line stays to the east of the gap framing Reforma. Pins are
  // separate from the cloth so the empty stretch still reads in silhouette.
  const z = -4.036, x = 3.23, length = 2.34;
  const cord = (s: number) => 2.34+.058*s-.13*4*s*(1-s);
  k.pipe([[x,0,z],[x,2.423,z]],.026,.022,7,teal,CAT.METAL)
   .lathe(x,z,[[.063,0],[.063,.108],[.028,.14]],7,iron)
   .ball(x,2.437,z,.041,6,3,brass,CAT.GOLD)
   .pipe(Array.from({length:10},(_,i)=>[x+i*length/9,cord(i/9),z]),.008,.008,5,0xc6b895);
  for (const q of [.075,.178,.382,.447,.571,.818,.871,.916]) {
    k.box(x+length*q,cord(q)-.017,z,.027,.116,.025,blue,CAT.TRIM,-.15,q>.5?.2:-.12);
    k.box(x+length*q,cord(q)-.02,z,.036,.018,.034,0xb2babd,CAT.METAL);
  }
  const towel = (start: number,end: number,lengthY: number,cloth: number,border: number) => {
    const rows = [0,.66,.728,.796,.86,1];
    const at = (i: number,j: number): Point => {
      const a = i/7, b = rows[j], s = start+(end-start)*a;
      return [x+length*s,cord(s)+.01-b*lengthY,z+.013+b*(.025+.037*Math.sin(i*2))];
    };
    for (let i=0; i<7; i++) for (let j=0; j+1<rows.length; j++)
      k.face([at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)],j===1 || j===3 ? border : cloth,CAT.TRIM,true);
  };
  towel(.146,.414,.282,0xf8e7c8,0xd65332);
  towel(.533,.851,.23,0x9bc5bf,0x173c62);
}

// Two folded faces form a leaf, petal or bract, with a ridge down its vein.
function leaf(k: Roof, root: Point, angle: number, rise: number, length: number, width: number,
  shade: number, bend = .2) {
  const [x,y,z] = root, c = Math.cos(angle), s = Math.sin(angle);
  const r = length*Math.cos(rise), h = length*Math.sin(rise);
  const tip: Point = [x+r*c,y+h,z+r*s];
  const a = x+r*c*.43, b = y+h*.43+width*bend, d = z+r*s*.43;
  k.face([root,[a+s*width,b,d-c*width],tip],shade,CAT.LEAF,true);
  k.face([root,tip,[a-s*width,b,d+c*width]],shade,CAT.LEAF,true);
}

function pot(k: Roof, x: number, z: number, r: number, color: number) {
  const y = r*1.28;
  k.lathe(x,z,[[r*.68,0],[r*.68,r*.09],[r*.94,y-r*.24],[r,y-r*.205],[r,y],
    [r*.86,y],[r*.84,y-.094]],12,color);
  k.lathe(x,z,[[r*.899,y-r*.366],[r*.922,y-r*.295]],12,lime,CAT.TRIM);
  k.lathe(x,z,[[r*.97,y-r*.158],[r*1.013,y-r*.12],[r*1.013,y-r*.06],[r*.98,y-r*.035]],12,0xeea84f,CAT.TRIM);
  k.lathe(x,z,[[r*.88,y-.037],[0,y-.037]],12,0x48382b);
  return y-.038;
}

function garden(k: Roof) {
  for (const [x,z,r,pigment] of [[.615,-3.935,.298,0xa24832],[.562,-.61,.283,teal],[.951,-.541,.141,0xb94f35],[4.86,-3.92,.232,blue]]) {
    const y = pot(k,x,z,r,pigment);
    for (let i=0; i<24; i++) {
      const s=i/24, a=2.39996*i, c=Math.cos(a), d=Math.sin(a);
      const h = .216+s*1.31+k.random()*.12;
      const shade = s<.36 ? k.pick([0x33634c,0x29625b,0x588053]) : k.pick([0x92a563,0x59956c,0x639977]);
      leaf(k,[x+c*r*.45,y,z+d*r*.45],a,h,r*(1.24+1.3*s),r*(.19+.09*k.random()),shade,-.67);
    }
  }
  // A single climbing bugambilia. Three older limbs follow the corner up,
  // reaching over the canopy and around the room's street-facing lintel.
  const earth = pot(k,5.058,-.71,.342,0xbb5135);
  const p: Point = [5.058,earth,-.71], trunk: Point = [5.155,1.16,-.609];
  const limbs: Point[][] = [
    [trunk,[5.174,1.56,-.384],[5.275,2.04,-.374],[5.463,2.356,-.23],[6.073,2.421,-.205],[6.696,2.396,-.166]],
    [trunk,[4.978,1.739,-.593],[5.06,2.164,-.7],[4.933,2.304,-1.068],[4.805,2.46,-1.4],[4.78,2.408,-1.968]],
    [trunk,[5.104,1.466,-.806],[5.193,2.038,-1.019],[5.16,2.581,-1.158],[5.073,2.914,-.744],[5.421,2.989,-.5]],
  ];
  const foliage = [0x1d553e,0x385d2f,0x367b42,0x60883b,0x4e743e];
  const petals = [0xcd1d71,0xff4385,0xe22556,0xff7396,0xb91560,0xf34d82];
  k.pipe([p,[4.984,.79,-.67],trunk],.046,.032,7,0x67533a);
  for (const branch of limbs) {
    k.pipe(branch,.023,.008,6,0x705834);
    for (let i=1; i<branch.length; i++) for (let j=0; j<5; j++) {
      const last = branch[i-1], end = branch[i], t = (j+k.random())/5;
      const a = last.map((v,n)=>v+(end[n]-v)*t) as Point;
      const angle = k.random()*tau, r = .092+k.random()*.212;
      const b: Point = [a[0]+Math.cos(angle)*r,a[1]+k.random()*.278-.066,a[2]+Math.sin(angle)*r];
      k.pipe([a,b],.008,.004,4,0x4e682e);
      for (let q=0; q<6; q++) leaf(k,b,q*2.4+angle,k.random()*1.57-.655,.113+k.random()*.111,.042+k.random()*.033,k.pick(foliage));
      if (i===1 && j<3) continue;
      for (let f=0; f<3; f++) {
        const bud: Point = [b[0]+.102*Math.cos(angle+f*2),b[1]+k.random()*.178,b[2]+.102*Math.sin(angle+f*2)];
        for (let u=0; u<3; u++) leaf(k,bud,angle+u*2.094,k.random()*.84-.15,.076+k.random()*.054,.048,k.pick(petals),.76);
        if (!f) k.ball(bud[0],bud[1]+.032,bud[2],.017,4,2,0xffedbd,CAT.TRIM);
      }
    }
  }
  for (let i=0; i<19; i++) {
    const x = 5.26-k.random()*1.72, z = -.41-k.random()*1.12;
    leaf(k,[x,.009,z],k.random()*tau,.051,.057+k.random()*.048,.023,k.pick(petals));
  }
}

export function createShell(g: Game) {
  const root = new Group();
  root.name = "Foto Roma · La azotea";
  // Origin at the front left corner of building 97, tile 1,2. Units are
  // metres, +X follows the shop sign and +Z faces the street.
  root.position.set(886.38,2.94,1216.34);
  root.rotation.y = Math.atan2(2.78,12.02);
  const building = new Roof(8000), patio = new Roof(27000);
  structure(building);
  tiles(patio);
  washingLine(patio);
  garden(patio);
  const material = furnitureMaterial();
  const shell = new Mesh(building.geometry(),material), details = new Mesh(patio.geometry(),material);
  shell.name = "Foto Roma · Cal y añil";
  details.name = "Foto Roma · Barro y bugambilia";
  shell.castShadow = shell.receiveShadow = details.receiveShadow = true;
  details.castShadow = !g.quality.mobile && g.quality.tier !== "low";
  root.add(shell,details);
  return {
    root,
    dispose() {
      root.removeFromParent();
      shell.geometry.dispose();
      details.geometry.dispose();
      material.dispose();
    },
  };
}
