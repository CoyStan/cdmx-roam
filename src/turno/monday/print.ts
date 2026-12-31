import type { Lang } from "../../core/types";
import { download } from "../portfolio/journal";
import { coverImage, readResidency } from "./save";

/** A player-initiated export. Keep a link for browsers that block the
 * automatic download after the asynchronous, local image encoding. */
export async function printCatalog(button: HTMLButtonElement,lang: Lang) {
  const design=readResidency().cover;
  if (design===undefined || button.disabled) return;
  button.disabled=true;
  const es=lang==="es", caption=button.querySelector("span")??button;
  caption.textContent=es?"Imprimiendo…":"Printing…";
  try {
    const {catalogEdition}=await import("./edition");
    if (!button.isConnected) return;
    const jpeg=await catalogEdition(lang,design,coverImage(design));
    if (!button.isConnected) return;
    const link=download(jpeg,"Coyoacan-0"+(design+1),es?"Descargar portada":"Save cover");
    link.className=button.className;
    link.dataset.monday="save";
    button.replaceWith(link);
    link.click();
    link.focus({preventScroll:true});
  } catch {
    caption.textContent=es?"Reintentar":"Retry";
    button.disabled=false;
  }
}
