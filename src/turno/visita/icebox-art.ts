import { asset } from "../../core/asset";
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshStandardMaterial,
  SRGBColorSpace, Vector3 } from "three";
import { dress } from "../../core/env";
import { CAT, type Kit } from "../../world/furniture-models";
import { familyImage, type PrintId, visit, windowImage } from "./save";

const ids: PrintId[] = ["vera","lola","tere"];
const red = 0xd53c42, cream = 0xffefc6, ink = 0x17304c, gold = 0xfeb839;
const tau = Math.PI*2;

// Each magnet is an enamel miniature with a metal rim. The three pins
// stay with their stations as the newest photo moves to the large slot.
function pin(k: Kit, id: PrintId, x: number, y: number) {
  const z = .123, accent = id==="vera" ? 0x248783 : id==="lola" ? 0x283967 : 0x177392;
  k.pipe([[x,y,.116],[x,y,z]],.019,.019,16,gold,CAT.METAL)
    .disc(x,y,z,.019,20,gold,CAT.METAL)
    .disc(x,y,z+.0007,.017,20,accent,0);
  if (id==="vera") {
    k.lathe(x-.002,z+.005,[[.006,y-.01],[.009,y+.004],[0,y+.004]],10,cream)
      .disc(x+.007,y-.002,z+.005,.005,9,cream,0)
      .disc(x+.007,y-.002,z+.006,.003,9,accent,0)
      .disc(x-.002,y-.003,z+.014,.003,7,red,0);
    for (const a of [x-.005,x+.001])
      k.pipe([[a,y+.005,z+.006],[a+.002,y+.009,z+.006],[a,y+.013,z+.006]],.0012,.0006,5,cream);
  } else if (id==="lola") {
    k.ball(x,y,z+.004,.011,12,6,0xff9cbb,0,.78);
    for (const s of [-1,1]) {
      for (let i=-1;i<=1;i++) k.pipe([[x+s*.008,y+i*.003,z+.006],
        [x+s*(.017-Math.abs(i)*.003),y+i*.008,z+.006]],.0029,.0013,6,0xfa3279);
      k.ball(x+s*.005,y+.001,z+.014,.0017,6,4,ink);
    }
    k.pipe([[x-.003,y-.002,z+.014],[x,y-.003,z+.014],[x+.003,y-.002,z+.014]],.0008,.0008,5,ink);
  } else {
    k.box(x,y+.002,z+.005,.019,.013,.006,0xff4489)
      .box(x,y+.003,z+.009,.015,.007,.002,cream)
      .box(x,y+.01,z+.005,.008,.004,.005,gold)
      .box(x,y-.005,z+.008,.031,.009,.008,0xff4489)
      .box(x,y-.008,z+.013,.032,.003,.003,cream);
    for (const side of [-1,1]) {
      k.disc(x+.01*side,y-.009,z+.015,.004,9,ink,0)
        .disc(x+.01*side,y-.009,z+.016,.0019,8,cream,0);
    }
  }
}

type Rect = [number, number, number, number];
const crops: Rect[] = [[5,5,299,225],[5,242,242,238],[261,242,242,238]];
const badge: Rect = [316,6,190,66];
const slots = [[.016,.128,.174,.131,-.081],[-.052,.287,.115,.113,.086],[.075,.285,.115,.113,-.061]];

// Ink stamps mark the places still to visit. They double as backing art
// when a device kept the visit receipt but could not retain a photograph.
function stamp(c: CanvasRenderingContext2D, id: PrintId) {
  const color = id==="vera" ? "#be4d35" : id==="lola" ? "#216d77" : "#235384";
  c.fillStyle = c.strokeStyle = color;
  c.lineWidth = 3.5;
  c.strokeRect(9,9,182,182);
  c.lineWidth = 1.4;
  c.strokeRect(15,15,170,170);
  c.setLineDash([4,5]);
  c.strokeRect(4,4,192,192);
  c.setLineDash([]);
  c.beginPath();
  c.arc(100,84,55,0,tau);
  c.stroke();
  c.lineWidth = 4;
  if (id==="vera") {
    for (let j=0;j<7;j++) c.fillRect(52+j*14,57,9,17);
    c.fillRect(52,53,94,5);
    for (const x of [61,135]) c.fillRect(x,73,4,31);
    c.fillRect(53,103,94,13);
    c.fillRect(76,87,23,14);
    c.fillRect(73,83,29,3);
  } else if (id==="lola") {
    c.fillRect(94,68,12,56);
    c.fillRect(86,62,28,6);
    c.fillRect(81,120,38,5);
    c.beginPath();
    c.moveTo(99,62); c.lineTo(95,52); c.quadraticCurveTo(75,51,66,27);
    c.lineTo(100,43); c.lineTo(129,22); c.quadraticCurveTo(128,42,107,51);
    c.lineTo(106,62); c.fill();
  } else {
    c.beginPath(); c.arc(100,75,29,Math.PI,tau); c.stroke();
    c.fillRect(96,33,8,12);
    for (let j=0;j<6;j++) c.fillRect(57+j*16,82,6,38);
    c.fillRect(49,75,102,7);
    c.fillRect(49,116,102,6);
  }
  c.textAlign = "center";
  c.font = "bold 19px serif";
  c.fillText(id==="vera"?"ROMA NORTE":id==="lola"?"REFORMA":"BELLAS ARTES",100,166,156);
}

export function magnets(k: Kit) {
  const state = visit();
  const main = state.current && state.trips[state.current].pose
    ? state.current : ids.find(id=>state.trips[id].pose) ?? "vera";
  const centres = {vera:new Vector3(),lola:new Vector3(),tere:new Vector3()};
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!, map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 2;
  const pending = new Set<HTMLImageElement>();
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];

  function patch(crop: Rect, x: number, y: number, w: number, h: number, angle: number, z: number) {
    const [u,v,tw,th] = crop, base = positions.length/3;
    // A solid edge to the card stock is visible as the door turns.
    const first = k.pos.length, cos = Math.cos(angle), sin = Math.sin(angle);
    k.box(x,y,(z+.112)/2,w,h,z-.113,cream);
    for (let i=first;i<k.pos.length;i+=3) {
      const a = k.pos[i]-x, b = k.pos[i+1]-y, nx = k.nor[i], ny = k.nor[i+1];
      k.pos[i] = x+a*cos-b*sin;
      k.pos[i+1] = y+a*sin+b*cos;
      k.nor[i] = nx*cos-ny*sin;
      k.nor[i+1] = nx*sin+ny*cos;
    }
    for (const [i,j] of [[0,0],[0,1],[1,1],[1,0]]) {
      const a = w*(i-.5), b = h*(.5-j);
      positions.push(x+cos*a-sin*b,y+sin*a+cos*b,z);
      uv.push((u+i*tw)/512,1-(v+j*th)/512);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }

  c.fillStyle = "#ffefd1";
  c.fillRect(0,0,512,512);
  c.textAlign = "center";
  c.font = "italic bold 54px Georgia, serif";
  c.fillStyle = "#1d5459";
  c.fillText("Cariño",411,56,174);
  patch(badge,0,.394,.116,.04,0,.115);

  for (const [i,id] of [main,...ids.filter(id=>id!==main)].entries()) {
    const crop = crops[i], [u,v,tw,th] = crop;
    const [x,y,w,h,angle] = slots[i], pose = state.trips[id].pose;
    centres[id].set(x,y,.116);
    patch(crop,x,y,w,h,angle,.116);
    pin(k,id,x-Math.sin(angle)*h*.48,y+Math.cos(angle)*h*.48);
    c.save();
    c.translate(u,v);
    c.scale(tw/200,th/200);
    stamp(c,id);
    c.restore();
    if (!pose) continue;
    const image = new Image();
    image.decoding = "async";
    const source = familyImage(id,pose);
    let backup = !source;
    function request(jpeg?: string) {
      if (!jpeg) { pending.delete(image); return; }
      pending.add(image);
      image.src=asset(jpeg);
    }
    image.onerror = () => {
      if (!pending.delete(image) || backup) return;
      backup = true;
      request(windowImage(id));
    };
    image.onload = () => {
      if (!pending.delete(image)) return;
      const width = tw-16, height = th-34, ratio = width/height;
      const sw = Math.min(image.naturalWidth,image.naturalHeight*ratio), sh = sw/ratio;
      c.fillStyle = "#fff8e6";
      c.fillRect(u-2,v-2,tw+4,th+4);
      c.drawImage(image,(image.naturalWidth-sw)/2,(image.naturalHeight-sh)/2,sw,sh,u+8,v+8,width,height);
      c.fillStyle = "#203955";
      c.font = "italic bold 19px Georgia, serif";
      c.fillText(id==="vera"?"Roma Norte":id==="lola"?"El Ángel":"Bellas Artes",u+tw/2,v+th-6,tw-16);
      map.needsUpdate = true;
    };
    request(source ?? windowImage(id));
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry,dress(new MeshStandardMaterial({map,roughness:.77})));
  mesh.name = "Mamá · Imanes del refri";
  return {
    centres,mesh,
    dispose() {
      for (const image of pending) {
        image.onload = image.onerror = null;
        image.removeAttribute("src");
      }
      pending.clear();
      geometry.dispose();
      mesh.material.dispose();
      map.dispose();
      canvas.width = canvas.height = 0;
    },
  };
}
