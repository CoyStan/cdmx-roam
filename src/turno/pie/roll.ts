import { asset } from "../../core/asset";
export const archive="ui/turno-domingo.webp";
const sky="ui/turno-cielo.webp";
function image(path:string) {
  const i=new Image();
  i.src=asset(path);
  return i.decode().then(()=>i);
}

// A contact sheet on a 48 × 32 cm lamp. Film stays negative on the table.
// The optical shader positive-prints only the emulsion under the glass.
export async function loadRoll() {
  const [dance,balloon]=await Promise.all([image(archive),image(sky)]);
  const sheet=document.createElement("canvas");
  sheet.width=1536; sheet.height=1024;
  const c=sheet.getContext("2d")!;
  c.fillStyle="#e8fffc"; c.fillRect(0,0,1536,1024);
  c.fillStyle="#b2c9c9"; c.fillRect(0,500,1536,24);
  function frame(n:number,img:HTMLImageElement,u:number,v:number,scale:number) {
    c.save();
    c.translate(512*(n%3),512*Math.floor(n/3));
    c.fillStyle="#1d181a"; c.fillRect(0,22,514,468);
    c.fillStyle="#ecfff9";
    for(let y=39;y<464;y+=393) for(let i=0;i<8;i++) {
      c.beginPath(); c.roundRect(13+64*i,y,36,28,5); c.fill();
    }
    c.fillStyle="#eda447";
    c.font="bold 32px monospace";
    c.fillText("▸ "+(10+n),24,426);
    c.fillText("M C · 400    "+(10+n)+"A",222,426);
    c.fillStyle="#e6e1ce";
    c.fillRect(13,80,486,302);
    c.filter="grayscale(1) invert(1)";
    c.drawImage(img,img.width*u,img.height*v,img.width*scale,img.height*scale*.94,13,80,486,302);
    c.restore();
  }
  frame(0,balloon,0,.006,.32); frame(1,balloon,.001,.612,.395);
  frame(2,balloon,0,.02,1); frame(3,dance,0,.03,1);
  frame(4,dance,.09,.38,.41); frame(5,dance,.32,0,.36);
  return sheet;
}
export function centre(index:number) {
  return {u:(index%3+.5)/3,v:index<3?.23:.73};
}
export function which(u:number,v:number) {
  return Math.min(2,Math.max(0,Math.floor(u*3)))+(v<.5?0:3);
}
export function centred(u:number,v:number,index:number) {
  const mark=centre(index);
  return Math.hypot(u-mark.u,(v-mark.v)*2/3)<.094;
}
