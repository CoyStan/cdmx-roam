import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace,
} from "three";
import { CAFE_TABLE } from "./site";

type Brush = CanvasRenderingContext2D;
type Region = [number, number, number, number];
const cream = "#ffebbb", pine = "#114741", red = "#b83924", sun = "#ffba37";
const width = 1536, height = 768;
const name: Region = [0, 0, 1536, 216], blade: Region = [0, 224, 256, 256];
const board: Region = [264, 224, 368, 248], tile: Region = [640, 224, 896, 256];
const glass: Region = [0, 488, 464, 280], door: Region = [472, 488, 144, 280];
const kitchen: Region = [624, 488, 580, 280], pad: Region = [1212, 488, 324, 280];

// Original brush outlines. The descender on the p finishes the underline.
// Keep the shop's name independent of which fonts have loaded at arrival.
const letters = `
M29 115 C16 79 52 -4 85 13 C114 29 63 100 29 117 C-21 142 -4 88 44 115 C79 132 89 132 115 111
M164 70 C127 23 81 165 138 122 C154 109 160 88 165 60 L152 111 C145 140 169 125 186 106
M264 70 C220 19 184 167 241 120 C265 100 280 32 287 11 L257 109 C251 136 274 129 292 103
M289 98 C331 99 355 43 316 60 C278 77 275 165 357 103
M479 51 C515 -8 403 10 401 48 C400 80 486 72 476 104 C461 154 352 132 391 100
M527 63 L510 110 C501 139 535 122 551 99
M546 98 C588 99 607 43 574 60 C534 79 528 165 614 103
M629 62 L608 127 C619 97 643 51 664 60 C678 66 655 109 650 126 C668 83 688 53 704 61 C723 70 669 175 746 102
M757 58 L724 165 M747 87 C800 10 816 92 773 124 C761 132 743 124 742 117 C779 131 819 86 826 60 C813 90 845 71 860 64 C837 86 828 158 884 104
M882 98 C924 98 945 42 909 60 C867 81 861 170 974 89
`;
const weight = `
M68 17 Q36 38 29 99 M163 63 L148 110 M278 33 L256 109 M409 38 Q392 57 439 71
M524 68 L509 111 M626 66 L610 119 M662 76 L650 119 M702 77 L692 111 M754 64 L727 154
M786 74 Q793 106 767 126 M846 79 Q835 99 838 115 M903 64 Q873 93 884 119
`;
const underline = "M726 163 C687 138 494 164 353 165 C264 166 140 159 68 154 Q250 193 596 169 C724 160 706 193 726 163Z";

function ellipse(b: Brush, x: number, y: number, w: number, h: number, color: string, a = 0) {
  b.fillStyle = color;
  b.beginPath();
  b.ellipse(x, y, w, h, a, 0, Math.PI*2);
  b.fill();
}

function emblem(b: Brush, x: number, y: number, size: number) {
  b.save();
  b.translate(x, y);
  b.scale(size/128, size/128);
  ellipse(b, 0, 0, 128, 128, cream);
  ellipse(b, 0, 0, 121, 121, red);
  ellipse(b, 0, 0, 115, 115, sun);
  // The steam and the cinnamon stick lean into a little morning sun.
  for (let i = 0; i < 17; i++) {
    b.rotate(Math.PI*2/17);
    ellipse(b, 0, -91, 5, 16, "#ffdc7b");
  }
  b.fillStyle = red;
  b.fill(new Path2D("M-65 -13 Q-60 43 -31 54 L14 54 Q45 42 49 -13Z"));
  b.strokeStyle = red;
  b.lineWidth = 14;
  b.stroke(new Path2D("M46 0 C98 -30 88 42 26 37"));
  ellipse(b, -8, -13, 57, 11, cream);
  ellipse(b, -8, -12, 49, 7, "#5e2716");
  b.lineCap = "round";
  b.lineWidth = 7;
  b.strokeStyle = pine;
  b.stroke(new Path2D("M19 -14 L41 -57 M-52 59 Q-8 72 40 57"));
  b.strokeStyle = cream;
  b.lineWidth = 9;
  b.stroke(new Path2D("M-27 -35 C-46 -58 -6 -56 -19 -81 M-4 -34 C-19 -54 14 -55 8 -70"));
  for (let i = 0; i < 4; i++) ellipse(b, -10, 22, 5.4, 17, cream, i*Math.PI/4);
  ellipse(b, -10, 22, 7, 7, sun);
  b.restore();
}

function lettering(b: Brush) {
  b.fillStyle = pine;
  b.fillRect(0, 0, 1536, 216);
  b.strokeStyle = "#eeab41";
  b.lineWidth = 3;
  b.strokeRect(12, 11, 1512, 194);
  emblem(b, 123, 108, 88);
  b.save();
  b.translate(246, 15);
  b.transform(1.04, -.009, -.038, 1, 0, 0);
  b.lineJoin = b.lineCap = "round";
  const script = new Path2D(letters), broad = new Path2D(weight), loop = new Path2D(underline);
  function pass(color: string, w: number, thickness: number) {
    b.lineWidth = w;
    b.strokeStyle = b.fillStyle = color;
    b.stroke(script);
    b.lineWidth = thickness;
    b.stroke(broad);
    b.fill(loop);
    ellipse(b, 535, 34, 13, 11, color, -.67);
  }
  b.translate(6, 8);
  pass("#c54929", 19, 21);
  b.translate(-6, -8);
  pass(cream, 15, 17);
  b.restore();
  b.textAlign = "center";
  b.fillStyle = cream;
  b.font = "900 44px Arial, sans-serif";
  b.fillText("ATOLES", 1391, 98, 177);
  b.fillStyle = sun;
  b.font = "italic 700 46px Georgia, serif";
  b.fillText("y pan", 1391, 147, 160);
  b.fillRect(1309, 46, 165, 4);
  b.fillRect(1309, 168, 165, 4);
}

function recipe(b: Brush) {
  b.fillStyle = "#162f2e";
  b.fillRect(0, 0, 368, 248);
  b.textAlign = "center";
  b.fillStyle = "#ffc765";
  b.font = "italic 700 53px Georgia, serif";
  b.fillText("De la olla", 184, 60, 289);
  b.fillRect(53, 81, 262, 3);
  b.fillStyle = "#fff0d5";
  b.font = "italic 600 34px Georgia, serif";
  b.fillText("Guayaba", 184, 120);
  b.fillText("Chocolate", 184, 157);
  b.fillText("Vainilla", 184, 194);
  b.fillText("Canela", 184, 231);
}

function azulejos(b: Brush) {
  b.fillStyle = "#9b9a77";
  b.fillRect(0, 0, 896, 256);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 14; i++) {
    b.save();
    b.translate(32 + i*64, 32 + j*64);
    b.fillStyle = (i+j)%2 ? "#eed8a9" : "#ffe9b9";
    b.fillRect(-31, -31, 62, 62);
    for (let k = 0; k < 4; k++) {
      b.rotate(Math.PI*.5);
      ellipse(b, 0, -16, 7, 14, "#25695f");
      ellipse(b, -18, -18, 3.9, 8, "#2c5863", -.785);
    }
    ellipse(b, 0, 0, 8.7, 8.7, "#ba4321");
    ellipse(b, 0, 0, 4.7, 4.7, "#ffc53f");
    b.restore();
  }
}

// Warm, small rooms behind real shelves. A pair of pale diagonal streaks
// on the street windows separates the glass from the serving hatch.
function room(b: Brush, w: number, open: boolean) {
  const light = b.createRadialGradient(w*.35, 72, 16, w*.47, 108, w*.73);
  light.addColorStop(0, open ? "#d18a54" : "#b77f4d");
  light.addColorStop(.42, open ? "#944427" : "#584337");
  light.addColorStop(1, "#171f1d");
  b.fillStyle = light;
  b.fillRect(0, 0, w, 280);
  b.fillStyle = "#311a19a0";
  for (let i = 0; i < w; i += 72) b.fillRect(i, 0, 4, 280);
  for (let y = 48; y <= 265; y += 77) {
    b.fillStyle = "#2d1612b0";
    b.fillRect(0, y, w, 8);
    for (let j = 0; j < w-30; j += 33) {
      const h = 15 + (y*11+j*3)%24;
      b.fillStyle = ["#693326", "#dfb05b", "#643832", "#c6956b", "#955e45"][(y+j)%5];
      b.fillRect(j+6, y-h, 23, h);
      b.fillStyle = "#372820";
      b.fillRect(j+7, y-h-5, 21, 5);
    }
  }
  if (open) return;
  b.fillStyle = "#0c3b3b7f";
  b.fillRect(0, 0, w, 280);
  b.transform(1, 0, -.51, 1, 0, 0);
  b.fillStyle = "#dfffea17";
  b.fillRect(92, 0, 61, 280);
  b.fillRect(172, 0, 12, 280);
  b.fillRect(414, 0, 33, 280);
}

// Taped to the inside of the window, a print of the red cart and the
// jacaranda from Vera’s last shift. It fits the pane left of the hook.
function oldStand(b: Brush) {
  b.save();
  b.translate(207, 172);
  b.rotate(-.084);
  b.fillStyle = "#37251ca6";
  b.fillRect(-48,-30, 104,81);
  b.fillStyle = "#fff2ce";
  b.fillRect(-51,-35, 102,81);
  b.fillStyle = "#83b6ba";
  b.fillRect(-45,-29, 90,61);
  b.fillStyle = "#daa268";
  b.fillRect(-45,-7, 90,39);
  b.fillStyle = "#c1745a";
  b.fillRect(-45,-17, 29,27);
  b.fillStyle = "#503732";
  b.fillRect(23,-24, 5,47);
  for (let i = 0; i < 5; i++) ellipse(b, 10+i*6, -19+i%2*7, 11, 10, i%2 ? "#9d6587" : "#9b79a6");
  for (const x of [-18, 11]) {
    ellipse(b, x, 22, 5, 5, pine);
    b.fillStyle = pine;
    b.fillRect(x,-5,2,23);
  }
  b.fillStyle = red;
  b.fillRect(-25,-10,46,9);
  b.fillRect(-22,8,40,12);
  for (let i = 0; i < 5; i++) ellipse(b, -20+i*9,-1,4.6,3.5,red);
  b.fillStyle = "#ffeca6b8";
  b.fillRect(-19,-41,39,13);
  b.restore();
}

function mat(b: Brush) {
  b.fillStyle = "#dfbf8e";
  b.fillRect(0, 0, 324, 280);
  b.fillStyle = "#f0d6a5";
  b.fillRect(12, 13, 300, 254);
  // A cutting board Vera has used for years. Keep the middle free to paint.
  for (let i = 0; i < 57; i++) {
    const x = i%2 ? 16+i*13%43 : 266+i*7%42;
    const y = 27+(i*31)%229;
    ellipse(b, x, y, 1+(i%4), .8+i%3, ["#aa493399", "#11676389", "#e59124bf"][i%3], i);
  }
}

function paint(small: boolean) {
  const canvas = document.createElement("canvas"), scale = small ? 2/3 : 1;
  canvas.width = width*scale;
  canvas.height = height*scale;
  const b = canvas.getContext("2d")!;
  b.scale(scale, scale);
  function draw([x,y,w,h]: Region, render: () => void) {
    b.save();
    b.translate(x, y);
    b.beginPath();
    b.rect(0, 0, w, h);
    b.clip();
    render();
    b.restore();
  }
  draw(name, () => lettering(b));
  draw(blade, () => emblem(b, 128, 128, 128));
  draw(board, () => recipe(b));
  draw(tile, () => azulejos(b));
  draw(glass, () => { room(b, 464, false); oldStand(b); });
  draw(door, () => room(b, 144, false));
  draw(kitchen, () => room(b, 580, true));
  draw(pad, () => mat(b));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = small ? 2 : 4;
  return map;
}

export function paintedPanels(small: boolean) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  function vertex([x,y,w,h]: Region, u: number, v: number, a: number, b: number, c: number) {
    pos.push(a,b,c);
    uv.push((x+2+u*(w-4))/width, 1-(y+2+(1-v)*(h-4))/height);
  }
  function panel(r: Region, x: number, y: number, z: number, w: number, h: number, flat = false) {
    const i = pos.length/3;
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
      const dy = (v-.5)*h;
      vertex(r, u, v, x+(u-.5)*w, flat ? y : y+dy, flat ? z-dy : z);
    }
    idx.push(i,i+1,i+2, i,i+2,i+3);
  }
  panel(name, 0, 3.327, .425, 6.29, .878);
  panel(glass, -1.966, 1.506, .112, 2.196, 1.57);
  panel(door, -.276, 1.489, .15, .866, 1.55);
  panel(kitchen, 1.727, 1.612, .111, 2.688, 1.39);
  panel(tile, -1.966, .399, .294, 2.196, .606);
  panel(tile, 1.727, .462, .771, 2.688, .752);
  panel(board, 2.352, 2.004, .362, .922, .582);
  panel(pad, CAFE_TABLE.x, CAFE_TABLE.y, CAFE_TABLE.z, .847, .64, true);
  // The round projecting sign reads correctly from either direction.
  for (const side of [-1,1]) {
    const i = pos.length/3, x = 2.945+side*.043;
    vertex(blade,.5,.5,x,3.048,1.714);
    for (let j = 0; j <= 28; j++) {
      const u = Math.cos(j*Math.PI/14), v = Math.sin(j*Math.PI/14);
      vertex(blade,.5+.5*u,.5+.5*v,x,3.048+.37*v,1.714-side*.37*u);
      if (j) idx.push(i,i+j,i+j+1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  const map = paint(small);
  const panelMesh = new Mesh(geo,new MeshBasicMaterial({ map }));
  panelMesh.name = "La de Siempre · Rótulo y azulejos";
  return panelMesh;
}
