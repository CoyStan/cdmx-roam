import { asset } from "../../core/asset";
import { stops } from "../../v2/mosaic/route";
import type { Design } from "./save";
import { makeTileCanvas } from "./tile";

type Brush = CanvasRenderingContext2D;
type Language = "es" | "en";
const cobalt = "#10376e", cream = "#fff1cd", yellow = "#ffbf37", mint = "#89dfbf";

const places = ["Parroquia de San Juan Bautista", "Jardín Centenario", "Plaza Hidalgo"];
const notes = {
  es: [
    ["Quise guardar en barro", "la luz de esa ventana."],
    ["Uno cuida la fuente.", "El otro, mi puesto."],
    ["Las flores del quiosco", "están a tus pies."],
  ],
  en: [
    ["I wanted to catch that", "window light in clay."],
    ["One guards the fountain.", "The other minds my stall."],
    ["The bandstand flowers", "are right at your feet."],
  ],
};

// Cut the title from the same broad, rounded shapes as the painted tiles.
// The acute accent has its own space between the imprint and the cap line.
function title(c: Brush) {
  const a = "M0 100L27 0H73L100 100H68L64 82H36L32 100ZM41 61H59L50 21Z";
  const letters: Record<string,string> = {
    C: "M97 40H65V32Q65 23 56 23H44Q35 23 35 33V67Q35 77 44 77H56Q65 77 65 68V60H97V72Q97 100 67 100H33Q3 100 3 70V30Q3 0 33 0H67Q97 0 97 28Z",
    O: "M33 0H67Q97 0 97 30V70Q97 100 67 100H33Q3 100 3 70V30Q3 0 33 0ZM44 23Q35 23 35 33V67Q35 77 44 77H56Q65 77 65 67V33Q65 23 56 23Z",
    Y: "M0 0H34L50 40L66 0H100L66 64V100H34V64Z",
    A: a, Á: a+"M31 -6L49 -25H83L59 -6Z",
    N: "M3 100V0H39L69 56L67 0H97V100H62L31 43L33 100Z",
  };
  c.save();
  c.translate(57,126);
  c.scale(1086/856,1.16);
  for (const letter of "COYOACÁN") {
    const shape = new Path2D(letters[letter]);
    c.save();
    c.translate(0,6);
    c.fillStyle = "#d96235";
    c.fill(shape,"evenodd");
    c.restore();
    c.fillStyle = cream;
    c.fill(shape,"evenodd");
    c.translate(108,0);
  }
  c.restore();
}

function flower(c: Brush,x: number,y: number) {
  c.save();
  c.translate(x,y);
  c.fillStyle = mint;
  for (let i=0;i<8;i++) {
    c.beginPath(); c.ellipse(0,16,5,11,0,0,2*Math.PI); c.fill();
    c.rotate(Math.PI/4);
  }
  c.fillStyle = yellow;
  c.beginPath(); c.arc(0,0,9,0,2*Math.PI); c.fill();
  c.restore();
}

function frieze(c: Brush,x: number) {
  const leaves = new Path2D("M0 0Q-25 -7 -30 -33Q-6 -30 0 0 M0 0Q25 -7 30 -33Q6 -30 0 0");
  for (let i=0;i<7;i++) {
    const y = 350+136*i;
    flower(c,x,y);
    if (i===6) break;
    c.save();
    c.translate(x,y+68);
    c.fillStyle = "#367a9b";
    c.fill(leaves);
    c.scale(1,-1);
    c.fill(leaves);
    c.fillStyle = yellow;
    c.fill(new Path2D("M0 -20L7 0L0 20L-7 0Z"));
    c.restore();
  }
}

function compose(c: Brush,lang: Language,design: Design,still?: HTMLImageElement,tile?: HTMLCanvasElement) {
  const es = lang === "es";
  const label = '600 33px "Barlow Condensed", sans-serif';
  c.fillStyle = cobalt;
  c.fillRect(0,0,1200,1500);
  flower(c,85,57);
  c.fillStyle = cream;
  c.font = "italic 900 50px Turno, sans-serif";
  c.fillText("INÉS  ·  AZULEJOS",130,76,420);
  c.fillStyle = mint;
  c.textAlign = "right";
  c.font = label;
  const number = "0"+(design+1);
  c.fillText(es ? "CATÁLOGO    /    PIEZA  "+number+" DE 03" : "CATALOG    /    TILE  "+number+" OF 03",1140,70,445);
  c.textAlign = "left";
  title(c);
  frieze(c,63);
  frieze(c,1137);

  // The square from the viewfinder is the whole negative, including which
  // side of the glaze the photographer chose to light. Never crop or flip it.
  c.fillStyle = cream;
  c.fillRect(118,276,964,964);
  c.imageSmoothingQuality = "high";
  if (still) c.drawImage(still,128,286,944,944);
  else if (tile) {
    const sand = c.createLinearGradient(128,286,1072,1230);
    sand.addColorStop(0,"#ffcf79"); sand.addColorStop(1,"#ce633c");
    c.fillStyle = sand;
    c.fillRect(128,286,944,944);
    c.save();
    c.shadowColor = "#3621399c"; c.shadowBlur = 29; c.shadowOffsetY = 22;
    c.fillStyle = "#9f4e32";
    c.fillRect(197,355,806,815);
    c.restore();
    c.fillStyle = cream;
    c.fillRect(197,355,806,806);
    c.drawImage(tile,201,359,798,798);
  }

  c.fillStyle = yellow;
  c.font = "italic 900 80px Turno, sans-serif";
  c.fillText(stops[design][lang][3],60,1336,498);
  c.font = label;
  c.fillStyle = cream;
  c.fillText(places[design].toUpperCase(),62,1386,498);
  const [first,last] = notes[lang][design];
  c.font = "italic 700 42px Turno, sans-serif";
  c.fillText("“"+first,610,1317,525);
  c.fillText(last+"”",625,1367,405);
  // A quick second signature beside the maker's own words.
  c.save();
  c.translate(1044,1362); c.rotate(-.1);
  c.strokeStyle = mint; c.lineJoin = c.lineCap = "round"; c.lineWidth = 3.6;
  c.stroke(new Path2D("M2 -13Q16 -20 37 -18M23 -17L11 11M0 14Q11 8 24 10M31 -6L25 10Q41 -12 42 -4Q34 15 48 5C70 -10 52 -12 48 3Q45 20 69 0Q79 -9 83 -5C65 -4 93 13 69 10L96 1M55 -12L65 -20M9 21Q41 16 93 22"));
  c.restore();

  c.fillStyle = mint;
  c.fillRect(60,1413,1080,3);
  c.fillStyle = yellow;
  c.fill(new Path2D("M61 1443H74L79 1437H94L99 1443H112V1474H61ZM86 1447a11 11 0 1 0 .01 0Z"),"evenodd");
  c.beginPath(); c.arc(86,1458,6,0,Math.PI*2); c.fill();
  c.fillStyle = cream;
  c.font = label;
  c.fillText("FOTO ROMA    /    ORIZABA, ROMA NORTE",132,1469,645);
  c.textAlign = "right";
  c.fillText(es ? "CIUDAD DE MÉXICO" : "MEXICO CITY",1140,1469,340);
}

/** Prepare one local, mailable cover without replacing the studio negative. */
export async function catalogEdition(lang: Language,design: Design,jpeg?: string): Promise<string> {
  if (![0,1,2].includes(design)) throw new Error("Unknown tile");
  const canvas = document.createElement("canvas");
  const image = new Image();
  let tile: HTMLCanvasElement | undefined;
  try {
    let still: HTMLImageElement | undefined;
    if (jpeg && jpeg.length<500000 && jpeg.startsWith("data:image/jpeg;base64,/9j/")) {
      image.src = asset(jpeg);
      try {
        await image.decode();
        if (image.naturalWidth && image.naturalWidth<=640 && image.naturalWidth===image.naturalHeight)
          still = image;
      } catch { /* A damaged negative can still be printed from the painted tile. */ }
    }
    if (!still) tile = await makeTileCanvas(design);
    canvas.width = 1200; canvas.height = 1500;
    const c = canvas.getContext("2d",{alpha:false});
    if (!c) throw new Error("Catalog unavailable");
    compose(c,lang,design,still,tile);
    const blob = await new Promise<Blob>((resolve,reject) =>
      canvas.toBlob(b => b ? resolve(b) : reject(new Error("Catalog encoding failed")),"image/jpeg",.92));
    return await new Promise<string>((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } finally {
    image.removeAttribute("src");
    canvas.width = canvas.height = 0;
    if (tile) tile.width = tile.height = 0;
  }
}
