import { azimuth, spot } from "./marks";

// Arc length is the independent variable, including the two tight bends.
// The inside of the path clears the group, leaving room for the cat carrier.
const depth=2.65, r=1.44, lead=depth-r, bend=r*Math.PI/2, straight=7-r;
export const cameraAt=lead+bend+straight, finishAt=2*cameraAt;
const release=lead+bend-.6;
export const sweepTime=6.4;

export function stride(metres:number) {
  const back=metres>cameraAt, d=Math.max(0,back?finishAt-metres:metres);
  const t=Math.max(0,Math.min(Math.PI/2,(d-lead)/r));
  const u=(d<lead+bend ? 7-r*(1-Math.cos(t)) : cameraAt-d)*(back?1:-1);
  const v=d<lead ? d : lead+r*Math.sin(t);
  const heading=azimuth-(back?Math.PI-t:t);
  return {u,v,heading,...spot(u,v)};
}

export type Gate=0|1|2|3;
export class Dash {
  elapsed=0;
  metres=0;
  speed=0;
  collected=false;
  posed=false;
  caught=0;
  lifted=0;
  private arrived=0;
  constructor(public guided=false) {}
  get late() {return !this.guided && this.elapsed>=sweepTime && !this.posed;}
  get done() {return this.posed || this.late;}
  get progress() {
    if (this.guided) return this.metres/finishAt;
    return Math.min(1,this.elapsed/sweepTime);
  }
  get gate():Gate {
    if (!this.collected) return this.metres<release?0:1;
    return this.metres<finishAt-release?2:3;
  }
  get ready() {
    return !this.done && (this.collected ? this.metres>=finishAt-1.58 && !this.lifted :
      this.metres>=cameraAt-2.48 && !this.caught);
  }
  get waiting() {return this.metres===(this.collected?finishAt:cameraAt);}
  press() {
    if (!this.ready) return false;
    if (this.collected) this.lifted=this.elapsed;
    else this.caught=this.elapsed;
    return true;
  }
  step(dt:number) {
    if (this.done) return;
    // Integrate in small steps to give the same timing on a 20 Hz phone and
    // a 120 Hz display. The user can wait indefinitely on either mark in
    // assisted mode, and can turn it on while the camera is rolling.
    const steps=Math.ceil(dt*120);
    for (let n=0;n<steps && !this.done;n++) {
      const step=dt/steps;
      this.elapsed+=step;
      const target=this.collected?finishAt:cameraAt;
      const distance=target-this.metres;
      const cap=this.collected?4.44:3.86;
      const top=Math.min(cap,Math.sqrt(2*12*distance));
      this.speed=Math.max(0,Math.min(this.speed+step*10.6,top));
      this.metres=Math.min(target,this.metres+this.speed*step);
      if (this.metres<target) continue;
      this.speed=0;
      if (this.collected) {
        if (this.lifted) this.posed=true;
      } else if (this.caught) {
        this.arrived+=step;
        if (this.arrived>=.14) this.collected=true;
      }
    }
  }
}
