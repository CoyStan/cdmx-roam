// One 200-unit drawing per landmark. A quarter and the whole design share
// the same paths, right down to the edge of the grout.
const ink = "#102f62", blue = "#185692", jade = "#087769", mint = "#7dd8bd";
const white = "#fff3cd", gold = "#ffbc36", clay = "#d95532";
const repeat = (n: number, part: (i: number) => string) => Array.from({ length: n }, (_, i) => part(i)).join("");
const spin = (n: number, part: string) => repeat(n, i => `<g transform="rotate(${i * 360 / n} 100 100)">${part}</g>`);
const star = (x: number, y: number, r: number, c = gold) =>
  `<path fill="${c}" transform="translate(${x} ${y})" d="M0 -${r}Q1 -1 ${r} 0Q1 1 0 ${r}Q-1 1 -${r} 0Q-1 -1 0 -${r}"/>`;

function flowers(color: string) {
  return repeat(7, i => `<g transform="translate(${16 + i * 24} 183)">
    <rect x="-12" y="-12" width="24" height="24" fill="${white}" stroke="${color}" stroke-width="2"/>
    ${repeat(4, j => `<ellipse rx="3" ry="5" cy="-5" fill="${color}" transform="rotate(${j * 90})"/>`)}
    <circle r="3.5" fill="${gold}"/></g>`);
}

const rose = `<rect width="200" height="200" fill="${blue}"/>
  ${spin(4, `<path fill="${mint}" d="M12 12Q46 10 28 21T12 12M12 16Q9 50 21 31T12 16"/>
    ${star(30, 30, 11)}<circle cx="17" cy="17" r="5" fill="${clay}" stroke="${white}" stroke-width="2"/>`)}
  <circle cx="100" cy="100" r="87" fill="${clay}" stroke="${white}" stroke-width="6"/>
  <circle cx="100" cy="100" r="78" fill="${ink}" stroke="${gold}" stroke-width="5"/>
  ${spin(8, `<path d="M100 24L106 41L100 71L94 41Z" fill="${gold}"/>
    <g transform="rotate(22.5 100 100)">
      <circle cx="100" cy="47" r="17.7" fill="${jade}" stroke="${white}" stroke-width="4"/>
      <circle cx="100" cy="47" r="12" fill="${gold}"/>${star(100, 47, 10, ink)}
      <path fill="${clay}" d="M100 69L106 76H94Z"/>
    </g>`)}
  <circle cx="100" cy="100" r="26" fill="${clay}" stroke="${white}" stroke-width="4"/>
  ${spin(8, '<path d="M95 88L100 79L105 88L100 93Z" fill="#ffdc6b"/>')}
  <circle cx="100" cy="100" r="10" fill="${gold}" stroke="${ink}" stroke-width="3"/>`;

const coyotes = `<rect width="200" height="200" fill="${blue}"/>
  <circle cx="100" cy="64" r="42" fill="${gold}" stroke="${white}" stroke-width="3"/>
  ${repeat(12, i => `<path d="M100 27L103 37L100 44L97 37Z" transform="rotate(${i * 30} 100 64)" fill="${clay}"/>`)}
  ${star(100, 64, 14, white)}
  ${repeat(2, i => `<g transform="${i ? "translate(200 0) scale(-1 1)" : ""}">
    ${star(29, 28, 11)}${star(50, 16, 5, white)}
    <path fill="${mint}" d="M0 118Q15 86 34 110Q49 90 80 119V152H0Z"/>
    <g transform="${i ? "rotate(-9 62 108)" : ""}">
      <path fill="${ink}" stroke="${white}" stroke-width="3" d="M14 56L32 58L41 52L43 36L52 46L65 35L60 61L69 78Q97 80 97 100L111 114L97 111L87 101L82 119H72L74 99H59L51 119H41L44 93L39 69L24 68Z"/>
      <path fill="${gold}" d="M24 62L45 64L53 58L47 82L42 67H31ZM46 52L46 44L50 50ZM55 51L61 42L58 53Z"/>
      <circle cx="41" cy="58" r="2.2" fill="${white}"/>
      <path fill="${jade}" d="M58 65L66 82L84 86L69 91L58 83L62 80Z"/>
    </g>
    <path fill="${clay}" stroke="${white}" stroke-width="3" d="M100 118H32L43 133L80 141L73 153H100"/>
    <path d="M59 125Q23 112 13 149M69 131Q44 127 32 157" stroke="${mint}" stroke-width="5" fill="none"/>
    <path d="M0 164Q19 147 32 159T70 157T102 159" stroke="${white}" stroke-width="4" fill="none"/>
    <circle cx="17" cy="124" r="3" fill="${white}"/>
  </g>`)}
  ${flowers(blue)}`;

const kiosk = `<rect width="200" height="200" fill="${white}"/>
  ${repeat(2, i => `<g transform="${i ? "translate(200 0) scale(-1 1)" : ""}">
    ${star(32, 32, 14, clay)}${star(62, 19, 7, blue)}
    <path fill="${mint}" d="M0 86Q21 82 18 105Q37 98 46 123L44 151H0Z"/>
    <path fill="${jade}" d="M100 27L68 50L10 70H101Z"/>
    <path fill="${ink}" d="M100 28L64 69H76L100 36L49 68H32Z"/>
    <path d="M31 124V76Q65 80 66 106Q66 80 100 76" fill="none" stroke="${jade}" stroke-width="5"/>
    <path fill="${clay}" d="M99 38Q76 33 75 13Q88 23 100 24Z"/>
  </g>`)}
  <path d="M11 69H189V79H11Z" fill="${gold}" stroke="${ink}" stroke-width="4"/>
  <path d="M99 36L94 19L101 11L111 17L105 20L104 36Z" fill="${ink}"/>
  <path d="M67 76V124M133 76V124M169 76V124" stroke="${jade}" stroke-width="6"/>
  <path d="M100 79V102" stroke="${ink}" stroke-width="3"/>
  <circle cx="100" cy="106" r="8" fill="${gold}" stroke="${clay}" stroke-width="3"/>
  <path d="M16 125H184M16 152H184" stroke="${ink}" stroke-width="5"/>
  ${repeat(5, i => `<path transform="translate(${36 + i * 32} 138)" d="M0 -12L13 0L0 12L-13 0Z" fill="${gold}" stroke="${ink}" stroke-width="4"/>`)}
  <path d="M7 162H193" stroke="${clay}" stroke-width="11"/>${flowers(jade)}`;

export const drawings = `<svg aria-hidden="true" width="0" height="0" style="position:absolute"><defs>
  ${[rose, coyotes, kiosk].map((art, i) => `<g id="mosaic-${i}" stroke-linejoin="round" stroke-linecap="round">${art}
    <rect x="3" y="3" width="194" height="194" fill="none" stroke="${ink}" stroke-width="6"/>
    <rect x="6" y="6" width="188" height="188" fill="none" stroke="${gold}" stroke-width="2"/>
  </g>`).join("")}</defs></svg>`;

export function tile(index: number, quarter?: number) {
  const box = quarter === undefined ? "0 0 200 200" : `${quarter % 2 * 100} ${quarter > 1 ? 100 : 0} 100 100`;
  return `<svg aria-hidden="true" viewBox="${box}"><use href="#mosaic-${index}"/></svg>`;
}
