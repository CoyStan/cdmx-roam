import { paintEmblem, paintGround } from "./art";
import { colours } from "./brush";
import { dotX, dotY, type Painting, type Stamp, type Stroke } from "./save";

type Context=CanvasRenderingContext2D;
function canvas(small:boolean) {
  const c=document.createElement("canvas");
  c.width=small ? 512:1024;
  c.height=small ? 192:384;
  const ctx=c.getContext("2d")!;
  if (small) ctx.scale(.5,.5);
  return ctx;
}
function emblem(ctx:Context,stamp:Stamp) {
  ctx.save();
  paintGround(ctx,stamp);
  if (stamp!=="blank") paintEmblem(ctx,stamp);
  ctx.restore();
}
function brush(ctx:Context,{ink,dots}:Stroke) {
  if (!dots.length) return;
  // Correct for the physical aspect of the cup. A single tap leaves
  // a round daub. A dragged stroke wraps cleanly past the back seam.
  ctx.fillStyle=ctx.strokeStyle=colours[ink];
  let x=dotX(dots[0]),y=dotY(dots[0])*.72;
  const stamp=(u:number,v:number,r:number)=>{
    ctx.beginPath();ctx.arc(u,v,r,0,2*Math.PI);ctx.fill();
  };
  if (dots.length===1) {
    stamp(x,y,9);
    if (x<10) stamp(x+1024,y,9);
    if (x>1014) stamp(x-1024,y,9);
    return;
  }
  ctx.lineWidth=10;
  ctx.beginPath();
  for (let i=1;i<dots.length;i++) {
    const u=dotX(dots[i]),v=dotY(dots[i])*.72;
    let dx=u-x;
    if (dx>512) dx-=1024;
    if (dx< -512) dx+=1024;
    ctx.moveTo(x,y);ctx.lineTo(x+dx,v);
    if (x<6 || x+dx<6) {ctx.moveTo(x+1024,y);ctx.lineTo(x+dx+1024,v);}
    if (x>1018 || x+dx>1018) {ctx.moveTo(x-1024,y);ctx.lineTo(x+dx-1024,v);}
    x=u;y=v;
  }
  ctx.stroke();
}
function layer(ctx:Context,painting:Painting) {
  ctx.save();
  ctx.scale(1,1/.72);
  ctx.lineCap=ctx.lineJoin="round";
  for (const mark of painting.marks) brush(ctx,mark);
  ctx.restore();
}

// Static copies on the street do not need the workbench's backing canvas.
export function printGlaze(art:Painting,small=true) {
  const ctx=canvas(small);
  emblem(ctx,art.stamp);
  layer(ctx,art);
  return ctx.canvas;
}
export function workbench(art:Painting) {
  const back=canvas(false),ctx=canvas(false);
  let stamp:Stamp|undefined;
  function repaint() {
    if (art.stamp!==stamp) {
      stamp=art.stamp;
      emblem(back,stamp);
    }
    ctx.drawImage(back.canvas,0,0);
    layer(ctx,art);
  }
  repaint();
  return {texture:ctx.canvas,repaint,dispose() {
    back.canvas.width=back.canvas.height=ctx.canvas.width=ctx.canvas.height=0;
  }};
}
