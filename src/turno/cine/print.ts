import { download } from "../portfolio/journal";
import { programme, type Bill } from "./bill";

export function printProgramme(button:HTMLButtonElement,bill:Bill) {
  let canvas:HTMLCanvasElement|undefined;
  try {
    canvas=programme(bill);
    const data=canvas.toDataURL("image/jpeg",.94);
    if (!data.startsWith("data:image/jpeg;base64,")) throw Error("No print");
    const link=download(data,"Dos-con-uno",bill.lang==="es"?"Descargar programa":"Download programme");
    link.className=button.className;
    link.dataset.monday="save";
    button.replaceWith(link);
    link.click();
    link.focus({preventScroll:true});
  } catch {
    (button.querySelector("span")??button).textContent=bill.lang==="es"?"Reintentar":"Retry";
    button.disabled=false;
  } finally {
    if (canvas) canvas.width=canvas.height=0;
  }
}
