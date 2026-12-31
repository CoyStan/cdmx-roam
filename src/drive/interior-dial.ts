// The glass face, radio scale / cab badge and moving needle share one very
// small sheet. Only the last four positions change as the needle sweeps.
import { BufferAttribute, BufferGeometry, CanvasTexture, DynamicDrawUsage, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import { env } from "../core/env";

const sweep = 2.17;
const rake = .23;
const radius = .081;

function sheet(classic: boolean, limit: number) {
  const paper = document.createElement("canvas");
  paper.width = 256; paper.height = 128;
  const c = paper.getContext("2d")!;
  const ink = classic ? "#282e2c" : "#131b25", text = classic ? "#ffe3ab" : "#cee9ec";
  c.fillStyle = ink; c.fillRect(0,0,256,128);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.save();
  c.translate(64,64);
  for (let i = 0; i <= limit / 5; i++) {
    const big = i % 4 === 0;
    c.save();
    c.rotate(sweep * (10*i / limit - 1));
    c.fillStyle = i*5 > limit-30 ? "#ff8b70" : text;
    c.fillRect(big ? -1 : -.55,-61,big ? 2 : 1.1,big ? 8 : 4);
    if (big) {
      c.translate(0,-44); c.rotate(-sweep * (10*i / limit - 1));
      c.font = classic ? "bold 11px Georgia" : "bold 10px sans-serif";
      c.fillText(String(5*i),0,0);
    }
    c.restore();
  }
  c.fillStyle = text;
  c.font = "bold 9px sans-serif"; c.fillText("km/h",0,-20);
  c.fillStyle = "#0c1318"; c.fillRect(-24,17,48,14);
  c.fillStyle = classic ? "#f6cea2" : "#85d2c0"; c.font = "bold 11px monospace";
  c.fillText(classic ? "067932" : "243082",0,24);
  c.fillStyle = "#292b30"; c.beginPath(); c.arc(0,0,9,0,Math.PI*2); c.fill();
  c.restore();

  if (classic) {
    c.fillStyle = "#2f4345"; c.fillRect(132,4,120,38);
    c.fillStyle = text; c.font = "bold 10px sans-serif";
    for (let i = 0; i <= 20; i++) {
      const x = 142 + i*5;
      c.fillRect(x,10,1,i%4 ? 5 : 10);
      if (i%4 === 0) c.fillText(String(i+88),x,29);
    }
    c.fillStyle = "#ff9364"; c.fillRect(198,5,2,36);
  } else {
    c.fillStyle = "#f0759d"; c.fillRect(132,4,120,38);
    c.fillStyle = "#221c29"; c.font = "900 21px sans-serif"; c.fillText("CDMX",208,24);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if ((i+j)%2 === 0) c.fillRect(139+i*7,9+j*7,7,7);
    }
  }
  c.fillStyle = "#ff6535"; c.fillRect(150,60,80,54);
  const texture = new CanvasTexture(paper);
  texture.colorSpace = SRGBColorSpace;
  texture.name = "Velocímetro";
  return texture;
}

export function dial(classic: boolean, x: number, y: number, z: number, badgeZ: number) {
  const limit = classic ? 140 : 180, co = Math.cos(rake), si = Math.sin(rake);
  const map = sheet(classic,limit);
  const positions: number[] = [], uv: number[] = [], idx: number[] = [];
  function face(u: number, v: number) {
    positions.push(x - u*radius, y + co*v*radius, z + si*v*radius);
    uv.push((1+u)*.25,(1+v)*.5);
  }
  face(0,0);
  for (let i=0; i<=40; i++) {
    const a = i * Math.PI/20;
    face(Math.cos(a),Math.sin(a));
    if (i) idx.push(0,i,i+1);
  }
  const w = classic ? .085 : .079, h = .315*w, b = positions.length/3;
  for (const side of [1,-1]) for (const up of [-1,1]) {
    positions.push(w*side, y + .009 + up*h,badgeZ);
    uv.push((192-side*60)/256,1-(23-up*19)/128);
  }
  idx.push(b,b+2,b+1,b+2,b+3,b+1);
  const n = positions.length/3;
  for (let i=0; i<4; i++) { positions.push(x,y,z); uv.push(.75,.33); }
  idx.push(n,n+1,n+2,n+2,n+1,n+3);
  const geometry = new BufferGeometry();
  const p = new BufferAttribute(new Float32Array(positions),3).setUsage(DynamicDrawUsage);
  geometry.setAttribute("position",p);
  geometry.setAttribute("uv",new BufferAttribute(new Float32Array(uv),2));
  geometry.setIndex(idx);
  const mesh = new Mesh(geometry,new MeshBasicMaterial({map, toneMapped:false}));
  let last = -1;
  function update(kmh: number) {
    const night = env.uNight.value;
    mesh.material.color.setRGB(1-.18*night,1-.3*night,1-.4*night);
    if (last === kmh) return;
    last = kmh;
    const a = sweep*(2*Math.min(1,kmh/limit)-1), sin = Math.sin(a), cos = Math.cos(a);
    for (let i=0; i<4; i++) {
      const length = i<2 ? -.017 : .073;
      const width = (i%2 ? 1 : -1) * (i<2 ? .0035 : .0014);
      const u = sin*length + cos*width, v = cos*length - sin*width;
      p.setXYZ(n+i,x-u,y+co*v,z+si*v-.002);
    }
    p.clearUpdateRanges(); p.addUpdateRange(3*n,12); p.needsUpdate = true;
  }
  return {mesh,update,dispose() { geometry.dispose(); mesh.material.dispose(); map.dispose(); }};
}
