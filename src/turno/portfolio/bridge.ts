import type { Mesh } from "three";
import type { Navigator } from "../../core/navigation";
import type { Game } from "../../core/types";
import type { Fleet } from "../../drive/fleet";
import { el } from "../../ui/dom";
import { sheet } from "../../ui/panels";
import { prefs, type Actions } from "../../ui/state";
import { readShift } from "../save";
import { albumReady } from "../../v2/missions/album";
import { readWallet } from "./wallet";
import { studioDoor } from "./door";
import { streetDoor } from "./street-door";
import { CAFE_APPROACH, cafeFronts } from "../cafe/site";
import { createInvitation } from "../aguas/lure";
import { createBoxOffice } from "../cine/box-office";
import { isRibbon, type Leg } from "../mono/save";
import { createRibbonStreet } from "../mono/street";
import type { createAssignments } from "./assignments";

export interface PortfolioHost {
  actions: Actions;
  busy(): boolean;
  onShift(): boolean;
  clear(): void;
  cancelGlide(): void;
  completed(): ReadonlySet<string>;
  notify(text: string): void;
  prepareProp?(mesh: Mesh): void;
  fleet?: Fleet;
}

type Controller = ReturnType<typeof createAssignments>;
export type Entry = "door" | "fair" | "nico" | "cine" | "cafe" | "barrido" | "sunday" | Leg;

/** The four photo jobs have no geometry, inputs or image decodes on the
 * first ride. Keep the player's familiar Pause sheet and focus trap. */
export function installPortfolio(g: Game, nav: Navigator, host: PortfolioHost) {
  const a = host.actions;
  const root = document.querySelector<HTMLElement>("#ui")!;
  const pause = root.querySelector<HTMLElement>(".panel.pause")!;
  const resume = pause.querySelector<HTMLElement>(".menu .first")!;
  let controller: Controller | undefined, disposed = false, loading = false;
  const active = () => !!controller?.active();
  // Polling a Web Storage key for each traffic render stalls mobile frames.
  let owned = readWallet().owned;
  const refresh = () => { owned = readWallet().owned; };
  const storage = (e: StorageEvent) => { if (!e.key || e.key.endsWith("-jade")) refresh(); };
  window.addEventListener("storage",storage);
  g.personalMoto = () => owned && !host.onShift() && !controller?.riding();
  const panel = sheet("portfolio", a, root, ["Encargos de Foto Roma", "Foto Roma assignments"], show);
  let entry: Entry | undefined;
  function open(source?: Entry) {
    if (disposed || prefs.modal === "portfolio" || g.mode === "title" || g.photo) return;
    // Returning players may have five postcards and no delivery receipt.
    if (!active() && (source === "nico" ? !albumReady(host.completed()) :
        source && isRibbon(source) ? !ribbon.offered(source) :
        source==="cafe" ? !host.completed().has("roma") : !readShift().runs)) return;
    if (!active() && host.busy()) return;
    entry=active()?undefined:source;
    fair.dismiss();
    ribbon.dismiss();
    a.open("portfolio");
  }
  const door=studioDoor(g,root,()=>active()||host.busy(),()=>open("door"));
  const fair=createInvitation(g,root,()=>loading||active()||host.busy(),()=>open("fair"),host.prepareProp);
  const cinema=createBoxOffice(g,root,()=>loading||active()||host.busy(),()=>open("cine"));
  const ribbon=createRibbonStreet(g,root,()=>loading||active()||host.busy(),open,host.prepareProp);
  const cafe=streetDoor(g,root,"cafe",()=>{
    const {x,z}=g.focus;
    return cafeFronts.has(g) && (x-CAFE_APPROACH.x)**2+(z-CAFE_APPROACH.z)**2<5.15**2 &&
      !loading && !active() && !host.busy() && host.completed().has("roma") &&
      g.collider.sweep(x,z,CAFE_APPROACH.x,CAFE_APPROACH.z,g.focus.y+1)===1;
  },()=>g.lang==="es"?"Café de Vera":"Vera’s café",()=>open("cafe"));
  // Only the stall created by the rescued crate advertises the reading.
  // No ledger reads while crossing the rest of the city.
  const sunday=streetDoor(g,root,"sunday",()=>{
    const spot=g.sundayHost;
    if (!spot || loading || active() || host.busy()) return false;
    const {x,z,y}=g.focus;
    return (x-spot.x)**2+(z-spot.z)**2<4.6**2 && Math.abs(y-.15)<1 &&
      g.collider.sweep(x,z,spot.x,spot.z,y+1)===1;
  },()=>g.lang==="es"?"Lectura de Memo":"Memo’s reading",()=>open("sunday"));
  let streetWait=0;
  const back = el("item pf-return", "button");
  back.type = "button";
  back.onclick = () => { if (prefs.modal === "pause") open(active()?undefined:"nico"); };
  back.hidden = true;
  function label() {
    if (disposed || back.hidden) return;
    const en = g.lang === "en";
    const title=controller?.title();
    const caption=back.dataset.album==="true" ? en ? "Nico · Double shift" : "Nico · Doble turno" :
      en ? "Assignment options" : "Opciones del encargo";
    back.textContent=title ?? caption;
    back.setAttribute("aria-label",title ? title+" · "+caption : caption);
  }
  // Changing language in Pause must leave focus on the selected language.
  g.on("lang", label);
  a.panel("pause", visible => {
    const busy = visible && active();
    pause.classList.toggle("pf-busy", busy);
    back.hidden = !busy && !(visible && albumReady(host.completed()) && !host.busy());
    if (!back.hidden) {
      back.dataset.album = String(!busy);
      label();
      resume.after(back);
    }
  });
  a.panel("portfolio", visible => {
    if (visible) return;
    entry=undefined;
    controller?.closeBook();
    panel.replaceChildren();
  });
  function show() {
    if (controller) { controller.showBook(entry); return; }
    const close = el("item first","button",g.lang === "en" ? "Close" : "Cerrar");
    close.onclick = () => { if (prefs.modal === "portfolio") a.open("portfolio"); };
    const status = el("pf-load","p", g.lang === "en" ? "Opening Foto Roma…" : "Abriendo Foto Roma…");
    status.setAttribute("role","status");
    panel.replaceChildren(status, close);
    if (loading) return;
    loading = true;
    import("./assignments").then(module => {
      if (disposed) return;
      controller = module.createAssignments(g, nav, host, panel, open, refresh);
      if (prefs.modal === "portfolio") {
        controller.showBook(entry);
        panel.querySelector<HTMLElement>(".first")?.focus({preventScroll:true});
      }
    }).catch(() => {
      const target = panel.querySelector(".pf-load");
      if (target) target.textContent = g.lang === "en" ?
        "Foto Roma couldn’t load. Close and try again." : "No se pudo abrir Foto Roma. Cierra y vuelve a intentar.";
    }).finally(() => { loading = false; });
  }
  return {
    active, open,
    camera: () => !!controller?.framing(),
    key: (e: KeyboardEvent) => controller?.key(e),
    release: () => controller?.release(),
    update(dt: number) {
      fair.update(dt);controller?.update(dt);door.update(dt);cinema.update(dt);
      ribbon.update(dt);
      if ((streetWait-=dt)<=0) {streetWait=.12;cafe.update();sunday.update();}
    },
    afterRender: () => controller?.afterRender(),
    dispose() {
      disposed = true;
      door.dispose();
      fair.dispose();
      cinema.dispose();
      ribbon.dispose();
      cafe.dispose();
      sunday.dispose();
      window.removeEventListener("storage",storage);
      g.personalMoto = undefined;
      controller?.dispose();
      panel.replaceChildren();
      back.remove();
    },
  };
}
