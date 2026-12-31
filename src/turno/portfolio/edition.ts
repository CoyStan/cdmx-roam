import { asset } from "../../core/asset";
import { prints, sequence, type PrintId } from "./book";
import { jobs, monday, type JobId, type Pick } from "./copy";

type Photos = Record<JobId, { jpeg: string; pick: Pick }>;
type Brush = CanvasRenderingContext2D;
const ink = "#112b41", paper = "#fff1cf", red = "#d83b2f", gold = "#ffb829", jade = "#0b7165";

// The same three concentric rings appear above the front door of Foto Roma.
function masthead(c: Brush, es: boolean) {
  c.fillStyle = ink;
  c.fillRect(0, 0, 1200, 121);
  c.fillStyle = gold;
  c.fill(new Path2D("M54 44H77L85 34H112L120 44H144V90H54ZM59 35H72V41H59Z"));
  for (const [i, color] of [ink, red, paper, ink].entries()) {
    c.beginPath();
    c.arc(99, 66, 25 - i * 5, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  c.fillStyle = paper;
  c.font = "italic 900 64px Turno, sans-serif";
  c.fillText("FOTO ROMA", 164, 87, 322);
  c.textAlign = "right";
  c.font = '600 30px "Barlow Condensed", sans-serif';
  c.fillText(es ? "CIUDAD DE MÉXICO" : "MEXICO CITY", 855, 75, 244);
  c.fillStyle = gold;
  c.fillRect(880, 47, 4, 34);
  c.fillText(es ? "EDICIÓN DEL LUNES" : "MONDAY EDITION", 1146, 75, 238);
  c.textAlign = "left";
}

function sunrise(c: Brush, x: number, y: number, size: number) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = red;
  for (let i = 0; i <= 12; i++) {
    c.fillRect(-.043, -1, .086, .31);
    c.rotate(Math.PI / 12);
  }
  c.restore();
  c.beginPath();
  c.arc(x, y, size * .59, Math.PI, Math.PI * 2);
  c.fillStyle = gold;
  c.fill();
  c.fillStyle = ink;
  c.fillRect(x - size, y, size * 2, 6);
}

function compose(c: Brush, lang: "es" | "en", lead: PrintId, photos: Photos, images: Record<JobId, HTMLImageElement>, sitting: Pick) {
  const es = lang === "es";
  const caption: Record<JobId, string> = {
    vera: jobs.vera.choices[photos.vera.pick][lang],
    lola: jobs.lola.choices[photos.lola.pick][lang],
    tere: photos.tere.pick ? (es ? "La risa de Tere" : "Tere’s laugh") : (es ? "Doña Tere posa" : "Tere poses"),
    studio: photos.studio.pick ? (es ? "Autorretrato" : "Self-portrait") : (es ? "Para mamá" : "For Mom"),
  };
  const number = (id: JobId) => "0" + (sequence.indexOf(id) + 1);
  const aspect = (id: JobId) => images[id].naturalWidth / images[id].naturalHeight;
  const rest = sequence.filter(id => id !== lead);
  const upright = aspect(lead) < 1.14;
  const strip = upright && rest.every(id => aspect(id) < .8);
  c.fillStyle = paper;
  c.fillRect(0, 0, 1200, 1500);
  masthead(c, es);
  c.imageSmoothingQuality = "high";

  function photograph(id: JobId, x: number, y: number, w: number, h: number) {
    const width = Math.min(w, h * aspect(id)), height = width / aspect(id);
    c.drawImage(images[id], x + (w - width) / 2, y + (h - height) / 2, width, height);
  }
  function title(value: string, x: number, y: number, w: number, size: number, color = ink) {
    c.fillStyle = color;
    c.font = "italic 900 " + size + "px Turno, sans-serif";
    c.fillText(value, x, y, w);
  }

  // A phone enlargement fills the left page. Wide negatives sit above the
  // contact strip instead. Keep the original roll numbers after reordering.
  const width = upright ? Math.min(600, Math.max(474, aspect(lead) * 1050)) : 1092;
  const x = upright ? 92 + width : 54, w = 1146 - x;
  if (upright) {
    const pitch = strip ? 157 : 113, top = 149;
    if (es) {
      title("LA CIUDAD", x, top + pitch, w, pitch * 1.35);
      title("ABRE", x, top + 2 * pitch, w * .56, pitch * 1.35, red);
      sunrise(c, x + w * .8, top + 2 * pitch - 6, Math.min(w * .18, pitch * .85));
      title("TEMPRANO", x, top + 3 * pitch, w, pitch * 1.35, red);
    } else {
      title("EARLY", x, top + pitch * 1.53, w * .65, pitch * 1.96);
      sunrise(c, x + w * .84, top + pitch * 1.53 - 6, w * .15);
      title("RISERS", x, top + pitch * 3, w, pitch * 1.96, red);
    }
  } else {
    title(es ? "LA CIUDAD ABRE TEMPRANO" : "EARLY RISERS", 54, 243, 854, es ? 116 : 157);
    sunrise(c, 1040, 237, 101);
  }
  const y = upright ? 161 : 277, h = upright ? 1047 : 601;
  c.fillStyle = ink;
  c.fillRect(54, y, width, h);
  photograph(lead, 54, y, width, h);
  c.fillStyle = red;
  c.fillRect(54, y + h, 65, 65);
  title(number(lead), 64, y + h + 49, 43, 46, paper);
  title(caption[lead], 134, y + h + 50, width * .63 - 90, 45);
  c.font = '600 28px "Barlow Condensed", sans-serif';
  c.textAlign = "right";
  c.fillText(jobs[lead].area.toUpperCase(), 54 + width, y + h + 47, width * .35);
  c.textAlign = "left";

  // Contact sheet with punched edges. Mixed orientations share a roll,
  // with the caption beside an upright negative in a landscape slot.
  const filmX = upright ? x : 0, filmY = upright ? (strip ? 667 : 525) : 974;
  const filmW = upright ? w : 1200, filmH = 1300 - filmY;
  c.fillStyle = ink;
  c.fillRect(filmX, filmY, filmW, filmH);
  c.fillStyle = paper;
  const holes = Math.floor(filmW / 38), step = filmW / holes;
  for (let n = 0; n < holes; n++) {
    for (const dy of [12, filmH - 24]) c.fillRect(filmX + step * (n + .25), filmY + dy, step * .5, 12);
  }
  const stacked = upright && !strip, margin = upright ? 20 : 54, gap = upright ? 16 : 24;
  const cellW = (filmW - 2 * margin - (stacked ? 0 : 2 * gap)) / (stacked ? 1 : 3);
  const cellH = (filmH - 80 - (stacked ? 2 * gap : 0)) / (stacked ? 3 : 1);
  for (const [i, id] of rest.entries()) {
    const left = filmX + margin + (stacked ? 0 : i * (cellW + gap));
    const top = filmY + 40 + (stacked ? i * (cellH + gap) : 0);
    if (stacked || (!strip && aspect(id) < .92)) {
      const iw = Math.min(cellW * .56, cellH * aspect(id)), tx = left + iw + gap;
      const tw = cellW - iw - gap;
      photograph(id, left, top, iw, cellH);
      title(number(id), tx, top + cellH / 2 - 20, tw, 46, gold);
      title(caption[id], tx, top + cellH / 2 + 24, tw, 34, paper);
      c.font = '500 25px "Barlow Condensed", sans-serif';
      c.fillText(jobs[id].area, tx, top + cellH / 2 + 58, tw);
    } else if (strip) {
      title(number(id), left, top + 36, cellW, 42, gold);
      photograph(id, left, top + 55, cellW, cellH - 135);
      title(caption[id], left, top + cellH - 41, cellW, 30, paper);
      c.font = '500 25px "Barlow Condensed", sans-serif';
      c.fillText(jobs[id].area, left, top + cellH - 9, cellW);
    } else {
      photograph(id, left, top, cellW, cellH - 50);
      title(number(id), left, top + cellH - 9, 34, 32, gold);
      title(caption[id], left + 43, top + cellH - 9, cellW - 43, 32, paper);
    }
  }

  c.fillStyle = jade;
  c.fillRect(54, 1335, 1092, 4);
  c.fillStyle = red;
  c.fill(new Path2D("M86 1452L57 1421C39 1394 68 1377 86 1399C104 1377 133 1394 115 1421Z"));
  title("Mamá", 139, 1435, 139, 54, red);
  c.fillStyle = ink;
  c.font = '500 41px "Barlow Condensed", sans-serif';
  c.fillText("“" + monday(lead, sitting)[lang] + "”", 302, 1430, 844);
}

/** One local print per explicit request. Release every decode and canvas
 * backing store after encoding. Leave the saved shots untouched. */
export async function printEdition(lang: "es" | "en", lead: PrintId, photos: Photos, sitting?: Pick): Promise<string> {
  if (!prints.includes(lead)) throw new Error("Missing lead print");
  const canvas = document.createElement("canvas"), images = {} as Record<JobId, HTMLImageElement>;
  try {
    for (const id of sequence) {
      const photo = photos[id];
      if (!photo || (photo.pick !== 0 && photo.pick !== 1) || photo.jpeg.length > 900000 ||
          !photo.jpeg.startsWith("data:image/jpeg;base64,/9j/")) throw new Error("Invalid negative");
      const image = images[id] = new Image();
      image.src = asset(photo.jpeg);
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight || Math.max(image.naturalWidth, image.naturalHeight) > 960)
        throw new Error("Unexpected negative dimensions");
    }
    canvas.width = 1200;
    canvas.height = 1500;
    const c = canvas.getContext("2d", { alpha: false });
    if (!c) throw new Error("Print unavailable");
    compose(c, lang, lead, photos, images, sitting ?? photos[lead].pick);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(b => b ? resolve(b) : reject(new Error("Print encoding failed")), "image/jpeg", .92));
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } finally {
    canvas.width = canvas.height = 0;
    for (const image of Object.values(images)) image.removeAttribute("src");
  }
}
