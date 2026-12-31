import { CanvasTexture } from "three";

type Brush = CanvasRenderingContext2D;

// A child's idea of a shop sign. Cut these five letters from the same soft,
// chunky forms as the little camera. The second impression adds the shadow.
function fotos(c: Brush,dx: number,dy: number) {
  const o = "M39 0H56Q94 0 94 38V90Q94 126 58 126H38Q2 126 2 90V39Q2 0 39 0ZM48 26Q36 26 36 39V87Q36 100 48 100T60 87V39Q60 26 48 26Z";
  const letters = [
    "M3 125V5Q3 1 8 1H89V28H37V52H76V79H37V125Z",
    o,
    "M1 1H95V30H65V125H31V30H1Z",
    o,
    "M91 38H59Q59 24 47 24Q35 24 35 34C35 51 94 42 94 88Q94 126 46 126Q2 126 2 84H35Q35 102 47 102Q61 102 61 91C61 73 3 83 3 37Q3 0 48 0Q91 0 91 38Z",
  ];
  c.save();
  c.translate(344+dx,69+dy);
  c.transform(1.025,0,-.105,1.23,0,0);
  for (const letter of letters) {
    c.fill(new Path2D(letter),"evenodd");
    c.translate(100,0);
  }
  c.restore();
}

function spot(c: Brush,x: number,y: number,r: number) {
  c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
}

function ring(c: Brush,r: number,w: number) {
  c.lineWidth = w;
  c.beginPath(); c.arc(0,0,r,0,Math.PI*2); c.stroke();
}

function blue(c: Brush) {
  fotos(c,0,0);
  c.font = '700 67px "Barlow Condensed", sans-serif';
  c.textAlign = "center";
  c.fillText("FOTO ROMA · ORIZABA",586,305,511);
  c.fill(new Path2D(
    "M76 110H122L143 78H207L226 110H276Q297 110 297 130V266Q297 287 276 287H76Q54 287 54 266V130Q54 110 76 110Z"+
    "M91 198A84 84 0 1 0 259 198A84 84 0 1 0 91 198ZM246 126H279V143H246Z"+
    "M65 159H89V169H65ZM261 159H286V169H261Z"
  ),"evenodd");
  c.fillRect(78,89,33,15);
  c.save();
  c.translate(175,198);
  ring(c,69,16);
  c.fill(new Path2D("M0 -24Q3 -2 24 0Q3 3 0 24Q-3 3 -24 0Q-3 -2 0 -24Z"));
  c.restore();
  // The punch marks on either end of the rule double as register targets.
  for (const x of [75,825]) {
    c.save(); c.translate(x,345); ring(c,14,6); c.restore();
  }
}

function orange(c: Brush) {
  fotos(c,6,11);
  c.save();
  c.translate(175,198);
  ring(c,41,21);
  c.restore();
  c.save();
  c.translate(264,68);
  for (let i=0;i<7;i++) {
    c.rotate(Math.PI/4);
    c.fillRect(-4,-39,8,23);
  }
  spot(c,0,0,10);
  c.restore();
  spot(c,75,345,7); spot(c,825,345,7);
  c.fillRect(105,342,690,6);
  c.font = "italic 900 87px Turno, sans-serif";
  c.textAlign = "center";
  c.fillText("Informes con mi mamá",450,449,751);
}

// Two coverage masks packed into one linear texture. The press moves only
// its second sampling point during registration, never re-rasterizing type.
function artwork(width: number,masks: boolean,wink = false) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = width*5/9;
  const c = canvas.getContext("2d",{alpha:false})!;
  c.scale(width/900,width/900);
  c.fillStyle = masks ? "#000" : "#fff0cc";
  c.fillRect(0,0,900,500);
  if (masks) c.globalCompositeOperation = "lighter";
  c.fillStyle = c.strokeStyle = masks ? "#0f0" : "#df4f1e";
  c.save();
  // One deliberate nudge of the whole orange plate. The blue star stays
  // inside the lens and the second set of registration dots peeks out.
  if (wink) c.translate(18,0);
  orange(c);
  c.restore();
  c.fillStyle = c.strokeStyle = masks ? "#f00" : "#114185";
  blue(c);
  if (masks) {
    // Use the spare channel for five drawers of individual metal sorts.
    c.fillStyle = "#00f";
    c.font = "900 98px serif";
    for (const [i,s] of [..."FOTOSROMAÑAZULBRISAENORTE"].entries())
      c.fillText(s,90+180*(i%5),84+100*Math.floor(i/5),158);
  }
  return canvas;
}

export function makeCardCanvas(wink = false) { return artwork(1350,false,wink); }

export function inkMasks() {
  const texture = new CanvasTexture(artwork(720,true));
  texture.flipY = false;
  return texture;
}
