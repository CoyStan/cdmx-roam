// A papier-mâché workshop on Zacatecas. Local +X crosses the lane from
// left to right. +Z looks back at a rider coming from the photo studio.
import { Float32BufferAttribute } from "three";
import { Kit } from "../world/furniture-models";

export const LUCERO = { x: 1060.3444, z: 1190.8543, heading: -1.3675 };
type Point = [number, number, number];
const swatches = [
  "#253441", "#104450", "#ffb717", "#ffecb1",
  "#e90e75", "#ff5440", "#02c5bc", "#4535ad",
];
const [iron, enamel, gold, paper, rosa, coral, aqua, violet] = swatches.map((_, i) => i);
const board = swatches.length;
const tau = Math.PI * 2;

// Fill just the two unused areas alongside the door on Foto Roma's sheet.
// Keep a gutter where the photo studio changes its print on a return trip.
export function paintLucero(c: CanvasRenderingContext2D) {
  c.save();
  c.globalAlpha = 1;
  for (let i = 0; i < swatches.length; i++) {
    c.fillStyle = swatches[i];
    c.fillRect(608 + 100 * (i % 4), 812 + 100 * (i >> 2), 100, 100);
  }
  c.translate(12, 820);
  c.fillStyle = swatches[enamel];
  c.fillRect(0, 0, 364, 180);
  c.strokeStyle = swatches[gold];
  c.lineWidth = 4;
  c.strokeRect(7, 7, 350, 166);
  c.textAlign = "center";
  c.font = 'italic 900 76px Turno,"Barlow Condensed",sans-serif';
  c.fillStyle = swatches[rosa];
  c.fillText("PIÑATAS", 185, 99, 288);
  c.fillStyle = swatches[paper];
  c.fillText("PIÑATAS", 181, 95, 288);
  c.font = 'italic 700 42px Turno,"Barlow Condensed",sans-serif';
  c.fillStyle = swatches[gold];
  c.fillText("EL LUCERO", 182, 149, 193);
  for (const x of [51, 313]) {
    c.beginPath();
    for (let i = 0; i < 14; i++) {
      const angle = tau * i / 14, r = i % 2 ? 10 : 25;
      c.lineTo(x + r * Math.sin(angle), 131 - r * Math.cos(angle));
    }
    c.fill();
  }
  c.restore();
}

// Seven paper cones, each with a contrasting collar and two narrow tails.
// Turn each star a little out of the plane of the cord so its shape changes
// as the camera passes. Use Kit's category byte to pick a painted swatch.
function pinata(k: Kit, [x, top, z]: Point, size: number, turn: number, core: number, tip: number, accent: number) {
  const y = top - size - .13;
  k.pipe([[x,top,z],[x,y,z]], .014, .014, 4, 0, iron);
  k.ball(x, y, z, .41*size, 9, 6, 0, core);
  for (let i = 0; i < 7; i++) {
    const a = tau*i/7 + turn*.32, dx = Math.sin(a)*size, dy = Math.cos(a)*size;
    const point = (r: number): Point => [x + dx*r*Math.cos(turn), y + dy*r, z - dx*r*Math.sin(turn)];
    const end = point(1);
    k.pipe([point(.30), point(.47)], .212*size, .157*size, 6, 0, accent)
      .pipe([point(.47), end], .157*size, .013*size, 6, 0, i % 3 ? tip : gold);
    for (const side of [-1, 1]) {
      const tipX = end[0] + dx*.09 + side*.072*size;
      k.pipe([end, [tipX, end[1]+dy*.056, end[2]+side*.06],
        [tipX+side*.09, end[1]-(side > 0 ? .32 : .22)*size, end[2]+side*.11]],
        .02*size, .035*size, 3, 0, side > 0 ? core : accent);
    }
  }
  for (const face of [-1, 1]) {
    const a: Point = [x, y, z + face*.29*size], b: Point = [x, y, z + face*.43*size];
    k.pipe([a,b], .31*size, .11*size, 10, 0, gold)
      .disc(x,y,b[2],.11*size,10,0,paper,face);
  }
}

export function luceroGeometry() {
  const k = new Kit();
  // Endpoints sit just inside the four surveyed walls of tile 2,2. The
  // lowest tassel clears a double-decker. No new feet on the walking path.
  function cord(a: Point, b: Point) {
    const points: Point[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      points.push([a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t-2.32*t*(1-t), a[2]+(b[2]-a[2])*t]);
    }
    k.pipe(points, .019, .019, 4, 0, iron);
    return points;
  }
  const first = cord([-10.65, 7.14, 8.1], [9.91, 8.26, 5]);
  pinata(k, first[5], .64, -.21, gold, aqua, rosa);
  pinata(k, first[8], .88, .24, rosa, violet, aqua);
  pinata(k, first[11], .68, -.37, violet, rosa, gold);
  const last = cord([-10.64, 8.32, -8.5], [9.84, 8.09, -12.5]);
  pinata(k, last[7], .82, -.38, aqua, rosa, paper);
  pinata(k, last[10], .72, .52, coral, violet, aqua);

  // The double-sided sign projects over the pavement from two iron stays.
  for (const y of [4.12, 4.83]) k.box(9.54, y, 2.4, .77, .068, .06, 0, iron);
  k.box(8.27, 4.475, 2.4, 2.22, 1.1, .15, 0, board);
  const geometry = k.geometry();
  const uv = new Float32Array(k.pos.length/3*2);
  for (let i = 0; i < uv.length/2; i++) {
    const color = k.tone[4*i + 3];
    if (color === board && k.nor[3*i+2]) {
      const flip = k.nor[3*i+2] < 0;
      uv[i*2] = ((k.pos[3*i] < 8.27) !== flip ? 13 : 375) / 1024;
      uv[i*2+1] = (k.pos[3*i+1] < 4.475 ? 999 : 821) / 1024;
    } else {
      const id = color === board ? enamel : color;
      uv[i*2] = (658 + 100*(id % 4)) / 1024;
      uv[i*2+1] = (862 + 100*(id >> 2)) / 1024;
    }
  }
  geometry.deleteAttribute("tone");
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.computeBoundingSphere();
  return geometry;
}
