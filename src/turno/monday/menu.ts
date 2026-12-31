import type { Game } from "../../core/types";
import type { Navigator } from "../../core/navigation";
import { el, ICON } from "../../ui/dom";
import { prefs } from "../../ui/state";
import type { PortfolioHost } from "../portfolio/bridge";
import { readBook } from "../portfolio/book";
import { button, thumbnail } from "../portfolio/journal";
import { line } from "../portfolio/copy";
import { coverImage, nextAct, readResidency, replied, temporaryResidency } from "./save";
import { blueGoal, blueNames, invitation, sites, type Visit } from "../azul/info";
import { blueActs, blueTemporary, booking, isBlue, lastImage, nextBlue } from "../azul/save";
import { familyGoal, familyNames, familySite, hello } from "../visita/info";
import { familyActs, familyImage, finishAvailable, isFamily, nextFamily, visit, visitTemporary } from "../visita/save";
import { finishImage, sent } from "../meta/save";
import { pieGoal, pieNames, pieNote, pieSite } from "../pie/info";
import { canPlay, credit, dancePhoto, isPie, nextPie, pieActs, pieTemporary, published } from "../pie/save";
import { aguasGoal, aguasLetter, aguasNames, aguasSite } from "../aguas/info";
import { available as memoOpen, comic, isAguas, nextAguas, savedCrate, suspended } from "../aguas/save";
import type { createMonday } from "./chapter";
import { printCatalog } from "./print";
import { albumReady } from "../../v2/missions/album";
import { doubleName } from "../doble/info";
import { drawAlbum } from "../doble/menu";
import { cineName } from "../cine/info";
import { drawTicket } from "../cine/menu";
import { isRibbon, knot, nextLeg, type Leg } from "../mono/save";
import { ribbonNames, dispatchSlip } from "../mono/menu";
import { cafeNote } from "../cafe/menu";
import "./menu.css";

export const names = {
  cafe:line("La de Siempre","La de Siempre"),
  ...ribbonNames,
  cine:cineName,
  doble:doubleName,
  ...aguasNames,
  ...pieNames,
  ...familyNames,
  ...blueNames,
  table: line("La firma","The signature"),
  show: line("Échame la mano","Give me a hand"),
  keys: line("Arriba de Foto Roma","Above Foto Roma"),
  home: line("Mi cuarto","My room"),
};
const briefing = {
  table: line("Inés vio tu foto en la vitrina. Te encargó la portada de su catálogo.",
    "Inés saw your window display. She wants you to shoot her catalog cover."),
  show: line("Hoy pongo mi primera muestra en Coyoacán. ¿Me ayudas a tender las fotos?",
    "My first show opens in Coyoacán today. Help me hang the prints?"),
  keys: line("¿Haces las portadas de los próximos cuatro lunes? El cuarto de arriba va incluido. Luz tiene la llave.",
    "Can you shoot the next four Monday covers? The room upstairs comes with the job. Luz has your key."),
  home: line("Arriba del local, donde se ven las pinzas azules. Cambia tus fotos y asómate a la azotea.",
    "Above the shop, by the blue clothespins. Hang a print and step out onto the terrace."),
};
const sender = { table:"Luz Tapia", show:"Inés", keys:"Foto Roma", home:"Foto Roma",
  parcel:"Mamá",press:"Mamá",last:"Chelo",theatre:"Beba" };
const mondayActs: Visit[] = ["table","show","keys","home"];

/** Neither the table nor the roof interior needs to ship with the first
 * chapter. The opening book, including its fallback, stays interactive if
 * the later chunk is unavailable on a patchy connection. */
export function createMondayMenu(g: Game, nav: Navigator, host: PortfolioHost, panel: HTMLElement,
  open: () => void, back: () => void, photographTere:()=>void) {
  let run: ReturnType<typeof createMonday> | undefined;
  let pending = 0, disposed = false, visible = false;
  const close = () => { if (prefs.modal === "portfolio") host.actions.open("portfolio"); };
  function end() {
    run?.dispose(); run = undefined;
  }
  function atCurb(act: Visit) {
    return act==="sunday" ? memoOpen(act) : isRibbon(act) && act===nextLeg() &&
      !!g.mountTaxi && !!readBook().pages.lola && !knot();
  }
  async function start(act: Visit, jump: boolean, fromStreet=false) {
    if (!visible || run) return;
    if (isRibbon(act) && act!==nextLeg()) return draw(nextLeg());
    if (act==="cafe" ? !host.completed().has("roma") : isRibbon(act) ? !readBook().pages.lola || !g.mountTaxi :
        act==="cine" ? !visit().trips.tere.pose : act==="doble" ? !albumReady(host.completed()) :
        isAguas(act) ? !memoOpen(act) : !readBook().pages.studio) return;
    if (mondayActs.includes(act) && mondayActs.indexOf(act)>mondayActs.indexOf(nextAct(readResidency()))) return;
    if (isBlue(act) && (!replied() || blueActs.indexOf(act)>blueActs.indexOf(nextBlue()))) return;
    if (act==="finish" && !finishAvailable(host.completed())) return;
    if (isPie(act) && !canPlay(act)) return;
    if (isFamily(act) && act!=="finish" && (!booking().reserved || familyActs.indexOf(act)>familyActs.indexOf(nextFamily()))) return;
    let stamp = ++pending;
    const indicator = panel.querySelector<HTMLElement>(".mo-progress")!;
    indicator.textContent = g.lang === "es" ? "Preparando…" : "Getting ready…";
    try {
      const { createMonday } = await import("./chapter");
      if (!visible || disposed || stamp !== pending || prefs.modal !== "portfolio") return;
      if (fromStreet && !atCurb(act)) return close();
      close();
      stamp = pending; // Closing the sheet invalidates outstanding imports.
      run = createMonday(g,nav,host,open,end,photographTere);
      run.begin(act,jump);
    } catch (error) {
      if (stamp !== pending || disposed) return;
      const text = g.lang === "es" ? "No se pudo abrir. Intenta de nuevo." : "Couldn’t open. Please retry.";
      if (visible) indicator.textContent = text; else { end(); host.notify(text); }
      if (import.meta.env.DEV) console.error(error);
    }
  }
  function draw(request?: Visit) {
    visible = true;
    ++pending;
    const r = readResidency(), b = booking(), v=visit();
    const selected = run?.stage() ?? request ?? nextAct(r);
    if (selected==="cafe") {
      cafeNote(panel,g.lang,close,jump=>void start("cafe",jump),run && {
        jump:run.travelling()?()=>{close();run?.jump();}:undefined,leave:()=>{close();end();},
      });
      return;
    }
    if (isRibbon(selected)) {
      dispatchSlip(panel,g.lang,selected,close,jump=>void start(selected,jump),run && {
        jump:run.travelling()?()=>{close();run?.jump();}:undefined,
        skip:run.skipRide()?()=>{close();run?.skipRide()?.();}:undefined,
        leave:()=>{close();end();},
      });
      return;
    }
    if (selected==="cine") {
      drawTicket(panel,g.lang,close,jump=>void start("cine",jump),run && {
        jump:run.travelling()?()=>{close();run?.jump();}:undefined,leave:()=>{close();end();},
      });
      return;
    }
    if (selected==="doble") {
      drawAlbum(panel,g.lang,close,jump=>void start("doble",jump),run && {
        jump:run.travelling()?()=>{close();run?.jump();}:undefined,leave:()=>{close();end();},
      });
      return;
    }
    const blue = isBlue(selected), family=isFamily(selected), pie=isPie(selected);
    const guest = run?.guest() ?? v.current ?? readBook().lead ?? "vera";
    const storm=isAguas(selected);
    const next = storm ? nextAguas() : pie ? nextPie() : family ? nextFamily(v) : blue ? nextBlue(b) : nextAct(r);
    const acts:Visit[] = storm ? ["books","sunday"] : pie ? [...pieActs] : family ? finishAvailable(host.completed(),v) ? [...familyActs,"finish"] : familyActs :
      blue ? blueActs : mondayActs, at = acts.indexOf(selected);
    const {lang} = g;
    const text = (es:string,en:string) => lang === "es" ? es : en;
    const x = button("fr-close","×", close);
    x.setAttribute("aria-label",text("Cerrar","Close"));
    const name = storm ? text("Libros de Memo","Memo’s books") : pie ? text("Pie de foto","Byline") : family ? text("La visita","Mom’s visit") :
      blue ? text("La cámara azul","Blue camera") : text("Lunes","Monday");
    const mast = el("fr-mast","header",el("fr-brand","strong","FOTO ROMA"),
      el("fr-wallet","span",name+"   /   0"+(at+1)),x);
    const chapters = el("mo-tabs","nav");
    const print = storm ? undefined : pie ? selected==="market" ? undefined : dancePhoto() ?? "ui/turno-domingo.webp" :
      selected==="finish" ? finishImage() ?? familyImage(guest) :
      family ? familyImage(guest) : blue ? lastImage(b.shot) : coverImage(r.cover);
    const tab = (a: Visit, i: number) => {
      const label = el("","span",names[a][lang]);
      const b = button("mo-tab","",() => draw(a));
      b.dataset.part = a;
      b.setAttribute("aria-current",String(selected === a));
      b.disabled = !!run || a!=="finish" && i > acts.indexOf(next);
      b.append(el("","b","0"+(i+1)),label);
      if (i < acts.indexOf(next) || a==="books" && savedCrate() || a==="sunday" && comic() ||
          a === "home" && replied() || a === "theatre" && finished ||
          a==="fridge" && v.count===3 || a==="finish" && sent() || a==="window" && published()) b.append(el("","i","✓"));
      return b;
    };
    const finished = b.reserved;
    acts.forEach((a,i)=>chapters.append(tab(a,i)));
    const words = selected === "table" ? text("¿A dónde te la mando?","Where do I send it?") :
      selected==="parcel" ? text("Informes con mi mamá","Ask my mom") :
      selected==="home" && r.wall && !replied() ? text("Un mensaje para mamá","A message for Mom") : names[selected][lang];
    const site = storm ? aguasSite(selected) : pie ? pieSite[selected] : family ? familySite(selected,guest) : blue ? sites[selected] : undefined;
    const details = el("fr-details","article",
      el("fr-kicker","p",site ? site.sub+"   /   "+site[lang] :
        selected === "show" ? "Coyoacán   /   Jardín Centenario" : "Roma Norte   /   Orizaba"),
      el("","h2",words));
    if (selected === "table") details.append(el("fr-note","p",el("","b",text("Mamá","Mom")),el("","span",
      text("Encontré tu camarita azul en el cajón. ¿A dónde te la mando?",
        "Found your little blue camera in the drawer. Where do I send it?"))));
    const letter = storm ? aguasLetter(selected) : pie ? pieNote[selected] : family ? hello(selected,guest,v) :
      blue ? invitation(selected,b) : briefing[selected];
    const who = storm ? "Memo" : pie ? selected==="market"?"Chelo":selected==="baile"?text("Mamá","Mom"):selected==="issue"?"Inés":"Luz Tapia" :
      selected==="finish" ? "Luz Tapia" : selected==="last" && b.shot ? "Foto Roma" :
      family || selected==="press" || selected==="parcel" ? text("Mamá","Mom") : sender[selected];
    details.append(el("fr-note","p",el("","b",who),el("","span",letter[lang])));
    const options = el("fr-commands","div");
    function action(key: string, label: string, go:()=>void, style = "fr-plain") {
      const b = button(style,label,go);
      b.dataset.monday = key; options.append(b);
    }
    if (run) {
      action("close",text("Continuar","Resume"),close,"fr-primary first");
      if (run.travelling()) action("jump",text("Ir al lugar","Go to location"),()=>{close();run?.jump()});
      if (run.skipRide()) action("skip",text("Saltar el trayecto","Skip the drive"),()=>{close();run?.skipRide()?.()});
      action("leave",text("Volver al paseo libre","Return to free roam"),()=>{close();end()},"fr-leave");
    } else {
      const task = storm ? aguasGoal[selected][lang] :
        pie ? selected==="window" && published()?text("Volver al puesto","Visit the stand"):pieGoal[selected][lang] :
        family ? familyGoal[selected][lang] :
        blue ? selected==="last" && b.shot ? text("Ver la copia","See the print") : blueGoal[selected][lang] :
        selected === "show" ? text("Ir con Inés","Meet Inés") :
        selected === "home" ? text("Subir a mi cuarto","Go to my room") :
        selected === "keys" ? text("Ir por la llave","Get the key") : text("Ir al estudio","Go to the studio");
      action("jump",task,()=>start(selected,true),"fr-primary first");
      action("gps",text("Seguir el GPS","Follow GPS"),()=>start(selected,false));
      if (pie && credit()) {
        const save=button("fr-plain",text("Guardar revista","Save issue"),async()=>{
          save.disabled=true;
          try {
            const { exportIssue } = await import("../pie/export");
            if (save.isConnected) await exportIssue(save,lang);
          } catch { save.disabled=false; save.textContent=text("Reintentar","Retry"); }
        });
        save.dataset.monday="issue"; options.append(save);
      } else if (blue && b.sent) {
        const save=button("fr-plain",text("Imprimir mis tarjetas","Print my cards"),async()=>{
          save.disabled=true;
          try {
            const { printCards } = await import("../azul/proof");
            if (save.isConnected) await printCards(save,lang);
          } catch { save.disabled=false; save.textContent=text("Reintentar","Retry"); }
        });
        save.dataset.monday="cards"; options.append(save);
      } else if (!blue && !family && !pie && !storm && r.cover!==undefined) {
        const b=button("fr-plain",text("Imprimir portada","Print cover"),()=>{void printCatalog(b,lang);});
        b.dataset.monday="print"; options.append(b);
      }
      action("back",text("Mi portafolio","My portfolio"),()=>{hidden();back()});
    }
    const status = el("mo-progress","small",temporaryResidency() || blue && blueTemporary() || family && visitTemporary() ||
      pie && pieTemporary() || storm && suspended() ?
      text("Sin espacio. Tu progreso se guarda en esta sesión.","Storage unavailable. Progress is saved for this session.") : "");
    status.setAttribute("role","status");
    const side = el("mo-index","div");
    if (print) side.append(thumbnail(print,pie ? text("Foro Lindbergh · Parque México","Foro Lindbergh · Parque México") :
      selected==="finish" ? names.finish[lang] :
      family ? names.family[lang] : blue ? names.last[lang] : text("Portada para Inés","Inés’s cover")));
    else {
      const camera = el("mo-blue","div");
      camera.innerHTML = ICON.camera;
      side.append(camera);
    }
    side.append(chapters);
    details.append(options,status);
    panel.replaceChildren(mast,el("fr-spread mo-list","div",side,details));
    panel.scrollTop = 0;
    panel.querySelector<HTMLElement>(request ? '[aria-current="true"]' : ".first")?.focus({preventScroll:true});
  }
  function hidden() { visible = false; ++pending; }
  g.on("teleport", place => run?.arrived(place));
  return {
    draw,hidden,
    // The player has already walked up and accepted. Don't ask them to
    // travel to this same corner or open a receipt to get there.
    curb(act:Leg|"sunday") {
      if (run || disposed || !atCurb(act)) return close();
      visible=true;
      const status=el("mo-progress","p");
      status.setAttribute("role","status");
      const cancel=button("fr-plain first",g.lang==="es"?"Cancelar":"Cancel",close);
      panel.replaceChildren(status,cancel);
      void start(act,true,true);
    },
    toVera() {
      draw("cafe");
      void start("cafe",true);
    },
    bookFair() {
      if (run || !memoOpen("books")) { back(); return; }
      draw("books");
      void start("books",true);
    },
    upstairs() {
      if (run || g.mode!=="walk" || !readResidency().key) return;
      draw("home");
      void start("home",true);
    },
    active: () => !!run,
    run: () => run,
    dispose() { disposed = true; hidden(); end(); },
  };
}
