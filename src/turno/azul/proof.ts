import { asset } from "../../core/asset";
import type { Lang } from "../../core/types";
import { download } from "../portfolio/journal";
import { makeCardCanvas } from "./press-card";
import { cardFront, sheetArt } from "./proof-art";
import { booking, lastImage, type Way } from "./save";

// The album and the theatre always show the one exposed frame, even after
// a rehearsal with the other trick. Use Chelo's illustration when the camera
// could record the player's choice but couldn't keep a readable negative.
export function proofImage(front:boolean):string {
  const {eye,shot}=booking(), wink=eye==="wink";
  if (front) {
    const still=lastImage(shot);
    if (still) return still;
  }
  let canvas:HTMLCanvasElement|undefined;
  try {
    if (!front) canvas=makeCardCanvas(wink);
    else {
      canvas=document.createElement("canvas");
      canvas.width=1350; canvas.height=750;
      const c=canvas.getContext("2d",{alpha:false});
      if (!c) return "";
      cardFront(c,shot??"air","es",wink);
    }
    const jpeg=canvas.toDataURL("image/jpeg",.93);
    return jpeg.startsWith("data:image/jpeg;base64,") ? jpeg : "";
  } catch {
    // A browser that disables all 2D readback must still allow the scene
    // to progress through the translated dialogue and button labels.
    return "";
  } finally {
    if (canvas) canvas.width=canvas.height=0;
  }
}

async function sheet(lang:Lang,shot:Way,wink:boolean,still?:string) {
  const canvas=document.createElement("canvas");
  const image=new Image();
  let photo:HTMLImageElement|undefined, back:HTMLCanvasElement|undefined;
  try {
    if (still) {
      try {
        image.src=asset(still);
        await image.decode();
        const w=image.naturalWidth, h=image.naturalHeight;
        if (w>0 && h>0 && w<=960 && h<=960) photo=image;
      } catch { /* The cut-paper edition survives a damaged image. */ }
    }
    canvas.width=3000; canvas.height=2120;
    const c=canvas.getContext("2d",{alpha:false});
    if (!c) throw new Error("Photo sheet unavailable");
    back=makeCardCanvas(wink);
    sheetArt(c,lang,shot,wink,back,photo);
    back.width=back.height=0;
    // Re-encode just the printed sheet. No account details, source metadata
    // or device capture are added to the local file.
    const blob=await new Promise<Blob>((resolve,reject)=>{
      canvas.toBlob(value=>{
        if (value?.type==="image/jpeg" && value.size) resolve(value);
        else reject(new Error("Photo sheet encoding failed"));
      },"image/jpeg",.94);
    });
    canvas.width=canvas.height=0;
    return await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result));
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } finally {
    image.removeAttribute("src");
    canvas.width=canvas.height=0;
    if (back) back.width=back.height=0;
  }
}

// The pause menu disables the button while importing this module. Track
// active encodes independently so the same action also works from the HUD.
const printing=new WeakSet<HTMLButtonElement>();
export async function printCards(button:HTMLButtonElement,lang:Lang) {
  if (!button.isConnected || printing.has(button)) return;
  const {shot,eye}=booking();
  if (!shot) { button.disabled=false; return; }
  printing.add(button);
  button.disabled=true;
  const es=lang==="es",caption=button.querySelector("span")??button;
  caption.textContent=es?"Imprimiendo…":"Printing…";
  try {
    const jpeg=await sheet(lang,shot,eye==="wink",lastImage(shot));
    if (!button.isConnected) return;
    const link=download(jpeg,"Tarjetas-Santo-Domingo",es?"Descargar tarjetas":"Save cards");
    link.className=button.className;
    link.dataset.monday="save";
    button.replaceWith(link);
    link.click();
    link.focus({preventScroll:true});
  } catch {
    caption.textContent=es?"Reintentar":"Retry";
    button.disabled=false;
  } finally {
    printing.delete(button);
  }
}
