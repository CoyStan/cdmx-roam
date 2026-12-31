import { CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { sprint } from "./rides";

// A single cutout across the westbound lanes. Leave the middle open so
// the illuminated column stays in the shot, even from the cockpit.
export function finishLine() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const gold = "#ffcf58", rose = "#ff398c", aqua = "#62ffdc";
  const paper = [rose, aqua, gold, "#ff8255"];
  const ink = "#231535";
  for (const x of [12, 960]) {
    c.fillStyle = ink;
    c.fillRect(x, 22, 52, 490);
    for (let i = 0; i < 20; i++) {
      c.fillStyle = i % 2 ? gold : "#fff8ec";
      c.fillRect(x + 4 + (i % 2) * 22, 68 + i * 22, 22, 22);
    }
    c.strokeStyle = rose;
    c.lineWidth = 6;
    c.strokeRect(x, 22, 52, 490);
  }
  c.lineWidth = 4;
  for (let i = 0; i < 16; i++) {
    const x = 64 + i * 56, y = 24 + Math.sin((i + .5) * Math.PI / 16) * 42;
    c.save();
    c.translate(x + 28, y);
    c.rotate(.15 * Math.cos(i * Math.PI / 15));
    c.fillStyle = paper[i % 4];
    c.fillRect(-25, 0, 50, 41);
    for (let j = -1; j <= 1; j++) {
      c.beginPath();
      c.arc(16 * j, 40, 8, 0, 7);
      c.fill();
    }
    c.fillStyle = ink;
    c.font = "bold 34px sans-serif";
    c.textAlign = "center";
    c.fillText(i % 2 ? "✿" : "◆", 0, 32);
    c.strokeStyle = "#ffefac";
    c.beginPath();
    c.moveTo(-30, 0);
    c.lineTo(30, 0);
    c.stroke();
    c.restore();
  }
  // Small starbursts above the kerbs, with flecks of cut paper.
  for (const x of [44, 980]) {
    c.shadowColor = gold;
    c.shadowBlur = 12;
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      c.strokeStyle = paper[i % 3];
      c.beginPath();
      c.moveTo(x + Math.cos(a) * 24, 51 + Math.sin(a) * 24);
      c.lineTo(x + Math.cos(a) * 48, 51 + Math.sin(a) * 48);
      c.stroke();
    }
    c.shadowBlur = 0;
    for (let i = 0; i < 72; i++) {
      const d = 28 + i * 197 % 233;
      c.fillStyle = paper[i % 4];
      c.fillRect(x < 512 ? x + d : x - d, 85 + i * 113 % 347, 4 + i % 5, 4);
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const arch = new Mesh(new PlaneGeometry(19, 9.5), new MeshBasicMaterial({
    map, side: DoubleSide, alphaTest: .4, toneMapped: false,
  }));
  const end = sprint.stops[sprint.stops.length - 1];
  arch.position.set(end.x + 22, 4.75, end.z - 11);
  arch.rotation.y = Math.atan2(.895, -.446);
  arch.visible = false;
  return arch;
}
