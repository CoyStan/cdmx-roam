import { asset } from "../../core/asset";
import { drawings } from "../../v2/mosaic/glaze";

export type Design = 0 | 1 | 2;
type Brush = CanvasRenderingContext2D;

/** A line of cream slip brushed over the motif before glaze firing.
 * Inés signs with a liner and steadies the corner with a blue thumb. */
function sign(c: Brush) {
  c.save();
  c.translate(101,157);
  c.rotate(-.04);
  c.fillStyle = "#113156";
  c.beginPath();
  c.roundRect(-51,-16,102,34,7);
  c.fill();
  c.fillStyle = "#ffc752";
  c.beginPath();
  c.roundRect(-50,-15,100,32,6);
  c.fill();
  c.fillStyle = "#fff7d8";
  c.beginPath();
  c.roundRect(-48.5,-13.5,97,29,5);
  c.fill();
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = "#143675";
  // Original hand-lettered mark. Preserve the accents even on narrow screens
  // and browsers without a script face installed.
  c.lineWidth = 2.05;
  c.stroke(new Path2D(
    "M-41 -5Q-38 -10 -20 -8 M-29 -8Q-33 -1 -36 7 M-43 8Q-39 5 -29 6"+
    " M-24 -2L-27 6Q-18 -7 -16 -2Q-20 6 -17 6Q-14 6 -10 2"+
    " Q-3 1 -4 -2Q-6 -6 -11 1Q-14 10 -5 5L4 -2"+
    " Q7 -5 9 -3Q2 -2 8 2Q12 8 2 6Q8 6 16 3 M-8 -6L-3 -10"
  ));
  c.lineWidth = 1.08;
  c.stroke(new Path2D("M-33 11Q-9 7 13 10M-32 -7L-37 6M-23 -2L-27 5"));
  c.translate(31,.8); c.rotate(.36);
  c.fillStyle = "#3b79a959";
  c.beginPath(); c.ellipse(0,0,8,11,0,0,Math.PI*2); c.fill();
  c.strokeStyle = "#125386";
  c.lineWidth = .78;
  for (let i=1; i<=8; i++) {
    c.beginPath();
    c.ellipse(.43*i-2,.35*i-2,i*.92,i*1.3,.12, .81+i*.13, 6.46 + Math.sin(i)*.57);
    c.stroke();
  }
  c.fillStyle = "#18436d";
  for (const [x,y,r] of [[9,-6,1.1],[8,3,.68],[-5,8,1.36],[-10,2,.65]]) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
  }
  c.restore();
}

// The studio, outdoor proof and rooftop pinboard can all use the same
// signature. Embed the local definitions in a single origin-clean image.
export async function makeTileCanvas(design: Design): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 480;
  const c = canvas.getContext("2d")!;
  c.scale(2.4,2.4);
  const defs = drawings.slice(drawings.indexOf("<defs>"),drawings.lastIndexOf("</svg>"));
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 200 200">'+
    defs+'<use href="#mosaic-'+design+'"/></svg>';
  const image = new Image();
  image.src = asset("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg));
  try {
    await image.decode();
    c.drawImage(image,0,0,200,200);
  } catch {
    // A browser that refuses an SVG decode can still take the commission.
    c.fillStyle = "#16497e"; c.fillRect(0,0,200,200);
    c.strokeStyle = "#ffcf59"; c.lineWidth = 3; c.strokeRect(6,6,188,188);
    c.save(); c.translate(100,75);
    for (let i=0; i<12; i++) {
      c.rotate(Math.PI/6);
      c.fillStyle = i%2 ? "#ffbe4c" : "#fff2cb";
      c.beginPath(); c.ellipse(0,-30,6,26,0,0,Math.PI*2); c.fill();
    }
    c.restore();
  }
  sign(c);
  // Pinholes left in the blue slip after firing, consistent across copies.
  let state = 11939;
  function rand() { state = (Math.imul(1664525,state)+1013904223)>>>0; return state/4294967296; }
  for (let k=0; k<1550; k++) {
    c.fillStyle = k%3 ? "#18142844" : "#fff8d970";
    const side = .24+rand()**8*.57;
    c.fillRect(rand()*200,rand()*200,side,side);
  }
  return canvas;
}
