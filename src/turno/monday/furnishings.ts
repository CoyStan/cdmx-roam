import {
  BufferAttribute, BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, SRGBColorSpace,
} from "three";
import type { Game } from "../../core/types";
import { dress } from "../../core/env";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

type Point = [number,number,number];
const tau = Math.PI*2;
const honey = 0xb36a3b, pine = 0xcd8c52, endgrain = 0x82432c, dark = 0x542e24;
const enamel = 0x186363, ink = 0x193b58, cobalt = 0x194582, brass = 0xe6ad57;
const linen = 0xfff1ce, leather = 0x9a482a, black = 0x22232b;

const crops = {
  blanket: [4,4,240,240], rug: [260,4,240,240], pages: [4,260,252,154],
  film: [4,428,248,32], ticket: [4,468,126,40], stub: [142,468,110,40],
  shadow: [272,260,100,100],
  jacket: [388,260,112,112], patch: [272,388,108,108], boards: [392,388,112,112],
} as const;
type Crop = typeof crops[keyof typeof crops];

// All the print work shares a small sheet. The two weaves share a stepped
// diamond but use different dyes, a broad centre on the bed and a runner
// of small flowers on the floor. Generate once on entering the apartment.
function printSheet() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  let seed = 308;
  function noise() { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
  function rect(x:number,y:number,w:number,h:number,tone:string) {
    c.fillStyle=tone; c.fillRect(x,y,w,h);
  }
  function dot(x:number,y:number,r:number,tone:string) {
    c.beginPath(); c.arc(x,y,r,0,tau); c.fillStyle=tone; c.fill();
  }
  function loom(area: Crop, dyes: string[], bed: boolean) {
    const [x,y,w,h] = area;
    c.save(); c.translate(x,y);
    rect(-4,-4,w+8,h+8,dyes[0]);
    function diamond(cx:number,cy:number,n:number,pitch:number,colour:number) {
      for (let j=-n; j<=n; ++j) {
        const a=(n-Math.abs(j))*pitch;
        rect(cx-a-pitch/2,cy+(j-.5)*pitch,a*2+pitch,pitch,dyes[colour]);
      }
    }
    for (const side of [0,1]) {
      c.save();
      if (side) { c.translate(w,h); c.rotate(Math.PI); }
      let yy=3;
      for (const [thickness,col] of [[4,4],[3,3],[7,1],[2,4],[3,2],[5,3],[2,4],[12,0],[3,2],[2,4],[5,1],[3,2]]) {
        if (!bed && yy>30) break;
        rect(-4,yy,w+8,thickness,dyes[col]);
        yy+=thickness;
      }
      for (let i=0; i<8; ++i) {
        diamond(15+i*30,bed?34:17,3,2,4);
        diamond(15+i*30,bed?34:17,1,2,bed?2:1);
      }
      rect(3,0,4,h,dyes[1]); rect(9,0,2,h,dyes[3]);
      c.restore();
    }
    if (bed) {
      for (let i=0; i<9; i++) diamond(120,120,22-i*2,3,[1,3,4,0,2,1,3,4,2][i]);
      for (const x of [30,210]) for (let j=0;j<3;++j) diamond(x,79+j*41,5,2,j===1?3:2);
    } else {
      for (let i=0; i<3; i++) {
        const y = 59+i*61;
        for (const x of [73,167]) {
          diamond(x,y,9,3,3); diamond(x,y,7,3,1); diamond(x,y,4,3,2); diamond(x,y,1,3,4);
        }
        for (const x of [28,120,212]) diamond(x,y,4,2,1);
      }
    }
    for (let i=0;i<240;i+=2) {
      rect(i,0,1,h,"#1c0c1a1f"); rect(0,i,w,1,i%4?"#fff7da14":"#180d2617");
    }
    for (let i=0;i<420;i++) rect(noise()*236,noise()*239,1+noise()*5,1,"#fff6d535");
    c.restore();
  }
  loom(crops.blanket,["#af2545","#22264d","#eb6936","#f4ab35","#ffe6b1"],true);
  loom(crops.rug,["#1d545b","#e29e3f","#e6684d","#faf0c3","#152d40"],false);

  // A pencilled field book. The car on the first page is the one that
  // drove off with the address during the very first shift.
  const navy="#163951", paper="#ffedcc", gold="#ffbb3c", red="#bf4532";
  c.save(); c.translate(4,260);
  rect(-4,-4,260,162,paper);
  for (let i=13;i<154;i+=12) rect(2,i,247,.72,"#a8a08f");
  rect(122,0,8,154,"#bd805436"); rect(124,0,2,154,"#7950355c");
  rect(12,12,96,64,"#397980"); dot(33,33,13,gold);
  for (let i=0;i<12;i++) rect(12+8*i,44-noise()*19,8,29+noise()*4,navy);
  rect(12,60,96,18,"#89726b");
  c.fillStyle="#ef6a23";
  c.beginPath(); c.moveTo(22,62); c.quadraticCurveTo(24,51,39,51);
  c.bezierCurveTo(51,31,74,34,79,51); c.quadraticCurveTo(94,50,96,65);
  c.lineTo(22,65); c.closePath(); c.fill();
  c.fillStyle=navy;
  c.beginPath(); c.moveTo(44,51); c.quadraticCurveTo(61,29,75,51); c.fill();
  rect(58,40,2,12,"#f97b34"); rect(24,59,5,3,paper);
  for (const x of [38,80]) { dot(x,65,7,navy); dot(x,65,3,paper); }
  c.save(); c.translate(22,11); c.rotate(-.31); rect(-13,-4,35,8,"#e6c87cd9"); c.restore();
  c.fillStyle=navy; c.font="italic bold 15px serif";
  c.fillText("Roma Norte",14,99,99);
  c.fillStyle=red; c.font="bold 15px sans-serif"; c.fillText("LUNES",143,28);
  for (let i=0;i<4;++i) {
    const x=143+i*25;
    rect(x,38,19,19,navy); rect(x+1,39,17,17,paper);
  }
  c.strokeStyle=red; c.lineWidth=2.6;
  c.beginPath(); c.moveTo(146,44); c.lineTo(152,50); c.lineTo(167,31); c.stroke();
  for (let i=0;i<11;++i) {
    const x=i<3?15:143, y=i<3?108+i*12:72+(i-3)*10;
    c.strokeStyle=i===7?red:navy; c.lineWidth=1.3;
    c.beginPath(); c.moveTo(x,y);
    for (let q=0;q<8-i%3;q++) c.quadraticCurveTo(x+6+q*11,y-10*noise(),x+11+q*11,y+2*noise());
    c.stroke();
  }
  c.restore();

  // Sprockets, gate dividers and inverted skyline shapes on a cut strip.
  rect(0,424,260,40,"#472728");
  for (let i=0;i<6;i++) {
    const x = 6+i*41;
    rect(x,434,38,20,"#cd794d"); dot(x+5+i*4,439,3,"#f8d095");
    for (let j=0;j<7;j++) rect(x+j*5,454,5,-3-noise()*8,navy);
    for (let j=0;j<7;j++) for (const y of [429,456]) rect(x+j*6,y,3,3,paper);
  }
  // The first thing unpacked was the bus ticket. The coffee ring on it
  // has dried, and its matching baggage claim still sits in the case.
  rect(0,465,260,47,"#ffe2a2");
  for (const x of [4,142]) {
    rect(x,468,33,40,red);
    rect(x+6,473,21,25,paper); rect(x+8,477,17,10,navy);
    rect(x+9,497,4,5,navy); rect(x+20,497,4,5,navy);
    for (const i of [11,22]) dot(x+i,493,2,navy);
    rect(x+36,470,59,3,red); rect(x+36,503,59,3,red);
    c.fillStyle=navy; c.font="bold 20px sans-serif"; c.fillText("CDMX",x+36,496,60);
  }
  for (let i=0;i<7;i++) rect(112+2.4*i,473,1+noise(),30,navy);
  for (let i=0;i<6;i++) rect(105,469+7*i,1,3,navy);
  c.strokeStyle="#73301460"; c.lineWidth=3.5;
  c.beginPath(); c.arc(56,462,30,.13,2.8); c.stroke();
  dot(84,481,4,"#71311555"); dot(56,488,1.7,"#71311555");
  c.clearRect(101,468,7,4); c.clearRect(101,504,7,4);
  c.globalCompositeOperation="destination-out"; dot(29,474,4,navy);
  c.globalCompositeOperation="source-over";

  const shade=c.createRadialGradient(322,310,0,322,310,50);
  shade.addColorStop(0,"rgba(33,13,14,.57)"); shade.addColorStop(.52,"rgba(34,13,15,.34)");
  shade.addColorStop(1,"rgba(38,16,17,0)");
  c.fillStyle=shade; c.fillRect(272,260,100,100);
  // A record jacket, a faded travel patch, long grain for the desktop.
  rect(384,256,120,120,"#eb6d40"); dot(451,302,29,gold);
  for (let i=0;i<8;i++) {
    rect(388+i*14,315+Math.cos(i*.82)*19,12,34,navy);
    rect(391+i*14,322+Math.cos(i*.82)*19,4,6,paper);
  }
  rect(388,347,112,25,navy); c.fillStyle=paper; c.font="bold italic 17px serif";
  c.fillText("La colonia",397,365,95);
  rect(268,384,116,116,paper); dot(326,441,52,navy); dot(326,441,48,"#d7503b");
  dot(326,440,27,gold);
  for (const i of [0,1]) {
    c.beginPath(); c.moveTo(286+i*26,464); c.lineTo(312+i*26,422+i*7);
    c.lineTo(343+i*26,464); c.fillStyle=i?navy:"#39656a"; c.fill();
  }
  rect(388,384,120,120,"#af6539");
  for (let i=0;i<130;i++) {
    c.strokeStyle=i%2?"#f9cb8655":"#53241e31"; c.lineWidth=noise()*1.6;
    const z=389+noise()*110;
    c.beginPath(); c.moveTo(389,z); c.quadraticCurveTo(452,z+7*noise()-3,505,z+4*noise()-2); c.stroke();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

// The flexible pieces and contact shade all fit in one indexed draw.
// Each surface runs from top left to bottom right in its own printed crop.
class Fabric {
  private positions: number[]=[];
  private uv: number[]=[];
  private indices: number[]=[];
  grid(crop: Crop, nx:number, ny:number, sample:(u:number,v:number)=>Point) {
    const [x,y,w,h] = crop, start = this.positions.length/3;
    for (let j=0;j<=ny;++j) for (let i=0;i<=nx;++i) {
      const u=i/nx, v=j/ny;
      this.positions.push(...sample(u,v)); this.uv.push((x+u*w)/512,1-(y+v*h)/512);
      if (!i || !j) continue;
      const n=start+j*(nx+1)+i;
      this.indices.push(n-nx-2,n-1,n-nx-1,n-1,n,n-nx-1);
    }
  }
  flat(crop: Crop, x:number,y:number,z:number,w:number,h:number,angle=0) {
    const c=Math.cos(angle), s=Math.sin(angle);
    this.grid(crop,1,1,(u,v)=>{
      const a=(.5-u)*w, b=(.5-v)*h;
      return [x+a*c+b*s, y, z-a*s+b*c];
    });
  }
  shade(x:number,y:number,z:number,w:number,h:number) {
    this.flat(crops.shadow,x,y+.0015,z,w,h);
  }
  geometry() {
    const geo = new BufferGeometry();
    geo.setAttribute("position",new Float32BufferAttribute(this.positions,3));
    geo.setAttribute("uv",new Float32BufferAttribute(this.uv,2));
    geo.setIndex(this.indices); geo.computeVertexNormals();
    return geo;
  }
}

function pillow(k:Kit,x:number,y:number,z:number,angle:number,cream:boolean) {
  const c=Math.cos(angle), s=Math.sin(angle);
  const width=cream ? .79 : .635, depth=cream ? .4 : .334;
  // A pinched seam and a little slack in the middle, with a different
  // crease at each corner. The two cases sit at slightly different angles.
  for (const side of [-1,1]) {
    const start=k.pos.length/3;
    for (let i=0;i<=6;i++) for (let j=0;j<=10;j++) {
      const u=j/5-1, v=i/3-1, a=u*width*.5*(1-.055*v*v), b=v*depth*.5*(1-.074*u*u);
      const fill = Math.pow(Math.max(0,(1-u*u)*(1-v*v)),.48);
      const top = y-.048*v+side*fill*(.097+.005*Math.sin(j*2.65))-.021*(1-Math.abs(u));
      const n=start+i*11+j, slope=.13+fill;
      k.pos.push(x+a*c+b*s,top,z-a*s+b*c);
      const nx=.36*u, nz=.58*v+.18*slope*side, ny=side*slope;
      const f=127/Math.hypot(nx,ny,nz);
      k.nor.push(f*nx,f*ny,f*nz);
      if (cream) k.tone.push(245,225,190,0);
      else if (j===1||j===9) k.tone.push(244,185,84,0);
      else k.tone.push(35,127,119,0);
      if (i&&j) k.idx.push(n-12,n-1,n-11,n-1,n,n-11);
    }
  }
}

function bedroom(k:Kit, fabric:Fabric) {
  const x=11.275;
  fabric.shade(x,0,-2.74,1.3,2.68);
  for (const side of [-1,1]) {
    const u=x+side*.507;
    k.box(u,.431,-3.717,.078,.862,.077,endgrain)
     .box(u,.145,-1.732,.071,.29,.068,endgrain)
     .ball(u,.873,-3.717,.056,8,5,pine,CAT.TRIM)
     .box(u,.236,-2.72,.059,.12,1.976,honey)
     .box(u,.267,-2.72,.064,.021,1.976,pine);
    fabric.shade(u,0,-3.717,.31,.34);
    fabric.shade(u,0,-1.732,.26,.3);
  }
  k.box(x,.177,-2.711,1.018,.076,1.963,dark)
   .box(x,.249,-1.707,1.054,.133,.06,honey)
   .box(x,.763,-3.717,1.023,.065,.054,honey)
   .box(x,.798,-3.717,1.031,.026,.069,pine);
  for (let i=-5;i<=5;i++) k.box(x+i*.082,.55,-3.709,.052,.407,.026,i%2?honey:pine);
  k.box(x,.373,-2.679,1.064,.179,2.008,0xf6e7d1)
   .box(x,.316,-2.679,1.075,.017,2.016,0xdec5a3)
   .box(x,.447,-2.679,1.07,.016,2.014,linen);
  pillow(k,x+.028,.568,-3.451,.08,true);
  pillow(k,x-.022,.682,-3.36,-.09,false);

  // The blanket rolls gently over the rails and buckles where the
  // bedroll presses it down. The same edge function anchors the fringe.
  const wrap=(u:number,v:number):Point=>{
    const r=u*2-1, skirt=Math.max(0,(Math.abs(r)-.789)/.211);
    const fold=Math.sin(v*22.4+u*1.14)+.48*Math.cos(46*v);
    const a=x+Math.sign(r)*(Math.min(.789,Math.abs(r))*.667+skirt*(.06-.025*skirt+.004*fold));
    const b=.501+(.018*Math.cos(18*u)+.012*fold)*(.53+v*.43)-skirt*skirt*(.244+Math.cos(14*v)*.02);
    return [a,b,-3.133+v*1.441+.018*Math.sin(u*13+v)];
  };
  fabric.grid(crops.blanket,22,18,wrap);
  for (const u of [0,1]) for (let j=0;j<23;++j) {
    const [a,b,c]=wrap(u,.032+j*.0426);
    k.pipe([[a,b,c],[a+Math.sin(j)*.003,b-.052-Math.cos(j*2.4)*.01,c+.005]],.007,.004,4,j%4?linen:0xeca039);
  }
  const r=.093, y=.582, z=-1.895;
  k.pipe([[x-.388,y,z],[x+.388,y,z]],r,r,14,0xd9a95f);
  for (const side of [-1,1]) {
    for (const d of [.208,.353]) {
      const a=x+side*d;
      k.pipe([[a-.017,y,z],[a+.017,y,z]],.097,.097,14,d<.3?leather:enamel);
    }
    // Concentric folded fabric on the visible ends of the roll.
    const edge=x+side*.388;
    const start=k.pos.length;
    k.lathe(edge,z,[[0,y],[r,y]],14,linen);
    for (let n=start;n<k.pos.length;n+=3) {
      const dx=k.pos[n]-edge;
      k.pos[n]=edge; k.pos[n+1]=y+dx;
      k.nor[n]=127*side; k.nor[n+1]=0; k.nor[n+2]=0;
    }
    const spiral:Point[]=[];
    for (let j=0;j<=28;j++) {
      const d=j*.00293;
      spiral.push([edge+side*.003,y+Math.sin(j*.54)*d,z+Math.cos(j*.54)*d]);
    }
    k.pipe(spiral,.0035,.0035,3,0xb17c42);
  }

  const rug=(u:number,v:number):Point=>[9.935+u*.804+.006*Math.cos(v*27),
    .012+.0035*Math.sin(12*u+23*v),-3.129+v*1.565+.011*Math.sin(u*24)];
  fabric.grid(crops.rug,8,14,rug);
  for (let i=0;i<2;++i) for (let j=0;j<17;++j) {
    const [a,b,c]=rug((j+.5)/17,i);
    k.pipe([[a,b,c],[a+.007*Math.sin(j),.009,c+(i?1:-1)*(.031+.008*Math.sin(j*4))]],.008,.005,4,linen);
  }
}

function bedside(k: Kit, fabric: Fabric) {
  const x=10.37, z=-3.525;
  fabric.shade(x,0,z,.898,.923);
  for (const u of [-.194,.194]) for (const v of [-.173,.206]) {
    k.box(x+u,.254,z+v,.037,.508,.037,endgrain);
    fabric.shade(x+u,0,z+v,.172,.158);
  }
  k.box(x,.509,z+.02,.5,.04,.51,honey)
   .box(x,.141,z+.02,.43,.028,.446,enamel)
   .box(x,.43,z+.018,.422,.113,.439,0x1d4844)
   .box(x,.434,z+.243,.409,.094,.018,enamel)
   .disc(x,.44,z+.255,.024,9,brass,CAT.GOLD)
   .ball(x,.439,z+.266,.014,6,3,brass,CAT.GOLD);
  // A scuffed seven-inch sleeve under the blue drawer.
  k.box(x-.061,.258,z+.196,.197,.197,.019,0xb7432c)
   .disc(x+.011,.26,z+.182,.093,22,black,CAT.TRIM)
   .disc(x+.011,.26,z+.183,.032,12,0xdd6556,CAT.TRIM)
   .box(x-.071,.258,z+.213,.198,.197,.009,0xf8eacc);
  fabric.grid(crops.jacket,1,1,(u,v)=>[x-.168+u*.193,.354-v*.193,z+.2185]);
  for (let i=0;i<4;i++) {
    const u=x+.065+i*.033, h=.145+i%3*.024;
    k.box(u,.155+h/2,z+.095,.032,h,.218,[0xd79e3c,0x24577b,0x9f4834,0x678f70][i]);
    for (const v of [.172,.18,.251]) k.box(u,v,z+.205,.028,.003,.003,linen);
  }
  fabric.shade(x,.529,z,.31,.31);
  k.lathe(x,z,[[.062,.529],[.077,.538],[.078,.558],[.061,.566],[.092,.603],[.083,.669],
    [.039,.696],[.027,.739],[.021,.743]],12,cobalt,CAT.GLASS)
    .lathe(x,z,[[.021,.736],[.021,.865],[0,.875]],8,brass,CAT.GOLD)
    .lathe(x,z,[[.092,.612],[.093,.631],[.089,.645]],12,linen,CAT.TRIM)
    .lathe(x,z,[[.094,.969],[.092,.985],[0,.985]],16,0xfbcc8a,CAT.WARM)
    .lathe(x,z,[[.164,.784],[.164,.795],[.157,.8]],24,brass,CAT.TRIM);
  // Faceted accordion folds catch different amounts of sun along the shade.
  for (let j=0;j<32;j++) {
    for (const i of [j,j+1]) {
      const a=tau*i/32, dx=Math.cos(a), dz=Math.sin(a), d=i%2 ? .013 : 0;
      for (const [r,h] of [[.16,.792],[.096,.976]]) {
        k.pos.push(x+(r-d)*dx,h,z+(r-d)*dz);
        k.nor.push(119*dx,41,119*dz);
        k.tone.push(255,j%2?190:217,j%2?100:137,CAT.WARM);
      }
    }
    const n=k.pos.length/3;
    k.idx.push(n-4,n-3,n-2,n-2,n-3,n-1);
  }
  k.ball(x,.985,z,.017,6,3,brass,CAT.GOLD)
   .ball(x,.879,z,.043,7,5,linen,CAT.WARM);
  alarmClock(k,fabric);
}

function alarmClock(k: Kit, fabric: Fabric) {
  // Red enamel with a small hand set for the morning shift.
  const x=10.227,y=.613,z=-3.35,red=0xc34331;
  fabric.shade(x,.529,z,.184,.151);
  const start=k.pos.length;
  k.pipe([[x,y,z-.027],[x,y,z+.026]],.065,.066,18,red,CAT.TRIM)
   .disc(x,y,z-.027,.065,18,red,CAT.TRIM,-1)
   .disc(x,y,z+.026,.066,18,brass,CAT.METAL)
   .disc(x,y,z+.027,.058,18,linen,CAT.TRIM);
  for (let i=0; i<12; i++) {
    const a=tau*i/12;
    k.disc(x+.048*Math.cos(a),y+.048*Math.sin(a),z+.028,i%3 ? .002 : .004,5,ink,CAT.TRIM);
  }
  for (const sign of [-1,1]) {
    k.pipe([[x+sign*.029,y-.046,z],[x+sign*.043,.531,z]],.006,.006,4,brass,CAT.GOLD)
     .ball(x+sign*.043,y+.05,z,.031,8,4,red,CAT.TRIM,.57);
  }
  k.pipe([[x,y,z+.03],[x-.017,y-.029,z+.03]],.004,.003,4,ink)
   .pipe([[x,y,z+.031],[x,y+.041,z+.031]],.003,.002,4,black)
   .disc(x,y,z+.035,.005,6,red,CAT.TRIM);
  // Turn the dial toward the foot of the bed and the door.
  const c=Math.cos(-.62),s=Math.sin(-.62);
  for (let i=start;i<k.pos.length;i+=3) {
    const u=k.pos[i]-x, v=k.pos[i+2]-z, a=k.nor[i], b=k.nor[i+2];
    k.pos[i]=x+c*u+s*v; k.pos[i+2]=z-s*u+c*v;
    k.nor[i]=c*a+s*b; k.nor[i+2]=-s*a+c*b;
  }
}

function arrivals(k:Kit, fabric:Fabric) {
  const x=11.222, z=-1.028, sea=0x255259, lining=0xeac28d;
  fabric.shade(x,0,z,1.28,.86);
  for (const a of [-.361,.361]) for (const b of [-.197,.197])
    k.box(x+a,.025,z+b,.053,.05,.044,dark);
  k.box(x,.067,z,.855,.053,.509,sea)
   .box(x,.095,z,.868,.021,.518,leather)
   .box(x,.116,z,.799,.025,.494,lining);
  for (const side of [-1,1]) {
    k.box(x+side*.411,.175,z,.035,.157,.517,sea)
     .box(x,.175,z+side*.241,.814,.157,.032,sea)
     .box(x+side*.411,.259,z,.04,.018,.524,leather)
     .box(x,.259,z+side*.242,.812,.018,.039,leather)
     .box(x+side*.206,.174,z-.26,.044,.167,.012,leather)
     .box(x+side*.206,.245,z-.272,.057,.042,.014,brass,CAT.GOLD)
     .box(x+side*.206,.232,z-.278,.023,.019,.009,dark);
  }
  k.pipe([[x-.091,.17,z-.251],[x-.091,.17,z-.303],[x-.072,.17,z-.325],
    [x+.072,.17,z-.325],[x+.091,.17,z-.303],[x+.091,.17,z-.251]],.013,.013,5,leather);
  for (const a of [-.091,.091]) k.box(x+a,.17,z-.262,.038,.038,.014,brass,CAT.METAL);
  for (let i=0;i<4;++i) {
    const y=.151+i*.045;
    k.box(x-.178,y,z,.35,.047,.376,[ink,0xcc6942,linen,0x649c8d][i],CAT.PLAIN,i%2 ? .042 : -.035);
    k.box(x+.181,y,z,.31,.047,.37,[0xf2ac34,enamel,ink,linen][i],CAT.PLAIN,-.02);
  }
  // Both hinges share one axis. The open lid shows an unclaimed luggage
  // ticket caught under a leather strap and a stitched mountain patch.
  const tilt=-.305, c=Math.cos(tilt), s=Math.sin(tilt);
  const at=(u:number,h:number,d:number):Point=>[x+u,.271+c*h-s*d,z+.23+s*h+c*d];
  const lid=(u:number,h:number,d:number,w:number,H:number,D:number,hex:number,cat=0)=>{
    const p=at(u,h,d);
    k.box(p[0],p[1],p[2],w,H,D,hex,cat,0,tilt);
  };
  lid(0,.251,0,.854,.511,.086,sea);
  lid(0,.25,-.044,.81,.47,.014,leather);
  lid(0,.25,-.054,.779,.432,.01,lining);
  for (const sign of [-1,1]) {
    lid(sign*.206,.251,-.065,.046,.494,.011,leather);
    lid(sign*.205,.49,-.073,.064,.041,.015,brass,CAT.METAL);
    lid(sign*.409,.255,-.048,.031,.506,.015,leather);
    const a=at(sign*.383,.238,-.06);
    k.pipe([[x+sign*.388,.257,z-.202],a],.009,.009,4,leather);
  }
  fabric.grid(crops.patch,1,1,(u,v)=>at(.087-u*.174,.408-v*.174,-.061));
  fabric.grid(crops.stub,1,1,(u,v)=>at(.345-u*.233,.18-.085*v-.025*u,-.061));

  // Two creased canvas sneakers. A rounded toe, a rolled collar and three
  // crossed laces fit inside the seam of each sole.
  for (const side of [-1,1]) {
    const a=10.358+side*.112, b=-.981+side*.061;
    fabric.shade(a,0,b,.282,.47);
    k.box(a,.026,b,.132,.05,.228,linen)
     .box(a,.069,b+.012,.124,.066,.221,0x315274)
     .box(a,.112,b+.071,.117,.069,.112,0x315274)
     .box(a,.147,b+.074,.097,.008,.079,black)
     .box(a,.062,b+.122,.115,.016,.009,leather)
     .lathe(a,b-.109,[[.062,.002],[.067,.011],[.067,.045],[.062,.054],[0,.054]],12,linen)
     .ball(a,.047,b-.105,.061,10,5,0xf7e3bb,CAT.TRIM,.75);
    for (const sign of [-1,1]) {
      k.box(a+sign*.063,.027,b,.011,.008,.23,0xcb4f42)
       .box(a+sign*.054,.148,b+.074,.014,.014,.109,linen);
    }
    for (let i=0;i<3;i++) for (const sign of [-1,1]) {
      const p=b-.079+i*.035;
      k.pipe([[a+.04*sign,.101,p],[a-.04*sign,.105,p+.028]],.004,.004,4,linen);
    }
  }
}

function camera(k: Kit, fabric: Fabric) {
  const x=7.245, z=-.9, steel=0xb6b4aa;
  fabric.shade(x,.776,z,.436,.254);
  fabric.shade(x,.776,z-.105,.266,.23);
  k.box(x,.866,z,.239,.17,.128,black)
   .box(x,.79,z,.238,.021,.131,steel,CAT.METAL)
   .box(x,.941,z,.237,.025,.134,steel,CAT.METAL)
   .box(x+.103,.858,z-.058,.036,.135,.044,0x292733,CAT.TRIM)
   .box(x,.964,z,.081,.04,.101,steel,CAT.METAL)
   .box(x,.989,z,.057,.011,.06,black)
   .box(x,.949,z-.067,.066,.009,.004,black)
   .box(x-.084,.872,z-.069,.022,.013,.009,0x923221)
   .lathe(x-.084,z,[[.024,.953],[.024,.971],[0,.971]],10,black)
   .lathe(x+.087,z,[[.023,.953],[.023,.971],[.016,.975],[0,.975]],10,brass,CAT.METAL)
   .lathe(x+.087,z,[[.01,.975],[.01,.983],[0,.983]],8,0xca4731);
  const rings = [[.061,.066,steel],[.078,.06,black],[.096,.062,steel],[.104,.058,black],
    [.146,.061,0x28292d],[.156,.061,0xead7a8],[.169,.06,black],[.176,.057,black]];
  let last=.052;
  for (const [end,r,col] of rings) {
    k.pipe([[x,.875,z-last],[x,.875,z-end]],r,r,18,col,col===steel?CAT.METAL:CAT.TRIM)
     .disc(x,.875,z-end,r,18,col,CAT.TRIM,-1);
    last=end;
  }
  k.disc(x,.875,-1.077,.044,20,0x395675,CAT.GLASS,-1)
   .disc(x,.875,-1.078,.035,18,0x151726,CAT.GLASS,-1)
   .disc(x-.015,.89,-1.079,.008,8,0x85c0d2,CAT.GLASS,-1)
   .disc(x+.005,.902,-1.079,.004,6,linen,CAT.GLASS,-1);
  // Red threaded strap loops over the edge, ending well above the floor.
  const loop:Point[]=[[x-.114,.909,z],[7.031,.787,-.909],[6.96,.787,-1.067],
    [6.938,.787,-1.234],[6.931,.598,-1.241],[6.871,.521,-1.243],
    [6.792,.516,-1.243],[6.743,.592,-1.238],[6.754,.79,-1.237],
    [6.82,.787,-.849],[7.094,.788,-.715],[7.359,.909,z]];
  k.pipe(loop,.011,.011,5,leather)
   .pipe(loop.map(([a,b,c]):Point=>[a+.005,b+.008,c-.006]),.003,.003,4,0xee9e47);
  for (const a of [7.434,7.492]) {
    k.lathe(a,-.734,[[.024,.776],[.024,.84],[0,.84]],10,black)
     .lathe(a,-.734,[[.025,.783],[.025,.833]],10,0xffbf3b)
     .lathe(a,-.734,[[.012,.84],[.012,.849],[0,.849]],8,steel,CAT.METAL);
    k.box(a,.807,-.758,.023,.027,.004,0xad2e33);
  }
}

function workLight(k: Kit, fabric: Fabric) {
  const x=6.47,z=-.835;
  fabric.shade(x,.776,z,.433,.335);
  k.lathe(x,z,[[.127,.776],[.127,.796],[.12,.802],[.058,.815],[.047,.834],[.018,.839]],14,brass,CAT.GOLD)
   .lathe(x,z,[[.128,.781],[.128,.789]],14,dark)
   .pipe([[x,.81,z],[x,1.16,z],[x,1.25,z],[6.498,1.298,-.856],[6.56,1.338,-.9],
     [6.625,1.332,-.947],[6.66,1.304,-.97],[6.66,1.264,-.97]],.012,.012,8,brass,CAT.GOLD)
   .ball(x,1.126,z,.029,8,5,brass,CAT.GOLD)
   .box(x-.036,1.126,z,.052,.017,.021,black,CAT.TRIM);
  const a=6.66,b=-.97;
  k.lathe(a,b,[[.17,1.105],[.165,1.131],[.079,1.22],[.049,1.241],[.049,1.253],[0,1.253]],18,enamel,CAT.METAL)
   .lathe(a,b,[[.172,1.105],[.172,1.116],[.166,1.119]],18,brass,CAT.GOLD)
   .lathe(a,b,[[0,1.228],[.074,1.211],[.16,1.112],[.166,1.106]],18,linen,CAT.WARM)
   .lathe(a,b,[[.036,1.249],[.033,1.282],[0,1.285]],10,brass,CAT.GOLD)
   .ball(a,1.125,b,.045,8,5,0xffd28e,CAT.WARM)
   .pipe([[a+.083,1.182,b],[a+.084,1.009,b]],.002,.002,4,brass,CAT.GOLD)
   .ball(a+.084,1.002,b,.011,6,3,brass,CAT.GOLD);
}

function notebook(k: Kit, fabric:Fabric) {
  const x=7.902,z=-.93,angle=.105;
  k.box(x,.785,z,.533,.016,.329,enamel,CAT.TRIM,angle)
   .box(x,.799,z,.517,.016,.317,0xd1ab78,CAT.PLAIN,angle);
  const fold=(u:number,v:number):Point=>{
    const dx=(.5-u)*.516, dz=(.5-v)*.316;
    const y=.808+.013*Math.sin(Math.abs(dx)*15.6)+Math.cos(8*v)*.001;
    return [x+dx*Math.cos(angle)+dz*Math.sin(angle),y,z-dx*Math.sin(angle)+dz*Math.cos(angle)];
  };
  fabric.grid(crops.pages,12,4,fold);
  // Two enamel clips, a pencil with a shaved tip, and a loose strip of six.
  for (const u of [.133,.192]) k.pipe([fold(u,.034),fold(u,.19)],.004,.004,5,brass,CAT.METAL);
  k.pipe([[8.248,.784,-1.144],[8.29,.784,-.869]],.008,.008,6,0xffb030)
   .pipe([[8.29,.784,-.869],[8.294,.784,-.846]],.008,.002,6,pine)
   .ball(8.294,.784,-.846,.002,5,3,black)
   .pipe([[8.248,.784,-1.144],[8.245,.784,-1.166]],.008,.008,6,0xe37874);
  fabric.grid(crops.film,18,1,(u,v)=>[8.037-u*.462,.78+.035*(u-.5)**2+.006*Math.sin(tau*u)**2,
    -.613-v*.059-u*.071]);
  fabric.shade(7.49,.776,-1.061,.295,.128);
  fabric.grid(crops.ticket,8,3,(u,v)=>{
    const dx=(.5-u)*.219, dz=(.5-v)*.086;
    return [7.49+dx*.975-dz*.222,.779+.013*u**6*(1-v),-1.061+dx*.222+dz*.975];
  });
  const a=8.532,b=-.88;
  fabric.shade(a,.776,b,.289,.237);
  k.lathe(a,b,[[.059,.776],[.068,.785],[.073,.894],[.068,.899],[.062,.872]],14,linen)
   .lathe(a,b,[[.068,.891],[.076,.895],[.076,.906],[.065,.905],[.064,.895]],14,cobalt,CAT.GLASS)
   .lathe(a,b,[[.068,.785],[.069,.804]],14,cobalt,CAT.TRIM)
   .lathe(a,b,[[.068,.87],[0,.87]],14,0x462718,CAT.GLASS)
   .pipe([[a+.065,.885,b],[a+.105,.881,b],[a+.115,.854,b],[a+.108,.825,b],[a+.065,.814,b]],.009,.009,6,cobalt,CAT.GLASS);
  for (let i=0;i<5;i++) {
    const t=i*tau/5;
    k.disc(a+Math.cos(t)*.021,.849+Math.sin(t)*.021,b-.07,.01,6,cobalt,CAT.TRIM,-1);
  }
  k.disc(a,.849,b-.072,.012,7,0xe69232,CAT.TRIM,-1);
}

function desk(k:Kit, fabric:Fabric) {
  const x=7.47;
  fabric.shade(x,0,-.882,2.611,.824);
  for (const a of [6.304,8.636]) {
    for (const b of [-1.14,-.645]) {
      fabric.shade(a,0,b,.255,.247);
      k.box(a,.367,b,.08,.734,.079,endgrain)
       .box(a,.66,b,.102,.162,.095,honey)
       .box(a,.045,b,.084,.065,.083,enamel);
    }
    k.box(a,.21,-.893,.045,.062,.48,honey)
     .box(a,.604,-.891,.049,.183,.499,honey);
  }
  k.box(x,.191,-.646,2.337,.073,.051,endgrain)
   .box(x,.633,-.89,2.334,.176,.47,dark)
   .box(x,.722,-.888,2.503,.04,.638,pine);
  for (let i=-1;i<=1;i++) {
    const u=x+i*.745;
    k.box(u,.621,-1.141,.73,.151,.044,honey)
     .box(u,.622,-1.164,.663,.107,.007,i?endgrain:0x22625e)
     .box(u,.622,-1.17,.646,.091,.008,i?honey:0x318579);
    for (const sign of [-1,1])
      k.disc(u+sign*.102,.63,-1.175,.02,8,brass,CAT.GOLD,-1);
    k.pipe([[u-.102,.63,-1.17],[u-.102,.627,-1.202],[u-.085,.611,-1.202],
      [u+.085,.611,-1.202],[u+.102,.627,-1.202],[u+.102,.63,-1.17]],.008,.008,5,brass,CAT.GOLD);
  }
  for (let i=-1;i<=1;i++) {
    const b=-.888+i*.2252;
    k.box(x,.749,b,2.58,.052,.224,i?pine:honey);
    fabric.flat(crops.boards,x,.776,b,i===0?-2.566:2.566,i===0?-.218:.218);
  }
  k.box(x,.745,-1.222,2.571,.018,.011,0x974824);
  workLight(k,fabric);
  camera(k,fabric);
  notebook(k,fabric);

  const u=8.361,v=-1.172;
  fabric.shade(u,0,v,.716,.411);
  const leg=(j:number,y:number):Point=>{
    const a=tau*j/3-.44, r=.198-.14*y;
    return [u+r*Math.cos(a),y,v+r*Math.sin(a)];
  };
  for (let j=0;j<3;++j) {
    const a=leg(j,.005);
    fabric.shade(a[0],0,a[2],.157,.137);
    k.pipe([a,leg(j,.433)],.025,.031,7,honey)
     .pipe([leg(j,.159),leg(j+1,.159)],.012,.012,6,pine);
  }
  k.lathe(u,v,[[0,.411],[.178,.411],[.197,.421],[.197,.457],[.19,.47],[0,.471]],18,endgrain)
   .lathe(u,v,[[.196,.441],[.2,.447],[.2,.454],[.195,.459]],18,brass,CAT.TRIM)
   .lathe(u,v,[[.167,.466],[.17,.484],[.149,.498],[0,.502]],18,enamel,CAT.TRIM);
  for (let j=0;j<10;j++) k.ball(u+.173*Math.cos(j*tau/10),.47,v+.173*Math.sin(j*tau/10),.008,5,3,brass,CAT.GOLD,.52);
}

/** Shell-local artwork. The room controller provides lighting, visibility and
 * collision bounds, so furnishing it never changes a running street scene. */
export function createFurnishings(g:Game) {
  const root = new Group(), k = new Kit(), fabric = new Fabric();
  root.name = "Foto Roma · La primera noche";
  desk(k,fabric);
  bedroom(k,fabric);
  bedside(k,fabric);
  arrivals(k,fabric);
  const geometry=k.geometry();
  if (geometry.attributes.position.count<65535)
    geometry.setIndex(new BufferAttribute(new Uint16Array(geometry.index!.array),1));
  const wood = new Mesh(geometry,furnitureMaterial());
  wood.name = "Foto Roma · Cámara y equipaje";
  const map = printSheet();
  const cloth = new Mesh(fabric.geometry(),dress(new MeshStandardMaterial({
    map, roughness:.95, transparent:true, alphaTest:.012,
  })));
  cloth.name = "Foto Roma · Tejidos y papel";
  wood.castShadow = !g.quality.mobile && g.quality.tier!=="low";
  cloth.receiveShadow = wood.receiveShadow = true;
  root.add(wood,cloth);
  return {
    root,
    dispose() {
      root.removeFromParent();
      wood.geometry.dispose();
      cloth.geometry.dispose();
      wood.material.dispose();
      cloth.material.dispose();
      map.dispose();
      map.image.width = map.image.height = 0;
    },
  };
}
