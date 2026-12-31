import { drawCover } from "./islas-print";

// Top left pixels on a single 1024 × 768 sheet. Four neighbourhood titles
// flank Banqueta in the wire basket below the open issue.
export const sheet={
  spread:[5,5,864,576], masthead:[5,592,864,108], strip:[5,710,864,52],
  covers:[[893,6,108,144],[893,159,108,144],[893,312,108,144],[893,465,108,144],[893,618,108,144]],
} as const;
const navy="#0c2939", mint="#04766e", red="#db3927", gold="#ffb833", paper="#ffefc8";

export function editions(image:HTMLCanvasElement,small:boolean) {
  const atlas=document.createElement("canvas"), scale=small ? .75:1;
  atlas.width=1024*scale;
  atlas.height=768*scale;
  const c=atlas.getContext("2d")!;
  c.scale(scale,scale);
  c.imageSmoothingQuality="high";
  function rect(x:number,y:number,w:number,h:number,color:string) {
    c.fillStyle=color; c.fillRect(x,y,w,h);
  }
  function disc(x:number,y:number,r:number,color:string) {
    c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
  }
  function type(s:string,x:number,y:number,w:number,size:number,color:string,font="900 1px Arial,sans-serif") {
    c.save();
    c.font=font.replace("1px",size+"px");
    c.fillStyle=color;
    c.textBaseline="middle";
    c.translate(x,y); c.scale(w/Math.max(1,c.measureText(s).width),1);
    c.fillText(s,0,0);
    c.restore();
  }
  rect(0,0,1024,768,navy);
  rect(0,0,874,586,paper);
  const [x,y,w,h]=sheet.spread;
  const fit=Math.min(w/image.width,h/image.height);
  const iw=image.width*fit,ih=image.height*fit;
  c.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
  // A little sheen on the high points where the pages catch the strip
  // light. The fold itself is already shaded by the publication artist.
  const gloss=c.createLinearGradient(x,0,x+w,0);
  for(const [position,tint] of [
    [0,"#281b170b"],[.22,"#fffbde0a"],[.5,"#fffbde00"],
    [.77,"#fffbdc08"],[1,"#281b170d"],
  ] as const) gloss.addColorStop(position,tint);
  c.fillStyle=gloss; c.fillRect(x,y,w,h);

  // Foto Roma's enamel roundel and a condensed two-colour sign.
  for(const [r,color] of [[46,red],[35,gold],[25,paper],[15,navy]] as const) disc(63,645,r,color);
  type("REVISTAS",133,651,377,74,red); type("REVISTAS",130,648,377,74,paper);
  type("FOTO ROMA",534,648,314,71,gold,"italic 900 1px Arial,sans-serif");
  rect(0,705,874,63,red);
  type("P U B L I C A C I O N E S    D E    B A R R I O",91,739,692,36,paper);
  for(const px of [48,827]) disc(px,737,9,gold);

  for(const [slot,[u,v]] of sheet.covers.entries()) {
    c.save();
    c.translate(u,v);
    c.scale(108/136,144/181);
    c.beginPath(); c.rect(-4,-4,144,189); c.clip();
    if (slot===2) {
      drawCover(c,0,0,136,181);
      c.restore();
      continue;
    }
    const i=slot>2 ? slot-1:slot;
    rect(-4,-4,144,189,[gold,mint,"#c0daf5","#a02132"][i]);
    if (i===0) {
      // A concha seen in the window of the neighbourhood bakery.
      type("Miga",8,31,116,59,red,"italic bold 1px Georgia,serif");
      type("RUTAS DEL PAN",12,66,111,11,navy);
      disc(69,133,55,red); disc(65,129,54,paper);
      for(let j=0;j<6;j++) {
        c.beginPath(); c.strokeStyle="#d47830"; c.lineWidth=3;
        c.arc(9+j*7,171+j*9,70+j*4,-1.46,-.27); c.stroke();
      }
    } else if (i===1) {
      type("PLIEGO",8,26,118,41,paper);
      type("ARQUITECTURA  04",8,53,119,11,gold);
      for(let j=0;j<4;j++) {
        const y=71+j*18;
        rect(j*29-11,y,46,120,j%2 ? navy:"#2566ab");
        rect(j*29-11,y,45,13,paper);
        rect(j*29+1,y+15,13,101,red);
      }
    } else if (i===2) {
      type("Flores",8,25,118,48,navy,"italic bold 1px Georgia,serif");
      type("DE BANQUETA",11,55,110,12,navy);
      for(let j=0;j<16;j++) {
        c.save(); c.translate(73,129); c.rotate(2*Math.PI*j/16);
        c.beginPath(); c.ellipse(0,-32,10,31,0,0,2*Math.PI);
        c.fillStyle=j%2 ? "#785698":"#a675ce"; c.fill();
        c.restore();
      }
      disc(73,129,21,gold); disc(73,129,13,red);
    } else {
      type("La Vuelta",9,23,117,37,paper,"italic bold 1px Georgia,serif");
      type("C I C L I S M O",18,50,100,12,gold);
      for(const x of [25,112]) { disc(x,135,34,navy); disc(x,135,28,paper); }
      c.beginPath();
      for(const [x,y] of [[25,135],[54,89],[68,135],[25,135],[54,89],[98,89],[68,135],[98,89],[112,135]])
        c.lineTo(x,y);
      c.strokeStyle=gold; c.lineWidth=5; c.stroke();
      rect(41,81,22,7,navy); rect(93,76,23,8,paper);
    }
    c.restore();
  }
  return atlas;
}
