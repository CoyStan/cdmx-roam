import { BufferAttribute, Color } from "three";
import { Kit } from "../../world/furniture-models";
import { cover, sign, type Rect } from "./books-art";
import { spots, tarp } from "./site";

export const ink=0x19283a, gold=0xffbf28, cream=0xffedbd, teal=0x118579;
export const red=0xe04632, pink=0xdc336a, blue=0x1752aa, wood=0xad683a, walnut=0x693927;
export const both = [-1,1];
const half = Math.PI/2;
const cube=new Kit().box(0,0,0,1,1,1,0), tint=new Color();
const gamma=(v:number)=>Math.round(Math.sqrt(v)*255);

/** Individually printed faces share one material with the plain joinery. */
export class Bookshop extends Kit {
  private decals: number[] = [];
  // Hundreds of slim, individually turned books. Transform the same six
  // Kit faces in place instead of allocating each corner and normal anew.
  override box(x:number,y:number,z:number,w:number,h:number,d:number,hex:number,cat=0,ry=0,rx=0) {
    const c=Math.cos(ry), s=Math.sin(ry), ct=Math.cos(rx), st=Math.sin(rx);
    tint.setHex(hex);
    const red=gamma(tint.r), green=gamma(tint.g), blue=gamma(tint.b);
    for (let i=0;i<cube.pos.length;i+=12) {
      const u=cube.nor[i]/127, v=cube.nor[i+1]/127, t=cube.nor[i+2]/127;
      const depth=v*st+t*ct, nx=u*c+depth*s, ny=v*ct-t*st, nz=-u*s+depth*c;
      const len=Math.hypot(nx,ny,nz), base=this.pos.length/3;
      for (let j=i;j<i+12;j+=3) {
        const a=cube.pos[j]*w, b=cube.pos[j+1]*h, e=cube.pos[j+2]*d;
        const f=b*st+e*ct;
        this.pos.push(x+(a*c+f*s),y+(b*ct-e*st),z+(-a*s+f*c));
        this.nor.push(nx/len*127,ny/len*127,nz/len*127);
        this.tone.push(red,green,blue,cat);
      }
      this.idx.push(base,base+1,base+2,base,base+2,base+3);
    }
    return this;
  }
  panel(x:number,y:number,z:number,w:number,h:number,rect:Rect,yaw=Math.PI,tilt=0) {
    const i=this.pos.length/3, a=Math.cos(yaw), b=Math.sin(yaw), t=Math.cos(tilt), s=Math.sin(tilt);
    for (const [u,v] of [[-1,1],[1,1],[1,-1],[-1,-1]]) {
      this.pos.push(x+(a*w*u-b*s*h*v)/2,y+t*h*v/2,z-(b*w*u+a*s*h*v)/2);
      this.nor.push(127*b*t,127*s,127*a*t);
      this.tone.push(255,255,255,0);
    }
    const [px,py,pw,ph]=rect;
    this.decals.push(i,px+1.5,py+1.5,px+pw-1.5,py+ph-1.5);
    this.idx.push(i,i+2,i+1,i,i+3,i+2);
    return this;
  }
  override geometry() {
    const g=super.geometry(), n=g.attributes.position.count;
    const uv=new Uint16Array(n*2), rgb=new Uint8Array(n*3);
    const U=(p:number)=>Math.round(p*65535/512), V=(p:number)=>65535-U(p);
    for (let i=0;i<n;i++) {
      uv[i*2]=U(496); uv[i*2+1]=V(224);
      for (let j=0;j<3;j++) rgb[3*i+j]=Math.round(this.tone[i*4+j]**2/255);
    }
    for (let k=0;k<this.decals.length;k+=5) {
      const i=this.decals[k], l=U(this.decals[k+1]), r=U(this.decals[k+3]);
      const a=V(this.decals[k+2]), b=V(this.decals[k+4]);
      uv.set([l,a,r,a,r,b,l,b],i*2);
    }
    g.deleteAttribute("tone");
    g.setAttribute("color",new BufferAttribute(rgb,3,true));
    g.setAttribute("uv",new BufferAttribute(uv,2,true));
    if (n<65536) g.setIndex(new BufferAttribute(new Uint16Array(g.index!.array),1));
    return g;
  }
}

// A few paperbacks lie askew on each pile. Covers, unbleached fore-edges
// and the tinted cloth spines stay legible from the moving overhead camera.
export function pile(k:Bookshop,x:number,y:number,z:number,id:number,n:number,side=0) {
  const angle=side*half+.109*Math.sin(id*17);
  const w=.221+.012*(id%4), d=.288+.015*(id%3);
  for (let j=0;j<n;j++) {
    const a=angle+.065*Math.sin(j*15+id);
    const c=[teal,red,blue,ink,wood,gold,pink][(j+id)%7];
    k.box(x,y+.019,z,w,.038,d,j%2 ? 0xe4c795 : cream,0,a)
     .box(x,y+.041,z,w+.01,.009,d+.006,c,0,a)
     .box(x-.5*w*Math.cos(a),y+.019,z+.5*w*Math.sin(a),.011,.041,d+.006,c,0,a);
    y+=.046;
  }
  k.panel(x,y+.001,z,w,d,cover(id),Math.PI+angle,half);
}

function clasp(k:Bookshop,s:number,end:number,z:number) {
  const x=s*tarp.half, y=tarp.height;
  const post=s*.602, base=z-end*.119;
  k.box(post,.882,base,.05,.425,.056,ink)
   .box(post,1.017,base,.067,.051,.073,gold)
   .box(post,.786,base,.065,.046,.073,cream)
   .pipe([[post,1.068,base],[x,1.068,z],[x,y-.052,z]],.023,.02,6,ink);
  const hook:[number,number,number][]=[];
  for (let i=0;i<=9;i++) {
    const a=.74+i*.535;
    hook.push([x+s*.063*Math.sin(a),y+.063*Math.cos(a),z]);
  }
  k.pipe(hook,.017,.014,6,gold);
  k.ball(...hook[0],.019,6,3,cream);
  k.ball(...hook[9],.017,6,3,cream);
}

function table(k:Bookshop,z:number,i:number) {
  const color=[teal,blue,pink][i];
  k.box(0,.706,z,1.26,.058,3.30,wood)
   .box(0,.632,z,1.19,.102,3.226,walnut)
   .box(0,.7375,z,1.274,.005,3.31,color);
  for (const s of both) {
    k.box(s*.519,.152,z,.041,.063,2.889,walnut)
     .box(s*.63,.585,z,.02,.296,3.30,color)
     .box(s*.635,.47,z,.026,.027,3.31,cream)
     .box(s*.636,.508,z,.026,.012,3.31,gold);
    for (const e of both) {
      k.box(s*.519,.355,z+e*1.414,.069,.71,.074,wood)
       .box(s*.519,.046,z+e*1.414,.084,.092,.091,ink);
      clasp(k,s,e,z+e*tarp.reach);
    }
    // Leave clear access below the far apron for the last box.
    if (i===2 && s>0) continue;
    k.box(0,.568,z+s*1.65,1.26,.33,.022,color);
    k.panel(0,.568,z+s*1.665,1.205,.298,sign(1+i),s<0 ? Math.PI : 0);
  }
  for (let j=0; j<7; j++) {
    if (j===3 && i===1) continue;
    for (let col=-1;col<=1;col++) {
      const seed=j*3+col+1;
      const x=col*.387+.029*Math.cos(seed*5);
      const mid=i===1 && j<3 ? z-1.428+j*.422 : z+(j-3)*.446+.023*Math.sin(seed*3);
      pile(k,x,.74,mid,8*i+(seed*3+j)%8,1+(seed*5+j*2)%4);
    }
  }
}

export function stalls(k: Bookshop) {
  spots.forEach((z,i)=>table(k,z,i));
  // The bookseller's high display interrupts the second run.
  const shelf=spots[1]-.10;
  k.box(0,.91,shelf,.734,.322,.46,walnut)
   .box(0,1.087,shelf,.74,.032,.48,wood)
   .box(0,1.204,shelf,.714,.2,.31,blue)
   .box(0,1.306,shelf,.733,.008,.338,gold);
  for (const s of both) {
    const yaw=s>0 ? 0 : Math.PI;
    k.panel(0,1.201,shelf+s*.158,.705,.185,sign(6),yaw)
     .panel(0,.92,shelf+s*.232,.703,.188,sign(4),yaw);
  }
  // Low double-sided rain hood over the comics. The lower edge leaves
  // eight centimetres above the eyelets when the cloth runs flat.
  const hood=spots[2]-.4;
  for (const s of both) {
    k.box(.742*s,.678,hood,.292,.049,.058,ink)
     .box(.873*s,.984,hood,.034,.626,.042,ink)
     .box(.873*s,1.256,hood,.042,.055,.052,gold)
     .box(.794*s,1.294,hood,.191,.028,.05,ink);
  }
  for (let i=0;i<12;i++) {
    const x=-.66+.12*i, c=i%2 ? red : cream;
    k.box(x,1.305,hood,.12,.038,.32,c);
    for (const s of both) k.box(x,1.256,hood+.15*s,.12,.072,.02,c);
  }
}

export function crate(signed: boolean) {
  const k=new Bookshop(), paint=signed ? blue : gold, trim=signed ? cream : red;
  k.box(0,.106,0,.746,.061,.546,walnut)
   .box(0,.232,0,.71,.211,.493,ink);
  for (const s of both) {
    for (const e of both) {
      k.box(s*.342,.262,e*.246,.055,.32,.054,wood)
       .pipe([[s*.248,.043,e*.208],[s*.321,.043,e*.208]],.043,.043,8,ink)
       .ball(s*.285,.043,e*.208,.04,7,4,ink);
    }
    for (let i=0;i<3;i++) {
      const y=.168+i*.089;
      k.box(0,y,s*.266,.774,.078,.029,paint)
       .box(.372*s,y,0,.028,.078,.517,paint);
    }
    k.box(0,.396,s*.264,.777,.035,.044,trim)
     .box(s*.373,.396,0,.043,.035,.546,trim)
     .panel(0,.254,s*.284,.692,.186,sign(signed ? 4 : 5),s>0 ? 0 : Math.PI);
    for (const dx of [-.343,.343]) k.ball(dx,.396,s*.282,.012,5,3,ink);
    pile(k,s*.181,.338,.014,signed ? (s<0 ? 9 : 14) : (s<0 ? 19 : 16),s<0 ? 3 : 2);
  }
  return k.geometry();
}
