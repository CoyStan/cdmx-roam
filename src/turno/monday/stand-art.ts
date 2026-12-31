import { CanvasTexture, SRGBColorSpace } from "three";
import { asset } from "../../core/asset";
import { coverImage, readResidency, type Design } from "./save";
import { makeTileCanvas } from "./tile";

const ink = "#12386c", yellow = "#ffbe36", cream = "#fff1d1", jade = "#00756a";
const subjects = ["El rosetón","Los coyotes","El quiosco"];
export const width = 768, height = 720;
export const crops = {
  main:[0,0,500,624],
  left:[508,0,256,307],
  right:[508,315,256,307],
  header:[0,632,768,88],
} as const;
type Crop = typeof crops[keyof typeof crops];

async function cover(design: Design): Promise<HTMLImageElement | HTMLCanvasElement> {
  const jpeg = coverImage(design);
  if (jpeg) {
    const photo = new Image();
    photo.src = asset(jpeg);
    try {
      await photo.decode();
      if (photo.naturalWidth) return photo;
    } catch { /* The painted original also works in an album with a damaged cover. */ }
  }
  return makeTileCanvas(design);
}

export function makeExhibitionArt(small:boolean) {
  const scale = small ? .75 : 1;
  const canvas = document.createElement("canvas");
  canvas.width = width*scale; canvas.height = height*scale;
  const c = canvas.getContext("2d")!;
  const design = readResidency().cover ?? 1;
  const [first,last] = ([0,1,2] as const).filter(tile=>tile!==design);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 2;
  c.scale(scale,scale);
  c.fillStyle = cream; c.fillRect(0,0,width,height);
  c.textAlign = "center";
  function paint([x,y,w,h]:Crop, subject: Design, image?: CanvasImageSource) {
    const hero = w === 500, border = hero ? 18 : 13, side = w-2*border;
    c.save();
    c.translate(x,y);
    c.fillStyle = "#fffae9";
    c.fillRect(0,0,w,h);
    c.fillStyle = "#e9b36b";
    c.fillRect(border,border,side,side);
    if (image) {
      if (hero) c.drawImage(image,border,border,side,side);
      else {
        // The sister designs are sample tiles photographed on a sand ground.
        c.shadowColor = "#38202488"; c.shadowBlur = 8; c.shadowOffsetY = 6;
        c.drawImage(image,border+11,border+10,side-22,side-22);
        c.shadowColor = "transparent";
      }
    }
    c.fillStyle = ink;
    c.font = hero ? 'italic 900 72px Turno,sans-serif' : 'italic 700 34px Turno,sans-serif';
    c.fillText(hero ? "COYOACÁN" : subjects[subject],w/2,hero ? 555 : 287,w-2*border);
    if (hero) {
      c.fillStyle = yellow; c.fillRect(18,567,464,4);
      c.fillStyle = jade; c.textAlign = "left";
      c.font = '600 24px "Barlow Condensed",sans-serif';
      c.fillText("INÉS   ·   AZULEJOS   /   "+subjects[design].toUpperCase(),21,604,363);
    }
    c.restore();
  }
  const [,y,w,h] = crops.header;
  c.fillStyle = ink; c.fillRect(0,y,w,h);
  c.fillStyle = cream; c.font = 'italic 900 71px Turno,sans-serif';
  c.fillText("INÉS   ·   AZULEJOS",w*.5,y+69,567);
  for (const x of [60,w-60]) {
    c.save(); c.translate(x,y+h/2);
    c.fillStyle = "#81e2bf";
    for (let j=0;j<8;j++) {
      c.beginPath(); c.ellipse(0,19,5.5,13,0,0,Math.PI*2); c.fill();
      c.rotate(Math.PI*.25);
    }
    c.fillStyle = yellow; c.beginPath(); c.arc(0,0,11,0,Math.PI*2); c.fill();
    c.restore();
  }

  paint(crops.main,design); paint(crops.left,first); paint(crops.right,last);
  let disposed = false;
  void Promise.all([cover(design),makeTileCanvas(first),makeTileCanvas(last)]).then(([hero,a,b])=>{
    if (disposed) return;
    paint(crops.main,design,hero); paint(crops.left,first,a); paint(crops.right,last,b);
    map.needsUpdate = true;
  });
  return { map, dispose() { disposed = true; map.dispose(); } };
}
