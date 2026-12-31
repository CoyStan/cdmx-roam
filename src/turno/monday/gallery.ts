import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { asset } from "../../core/asset";
import { env } from "../../core/env";
import type { Game } from "../../core/types";
import { CAT, Kit } from "../../world/furniture-models";
import { furnitureMaterial } from "../../world/furniture-material";
import { readPhoto } from "../save";
import { readBook, readPrint } from "../portfolio/book";
import { coverImage, prints, readResidency, type Wall } from "./save";
import { makeTileCanvas } from "./tile";

export const labels = {
  cover: "Inés", luz: "Luz", vera: "Vera", lola: "Lola", tere: "Tere", studio: "Foto Roma",
};
const captions = {
  cover: "I  /  COYOACÁN", luz: "II  /  CASA LAMM", vera: "III  /  ORIZABA",
  lola: "IV  /  REFORMA", tere: "V  /  BELLAS ARTES", studio: "VI  /  ROMA NORTE",
};
const width = 1280, height = 680;
const wood = 0xa15533, blue = 0x1b62db, brass = 0xe6b768;
const centre = { x:640, y:76, w:542, h:528 };
const places = [
  { x:190, y:54, w:260, h:255 }, { x:1090, y:54, w:252, h:248 },
  { x:186, y:368, w:256, h:250 }, { x:1091, y:358, w:266, h:260 },
];
type Spot = typeof centre;
type Picture = HTMLImageElement | HTMLCanvasElement;

// Work in the plane of the wall. Geometry only models the things that
// cast a visible silhouette over the prints. All photos share one texture.
function mount() {
  const kit = new Kit(), w = width/400, h = height/400;
  kit.box(0,0,-.024,w+.06,h+.06,.035,0x613225);
  for (const d of [-1,1]) {
    kit.box(d*(w+.025)/2,0,-.005,.037,h+.062,.053,wood)
      .box(0,d*(h+.025)/2,-.005,w,.037,.053,wood)
      .box(0,d*(h+.013)/2,.023,w+.012,.008,.006,0xf4a35a);
  }
  for (const p of [centre,...places]) {
    const x = (p.x-width/2)/400, y = (height/2-p.y)/400;
    const tint = p===centre?blue:0xffb344;
    const s = p===centre?1:.72;
    kit.box(x,y+.023*s,.034,.052*s,.16*s,.032*s,tint,CAT.TRIM,0,.153)
      .box(x-.017*s,y+.022*s,.051,.008*s,.148*s,.005*s,p===centre?0xa6e0ff:0xffefa1,0,0,.153)
      .pipe([[x-.033*s,y+.008,.04],[x+.033*s,y+.008,.04]],.013*s,.013*s,8,brass,CAT.METAL)
      .box(x,y,.058,.057*s,.009,.005,0x492619);
  }
  return new Mesh(kit.geometry(),furnitureMaterial());
}

export function createGallery(g:Game) {
  const root = new Group();
  root.name = "Orizaba · Mi primera pared";
  root.position.set(7.8,1.48,-4.055);
  const canvas = document.createElement("canvas");
  const scale = g.quality.mobile || g.quality.tier==="low" ? .75 : 1;
  canvas.width = width*scale; canvas.height = height*scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale,scale);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 2;
  const board = new Mesh(new PlaneGeometry(3.2,1.7),new MeshBasicMaterial({map,toneMapped:false}));
  const frame = mount();
  root.add(board,frame);
  const saved = readResidency(), book = readBook();
  const rolls = prints.map(id=>({ id, src:id==="cover" ? coverImage(saved.cover) : id==="luz" ? readPhoto() : readPrint(id,book) }))
    .filter(p=>p.id==="cover" || !!p.src);
  const images = new Map<Wall,Picture>();
  let current = rolls.find(r=>r.id===saved.wall)?.id ?? (saved.wall?"cover":undefined);
  let disposed = false;
  function fill(x:number,y:number,w:number,h:number,col:string) {
    c.fillStyle=col; c.fillRect(x,y,w,h);
  }
  function print(p:Spot,id:Wall | undefined,angle=0) {
    const large = p===centre;
    const {x,y,w,h}=p;
    c.save();
    c.translate(x,y); c.rotate(angle); c.translate(-w/2,0);
    if (!id) {
      c.strokeStyle = "#f1b967"; c.lineWidth=4; c.setLineDash([16,10]);
      c.strokeRect(0,0,w,h);
      c.setLineDash([]); c.lineWidth = 8;
      c.beginPath(); c.arc(w/2,h/2,52,0,Math.PI*2); c.stroke();
      c.beginPath(); c.moveTo(w/2-23,h/2); c.lineTo(w/2+23,h/2);
      c.moveTo(w/2,h/2-23); c.lineTo(w/2,h/2+23); c.stroke();
      c.restore(); return;
    }
    c.shadowColor="#130f14a0"; c.shadowOffsetY=8; c.shadowBlur=10;
    fill(0,0,w,h,"#fff6e4");
    c.shadowColor="transparent";
    const m = large?18:10, pw=w-2*m, ph=h-m-(large?56:34);
    const item=images.get(id);
    fill(m,m,pw,ph,"#232739");
    if (item) {
      const k=Math.min(pw/item.width,ph/item.height), iw=item.width*k, ih=item.height*k;
      c.drawImage(item,(w-iw)/2,m+(ph-ih)/2,iw,ih);
    } else {
      c.textAlign="center";
      c.fillStyle="#ffdb80"; c.font="italic 700 "+(large?54:31)+"px Turno,sans-serif";
      c.fillText(labels[id],w/2,h/2,w-2*m);
    }
    c.textAlign="left"; c.fillStyle="#1b1e34";
    c.font="bold "+(large?24:15)+"px monospace";
    c.fillText(captions[id],m,h-(large?19:10),w-2*m-45);
    // The same little blue signature mark is stamped on the exhibition.
    c.fillStyle="#1e589a"; c.beginPath(); c.arc(w-m-15,h-(large?27:16),large?13:8,0,Math.PI*2); c.fill();
    c.restore();
  }
  function paint() {
    if (disposed) return;
    const wash=c.createLinearGradient(0,height,width,0);
    wash.addColorStop(0,"#234960"); wash.addColorStop(1,"#0c3447");
    c.fillStyle=wash; c.fillRect(0,0,width,height);
    for (let y=13;y<height;y+=16) for (let x=12;x<width;x+=16) {
      fill(x,y,3,3,"#07233899"); fill(x,y+3,3,1,"#accbd345");
    }
    for (const p of places) {
      const x=p.x<600 ? 10:942;
      fill(x,p.y-3,328,6,"#c0864e"); fill(x,p.y-3,328,2,"#ffe2a9");
    }
    fill(335,72,610,8,"#b87d4c"); fill(335,73,610,2,"#fddab2");
    print(centre,current);
    const others=rolls.filter(r=>r.id!==current);
    for (let j=0; j<4; j++) {
      const entry=others[j];
      if (entry) print(places[j],entry.id,[-.032,.057,.036,-.041][j]);
    }
    c.textAlign="center"; c.fillStyle="#ffca68"; c.font="italic 700 31px Turno,sans-serif";
    c.fillText("FOTO  ROMA    •    ORIZABA",640,651,530);
    map.needsUpdate=true;
  }
  paint();
  async function decode({id,src}:typeof rolls[number]) {
    if (src) {
      const image=new Image();
      image.src=asset(src);
      try { await image.decode(); if (image.naturalWidth && !disposed) images.set(id,image); }
      catch { /* A missing negative leaves its named proof in place. */ }
    }
    if (id==="cover" && !images.has(id) && !disposed) {
      const art=await makeTileCanvas(saved.cover??1);
      if (!disposed) images.set(id,art);
    }
  }
  // Decode only on entering the apartment. One upload when the roll is
  // ready, with no late GPU allocation if the player already went out.
  void Promise.allSettled(rolls.map(decode)).then(paint);
  return {
    root,rolls,initial:current,
    preview(id?:Wall) { if (current!==id) { current=id; paint(); } },
    update(dip:number) {
      const light=1-env.uNight.value*.31-dip*.14;
      board.material.color.setRGB(light,light*.97,light*.91);
    },
    dispose() {
      disposed=true; root.removeFromParent();
      board.geometry.dispose(); board.material.dispose(); map.dispose();
      frame.geometry.dispose(); frame.material.dispose();
      images.clear(); canvas.width=canvas.height=0;
    },
  };
}
