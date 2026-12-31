import type { Game } from "../../core/types";
import { hudMessages } from "../../ui/notices";
import { missionKey, intro } from "./album";
import { stories, type Story } from "./stories";
import "./missions.css";

// Original ink portraits. Keep the silhouette readable at thumb size.
function portrait(id: Story["id"]) {
  const lola = id === "reforma", nico = id === "centro";
  const tere = id === "taxi", luz = id === "night", vera = id === "roma";
  const skin = tere ? "#d78d65" : luz ? "#ae563c" : lola ? "#bc643e" : nico ? "#dc8961" : "#a15536";
  const ink = "#261c28", hair = tere ? "#d6cbc0" : luz ? "#441f31" : vera ? "#38242a" : lola ? "#492038" : ink;
  const shirt = tere ? "#ffecd4" : luz ? "#ecab03" : lola ? "#079f9c" : nico ? "#fa9e31" : "#058880";
  return `<svg viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="40" fill="${tere ? "#e88379" : luz ? "#a8d3bb" : nico ? "#6fb9aa" : "#ffc647"}"/>
    <path fill="${hair}" d="M15 52V32C12 2 65 1 65 33L68 58Q41 71 15 52"/>
    ${tere || lola ? '<circle cx="56" cy="13" r="11" fill="'+hair+'"/>' : ""}
    <path fill="${shirt}" d="M6 81Q10 58 40 58T74 81"/>
    <path stroke="${skin}" stroke-width="12" stroke-linecap="round" d="M40 52V63"/>
    <path fill="${skin}" d="M20 34Q10 32 16 44L21 46C25 65 55 65 59 46Q69 41 63 34L60 35V27Q51 27 42 18Q32 30 20 29Z"/>
    <path d="M24 33L33 32M47 32L56 33M34 50Q40 55 46 50" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M40 38L38 45H42" fill="none" stroke="#763c35" stroke-width="2"/>
    <g fill="${ink}"><circle cx="29" cy="39" r="2.5"/><circle cx="51" cy="39" r="2.5"/></g>
    ${lola ? '<path fill="#f02c77" d="M16 24Q39 -2 62 23L60 29Q35 9 16 30Z"/><g fill="#ffdc52"><circle cx="17" cy="47" r="4"/><circle cx="62" cy="47" r="4"/></g>' :
    nico || tere ? '<g stroke="'+ink+'" fill="none" stroke-width="2.8"><circle cx="29" cy="39" r="8"/><circle cx="51" cy="39" r="8"/><path d="M37 38H43"/></g>' : ""}
    ${vera ? '<path fill="'+hair+'" d="M15 51Q8 12 36 9Q52 5 61 18L50 27L52 20Q30 27 20 36L24 59L12 57Z"/><path stroke="#ffc647" stroke-width="4" d="M19 22L30 16M24 26L35 20"/><path fill="#ed5851" d="M29 64L40 68L52 64L40 79Z"/>' : ""}
    ${tere ? '<path fill="#fff9ed" d="M12 53Q5 14 32 7L17 33Z"/><path fill="#dd2460" d="M34 50Q40 46 46 50Q40 58 34 50"/><g fill="white"><circle cx="16" cy="48" r="4"/><circle cx="64" cy="48" r="4"/></g>' : ""}
    ${luz ? '<path fill="#a62d26" d="M14 25Q34 -1 64 19L66 27Q37 8 14 32ZM54 17Q48 -2 64 3L60 16Q73 7 74 23Z"/><path stroke="#ffc647" stroke-width="2.7" fill="none" d="M16 45a5 6 0 1 0 4 5M64 45a5 6 0 1 1-4 5"/>' : ""}
    ${nico ? '<path fill="#237375" d="M13 24Q19 -2 53 9L66 22L29 20Z"/><path stroke="#ffe395" stroke-width="4" d="M26 21L70 23"/>' : ""}
   </svg>`.replace(/>\s+</g, "><");
}

export function createHud(g: Game, act: () => void, leave: () => void, travel: (story: Story) => void) {
  const root = document.querySelector<HTMLElement>("#ui")!;
  const slot = hudMessages(root);
  const hud = root.querySelector<HTMLElement>(".hud")!;
  const fade = root.querySelector(".fade");
  const node = document.createElement("div");
  node.className = "ms";
  node.hidden = true;
  // Static template only. Dynamic text always uses textContent.
  node.innerHTML = `
    <section class="ms-ticket">
      <i class="ms-face" aria-hidden="true"></i>
      <div class="ms-copy" role="status" aria-atomic="true"><small></small><strong></strong><div class="ms-help"></div></div>
      <button type="button" class="ms-act" aria-keyshortcuts="Enter"><kbd>Enter</kbd><span></span></button>
      <button type="button" class="ms-stop" aria-keyshortcuts="Q"></button>
      <div class="ms-legend" hidden></div>
    </section>
    <div class="ms-frame" hidden><span></span><i></i></div>
    <div class="ms-pour" hidden><div class="ms-track"><i></i><b></b></div></div>
    <div class="ms-flash"></div>`;
  hud.append(node);
  const get = (selector: string) => node.querySelector<HTMLElement>(selector)!;
  const label = get("small"), title = get("strong"), help = get(".ms-help"), card = get(".ms-ticket");
  const button = get(".ms-act"), text = get(".ms-act span"), close = get(".ms-stop");
  const face = get(".ms-face"), legend = get(".ms-legend");
  let speaker = "", words = "";
  function line(story?: Story, next = "") {
    const name = next && story ? (story.id === "night" ? "Luz" : story.character) : "";
    if (next === words && name === speaker) return;
    slot.subtitle(name, next);
    if (!!next !== !!words) g.setDialogue?.(!!next);
    speaker = name;
    words = next;
  }
  const frame = get(".ms-frame"), hint = get(".ms-frame span"), progress = get(".ms-frame i");
  const pour = get(".ms-pour"), needle = get(".ms-track b"), zone = get(".ms-track i");
  button.onclick = () => { button.blur(); act(); };
  close.onclick = () => { close.blur(); leave(); };
  const menu = root.querySelector<HTMLElement>(".pause .menu")!;
  const list = document.createElement("details"), summary = document.createElement("summary");
  list.className = "ms-menu";
  const caption = document.createElement("p"), key = document.createElement("p");
  const album = document.createElement("span"), score = document.createElement("strong");
  caption.className = "ms-intro";
  score.className = "ms-score";
  caption.append(album, score);
  key.className = "ms-legend";
  list.append(summary, caption, key);
  const links = stories.map(story => {
    const b = document.createElement("button"), stamp = document.createElement("i");
    const caption = document.createElement("span"), name = document.createElement("strong"), route = document.createElement("small");
    stamp.className = "ms-stamp";
    stamp.setAttribute("aria-hidden", "true");
    stamp.innerHTML = portrait(story.id);
    caption.append(name, route);
    b.append(stamp, caption);
    b.type = "button";
    b.onclick = () => { menu.querySelector<HTMLButtonElement>(".first")?.click(); travel(story); };
    list.append(b);
    return { b, name, route };
  });
  const abandon = document.createElement("button");
  abandon.type = "button";
  abandon.onclick = () => { leave(); menu.querySelector<HTMLButtonElement>(".first")?.click(); };
  list.append(abandon);
  menu.querySelector(".first")!.after(list);

  function put(el: HTMLElement, value: string) {
    if (el.textContent !== value) el.textContent = value;
  }
  function visible(el: HTMLElement, on: boolean) {
    if (el.hidden === on) el.hidden = !on;
  }

  return {
    traveling: () => !!fade?.classList.contains("on"),
    menu(completed: Set<string>, active?: Story, resume?: Story) {
      const en = g.lang === "en";
      put(summary, (en ? "Nico’s album" : "Álbum de Nico") + " · " + completed.size + "/" + stories.length);
      put(score, "★ " + completed.size * 100);
      put(album, intro[g.lang]);
      put(key, missionKey[g.lang]);
      visible(album, !active); visible(key, !active);
      links.forEach(({ b, name, route }, i) => {
        const story = stories[i], done = completed.has(story.id);
        visible(b, !active);
        const verb = resume === story ? (en ? "Resume" : "Retomar") : (en ? "Travel" : "Viajar");
        put(name, story.title[g.lang]);
        put(route, verb + " · " + story.area);
        b.classList.toggle("ms-done", done);
        b.classList.toggle("ms-resume", resume === story);
        b.setAttribute("aria-label", route.textContent + ", " + name.textContent + ", " + story.character +
          (done ? (en ? ", completed" : ", completada") : ""));
      });
      visible(abandon, !!active);
      put(abandon, en ? "Leave mission" : "Salir de la misión");
    },
    hide() { line(); slot.objective(""); visible(node, false); },
    line,
    reward() { slot.reward("+100 ★", 4); },
    objective(top: string, main: string, detail: string, action: string, metric: string, urgent: boolean, id: Story["id"]) {
      // The shared lane owns the only live objective. Keep its contextual
      // control independent of the ticket used for invitations and results.
      // A resumed ride can skip the opening ticket and its portrait.
      if (node.dataset.story !== id) node.dataset.story = id;
      if (node.dataset.state !== "play") {
        node.dataset.state = "play";
        visible(card, false);
        node.append(button);
      }
      visible(node, true);
      put(text, action);
      visible(button, !!action);
      node.classList.toggle("urgent", urgent);
      slot.objective(top + (metric ? "  ·  " + metric : "") + "\n" + main + "\n" + detail);
    },
    ticket(story: Story | "activity", mode: "offer" | "opening" | "failed" | "won", top: string, main: string,
      detail = "", action = "", welcome = false, dismissible = false) {
      slot.objective("");
      if (button.parentNode !== card) close.before(button);
      visible(node, true);
      visible(card, true);
      const id = story === "activity" ? story : story.id;
      if (node.dataset.story !== id) node.dataset.story = id;
      if (face.dataset.id !== id) {
        face.innerHTML = id === "activity" ? "" : portrait(id);
        face.dataset.id = id;
      }
      if (node.dataset.state !== mode) node.dataset.state = mode;
      // Put the person asking for help on the ticket. The special first
      // invitation already has its own headline and landmark directions.
      const near = mode === "offer" && !welcome && story !== "activity";
      put(label, near ? (top.startsWith("✓") ? "✓ " : "") + story.character.split(" ")[0] + " · " + story.area : top);
      put(title, main); put(help, detail); put(text, action);
      if (welcome) put(legend, missionKey[g.lang]);
      visible(legend, welcome);
      visible(help, !!detail); visible(button, !!action);
      visible(close, mode === "failed" || mode === "offer" || dismissible);
      put(close, mode === "offer" || dismissible ? "×" : g.lang === "en" ? "Leave" : "Salir");
      const name = mode === "failed" ? close.textContent! : g.lang === "en" ? "Dismiss" : "Cerrar";
      if (close.getAttribute("aria-label") !== name) {
        close.setAttribute("aria-label", name);
        close.title = name + " (Q)";
      }
    },
    tools(showFrame: boolean, showPour: boolean) {
      visible(frame, showFrame); visible(pour, showPour);
    },
    aim(direction: string, value: number) {
      put(hint, direction);
      progress.style.transform = "scaleX(" + value + ")";
    },
    pour(value: number, width: number) {
      needle.style.left = value * 100 + "%";
      const w = width * 100 + "%";
      if (zone.style.width !== w) zone.style.width = w;
    },
    flash() {
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        get(".ms-flash").animate([{ opacity: .68 }, { opacity: 0 }], { duration: 300 });
    },
    dispose() { line(); slot.objective(""); list.remove(); node.remove(); },
  };
}
