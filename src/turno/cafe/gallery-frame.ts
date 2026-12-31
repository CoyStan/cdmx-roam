import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace, type Group,
} from "three";
import { env } from "../../core/env";
import { asset } from "../../core/asset";
import { mountedPrint, sweepKey } from "../barrido/print";

// Between the bread tray and Vera’s cupboard, to the left of the mug.
// The photograph is inset 17 mm into the mitred walnut moulding.
const height = .488, edge = .026;
function moulding(width: number) {
  const position: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const [inset, depth] of [[0,-.05],[0,.009],[.004,.017],[.016,.017],[.02,.011],[edge,0]]) {
    const base = position.length/3;
    for (let i = 0; i < 4; i++) {
      const x = (i === 0 || i === 3 ? -1 : 1)*(width/2-inset);
      const y = (i < 2 ? -1 : 1)*(height/2-inset);
      position.push(x,y,depth);
      uv.push(.5+x/width, .5+y/height);
      if (base) {
        const a = base+i, b = base+(i+1)%4;
        indices.push(a-4,b-4,b, a-4,b,a);
      }
    }
  }
  const start = position.length/3-4;
  indices.push(start,start+1,start+2, start,start+2,start+3);
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(position,3));
  mesh.setAttribute("uv", new Float32BufferAttribute(uv,2));
  mesh.setIndex(indices);
  return mesh;
}

function walnut(c: CanvasRenderingContext2D, width: number) {
  const bevel = ["#38180f","#ab6537","#93502a","#713618","#36160c","#d8a361","#431e12"];
  c.save();
  for (let i = 0; i < 4; i++) {
    const length = i%2 ? height : width;
    c.save();
    c.beginPath();
    c.moveTo(0,0); c.lineTo(length,0);
    c.lineTo(length-edge,edge); c.lineTo(edge,edge); c.closePath();
    c.clip();
    const finish = c.createLinearGradient(0,0,0,edge);
    for (let j = 0; j < bevel.length; j++) finish.addColorStop([0,.165,.27,.59,.72,.81,1][j],bevel[j]);
    c.fillStyle = finish;
    c.fillRect(0,0,length,edge);
    c.lineWidth = .00083;
    for (let j = 0; j < 9; j++) {
      const y = .004+.00164*j, d = Math.sin(j*7+i*12)*.005;
      c.strokeStyle = j%3 ? "#33180763" : "#ffbd7e61";
      c.beginPath();
      c.moveTo(0,y);
      c.bezierCurveTo(.26*length,y+d, .78*length,y-d, length,y+.001);
      c.stroke();
    }
    c.strokeStyle = "#261306";
    c.strokeRect(0,0,length,edge);
    c.beginPath(); c.moveTo(0,0); c.lineTo(edge,edge); c.stroke();
    c.restore();
    c.translate(length,0);
    c.rotate(Math.PI/2);
  }
  c.restore();
}

// Ink on the lower margin of the mat, never on the player’s exposure.
function dedication(c: CanvasRenderingContext2D, right: number, bottom: number) {
  c.save();
  c.translate(right-.115,bottom-.028);
  c.scale(.001,.001);
  c.lineWidth = 1.18;
  c.lineJoin = c.lineCap = "round";
  c.strokeStyle = "#563424";
  c.stroke(new Path2D(`
    M1 7 C10 -3 27 2 9 10 L5 11 M10 3 L4 18
    M21 9 C17 5 10 15 14 16 Q17 16 20 10 L18 16 Q21 16 25 9
    M24 9 L22 16 Q26 7 30 9 L30 11
    M38 9 C33 4 26 17 32 16 Q35 15 38 9 L36 15 Q37 18 44 12
    M52 4 Q55 -1 56 16 Q65 1 69 1
    M64 13 C72 11 71 5 66 10 C60 16 67 19 74 9
    M74 9 L72 16 Q78 6 80 9 L80 11
    M88 9 C84 4 75 17 82 16 Q86 14 88 9 L86 15 Q88 18 97 11
    M48 20 Q84 16 103 19`));
  c.restore();
}

function framed(image: HTMLImageElement, small: boolean) {
  const ratio = image.naturalWidth/image.naturalHeight;
  const width = Math.min(.846, Math.max(.36,.38*ratio+.112));
  const paper = document.createElement("canvas");
  paper.height = small ? 320 : 480;
  paper.width = Math.round(paper.height*width/height);
  const c = paper.getContext("2d", { alpha: false });
  if (!c) return;
  // Work in physical metres so the actual border and the painted rebate
  // agree for both landscape and portrait prints, even on the smaller atlas.
  c.scale(paper.width/width,paper.height/height);
  const mat = c.createLinearGradient(0,0,.046,height);
  mat.addColorStop(0,"#c5ae8d");
  mat.addColorStop(.14,"#f4e7cc");
  mat.addColorStop(1,"#ffefd3");
  c.fillStyle = mat;
  c.fillRect(0,0,width,height);
  const h = Math.min(.38,(width-.112)/ratio), w = h*ratio;
  const left = (width-w)/2, top = (height-h)/2-.01;
  c.fillStyle = "#fff9eb";
  c.fillRect(left-.002,top-.002,w+.004,h+.005);
  c.fillStyle = "#684e38";
  c.fillRect(left-.002,top-.002,w+.002,h+.002);
  c.imageSmoothingQuality = "high";
  c.drawImage(image,left,top,w,h);
  dedication(c,width-edge-.008,height-edge-.004);
  walnut(c,width);
  const map = new CanvasTexture(paper);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = small ? 2 : 4;
  const mesh = new Mesh(moulding(width),new MeshBasicMaterial({map}));
  mesh.name = "La de Siempre · Para Vera";
  mesh.position.set(.928,1.363,.16);
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      map.dispose();
      paper.width = paper.height = 0;
    },
  };
}

// One controller belongs to the shared storefront. No image, canvas, or
// storage reads while distant. The pending image doubles as the request id.
export function galleryFrame(root: Group, small: boolean) {
  let near = false, dead = false;
  let shown: ReturnType<typeof framed>, pending: HTMLImageElement | undefined;
  function cancel() {
    pending?.removeAttribute("src");
    pending = undefined;
  }
  function clear() {
    shown?.dispose();
    shown = undefined;
  }
  function replace() {
    cancel();
    const src = mountedPrint();
    if (!src) { clear(); return; }
    const image = pending = new Image();
    image.decoding = "async";
    image.src = asset(src);
    void image.decode().then(() => {
      if (pending !== image) return;
      const next = image.naturalHeight && image.naturalWidth ? framed(image,small) : undefined;
      clear();
      if (next) {
        shown = next;
        root.add(next.mesh);
      }
    }).catch(() => {
      if (pending === image) clear();
    }).finally(() => {
      if (pending === image) pending = undefined;
      image.removeAttribute("src");
    });
  }
  function changed(event: StorageEvent) {
    if (event.key === null || event.key === sweepKey) replace();
  }
  function leave() {
    near = false;
    window.removeEventListener("storage",changed);
    window.removeEventListener("cdmx-barrido",replace);
    cancel();
    clear();
  }
  return {
    update(distanceSq: number) {
      if (dead) return;
      if (!root.visible || distanceSq > 38**2) {
        if (near) leave();
        return;
      }
      if (!near && distanceSq < 29**2) {
        near = true;
        window.addEventListener("storage",changed);
        window.addEventListener("cdmx-barrido",replace);
        replace();
      }
      if (shown) shown.mesh.material.color.setScalar(1.07-.42*env.uNight.value);
    },
    dispose() {
      dead = true;
      if (near) leave();
    },
  };
}
