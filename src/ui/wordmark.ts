// The CDMX ROAM wordmark, drawn the way Mexico drew itself in 1968: every letter is one
// geometric spine, stroked again and again at falling widths. Inside, the strokes read as
// parallel lines; outside, they merge into a contour that echoes around both words.
const H = 100, T = 36; // Spine height and letter weight.
const PITCH = 50, ROW = H + T + 17; // Air between spines, across and down.
const PINK = "#e4007c", CREAM = "#fbf3e4", GOLD = "#f6c14b", CANTERA = "#e79a86";

/** Spine of each letter, with `e` extra length where a stem meets the open edge. */
const LETTERS: Record<string, [number, (e: number) => string]> = {
  C: [72, (e) => `M${72 + e} 0H36A36 36 0 0 0 0 36V64A36 36 0 0 0 36 100H${72 + e}`],
  D: [72, () => "M0 0H36A36 36 0 0 1 72 36V64A36 36 0 0 1 36 100H0Z"],
  M: [108, (e) => `M0 ${H + e}V27A27 27 0 0 1 54 27V${H + e}M54 ${H + e}V27A27 27 0 0 1 108 27V${H + e}`],
  X: [72, (e) => `M0 ${-e}V14A36 36 0 0 0 72 14V${-e}M0 ${H + e}V86A36 36 0 0 1 72 86V${H + e}`],
  R: [72, (e) => `M0 ${H + e}V0H44A28 28 0 0 1 44 56H0M30 56H36A36 36 0 0 1 72 92V${H + e}`],
  O: [72, () => "M0 36A36 36 0 0 1 72 36V64A36 36 0 0 1 0 64Z"],
  A: [72, (e) => `M0 ${H + e}V36A36 36 0 0 1 72 36V${H + e}M0 64H72`],
};
const word = (text: string, e: number, y: number) => {
  let x = 0;
  return [...text].map((c) => { const [w, d] = LETTERS[c], out = `<path transform="translate(${x} ${y})" d="${d(e)}"/>`; x += w + PITCH; return out; }).join("");
};

/** SVG markup of the stacked lockup. Both words are exactly as wide as each other. */
export function markSvg(): string {
  const wide = 72 * 3 + 108 + PITCH * 3, pad = 42, uses = (id: string, rings: [number, string][]) => rings.map(([w, c]) => `<use href="#${id}" stroke="${c}" stroke-width="${w}"/>`).join("");
  const halo = uses("wm-halo", [[84, PINK], [76, GOLD], [72, PINK], [64, CANTERA], [60, PINK]]) + `<path fill="${PINK}" d="M24 10H130V28H${wide - 36}V66H${wide - 12}V146H${wide - 36}V${ROW + 72}H30V110H24Z"/>`; // The plate keeps the echo outside the words.
  const lines: [number, string][] = [[T, CREAM], [T - 8, PINK], [T - 16, CREAM], [T - 24, PINK], [T - 32, CREAM]];
  return `<svg viewBox="${-pad} ${-pad} ${wide + pad * 2} ${H + ROW + pad * 2}" role="img" aria-label="CDMX Roam" fill="none"><defs>
<g id="wm-halo" stroke-linecap="round" stroke-linejoin="round">${word("CDMX", 0, 0)}${word("ROAM", 0, ROW)}</g>
<g id="wm-top">${word("CDMX", T / 2, 0)}</g><g id="wm-low">${word("ROAM", T / 2, ROW)}</g></defs>${halo}${uses("wm-top", lines)}${uses("wm-low", lines)}</svg>`;
}
