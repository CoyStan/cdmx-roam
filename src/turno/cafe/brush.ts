import { dotX, dotY, maxMarks, maxPoints, pack, stamps, type Ink, type Painting, type Stamp, type Stroke } from "./save";

export const colours=["#194c47","#bd3930","#245596","#dd8e23"];

// Pick up and continue a sketch without touching the old cup. A canceled
// stroke and an interrupted visit are both reversible until the last hook.
export class Brush {
  ink:Ink=0;
  art:Painting;
  private points=0;
  private live?:Stroke;
  private steps:("stroke"|Stamp)[]=[];
  constructor(previous?:Painting) {
    this.art=previous ? { stamp:previous.stamp,marks:previous.marks.map(m=>({ink:m.ink,dots:[...m.dots]})) } :
      {stamp:"blank",marks:[]};
    for (const m of this.art.marks) this.points+=m.dots.length;
  }
  get full() {return this.points>=maxPoints || !this.live && this.art.marks.length>=maxMarks;}
  get ready() {return this.art.marks.length>0 || this.art.stamp!=="blank";}
  get undoable() {return this.steps.length>0 || this.ready;}
  private remember(change:"stroke"|Stamp) {
    if (this.steps.length>=128) this.steps.shift();
    this.steps.push(change);
  }
  stamp() {
    this.finish();
    this.remember(this.art.stamp);
    this.art.stamp=stamps[(stamps.indexOf(this.art.stamp)+1)%stamps.length];
  }
  paint() {
    this.finish();
    this.ink=((this.ink+1)%colours.length) as Ink;
  }
  put(u:number,v:number) {
    if (this.full || !Number.isFinite(u) || !Number.isFinite(v) || v>1 || v<0) return false;
    const x=Math.round((u-Math.floor(u))*1024)%1024, y=Math.round((1-v)*383);
    if (this.live) {
      const dots=this.live.dots, last=dots[dots.length-1];
      const dx=Math.abs(x-dotX(last)),dy=y-dotY(last);
      // Discard pointer jitter, and don't draw long chords across a missed
      // touch or between the two sides of a handle.
      const d=Math.min(dx,1024-dx)**2+(.72*dy)**2;
      if (d<5) return false;
      if (d>135**2) this.finish();
    }
    if (!this.live) {
      if (this.full) return false;
      this.live={ink:this.ink,dots:[]};
      this.art.marks.push(this.live);
      this.remember("stroke");
    }
    this.live.dots.push(pack(x,y));
    this.points++;
    return true;
  }
  finish() {this.live=undefined;}
  cancel() {if (this.live) this.undo();}
  undo() {
    this.finish();
    const change=this.steps.pop();
    if (change && change!=="stroke") {
      this.art.stamp=change;
      return;
    }
    const m=this.art.marks.pop();
    if (m) this.points-=m.dots.length;
    else this.art.stamp="blank";
  }
}
