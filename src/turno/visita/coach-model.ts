import { BufferAttribute, Color } from "three";
import { CAT, Kit } from "../../world/furniture-models";
import { print, type Mark } from "./coach-art";

export type Point=[number,number,number];
type Pair=[number,number];
export const navy=0x102f58, ink=0x101c28, rubber=0x222732, ivory=0xfff4db, orange=0xe64920;
export const aqua=0x26988e, green=0x1d655f, sun=0xffc441, bright=0xfff8d5, chrome=0xc4cdd0;
export const sides=[-1,1];
const tau=Math.PI*2, PI=Math.PI;

// Extend the street kit with printable faces. Axis is the outward normal's
// dominant signed axis. Winding is resolved when packing the indexed batch.
export class Coach extends Kit {
  private uv:number[]=[];
  private pen=new Color();
  private colors=new Map<number,Point>();
  surface(points:Point[],axis:number,tint:number,kind:number=CAT.PLAIN,coords?:Pair[]) {
    const a=points[0],b=points[1],c=points[2];
    const x=b[0]-a[0], y=b[1]-a[1],z=b[2]-a[2],h=c[0]-a[0],k=c[1]-a[1],l=c[2]-a[2];
    const dx=y*l-z*k, dy=z*h-x*l, dz=x*k-y*h, d=Math.sqrt(dx*dx+dy*dy+dz*dz);
    if (d<1e-9) return;
    const dir=Math.abs(axis)===1 ? dx : Math.abs(axis)===2 ? dy : dz;
    const f=(dir*axis<0?-127:127)/d;
    let rgb=this.colors.get(tint);
    if (!rgb) {
      const v=this.pen.setHex(tint);
      rgb=[Math.round(Math.sqrt(v.r)*255),Math.round(Math.sqrt(v.g)*255),Math.round(Math.sqrt(v.b)*255)];
      this.colors.set(tint,rgb);
    }
    const start=this.pos.length/3;
    for(let j=0;j<points.length;j++) {
      const p=points[j];
      this.pos.push(p[0],p[1],p[2]); this.nor.push(f*dx,f*dy,f*dz);
      this.tone.push(rgb[0],rgb[1],rgb[2],kind);
      if (coords) {
        this.uv[2*(start+j)]=coords[j][0]/1024;
        this.uv[2*(start+j)+1]=1-coords[j][1]/1024;
      }
    }
    this.idx.push(start,start+1,start+2);
    if (points.length===4) this.idx.push(start,start+2,start+3);
  }
  sign(points:[Point,Point,Point,Point],axis:number,rect:Mark,kind:number=CAT.PLAIN) {
    const [x,y,w,h]=rect;
    this.surface(points,axis,0xffffff,kind,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
  }
  side(s:number,x:number,z:number,y:number,w:number,h:number,rect:Mark,kind:number=CAT.PLAIN) {
    const a=z+s*w*.5,b=z-s*w*.5, t=y+h*.5,d=y-h*.5;
    this.sign([[s*x,t,a],[s*x,t,b],[s*x,d,b],[s*x,d,a]],s,rect,kind);
  }
  end(s:number,z:number,x:number,y:number,w:number,h:number,rect:Mark,kind:number=CAT.PLAIN) {
    const a=x-s*w*.5,b=x+s*w*.5,t=y+h*.5,d=y-h*.5;
    this.sign([[a,t,s*z],[b,t,s*z],[b,d,s*z],[a,d,s*z]],s*3,rect,kind);
  }
  override box(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,kind=0,ry=0,rx=0) {
    if (ry||rx) return super.box(x,y,z,w,h,d,tint,kind,ry,rx);
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,a=z-d/2;
    const lb:Point=[l,b,f],rb:Point=[r,b,f],lt:Point=[l,t,f],rt:Point=[r,t,f];
    const lb2:Point=[l,b,a],rb2:Point=[r,b,a],lt2:Point=[l,t,a],rt2:Point=[r,t,a];
    this.surface([lb,rb,rt,lt],3,tint,kind);
    this.surface([rb2,lb2,lt2,rt2],-3,tint,kind);
    this.surface([lt,rt,rt2,lt2],2,tint,kind);
    this.surface([lb2,rb2,rb,lb],-2,tint,kind);
    this.surface([lb2,lb,lt,lt2],-1,tint,kind);
    this.surface([rb,rb2,rt2,rt],1,tint,kind);
    return this;
  }
  override geometry() {
    const geo=super.geometry(), n=geo.attributes.position.count;
    const uv=new Float32Array(2*n);
    // Unprinted pieces sample a white texel just beyond the lower margin.
    for (let i=0;i<this.uv.length;i++) uv[i]=this.uv[i]??0;
    geo.setAttribute("uv",new BufferAttribute(uv,2));
    if (n<65535) geo.setIndex(new BufferAttribute(new Uint16Array(geo.index!.array),1));
    return geo;
  }
}

const wheels=[-3.162,2.465], radius=.51, well=.59;
const aft=-5.08, fore=3.25, centre=(aft+fore)*.5;
const bottom=.316, top=1.712, arch=1.137;

function flank(k:Coach,s:number) {
  function skin(points:Pair[]) {
    const left=points[0][0]<centre;
    const [u,v,w,h]=(s===-1)===left ? print.landscape:print.name;
    const edge=left?aft:centre;
    const uv=points.map(([z,y]):Pair=>{
      const x=(z-edge)/(centre-aft);
      return [u+w*(s<0?x:1-x), v+h*(top-y)/(top-bottom)];
    });
    k.surface(points.map(([z,y])=>[s*1.215,y,z]),s,0xffffff,CAT.PLAIN,uv);
  }
  const panel=(a:number,b:number,l:number,h:number)=>skin([[a,l],[b,l],[b,h],[a,h]]);
  panel(aft,centre,arch,top); panel(centre,fore,arch,top);
  panel(aft,wheels[0]-well,bottom,arch); panel(wheels[0]+well,centre,bottom,arch);
  panel(centre,wheels[1]-well,bottom,arch); panel(wheels[1]+well,fore,bottom,arch);
  for (const z of wheels) {
    // The side skin follows the tyre cutout. Its return lip shows the
    // shadowed wheel well even from next to the entry stairs.
    function arc(i:number,r:number):Pair { return [z-Math.cos(i*PI/16)*r,radius+Math.sin(i*PI/16)*r]; }
    for(let i=0;i<16;i++) {
      const a=arc(i,well),b=arc(i+1,well),c=arc(i+1,well+.024),d=arc(i,well+.024);
      skin([a,b,[b[0],arch],[a[0],arch]]);
      k.surface([a,b,c,d].map(([u,h])=>[s*1.222,h,u]),s,navy,CAT.TRIM);
      k.surface([[s*1.222,a[1],a[0]],[s*1.222,b[1],b[0]],[s*.82,b[1],b[0]],[s*.82,a[1],a[0]]],-2,ink,CAT.TRIM);
    }
    for(const n of sides) k.box(s*1.21,.412,z+n*(well+.011),.025,.198,.026,navy,CAT.TRIM);
    k.box(s, .34,z-well-.056,.36,.373,.042,rubber,CAT.TRIM);
  }
  // Compartments, hinge and latch hardware, amber clearance markers.
  for (const [a,b] of [[aft,-3.785],[-2.529,1.842],[3.088,fore]]) {
    k.box(s*1.211,.319,(a+b)/2,.026,.054,b-a,navy,CAT.TRIM)
     .box(s*1.214,.383,(a+b)/2,.017,.015,b-a,chrome,CAT.METAL);
  }
  const seams=[-2.48,-1.074,.332,1.738];
  for (const z of seams) {
    k.box(s*1.218,.765,z,.008,.769,.012,ink,CAT.TRIM)
     .box(s*1.221,.769,z+.008,.005,.764,.005,chrome,CAT.METAL);
  }
  k.box(s*1.219,1.148,-.37,.007,.013,4.22,navy,CAT.TRIM);
  for (let i=0;i<3;i++) {
    const z=(seams[i]+seams[i+1])*.5;
    k.box(s*1.227,.553,z,.021,.075,.193,ink,CAT.TRIM)
     .box(s*1.237,.57,z,.012,.026,.142,chrome,CAT.METAL);
    for(const j of sides) k.box(s*1.224,1.144,z+j*.487,.015,.031,.149,chrome,CAT.METAL);
  }
  for(const z of [-4.83,-2.336,.912,3.15]) {
    k.box(s*1.222,.514,z,.012,.058,.13,ink,CAT.TRIM)
     .box(s*1.231,.514,z,.01,.037,.104,z< -4?0xe93520:sun,CAT.YELLOW);
  }
  for (let i=0;i<9;i++) k.box(s*1.219,.671+.039*i,-4.497,.013,.019,.739,navy,CAT.TRIM);
  k.box(s*1.217,1.712,(aft+fore)*.5,.021,.034,fore-aft,chrome,CAT.METAL);
}

function wheel(k:Coach,s:number,z:number) {
  // Turn all the metal profiles on the local vertical axis and put the
  // complete assembly on its axle. Rims are recessed and carry ten nuts.
  const at=k.pos.length;
  k.lathe(0,0,[[0,.854],[.415,.854],[.482,.888],[.51,.93],[.51,1.122],[.485,1.164],
    [.429,1.184],[.323,1.188],[.304,1.17],[0,1.17]],24,rubber,CAT.TRIM)
   .lathe(0,0,[[.442,1.18],[.439,1.19],[.431,1.19],[.429,1.181]],24,0x383a3c,CAT.TRIM)
   .lathe(0,0,[[.328,1.176],[.317,1.203],[.29,1.204],[.253,1.19],[.237,1.19],
     [.221,1.202],[.162,1.205],[.136,1.224],[0,1.225]],24,chrome,CAT.METAL)
   .lathe(0,0,[[.252,1.19],[.251,1.195],[.241,1.195],[.24,1.19]],24,navy,CAT.TRIM)
   .lathe(0,0,[[.107,1.224],[.104,1.233],[.092,1.239],[0,1.24]],16,navy,CAT.METAL);
  for(let j=0;j<10;j++) {
    const a=tau*j/10,c=Math.cos(a),d=Math.sin(a);
    k.lathe(c*.267,d*.267,[[.023,1.197],[0,1.199]],7,ink,CAT.TRIM)
     .lathe(c*.171,d*.171,[[.022,1.204],[.021,1.222],[0,1.223]],6,0x525d69,CAT.METAL);
  }
  for (let i=at;i<k.pos.length;i+=3) {
    const x=k.pos[i],y=k.pos[i+1],a=k.nor[i],b=k.nor[i+1];
    k.pos[i]=y*s; k.pos[i+1]=radius-s*x; k.pos[i+2]+=z;
    k.nor[i]=s*b; k.nor[i+1]=-s*a;
  }
}

function roof(k:Coach) {
  // Continuous curved roof and caps with a shallow crown over the aisle.
  function corners(x:number,y:number,rear:number,front:number,r:number) {
    const points:Point[]=[];
    for(let corner=0;corner<4;corner++) {
      const a=corner===0||corner===3 ? x-r : r-x;
      const z=corner<2 ? front-r:rear+r;
      for(let j=0;j<=5;j++) {
        const t=(corner+j/5)*PI/2;
        points.push([a+r*Math.cos(t),y,z+r*Math.sin(t)]);
      }
    }
    return points;
  }
  const ribs=[
    corners(1.211,3.014,-5.335,5.17,.19),corners(1.216,3.073,-5.343,5.17,.2),
    corners(1.206,3.226,-5.32,5.135,.23),corners(1.167,3.303,-5.274,5.087,.245),
    corners(1.083,3.351,-5.196,5.004,.229),corners(.91,3.383,-5.12,4.926,.209),
  ];
  for (let i=0;i<ribs.length;i++) {
    const row=ribs[i];
    for (let j=0;j<row.length;j++) {
      const a=row[j], b=row[(j+1)%row.length];
      if (i===ribs.length-1) k.surface([a,b,[0,3.408,0]],2,ivory);
      else {
        const next=ribs[i+1];
        const axis=Math.abs(a[0]+b[0])>1.9 ? Math.sign(a[0]+b[0]) : 3*Math.sign(a[2]+b[2]);
        k.surface([a,b,next[(j+1)%row.length],next[j]],axis,i ? ivory:navy);
      }
    }
  }
  k.box(0,3.466,-1.31,1.738,.188,3.16,0xe6e5db)
   .box(0,3.56,-1.31,1.699,.02,3.124,ivory)
   .box(0,3.021,-.007,2.369,.043,10.157,0xb8b5a6);
  for (const s of sides) {
    for(let i=0;i<16;i++) k.box(s*.871,3.459,-2.52+i*.16,.014,.062,.095,ink,CAT.TRIM);
    for(const z of [-4.7,-1.3,1.87,4.812]) k.box(s*1.209,3.162,z,.022,.045,.136,z<0?orange:sun,CAT.YELLOW);
  }
}

export function bodywork(k:Coach) {
  k.box(0,.709,-.865,1.637,.754,8.32,ink,CAT.TRIM)
   .box(0,1.169,-.924,2.396,.18,8.306,navy,CAT.TRIM)
   .box(0,1.26,-.938,2.366,.034,8.314,0x615957,CAT.TRIM);
  for (const s of sides) {
    k.box(s*1.159,1.445,-.924,.103,.516,8.30,0x8b9188,CAT.TRIM);
    flank(k,s);
    for(const z of wheels) wheel(k,s,z);
  }
  roof(k);
}
