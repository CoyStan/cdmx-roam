// Three cut-paper illustrations shared by the bakery ticket and the order tray.
const shell = `
  <path fill="#e78839" d="M5 35C5 20 17 7 36 7S67 21 67 35C67 58 5 58 5 35Z"/>
  <path fill="#ff9fa6" d="M6 32C8 15 18 5 36 5S64 15 66 32C64 48 9 48 6 32Z"/>
  <path fill="none" stroke="#aa4939" d="M7 34Q17 8 37 6M14 39Q22 15 45 7M26 43Q34 19 54 12M40 43Q47 25 61 19M54 40Q56 34 65 28"/>
  <path fill="none" stroke="#fff1c4" d="M14 18L18 14M32 22L36 18M49 33L51 30"/>`;
const spiral = `
  <path fill="#e48b31" d="M36 52C27 37 3 40 4 20C5 2 27 0 36 16C45 0 67 2 68 20C69 40 45 37 36 52Z"/>
  <path fill="#ffcd71" d="M36 45C24 33 7 36 7 20C7 5 26 1 36 21C46 1 65 5 65 20C65 36 48 33 36 45Z"/>
  <path fill="none" stroke="#ac5020" d="M36 43C36 11 16 5 13 18S32 33 29 23S18 18 21 22M36 43C36 11 56 5 59 18S40 33 43 23S54 18 51 22"/>
  <path fill="none" stroke="#fffae0" d="M18 10L21 10M29 36L33 38M46 12L50 10M54 28L57 26"/>`;
const crescent = `
  <path fill="#e88c31" d="M5 48Q0 29 12 24Q10 13 23 14C24 3 48 3 49 14Q62 13 60 24Q72 29 67 48Q64 52 57 42Q47 41 44 35Q36 39 28 35Q25 41 15 42Q8 52 5 48Z"/>
  <path fill="#ffca64" d="M23 14C24 3 48 3 49 14L44 35Q36 39 28 35Z"/>
  <path fill="none" d="M12 24Q18 26 20 40M60 24Q54 26 52 40"/>
  <path stroke="#fff1b0" fill="none" d="M16 21L19 19M29 14Q34 11 40 13M53 19L56 22M8 34L10 31"/>`;

export const breads = [
  { name: "Concha", art: shell, es: ["La redondita, con costra rosa.", "Una con rayitas de concha de mar."],
    en: ["The round bun with pink sugar.", "One with the seashell stripes."] },
  { name: "Oreja", art: spiral, es: ["Una de hojaldre en forma de corazón.", "La de dos espirales de azúcar."],
    en: ["A heart made of puff pastry, please.", "The one with two sugary spirals."] },
  { name: "Cuernito", art: crescent, es: ["El de mantequilla en forma de luna.", "Uno con dos piquitos dorados."],
    en: ["The buttery crescent moon, please.", "The one with two golden tips."] },
];

export const illustration = (i: number) => `<svg viewBox="0 0 72 56" aria-hidden="true" stroke="#683320" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">${breads[i].art}</svg>`;

// Deal all three pastries before repeating one. A repeat gets a new clue.
export function orders(count: number) {
  const seen = breads.map(() => 0);
  return Array.from({ length: count }, () => {
    const least = Math.min(...seen);
    const choices = seen.flatMap((n, i) => n === least ? [i] : []);
    const bread = choices[Math.floor(Math.random() * choices.length)];
    return { bread, clue: seen[bread]++ % 2 };
  });
}
