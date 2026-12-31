import { motor } from "./info";

// A single continuous lane of Serapio Rendón, ending in front of the
// temporary screen. Coordinates are measured from the launch mark.
const hx=Math.sin(motor.heading), hz=Math.cos(motor.heading);
export const endMark=76;
export const lane=(d:number,side=0)=>({x:motor.x+d*hx-side*hz,z:motor.z+d*hz+side*hx,heading:motor.heading});
export const along=(x:number,z:number)=>(x-motor.x)*hx+(z-motor.z)*hz;
export const offset=(x:number,z:number)=>(z-motor.z)*hx-(x-motor.x)*hz;
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));

export type Cue="start"|"gas"|"hush"|"again"|"brake"|"park"|"lost";
export class Ride {
  readonly guide={steer:0,speed:9.4,corner:false};
  cue:Cue="start";
  metres=0;
  phase=0;
  quiet=0;
  braked=false;
  missed=false;
  private stalled=0;
  private peak=0;
  get clean() { return !this.missed && this.braked && this.quiet>=9; }

  /** Progress belongs to the back wheel. Coasting and braking change
   * which takes make the print. A less precise ride always gets the film. */
  step(dt:number,x:number,z:number,heading:number,speed:number,gas:boolean,brake:boolean) {
    const at=along(x,z), cross=offset(x,z);
    speed=Math.abs(speed);
    this.stalled=at<66 && gas && speed<.65 ? this.stalled+dt:0;
    const stuck=Math.abs(cross)>4.7 || at< -3 || at>endMark+10 || this.stalled>3 ||
      Math.cos(heading-motor.heading)<.5;
    if (stuck) {
      this.cue="lost";this.missed=true;this.guide.speed=0;this.guide.steer=0;
      return;
    }
    this.metres=at;
    const distance=clamp(at-this.peak,0,dt*(speed+1));
    this.peak=Math.max(this.peak,at);
    if (!gas && !brake && at>=22 && at<=43) this.quiet+=distance;
    if (brake && at>=64 && at<=79 && speed>1) this.braked=true;
    const parked=at>=66 && speed<1.25;
    if (parked) {
      this.phase=.73;
      this.cue="park";
    } else {
      this.phase=at<=22 ? clamp(at/22,0,1)*.28 :
        at<=48 ? .28+(at-22)/26*.31 : .59+clamp((at-48)/22,0,1)*.145;
      this.cue=at<.6 ? "start" : at<19 ? "gas" : at<38 && speed>2.5 ? "hush" :
        at<65 ? "again" : "brake";
    }
    // Keep the last few metres forgiving. Standard body.ts handles
    // coast, brakes and steering. Leave deliberate countersteering alone.
    const ahead=clamp(3.3+.34*speed,4.6,9.6);
    const dx=hx*ahead+hz*cross, dz=hz*ahead-hx*cross;
    const side=Math.sin(heading)*dz-Math.cos(heading)*dx;
    this.guide.steer=clamp(2.36*Math.max(5.4,speed)**2*side/(1.4*9.81*Math.max(12,dx*dx+dz*dz)),-.96,.96);
    this.guide.speed=Math.min(9.4,Math.sqrt(Math.max(0,endMark-at)*9));
  }
}
