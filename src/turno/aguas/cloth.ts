import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Sphere, Vector3 } from "three";
import { spots, tarp } from "./site";

const {half,reach,height}=tarp;
const tau=Math.PI*2;
export const spindle={y:height-.066,offset:-.089,radius:.023};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
function ease(x:number) { const t=clamp(x); return t*t*(3-2*t); }

// The same vertex layout covers all three sheets. Two extra columns on
// each side turn the reinforced selvage over. Separate ribs carry the rolls
// so there is always fabric on the counter, even before the first pull.
export function cloth(small:boolean) {
  const nx=small?16:22, nz=small?32:44, arcs=small?10:14;
  const stride=nx+5, sheet=stride*(nz+1), batch=sheet+(arcs+1)*stride;
  const count=batch*spots.length;
  const points=new Float32Array(3*count), normals=new Float32Array(3*count);
  const uv=new Float32Array(2*count), index:number[]=[];
  function grid(first:number,rows:number) {
    for(let j=0;j<rows;j++) for(let i=0;i<stride-1;i++) {
      const a=first+j*stride+i;
      index.push(a,a+stride,a+1,a+1,a+stride,a+1+stride);
    }
  }
  const side=new Float32Array(stride), edge=new Float32Array(stride), tex=new Float32Array(stride);
  for(let i=0;i<stride;i++) {
    const s=2*(i-2)/nx-1;
    side[i]=Math.min(1,Math.max(-1,s));
    edge[i]=Math.max(0,2-i,i-(nx+2))*.5;
    tex[i]=.5+side[i]*(.435+edge[i]*.065);
  }
  for(let i=0;i<spots.length;i++) {
    grid(i*batch,nz);
    grid(i*batch+sheet,arcs);
    for(let j=0;j<batch;j++) uv[(i*batch+j)*2]=tex[j%stride];
  }
  const geometry=new BufferGeometry();
  const position=new BufferAttribute(points,3).setUsage(DynamicDrawUsage);
  const normal=new BufferAttribute(normals,3).setUsage(DynamicDrawUsage);
  const coords=new BufferAttribute(uv,2).setUsage(DynamicDrawUsage);
  geometry.setAttribute("position",position);
  geometry.setAttribute("normal",normal);
  geometry.setAttribute("uv",coords);
  geometry.setIndex(index);
  geometry.boundingSphere=new Sphere(new Vector3(0,1.25,spots[1]),7);

  // Finite differences through adjacent ribs give a smooth fold normal,
  // without accumulating triangle sums on either of the stationary tables.
  function shade(first:number) {
    for(let j=0;j<=nz;j++) for(let i=0;i<stride;i++) {
      const p=(first+j*stride+i)*3;
      const l=i===0?p:p-3, r=i===stride-1?p:p+3;
      const b=j===0?p:p-3*stride, f=j===nz?p:p+3*stride;
      const ax=points[f]-points[b],ay=points[f+1]-points[b+1],az=points[f+2]-points[b+2];
      const bx=points[r]-points[l],by=points[r+1]-points[l+1],bz=points[r+2]-points[l+2];
      const x=ay*bz-az*by, y=az*bx-ax*bz, z=ax*by-ay*bx;
      const inv=1/Math.max(1e-10,Math.sqrt(x*x+y*y+z*z));
      normals[p]=x*inv; normals[p+1]=y*inv; normals[p+2]=z*inv;
    }
  }

  function deform(table:number,run:number,sway:number,level:number,wind:number,time:number,moving:boolean) {
    const first=table*batch, center=spots[table], start=center-reach;
    const roller=start+spindle.offset;
    // The wound length is proportional to the annulus area. Leave one
    // wrap over the narrow core once the leading edge reaches the hooks.
    const radius=Math.sqrt(.066**2*(1-run)+spindle.radius**2*run);
    const rear=spindle.y+radius;
    const paidOut=run*(2*reach)-spindle.offset;
    const strength=Math.abs(wind);
    const phase=time*5.2+table*2.55;
    const wake=run*(moving ? .035+.17*strength : .009);
    for(let j=0;j<=nz;j++) {
      const t=j/nz;
      const z=roller+t*paidOut;
      const bow=4*t*(1-t);
      const drape=ease((z-roller)/.34)*ease((1-t)*paidOut/.29);
      const ridge=(z-start)*4.7-phase;
      const wave=Math.sin(ridge), flutter=Math.sin(2.84*ridge+time*2.3);
      const pull=sway*t+wind*bow*run*.064*wave;
      const arch=table===2 ? Math.abs(z-(center-.4)) : 10;
      const hood=1-ease((arch-.274)/.31);
      // Guide the body of the cloth between the pillars. At the very
      // front the two hands take over, including the final alignment.
      const offset=pull*(1-hood*ease((1-t)*paidOut/.19));
      const floorWeight=table===1 ? 1-ease((Math.abs(z-(center-.1))-.359)/.33):0;
      const rail=rear+(level-rear)*t;
      const wound=radius*radius-(z-roller)*(z-roller);
      const minimum=wound>0 ? spindle.y+Math.sqrt(wound):0;
      const seamRise=run*bow*(.02*wave+.011*flutter)*strength;
      const hang=run*(.097+.037*strength)*bow;
      for(let i=0;i<stride;i++) {
        const p=first+j*stride+i, s=side[i], flap=edge[i];
        const middle=1-s*s;
        const hand=j===nz && (i===2 || i===nx+2);
        // Wind travels diagonally across the span. The deep, slow belly
        // lifts first, then the slack edge curls in small sharper ripples.
        const ripple=Math.sin(ridge+s*3.82),crease=Math.cos(8.24*s-ridge*.61);
        const wide=(.37+.63*wave)*middle+.22*s*wind*ripple;
        const fringe=flap*drape;
        const lip=flap*(.012+drape*(.052-.016*flap+.012*strength*ripple));
        const x=s*(half+lip)+offset;
        let y=rail-hang*(.5+.5*middle)-run*(.028*middle*t+.034*middle*bow);
        y+=wake*bow*(wide+.188*ripple+.096*crease)+seamRise*s;
        y+=middle*t*run*strength*.027*ripple;
        y-=fringe*(.139+.052*flap+.011*wave+.028*wind*flutter);
        // One grid cell of margin on either face keeps the interpolated
        // triangles clear as well. Round the shoulders of the tall display
        // and flatten the billow for the eight-centimetre slot at the hood.
        const ax=Math.abs(x);
        if (floorWeight>0) {
          const over=floorWeight*(1-ease((ax-.471)/.189));
          y=Math.max(y,.976+.361*over);
        }
        if (hood>0) y=Math.min(y,1.195+(1-hood)*.61);
        if (ax<.745) y=Math.max(y,.971);
        y=Math.max(y,minimum);
        points[p*3]=x;
        points[p*3+1]=hand ? level:y;
        points[p*3+2]=z;
        // Pay material out of the roll. The stitched leading edge always
        // stays at the hands instead of stretching as the sheet opens.
        uv[p*2+1]=1-(1-t)*paidOut/(2*reach-spindle.offset);
      }
    }
    shade(first);
    for(let j=0;j<=arcs;j++) {
      const angle=tau*j/arcs, c=Math.cos(angle),s=Math.sin(angle);
      for(let i=0;i<stride;i++) {
        const p=first+sheet+j*stride+i;
        points[3*p]=(tex[i]-.5)*1.40;
        points[3*p+1]=spindle.y+radius*c;
        points[3*p+2]=roller+radius*s;
        normals[3*p+1]=c;
        normals[3*p+2]=s;
        uv[2*p+1]=.38+.14*run+angle*radius/(2*reach);
      }
    }
  }

  // Replace the dirty range, including frames culled before a GPU upload.
  // A newly completed panel and the next panel may change on the same tick.
  function upload(lo:number,hi:number) {
    for(const attribute of [position,normal,coords]) {
      const n=batch*attribute.itemSize;
      const old=attribute.updateRanges[0];
      const start=old ? Math.min(old.start,lo*n):lo*n;
      const end=old ? Math.max(old.start+old.count,(hi+1)*n):(hi+1)*n;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(start,end-start);
      attribute.needsUpdate=true;
    }
  }
  return {geometry,deform,upload};
}
