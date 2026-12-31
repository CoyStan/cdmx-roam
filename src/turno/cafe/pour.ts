import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh, MeshStandardMaterial, Sphere, Vector3,
} from "three";
import { reducedMotion } from "../../core/camera/boom";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { level } from "./cup-atole";
import { caught, first, last, PourSlice } from "./pour-flow";
import { peltre } from "./pour-peltre";

const {cos,sin,PI}=Math;
const smooth=(u:number)=>u<=0?0:u>=1?1:u*u*(3-2*u);
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const wave=[-.001,.0008,.003,.0007,-.001],slope=[-.21,-.47,0,.48,.22];

// The horizontal free surface meets a progressively wider part of the
// jug as it tips. One millimetre of overlap keeps the edge inside the wall.
function inner(y:number) {
  if (y<.011) return lerp(.058,.066,(y-.008)/.003);
  if (y<.032) return lerp(.066,.070,(y-.011)/.021);
  if (y<.078) return lerp(.070,.067,(y-.032)/.046);
  if (y<.120) return lerp(.067,.061,(y-.078)/.042);
  return y<.138?lerp(.061,.058,(y-.12)/.018):.058;
}

// One dynamic mesh shared by the surface inside the pitcher, the flow
// over the lip, the falling column and its small impact ring.
function atole(light:boolean) {
  const rows=light?13:22,n=light?8:12,neck=10,sides=light?16:24;
  let count=0;
  const index:number[]=[],colors:number[]=[];
  function grid(across:number,along:number,brightness:(i:number,j:number)=>number) {
    for (let i=0;i<=along;i++) for (let j=0;j<=across;j++) {
      const k=count++,shade=brightness(i,j);
      colors.push(shade,.58*shade,.237*shade);
      if (!i || !j) continue;
      const a=k-across-2;
      index.push(a,k-1,k,a,k,a+1);
    }
  }
  grid(1,rows,()=>.69);
  const poolCount=index.length;
  grid(n,neck,(i)=>.7+.24*i/neck);
  grid(n,rows,(_i,j)=>.91+.078*sin(j*2*PI/n));
  const columnCount=index.length;
  grid(sides,4,i=>i===2?1.35:1);
  const beads=light?0:4;
  for (let j=0;j<beads;j++) grid(6,4,()=>1.15);

  const geo=new BufferGeometry();
  const point=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  const normal=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  geo.setAttribute("position",point);geo.setAttribute("normal",normal);
  geo.setAttribute("color",new BufferAttribute(new Float32Array(colors),3));
  geo.setIndex(index);
  geo.boundingSphere=new Sphere(new Vector3(.21,.24,0),.59);
  const material=dress(new MeshStandardMaterial({vertexColors:true,roughness:.21}),"jarra-atole",shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",
      "totalEmissiveRadiance+=diffuseColor.rgb*(.113+.39*uNight);");
  });
  const mesh=new Mesh(geo,material);
  mesh.name="Hilo de atole";
  const work=new PourSlice();
  let vertex=0;
  function put(x:number,y:number,z:number,nx:number,ny:number,nz:number) {
    point.setXYZ(vertex,x,y,z);
    normal.setXYZ(vertex++,nx,ny,nz);
  }
  function ring(x:number,y:number,z:number,r:number,axisX:number,axisY:number,depth=r) {
    for (let j=0;j<=n;j++) {
      const a=2*PI*j/n,u=sin(a),v=cos(a);
      put(x+depth*axisX*u,y+depth*axisY*u,z+r*v,axisX*u,axisY*u,v);
    }
  }
  function impact(t:number,x:number,y:number,z:number,r:number,rate:number) {
    const calm=reducedMotion(),w=Math.sqrt(rate);
    const shift=calm?0:.0016*sin(91*t);
    for (let i=0;i<=4;i++) {
      const rad=r+w*(.0038*i+shift);
      const h=w*wave[i];
      for (let j=0;j<=sides;j++) {
        const a=j*2*PI/sides,dx=sin(a),dz=cos(a);
        put(x+rad*dx,y+h,z+rad*dz,slope[i]*dx,.94,slope[i]*dz);
      }
    }
    for (let i=0;i<beads;i++) {
      const u=(t*23+i*.251)%1,a=i*2.4+1.31;
      const rad=calm?0:(.0014+.00025*i)*w*sin(PI*u);
      const d=r+.004+.017*u;
      const cx=x+d*sin(a),cz=z+d*cos(a);
      // A 109 ms arc under gravity, fading in as the thread thickens.
      const cy=y+w*.058*u*(1-u);
      for (let k=0;k<=4;k++) {
        const q=k*PI/4,dy=cos(q);
        for (let j=0;j<=6;j++) {
          const b=j*PI/3,dx=sin(q)*sin(b),dz=sin(q)*cos(b);
          put(cx+rad*dx,cy+rad*dy,cz+rad*dz,dx,dy,dz);
        }
      }
    }
  }
  function update(t:number,lip:PourSlice,body:Vector3) {
    vertex=0;
    const c=cos(lip.tilt),s=sin(lip.tilt);
    const crest=Math.max(.188*c-.116*s,.151*c-.064*s,.138*c-.057*s);
    const h=crest+.0054*lip.rate-.027*(1-smooth(t/first))-.128*smooth((t-last)/(1-last));
    const hi=(h+s*.058)/c;
    let lo=.008,b=hi;
    for (let k=0;k<10;k++) {
      const y=(lo+b)*.5;
      if (h-c*y>s*inner(y)) lo=y;else b=y;
    }
    const height=body.y+h;
    for (let i=0;i<=rows;i++) {
      const y=lerp(lo,hi,.5-.5*cos(i*PI/rows));
      const x=(h-c*y)/s,d=Math.sqrt(Math.max(0,inner(y)**2-x*x));
      const u=body.x+c*x-s*y;
      put(u,height,lip.z-d,0,1,0);put(u,height,lip.z+d,0,1,0);
    }
    const hit=caught(t,work),nozzle=Math.min(last,t);
    const fill=work.release(hit).fill;
    let draw=poolCount;
    if (nozzle>hit) {
      const startX=body.x-.048*c-s*(h+s*.048)/c;
      const width=work.fall(t,t).radius;
      // A shallow sheet over the enamel gathers into a round stream
      // beyond the rolled lip. The bend is wider than the stream itself.
      const bend=.00525+width;
      for (let i=0;i<=5;i++) {
        const u=i/5;
        const x=lerp(startX,lip.x+bend,u);
        const y=lerp(height-.001,lip.y+bend,u*u)+.0017*sin(PI*u);
        const r=width*smooth(u*4);
        ring(x,y,lip.z,r,0,-1,r*.23);
      }
      for (let i=6;i<=neck;i++) {
        const u=(i-5)/(neck-5),a=PI*u*.5;
        const x=lip.x+bend*(1-sin(a)),y=lip.y+bend*cos(a);
        ring(x,y,lip.z,width,sin(a),-cos(a),width*(.23+.77*u*u));
      }
      for (let i=0;i<=rows;i++) {
        work.fall(t,lerp(nozzle,hit,i/rows));
        ring(work.x,work.y,work.z,work.radius,1,0);
      }
      draw=columnCount;
      if (hit>first) {
        impact(t,work.x,level(fill)*.001,work.z,work.radius,work.rate);
        draw=index.length;
      }
    }
    geo.setDrawRange(0,draw);
    point.needsUpdate=true;
    normal.needsUpdate=true;
    return fill;
  }
  return {mesh,update,dispose(){geo.dispose();material.dispose();}};
}

/** Place the unrotated root at the jarrito's foot. One complete gesture
 * lasts 2.5 s. The returned fraction drives the matching surface in the cup. */
export function createPour(g:Game) {
  const light=g.quality.mobile||g.quality.tier==="low";
  const root=new Group(),jug=peltre(light),drink=atole(light);
  root.name="La de Siempre · Servir";
  root.add(jug,drink.mesh);
  const lip=new PourSlice();
  let previous=-1,fill=0,dead=false;
  function sample(progress:number) {
    const t=progress>0?Math.min(1,progress):0;
    if (dead || t===previous) return fill;
    previous=t;
    root.visible=t<1;
    if (!root.visible) return fill=1;
    lip.release(t);
    const c=cos(lip.tilt),s=sin(lip.tilt);
    const over=.119+.002*lip.rate,high=.185+.002*lip.rate;
    jug.rotation.z=lip.tilt;
    jug.position.set(lip.x+over*c+high*s,lip.y+over*s-high*c,lip.z);
    fill=drink.update(t,lip,jug.position);
    return fill;
  }
  function dispose() {
    if (dead) return;
    dead=true;root.removeFromParent();
    jug.geometry.dispose();jug.material.dispose();drink.dispose();
  }
  sample(0);
  return {root,sample,dispose};
}
