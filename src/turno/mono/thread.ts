import type { Knot } from "./save";

export type Pull="left"|"right"|"down";

/** Fold the loose strip once on each side, then pull the ends through.
 * Distances are relative to the shorter viewport side. A single continuous
 * sweep cannot accidentally finish two pulls of the double knot. */
export class Threading {
  phase=0;
  amount=0;
  private held=false;
  private ox=0;
  private oy=0;
  constructor(readonly knot:Knot) {}
  get count() {return this.knot==="mirror"?3:4;}
  get ask():Pull {return this.phase===0?"left":this.phase===1?"right":"down";}
  get ready() {return this.phase>=this.count;}
  get left() {return this.phase===0?this.amount:1;}
  get right() {return this.phase===1?this.amount:Number(this.phase>1);}
  get tight() {
    if (this.ready) return 1;
    if(this.phase<2) return 0;
    return (this.phase-2+this.amount)/(this.count-2);
  }
  press(key:Pull) {
    if(this.ready||this.ask!==key) return false;
    this.phase++;
    this.amount=0;
    this.held=false;
    return true;
  }
  help() {
    this.amount=0;
    this.held=false;
    this.phase=this.count;
  }
  take(x:number,y:number) {
    if(this.ready || !Number.isFinite(x+y)) return;
    this.held=true;this.ox=x;this.oy=y;
  }
  pull(x:number,y:number,extent:number) {
    if(!this.held || !Number.isFinite(x+y+extent) || extent<=0) return false;
    const along=this.ask==="down"? y-this.oy : this.ask==="right"?x-this.ox:this.ox-x;
    this.amount=Math.min(1,Math.max(0,along/Math.min(126,extent*.166)));
    return this.amount>=1 && this.press(this.ask);
  }
  release() {
    const finish=this.held && this.amount>=.74;
    this.held=false;this.amount=0;
    return finish && this.press(this.ask);
  }
  cancel() {this.held=false;this.amount=0;}
}
