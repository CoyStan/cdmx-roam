import { asset } from "../../core/asset";
import type { Lang } from "../../core/types";
import { readBook, readPrint } from "../portfolio/book";
import { download } from "../portfolio/journal";
import { album } from "./postcard-layout";
import { familyImage, type PrintId, type Trip, visit, windowImage } from "./save";

async function expose(jpeg?:string) {
  if (!jpeg) return;
  const image=new Image();
  try {
    image.src=asset(jpeg);
    await image.decode();
    if (image.naturalWidth>0 && image.naturalHeight>0 && image.naturalWidth<=960 && image.naturalHeight<=960)
      return image;
  } catch { /* A damaged local negative leaves room for a paper print. */ }
  image.removeAttribute("src");
}

async function page(id:PrintId,lang:Lang,trip:Trip) {
  const canvas=document.createElement("canvas");
  // Keep the portrait and its pose paired even if another tab retakes it
  // during image decode. There is no live camera capture in this export.
  const portrait=await expose(familyImage(id,trip.pose));
  const window=await expose(windowImage(id));
  const other=window??await expose(readPrint(id,readBook()));
  try {
    canvas.width=2400; canvas.height=1800;
    const c=canvas.getContext("2d",{alpha:false});
    if (!c) throw new Error("Album canvas unavailable");
    album(c,id,lang,trip,portrait,other,!!window);
    const blob=await new Promise<Blob>((resolve,reject)=>{
      canvas.toBlob(b=>{
        if (b?.type==="image/jpeg" && b.size) resolve(b);
        else reject(new Error("Album encoding failed"));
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
    canvas.width=canvas.height=0;
    portrait?.removeAttribute("src");
    other?.removeAttribute("src");
  }
}

const printing=new WeakSet<HTMLButtonElement>();
export async function printVisit(button:HTMLButtonElement,lang:Lang,id:PrintId):Promise<void> {
  if (!button.isConnected || printing.has(button)) return;
  const trip=visit().trips[id];
  if (!trip?.pose || trip.gift===undefined) { button.disabled=false; return; }
  const caption=button.querySelector("span")??button;
  printing.add(button); button.disabled=true;
  caption.textContent=lang==="es"?"Imprimiendo…":"Printing…";
  try {
    const jpeg=await page(id,lang,trip);
    if (!button.isConnected) return;
    const link=download(jpeg,"La-Visita-"+id,lang==="es"?"Descargar recuerdo":"Save keepsake");
    link.className=button.className;
    link.dataset.monday="save";
    button.replaceWith(link);
    link.click();
    link.focus({preventScroll:true});
  } catch {
    button.disabled=false;
    caption.textContent=lang==="es"?"Reintentar":"Retry";
  } finally {
    printing.delete(button);
  }
}
