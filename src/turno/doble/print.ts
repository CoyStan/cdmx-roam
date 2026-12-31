import type { Lang } from "../../core/types";
import { download, thumbnail } from "../portfolio/journal";
import { doubleEdition } from "./edition";
import type { Exposure } from "./save";

export async function printAlbum(button:HTMLButtonElement,lang:Lang,meta:Exposure,photo:string|HTMLCanvasElement) {
  const es=lang==="es";
  button.disabled=true;
  (button.querySelector("span")??button).textContent=es?"Imprimiendo…":"Printing…";
  let copy:HTMLCanvasElement|undefined;
  try {
    let source:HTMLCanvasElement;
    if (typeof photo==="string") {
      const image=thumbnail(photo,"");
      await image.decode();
      if (!button.isConnected) return;
      if (image.naturalWidth<100 || image.naturalHeight<30 || image.naturalWidth>2400 || image.naturalHeight>720) throw Error();
      copy=document.createElement("canvas");
      copy.width=2400;copy.height=720;
      copy.getContext("2d",{alpha:false})!.drawImage(image,0,0,2400,720);
      source=copy;
    } else source=photo;
    const jpeg=doubleEdition(source,{...meta,lang},true);
    if (!jpeg.startsWith("data:image/jpeg;base64,")) throw Error();
    const link=download(jpeg,meta.second?"Doble-turno":"Dibujo-de-Tere",es?"Descargar desplegable":"Download foldout");
    link.className=button.className;
    link.dataset.monday="save";
    button.replaceWith(link);
    link.click();link.focus({preventScroll:true});
  } catch {
    button.disabled=false;
    (button.querySelector("span")??button).textContent=es?"Reintentar":"Retry";
  } finally {
    if (copy) copy.width=copy.height=0;
  }
}
