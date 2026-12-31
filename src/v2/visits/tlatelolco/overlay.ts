import type { VisitOptions } from "../types";

const designs = [
  "M2 20h20M4 20v-4h3v-4h3V8h4v4h3v4h3v4M9 20l2-8m4 8-2-8",
  "M4 21V9l3-5 3 5v12M4 14h6m0-2 5-5 5 5v9H4m9 0v-5a2 2 0 0 1 4 0v5",
  "M5 21V4h14v17M3 21h18M9 4v14m6-14v14M5 9h14M5 14h14",
  "M2 6q10 4 20 0v12q-10 4-20 0ZM2 15l6-4 5 5 4-3 5 3",
];
const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" width="23" height="23"
  stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${path}"/></svg>`;

const styles = `
.ttl-fade,.ttl-panel,.ttl-aim {position:absolute;pointer-events:none}
.ttl-fade {inset:0;background:#101622;opacity:0}
.ttl-panel {bottom:0;left:0;right:0;display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center;
  font:500 16px/1.15 "Barlow Condensed",sans-serif;color:#fff9ed;gap:11px;
  padding:62px calc(10px + env(safe-area-inset-right)) calc(17px + env(safe-area-inset-bottom)) calc(10px + env(safe-area-inset-left));
  background:linear-gradient(transparent,rgba(10,15,29,.73) 45%,rgba(8,12,23,.92))}
.ttl-copy {text-shadow:0 1px 4px #000;text-wrap:balance}
.ttl-copy strong {display:block;font-size:clamp(21px,3vw,28px);line-height:1.1;margin-bottom:4px}
.ttl-copy span {color:#ebe7e3}
.ttl-tabs {display:flex;gap:5px;width:min(100%,430px);pointer-events:auto}
#ttl-panel .ttl-tabs button.ttl-view {box-sizing:border-box;position:relative;flex:1 1 0;min-width:0;
  border-radius:12px;border:1px solid #fff3;color:inherit;background:#111724bc;display:flex;gap:5px;
  flex-direction:column;align-items:center;justify-content:center;min-height:62px;
  padding:4px 1px;font:600 16px/1 "Barlow Condensed",sans-serif;cursor:pointer}
#ttl-panel .ttl-tabs button[aria-pressed=true] {background:#fbedd5;color:#13182a}
#ttl-panel .ttl-tabs button:disabled {background:#181c27ab;color:#bdbecc;cursor:default}
.ttl-view b {position:absolute;top:4px;right:4px;color:#ffd277;font-size:14px}
.ttl-view[aria-pressed=true] b {color:#ad0055}
.ttl-view b svg {width:14px;height:14px}
#ttl-panel .ttl-tabs button:focus-visible {outline:3px solid #f6c14b;outline-offset:2px}
.ttl-aim {left:50%;top:50%;width:29px;height:29px;transform:translate(-50%,-50%);
  border:2px solid white;border-radius:50%;box-shadow:0 0 4px #101724,inset 0 0 4px #101724}
.ttl-aim::after {content:"";position:absolute;inset:40%;background:white;border-radius:50%}
@media (max-height:520px) and (min-width:640px) {
  .ttl-panel {display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:32px;
    padding-bottom:calc(10px + env(safe-area-inset-bottom));text-align:left}
  .ttl-tabs {width:min(51%,400px)}
  .ttl-copy {padding-left:6px;flex:1}
  .ttl-copy strong {font-size:20px}
}
@media (max-height:520px) {
  .ttl-panel {gap:6px;font-size:14px;padding-bottom:calc(8px + env(safe-area-inset-bottom))}
  #ttl-panel .ttl-tabs button.ttl-view {min-height:46px;gap:2px;font-size:15px}
  .ttl-view svg {height:18px}
}
@media (max-width:355px) {#ttl-panel .ttl-tabs button.ttl-view {font-size:14px}}
`;

export function overlay({ controls, signal, lang, mobile }: VisitOptions, select: (index: number) => void) {
  const es = lang === "es";
  const names = es ? ["Ruinas", "Santiago", "Torre", "Panorámica"] : ["Ruins", "Santiago", "Tower", "Panorama"];
  const lock = icon("M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3");
  const root = document.createElement("div");
  root.innerHTML = `<style>${styles}</style>
    <div class="ttl-fade"></div><div class="ttl-aim" hidden></div>
    <div class="ttl-panel" id="ttl-panel">
      <div class="ttl-copy" role="status" aria-atomic="true"><strong></strong><span></span></div>
      <div class="ttl-tabs" role="group" aria-label="${es ? "Vistas de la plaza" : "Plaza views"}">
        ${names.map((name, i) => `<button class="ttl-view" type="button">${icon(designs[i])}${name}<b aria-hidden="true"></b></button>`).join("")}
      </div>
    </div>`;
  controls.append(root);
  const buttons = [...root.querySelectorAll("button")];
  const title = root.querySelector("strong")!, line = root.querySelector("span")!;
  const fade = root.querySelector<HTMLElement>(".ttl-fade")!;
  const aim = root.querySelector<HTMLElement>(".ttl-aim")!;
  buttons.forEach((button, i) => button.addEventListener("click", () => select(i), { signal }));
  const clues = es ? ["la escalinata doble", "la ventana circular", "las ventanas más altas"]
    : ["the twin steps", "the round window", "the highest windows"];
  const hints = es ? ["Busca dos tramos de piedra lado a lado.", "Mira arriba del arco de la entrada.", "Busca la cuadrícula detrás del campanario."]
    : ["Look for two flights of stone steps side by side.", "Look above the arched entrance.", "Look for the grid behind the bell tower."];
  const details = es ? ["Dos escaleras, una franja central", "Un círculo sobre el arco", "La cuadrícula de la torre", "Plaza de las Tres Culturas"]
    : ["Two stairs, one central strip", "A circle above the arch", "The tower’s window grid", "Plaza de las Tres Culturas"];
  const look = es ? "Arrastra para mirar" : "Drag to look around";
  const keys = es ? "Flechas para mirar · F para enfocar" : "Arrow keys to look · F to focus";
  const verb = mobile ? (es ? "Toca " : "Tap ") : (es ? "Haz clic en " : "Click ");
  return {
    fade, aim,
    show(index: number, found: boolean[], hint = false) {
      const ready = found.every(Boolean);
      buttons.forEach((button, i) => {
        button.disabled = i === 3 && !ready;
        button.setAttribute("aria-pressed", String(i === index));
        const done = es ? "Detalle encontrado" : "Detail found";
        button.setAttribute("aria-label", names[i] + (found[i] ? " · " + done : ""));
        button.querySelector("b")!.innerHTML = button.disabled ? lock : found[i] ? icon("M3 12l6 6L21 6") : "";
      });
      if (index === 3) {
        title.textContent = details[index];
        line.textContent = mobile ? look : (es ? "Arrastra o usa las flechas para mirar" : "Drag or use arrow keys to look around");
      } else if (found[index]) {
        title.textContent = details[index];
        line.textContent = ready ? (es ? "Ya puedes abrir la panorámica" : "You can now open the panorama")
          : (es ? "Busca los otros detalles para abrir la panorámica" : "Find the other details to unlock the panorama");
      } else {
        title.textContent = verb + clues[index];
        line.textContent = hint ? hints[index] : mobile ? look : keys;
      }
    },
    dispose: () => root.remove(),
  };
}
