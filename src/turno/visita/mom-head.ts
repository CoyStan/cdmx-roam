import { CAT, Kit } from "../../world/furniture-models";

type Point = [number, number, number];
const tau = 2*Math.PI, gold = 0xffc464;

function vertex(k: Kit, p: Point, n: Point, color: number) {
  const length = 127/Math.hypot(...n), i = k.pos.length/3;
  k.pos.push(...p);
  k.nor.push(n[0]*length,n[1]*length,n[2]*length);
  k.tone.push(color>>16,(color>>8)&255,color&255,CAT.PLAIN);
  return i;
}

// Draw the locks from an off-centre part back towards the chongo. The
// first row tucks into the hairline so no open edge shows in profile.
function upsweep(k: Kit) {
  const ring = 40;
  const rows = [[0,-.029],[.008,-.005],[.061,.001],[.16,.004],[.27,.004],
    [.44,.002],[.6,.001],[.78,0],[.99,0],[1.2,0],[1.4,0],[Math.PI/2,0]];
  const tones = [0x38262a,0x644742,0x432d2e,0x241c23,0x493333,0x322125];
  for (const [j,[arc,tuck]] of rows.entries()) {
    const h = Math.sin(arc);
    for (let i=0;i<ring;i++) {
      const a = tau*i/ring + .56*h, c = Math.cos(a), s = Math.sin(a);
      const hem = 1.49+.068*c+.005*Math.max(0,c)**3+.007*Math.sin(2*a);
      const y = hem+(1.637-hem)*h;
      const radius = Math.sqrt(Math.max(0,1-(Math.max(0,y-1.5)/.137)**2));
      const fold = .0024*Math.sin(i*2.08+arc)+.0015*Math.sin(7*a-arc) - (j===0 ? .049*Math.max(0,-c) : 0);
      const x = (.092+tuck+fold)*s*radius-.015*h;
      const z = .061+(.118+tuck+fold)*c*radius-.012*h;
      const silver = i===7 || i===33 || i===35 || i===13;
      const tone = j===0 ? 0x241820 : silver && j<9 ? (j<6 ? 0xb2a398 : 0x776566) : tones[i%tones.length];
      const n = vertex(k,[x,y,z],[s*radius,h-.08*c*radius,c*radius],tone);
      const next = j*ring+(i+1)%ring;
      if (j) k.idx.push(n-ring,next-ring,n,n,next-ring,next);
    }
  }
  // A twist pinned just to one side, with two fine gold prongs.
  k.ball(-.018,1.631,-.014,.062,16,10,0x37232a,0,.91);
  for (let i=0;i<5;i++) {
    const lock: Point[] = [];
    for (let j=0;j<12;j++) {
      const a = j*.39-.7, b = tau*i/5+.29*a;
      lock.push([-.018+.061*Math.cos(a)*Math.cos(b),1.631+.053*Math.sin(a),-.014+.061*Math.cos(a)*Math.sin(b)]);
    }
    k.pipe(lock,.005,.001,5,i===1 ? 0x887372 : 0x54383a);
  }
  for (const y of [1.614,1.624])
    k.pipe([[-.084,y,-.016],[.044,y+.033,-.041]],.002,.0025,5,gold,CAT.METAL);
}

// The amber acetate deepens at the brow. Keep the lenses open so both
// the eyes and their expression remain legible in a small print.
function glasses(k: Kit, side: number) {
  const colors = [0x7b321c,0xf1a239,0x8d391c,0x441f1d,0xb8541f,0x642515,0x612920];
  const start = k.pos.length/3, count = 24, band = 6;
  for (let i=0;i<count;i++) {
    const a = tau*i/count, c = Math.cos(a), s = Math.sin(a), r = .0027+.0011*s;
    for (let j=0;j<band;j++) {
      const radial = Math.cos(tau*j/band), depth = Math.sin(tau*j/band);
      const x = side*(.034+(.028+r*radial)*c+.0025*s);
      const y = 1.506+(.020+r*radial)*s+.0025*c;
      const z = .161-.008*c+r*depth;
      const n = vertex(k,[x,y,z],[side*c*radial,s*radial,depth],colors[i%colors.length]);
      const b = start+((i+1)%count)*band, next = (j+1)%band;
      k.idx.push(n,b+j,b+next,n,b+next,n-j+next);
    }
  }
  k.pipe([[side*.061,1.511,.153],[side*.069,1.509,.145],[side*.077,1.505,.091],
    [side*.079,1.495,.059]],.0032,.0024,6,0x692820)
    .ball(side*.062,1.511,.155,.0026,6,4,gold,CAT.METAL)
    .ball(side*.076,1.46,.071,.005,7,4,gold,CAT.METAL)
    .pipe([[side*.076,1.46,.071],[side*.078,1.443,.074]],.0015,.0015,5,gold,CAT.METAL)
    .ball(side*.078,1.442,.074,.0065,8,5,gold,CAT.METAL,1.3)
    .ball(side*.078,1.442,.078,.005,7,4,0x0f998b,0,1.36);
}

export function momHead() {
  const k = new Kit();
  upsweep(k);
  glasses(k,-1);
  glasses(k,1);
  k.pipe([[-.007,1.507,.168],[0,1.510,.17],[.007,1.507,.168]],.0019,.0019,6,gold,CAT.METAL);
  return k.geometry();
}
