import { asset } from "../../core/asset";
import { blueCamera, frameStrip, masthead, wings } from "./edition-art";
import { dancePrint } from "./edition-dance";

export type Lead = "then" | "now";
export interface Issue { lead: Lead; name: string; image?: string }

type Brush = CanvasRenderingContext2D;
const paper = "#fff6df", ink = "#171918", red = "#cb331d", blue = "#153ab1", lemon = "#ffdf54";
const sans = 'Arial, "Helvetica Neue", sans-serif';
const serif = 'Georgia, "Times New Roman", serif';

const titles = {
  then: {es:"Doce cielos",en:"Twelve skies"},
  now: {es:"Otra vuelta",en:"One more turn"},
};
const copy = {
  then: {
    es:[
      "Con mi camarita azul le tomé doce fotos al cielo.",
      "Mamá retrató a los que bailaban. La revista puso",
      "«Foto de archivo». Hoy nos tocó bailar. Y a mamá,",
      "por fin, firmar su foto.",
    ],
    en:[
      "With my little blue camera I took twelve shots of",
      "the sky. Mom caught the dancers. The magazine",
      "printed “File photo.” Today it was our turn to",
      "dance. And Mom finally got her byline.",
    ],
  },
  now: {
    es:[
      "Puse el temporizador y corrí a bailar con mamá.",
      "Aquel domingo ella retrató a los salseros y yo,",
      "con mi camarita azul, doce veces el cielo. Donde",
      "decía «Foto de archivo» hoy se lee su nombre.",
    ],
    en:[
      "I set the timer and ran to dance with Mom. Years",
      "ago she caught the salsa dancers. I took twelve",
      "shots of the sky with my little blue camera. Where",
      "it once said “File photo,” you can read her name.",
    ],
  },
};

async function photograph(src?: string) {
  if (!src) return;
  const image = new Image();
  image.src = asset(src);
  try {
    await image.decode();
    if (image.naturalWidth && image.naturalHeight) return image;
  } catch { /* A missing local shot still has a cut-paper print. */ }
}

function plate(c: Brush, image: HTMLImageElement | undefined, old: boolean,
  x: number, y: number, w: number, h: number) {
  if (!image) return dancePrint(c,x,y,w,h,old);
  const iw = image.naturalWidth, ih = image.naturalHeight;
  // Preserve the top of the arch formed by the couple's hands. For a
  // vertical phone shot, open out the Foro's painted wings on either side.
  const width = Math.min(w, h*iw/ih*1.18), side = (w-width)*.5;
  if (side>0) wings(c,x,y,w,h,side);
  const sw = Math.min(iw,ih*width/h), sh = Math.min(ih,iw*h/width);
  c.drawImage(image,(iw-sw)*.5,(ih-sh)*(old ? .5 : .21),sw,sh,x+side,y,width,h);
}

function spread(c: Brush, {lead,name}: Issue, lang: "es"|"en", archive?: HTMLImageElement, today?: HTMLImageElement) {
  const es = lang==="es", then = lead==="then";
  const stock = then ? paper : blue, type = then ? ink : paper, accent = then ? red : blue;
  const bold = (n: number) => "900 "+n+"px "+sans;
  function rule(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
  }
  function text(value: string, x: number, y: number, width: number, font: string,
    color = ink, align: CanvasTextAlign = "left") {
    c.font = font;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(value,x,y,width);
  }
  rule(0,0,2160,1440,paper);
  rule(0,0,1080,1440,stock);
  if (then) {
    masthead(c,54,31,440,ink,red,paper);
    text("FORO LINDBERGH",1020,62,380,bold(33),ink,"right");
    text("PARQUE MÉXICO   /   CDMX",1020,99,421,bold(26),red,"right");
    plate(c,archive,true,0,132,1080,930);
    plate(c,today,false,1140,482,960,580);
  } else {
    masthead(c,59,37,693,paper,lemon,blue);
    text("CDMX",1023,98,142,bold(40),lemon,"right");
    text(es ? "DOMINGO" : "SUNDAY",1023,136,153,bold(26),paper,"right");
    plate(c,today,false,0,195,1080,806);
    text("FORO LINDBERGH    /    PARQUE MÉXICO",57,1044,819,bold(29),paper);
    rule(58,1061,960,3,lemon);
    plate(c,archive,true,1140,94,960,618);
  }
  text(es ? "PIE DE FOTO" : "BYLINE",1140,72,377,bold(40),accent);
  text(es ? "EDITORA INVITADA     /     INÉS" : "GUEST EDITOR     /     INÉS",2100,71,548,bold(27),ink,"right");
  if (then) rule(1140,106,960,4,red);

  const top = then ? 138 : 731;
  text(titles[lead][lang],1134,top+113,713,"italic 700 144px "+serif,accent);
  blueCamera(c,2000,top+66,then ? -.135 : .12);
  c.font = "400 41px "+serif;
  const lines = copy[lead][lang];
  // Hand-set breaks, with a common horizontal measure on platforms where
  // the fallback serif runs wider. Never condense just one line of prose.
  const scale = Math.min(1,956/Math.max(...lines.map(line=>c.measureText(line).width)));
  c.save();
  c.translate(1140,top+168);
  c.scale(scale,1);
  c.fillStyle = ink;
  for (let i=0; i<lines.length; i++) c.fillText(lines[i],0,(then ? 48 : 45)*i);
  c.restore();
  if (!then) rule(1140,1061,960,3,blue);

  // No hierarchy between the two bylines. The same baseline, face and
  // size stay with each person even when the reader reverses the order.
  for (let i=0; i<2; i++) {
    const old = i===0 ? then : !then, x = 58+i*1082;
    const spot = i===0 && !then ? lemon : accent;
    const credit = old ? "Maru Cruz" : name.trim() || (es ? "Yo" : "Me");
    const stamp = old ? (es ? "01    /    ENTONCES" : "01    /    THEN") :
      (es ? "02    /    HOY    ·    AUTODISPARADOR" : "02    /    TODAY    ·    SELF-TIMER");
    text(es ? "FOTOGRAFÍA" : "PHOTO BY",x,1127,317,bold(33),spot);
    text(stamp,x+958,1127,595,bold(26),spot,"right");
    text(credit,x-3,1243,959,bold(113),i===0 ? type : ink);
  }
  frameStrip(c,then);
  // A narrow gutter with a highlight on the far page, kept off the type.
  const crease = c.createLinearGradient(1044,0,1122,0);
  crease.addColorStop(0,"#211a0e00");
  crease.addColorStop(.435,"#211a0e18");
  crease.addColorStop(.46,"#211a0e52");
  crease.addColorStop(.485,"#211a0e22");
  crease.addColorStop(.72,"#211a0e06");
  crease.addColorStop(1,"#211a0e00");
  c.fillStyle = crease;
  c.fillRect(1044,0,78,1440);
}

/** The preview, saved spread and print download share one typesetting. */
export async function composeIssue(issue: Issue, lang: "es"|"en", width=2160): Promise<HTMLCanvasElement> {
  const [archive,today] = await Promise.all([
    photograph("ui/turno-domingo.webp"),
    photograph(issue.image?.startsWith("data:image/") ? issue.image : undefined),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1,Math.round(width));
  canvas.height = Math.max(1,Math.round(width*2/3));
  const c = canvas.getContext("2d",{alpha:false})!;
  c.scale(canvas.width/2160,canvas.height/1440);
  c.imageSmoothingQuality = "high";
  spread(c,issue,lang,archive,today);
  return canvas;
}
