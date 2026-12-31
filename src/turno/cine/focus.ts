import type { FilmStyle } from "./film";
const clamp=(v:number)=>Math.max(0,Math.min(1,v));

/** A split image in an optical rangefinder. At the right distance
 * the two halves of Memo's moustache meet and the film is sharp. */
export class Focus {
  readonly target:number;
  value:number;
  helped=false;
  private still=0;
  constructor(style:FilmStyle) {
    this.target=style==="paper"?.68:style==="pencil"?.34:.57;
    this.value=this.target>.5?.18:.82;
  }
  get error() {return this.value-this.target;}
  get aligned() {return Math.abs(this.error)<=.044;}
  get ready() {return this.aligned && this.still>=.24;}
  turn(n:number) {
    if (!Number.isFinite(n)) return;
    this.value=clamp(n);
    if (!this.aligned) this.still=0;
  }
  nudge(dir:number) {this.turn(this.value+dir*.05);}
  assist() {this.helped=true;this.turn(this.target);}
  tick(dt:number) { if (this.aligned) this.still+=Math.max(0,Math.min(.1,dt)); }
}
