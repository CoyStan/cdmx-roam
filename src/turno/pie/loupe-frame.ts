import { BufferGeometry, Color, Float32BufferAttribute } from "three";

// Millimetres. The fourth channel labels the two optical surfaces on opaque
// pieces and stores the opacity of the moulded acrylic on the clear ones.
const tau = Math.PI*2, ink = 0x111a25, pearl = 0xeaf4eb, orange = 0xff6340;
export const surface = .024;
type Point = [number,number,number];
class Stock {
  private points:number[] = [];
  private paint:number[] = [];
  private index:number[] = [];
  private color = new Color();

  add(x:number,y:number,z:number,hex:number,shade=1,film=0) {
    const i=this.points.length/3;
    this.points.push(x*.001,y*.001,z*.001);
    const c=this.color.setHex(hex);
    this.paint.push(c.r*shade,c.g*shade,c.b*shade,film);
    return i;
  }
  strip(first:number,next:number,count:number,closed=true) {
    for(let i=0;i<(closed?count:count-1);i++) {
      const j=(i+1)%count;
      this.index.push(first+i,next+i,next+j, first+i,next+j,first+j);
    }
  }
  panel(a:Point,b:Point,c:Point,d:Point,tint:number,film=0) {
    const i=this.add(...a,tint,1,film);
    for(const v of [b,c,d])this.add(...v,tint,1,film);
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  dash(x:number,y:number,z:number,w:number,d:number,hex:number,angle=0) {
    const c=Math.cos(angle),s=Math.sin(angle);
    const corner=(a:number,b:number):Point=>[x+c*w*a-s*d*b,y,z+s*w*a+c*d*b];
    this.panel(corner(-.5,-.5),corner(-.5,.5),corner(.5,.5),corner(.5,-.5),hex);
  }
  disc(x:number,y:number,z:number,r:number,hex:number,n=12,film=0) {
    const m=this.add(x,y,z,hex,1,film);
    for(let i=0;i<n;i++) {
      const a=tau*i/n;
      this.add(x+r*Math.cos(a),y,z+r*Math.sin(a),hex,1,film);
      this.index.push(m,m+1+(i+1)%n,m+1+i);
    }
  }
  geometry(clear=false) {
    const geo=new BufferGeometry();
    geo.setAttribute("position",new Float32BufferAttribute(this.points,3));
    geo.setAttribute(clear?"color":"paint",new Float32BufferAttribute(this.paint,4));
    geo.setIndex(this.index);
    return geo;
  }
}

export function lightBox() {
  const k=new Stock();
  // Sides of the case, rolled chrome piping, enamel, then a flush white
  // gasket. A few sharp stops in the profile catch the shop window.
  let previous=-1;
  function edge(w:number,d:number,y:number,r:number,hex:number) {
    const n=7;
    let start=-1;
    for(let side=0;side<4;side++)for(let j=0;j<n;j++) {
      const a=(side+j/(n-1))*Math.PI/2;
      const x=(w-r)*(side===0||side===3?1:-1)+Math.cos(a)*r;
      const z=(d-r)*(side<2?1:-1)+Math.sin(a)*r;
      const id=k.add(x,y,z,hex,.9-.11*z/d-.04*x/w);
      if(start<0)start=id;
    }
    if(previous>=0)k.strip(previous,start,4*n);
    previous=start;
  }
  edge(260,176,0,12,ink);
  edge(264,180,3,16,0x263239);
  edge(265,181,5,17,0xa2acb0);
  edge(265,181,7,17,0x46555f);
  edge(265,181,15,17,0x162c38);
  edge(265,181,19,17,0x6a8288);
  edge(263,179,22,15,pearl);
  edge(260,176,23,12,0x718289);
  edge(259,175,23,11,ink);
  edge(246,165,23,4,0x254152);
  edge(245,164,23,3,0x061119);
  edge(244,163,23.5,2,0xc0e5df);
  edge(239,159,23.5,1,0xfffefd);
  const y=surface*1000;
  k.panel([-240,y,-160],[-240,y,160],[240,y,160],[240,y,-160],0xffffff,1);
  for(const x of [-251,251])for(const z of [-168,168]) {
    k.disc(x,23.25,z,4.1,ink);
    k.disc(x,23.46,z,3.2,0x9fb4b7);
    k.dash(x,23.7,z,4.6,1,ink,x*z>0?.65:-.31);
  }
  // Engraved scale, registration stops and the little illuminated rocker.
  for(let m=-23;m<=23;m++) {
    const major=m%5===0;
    k.dash(10*m,23.25,-166.2-(major?1.25:0),major?1.7:1,major?6:3.5,m===0?orange:0xbbc7bf);
  }
  for(const s of [-1,1]) {
    k.dash(s*248,23.24,0,7,2.4,orange);
    k.dash(s*248,23.24,5,4,.95,pearl);
    k.dash(s*248,23.24,-5,4,.95,pearl);
  }
  for(let i=0;i<8;i++)k.dash(-223+i*6,23.25,169,3,6,0x07141b,-.23);
  k.dash(209,23.28,169,27,9,ink);
  k.dash(209,23.5,169,23,7,0x43606c);
  k.dash(215,23.8,169,10,6,orange);
  k.disc(187,23.35,169,3.3,0x080f17);
  k.disc(187,23.58,169,2.2,0x6affca);
  return k.geometry();
}

export function loupe() {
  const k=new Stock(),n=128;
  // Hard and soft reflections sit on different steps of the turned bezel.
  // A second narrow outer radius makes the knurling visible in silhouette.
  function band() {
    let last=-1;
    return (radius:number,y:number,hex:number,polish=0,fluted=false)=>{
      let first=-1;
      for(let i=0;i<n;i++) {
        const a=i*tau/n, groove=fluted && i%2===0, r=radius-(groove?.85:0);
        const s=Math.sin(2*a+.07*y),bar=Math.cos(5*a+.14*y);
        const shine=.55+.37*s+.18*bar+.76*Math.max(0,1-Math.abs(bar)*4);
        const id=k.add(r*Math.cos(a),y,r*Math.sin(a),hex,(1+polish*(shine-1))*(groove?.36:1));
        if(!i)first=id;
      }
      if(last>=0)k.strip(last,first,n);
      last=first;
    };
  }
  const foot=band(),ring=band();
  foot(72,.3,0x163234);foot(75,.3,0x394854);
  foot(75,1.6,0xd5f3ec,.83);foot(72.2,2.2,0x4a7376,.53);
  ring(67,13,ink);ring(72.5,13,0x1a272f);
  ring(73.5,14.5,0xf5fffc,.92);ring(73.5,16,0x435059,.88);
  ring(74,16.4,ink);ring(75,17.4,0x55626c,.44,true);
  ring(75,23.5,0x293844,.4,true);ring(74,25,0x080e13);
  ring(73.7,26,0x9da9af,.94);ring(73,26.7,0xf5fbf9,.88);
  ring(72,26.9,0x6a838c,.92);ring(71.2,27,0x101924);
  ring(67,27,0x283441,.42);ring(66.6,27,0x060a0e);
  ring(65.5,26.4,0xf2e2cb,.94);ring(65,25,0x23394b,.68);
  k.disc(0,25,0,65,0xffffff,n,2);
  for(let i=-6;i<=6;i++) {
    const a=i*.096-Math.PI/2;
    k.dash(69.1*Math.cos(a),27.24,69.1*Math.sin(a),i%3===0?3.6:2,i===0?2.9:1.25,
      i===0?orange:pearl,a);
  }
  k.disc(0,27.25,69.1,1.65,orange);
  return k.geometry();
}

/** Four curved transparent feet, open between them to let light through. */
export function skirt() {
  const k=new Stock(),n=11;
  for(let i=0;i<4;i++) {
    let previous=-1;
    for(const [r,y,hex,alpha] of [[74,1.6,0xffffff,.6],[73.6,2.8,0xabefe6,.25],
      [71.2,11.5,0x41868d,.26],[71,13.5,0x263e4e,.66]]) {
      let first=-1;
      for(let j=0;j<n;j++) {
        const a=(i+.5)*Math.PI/2+.09*(j-5),edge=j===0||j===n-1;
        const id=k.add(r*Math.cos(a),y,r*Math.sin(a),edge?0xe5ffff:hex,1,edge?.72:alpha);
        if(!j)first=id;
      }
      if(previous>=0)k.strip(previous,first,n,false);
      previous=first;
    }
  }
  return k.geometry(true);
}
