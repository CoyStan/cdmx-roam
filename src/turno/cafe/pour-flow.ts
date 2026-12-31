import { level } from "./cup-atole";

export const first=.14, last=.822;
const open=.088, close=.106, span=last-first-(open+close)*.5;
const seconds=2.5, gravity=9.81;
const smooth=(u:number)=>u<=0?0:u>=1?1:u*u*(3-2*u);
const area=(u:number)=>u*u*u*(1-.5*u);

// Integral of the eased flow rate at the spout. Only the part of this
// volume which has landed, rather than the entire column, fills the cup.
function volume(t:number) {
  if (t<=first) return 0;
  if (t>=last) return 1;
  if (t<first+open) return open*area((t-first)/open)/span;
  if (t>last-close) return 1-close*area((last-t)/close)/span;
  return (t-first-open*.5)/span;
}

// A slice emitted at phase s travels freely until it meets the surface
// left by preceding slices. Samples are functions of time alone, so dragging,
// holding or jumping to the end all leave the same amount in the mug.
export class PourSlice {
  x=0;y=0;z=0;tilt=0;rate=0;fill=0;landing=0;
  dx=0;dy=0;dz=0;radius=0;

  release(s:number) {
    const reach=smooth(s/.148),lean=smooth((s-.121)/.722);
    const lift=smooth((s-.808)/.192),back=smooth((s-.78)/.22);
    this.x=.041-.014*lean+.064*(1-reach)+.416*lift;
    this.y=.222+.024*lean+.042*(1-reach)+.313*lift;
    this.z=-.009+.004*lean-.039*lift;
    this.tilt=.263+.47*reach+.425*lean-.952*back;
    this.fill=volume(s);
    this.rate=smooth((s-first)/open)*smooth((last-s)/close);
    this.dy=.776+.238*this.rate+.18*lean;
    const h=this.y-level(this.fill)*.001;
    const drop=(Math.sqrt(this.dy*this.dy+2*gravity*h)-this.dy)/gravity;
    this.landing=s+drop/seconds;
    this.dx=(-.003+.0037*Math.sin(s*14)-this.x)/drop;
    this.dz=(.0015*Math.sin(s*19)-this.z)/drop;
    return this;
  }

  fall(t:number,s:number) {
    this.release(s);
    const dt=(t-s)*seconds;
    this.x+=this.dx*dt;
    this.z+=this.dz*dt;
    this.y-=dt*(this.dy+.5*gravity*dt);
    this.dy+=gravity*dt;
    // The cup holds 765 ml to its working lip. Faster parts of the stream
    // narrow to carry the same flow through each horizontal section.
    this.radius=Math.sqrt(.000765*this.rate/(seconds*span*Math.PI*this.dy));
    return this;
  }
}

const startAt=new PourSlice().release(first).landing;
const endAt=new PourSlice().release(last).landing;
export function caught(t:number,work:PourSlice) {
  if (t<=startAt) return first;
  if (t>=endAt) return last;
  let a=first,b=last;
  for (let i=0;i<15;i++) {
    const m=(a+b)*.5;
    if (work.release(m).landing>t) b=m;
    else a=m;
  }
  return (a+b)*.5;
}
