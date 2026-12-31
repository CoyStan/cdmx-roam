import type { Bill } from "./bill";
import { label, title } from "./bill-type";
import { Ink } from "./film-ink";

export function lastCard(c:CanvasRenderingContext2D,bill:Bill) {
  const d=new Ink(c,bill.style),{ink,gold,cream,velvet}=d.p;
  const en=bill.lang==="en";
  c.save();
  c.setTransform(c.canvas.width/800,0,0,c.canvas.height/450,0,0);
  d.box(0,0,800,450,ink);
  for(const inset of [18,22]) {
    c.strokeStyle=gold;c.lineWidth=inset===18?3:1;
    c.strokeRect(inset,inset,800-2*inset,450-2*inset);
  }
  for(const x of [49,751]) for(const y of [49,401]) d.star(x,y,14,gold,.07);
  label(d,en?"A memory of Maru Cruz":"Un recuerdo de Maru Cruz",400,83,616,37,gold);
  title(d,en?"TWO ON ONE TICKET":"DOS CON UNO",81,107,638,102,cream,velvet);
  for(const sign of [-1,1]) {
    d.line(400+sign*186,266,400+sign*300,266,3,gold);
    d.star(400+sign*166,266,10,gold);
  }
  label(d,en?"Edited by":"Montaje",400,279,258,33,gold);
  label(d,bill.editor??"Lente de la Roma",400,343,640,53,cream,920);
  label(d,en?"A screening by Tere and Beto":"Una función de Tere y Beto",400,399,642,28,gold);
  d.surface();
  c.restore();
}
