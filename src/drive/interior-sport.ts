// A printed tachometer, needle, gear and three speed digits. The digits
// index a single row of glyphs. No canvas work while driving.
import { BufferAttribute, BufferGeometry, CanvasTexture, DynamicDrawUsage, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import { env } from "../core/env";

const sweep = 2.26, face = "#0a121b", cream = "#fff4dd", amber = "#ffb52b", red = "#ff4c36";
function printCluster() {
  const sheet = document.createElement("canvas");
  sheet.width = 512;
  sheet.height = 256;
  const c = sheet.getContext("2d")!;
  c.fillStyle = face;
  c.fillRect(0,0,512,256);
  c.textBaseline = "middle";
  c.textAlign = "center";
  c.font = "bold 15px sans-serif";
  for (let i = 0; i <= 40; i++) {
    const a = sweep * (i/20-1), major = i%5 === 0;
    c.fillStyle = i >= 36 ? red : major ? cream : "#83969f";
    c.save();
    c.translate(256,90);
    c.rotate(a);
    c.fillRect(major ? -1.8 : -1,-81,major ? 3.6 : 2,major ? 13 : 7);
    c.restore();
    if (major) c.fillText(String(i/5),256+55*Math.sin(a),90-55*Math.cos(a));
  }
  c.fillStyle = "#95aab2";
  c.fillText("×1000",256,136);
  c.font = "bold 20px sans-serif";
  c.fillText("km/h",394,141);
  c.fillStyle = amber;
  c.fillRect(87,54,76,95);
  c.fillStyle = face;
  c.fillRect(90,57,70,89);
  c.fillStyle = "#344047";
  for (const u of [22,177,334,470]) c.fillRect(u,162,22,2);
  c.fillStyle = cream;
  c.font = "900 61px monospace";
  for (let i=0; i<11; i++) c.fillText(i===10 ? "R" : String(i),20+40*i,218);
  c.fillStyle = red;
  c.fillRect(486,210,24,26);
  const map = new CanvasTexture(sheet);
  map.colorSpace = SRGBColorSpace;
  map.name = "Deportivo · instrumentos";
  return map;
}

export function sportDial(x: number, y: number, z: number) {
  const map = printCluster(), scale = .322/512, co = Math.cos(.23), si = Math.sin(.23);
  const pos = new BufferAttribute(new Float32Array(6*4*3),3).setUsage(DynamicDrawUsage);
  const uv = new BufferAttribute(new Float32Array(6*4*2),2).setUsage(DynamicDrawUsage);
  const geo = new BufferGeometry();
  const panels: number[] = [];
  function dot(i: number, u: number, v: number, depth: number) {
    pos.setXYZ(i,x-u*scale,y+co*v*scale,z+si*v*scale-depth);
  }
  // Quads ordered by column, from the upper left as seen from the seat.
  function quad(n: number, u: number, v: number, w: number, h: number) {
    for (let j=0; j<4; j++) dot(n+j,u+(j>>1)*w-256,90-v-(j&1)*h,n===0 ? 0 : .002);
    panels.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  function region(n: number, u: number, v: number, w: number, h: number) {
    for (let j=0; j<4; j++) uv.setXY(n+j,(u+(j>>1)*w)/512,1-(v+(j&1)*h)/256);
  }
  quad(0,0,0,512,180);
  region(0,1,1,510,178);
  quad(4,100,63,50,78);
  for (let i=0; i<3; i++) quad(8+i*4,335+i*40,60,40,66);
  quad(20,255,89,2,2);
  region(20,490,216,14,12);
  geo.setIndex(panels);
  geo.setAttribute("position",pos);
  geo.setAttribute("uv",uv);
  const mesh = new Mesh(geo,new MeshBasicMaterial({map,toneMapped:false}));
  mesh.name = "Deportivo · cuentarrevoluciones";
  let lastSpeed = -1, lastGear = -2, lastRpm = -1;
  function digit(n: number, value: number) {
    region(n,value*40,188,40,60);
  }
  function update(kmh: number, rpm: number, gear: number) {
    const night = env.uNight.value;
    mesh.material.color.setRGB(1-.11*night,1-.2*night,1-.27*night);
    const v = Math.min(999,Math.round(Math.abs(kmh)));
    if (v !== lastSpeed || gear !== lastGear) {
      lastSpeed = v;
      lastGear = gear;
      digit(4,gear<0 ? 10 : gear);
      digit(8,v>=100 ? Math.floor(v/100) : 11);
      digit(12,v>=10 ? Math.floor(v/10)%10 : 11);
      digit(16,v%10);
      uv.clearUpdateRanges();
      uv.addUpdateRange(4*2,16*2);
      uv.needsUpdate = true;
    }
    if (lastRpm === rpm) return;
    lastRpm = rpm;
    const a = sweep*(rpm/4000-1), sin = Math.sin(a), cos = Math.cos(a);
    for (let i=0; i<4; i++) {
      const length = i%2 ? -12 : 76, side = (i<2 ? -1 : 1)*(i%2 ? 4 : 1.6);
      dot(20+i,sin*length+cos*side,cos*length-sin*side,.003);
    }
    pos.clearUpdateRanges();
    pos.addUpdateRange(20*3,12);
    pos.needsUpdate = true;
  }
  return { mesh, update, dispose() { geo.dispose(); mesh.material.dispose(); map.dispose(); } };
}
