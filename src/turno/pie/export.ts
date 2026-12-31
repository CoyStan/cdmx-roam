import type { Lang } from "../../core/types";
import { download } from "../portfolio/journal";
import { composeIssue } from "./edition";
import { credit, dancePhoto } from "./save";

export async function exportIssue(button:HTMLButtonElement,lang:Lang) {
  const proof=credit();
  const es=lang==="es";
  button.disabled=true;
  const label=button.querySelector("span")??button;
  label.textContent=es?"Imprimiendo…":"Printing…";
  let canvas:HTMLCanvasElement|undefined;
  try {
    if (!proof) throw Error("No signed proof");
    canvas=await composeIssue({...proof,image:dancePhoto()},lang);
    if (!button.isConnected) return;
    const jpeg=canvas.toDataURL("image/jpeg",.93);
    if (!jpeg.startsWith("data:image/jpeg;base64,")) throw Error("Could not encode");
    const link=download(jpeg,"Banqueta-13",es?"Descargar revista":"Download issue");
    link.className=button.className;
    link.dataset.monday="save";
    button.replaceWith(link);
    link.click(); link.focus({preventScroll:true});
  } catch {
    button.disabled=false; label.textContent=es?"Reintentar":"Retry";
  } finally { if (canvas) canvas.width=canvas.height=0; }
}
