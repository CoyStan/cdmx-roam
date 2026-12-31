import { asset } from "../../core/asset";
import type { Game } from "../../core/types";
import { el, ICON } from "../../ui/dom";
import { photoIsTemporary, readPhoto } from "../save";
import { available, bonus, changedSinceSitting, fee, nextJob, prints, readBook, readPrint, sequence, temporary, type PrintId } from "./book";
import { balance, buy, price, readWallet, ridePay, walletTemporary, type RideId } from "./wallet";
import { dedications, errands, keys } from "./deliveries";
import { signedPrint, signForLuz, signatureTemporary, type Signature } from "./signature";
import { commission, invitation, jobs, mom, monday, title, type JobId, type Pick } from "./copy";
import { placecard } from "./placecards";
import { nextStory } from "./next";
import { finishAvailable, visit } from "../visita/save";
import { available as memoOpen, comic, savedCrate } from "../aguas/save";
import { readResidency } from "../monday/save";
import { knot, knotFee, nextLeg } from "../mono/save";
import "./journal.css";
import "./signature.css";

export const button = (cls: string, text: string, run: () => void) => {
  const node = el(cls, "button", text);
  node.type = "button";
  // The HUD activates on pointerup to support a second finger while riding.
  // A mobile browser can send its compatibility click to the *next* button
  // in the same position when a shot advances. Never submit that next card.
  let pressed = false;
  node.onpointerdown = () => { pressed = true; };
  node.onpointercancel = () => { pressed = false; };
  node.onclick = event => {
    if (event.detail && !pressed) return;
    pressed = false;
    if (node.disabled || !node.isConnected || node.closest("[hidden]")) return;
    if (event.detail) node.blur();
    run();
  };
  return node;
};
const graphic = (svg: string) => {
  const mark = el("","i");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = svg;
  return mark;
};
export const thumbnail = (jpeg: string, alt: string) => {
  const image = el("", "img");
  image.alt = alt; image.decoding = "async";
  image.onerror = () => { image.hidden = true; };
  image.src = asset(jpeg);
  return image;
};
export function download(jpeg: string, name: string, text: string) {
  const link = el("fr-save", "a", text);
  link.href = asset(jpeg); link.download = "Foto-Roma-" + name + ".jpg";
  return link;
}
const number = (id: JobId) => "0" + (sequence.indexOf(id)+1);

// Each invitation has the mark of something the player can handle there.
// Keep one ink pass and simple open shapes, like the studio's rubber stamps.
const stamp = (body:string) => '<svg viewBox="0 0 28 28">'+body+'</svg>';
const imprint = {
  cine: stamp('<circle cx="12" cy="13" r="10"/><path d="M12 23h10q3 0 3-3M12 7v2m0 8v2m-6-6h2m8 0h2" stroke-width="3.6"/>'),
  pie: stamp('<path d="M6 5h19v17q0 2-2 2H5q-3 0-3-3V10h4m0 0v11m4-12h11m-5 5h5m-5 5h5"/><path fill="currentColor" stroke="none" d="M9 13h5v7H9z"/>'),
  visita: stamp('<rect x="2" y="8" width="24" height="15" rx="3"/><path d="M10 8V5q0-2 2-2h4q2 0 2 2v3M7 8v15m14-15v15M7 24v1m14-1v1"/><path d="m10 15 6-2 1 3-6 2z"/>'),
  finish: stamp('<path d="M4 25V4q5-3 10 0t10 0v12q-5 3-10 0T4 16"/><path fill="currentColor" stroke="none" d="M5 4h6v5H5zm5 5 7 2v6l-7-2zm7-4h6v6h-6z"/>'),
  azul: stamp('<path d="M3 23V9h5l2-4h8l2 4h5v14zM5 13h2"/><circle cx="15" cy="16" r="5"/><path d="M14 15q0-1 2-1"/>'),
  home: stamp('<path d="m3 13 11-10 11 10M6 11v13h16V11M11 24v-9h6v9M20 7V4"/>'),
};

type Action = "near" | "route" | "close" | "leave" | "ride" | "summon" | "guide" | "monday" | "azul" | "visita" | "finish" | "upstairs" | "pie" | "aguas" | "cine" | "mono" | "cafe";
export function createJournal(g: Game, panel: HTMLElement,
  current: () => { id: JobId; framing: boolean; ride?: RideId; guided?: boolean; delivered?: boolean } | undefined,
  act: (action: Action, id: JobId) => void, changed: () => void, completed:()=>ReadonlySet<string>) {
  let ticket = 0;
  function draw(request?: JobId,atDoor=false) {
    const book = readBook(), work = current(), next = nextJob(book);
    const id = work?.id ?? request ?? book.active ?? next ?? "studio";
    const page = book.pages[id], job = jobs[id], lang = g.lang, en = lang === "en";
    const cue = page && id==="studio" && !work ? nextStory(lang,completed()) : undefined;
    const text = (es: string, english: string) => en ? english : es;
    const image = readPrint(id, book), first = !book.pages.vera;
    const display = image ?? (first ? readPhoto() : undefined);
    const session = ++ticket, walletPending = walletTemporary(), wallet = readWallet(), money = balance();
    const ride = id === "lola" ? "atole" : id === "studio" ? "film" : undefined;
    const offer = ride && errands[ride === "film" ? "negative" : ride];
    const close = button("fr-close", "×", () => act("close", id));
    close.setAttribute("aria-label",text("Cerrar","Close"));
    const header = el("fr-mast","header",el("fr-brand","strong","FOTO ROMA"),
      el("fr-wallet","span",text("Saldo","Balance")+"  $"+money),close);
    const large = el("fr-paper","figure",display ? thumbnail(display,job.title[lang]) : graphic(placecard(id,cue?.task)),
      el("","figcaption", el("","b",display && !page ? text("Primer turno","First shift") : job.area),
        el("","small",display && !page ? "00" : number(id)+" / 04")));
    const roll = el("fr-roll","nav");
    roll.setAttribute("aria-label",text("Fotos del encargo","Assignment photos"));
    const pictures = {} as Record<JobId,{jpeg:string; pick:Pick}>;
    for (const item of sequence) {
      const saved = book.pages[item], jpeg = item === id ? image : readPrint(item, book);
      if (saved && jpeg) pictures[item] = {jpeg, pick:saved.pick};
      const tile = button("fr-tile","",() => draw(item,atDoor));
      tile.disabled = !!work || !available(book, item);
      tile.dataset.page = item;
      tile.setAttribute("aria-current",String(item === id));
      tile.setAttribute("aria-label",number(item) + " · " + jobs[item].title[lang] + (tile.disabled ? text(", pendiente",", locked") : ""));
      if (jpeg) tile.append(thumbnail(jpeg,""));
      tile.append(el("","b",number(item)));
      roll.append(tile);
    }
    const left = el("fr-archive","div",large,roll);
    const details = el("fr-details","article");
    const caption = page ? job.choices[page.pick][lang] : job.title[lang];
    details.append(el("fr-kicker","p", cue ? cue.chapter+"   /   "+cue.place : first ? text("Encargo de Foto Roma","Foto Roma assignment") :
      text("La ciudad abre temprano","Early risers")+"   /   "+number(id)),
      el("","h2",cue ? cue.title : first ? title[lang] : caption));
    function message(from: string, body: string) {
      details.append(el("fr-note","p",el("","b",from),el("","span",body)));
    }
    if (first) {
      message(text(mom,"Mom"), invitation(!!display)[lang]);
      message("Luz",text(`Te presto la moto hasta el lunes. Por una foto firmada y $${price} del taller, te la quedas.`,
        `Borrow my scooter till Monday. Sign a print for me and cover the $${price} repair bill and it’s yours.`));
      details.append(el("fr-terms","p",commission[lang]));
    }
    if (work?.ride && offer) {
      details.lastElementChild!.textContent = offer.name[lang];
      message(offer.sender,offer.brief[lang]);
      details.append(el("fr-terms","p",offer.bonus[lang]));
    } else if (cue && book.lead) {
      const lead = book.pages[book.lead]!;
      message(cue.info ? cue.from : text("Mamá","Mom"), cue.info || monday(book.lead, book.sitting?.pick ?? lead.pick)[lang]);
      large.querySelector("b")!.textContent = caption;
    } else {
      message(job.contact, page ? job.replies[page.pick][lang] : job.brief[lang]);
    }
    const cash = fee[id] + (page?.best ? bonus : 0);
    if (!work?.ride && !cue) details.append(el("fr-fee","p",el("","span",(first ? "01 · "+job.title[lang] : job.area)),
      el("","b",(page ? "✓ " : "") + "$"+cash)));
    const actions = el("fr-commands","div");
    const tools = el("fr-commands fr-tools","div");
    const spread = el("fr-spread","div",left,details);
    function choice(cls: string, name: string, action: Action, icon?: string) {
      const mark = cue && cls==="fr-plain" ? (action==="monday" || action==="upstairs" ? imprint.home :
        action==="visita" || action==="cine" || action==="pie" || action==="azul" || action==="finish" ? imprint[action] : "") : "";
      if (mark) cls+=" fr-imprint";
      const b = button(cls, name, () => act(action,id));
      b.dataset.task = action;
      if (icon || mark) b.prepend(graphic(icon || mark || ""));
      actions.append(b);
    }
    if (work) {
      choice("fr-primary first",text("Continuar","Resume"),"close");
      if (work.ride && !work.delivered) {
        choice("fr-plain",work.guided ? text("Dirección asistida · Sí","Steering assist · On") :
          text("Dirección asistida · No","Steering assist · Off"),"guide");
      }
      if (!work.ride && !work.framing) choice("fr-plain",text("Ir ahora","Go now"),"near",ICON.pin);
      choice("fr-leave",work.ride ? text("Volver al paseo libre","Return to free roam") :
        text("Dejar el encargo","Leave assignment"),"leave");
    } else {
      if (cue) {
        spread.classList.add("fr-complete");
        spread.append(tools);
        const key=atDoor && readResidency().key;
        const home=text("Subir a mi cuarto","Go upstairs");
        if (key && cue.task==="monday") {
          choice("fr-primary fr-new first",home,"upstairs");
          choice("fr-plain",text("Lunes","Monday"),"monday");
        } else choice("fr-primary fr-new first",cue.action,cue.task);
        const family=visit();
        if (cue.task!=="cine" && family.trips.tere.pose) choice("fr-plain",text("Función corrida","Keep it rolling"),"cine");
        if (cue.task!=="pie" && family.count>0) choice("fr-plain",text("Pie de foto","Byline"),"pie");
        if (cue.task==="finish" || cue.task==="pie" || cue.task==="cine") choice("fr-plain",text("La visita","Mom’s visit"),"visita");
        if (cue.task!=="finish" && finishAvailable(completed(),family)) choice("fr-plain",text("Para Nico","For Nico"),"finish");
        if (cue.task!=="monday" && cue.task!=="azul") choice("fr-plain",text("La cámara azul","Blue camera"),"azul");
        if (cue.task!=="monday") choice("fr-plain",key ? home : text("Mi cuarto","My room"),key?"upstairs":"monday");
      }
      if (page && id === "studio" && sequence.every(item => pictures[item])) {
        const save = button("fr-primary","",async () => {
          save.disabled = true;
          save.textContent = text("Preparando la lámina…","Making your print…");
          try {
            const { printEdition } = await import("./edition");
            if (session !== ticket) return;
            const jpeg = await printEdition(lang,book.lead!,pictures,book.sitting?.pick);
            if (session !== ticket) return;
            const link = download(jpeg,"CDMX",text("Descargar lámina","Download poster"));
            link.className = "fr-primary";
            save.replaceWith(link);
            link.click();
            link.focus({preventScroll:true});
          } catch {
            save.textContent = text("Reintentar impresión","Try printing again");
            save.disabled = false;
          }
        });
        save.dataset.task = "print";
        save.append(graphic(ICON.camera),text("Imprimir mis 4 fotos","Print my 4 photos"));
        tools.append(save);
      }
      if (page && next) {
        const step = button("fr-primary first",text("Siguiente encargo","Next assignment"),() => draw(next,atDoor));
        step.dataset.task = "next";
        actions.append(step);
      }
      if (page && id === "studio" && g.mountMoto) {
        const back = button("fr-plain",text("Volver al portafolio","Back to portfolio"),() => draw(id,atDoor));
        function receipt(proof:Signature, firstRide:boolean) {
          const title=jobs[proof.id].choices[proof.pick][lang];
          tools.remove();
          spread.classList.remove("fr-complete");
          spread.classList.add("fr-proof");
          panel.scrollTop=0;
          header.querySelector(".fr-wallet")!.textContent = text("Saldo","Balance")+"  $"+balance();
          details.replaceChildren(el("fr-kicker","p","LUZ TAPIA"),el("","h2",firstRide ? keys.owned[lang] : title));
          roll.classList.add("fr-dedicate");
          roll.setAttribute("aria-label",text("Copia firmada","Signed print"));
          roll.replaceChildren(el("fr-signed","strong",text("Para Luz · Copia 1/1","For Luz · Print 1/1")));
          large.replaceChildren(proof.image ? thumbnail(proof.image,title) : graphic(placecard(proof.id)));
          void import("./signature-art").then(({makeProof})=>{
            if (session===ticket && large.isConnected) large.replaceChildren(makeProof(proof,lang,630));
          }).catch(()=>{ /* The selected image and receipt stay available offline. */ });
          message("Luz",dedications[proof.id][proof.pick][lang]);
          details.append(el("fr-terms","p",firstRide || !readResidency().key ? keys.thanks[lang] :
            text("Mi copia y la llave de repuesto van juntas, arriba de Foto Roma.",
              "I keep my copy and the spare key together upstairs at Foto Roma.")));
          if (walletTemporary()) details.append(el("fr-terms","p",text("Sin espacio. La moto y la firma se guardan en esta sesión.",
            "Storage unavailable. The scooter and print are saved for this session.")));
          else if (signatureTemporary()) details.append(el("fr-terms","p",text("Por ahora, esta copia se conserva en esta sesión.",
            "For now, this copy is saved for this session.")));
          const summon = button("fr-primary first",firstRide ? text("Estrenar mi moto","Take it for a spin") :
            text("Usar mi moto","Ride my scooter"),() => act("summon",id));
          summon.dataset.task = "summon";
          actions.replaceChildren(summon,back);
          details.append(actions); summon.focus({preventScroll:true});
        }
        const copy = wallet.owned && signedPrint();
        if (copy) {
          const view = button("fr-plain fr-proof-link",text("Copia para Luz","Luz’s signed print"),()=>receipt(copy,false));
          view.dataset.task="signature";
          (cue ? tools : actions).append(view);
        }
        const trade = button("fr-primary fr-trade", wallet.owned ? text("Usar mi moto","Ride my scooter") :
          text("Luz · La moto jade","Luz · The jade scooter"), () => {
          if (wallet.owned) return act("summon",id);
          tools.remove();
          spread.classList.remove("fr-complete");
          panel.scrollTop=0;
          details.replaceChildren(el("fr-kicker","p","LUZ TAPIA"),el("","h2",text("La llave de repuesto","The spare key")));
          details.append(el("fr-note","p",keys.offer[lang]));
          const enough = money >= price;
          let signed: PrintId = book.lead ?? "vera";
          const selector = el("fr-signing","p");
          if (enough) {
            roll.replaceChildren();
            roll.classList.add("fr-dedicate");
            roll.setAttribute("aria-label",text("Elige una copia para Luz","Pick a print for Luz"));
            function select(which: PrintId) {
              signed = which;
              const pick = book.pages[which]!.pick;
              const title = jobs[which].choices[pick][lang];
              const photo = pictures[which]?.jpeg;
              large.replaceChildren(photo ? thumbnail(photo,title) : graphic(placecard(which)),
                el("","figcaption",el("","b",title),el("","small",text("Para Luz","For Luz"))));
              selector.textContent = text("Tu firma en ","Your signature on ")+"“"+title+"”";
              for (const b of roll.querySelectorAll("button")) {
                const on = b.dataset.sign === which;
                b.setAttribute("aria-pressed",String(on));
                b.setAttribute("aria-current",String(on));
              }
            }
            for (const item of prints) {
              const b = button("fr-tile","",() => { select(item); b.focus({preventScroll:true}); });
              b.dataset.sign = item;
              const who = jobs[item].choices[book.pages[item]!.pick][lang];
              b.setAttribute("aria-label",who);
              if (pictures[item]?.jpeg) b.append(thumbnail(pictures[item].jpeg,""));
              b.append(el("","b",number(item)));
              roll.append(b);
            }
            select(signed);
            details.append(selector);
          }
          details.append(el("fr-terms","p",enough ?
            text("Tu cámara se queda en la alforja. Para repartir, usa la caja de Ahorita.",
              "Your camera goes in the satchel. Use the Ahorita box on delivery shifts.") :
            text("Te faltan $","You need another $")+(price-money)+text(". Hay viajes en las fotos 02, 03 y 04.",". Find paid trips on pages 02, 03 and 04.")));
          const agree = button("fr-primary first",text("Firmar y pagar $","Sign and pay $")+price,() => {
            const purchased = buy();
            const proof = purchased && signForLuz(signed,book.pages[signed]!,pictures[signed]?.jpeg,large.querySelector("img"));
            changed();
            if (!proof) return draw(id,atDoor);
            receipt(proof,true);
          });
          agree.dataset.task = "buy";
          agree.disabled = !enough;
          actions.replaceChildren(agree,back);
          details.append(actions);
          (enough ? agree : back).focus();
        });
        trade.dataset.task = wallet.owned ? "summon" : "keys";
        actions.append(trade);
      }
      choice(!actions.childElementCount ? "fr-primary first" : "fr-plain",page ?
        text("Volver a tomar","Retake photo") : text("Ir ahora","Go now"), "near",ICON.camera);
      choice("fr-plain",text("Marcar ruta","Set route"),"route",ICON.pin);
      if (id==="vera" && completed().has("roma")) {
        choice("fr-plain",text("Café de Vera · La de Siempre","Vera’s café · La de Siempre"),"cafe");
      }
      if ((id==="vera" || id==="lola" && !book.pages.lola && savedCrate()) && memoOpen("books")) {
        const sunday=memoOpen("sunday");
        choice("fr-plain",sunday ? (comic()?"✓  ":"")+text("Memo · La otra esquina","Memo · The other corner") :
          savedCrate()?text("Repetir · ¡Aguas, Memo!","Replay · Grab that corner!"):text("¡Aguas, Memo! · Libros","Help Memo · Book fair"),"aguas");
      }
      // An unpaid trip can lead straight into the next portrait. Keep that
      // option next to its fare, ahead of the two ways to skip the ride.
      function contract(job:HTMLButtonElement,firstRide:boolean) {
        if (firstRide && !cue) {
          const near=actions.querySelector<HTMLButtonElement>("[data-task=near]");
          if (near?.classList.contains("first")) {
            near.className="fr-plain";
            job.classList.add("first");
          }
          if (near) { near.before(job);return; }
        }
        actions.append(job);
      }
      if (ride && offer && g.mountMoto) {
        const receipt = wallet.rides[ride];
        const amount = receipt ? receipt.bonus ? 0 : ridePay(ride,true) - ridePay(ride,false) : ridePay(ride,false);
        const replay = receipt ? text("Repetir","Replay") : ride==="atole" ?
          text("Llevarle el atole a Lola","Take Lola her atole") : text("Repartir en moto","Deliver by scooter");
        const job = button("fr-contract","",() => act("ride",id));
        job.dataset.task = "ride";
        job.append(el("","b",el("","em",offer.sender),offer.name[lang],el("","small",amount ? "+$"+amount : "✓")),
          el("","span",receipt ? receipt.bonus ? offer.perfect[lang] : offer.bonus[lang] : offer.brief[lang]),
          el("","strong",replay+"  →"));
        contract(job,!receipt && ride==="atole");
      }
      if (id==="tere" && book.pages.lola && g.mountTaxi) {
        const saved=knot(), leg=nextLeg();
        const ribbon=button("fr-contract fr-ribbon","",()=>act("mono",id));
        ribbon.dataset.task="mono";
        ribbon.append(el("","b",el("","em","Lola"),text("El moñito","The little bow"),el("","small",saved?"✓":"+$"+knotFee)),
          el("","span",leg==="mono-tie"?text("Te espera doña Tere en Bellas Artes.","Tere’s waiting outside Bellas Artes."):
          saved?saved==="mirror"?text("Todavía lo trae en el espejo.","She’s still got it on the mirror."):
            text("Hasta le puso moño a la foto.","She even put a bow on the photo."):
          text("¿Me llevas a Bellas Artes? Traigo el taxi de doña Tere.","Can you drive me to Bellas Artes? I’ve got Tere’s cab.")),
          el("","strong",leg!=="mono"?text("Continuar","Continue"):saved?text("Volver con Lola","See Lola again"):
            text("Llevar a Lola con doña Tere","Drive Lola to Tere")));
        contract(ribbon,!saved || leg!=="mono");
      }
      if (image) actions.append(download(image,number(id),temporary(id) ?
        text("Descargar antes de salir","Download before leaving") : text("Descargar foto","Download photo")));
      else if (page) (cue ? tools : details).append(el("fr-terms","p",text("Falta la copia. Cuando quieras la repetimos.",
        "No print on file. Come back for a retake.")));
      if (cue) {
        for (const control of actions.querySelectorAll(".fr-save,[data-task=near],[data-task=route]")) tools.append(control);
        if (changedSinceSitting(book)) tools.append(el("fr-terms","p",
          text("Cambiaste la foto de la vitrina. Puedes repetir tu autorretrato con la nueva.",
            "There’s a new print in the window. You can retake your portrait beside it.")));
      }
      if (page && id !== "studio" && book.lead === id) details.append(el("fr-terms","p",text("En la vitrina de Foto Roma","In the Foto Roma window")));
      if (first && display && photoIsTemporary()) details.append(download(display,"00",text("Guardar foto de Luz","Save Luz’s photo")));
    }
    if (walletPending) details.append(el("fr-terms","p",text("El saldo se guarda en esta sesión.",
      "Your balance is saved for this session.")));
    details.append(actions);
    panel.replaceChildren(header,spread);
    panel.scrollTop = 0;
    if (request) panel.querySelector<HTMLElement>(".first")?.focus({preventScroll:true});
  }
  return { draw, close: () => { ++ticket; } };
}
