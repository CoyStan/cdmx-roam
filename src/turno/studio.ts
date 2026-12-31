import type { CanvasTexture } from "three";
import { asset } from "../core/asset";
import { readPhoto } from "./save";
import { printVersion, windowPrint } from "./portfolio/book";

type Brush = CanvasRenderingContext2D;
const dark = "#0d2537", cream = "#fff0c9", teal = "#087773", gold = "#ffb642", vermilion = "#de4034";

// Three regions of the same 1024 square as the fascia and the mural.
// All measurements here are in artwork coordinates, independent of DPR.
export const prints = [12, 528, 492, 796] as const;
export const film = [532, 528, 1012, 796] as const;
export const doors = [394, 810, 588, 1014] as const;
function rect(c: Brush, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(x,y,w,h);
}
function type(c: Brush, text: string, color: string, size: number, x: number, y: number, width: number) {
  c.textAlign = "center";
  c.fillStyle = color;
  c.font = 'italic 900 ' + size + 'px Turno,"Barlow Condensed",sans-serif';
  c.fillText(text,x,y,width);
}
function windowGlass(c: Brush) {
  const shade = c.createLinearGradient(0,0,0,268);
  shade.addColorStop(0,"#090d20af");
  shade.addColorStop(.2,"#26314d13");
  shade.addColorStop(.71,"#d3ffff0c");
  shade.addColorStop(1,"#06162660");
  c.fillStyle = shade;
  c.fillRect(0,0,480,268);
  c.save();
  c.transform(1,0,-.45,1,0,0);
  for (const [x,w] of [[155,65],[231,14],[388,100]]) rect(c,"#d3ebff13",x,0,w,268);
  c.restore();
  rect(c,"#151b25",0,0,480,6);
  rect(c,"#151b25",0,258,480,10);
  rect(c,"#151b25",0,0,6,268);
  rect(c,"#151b25",474,0,6,268);
}

// Before the first print the studio displays its colibrí illustration.
// The player's JPEG always fits in full, even in a tall phone composition.
function print(c: Brush, image?: HTMLImageElement, series = false) {
  c.save();
  c.translate(prints[0], prints[1]);
  rect(c,dark,0,0,480,268);
  const tall = !image || image.naturalWidth < 1.28*image.naturalHeight;
  const width = tall ? 205 : 334, cx = width/2 + 26, caption = (width+491)/2;
  c.save();
  c.translate(cx,132);
  c.rotate(-.035);
  const w = width-12, h = 193;
  rect(c,"#050d16",-w/2-5,-h/2-2,w+19,h+32);
  rect(c,cream,-w/2-10,-h/2-11,w+20,h+31);
  if (image) {
    const s = Math.min(w/image.naturalWidth,h/image.naturalHeight);
    const iw = image.naturalWidth*s, ih = image.naturalHeight*s;
    c.drawImage(image,-iw/2,-ih/2,iw,ih);
  } else {
    // Reuse the last panel of the mural above, ignoring the canvas scale.
    const s = c.canvas.width/1024;
    c.drawImage(c.canvas,688*s,158*s,320*s,312*s,-w/2,-h/2,w,h);
  }
  rect(c,"#ffdb83d9",-29,-119,58,19);
  c.restore();
  const max = 417-width;
  rect(c,vermilion,caption-max/2,53,max,27);
  type(c,series ? "EXPOSICIÓN" : "FOTO DEL BARRIO",cream,21,caption,74,max-10);
  type(c,series ? "LA CIUDAD" : image ? "PRIMER" : "EL VUELO",cream,tall?56:39,caption,134,max);
  type(c,series ? "ABRE TEMPRANO" : image ? "TURNO" : "DEL COLIBRÍ",gold,tall?56:39,caption,178,max);
  type(c,"ROMA NORTE",cream,19,caption,217,max);
  windowGlass(c);
  c.restore();
}

function supplies(c: Brush) {
  c.save();
  c.translate(film[0],film[1]);
  rect(c,teal,0,0,480,268);
  type(c,"REVELADO",gold,78,236,98,424);
  type(c,"COLOR  •  BLANCO Y NEGRO",cream,32,236,136,424);
  rect(c,dark,0,156,480,112);
  for (let i = 0; i < 8; i++) {
    const x = 19+i*56, box = [vermilion,teal,gold][Math.floor(i/3)];
    rect(c,box,x,175,50,63);
    rect(c,cream,x,190,50,34);
    type(c,i<3?"200":i<6?"400":"800",dark,28,x+25,217,43);
    rect(c,"#0000003c",x+44,175,6,63);
  }
  rect(c,"#bc7950",0,238,480,9);
  windowGlass(c);
  c.restore();
  c.save();
  c.translate(doors[0],doors[1]);
  rect(c,"#173535",0,0,194,204);
  for (const x of [8,101]) {
    rect(c,"#183341",x,8,85,136);
    rect(c,"#e5e5be28",x,8,14,136);
    rect(c,"#e5e5be18",x+14,8,40,136);
    rect(c,gold,x+(x===8?73:8),87,4,39);
    rect(c,"#0c4741",x,151,85,46);
  }
  rect(c,cream,111,47,62,34);
  type(c,"FOTO ROMA",dark,11,142,61,56);
  type(c,"9 a 19 h",vermilion,15,142,75,52);
  c.restore();
}

/** Decode once on approaching the street. A second shot can only be taken
 * at Luz's stop, outside this block. No storage access during a ride frame
 * between those points, and no new texture, shader, fetch or draw call. */
export function studioDisplay(c: Brush, texture: CanvasTexture) {
  c.globalAlpha = 1;
  print(c);
  supplies(c);
  let near = false, negative: HTMLImageElement | undefined;
  let version = -1;
  let displayed: string | undefined;
  function detach() {
    if (negative) negative.onload = negative.onerror = null;
    negative = undefined;
  }
  return {
    visit(open: boolean) {
      if (near === open && (!open || version === printVersion())) return;
      version = printVersion();
      near = open;
      detach();
      if (!open) return;
      const lead = windowPrint(), photo = lead ?? readPhoto();
      if (photo === displayed) return;
      if (!photo) {
        displayed = undefined;
        print(c);
        texture.needsUpdate = true;
        return;
      }
      const image = negative = new Image();
      image.decoding = "async";
      image.onload = () => {
        detach();
        if (!near || !image.naturalWidth || !image.naturalHeight) return;
        print(c,image,!!lead);
        displayed = photo;
        texture.needsUpdate = true;
      };
      image.onerror = detach;
      image.src = asset(photo);
    },
    dispose() { near = false; detach(); displayed = undefined; },
  };
}
