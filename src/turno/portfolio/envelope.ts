import type { Game } from "../../core/types";
import { el } from "../../ui/dom";
import { button } from "./journal";
import "./envelope.css";

// Tere's lettering is drawn in ink, so the tiny label is the same on a
// phone and on the enlarged reward. The camera in the mirror is a clue.
const paper = `
  <g transform="rotate(-4 40 23)">
    <rect y="1.8" width="80" height="46" rx="3" fill="#542233"/>
    <rect width="80" height="46" rx="3" fill="#f3c788"/>
    <path d="M1 4L33 23Q40 27 47 23L79 4V2H1" fill="#ffdca0"/>
    <path d="M1 4L34 23Q40 26 46 23L79 4M1 44L24 22M79 44L56 22"
      fill="none" stroke="#b47944" stroke-width="1"/>
    <path d="M7 9H50L53 16L74 18L73 41L7 40Z" fill="#fff1cf"/>
    <g stroke="#262942" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="skewX(-8)">
      <path d="M21 13L19 23M17 15C23 10 33 12 29 18Q26 24 17 23
        M35 17C31 15 28 24 33 22C36 21 36 17 34 16Q37 18 40 17
        M43 17C44 14 37 17 40 19S43 23 38 22"/>
      <path d="M16 31L15 37Q21 26 20 33L19 37Q26 26 24 35Q23 38 27 35
        M33 31C29 29 25 37 29 37Q31 37 33 31Q31 39 35 35
        M37 31L36 37Q42 27 41 33Q39 39 44 35
        M49 32C50 28 43 32 45 36Q46 38 51 35
        M54 27L51 37Q56 27 56 34Q55 39 59 35
        M60 31Q57 40 63 35M61 28H61.2M66 28L64 35Q64 38 68 35M63 30H69
        M74 31C70 29 66 37 70 37Q72 37 74 31Q72 40 77 34
        M81 31C81 29 76 31 78 33Q82 36 77 37"
        transform="translate(3 -1) scale(.92 1)"/>
    </g>
    <g transform="translate(53 4) rotate(7 11 7)">
      <rect width="23" height="15" rx="1" fill="#fff1cf" stroke="#dc6d64" stroke-dasharray="2 1"/>
      <path fill="#ec3474" d="M2 11V8L6 7L9 3H15L18 7L21 8V11Z"/>
      <path fill="#172c45" d="M7.4 7L9.6 4H11V7ZM12 4H14.3L16.4 7H12Z"/>
      <path stroke="#fff1cf" stroke-width="1.3" d="M2 9H21"/>
      <g fill="#172c45"><circle cx="6" cy="11" r="1.9"/><circle cx="17" cy="11" r="1.9"/></g>
    </g>
  </g>`;

const strip = `
  <g transform="rotate(4 44 21)">
    <rect width="88" height="42" rx="1" fill="#251a31" stroke="#d28962"/>
    <path d="M4 3.7H87M4 38.3H87" stroke="#ffdd99" stroke-width="3.1" stroke-dasharray="3.3 1.9"/>
    <g fill="#fda76b">
      <rect x="7" y="7" width="38" height="28" rx="1"/>
      <rect x="47" y="7" width="38" height="28" rx="1"/>
    </g>
    <g fill="#49213a">
      <circle cx="25" cy="18" r="8" fill="#ffe2a4"/>
      <path d="M8 35V32Q8 29 15 27L16 25Q13 24 13 20Q12 15 17 14Q22 13 23 19L24 21L22 22
        Q23 25 20 25V27L26 32L31 27V25Q28 25 29 22L27 21L28 18Q27 12 34 13Q40 14 38 21
        Q38 23 35 25L36 27Q44 29 44 32V35Z"/>
      <circle cx="13" cy="23" r="3.2"/>
      <path d="M48 35V32L57 28H76L84 32V35ZM64 7H68V12H64Z"/>
      <rect x="49" y="11" width="34" height="18" rx="5"/>
      <rect x="51" y="13" width="30" height="14" rx="3.5" fill="#ffe2a4"/>
      <path d="M56 27Q56 24 61 23Q58 15 65 14Q72 14 71 23Q76 24 76 27Z"/>
      <circle cx="59.8" cy="18.6" r="2.8"/>
      <path d="M63 25V18H66L67 16.5H71L72 18H75V25Z" stroke="#ffe2a4" stroke-width="1.3"/>
      <circle cx="69" cy="21.4" r="2.2" stroke="#ffe2a4" stroke-width="1.4"/>
    </g>
  </g>`;

export function createEnvelope(g: Game) {
  const element = document.createElement("div");
  element.className = "pf-envelope";
  element.setAttribute("role", "img");
  element.innerHTML = `<svg viewBox="0 0 174 64" aria-hidden="true">
    <g class="pf-film">${strip}</g><g class="pf-sleeve">${paper}</g>
  </svg>`;
  let collected = false;
  function describe() {
    const es = g.lang === "es";
    element.setAttribute("aria-label", collected
      ? es ? "Negativo recogido. Una pareja y una cámara en el retrovisor."
        : "Film collected. A couple and a camera in the rearview mirror."
      : es ? "Sobre de Tere con la foto Dos manchitas." : "Tere’s envelope with the print Two little blurs.");
  }
  describe();
  // Language can change in Pause. The general game event bus retains
  // listeners for the lifetime of the city, while this parcel is temporary.
  const lang = new MutationObserver(describe);
  lang.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return {
    element,
    collect() {
      if (collected) return;
      collected = true;
      element.dataset.collected = "true";
      describe();
    },
    dispose() { lang.disconnect(); element.remove(); },
  };
}

let lensId = 0;

/** Look at the same two silhouettes on the contact strip. Only the
 * developed receipt needs the second copy inside the glass. */
export function createLoupe(g: Game, parcel: HTMLElement) {
  const id = "pf-glass-" + ++lensId;
  const lens = document.createElementNS("http://www.w3.org/2000/svg","g");
  lens.classList.add("pf-glass");
  lens.innerHTML = `
    <defs><clipPath id="${id}"><circle r="23"/></clipPath></defs>
    <circle cy="2" r="26" fill="#240f24" opacity=".52"/>
    <g transform="rotate(-26)">
      <rect x="-53" y="-4" width="31" height="8" rx="4" fill="#15273c" stroke="#ffd386" stroke-width="1.3"/>
      <path stroke="#ffd386" stroke-width="2" d="M-33 -4V4M-29 -4V4"/>
    </g>
    <circle r="25" stroke="#ffe0a0" stroke-width="2.2" fill="#14283a"/>
    <g clip-path="url(#${id})">
      <g class="pf-crop">${strip}</g>
      <path d="M-24 -5Q-9 -9 -2 -24H-24Z" fill="#fff9df" opacity=".36"/>
      <path d="M-18 -10A21 21 0 0 1 -8 -19M14 15L16 13" stroke="#fff9df"
        stroke-linecap="round" stroke-width="2.2" fill="none"/>
    </g>`;
  parcel.querySelector("svg")!.append(lens);

  const text = el("","span"), memory = el("pf-memory","div",el("","strong","Tere"),text);
  memory.setAttribute("aria-live","polite");
  memory.setAttribute("aria-atomic","true");
  const controls = el("pf-details","div");
  const element = el("pf-loupe","div",parcel,controls,memory);
  element.setAttribute("role","group");
  let selected: "pair" | "mirror" = "pair", locale = "";
  function select(detail: typeof selected) {
    let keepFocus = false;
    const node = button("pf-detail","",() => {
      if (g.paused) return;
      selected = detail;
      update();
      if (keepFocus) node.focus({preventScroll:true});
    });
    // Shared HUD buttons release focus on activation. Keep keyboard focus
    // on the chosen detail, so Tab can continue to the next receipt action.
    node.addEventListener("click",() => {
      keepFocus = document.activeElement === node && node.matches(":focus-visible");
    },true);
    node.dataset.detail = detail;
    controls.append(node);
    return node;
  }
  const pair = select("pair"), mirror = select("mirror");
  function update() {
    if (locale === g.lang && element.dataset.detail === selected) return;
    const es = g.lang === "es", reflected = selected === "mirror";
    if (locale !== g.lang) {
      locale = g.lang;
      element.setAttribute("aria-label",es ? "El negativo de Tere con lupa" : "Tere’s film under a magnifier");
      pair.textContent = es ? "Nosotros dos" : "The two of us";
      mirror.textContent = es ? "El retrovisor" : "The mirror";
    }
    element.dataset.detail = selected;
    pair.setAttribute("aria-pressed",String(!reflected));
    mirror.setAttribute("aria-pressed",String(reflected));
    text.textContent = reflected
      ? es ? "Ese día mi mamá también salió en la foto." : "Mom made it into the picture, too."
      : es ? "«Más juntitos», dijo mamá. Y nos ganó la risa." : "“Closer,” Mom said. We both cracked up.";
  }
  update();
  return {
    element, update,
    dispose() { lens.remove(); element.remove(); },
  };
}
