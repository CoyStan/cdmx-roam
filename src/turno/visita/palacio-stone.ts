import { BufferGeometry, Float32BufferAttribute, Int8BufferAttribute, Uint8BufferAttribute } from "three";

export type Point = [number,number,number];

// Outward-facing strips in the landmark's own metre grid, with the same
// gamma-two colours and panel codes as the skyline material. Hidden backs
// would be buried in masonry. Keep the painted and cut faces in one batch.
export class Relief {
  private xyz: number[] = [];
  private normals: number[] = [];
  private rgb: number[] = [];
  private panels: number[] = [];
  private index: number[] = [];

  get count() { return this.index.length; }

  face(color:number, a:Point, b:Point, c:Point, d?:Point, panel=0) {
    const u=b[0]-a[0], v=b[1]-a[1], w=b[2]-a[2];
    const x=c[0]-a[0], y=c[1]-a[1], z=c[2]-a[2];
    const nx=v*z-w*y, ny=w*x-u*z, nz=u*y-v*x;
    const first=this.panels.length, scale=(nz<0 ? -127 : 127)/Math.hypot(nx,ny,nz);
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.xyz.push(...p);
      this.normals.push(Math.round(nx*scale),Math.round(ny*scale),Math.round(nz*scale));
      this.rgb.push(color>>16,(color>>8)&255,color&255);
      this.panels.push(panel);
    }
    if (nz<0) {
      this.index.push(first,first+2,first+1);
      if (d) this.index.push(first,first+3,first+2);
    } else {
      this.index.push(first,first+1,first+2);
      if (d) this.index.push(first,first+2,first+3);
    }
  }

  panel(x:number,y:number,z:number,w:number,h:number,tint:number,code=0) {
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2;
    this.face(tint,[l,b,z],[r,b,z],[r,t,z],[l,t,z],code);
  }

  // Front-script strokes can also run along the sloping edge of a frieze.
  line(a:Point,b:Point,width:number,color:number) {
    const x=b[0]-a[0], y=b[1]-a[1], k=width*.5/Math.hypot(x,y);
    const u=-y*k, v=x*k;
    this.face(color,[a[0]-u,a[1]-v,a[2]],[b[0]-u,b[1]-v,b[2]],
      [b[0]+u,b[1]+v,b[2]],[a[0]+u,a[1]+v,a[2]]);
  }

  arc(x:number,y:number,z:number,inner:number,outer:number,color:number,n=18,ratio=1,dz=0) {
    const p=(i:number,r:number,d:number):Point =>
      [x+Math.cos(i*Math.PI/n)*r,y+Math.sin(i*Math.PI/n)*r*ratio,z+d];
    for (let i=0;i<n;i++) {
      const a=p(i,outer,dz), b=p(i+1,outer,dz);
      if (inner===0) this.face(color,[x,y,z],a,b);
      else this.face(color,p(i,inner,0),a,b,p(i+1,inner,0));
    }
  }

  geometry() {
    const geo=new BufferGeometry();
    geo.setAttribute("position",new Float32BufferAttribute(this.xyz,3));
    geo.setAttribute("normal",new Int8BufferAttribute(this.normals,3,true));
    geo.setAttribute("tone",new Uint8BufferAttribute(this.rgb,3,true));
    geo.setAttribute("panel",new Int8BufferAttribute(this.panels,1));
    geo.setIndex(this.index);
    return geo;
  }
}
